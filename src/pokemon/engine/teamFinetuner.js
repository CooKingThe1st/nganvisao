import {
  ALL_TYPES,
  EV_PRESETS,
  getLearnsetMoves,
  getMove,
  getSpecies,
  toId,
} from './dexIndex.js';
import { getDefensiveProfile, getRawTypeMultiplier } from './typeChart.js';
import { analyzeTypeCoverage, analyzeVgcRoles } from './teamAnalyzer.js';
import { VGC_META_POOL } from '../data/vgcMeta.js';

const vgcMetaBySpecies = new Map();
for (const m of VGC_META_POOL) {
  if (m.category !== 'edgecase' && !vgcMetaBySpecies.has(m.speciesId)) {
    vgcMetaBySpecies.set(m.speciesId, m);
  }
}

// High-value competitive abilities ranked for automatic selection
const ABILITY_PRIORITY = new Map([
  ['intimidate', 100], ['goodasgold', 98], ['unseenfist', 98], ['armortail', 96],
  ['protosynthesis', 95], ['quarkdrive', 95], ['orichalcumpulse', 98], ['hadronengine', 98],
  ['swordofruin', 98], ['beadsofruin', 98], ['tabletsofruin', 96], ['vesselofruin', 96],
  ['drought', 96], ['drizzle', 96], ['grassysurge', 95], ['psychicsurge', 95], ['electricsurge', 94], ['sandstream', 92], ['snowwarning', 92],
  ['prankster', 94], ['regenerator', 92], ['waterabsorb', 90], ['stormdrain', 90], ['flashfire', 88],
  ['levitate', 90], ['eartheater', 90], ['wellbakedbody', 88], ['voltabsorb', 88], ['lightningrod', 89], ['sapsipper', 86],
  ['moldbreaker', 90], ['hugepower', 98], ['purepower', 98], ['sheerforce', 92], ['adaptability', 91],
  ['technician', 90], ['sharpness', 90], ['strongjaw', 86], ['toughclaws', 88], ['tintedlens', 88],
  ['defiant', 90], ['competitive', 90], ['innerfocus', 88], ['multiscale', 94], ['shadowshield', 94],
  ['stamina', 90], ['unaware', 92], ['magicbounce', 92], ['magicguard', 92], ['purifyingsalt', 92],
  ['mindseye', 92], ['scrappy', 86], ['hospitality', 92], ['friendguard', 92], ['speedboost', 92],
  ['unburden', 88], ['thickfat', 86], ['filter', 86], ['solidrock', 86], ['sturdy', 82],
  ['swiftSwim'.toLowerCase(), 86], ['chlorophyll', 86], ['sandrush', 86], ['slushrush', 86],
  ['guts', 86], ['marvelscale', 84], ['serenegrace', 86], ['skilllink', 84], ['contrary', 90],
  ['pixilate', 88], ['aerilate', 88], ['refrigerate', 88], ['galvanize', 88], ['liquidvoice', 86],
  ['download', 84], ['analytic', 82], ['naturalcure', 82], ['clearbody', 84], ['moxie', 84],
]);

// Move lists for team-level VGC utility role assignment
const ROLE_MOVE_CANDIDATES = {
  speedControl: ['tailwind', 'trickroom', 'icywind', 'electroweb', 'thunderwave'],
  fakeOut: ['fakeout'],
  redirection: ['followme', 'ragepowder'],
  wideGuard: ['wideguard', 'quickguard'],
  antiSetup: ['taunt', 'haze', 'clearsmog', 'encore'],
  priority: [
    'extremespeed', 'suckerpunch', 'grassyglide', 'thunderclap', 'aquajet',
    'jetpunch', 'bulletpunch', 'machpunch', 'shadowsneak', 'iceshard',
    'firstimpression', 'vacuumwave', 'accelerock', 'feint',
  ],
};

const PROTECT_OPTIONS = ['spikyshield', 'kingsshield', 'banefulbunker', 'silktrap', 'burningbulwark', 'detect', 'protect'];

