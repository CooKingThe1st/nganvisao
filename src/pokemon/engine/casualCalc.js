import { createBuildFromSpecies, getMove, getSpecies, toId } from './dexIndex.js';
import { calcStats, evaluateMove } from './battleCalc.js';
import { getActiveTypes, getDefensiveProfile } from './typeChart.js';

const SPREAD_FOES_TARGETS = new Set(['allAdjacentFoes']);
const SPREAD_ALL_TARGETS = new Set(['allAdjacent']); // Hits partner too! (Earthquake, Surf, Discharge, Lava Plume, etc.)

/**
 * Builds a casual foe combatant from minimal inputs:
 * - speciesId, level, optional ROM-hack types override, optional ability override.
 * Synthesizes virtual STAB moves based on its (possibly overridden) types and higher attacking stat
 * so we can estimate incoming danger even though moveset & item are unknown in casual play!
 */
export function buildCasualFoe(foeSpec) {
  const sp = getSpecies(foeSpec?.speciesId || foeSpec?.name) || getSpecies('pikachu');
  const types = Array.isArray(foeSpec?.types) && foeSpec.types.length
    ? foeSpec.types.filter(Boolean)
    : [...sp.types];
  const level = Math.max(1, Math.min(100, Number(foeSpec?.level) || 50));
  const ability = foeSpec?.ability !== undefined ? foeSpec.ability : (sp.ab[0] || '');

  // Neutral casual stats (no EV investment, neutral nature, 15 IVs typical of in-game / ROM hack trainers)
  const build = createBuildFromSpecies(sp, {
    level,
    ability,
    item: '',
    types,
    teraType: types[0] || 'Normal',
    teraActive: false,
    nature: 'Hardy',
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    ivs: { hp: 20, atk: 20, def: 20, spa: 20, spd: 20, spe: 20 },
    moves: [],
  });

  // Synthesize estimated STAB moves (85 BP each) for incoming threat estimation
  const [, atk, , spa] = sp.bs;
  const preferCat = atk >= spa ? 'P' : 'S';
  const virtualStabMoves = types.map((t) => ({
    id: `virtual_${t.toLowerCase()}`,
    name: `${t} STAB (est.)`,
    type: t,
    cat: preferCat,
    bp: 85,
    acc: 100,
    prio: 0,
    tgt: 'normal',
    isVirtual: true,
  }));

  // If mixed attacker (within 20 base points), also estimate the other category for primary type
  if (Math.abs(atk - spa) <= 20 && types[0]) {
    const altCat = preferCat === 'P' ? 'S' : 'P';
    virtualStabMoves.push({
      id: `virtual_alt_${types[0].toLowerCase()}`,
      name: `${types[0]} ${altCat === 'P' ? 'Phys' : 'Spec'} STAB (est.)`,
      type: types[0],
      cat: altCat,
      bp: 80,
      acc: 100,
      prio: 0,
      tgt: 'normal',
      isVirtual: true,
    });
  }

  return {
    ...build,
    types,
    isTypeModified:
      types.length !== sp.types.length ||
      types.some((t, i) => t !== sp.types[i]),
    virtualStabMoves,
  };
}

/**
 * Evaluates a single team member vs one casual foe (unknown moveset/item).
 */
