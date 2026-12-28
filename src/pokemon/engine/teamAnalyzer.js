import {
  ALL_TYPES,
  getLearnsetMoves,
  getMove,
  getSpecies,
  toId,
} from './dexIndex.js';
import { getDefensiveProfile, getRawTypeMultiplier } from './typeChart.js';
import { evaluateMatchup, evaluateMove, resolveMoveType } from './battleCalc.js';
import { VGC_META_POOL } from '../data/vgcMeta.js';

const SPEED_CONTROL_MOVES = new Set(['tailwind', 'trickroom', 'icywind', 'electroweb', 'scaryface', 'thunderwave', 'glare']);
const REDIRECTION_MOVES = new Set(['followme', 'ragepowder', 'spotlight']);
const PROTECT_MOVES = new Set(['protect', 'detect', 'spikyshield', 'kingsshield', 'banefulbunker', 'silktrap', 'burningbulwark', 'obstruct']);
const ANTI_SETUP_MOVES = new Set(['haze', 'clearsmog', 'taunt', 'encore', 'roar', 'whirlwind', 'perishsong']);
const WIDE_GUARD_MOVES = new Set(['wideguard', 'quickguard']);

/**
 * Evaluates a team's VGC utility role checklist.
 */
export function analyzeVgcRoles(team) {
  const members = (team || []).filter(Boolean);
  let physicalCount = 0;
  let specialCount = 0;
  let protectCount = 0;

  const hasRole = {
    speedControl: [],
    fakeOut: [],
    intimidate: [],
    redirection: [],
    antiSetup: [],
    wideGuard: [],
    priority: [],
    groundImmune: [],
  };

  for (const mon of members) {
    const sp = getSpecies(mon.speciesId);
    const abId = toId(mon.ability);
    const moves = (mon.moves || []).map(getMove).filter(Boolean);

    if (abId === 'intimidate') hasRole.intimidate.push(mon.name);

    const defProf = getDefensiveProfile(mon);
    if (defProf.multipliers.Ground === 0) hasRole.groundImmune.push(mon.name);

    let physMoves = 0;
    let specMoves = 0;
    let hasProtect = false;

    for (const m of moves) {
      if (m.cat === 'P') physMoves++;
      if (m.cat === 'S') specMoves++;
      if (PROTECT_MOVES.has(m.id)) hasProtect = true;
      if (SPEED_CONTROL_MOVES.has(m.id)) hasRole.speedControl.push(`${mon.name} (${m.name})`);
      if (m.id === 'fakeout') hasRole.fakeOut.push(mon.name);
      if (REDIRECTION_MOVES.has(m.id)) hasRole.redirection.push(`${mon.name} (${m.name})`);
      if (ANTI_SETUP_MOVES.has(m.id)) hasRole.antiSetup.push(`${mon.name} (${m.name})`);
      if (WIDE_GUARD_MOVES.has(m.id)) hasRole.wideGuard.push(`${mon.name} (${m.name})`);
      if (m.cat !== 'T' && (m.prio || 0) > 0 && m.id !== 'fakeout') hasRole.priority.push(`${mon.name} (${m.name})`);
    }

    if (physMoves > specMoves || (physMoves === specMoves && (sp?.bs[1] || 0) >= (sp?.bs[3] || 0))) {
      physicalCount++;
    } else {
      specialCount++;
    }
    if (hasProtect) protectCount++;
  }

  return {
    teamSize: members.length,
    physicalCount,
    specialCount,
    protectCount,
    checklist: [
      { key: 'speedControl', label: 'Speed Control (Tailwind / TR / Icy Wind)', ok: hasRole.speedControl.length > 0, providers: hasRole.speedControl },
      { key: 'fakeOut', label: 'Fake Out Pressure', ok: hasRole.fakeOut.length > 0, providers: hasRole.fakeOut },
      { key: 'intimidate', label: 'Intimidate / Physical Mitigation', ok: hasRole.intimidate.length > 0, providers: hasRole.intimidate },
      { key: 'redirection', label: 'Redirection (Follow Me / Rage Powder)', ok: hasRole.redirection.length > 0, providers: hasRole.redirection },
      { key: 'priority', label: 'Priority Finisher', ok: hasRole.priority.length > 0, providers: hasRole.priority },
      { key: 'antiSetup', label: 'Anti-Setup (Taunt / Haze / Encore)', ok: hasRole.antiSetup.length > 0, providers: hasRole.antiSetup },
      { key: 'wideGuard', label: 'Wide Guard / Quick Guard', ok: hasRole.wideGuard.length > 0, providers: hasRole.wideGuard },
      { key: 'groundImmune', label: 'Ground Immunity (Switch-in)', ok: hasRole.groundImmune.length > 0, providers: hasRole.groundImmune },
    ],
  };
}

