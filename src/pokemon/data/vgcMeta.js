import { createBuildFromSpecies, EV_PRESETS } from '../engine/dexIndex.js';

function makeMeta(speciesId, opts) {
  const preset = EV_PRESETS[opts.preset || 'def-support'];
  const build = createBuildFromSpecies(speciesId, {
    level: opts.level ?? 50,
    ability: opts.ability,
    item: opts.item,
    teraType: opts.teraType,
    teraActive: Boolean(opts.teraActive),
    nature: opts.nature || preset.nature,
    evs: opts.evs || { ...preset.evs },
    ivs: opts.ivs || { ...preset.ivs },
    moves: opts.moves,
  });
  return {
    ...build,
    metaId: opts.metaId || speciesId,
    label: opts.label || build.name,
    category: opts.category || 'standard', // 'standard' | 'restricted' | 'edgecase'
    roles: opts.roles || [],
    note: opts.note || '',
  };
}

/**
 * Curated Gen 9 VGC competitive benchmark pool:
 * - standard: Top non-restricted VGC staples (Reg F / H / general doubles)
 * - restricted: Top Restricted Legends (Reg G / I)
 * - edgecase: Infamous ability/item/Tera wall combos (including Air Balloon & Levitate Magnezone!)
 */
export const VGC_META_POOL = [
  // === STANDARD VGC STAPLES ===
  makeMeta('incineroar', {
    ability: 'Intimidate', item: 'Safety Goggles', teraType: 'Ghost', preset: 'def-support',
    moves: ['Fake Out', 'Flare Blitz', 'Knock Off', 'Parting Shot'],
    category: 'standard', roles: ['intimidate', 'fakeout', 'pivot'],
    note: 'King of VGC pivot support; Safety Goggles ignores Spore/Rage Powder.',
  }),
  makeMeta('fluttermane', {
    ability: 'Protosynthesis', item: 'Booster Energy', teraType: 'Fairy', preset: 'spec-fast',
    moves: ['Moonblast', 'Shadow Ball', 'Dazzling Gleam', 'Icy Wind'],
    category: 'standard', roles: ['special', 'speedcontrol'],
    note: 'Blistering special threat with Speed Booster Energy & spread Fairy damage.',
  }),
  makeMeta('rillaboom', {
    ability: 'Grassy Surge', item: 'Assault Vest', teraType: 'Fire', preset: 'phys-bulky',
    moves: ['Fake Out', 'Grassy Glide', 'Wood Hammer', 'U-turn'],
    category: 'standard', roles: ['fakeout', 'priority', 'terrain', 'physical'],
    note: 'Priority Grassy Glide + Fake Out + Assault Vest bulk.',
  }),
  makeMeta('urshifurapidstrike', {
    ability: 'Unseen Fist', item: 'Focus Sash', teraType: 'Water', preset: 'phys-fast',
    moves: ['Surging Strikes', 'Close Combat', 'Aqua Jet', 'Detect'],
    category: 'standard', roles: ['physical', 'priority', 'wallbreaker'],
    note: 'Unseen Fist breaks Protect; Surging Strikes always crits through Intimidate.',
  }),
  makeMeta('urshifu', {
    ability: 'Unseen Fist', item: 'Focus Sash', teraType: 'Dark', preset: 'phys-fast',
    moves: ['Wicked Blow', 'Close Combat', 'Sucker Punch', 'Detect'],
    category: 'standard', roles: ['physical', 'priority', 'wallbreaker'],
    note: 'Guaranteed crit Wicked Blow bypasses Protect & Defense boosts.',
  }),
  makeMeta('amoonguss', {
    ability: 'Regenerator', item: 'Rocky Helmet', teraType: 'Water', preset: 'def-support',
    moves: ['Spore', 'Rage Powder', 'Pollen Puff', 'Protect'],
    category: 'standard', roles: ['redirection', 'sleep', 'support'],
    note: 'Top Trick Room check & redirector; threatens sleep without Grass/Goggles.',
  }),
  makeMeta('tornadus', {
    ability: 'Prankster', item: 'Covert Cloak', teraType: 'Dark', preset: 'fast-support',
    moves: ['Bleakwind Storm', 'Tailwind', 'Taunt', 'Rain Dance'],
    category: 'standard', roles: ['tailwind', 'speedcontrol', 'weather'],
    note: 'Priority Tailwind + Covert Cloak stops Fake Out flinches.',
  }),
  makeMeta('whimsicott', {
    ability: 'Prankster', item: 'Focus Sash', teraType: 'Ghost', preset: 'fast-support',
    moves: ['Moonblast', 'Tailwind', 'Encore', 'Light Screen'],
    category: 'standard', roles: ['tailwind', 'speedcontrol', 'support'],
    note: 'Fast Prankster Tailwind + Encore traps Protect/setup turns.',
  }),
  makeMeta('ragingbolt', {
    ability: 'Protosynthesis', item: 'Assault Vest', teraType: 'Fairy', preset: 'spec-bulky',
    moves: ['Thunderclap', 'Draco Meteor', 'Thunderbolt', 'Electroweb'],
    category: 'standard', roles: ['special', 'priority', 'speedcontrol'],
    note: 'Bulky Assault Vest attacker with priority Electric Thunderclap.',
  }),
  makeMeta('ogerponwellspring', {
    ability: 'Water Absorb', item: 'Wellspring Mask', teraType: 'Water', preset: 'phys-fast',
    moves: ['Ivy Cudgel', 'Horn Leech', 'Follow Me', 'Spiky Shield'],
    category: 'standard', roles: ['redirection', 'physical', 'waterimmune'],
    note: 'Water Absorb shuts down Rain/Urshifu while offering Follow Me + strong STAB.',
  }),
  makeMeta('ogerponhearthflame', {
    ability: 'Mold Breaker', item: 'Hearthflame Mask', teraType: 'Fire', preset: 'phys-fast',
    moves: ['Ivy Cudgel', 'Wood Hammer', 'Follow Me', 'Spiky Shield'],
    category: 'standard', roles: ['redirection', 'physical', 'moldbreaker'],
    note: 'Mold Breaker bypasses Flash Fire, Thick Fat, Armor Tail, and Sturdy!',
  }),
  makeMeta('landorus', {
    ability: 'Sheer Force', item: 'Life Orb', teraType: 'Poison', preset: 'spec-fast',
    moves: ['Earth Power', 'Sludge Bomb', 'Sandsear Storm', 'Protect'],
    category: 'standard', roles: ['special', 'wallbreaker', 'groundimmune'],
    note: 'Sheer Force + Life Orb nukes Steel/Fire/Fairy cores cleanly.',
  }),
  makeMeta('landorustherian', {
    ability: 'Intimidate', item: 'Choice Scarf', teraType: 'Flying', preset: 'phys-fast',
    moves: ['Stomping Tantrum', 'Rock Slide', 'U-turn', 'Tera Blast'],
    category: 'standard', roles: ['intimidate', 'physical', 'groundimmune'],
    note: 'Fast Choice Scarf Intimidate pivot with Rock Slide flinch pressure.',
  }),
  makeMeta('chienpao', {
    ability: 'Sword of Ruin', item: 'Focus Sash', teraType: 'Ghost', preset: 'phys-fast',
    moves: ['Icicle Crash', 'Sucker Punch', 'Sacred Sword', 'Protect'],
    category: 'standard', roles: ['physical', 'priority'],
    note: 'Sword of Ruin lowers Defense for both partners; ultra-fast Sash threat.',
  }),
  makeMeta('chiyu', {
    ability: 'Beads of Ruin', item: 'Choice Scarf', teraType: 'Ghost', preset: 'spec-fast',
    moves: ['Heat Wave', 'Dark Pulse', 'Overheat', 'Snarl'],
    category: 'standard', roles: ['special', 'wallbreaker'],
    note: 'Choice Scarf Beads of Ruin Heat Wave threatens massive spread damage.',
  }),
  makeMeta('archaludon', {
    ability: 'Stamina', item: 'Assault Vest', teraType: 'Grass', preset: 'spec-bulky',
    moves: ['Electro Shot', 'Flash Cannon', 'Draco Meteor', 'Body Press'],
    category: 'standard', roles: ['special', 'bulky'],
    note: 'Stamina snowballs Defense on contact hits while Assault Vest walls specials.',
  }),
  makeMeta('pelipper', {
    ability: 'Drizzle', item: 'Focus Sash', teraType: 'Ghost', preset: 'spec-fast',
    moves: ['Weather Ball', 'Hurricane', 'Tailwind', 'Wide Guard'],
    category: 'standard', roles: ['weather', 'tailwind', 'wideguard'],
    note: 'Sets Rain for Archaludon/Urshifu + brings Wide Guard & Tailwind.',
  }),
  makeMeta('gholdengo', {
    ability: 'Good as Gold', item: 'Life Orb', teraType: 'Steel', preset: 'spec-bulky',
    moves: ['Make It Rain', 'Shadow Ball', 'Nasty Plot', 'Protect'],
    category: 'standard', roles: ['special', 'setup', 'statusimmune'],
    note: 'Good as Gold blocks Spore, Taunt, Thunder Wave, and Parting Shot.',
  }),
  makeMeta('kingambit', {
    ability: 'Defiant', item: 'Black Glasses', teraType: 'Dark', preset: 'phys-bulky',
    moves: ['Kowtow Cleave', 'Sucker Punch', 'Iron Head', 'Protect'],
    category: 'standard', roles: ['physical', 'priority', 'antiintimidate'],
    note: 'Defiant punishes Intimidate/Icy Wind; devastating Sucker Punch endgame.',
  }),
  makeMeta('ursalunabloodmoon', {
    ability: "Mind's Eye", item: 'Life Orb', teraType: 'Normal', preset: 'tr-spec',
    moves: ['Blood Moon', 'Earth Power', 'Hyper Voice', 'Protect'],
    category: 'standard', roles: ['special', 'trickroom'],
    note: "Mind's Eye hits Ghosts with Normal STAB; terrifying under Trick Room.",
  }),
  makeMeta('farigiraf', {
    ability: 'Armor Tail', item: 'Throat Spray', teraType: 'Fairy', preset: 'tr-spec',
    moves: ['Hyper Voice', 'Psychic', 'Trick Room', 'Helping Hand'],
    category: 'standard', roles: ['trickroom', 'antipriority', 'support'],
    note: 'Armor Tail shuts down Fake Out, Grassy Glide, Sucker Punch, and Thunderclap.',
  }),
  makeMeta('indeedeef', {
    ability: 'Psychic Surge', item: 'Rocky Helmet', teraType: 'Fairy', preset: 'def-support',
    moves: ['Psychic', 'Follow Me', 'Trick Room', 'Helping Hand'],
    category: 'standard', roles: ['redirection', 'trickroom', 'terrain', 'antipriority'],
    note: 'Psychic Terrain blocks grounded priority + Follow Me / Trick Room support.',
  }),
  makeMeta('torkoal', {
    ability: 'Drought', item: 'Charcoal', teraType: 'Fire', preset: 'tr-spec',
    moves: ['Eruption', 'Heat Wave', 'Earth Power', 'Protect'],
    category: 'standard', roles: ['weather', 'trickroom', 'special'],
    note: 'Full-HP Sun Eruption under Trick Room deletes teams without Fire resists/Wide Guard.',
  }),
  makeMeta('dragonite', {
    ability: 'Inner Focus', item: 'Choice Band', teraType: 'Normal', preset: 'phys-bulky',
    moves: ['Extreme Speed', 'Stomping Tantrum', 'Ice Spinner', 'Outrage'],
    category: 'standard', roles: ['physical', 'priority', 'antiintimidate'],
    note: 'Inner Focus blocks Fake Out flinch & Intimidate; pairs with Chien-Pao.',
  }),
  makeMeta('annihilape', {
    ability: 'Defiant', item: 'Leftovers', teraType: 'Fire', preset: 'phys-bulky',
    moves: ['Rage Fist', 'Drain Punch', 'Bulk Up', 'Protect'],
    category: 'standard', roles: ['physical', 'setup', 'antiintimidate'],
    note: 'Rage Fist scales with every hit taken; pairs dangerously with Maushold.',
  }),
  makeMeta('sneasler', {
    ability: 'Unburden', item: 'Focus Sash', teraType: 'Stellar', preset: 'phys-fast',
    moves: ['Dire Claw', 'Close Combat', 'Fake Out', 'Protect'],
    category: 'standard', roles: ['physical', 'fakeout'],
    note: 'Fast Fake Out + Dire Claw status roulette + Unburden speed surge.',
  }),
  makeMeta('primarina', {
    ability: 'Liquid Voice', item: 'Throat Spray', teraType: 'Grass', preset: 'spec-bulky',
    moves: ['Hyper Voice', 'Moonblast', 'Haze', 'Protect'],
    category: 'standard', roles: ['special', 'haze'],
    note: 'Sound-based Water spread Hyper Voice + Haze to stop Dondozo/setup.',
  }),
  makeMeta('ironhands', {
    ability: 'Quark Drive', item: 'Assault Vest', teraType: 'Bug', preset: 'phys-bulky',
    moves: ['Fake Out', 'Drain Punch', 'Wild Charge', 'Heavy Slam'],
    category: 'standard', roles: ['fakeout', 'physical', 'bulky'],
    note: 'Massive HP + Assault Vest makes it brutally hard to remove in 1 hit.',
  }),
  makeMeta('sinistcha', {
    ability: 'Hospitality', item: 'Sitrus Berry', teraType: 'Water', preset: 'def-support',
    moves: ['Matcha Gotcha', 'Shadow Ball', 'Rage Powder', 'Trick Room'],
    category: 'standard', roles: ['redirection', 'trickroom', 'support'],
    note: 'Heals partner 25% on switch-in + Rage Powder + Trick Room.',
  }),
  makeMeta('dondozo', {
    ability: 'Unaware', item: 'Leftovers', teraType: 'Grass', preset: 'phys-bulky',
    moves: ['Wave Crash', 'Order Up', 'Earthquake', 'Protect'],
    category: 'standard', roles: ['physical', 'bulky'],
    note: 'Unaware ignores your boosts; Commander (+2 all stats) demands Haze/Clear Smog.',
  }),

  // === RESTRICTED VGC STAPLES (REG G / I) ===
  makeMeta('calyrexshadow', {
    ability: 'As One (Spectrier)', item: 'Focus Sash', teraType: 'Ghost', preset: 'spec-fast',
    moves: ['Astral Barrage', 'Psychic', 'Nasty Plot', 'Protect'],
    category: 'restricted', roles: ['special', 'setup', 'wallbreaker'],
    note: '150 Spe + 165 SpA spread Astral Barrage; demands Dark/Normal resists & Wide Guard.',
  }),
  makeMeta('calyrexice', {
    ability: 'As One (Glastrier)', item: 'Clear Amulet', teraType: 'Fire', preset: 'tr-phys',
    moves: ['Glacial Lance', 'High Horsepower', 'Trick Room', 'Protect'],
    category: 'restricted', roles: ['physical', 'trickroom', 'bulky'],
    note: 'Clear Amulet blocks Intimidate; massive bulk + Glacial Lance spread.',
  }),
  makeMeta('miraidon', {
    ability: 'Hadron Engine', item: 'Choice Specs', teraType: 'Fairy', preset: 'spec-fast',
    moves: ['Electro Drift', 'Draco Meteor', 'Dazzling Gleam', 'Volt Switch'],
    category: 'restricted', roles: ['special', 'terrain', 'wallbreaker'],
    note: 'Hadron Engine + Choice Specs Electro Drift nukes nearly anything non-Ground.',
  }),
  makeMeta('koraidon', {
    ability: 'Orichalcum Pulse', item: 'Clear Amulet', teraType: 'Fire', preset: 'phys-fast',
    moves: ['Collision Course', 'Flare Blitz', 'Flame Charge', 'Protect'],
    category: 'restricted', roles: ['physical', 'weather', 'wallbreaker'],
    note: 'Sets Sun + Clear Amulet blocks Intimidate; 135 Spe nuke.',
  }),
  makeMeta('kyogre', {
    ability: 'Drizzle', item: 'Mystic Water', teraType: 'Water', preset: 'spec-bulky',
    moves: ['Water Spout', 'Origin Pulse', 'Ice Beam', 'Protect'],
    category: 'restricted', roles: ['special', 'weather', 'wallbreaker'],
    note: 'Rain Water Spout obliterates teams lacking Water immunities/Wide Guard.',
  }),
  makeMeta('zamazentacrowned', {
    ability: 'Dauntless Shield', item: 'Rusted Shield', teraType: 'Dragon', preset: 'def-support',
    moves: ['Body Press', 'Heavy Slam', 'Wide Guard', 'Protect'],
    category: 'restricted', roles: ['physical', 'wideguard', 'bulky'],
    note: 'Insane Defense Body Press + Wide Guard walls spread-move restricted teams.',
  }),
  makeMeta('terapagos', {
    ability: 'Tera Shift', item: 'Leftovers', teraType: 'Stellar', preset: 'spec-bulky',
    moves: ['Tera Starstorm', 'Earth Power', 'Calm Mind', 'Protect'],
    category: 'restricted', roles: ['special', 'setup', 'bulky'],
    note: 'Tera Shell halves first hit at full HP; Calm Mind snowballs quickly.',
  }),

  // === TRICKY ABILITY / ITEM EDGE-CASE COMBOS ===
  makeMeta('magnezone', {
    metaId: 'magnezone-balloon',
    label: 'Magnezone (Air Balloon)',
    ability: 'Sturdy', item: 'Air Balloon', teraType: 'Flying', preset: 'spec-bulky',
    moves: ['Thunderbolt', 'Flash Cannon', 'Body Press', 'Protect'],
    category: 'edgecase', roles: ['special', 'bulky'],
    note: 'Air Balloon removes its 4x Ground weakness until popped; Sturdy prevents 1-shot.',
  }),
  makeMeta('magnezone', {
    metaId: 'magnezone-levitate',
    label: 'Magnezone (Levitate / Magnet Rise)',
    ability: 'Levitate', item: 'Assault Vest', teraType: 'Steel', preset: 'spec-bulky',
    moves: ['Thunderbolt', 'Flash Cannon', 'Volt Switch', 'Body Press'],
    category: 'edgecase', roles: ['special', 'bulky'],
    note: 'Edge-case test: Ground-immune Steel/Electric (Magnet Rise / Skill Swap / Levitate) — only weak to Fire & Fighting!',
  }),
  makeMeta('heatran', {
    metaId: 'heatran-balloon',
    label: 'Heatran (Flash Fire + Air Balloon)',
    ability: 'Flash Fire', item: 'Air Balloon', teraType: 'Grass', preset: 'spec-bulky',
    moves: ['Heat Wave', 'Earth Power', 'Flash Cannon', 'Protect'],
    category: 'edgecase', roles: ['special', 'bulky'],
    note: 'Immune to Fire, Poison, AND Ground while Balloon is intact.',
  }),
  makeMeta('gholdengo', {
    metaId: 'gholdengo-balloon',
    label: 'Gholdengo (Good as Gold + Air Balloon)',
    ability: 'Good as Gold', item: 'Air Balloon', teraType: 'Steel', preset: 'spec-bulky',
    moves: ['Make It Rain', 'Shadow Ball', 'Nasty Plot', 'Protect'],
    category: 'edgecase', roles: ['special', 'statusimmune'],
    note: 'Blocks all Status moves AND dodges Ground until popped.',
  }),
  makeMeta('gastrodon', {
    metaId: 'gastrodon-stormdrain',
    label: 'Gastrodon (Storm Drain)',
    ability: 'Storm Drain', item: 'Sitrus Berry', teraType: 'Fire', preset: 'def-support',
    moves: ['Earth Power', 'Ice Beam', 'Yawn', 'Protect'],
    category: 'edgecase', roles: ['waterimmune', 'bulky'],
    note: 'Redirects & absorbs Water moves; only weak to Grass (unless Tera Fire!).',
  }),
  makeMeta('porygon2', {
    metaId: 'porygon2-eviolite',
    label: 'Porygon2 (Eviolite TR Setter)',
    ability: 'Download', item: 'Eviolite', teraType: 'Flying', preset: 'tr-spec',
    moves: ['Tera Blast', 'Ice Beam', 'Trick Room', 'Recover'],
    category: 'edgecase', roles: ['trickroom', 'bulky'],
    note: 'Eviolite gives 1.5x Def & SpD; nearly impossible to OHKO without strong Fighting STAB.',
  }),
  makeMeta('orthworm', {
    metaId: 'orthworm-eartheater',
    label: 'Orthworm (Earth Eater)',
    ability: 'Earth Eater', item: 'Sitrus Berry', teraType: 'Fire', preset: 'def-support',
    moves: ['Body Press', 'Heavy Slam', 'Iron Defense', 'Shed Tail'],
    category: 'edgecase', roles: ['bulky', 'groundimmune'],
    note: 'Earth Eater heals from Ground moves; Steel typing only weak to Fire & Fighting.',
  }),
  makeMeta('dachsbun', {
    metaId: 'dachsbun-wbb',
    label: 'Dachsbun (Well-Baked Body)',
    ability: 'Well-Baked Body', item: 'Leftovers', teraType: 'Steel', preset: 'def-support',
    moves: ['Body Press', 'Play Rough', 'Snarl', 'Protect'],
    category: 'edgecase', roles: ['bulky'],
    note: 'Fire hits give +2 Defense instead of damage; destroys Fire-reliant teams.',
  }),
];

