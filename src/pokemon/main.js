import { initHubSidebar } from '../hub/sidebar.js';
import {
  ALL_TYPES,
  createBuildFromSpecies,
  getMove,
  getSpecies,
  searchAbilities,
  searchItems,
  searchSpecies,
  toId,
  TYPE_COLORS,
} from './engine/dexIndex.js';
import { getActiveTypes } from './engine/typeChart.js';
import { evaluateMatchup } from './engine/battleCalc.js';
import {
  analyzeMatchupGrid,
  analyzeMetaBenchmark,
  analyzeTypeCoverage,
  generateRecommendations,
} from './engine/teamAnalyzer.js';
import {
  SAMPLE_OPPONENT_TEAMS,
  SAMPLE_TEAMS,
  VGC_META_POOL,
} from './data/vgcMeta.js';
import {
  esc,
  openMatchupBreakdownModal,
  openPasteModal,
  openSlotEditorModal,
  renderSprite,
  renderTypePill,
} from './ui/modals.js';

// Mount shared Entry Nexus left rail
initHubSidebar({ activeAppId: 'pokemon' });

const STORAGE_KEY = 'entry_nexus_vgc_lab_v1';

// Edge-case highlight items/abilities for badge emphasis
const EDGE_ITEMS = new Set(['airballoon', 'assaultvest', 'focussash', 'eviolite', 'safetygoggles', 'covertcloak', 'clearamulet']);
const EDGE_ABILITIES = new Set(['levitate', 'flashfire', 'waterabsorb', 'stormdrain', 'voltabsorb', 'lightningrod', 'eartheater', 'wellbakedbody', 'goodasgold', 'armortail', 'moldbreaker', 'unseenfist', 'intimidate', 'wonderguard']);

const CUSTOM_EDGE_PRESETS = [
  { label: 'Magnezone + Air Balloon', speciesId: 'magnezone', ability: 'Sturdy', item: 'Air Balloon', teraType: 'Flying', teraActive: false },
  { label: 'Magnezone + Levitate', speciesId: 'magnezone', ability: 'Levitate', item: 'Assault Vest', teraType: 'Steel', teraActive: false },
  { label: 'Heatran + Air Balloon', speciesId: 'heatran', ability: 'Flash Fire', item: 'Air Balloon', teraType: 'Grass', teraActive: false },
  { label: 'Gholdengo + Air Balloon', speciesId: 'gholdengo', ability: 'Good as Gold', item: 'Air Balloon', teraType: 'Steel', teraActive: false },
  { label: 'Gastrodon + Storm Drain', speciesId: 'gastrodon', ability: 'Storm Drain', item: 'Sitrus Berry', teraType: 'Fire', teraActive: false },
  { label: 'Porygon2 + Eviolite', speciesId: 'porygon2', ability: 'Download', item: 'Eviolite', teraType: 'Flying', teraActive: false },
];

// Reactive application state
const state = loadInitialState();

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.myTeam) && Array.isArray(parsed.oppTeam)) {
        return {
          myTeam: padToSix(parsed.myTeam),
          oppTeam: padToSix(parsed.oppTeam),
          activeTab: parsed.activeTab || 'coverage',
          doubles: parsed.doubles !== undefined ? parsed.doubles : true,
          metaFilter: parsed.metaFilter || 'all',
          metaSearch: '',
          customTarget: parsed.customTarget || {
            speciesId: 'magnezone',
            name: 'Magnezone',
            level: 50,
            ability: 'Levitate',
            item: 'Air Balloon',
            teraType: 'Steel',
            teraActive: false,
            moves: ['Thunderbolt', 'Flash Cannon', 'Body Press', 'Protect'],
          },
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  // Default to the 4-Slot Core Draft (2 open slots!) + Sample Balance Opponent so every tab is immediately alive
  return {
    myTeam: padToSix(SAMPLE_TEAMS['draft-4'].members.map((m) => JSON.parse(JSON.stringify(m)))),
    oppTeam: padToSix(SAMPLE_OPPONENT_TEAMS['opp-edge'].members.map((m) => JSON.parse(JSON.stringify(m)))),
    activeTab: 'coverage',
    doubles: true,
    metaFilter: 'all',
    metaSearch: '',
    customTarget: {
      speciesId: 'magnezone',
      name: 'Magnezone',
      level: 50,
      ability: 'Levitate',
      item: 'Air Balloon',
      teraType: 'Steel',
      teraActive: false,
      moves: ['Thunderbolt', 'Flash Cannon', 'Body Press', 'Protect'],
    },
  };
}

function padToSix(arr) {
  const res = (arr || []).slice(0, 6);
  while (res.length < 6) res.push(null);
  return res;
}

function saveState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        myTeam: state.myTeam,
        oppTeam: state.oppTeam,
        activeTab: state.activeTab,
        doubles: state.doubles,
        metaFilter: state.metaFilter,
        customTarget: state.customTarget,
      })
    );
  } catch {
    // ignore
  }
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('vgc-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('visible'), 2600);
}

const modalRoot = document.getElementById('vgc-modal-root');

