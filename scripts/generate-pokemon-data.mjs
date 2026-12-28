import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Dex } from '@pkmn/dex';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../src/pokemon/data');
fs.mkdirSync(OUT_DIR, { recursive: true });

const dex = Dex.forGen(9);

const RELEVANT_FLAGS = new Set([
  'contact',
  'sound',
  'bullet',
  'protect',
  'punch',
  'bite',
  'slicing',
  'pulse',
  'wind',
  'powder',
  'heal',
  'mirror',
]);

// Useful VGC status moves to include in compact learnsets
const KEY_STATUS_MOVES = new Set([
  'protect', 'detect', 'spikyshield', 'kingsshield', 'banefulbunker', 'silktrap', 'burningbulwark', 'obstruct',
  'wideguard', 'quickguard', 'craftyshield', 'matblock',
  'tailwind', 'trickroom', 'icywind', 'electroweb', 'scaryface', 'stringshot', 'cottonspore',
  'followme', 'ragepowder', 'spotlight', 'allyswitch', 'helpinghand', 'coaching', 'decorate', 'afteryou', 'quash',
  'spore', 'sleeppowder', 'hypnosis', 'yawn', 'darkvoid', 'willowisp', 'thunderwave', 'glare', 'toxic',
  'taunt', 'encore', 'disable', 'imprison', 'torment', 'snatch',
  'partingshot', 'batonpass', 'teleport', 'shedtail', 'chillyreception',
  'swordsdance', 'nastyplot', 'calmmind', 'bulkup', 'dragondance', 'quiverdance', 'shellsmash',
  'irondefense', 'amnesia', 'coil', 'curse', 'bellydrum', 'workup', 'howl', 'agility', 'rockpolish', 'tailwind',
  'shiftgear', 'victorydance', 'clangoroussoul', 'noretreat', 'filletaway', 'tidyup', 'takeheart',
  'haze', 'whirlwind', 'roar', 'perishsong', 'destinybond', 'painsplit', 'endeavor',
  'substitute', 'recover', 'roost', 'softboiled', 'slackoff', 'milkdrink', 'moonlight', 'synthesis',
  'morningsun', 'shoreup', 'strengthsap', 'lifedew', 'junglehealing', 'floralhealing', 'healpulse', 'lunarblessing',
  'wish', 'rest', 'sleeptalk', 'leechseed', 'ingrain',
  'trick', 'switcheroo', 'skillswap', 'entrainment', 'worryseed', 'simplebeam', 'gastroacid', 'soak', 'magicpowder',
  'raindance', 'sunnyday', 'sandstorm', 'snowscape', 'hail', 'gravity', 'magnetrise',
  'electricterrain', 'grassyterrain', 'mistyterrain', 'psychicterrain',
  'reflect', 'lightscreen', 'auroraveil', 'safeguard', 'mist', 'stealthrock', 'spikes', 'toxicspikes', 'stickyweb', 'defog',
  'charm', 'eerieimpulse', 'featherdance', 'faketears', 'screech', 'metalsound', 'memento', 'healingwish', 'lunardance',
  'Swagger', 'flatter', 'confuseray', 'psychup', 'copycat', 'metronome', 'transform', 'revivalblessing', 'doodle',
].map((s) => s.toLowerCase()));

// 1. Moves
const movesList = [];
const moveIndexById = new Map();
const allowedMoveIds = new Set();

for (const m of dex.moves.all()) {
  if (!m.exists) continue;
  if (m.isMax || m.isZ) continue;
  if (m.isNonstandard && m.isNonstandard !== 'Past') continue;
  if (m.id === 'struggle') continue;

  const cat = m.category === 'Physical' ? 'P' : m.category === 'Special' ? 'S' : 'T';
  const flags = Object.keys(m.flags || {}).filter((f) => RELEVANT_FLAGS.has(f));
  const entry = {
    id: m.id,
    name: m.name,
    type: m.type,
    cat,
    bp: m.basePower || 0,
    acc: m.accuracy === true ? 0 : (m.accuracy || 0), // 0 means never misses
    prio: m.priority || 0,
    tgt: m.target,
    ...(flags.length ? { fl: flags } : {}),
    ...(m.multihit ? { mh: m.multihit } : {}),
    ...(m.overrideDefensiveStat ? { ods: m.overrideDefensiveStat } : {}),
    ...(m.overrideOffensiveStat ? { oos: m.overrideOffensiveStat } : {}),
    ...(m.overrideOffensivePokemon ? { oop: m.overrideOffensivePokemon } : {}),
    ...(m.ignoreAbility ? { igAb: 1 } : {}),
  };

  moveIndexById.set(m.id, movesList.length);
  movesList.push(entry);

  if (cat !== 'T' && (m.basePower >= 35 || m.id === 'seismictoss' || m.id === 'nightshade' || m.id === 'superfang' || m.id === 'ruination' || m.id === 'naturesmadness' || m.id === 'finalgambit' || m.id === 'counter' || m.id === 'mirrorcoat' || m.id === 'metalburst' || m.id === 'endeavor' || m.id === 'grassknot' || m.id === 'lowkick' || m.id === 'heavyslam' || m.id === 'heatcrash' || m.id === 'gyroball' || m.id === 'electroball' || m.id === 'storedpower' || m.id === 'powertrip' || m.id === 'bodypress' || m.id === 'foulplay' || m.id === 'eruption' || m.id === 'waterspout' || m.id === 'dragonenergy' || m.id === 'terablast' || m.id === 'weatherball' || m.id === 'flail' || m.id === 'reversal' || m.id === 'populationbomb' || m.id === 'tripleaxel' || m.id === 'surgingstrikes' || m.id === 'wickedblow' || m.id === 'scaleshot' || m.id === 'bulletseed' || m.id === 'iciclespear' || m.id === 'rockblast' || m.id === 'waterShuriken' || m.id === 'fakeout' || m.id === 'feint' || m.id === 'nuzzle' || m.id === 'rapidspin' || m.id === 'mortalspin')) {
    allowedMoveIds.add(m.id);
  } else if (cat === 'T' && KEY_STATUS_MOVES.has(m.id)) {
    allowedMoveIds.add(m.id);
  }
}