export const SAMPLE_TEAMS = {
  'draft-4': {
    name: '4-Slot Core Draft (2 Open Slots)',
    desc: 'Classic Incineroar + Rillaboom + Flutter Mane + Urshifu core with 2 open slots to test recommendations.',
    members: [
      VGC_META_POOL.find((m) => m.metaId === 'incineroar'),
      VGC_META_POOL.find((m) => m.metaId === 'rillaboom'),
      VGC_META_POOL.find((m) => m.metaId === 'fluttermane'),
      VGC_META_POOL.find((m) => m.metaId === 'urshifurapidstrike'),
    ].filter(Boolean),
  },
  'rain-6': {
    name: 'Rain Archaludon Balance (6/6)',
    desc: 'Drizzle Pelipper + Stamina Archaludon + Urshifu-Rapid-Strike core.',
    members: [
      VGC_META_POOL.find((m) => m.metaId === 'pelipper'),
      VGC_META_POOL.find((m) => m.metaId === 'archaludon'),
      VGC_META_POOL.find((m) => m.metaId === 'urshifurapidstrike'),
      VGC_META_POOL.find((m) => m.metaId === 'rillaboom'),
      VGC_META_POOL.find((m) => m.metaId === 'incineroar'),
      VGC_META_POOL.find((m) => m.metaId === 'fluttermane'),
    ].filter(Boolean),
  },
  'sun-tr-6': {
    name: 'Sun / Trick Room Offense (6/6)',
    desc: 'Fast Sun (Whimsicott/Chi-Yu/Flutter) + hard Trick Room mode (Farigiraf/Torkoal/Ursaluna-BM).',
    members: [
      VGC_META_POOL.find((m) => m.metaId === 'torkoal'),
      VGC_META_POOL.find((m) => m.metaId === 'fluttermane'),
      VGC_META_POOL.find((m) => m.metaId === 'chiyu'),
      VGC_META_POOL.find((m) => m.metaId === 'farigiraf'),
      VGC_META_POOL.find((m) => m.metaId === 'ursalunabloodmoon'),
      VGC_META_POOL.find((m) => m.metaId === 'whimsicott'),
    ].filter(Boolean),
  },
};