// =========================================================================
// RENDER ROSTER STRIP (Reusable for both Your Team and Opponent Team)
// =========================================================================
function renderRosterGrid(container, team, side) {
  const isOpp = side === 'opp';
  container.innerHTML = team.map((mon, idx) => {
    if (!mon) {
      return `
        <div class="slot-card empty-slot ${isOpp ? 'opp-card' : ''}" data-side="${side}" data-slot="${idx}">
          <div class="empty-plus">+</div>
          <div style="font-size:0.78rem;font-weight:600;">Slot ${idx + 1}</div>
          <div style="font-size:0.69rem;opacity:0.8;">Add Pok&eacute;mon</div>
        </div>
      `;
    }

    const activeTypes = getActiveTypes(mon);
    const abEdge = EDGE_ABILITIES.has(toId(mon.ability));
    const itemEdge = EDGE_ITEMS.has(toId(mon.item));
    const movesHtml = [0, 1, 2, 3].map((mi) => {
      const mvName = mon.moves?.[mi];
      if (!mvName) return `<div class="mini-move" style="opacity:0.35;">—</div>`;
      const mv = getMove(mvName);
      const color = TYPE_COLORS[mv?.type] || '#778';
      return `<div class="mini-move" title="${esc(mvName)}"><span class="type-dot" style="background:${color}"></span><span>${esc(mvName)}</span></div>`;
    }).join('');

    return `
      <div class="slot-card ${isOpp ? 'opp-card' : ''}" data-side="${side}" data-slot="${idx}">
        <button type="button" class="slot-remove-btn" data-remove-side="${side}" data-remove-slot="${idx}" title="Remove from slot">&times;</button>
        <div class="slot-top">
          ${renderSprite(mon.speciesId, mon.name)}
          <div class="slot-title-col">
            <div class="slot-name-row">
              <span class="slot-name" title="${esc(mon.label || mon.name)}">${esc(mon.name)}</span>
              <span class="lv-tag">Lv.${mon.level || 50}</span>
            </div>
            <div class="type-row">
              ${activeTypes.map(renderTypePill).join('')}
              <button type="button" class="tera-toggle-btn ${mon.teraActive ? 'active' : ''}" data-tera-side="${side}" data-tera-slot="${idx}" title="Toggle Terastallization (${esc(mon.teraType || 'Normal')})">
                Tera ${esc((mon.teraType || 'Nor').slice(0, 3))}
              </button>
            </div>
          </div>
        </div>

        <div class="slot-meta-line">
          <span class="meta-chip ${abEdge ? 'edge' : ''}" title="Ability: ${esc(mon.ability || 'None')}">${esc(mon.ability || 'No Ability')}</span>
          <span class="meta-chip ${itemEdge ? 'edge' : ''}" title="Held Item: ${esc(mon.item || 'None')}">${esc(mon.item || 'No Item')}</span>
        </div>

        <div class="slot-moves">${movesHtml}</div>
      </div>
    `;
  }).join('');

  // Bind card clicks, remove buttons, and Tera toggles
  container.querySelectorAll('.slot-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-remove-slot]') || e.target.closest('[data-tera-slot]')) return;
      const s = card.dataset.side;
      const idx = Number(card.dataset.slot);
      const arr = s === 'my' ? state.myTeam : state.oppTeam;
      openSlotEditorModal(modalRoot, {
        existingBuild: arr[idx],
        slotIndex: idx,
        sideLabel: s === 'my' ? 'Your Team' : 'Opponent Team',
        onSave: (updated) => {
          arr[idx] = updated;
          saveState();
          renderAll();
          showToast(`Saved ${updated.name} to ${s === 'my' ? 'Your Team' : 'Opponent'} Slot ${idx + 1}`);
        },
        onRemove: () => {
          arr[idx] = null;
          saveState();
          renderAll();
        },
      });
    });
  });

  container.querySelectorAll('[data-remove-slot]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const s = btn.dataset.removeSide;
      const idx = Number(btn.dataset.removeSlot);
      if (s === 'my') state.myTeam[idx] = null;
      else state.oppTeam[idx] = null;
      saveState();
      renderAll();
    });
  });

  container.querySelectorAll('[data-tera-slot]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const s = btn.dataset.teraSide;
      const idx = Number(btn.dataset.teraSlot);
      const arr = s === 'my' ? state.myTeam : state.oppTeam;
      if (arr[idx]) {
        arr[idx].teraActive = !arr[idx].teraActive;
        saveState();
        renderAll();
      }
    });
  });
}

