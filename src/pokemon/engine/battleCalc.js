import { getMove, getSpecies, NATURES, toId } from './dexIndex.js';
import {
  ABILITY_TYPE_IMMUNITIES,
  ABILITY_TYPE_MODS,
  getActiveTypes,
  getRawTypeMultiplier,
  MOLD_BREAKER_IGNORED,
  RESIST_BERRIES,
} from './typeChart.js';

const TYPE_BOOST_ITEMS = {
  silkscarf: 'Normal', charcoal: 'Fire', flameplate: 'Fire', hearthflamemask: 'Fire',
  mysticwater: 'Water', splashplate: 'Water', waveincense: 'Water', seaincense: 'Water', wellspringmask: 'Water',
  magnet: 'Electric', zapplate: 'Electric',
  miracleseed: 'Grass', meadowplate: 'Grass', roseincense: 'Grass',
  nevermeltice: 'Ice', icicleplate: 'Ice',
  blackbelt: 'Fighting', fistplate: 'Fighting',
  poisonbarb: 'Poison', toxicplate: 'Poison',
  softsand: 'Ground', earthplate: 'Ground',
  sharpbeak: 'Flying', skyplate: 'Flying',
  twistedspoon: 'Psychic', mindplate: 'Psychic', oddincense: 'Psychic',
  silverpowder: 'Bug', insectplate: 'Bug',
  hardstone: 'Rock', stoneplate: 'Rock', rockincense: 'Rock', cornerstonemask: 'Rock',
  spelltag: 'Ghost', spookyplate: 'Ghost',
  dragonfang: 'Dragon', dracoplate: 'Dragon',
  blackglasses: 'Dark', dreadplate: 'Dark',
  metalcoat: 'Steel', ironplate: 'Steel',
  fairyfeather: 'Fairy', pixieplate: 'Fairy',
};

const ATE_ABILITIES = {
  pixilate: 'Fairy',
  aerilate: 'Flying',
  refrigerate: 'Ice',
  galvanize: 'Electric',
};

const SPREAD_TARGETS = new Set(['allAdjacentFoes', 'allAdjacent']);

export function calcStats(build) {
  const sp = getSpecies(build?.speciesId || build?.name);
  if (!sp) return { hp: 150, atk: 100, def: 100, spa: 100, spd: 100, spe: 100, effSpe: 100 };

  const lv = Math.max(1, Math.min(100, Number(build.level) || 50));
  const evs = build.evs || {};
  const ivs = build.ivs || {};
  const nat = NATURES[build.nature] || {};

  const statVal = (key, base) => {
    const iv = ivs[key] !== undefined ? Number(ivs[key]) : 31;
    const ev = evs[key] !== undefined ? Number(evs[key]) : 0;
    if (key === 'hp') {
      if (sp.id === 'shedinja') return 1;
      return Math.floor(((2 * base + iv + Math.floor(ev / 4)) * lv) / 100) + lv + 10;
    }
    let val = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * lv) / 100) + 5;
    if (nat.plus === key) val = Math.floor(val * 1.1);
    if (nat.minus === key) val = Math.floor(val * 0.9);
    return val;
  };

  const hp = statVal('hp', sp.bs[0]);
  const atk = statVal('atk', sp.bs[1]);
  const def = statVal('def', sp.bs[2]);
  const spa = statVal('spa', sp.bs[3]);
  const spd = statVal('spd', sp.bs[4]);
  const spe = statVal('spe', sp.bs[5]);

  const itemId = toId(build.item);
  const abId = toId(build.ability);
  let effSpe = spe;
  if (itemId === 'choicescarf') effSpe = Math.floor(effSpe * 1.5);
  if (itemId === 'ironball') effSpe = Math.floor(effSpe * 0.5);
  // Booster Energy Speed check (Protosynthesis / Quark Drive)
  if (itemId === 'boosterenergy' && (abId === 'protosynthesis' || abId === 'quarkdrive')) {
    if (spe >= atk && spe >= def && spe >= spa && spe >= spd) {
      effSpe = Math.floor(effSpe * 1.5);
    }
  }

  return { hp, atk, def, spa, spd, spe, effSpe };
}