// Avoid gimmick / 2-turn / wildly inaccurate moves when auto-tuning
const AVOID_MOVES = new Set([
  'hyperbeam', 'gigaimpact', 'frenzyplant', 'blastburn', 'hydrocannon', 'rockwrecker', 'roaroftime',
  'explosion', 'selfdestruct', 'mistyexplosion', 'focuspunch', 'solarbeam', 'solarblade', 'skyattack',
  'meteorbeam', 'dig', 'fly', 'bounce', 'dive', 'phantomforce', 'shadowforce', 'lastresort',
  'dreameater', 'belch', 'steelroller', 'burnup', 'doubleshock', 'thrash', 'petalDance'.toLowerCase(),
  'outrage', 'finalgambit', 'endeavor', 'counter', 'mirrorcoat', 'metalburst', 'bide',
  'guillotine', 'fissure', 'horndrill', 'sheercold', 'zapcannon', 'inferno', 'dynamicpunch',
]);

// Signature / staple priority moves preferred when legal
const PREMIUM_MOVES = new Set([
  'surgingstrikes', 'wickedblow', 'ivycudgel', 'astralbarrage', 'glaciallance', 'electrodrift',
  'collisioncourse', 'makeitrain', 'bloodmoon', 'kowtowcleave', 'ragefist', 'electroshot',
  'bleakwindstorm', 'sandsearstorm', 'wildboltstorm', 'springtidestorm', 'matchagotcha',
  'waterspout', 'eruption', 'moonblast', 'dazzlinggleam', 'shadowball', 'flareblitz', 'heatwave',
  'knockoff', 'partingshot', 'uturn', 'voltswitch', 'closecombat', 'drainpunch', 'bodypress',
  'earthpower', 'highhorsepower', 'stompingtantrum', 'earthquake', 'rockslide', 'dracometeor',
  'thunderbolt', 'icebeam', 'freezedry', 'sludgebomb', 'flashcannon', 'ironhead', 'woodhammer',
  'hornleech', 'playrough', 'darkpulse', 'snarl', 'pollenpuff', 'spore', 'hypervoice', 'psychic',
  'expandingforce', 'sacredsword', 'iciclecrash', 'icespinner', 'direclaw', 'thunderclap',
  'grassyglide', 'suckerpunch', 'extremespeed', 'aquajet', 'fakeout', 'helpinghand', 'willowisp',
]);

function pickOptimalAbility(sp, meta) {
  if (meta?.ability && sp.ab.some((a) => toId(a) === toId(meta.ability))) {
    return meta.ability;
  }
  let best = sp.ab[0] || '';
  let bestScore = -1;
  for (const ab of sp.ab) {
    const sc = ABILITY_PRIORITY.get(toId(ab)) ?? 40;
    if (sc > bestScore) {
      bestScore = sc;
      best = ab;
    }
  }
  return best;
}

function pickOptimalPreset(sp, meta, assignedRoles, hasTrickRoomTeam) {
  if (meta?.nature && meta?.evs) {
    return {
      nature: meta.nature,
      evs: { ...meta.evs },
      ivs: { ...(meta.ivs || { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }) },
      label: `${meta.nature} (VGC Meta Spread)`,
    };
  }
  const [hp, atk, def, spa, spd, spe] = sp.bs;
  const isSupport =
    assignedRoles.includes('redirection') ||
    assignedRoles.includes('wideGuard') ||
    (assignedRoles.includes('speedControl') && Math.max(atk, spa) < 105) ||
    Math.max(atk, spa) < 85;

  let key = 'def-support';
  if (isSupport) {
    key = spe >= 95 ? 'fast-support' : 'def-support';
  } else if (atk >= spa) {
    if (hasTrickRoomTeam && spe <= 60) key = 'tr-phys';
    else key = spe >= 85 ? 'phys-fast' : 'phys-bulky';
  } else {
    if (hasTrickRoomTeam && spe <= 60) key = 'tr-spec';
    else key = spe >= 85 ? 'spec-fast' : 'spec-bulky';
  }

  const p = EV_PRESETS[key];
  return { nature: p.nature, evs: { ...p.evs }, ivs: { ...p.ivs }, label: p.label };
}