/**
 * Full 18-type defensive + offensive coverage + 171 dual-type wall scanner + Edge-Case Wall scanner.
 */
export function analyzeTypeCoverage(team, options = { doubles: true }) {
  const members = (team || []).filter(Boolean);
  const profiles = members.map((m) => ({ mon: m, profile: getDefensiveProfile(m) }));

  // 1. Defensive matrix across 18 types
  const defensive = ALL_TYPES.map((atkType) => {
    const cells = profiles.map(({ mon, profile }) => ({
      monName: mon.name,
      mult: profile.multipliers[atkType],
      reasons: profile.reasons[atkType] || [],
    }));
    const weakCount = cells.filter((c) => c.mult >= 2).length;
    const quadWeakCount = cells.filter((c) => c.mult >= 4).length;
    const resistCount = cells.filter((c) => c.mult > 0 && c.mult < 1).length;
    const immuneCount = cells.filter((c) => c.mult === 0).length;
    const netScore = (resistCount + immuneCount * 1.5) - (weakCount + quadWeakCount * 0.75);

    let severity = 'ok';
    if (weakCount >= 3 && resistCount + immuneCount === 0) severity = 'critical';
    else if (weakCount >= 2 && resistCount + immuneCount === 0) severity = 'warning';
    else if (weakCount >= 3 && resistCount + immuneCount <= 1) severity = 'warning';

    return { type: atkType, cells, weakCount, quadWeakCount, resistCount, immuneCount, netScore, severity };
  });

  // 2. Offensive coverage across 18 types (from actual movesets!)
  const offensive = ALL_TYPES.map((defType) => {
    const seHits = [];
    const neutralHits = [];

    for (const mon of members) {
      let bestEff = 0;
      let bestMove = null;
      for (const mvName of mon.moves || []) {
        const mv = getMove(mvName);
        if (!mv || mv.cat === 'T') continue;
        const mType = resolveMoveType(mv, mon);
        let eff = getRawTypeMultiplier(mType, [defType]);
        if (mv.id === 'freezedry' && defType === 'Water') eff = 2;
        if (eff > bestEff) {
          bestEff = eff;
          bestMove = { name: mv.name, type: mType, cat: mv.cat, bp: mv.bp };
        }
      }
      if (bestEff >= 2) seHits.push({ monName: mon.name, move: bestMove, eff: bestEff });
      else if (bestEff >= 1) neutralHits.push({ monName: mon.name, move: bestMove, eff: bestEff });
    }

    return {
      type: defType,
      seCount: seHits.length,
      seHits,
      neutralCount: neutralHits.length,
      uncovered: seHits.length === 0,
    };
  });

  // 3. All 171 Dual-Type Pair Wall Scanner (which type combos can your team NOT hit SE or only hit NVE?)
  const dualTypeWalls = [];
  if (members.length > 0) {
    const attackingMoves = [];
    for (const mon of members) {
      for (const mvName of mon.moves || []) {
        const mv = getMove(mvName);
        if (!mv || mv.cat === 'T') continue;
        attackingMoves.push({
          monName: mon.name,
          move: mv,
          type: resolveMoveType(mv, mon),
          abId: toId(mon.ability),
        });
      }
    }

    for (let i = 0; i < ALL_TYPES.length; i++) {
      for (let j = i; j < ALL_TYPES.length; j++) {
        const pair = i === j ? [ALL_TYPES[i]] : [ALL_TYPES[i], ALL_TYPES[j]];
        let maxEff = 0;
        let bestAnswer = null;
        for (const am of attackingMoves) {
          let eff = getRawTypeMultiplier(am.type, pair);
          if (am.move.id === 'freezedry' && pair.includes('Water')) {
            const other = pair.filter((t) => t !== 'Water');
            eff = 2 * (other.length ? getRawTypeMultiplier('Ice', other) : 1);
          }
          if ((am.abId === 'scrappy' || am.abId === 'mindseye') && (am.type === 'Normal' || am.type === 'Fighting') && pair.includes('Ghost')) {
            const other = pair.filter((t) => t !== 'Ghost');
            eff = other.length ? getRawTypeMultiplier(am.type, other) : 1;
          }
          if (eff > maxEff) {
            maxEff = eff;
            bestAnswer = am;
          }
        }
        if (maxEff < 2) {
          dualTypeWalls.push({
            types: pair,
            label: pair.join(' / '),
            maxEff,
            severity: maxEff < 1 ? 'walled' : 'no-se',
            bestAnswer: bestAnswer ? `${bestAnswer.monName}'s ${bestAnswer.move.name}` : 'None',
          });
        }
      }
    }
    dualTypeWalls.sort((a, b) => a.maxEff - b.maxEff || a.types.length - b.types.length);
  }

  // 4. Edge-Case Wall Scanner (Air Balloon Magnezone, Levitate Magnezone, Flash Fire Heatran, etc.)
  const edgeCombos = VGC_META_POOL.filter((m) => m.category === 'edgecase').map((target) => {
    const evals = members.map((mon) => evaluateMatchup(mon, target, options));
    const best = [...evals].sort((a, b) => b.score - a.score)[0] || null;
    const maxDmg = Math.max(0, ...evals.map((e) => e.bestMyMove?.avgPct || 0));
    const anySe = evals.some((e) => (e.bestMyMove?.eff || 0) >= 2 && !e.bestMyMove?.blockedBy);
    const blockedMoves = [];
    for (const e of evals) {
      for (const mr of e.myMoves) {
        if (mr.blockedBy) blockedMoves.push(`${e.myMon.name}'s ${mr.move.name} (${mr.blockedBy})`);
      }
    }
    return {
      target,
      bestMatchup: best,
      maxDmg: Math.round(maxDmg),
      anySe,
      walled: !best || best.score < 15 || maxDmg < 40,
      blockedMoves: [...new Set(blockedMoves)].slice(0, 4),
    };
  });

  return {
    defensive,
    offensive,
    dualTypeWalls,
    edgeCombos,
    roles: analyzeVgcRoles(members),
  };
}