export function resolveMoveType(move, attacker) {
  const atkSp = getSpecies(attacker?.speciesId || attacker?.name);
  const atkAb = toId(attacker?.ability);
  let type = move.type;

  if (move.id === 'terablast' && attacker?.teraActive && attacker?.teraType) {
    return attacker.teraType;
  }
  if (move.id === 'ivycudgel' && atkSp) {
    if (atkSp.id === 'ogerponwellspring') return 'Water';
    if (atkSp.id === 'ogerponhearthflame') return 'Fire';
    if (atkSp.id === 'ogerponcornerstone') return 'Rock';
    return 'Grass';
  }
  if (move.id === 'ragingbull' && atkSp) {
    if (atkSp.id === 'taurospaldeablaze') return 'Fire';
    if (atkSp.id === 'taurospaldeaaqua') return 'Water';
    if (atkSp.id === 'taurospaldeacombat') return 'Fighting';
  }
  if (type === 'Normal' && ATE_ABILITIES[atkAb]) {
    return ATE_ABILITIES[atkAb];
  }
  return type;
}

/**
 * Evaluates a single move from attacker -> defender in Gen 9 VGC context.
 */
export function evaluateMove(attacker, defender, moveNameOrId, { doubles = true, ignoreBalloon = false, ignoreResistBerry = false } = {}) {
  const move = typeof moveNameOrId === 'string' ? getMove(moveNameOrId) : moveNameOrId;
  if (!move) return null;

  const atkSp = getSpecies(attacker?.speciesId || attacker?.name);
  const defSp = getSpecies(defender?.speciesId || defender?.name);
  const atkAb = toId(attacker?.ability);
  const defAb = toId(defender?.ability);
  const atkItem = toId(attacker?.item);
  const defItem = toId(defender?.item);

  const moveType = resolveMoveType(move, attacker);
  const defTypes = getActiveTypes(defender);
  const atkTypes = getActiveTypes(attacker);
  const baseAtkTypes = atkSp ? atkSp.types : atkTypes;

  const ignoresDefAbility =
    atkAb === 'moldbreaker' ||
    atkAb === 'teravolt' ||
    atkAb === 'turboblaze' ||
    Boolean(move.igAb);

  const notes = [];
  const flags = new Set(move.fl || []);
  const isPriority = (move.prio || 0) > 0 || (atkAb === 'prankster' && move.cat === 'T') || (atkAb === 'galewings' && moveType === 'Flying');

  // 1. Check Status Move blocks
  if (move.cat === 'T') {
    let blockedBy = null;
    if (defAb === 'goodasgold' && !ignoresDefAbility && move.tgt !== 'self' && move.tgt !== 'allySide' && move.tgt !== 'all') {
      blockedBy = 'Good as Gold';
    } else if (atkAb === 'prankster' && defTypes.includes('Dark') && move.tgt !== 'self' && move.tgt !== 'allySide' && move.tgt !== 'all') {
      blockedBy = 'Dark-type (Prankster immune)';
    } else if (flags.has('powder') && (defTypes.includes('Grass') || defItem === 'safetygoggles' || defAb === 'overcoat')) {
      blockedBy = defItem === 'safetygoggles' ? 'Safety Goggles' : defAb === 'overcoat' ? 'Overcoat' : 'Grass-type (Powder immune)';
    } else if (flags.has('sound') && defAb === 'soundproof' && !ignoresDefAbility) {
      blockedBy = 'Soundproof';
    } else if (isPriority && (defAb === 'armortail' || defAb === 'dazzling' || defAb === 'queenlymajesty') && !ignoresDefAbility && move.tgt !== 'self' && move.tgt !== 'allySide' && move.tgt !== 'all') {
      blockedBy = defender.ability;
    }

    return {
      move,
      moveType,
      isStatus: true,
      eff: blockedBy ? 0 : 1,
      minPct: 0,
      maxPct: 0,
      avgPct: 0,
      koText: blockedBy ? `Blocked (${blockedBy})` : 'Status / Utility',
      blockedBy,
      notes,
    };
  }

  // 2. Check Priority / Bullet / Sound / Powder blocks on Damaging moves
  if (isPriority && (defAb === 'armortail' || defAb === 'dazzling' || defAb === 'queenlymajesty') && !ignoresDefAbility) {
    return {
      move, moveType, isStatus: false, eff: 0, minPct: 0, maxPct: 0, avgPct: 0,
      koText: `Blocked (${defender.ability})`, blockedBy: defender.ability, notes: [`${defender.ability} blocks priority moves`],
    };
  }
  if (flags.has('bullet') && defAb === 'bulletproof' && !ignoresDefAbility) {
    return {
      move, moveType, isStatus: false, eff: 0, minPct: 0, maxPct: 0, avgPct: 0,
      koText: 'Blocked (Bulletproof)', blockedBy: 'Bulletproof', notes: ['Bulletproof blocks ball/bomb moves'],
    };
  }
  if (flags.has('sound') && defAb === 'soundproof' && !ignoresDefAbility) {
    return {
      move, moveType, isStatus: false, eff: 0, minPct: 0, maxPct: 0, avgPct: 0,
      koText: 'Blocked (Soundproof)', blockedBy: 'Soundproof', notes: ['Soundproof blocks sound moves'],
    };
  }

  // 3. Type Effectiveness
  let eff = getRawTypeMultiplier(moveType, defTypes);

  // Special move effectiveness overrides
  if (move.id === 'freezedry' && defTypes.includes('Water')) {
    const nonWater = defTypes.filter((t) => t !== 'Water');
    eff = 2 * (nonWater.length ? getRawTypeMultiplier('Ice', nonWater) : 1);
    notes.push('Freeze-Dry hits Water 2x');
  }
  if (move.id === 'flyingpress') {
    eff = getRawTypeMultiplier('Fighting', defTypes) * getRawTypeMultiplier('Flying', defTypes);
  }
  if (move.id === 'thousandarrows' && defTypes.includes('Flying')) {
    const nonFlying = defTypes.filter((t) => t !== 'Flying');
    eff = nonFlying.length ? getRawTypeMultiplier('Ground', nonFlying) : 1;
    notes.push('Thousand Arrows grounds Flying/Levitate/Air Balloon');
  }
  if (moveType === 'Ground' && defItem === 'ironball' && defTypes.includes('Flying')) {
    const nonFlying = defTypes.filter((t) => t !== 'Flying');
    eff = nonFlying.length ? getRawTypeMultiplier('Ground', nonFlying) : 1;
  }
  // Scrappy / Mind's Eye
  if ((atkAb === 'scrappy' || atkAb === 'mindseye') && (moveType === 'Normal' || moveType === 'Fighting') && defTypes.includes('Ghost')) {
    const nonGhost = defTypes.filter((t) => t !== 'Ghost');
    eff = nonGhost.length ? getRawTypeMultiplier(moveType, nonGhost) : 1;
    notes.push(`${attacker.ability} hits Ghost`);
  }

  // Defensive ability type immunities
  const abImm = ABILITY_TYPE_IMMUNITIES[defAb];
  if (abImm && abImm.type === moveType) {
    const groundedBySpecial = move.id === 'thousandarrows' || (defAb === 'levitate' && defItem === 'ironball');
    if (ignoresDefAbility && MOLD_BREAKER_IGNORED.has(defAb)) {
      notes.push(`${attacker.ability || move.name} ignores ${defender.ability}!`);
    } else if (!groundedBySpecial) {
      return {
        move, moveType, isStatus: false, eff: 0, minPct: 0, maxPct: 0, avgPct: 0,
        koText: `Immune (${defender.ability})`, blockedBy: defender.ability, notes: [abImm.label],
      };
    }
  }

  // Air Balloon check
  if (moveType === 'Ground' && defItem === 'airballoon' && !ignoreBalloon && move.id !== 'thousandarrows') {
    const afterPop = evaluateMove(attacker, defender, move, { doubles, ignoreBalloon: true, ignoreResistBerry });
    return {
      move, moveType, isStatus: false, eff: 0, minPct: 0, maxPct: 0, avgPct: 0,
      koText: `Blocked (Air Balloon)`,
      blockedBy: 'Air Balloon',
      afterPop,
      notes: [
        `Air Balloon blocks ${move.name} until popped` +
          (afterPop ? ` (after pop: ${afterPop.minPct}–${afterPop.maxPct}% ${afterPop.koText})` : ''),
      ],
    };
  }

  // Wonder Guard
  if (defAb === 'wonderguard' && eff < 2 && !ignoresDefAbility) {
    return {
      move, moveType, isStatus: false, eff: 0, minPct: 0, maxPct: 0, avgPct: 0,
      koText: 'Blocked (Wonder Guard)', blockedBy: 'Wonder Guard', notes: ['Only super-effective moves hit Wonder Guard'],
    };
  }

  if (eff === 0) {
    return {
      move, moveType, isStatus: false, eff: 0, minPct: 0, maxPct: 0, avgPct: 0,
      koText: 'Immune (Type)', blockedBy: 'Type Immunity', notes: [`${defTypes.join('/')} is immune to ${moveType}`],
    };
  }

  // 4. Stats & Fixed Damage Special Cases
  const atkStats = calcStats(attacker);
  const defStats = calcStats(defender);
  const lv = Math.max(1, Math.min(100, Number(attacker?.level) || 50));

  if (move.id === 'ruination' || move.id === 'superfang' || move.id === 'naturesmadness') {
    return {
      move, moveType, isStatus: false, eff: 1, minPct: 50, maxPct: 50, avgPct: 50,
      koText: '50% Current HP', blockedBy: null, notes: ['Always halves target current HP'],
    };
  }
  if (move.id === 'seismictoss' || move.id === 'nightshade') {
    const pct = Math.round((lv / defStats.hp) * 1000) / 10;
    return {
      move, moveType, isStatus: false, eff: 1, minPct: pct, maxPct: pct, avgPct: pct,
      koText: pct >= 100 ? 'OHKO' : `${Math.ceil(100 / pct)}HKO`, blockedBy: null, notes: [`Deals fixed ${lv} HP`],
    };
  }

  // 5. Base Power & Multi-hit handling
  let bp = move.bp || 0;
  let hits = 1;
  let guaranteedCrit = false;

  if (move.id === 'surgingstrikes') { bp = 25; hits = 3; guaranteedCrit = true; notes.push('3 hits, always crits'); }
  else if (move.id === 'wickedblow' || move.id === 'flowertrick') { guaranteedCrit = true; notes.push('Always crits'); }
  else if (move.id === 'tripleaxel') { bp = 40; hits = 3; } // total 120 BP across 3 hits
  else if (move.id === 'populationbomb') { bp = 20; hits = atkItem === 'widelens' ? 10 : 7; }
  else if (move.id === 'scaleshot' || move.id === 'bulletseed' || move.id === 'iciclespear' || move.id === 'rockblast') {
    hits = atkItem === 'loadeddice' ? 4 : atkAb === 'skilllink' ? 5 : 3;
  } else if (Array.isArray(move.mh)) {
    hits = atkItem === 'loadeddice' ? 4 : atkAb === 'skilllink' ? move.mh[1] : 3;
  } else if (typeof move.mh === 'number') {
    hits = move.mh;
  }

  if (bp === 0) {
    // Variable BP moves (Grass Knot, Low Kick, Heavy Slam, Electro Ball, Gyro Ball, etc.)
    const variableBp = {
      grassknot: 80, lowkick: 80, heavyslam: 100, heatcrash: 100,
      gyroball: 90, electroball: 80, eruption: 150, waterspout: 150, dragonenergy: 150,
      flail: 80, reversal: 80, storedpower: 60, powertrip: 60,
    };
    bp = variableBp[move.id] || 75;
  }

  // Move BP boosting abilities
  if (atkAb === 'technician' && bp <= 60) bp = Math.floor(bp * 1.5);
  if (atkAb === 'sheerforce' && bp >= 50) bp = Math.floor(bp * 1.3);
  if (atkAb === 'toughclaws' && flags.has('contact')) bp = Math.floor(bp * 1.3);
  if (atkAb === 'sharpness' && flags.has('slicing')) bp = Math.floor(bp * 1.5);
  if (atkAb === 'strongjaw' && flags.has('bite')) bp = Math.floor(bp * 1.5);
  if (atkAb === 'ironfist' && flags.has('punch')) bp = Math.floor(bp * 1.2);
  if (atkAb === 'megalauncher' && flags.has('pulse')) bp = Math.floor(bp * 1.5);
  if (atkAb === 'punkrock' && flags.has('sound')) bp = Math.floor(bp * 1.3);
  if (move.type === 'Normal' && ATE_ABILITIES[atkAb]) bp = Math.floor(bp * 1.2);
  if (atkAb === 'waterbubble' && moveType === 'Water') bp *= 2;
  if (atkAb === 'transistor' && moveType === 'Electric') bp = Math.floor(bp * 1.3);
  if (atkAb === 'dragonsmaw' && moveType === 'Dragon') bp = Math.floor(bp * 1.5);
  if (atkAb === 'steelworker' && moveType === 'Steel') bp = Math.floor(bp * 1.5);
  if (atkAb === 'rockypayload' && moveType === 'Rock') bp = Math.floor(bp * 1.5);
  if (atkItem === 'punchingglove' && flags.has('punch')) bp = Math.floor(bp * 1.1);

  // Tera 60 BP floor for single-hit STAB
  if (attacker?.teraActive && attacker.teraType === moveType && bp < 60 && hits === 1 && !isPriority) {
    bp = 60;
  }

  // 6. Offensive & Defensive Stat Selection
  let isPhysical = move.cat === 'P';
  if (move.id === 'terablast' && attacker?.teraActive && atkStats.atk > atkStats.spa) {
    isPhysical = true;
  }

  let offStat = isPhysical ? atkStats.atk : atkStats.spa;
  if (move.id === 'bodypress') {
    offStat = atkStats.def;
    notes.push('Uses Defense stat');
  } else if (move.id === 'foulplay') {
    offStat = defStats.atk;
    notes.push("Uses target's Attack");
  }

  let defStat = isPhysical ? defStats.def : defStats.spd;
  if (move.ods === 'def' || move.id === 'psyshock' || move.id === 'psystrike' || move.id === 'secretsword') {
    defStat = defStats.def;
    notes.push('Targets Physical Defense');
  }

  // Offensive Stat Multipliers
  if (isPhysical) {
    if (atkAb === 'hugepower' || atkAb === 'purepower') offStat *= 2;
    if (atkAb === 'hustle') offStat = Math.floor(offStat * 1.5);
    if (atkAb === 'orichalcumpulse') offStat = Math.floor(offStat * 1.333);
    if (atkItem === 'choiceband') offStat = Math.floor(offStat * 1.5);
    if (atkItem === 'boosterenergy' && (atkAb === 'protosynthesis' || atkAb === 'quarkdrive') && atkStats.atk >= atkStats.spe && atkStats.atk >= atkStats.spa) {
      offStat = Math.floor(offStat * 1.3);
    }
    if (defAb === 'tabletsOfRuin'.toLowerCase() && atkAb !== 'tabletsofruin') offStat = Math.floor(offStat * 0.75);
  } else {
    if (atkAb === 'hadronengine') offStat = Math.floor(offStat * 1.333);
    if (atkItem === 'choicespecs') offStat = Math.floor(offStat * 1.5);
    if (atkItem === 'boosterenergy' && (atkAb === 'protosynthesis' || atkAb === 'quarkdrive') && atkStats.spa >= atkStats.spe && atkStats.spa >= atkStats.atk) {
      offStat = Math.floor(offStat * 1.3);
    }
    if (defAb === 'vesselofruin' && atkAb !== 'vesselofruin') offStat = Math.floor(offStat * 0.75);
  }

  // Defensive Stat Multipliers
  if (isPhysical || move.ods === 'def') {
    if (atkAb === 'swordofruin' && defAb !== 'swordofruin') defStat = Math.floor(defStat * 0.75);
    if (defAb === 'furcoat' && !ignoresDefAbility) defStat *= 2;
    if (defItem === 'eviolite' && defSp?.nfe) defStat = Math.floor(defStat * 1.5);
  } else {
    if (atkAb === 'beadsofruin' && defAb !== 'beadsofruin') defStat = Math.floor(defStat * 0.75);
    if (defItem === 'assaultvest') {
      defStat = Math.floor(defStat * 1.5);
      notes.push('Assault Vest (1.5x SpD)');
    }
    if (defItem === 'eviolite' && defSp?.nfe) defStat = Math.floor(defStat * 1.5);
  }

  // 7. Core Gen 9 Damage Formula
  let baseDmg = Math.floor((Math.floor((Math.floor((2 * lv) / 5) + 2) * bp * (offStat / Math.max(1, defStat))) / 50)) + 2;

  // Multipliers
  let mod = 1;

  // VGC Doubles Spread 0.75x
  if (doubles && SPREAD_TARGETS.has(move.tgt)) {
    mod *= 0.75;
  }

  // Critical hit (Surging Strikes, Wicked Blow, Flower Trick)
  if (guaranteedCrit) {
    mod *= 1.5;
  }

  // STAB
  const isBaseStab = baseAtkTypes.includes(moveType);
  const isTeraStab = attacker?.teraActive && attacker.teraType === moveType;
  if (isBaseStab && isTeraStab) {
    mod *= atkAb === 'adaptability' ? 2.25 : 2.0;
  } else if (isBaseStab || isTeraStab) {
    mod *= atkAb === 'adaptability' ? 2.0 : 1.5;
  }

  // Type Effectiveness + Tinted Lens
  let effMod = eff;
  if (atkAb === 'tintedlens' && eff < 1) {
    effMod *= 2;
    notes.push('Tinted Lens (2x NVE)');
  }
  mod *= effMod;

  // Defensive ability damage modifiers
  if (!ignoresDefAbility || !MOLD_BREAKER_IGNORED.has(defAb)) {
    const abTypeMod = ABILITY_TYPE_MODS[defAb]?.[moveType];
    if (abTypeMod !== undefined) {
      mod *= abTypeMod;
      notes.push(`${defender.ability} (${abTypeMod}x)`);
    }
    if ((defAb === 'filter' || defAb === 'solidrock' || defAb === 'prismarmor') && eff >= 2) {
      mod *= 0.75;
      notes.push(`${defender.ability} (0.75x SE)`);
    }
    if (defAb === 'fluffy' && flags.has('contact')) {
      mod *= 0.5;
      notes.push('Fluffy (0.5x contact)');
    }
    if (defAb === 'icescales' && !isPhysical) {
      mod *= 0.5;
      notes.push('Ice Scales (0.5x special)');
    }
    if (defAb === 'punkrock' && flags.has('sound')) {
      mod *= 0.5;
    }
    if (defAb === 'multiscale' || defAb === 'shadowshield') {
      notes.push(`${defender.ability} halves first hit at full HP`);
    }
  }

  // Attacker Item boosts
  if (atkItem === 'lifeorb') mod *= 1.3;
  if (atkItem === 'expertbelt' && eff >= 2) mod *= 1.2;
  if (TYPE_BOOST_ITEMS[atkItem] === moveType) mod *= 1.2;
  if (atkItem === 'muscleband' && isPhysical) mod *= 1.1;
  if (atkItem === 'wiseglasses' && !isPhysical) mod *= 1.1;
  if (atkItem === 'souldew' && (atkSp?.id === 'latios' || atkSp?.id === 'latias') && (moveType === 'Dragon' || moveType === 'Psychic')) mod *= 1.2;
  if (atkItem === 'adamantcrystal' && atkSp?.id?.startsWith('dialga') && (moveType === 'Steel' || moveType === 'Dragon')) mod *= 1.2;
  if (atkItem === 'lustrousglobe' && atkSp?.id?.startsWith('palkia') && (moveType === 'Water' || moveType === 'Dragon')) mod *= 1.2;

  // Defender Resist Berry
  if (!ignoreResistBerry && RESIST_BERRIES[defItem] === moveType && (moveType === 'Normal' || eff >= 2)) {
    mod *= 0.5;
    notes.push(`${defender.item} halves 1st ${moveType} hit`);
  }

  // Unseen Fist note
  if (atkAb === 'unseenfist' && flags.has('contact')) {
    notes.push('Unseen Fist hits through Protect');
  }
  if (defItem === 'focussash') {
    notes.push('Target holds Focus Sash (survives 1st OHKO)');
  }
  if (defAb === 'sturdy' && !ignoresDefAbility) {
    notes.push('Target has Sturdy');
  }
  if (move.id === 'fakeout' && defItem === 'covertcloak') {
    notes.push('Covert Cloak blocks Fake Out flinch');
  }

  const minDmg = Math.max(1, Math.floor(baseDmg * 0.85 * mod)) * hits;
  const maxDmg = Math.max(1, Math.floor(baseDmg * 1.0 * mod)) * hits;

  const minPct = Math.round((minDmg / defStats.hp) * 1000) / 10;
  const maxPct = Math.round((maxDmg / defStats.hp) * 1000) / 10;
  const avgPct = Math.round(((minPct + maxPct) / 2) * 10) / 10;

  let koText = 'Chip';
  if (minPct >= 100) {
    koText = defItem === 'focussash' && hits === 1 ? 'OHKO (Sash)' : 'OHKO';
  } else if (maxPct >= 100) {
    koText = 'Chance OHKO';
  } else if (minPct >= 50) {
    koText = '2HKO';
  } else if (maxPct >= 50) {
    koText = 'Possible 2HKO';
  } else if (minPct >= 33.4) {
    koText = '3HKO';
  } else if (maxPct >= 25) {
    koText = '4HKO';
  } else {
    koText = 'Walled';
  }

  return {
    move,
    moveType,
    isStatus: false,
    eff,
    minPct,
    maxPct,
    avgPct,
    koText,
    blockedBy: null,
    hits,
    notes,
  };
}