function pickOptimalItem(sp, meta, ability, moves, usedItems, enforceItemClause, doubles) {
  const moveIds = new Set(moves.map(toId));
  const hasStatus = moves.some((mv) => getMove(mv)?.cat === 'T');
  const abId = toId(ability);
  const [hp, atk, def, spa, spd, spe] = sp.bs;

  // Species-locked signature items first
  if (sp.id === 'ogerponwellspring') return { item: 'Wellspring Mask', reason: 'Required form mask (+20% dmg)' };
  if (sp.id === 'ogerponhearthflame') return { item: 'Hearthflame Mask', reason: 'Required form mask (+20% dmg)' };
  if (sp.id === 'ogerponcornerstone') return { item: 'Cornerstone Mask', reason: 'Required form mask (+20% dmg)' };
  if (sp.id === 'zaciancrowned') return { item: 'Rusted Sword', reason: 'Required form item' };
  if (sp.id === 'zamazentacrowned') return { item: 'Rusted Shield', reason: 'Required form item' };

  const candidates = [];
  const push = (item, reason) => {
    if (!item || candidates.some((c) => toId(c.item) === toId(item))) return;
    candidates.push({ item, reason });
  };

  if (meta?.item && !(hasStatus && toId(meta.item) === 'assaultvest')) {
    push(meta.item, 'Proven VGC staple item');
  }
  if (sp.nfe) push('Eviolite', '1.5x Def & SpD on NFE species');
  if (abId === 'protosynthesis' || abId === 'quarkdrive') push('Booster Energy', 'Instant Paradox stat boost');
  if (!hasStatus && (hp >= 85 || spd >= 80)) push('Assault Vest', '1.5x SpD with all-attacking moveset');
  if (moveIds.has('tailwind') || moveIds.has('trickroom')) push('Covert Cloak', 'Blocks Fake Out flinch while setting Speed control');
  if (abId === 'intimidate' || moveIds.has('followme') || moveIds.has('ragepowder')) {
    push('Safety Goggles', 'Ignores Spore & Rage Powder');
    push('Sitrus Berry', 'Reliable 25% HP recovery');
    push('Rocky Helmet', 'Punishes contact & Fake Out');
  }
  if (atk >= 110 && spe >= 95 && hp <= 85) push('Focus Sash', 'Guarantees surviving 1 OHKO');
  if (atk >= 115 && !moveIds.has('fakeout') && !moveIds.has('protect')) push('Choice Band', '1.5x Physical attack power');
  if (atk >= 110 && doubles) push('Clear Amulet', 'Blocks Intimidate & Icy Wind drops');
  if (spa >= 115 && !hasStatus) push('Choice Specs', '1.5x Special attack power');
  if (Math.max(atk, spa) >= 105) push('Life Orb', '1.3x damage across all attacks');
  if (spe >= 80 && spe <= 105 && !hasStatus) push('Choice Scarf', '1.5x Speed to outrun fast threats');
  if (moveIds.has('hypervoice') || moveIds.has('snarl') || moveIds.has('partingshot')) push('Throat Spray', '+1 SpA after sound move');
  if (sp.types.includes('Steel') && (sp.types.includes('Electric') || sp.types.includes('Fire') || sp.types.includes('Rock'))) {
    push('Air Balloon', 'Removes 4x Ground weakness until popped');
  }
  push('Sitrus Berry', 'Consistent VGC survivability');
  push('Leftovers', 'Passive recovery every turn');
  push('Covert Cloak', 'Blocks flinches & secondary stat drops');
  push('Focus Sash', 'Prevents 1-shot knockouts');
  push('Expert Belt', '1.2x super-effective coverage boost');

  for (const c of candidates) {
    const id = toId(c.item);
    if (!enforceItemClause || !usedItems.has(id)) {
      usedItems.add(id);
      return c;
    }
  }
  return candidates[0] || { item: 'Sitrus Berry', reason: 'General survivability' };
}

