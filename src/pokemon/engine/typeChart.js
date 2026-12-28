import { ALL_TYPES, getSpecies, toId } from './dexIndex.js';

// Gen 9 Offensive Type Chart: CHART[attackingType][defendingType] = multiplier (default 1)
export const TYPE_CHART = {
  Normal:   { Rock: 0.5, Ghost: 0, Steel: 0.5 },
  Fire:     { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 2, Bug: 2, Rock: 0.5, Dragon: 0.5, Steel: 2 },
  Water:    { Fire: 2, Water: 0.5, Grass: 0.5, Ground: 2, Rock: 2, Dragon: 0.5 },
  Electric: { Water: 2, Electric: 0.5, Grass: 0.5, Ground: 0, Flying: 2, Dragon: 0.5 },
  Grass:    { Fire: 0.5, Water: 2, Grass: 0.5, Poison: 0.5, Ground: 2, Flying: 0.5, Bug: 0.5, Rock: 2, Dragon: 0.5, Steel: 0.5 },
  Ice:      { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 0.5, Ground: 2, Flying: 2, Dragon: 2, Steel: 0.5 },
  Fighting: { Normal: 2, Ice: 2, Poison: 0.5, Flying: 0.5, Psychic: 0.5, Bug: 0.5, Rock: 2, Ghost: 0, Dark: 2, Steel: 2, Fairy: 0.5 },
  Poison:   { Grass: 2, Poison: 0.5, Ground: 0.5, Rock: 0.5, Ghost: 0.5, Steel: 0, Fairy: 2 },
  Ground:   { Fire: 2, Electric: 2, Grass: 0.5, Poison: 2, Flying: 0, Bug: 0.5, Rock: 2, Steel: 2 },
  Flying:   { Electric: 0.5, Grass: 2, Fighting: 2, Bug: 2, Rock: 0.5, Steel: 0.5 },
  Psychic:  { Fighting: 2, Poison: 2, Psychic: 0.5, Dark: 0, Steel: 0.5 },
  Bug:      { Fire: 0.5, Grass: 2, Fighting: 0.5, Poison: 0.5, Flying: 0.5, Psychic: 2, Ghost: 0.5, Dark: 2, Steel: 0.5, Fairy: 0.5 },
  Rock:     { Fire: 2, Ice: 2, Fighting: 0.5, Ground: 0.5, Flying: 2, Bug: 2, Steel: 0.5 },
  Ghost:    { Normal: 0, Psychic: 2, Ghost: 2, Dark: 0.5 },
  Dragon:   { Dragon: 2, Steel: 0.5, Fairy: 0 },
  Dark:     { Fighting: 0.5, Psychic: 2, Ghost: 2, Dark: 0.5, Fairy: 0.5 },
  Steel:    { Fire: 0.5, Water: 0.5, Electric: 0.5, Ice: 2, Rock: 2, Steel: 0.5, Fairy: 2 },
  Fairy:    { Fire: 0.5, Fighting: 2, Poison: 0.5, Dragon: 2, Dark: 2, Steel: 0.5 },
};

// Ability-based type immunities
export const ABILITY_TYPE_IMMUNITIES = {
  levitate: { type: 'Ground', label: 'Levitate (Ground 0x)' },
  eartheater: { type: 'Ground', label: 'Earth Eater (Ground 0x + heals)' },
  flashfire: { type: 'Fire', label: 'Flash Fire (Fire 0x + boosts Fire)' },
  wellbakedbody: { type: 'Fire', label: 'Well-Baked Body (Fire 0x + +2 Def)' },
  waterabsorb: { type: 'Water', label: 'Water Absorb (Water 0x + heals)' },
  stormdrain: { type: 'Water', label: 'Storm Drain (Water 0x + redirects)' },
  dryskin: { type: 'Water', label: 'Dry Skin (Water 0x, Fire 1.25x)' },
  voltabsorb: { type: 'Electric', label: 'Volt Absorb (Electric 0x + heals)' },
  lightningrod: { type: 'Electric', label: 'Lightning Rod (Electric 0x + redirects)' },
  motordrive: { type: 'Electric', label: 'Motor Drive (Electric 0x + +1 Spe)' },
  sapsipper: { type: 'Grass', label: 'Sap Sipper (Grass 0x + +1 Atk)' },
};

