import { initHubSidebar } from '../hub/sidebar.js';
import {
  ALL_TYPES,
  createBuildFromSpecies,
  getFallbackSpriteUrl,
  getMove,
  getSpecies,
  getSpriteUrl,
  searchAbilities,
  searchItems,
  searchSpecies,
  toId,
  TYPE_COLORS,
} from './engine/dexIndex.js';
import { getActiveTypes, getDefensiveProfile } from './engine/typeChart.js';
import { evaluateMatchup, evaluateMove } from './engine/battleCalc.js';
import { evaluateCatchBalls, getQuickCatchSummary } from './engine/catchCalc.js';
import {
  analyzeMatchupGrid,
  analyzeMetaBenchmark,
  analyzeTypeCoverage,
  generateRecommendations,
} from './engine/teamAnalyzer.js';
import { evaluateCasualEncounter } from './engine/casualCalc.js';
import { ROLE_META, runDraftAssistant } from './engine/draftAssistant.js';
import { finetuneTeam } from './engine/teamFinetuner.js';
import {
  SAMPLE_OPPONENT_TEAMS,
  SAMPLE_TEAMS,
  VGC_META_POOL,
} from './data/vgcMeta.js';
import {
  esc,
  openCloudSyncModal,
  openMatchupBreakdownModal,
  openPasteModal,
  openShareQrModal,
  openSlotEditorModal,
  renderDualSprite,
  renderSprite,
  renderTypePill,
} from './ui/modals.js';
import { decodeShareToken } from './engine/teamShare.js';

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

const CASUAL_PRESETS = [
  {
    label: 'Lv.50 Garchomp (Single)',
    mode: 'single',
    foes: [
      { speciesId: 'garchomp', name: 'Garchomp', level: 50, types: ['Dragon', 'Ground'], ability: 'Rough Skin' },
      { speciesId: 'gyarados', name: 'Gyarados', level: 50, types: ['Water', 'Flying'], ability: 'Intimidate' },
    ],
  },
  {
    label: 'ROM Hack: Bug/Dragon Flygon',
    mode: 'single',
    foes: [
      { speciesId: 'flygon', name: 'Flygon', level: 52, types: ['Bug', 'Dragon'], ability: 'Levitate' },
      { speciesId: 'magnezone', name: 'Magnezone', level: 52, types: ['Electric', 'Steel'], ability: 'Levitate' },
    ],
  },
  {
    label: 'Double: Gyarados + Magnezone',
    mode: 'double',
    foes: [
      { speciesId: 'gyarados', name: 'Gyarados', level: 50, types: ['Water', 'Flying'], ability: 'Intimidate' },
      { speciesId: 'magnezone', name: 'Magnezone', level: 50, types: ['Electric', 'Steel'], ability: 'Sturdy' },
    ],
  },
  {
    label: 'ROM Hack Double: Fairy/Dragon + Fire/Electric',
    mode: 'double',
    foes: [
      { speciesId: 'milotic', name: 'Milotic', level: 55, types: ['Water', 'Fairy'], ability: 'Marvel Scale' },
      { speciesId: 'electivire', name: 'Electivire', level: 55, types: ['Electric', 'Fighting'], ability: 'Motor Drive' },
    ],
  },
];

function defaultCasualState() {
  return {
    mode: 'single',
    foes: [
      { speciesId: 'garchomp', name: 'Garchomp', level: 50, types: ['Dragon', 'Ground'], ability: 'Rough Skin' },
      { speciesId: 'magnezone', name: 'Magnezone', level: 50, types: ['Electric', 'Steel'], ability: 'Sturdy' },
    ],
  };
}

function defaultAssistantState() {
  return {
    mode: 'slots', // 'slots' | 'finetune'
    priorityRoles: null, // null = auto-track all currently missing roles
    includeFullDex: true,
    allowRestricted: false,
    enforceItemClause: true,
  };
}

const CATCH_SCENARIO_PRESETS = [
  { label: 'Turn 1 Wild (Full HP)', hpMode: '100', status: 'none', turn: 1 },
  { label: 'Red HP + Para (Turn 3)', hpMode: '20', status: 'para', turn: 3 },
  { label: 'False Swipe + Spore (Turn 4)', hpMode: '1hp', status: 'sleep', turn: 4 },
  { label: 'Long Battle (1 HP + Sleep, Turn 11)', hpMode: '1hp', status: 'sleep', turn: 11 },
];

function defaultCatchLabState() {
  return {
    v: 2,
    speciesId: 'fluttermane',
    hpMode: '100',
    status: 'none',
    turn: 1,
    isNightOrCave: false,
    isInWater: false,
    alreadyCaught: false,
    targetLevel: 50,
    yourLevel: 50,
  };
}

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
          shinyView: Boolean(parsed.shinyView),
          metaFilter: parsed.metaFilter || 'all',
          metaSearch: '',
          casual: parsed.casual || defaultCasualState(),
          assistant: { ...defaultAssistantState(), ...(parsed.assistant || {}) },
          catchLab: parsed.catchLab?.v === 2
            ? { ...defaultCatchLabState(), ...parsed.catchLab }
            : { ...defaultCatchLabState(), speciesId: parsed.catchLab?.speciesId || 'fluttermane' },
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
    shinyView: false,
    metaFilter: 'all',
    metaSearch: '',
    casual: defaultCasualState(),
    assistant: defaultAssistantState(),
    catchLab: defaultCatchLabState(),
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
        shinyView: state.shinyView,
        metaFilter: state.metaFilter,
        casual: state.casual,
        assistant: state.assistant,
        catchLab: state.catchLab,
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

    const isShiny = !isOpp ? Boolean(state.shinyView || mon.shiny) : Boolean(mon.shiny);

    return `
      <div class="slot-card ${isOpp ? 'opp-card' : ''}" data-side="${side}" data-slot="${idx}">
        <button type="button" class="slot-remove-btn" data-remove-side="${side}" data-remove-slot="${idx}" title="Remove from slot">&times;</button>
        <div class="slot-top">
          ${renderSprite(mon.speciesId, mon.name, false, isShiny)}
          <div class="slot-title-col">
            <div class="slot-name-row">
              <span class="slot-name" title="${esc(mon.label || mon.name)}">${isShiny ? '✨ ' : ''}${esc(mon.name)}</span>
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
            ${coverage.roles.checklist.some((r) => !r.ok) ? '&bull; Click any Missing role to ask the Draft Assistant!' : ''}
          </div>
        </div>
        <button type="button" id="btn-open-assistant-from-roles" class="vgc-btn vgc-btn-primary vgc-btn-sm">
          ✨ Ask Draft Assistant${6 - myActive.length > 0 ? ` (${6 - myActive.length} Open Slot${6 - myActive.length > 1 ? 's' : ''})` : ''}
        </button>
      </div>
      <div class="role-grid">
        ${coverage.roles.checklist.map((r) => `
          <div class="role-item ${r.ok ? 'ok' : 'missing'}" ${!r.ok ? `data-missing-role-jump="${esc(r.key)}"` : ''} title="${esc(r.ok ? r.providers.join(', ') : `Click to find a Pokémon with ${r.label}`)}">
            <span>${esc(r.label)}</span>
            <span class="role-status">${r.ok ? `✓ ${r.providers.length}` : 'Missing &rarr;'}</span>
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

  // Jump from Role Checklist straight into Draft Assistant
  panel.querySelector('#btn-open-assistant-from-roles')?.addEventListener('click', () => {
    state.assistant.priorityRoles = null; // Auto-select all currently missing roles
    state.activeTab = 'recommend';
    saveState();
    renderAll();
  });

  panel.querySelectorAll('[data-missing-role-jump]').forEach((el) => {
    el.addEventListener('click', () => {
      const roleKey = el.dataset.missingRoleJump;
      state.assistant.priorityRoles = [roleKey];
      state.activeTab = 'recommend';
      saveState();
      renderAll();
      showToast('Draft Assistant focused on selected missing role');
    });
  });
}