export const SAMPLE_OPPONENT_TEAMS = {
  'opp-balance': {
    name: 'VGC Goodstuffs Balance (6)',
    members: [
      VGC_META_POOL.find((m) => m.metaId === 'incineroar'),
      VGC_META_POOL.find((m) => m.metaId === 'amoonguss'),
      VGC_META_POOL.find((m) => m.metaId === 'urshifurapidstrike'),
      VGC_META_POOL.find((m) => m.metaId === 'ragingbolt'),
      VGC_META_POOL.find((m) => m.metaId === 'landorus'),
      VGC_META_POOL.find((m) => m.metaId === 'fluttermane'),
    ].filter(Boolean),
  },
  'opp-edge': {
    name: 'Trick Room + Air Balloon Walls (6)',
    members: [
      VGC_META_POOL.find((m) => m.metaId === 'magnezone-balloon'),
      VGC_META_POOL.find((m) => m.metaId === 'heatran-balloon'),
      VGC_META_POOL.find((m) => m.metaId === 'farigiraf'),
      VGC_META_POOL.find((m) => m.metaId === 'ursalunabloodmoon'),
      VGC_META_POOL.find((m) => m.metaId === 'gastrodon-stormdrain'),
      VGC_META_POOL.find((m) => m.metaId === 'porygon2-eviolite'),
    ].filter(Boolean),
  },
  'opp-calyrex': {
    name: 'Reg G Calyrex-Shadow Hyper Offense (6)',
    members: [
      VGC_META_POOL.find((m) => m.metaId === 'calyrexshadow'),
      VGC_META_POOL.find((m) => m.metaId === 'incineroar'),
      VGC_META_POOL.find((m) => m.metaId === 'rillaboom'),
      VGC_META_POOL.find((m) => m.metaId === 'urshifurapidstrike'),
      VGC_META_POOL.find((m) => m.metaId === 'tornadus'),
      VGC_META_POOL.find((m) => m.metaId === 'chiyu'),
    ].filter(Boolean),
  },
};
