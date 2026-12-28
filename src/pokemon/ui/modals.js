import {
  ALL_TYPES,
  createBuildFromSpecies,
  EV_PRESETS,
  getFallbackSpriteUrl,
  getSpecies,
  getSpriteUrl,
  NATURES,
  searchAbilities,
  searchItems,
  searchMoves,
  searchSpecies,
  TYPE_COLORS,
} from '../engine/dexIndex.js';
import { calcStats } from '../engine/battleCalc.js';
import { getQuickCatchSummary } from '../engine/catchCalc.js';
import { exportShowdownPaste, parseShowdownPaste } from '../engine/showdownPaste.js';
import { getActiveTypes } from '../engine/typeChart.js';

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderTypePill(type) {
  const bg = TYPE_COLORS[type] || '#667';
  return `<span class="type-pill" style="background:${bg}">${esc(type)}</span>`;
}

export function renderSprite(speciesId, name, small = false, shiny = false) {
  const url = getSpriteUrl(speciesId, shiny);
  const fallback = getFallbackSpriteUrl(speciesId, shiny);
  const initials = (name || '?').slice(0, 2).toUpperCase();
  return `
    <div class="mon-sprite-wrap ${small ? 'sm' : ''} ${shiny ? 'shiny-glow' : ''}">
      <img class="mon-sprite" src="${esc(url)}" alt="${esc(shiny ? `Shiny ${name}` : name)}" loading="lazy"
        onerror="if(!this.dataset.fb&&'${esc(fallback)}'){this.dataset.fb='1';this.src='${esc(fallback)}';}else{this.style.display='none';this.parentElement.textContent='${esc(initials)}';}">
    </div>
  `;
}

/**
 * Renders Normal + Shiny sprites side-by-side for one-glance comparison on recommendations & editors.
 */
export function renderDualSprite(speciesId, name, small = true) {
  return `
    <div class="dual-sprite-pair" title="Normal vs Shiny ${esc(name)}">
      <div class="dual-sprite-box">${renderSprite(speciesId, name, small, false)}</div>
      <div class="dual-sprite-box">
        ${renderSprite(speciesId, name, small, true)}
        <span class="dual-sprite-tag">✨</span>
      </div>
    </div>
  `;
}

function closeModal(root) {
  root.innerHTML = '';
}

/**
 * Opens the interactive Pokémon Slot Editor Modal for either Your Team or Opponent Team.
 */
