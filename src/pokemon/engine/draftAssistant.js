import {
  createBuildFromSpecies,
  getLearnsetMoves,
  getMove,
  getSpecies,
  SPECIES_LIST,
  toId,
} from './dexIndex.js';
import { getDefensiveProfile, getRawTypeMultiplier } from './typeChart.js';
import { evaluateMatchup, resolveMoveType } from './battleCalc.js';
import { analyzeTypeCoverage } from './teamAnalyzer.js';
import { VGC_META_POOL } from '../data/vgcMeta.js';

export const ROLE_META = [
  { key: 'speedControl', short: 'Speed Control', moves: ['tailwind', 'trickroom', 'icywind', 'electroweb', 'thunderwave'] },
  { key: 'fakeOut', short: 'Fake Out', moves: ['fakeout'] },
  { key: 'intimidate', short: 'Intimidate', abilities: ['intimidate'] },
  { key: 'redirection', short: 'Redirection', moves: ['followme', 'ragepowder'] },
  { key: 'priority', short: 'Priority', moves: ['extremespeed', 'suckerpunch', 'aquajet', 'jetpunch', 'bulletpunch', 'machpunch', 'grassyglide', 'thunderclap', 'shadowsneak', 'iceshard', 'firstimpression', 'vacuumwave', 'feint', 'quickattack', 'accelerock'] },
  { key: 'antiSetup', short: 'Anti-Setup', moves: ['taunt', 'haze', 'clearsmog', 'encore'] },
  { key: 'wideGuard', short: 'Wide / Quick Guard', moves: ['wideguard', 'quickguard'] },
  { key: 'groundImmune', short: 'Ground Immunity', groundImmune: true },
];

const RESTRICTED_IDS = new Set([
  'mewtwo', 'lugia', 'hooh', 'kyogre', 'groudon', 'rayquaza',
  'dialga', 'dialgaorigin', 'palkia', 'palkiaorigin', 'giratina', 'giratinaorigin',
  'reshiram', 'zekrom', 'kyurem', 'kyuremwhite', 'kyuremblack',
  'xerneas', 'yveltal', 'zygarde', 'cosmog', 'cosmoem', 'solgaleo', 'lunala',
  'necrozmaduskmane', 'necrozmadawnwings', 'zacian', 'zaciancrowned',
  'zamazenta', 'zamazentacrowned', 'eternatus', 'calyrex', 'calyrexice', 'calyrexshadow',
  'koraidon', 'miraidon', 'terapagos', 'arceus',
]);

const NOTABLE_NFE_SUPPORTS = new Set([
  'clefairy', 'porygon2', 'murkrow', 'dusclops', 'electabuzz', 'magmar', 'togetic', 'chansey', 'whirlipede', 'gurdurr', 'scorbunny',
]);

const DETRIMENTAL_ONLY_ABILITIES = new Set(['truant', 'defeatist', 'slowstart']);

const vgcMetaBySpecies = new Map();
for (const m of VGC_META_POOL) {
  if (m.category !== 'edgecase' && !vgcMetaBySpecies.has(m.speciesId)) {
    vgcMetaBySpecies.set(m.speciesId, m);
  }
}

/**
 * Inspects a species' real Gen 9 learnset, abilities, and typing to see which
 * of the 8 VGC roles it can legally fill, and which specific move/ability enables each role.
 */
function inspectSpeciesCapabilities(sp) {
  const ls = getLearnsetMoves(sp.id);
  const lsById = new Map(ls.map((m) => [m.id, m]));
  const abIds = (sp.ab || []).map(toId);
  const roleMatches = {};

  for (const r of ROLE_META) {
    if (r.abilities) {
      const hitAb = sp.ab.find((a) => r.abilities.includes(toId(a)));
      if (hitAb) roleMatches[r.key] = { via: hitAb, kind: 'ability' };
    } else if (r.groundImmune) {
      if (sp.types.includes('Flying')) {
        roleMatches[r.key] = { via: 'Flying-type', kind: 'type' };
      } else {
        const hitAb = sp.ab.find((a) => toId(a) === 'levitate' || toId(a) === 'eartheater');
        if (hitAb) roleMatches[r.key] = { via: hitAb, kind: 'ability' };
      }
    } else if (r.moves) {
      const hitMove = r.moves.map((id) => lsById.get(id)).find(Boolean);
      if (hitMove) roleMatches[r.key] = { via: hitMove.name, moveId: hitMove.id, kind: 'move' };
    }
  }

  return { ls, lsById, abIds, roleMatches };
}

/**
 * Builds a tailored 4-move competitive set for a candidate species prioritizing
 * the exact missing roles & offensive coverage gaps on the user's team.
 */