// Ability-based type resistances/weaknesses
export const ABILITY_TYPE_MODS = {
  thickfat: { Fire: 0.5, Ice: 0.5 },
  heatproof: { Fire: 0.5 },
  waterbubble: { Fire: 0.5 },
  purifyingsalt: { Ghost: 0.5 },
  dryskin: { Fire: 1.25 },
  fluffy: { Fire: 2 },
};

// Type-resist berries (halve first super-effective hit of that type)
export const RESIST_BERRIES = {
  occaberry: 'Fire',
  passhoberry: 'Water',
  wacanberry: 'Electric',
  rindoberry: 'Grass',
  yacheberry: 'Ice',
  chopleberry: 'Fighting',
  kebiaberry: 'Poison',
  shucaberry: 'Ground',
  cobaberry: 'Flying',
  payapaberry: 'Psychic',
  tangaberry: 'Bug',
  chartiberry: 'Rock',
  kasibberry: 'Ghost',
  habanberry: 'Dragon',
  colburberry: 'Dark',
  babiriberry: 'Steel',
  roseliberry: 'Fairy',
  chilanberry: 'Normal',
};

// Abilities ignored by Mold Breaker / Teravolt / Turboblaze / Moongeist Beam / Sunsteel Strike
export const MOLD_BREAKER_IGNORED = new Set([
  'levitate', 'eartheater', 'flashfire', 'wellbakedbody', 'waterabsorb', 'stormdrain',
  'dryskin', 'voltabsorb', 'lightningrod', 'motordrive', 'sapsipper',
  'thickfat', 'heatproof', 'waterbubble', 'purifyingsalt', 'fluffy',
  'filter', 'solidrock', 'multiscale', 'bulletproof', 'soundproof',
  'armortail', 'dazzling', 'queenlymajesty', 'wonderguard', 'disguise', 'sturdy', 'iceface',
  'furcoat', 'icescales', 'marvelscale', 'unaware', 'clearbody', 'whitesmoke', 'hypercutter', 'innerfocus',
]);

export function getRawTypeMultiplier(moveType, defTypes) {
  const row = TYPE_CHART[moveType] || {};
  let mult = 1;
  for (const dt of defTypes) {
    if (row[dt] !== undefined) mult *= row[dt];
  }
  return mult;
}

export function getActiveTypes(build) {
  if (build?.teraActive && build?.teraType) {
    return [build.teraType];
  }
  if (Array.isArray(build?.types) && build.types.length) return build.types;
  const sp = getSpecies(build?.speciesId || build?.name);
  return sp ? sp.types : ['Normal'];
}

/**
 * Full effective defensive profile for a Pokémon build factoring in
 * Species/Tera types, Ability immunities/modifiers, and Held Items (Air Balloon, Iron Ball, Resist Berries, etc.)
 */
