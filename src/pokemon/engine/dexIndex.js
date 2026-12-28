import dexData from '../data/dex.json';
import learnsetsData from '../data/learnsets.json';

export const ALL_TYPES = [
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice',
  'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug',
  'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy',
];

export const TYPE_COLORS = {
  Normal: '#A8A77A',
  Fire: '#EE8130',
  Water: '#6390F0',
  Electric: '#F7D02C',
  Grass: '#7AC74C',
  Ice: '#96D9D6',
  Fighting: '#C22E28',
  Poison: '#A33EA1',
  Ground: '#E2BF65',
  Flying: '#A98FF3',
  Psychic: '#F95587',
  Bug: '#A6B91A',
  Rock: '#B6A136',
  Ghost: '#735797',
  Dragon: '#6F35FC',
  Dark: '#705746',
  Steel: '#B7B7CE',
  Fairy: '#D685AD',
};

export const NATURES = {
  Adamant: { plus: 'atk', minus: 'spa' },
  Bashful: {},
  Bold: { plus: 'def', minus: 'atk' },
  Brave: { plus: 'atk', minus: 'spe' },
  Calm: { plus: 'spd', minus: 'atk' },
  Careful: { plus: 'spd', minus: 'spa' },
  Docile: {},
  Gentle: { plus: 'spd', minus: 'def' },
  Hardy: {},
  Hasty: { plus: 'spe', minus: 'def' },
  Impish: { plus: 'def', minus: 'spa' },
  Jolly: { plus: 'spe', minus: 'atk' },
  Lax: { plus: 'def', minus: 'spd' },
  Lonely: { plus: 'atk', minus: 'def' },
  Mild: { plus: 'spa', minus: 'def' },
  Modest: { plus: 'spa', minus: 'atk' },
  Naive: { plus: 'spe', minus: 'spd' },
  Naughty: { plus: 'atk', minus: 'spd' },
  Quiet: { plus: 'spa', minus: 'spe' },
  Quirky: {},
  Rash: { plus: 'spa', minus: 'spd' },
  Relaxed: { plus: 'def', minus: 'spe' },
  Sassy: { plus: 'spd', minus: 'spe' },
  Serious: {},
  Timid: { plus: 'spe', minus: 'atk' },
};

export const EV_PRESETS = {
  'phys-fast': { label: 'Fast Physical (252 Atk / 252 Spe)', nature: 'Jolly', evs: { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } },
  'phys-bulky': { label: 'Bulky Physical (252 HP / 252 Atk)', nature: 'Adamant', evs: { hp: 252, atk: 252, def: 4, spa: 0, spd: 0, spe: 0 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } },
  'spec-fast': { label: 'Fast Special (252 SpA / 252 Spe)', nature: 'Timid', evs: { hp: 4, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 }, ivs: { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 } },
  'spec-bulky': { label: 'Bulky Special (252 HP / 252 SpA)', nature: 'Modest', evs: { hp: 252, atk: 0, def: 4, spa: 252, spd: 0, spe: 0 }, ivs: { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 } },
  'def-support': { label: 'Bulky Support (252 HP / 140 Def / 116 SpD)', nature: 'Careful', evs: { hp: 252, atk: 0, def: 140, spa: 0, spd: 116, spe: 0 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } },
  'fast-support': { label: 'Fast Support (252 HP / 4 Def / 252 Spe)', nature: 'Timid', evs: { hp: 252, atk: 0, def: 4, spa: 0, spd: 0, spe: 252 }, ivs: { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 } },
  'tr-phys': { label: 'Trick Room Physical (252 HP / 252 Atk, 0 Spe)', nature: 'Brave', evs: { hp: 252, atk: 252, def: 0, spa: 0, spd: 4, spe: 0 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 0 } },
  'tr-spec': { label: 'Trick Room Special (252 HP / 252 SpA, 0 Spe)', nature: 'Quiet', evs: { hp: 252, atk: 0, def: 0, spa: 252, spd: 4, spe: 0 }, ivs: { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 0 } },
};