/**
 * Full 6v6 (or N x M) head-to-head matchup matrix + Bring-4 / Lead-2 tactical advisor.
 */
export function analyzeMatchupGrid(myTeam, oppTeam, options = { doubles: true }) {
  const mine = (myTeam || []).filter(Boolean);
  const opps = (oppTeam || []).filter(Boolean);

  const grid = mine.map((myMon) =>
    opps.map((oppMon) => evaluateMatchup(myMon, oppMon, options))
  );

  // Rank opponent threats by how badly your best check handles them
  const oppThreatSummary = opps.map((oppMon, j) => {
    const col = mine.map((_, i) => grid[i][j]);
    const sorted = [...col].sort((a, b) => b.score - a.score);
    const bestCheck = sorted[0] || null;
    const answersCount = col.filter((m) => m.score >= 20).length;
    const strongWinsCount = col.filter((m) => m.score >= 55).length;

    let status = 'covered';
    if (!bestCheck || bestCheck.score < 0) status = 'unanswered';
    else if (bestCheck.score < 25) status = 'shaky';

    return {
      oppMon,
      oppIndex: j,
      bestCheck,
      answersCount,
      strongWinsCount,
      status,
    };
  }).sort((a, b) => (a.bestCheck?.score ?? -100) - (b.bestCheck?.score ?? -100));

  // Recommend Bring-4 & Lead-2 if team has >= 2 mons and opp has >= 1
  const bringPlan = computeBringPlan(mine, opps, grid);

  // Detect opponent win-conditions / strategies
  const oppWarnings = detectOpponentStrategies(opps);

  return { mine, opps, grid, oppThreatSummary, bringPlan, oppWarnings };
}

