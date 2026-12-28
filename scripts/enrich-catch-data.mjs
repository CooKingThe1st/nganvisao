import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEX_PATH = path.resolve(__dirname, '../src/pokemon/data/dex.json');

const SPECIES_CSV_URL = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species.csv';
const POKEMON_CSV_URL = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon.csv';

// Official Gen 9 (Scarlet & Violet) catch rate corrections where PokeAPI's CSV
// still carries outdated Gen 7 / ORAS / Legends: Arceus values or base-form-only rows.
const GEN9_CATCH_RATE_OVERRIDES = {
  // Hisuian evolutions (standardized in Scarlet & Violet vs PLA values)
  wyrdeer: 45,
  kleavor: 15,
  ursaluna: 20,
  ursalunabloodmoon: 5,
  basculegion: 45,
  basculegionf: 45,
  sneasler: 20,
  overqwil: 45,
  // Legendaries standardized back to 3 in Scarlet & Violet (Snacksworth / Indigo Disk)
  rayquaza: 3,
  solgaleo: 3,
  lunala: 3,
  necrozma: 3,
  necrozmaduskmane: 3,
  necrozmadawnwings: 3,
};

// Regional-specific pre-evolution overrides so regional evolutions map to their true regional prevo
const REGIONAL_PREVO_OVERRIDES = {
  ursalunabloodmoon: [],
  sneasler: ['sneaselhisui'],
  overqwil: ['qwilfishhisui'],
  clodsire: ['wooperpaldea'],
  perrserker: ['meowthgalar'],
  obstagoon: ['zigzagoongalar', 'linoonegalar'],
  runerigus: ['yamaskgalar'],
  cursola: ['corsolagalar'],
  sirfetchd: ['farfetchdgalar'],
  mrrime: ['mimejr', 'mrmimegalar'],
  basculegion: ['basculinwhitestriped'],
  basculegionf: ['basculinwhitestriped'],
  zoroarkhisui: ['zoruahisui'],
  arcaninehisui: ['growlithehisui'],
  electrodehisui: ['voltorbhisui'],
  goodrahisui: ['goomy', 'sliggoohisui'],
  sliggoohisui: ['goomy'],
  avalugghisui: ['bergmite'],
  braviaryhisui: ['rufflet'],
  lilliganthisui: ['petilil'],
  decidueyehisui: ['rowlet', 'dartrix'],
  typhlosionhisui: ['cyndaquil', 'quilava'],
  samurotthisui: ['oshawott', 'dewott'],
  ninetalesalola: ['vulpixalola'],
  sandslashalola: ['sandshrewalola'],
  dugtrioalola: ['diglettalola'],
  persianalola: ['meowthalola'],
  golemalola: ['geodudealola', 'graveleralola'],
  graveleralola: ['geodudealola'],
  mukalola: ['grimeralola'],
  rapidashgalar: ['ponytagalar'],
  slowbrogalar: ['slowpokegalar'],
  slowkinggalar: ['slowpokegalar'],
  weezinggalar: ['koffing'],
  darmanitangalar: ['darumakagalar'],
  linoonegalar: ['zigzagoongalar'],
  raichualola: ['pichu', 'pikachu'],
  marowakalola: ['cubone'],
  exeggutoralola: ['exeggcute'],
};

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const headers = lines[0].split(',');
  return lines.slice(1).map((line) => {
    const cols = line.split(',');
    const obj = {};
    headers.forEach((h, i) => { obj[h] = cols[i]; });
    return obj;
  });
}

async function run() {
  const [spRes, pkRes] = await Promise.all([
    fetch(SPECIES_CSV_URL),
    fetch(POKEMON_CSV_URL),
  ]);
  if (!spRes.ok || !pkRes.ok) {
    throw new Error(`Fetch failed: species=${spRes.status}, pokemon=${pkRes.status}`);
  }

  const spRows = parseCsv(await spRes.text());
  const pkRows = parseCsv(await pkRes.text());

  const captureByNum = new Map();
  const evolvesFromByNum = new Map();
  for (const r of spRows) {
    const num = Number(r.id);
    const cr = Number(r.capture_rate);
    if (!Number.isNaN(num) && !Number.isNaN(cr)) {
      captureByNum.set(num, cr);
    }
    const prevNum = r.evolves_from_species_id ? Number(r.evolves_from_species_id) : null;
    if (!Number.isNaN(num) && prevNum && !Number.isNaN(prevNum)) {
      evolvesFromByNum.set(num, prevNum);
    }
  }

  // Weight in hectograms -> kg
  const weightByNum = new Map();
  const weightByIdent = new Map();
  for (const r of pkRows) {
    const spNum = Number(r.species_id);
    const wtKg = Number(r.weight) / 10;
    if (!Number.isNaN(wtKg)) {
      if (r.is_default === '1' && !weightByNum.has(spNum)) weightByNum.set(spNum, wtKg);
      if (r.identifier) weightByIdent.set(r.identifier.replace(/[^a-z0-9]/g, ''), wtKg);
    }
  }

  const dex = JSON.parse(fs.readFileSync(DEX_PATH, 'utf8'));

  // Map dex num -> default species id in dex.json
  const baseIdByNum = new Map();
  const speciesIdSet = new Set(dex.species.map((s) => s.id));
  for (const sp of dex.species) {
    if (!baseIdByNum.has(sp.num)) baseIdByNum.set(sp.num, sp.id);
  }

  let matchedCr = 0;
  let matchedWt = 0;
  let withPrevo = 0;

  for (const sp of dex.species) {
    // 1. Official Gen 9 Catch Rate
    if (GEN9_CATCH_RATE_OVERRIDES[sp.id] !== undefined) {
      sp.cr = GEN9_CATCH_RATE_OVERRIDES[sp.id];
      matchedCr++;
    } else {
      const cr = captureByNum.get(sp.num);
      sp.cr = cr !== undefined ? cr : 45;
      if (cr !== undefined) matchedCr++;
    }

    // 2. Weight in kg
    const wt = weightByIdent.get(sp.id) ?? weightByNum.get(sp.num);
    if (wt !== undefined) {
      sp.wt = Math.round(wt * 10) / 10;
      matchedWt++;
    } else {
      sp.wt = 50;
    }

    // 3. Ancestor pre-evolution chain [baseStageId, ..., immediatePrevoId]
    if (REGIONAL_PREVO_OVERRIDES[sp.id]) {
      const chain = REGIONAL_PREVO_OVERRIDES[sp.id].filter((id) => speciesIdSet.has(id));
      if (chain.length) {
        sp.pre = chain;
        withPrevo++;
      } else {
        delete sp.pre;
      }
    } else {
      const ancestors = [];
      let curNum = evolvesFromByNum.get(sp.num);
      const guard = new Set([sp.num]);
      while (curNum && !guard.has(curNum)) {
        guard.add(curNum);
        const ancId = baseIdByNum.get(curNum);
        if (ancId) ancestors.unshift(ancId);
        curNum = evolvesFromByNum.get(curNum);
      }
      if (ancestors.length) {
        sp.pre = ancestors;
        withPrevo++;
      } else {
        delete sp.pre;
      }
    }
  }

  fs.writeFileSync(DEX_PATH, JSON.stringify(dex));
  console.log(`Enriched ${dex.species.length} species: catchRate=${matchedCr}, weight=${matchedWt}, withPrevo=${withPrevo}.`);
  console.log(`dex.json size: ${(fs.statSync(DEX_PATH).size / 1024).toFixed(1)} KB`);
}

run();
