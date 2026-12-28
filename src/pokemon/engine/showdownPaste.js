import { createBuildFromSpecies, getItem, getMove, getSpecies } from './dexIndex.js';

const STAT_MAP = {
  HP: 'hp', Atk: 'atk', Def: 'def', SpA: 'spa', SpD: 'spd', Spe: 'spe',
};

/**
 * Parses a standard Pokémon Showdown / Poképaste team text into up to 6 builds.
 */
export function parseShowdownPaste(text) {
  if (!text || !text.trim()) return [];
  const blocks = text
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n\s*\n+/)
    .slice(0, 6);

  const builds = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) continue;

    // Line 1: [Nickname (Species) | Species] [(M)|(F)] [@ Item]
    let header = lines[0];
    let item = '';
    if (header.includes('@')) {
      const parts = header.split('@');
      header = parts[0].trim();
      const rawItem = parts.slice(1).join('@').trim();
      const foundItem = getItem(rawItem);
      item = foundItem ? foundItem.name : rawItem;
    }

    // Strip gender marker (M) or (F)
    header = header.replace(/\s+\([MF]\)\s*$/, '').trim();

    // Handle Nickname (Species)
    let speciesName = header;
    const parenMatch = header.match(/\(([^()]+)\)\s*$/);
    if (parenMatch) {
      speciesName = parenMatch[1].trim();
    }

    const sp = getSpecies(speciesName);
    if (!sp) continue;

    const overrides = {
      item,
      moves: [],
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
    };
    let hasEvs = false;

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^Ability:/i.test(line)) {
        overrides.ability = line.replace(/^Ability:/i, '').trim();
      } else if (/^Level:/i.test(line)) {
        const lv = parseInt(line.replace(/^Level:/i, '').trim(), 10);
        if (!Number.isNaN(lv)) overrides.level = Math.max(1, Math.min(100, lv));
      } else if (/^Tera Type:/i.test(line)) {
        overrides.teraType = line.replace(/^Tera Type:/i, '').trim();
      } else if (/^Shiny:\s*Yes/i.test(line)) {
        overrides.shiny = true;
      } else if (/^EVs:/i.test(line)) {
        hasEvs = true;
        const parts = line.replace(/^EVs:/i, '').split('/');
        for (const p of parts) {
          const m = p.trim().match(/^(\d+)\s+(HP|Atk|Def|SpA|SpD|Spe)$/i);
          if (m) {
            const key = STAT_MAP[Object.keys(STAT_MAP).find((k) => k.toLowerCase() === m[2].toLowerCase())];
            if (key) overrides.evs[key] = parseInt(m[1], 10);
          }
        }
      } else if (/^IVs:/i.test(line)) {
        const parts = line.replace(/^IVs:/i, '').split('/');
        for (const p of parts) {
          const m = p.trim().match(/^(\d+)\s+(HP|Atk|Def|SpA|SpD|Spe)$/i);
          if (m) {
            const key = STAT_MAP[Object.keys(STAT_MAP).find((k) => k.toLowerCase() === m[2].toLowerCase())];
            if (key) overrides.ivs[key] = parseInt(m[1], 10);
          }
        }
      } else if (/Nature$/i.test(line)) {
        overrides.nature = line.replace(/\s*Nature$/i, '').trim();
      } else if (/^[-•*]\s*/.test(line)) {
        const rawMove = line.replace(/^[-•*]\s*/, '').trim();
        const foundMove = getMove(rawMove);
        if (overrides.moves.length < 4) {
          overrides.moves.push(foundMove ? foundMove.name : rawMove);
        }
      }
    }

    if (!hasEvs) delete overrides.evs;
    if (overrides.moves.length === 0) delete overrides.moves;

    const build = createBuildFromSpecies(sp, overrides);
    if (build) builds.push(build);
  }

  return builds;
}

/**
 * Exports an array of builds back into standard Pokémon Showdown paste format.
 */
export function exportShowdownPaste(team) {
  return (team || [])
    .filter(Boolean)
    .map((mon) => {
      const lines = [];
      lines.push(mon.item ? `${mon.name} @ ${mon.item}` : mon.name);
      if (mon.ability) lines.push(`Ability: ${mon.ability}`);
      if (mon.level && mon.level !== 100) lines.push(`Level: ${mon.level}`);
      if (mon.shiny) lines.push('Shiny: Yes');
      if (mon.teraType) lines.push(`Tera Type: ${mon.teraType}`);

      const evParts = Object.entries(STAT_MAP)
        .filter(([, k]) => (mon.evs?.[k] || 0) > 0)
        .map(([label, k]) => `${mon.evs[k]} ${label}`);
      if (evParts.length) lines.push(`EVs: ${evParts.join(' / ')}`);

      if (mon.nature) lines.push(`${mon.nature} Nature`);

      const ivParts = Object.entries(STAT_MAP)
        .filter(([, k]) => mon.ivs?.[k] !== undefined && mon.ivs[k] !== 31)
        .map(([label, k]) => `${mon.ivs[k]} ${label}`);
      if (ivParts.length) lines.push(`IVs: ${ivParts.join(' / ')}`);

      for (const mv of mon.moves || []) {
        if (mv) lines.push(`- ${mv}`);
      }
      return lines.join('\n');
    })
    .join('\n\n');
}