function computeBringPlan(mine, opps, grid) {
  if (mine.length === 0 || opps.length === 0) return null;

  // Score each of your Pokémon by average matchup + number of opponent mons it checks
  const myScores = mine.map((mon, i) => {
    const row = grid[i];
    const avg = row.reduce((s, m) => s + m.score, 0) / row.length;
    const wins = row.filter((m) => m.score >= 25).length;
    const strong = row.filter((m) => m.score >= 55).length;
    return { index: i, mon, avg, wins, strong, row };
  });

  // Greedy bring-4 selection maximizing coverage of all opponent threats
  const chosen = [];
  const bestCovered = opps.map(() => -100);
  const targetBring = Math.min(4, mine.length);

  while (chosen.length < targetBring) {
    let bestIdx = -1;
    let bestGain = -Infinity;
    for (const candidate of myScores) {
      if (chosen.some((c) => c.index === candidate.index)) continue;
      let gain = 0;
      for (let j = 0; j < opps.length; j++) {
        const improved = Math.max(bestCovered[j], candidate.row[j].score) - bestCovered[j];
        gain += improved * (bestCovered[j] < 20 ? 1.6 : 0.7);
      }
      gain += candidate.avg * 0.35;
      if (gain > bestGain) {
        bestGain = gain;
        bestIdx = candidate.index;
      }
    }
    if (bestIdx === -1) break;
    const picked = myScores.find((c) => c.index === bestIdx);
    chosen.push(picked);
    for (let j = 0; j < opps.length; j++) {
      bestCovered[j] = Math.max(bestCovered[j], picked.row[j].score);
    }
  }

  // Pick Lead 2 (prioritize utility/Fake Out/Tailwind/Intimidate/high avg matchup)
  const leadRanked = [...chosen].sort((a, b) => {
    const leadBonus = (mon) => {
      let bScore = 0;
      const ab = toId(mon.ability);
      const mIds = new Set((mon.moves || []).map(toId));
      if (ab === 'intimidate' || ab === 'drizzle' || ab === 'drought' || ab === 'grassysurge' || ab === 'psychicsurge') bScore += 16;
      if (mIds.has('fakeout') || mIds.has('tailwind') || mIds.has('followme') || mIds.has('ragepowder')) bScore += 14;
      if (mIds.has('trickroom')) bScore += 10;
      return bScore;
    };
    return (b.avg + leadBonus(b.mon)) - (a.avg + leadBonus(a.mon));
  });

  return {
    leads: leadRanked.slice(0, Math.min(2, leadRanked.length)),
    back: leadRanked.slice(2),
    bench: myScores.filter((m) => !chosen.some((c) => c.index === m.index)),
  };
}

function detectOpponentStrategies(opps) {
  const warnings = [];
  const check = (pred) => opps.filter(pred).map((m) => m.name);

  const tr = check((m) => (m.moves || []).some((mv) => toId(mv) === 'trickroom'));
  if (tr.length) warnings.push({ tag: 'Trick Room', detail: `${tr.join(', ')} can invert Speed — bring Taunt, Imprison, or slow counterplay.` });

  const tw = check((m) => (m.moves || []).some((mv) => toId(mv) === 'tailwind'));
  if (tw.length) warnings.push({ tag: 'Tailwind', detail: `${tw.join(', ')} provides 2x Speed — match with your own Speed control or priority.` });

  const spore = check((m) => (m.moves || []).some((mv) => toId(mv) === 'spore' || toId(mv) === 'sleeppowder'));
  if (spore.length) warnings.push({ tag: 'Sleep Threat', detail: `${spore.join(', ')} threatens Sleep — value Grass-types, Safety Goggles, or Taunt.` });

  const antiPrio = check((m) => ['armortail', 'dazzling', 'queenlymajesty', 'psychicsurge'].includes(toId(m.ability)));
  if (antiPrio.length) warnings.push({ tag: 'Priority Block', detail: `${antiPrio.join(', ')} blocks Fake Out & priority moves.` });

  const balloons = check((m) => toId(m.item) === 'airballoon');
  if (balloons.length) warnings.push({ tag: 'Air Balloon', detail: `${balloons.join(', ')} holds Air Balloon — pop with chip/spread/Fake Out before Ground attacks.` });

  const unseen = check((m) => toId(m.ability) === 'unseenfist');
  if (unseen.length) warnings.push({ tag: 'Protect Bypass', detail: `${unseen.join(', ')} ignores Protect with contact moves (Unseen Fist).` });

  return warnings;
}