// 2. Species
const speciesList = [];
const seenSpecies = new Set();

function isCosmeticSkip(s) {
  if (!s.exists || s.num <= 0) return true;
  if (s.isNonstandard && s.isNonstandard !== 'Past') return true;
  if (s.isMega || s.isPrimal) return true;
  if (s.forme && /Gmax|Totem|Starter|Cosplay|Cap|Antique|Artisan|Masterpiece|Original|Busted|Noice|Gulping|Gorging|Hangry|Zen|Ash|Bond|Eternal|Roaming|Small|Large|Super|Unbound|Pom-Pom|Pa'u|Sensu|Dusk-Mane|Dawn-Wings/i.test(s.forme)) {
    // Keep competitively distinct forms!
    const keepFormes = new Set([
      'Dusk-Mane', 'Dawn-Wings', 'Unbound', 'Pom-Pom', "Pa'u", 'Sensu', 'Noice', 'Zen', 'Zen-Galar', 'Super', 'Small', 'Large',
    ]);
    if (!keepFormes.has(s.forme)) return true;
  }
  if (s.forme && /Tera$/.test(s.forme)) return true;
  if (s.baseSpecies === 'Pikachu' && s.forme) return true;
  if (s.baseSpecies === 'Vivillon' && s.forme) return true;
  if (s.baseSpecies === 'Florges' && s.forme) return true;
  if (s.baseSpecies === 'Alcremie' && s.forme) return true;
  if (s.baseSpecies === 'Minior' && s.forme && s.forme !== 'Meteor') return true;
  if (s.baseSpecies === 'Furfrou' && s.forme) return true;
  if (s.baseSpecies === 'Unown' && s.forme) return true;
  if (s.baseSpecies === 'Silvally' && s.forme) return true;
  if (s.baseSpecies === 'Arceus' && s.forme) return true;
  if (s.baseSpecies === 'Genesect' && s.forme) return true;
  if (s.baseSpecies === 'Tatsugiri' && s.forme) return true;
  if (s.baseSpecies === 'Squawkabilly' && s.forme) return true;
  if (s.baseSpecies === 'Maushold' && s.forme) return true;
  if (s.baseSpecies === 'Dudunsparce' && s.forme) return true;
  if (s.baseSpecies === 'Sawsbuck' && s.forme) return true;
  if (s.baseSpecies === 'Gastrodon' && s.forme) return true;
  if (s.baseSpecies === 'Basculin' && s.forme && s.forme !== 'White-Striped') return true;
  if (s.baseSpecies === 'Polteageist' && s.forme) return true;
  if (s.baseSpecies === 'Sinistcha' && s.forme) return true;
  if (s.baseSpecies === 'Zarude' && s.forme) return true;
  if (s.baseSpecies === 'Magearna' && s.forme) return true;
  if (s.baseSpecies === 'Pichu' && s.forme) return true;
  if (s.baseSpecies === 'Floette' && s.forme) return true;
  if (s.baseSpecies === 'Ogerpon' && s.forme && s.forme.includes('Tera')) return true;
  return false;
}