export function openSlotEditorModal(root, { existingBuild, slotIndex, sideLabel, onSave, onRemove }) {
  let draft = existingBuild
    ? JSON.parse(JSON.stringify(existingBuild))
    : createBuildFromSpecies('incineroar');

  if (!draft.moves) draft.moves = [];
  while (draft.moves.length < 4) draft.moves.push('');
  if (!draft.evs) draft.evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  if (!draft.ivs) draft.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };

  const render = () => {
    const sp = getSpecies(draft.speciesId);
    const stats = calcStats(draft);
    const types = sp ? sp.types : ['Normal'];
    const catchInfo = getQuickCatchSummary(draft.speciesId);

    root.innerHTML = `
      <div class="modal-backdrop" id="slot-modal-backdrop">
        <div class="modal-box" role="dialog" aria-modal="true" aria-label="Edit Pokémon Slot">
          <div class="modal-header">
            <h3>${esc(sideLabel)} &bull; Slot ${slotIndex + 1}</h3>
            <button type="button" class="modal-close" id="modal-close-btn">&times;</button>
          </div>

          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-bottom:14px;">
            ${renderDualSprite(draft.speciesId, draft.name, false)}
            <div style="flex:1;min-width:150px;">
              <div style="font-weight:700;font-size:1rem;">${esc(draft.name)}</div>
              <div class="type-row">${types.map(renderTypePill).join('')}</div>
              ${catchInfo ? `
                <div style="display:flex;align-items:center;gap:6px;margin-top:5px;font-size:0.72rem;color:#ffe294;flex-wrap:wrap;">
                  <img class="ball-icon sm" src="${esc(catchInfo.ballSprite)}" alt="">
                  <span>CR: <strong>${catchInfo.catchRate}</strong> (${esc(catchInfo.difficulty.label)})${catchInfo.bestPrevo ? ` &bull; <span style="color:#7ef2be;">Pre-evo: ${esc(catchInfo.bestPrevo.name)} (CR ${catchInfo.bestPrevo.cr})</span>` : ` &bull; ${esc(catchInfo.bestBallName)}`}</span>
                </div>
              ` : ''}
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <label style="display:flex;align-items:center;gap:6px;font-size:0.78rem;cursor:pointer;color:#ffe294;">
                <input type="checkbox" id="ed-shiny" ${draft.shiny ? 'checked' : ''}>
                <span>✨ Shiny Form</span>
              </label>
              <label style="display:flex;align-items:center;gap:6px;font-size:0.78rem;cursor:pointer;">
                <input type="checkbox" id="ed-tera-active" ${draft.teraActive ? 'checked' : ''}>
                <span>Preview Tera Active</span>
              </label>
            </div>
          </div>

          <div class="form-grid">
            <div class="field-group">
              <label class="field-label" for="ed-species">Pok&eacute;mon Species</label>
              <input type="text" id="ed-species" class="vgc-input" value="${esc(draft.name)}" autocomplete="off" placeholder="Search Gen 9 species...">
              <div class="ac-dropdown" id="ac-species" style="display:none;"></div>
            </div>

            <div class="field-group">
              <label class="field-label" for="ed-item">Held Item</label>
              <input type="text" id="ed-item" class="vgc-input" value="${esc(draft.item || '')}" autocomplete="off" placeholder="Air Balloon, Focus Sash, Assault Vest...">
              <div class="ac-dropdown" id="ac-item" style="display:none;"></div>
            </div>

            <div class="field-group">
              <label class="field-label" for="ed-ability">Ability (Native or Theorycraft Override)</label>
              <input type="text" id="ed-ability" class="vgc-input" value="${esc(draft.ability || '')}" autocomplete="off" placeholder="e.g. Intimidate, Levitate, Flash Fire...">
              <div class="ac-dropdown" id="ac-ability" style="display:none;"></div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div class="field-group">
                <label class="field-label" for="ed-level">Level</label>
                <input type="number" id="ed-level" class="vgc-input" min="1" max="100" value="${esc(draft.level || 50)}">
              </div>
              <div class="field-group">
                <label class="field-label" for="ed-tera">Tera Type</label>
                <select id="ed-tera" class="vgc-select">
                  ${ALL_TYPES.map((t) => `<option value="${t}" ${draft.teraType === t ? 'selected' : ''}>${t}</option>`).join('')}
                </select>
              </div>
            </div>
          </div>

          <div style="margin-top:14px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
              <span class="field-label">Moveset (4 Moves &mdash; Learnset Shown First)</span>
            </div>
            <div class="form-grid">
              ${[0, 1, 2, 3].map((i) => `
                <div class="field-group">
                  <input type="text" class="vgc-input ed-move-input" data-move-idx="${i}" value="${esc(draft.moves[i] || '')}" autocomplete="off" placeholder="Move ${i + 1}...">
                  <div class="ac-dropdown" id="ac-move-${i}" style="display:none;"></div>
                </div>
              `).join('')}
            </div>
          </div>

          <div style="margin-top:14px;">
            <div class="form-grid">
              <div class="field-group">
                <label class="field-label" for="ed-preset">EV / IV Spread Preset</label>
                <select id="ed-preset" class="vgc-select">
                  <option value="">Custom Spread</option>
                  ${Object.entries(EV_PRESETS).map(([k, p]) => `<option value="${k}">${esc(p.label)}</option>`).join('')}
                </select>
              </div>
              <div class="field-group">
                <label class="field-label" for="ed-nature">Nature</label>
                <select id="ed-nature" class="vgc-select">
                  ${Object.entries(NATURES).map(([n, mod]) => {
                    const hint = mod.plus ? ` (+${mod.plus.toUpperCase()} / -${mod.minus.toUpperCase()})` : '';
                    return `<option value="${n}" ${draft.nature === n ? 'selected' : ''}>${n}${hint}</option>`;
                  }).join('')}
                </select>
              </div>
            </div>

            <div class="stat-bar-preview" id="ed-stat-preview">
              <div><div class="stat-cell-lbl">HP</div><div class="stat-cell-val">${stats.hp}</div></div>
              <div><div class="stat-cell-lbl">Atk</div><div class="stat-cell-val">${stats.atk}</div></div>
              <div><div class="stat-cell-lbl">Def</div><div class="stat-cell-val">${stats.def}</div></div>
              <div><div class="stat-cell-lbl">SpA</div><div class="stat-cell-val">${stats.spa}</div></div>
              <div><div class="stat-cell-lbl">SpD</div><div class="stat-cell-val">${stats.spd}</div></div>
              <div><div class="stat-cell-lbl">Spe ${stats.effSpe !== stats.spe ? '(Eff)' : ''}</div><div class="stat-cell-val">${stats.effSpe}</div></div>
            </div>
          </div>

          <div class="modal-footer">
            ${existingBuild ? `<button type="button" class="vgc-btn vgc-btn-ghost" id="ed-remove-btn" style="margin-right:auto;">Remove Slot</button>` : ''}
            <button type="button" class="vgc-btn vgc-btn-secondary" id="ed-cancel-btn">Cancel</button>
            <button type="button" class="vgc-btn vgc-btn-primary" id="ed-save-btn">Save Pok&eacute;mon</button>
          </div>
        </div>
      </div>
    `;

    bindEvents();
  };

  const updateStatPreview = () => {
    const stats = calcStats(draft);
    const el = root.querySelector('#ed-stat-preview');
    if (!el) return;
    el.innerHTML = `
      <div><div class="stat-cell-lbl">HP</div><div class="stat-cell-val">${stats.hp}</div></div>
      <div><div class="stat-cell-lbl">Atk</div><div class="stat-cell-val">${stats.atk}</div></div>
      <div><div class="stat-cell-lbl">Def</div><div class="stat-cell-val">${stats.def}</div></div>
      <div><div class="stat-cell-lbl">SpA</div><div class="stat-cell-val">${stats.spa}</div></div>
      <div><div class="stat-cell-lbl">SpD</div><div class="stat-cell-val">${stats.spd}</div></div>
      <div><div class="stat-cell-lbl">Spe ${stats.effSpe !== stats.spe ? '(Eff)' : ''}</div><div class="stat-cell-val">${stats.effSpe}</div></div>
    `;
  };

  const hideAllDropdowns = () => {
    root.querySelectorAll('.ac-dropdown').forEach((d) => { d.style.display = 'none'; });
  };

  const bindEvents = () => {
    const backdrop = root.querySelector('#slot-modal-backdrop');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(root);
      else if (!e.target.closest('.field-group')) hideAllDropdowns();
    });
    root.querySelector('#modal-close-btn').addEventListener('click', () => closeModal(root));
    root.querySelector('#ed-cancel-btn').addEventListener('click', () => closeModal(root));

    const removeBtn = root.querySelector('#ed-remove-btn');
    if (removeBtn) {
      removeBtn.addEventListener('click', () => {
        onRemove();
        closeModal(root);
      });
    }

    root.querySelector('#ed-save-btn').addEventListener('click', () => {
      draft.moves = draft.moves.map((m) => (m || '').trim()).filter(Boolean);
      onSave(draft);
      closeModal(root);
    });

    // Species autocomplete
    const spInput = root.querySelector('#ed-species');
    const spDrop = root.querySelector('#ac-species');
    const showSpDrop = () => {
      const matches = searchSpecies(spInput.value, 14);
      spDrop.innerHTML = matches.map((s) => `
        <div class="ac-item" data-sp-id="${esc(s.id)}">
          <span><strong>${esc(s.name)}</strong></span>
          <span class="type-row" style="margin:0;">${s.types.map(renderTypePill).join('')}</span>
        </div>
      `).join('');
      spDrop.style.display = matches.length ? 'block' : 'none';
      spDrop.querySelectorAll('.ac-item').forEach((el) => {
        el.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          const newBuild = createBuildFromSpecies(el.dataset.spId, { level: draft.level });
          if (newBuild) {
            draft = newBuild;
            while (draft.moves.length < 4) draft.moves.push('');
            render();
          }
        });
      });
    };
    spInput.addEventListener('focus', () => { hideAllDropdowns(); showSpDrop(); });
    spInput.addEventListener('input', showSpDrop);

    // Item autocomplete
    const itemInput = root.querySelector('#ed-item');
    const itemDrop = root.querySelector('#ac-item');
    const showItemDrop = () => {
      const matches = searchItems(itemInput.value, 14);
      itemDrop.innerHTML = `<div class="ac-item" data-item-name=""><span><em>(No Item)</em></span></div>` +
        matches.map((it) => `
          <div class="ac-item" data-item-name="${esc(it.name)}">
            <span><strong>${esc(it.name)}</strong></span>
            <span class="ac-item-sub">${esc((it.desc || '').slice(0, 48))}</span>
          </div>
        `).join('');
      itemDrop.style.display = 'block';
      itemDrop.querySelectorAll('.ac-item').forEach((el) => {
        el.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          draft.item = el.dataset.itemName;
          itemInput.value = draft.item;
          itemDrop.style.display = 'none';
          updateStatPreview();
        });
      });
    };
    itemInput.addEventListener('focus', () => { hideAllDropdowns(); showItemDrop(); });
    itemInput.addEventListener('input', () => { draft.item = itemInput.value; showItemDrop(); updateStatPreview(); });

    // Ability autocomplete
    const abInput = root.querySelector('#ed-ability');
    const abDrop = root.querySelector('#ac-ability');
    const showAbDrop = () => {
      const matches = searchAbilities(abInput.value, draft.speciesId, 14);
      abDrop.innerHTML = matches.map((a) => `
        <div class="ac-item" data-ab-name="${esc(a.name)}">
          <span><strong>${esc(a.name)}</strong> ${a.native ? '<span style="color:#3ddc97;font-size:0.68rem;">(Native)</span>' : '<span style="color:#ffbe4f;font-size:0.68rem;">(Custom)</span>'}</span>
          <span class="ac-item-sub">${esc((a.desc || '').slice(0, 42))}</span>
        </div>
      `).join('');
      abDrop.style.display = matches.length ? 'block' : 'none';
      abDrop.querySelectorAll('.ac-item').forEach((el) => {
        el.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          draft.ability = el.dataset.abName;
          abInput.value = draft.ability;
          abDrop.style.display = 'none';
          updateStatPreview();
        });
      });
    };
    abInput.addEventListener('focus', () => { hideAllDropdowns(); showAbDrop(); });
    abInput.addEventListener('input', () => { draft.ability = abInput.value; showAbDrop(); updateStatPreview(); });

    // Moves autocomplete
    root.querySelectorAll('.ed-move-input').forEach((inp) => {
      const idx = Number(inp.dataset.moveIdx);
      const drop = root.querySelector(`#ac-move-${idx}`);
      const showMoveDrop = () => {
        const matches = searchMoves(inp.value, draft.speciesId, 16);
        drop.innerHTML = matches.map((m) => `
          <div class="ac-item" data-mv-name="${esc(m.name)}">
            <span><strong>${esc(m.name)}</strong> ${m.legal === false ? '<span style="color:#ffbe4f;font-size:0.66rem;">(Custom)</span>' : ''}</span>
            <span style="display:flex;align-items:center;gap:5px;">
              ${renderTypePill(m.type)}
              <span class="ac-item-sub">${m.cat === 'T' ? 'Status' : `${m.cat === 'P' ? 'Phys' : 'Spec'} ${m.bp || '—'}`}</span>
            </span>
          </div>
        `).join('');
        drop.style.display = matches.length ? 'block' : 'none';
        drop.querySelectorAll('.ac-item').forEach((el) => {
          el.addEventListener('mousedown', (ev) => {
            ev.preventDefault();
            draft.moves[idx] = el.dataset.mvName;
            inp.value = draft.moves[idx];
            drop.style.display = 'none';
          });
        });
      };
      inp.addEventListener('focus', () => { hideAllDropdowns(); showMoveDrop(); });
      inp.addEventListener('input', () => { draft.moves[idx] = inp.value; showMoveDrop(); });
    });

    // Level, Tera, Preset, Nature
    root.querySelector('#ed-level').addEventListener('input', (e) => {
      draft.level = Math.max(1, Math.min(100, parseInt(e.target.value, 10) || 50));
      updateStatPreview();
    });
    root.querySelector('#ed-tera').addEventListener('change', (e) => {
      draft.teraType = e.target.value;
    });
    root.querySelector('#ed-tera-active').addEventListener('change', (e) => {
      draft.teraActive = e.target.checked;
    });
    root.querySelector('#ed-shiny').addEventListener('change', (e) => {
      draft.shiny = e.target.checked;
    });
    root.querySelector('#ed-preset').addEventListener('change', (e) => {
      const preset = EV_PRESETS[e.target.value];
      if (!preset) return;
      draft.nature = preset.nature;
      draft.evs = { ...preset.evs };
      draft.ivs = { ...preset.ivs };
      root.querySelector('#ed-nature').value = draft.nature;
      updateStatPreview();
    });
    root.querySelector('#ed-nature').addEventListener('change', (e) => {
      draft.nature = e.target.value;
      updateStatPreview();
    });
  };

  render();
}