/**
 * Benchmarks your team against the VGC Meta Pool (filtered by regulation/category).
 */
export function analyzeMetaBenchmark(myTeam, filter = 'all', options = { doubles: true }) {
  const pool = filter === 'all'
    ? VGC_META_POOL
    : VGC_META_POOL.filter((m) => m.category === filter);

  const mine = (myTeam || []).filter(Boolean);
  const results = pool.map((threat) => {
    const matchups = mine.map((mon) => evaluateMatchup(mon, threat, options));
    const sorted = [...matchups].sort((a, b) => b.score - a.score);
    const best = sorted[0] || null;
    const solidChecks = matchups.filter((m) => m.score >= 20);
    const strongAnswers = matchups.filter((m) => m.score >= 55);

    let status = 'covered';
    if (!best || best.score < 5) status = 'unanswered';
    else if (best.score < 30) status = 'shaky';

    return {
      threat,
      best,
      allMatchups: sorted,
      solidChecksCount: solidChecks.length,
      strongAnswersCount: strongAnswers.length,
      status,
    };
  });

  results.sort((a, b) => (a.best?.score ?? -100) - (b.best?.score ?? -100));

  const coveredCount = results.filter((r) => r.status === 'covered').length;
  const shakyCount = results.filter((r) => r.status === 'shaky').length;
  const unansweredCount = results.filter((r) => r.status === 'unanswered').length;
  const coverageScore = results.length
    ? Math.round(((coveredCount + shakyCount * 0.45) / results.length) * 100)
    : 0;

  return {
    filter,
    total: results.length,
    coverageScore,
    coveredCount,
    shakyCount,
    unansweredCount,
    results,
  };
}

/**
 * Recommends:
 *  1) Best Pokémon to fill open slots (or swap in) based on defensive gaps, offensive gaps, VGC roles & unanswered threats.
 *  2) Best legal learnset move upgrades for your EXISTING team members to fix unanswered threats & coverage blind spots.
 */