export function evaluateCasualVsOne(myMon, foeBuild, { doubles = false } = {}) {
  const myStats = calcStats(myMon);
  const foeStats = calcStats(foeBuild);

  const myMoves = (myMon.moves || [])
    .filter(Boolean)
    .map((mvName) => evaluateMove(myMon, foeBuild, mvName, { doubles }))
    .filter(Boolean);

  const damagingMoves = myMoves.filter((r) => !r.isStatus).sort((a, b) => b.avgPct - a.avgPct);
  const bestMove = damagingMoves[0] || null;
  const statusMoves = myMoves.filter((r) => r.isStatus && !r.blockedBy);

  // Estimate incoming STAB threat from foe's active (possibly ROM-hacked) types
  const incomingEvals = foeBuild.virtualStabMoves
    .map((vm) => evaluateMove(foeBuild, myMon, vm, { doubles: false }))
    .filter(Boolean)
    .sort((a, b) => b.avgPct - a.avgPct);

  const worstIncoming = incomingEvals[0] || null;
  const myDefProf = getDefensiveProfile(myMon);
  const foeTypeMults = foeBuild.types.map((t) => ({ type: t, mult: myDefProf.multipliers[t] ?? 1 }));
  const maxStabMult = Math.max(...foeTypeMults.map((x) => x.mult), 0);

  const speedDiff = myStats.effSpe - foeStats.effSpe;
  const speedStatus = speedDiff > 0 ? 'faster' : speedDiff < 0 ? 'slower' : 'tie';

  const myDmg = bestMove ? bestMove.avgPct : 0;
  const foeDmg = worstIncoming ? worstIncoming.avgPct : 0;

  // Score for casual battle recommendation (0–100+ scale, higher = better send-out)
  let score = 0;

  // 1. Offensive power / KO speed
  if (bestMove && !bestMove.blockedBy) {
    if (bestMove.minPct >= 100) score += 62;
    else if (bestMove.maxPct >= 100) score += 52;
    else if (bestMove.minPct >= 50) score += 38;
    else if (bestMove.maxPct >= 50) score += 28;
    else score += Math.min(22, myDmg * 0.45);

    if (bestMove.eff >= 4) score += 12;
    else if (bestMove.eff >= 2) score += 7;
  } else {
    score -= 35;
  }

  // 2. Speed advantage (huge in casual play for taking 0 damage on OHKO!)
  if (speedStatus === 'faster') {
    score += bestMove && bestMove.minPct >= 100 ? 24 : 10;
  } else if (speedStatus === 'slower') {
    score -= foeDmg >= 80 ? 22 : 6;
  }

  // 3. Defensive safety against foe's STAB types
  if (maxStabMult === 0) score += 24;
  else if (maxStabMult <= 0.5) score += 16;
  else if (maxStabMult >= 4) score -= 34;
  else if (maxStabMult >= 2) score -= 20;

  // Penalize high estimated incoming damage unless we outspeed & OHKO
  const cleanOhko = speedStatus === 'faster' && bestMove && bestMove.minPct >= 100;
  if (!cleanOhko) {
    if (foeDmg >= 100) score -= 32;
    else if (foeDmg >= 65) score -= 18;
    else if (foeDmg >= 40) score -= 8;
    else if (foeDmg <= 20) score += 10;
  }

  // Build concise safety label & reasons
  let safetyLabel = 'Neutral vs STAB';
  let safetyTone = 'neutral';
  if (cleanOhko) {
    safetyLabel = 'Clean OHKO before foe moves';
    safetyTone = 'safe';
  } else if (maxStabMult === 0) {
    safetyLabel = `Immune to foe ${foeTypeMults.filter((x) => x.mult === 0).map((x) => x.type).join('/')} STAB`;
    safetyTone = 'safe';
  } else if (maxStabMult < 1 && foeDmg < 35) {
    safetyLabel = 'Safely resists foe STAB';
    safetyTone = 'safe';
  } else if (maxStabMult >= 2 || foeDmg >= 70) {
    const dangerTypes = foeTypeMults.filter((x) => x.mult >= 2).map((x) => `${x.type} (${x.mult}x)`);
    safetyLabel = dangerTypes.length
      ? `Weak to foe ${dangerTypes.join(', ')}`
      : `Takes heavy STAB (~${Math.round(foeDmg)}%)`;
    safetyTone = 'danger';
  }

  const verdict = score >= 60 ? 'best' : score >= 28 ? 'good' : score >= 0 ? 'ok' : 'avoid';
  const verdictLabel = verdict === 'best' ? 'Best Counter' : verdict === 'good' ? 'Strong Pick' : verdict === 'ok' ? 'Usable' : 'Risky / Avoid';

  return {
    myMon,
    foeBuild,
    myStats,
    foeStats,
    speedStatus,
    myMoves,
    bestMove,
    statusMoves,
    worstIncoming,
    foeTypeMults,
    score: Math.round(score),
    verdict,
    verdictLabel,
    safetyLabel,
    safetyTone,
    cleanOhko,
  };
}