/**
 * Full 1v1 matchup evaluation between one of your Pokémon and one opponent Pokémon.
 */
export function evaluateMatchup(myMon, oppMon, options = { doubles: true }) {
  const myStats = calcStats(myMon);
  const oppStats = calcStats(oppMon);

  const myMoves = (myMon.moves || [])
    .filter(Boolean)
    .map((m) => evaluateMove(myMon, oppMon, m, options))
    .filter(Boolean);

  const oppMoves = (oppMon.moves || [])
    .filter(Boolean)
    .map((m) => evaluateMove(oppMon, myMon, m, options))
    .filter(Boolean);

  const bestMyMove = [...myMoves]
    .filter((r) => !r.isStatus)
    .sort((a, b) => b.avgPct - a.avgPct)[0] || null;

  const bestOppMove = [...oppMoves]
    .filter((r) => !r.isStatus)
    .sort((a, b) => b.avgPct - a.avgPct)[0] || null;

  const myDmg = bestMyMove ? bestMyMove.avgPct : 0;
  const oppDmg = bestOppMove ? bestOppMove.avgPct : 0;
  const speedDiff = myStats.effSpe - oppStats.effSpe;
  const speedStatus = speedDiff > 0 ? 'faster' : speedDiff < 0 ? 'slower' : 'tie';

  // Compute hits to KO (HTKO)
  const myHtko = myDmg > 0 ? Math.ceil(100 / Math.max(1, bestMyMove.avgPct)) : 99;
  const oppHtko = oppDmg > 0 ? Math.ceil(100 / Math.max(1, bestOppMove.avgPct)) : 99;

  // Account for Focus Sash on single-hit OHKOs
  const effMyHtko = myHtko === 1 && toId(oppMon.item) === 'focussash' && (bestMyMove?.hits || 1) === 1 ? 2 : myHtko;
  const effOppHtko = oppHtko === 1 && toId(myMon.item) === 'focussash' && (bestOppMove?.hits || 1) === 1 ? 2 : oppHtko;

  // Score from -100 to +100
  let score = 0;
  if (effMyHtko < effOppHtko) {
    score = 45 + Math.min(45, (effOppHtko - effMyHtko) * 20) + (speedStatus === 'faster' ? 10 : 0);
  } else if (effMyHtko > effOppHtko) {
    score = -45 - Math.min(45, (effMyHtko - effOppHtko) * 20) + (speedStatus === 'slower' ? -10 : 0);
  } else {
    // Same HTKO — Speed & damage margin decide
    score = (speedStatus === 'faster' ? 25 : speedStatus === 'slower' ? -25 : 0) + Math.max(-20, Math.min(20, (myDmg - oppDmg) * 0.4));
  }

  // Extra penalty if your best move is completely blocked or does < 25%
  if (myDmg < 20) score = Math.min(score, -35);
  // Bonus if you take negligible damage (< 22%) and can at least 3HKO
  if (oppDmg < 22 && myDmg >= 35) score = Math.max(score, 55);

  score = Math.max(-100, Math.min(100, Math.round(score)));

  let verdict = 'even';
  let verdictLabel = 'Neutral';
  if (score >= 55) { verdict = 'win'; verdictLabel = 'Strong Win'; }
  else if (score >= 20) { verdict = 'favorable'; verdictLabel = 'Favorable'; }
  else if (score <= -55) { verdict = 'loss'; verdictLabel = 'Countered'; }
  else if (score <= -20) { verdict = 'unfav'; verdictLabel = 'Threatened'; }

  // Collect notable edge-case callouts
  const edgeCallouts = [];
  for (const r of myMoves) {
    if (r.blockedBy) edgeCallouts.push(`Your ${r.move.name}: blocked by ${r.blockedBy}`);
    else if (r.notes.some((n) => n.includes('ignores'))) edgeCallouts.push(...r.notes.filter((n) => n.includes('ignores')));
  }
  for (const r of oppMoves) {
    if (r.blockedBy) edgeCallouts.push(`Foe ${r.move.name}: blocked by your ${r.blockedBy}`);
  }

  return {
    myMon,
    oppMon,
    myStats,
    oppStats,
    speedStatus,
    myMoves,
    oppMoves,
    bestMyMove,
    bestOppMove,
    score,
    verdict,
    verdictLabel,
    edgeCallouts: [...new Set(edgeCallouts)].slice(0, 4),
  };
}