export function toId(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export const SPECIES_LIST = dexData.species;
export const MOVES_LIST = dexData.moves;
export const ABILITIES_LIST = dexData.abilities;
export const ITEMS_LIST = dexData.items;

export const speciesById = new Map();
export const moveById = new Map();
export const abilityById = new Map();
export const itemById = new Map();

for (const s of SPECIES_LIST) speciesById.set(s.id, s);
for (const m of MOVES_LIST) moveById.set(m.id, m);
for (const a of ABILITIES_LIST) abilityById.set(a.id, a);
for (const i of ITEMS_LIST) itemById.set(i.id, i);

export function getSpecies(nameOrId) {
  const id = toId(nameOrId);
  if (speciesById.has(id)) return speciesById.get(id);
  // Common Showdown aliases
  const aliases = {
    urshifu: 'urshifu',
    urshifusinglestrike: 'urshifu',
    landorusincarnate: 'landorus',
    tornadusincarnate: 'tornadus',
    thundurusincarnate: 'thundurus',
    enamorusincarnate: 'enamorus',
    indeedee: 'indeedee',
    indeedeefemale: 'indeedeef',
    basculegionmale: 'basculegion',
    basculegionfemale: 'basculegionf',
    ogerponteal: 'ogerpon',
    ogerpontealmask: 'ogerpon',
    ogerponwellspringmask: 'ogerponwellspring',
    ogerponhearthflamemask: 'ogerponhearthflame',
    ogerponcornerstonemask: 'ogerponcornerstone',
    calyrexshadowrider: 'calyrexshadow',
    calyrexicerider: 'calyrexice',
    ursalunabloodmoon: 'ursalunabloodmoon',
    taurospaldeacombat: 'taurospaldeacombat',
    taurospaldeablaze: 'taurospaldeablaze',
    taurospaldeaaqua: 'taurospaldeaaqua',
  };
  if (aliases[id] && speciesById.has(aliases[id])) return speciesById.get(aliases[id]);
  return null;
}

export function getMove(nameOrId) {
  return moveById.get(toId(nameOrId)) || null;
}

export function getAbility(nameOrId) {
  return abilityById.get(toId(nameOrId)) || null;
}

export function getItem(nameOrId) {
  return itemById.get(toId(nameOrId)) || null;
}

export function getLearnsetMoves(speciesId) {
  const id = toId(speciesId);
  const indices = learnsetsData[id];
  if (!indices) return [];
  return indices.map((idx) => MOVES_LIST[idx]).filter(Boolean);
}

export function canLearnMove(speciesId, moveId) {
  const id = toId(speciesId);
  const mId = toId(moveId);
  const indices = learnsetsData[id];
  if (!indices) return false;
  for (const idx of indices) {
    if (MOVES_LIST[idx]?.id === mId) return true;
  }
  return false;
}

const HYPHENATED_BASE_SPECIES = new Set([
  'ho-oh', 'porygon-z', 'jangmo-o', 'hakamo-o', 'kommo-o',
  'wo-chien', 'chien-pao', 'ting-lu', 'chi-yu',
]);

export function getShowdownSpriteSlug(sp) {
  if (!sp) return '';
  const lower = sp.name.toLowerCase();
  if (HYPHENATED_BASE_SPECIES.has(lower)) {
    return toId(sp.name);
  }
  // Base species without hyphen (e.g. "Flutter Mane", "Iron Hands", "Raging Bolt", "Tapu Koko")
  const dashIdx = sp.name.indexOf('-');
  if (dashIdx === -1) {
    return toId(sp.name);
  }
  const basePart = sp.name.slice(0, dashIdx);
  const formePart = sp.name.slice(dashIdx + 1);
  // Special case: Mr. Mime-Galar -> mrmime-galar, Urshifu-Rapid-Strike -> urshifu-rapidstrike
  return `${toId(basePart)}-${toId(formePart)}`;
}

export function getSpriteUrl(speciesOrId, shiny = false) {
  const sp = typeof speciesOrId === 'string' ? getSpecies(speciesOrId) : speciesOrId;
  if (!sp) return '';
  const folder = shiny ? 'home-shiny' : 'home';
  return `https://play.pokemonshowdown.com/sprites/${folder}/${getShowdownSpriteSlug(sp)}.png`;
}

export function getFallbackSpriteUrl(speciesOrId, shiny = false) {
  const sp = typeof speciesOrId === 'string' ? getSpecies(speciesOrId) : speciesOrId;
  if (!sp || !sp.num) return '';
  return shiny
    ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${sp.num}.png`
    : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${sp.num}.png`;
}

export function searchSpecies(query, limit = 16) {
  const q = toId(query);
  if (!q) return SPECIES_LIST.slice(0, limit);
  const starts = [];
  const contains = [];
  for (const s of SPECIES_LIST) {
    if (s.id.startsWith(q)) starts.push(s);
    else if (s.id.includes(q)) contains.push(s);
    if (starts.length >= limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}

export function searchMoves(query, speciesId = null, limit = 20) {
  const q = toId(query);
  const pool = speciesId ? getLearnsetMoves(speciesId) : MOVES_LIST;
  const searchPool = pool.length ? pool : MOVES_LIST;

  if (!q) {
    // Sort by base power desc then useful status moves
    return [...searchPool]
      .sort((a, b) => (b.bp || 0) - (a.bp || 0) || a.name.localeCompare(b.name))
      .slice(0, limit);
  }

  const starts = [];
  const contains = [];
  const seen = new Set();

  for (const m of searchPool) {
    if (m.id.startsWith(q)) { starts.push({ ...m, legal: true }); seen.add(m.id); }
    else if (m.id.includes(q)) { contains.push({ ...m, legal: true }); seen.add(m.id); }
  }

  // Also include non-learnset matches at the bottom for custom theorycrafting
  if (speciesId && starts.length + contains.length < limit) {
    for (const m of MOVES_LIST) {
      if (seen.has(m.id)) continue;
      if (m.id.startsWith(q)) contains.push({ ...m, legal: false });
      else if (m.id.includes(q)) contains.push({ ...m, legal: false });
      if (starts.length + contains.length >= limit * 2) break;
    }
  }

  return [...starts, ...contains].slice(0, limit);
}

export function searchItems(query, limit = 16) {
  const q = toId(query);
  const popular = [
    'airballoon', 'focussash', 'assaultvest', 'lifeorb', 'choicescarf', 'choiceband',
    'choicespecs', 'clearamulet', 'safetygoggles', 'covertcloak', 'boosterenergy',
    'sitrusberry', 'leftovers', 'eviolite', 'rockyhelmet', 'mentalherb', 'loadeddice',
    'expertbelt', 'ejectpack', 'weaknesspolicy', 'shucaberry', 'occaberry', 'yacheberry',
  ];
  if (!q) {
    return popular.map((id) => itemById.get(id)).filter(Boolean).slice(0, limit);
  }
  const starts = [];
  const contains = [];
  for (const item of ITEMS_LIST) {
    if (item.id.startsWith(q)) starts.push(item);
    else if (item.id.includes(q)) contains.push(item);
  }
  return [...starts, ...contains].slice(0, limit);
}

export function searchAbilities(query, speciesId = null, limit = 16) {
  const q = toId(query);
  const sp = speciesId ? getSpecies(speciesId) : null;
  const nativeIds = new Set((sp?.ab || []).map(toId));

  if (!q) {
    const natives = (sp?.ab || []).map((n) => abilityById.get(toId(n))).filter(Boolean);
    const commonTheory = ['levitate', 'intimidate', 'flashfire', 'waterabsorb', 'stormdrain', 'voltabsorb', 'eartheater', 'goodasgold', 'armortail', 'moldbreaker', 'thickfat', 'wellbakedbody']
      .filter((id) => !nativeIds.has(id))
      .map((id) => abilityById.get(id))
      .filter(Boolean);
    return [
      ...natives.map((a) => ({ ...a, native: true })),
      ...commonTheory.map((a) => ({ ...a, native: false })),
    ].slice(0, limit);
  }

  const starts = [];
  const contains = [];
  for (const a of ABILITIES_LIST) {
    const tagged = { ...a, native: nativeIds.has(a.id) };
    if (a.id.startsWith(q)) starts.push(tagged);
    else if (a.id.includes(q)) contains.push(tagged);
  }
  starts.sort((a, b) => Number(b.native) - Number(a.native));
  return [...starts, ...contains].slice(0, limit);
}

/**
 * Helper to create a clean default Pokémon build object from a species.
 */
export function createBuildFromSpecies(speciesOrId, overrides = {}) {
  const sp = typeof speciesOrId === 'string' ? getSpecies(speciesOrId) : speciesOrId;
  if (!sp) return null;

  // Smart default EV preset based on base stats
  const [, atk, def, spa, spd, spe] = sp.bs;
  let presetKey = 'def-support';
  if (atk >= spa && atk >= 90) {
    presetKey = spe >= 85 ? 'phys-fast' : spe <= 55 ? 'tr-phys' : 'phys-bulky';
  } else if (spa > atk && spa >= 90) {
    presetKey = spe >= 85 ? 'spec-fast' : spe <= 55 ? 'tr-spec' : 'spec-bulky';
  } else if (spe >= 95) {
    presetKey = 'fast-support';
  }
  const preset = EV_PRESETS[presetKey];

  // Pick up to 4 sensible default moves from learnset if none supplied
  let defaultMoves = [];
  if (!overrides.moves) {
    const ls = getLearnsetMoves(sp.id);
    const preferCat = atk >= spa ? 'P' : 'S';
    const stabs = ls
      .filter((m) => m.cat === preferCat && sp.types.includes(m.type) && m.bp >= 65 && m.bp <= 130)
      .sort((a, b) => b.bp - a.bp);
    const cov = ls
      .filter((m) => m.cat === preferCat && !sp.types.includes(m.type) && m.bp >= 75 && m.bp <= 120)
      .sort((a, b) => b.bp - a.bp);
    const picked = [];
    const usedTypes = new Set();
    for (const m of stabs) {
      if (!usedTypes.has(m.type) && picked.length < 2) {
        picked.push(m.name);
        usedTypes.add(m.type);
      }
    }
    for (const m of cov) {
      if (!usedTypes.has(m.type) && picked.length < 3) {
        picked.push(m.name);
        usedTypes.add(m.type);
      }
    }
    if (ls.some((m) => m.id === 'protect') && picked.length < 4) {
      picked.push('Protect');
    }
    defaultMoves = picked;
  }

  return {
    speciesId: sp.id,
    name: sp.name,
    level: 50,
    ability: sp.ab[0] || '',
    item: '',
    teraType: sp.types[0] || 'Normal',
    teraActive: false,
    nature: preset.nature,
    evs: { ...preset.evs },
    ivs: { ...preset.ivs },
    moves: defaultMoves,
    ...overrides,
  };
}