function pickOptimalTera(sp, meta, teamWeakTypes) {
  if (meta?.teraType) {
    return {
      teraType: meta.teraType,
      reason: `Standard VGC defensive/offensive Tera (${meta.teraType})`,
    };
  }
  const baseDef = getDefensiveProfile({ speciesId: sp.id, ability: sp.ab[0] });
  const myWeaknesses = ALL_TYPES.filter((t) => baseDef.multipliers[t] >= 2);
  const myQuadWeak = ALL_TYPES.filter((t) => baseDef.multipliers[t] >= 4);

  const preferredDefensiveTeras = ['Fairy', 'Ghost', 'Grass', 'Water', 'Fire', 'Steel', 'Dragon', 'Flying', 'Dark'];
  let bestTera = sp.types[0] || 'Fairy';
  let bestScore = -999;

  for (const candidate of preferredDefensiveTeras) {
    let sc = 0;
    const candProf = getDefensiveProfile({ speciesId: sp.id, ability: sp.ab[0], teraType: candidate, teraActive: true });
    for (const w of myQuadWeak) {
      if (candProf.multipliers[w] === 0) sc += 26;
      else if (candProf.multipliers[w] < 1) sc += 20;
      else if (candProf.multipliers[w] === 1) sc += 10;
    }
    for (const w of myWeaknesses) {
      if (candProf.multipliers[w] === 0) sc += 14;
      else if (candProf.multipliers[w] < 1) sc += 10;
      else if (candProf.multipliers[w] >= 2) sc -= 8;
    }
    for (const tw of teamWeakTypes) {
      if (candProf.multipliers[tw] < 1) sc += 6;
    }
    if (candidate === 'Ghost') sc += 5; // Fake Out immunity in VGC
    if (candidate === 'Grass') sc += 4; // Spore / Rage Powder immunity
    if (candidate === 'Fire') sc += 4; // Burn immunity
    if (sc > bestScore) {
      bestScore = sc;
      bestTera = candidate;
    }
  }

  const flips = myWeaknesses.filter((w) => getRawTypeMultiplier(w, [bestTera]) < 1).slice(0, 3);
  return {
    teraType: bestTera,
    reason: flips.length
      ? `Turns ${flips.join('/')} weakness into resistance`
      : bestTera === 'Ghost'
        ? 'Blocks Fake Out & Fighting threats'
        : `Solid defensive pivot type`,
  };
}

/**
 * Optimizes builds (Moves, Ability, Held Item, Tera Type, Nature/EV Spread) for a LOCKED roster
 * without swapping out any Pokémon!
 */