// =========================================================================
// TAB 1: TYPE & EDGE-CASE COVERAGE
// =========================================================================
function renderCoverageTab(panel, coverage) {
  const myActive = state.myTeam.filter(Boolean);
  if (!myActive.length) {
    panel.innerHTML = `<div class="panel-card empty-state">Add at least one Pok&eacute;mon to Your Team (or load a Sample Team above) to analyze type coverage and edge-case walls.</div>`;
    return;
  }

  // Evaluate custom edge-case target against every team member
  const ct = state.customTarget;
  const ctSp = getSpecies(ct.speciesId) || getSpecies('magnezone');
  const ctFull = createBuildFromSpecies(ctSp, {
    level: ct.level || 50,
    ability: ct.ability,
    item: ct.item,
    teraType: ct.teraType,
    teraActive: ct.teraActive,
    moves: ct.moves?.length ? ct.moves : ['Thunderbolt', 'Flash Cannon', 'Body Press', 'Protect'],
  });
  const ctResults = myActive.map((mon) => evaluateMatchup(mon, ctFull, { doubles: state.doubles }));
  const ctBest = [...ctResults].sort((a, b) => b.score - a.score)[0];

  const formatMult = (m) => {
    if (m === 0) return `<span class="mult-chip mult-0">0x</span>`;
    if (m <= 0.25) return `<span class="mult-chip mult-025">&frac14;x</span>`;
    if (m < 1) return `<span class="mult-chip mult-05">&frac12;x</span>`;
    if (m === 1) return `<span class="mult-chip mult-1">1x</span>`;
    if (m >= 4) return `<span class="mult-chip mult-4">4x</span>`;
    if (m >= 2) return `<span class="mult-chip mult-2">2x</span>`;
    return `<span class="mult-chip mult-1">${m}x</span>`;
  };

  panel.innerHTML = `
    <!-- Custom Edge-Case Tester (e.g. Magnezone + Levitate / Air Balloon) -->
    <div class="panel-card">
      <div class="panel-card-header">
        <div>
          <div class="panel-card-title">Custom Ability / Item / Tera Edge-Case Tester</div>
          <div class="panel-card-sub">Test ANY frustrating combo (e.g., Magnezone with Levitate or Air Balloon) to see how every member of your team handles it.</div>
        </div>
        ${ctBest ? `<span class="status-badge ${ctBest.score >= 25 ? 'covered' : ctBest.score >= 0 ? 'shaky' : 'unanswered'}">Best Answer: ${esc(ctBest.myMon.name)} (${ctBest.bestMyMove ? `${Math.round(ctBest.bestMyMove.avgPct)}% ${esc(ctBest.bestMyMove.move.name)}` : 'None'})</span>` : ''}
      </div>

      <div class="preset-pills">
        ${CUSTOM_EDGE_PRESETS.map((p, i) => `<button type="button" class="preset-pill" data-edge-preset="${i}">${esc(p.label)}</button>`).join('')}
      </div>

      <div class="edge-tester-bar">
        <div class="field-group" style="min-width:170px;">
          <label class="field-label">Target Species</label>
          <input type="text" id="ct-species" class="vgc-input" value="${esc(ctFull.name)}" autocomplete="off">
          <div class="ac-dropdown" id="ct-ac-species" style="display:none;"></div>
        </div>
        <div class="field-group" style="min-width:170px;">
          <label class="field-label">Ability Override</label>
          <input type="text" id="ct-ability" class="vgc-input" value="${esc(ct.ability || '')}" autocomplete="off" placeholder="e.g. Levitate, Flash Fire">
          <div class="ac-dropdown" id="ct-ac-ability" style="display:none;"></div>
        </div>
        <div class="field-group" style="min-width:170px;">
          <label class="field-label">Held Item</label>
          <input type="text" id="ct-item" class="vgc-input" value="${esc(ct.item || '')}" autocomplete="off" placeholder="e.g. Air Balloon, Assault Vest">
          <div class="ac-dropdown" id="ct-ac-item" style="display:none;"></div>
        </div>
        <div class="field-group" style="min-width:120px;">
          <label class="field-label">Tera Type</label>
          <select id="ct-tera" class="vgc-select">
            ${ALL_TYPES.map((t) => `<option value="${t}" ${ct.teraType === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <label style="display:flex;align-items:center;gap:6px;font-size:0.78rem;margin-top:16px;cursor:pointer;">
          <input type="checkbox" id="ct-tera-active" ${ct.teraActive ? 'checked' : ''}>
          <span>Tera Active</span>
        </label>
      </div>

      <div class="edge-result-grid">
        ${ctResults.map((res, i) => {
          const blocked = res.myMoves.filter((m) => m.blockedBy);
          const best = res.bestMyMove;
          return `
            <div class="edge-mon-card" data-ct-inspect="${i}" style="cursor:pointer;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                <div style="display:flex;align-items:center;gap:7px;">
                  ${renderSprite(res.myMon.speciesId, res.myMon.name, true)}
                  <strong style="font-size:0.82rem;">${esc(res.myMon.name)}</strong>
                </div>
                <span class="mu-verdict mu-${res.verdict}" style="padding:2px 6px;border-radius:5px;">${esc(res.verdictLabel)}</span>
              </div>
              <div style="font-size:0.75rem;color:#d6e1f2;">
                Best: <strong>${best ? `${esc(best.move.name)} (${best.minPct}–${best.maxPct}%)` : 'No damaging hit'}</strong>
              </div>
              ${blocked.length ? `<div style="font-size:0.7rem;color:#ffd485;">Blocked: ${blocked.map((b) => `${esc(b.move.name)} (${esc(b.blockedBy)})`).join(', ')}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <!-- VGC Role Checklist -->
    <div class="panel-card">
      <div class="panel-card-header">
        <div>
          <div class="panel-card-title">VGC Team Role Checklist</div>
          <div class="panel-card-sub">
            Offense Split: <strong>${coverage.roles.physicalCount} Physical</strong> / <strong>${coverage.roles.specialCount} Special</strong> &bull;
            Protect/Detect on <strong>${coverage.roles.protectCount}/${coverage.roles.teamSize}</strong> slots
          </div>
        </div>
      </div>
      <div class="role-grid">
        ${coverage.roles.checklist.map((r) => `
          <div class="role-item ${r.ok ? 'ok' : 'missing'}" title="${esc(r.providers.join(', '))}">
            <span>${esc(r.label)}</span>
            <span class="role-status">${r.ok ? `✓ ${r.providers.length}` : 'Missing'}</span>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- 18-Type Defensive & Offensive Coverage Table -->
    <div class="panel-card">
      <div class="panel-card-header">
        <div>
          <div class="panel-card-title">18-Type Defensive &amp; Offensive Matrix</div>
          <div class="panel-card-sub">Defensive multipliers include your team&rsquo;s Abilities, Items (Air Balloon, Thick Fat, Levitate, etc.) &amp; active Tera toggles. Offensive column checks your actual movesets.</div>
        </div>
      </div>

      <div class="table-scroll">
        <table class="cov-table">
          <thead>
            <tr>
              <th>Type</th>
              ${myActive.map((m) => `<th>${esc(m.name)}</th>`).join('')}
              <th>Weak</th>
              <th>Resist / Imm</th>
              <th style="text-align:left;">Your Super-Effective Answers</th>
            </tr>
          </thead>
          <tbody>
            ${coverage.defensive.map((defRow, idx) => {
              const offRow = coverage.offensive[idx];
              return `
                <tr class="${defRow.severity === 'critical' ? 'row-critical' : defRow.severity === 'warning' ? 'row-warning' : ''}">
                  <td>${renderTypePill(defRow.type)}</td>
                  ${defRow.cells.map((c) => `
                    <td title="${esc(c.reasons.join(' • ') || `${c.mult}x`)}">
                      ${formatMult(c.mult)}${c.reasons.length ? '<span style="color:#4af3ff;font-size:0.65rem;margin-left:2px;">*</span>' : ''}
                    </td>
                  `).join('')}
                  <td style="font-weight:700;color:${defRow.weakCount >= 3 ? '#ff8fa3' : defRow.weakCount >= 2 ? '#ffd07a' : 'var(--vgc-text-muted)'};">${defRow.weakCount}</td>
                  <td style="font-weight:700;color:${defRow.resistCount + defRow.immuneCount === 0 ? '#ff8fa3' : '#7ef2be'};">${defRow.resistCount + defRow.immuneCount}</td>
                  <td style="text-align:left;">
                    ${offRow.uncovered
                      ? `<span class="uncovered-tag">No SE Move</span>`
                      : `<div class="se-hit-list">${offRow.seHits.map((h) => `<span class="se-hit-chip">${esc(h.monName)}: ${esc(h.move.name)}</span>`).join('')}</div>`}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <!-- Edge-Case Wall Scanner + 171 Dual-Type Pair Scanner -->
    <div class="two-col">
      <div class="panel-card">
        <div class="panel-card-header">
          <div>
            <div class="panel-card-title">Ability / Item Edge-Case Wall Scanner</div>
            <div class="panel-card-sub">Checks your team against notorious immunity/bulk combos.</div>
          </div>
          <span class="tab-badge ${coverage.edgeCombos.some((e) => e.walled) ? 'warn' : 'good'}">
            ${coverage.edgeCombos.filter((e) => e.walled).length} / ${coverage.edgeCombos.length} Hard Walls
          </span>
        </div>
        <div class="wall-list">
          ${coverage.edgeCombos.map((e, i) => `
            <div class="wall-row ${e.walled ? 'walled' : ''}" data-edge-row="${i}" style="cursor:pointer;">
              <div style="display:flex;align-items:center;gap:9px;min-width:0;">
                ${renderSprite(e.target.speciesId, e.target.name, true)}
                <div style="min-width:0;">
                  <div style="font-size:0.82rem;font-weight:700;">${esc(e.target.label)}</div>
                  <div style="font-size:0.71rem;color:var(--vgc-text-muted);">
                    Best: ${e.bestMatchup?.bestMyMove ? `${esc(e.bestMatchup.myMon.name)}'s ${esc(e.bestMatchup.bestMyMove.move.name)} (${e.maxDmg}%)` : 'No clean hit'}
                  </div>
                  ${e.blockedMoves.length ? `<div style="font-size:0.68rem;color:#ffd485;">Blocked: ${e.blockedMoves.map(esc).join(' • ')}</div>` : ''}
                </div>
              </div>
              <span class="status-badge ${e.walled ? 'unanswered' : 'covered'}">${e.walled ? 'Frustrating' : 'Handled'}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-card-header">
          <div>
            <div class="panel-card-title">Uncovered Dual-Type Combos (of 171)</div>
            <div class="panel-card-sub">Type combinations your current moveset cannot hit Super-Effectively.</div>
          </div>
          <span class="tab-badge ${coverage.dualTypeWalls.some((w) => w.severity === 'walled') ? 'warn' : ''}">
            ${coverage.dualTypeWalls.length} No-SE Pairs
          </span>
        </div>
        <div class="wall-list">
          ${coverage.dualTypeWalls.length === 0
            ? `<div class="empty-state" style="padding:20px;">Your team hits all 171 type combinations Super-Effectively!</div>`
            : coverage.dualTypeWalls.slice(0, 30).map((w) => `
              <div class="wall-row ${w.severity === 'walled' ? 'walled' : ''}">
                <div style="display:flex;align-items:center;gap:6px;">
                  ${w.types.map(renderTypePill).join('')}
                </div>
                <div style="text-align:right;font-size:0.73rem;">
                  <div style="font-weight:700;color:${w.severity === 'walled' ? '#ff94a7' : '#ffd485'};">Max ${w.maxEff}x</div>
                  <div style="color:var(--vgc-text-muted);">Best: ${esc(w.bestAnswer)}</div>
                </div>
              </div>
            `).join('')}
        </div>
      </div>
    </div>
  `;

  // Bind Custom Edge-Case Tester controls
  panel.querySelectorAll('[data-edge-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = CUSTOM_EDGE_PRESETS[Number(btn.dataset.edgePreset)];
      const sp = getSpecies(p.speciesId);
      state.customTarget = {
        ...state.customTarget,
        speciesId: p.speciesId,
        name: sp?.name || p.speciesId,
        ability: p.ability,
        item: p.item,
        teraType: p.teraType,
        teraActive: p.teraActive,
      };
      saveState();
      renderActiveTab();
    });
  });

  const bindQuickAc = (inputId, dropId, searchFn, onPick, fmtFn) => {
    const inp = panel.querySelector(inputId);
    const drop = panel.querySelector(dropId);
    if (!inp || !drop) return;
    const show = () => {
      const items = searchFn(inp.value);
      drop.innerHTML = items.map(fmtFn).join('');
      drop.style.display = items.length ? 'block' : 'none';
      drop.querySelectorAll('.ac-item').forEach((el) => {
        el.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          onPick(el.dataset.val);
          drop.style.display = 'none';
        });
      });
    };
    inp.addEventListener('focus', show);
    inp.addEventListener('input', show);
    inp.addEventListener('blur', () => setTimeout(() => { drop.style.display = 'none'; }, 140));
  };

  bindQuickAc(
    '#ct-species', '#ct-ac-species',
    (q) => searchSpecies(q, 10),
    (val) => {
      const sp = getSpecies(val);
      if (sp) {
        state.customTarget.speciesId = sp.id;
        state.customTarget.name = sp.name;
        state.customTarget.ability = sp.ab[0] || state.customTarget.ability;
        saveState();
        renderActiveTab();
      }
    },
    (s) => `<div class="ac-item" data-val="${esc(s.id)}"><strong>${esc(s.name)}</strong><span>${s.types.map(renderTypePill).join(' ')}</span></div>`
  );

  bindQuickAc(
    '#ct-ability', '#ct-ac-ability',
    (q) => searchAbilities(q, state.customTarget.speciesId, 10),
    (val) => {
      state.customTarget.ability = val;
      saveState();
      renderActiveTab();
    },
    (a) => `<div class="ac-item" data-val="${esc(a.name)}"><strong>${esc(a.name)}</strong><span class="ac-item-sub">${a.native ? 'Native' : 'Custom'}</span></div>`
  );

  bindQuickAc(
    '#ct-item', '#ct-ac-item',
    (q) => searchItems(q, 10),
    (val) => {
      state.customTarget.item = val;
      saveState();
      renderActiveTab();
    },
    (it) => `<div class="ac-item" data-val="${esc(it.name)}"><strong>${esc(it.name)}</strong></div>`
  );

  panel.querySelector('#ct-tera')?.addEventListener('change', (e) => {
    state.customTarget.teraType = e.target.value;
    saveState();
    renderActiveTab();
  });

  panel.querySelector('#ct-tera-active')?.addEventListener('change', (e) => {
    state.customTarget.teraActive = e.target.checked;
    saveState();
    renderActiveTab();
  });

  panel.querySelectorAll('[data-ct-inspect]').forEach((card) => {
    card.addEventListener('click', () => {
      const res = ctResults[Number(card.dataset.ctInspect)];
      if (res) openMatchupBreakdownModal(modalRoot, res);
    });
  });

  panel.querySelectorAll('[data-edge-row]').forEach((row) => {
    row.addEventListener('click', () => {
      const entry = coverage.edgeCombos[Number(row.dataset.edgeRow)];
      if (entry?.bestMatchup) openMatchupBreakdownModal(modalRoot, entry.bestMatchup);
    });
  });
}

// =========================================================================
// TAB 2: 6v6 OPPONENT MATCHUP LAB
// =========================================================================
function renderMatchupTab(panel) {
  const analysis = analyzeMatchupGrid(state.myTeam, state.oppTeam, { doubles: state.doubles });
  const { mine, opps, grid, oppThreatSummary, bringPlan, oppWarnings } = analysis;

  panel.innerHTML = `
    <!-- Opponent 6-Slot Team Builder -->
    <div class="panel-card">
      <div class="panel-card-header">
        <div>
          <div class="panel-card-title">Opponent Team (1&ndash;6 Slots with Levels, Held Items &amp; Movesets)</div>
          <div class="panel-card-sub">Configure your opponent&rsquo;s 6 Pok&eacute;mon to compute exact 6&times;6 damage, speed tiers, edge cases, and your Bring-4 gameplan.</div>
        </div>
        <div class="vgc-toolbar">
          <select id="sample-opp-select" class="vgc-select">
            <option value="">Load Sample Opponent...</option>
            <option value="opp-balance">VGC Goodstuffs Balance (6)</option>
            <option value="opp-edge">Trick Room + Air Balloon Walls (6)</option>
            <option value="opp-calyrex">Reg G Calyrex-Shadow Offense (6)</option>
          </select>
          <button type="button" id="btn-import-opp" class="vgc-btn vgc-btn-secondary">Import Opp Paste</button>
          <button type="button" id="btn-export-opp" class="vgc-btn vgc-btn-secondary">Export</button>
          <button type="button" id="btn-clear-opp" class="vgc-btn vgc-btn-ghost">Clear</button>
        </div>
      </div>
      <div id="opp-team-slots" class="team-slots-grid"></div>
    </div>

    ${mine.length === 0 || opps.length === 0 ? `
      <div class="panel-card empty-state">
        Add Pok&eacute;mon to both <strong>Your Team</strong> and <strong>Opponent Team</strong> to view the 6&times;6 matchup matrix and Bring-4 tactical advisor.
      </div>
    ` : `
      <!-- Tactical Gameplan & Bring-4 Advisor -->
      <div class="panel-card">
        <div class="panel-card-header">
          <div>
            <div class="panel-card-title">VGC Gameplan &amp; Bring-4 Advisor</div>
            <div class="panel-card-sub">Auto-calculated optimal Lead 2 + Back 2 covering the most opponent threats, plus enemy win-condition warnings.</div>
          </div>
        </div>

        <div class="bring-plan-grid">
          <div class="bring-box">
            <h4>Recommended Lead 2</h4>
            <div class="bring-chips">
              ${bringPlan.leads.map((x) => `<span class="bring-chip">${renderSprite(x.mon.speciesId, x.mon.name, true)} ${esc(x.mon.name)}</span>`).join('')}
            </div>
          </div>
          <div class="bring-box">
            <h4>Recommended Back 2</h4>
            <div class="bring-chips">
              ${bringPlan.back.length
                ? bringPlan.back.map((x) => `<span class="bring-chip">${renderSprite(x.mon.speciesId, x.mon.name, true)} ${esc(x.mon.name)}</span>`).join('')
                : `<span class="panel-card-sub">Fill more team slots</span>`}
            </div>
          </div>
          <div class="bring-box">
            <h4>Opponent Threat Priority</h4>
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${oppThreatSummary.slice(0, 3).map((t) => `
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.75rem;">
                  <span><strong>${esc(t.oppMon.name)}</strong> <span style="color:var(--vgc-text-muted);">(Best: ${esc(t.bestCheck?.myMon.name || '—')})</span></span>
                  <span class="status-badge ${t.status}">${t.status === 'unanswered' ? 'Danger' : t.status === 'shaky' ? 'Tight' : 'Covered'}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        ${oppWarnings.length ? `
          <div class="warning-banner-list">
            ${oppWarnings.map((w) => `<div class="warning-pill"><strong>${esc(w.tag)}:</strong> ${esc(w.detail)}</div>`).join('')}
          </div>
        ` : ''}
      </div>

      <!-- 6x6 Head-to-Head Matrix -->
      <div class="panel-card">
        <div class="panel-card-header">
          <div>
            <div class="panel-card-title">6&times;6 Head-to-Head Matchup Matrix</div>
            <div class="panel-card-sub">Click any cell to inspect all 4 moves both ways, speed comparison, and active ability/item blocks.</div>
          </div>
        </div>

        <div class="table-scroll">
          <table class="matchup-table">
            <thead>
              <tr>
                <th style="text-align:left;">Your Team &darr; / Opponent &rarr;</th>
                ${opps.map((o) => `
                  <th>
                    <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
                      ${renderSprite(o.speciesId, o.name, true)}
                      <span>${esc(o.name)}</span>
                      <span style="font-size:0.65rem;color:var(--vgc-text-muted);font-weight:500;">Lv.${o.level || 50} • ${esc(o.item || 'No Item')}</span>
                    </div>
                  </th>
                `).join('')}
              </tr>
            </thead>
            <tbody>
              ${mine.map((m, i) => `
                <tr>
                  <th style="text-align:left;min-width:155px;">
                    <div style="display:flex;align-items:center;gap:8px;">
                      ${renderSprite(m.speciesId, m.name, true)}
                      <div>
                        <div>${esc(m.name)}</div>
                        <div style="font-size:0.65rem;color:var(--vgc-text-muted);font-weight:500;">Lv.${m.level || 50} • ${esc(m.item || 'No Item')}</div>
                      </div>
                    </div>
                  </th>
                  ${opps.map((_, j) => {
                    const cell = grid[i][j];
                    const myBest = cell.bestMyMove;
                    const oppBest = cell.bestOppMove;
                    const hasBlock = cell.edgeCallouts.length > 0;
                    return `
                      <td class="mu-cell mu-${cell.verdict}" data-mu-i="${i}" data-mu-j="${j}">
                        <span class="mu-verdict">${esc(cell.verdictLabel)} ${hasBlock ? '⚠' : ''}</span>
                        <span class="mu-sub">${myBest ? `${Math.round(myBest.avgPct)}% ${esc(myBest.move.name)}` : '0%'}</span>
                        <span class="mu-sub" style="opacity:0.78;">Takes ${oppBest ? `${Math.round(oppBest.avgPct)}%` : '0%'} • ${cell.speedStatus === 'faster' ? '⚡' : cell.speedStatus === 'slower' ? '🐢' : '⚖'}</span>
                      </td>
                    `;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `}
  `;

  // Render opponent 6-slot strip
  renderRosterGrid(panel.querySelector('#opp-team-slots'), state.oppTeam, 'opp');

  // Bind opponent toolbar buttons
  panel.querySelector('#sample-opp-select')?.addEventListener('change', (e) => {
    const key = e.target.value;
    if (!key || !SAMPLE_OPPONENT_TEAMS[key]) return;
    state.oppTeam = padToSix(SAMPLE_OPPONENT_TEAMS[key].members.map((m) => JSON.parse(JSON.stringify(m))));
    saveState();
    renderAll();
    showToast(`Loaded opponent: ${SAMPLE_OPPONENT_TEAMS[key].name}`);
  });

  panel.querySelector('#btn-import-opp')?.addEventListener('click', () => {
    openPasteModal(modalRoot, {
      mode: 'import',
      sideLabel: 'Opponent Team',
      currentTeam: state.oppTeam,
      onImport: (builds) => {
        state.oppTeam = padToSix(builds);
        saveState();
        renderAll();
        showToast(`Imported ${builds.length} opponent Pok\u00e9mon`);
      },
    });
  });

  panel.querySelector('#btn-export-opp')?.addEventListener('click', () => {
    openPasteModal(modalRoot, { mode: 'export', sideLabel: 'Opponent Team', currentTeam: state.oppTeam });
  });

  panel.querySelector('#btn-clear-opp')?.addEventListener('click', () => {
    state.oppTeam = padToSix([]);
    saveState();
    renderAll();
    showToast('Cleared Opponent Team');
  });

  panel.querySelectorAll('.mu-cell').forEach((td) => {
    td.addEventListener('click', () => {
      const i = Number(td.dataset.muI);
      const j = Number(td.dataset.muJ);
      if (grid[i]?.[j]) openMatchupBreakdownModal(modalRoot, grid[i][j]);
    });
  });
}

// =========================================================================
// TAB 3: VGC META BENCHMARK
// =========================================================================
function renderMetaTab(panel, metaBench) {
  const myActive = state.myTeam.filter(Boolean);
  const query = (state.metaSearch || '').trim().toLowerCase();
  const visibleResults = query
    ? metaBench.results.filter((r) => (r.threat.label || r.threat.name).toLowerCase().includes(query) || r.threat.note.toLowerCase().includes(query))
    : metaBench.results;

  panel.innerHTML = `
    <div class="panel-card">
      <div class="meta-controls">
        <div class="filter-pills">
          <button type="button" class="filter-pill ${state.metaFilter === 'all' ? 'active' : ''}" data-mfilter="all">All VGC (${VGC_META_POOL.length})</button>
          <button type="button" class="filter-pill ${state.metaFilter === 'standard' ? 'active' : ''}" data-mfilter="standard">Standard Staples</button>
          <button type="button" class="filter-pill ${state.metaFilter === 'restricted' ? 'active' : ''}" data-mfilter="restricted">Restricted Legends</button>
          <button type="button" class="filter-pill ${state.metaFilter === 'edgecase' ? 'active' : ''}" data-mfilter="edgecase">Tricky Ability/Item Combos</button>
        </div>
        <input type="text" id="meta-search-input" class="vgc-input" value="${esc(state.metaSearch)}" placeholder="Filter threats (e.g. Magnezone, Flutter, Calyrex)..." style="min-width:240px;">
      </div>

      <div class="meta-score-bar" style="margin-top:14px;">
        <div>
          <div style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.8px;color:var(--vgc-text-muted);">VGC Meta Coverage</div>
          <div class="score-big">${myActive.length ? `${metaBench.coverageScore}%` : '—'}</div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:14px;font-size:0.82rem;">
          <span style="color:#7ef2be;"><strong>${metaBench.coveredCount}</strong> Cleanly Covered</span>
          <span style="color:#ffd485;"><strong>${metaBench.shakyCount}</strong> Soft Checks</span>
          <span style="color:#ff94a7;"><strong>${metaBench.unansweredCount}</strong> Unanswered / High-Risk</span>
        </div>
        <div class="panel-card-sub" style="margin-left:auto;">Sorted worst-first so your biggest blind spots stand out immediately.</div>
      </div>
    </div>

    ${!myActive.length ? `
      <div class="panel-card empty-state">Add Pok&eacute;mon to Your Team to benchmark against popular VGC staples.</div>
    ` : `
      <div class="meta-cards-grid">
        ${visibleResults.map((r, idx) => {
          const t = r.threat;
          const best = r.best;
          return `
            <div class="meta-threat-card status-${r.status}">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <div style="display:flex;align-items:center;gap:9px;min-width:0;">
                  ${renderSprite(t.speciesId, t.name, true)}
                  <div style="min-width:0;">
                    <div style="font-weight:700;font-size:0.86rem;">${esc(t.label || t.name)}</div>
                    <div class="type-row" style="margin-top:2px;">${getActiveTypes(t).map(renderTypePill).join('')}</div>
                  </div>
                </div>
                <span class="status-badge ${r.status}">${r.status === 'unanswered' ? 'Unanswered' : r.status === 'shaky' ? 'Soft Check' : 'Covered'}</span>
              </div>

              <div class="slot-meta-line">
                <span class="meta-chip">${esc(t.ability)}</span>
                <span class="meta-chip">${esc(t.item)}</span>
                <span class="meta-chip">Tera ${esc(t.teraType)}</span>
              </div>

              <div style="font-size:0.74rem;color:var(--vgc-text-muted);">${esc(t.note)}</div>

              <div style="padding:8px 10px;border-radius:8px;background:rgba(255,255,255,0.03);border:1px solid var(--vgc-border);font-size:0.76rem;">
                <div>Best Answer: <strong>${best ? esc(best.myMon.name) : 'None'}</strong>
                  ${best?.bestMyMove ? `&rarr; ${esc(best.bestMyMove.move.name)} (${Math.round(best.bestMyMove.avgPct)}%)` : ''}
                </div>
                <div style="color:var(--vgc-text-muted);font-size:0.71rem;margin-top:2px;">
                  Solid checks on team: ${r.solidChecksCount}/${myActive.length} &bull; Takes ${best?.bestOppMove ? `${Math.round(best.bestOppMove.avgPct)}% from ${esc(best.bestOppMove.move.name)}` : '—'}
                </div>
              </div>

              <div style="display:flex;gap:6px;margin-top:auto;">
                <button type="button" class="vgc-btn vgc-btn-secondary vgc-btn-sm" data-meta-inspect="${idx}" style="flex:1;justify-content:center;">Inspect Calc</button>
                <button type="button" class="vgc-btn vgc-btn-secondary vgc-btn-sm" data-meta-add-opp="${idx}">+ To Opp 6v6</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;

  panel.querySelectorAll('[data-mfilter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.metaFilter = btn.dataset.mfilter;
      saveState();
      renderAll();
    });
  });

  panel.querySelector('#meta-search-input')?.addEventListener('input', (e) => {
    state.metaSearch = e.target.value;
    renderActiveTab();
  });

  panel.querySelectorAll('[data-meta-inspect]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = visibleResults[Number(btn.dataset.metaInspect)];
      if (r?.best) openMatchupBreakdownModal(modalRoot, r.best);
    });
  });

  panel.querySelectorAll('[data-meta-add-opp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = visibleResults[Number(btn.dataset.metaAddOpp)];
      if (!r) return;
      const openIdx = state.oppTeam.findIndex((x) => !x);
      const targetIdx = openIdx !== -1 ? openIdx : 5;
      state.oppTeam[targetIdx] = JSON.parse(JSON.stringify(r.threat));
      saveState();
      renderAll();
      showToast(`Added ${r.threat.label || r.threat.name} to Opponent Slot ${targetIdx + 1}`);
    });
  });
}

// =========================================================================
// TAB 4: SLOT & MOVE RECOMMENDER
// =========================================================================
function renderRecommendTab(panel, recs) {
  const myActive = state.myTeam.filter(Boolean);
  const openSlots = 6 - myActive.length;

  panel.innerHTML = `
    <!-- Gap Diagnosis Summary -->
    <div class="panel-card">
      <div class="panel-card-header">
        <div>
          <div class="panel-card-title">Team Diagnosis &amp; Blind Spots</div>
          <div class="panel-card-sub">
            Optimizing against: <strong>${recs.usingOpponent ? 'Your Active Opponent 6v6 Team' : 'VGC Meta Staples Pool'}</strong>
            &bull; ${openSlots > 0 ? `<strong>${openSlots} open slot${openSlots > 1 ? 's' : ''}</strong> ready to draft!` : 'Full 6/6 team — showing top swap &amp; move upgrades.'}
          </div>
        </div>
      </div>

      <div class="bring-plan-grid">
        <div class="bring-box">
          <h4>Defensive Blind Spots</h4>
          <div class="reason-list">
            ${recs.weakDefTypes.length
              ? recs.weakDefTypes.map((t) => renderTypePill(t)).join('')
              : `<span class="reason-chip">No major stacked weaknesses</span>`}
          </div>
        </div>
        <div class="bring-box">
          <h4>Missing Offensive SE Coverage</h4>
          <div class="reason-list">
            ${recs.uncoveredOffTypes.length
              ? recs.uncoveredOffTypes.map((t) => renderTypePill(t)).join('')
              : `<span class="reason-chip">All 18 types covered SE!</span>`}
          </div>
        </div>
        <div class="bring-box">
          <h4>Missing VGC Roles</h4>
          <div class="reason-list">
            ${recs.missingRoles.length
              ? recs.missingRoles.map((r) => `<span class="reason-chip warn">${esc(r.label.split(' (')[0])}</span>`).join('')
              : `<span class="reason-chip">All core roles present!</span>`}
          </div>
        </div>
        <div class="bring-box">
          <h4>Top Unanswered Threats</h4>
          <div class="reason-list">
            ${recs.problemThreats.length
              ? recs.problemThreats.slice(0, 5).map((p) => `<span class="reason-chip warn">${esc(p.threat.label || p.threat.name)}</span>`).join('')
              : `<span class="reason-chip">All target threats checked!</span>`}
          </div>
        </div>
      </div>
    </div>

    <!-- Recommended Pokémon for Open Slots (or Swaps) -->
    <div class="panel-card">
      <div class="panel-card-header">
        <div>
          <div class="panel-card-title">${openSlots > 0 ? `Recommended Pok&eacute;mon for Open Slot${openSlots > 1 ? 's' : ''}` : 'Top Roster Swap Candidates'}</div>
          <div class="panel-card-sub">Ranked by how many of your actual blind spots, weaknesses, missing roles, and unanswered threats each pick patches.</div>
        </div>
      </div>

      <div class="rec-grid">
        ${recs.slotRecs.length === 0
          ? `<div class="empty-state">Your team already covers all current targets cleanly!</div>`
          : recs.slotRecs.map((rec, idx) => {
            const c = rec.candidate;
            return `
              <div class="rec-card">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <div style="display:flex;align-items:center;gap:10px;">
                    ${renderSprite(c.speciesId, c.name, true)}
                    <div>
                      <div style="font-weight:700;font-size:0.9rem;">${esc(c.name)}</div>
                      <div class="type-row">${getActiveTypes(c).map(renderTypePill).join('')}</div>
                    </div>
                  </div>
                  <span class="count-pill">+${rec.score} Fit</span>
                </div>

                <div class="slot-meta-line">
                  <span class="meta-chip">${esc(c.ability)}</span>
                  <span class="meta-chip">${esc(c.item)}</span>
                  <span class="meta-chip">Tera ${esc(c.teraType)}</span>
                </div>

                <div style="font-size:0.73rem;color:var(--vgc-text-muted);">
                  Moves: ${(c.moves || []).map(esc).join(' / ')}
                </div>

                <div class="reason-list">
                  ${rec.fixesThreats.map((t) => `<span class="reason-chip">Beats ${esc(t)}</span>`).join('')}
                  ${rec.resistsTypes.map((t) => `<span class="reason-chip info">Resists ${esc(t)}</span>`).join('')}
                  ${rec.coversTypes.map((t) => `<span class="reason-chip info">Hits ${esc(t)} SE</span>`).join('')}
                  ${rec.addsRoles.map((t) => `<span class="reason-chip">Adds ${esc(t)}</span>`).join('')}
                  ${rec.stacksWeak.map((t) => `<span class="reason-chip warn">Stacks ${esc(t)} weak</span>`).join('')}
                </div>

                <button type="button" class="vgc-btn vgc-btn-primary vgc-btn-sm" data-add-rec-slot="${idx}" style="margin-top:auto;justify-content:center;">
                  ${openSlots > 0 ? `+ Add to Slot ${state.myTeam.findIndex((x) => !x) + 1}` : 'Replace Slot 6'}
                </button>
              </div>
            `;
          }).join('')}
      </div>
    </div>

    <!-- Legal Learnset Move Recommendations for Existing Team -->
    <div class="panel-card">
      <div class="panel-card-header">
        <div>
          <div class="panel-card-title">Recommended Move Upgrades (Legal Gen 9 Learnsets)</div>
          <div class="panel-card-sub">Targeted move swaps on your existing Pok&eacute;mon that flip unanswered threats or fill missing coverage/roles.</div>
        </div>
      </div>

      <div class="rec-grid">
        ${recs.moveRecs.length === 0
          ? `<div class="empty-state">No urgent move coverage gaps detected on your current movesets.</div>`
          : recs.moveRecs.map((mr, idx) => `
            <div class="rec-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <div style="display:flex;align-items:center;gap:8px;">
                  ${renderSprite(mr.mon.speciesId, mr.mon.name, true)}
                  <div>
                    <div style="font-weight:700;font-size:0.86rem;">${esc(mr.mon.name)}</div>
                    <div style="display:flex;align-items:center;gap:6px;margin-top:2px;">
                      <span style="font-size:0.75rem;color:var(--vgc-cyan);font-weight:700;">+ ${esc(mr.move.name)}</span>
                      ${renderTypePill(mr.move.type)}
                    </div>
                  </div>
                </div>
                <span class="count-pill">+${mr.score}</span>
              </div>

              <div class="reason-list">
                ${mr.roleFill ? `<span class="reason-chip">${esc(mr.roleFill)}</span>` : ''}
                ${mr.newlyBeats.map((b) => `<span class="reason-chip">Breaks ${esc(b)}</span>`).join('')}
                ${mr.newlyCovers.map((c) => `<span class="reason-chip info">New SE vs ${esc(c)}</span>`).join('')}
              </div>

              <div style="display:flex;align-items:center;gap:6px;margin-top:auto;">
                <select class="vgc-select" data-move-replace-sel="${idx}" style="flex:1;font-size:0.73rem;padding:5px 8px;">
                  ${[0, 1, 2, 3].map((mi) => `<option value="${mi}" ${(!mr.mon.moves?.[mi] || mi === 3) ? 'selected' : ''}>${mr.mon.moves?.[mi] ? `Replace: ${esc(mr.mon.moves[mi])}` : `Put in Empty Slot ${mi + 1}`}</option>`).join('')}
                </select>
                <button type="button" class="vgc-btn vgc-btn-primary vgc-btn-sm" data-apply-move-rec="${idx}">Apply</button>
              </div>
            </div>
          `).join('')}
      </div>
    </div>
  `;

  // Bind 1-click Add Recommended Pokémon
  panel.querySelectorAll('[data-add-rec-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rec = recs.slotRecs[Number(btn.dataset.addRecSlot)];
      if (!rec) return;
      const emptyIdx = state.myTeam.findIndex((x) => !x);
      const targetIdx = emptyIdx !== -1 ? emptyIdx : 5;
      state.myTeam[targetIdx] = JSON.parse(JSON.stringify(rec.candidate));
      saveState();
      renderAll();
      showToast(`Added ${rec.candidate.name} to Slot ${targetIdx + 1}`);
    });
  });

  // Bind 1-click Apply Recommended Move
  panel.querySelectorAll('[data-apply-move-rec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.applyMoveRec);
      const mr = recs.moveRecs[idx];
      const sel = panel.querySelector(`[data-move-replace-sel="${idx}"]`);
      if (!mr || !sel) return;
      const moveSlot = Number(sel.value);
      const activeMembers = state.myTeam
        .map((m, rawIdx) => ({ m, rawIdx }))
        .filter((x) => x.m);
      const target = activeMembers[mr.slotIndex];
      if (!target) return;
      const mon = state.myTeam[target.rawIdx];
      if (!mon.moves) mon.moves = [];
      mon.moves[moveSlot] = mr.move.name;
      saveState();
      renderAll();
      showToast(`Taught ${mr.move.name} to ${mon.name}`);
    });
  });
}