export function generateRecommendations(myTeam, { oppTeam = [], metaFilter = 'all', doubles = true } = {}) {
  const mine = (myTeam || []).filter(Boolean);
  const coverage = analyzeTypeCoverage(mine, { doubles });
  const activeOpp = (oppTeam || []).filter(Boolean);

  // Target threat pool: if opponent 6v6 has mons, focus on BOTH opponent + meta (weighted heavily to opponent); otherwise VGC Meta pool
  const metaPool = metaFilter === 'all'
    ? VGC_META_POOL
    : VGC_META_POOL.filter((m) => m.category === metaFilter);
  const threatPool = activeOpp.length > 0 ? activeOpp : metaPool;
  const usingOpponent = activeOpp.length > 0;

  // Identify current unanswered/shaky threats
  const threatStatus = threatPool.map((threat) => {
    const evals = mine.map((mon) => evaluateMatchup(mon, threat, { doubles }));
    const bestScore = evals.length ? Math.max(...evals.map((e) => e.score)) : -100;
    return { threat, bestScore };
  });
  const problemThreats = threatStatus.filter((t) => t.bestScore < 25).sort((a, b) => a.bestScore - b.bestScore);

  const weakDefTypes = coverage.defensive
    .filter((d) => d.severity === 'critical' || d.severity === 'warning' || (d.weakCount >= 2 && d.resistCount + d.immuneCount === 0))
    .map((d) => d.type);
  const uncoveredOffTypes = coverage.offensive.filter((o) => o.uncovered).map((o) => o.type);
  const missingRoleKeys = new Set(coverage.roles.checklist.filter((r) => !r.ok).map((r) => r.key));

  // === 1. Candidate Pokémon Slot Recommendations ===
  const existingSpecies = new Set(mine.map((m) => m.speciesId));
  const candidatePool = VGC_META_POOL.filter((c) => !existingSpecies.has(c.speciesId) && c.category !== 'edgecase');
  // Deduplicate by speciesId
  const uniqueCandidates = [];
  const seenCand = new Set();
  for (const c of candidatePool) {
    if (seenCand.has(c.speciesId)) continue;
    seenCand.add(c.speciesId);
    uniqueCandidates.push(c);
  }

  const slotRecs = uniqueCandidates.map((cand) => {
    let score = 0;
    const fixesThreats = [];
    const resistsTypes = [];
    const coversTypes = [];
    const addsRoles = [];
    const stacksWeak = [];

    // Threat solving
    for (const { threat, bestScore } of problemThreats) {
      const m = evaluateMatchup(cand, threat, { doubles });
      if (m.score >= 45 && m.score > bestScore + 20) {
        score += 24;
        fixesThreats.push(`${threat.label || threat.name} (${m.bestMyMove?.move.name || 'check'})`);
      } else if (m.score >= 20 && m.score > bestScore + 15) {
        score += 12;
        fixesThreats.push(threat.label || threat.name);
      }
    }

    // Defensive synergy
    const candDef = getDefensiveProfile(cand);
    for (const wt of weakDefTypes) {
      const mult = candDef.multipliers[wt];
      if (mult === 0) {
        score += 18;
        resistsTypes.push(`${wt} (Immune)`);
      } else if (mult < 1) {
        score += 12;
        resistsTypes.push(wt);
      } else if (mult >= 2) {
        score -= 9;
        stacksWeak.push(wt);
      }
    }

    // Offensive coverage patching
    for (const ut of uncoveredOffTypes) {
      const hitsSe = (cand.moves || []).some((mvName) => {
        const mv = getMove(mvName);
        if (!mv || mv.cat === 'T') return false;
        const mType = resolveMoveType(mv, cand);
        return getRawTypeMultiplier(mType, [ut]) >= 2 || (mv.id === 'freezedry' && ut === 'Water');
      });
      if (hitsSe) {
        score += 10;
        coversTypes.push(ut);
      }
    }

    // VGC Role filling
    const roleMap = {
      speedControl: ['tailwind', 'trickroom', 'speedcontrol'],
      fakeOut: ['fakeout'],
      intimidate: ['intimidate'],
      redirection: ['redirection'],
      wideGuard: ['wideguard'],
      priority: ['priority'],
      antiSetup: ['haze', 'support'],
      groundImmune: ['groundimmune'],
    };
    for (const [key, tags] of Object.entries(roleMap)) {
      if (missingRoleKeys.has(key) && (cand.roles || []).some((r) => tags.includes(r))) {
        score += 11;
        addsRoles.push(key === 'speedControl' ? 'Speed Control' : key === 'fakeOut' ? 'Fake Out' : key === 'wideGuard' ? 'Wide Guard' : key === 'groundImmune' ? 'Ground Immunity' : key === 'antiSetup' ? 'Anti-Setup' : key.charAt(0).toUpperCase() + key.slice(1));
      }
    }

    return {
      candidate: cand,
      score: Math.round(score),
      fixesThreats: fixesThreats.slice(0, 5),
      resistsTypes: resistsTypes.slice(0, 4),
      coversTypes: coversTypes.slice(0, 4),
      addsRoles: [...new Set(addsRoles)].slice(0, 3),
      stacksWeak: stacksWeak.slice(0, 3),
    };
  })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  // === 2. Legal Learnset Move Recommendations for Existing Team Members ===
  const moveRecs = [];
  const topProblems = problemThreats.slice(0, 12);

  for (let slotIdx = 0; slotIdx < mine.length; slotIdx++) {
    const mon = mine[slotIdx];
    const sp = getSpecies(mon.speciesId);
    if (!sp) continue;

    const currentMoveIds = new Set((mon.moves || []).map(toId));
    const preferCat = sp.bs[1] >= sp.bs[3] ? 'P' : 'S';
    const learnset = getLearnsetMoves(mon.speciesId);

    const bestCandidatesForMon = [];

    for (const mv of learnset) {
      if (currentMoveIds.has(mv.id)) continue;

      let mvScore = 0;
      const newlyBeats = [];
      const newlyCovers = [];
      let roleFill = null;

      // Utility VGC move check
      if (mv.cat === 'T') {
        if (missingRoleKeys.has('speedControl') && (mv.id === 'tailwind' || mv.id === 'trickroom')) {
          mvScore += 28;
          roleFill = `Adds missing Speed Control (${mv.name})`;
        } else if (missingRoleKeys.has('wideGuard') && mv.id === 'wideguard') {
          mvScore += 24;
          roleFill = 'Adds Wide Guard against spread nukes';
        } else if (missingRoleKeys.has('redirection') && (mv.id === 'followme' || mv.id === 'ragepowder')) {
          mvScore += 24;
          roleFill = `Adds Redirection (${mv.name})`;
        } else if (missingRoleKeys.has('antiSetup') && (mv.id === 'taunt' || mv.id === 'haze' || mv.id === 'encore')) {
          mvScore += 20;
          roleFill = `Adds Anti-Setup (${mv.name})`;
        } else if (mv.id === 'protect' && !Array.from(currentMoveIds).some((id) => PROTECT_MOVES.has(id)) && toId(mon.item) !== 'assaultvest' && !toId(mon.item).startsWith('choice')) {
          mvScore += 22;
          roleFill = 'Essential VGC Protect slot';
        } else {
          continue;
        }
      } else {
        // Damaging move: filter to good competitive moves matching attacking bias (or Body Press / Fake Out / Icy Wind / Electroweb / Snarl)
        const isSpecialUtility = ['fakeout', 'icywind', 'electroweb', 'snarl', 'clearsmog', 'feint', 'freezedry', 'bodypress', 'knockoff', 'uturn', 'voltswitch'].includes(mv.id);
        if (!isSpecialUtility) {
          if (mv.bp < 65 && mv.id !== 'terablast') continue;
          if (mv.cat !== preferCat && Math.abs(sp.bs[1] - sp.bs[3]) > 25) continue;
        }
        // Skip wildly inaccurate/gimmick recharge moves
        if (mv.acc > 0 && mv.acc < 70) continue;
        if (['hyperbeam', 'gigaimpact', 'explosion', 'selfdestruct', 'focuspunch', 'solarbeam', 'solarblade', 'skyattack', 'meteorbeam', 'dig', 'fly', 'bounce', 'phantomforce'].includes(mv.id)) continue;

        const mType = resolveMoveType(mv, mon);
        for (const ut of uncoveredOffTypes) {
          if (getRawTypeMultiplier(mType, [ut]) >= 2 || (mv.id === 'freezedry' && ut === 'Water')) {
            mvScore += 11;
            newlyCovers.push(ut);
          }
        }

        if (missingRoleKeys.has('fakeOut') && mv.id === 'fakeout') {
          mvScore += 24;
          roleFill = 'Adds Fake Out pressure';
        }
        if (missingRoleKeys.has('speedControl') && (mv.id === 'icywind' || mv.id === 'electroweb')) {
          mvScore += 22;
          roleFill = `Adds Speed Control (${mv.name})`;
        }

        // Check if this move flips any problem threat!
        for (const { threat } of topProblems) {
          const curBest = (mon.moves || [])
            .map((cm) => evaluateMove(mon, threat, cm, { doubles }))
            .filter((r) => r && !r.isStatus)
            .sort((a, b) => b.avgPct - a.avgPct)[0];
          const curDmg = curBest?.avgPct || 0;

          const newRes = evaluateMove(mon, threat, mv, { doubles });
          if (newRes && !newRes.blockedBy && newRes.avgPct >= 50 && newRes.avgPct > curDmg + 25) {
            mvScore += newRes.avgPct >= 95 ? 20 : 13;
            newlyBeats.push(`${threat.label || threat.name} (${Math.round(newRes.avgPct)}%)`);
          }
        }
      }

      if (mvScore >= 18) {
        bestCandidatesForMon.push({
          slotIndex: slotIdx,
          mon,
          move: mv,
          score: Math.round(mvScore),
          newlyBeats: newlyBeats.slice(0, 3),
          newlyCovers: newlyCovers.slice(0, 3),
          roleFill,
        });
      }
    }

    bestCandidatesForMon.sort((a, b) => b.score - a.score);
    if (bestCandidatesForMon.length) {
      moveRecs.push(...bestCandidatesForMon.slice(0, 2));
    }
  }

  moveRecs.sort((a, b) => b.score - a.score);

  return {
    usingOpponent,
    weakDefTypes,
    uncoveredOffTypes,
    missingRoles: coverage.roles.checklist.filter((r) => !r.ok),
    problemThreats: problemThreats.slice(0, 8),
    slotRecs,
    moveRecs: moveRecs.slice(0, 8),
  };
}