function synthesizeTailoredBuild(sp, caps, wantedRoleKeys, uncoveredOffTypes) {
  const metaTemplate = vgcMetaBySpecies.get(sp.id);
  const baseBuild = metaTemplate
    ? JSON.parse(JSON.stringify(metaTemplate))
    : createBuildFromSpecies(sp);

  // Pick optimal ability (Intimidate or Ground immunity if wanted, else meta/native default)
  if (wantedRoleKeys.has('intimidate') && caps.roleMatches.intimidate) {
    baseBuild.ability = caps.roleMatches.intimidate.via;
  } else if (wantedRoleKeys.has('groundImmune') && caps.roleMatches.groundImmune?.kind === 'ability') {
    baseBuild.ability = caps.roleMatches.groundImmune.via;
  }

  // Pick sensible VGC item if none yet
  if (!baseBuild.item) {
    if (sp.nfe) baseBuild.item = 'Eviolite';
    else if (sp.bs[5] >= 100 && sp.bs[0] <= 75) baseBuild.item = 'Focus Sash';
    else if (sp.bs[0] >= 90) baseBuild.item = 'Sitrus Berry';
    else baseBuild.item = 'Covert Cloak';
  }

  // Assemble up to 4 moves: prioritize wanted role moves, then top STAB / coverage moves
  const chosenMoves = [];
  const addMove = (name) => {
    if (!name || chosenMoves.length >= 4) return;
    if (chosenMoves.some((m) => toId(m) === toId(name))) return;
    chosenMoves.push(name);
  };

  // 1. Add moves that directly satisfy the user's missing roles (up to 3 utility/role moves, keeping at least 1 strong STAB attack!)
  const roleOrder = ['speedControl', 'redirection', 'fakeOut', 'wideGuard', 'antiSetup', 'priority'];
  for (const rk of roleOrder) {
    if (chosenMoves.length >= 3) break;
    if (wantedRoleKeys.has(rk) && caps.roleMatches[rk]?.kind === 'move') {
      addMove(caps.roleMatches[rk].via);
    }
  }

  // 2. Add a strong STAB or coverage move that hits an uncovered offensive type
  const preferCat = sp.bs[1] >= sp.bs[3] ? 'P' : 'S';
  const offensivePool = caps.ls
    .filter((m) => m.cat !== 'T' && m.bp >= 65 && m.bp <= 130 && (m.acc === 0 || m.acc >= 80))
    .filter((m) => m.cat === preferCat || Math.abs(sp.bs[1] - sp.bs[3]) <= 20)
    .sort((a, b) => {
      const aStab = sp.types.includes(a.type) ? 25 : 0;
      const bStab = sp.types.includes(b.type) ? 25 : 0;
      const aCov = uncoveredOffTypes.some((t) => getRawTypeMultiplier(a.type, [t]) >= 2) ? 22 : 0;
      const bCov = uncoveredOffTypes.some((t) => getRawTypeMultiplier(b.type, [t]) >= 2) ? 22 : 0;
      return (b.bp + bStab + bCov) - (a.bp + aStab + aCov);
    });

  for (const m of offensivePool) {
    if (chosenMoves.length >= 4) break;
    addMove(m.name);
  }

  // 3. Fill remaining slots from meta template or Protect
  if (metaTemplate?.moves) {
    for (const mv of metaTemplate.moves) addMove(mv);
  }
  if (caps.lsById.has('protect') && chosenMoves.length < 4 && toId(baseBuild.item) !== 'assaultvest') {
    addMove('Protect');
  }

  baseBuild.moves = chosenMoves.slice(0, 4);
  return baseBuild;
}

/**
 * Runs the Smart Draft Assistant for remaining slots (1 open slot OR 2+ open slots).
 */