// =========================================================================
// MAIN RENDER & GLOBAL CONTROLS
// =========================================================================
function renderActiveTab() {
  const panel = document.getElementById('vgc-tab-panel');
  const myActive = state.myTeam.filter(Boolean);
  const oppActive = state.oppTeam.filter(Boolean);

  const coverage = analyzeTypeCoverage(state.myTeam, { doubles: state.doubles });
  const metaBench = analyzeMetaBenchmark(state.myTeam, state.metaFilter, { doubles: state.doubles });
  const recs = generateRecommendations(state.myTeam, {
    oppTeam: state.oppTeam,
    metaFilter: state.metaFilter,
    doubles: state.doubles,
  });

  // Update tab badges
  const covIssues = coverage.defensive.filter((d) => d.severity !== 'ok').length + coverage.offensive.filter((o) => o.uncovered).length;
  const covBadge = document.getElementById('tab-badge-coverage');
  covBadge.textContent = myActive.length ? (covIssues ? `${covIssues} ${covIssues === 1 ? 'gap' : 'gaps'}` : 'Solid') : '';
  covBadge.className = `tab-badge ${covIssues ? 'warn' : 'good'}`;

  const muBadge = document.getElementById('tab-badge-matchup');
  muBadge.textContent = oppActive.length ? `${myActive.length}v${oppActive.length}` : 'Empty';
  muBadge.className = 'tab-badge';

  const metaBadge = document.getElementById('tab-badge-meta');
  metaBadge.textContent = myActive.length ? `${metaBench.coverageScore}%` : '';
  metaBadge.className = `tab-badge ${metaBench.coverageScore >= 75 ? 'good' : metaBench.coverageScore >= 50 ? '' : 'warn'}`;

  const recBadge = document.getElementById('tab-badge-recommend');
  recBadge.textContent = recs.slotRecs.length ? `${recs.slotRecs.length} picks` : '';
  recBadge.className = 'tab-badge';

  if (state.activeTab === 'coverage') renderCoverageTab(panel, coverage);
  else if (state.activeTab === 'matchup') renderMatchupTab(panel);
  else if (state.activeTab === 'meta') renderMetaTab(panel, metaBench);
  else if (state.activeTab === 'recommend') renderRecommendTab(panel, recs);
}

