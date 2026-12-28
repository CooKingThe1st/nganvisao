import { getSpecies } from './dexIndex.js';

const ULTRA_BEASTS = new Set([
  'nihilego', 'buzzwole', 'pheromosa', 'xurkitree', 'celesteela', 'kartana',
  'guzzlord', 'poipole', 'naganadel', 'stakataka', 'blacephalon',
]);

const MOON_STONE_FAMILY = new Set([
  'nidoranf', 'nidorina', 'nidoqueen', 'nidoranm', 'nidorino', 'nidoking',
  'cleffa', 'clefairy', 'clefable', 'igglybuff', 'jigglypuff', 'wigglytuff',
  'skitty', 'delcatty', 'munna', 'musharna',
]);

const SCRIPTED_NOTES = {
  ogerpon: 'Scripted story encounter in The Teal Mask (guaranteed catch after battle).',
  ogerponwellspring: 'Scripted story encounter in The Teal Mask (guaranteed catch after battle).',
  ogerponhearthflame: 'Scripted story encounter in The Teal Mask (guaranteed catch after battle).',
  ogerponcornerstone: 'Scripted story encounter in The Teal Mask (guaranteed catch after battle).',
  terapagos: 'Scripted story encounter in The Indigo Disk (guaranteed catch after battle).',
  ursalunabloodmoon: 'Unique fixed encounter in The Teal Mask (guaranteed catch after defeat; cannot evolve from Ursaring).',
  eternatus: 'Scripted story encounter in Sword & Shield (guaranteed catch).',
  pecharunt: 'Mythical epilogue encounter in Scarlet & Violet (guaranteed catch).',
  kubfu: 'Gift Pokémon in Sword & Shield / Snacksworth legendary in Scarlet & Violet (CR 3).',
  urshifu: 'Evolves from Kubfu (not normally caught wild).',
  urshifurapidstrike: 'Evolves from Kubfu (not normally caught wild).',
};