export function finetuneTeam(myTeam, { enforceItemClause = true, doubles = true } = {}) {
  const indexed = (myTeam || [])
    .map((mon, rawIndex) => (mon ? { mon, rawIndex, sp: getSpecies(mon.speciesId) } : null))
    .filter((x) => x && x.sp);

  if (!indexed.length) {
    return {
      entries: [],
      beforeStats: { rolesOk: 0, rolesTotal: 8, offCovered: 0 },
      afterStats: { rolesOk: 0, rolesTotal: 8, offCovered: 0 },
      changedCount: 0,
    };
  }

  const beforeCov = analyzeTypeCoverage(myTeam, { doubles });
  const beforeRoles = beforeCov.roles;
  const teamWeakTypes = beforeCov.defensive
    .filter((d) => d.weakCount >= 2 && d.resistCount + d.immuneCount <= 1)
    .map((d) => d.type);

  // Step 1: Pick optimal ability per slot and inspect learnsets
  const working = indexed.map((entry) => {
    const meta = vgcMetaBySpecies.get(entry.sp.id) || null;
    const ls = getLearnsetMoves(entry.sp.id);
    const lsById = new Map(ls.map((m) => [m.id, m]));
    const optAbility = pickOptimalAbility(entry.sp, meta);
    return {
      ...entry,
      meta,
      ls,
      lsById,
      optAbility,
      assignedRoleMoves: [], // { role, moveName }
    };
  });

  // Step 2: Assign missing / essential VGC roles to the best natural carrier on THIS locked roster
  const roleOrder = ['speedControl', 'redirection', 'fakeOut', 'wideGuard', 'antiSetup', 'priority'];
  const filledRoles = new Set();

  // Check roles already naturally supplied by abilities/types (e.g. Intimidate, Ground immunity)
  for (const w of working) {
    if (toId(w.optAbility) === 'intimidate') filledRoles.add('intimidate');
  }

  for (const roleKey of roleOrder) {
    const candidates = [];
    const moveIds = ROLE_MOVE_CANDIDATES[roleKey];
    for (const w of working) {
      const hitId = moveIds.find((id) => w.lsById.has(id));
      if (!hitId) continue;
      // Score how natural this Pokémon is for this role
      let fit = 10;
      if (w.meta?.moves?.some((m) => toId(m) === hitId)) fit += 40;
      if (w.mon.moves?.some((m) => toId(m) === hitId)) fit += 15;
      // Prefer support/utility mons for Tailwind/Redirection/Wide Guard/Taunt
      const maxOff = Math.max(w.sp.bs[1], w.sp.bs[3]);
      if (roleKey !== 'priority' && maxOff < 105) fit += 14;
      if (roleKey === 'speedControl' && toId(w.optAbility) === 'prankster') fit += 35;
      if (roleKey === 'priority' && maxOff >= 105) fit += 18;
      const hitMoveObj = w.lsById.get(hitId);
      // Avoid putting Status moves onto Assault Vest / Choice attackers when other carriers exist
      const metaItem = toId(w.meta?.item);
      if (hitMoveObj?.cat === 'T' && (metaItem === 'assaultvest' || metaItem.startsWith('choice'))) {
        fit -= 35;
      }
      // Avoid overloading one mon with >2 utility roles
      fit -= w.assignedRoleMoves.length * 16;
      candidates.push({ w, moveName: hitMoveObj.name, fit });
    }
    candidates.sort((a, b) => b.fit - a.fit);
    if (candidates.length) {
      const best = candidates[0];
      best.w.assignedRoleMoves.push({ role: roleKey, moveName: best.moveName });
      filledRoles.add(roleKey);
    }
  }

  const hasTrickRoomTeam = working.some((w) =>
    w.assignedRoleMoves.some((r) => toId(r.moveName) === 'trickroom')
  );

  // Step 3: Build optimal 4-move set for each Pokémon, tracking team-wide offensive SE type coverage!
  const coveredOffTypes = new Set();
  const usedItems = new Set();

  const entries = working.map((w) => {
    const { sp, meta, ls, lsById, optAbility, mon } = w;
    const [, atk, , spa] = sp.bs;
    const preferCat = atk >= spa ? 'P' : 'S';
    const isMixed = Math.abs(atk - spa) <= 20;

    // Decide Protect slot (doubles staples unless Assault Vest / Choice item)
    const metaItemId = toId(meta?.item);
    const wantsProtect =
      doubles &&
      metaItemId !== 'assaultvest' &&
      !metaItemId.startsWith('choice');
    const protectMoveId = wantsProtect ? PROTECT_OPTIONS.find((id) => lsById.has(id)) : null;

    const chosen = []; // { name, tag }
    const hasChosen = (name) => chosen.some((c) => toId(c.name) === toId(name));
    const addMove = (name, tag) => {
      if (!name || hasChosen(name) || chosen.length >= 4) return false;
      chosen.push({ name, tag });
      const mv = getMove(name);
      if (mv && mv.cat !== 'T') {
        for (const dt of ALL_TYPES) {
          if (getRawTypeMultiplier(mv.type, [dt]) >= 2 || (mv.id === 'freezedry' && dt === 'Water')) {
            coveredOffTypes.add(dt);
          }
        }
      }
      return true;
    };

    // Reserve 1 slot for Protect if wanted & available
    const maxNonProtect = protectMoveId ? 3 : 4;

    // A) Add assigned team-role moves first (up to 2)
    for (const rm of w.assignedRoleMoves.slice(0, 2)) {
      if (chosen.length < maxNonProtect) {
        const labelMap = {
          speedControl: 'Speed Control',
          fakeOut: 'Fake Out',
          redirection: 'Redirection',
          wideGuard: 'Wide Guard',
          antiSetup: 'Anti-Setup',
          priority: 'Priority',
        };
        addMove(rm.moveName, labelMap[rm.role] || 'Team Role');
      }
    }

    // B) Add top STAB attacks (from meta set first, else highest competitive learnset STAB)
    const scoreOffensiveMove = (mv, wantNewCoverage = false) => {
      if (!mv || mv.cat === 'T' || AVOID_MOVES.has(mv.id)) return -999;
      if (mv.acc > 0 && mv.acc < 75) return -999;
      if (!isMixed && mv.cat !== preferCat && mv.id !== 'bodypress' && mv.id !== 'fakeout' && mv.id !== 'icywind' && mv.id !== 'electroweb') {
        return -999;
      }
      let s = mv.bp || 65;
      if (mv.id === 'surgingstrikes') s = 112;
      if (mv.id === 'wickedblow' || mv.id === 'flowertrick') s = 115;
      if (mv.id === 'tripleaxel') s = 105;
      if (mv.id === 'bodypress' && sp.bs[2] >= 110) s = 110;
      if (sp.types.includes(mv.type)) s += 38;
      if (PREMIUM_MOVES.has(mv.id)) s += 20;
      if (meta?.moves?.some((m) => toId(m) === mv.id)) s += 32;
      if (mv.acc > 0 && mv.acc < 90) s -= (95 - mv.acc) * 0.9;
      if (doubles && (mv.tgt === 'allAdjacentFoes')) s += 10;
      if (wantNewCoverage) {
        let newTypes = 0;
        for (const dt of ALL_TYPES) {
          if (!coveredOffTypes.has(dt) && (getRawTypeMultiplier(mv.type, [dt]) >= 2 || (mv.id === 'freezedry' && dt === 'Water'))) {
            newTypes++;
          }
        }
        s += newTypes * 26;
      }
      return s;
    };

    // Primary STAB(s)
    const stabCandidates = ls
      .filter((m) => sp.types.includes(m.type) && m.cat !== 'T')
      .map((m) => ({ m, s: scoreOffensiveMove(m, false) }))
      .filter((x) => x.s > 40)
      .sort((a, b) => b.s - a.s);

    const usedStabTypes = new Set();
    for (const { m } of stabCandidates) {
      if (chosen.length >= maxNonProtect) break;
      if (usedStabTypes.has(m.type)) continue;
      if (addMove(m.name, 'STAB')) usedStabTypes.add(m.type);
      if (usedStabTypes.size >= 2) break;
    }

    // C) Fill remaining non-protect slot(s) with high-value VGC meta moves or missing-type coverage
    if (meta?.moves && chosen.length < maxNonProtect) {
      for (const mvName of meta.moves) {
        if (chosen.length >= maxNonProtect) break;
        const mv = getMove(mvName);
        if (!mv || PROTECT_OPTIONS.includes(mv.id)) continue;
        addMove(mv.name, mv.cat === 'T' ? 'VGC Utility' : 'Meta Coverage');
      }
    }

    const covCandidates = ls
      .filter((m) => m.cat !== 'T' && !sp.types.includes(m.type))
      .map((m) => ({ m, s: scoreOffensiveMove(m, true) }))
      .filter((x) => x.s > 55)
      .sort((a, b) => b.s - a.s);

    for (const { m } of covCandidates) {
      if (chosen.length >= maxNonProtect) break;
      const newTypes = ALL_TYPES.filter(
        (dt) => !coveredOffTypes.has(dt) && (getRawTypeMultiplier(m.type, [dt]) >= 2 || (m.id === 'freezedry' && dt === 'Water'))
      );
      addMove(m.name, newTypes.length ? `Covers ${newTypes.slice(0, 2).join('/')}` : 'Coverage');
    }

    // D) Add Protect / Detect / Spiky Shield in the 4th slot
    if (protectMoveId && chosen.length < 4) {
      addMove(lsById.get(protectMoveId).name, 'VGC Protect');
    }

    // Fallback if still < 4 moves
    for (const { m } of [...stabCandidates, ...covCandidates]) {
      if (chosen.length >= 4) break;
      addMove(m.name, 'Coverage');
    }

    const optMoves = chosen.map((c) => c.name);
    const optItemObj = pickOptimalItem(sp, meta, optAbility, optMoves, usedItems, enforceItemClause, doubles);
    const optTeraObj = pickOptimalTera(sp, meta, teamWeakTypes);
    const optPreset = pickOptimalPreset(sp, meta, w.assignedRoleMoves.map((r) => r.role), hasTrickRoomTeam);

    const recommendedBuild = {
      ...JSON.parse(JSON.stringify(mon)),
      ability: optAbility,
      item: optItemObj.item,
      teraType: optTeraObj.teraType,
      nature: optPreset.nature,
      evs: optPreset.evs,
      ivs: optPreset.ivs,
      moves: optMoves,
    };

    // Diff against user's current build
    const curMoveIds = new Set((mon.moves || []).map(toId));
    const moveDiffs = chosen.map((c) => ({
      ...c,
      isNew: !curMoveIds.has(toId(c.name)),
    }));

    const changes = [];
    if (toId(mon.ability) !== toId(optAbility)) {
      changes.push({ field: 'Ability', from: mon.ability || 'None', to: optAbility });
    }
    if (toId(mon.item) !== toId(optItemObj.item)) {
      changes.push({ field: 'Item', from: mon.item || 'None', to: optItemObj.item, reason: optItemObj.reason });
    }
    if (toId(mon.teraType) !== toId(optTeraObj.teraType)) {
      changes.push({ field: 'Tera', from: mon.teraType || 'None', to: optTeraObj.teraType, reason: optTeraObj.reason });
    }
    if (toId(mon.nature) !== toId(optPreset.nature)) {
      changes.push({ field: 'Spread', from: mon.nature || 'Neutral', to: optPreset.label });
    }
    const newMovesCount = moveDiffs.filter((m) => m.isNew).length;
    if (newMovesCount > 0) {
      changes.push({ field: 'Moves', from: `${4 - newMovesCount} kept`, to: `${newMovesCount} upgraded` });
    }

    return {
      rawIndex: w.rawIndex,
      species: sp,
      currentBuild: mon,
      recommendedBuild,
      moveDiffs,
      optItemObj,
      optTeraObj,
      optPreset,
      changes,
      isOptimal: changes.length === 0,
    };
  });

  // Compute simulated After stats for Before -> After comparison!
  const afterTeam = [...myTeam];
  for (const e of entries) {
    afterTeam[e.rawIndex] = e.recommendedBuild;
  }
  const afterCov = analyzeTypeCoverage(afterTeam, { doubles });
  const afterRoles = analyzeVgcRoles(afterTeam);

  return {
    entries,
    changedCount: entries.filter((e) => !e.isOptimal).length,
    beforeStats: {
      rolesOk: beforeRoles.checklist.filter((r) => r.ok).length,
      rolesTotal: beforeRoles.checklist.length,
      offCovered: beforeCov.offensive.filter((o) => !o.uncovered).length,
    },
    afterStats: {
      rolesOk: afterRoles.checklist.filter((r) => r.ok).length,
      rolesTotal: afterRoles.checklist.length,
      offCovered: afterCov.offensive.filter((o) => !o.uncovered).length,
    },
  };
}