/**
 * Showdown / Poképaste Import & Export Modal
 */
export function openPasteModal(root, { mode, sideLabel, currentTeam, onImport }) {
  const initialText = mode === 'export' ? exportShowdownPaste(currentTeam) : '';

  root.innerHTML = `
    <div class="modal-backdrop" id="paste-backdrop">
      <div class="modal-box" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>${mode === 'import' ? `Import Showdown Paste &rarr; ${esc(sideLabel)}` : `Export ${esc(sideLabel)} (Showdown Format)`}</h3>
          <button type="button" class="modal-close" id="paste-close">&times;</button>
        </div>
        <p style="font-size:0.8rem;color:var(--vgc-text-muted);margin-bottom:10px;">
          ${mode === 'import'
            ? 'Paste any Pok&eacute;mon Showdown / Pok&eacute;paste team (1&ndash;6 Pok&eacute;mon with items, abilities, levels, Tera types, EVs, and moves).'
            : 'Copy this standard Showdown paste to share or import into Pok&eacute;mon Showdown.'}
        </p>
        <textarea class="paste-textarea" id="paste-textarea" placeholder="Incineroar @ Safety Goggles&#10;Ability: Intimidate&#10;Level: 50&#10;Tera Type: Ghost&#10;- Fake Out&#10;- Flare Blitz&#10;- Knock Off&#10;- Parting Shot">${esc(initialText)}</textarea>
        <div class="modal-footer">
          <button type="button" class="vgc-btn vgc-btn-secondary" id="paste-cancel">Close</button>
          ${mode === 'import'
            ? `<button type="button" class="vgc-btn vgc-btn-primary" id="paste-apply">Import Team</button>`
            : `<button type="button" class="vgc-btn vgc-btn-primary" id="paste-copy">Copy to Clipboard</button>`}
        </div>
      </div>
    </div>
  `;

  const close = () => closeModal(root);
  root.querySelector('#paste-backdrop').addEventListener('click', (e) => { if (e.target.id === 'paste-backdrop') close(); });
  root.querySelector('#paste-close').addEventListener('click', close);
  root.querySelector('#paste-cancel').addEventListener('click', close);

  if (mode === 'import') {
    root.querySelector('#paste-apply').addEventListener('click', () => {
      const parsed = parseShowdownPaste(root.querySelector('#paste-textarea').value);
      if (parsed.length > 0) {
        onImport(parsed);
        close();
      }
    });
  } else {
    root.querySelector('#paste-copy').addEventListener('click', async () => {
      const ta = root.querySelector('#paste-textarea');
      try {
        await navigator.clipboard.writeText(ta.value);
      } catch {
        ta.select();
        document.execCommand('copy');
      }
      root.querySelector('#paste-copy').textContent = 'Copied!';
    });
  }
}