/**
 * Full Casual Encounter Evaluation for Single (1 foe) OR Double (2 foes).
 */
export function evaluateCasualEncounter(myTeam, foes, { mode = 'single' } = {}) {
  const mine = (myTeam || []).filter(Boolean);
  const activeFoes = (mode === 'double' ? foes.slice(0, 2) : foes.slice(0, 1))
    .filter((f) => f && f.speciesId)
    .map(buildCasualFoe);

  if (!mine.length || !activeFoes.length) {
    return { mode, mine, foes: activeFoes, rankings: [], bestSingle: null, bestDoublePair: null };
  }

  const isDouble = mode === 'double' && activeFoes.length === 2;

  // Evaluate each team member vs each active foe
  const perMon = mine.map((mon, idx) => {
    const vsFoes = activeFoes.map((foe) => evaluateCasualVsOne(mon, foe, { doubles: isDouble }));

    // Check spread moves that hit BOTH foes in Doubles!
    let bestSpread = null;
    if (isDouble) {
      for (const mvName of mon.moves || []) {
        const mv = getMove(mvName);
        if (!mv || mv.cat === 'T') continue;
        if (!SPREAD_FOES_TARGETS.has(mv.tgt) && !SPREAD_ALL_TARGETS.has(mv.tgt)) continue;
        const hitA = evaluateMove(mon, activeFoes[0], mv, { doubles: true });
        const hitB = evaluateMove(mon, activeFoes[1], mv, { doubles: true });
        if (!hitA || !hitB) continue;
        const combined = (hitA.blockedBy ? 0 : hitA.avgPct) + (hitB.blockedBy ? 0 : hitB.avgPct);
        if (combined > 0 && (!bestSpread || combined > bestSpread.combined)) {
          bestSpread = {
            move: mv,
            hitA,
            hitB,
            combined: Math.round(combined),
            hitsPartner: SPREAD_ALL_TARGETS.has(mv.tgt),
          };
        }
      }
    }

    const avgScore = Math.round(vsFoes.reduce((s, r) => s + r.score, 0) / vsFoes.length);
    const bestTargetIdx = vsFoes.length === 2 && vsFoes[1].score > vsFoes[0].score ? 1 : 0;

    return {
      index: idx,
      mon,
      vsFoes,
      bestSpread,
      avgScore,
      bestTargetIdx,
    };
  });

  const rankings = [...perMon].sort((a, b) => b.avgScore - a.avgScore);
  const bestSingle = !isDouble ? rankings[0] : null;

  // In Double Battles, evaluate all pairs of 2 Pokémon to recommend the Best Lead Duo + Move Plan!
  let bestDoublePair = null;
  if (isDouble && perMon.length >= 2) {
    const pairScores = [];

    for (let i = 0; i < perMon.length; i++) {
      for (let j = i + 1; j < perMon.length; j++) {
        const a = perMon[i];
        const b = perMon[j];

        // Assign targets: either (a -> Foe 0, b -> Foe 1) OR (a -> Foe 1, b -> Foe 0), or spread move!
        const assign1 = a.vsFoes[0].score + b.vsFoes[1].score;
        const assign2 = a.vsFoes[1].score + b.vsFoes[0].score;
        const bestAssignScore = Math.max(assign1, assign2);
        const aTargetsFoe0 = assign1 >= assign2;

        // Factor in each mon's safety against the OTHER foe too (since both foes can attack in doubles!)
        const aOtherRisk = a.vsFoes[aTargetsFoe0 ? 1 : 0].safetyTone === 'danger' ? -14 : 0;
        const bOtherRisk = b.vsFoes[aTargetsFoe0 ? 0 : 1].safetyTone === 'danger' ? -14 : 0;

        // Spread move bonus if hitting both foes cleanly without hurting partner
        let spreadBonus = 0;
        let aAction = null;
        let bAction = null;

        const pickAction = (entry, targetIdx, partnerMon) => {
          const singleRes = entry.vsFoes[targetIdx];
          const singleDmg = singleRes.bestMove?.avgPct || 0;
          if (entry.bestSpread && entry.bestSpread.combined >= Math.max(105, singleDmg * 1.35)) {
            // Check partner safety if move hits allAdjacent (e.g. Earthquake)
            let partnerHit = null;
            if (entry.bestSpread.hitsPartner) {
              partnerHit = evaluateMove(entry.mon, partnerMon, entry.bestSpread.move, { doubles: true });
            }
            const partnerSafe = !partnerHit || partnerHit.eff === 0 || partnerHit.avgPct < 15;
            if (partnerSafe) {
              spreadBonus += 14;
              return {
                type: 'spread',
                moveName: entry.bestSpread.move.name,
                moveType: entry.bestSpread.move.type,
                summary: `${entry.bestSpread.move.name} (Spread: ${Math.round(entry.bestSpread.hitA.avgPct)}% to ${activeFoes[0].name} & ${Math.round(entry.bestSpread.hitB.avgPct)}% to ${activeFoes[1].name})`,
              };
            }
          }

          // Check Fake Out utility if slower or good disruption
          const hasFakeOut = (entry.mon.moves || []).some((m) => toId(m) === 'fakeout');
          const moveName = singleRes.bestMove ? singleRes.bestMove.move.name : (hasFakeOut ? 'Fake Out' : 'Support');
          const moveType = singleRes.bestMove ? singleRes.bestMove.moveType : 'Normal';
          const dmgText = singleRes.bestMove
            ? `${singleRes.bestMove.minPct}–${singleRes.bestMove.maxPct}% (${singleRes.bestMove.koText})`
            : 'Support / Pivot';

          return {
            type: 'single',
            targetName: activeFoes[targetIdx].name,
            moveName,
            moveType,
            summary: `${moveName} → ${activeFoes[targetIdx].name} (${dmgText})`,
          };
        };

        aAction = pickAction(a, aTargetsFoe0 ? 0 : 1, b.mon);
        bAction = pickAction(b, aTargetsFoe0 ? 1 : 0, a.mon);

        // Bonus for Fake Out / Intimidate / Tailwind synergy in doubles lead
        let leadUtilBonus = 0;
        const utilNotes = [];
        for (const lead of [a.mon, b.mon]) {
          if (toId(lead.ability) === 'intimidate') { leadUtilBonus += 8; utilNotes.push(`${lead.name} Intimidate softens physical foes`); }
          if ((lead.moves || []).some((m) => toId(m) === 'fakeout')) { leadUtilBonus += 7; utilNotes.push(`${lead.name} can Fake Out to pin 1 foe`); }
          if ((lead.moves || []).some((m) => toId(m) === 'tailwind')) { leadUtilBonus += 5; utilNotes.push(`${lead.name} offers Tailwind`); }
        }

        const totalScore = Math.round(bestAssignScore + aOtherRisk + bOtherRisk + spreadBonus + leadUtilBonus);
        pairScores.push({
          leadA: a,
          leadB: b,
          actionA: aAction,
          actionB: bAction,
          totalScore,
          utilNotes: [...new Set(utilNotes)].slice(0, 3),
        });
      }
    }

    pairScores.sort((x, y) => y.totalScore - x.totalScore);
    bestDoublePair = pairScores[0] || null;
  }

  return {
    mode,
    isDouble,
    mine,
    foes: activeFoes,
    rankings,
    bestSingle,
    bestDoublePair,
  };
}
