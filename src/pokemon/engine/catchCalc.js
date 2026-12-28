import { getSpecies, toId } from './dexIndex.js';

const ULTRA_BEASTS = new Set([
  'nihilego', 'buzzwole', 'pheromosa', 'xurkitree', 'celesteela', 'kartana',
  'guzzlord', 'poipole', 'naganadel', 'stakataka', 'blacephalon',
]);

const MOON_STONE_FAMILY = new Set([
  'nidoranf', 'nidorina', 'nidoqueen', 'nidoranm', 'nidorino', 'nidoking',
  'cleffa', 'clefairy', 'clefable', 'igglybuff', 'jigglypuff', 'wigglytuff',
  'skitty', 'delcatty', 'munna', 'musharna',
]);

export function getBallSpriteUrl(ballSlug) {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${ballSlug}.png`;
}

export function getCatchDifficulty(cr) {
  if (cr <= 5) return { label: 'Ultra Rare', tone: 'danger' };
  if (cr <= 45) return { label: 'Hard', tone: 'warn' };
  if (cr <= 120) return { label: 'Moderate', tone: 'info' };
  return { label: 'Easy', tone: 'good' };
}

/**
 * Gen 8/9 Catch Probability calculation.
 * Returns { pct, prob, avgThrows, throws90, guaranteed }.
 */
function calcGen9Probability({ catchRate, hpRatio, statusMult, ballMult, heavyAdditive = 0 }) {
  const effectiveCr = Math.max(1, Math.min(255, catchRate + heavyAdditive));
  const hpFactor = (3 - 2 * hpRatio) / 3;
  const a = hpFactor * effectiveCr * ballMult * statusMult;

  if (a >= 255) {
    return { pct: 100, prob: 1, avgThrows: 1, throws90: 1, guaranteed: true };
  }

  const b = Math.floor(65536 / Math.pow(255 / Math.max(0.01, a), 0.1875));
  const prob = Math.max(0.0001, Math.min(1, Math.pow(b / 65536, 4)));
  const pct = Math.round(prob * 1000) / 10;
  const avgThrows = Math.round((1 / prob) * 10) / 10;
  const throws90 = Math.max(1, Math.ceil(Math.log(0.1) / Math.log(1 - prob)));

  return { pct, prob, avgThrows, throws90, guaranteed: false };
}

/**
 * Evaluates all practical & collector Poké Balls for a given species + encounter conditions.
 */
export function evaluateCatchBalls(speciesOrId, cond = {}) {
  const sp = typeof speciesOrId === 'string' ? getSpecies(speciesOrId) : speciesOrId;
  if (!sp) return null;

  const cr = sp.cr ?? 45;
  const wt = sp.wt ?? 50;
  const baseSpe = sp.bs?.[5] ?? 70;
  const types = sp.types || [];
  const isUB = ULTRA_BEASTS.has(sp.id);

  // Condition defaults: False Swipe (1 HP) + Sleep is standard shiny-hunting setup
  const hpMode = cond.hpMode || '1hp'; // '100' | '50' | '20' | '1hp'
  const status = cond.status || 'sleep'; // 'none' | 'para' | 'sleep'
  const turn = Math.max(1, Math.min(30, Number(cond.turn) || 1));
  const isNightOrCave = Boolean(cond.isNightOrCave);
  const isInWater = Boolean(cond.isInWater);
  const alreadyCaught = Boolean(cond.alreadyCaught);
  const targetLevel = Math.max(1, Math.min(100, Number(cond.targetLevel) || 50));
  const yourLevel = Math.max(1, Math.min(100, Number(cond.yourLevel) || 100));

  const hpRatio = hpMode === '100' ? 1 : hpMode === '50' ? 0.5 : hpMode === '20' ? 0.2 : 0.01;
  const statusMult = status === 'sleep' ? 2.5 : status === 'para' ? 1.5 : 1.0;

  // Heavy Ball additive modifier (Gen 7-9)
  const heavyAdditive = wt >= 300 ? 30 : wt >= 200 ? 20 : wt >= 100 ? 0 : -20;

  // Level Ball multiplier
  let levelMult = 1;
  if (yourLevel >= targetLevel * 4) levelMult = 8;
  else if (yourLevel >= targetLevel * 2) levelMult = 4;
  else if (yourLevel > targetLevel) levelMult = 2;

  // Nest Ball multiplier
  const nestMult = targetLevel < 30 ? Math.max(1, Math.round(((41 - targetLevel) / 10) * 10) / 10) : 1;

  // Timer Ball multiplier (Gen 5-9: 1 + (turns-1)*0.3, capped at 4x)
  const timerMult = Math.min(4, Math.round((1 + (turn - 1) * 0.3) * 10) / 10);

  const rawBalls = [
    {
      id: 'quick-ball',
      name: 'Quick Ball',
      category: 'practical',
      mult: turn === 1 ? 5 : 1,
      active: turn === 1,
      note: turn === 1 ? '5x on Turn 1 — best opener!' : 'Only 5x on Turn 1 (currently 1x)',
    },
    {
      id: 'dream-ball',
      name: 'Dream Ball',
      category: 'apriball',
      mult: status === 'sleep' ? 4 : 1,
      active: status === 'sleep',
      note: status === 'sleep' ? '4x while target is Asleep (Spore/Yawn)!' : '4x if target is Asleep',
    },
    {
      id: 'fast-ball',
      name: 'Fast Ball',
      category: 'apriball',
      mult: baseSpe >= 100 ? 4 : 1,
      active: baseSpe >= 100,
      note: baseSpe >= 100 ? `4x because Base Speed is ${baseSpe} (≥100)!` : `Needs Base Speed ≥100 (this is ${baseSpe})`,
    },
    {
      id: 'net-ball',
      name: 'Net Ball',
      category: 'practical',
      mult: types.includes('Water') || types.includes('Bug') ? 3.5 : 1,
      active: types.includes('Water') || types.includes('Bug'),
      note: types.includes('Water') || types.includes('Bug') ? '3.5x vs Water & Bug types!' : 'Only 3.5x vs Water/Bug',
    },
    {
      id: 'dusk-ball',
      name: 'Dusk Ball',
      category: 'practical',
      mult: isNightOrCave ? 3 : 1,
      active: isNightOrCave,
      note: isNightOrCave ? '3x at Night or inside Caves!' : 'Toggle Night/Cave for 3x',
    },
    {
      id: 'repeat-ball',
      name: 'Repeat Ball',
      category: 'practical',
      mult: alreadyCaught ? 3.5 : 1,
      active: alreadyCaught,
      note: alreadyCaught ? '3.5x (species already in Pokédex)!' : 'Toggle Already Caught for 3.5x',
    },
    {
      id: 'dive-ball',
      name: 'Dive Ball',
      category: 'practical',
      mult: isInWater ? 3.5 : 1,
      active: isInWater,
      note: isInWater ? '3.5x in Water / Surfing encounters!' : 'Toggle In Water for 3.5x',
    },
    {
      id: 'timer-ball',
      name: 'Timer Ball',
      category: 'practical',
      mult: timerMult,
      active: turn >= 5,
      note: `Turn ${turn}: ${timerMult}x (caps at 4x on Turn 11+)`,
    },
    {
      id: 'level-ball',
      name: 'Level Ball',
      category: 'apriball',
      mult: levelMult,
      active: levelMult >= 2,
      note: levelMult > 1 ? `${levelMult}x (Your Lv.${yourLevel} vs Lv.${targetLevel})` : `1x (needs higher level than Lv.${targetLevel})`,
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
      note: nestMult > 1 ? `${nestMult}x at Lv.${targetLevel}` : 'Only boosts targets under Lv.30',
    },
    {
      id: 'moon-ball',
      name: 'Moon Ball',
      category: 'apriball',
      mult: MOON_STONE_FAMILY.has(sp.id) ? 4 : 1,
      active: MOON_STONE_FAMILY.has(sp.id),
      note: MOON_STONE_FAMILY.has(sp.id) ? '4x Moon Stone family!' : '1x (Top Shiny Collector Apriball)',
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
      hpRatio,
      statusMult,
      ballMult: isUB && b.id !== 'beast-ball' ? 0.1 : b.mult,
      heavyAdditive: b.heavyAdditive || 0,
    });
    return {
      ...b,
      sprite: getBallSpriteUrl(b.id),
      ...calc,
    };
  });

  // Sort best odds first (tie-break: shop-practical before rare Apriball, then higher mult)
  evaluated.sort((a, b) => {
    if (b.pct !== a.pct) return b.pct - a.pct;
    const catRank = { practical: 2, apriball: 1, aesthetic: 0 };
    return (catRank[b.category] || 0) - (catRank[a.category] || 0);
  });

  const bestPractical = evaluated.find((b) => b.category === 'practical') || evaluated[0];
  const bestOverall = evaluated[0];
  const luxuryBall = evaluated.find((b) => b.id === 'luxury-ball');

  return {
    species: sp,
    catchRate: cr,
    weightKg: wt,
    baseSpeed: baseSpe,
    difficulty: getCatchDifficulty(cr),
    bestOverall,
    bestPractical,
    luxuryBall,
    balls: evaluated,
  };
}

/**
 * Compact one-glance catch summary for Draft Assistant cards & Slot Editor.
 * Evaluates standard optimal practical catch setup (1 HP + Sleep, Night/Cave or Turn 1).
 */
export function getQuickCatchSummary(speciesOrId) {
  const sp = typeof speciesOrId === 'string' ? getSpecies(speciesOrId) : speciesOrId;
  if (!sp) return null;

  const cr = sp.cr ?? 45;
  const wt = sp.wt ?? 50;
  const baseSpe = sp.bs?.[5] ?? 70;
  const types = sp.types || [];

  // Pick the signature best ball tip for this species
  let bestBallId = 'dusk-ball';
  let bestBallName = 'Dusk / Timer Ball';
  let mult = 3;

  if (ULTRA_BEASTS.has(sp.id)) {
    bestBallId = 'beast-ball';
    bestBallName = 'Beast Ball (5x)';
    mult = 5;
  } else if (types.includes('Water') || types.includes('Bug')) {
    bestBallId = 'net-ball';
    bestBallName = 'Net Ball (3.5x)';
    mult = 3.5;
  } else if (baseSpe >= 100) {
    bestBallId = 'fast-ball';
    bestBallName = 'Fast Ball (4x) / Quick';
    mult = 4;
  } else if (wt >= 200) {
    bestBallId = 'heavy-ball';
    bestBallName = 'Heavy / Quick Ball';
    mult = 3;
  } else if (cr >= 120) {
    bestBallId = 'quick-ball';
    bestBallName = 'Quick Ball (T1)';
    mult = 5;
  } else {
    bestBallId = 'dusk-ball';
    bestBallName = 'Quick T1 → Dusk/Timer';
    mult = 3;
  }

  const turn1Quick = calcGen9Probability({ catchRate: cr, hpRatio: 1, statusMult: 1, ballMult: 5 });
  const falseSwipeSleep = calcGen9Probability({ catchRate: cr, hpRatio: 0.01, statusMult: 2.5, ballMult: mult });

  return {
    catchRate: cr,
    difficulty: getCatchDifficulty(cr),
    bestBallId,
    bestBallName,
    ballSprite: getBallSpriteUrl(bestBallId),
    turn1QuickPct: turn1Quick.pct,
    optimalPct: falseSwipeSleep.pct,
  };
}