for (const s of dex.species.all()) {
  if (isCosmeticSkip(s)) continue;
  if (seenSpecies.has(s.id)) continue;
  seenSpecies.add(s.id);

  const abilities = Object.values(s.abilities || {}).filter(Boolean);
  const sprite = s.name
    .toLowerCase()
    .replace(/['’.:%]/g, '')
    .replace(/\s+/g, '-')
    .replace(/♀/g, '-f')
    .replace(/♂/g, '-m')
    .replace(/é/g, 'e');

  speciesList.push({
    id: s.id,
    name: s.name,
    num: s.num,
    types: s.types,
    bs: [
      s.baseStats.hp,
      s.baseStats.atk,
      s.baseStats.def,
      s.baseStats.spa,
      s.baseStats.spd,
      s.baseStats.spe,
    ],
    ab: abilities,
    ...(s.nfe ? { nfe: 1 } : {}),
    sp: sprite,
  });
}

// 3. Abilities
const abilitiesList = [];
for (const a of dex.abilities.all()) {
  if (!a.exists) continue;
  if (a.isNonstandard && a.isNonstandard !== 'Past') continue;
  abilitiesList.push({
    id: a.id,
    name: a.name,
    desc: a.shortDesc || a.desc || '',
  });
}

// 4. Competitive Held Items
const itemsList = [];
for (const item of dex.items.all()) {
  if (!item.exists) continue;
  if (item.isNonstandard && item.isNonstandard !== 'Past') continue;
  if (item.isPokeball || item.megaStone || item.zMove || item.isGem === false && false) continue;
  if (item.fling === undefined && !item.isBerry && !item.onPlate && !item.onMemory && !item.onDrive && !item.forcedForme && !item.naturalGift) {
    // Still keep key battle items even if fling is undefined (e.g. Booster Energy, Ogerpon Masks)
    if (!/mask|booster|amulet|cloak|goggles|sash|balloon|vest|eviolite|orb|band|specs|scarf|herb|seed|policy|berry|leftovers|sludge|helmet|coat|claw|lens|belt|charm|dust|powder|mirror|dice|gloves|punch|throat|room|eject|red card|heavy-duty|terrain|rock|clay|root|bell|ring|iron ball|lagging|flame|toxic|black|light|thick|soul|adamant|lustrous|griseous|rusted/i.test(item.name)) {
      continue;
    }
  }
  itemsList.push({
    id: item.id,
    name: item.name,
    desc: item.shortDesc || item.desc || '',
  });
}

// 5. Compact Learnsets (speciesId -> array of move indices in movesList)
const learnsets = {};
async function buildLearnsets() {
  for (const sp of speciesList) {
    const moveIdxSet = new Set();
    const sObj = dex.species.get(sp.id);

    // Collect learnset from species + prevo chain + baseSpecies fallback
    const candidates = [sObj.id];
    if (sObj.changesFrom) candidates.push(dex.species.get(sObj.changesFrom).id);
    if (sObj.prevo) {
      let cur = dex.species.get(sObj.prevo);
      while (cur && cur.exists) {
        candidates.push(cur.id);
        cur = cur.prevo ? dex.species.get(cur.prevo) : null;
      }
    }
    if (sObj.baseSpecies && sObj.baseSpecies !== sObj.name) {
      const base = dex.species.get(sObj.baseSpecies);
      if (base.exists && !sObj.forme?.includes('Alola') && !sObj.forme?.includes('Galar') && !sObj.forme?.includes('Hisui') && !sObj.forme?.includes('Paldea')) {
        candidates.push(base.id);
      }
    }

    for (const cid of candidates) {
      const ls = await dex.learnsets.get(cid);
      if (!ls || !ls.learnset) continue;
      for (const moveId of Object.keys(ls.learnset)) {
        if (!allowedMoveIds.has(moveId)) continue;
        const idx = moveIndexById.get(moveId);
        if (idx !== undefined) moveIdxSet.add(idx);
      }
    }

    // All Gen 9 Pokémon can learn Tera Blast
    const teraBlastIdx = moveIndexById.get('terablast');
    if (teraBlastIdx !== undefined) moveIdxSet.add(teraBlastIdx);

    if (moveIdxSet.size > 0) {
      learnsets[sp.id] = Array.from(moveIdxSet).sort((a, b) => a - b);
    }
  }

  const dexPayload = {
    species: speciesList,
    moves: movesList,
    abilities: abilitiesList,
    items: itemsList,
  };

  const dexPath = path.join(OUT_DIR, 'dex.json');
  const lsPath = path.join(OUT_DIR, 'learnsets.json');
  fs.writeFileSync(dexPath, JSON.stringify(dexPayload));
  fs.writeFileSync(lsPath, JSON.stringify(learnsets));

  console.log(`Generated ${speciesList.length} species, ${movesList.length} moves, ${abilitiesList.length} abilities, ${itemsList.length} items.`);
  console.log(`dex.json: ${(fs.statSync(dexPath).size / 1024).toFixed(1)} KB`);
  console.log(`learnsets.json: ${(fs.statSync(lsPath).size / 1024).toFixed(1)} KB`);
}

buildLearnsets();