export function runDraftAssistant(
  myTeam,
  {
    oppTeam = [],
    priorityRoles = null, // null => auto-select all missing roles
    includeFullDex = true,
    allowRestricted = false,
    doubles = true,
  } = {}
) {
  const mine = (myTeam || []).filter(Boolean);
  const openSlots = Math.max(0, 6 - mine.length);
  const coverage = analyzeTypeCoverage(mine, { doubles });

  const missingRoleKeys = coverage.roles.checklist.filter((r) => !r.ok).map((r) => r.key);
  const activePriorityRoles = new Set(
    Array.isArray(priorityRoles) ? priorityRoles : missingRoleKeys
  );

  const weakDefTypes = coverage.defensive
    .filter((d) => d.severity === 'critical' || d.severity === 'warning' || (d.weakCount >= 2 && d.resistCount + d.immuneCount === 0))
    .map((d) => d.type);
  const uncoveredOffTypes = coverage.offensive.filter((o) => o.uncovered).map((o) => o.type);

  // Target threats (if oppTeam has mons, weight them; else top standard VGC staples)
  const activeOpp = (oppTeam || []).filter(Boolean);
  const threatPool = activeOpp.length
    ? activeOpp
    : VGC_META_POOL.filter((m) => m.category === 'standard').slice(0, 16);

  const problemThreats = threatPool
    .map((t) => {
      const scores = mine.map((m) => evaluateMatchup(m, t, { doubles }).score);
      return { threat: t, bestScore: scores.length ? Math.max(...scores) : -100 };
    })
    .filter((x) => x.bestScore < 25)
    .sort((a, b) => a.bestScore - b.bestScore)
    .slice(0, 8);

  const existingSpecies = new Set(mine.map((m) => m.speciesId));

  // Build candidate list
  const candidateSpecies = [];
  if (includeFullDex) {
    for (const sp of SPECIES_LIST) {
      if (existingSpecies.has(sp.id)) continue;
      if (!allowRestricted && RESTRICTED_IDS.has(sp.id)) continue;
      const bst = sp.bs.reduce((a, b) => a + b, 0);
      const isMeta = vgcMetaBySpecies.has(sp.id);
      if (!isMeta && sp.nfe && !NOTABLE_NFE_SUPPORTS.has(sp.id)) continue;
      if (!isMeta && bst < 450 && !NOTABLE_NFE_SUPPORTS.has(sp.id)) continue;
      if (!isMeta && sp.ab.length > 0 && sp.ab.every((a) => DETRIMENTAL_ONLY_ABILITIES.has(toId(a)))) continue;
      candidateSpecies.push(sp);
    }
  } else {
    for (const m of VGC_META_POOL) {
      if (m.category === 'edgecase') continue;
      if (!allowRestricted && m.category === 'restricted') continue;
      if (existingSpecies.has(m.speciesId)) continue;
      const sp = getSpecies(m.speciesId);
      if (sp && !candidateSpecies.some((x) => x.id === sp.id)) candidateSpecies.push(sp);
    }
  }

  // Score every candidate
  const scored = [];
  for (const sp of candidateSpecies) {
    const caps = inspectSpeciesCapabilities(sp);
    const isMeta = vgcMetaBySpecies.has(sp.id);

    // Count how many prioritized missing roles this species can legally fill
    const filledRoles = [];
    for (const r of ROLE_META) {
      if (activePriorityRoles.has(r.key) && caps.roleMatches[r.key]) {
        filledRoles.push({ key: r.key, short: r.short, via: caps.roleMatches[r.key].via });
      }
    }

    // Fast pre-filter for full dex to keep scoring blazingly fast (<30ms!)
    const bst = sp.bs.reduce((a, b) => a + b, 0);
    if (!isMeta && filledRoles.length === 0 && activePriorityRoles.size >= 2) continue;

    const tailoredBuild = synthesizeTailoredBuild(sp, caps, activePriorityRoles, uncoveredOffTypes);
    const defProf = getDefensiveProfile(tailoredBuild);

    let score = 0;

    // 1. Role Compression (biggest driver for "what fits my missing coverage/roles"!)
    // Verify which roles are actually active in the tailored build (moves/ability/type)
    const activeRoleHits = [];
    const buildMoveIds = new Set((tailoredBuild.moves || []).map(toId));
    const buildAbId = toId(tailoredBuild.ability);

    for (const r of ROLE_META) {
      if (!activePriorityRoles.has(r.key)) continue;
      if (r.abilities && r.abilities.includes(buildAbId)) {
        activeRoleHits.push({ key: r.key, short: r.short, via: tailoredBuild.ability });
      } else if (r.groundImmune && defProf.multipliers.Ground === 0) {
        activeRoleHits.push({ key: r.key, short: r.short, via: sp.types.includes('Flying') ? 'Flying' : tailoredBuild.ability });
      } else if (r.moves) {
        const mvHit = (tailoredBuild.moves || []).find((mv) => r.moves.includes(toId(mv)));
        if (mvHit) activeRoleHits.push({ key: r.key, short: r.short, via: mvHit });
      }
    }

    // Super-linear compression bonus when one Pokémon fills 2, 3, or 4+ missing roles at once!
    score += activeRoleHits.length * 22 + Math.max(0, activeRoleHits.length - 1) * 9;

    // 2. Defensive Synergy
    const resistsTypes = [];
    const stacksWeak = [];
    for (const wt of weakDefTypes) {
      const mult = defProf.multipliers[wt];
      if (mult === 0) { score += 16; resistsTypes.push(`${wt} (0x)`); }
      else if (mult < 1) { score += 11; resistsTypes.push(wt); }
      else if (mult >= 2) { score -= 10; stacksWeak.push(wt); }
    }

    // 3. Offensive Coverage Patching (using tailored moves)
    const coversTypes = [];
    for (const ut of uncoveredOffTypes) {
      const hitMv = (tailoredBuild.moves || []).find((mvName) => {
        const mv = getMove(mvName);
        if (!mv || mv.cat === 'T') return false;
        const mType = resolveMoveType(mv, tailoredBuild);
        return getRawTypeMultiplier(mType, [ut]) >= 2 || (mv.id === 'freezedry' && ut === 'Water');
      });
      if (hitMv) {
        score += 10;
        coversTypes.push(ut);
      }
    }

    // 4. VGC Viability & BST sanity bonus (keeps real competitive picks ahead of weak gimmicks)
    if (isMeta) score += 24;
    score += Math.min(10, Math.max(0, (bst - 450) / 18));

    if (score > 10) {
      scored.push({
        species: sp,
        build: tailoredBuild,
        isMeta,
        score: Math.round(score),
        activeRoleHits,
        resistsTypes: resistsTypes.slice(0, 4),
        coversTypes: coversTypes.slice(0, 4),
        stacksWeak: stacksWeak.slice(0, 3),
        fixesThreats: [],
      });
    }
  }

  // Refine top 28 candidates with exact problem-threat matchup checks
  scored.sort((a, b) => b.score - a.score);
  const topPool = scored.slice(0, 28);

  for (const item of topPool) {
    let threatBonus = 0;
    for (const { threat, bestScore } of problemThreats) {
      const m = evaluateMatchup(item.build, threat, { doubles });
      if (m.score >= 45 && m.score > bestScore + 18) {
        threatBonus += 14;
        item.fixesThreats.push(threat.label || threat.name);
      } else if (m.score >= 20 && m.score > bestScore + 15) {
        threatBonus += 7;
        item.fixesThreats.push(threat.label || threat.name);
      }
    }
    item.score = Math.round(item.score + threatBonus);
    item.fixesThreats = item.fixesThreats.slice(0, 4);
  }

  topPool.sort((a, b) => b.score - a.score);
  const singlePicks = topPool.slice(0, 10);

  // If 2+ slots are open, compute the Best 2-Slot Combo Duo (from top 16 single candidates)!
  let bestDuo = null;
  if (openSlots >= 2 && topPool.length >= 2) {
    const duoPool = topPool.slice(0, 16);
    let bestCombo = null;

    for (let i = 0; i < duoPool.length; i++) {
      for (let j = i + 1; j < duoPool.length; j++) {
        const a = duoPool[i];
        const b = duoPool[j];

        const combinedRoles = new Map();
        for (const r of [...a.activeRoleHits, ...b.activeRoleHits]) {
          if (!combinedRoles.has(r.key)) combinedRoles.set(r.key, r);
        }
        const combinedResists = new Set([...a.resistsTypes, ...b.resistsTypes]);
        const combinedCovers = new Set([...a.coversTypes, ...b.coversTypes]);
        const combinedThreats = new Set([...a.fixesThreats, ...b.fixesThreats]);

        // Penalize sharing the exact same primary weakness stacking
        const sharedWeakPenalty = a.stacksWeak.filter((w) => b.stacksWeak.includes(w)).length * 14;

        const comboScore =
          combinedRoles.size * 30 +
          combinedResists.size * 14 +
          combinedCovers.size * 12 +
          combinedThreats.size * 12 +
          (a.isMeta ? 8 : 0) +
          (b.isMeta ? 8 : 0) -
          sharedWeakPenalty;

        if (!bestCombo || comboScore > bestCombo.comboScore) {
          bestCombo = {
            pickA: a,
            pickB: b,
            comboScore: Math.round(comboScore),
            combinedRoles: Array.from(combinedRoles.values()),
            combinedResists: Array.from(combinedResists),
            combinedCovers: Array.from(combinedCovers),
            combinedThreats: Array.from(combinedThreats),
          };
        }
      }
    }
    bestDuo = bestCombo;
  }

  return {
    openSlots,
    missingRoleKeys,
    activePriorityRoles: Array.from(activePriorityRoles),
    weakDefTypes,
    uncoveredOffTypes,
    singlePicks,
    bestDuo,
    rolesCoveredBefore: coverage.roles.checklist.filter((r) => r.ok).length,
    rolesTotal: coverage.roles.checklist.length,
  };
}