function renderAll() {
  const myCount = state.myTeam.filter(Boolean).length;
  document.getElementById('my-team-count').textContent = `${myCount} / 6 Slots`;
  renderRosterGrid(document.getElementById('my-team-slots'), state.myTeam, 'my');

  // Sync active tab UI
  document.querySelectorAll('.vgc-tab').forEach((btn) => {
    const active = btn.dataset.tab === state.activeTab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  // Sync format buttons
  document.querySelectorAll('.fmt-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.format === 'doubles') === state.doubles);
  });

  renderActiveTab();
}

// Global event listeners
document.querySelectorAll('.vgc-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.activeTab = btn.dataset.tab;
    saveState();
    renderAll();
  });
});

document.querySelectorAll('.fmt-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.doubles = btn.dataset.format === 'doubles';
    saveState();
    renderAll();
    showToast(`Switched to ${state.doubles ? 'VGC Doubles (0.75x spread)' : 'Singles (1.0x spread)'}`);
  });
});

document.getElementById('sample-team-select').addEventListener('change', (e) => {
  const key = e.target.value;
  if (!key || !SAMPLE_TEAMS[key]) return;
  state.myTeam = padToSix(SAMPLE_TEAMS[key].members.map((m) => JSON.parse(JSON.stringify(m))));
  e.target.value = '';
  saveState();
  renderAll();
  showToast(`Loaded: ${SAMPLE_TEAMS[key].name}`);
});

document.getElementById('btn-import-my').addEventListener('click', () => {
  openPasteModal(modalRoot, {
    mode: 'import',
    sideLabel: 'Your Team',
    currentTeam: state.myTeam,
    onImport: (builds) => {
      state.myTeam = padToSix(builds);
      saveState();
      renderAll();
      showToast(`Imported ${builds.length} Pok\u00e9mon to Your Team`);
    },
  });
});

document.getElementById('btn-export-my').addEventListener('click', () => {
  openPasteModal(modalRoot, { mode: 'export', sideLabel: 'Your Team', currentTeam: state.myTeam });
});

document.getElementById('btn-clear-my').addEventListener('click', () => {
  state.myTeam = padToSix([]);
  saveState();
  renderAll();
  showToast('Cleared Your Team');
});

// Initial Boot
renderAll();