// =========================================================================
// TAB 0: CASUAL BATTLE HELPER (1v1 / 2v2 + ROM-HACK TYPE OVERRIDES)
// =========================================================================
function renderCasualTab(panel) {
  const myActive = state.myTeam.filter(Boolean);
  const casual = state.casual || defaultCasualState();
  const isDouble = casual.mode === 'double';
  const encounter = evaluateCasualEncounter(state.myTeam, casual.foes, { mode: casual.mode });

  const renderFoeEditorCard = (foeSpec, idx) => {
    const sp = getSpecies(foeSpec.speciesId) || getSpecies('pikachu');
    const types = Array.isArray(foeSpec.types) && foeSpec.types.length ? foeSpec.types : [...sp.types];
    const type1 = types[0] || sp.types[0] || 'Normal';
    const type2 = types[1] || '';
    const isModified =
      (type2 ? [type1, type2] : [type1]).length !== sp.types.length ||
      type1 !== sp.types[0] ||
      (type2 || '') !== (sp.types[1] || '');

    return `
      <div class="casual-foe-card ${isModified ? 'rom-modified' : ''}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            ${renderSprite(sp.id, sp.name)}
            <div style="min-width:0;">
              <div style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.8px;color:var(--vgc-cyan);font-weight:700;">
                ${isDouble ? `Opposing Slot ${idx === 0 ? 'A' : 'B'}` : 'Opposing Pok\u00e9mon'}
              </div>
              <div style="font-weight:700;font-size:0.96rem;">${esc(sp.name)} <span class="lv-tag">Lv.${foeSpec.level || 50}</span></div>
              <div class="type-row">
                ${renderTypePill(type1)}
                ${type2 ? renderTypePill(type2) : ''}
                ${isModified ? `<span class="rom-badge">ROM Hack Type</span>` : ''}
              </div>
            </div>
          </div>
          ${isModified ? `<button type="button" class="vgc-btn vgc-btn-secondary vgc-btn-sm" data-casual-reset-types="${idx}">Reset Types</button>` : ''}
        </div>

        <div class="form-grid" style="gap:9px;">
          <div class="field-group">
            <label class="field-label">Pok&eacute;mon Name</label>
            <input type="text" class="vgc-input" id="cf-species-${idx}" value="${esc(sp.name)}" autocomplete="off" placeholder="Type any species...">
            <div class="ac-dropdown" id="cf-ac-species-${idx}" style="display:none;"></div>
          </div>

          <div class="field-group">
            <label class="field-label">Level (1&ndash;100)</label>
            <input type="number" class="vgc-input" id="cf-level-${idx}" min="1" max="100" value="${esc(foeSpec.level || 50)}">
          </div>

          <div class="field-group">
            <label class="field-label">Type 1 (Editable for ROM Hacks)</label>
            <select class="vgc-select" id="cf-type1-${idx}">
              ${ALL_TYPES.map((t) => `<option value="${t}" ${type1 === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>

          <div class="field-group">
            <label class="field-label">Type 2 (Optional)</label>
            <select class="vgc-select" id="cf-type2-${idx}">
              <option value="" ${!type2 ? 'selected' : ''}>None (Mono-Type)</option>
              ${ALL_TYPES.filter((t) => t !== type1).map((t) => `<option value="${t}" ${type2 === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">Assumed Ability (Optional &mdash; Unknown Moveset / No Held Item)</label>
          <select class="vgc-select" id="cf-ability-${idx}">
            <option value="" ${!foeSpec.ability ? 'selected' : ''}>Unknown / Neutral Ability</option>
            ${sp.ab.map((a) => `<option value="${esc(a)}" ${foeSpec.ability === a ? 'selected' : ''}>${esc(a)} (Native)</option>`).join('')}
            ${['Levitate', 'Flash Fire', 'Water Absorb', 'Storm Drain', 'Volt Absorb', 'Lightning Rod', 'Sap Sipper', 'Earth Eater', 'Thick Fat', 'Wonder Guard']
              .filter((a) => !sp.ab.includes(a))
              .map((a) => `<option value="${esc(a)}" ${foeSpec.ability === a ? 'selected' : ''}>${esc(a)} (ROM Hack / Custom)</option>`)
              .join('')}
          </select>
        </div>

        ${(() => {
          const defProf = getDefensiveProfile({ speciesId: sp.id, types: type2 ? [type1, type2] : [type1], ability: foeSpec.ability });
          const buckets = [
            { cls: 'm4', label: '4× Weak', list: ALL_TYPES.filter((t) => defProf.multipliers[t] >= 4) },
            { cls: 'm2', label: '2× Weak', list: ALL_TYPES.filter((t) => defProf.multipliers[t] >= 2 && defProf.multipliers[t] < 4) },
            { cls: 'm05', label: '½× Resist', list: ALL_TYPES.filter((t) => defProf.multipliers[t] > 0.25 && defProf.multipliers[t] < 1) },
            { cls: 'm025', label: '¼× Resist', list: ALL_TYPES.filter((t) => defProf.multipliers[t] > 0 && defProf.multipliers[t] <= 0.25) },
            { cls: 'm0', label: '0× Immune', list: ALL_TYPES.filter((t) => defProf.multipliers[t] === 0) },
          ].filter((b) => b.list.length > 0);
          return `
            <div class="foe-weakness-box">
              <span class="field-label">Defensive Weakness Chart (Deals to ${esc(sp.name)})</span>
              ${buckets.map((b) => `
                <div class="weak-row">
                  <span class="weak-mult-tag ${b.cls}">${b.label}</span>
                  <div class="type-row" style="margin-top:0;">
                    ${b.list.map((t) => {
                      const reason = defProf.reasons[t]?.join(' • ');
                      return `<span title="${esc(reason || `${t} deals ${b.label}`)}">${renderTypePill(t)}</span>`;
                    }).join('')}
                  </div>
                </div>
              `).join('')}
            </div>
          `;
        })()}
      </div>
    `;
  };

  let heroHtml = '';
  if (!myActive.length) {
    heroHtml = `<div class="panel-card empty-state">Add Pok&eacute;mon to <strong>Your Team</strong> above to see which Pok&eacute;mon and move to click in this encounter.</div>`;
  } else if (!isDouble && encounter.bestSingle) {
    const top = encounter.bestSingle;
    const vs = top.vsFoes[0];
    const bm = vs.bestMove;
    heroHtml = `
      <div class="casual-hero">
        <div class="casual-hero-title">Best Play for This Single Battle</div>
        <div class="casual-action-grid">
          <div class="casual-action-box">
            ${renderSprite(top.mon.speciesId, top.mon.name)}
            <div style="min-width:0;">
              <div style="font-size:0.72rem;color:var(--vgc-text-muted);text-transform:uppercase;font-weight:700;">Send Out</div>
              <div style="font-size:1.05rem;font-weight:800;">${esc(top.mon.name)} <span class="lv-tag">Lv.${top.mon.level || 50}</span></div>
              <div style="margin-top:4px;"><span class="safety-pill ${vs.safetyTone}">${esc(vs.safetyLabel)}</span></div>
            </div>
          </div>
          <div class="casual-action-box">
            <div style="min-width:0;flex:1;">
              <div style="font-size:0.72rem;color:var(--vgc-text-muted);text-transform:uppercase;font-weight:700;">Best Move to Click</div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:3px;">
                ${bm ? renderTypePill(bm.moveType) : ''}
                <strong style="font-size:1.02rem;color:#fff;">${bm ? esc(bm.move.name) : 'No Damaging Move'}</strong>
                ${bm && !bm.blockedBy ? `<span class="count-pill">${bm.minPct}&ndash;${bm.maxPct}% (${esc(bm.koText)})</span>` : ''}
              </div>
              <div style="font-size:0.75rem;color:var(--vgc-text-muted);margin-top:5px;">
                ${vs.speedStatus === 'faster' ? `⚡ Outspeeds (${vs.myStats.effSpe} vs ${vs.foeStats.effSpe})` : vs.speedStatus === 'slower' ? `🐢 Slower (${vs.myStats.effSpe} vs ${vs.foeStats.effSpe})` : `⚖ Speed Tie (${vs.myStats.effSpe})`}
                &bull; Foe moveset unknown (estimated from ${encounter.foes[0].types.join('/')} STAB)
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  } else if (isDouble && encounter.bestDoublePair) {
    const dp = encounter.bestDoublePair;
    heroHtml = `
      <div class="casual-hero">
        <div class="casual-hero-title">Best 2-Pok&eacute;mon Pair &amp; Turn-1 Moves for This Double Battle</div>
        <div class="casual-action-grid">
          <div class="casual-action-box">
            ${renderSprite(dp.leadA.mon.speciesId, dp.leadA.mon.name)}
            <div style="min-width:0;">
              <div style="font-size:0.7rem;color:var(--vgc-cyan);text-transform:uppercase;font-weight:700;">Partner 1 &bull; ${esc(dp.leadA.mon.name)}</div>
              <div style="font-size:0.86rem;font-weight:700;margin-top:3px;">${esc(dp.actionA.summary)}</div>
              <div style="margin-top:4px;display:flex;flex-wrap:wrap;gap:4px;">
                ${dp.leadA.vsFoes.map((v, fi) => `<span class="safety-pill ${v.safetyTone}">vs ${esc(encounter.foes[fi].name)}: ${esc(v.safetyTone === 'safe' ? 'Safe' : v.safetyTone === 'danger' ? 'Watch STAB' : 'Neutral')}</span>`).join('')}
              </div>
            </div>
          </div>
          <div class="casual-action-box">
            ${renderSprite(dp.leadB.mon.speciesId, dp.leadB.mon.name)}
            <div style="min-width:0;">
              <div style="font-size:0.7rem;color:var(--vgc-cyan);text-transform:uppercase;font-weight:700;">Partner 2 &bull; ${esc(dp.leadB.mon.name)}</div>
              <div style="font-size:0.86rem;font-weight:700;margin-top:3px;">${esc(dp.actionB.summary)}</div>
              <div style="margin-top:4px;display:flex;flex-wrap:wrap;gap:4px;">
                ${dp.leadB.vsFoes.map((v, fi) => `<span class="safety-pill ${v.safetyTone}">vs ${esc(encounter.foes[fi].name)}: ${esc(v.safetyTone === 'safe' ? 'Safe' : v.safetyTone === 'danger' ? 'Watch STAB' : 'Neutral')}</span>`).join('')}
              </div>
            </div>
          </div>
        </div>
        ${dp.utilNotes.length ? `<div style="font-size:0.76rem;color:#c9f6e2;"><strong>Doubles Synergy:</strong> ${dp.utilNotes.map(esc).join(' &bull; ')}</div>` : ''}
      </div>
    `;
  } else if (isDouble && myActive.length === 1) {
    heroHtml = `<div class="panel-card empty-state">Add at least <strong>2 Pok&eacute;mon</strong> to Your Team to get Double Battle lead-pair advice (showing single-slot ratings below).</div>`;
  }

  panel.innerHTML = `
    <!-- Mode Switch + Quick Presets -->
    <div class="panel-card">
      <div class="panel-card-header">
        <div>
          <div class="panel-card-title">Casual / Playthrough &amp; ROM-Hack Battle Helper</div>
          <div class="panel-card-sub">Enter just the opposing Pok&eacute;mon&rsquo;s <strong>name and level</strong> (no moveset or item needed). Edit its types freely for ROM hacks!</div>
        </div>
        <div class="format-toggle" role="group" aria-label="Casual Battle Type">
          <button type="button" class="fmt-btn ${!isDouble ? 'active' : ''}" data-casual-mode="single">Single Battle (1 Foe)</button>
          <button type="button" class="fmt-btn ${isDouble ? 'active' : ''}" data-casual-mode="double">Double Battle (2 Foes)</button>
        </div>
      </div>

      <div class="preset-pills">
        ${CASUAL_PRESETS.map((p, i) => `<button type="button" class="preset-pill" data-casual-preset="${i}">${esc(p.label)}</button>`).join('')}
      </div>

      <div class="casual-foes-grid">
        ${renderFoeEditorCard(casual.foes[0], 0)}
        ${isDouble ? renderFoeEditorCard(casual.foes[1], 1) : ''}
      </div>
    </div>

    ${heroHtml}

    ${myActive.length ? `
      <div class="panel-card">
        <div class="panel-card-header">
          <div>
            <div class="panel-card-title">Your Team Ranked for This Encounter</div>
            <div class="panel-card-sub">Ordered from best counter to riskiest switch-in. Click any row to see all 4 moves &amp; estimated incoming STAB damage.</div>
          </div>
        </div>
        <div class="casual-rank-list">
          ${encounter.rankings.map((entry, rIdx) => {
            const primary = entry.vsFoes[entry.bestTargetIdx];
            const rowClass = primary.verdict === 'best' ? 'rank-best' : primary.verdict === 'avoid' ? 'rank-avoid' : '';
            return `
              <div class="casual-rank-row ${rowClass}" data-casual-inspect="${rIdx}">
                <div class="rank-num">#${rIdx + 1}</div>
                <div style="display:flex;align-items:center;gap:9px;min-width:0;">
                  ${renderSprite(entry.mon.speciesId, entry.mon.name, true)}
                  <div style="min-width:0;">
                    <div style="font-weight:700;font-size:0.86rem;">${esc(entry.mon.name)} <span class="lv-tag">Lv.${entry.mon.level || 50}</span></div>
                    <div class="type-row">${getActiveTypes(entry.mon).map(renderTypePill).join('')}</div>
                  </div>
                </div>

                <div style="display:flex;flex-direction:column;gap:4px;">
                  ${entry.vsFoes.map((v, fi) => {
                    const bm = v.bestMove;
                    return `
                      <div style="font-size:0.76rem;display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
                        ${isDouble ? `<span style="color:var(--vgc-cyan);font-weight:700;">vs ${esc(encounter.foes[fi].name)}:</span>` : ''}
                        <strong>${bm ? `${esc(bm.move.name)} (${bm.minPct}–${bm.maxPct}% ${esc(bm.koText)})` : 'No damaging hit'}</strong>
                        <span style="color:var(--vgc-text-muted);">${v.speedStatus === 'faster' ? '⚡' : v.speedStatus === 'slower' ? '🐢' : '⚖'}</span>
                        <span class="safety-pill ${v.safetyTone}">${esc(v.safetyLabel)}</span>
                      </div>
                    `;
                  }).join('')}
                  ${entry.bestSpread ? `
                    <div style="font-size:0.72rem;color:#a8f8ff;">
                      Spread: <strong>${esc(entry.bestSpread.move.name)}</strong> (${Math.round(entry.bestSpread.hitA.avgPct)}% / ${Math.round(entry.bestSpread.hitB.avgPct)}%)${entry.bestSpread.hitsPartner ? ' ⚠ hits ally' : ''}
                    </div>
                  ` : ''}
                </div>

                <span class="status-badge ${primary.verdict === 'best' || primary.verdict === 'good' ? 'covered' : primary.verdict === 'ok' ? 'shaky' : 'unanswered'}">
                  ${esc(primary.verdictLabel)}
                </span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : ''}
  `;

  // Bind mode switch
  panel.querySelectorAll('[data-casual-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.casual.mode = btn.dataset.casualMode;
      saveState();
      renderAll();
    });
  });

  // Bind presets
  panel.querySelectorAll('[data-casual-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = CASUAL_PRESETS[Number(btn.dataset.casualPreset)];
      state.casual = {
        mode: p.mode,
        foes: p.foes.map((f) => ({ ...f, types: [...f.types] })),
      };
      saveState();
      renderAll();
      showToast(`Loaded: ${p.label}`);
    });
  });

  // Bind foe card editors (0 and optionally 1)
  const foeCount = isDouble ? 2 : 1;
  for (let idx = 0; idx < foeCount; idx++) {
    const spInp = panel.querySelector(`#cf-species-${idx}`);
    const spDrop = panel.querySelector(`#cf-ac-species-${idx}`);
    const showSp = () => {
      const matches = searchSpecies(spInp.value, 12);
      spDrop.innerHTML = matches.map((s) => `
        <div class="ac-item" data-cf-sp="${esc(s.id)}">
          <strong>${esc(s.name)}</strong>
          <span>${s.types.map(renderTypePill).join(' ')}</span>
        </div>
      `).join('');
      spDrop.style.display = matches.length ? 'block' : 'none';
      spDrop.querySelectorAll('.ac-item').forEach((el) => {
        el.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          const chosen = getSpecies(el.dataset.cfSp);
          if (chosen) {
            state.casual.foes[idx] = {
              speciesId: chosen.id,
              name: chosen.name,
              level: state.casual.foes[idx].level || 50,
              types: [...chosen.types],
              ability: chosen.ab[0] || '',
            };
            saveState();
            renderAll();
          }
        });
      });
    };
    spInp?.addEventListener('focus', showSp);
    spInp?.addEventListener('input', showSp);
    spInp?.addEventListener('blur', () => setTimeout(() => { if (spDrop) spDrop.style.display = 'none'; }, 140));

    panel.querySelector(`#cf-level-${idx}`)?.addEventListener('change', (e) => {
      state.casual.foes[idx].level = Math.max(1, Math.min(100, parseInt(e.target.value, 10) || 50));
      saveState();
      renderAll();
    });

    panel.querySelector(`#cf-type1-${idx}`)?.addEventListener('change', (e) => {
      const t1 = e.target.value;
      const curT2 = state.casual.foes[idx].types?.[1];
      state.casual.foes[idx].types = curT2 && curT2 !== t1 ? [t1, curT2] : [t1];
      saveState();
      renderAll();
    });

    panel.querySelector(`#cf-type2-${idx}`)?.addEventListener('change', (e) => {
      const t1 = state.casual.foes[idx].types?.[0] || 'Normal';
      const t2 = e.target.value;
      state.casual.foes[idx].types = t2 && t2 !== t1 ? [t1, t2] : [t1];
      saveState();
      renderAll();
    });

    panel.querySelector(`#cf-ability-${idx}`)?.addEventListener('change', (e) => {
      state.casual.foes[idx].ability = e.target.value;
      saveState();
      renderAll();
    });

    panel.querySelector(`[data-casual-reset-types="${idx}"]`)?.addEventListener('click', () => {
      const sp = getSpecies(state.casual.foes[idx].speciesId);
      if (sp) {
        state.casual.foes[idx].types = [...sp.types];
        saveState();
        renderAll();
        showToast(`Reset ${sp.name} to standard ${sp.types.join('/')} typing`);
      }
    });
  }

  // Click any ranked team row to inspect all 4 moves vs the foe
  panel.querySelectorAll('[data-casual-inspect]').forEach((row) => {
    row.addEventListener('click', () => {
      const entry = encounter.rankings[Number(row.dataset.casualInspect)];
      if (!entry) return;
      const vs = entry.vsFoes[entry.bestTargetIdx];
      // Adapt casual result into breakdown modal shape
      openMatchupBreakdownModal(modalRoot, {
        myMon: vs.myMon,
        oppMon: { ...vs.foeBuild, item: 'Unknown (Casual)' },
        myStats: vs.myStats,
        oppStats: vs.foeStats,
        speedStatus: vs.speedStatus,
        myMoves: vs.myMoves,
        oppMoves: vs.foeBuild.virtualStabMoves
          .map((vm) => {
            const r = evaluateMove(vs.foeBuild, vs.myMon, vm, { doubles: false });
            if (r) r.notes = ['Moveset unknown in Casual Mode — estimated 85 BP STAB', ...r.notes];
            return r;
          })
          .filter(Boolean),
        verdictLabel: vs.verdictLabel,
        verdict: vs.verdict === 'best' ? 'win' : vs.verdict === 'good' ? 'favorable' : vs.verdict === 'ok' ? 'even' : 'loss',
        edgeCallouts: vs.foeBuild.isTypeModified
          ? [`ROM Hack Type Override active: ${vs.foeBuild.types.join('/')}`]
          : [],
      });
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
// TAB 4: SMART DRAFT ASSISTANT & TEAM FINE-TUNE MODE
// =========================================================================
function renderRecommendTab(panel, recs, assistant) {
  const myActive = state.myTeam.filter(Boolean);
  const openSlots = assistant.openSlots;
  const activeMode = state.assistant.mode === 'finetune' ? 'finetune' : 'slots';

  const modeSwitcherHtml = `
    <div class="panel-card" style="padding:14px 18px;">
      <div class="assistant-mode-bar">
        <div>
          <div class="panel-card-title">Draft Assistant Mode</div>
          <div class="panel-card-sub">
            ${activeMode === 'finetune'
              ? 'Roster locked — optimizing every Pok\u00e9mon\u2019s moveset, held item, ability, Tera type, and EV spread together.'
              : 'Drafting remaining slots — finding the highest role-compression Pok\u00e9mon to patch your team\u2019s gaps.'}
          </div>
        </div>
        <div class="format-toggle" role="group" aria-label="Draft Assistant Mode">
          <button type="button" class="fmt-btn ${activeMode === 'slots' ? 'active' : ''}" data-asst-mode="slots">➕ Fill Open Slots</button>
          <button type="button" class="fmt-btn ${activeMode === 'finetune' ? 'active' : ''}" data-asst-mode="finetune">🔧 Fine-Tune Current Team</button>
        </div>
      </div>
    </div>
  `;

  if (activeMode === 'finetune') {
    const ft = finetuneTeam(state.myTeam, {
      enforceItemClause: state.assistant.enforceItemClause !== false,
      doubles: state.doubles,
    });

    panel.innerHTML = `
      ${modeSwitcherHtml}

      ${!ft.entries.length ? `
        <div class="panel-card empty-state">Add Pok&eacute;mon to <strong>Your Team</strong> above to fine-tune their optimal movesets, items, abilities, Tera types, and spreads.</div>
      ` : `
        <div class="assistant-banner">
          <div class="panel-card-header" style="margin-bottom:0;">
            <div>
              <div class="panel-card-title">🔧 Locked-Roster Fine-Tune Plan (${ft.entries.length} Pok&eacute;mon)</div>
              <div class="panel-card-sub">
                VGC Roles: <strong>${ft.beforeStats.rolesOk}/${ft.beforeStats.rolesTotal}</strong> &rarr;
                <strong style="color:var(--vgc-green);">${ft.afterStats.rolesOk}/${ft.afterStats.rolesTotal}</strong>
                &bull; Offensive SE Coverage: <strong>${ft.beforeStats.offCovered}/18</strong> &rarr;
                <strong style="color:var(--vgc-green);">${ft.afterStats.offCovered}/18</strong>
                &bull; <strong>${ft.changedCount}/${ft.entries.length}</strong> builds have suggested upgrades.
              </div>
            </div>
            <div class="vgc-toolbar">
              <label style="display:flex;align-items:center;gap:6px;font-size:0.76rem;cursor:pointer;">
                <input type="checkbox" id="ft-item-clause" ${state.assistant.enforceItemClause !== false ? 'checked' : ''}>
                <span>VGC Item Clause (No Dupes)</span>
              </label>
              ${ft.changedCount > 0 ? `
                <button type="button" id="btn-ft-apply-all" class="vgc-btn vgc-btn-primary vgc-btn-sm">
                  ✨ Apply All ${ft.changedCount} Optimal Builds
                </button>
              ` : `<span class="status-badge covered">All Builds Optimal ✓</span>`}
            </div>
          </div>
        </div>

        <div class="finetune-grid">
          ${ft.entries.map((entry, idx) => {
            const cur = entry.currentBuild;
            const rec = entry.recommendedBuild;
            const isShiny = Boolean(state.shinyView || cur.shiny);
            const abChanged = toId(cur.ability) !== toId(rec.ability);
            const itemChanged = toId(cur.item) !== toId(rec.item);
            const teraChanged = toId(cur.teraType) !== toId(rec.teraType);
            const natChanged = toId(cur.nature) !== toId(rec.nature);

            return `
              <div class="finetune-card ${entry.isOptimal ? 'is-optimal' : 'has-upgrades'}">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                    ${renderSprite(entry.species.id, entry.species.name, false, isShiny)}
                    <div style="min-width:0;">
                      <div style="font-weight:700;font-size:0.94rem;">Slot ${entry.rawIndex + 1} &bull; ${esc(entry.species.name)}</div>
                      <div class="type-row">${entry.species.types.map(renderTypePill).join('')}</div>
                    </div>
                  </div>
                  <span class="status-badge ${entry.isOptimal ? 'covered' : 'shaky'}">
                    ${entry.isOptimal ? 'Optimal ✓' : `${entry.changes.length} ${entry.changes.length === 1 ? 'Upgrade' : 'Upgrades'}`}
                  </span>
                </div>

                <div class="ft-spec-grid">
                  <div class="ft-spec-item ${abChanged ? 'changed' : ''}">
                    <div class="ft-spec-lbl">Ability</div>
                    ${abChanged
                      ? `<span class="ft-old">${esc(cur.ability || 'None')}</span><span class="ft-new">&rarr; ${esc(rec.ability)}</span>`
                      : `<strong>${esc(rec.ability)}</strong> <span style="color:var(--vgc-green);">✓</span>`}
                  </div>
                  <div class="ft-spec-item ${itemChanged ? 'changed' : ''}" title="${esc(entry.optItemObj.reason)}">
                    <div class="ft-spec-lbl">Held Item</div>
                    ${itemChanged
                      ? `<span class="ft-old">${esc(cur.item || 'None')}</span><span class="ft-new">&rarr; ${esc(rec.item)}</span>`
                      : `<strong>${esc(rec.item)}</strong> <span style="color:var(--vgc-green);">✓</span>`}
                    <div style="font-size:0.66rem;color:var(--vgc-text-muted);margin-top:2px;">${esc(entry.optItemObj.reason)}</div>
                  </div>
                  <div class="ft-spec-item ${teraChanged ? 'changed' : ''}" title="${esc(entry.optTeraObj.reason)}">
                    <div class="ft-spec-lbl">Tera Type</div>
                    ${teraChanged
                      ? `<span class="ft-old">${esc(cur.teraType || 'None')}</span><span class="ft-new">&rarr; ${esc(rec.teraType)}</span>`
                      : `<strong>${esc(rec.teraType)}</strong> <span style="color:var(--vgc-green);">✓</span>`}
                    <div style="font-size:0.66rem;color:var(--vgc-text-muted);margin-top:2px;">${esc(entry.optTeraObj.reason)}</div>
                  </div>
                  <div class="ft-spec-item ${natChanged ? 'changed' : ''}">
                    <div class="ft-spec-lbl">Nature &amp; Spread</div>
                    ${natChanged
                      ? `<span class="ft-old">${esc(cur.nature || 'Neutral')}</span><span class="ft-new">&rarr; ${esc(entry.optPreset.nature)}</span>`
                      : `<strong>${esc(entry.optPreset.nature)}</strong> <span style="color:var(--vgc-green);">✓</span>`}
                    <div style="font-size:0.66rem;color:var(--vgc-text-muted);margin-top:2px;">${esc(entry.optPreset.label)}</div>
                  </div>
                </div>

                <div>
                  <div class="field-label" style="margin-bottom:6px;">Recommended 4-Move Set</div>
                  <div class="ft-move-list">
                    ${entry.moveDiffs.map((md) => {
                      const mv = getMove(md.name);
                      return `
                        <div class="ft-move-row ${md.isNew ? 'is-new' : ''}">
                          <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                            ${mv ? renderTypePill(mv.type) : ''}
                            <strong style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(md.name)}</strong>
                          </div>
                          <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
                            <span style="font-size:0.68rem;color:var(--vgc-text-muted);">${esc(md.tag)}</span>
                            <span class="ft-tag ${md.isNew ? 'new' : 'keep'}">${md.isNew ? 'New' : 'Keep'}</span>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                </div>

                <div style="display:flex;gap:8px;margin-top:auto;">
                  <button type="button" class="vgc-btn vgc-btn-secondary vgc-btn-sm" data-ft-moves-only="${idx}" style="flex:1;justify-content:center;">
                    Apply Moves Only
                  </button>
                  <button type="button" class="vgc-btn vgc-btn-primary vgc-btn-sm" data-ft-full="${idx}" style="flex:1;justify-content:center;" ${entry.isOptimal ? 'disabled' : ''}>
                    ${entry.isOptimal ? 'Already Optimal ✓' : 'Apply Full Build'}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;

    // Bind mode toggle & Fine-Tune actions
    panel.querySelectorAll('[data-asst-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.assistant.mode = btn.dataset.asstMode;
        saveState();
        renderAll();
      });
    });

    panel.querySelector('#ft-item-clause')?.addEventListener('change', (e) => {
      state.assistant.enforceItemClause = e.target.checked;
      saveState();
      renderActiveTab();
    });

    panel.querySelector('#btn-ft-apply-all')?.addEventListener('click', () => {
      for (const e of ft.entries) {
        state.myTeam[e.rawIndex] = JSON.parse(JSON.stringify(e.recommendedBuild));
      }
      saveState();
      renderAll();
      showToast(`Applied optimal builds to all ${ft.entries.length} Pok\u00e9mon!`);
    });

    panel.querySelectorAll('[data-ft-full]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const entry = ft.entries[Number(btn.dataset.ftFull)];
        if (!entry) return;
        state.myTeam[entry.rawIndex] = JSON.parse(JSON.stringify(entry.recommendedBuild));
        saveState();
        renderAll();
        showToast(`Applied optimal build to ${entry.species.name}`);
      });
    });

    panel.querySelectorAll('[data-ft-moves-only]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const entry = ft.entries[Number(btn.dataset.ftMovesOnly)];
        if (!entry) return;
        state.myTeam[entry.rawIndex].moves = [...entry.recommendedBuild.moves];
        saveState();
        renderAll();
        showToast(`Updated ${entry.species.name}\u2019s 4-move set`);
      });
    });

    return;
  }

  const activeRoleSet = new Set(assistant.activePriorityRoles);
  const missingRoleSet = new Set(assistant.missingRoleKeys);
  const topPick = assistant.singlePicks[0] || null;

  panel.innerHTML = `
    ${modeSwitcherHtml}

    <!-- Interactive Smart Draft Assistant -->
    <div class="assistant-banner">
      <div class="panel-card-header" style="margin-bottom:0;">
        <div>
          <div class="panel-card-title">✨ Smart Remaining-Slot Draft Assistant</div>
          <div class="panel-card-sub">
            ${openSlots > 0
              ? `You have <strong>${myActive.length}/6 slots filled</strong> (${openSlots} open slot${openSlots > 1 ? 's' : ''}) and <strong>${assistant.missingRoleKeys.length} missing VGC ${assistant.missingRoleKeys.length === 1 ? 'role' : 'roles'}</strong>.`
              : `Full 6/6 team — showing top high-compression swap picks to patch remaining gaps.`}
            ${topPick
              ? ` Top single-slot advisor pick: <strong>${esc(topPick.species.name)}</strong> (${topPick.activeRoleHits.length ? `fills ${topPick.activeRoleHits.map((r) => esc(r.short)).join(', ')}` : 'best overall synergy'}).`
              : ''}
          </div>
        </div>
        <div class="vgc-toolbar">
          <div class="format-toggle" role="group" aria-label="Search Pool">
            <button type="button" class="fmt-btn ${state.assistant.includeFullDex ? 'active' : ''}" data-asst-dex="full">Full Gen 9 Dex</button>
            <button type="button" class="fmt-btn ${!state.assistant.includeFullDex ? 'active' : ''}" data-asst-dex="meta">VGC Staples</button>
          </div>
          <label style="display:flex;align-items:center;gap:6px;font-size:0.76rem;cursor:pointer;">
            <input type="checkbox" id="asst-restricted" ${state.assistant.allowRestricted ? 'checked' : ''}>
            <span>Allow Restricted</span>
          </label>
        </div>
      </div>

      <div>
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <span class="field-label">Prioritize Roles for Remaining Slot${openSlots > 1 ? 's' : ''} (Click to toggle)</span>
          <div style="display:flex;gap:6px;">
            <button type="button" class="vgc-btn vgc-btn-secondary vgc-btn-sm" id="asst-focus-missing">Auto: All Missing (${assistant.missingRoleKeys.length})</button>
            <button type="button" class="vgc-btn vgc-btn-secondary vgc-btn-sm" id="asst-focus-all">Select All 8</button>
          </div>
        </div>
        <div class="role-toggle-grid">
          ${ROLE_META.map((r) => {
            const isSelected = activeRoleSet.has(r.key);
            const isMissing = missingRoleSet.has(r.key);
            return `
              <button type="button" class="role-toggle-chip ${isSelected ? 'active' : ''} ${!isMissing ? 'already-ok' : ''}" data-asst-role="${esc(r.key)}">
                <span>${isSelected ? '✓' : '+'}</span>
                <span>${esc(r.short)}</span>
                <span style="font-size:0.65rem;opacity:0.75;">${isMissing ? '(Missing)' : '(Have)'}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      ${assistant.bestDuo && openSlots >= 2 ? `
        <div class="duo-card">
          <div class="panel-card-header" style="margin-bottom:0;">
            <div>
              <div class="panel-card-title" style="color:var(--vgc-green);">
                Best 2-Slot Combo for Slots ${state.myTeam.findIndex((x) => !x) + 1} &amp; ${state.myTeam.findIndex((x, idx) => !x && idx > state.myTeam.findIndex((y) => !y)) + 1}
              </div>
              <div class="panel-card-sub">
                Role coverage jumps from <strong>${assistant.rolesCoveredBefore}/${assistant.rolesTotal}</strong> &rarr;
                <strong style="color:var(--vgc-green);">${Math.min(assistant.rolesTotal, assistant.rolesCoveredBefore + assistant.bestDuo.combinedRoles.length)}/${assistant.rolesTotal}</strong> together!
              </div>
            </div>
            <button type="button" id="btn-apply-duo" class="vgc-btn vgc-btn-primary vgc-btn-sm">+ Fill Both Open Slots</button>
          </div>

          <div class="duo-pair-row">
            ${[assistant.bestDuo.pickA, assistant.bestDuo.pickB].map((pick) => {
              const qc = getQuickCatchSummary(pick.species.id);
              return `
              <div class="duo-mon-box">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                    ${renderDualSprite(pick.species.id, pick.species.name, true)}
                    <div style="min-width:0;">
                      <div style="font-weight:700;font-size:0.88rem;">${esc(pick.species.name)}</div>
                      <div class="type-row">${pick.species.types.map(renderTypePill).join('')}</div>
                    </div>
                  </div>
                  <span class="meta-origin-tag ${pick.isMeta ? '' : 'specialist'}">${pick.isMeta ? 'VGC Meta' : 'Role Pick'}</span>
                </div>
                <div style="font-size:0.72rem;color:var(--vgc-text-muted);">
                  ${esc(pick.build.ability)} • ${esc(pick.build.item)} • ${(pick.build.moves || []).map(esc).join(' / ')}
                </div>
                ${qc ? `
                  <div class="catch-mini-strip">
                    <div class="catch-mini-left">
                      <img class="ball-icon sm" src="${esc(qc.ballSprite)}" alt="">
                      <span>CR <strong>${qc.catchRate}</strong>${qc.bestPrevo ? ` &bull; <strong style="color:#7ef2be;">${esc(qc.bestPrevo.name)} (CR ${qc.bestPrevo.cr})</strong>` : ` (${esc(qc.difficulty.label)}) • ${esc(qc.bestBallName)}`}</span>
                    </div>
                    <button type="button" class="vgc-btn vgc-btn-secondary vgc-btn-sm" data-open-catch="${esc(pick.species.id)}" style="padding:2px 7px;font-size:0.68rem;">Catch Lab</button>
                  </div>
                ` : ''}
                <div class="reason-list">
                  ${pick.activeRoleHits.map((r) => `<span class="reason-chip">${esc(r.short)} (${esc(r.via)})</span>`).join('')}
                </div>
              </div>
              `;
            }).join('')}
          </div>

          <div class="reason-list">
            ${assistant.bestDuo.combinedResists.map((t) => `<span class="reason-chip info">Resists ${esc(t)}</span>`).join('')}
            ${assistant.bestDuo.combinedCovers.map((t) => `<span class="reason-chip info">New SE vs ${esc(t)}</span>`).join('')}
            ${assistant.bestDuo.combinedThreats.map((t) => `<span class="reason-chip">Beats ${esc(t)}</span>`).join('')}
          </div>
        </div>
      ` : ''}
    </div>

    <!-- Team Diagnosis Summary -->
    <div class="panel-card">
      <div class="panel-card-header">
        <div>
          <div class="panel-card-title">Current Gap Summary</div>
          <div class="panel-card-sub">
            Optimizing against: <strong>${recs.usingOpponent ? 'Your Active Opponent 6v6 Team' : 'VGC Meta Staples Pool'}</strong>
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
              : `<span class="reason-chip">All 8 core roles present!</span>`}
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

    <!-- Top Single-Slot Tailored Picks from Draft Assistant -->
    <div class="panel-card">
      <div class="panel-card-header">
        <div>
          <div class="panel-card-title">${openSlots > 0 ? `Best Single-Slot Picks for Slot ${state.myTeam.findIndex((x) => !x) + 1}` : 'Top Role-Compression Swap Candidates'}</div>
          <div class="panel-card-sub">Auto-tailored 4-move builds synthesized from real Gen 9 learnsets to compress as many of your missing roles &amp; gaps as possible.</div>
        </div>
      </div>

      <div class="rec-grid">
        ${assistant.singlePicks.length === 0
          ? `<div class="empty-state">Select at least one role or add Pok&eacute;mon to generate recommendations.</div>`
          : assistant.singlePicks.map((pick, idx) => {
            const c = pick.build;
            const qc = getQuickCatchSummary(c.speciesId);
            return `
              <div class="rec-card">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                    ${renderDualSprite(c.speciesId, c.name, true)}
                    <div style="min-width:0;">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        <span style="font-weight:700;font-size:0.9rem;">${esc(c.name)}</span>
                        <span class="meta-origin-tag ${pick.isMeta ? '' : 'specialist'}">${pick.isMeta ? 'VGC Meta' : 'Dex Pick'}</span>
                      </div>
                      <div class="type-row">${getActiveTypes(c).map(renderTypePill).join('')}</div>
                    </div>
                  </div>
                  <span class="count-pill">+${pick.score} Fit</span>
                </div>

                ${qc ? `
                  <div class="catch-mini-strip">
                    <div class="catch-mini-left">
                      <img class="ball-icon sm" src="${esc(qc.ballSprite)}" alt="">
                      <span>CR <strong>${qc.catchRate}</strong>${qc.bestPrevo ? ` &bull; <strong style="color:#7ef2be;">Pre-evo: ${esc(qc.bestPrevo.name)} (CR ${qc.bestPrevo.cr})</strong>` : ` (${esc(qc.difficulty.label)}) &bull; ${esc(qc.bestBallName)}`}</span>
                    </div>
                    <button type="button" class="vgc-btn vgc-btn-secondary vgc-btn-sm" data-open-catch="${esc(c.speciesId)}" style="padding:2px 7px;font-size:0.68rem;">Catch Lab</button>
                  </div>
                ` : ''}

                <div class="slot-meta-line">
                  <span class="meta-chip">${esc(c.ability)}</span>
                  <span class="meta-chip">${esc(c.item)}</span>
                  <span class="meta-chip">Tera ${esc(c.teraType)}</span>
                </div>

                <div style="font-size:0.73rem;color:var(--vgc-text-muted);">
                  Tailored Moves: <strong>${(c.moves || []).map(esc).join(' / ')}</strong>
                </div>

                <div class="reason-list">
                  ${pick.activeRoleHits.map((r) => `<span class="reason-chip">✓ ${esc(r.short)} (${esc(r.via)})</span>`).join('')}
                  ${pick.fixesThreats.map((t) => `<span class="reason-chip">Beats ${esc(t)}</span>`).join('')}
                  ${pick.resistsTypes.map((t) => `<span class="reason-chip info">Resists ${esc(t)}</span>`).join('')}
                  ${pick.coversTypes.map((t) => `<span class="reason-chip info">Hits ${esc(t)} SE</span>`).join('')}
                  ${pick.stacksWeak.map((t) => `<span class="reason-chip warn">Stacks ${esc(t)} weak</span>`).join('')}
                </div>

                <button type="button" class="vgc-btn vgc-btn-primary vgc-btn-sm" data-add-asst-slot="${idx}" style="margin-top:auto;justify-content:center;">
                  ${openSlots > 0 ? `+ Add Tailored Set to Slot ${state.myTeam.findIndex((x) => !x) + 1}` : 'Replace Slot 6'}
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

  // Bind Assistant mode switch & filter controls
  panel.querySelectorAll('[data-asst-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.assistant.mode = btn.dataset.asstMode;
      saveState();
      renderAll();
    });
  });

  panel.querySelectorAll('[data-asst-dex]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.assistant.includeFullDex = btn.dataset.asstDex === 'full';
      saveState();
      renderAll();
    });
  });

  panel.querySelector('#asst-restricted')?.addEventListener('change', (e) => {
    state.assistant.allowRestricted = e.target.checked;
    saveState();
    renderAll();
  });

  panel.querySelector('#asst-focus-missing')?.addEventListener('click', () => {
    state.assistant.priorityRoles = null;
    saveState();
    renderAll();
  });

  panel.querySelector('#asst-focus-all')?.addEventListener('click', () => {
    state.assistant.priorityRoles = ROLE_META.map((r) => r.key);
    saveState();
    renderAll();
  });

  panel.querySelectorAll('[data-asst-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.asstRole;
      const cur = new Set(assistant.activePriorityRoles);
      if (cur.has(key)) cur.delete(key);
      else cur.add(key);
      state.assistant.priorityRoles = Array.from(cur);
      saveState();
      renderAll();
    });
  });

  // Bind 1-click Fill Both Open Slots (Duo)
  panel.querySelector('#btn-apply-duo')?.addEventListener('click', () => {
    if (!assistant.bestDuo) return;
    const empties = [];
    state.myTeam.forEach((m, i) => { if (!m) empties.push(i); });
    if (empties.length >= 2) {
      state.myTeam[empties[0]] = { ...JSON.parse(JSON.stringify(assistant.bestDuo.pickA.build)), shiny: state.shinyView };
      state.myTeam[empties[1]] = { ...JSON.parse(JSON.stringify(assistant.bestDuo.pickB.build)), shiny: state.shinyView };
      state.assistant.priorityRoles = null;
      saveState();
      renderAll();
      showToast(`Added ${assistant.bestDuo.pickA.species.name} & ${assistant.bestDuo.pickB.species.name}!`);
    }
  });

  // Bind 1-click Add Tailored Single Pick
  panel.querySelectorAll('[data-add-asst-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pick = assistant.singlePicks[Number(btn.dataset.addAsstSlot)];
      if (!pick) return;
      const emptyIdx = state.myTeam.findIndex((x) => !x);
      const targetIdx = emptyIdx !== -1 ? emptyIdx : 5;
      state.myTeam[targetIdx] = { ...JSON.parse(JSON.stringify(pick.build)), shiny: state.shinyView };
      state.assistant.priorityRoles = null;
      saveState();
      renderAll();
      showToast(`Added ${pick.species.name} (tailored set) to Slot ${targetIdx + 1}`);
    });
  });

  // Bind 1-click jump to Shiny & Catch Lab for any recommended Pokémon
  panel.querySelectorAll('[data-open-catch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.catchLab.speciesId = btn.dataset.openCatch;
      state.activeTab = 'shiny';
      saveState();
      renderAll();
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
// TAB 5: SHINY SHOWCASE & CATCH RATE / BEST POKÉ BALL LAB
// =========================================================================
function renderShinyCatchTab(panel) {
  const lab = state.catchLab || defaultCatchLabState();
  const sp = getSpecies(lab.speciesId) || getSpecies('fluttermane');
  const calc = evaluateCatchBalls(sp, lab);
  const myActive = state.myTeam.filter(Boolean);
  const onTeamIdx = state.myTeam.findIndex((m) => m && m.speciesId === sp.id);

  const normalUrl = getSpriteUrl(sp, false);
  const normalFb = getFallbackSpriteUrl(sp, false);
  const shinyUrl = getSpriteUrl(sp, true);
  const shinyFb = getFallbackSpriteUrl(sp, true);

  const diffClass =
    calc.difficulty.tone === 'danger' ? 'unanswered' :
    calc.difficulty.tone === 'warn' ? 'shaky' : 'covered';

  panel.innerHTML = `
    <!-- Species Picker + Your Team Quick Strip -->
    <div class="panel-card">
      <div class="panel-card-header">
        <div>
          <div class="panel-card-title">✨ Shiny Form Viewer &amp; Best Pok&eacute; Ball Calculator</div>
          <div class="panel-card-sub">Inspect any Pok&eacute;mon&rsquo;s shiny form side-by-side, see its official catch rate, and compute exact Gen 9 catch odds per Pok&eacute; Ball.</div>
        </div>
        <div class="field-group" style="min-width:240px;">
          <input type="text" id="cl-species-search" class="vgc-input" value="${esc(sp.name)}" autocomplete="off" placeholder="Search any of 1,153 Pok&eacute;mon...">
          <div class="ac-dropdown" id="cl-ac-species" style="display:none;"></div>
        </div>
      </div>

      ${myActive.length ? `
        <div>
          <div class="field-label" style="margin-bottom:6px;">Quick-Inspect Your Team</div>
          <div class="team-quick-pick">
            ${myActive.map((m) => `
              <button type="button" class="quick-mon-chip ${m.speciesId === sp.id ? 'active' : ''}" data-cl-pick="${esc(m.speciesId)}">
                ${renderSprite(m.speciesId, m.name, true, true)}
                <span>${esc(m.name)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${calc.evoChain.stages.length > 1 ? `
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--vgc-border);">
          <div class="field-label" style="margin-bottom:8px;">Evolution Line Catch Rates (Click Any Stage to Calculate)</div>
          <div class="evo-chain-strip">
            ${calc.evoChain.stages.map((st, sIdx) => `
              ${sIdx > 0 ? `<span class="evo-arrow">&rarr;</span>` : ''}
              <button type="button" class="evo-stage-btn ${st.isCurrent ? 'current' : ''} ${calc.evoChain.easiestStage?.id === st.id && calc.evoChain.hasEasierPrevo ? 'easiest' : ''}" data-cl-pick="${esc(st.id)}">
                ${renderSprite(st.id, st.name, true, true)}
                <div style="text-align:left;">
                  <div style="font-weight:700;">${esc(st.name)} ${st.isCurrent ? '<span style="color:#ffd166;font-size:0.66rem;">(Viewing)</span>' : ''}</div>
                  <div style="font-size:0.7rem;color:var(--vgc-text-muted);">
                    CR <strong style="color:${st.cr >= 120 ? '#7ef2be' : '#ffe294'};">${st.cr}</strong> (${esc(st.difficulty.label)})
                    ${calc.evoChain.easiestStage?.id === st.id && calc.evoChain.hasEasierPrevo ? ' <span style="color:#7ef2be;font-weight:700;">★ Easiest</span>' : ''}
                  </div>
                </div>
              </button>
            `).join('')}
          </div>

          ${calc.evoChain.hasEasierPrevo ? `
            <div class="evo-tip-banner">
              <span>
                💡 <strong>Easier Pre-Evolution Tip:</strong> <strong>${esc(sp.name)}</strong> has CR ${calc.catchRate}, but its earlier form
                <strong>${esc(calc.evoChain.easiestStage.name)}</strong> has <strong>CR ${calc.evoChain.easiestStage.cr}</strong>
                (${(calc.evoChain.easiestStage.cr / Math.max(1, calc.catchRate)).toFixed(1)}&times; higher base catch rate)!
              </span>
              <button type="button" class="vgc-btn vgc-btn-primary vgc-btn-sm" data-cl-pick="${esc(calc.evoChain.easiestStage.id)}">
                Switch to ${esc(calc.evoChain.easiestStage.name)} &rarr;
              </button>
            </div>
          ` : ''}
        </div>
      ` : ''}

      ${calc.scriptedNote ? `
        <div class="warning-pill" style="margin-top:12px;">
          <strong>Special Encounter Note:</strong> ${esc(calc.scriptedNote)}
        </div>
      ` : ''}
    </div>

    <!-- Side-by-Side Normal vs Shiny Showcase + Core Catch Stats -->
    <div class="shiny-showcase-grid">
      <div class="shiny-form-card">
        <span class="field-label">Standard Form</span>
        <img class="shiny-big-sprite" src="${esc(normalUrl)}" alt="${esc(sp.name)}"
          onerror="if(!this.dataset.fb&&'${esc(normalFb)}'){this.dataset.fb='1';this.src='${esc(normalFb)}';}">
        <div style="font-weight:700;font-size:1rem;">${esc(sp.name)}</div>
        <div class="type-row" style="justify-content:center;">${sp.types.map(renderTypePill).join('')}</div>
      </div>

      <div class="shiny-form-card is-shiny">
        <span class="field-label" style="color:#ffd166;">✨ Shiny Form</span>
        <img class="shiny-big-sprite" src="${esc(shinyUrl)}" alt="Shiny ${esc(sp.name)}"
          onerror="if(!this.dataset.fb&&'${esc(shinyFb)}'){this.dataset.fb='1';this.src='${esc(shinyFb)}';}">
        <div style="font-weight:700;font-size:1rem;color:#ffe8a8;">✨ Shiny ${esc(sp.name)}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
          ${onTeamIdx !== -1 ? `
            <button type="button" id="cl-toggle-team-shiny" class="vgc-btn vgc-btn-shiny vgc-btn-sm ${state.myTeam[onTeamIdx]?.shiny ? 'active' : ''}">
              ${state.myTeam[onTeamIdx]?.shiny ? '✨ Shiny Active on Slot ' + (onTeamIdx + 1) : '✨ Set Slot ' + (onTeamIdx + 1) + ' Shiny'}
            </button>
          ` : `
            <button type="button" id="cl-add-shiny-team" class="vgc-btn vgc-btn-primary vgc-btn-sm">
              + Add Shiny to Team
            </button>
          `}
        </div>
      </div>

      <div class="shiny-form-card" style="align-items:stretch;text-align:left;justify-content:space-between;">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span class="field-label">Official Catch Profile</span>
            <span class="status-badge ${diffClass}">${esc(calc.difficulty.label)}</span>
          </div>
          <div style="font-family:var(--vgc-font-display);font-size:1.75rem;font-weight:800;color:#ffe294;line-height:1.1;">
            CR ${calc.catchRate} <span style="font-size:0.78rem;color:var(--vgc-text-muted);font-family:var(--vgc-font-sans);font-weight:500;">/ 255</span>
          </div>
          <div style="margin-top:10px;display:flex;flex-direction:column;gap:5px;font-size:0.78rem;color:var(--vgc-text-muted);">
            <div>Base Speed: <strong style="color:var(--vgc-text);">${calc.baseSpeed}</strong> ${calc.baseSpeed >= 100 ? '<span style="color:#7ef2be;">(Fast Ball 4x!)</span>' : ''}</div>
            <div>Weight: <strong style="color:var(--vgc-text);">${calc.weightKg} kg</strong> ${calc.weightKg >= 200 ? '<span style="color:#7ef2be;">(Heavy Ball bonus!)</span>' : ''}</div>
            <div>Types: <strong style="color:var(--vgc-text);">${sp.types.join(' / ')}</strong> ${(sp.types.includes('Water') || sp.types.includes('Bug')) ? '<span style="color:#7ef2be;">(Net Ball 3.5x!)</span>' : ''}</div>
          </div>
        </div>

        <div style="padding:10px;border-radius:10px;background:rgba(61,220,151,0.1);border:1px solid rgba(61,220,151,0.3);margin-top:8px;">
          <div style="font-size:0.68rem;text-transform:uppercase;letter-spacing:0.7px;color:#7ef2be;font-weight:700;">Best Ball Right Now</div>
          <div style="display:flex;align-items:center;gap:8px;margin-top:4px;">
            <img class="ball-icon" src="${esc(calc.bestOverall.sprite)}" alt="">
            <div>
              <strong style="font-size:0.88rem;">${esc(calc.bestOverall.name)}</strong>
              <div style="font-size:0.74rem;color:#c9f6e2;"><strong>${calc.bestOverall.pct}%</strong> / throw &bull; ~${calc.bestOverall.avgThrows} avg</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Encounter Conditions Controls -->
    <div class="panel-card">
      <div class="panel-card-header">
        <div>
          <div class="panel-card-title">Encounter Conditions (Official Gen 9 Formula)</div>
          <div class="panel-card-sub">Quick Ball (5&times;) is strictly Turn 1 at Full HP &amp; No Status. Pick a realistic scenario preset or adjust HP, status, turn, and environment below.</div>
        </div>
      </div>

      <div class="preset-pills">
        ${CATCH_SCENARIO_PRESETS.map((p, i) => `<button type="button" class="preset-pill" data-cl-preset="${i}">${esc(p.label)}</button>`).join('')}
      </div>

      <div class="catch-cond-grid">
        <div class="field-group">
          <label class="field-label">Target Remaining HP</label>
          <select id="cl-hp" class="vgc-select">
            <option value="1hp" ${lab.hpMode === '1hp' ? 'selected' : ''}>1 HP (False Swipe)</option>
            <option value="20" ${lab.hpMode === '20' ? 'selected' : ''}>20% (Red HP)</option>
            <option value="50" ${lab.hpMode === '50' ? 'selected' : ''}>50% (Yellow HP)</option>
            <option value="100" ${lab.hpMode === '100' ? 'selected' : ''}>100% (Full HP — Turn 1)</option>
          </select>
        </div>

        <div class="field-group">
          <label class="field-label">Status Condition</label>
          <select id="cl-status" class="vgc-select">
            <option value="sleep" ${lab.status === 'sleep' ? 'selected' : ''}>Sleep / Freeze (2.5x)</option>
            <option value="para" ${lab.status === 'para' ? 'selected' : ''}>Paralyze / Burn / Poison (1.5x)</option>
            <option value="none" ${lab.status === 'none' ? 'selected' : ''}>None (1.0x)</option>
          </select>
        </div>

        <div class="field-group">
          <label class="field-label">Battle Turn # (Quick / Timer)</label>
          <input type="number" id="cl-turn" class="vgc-input" min="1" max="30" value="${esc(lab.turn)}">
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <div class="field-group">
            <label class="field-label">Foe Lv</label>
            <input type="number" id="cl-target-lv" class="vgc-input" min="1" max="100" value="${esc(lab.targetLevel)}">
          </div>
          <div class="field-group">
            <label class="field-label">Your Lv</label>
            <input type="number" id="cl-your-lv" class="vgc-input" min="1" max="100" value="${esc(lab.yourLevel)}">
          </div>
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:14px;margin-top:12px;font-size:0.8rem;">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="cl-night" ${lab.isNightOrCave ? 'checked' : ''}>
          <span>Night / Cave (Dusk Ball 3x)</span>
        </label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="cl-water" ${lab.isInWater ? 'checked' : ''}>
          <span>In Water / Surfing (Dive Ball 3.5x)</span>
        </label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="cl-caught" ${lab.alreadyCaught ? 'checked' : ''}>
          <span>Already Registered in Pok&eacute;dex (Repeat Ball 3.5x)</span>
        </label>
      </div>
    </div>

    <!-- Top 3 Summary Boxes (Best Overall / Best Shop / Shiny Collector Luxury) -->
    <div class="bring-plan-grid">
      <div class="bring-box">
        <h4>#1 Best Odds Overall</h4>
        <div style="display:flex;align-items:center;gap:10px;">
          <img class="ball-icon" src="${esc(calc.bestOverall.sprite)}" alt="">
          <div>
            <strong>${esc(calc.bestOverall.name)}</strong> (${calc.bestOverall.pct}% / throw)
            <div style="font-size:0.72rem;color:var(--vgc-text-muted);">Avg ${calc.bestOverall.avgThrows} throws &bull; 90% in ${calc.bestOverall.throws90}</div>
          </div>
        </div>
      </div>
      <div class="bring-box">
        <h4>Best Shop / Practical Ball</h4>
        <div style="display:flex;align-items:center;gap:10px;">
          <img class="ball-icon" src="${esc(calc.bestPractical.sprite)}" alt="">
          <div>
            <strong>${esc(calc.bestPractical.name)}</strong> (${calc.bestPractical.pct}% / throw)
            <div style="font-size:0.72rem;color:var(--vgc-text-muted);">Avg ${calc.bestPractical.avgThrows} throws &bull; 90% in ${calc.bestPractical.throws90}</div>
          </div>
        </div>
      </div>
      <div class="bring-box">
        <h4>✨ Shiny Hunter (Luxury / Premier)</h4>
        <div style="display:flex;align-items:center;gap:10px;">
          <img class="ball-icon" src="${esc(calc.luxuryBall.sprite)}" alt="">
          <div>
            <strong>Luxury / Premier Ball</strong> (${calc.luxuryBall.pct}% / throw)
            <div style="font-size:0.72rem;color:var(--vgc-text-muted);">Pack ~${calc.luxuryBall.throws90} balls for 90% odds</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Full Ranked Poké Ball Odds Table -->
    <div class="panel-card">
      <div class="panel-card-header">
        <div>
          <div class="panel-card-title">All Pok&eacute; Balls Ranked by Catch Probability</div>
          <div class="panel-card-sub">Includes standard shop balls, Apriballs (Dream, Fast, Heavy, Level, Moon), and shiny-hunting collector balls (Luxury, Premier, Beast).</div>
        </div>
      </div>

      <div class="table-scroll">
        <table class="cov-table">
          <thead>
            <tr>
              <th>Pok&eacute; Ball</th>
              <th>Type</th>
              <th>Bonus</th>
              <th style="text-align:left;">Catch % / Throw</th>
              <th>Avg Throws</th>
              <th>90% Odds</th>
              <th style="text-align:left;">Condition Note</th>
            </tr>
          </thead>
          <tbody>
            ${calc.balls.map((b, i) => `
              <tr style="${i === 0 ? 'background:rgba(61,220,151,0.09);' : ''}">
                <td>
                  <div style="display:flex;align-items:center;gap:8px;font-weight:700;">
                    <img class="ball-icon" src="${esc(b.sprite)}" alt="${esc(b.name)}">
                    <span>${esc(b.name)}</span>
                  </div>
                </td>
                <td><span class="meta-chip" style="font-size:0.66rem;text-transform:uppercase;">${esc(b.category)}</span></td>
                <td style="font-weight:700;color:${b.active ? '#7ef2be' : 'var(--vgc-text-muted)'};">${b.heavyAdditive ? (b.heavyAdditive > 0 ? `+${b.heavyAdditive} CR` : `${b.heavyAdditive} CR`) : `${b.mult}x`}</td>
                <td style="text-align:left;white-space:nowrap;" title="Modified catch value a = ${b.aValue} / 255 (guaranteed when a >= 255)">
                  <span class="catch-bar-track"><span class="catch-bar-fill" style="width:${Math.min(100, b.pct)}%"></span></span>
                  <strong style="color:${b.pct >= 75 ? '#7ef2be' : b.pct >= 30 ? '#ffe294' : '#ff99ab'};">${b.pct}%</strong>
                  ${b.guaranteed ? `<span style="font-size:0.65rem;color:#7ef2be;margin-left:4px;">(a&ge;255)</span>` : ''}
                </td>
                <td>${b.avgThrows}</td>
                <td>${b.throws90}</td>
                <td style="text-align:left;color:var(--vgc-text-muted);font-size:0.74rem;">${esc(b.note)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  // Bind Species Search autocomplete
  const spInp = panel.querySelector('#cl-species-search');
  const spDrop = panel.querySelector('#cl-ac-species');
  const showSp = () => {
    const matches = searchSpecies(spInp.value, 14);
    spDrop.innerHTML = matches.map((s) => `
      <div class="ac-item" data-cl-sp="${esc(s.id)}">
        <span style="display:flex;align-items:center;gap:7px;">
          ${renderSprite(s.id, s.name, true, true)}
          <strong>${esc(s.name)}</strong>
        </span>
        <span class="ac-item-sub">CR ${s.cr ?? 45}</span>
      </div>
    `).join('');
    spDrop.style.display = matches.length ? 'block' : 'none';
    spDrop.querySelectorAll('.ac-item').forEach((el) => {
      el.addEventListener('mousedown', (ev) => {
        ev.preventDefault();
        state.catchLab.speciesId = el.dataset.clSp;
        saveState();
        renderAll();
      });
    });
  };
  spInp?.addEventListener('focus', showSp);
  spInp?.addEventListener('input', showSp);
  spInp?.addEventListener('blur', () => setTimeout(() => { if (spDrop) spDrop.style.display = 'none'; }, 140));

  // Team quick-pick chips & Evolution chain stage buttons
  panel.querySelectorAll('[data-cl-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.catchLab.speciesId = btn.dataset.clPick;
      saveState();
      renderAll();
    });
  });

  // Scenario presets
  panel.querySelectorAll('[data-cl-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = CATCH_SCENARIO_PRESETS[Number(btn.dataset.clPreset)];
      if (!p) return;
      state.catchLab.hpMode = p.hpMode;
      state.catchLab.status = p.status;
      state.catchLab.turn = p.turn;
      saveState();
      renderActiveTab();
      showToast(`Scenario: ${p.label}`);
    });
  });

  // Toggle Shiny on Team or Add Shiny to Open Slot
  panel.querySelector('#cl-toggle-team-shiny')?.addEventListener('click', () => {
    if (onTeamIdx !== -1 && state.myTeam[onTeamIdx]) {
      state.myTeam[onTeamIdx].shiny = !state.myTeam[onTeamIdx].shiny;
      saveState();
      renderAll();
      showToast(`${state.myTeam[onTeamIdx].name} shiny ${state.myTeam[onTeamIdx].shiny ? 'enabled' : 'disabled'}`);
    }
  });

  panel.querySelector('#cl-add-shiny-team')?.addEventListener('click', () => {
    const emptyIdx = state.myTeam.findIndex((x) => !x);
    const targetIdx = emptyIdx !== -1 ? emptyIdx : 5;
    const build = createBuildFromSpecies(sp, { shiny: true });
    if (build) {
      state.myTeam[targetIdx] = build;
      saveState();
      renderAll();
      showToast(`Added ✨ Shiny ${sp.name} to Slot ${targetIdx + 1}`);
    }
  });

  // Condition controls
  panel.querySelector('#cl-hp')?.addEventListener('change', (e) => {
    state.catchLab.hpMode = e.target.value;
    saveState();
    renderActiveTab();
  });
  panel.querySelector('#cl-status')?.addEventListener('change', (e) => {
    state.catchLab.status = e.target.value;
    saveState();
    renderActiveTab();
  });
  panel.querySelector('#cl-turn')?.addEventListener('change', (e) => {
    state.catchLab.turn = Math.max(1, Math.min(30, parseInt(e.target.value, 10) || 1));
    saveState();
    renderActiveTab();
  });
  panel.querySelector('#cl-target-lv')?.addEventListener('change', (e) => {
    state.catchLab.targetLevel = Math.max(1, Math.min(100, parseInt(e.target.value, 10) || 50));
    saveState();
    renderActiveTab();
  });
  panel.querySelector('#cl-your-lv')?.addEventListener('change', (e) => {
    state.catchLab.yourLevel = Math.max(1, Math.min(100, parseInt(e.target.value, 10) || 100));
    saveState();
    renderActiveTab();
  });
  panel.querySelector('#cl-night')?.addEventListener('change', (e) => {
    state.catchLab.isNightOrCave = e.target.checked;
    saveState();
    renderActiveTab();
  });
  panel.querySelector('#cl-water')?.addEventListener('change', (e) => {
    state.catchLab.isInWater = e.target.checked;
    saveState();
    renderActiveTab();
  });
  panel.querySelector('#cl-caught')?.addEventListener('change', (e) => {
    state.catchLab.alreadyCaught = e.target.checked;
    saveState();
    renderActiveTab();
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
  const assistant = runDraftAssistant(state.myTeam, {
    oppTeam: state.oppTeam,
    priorityRoles: state.assistant.priorityRoles,
    includeFullDex: state.assistant.includeFullDex,
    allowRestricted: state.assistant.allowRestricted,
    doubles: state.doubles,
  });

  // Update tab badges
  const casualBadge = document.getElementById('tab-badge-casual');
  if (casualBadge) {
    casualBadge.textContent = state.casual?.mode === 'double' ? '2v2' : '1v1';
    casualBadge.className = 'tab-badge';
  }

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
  recBadge.textContent = assistant.openSlots > 0
    ? `${assistant.openSlots} open`
    : assistant.singlePicks.length ? `${assistant.singlePicks.length} picks` : '';
  recBadge.className = `tab-badge ${assistant.openSlots > 0 ? 'good' : ''}`;

  const shinyBadge = document.getElementById('tab-badge-shiny');
  if (shinyBadge) {
    const curSp = getSpecies(state.catchLab?.speciesId);
    shinyBadge.textContent = curSp ? `CR ${curSp.cr ?? 45}` : '';
    shinyBadge.className = 'tab-badge';
  }

  if (state.activeTab === 'casual') renderCasualTab(panel);
  else if (state.activeTab === 'coverage') renderCoverageTab(panel, coverage);
  else if (state.activeTab === 'matchup') renderMatchupTab(panel);
  else if (state.activeTab === 'meta') renderMetaTab(panel, metaBench);
  else if (state.activeTab === 'recommend') renderRecommendTab(panel, recs, assistant);
  else if (state.activeTab === 'shiny') renderShinyCatchTab(panel);
}

function renderAll() {
  const myCount = state.myTeam.filter(Boolean).length;
  document.getElementById('my-team-count').textContent = `${myCount} / 6 Slots`;
  renderRosterGrid(document.getElementById('my-team-slots'), state.myTeam, 'my');

  // Sync Shiny View button
  const shinyBtn = document.getElementById('btn-shiny-toggle');
  if (shinyBtn) {
    shinyBtn.classList.toggle('active', Boolean(state.shinyView));
    shinyBtn.textContent = state.shinyView ? '✨ Shiny View: ON' : '✨ Shiny View';
  }

  // Sync active tab UI
  document.querySelectorAll('.vgc-tab').forEach((btn) => {
    const active = btn.dataset.tab === state.activeTab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  // Sync global format buttons
  document.querySelectorAll('.fmt-btn[data-format]').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.format === 'doubles') === state.doubles);
  });

  renderActiveTab();
}

// Global event listeners
document.getElementById('btn-shiny-toggle')?.addEventListener('click', () => {
  state.shinyView = !state.shinyView;
  saveState();
  renderAll();
  showToast(state.shinyView ? '✨ Shiny View enabled for Your Team' : 'Switched back to Standard View');
});

document.querySelectorAll('.vgc-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.activeTab = btn.dataset.tab;
    saveState();
    renderAll();
  });
});

document.querySelectorAll('.fmt-btn[data-format]').forEach((btn) => {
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

function applySharedPayload(decoded, sourceLabel = 'share link') {
  if (!decoded || !Array.isArray(decoded.myTeam)) return;
  state.myTeam = padToSix(decoded.myTeam);
  if (Array.isArray(decoded.oppTeam)) {
    state.oppTeam = padToSix(decoded.oppTeam);
  }
  if (decoded.doubles !== undefined) state.doubles = Boolean(decoded.doubles);
  if (decoded.shinyView !== undefined) state.shinyView = Boolean(decoded.shinyView);
  saveState();
  renderAll();
  const cnt = state.myTeam.filter(Boolean).length;
  showToast(`Loaded ${cnt} Pok\u00e9mon from ${sourceLabel}!`);
}

document.getElementById('btn-share-qr')?.addEventListener('click', () => {
  openShareQrModal(modalRoot, {
    myTeam: state.myTeam,
    oppTeam: state.oppTeam,
    doubles: state.doubles,
    shinyView: state.shinyView,
    onLoadDecoded: (decoded) => applySharedPayload(decoded, 'shared link'),
  });
});

document.getElementById('btn-cloud-sync')?.addEventListener('click', () => {
  openCloudSyncModal(modalRoot, {
    myTeam: state.myTeam,
    oppTeam: state.oppTeam,
    doubles: state.doubles,
    shinyView: state.shinyView,
    onToast: (msg) => showToast(msg),
    onLoadCloudSlot: (slot) => {
      state.myTeam = padToSix(slot.myTeam || []);
      if (Array.isArray(slot.oppTeam) && slot.oppTeam.some(Boolean)) {
        state.oppTeam = padToSix(slot.oppTeam);
      }
      if (slot.doubles !== undefined) state.doubles = Boolean(slot.doubles);
      if (slot.shinyView !== undefined) state.shinyView = Boolean(slot.shinyView);
      saveState();
      renderAll();
      showToast(`☁️ Loaded "${slot.name}" from cloud!`);
    },
  });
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

async function tryLoadFromUrlHash() {
  const raw = window.location.hash || window.location.search;
  if (!raw || !raw.includes('team=')) return;
  try {
    const decoded = await decodeShareToken(raw);
    if (decoded) {
      applySharedPayload(decoded, 'QR / share link');
      // Clean hash so refreshes preserve local edits
      if (window.history?.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    }
  } catch {
    showToast('Could not decode shared team link.');
  }
}

window.addEventListener('hashchange', tryLoadFromUrlHash);

// Initial Boot
renderAll();
tryLoadFromUrlHash();