export function getBallSpriteUrl(ballSlug) {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${ballSlug}.png`;
}

export function getCatchDifficulty(cr) {
  if (cr <= 10) return { label: 'Ultra Rare', tone: 'danger' };
  if (cr <= 45) return { label: 'Hard', tone: 'warn' };
  if (cr <= 120) return { label: 'Moderate', tone: 'info' };
  return { label: 'Easy', tone: 'good' };
}

function estimateWildMaxHp(sp, level) {
  const baseHp = sp?.bs?.[0] || 80;
  if (sp?.id === 'shedinja') return 1;
  return Math.floor(((2 * baseHp + 15) * level) / 100) + level + 10;
}

/**
 * Official Gen 8/9 Catch Probability calculation.
 * Uses exact Gen 9 HP factor, low-level bonus (Lv <= 13), 4-shake check (b = floor(65536 / (255 / a)^0.1875)),
 * and guaranteed capture strictly when modified catch rate a >= 255.
 */
export function calcGen9Probability({
  catchRate,
  maxHp = 150,
  hpMode = '100',
  statusMult = 1.0,
  ballMult = 1.0,
  heavyAdditive = 0,
  targetLevel = 50,
}) {
  const effectiveCr = Math.max(1, Math.min(255, catchRate + heavyAdditive));

  let curHp = maxHp;
  if (hpMode === '50') curHp = Math.max(1, Math.floor(maxHp * 0.5));
  else if (hpMode === '20') curHp = Math.max(1, Math.floor(maxHp * 0.2));
  else if (hpMode === '1hp') curHp = 1;

  const hpFactor = (3 * maxHp - 2 * curHp) / (3 * maxHp);

  // Gen 9 low-level bonus for wild Pokémon Lv <= 13
  const lowLvBonus = targetLevel <= 13 ? Math.max(1, (36 - 2 * targetLevel) / 10) : 1;

  const a = hpFactor * effectiveCr * ballMult * statusMult * lowLvBonus;
  const aRounded = Math.round(a * 10) / 10;

  if (a >= 255) {
    return { pct: 100, prob: 1, avgThrows: 1, throws90: 1, guaranteed: true, aValue: aRounded };
  }

  const b = Math.floor(65536 / Math.pow(255 / Math.max(0.01, a), 0.1875));
  const prob = Math.max(0.0001, Math.min(1, Math.pow(b / 65536, 4)));
  const pct = Math.round(prob * 1000) / 10;
  const avgThrows = Math.round((1 / prob) * 10) / 10;
  const throws90 = Math.max(1, Math.ceil(Math.log(0.1) / Math.log(1 - prob)));

  return { pct, prob, avgThrows, throws90, guaranteed: false, aValue: aRounded };
}

/**
 * Returns the full ancestor evolution chain leading up to `speciesOrId`
 * (e.g., Magnemite -> Magneton -> Magnezone) with each stage's official catch rate.
 */
export function getEvolutionCatchChain(speciesOrId) {
  const sp = typeof speciesOrId === 'string' ? getSpecies(speciesOrId) : speciesOrId;
  if (!sp) return { stages: [], easiestStage: null, hasEasierPrevo: false };

  const preIds = Array.isArray(sp.pre) ? sp.pre : [];
  const allSpecies = [
    ...preIds.map((id) => getSpecies(id)).filter(Boolean),
    sp,
  ];

  const stages = allSpecies.map((s) => ({
    species: s,
    id: s.id,
    name: s.name,
    cr: s.cr ?? 45,
    difficulty: getCatchDifficulty(s.cr ?? 45),
    isCurrent: s.id === sp.id,
  }));

  let easiestStage = stages[0] || null;
  for (const st of stages) {
    if (!easiestStage || st.cr > easiestStage.cr) {
      easiestStage = st;
    }
  }

  const hasEasierPrevo = Boolean(
    easiestStage && !easiestStage.isCurrent && easiestStage.cr > (sp.cr ?? 45)
  );

  return { stages, easiestStage, hasEasierPrevo };
}

/**
 * Evaluates all practical, Apriball, and shiny-collector Poké Balls for a given species + conditions.
 */
export function evaluateCatchBalls(speciesOrId, cond = {}) {
  const sp = typeof speciesOrId === 'string' ? getSpecies(speciesOrId) : speciesOrId;
  if (!sp) return null;

  const cr = sp.cr ?? 45;
  const wt = sp.wt ?? 50;
  const baseSpe = sp.bs?.[5] ?? 70;
  const types = sp.types || [];
  const isUB = ULTRA_BEASTS.has(sp.id);

  // Realistic clean defaults: Turn 1, Full HP, No Status, Lv.50 vs Lv.50
  const hpMode = cond.hpMode || '100'; // '100' | '50' | '20' | '1hp'
  const status = cond.status || 'none'; // 'none' | 'para' | 'sleep'
  const turn = Math.max(1, Math.min(30, Number(cond.turn) || 1));
  const isNightOrCave = Boolean(cond.isNightOrCave);
  const isInWater = Boolean(cond.isInWater);
  const alreadyCaught = Boolean(cond.alreadyCaught);
  const targetLevel = Math.max(1, Math.min(100, Number(cond.targetLevel) || 50));
  const yourLevel = Math.max(1, Math.min(100, Number(cond.yourLevel) || 50));

  const maxHp = estimateWildMaxHp(sp, targetLevel);
  const statusMult = status === 'sleep' ? 2.5 : status === 'para' ? 1.5 : 1.0;

  // Heavy Ball additive modifier (Gen 7-9)
  const heavyAdditive = wt >= 300 ? 30 : wt >= 200 ? 20 : wt >= 100 ? 0 : -20;

  // Level Ball multiplier
  let levelMult = 1;
  if (yourLevel >= targetLevel * 4) levelMult = 8;
  else if (yourLevel >= targetLevel * 2) levelMult = 4;
  else if (yourLevel > targetLevel) levelMult = 2;

  // Nest Ball multiplier (Gen 9: Lv 1-29 only, capped at 3.8x)
  const nestMult = targetLevel <= 29
    ? Math.min(3.8, Math.max(1, Math.round(((41 - targetLevel) / 10) * 10) / 10))
    : 1;

  // Timer Ball multiplier (Gen 5-9: 1 + floor((turns-1)*1229)/4096, capped at 4x on Turn 11+)
  const timerMult = Math.min(4, Math.round((1 + Math.floor((turn - 1) * 1229) / 4096) * 100) / 100);

  // Quick Ball honesty check:
  // On Turn 1, Quick Ball gets 5x ONLY at Full HP & No Status (you cannot weaken/sleep before Turn 1 throw).
  const quickIsTurn1 = turn === 1;
  const quickForcedFullHp = quickIsTurn1 && (hpMode !== '100' || status !== 'none');

  const rawBalls = [
    {
      id: 'quick-ball',
      name: 'Quick Ball',
      category: 'practical',
      mult: quickIsTurn1 ? 5 : 1,
      active: quickIsTurn1,
      forceFullHpNoStatus: quickIsTurn1,
      note: quickForcedFullHp
        ? '5x Turn 1 opener (always evaluated at Full HP, no status)'
        : quickIsTurn1
          ? '5x on Turn 1 (Full HP, no status)'
          : 'Drops to 1x after Turn 1',
    },
    {
      id: 'dream-ball',
      name: 'Dream Ball',
      category: 'apriball',
      mult: status === 'sleep' ? 4 : 1,
      active: status === 'sleep',
      note: status === 'sleep' ? '4x while target is Asleep!' : '4x if target is Asleep (currently 1x)',
    },
    {
      id: 'fast-ball',
      name: 'Fast Ball',
      category: 'apriball',
      mult: baseSpe >= 100 ? 4 : 1,
      active: baseSpe >= 100,
      note: baseSpe >= 100 ? `4x because Base Speed is ${baseSpe} (≥100)` : `Needs Base Speed ≥100 (this is ${baseSpe})`,
    },
    {
      id: 'net-ball',
      name: 'Net Ball',
      category: 'practical',
      mult: types.includes('Water') || types.includes('Bug') ? 3.5 : 1,
      active: types.includes('Water') || types.includes('Bug'),
      note: types.includes('Water') || types.includes('Bug') ? '3.5x vs Water & Bug types' : 'Only 3.5x vs Water/Bug',
    },
    {
      id: 'dusk-ball',
      name: 'Dusk Ball',
      category: 'practical',
      mult: isNightOrCave ? 3 : 1,
      active: isNightOrCave,
      note: isNightOrCave ? '3x at Night or inside Caves' : 'Enable Night / Cave for 3x',
    },
    {
      id: 'repeat-ball',
      name: 'Repeat Ball',
      category: 'practical',
      mult: alreadyCaught ? 3.5 : 1,
      active: alreadyCaught,
      note: alreadyCaught ? '3.5x (species already in Pokédex)' : 'Enable Already Caught for 3.5x',
    },
    {
      id: 'dive-ball',
      name: 'Dive Ball',
      category: 'practical',
      mult: isInWater ? 3.5 : 1,
      active: isInWater,
      note: isInWater ? '3.5x in Water / Surfing encounters' : 'Enable In Water for 3.5x',
    },
    {
      id: 'timer-ball',
      name: 'Timer Ball',
      category: 'practical',
      mult: timerMult,
      active: turn >= 5,
      note: `Turn ${turn}: ${timerMult}x (reaches 4x on Turn 11+)`,
    },
    {
      id: 'level-ball',
      name: 'Level Ball',
      category: 'apriball',
      mult: levelMult,
      active: levelMult >= 2,
      note: levelMult > 1 ? `${levelMult}x (Your Lv.${yourLevel} vs Lv.${targetLevel})` : `1x (needs Your Lv > Foe Lv.${targetLevel})`,
    },
    {
      id: 'heavy-ball',
      name: 'Heavy Ball',
      category: 'apriball',
      mult: 1,
      heavyAdditive,
      active: heavyAdditive > 0,
      note: `${wt} kg → ${heavyAdditive >= 0 ? `+${heavyAdditive}` : heavyAdditive} flat catch rate`,
    },
    {
      id: 'nest-ball',
      name: 'Nest Ball',
      category: 'practical',
      mult: nestMult,
      active: nestMult > 1.5,
      note: nestMult > 1 ? `${nestMult}x at Lv.${targetLevel}` : 'Only boosts wild targets Lv.1–29',
    },
    {
      id: 'moon-ball',
      name: 'Moon Ball',
      category: 'apriball',
      mult: MOON_STONE_FAMILY.has(sp.id) ? 4 : 1,
      active: MOON_STONE_FAMILY.has(sp.id),
      note: MOON_STONE_FAMILY.has(sp.id) ? '4x Moon Stone family!' : '1x (Popular Shiny Collector Apriball)',
    },
    {
      id: 'ultra-ball',
      name: 'Ultra Ball',
      category: 'practical',
      mult: 2,
      active: true,
      note: 'Reliable 2x in any condition',
    },
    {
      id: 'great-ball',
      name: 'Great Ball',
      category: 'practical',
      mult: 1.5,
      active: false,
      note: 'Standard 1.5x',
    },
    {
      id: 'luxury-ball',
      name: 'Luxury Ball',
      category: 'aesthetic',
      mult: 1,
      active: false,
      note: '1x — Shiny hunter favorite (boosts friendship)',
    },
    {
      id: 'premier-ball',
      name: 'Premier Ball',
      category: 'aesthetic',
      mult: 1,
      active: false,
      note: '1x — Clean white shiny collector ball',
    },
    {
      id: 'poke-ball',
      name: 'Poké Ball',
      category: 'aesthetic',
      mult: 1,
      active: false,
      note: '1x classic baseline',
    },
    {
      id: 'beast-ball',
      name: 'Beast Ball',
      category: 'aesthetic',
      mult: isUB ? 5 : 0.1,
      active: isUB,
      note: isUB ? '5x vs Ultra Beasts!' : '0.1x — Extreme prestige shiny hunt challenge',
    },
  ];

  const evaluated = rawBalls.map((b) => {
    const calc = calcGen9Probability({
      catchRate: cr,
      maxHp,
      hpMode: b.forceFullHpNoStatus ? '100' : hpMode,
      statusMult: b.forceFullHpNoStatus ? 1.0 : statusMult,
      ballMult: isUB && b.id !== 'beast-ball' ? 0.1 : b.mult,
      heavyAdditive: b.heavyAdditive || 0,
      targetLevel,
    });
    return {
      ...b,
      sprite: getBallSpriteUrl(b.id),
      ...calc,
    };
  });

  // Sort by Catch % desc, then practical before rare Apriball, then higher raw aValue
  evaluated.sort((a, b) => {
    if (b.pct !== a.pct) return b.pct - a.pct;
    const catRank = { practical: 2, apriball: 1, aesthetic: 0 };
    if ((catRank[b.category] || 0) !== (catRank[a.category] || 0)) {
      return (catRank[b.category] || 0) - (catRank[a.category] || 0);
    }
    return (b.aValue || 0) - (a.aValue || 0);
  });

  const bestPractical = evaluated.find((b) => b.category === 'practical') || evaluated[0];
  const bestOverall = evaluated[0];
  const luxuryBall = evaluated.find((b) => b.id === 'luxury-ball');
  const evoChain = getEvolutionCatchChain(sp);

  return {
    species: sp,
    catchRate: cr,
    weightKg: wt,
    baseSpeed: baseSpe,
    difficulty: getCatchDifficulty(cr),
    scriptedNote: SCRIPTED_NOTES[sp.id] || null,
    evoChain,
    bestOverall,
    bestPractical,
    luxuryBall,
    balls: evaluated,
  };
}

/**
 * Compact one-glance catch summary for Draft Assistant cards & Slot Editor.
 * Highlights easier pre-evolution catch rates whenever applicable!
 */
export function getQuickCatchSummary(speciesOrId) {
  const sp = typeof speciesOrId === 'string' ? getSpecies(speciesOrId) : speciesOrId;
  if (!sp) return null;

  const evoChain = getEvolutionCatchChain(sp);
  // Show best ball for the EASIEST huntable stage (or current species if base/standalone)
  const targetSp = evoChain.hasEasierPrevo ? evoChain.easiestStage.species : sp;
  const cr = sp.cr ?? 45;
  const targetCr = targetSp.cr ?? cr;
  const wt = targetSp.wt ?? 50;
  const baseSpe = targetSp.bs?.[5] ?? 70;
  const types = targetSp.types || [];

  let bestBallId = 'quick-ball';
  let bestBallName = 'Quick T1 / Dusk / Timer';

  if (ULTRA_BEASTS.has(targetSp.id)) {
    bestBallId = 'beast-ball';
    bestBallName = 'Beast Ball (5x)';
  } else if (types.includes('Water') || types.includes('Bug')) {
    bestBallId = 'net-ball';
    bestBallName = 'Net Ball (3.5x)';
  } else if (baseSpe >= 100) {
    bestBallId = 'fast-ball';
    bestBallName = 'Quick T1 / Fast (4x)';
  } else if (wt >= 200) {
    bestBallId = 'heavy-ball';
    bestBallName = 'Quick T1 / Heavy';
  } else if (targetCr >= 150) {
    bestBallId = 'quick-ball';
    bestBallName = 'Quick Ball (T1)';
  } else {
    bestBallId = 'dusk-ball';
    bestBallName = 'Quick T1 / Dusk / Timer';
  }

  return {
    catchRate: cr,
    difficulty: getCatchDifficulty(cr),
    bestBallId,
    bestBallName,
    ballSprite: getBallSpriteUrl(bestBallId),
    bestPrevo: evoChain.hasEasierPrevo ? evoChain.easiestStage : null,
  };
}
