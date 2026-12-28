import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEX_PATH = path.resolve(__dirname, '../src/pokemon/data/dex.json');

const SPECIES_CSV_URL = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species.csv';
const POKEMON_CSV_URL = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon.csv';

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
  for (const r of spRows) {
    const num = Number(r.id);
    const cr = Number(r.capture_rate);
    if (!Number.isNaN(num) && !Number.isNaN(cr)) {
      captureByNum.set(num, cr);
    }
  }

  // Weight in hectograms -> kg (use default form per species_id, plus identifier overrides for regional/alt forms)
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
  let matchedCr = 0;
  let matchedWt = 0;

  for (const sp of dex.species) {
    const cr = captureByNum.get(sp.num);
    if (cr !== undefined) {
      sp.cr = cr;
      matchedCr++;
    } else {
      sp.cr = 45;
    }

    const wt = weightByIdent.get(sp.id) ?? weightByNum.get(sp.num);
    if (wt !== undefined) {
      sp.wt = Math.round(wt * 10) / 10;
      matchedWt++;
    } else {
      sp.wt = 50;
    }
  }

  fs.writeFileSync(DEX_PATH, JSON.stringify(dex));
  console.log(`Enriched ${dex.species.length} species: catchRate=${matchedCr}, weight=${matchedWt}.`);
  console.log(`dex.json size: ${(fs.statSync(DEX_PATH).size / 1024).toFixed(1)} KB`);
}

run();
