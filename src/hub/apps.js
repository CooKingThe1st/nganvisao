/**
 * Central registry for all apps inside Entry Nexus.
 * To add a new site to the hub:
 *   1. Add an entry here.
 *   2. Create its HTML entry (e.g., <slug>/index.html) and register it in vite.config.js.
 */
export const HUB_NAME = 'Entry Nexus';

export const HUB_APPS = [
  {
    id: 'stars',
    name: 'Live Star Map',
    shortName: 'Star Map',
    tagline: 'Interactive 3D Stellarium & Adopted Stars',
    href: '/',
    matchPaths: ['/', '/index.html'],
    accent: '#4af3ff',
    accentGlow: 'rgba(74, 243, 255, 0.28)',
    status: 'live',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 2.5l2.2 6.1 6.3 2.2-6.3 2.2-2.2 6.5-2.2-6.5-6.3-2.2 6.3-2.2L12 2.5z"/>
      <circle cx="19" cy="5" r="1.2" fill="currentColor" stroke="none"/>
      <circle cx="5" cy="19" r="1" fill="currentColor" stroke="none"/>
    </svg>`,
  },
  {
    id: 'pokemon',
    name: 'VGC Team Lab',
    shortName: 'Pokémon VGC',
    tagline: 'Competitive Draft, Coverage & Matchup Analyzer',
    href: '/pokemon/',
    matchPaths: ['/pokemon', '/pokemon/', '/pokemon/index.html'],
    accent: '#ff5e5b',
    accentGlow: 'rgba(255, 94, 91, 0.28)',
    status: 'live',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9"/>
      <path d="M3 12h6m6 0h6"/>
      <circle cx="12" cy="12" r="3"/>
    </svg>`,
  },
];
