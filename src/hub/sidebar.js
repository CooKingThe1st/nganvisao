import { HUB_APPS, HUB_NAME } from './apps.js';
import './sidebar.css';

const STORAGE_KEY = 'entry_nexus_sidebar_expanded';

function normalizePath(pathname) {
  if (!pathname || pathname === '/index.html') return '/';
  return pathname.endsWith('/') && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
}

function resolveActiveAppId(explicitId) {
  if (explicitId) return explicitId;
  const current = normalizePath(window.location.pathname);
  const match = HUB_APPS.find((app) =>
    app.matchPaths.some((p) => normalizePath(p) === current)
  );
  return match ? match.id : HUB_APPS[0].id;
}

/**
 * Mounts the shared Entry Nexus collapsible left icon rail onto the current page.
 * @param {{ activeAppId?: string }} options
 */
export function initHubSidebar(options = {}) {
  if (document.getElementById('nexus-sidebar')) return;

  const activeId = resolveActiveAppId(options.activeAppId);
  const savedExpanded = localStorage.getItem(STORAGE_KEY) === 'true';

  // Mobile floating toggle button
  const mobileBtn = document.createElement('button');
  mobileBtn.id = 'nexus-mobile-toggle';
  mobileBtn.type = 'button';
  mobileBtn.setAttribute('aria-label', `Open ${HUB_NAME} navigation`);
  mobileBtn.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <path d="M4 7h16M4 12h16M4 17h16"/>
    </svg>
  `;

  // Mobile backdrop
  const backdrop = document.createElement('div');
  backdrop.id = 'nexus-backdrop';

  // Floating tooltip (shown only while rail is collapsed on desktop)
  const tooltip = document.createElement('div');
  tooltip.className = 'nexus-tooltip';
  tooltip.setAttribute('role', 'tooltip');

  // Main sidebar rail
  const aside = document.createElement('aside');
  aside.id = 'nexus-sidebar';
  aside.setAttribute('aria-label', `${HUB_NAME} Apps`);
  if (savedExpanded) {
    aside.classList.add('nexus-expanded');
    document.body.classList.add('nexus-rail-expanded');
  }

  const navItemsHtml = HUB_APPS.map((app) => {
    const isActive = app.id === activeId;
    const badgeHtml =
      app.status === 'wip' ? `<span class="nexus-badge">Lab</span>` : '';
    return `
      <a
        href="${app.href}"
        class="nexus-nav-item ${isActive ? 'active' : ''}"
        data-app-id="${app.id}"
        data-tooltip-title="${app.name}"
        data-tooltip-sub="${app.tagline}"
        style="--item-accent: ${app.accent};"
        ${isActive ? 'aria-current="page"' : ''}
      >
        <span class="nexus-nav-icon">${app.icon}</span>
        <span class="nexus-nav-meta">
          <span class="nexus-nav-name-row">
            <span class="nexus-nav-name">${app.name}</span>
            ${badgeHtml}
          </span>
          <span class="nexus-nav-tagline">${app.tagline}</span>
        </span>
      </a>
    `;
  }).join('');

  aside.innerHTML = `
    <a class="nexus-brand" href="/" title="${HUB_NAME}">
      <span class="nexus-logo-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2"/>
          <polyline points="3.3 7 12 12 20.7 7"/>
          <line x1="12" y1="22" x2="12" y2="12"/>
        </svg>
      </span>
      <span class="nexus-brand-text">
        <span class="nexus-brand-title">${HUB_NAME}</span>
        <span class="nexus-brand-sub">Entertainment Hub</span>
      </span>
    </a>

    <div class="nexus-section-label">Sites</div>

    <nav class="nexus-nav">
      ${navItemsHtml}
    </nav>

    <div class="nexus-footer">
      <button type="button" class="nexus-expand-btn" id="nexus-expand-btn" aria-label="Toggle hub sidebar width" aria-expanded="${savedExpanded}">
        <span class="nexus-expand-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="9 18 15 12 9 6"/>
          </svg>
        </span>
        <span class="nexus-expand-label">Collapse</span>
      </button>
    </div>
  `;

  document.body.prepend(backdrop);
  document.body.prepend(aside);
  document.body.prepend(mobileBtn);
  document.body.appendChild(tooltip);
  document.body.classList.add('has-nexus-rail');

  // Expand / collapse desktop rail
  const expandBtn = aside.querySelector('#nexus-expand-btn');
  const setExpanded = (expanded) => {
    aside.classList.toggle('nexus-expanded', expanded);
    document.body.classList.toggle('nexus-rail-expanded', expanded);
    expandBtn.setAttribute('aria-expanded', String(expanded));
    localStorage.setItem(STORAGE_KEY, String(expanded));
    if (expanded) tooltip.classList.remove('visible');
  };

  expandBtn.addEventListener('click', () => {
    setExpanded(!aside.classList.contains('nexus-expanded'));
  });

  // Mobile drawer open/close
  const setMobileOpen = (open) => {
    aside.classList.toggle('nexus-mobile-open', open);
    backdrop.classList.toggle('visible', open);
    mobileBtn.setAttribute('aria-expanded', String(open));
  };

  mobileBtn.addEventListener('click', () => {
    setMobileOpen(!aside.classList.contains('nexus-mobile-open'));
  });

  backdrop.addEventListener('click', () => setMobileOpen(false));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && aside.classList.contains('nexus-mobile-open')) {
      setMobileOpen(false);
    }
  });

  // Hover tooltips for collapsed rail items
  aside.querySelectorAll('.nexus-nav-item').forEach((item) => {
    item.addEventListener('mouseenter', () => {
      if (aside.classList.contains('nexus-expanded') || window.innerWidth <= 768) return;
      const rect = item.getBoundingClientRect();
      const title = item.getAttribute('data-tooltip-title') || '';
      const sub = item.getAttribute('data-tooltip-sub') || '';
      tooltip.innerHTML = `${title}<span class="nexus-tooltip-sub">${sub}</span>`;
      tooltip.style.top = `${rect.top + rect.height / 2}px`;
      tooltip.style.transform = 'translateY(-50%)';
      tooltip.classList.add('visible');
    });

    item.addEventListener('mouseleave', () => {
      tooltip.classList.remove('visible');
    });
  });
}