/**
 * Detailed 1v1 Matchup Breakdown Modal (all 4 moves both ways + speed + edge cases).
 */
export function openMatchupBreakdownModal(root, matchup) {
  const { myMon, oppMon, myStats, oppStats, speedStatus, myMoves, oppMoves, verdictLabel, verdict, edgeCallouts } = matchup;
  const myTypes = getActiveTypes(myMon);
  const oppTypes = getActiveTypes(oppMon);

  const renderMoveRows = (rows) => {
    if (!rows.length) return `<p class="panel-card-sub">No moves configured.</p>`;
    return rows.map((r) => `
      <div class="move-breakdown-row">
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            ${renderTypePill(r.moveType)}
            <strong style="font-size:0.84rem;">${esc(r.move.name)}</strong>
            <span style="font-size:0.7rem;color:var(--vgc-text-muted);">${r.isStatus ? 'Status' : `${r.eff}x`}</span>
          </div>
          ${r.notes.length ? `<div style="font-size:0.71rem;color:#ffd58a;margin-top:3px;">${r.notes.map(esc).join(' • ')}</div>` : ''}
        </div>
        <div style="text-align:right;white-space:nowrap;">
          <div style="font-weight:700;font-size:0.84rem;color:${r.blockedBy ? '#ff94a7' : r.avgPct >= 95 ? '#7ef2be' : '#eef2fa'};">
            ${r.isStatus ? (r.blockedBy ? 'Blocked' : 'Utility') : r.blockedBy ? '0%' : `${r.minPct}–${r.maxPct}%`}
          </div>
          <div style="font-size:0.69rem;color:var(--vgc-text-muted);">${esc(r.koText)}</div>
        </div>
      </div>
    `).join('');
  };

  root.innerHTML = `
    <div class="modal-backdrop" id="mu-backdrop">
      <div class="modal-box" role="dialog" aria-modal="true" style="max-width:780px;">
        <div class="modal-header">
          <h3>Matchup Breakdown &bull; ${esc(myMon.name)} vs ${esc(oppMon.label || oppMon.name)}</h3>
          <button type="button" class="modal-close" id="mu-close">&times;</button>
        </div>

        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;padding:12px;border-radius:11px;background:rgba(255,255,255,0.03);border:1px solid var(--vgc-border);">
          <div style="display:flex;align-items:center;gap:10px;">
            ${renderSprite(myMon.speciesId, myMon.name, true)}
            <div>
              <strong>${esc(myMon.name)}</strong> <span class="lv-tag">Lv.${myMon.level || 50}</span>
              <div class="type-row">${myTypes.map(renderTypePill).join('')}</div>
              <div style="font-size:0.71rem;color:var(--vgc-text-muted);margin-top:2px;">${esc(myMon.ability || '—')} • ${esc(myMon.item || 'No Item')} • Spe ${myStats.effSpe}</div>
            </div>
          </div>

          <div style="text-align:center;">
            <span class="mu-verdict mu-${verdict}" style="padding:4px 10px;border-radius:7px;display:inline-block;">${esc(verdictLabel)}</span>
            <div style="font-size:0.72rem;color:var(--vgc-text-muted);margin-top:4px;">
              ${speedStatus === 'faster' ? '⚡ You outspeed' : speedStatus === 'slower' ? '🐢 Opponent outspeeds' : '⚖️ Speed tie'} (${myStats.effSpe} vs ${oppStats.effSpe})
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:10px;">
            <div style="text-align:right;">
              <strong>${esc(oppMon.label || oppMon.name)}</strong> <span class="lv-tag">Lv.${oppMon.level || 50}</span>
              <div class="type-row" style="justify-content:flex-end;">${oppTypes.map(renderTypePill).join('')}</div>
              <div style="font-size:0.71rem;color:var(--vgc-text-muted);margin-top:2px;">${esc(oppMon.ability || '—')} • ${esc(oppMon.item || 'No Item')} • Spe ${oppStats.effSpe}</div>
            </div>
            ${renderSprite(oppMon.speciesId, oppMon.name, true)}
          </div>
        </div>

        ${edgeCallouts.length ? `
          <div style="margin-bottom:14px;padding:10px 12px;border-radius:10px;background:rgba(255,190,79,0.1);border:1px solid rgba(255,190,79,0.32);font-size:0.78rem;color:#ffe0a3;">
            <strong>Active Edge Cases:</strong> ${edgeCallouts.map(esc).join(' &bull; ')}
          </div>
        ` : ''}

        <div class="two-col">
          <div>
            <div class="field-label" style="margin-bottom:8px;">Your Moves &rarr; ${esc(oppMon.name)}</div>
            ${renderMoveRows(myMoves)}
          </div>
          <div>
            <div class="field-label" style="margin-bottom:8px;">Opponent Moves &rarr; ${esc(myMon.name)}</div>
            ${renderMoveRows(oppMoves)}
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="vgc-btn vgc-btn-primary" id="mu-done">Close</button>
        </div>
      </div>
    </div>
  `;

  const close = () => closeModal(root);
  root.querySelector('#mu-backdrop').addEventListener('click', (e) => { if (e.target.id === 'mu-backdrop') close(); });
  root.querySelector('#mu-close').addEventListener('click', close);
  root.querySelector('#mu-done').addEventListener('click', close);
}