export function getDefensiveProfile(build, { ignoreMoldBreaker = false, ignoreBalloon = false, ignoreResistBerry = true } = {}) {
  const defTypes = getActiveTypes(build);
  const abId = toId(build?.ability);
  const itemId = toId(build?.item);
  const sp = getSpecies(build?.speciesId || build?.name);

  const multipliers = {};
  const reasons = {};
  const traits = [];

  // Special non-type defensive traits
  if (abId === 'goodasgold') traits.push('Good as Gold (Status immune)');
  if (abId === 'armortail' || abId === 'dazzling' || abId === 'queenlymajesty') traits.push(`${build.ability} (Blocks priority)`);
  if (abId === 'bulletproof') traits.push('Bulletproof (Blocks ball/bomb)');
  if (abId === 'soundproof') traits.push('Soundproof (Blocks sound)');
  if (abId === 'wonderguard') traits.push('Wonder Guard (Only SE hits)');
  if (abId === 'filter' || abId === 'solidrock' || abId === 'prismarmor') traits.push(`${build.ability} (SE dmg 0.75x)`);
  if (abId === 'multiscale' || abId === 'shadowshield') traits.push(`${build.ability} (0.5x at full HP)`);
  if (abId === 'sturdy') traits.push('Sturdy (Survives OHKO at full HP)');
  if (abId === 'disguise') traits.push('Disguise (1st hit blocked)');
  if (abId === 'icescales') traits.push('Ice Scales (Special dmg 0.5x)');
  if (abId === 'furcoat') traits.push('Fur Coat (2x Defense)');
  if (abId === 'intimidate') traits.push('Intimidate (-1 foe Atk)');
  if (abId === 'purifyingsalt') traits.push('Purifying Salt (Status immune + Ghost 0.5x)');

  if (itemId === 'airballoon' && !ignoreBalloon) traits.push('Air Balloon (Ground 0x until hit)');
  if (itemId === 'assaultvest') traits.push('Assault Vest (1.5x SpD)');
  if (itemId === 'eviolite' && sp?.nfe) traits.push('Eviolite (1.5x Def & SpD)');
  if (itemId === 'focussash') traits.push('Focus Sash (Survives OHKO)');
  if (itemId === 'safetygoggles') traits.push('Safety Goggles (Blocks Spore/Powder)');
  if (itemId === 'covertcloak') traits.push('Covert Cloak (Blocks Fake Out flinch/secondary)');
  if (itemId === 'clearamulet') traits.push('Clear Amulet (Blocks Intimidate/stat drops)');
  if (itemId === 'ironball') traits.push('Iron Ball (Grounds Flying/Levitate)');
  if (RESIST_BERRIES[itemId]) traits.push(`${build.item} (Halves 1st ${RESIST_BERRIES[itemId]} SE hit)`);

  for (const atkType of ALL_TYPES) {
    let mult = getRawTypeMultiplier(atkType, defTypes);
    const typeReasons = [];

    // Iron Ball removes Flying Ground immunity
    if (atkType === 'Ground' && itemId === 'ironball' && defTypes.includes('Flying')) {
      const otherTypes = defTypes.filter((t) => t !== 'Flying');
      mult = otherTypes.length ? getRawTypeMultiplier('Ground', otherTypes) : 1;
      typeReasons.push('Iron Ball grounds Flying');
    }

    // Ability Immunities
    const imm = ABILITY_TYPE_IMMUNITIES[abId];
    if (imm && imm.type === atkType) {
      if (!(ignoreMoldBreaker && MOLD_BREAKER_IGNORED.has(abId))) {
        if (!(atkType === 'Ground' && abId === 'levitate' && itemId === 'ironball')) {
          mult = 0;
          typeReasons.push(imm.label);
        }
      }
    }

    // Air Balloon Ground immunity
    if (atkType === 'Ground' && itemId === 'airballoon' && !ignoreBalloon && mult !== 0) {
      mult = 0;
      typeReasons.push('Air Balloon (poppable)');
    }

    // Ability modifiers (Thick Fat, Heatproof, Purifying Salt, Dry Skin, Fluffy)
    const abMods = ABILITY_TYPE_MODS[abId];
    if (abMods && abMods[atkType] !== undefined && mult > 0) {
      if (!(ignoreMoldBreaker && MOLD_BREAKER_IGNORED.has(abId))) {
        mult *= abMods[atkType];
        typeReasons.push(`${build.ability} (${abMods[atkType]}x)`);
      }
    }

    // Wonder Guard
    if (abId === 'wonderguard' && mult < 2 && !(ignoreMoldBreaker && MOLD_BREAKER_IGNORED.has(abId))) {
      mult = 0;
      typeReasons.push('Wonder Guard');
    }

    // Filter / Solid Rock / Prism Armor
    if ((abId === 'filter' || abId === 'solidrock' || abId === 'prismarmor') && mult >= 2) {
      if (!(ignoreMoldBreaker && abId !== 'prismarmor')) {
        mult *= 0.75;
        typeReasons.push(`${build.ability} (0.75x SE)`);
      }
    }

    // Resist Berries (optional)
    if (!ignoreResistBerry && RESIST_BERRIES[itemId] === atkType) {
      if (atkType === 'Normal' || mult >= 2) {
        mult *= 0.5;
        typeReasons.push(`${build.item} (0.5x once)`);
      }
    }

    multipliers[atkType] = Number(mult.toFixed(3));
    if (typeReasons.length) reasons[atkType] = typeReasons;
  }

  return { defTypes, multipliers, reasons, traits };
}
