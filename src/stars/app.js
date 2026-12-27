import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import starData from './stars.json';
import brightStarsCatalog from './bright_stars.json';
import constellationLinesData from './constellations.lines.json';
import { initHubSidebar } from '../hub/sidebar.js';

initHubSidebar({ activeAppId: 'stars' });

// Constellation Abbreviation to Full Name Mapping
const CONSTELLATIONS_FULL = {
    "And": "Andromeda", "Ant": "Antlia", "Aps": "Apus", "Aqr": "Aquarius", "Aql": "Aquila", "Ara": "Ara", "Ari": "Aries", "Aur": "Auriga",
    "Boo": "Bootes", "Cae": "Caelum", "Cam": "Camelopardalis", "Cnc": "Cancer", "CVn": "Canes Venatici", "CMa": "Canis Major", "CMi": "Canis Minor", "Cap": "Capricornus",
    "Car": "Carina", "Cas": "Cassiopeia", "Cen": "Centaurus", "Cep": "Cepheus", "Cet": "Cetus", "Cha": "Chamaeleon", "Cir": "Circinus", "Col": "Columba",
    "Com": "Coma Berenices", "CrA": "Corona Australis", "CrB": "Corona Borealis", "Crv": "Corvus", "Crt": "Crater", "Cru": "Crux", "Cyg": "Cygnus", "Del": "Delphinus",
    "Dor": "Dorado", "Dra": "Draco", "Equ": "Equuleus", "Eri": "Eridanus", "For": "Fornax", "Gem": "Gemini", "Gru": "Grus", "Her": "Hercules",
    "Hor": "Horologium", "Hya": "Hydra", "Hyi": "Hydrus", "Ind": "Indus", "Lac": "Lacerta", "Leo": "Leo", "LMi": "Leo Minor", "Lep": "Lepus",
    "Lib": "Libra", "Lup": "Lupus", "Lyn": "Lynx", "Lyr": "Lyra", "Men": "Mensa", "Mic": "Microscopium", "Mon": "Monoceros", "Mus": "Musca",
    "Nor": "Norma", "Oct": "Octans", "Oph": "Ophiuchus", "Ori": "Orion", "Pav": "Pavo", "Peg": "Pegasus", "Per": "Perseus", "Phe": "Phoenix",
    "Pic": "Pictor", "Psc": "Pisces", "PsA": "Piscis Austrinus", "Pup": "Puppis", "Pyx": "Pyxis", "Ret": "Reticulum", "Sge": "Sagitta", "Sgr": "Sagittarius",
    "Sco": "Scorpius", "Scl": "Sculptor", "Sct": "Scutum", "Ser": "Serpens", "Sex": "Sextans", "Tau": "Taurus", "Tel": "Telescopium", "Tri": "Triangulum",
    "TrA": "Triangulum Australe", "Tuc": "Tucana", "UMa": "Ursa Major", "UMi": "Ursa Minor", "Vel": "Vela", "Vir": "Virgo", "Vol": "Volans", "Vul": "Vulpecula"
};

// Global state
let scene, camera, renderer, controls;
let starSprites = [];
const tempV = new THREE.Vector3();
let selectedStar = null;
let hoveredStar = null;
let celestialSphereGroup; // Holds stars, lines, grids (rotates over time)
let equatorialGridGroup;
let constellationLinesGroup;
let constellationArtGroup; // Thicker glowing neon outlines
let isAtmosphereOn = true;
let isGridOn = false;
let isConstLinesOn = true;
let isConstLabelsOn = true;
let isConstArtOn = false;
let isDsosOn = true;
let isNightMode = false;
let isTimePaused = false;
let timeMultiplier = 1; // Speed factor for sky rotation
let skyRotationAngle = 0;
let lastTime = 0;
let frameCount = 0;
let activeStars = [];
let starTextureGlobal;
let milkyWayMesh;
let atmosphereMesh;
let targetFov = 60; // Smooth telescope target Field of View
let planetsGroup;
let dsosGroup;

// Visibility toggles in sidebar
let isShowAdoptedStars = true;
let isShowSolarSystem = true;
let isShowDsos = true;
let isShowConstellations = true;


// Camera Fly-To state
let isFlying = false;
let flyTargetCameraPos = new THREE.Vector3();
let flyDuration = 1500; // ms
let flyStartTime = 0;
let flyStartCameraPos = new THREE.Vector3();
let flyTargetStar = null;
let flyTargetConstellation = null;

// Dom elements
const container = document.getElementById('canvas-container');
const labelsContainer = document.getElementById('labels-container');
const targetRing = document.getElementById('target-ring');
const infoCard = document.getElementById('info-card');
const searchInput = document.getElementById('search-input');
const loader = document.getElementById('loader');

const CELESTIAL_RADIUS = 200;

const GIANT_STARS_INFO = {
    // Class I: Supergiants
    "betelgeuse": { classType: "Red Supergiant", desc: "Marks the bright orange shoulder of Orion; destined to go supernova soon." },
    "rigel": { classType: "Blue-White Supergiant", desc: "The brilliant blue foot of Orion, blazing with the power of over 100,000 Suns." },
    "deneb": { classType: "Blue-White Supergiant", desc: "The tail star of Cygnus the Swan and a main anchor of the Summer Triangle." },
    "antares": { classType: "Red Supergiant", desc: "The fiery red \"heart\" of the Scorpius constellation." },
    "polaris": { classType: "Yellow Supergiant", desc: "Our current North Star, used for centuries in celestial navigation." },
    "vy canis majoris": { classType: "Red Supergiant", desc: "An extreme supergiant and one of the largest known stars by radius." },
    "alnilam": { classType: "Blue Supergiant", desc: "The bright central star making up the iconic row of Orion's Belt." },
    "mirfak": { classType: "Yellow-White Supergiant", desc: "The brightest star in the constellation Perseus." },

    // Class II: Bright Giants
    "canopus": { classType: "White Bright Giant", desc: "The second-brightest star in the night sky, commonly used by spacecraft for navigation." },
    "mintaka": { classType: "Blue Bright Giant", desc: "The rightmost star of Orion's Belt." },
    "sargas": { classType: "Yellow Bright Giant", desc: "A prominent bright star marking the curving tail section of Scorpius." },
    "adhara": { classType: "Blue Bright Giant", desc: "The second-brightest star in Canis Major and a powerful source of ultraviolet light." },
    "tarazed": { classType: "Orange Bright Giant", desc: "Located right next to Altair in the constellation Aquila." },
    "aludra": { classType: "Blue Bright Giant", desc: "Positioned at the very tip of the tail of Canis Major." },

    // Class III: Normal Giants
    "arcturus": { classType: "Red Giant", desc: "A bright orange star in Boötes and the brightest star in the northern celestial hemisphere." },
    "aldebaran": { classType: "Red Giant", desc: "The angry, reddish \"eye\" of Taurus the Bull." },
    "pollux": { classType: "Orange Giant", desc: "One half of the famous twin stars in the Gemini constellation." },
    "capella": { classType: "Yellow Giant", desc: "A complex system in Auriga featuring two closely orbiting yellow giant stars." },
    "regulus": { classType: "Blue-White Giant", desc: "The brightest star in Leo, marking the \"heart\" of the Lion." },
    "castor": { classType: "White Giant", desc: "The second twin star of the Gemini constellation next to Pollux." },
    "dubhe": { classType: "Orange Giant", desc: "One of the pointer stars in the Big Dipper used to locate Polaris." },
    "kochab": { classType: "Orange Giant", desc: "The second-brightest star in the Little Dipper (Ursa Minor)." },

    // Class IV: Subgiants
    "procyon": { classType: "Yellow-White Subgiant", desc: "The eighth-brightest star in the sky, marking the constellation Canis Minor." },
    "elderamin": { classType: "White Subgiant", desc: "The brightest star in Cepheus; it will become the North Star around the year 7500." },
    "muphrid": { classType: "Yellow-White Subgiant", desc: "Sits right next to Arcturus in the night sky and is highly enriched with heavy elements." },
    "shaula": { classType: "Blue-White Subgiant", desc: "Located right at the stinger of the Scorpius constellation." },
    "alhena": { classType: "White Subgiant", desc: "Located at the foot of one of the Gemini twins." },
    "kaus australis": { classType: "Blue-White Subgiant", desc: "The brightest star in the Sagittarius constellation (the Archer)." },

    // Class V: Main Sequence Dwarfs
    "vega": { classType: "Blue-White Dwarf", desc: "The dazzling sapphire-blue anchor of the Summer Triangle in the Lyra constellation." },
    "sirius": { classType: "White Dwarf", desc: "The brightest individual star in the entire night sky, located in Canis Major." },
    "sirius a": { classType: "White Dwarf", desc: "The brightest individual star in the entire night sky, located in Canis Major." },
    "the sun": { classType: "Yellow Dwarf", desc: "Our home star, classified formally as a stable G2V dwarf." },
    "alpha centauri a": { classType: "Yellow Dwarf", desc: "The closest stellar system to Earth, structurally almost identical to our Sun." },
    "altair": { classType: "White Dwarf", desc: "A rapidly spinning star and the third anchor of the Summer Triangle in Aquila." },
    "fomalhaut": { classType: "White Dwarf", desc: "Known as \"The Lonely Star of Autumn\" because it sits in an otherwise empty patch of sky." },
    "proxima centauri": { classType: "Red Dwarf", desc: "The absolute closest neighbor star to our solar system, though too dim for the naked eye." },
    "tau ceti": { classType: "Yellow Dwarf", desc: "A nearby sun-like star frequently featured in science fiction regarding alien life." }
};

// Load the persistent star database from LocalStorage or initialize it from stars.json
function loadStarsDatabase() {
    const baseCatalogStars = brightStarsCatalog;
    let adoptedStars = [];

    // Migrate database version if needed to overwrite old placeholders
    const DB_VERSION_KEY = 'adopted_stars_db_version';
    const CURRENT_DB_VERSION = 'v3';
    const savedVersion = localStorage.getItem(DB_VERSION_KEY);
    if (savedVersion !== CURRENT_DB_VERSION) {
        localStorage.removeItem('adopted_stars_db');
        localStorage.setItem(DB_VERSION_KEY, CURRENT_DB_VERSION);
    }

    const localAdoptedStr = localStorage.getItem('adopted_stars_db');
    if (localAdoptedStr) {
        try {
            adoptedStars = JSON.parse(localAdoptedStr);
            // Self-healing check for NaN corruption in existing local storage
            let needsRepair = false;
            adoptedStars.forEach(s => {
                if (isNaN(s.ra) || s.ra === null || s.ra === undefined) { s.ra = 0; needsRepair = true; }
                if (isNaN(s.dec) || s.dec === null || s.dec === undefined) { s.dec = 0; needsRepair = true; }
                if (isNaN(s.mag) || s.mag === null || s.mag === undefined) { s.mag = 12.0; needsRepair = true; }
            });
            if (needsRepair) {
                console.warn("Repaired corrupted adopted stars database in localStorage.");
                localStorage.setItem('adopted_stars_db', JSON.stringify(adoptedStars));
            }
        } catch (e) {
            console.error("Error parsing adopted stars from localStorage, resetting", e);
            adoptedStars = [];
        }
    }

    if (adoptedStars.length === 0) {
        adoptedStars = starData.stars.filter(star => star.isAdopted);
        localStorage.setItem('adopted_stars_db', JSON.stringify(adoptedStars));
    }

    // Extract giant catalog stars from stars.json (not adopted, not planet, not DSO)
    const giantStars = starData.stars.filter(star => !star.isAdopted && !star.isPlanet && !star.isDSO).map(star => {
        const info = GIANT_STARS_INFO[star.id.toLowerCase()] || GIANT_STARS_INFO[star.name.toLowerCase()];
        return {
            ...star,
            isGiantStar: true,
            classType: info ? info.classType : "Giant Star",
            dedication: info ? info.desc : "A luminous giant star cataloged for deep sky observation."
        };
    });

    // Remove duplicates from the base catalog to avoid duplicate sprites
    const cleanedCatalog = baseCatalogStars.filter(catStar => {
        return !giantStars.some(gStar => {
            const dRa = Math.abs(catStar.ra - gStar.ra);
            const dDec = Math.abs(catStar.dec - gStar.dec);
            return (dRa < 0.1 || Math.abs(dRa - 360) < 0.1) && dDec < 0.1;
        });
    });

    activeStars = [...cleanedCatalog, ...adoptedStars, ...giantStars];

    // Global Data Sanitization to mathematically guarantee no NaN corruption
    activeStars.forEach(s => {
        if (isNaN(s.ra) || s.ra === null || s.ra === undefined) s.ra = 0;
        if (isNaN(s.dec) || s.dec === null || s.dec === undefined) s.dec = 0;
        if (isNaN(s.mag) || s.mag === null || s.mag === undefined) s.mag = 12.0;
        
        // Remove corrupted labelEl objects that were serialized as {} in JSON
        if (s.labelEl && !(s.labelEl instanceof HTMLElement)) {
            delete s.labelEl;
        }
    });
}


// Fetch an adopted star from the proxy and add it to our universe
async function fetchAndAddAdoptedStar(starId, selectAfterLoad = false) {
    const cleanId = starId.replace(/epic/gi, '').trim();
    if (!cleanId) return null;

    try {
        const response = await fetch(`/api/adoptastar/${cleanId}`);
        if (!response.ok) {
            throw new Error(`Failed to load adopted star: ${response.statusText}`);
        }
        const html = await response.text();
        
        // Use DOMParser to parse the HTML content
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');
        
        // Extract Adopter Name from certificate link
        const certLink = doc.querySelector('a[href^="https://cert.adoptastar.org/"]');
        let adoptedName = certLink ? certLink.textContent.trim() : '';

        if (!adoptedName) {
            // Fallback: search for "Adopted for:" in text
            const bodyText = doc.body.innerHTML || '';
            const adoptedForMatch = bodyText.match(/Adopted&nbsp;for:\s*<\/b>\s*([^<\r\n]+)/i) || 
                              bodyText.match(/Adopted\s+for:\s*<\/b>\s*([^<\r\n]+)/i);
            if (adoptedForMatch) {
                adoptedName = adoptedForMatch[1].trim();
            }
        }
        
        if (!adoptedName) {
            adoptedName = 'Adopted Star';
        }

        // Extract target star catalog name via Regex (since it resides inside a <script> block as a string literal)
        let catalog = `EPIC ${cleanId}`;
        const catalogMatch = html.match(/Target\s*star:<\/b>\s*<a[^>]*>([^<]+)<\/a>/i) || 
                             html.match(/Target\s*star:\s*(EPIC\s*\d+)/i) ||
                             html.match(/Target\s*star:[^<]*EPIC\s*(\d+)/i);
        if (catalogMatch) {
            catalog = catalogMatch[1].trim();
            // If it only captured the number, prefix it
            if (/^\d+$/.test(catalog)) {
                catalog = `EPIC ${catalog}`;
            }
        }

        // Extract constellation via DOM query
        const constLink = doc.querySelector('a[href*="constellations"]');
        const constellation = constLink ? constLink.textContent.trim() : 'Unknown Constellation';

        // Extract coordinates from Simbad link
        const simbadLink = doc.querySelector('a[href*="simbad"]');
        let ra = 0;
        let dec = 0;
        let coordStr = '';

        if (simbadLink) {
            const coordText = simbadLink.textContent.trim();
            // Expected format: "17h5m56.6s, -25°26'39"" or similar
            const match = coordText.match(/(\d+)h(\d+)m([\d.]+)s,\s*([+-]?\d+)°(\d+)'([\d.]+)"/) ||
                          coordText.match(/(\d+)h\s*(\d+)m\s*([\d.]+)s\s*,\s*([+-]?\d+)°\s*(\d+)'\s*([\d.]+)"/);
            if (match) {
                const h = parseFloat(match[1]);
                const m = parseFloat(match[2]);
                const s = parseFloat(match[3]);
                ra = (h + m/60 + s/3600) * 15;

                const decD = parseFloat(match[4]);
                const decM = parseFloat(match[5]);
                const decS = parseFloat(match[6]);
                const sign = match[4].includes('-') ? -1 : 1;
                dec = sign * (Math.abs(decD) + decM/60 + decS/3600);
                coordStr = coordText;
            } else {
                // Try parsing coordinates from the href URL param Coord=...
                const href = simbadLink.getAttribute('href') || '';
                const coordMatch = href.match(/Coord=([^&]+)/i);
                if (coordMatch) {
                    const decoded = decodeURIComponent(coordMatch[1]).replace(/\+/g, ' ');
                    const parts = decoded.trim().split(/\s+/);
                    if (parts.length >= 6) {
                        const h = parseFloat(parts[0]);
                        const m = parseFloat(parts[1]);
                        const s = parseFloat(parts[2]);
                        ra = (h + m/60 + s/3600) * 15;

                        const decD = parseFloat(parts[3]);
                        const decM = parseFloat(parts[4]);
                        const decS = parseFloat(parts[5]);
                        const sign = parts[3].includes('-') ? -1 : 1;
                        dec = sign * (Math.abs(decD) + decM/60 + decS/3600);
                        coordStr = `${parts[0]}h ${parts[1]}m ${parts[2]}s, ${parts[3]}° ${parts[4]}' ${parts[5]}"`;
                    }
                }
            }
        }

        // Sanitize coordinates
        let safeRa = isNaN(ra) ? 0 : ra;
        let safeDec = isNaN(dec) ? 0 : dec;

        const newStar = {
            id: `EPIC${cleanId}`,
            starId: cleanId,
            name: adoptedName,
            catalog: catalog,
            ra: safeRa,
            dec: safeDec,
            mag: 12.0,
            color: '#4af3ff',
            isAdopted: true,
            constellation: constellation,
            coordStr: coordStr,
            dedication: `Adopted by ${adoptedName} in the constellation of ${constellation}.`
        };

        // Add to activeStars if not already present, or update existing one
        const existingIdx = activeStars.findIndex(s => s.id === newStar.id);
        if (existingIdx !== -1) {
            activeStars[existingIdx] = newStar;
        } else {
            activeStars.push(newStar);
        }

        // Save to localStorage
        const adoptedOnly = activeStars.filter(s => s.isAdopted);
        localStorage.setItem('adopted_stars_db', JSON.stringify(adoptedOnly));

        // Create or update 3D sprite
        let sprite = starSprites.find(s => s.userData.id === newStar.id);
        const position = raDecToVector3(newStar.ra, newStar.dec);
        
        if (!sprite) {
            const material = new THREE.SpriteMaterial({
                map: starTextureGlobal,
                color: new THREE.Color(newStar.color || '#4af3ff'),
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            });
            sprite = new THREE.Sprite(material);
            sprite.scale.set(8.0, 8.0, 1.0); // Make adopted stars prominent
            sprite.userData = newStar;
            
            // Adjust position for rotation
            sprite.position.copy(position);
            const invRot = new THREE.Euler(0, -celestialSphereGroup.rotation.y, 0);
            sprite.position.applyEuler(invRot);

            celestialSphereGroup.add(sprite);
            starSprites.push(sprite);

            // Ensure label element exists
            const label = getOrCreateStarLabelDOM(newStar);
            label.style.display = 'block';
            label.style.visibility = 'visible';
        } else {
            // Update existing sprite position, color and userData
            sprite.userData = newStar;
            sprite.material.color.set(newStar.color || '#4af3ff');
            
            sprite.position.copy(position);
            const invRot = new THREE.Euler(0, -celestialSphereGroup.rotation.y, 0);
            sprite.position.applyEuler(invRot);

            // Ensure label element exists and update it
            const label = getOrCreateStarLabelDOM(newStar);
            label.innerText = newStar.name;
            label.style.display = 'block';
            label.style.visibility = 'visible';
        }

        // Re-populate lists in sidebar
        setupUI();

        // Select and fly to star if requested
        if (selectAfterLoad) {
            selectStarById(newStar.id);
            flyToStar(newStar);
        }

        return newStar;
    } catch (e) {
        console.error("Error loading adopted star:", e);
        return null;
    }
}

// Generate in-memory Milky Way texture
function createMilkyWayTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    
    // Clear with transparent black
    ctx.fillStyle = 'rgba(0, 0, 0, 0)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Draw galactic dust lane (sinusoidal wave across equirectangular projection)
    const amplitude = canvas.height * 0.25; 
    const centerY = canvas.height * 0.5;
    
    const layers = [
        { width: 140, color: 'rgba(255, 235, 200, 0.05)', offset: 0 }, // Warm core
        { width: 240, color: 'rgba(150, 180, 255, 0.035)', offset: 0 }, // Cool envelope
        { width: 80, color: 'rgba(255, 220, 180, 0.04)', offset: 0.15 }, // Inner dust lane
        { width: 45, color: 'rgba(255, 250, 240, 0.025)', offset: -0.08 }
    ];
    
    layers.forEach(layer => {
        ctx.beginPath();
        for (let x = 0; x <= canvas.width; x += 10) {
            const angle = (x / canvas.width) * Math.PI * 2;
            const y = centerY + Math.sin(angle + layer.offset) * amplitude;
            if (x === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }
        
        ctx.shadowColor = layer.color.replace(/[\d\.]+\)$/, '0.2)');
        ctx.shadowBlur = layer.width * 0.4;
        ctx.strokeStyle = layer.color;
        ctx.lineWidth = layer.width;
        ctx.stroke();
    });
    
    // Add tiny background star dust particles
    ctx.shadowBlur = 0;
    for (let i = 0; i < 450; i++) {
        const x = Math.random() * canvas.width;
        const angle = (x / canvas.width) * Math.PI * 2;
        const laneY = centerY + Math.sin(angle) * amplitude;
        const offset = (Math.random() - 0.5) * (Math.random() - 0.5) * (canvas.height * 0.35);
        const y = Math.max(0, Math.min(canvas.height, laneY + offset));
        
        const size = Math.random() * 1.5;
        const alpha = Math.random() * 0.4 + 0.1;
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
    }
    
    return new THREE.CanvasTexture(canvas);
}

// Build the galactic band sphere
function buildMilkyWay() {
    const milkyWayTexture = createMilkyWayTexture();
    const geometry = new THREE.SphereGeometry(CELESTIAL_RADIUS * 0.98, 64, 64);
    const material = new THREE.MeshBasicMaterial({
        map: milkyWayTexture,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false
    });

    milkyWayMesh = new THREE.Mesh(geometry, material);
    celestialSphereGroup.add(milkyWayMesh);
}

// Calculate nearby stars in the same celestial sector based on angular separation
function getNearbyStars(targetStar, limit = 3) {
    const targetSprite = starSprites.find(s => s.userData.id === targetStar.id);
    if (!targetSprite) return [];

    const targetPos = targetSprite.position;
    const list = [];

    starSprites.forEach(sprite => {
        const star = sprite.userData;
        if (star.id === targetStar.id) return; // Skip itself

        const dist = targetPos.distanceTo(sprite.position);
        
        // Convert Euclidean distance on sphere of radius R to angular separation in degrees:
        // theta = 2 * arcsin(dist / (2 * R))
        const thetaRad = 2 * Math.asin(dist / (2 * CELESTIAL_RADIUS));
        const thetaDeg = thetaRad * (180 / Math.PI);

        list.push({ star, dist: thetaDeg });
    });

    // Sort by angular separation ascending
    list.sort((a, b) => a.dist - b.dist);

    return list.slice(0, limit);
}

// Update the Nearby Stars section in the Info Card
function updateNearbyStarsList(star) {
    const listEl = document.getElementById('info-nearby-list');
    const sectionEl = document.getElementById('info-nearby-section');
    if (!listEl || !sectionEl) return;

    const nearby = getNearbyStars(star, 3);
    if (nearby.length === 0) {
        sectionEl.style.display = 'none';
        return;
    }

    sectionEl.style.display = 'block';
    listEl.innerHTML = '';

    nearby.forEach(item => {
        const nStar = item.star;
        const li = document.createElement('li');
        li.className = 'nearby-item';
        
        const prefix = nStar.isAdopted ? '★ ' : '';
        li.innerHTML = `
            <span class="nearby-item-name">${prefix}${nStar.name}</span>
            <span class="nearby-item-dist">${item.dist.toFixed(1)}° sep</span>
        `;

        li.addEventListener('click', () => {
            selectStarById(nStar.id);
            flyToStar(nStar);
        });

        listEl.appendChild(li);
    });
}

// Initialize App
function init() {
    try {
        console.log("THREE init started");
        loadStarsDatabase();
        console.log("Database loaded successfully. Stars count:", activeStars.length);

        // 1. Setup Scene, Camera, and Renderer
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x0c173d);
        console.log("Scene created");

        camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
        camera.position.set(0, 0, 0.05);
        console.log("Camera created");

        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(window.innerWidth, window.innerHeight);
        container.appendChild(renderer.domElement);
        console.log("Renderer appended to container:", container);

        // OrbitControls: camera rotates around (0,0,0)
        controls = new OrbitControls(camera, renderer.domElement);
        controls.enableZoom = false; // Zoom is handled via camera FOV
        controls.enablePan = false;
        controls.rotateSpeed = -0.3; // Negative to make dragging feel natural looking outward
        controls.enableDamping = true;
        controls.dampingFactor = 0.05;
        console.log("Controls initialized");

        // 2. Groups
        celestialSphereGroup = new THREE.Group();
        scene.add(celestialSphereGroup);
        console.log("celestialSphereGroup added");

        // 3. Create Star Texture (Soft glowing radial gradient)
        const starTexture = createStarTexture();
        starTextureGlobal = starTexture;
        console.log("Star texture created");

        // 4. Build Environment Components
        console.log("Building atmosphere...");
        buildAtmosphere();
        console.log("Building Milky Way...");
        buildMilkyWay();
        console.log("Building equatorial grid...");
        buildEquatorialGrid();
        console.log("Building stars...");
        buildStars(starTexture);
        // buildBackgroundStars(starTexture); // Removed fake stars to keep only real catalog stars
        console.log("Building constellation lines...");
        buildConstellationLines();
        console.log("Building solar system...");
        buildSolarSystem(starTexture);
        console.log("Building deep sky objects...");
        buildDeepSkyObjects();
        console.log("All celestial components built");

        // 5. Setup UI & Event Listeners
        console.log("Setting up UI...");
        setupUI();
        console.log("Setting up event listeners...");
        setupEventListeners();

        // Fade out loader
        setTimeout(() => {
            console.log("Triggering loader fade-out");
            loader.classList.add('fade-out');
        }, 1200);

        // Debug exports
        window.THREE = THREE;
        window.scene = scene;
        window.camera = camera;
        window.renderer = renderer;
        window.controls = controls;
        window.celestialSphereGroup = celestialSphereGroup;
        window.starSprites = starSprites;
        window.activeStars = activeStars;
        window.selectStarById = selectStarById;
        window.flyToStar = flyToStar;
        window.getNearbyStars = getNearbyStars;

        console.log("THREE init completed, bootstrapping animate loop");
        // Start loop
        lastTime = performance.now();
        animate(lastTime);
    } catch (error) {
        console.error("FATAL ERROR IN init():", error);
        alert("Fatal error during planetarium initialization: " + error.message);
    }
}


// Generate an in-memory glowing circle texture
function createStarTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    
    const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.2, 'rgba(255, 255, 255, 0.9)');
    gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.3)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
    
    return new THREE.CanvasTexture(canvas);
}

// Convert Astronomical RA (0-360 deg) and Dec (-90 to +90 deg) to 3D Cartesian Coordinate
function raDecToVector3(ra, dec, radius = CELESTIAL_RADIUS) {
    // Sanitize inputs to prevent NaN corruption
    if (isNaN(ra) || ra === null || ra === undefined) ra = 0;
    if (isNaN(dec) || dec === null || dec === undefined) dec = 0;

    const decRad = dec * Math.PI / 180;
    const raRad = ra * Math.PI / 180;
    
    // Y-axis is the celestial pole axis
    return new THREE.Vector3(
        radius * Math.cos(decRad) * Math.sin(raRad),
        radius * Math.sin(decRad),
        radius * Math.cos(decRad) * Math.cos(raRad)
    );
}

// Build Atmosphere Dome with Height-based Gradient Shader
function buildAtmosphere() {
    const vertexShader = `
        varying vec3 vPosition;
        void main() {
            vPosition = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `;

    const fragmentShader = `
        varying vec3 vPosition;
        uniform vec3 colorZenith;
        uniform vec3 colorHorizon;
        uniform float intensity;
        void main() {
            float h = normalize(vPosition).y;
            float factor = clamp(h, -0.2, 1.0);
            vec3 color = mix(colorHorizon, colorZenith, factor);
            gl_FragColor = vec4(color, intensity);
        }
    `;

    const atmosphereGeo = new THREE.SphereGeometry(CELESTIAL_RADIUS * 1.05, 32, 32);
    const atmosphereMat = new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
            colorZenith: { value: new THREE.Color(0x0c163a) },
            colorHorizon: { value: new THREE.Color(0x203b7a) },
            intensity: { value: 0.85 }
        },
        side: THREE.BackSide,
        depthWrite: false
    });

    atmosphereMesh = new THREE.Mesh(atmosphereGeo, atmosphereMat);
    scene.add(atmosphereMesh);
}

// Build Astronomical Grid lines (Equatorial Grid)
function buildEquatorialGrid() {
    equatorialGridGroup = new THREE.Group();
    const gridMaterial = new THREE.LineBasicMaterial({
        color: 0x2c6496, // Realistic semi-transparent blue-teal grid
        transparent: true,
        opacity: 0.18,
        depthWrite: false
    });

    // 1. Draw circles of constant Declination (Parallels) - dense Stellarium-style lines
    const decSteps = [-80, -70, -60, -50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50, 60, 70, 80];
    decSteps.forEach(dec => {
        const points = [];
        const radiusAtDec = CELESTIAL_RADIUS * Math.cos(dec * Math.PI / 180);
        const yAtDec = CELESTIAL_RADIUS * Math.sin(dec * Math.PI / 180);

        for (let i = 0; i <= 144; i++) {
            const angle = (i / 144) * Math.PI * 2;
            points.push(new THREE.Vector3(
                radiusAtDec * Math.sin(angle),
                yAtDec,
                radiusAtDec * Math.cos(angle)
            ));
        }

        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        const line = new THREE.Line(geometry, gridMaterial);
        equatorialGridGroup.add(line);
    });

    // 2. Draw lines of constant RA (Meridians) - 24 hours representation
    const raSteps = 24; // Every 15 degrees (1 hour)
    for (let r = 0; r < raSteps; r++) {
        const ra = (r / raSteps) * 360;
        const points = [];
        for (let dec = -85; dec <= 85; dec += 2.5) {
            points.push(raDecToVector3(ra, dec));
        }
        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        const line = new THREE.Line(geometry, gridMaterial);
        equatorialGridGroup.add(line);
    }

    // 3. Create Cardinal Point overlay elements (N, E, S, W) on the horizon
    const cardinalContainer = document.getElementById('labels-container');
    const CARDINAL_POINTS = [
        { name: 'N', ra: 0, dec: 0 },
        { name: 'E', ra: 90, dec: 0 },
        { name: 'S', ra: 180, dec: 0 },
        { name: 'W', ra: 270, dec: 0 }
    ];
    CARDINAL_POINTS.forEach(pt => {
        let el = document.getElementById(`cardinal-${pt.name}`);
        if (!el) {
            el = document.createElement('div');
            el.className = 'cardinal-label';
            el.id = `cardinal-${pt.name}`;
            el.innerText = pt.name;
            cardinalContainer.appendChild(el);
        }
    });

    equatorialGridGroup.visible = isGridOn;
    celestialSphereGroup.add(equatorialGridGroup);
}

// Render individual stars as Sprites to support size variation and interactive hover
function buildStars(starTexture) {
    activeStars.forEach(star => {
        const position = raDecToVector3(star.ra, star.dec);
        
        // Size scales based on Magnitude (brighter stars have larger sprites)
        // Magnitude scales: lower is brighter. Sirius is -1.4, adopted is ~6.0
        let safeMag = star.mag;
        if (isNaN(safeMag) || safeMag === null || safeMag === undefined) safeMag = 12.0;
        
        const baseSize = Math.max(1.0, 5.0 - safeMag);
        const size = star.isAdopted ? baseSize * 2.0 : baseSize * 1.2;

        const material = new THREE.SpriteMaterial({
            map: starTexture,
            color: new THREE.Color(star.color || '#ffffff'),
            transparent: true,
            opacity: star.isAdopted ? 1.0 : 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        const sprite = new THREE.Sprite(material);
        sprite.position.copy(position);
        sprite.scale.set(size, size, 1);
        
        // Custom metadata in sprite object
        sprite.userData = star;
        
        celestialSphereGroup.add(sprite);
        starSprites.push(sprite);

        // Add 2D Screen Label
        createStarLabelDOM(star);
    });
}

// Generate a dense, beautiful background starfield using a Points particle system
function buildBackgroundStars(starTexture) {
    const count = 12000;
    const positions = [];
    const colors = [];

    // Stellar color temperatures (simulated based on real star spectral classes)
    const colorPalette = [
        new THREE.Color(0xffffff), // Class A (White)
        new THREE.Color(0xd9e8ff), // Class B (Blue-white)
        new THREE.Color(0xfff2cc), // Class F/G (Yellow-white)
        new THREE.Color(0xffddc4)  // Class K (Orange)
    ];

    for (let i = 0; i < count; i++) {
        // Uniform distribution on a sphere
        const u = Math.random();
        const v = Math.random();
        const theta = u * 2.0 * Math.PI;
        const phi = Math.acos(2.0 * v - 1.0);

        const x = CELESTIAL_RADIUS * Math.sin(phi) * Math.cos(theta);
        const y = CELESTIAL_RADIUS * Math.sin(phi) * Math.sin(theta);
        const z = CELESTIAL_RADIUS * Math.cos(phi);

        positions.push(x, y, z);

        // Pick color & slightly perturb it for natural variation
        const baseColor = colorPalette[Math.floor(Math.random() * colorPalette.length)];
        const color = baseColor.clone();
        
        color.r = Math.min(1.0, color.r * (0.85 + Math.random() * 0.2));
        color.g = Math.min(1.0, color.g * (0.85 + Math.random() * 0.2));
        color.b = Math.min(1.0, color.b * (0.85 + Math.random() * 0.2));

        colors.push(color.r, color.g, color.b);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
        size: 0.4,
        map: starTexture,
        vertexColors: true,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });

    const starField = new THREE.Points(geometry, material);
    celestialSphereGroup.add(starField);
}

// Build constellation line segments and neon art overlays
function buildConstellationLines() {
    constellationLinesGroup = new THREE.Group();
    constellationArtGroup = new THREE.Group();

    // Standard Stellarium line style: faint blue-teal line segment
    const lineMaterial = new THREE.LineBasicMaterial({
        color: 0x2c6496, // Realistic constellation line color
        transparent: true,
        opacity: 0.35,
        depthWrite: false
    });

    // Thicker neon glow art style (used when isConstArtOn is enabled)
    const artMaterial = new THREE.LineBasicMaterial({
        color: 0x4af3ff, // High-glow cyan
        transparent: true,
        opacity: 0.65,
        depthWrite: false
    });

    // Clean out old constellation labels from DOM before recreating
    document.querySelectorAll('.star-label.constellation').forEach(el => el.remove());

    constellationLinesData.features.forEach(feature => {
        const abbrev = feature.id;
        const fullName = CONSTELLATIONS_FULL[abbrev] || abbrev;
        const geom = feature.geometry;

        const points = [];
        const linesToDraw = geom.type === 'MultiLineString' ? geom.coordinates : [geom.coordinates];

        linesToDraw.forEach(line => {
            for (let i = 0; i < line.length - 1; i++) {
                const pt1 = line[i];
                const pt2 = line[i+1];

                let ra1 = pt1[0];
                if (ra1 < 0) ra1 += 360;
                let ra2 = pt2[0];
                if (ra2 < 0) ra2 += 360;

                const pos1 = raDecToVector3(ra1, pt1[1]);
                const pos2 = raDecToVector3(ra2, pt2[1]);

                points.push(pos1, pos2);
            }
        });

        if (points.length > 0) {
            const geometry = new THREE.BufferGeometry().setFromPoints(points);
            
            // 1. Add standard lines
            const lineSegments = new THREE.LineSegments(geometry, lineMaterial);
            constellationLinesGroup.add(lineSegments);

            // 2. Add thicker glowing neon art lines
            const artSegments = new THREE.LineSegments(geometry, artMaterial);
            constellationArtGroup.add(artSegments);

            // 3. Compute centroid for placing label
            let avgRa = 0;
            let avgDec = 0;
            let count = 0;
            linesToDraw.forEach(line => {
                line.forEach(pt => {
                    let ra = pt[0];
                    if (ra < 0) ra += 360;
                    avgRa += ra;
                    avgDec += pt[1];
                    count++;
                });
            });

            if (count > 0) {
                const constellation = {
                    id: abbrev,
                    name: fullName.toUpperCase(),
                    ra: avgRa / count,
                    dec: avgDec / count
                };
                createConstellationLabelDOM(constellation);
            }
        }
    });

    constellationLinesGroup.visible = isConstLinesOn;
    constellationArtGroup.visible = isConstArtOn;

    celestialSphereGroup.add(constellationLinesGroup);
    celestialSphereGroup.add(constellationArtGroup);
}

// Obliquity of the Ecliptic coordinate translation
function eclipticToEquatorial(lambdaDeg, betaDeg = 0) {
    const lambda = lambdaDeg * Math.PI / 180;
    const beta = betaDeg * Math.PI / 180;
    const eps = 23.439 * Math.PI / 180;

    const sinDec = Math.sin(beta) * Math.cos(eps) + Math.cos(beta) * Math.sin(eps) * Math.sin(lambda);
    const dec = Math.asin(sinDec);

    const y = -Math.sin(beta) * Math.sin(eps) + Math.cos(beta) * Math.cos(eps) * Math.sin(lambda);
    const x = Math.cos(beta) * Math.cos(lambda);
    let ra = Math.atan2(y, x);
    if (ra < 0) ra += Math.PI * 2;

    return {
        ra: ra * 180 / Math.PI,
        dec: dec * 180 / Math.PI
    };
}

const SOLAR_SYSTEM_OBJECTS = [
    { id: 'sun', name: 'Sun', lambda: 93, color: '#ffffff', mag: -26.74, size: 24, isPlanet: true },
    { id: 'mercury', name: 'Mercury', lambda: 85, color: '#e5e5e5', mag: 0.5, size: 6, isPlanet: true },
    { id: 'venus', name: 'Venus', lambda: 135, color: '#fff3d1', mag: -4.4, size: 9, isPlanet: true },
    { id: 'mars', name: 'Mars', lambda: 60, color: '#ff9980', mag: 1.0, size: 7, isPlanet: true },
    { id: 'jupiter', name: 'Jupiter', lambda: 110, color: '#ffeed4', mag: -2.2, size: 12, isPlanet: true },
    { id: 'saturn', name: 'Saturn', lambda: 40, color: '#fcf3cf', mag: 0.8, size: 10, isPlanet: true }
];

function buildSolarSystem(starTexture) {
    planetsGroup = new THREE.Group();

    SOLAR_SYSTEM_OBJECTS.forEach(obj => {
        const eq = eclipticToEquatorial(obj.lambda, 0);
        const position = raDecToVector3(eq.ra, eq.dec);

        // Customize material for the Sun vs planets
        const material = new THREE.SpriteMaterial({
            map: starTexture,
            color: new THREE.Color(obj.color),
            transparent: true,
            opacity: 1.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        const sprite = new THREE.Sprite(material);
        sprite.position.copy(position);
        sprite.scale.set(obj.size * 0.45, obj.size * 0.45, 1);

        // Create metadata compatible with activeStars
        const starObj = {
            id: obj.id,
            name: obj.name,
            catalog: obj.isPlanet ? 'Solar System Planet' : 'Solar System Star',
            ra: eq.ra,
            dec: eq.dec,
            mag: obj.mag,
            color: obj.color,
            isPlanet: true,
            isSun: obj.id === 'sun'
        };

        sprite.userData = starObj;
        planetsGroup.add(sprite);

        // Inject into global starSprites list so it participates in hover/click/fly-to/search!
        starSprites.push(sprite);
        
        // Add label DOM
        createStarLabelDOM(starObj);
    });

    celestialSphereGroup.add(planetsGroup);
}

// Procedural DSO canvas texture creator (dashed circle with central dot)
function createDSOTexture(colorStr) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    ctx.strokeStyle = colorStr || '#ff7373';
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(32, 32, 22, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = colorStr || '#ff7373';
    ctx.beginPath();
    ctx.arc(32, 32, 4, 0, Math.PI * 2);
    ctx.fill();

    const texture = new THREE.CanvasTexture(canvas);
    return texture;
}

const DEEP_SKY_OBJECTS = [
    { id: 'm31', name: 'M31 Andromeda Galaxy', ra: 10.6847, dec: 41.2687, mag: 3.44, type: 'Galaxy', color: '#ff7bf0' },
    { id: 'm42', name: 'M42 Orion Nebula', ra: 83.822, dec: -5.391, mag: 4.0, type: 'Nebula', color: '#ff5c5c' },
    { id: 'm45', name: 'M45 Pleiades Cluster', ra: 56.75, dec: 24.1, mag: 1.6, type: 'Open Cluster', color: '#4af3ff' },
    { id: 'm13', name: 'M13 Hercules Cluster', ra: 250.42, dec: 36.46, mag: 5.8, type: 'Globular Cluster', color: '#66ccff' }
];

function buildDeepSkyObjects() {
    dsosGroup = new THREE.Group();

    DEEP_SKY_OBJECTS.forEach(obj => {
        const position = raDecToVector3(obj.ra, obj.dec);
        const texture = createDSOTexture(obj.color);

        const material = new THREE.SpriteMaterial({
            map: texture,
            color: new THREE.Color('#ffffff'),
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        const sprite = new THREE.Sprite(material);
        sprite.position.copy(position);
        sprite.scale.set(6, 6, 1);

        const starObj = {
            id: obj.id,
            name: obj.name,
            catalog: `${obj.type} / DSO`,
            ra: obj.ra,
            dec: obj.dec,
            mag: obj.mag,
            color: obj.color,
            isDSO: true
        };

        sprite.userData = starObj;
        dsosGroup.add(sprite);

        // Inject into global starSprites list
        starSprites.push(sprite);

        // Add label DOM
        createStarLabelDOM(starObj);
    });

    celestialSphereGroup.add(dsosGroup);
}


const ZODIAC_ABBREVS = new Set([
    "Aqr", "Ari", "Cnc", "Cap", "Gem", "Leo", "Lib", "Oph", "Psc", "Sgr", "Sco", "Tau", "Vir"
]);

const NORTHERN_ABBREVS = new Set([
    "And", "Aql", "Aur", "Boo", "Cam", "CVn", "Cas", "Cep", "Com", "CrB", "Cyg", "Del", 
    "Dra", "Equ", "Her", "Lac", "LMi", "Lyn", "Lyr", "Peg", "Per", "Sge", "Sct", "Ser", "Tri", "UMa", "UMi", "Vul"
]);

function getConstellationCategory(abbrev) {
    const key = abbrev.charAt(0).toUpperCase() + abbrev.slice(1).toLowerCase();
    if (ZODIAC_ABBREVS.has(key)) return 'zodiac';
    if (NORTHERN_ABBREVS.has(key)) return 'northern';
    return 'southern';
}

function removeAdoptedStar(starId) {
    const idx = activeStars.findIndex(s => s.id === starId);
    if (idx !== -1) {
        const star = activeStars[idx];
        activeStars.splice(idx, 1);
        
        // Remove from Three.js scene
        const spriteIdx = starSprites.findIndex(s => s.userData.id === star.id);
        if (spriteIdx !== -1) {
            const sprite = starSprites[spriteIdx];
            celestialSphereGroup.remove(sprite);
            if (sprite.geometry) sprite.geometry.dispose();
            if (sprite.material) sprite.material.dispose();
            starSprites.splice(spriteIdx, 1);
        }
        
        // Remove label DOM element
        const label = document.getElementById(`label-${star.id}`);
        if (label) label.remove();
    }
}

function createStarSprite(star, starTexture) {
    const position = raDecToVector3(star.ra, star.dec);
    const baseSize = Math.max(1.0, 5.0 - star.mag);
    const size = star.isAdopted ? baseSize * 2.0 : baseSize * 1.2;

    const material = new THREE.SpriteMaterial({
        map: starTexture,
        color: new THREE.Color(star.color || '#ffffff'),
        transparent: true,
        opacity: star.isAdopted ? 1.0 : 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });

    const sprite = new THREE.Sprite(material);
    sprite.position.copy(position);
    sprite.scale.set(size, size, 1);
    
    // Adjust position if celestial sphere has been rotated
    const invRot = new THREE.Euler(0, -celestialSphereGroup.rotation.y, 0);
    sprite.position.applyEuler(invRot);

    sprite.userData = star;
    
    // Add 2D Screen Label
    createStarLabelDOM(star);
    
    return sprite;
}

let currentSearchResults = [];

function showSearchModal(stars) {
    const modal = document.getElementById('search-modal');
    const summary = document.getElementById('modal-search-summary');
    const checkAll = document.getElementById('modal-check-all');
    const list = document.getElementById('modal-results-list');

    currentSearchResults = stars.slice(0, 100);

    summary.innerText = `Found ${stars.length} matches. Showing top ${currentSearchResults.length}.`;
    list.innerHTML = '';
    checkAll.checked = false;

    let allChecked = true;

    currentSearchResults.forEach(star => {
        const isAlreadyAdded = activeStars.some(s => s.id === star.id);
        
        const li = document.createElement('li');
        li.className = 'modal-result-item';

        const label = document.createElement('label');
        label.className = 'checkbox-container';
        
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = isAlreadyAdded;
        checkbox.dataset.starId = star.starId;

        if (!isAlreadyAdded) {
            allChecked = false;
        }

        const mark = document.createElement('span');
        mark.className = 'checkmark';

        label.appendChild(checkbox);
        label.appendChild(mark);

        const info = document.createElement('div');
        info.className = 'modal-result-info';
        
        const name = document.createElement('div');
        name.className = 'modal-result-name';
        name.innerText = star.name;

        const catalog = document.createElement('div');
        catalog.className = 'modal-result-catalog';
        catalog.innerText = star.catalog;

        info.appendChild(name);
        info.appendChild(catalog);

        li.appendChild(label);
        li.appendChild(info);

        if (isAlreadyAdded) {
            const status = document.createElement('span');
            status.className = 'modal-result-status';
            status.innerText = 'Added';
            li.appendChild(status);
        }

        list.appendChild(li);

        checkbox.addEventListener('change', () => {
            const allCheckboxes = Array.from(list.querySelectorAll('input[type="checkbox"]'));
            checkAll.checked = allCheckboxes.every(cb => cb.checked);
        });
    });

    checkAll.checked = allChecked && currentSearchResults.length > 0;
    modal.classList.remove('hidden');
}


// Create DOM elements for star overlays
function createStarLabelDOM(star) {
    const el = document.createElement('div');
    el.className = `star-label ${star.isAdopted ? 'adopted' : ''}`;
    el.id = `label-${star.id}`;
    el.innerText = star.name;
    
    // Only show adopted star labels by default. Catalog star labels show on zoom or hover.
    if (!star.isAdopted) {
        el.style.display = 'none';
    }
    
    labelsContainer.appendChild(el);
}

// Create DOM elements for constellation labels
function createConstellationLabelDOM(constellation) {
    const el = document.createElement('div');
    el.className = 'star-label constellation';
    el.id = `label-const-${constellation.id}`;
    el.innerText = constellation.name;
    labelsContainer.appendChild(el);
}

// Set up UI components & populate sidebar lists
function setupUI() {
    const adoptedList = document.getElementById('adopted-list');
    const solarList = document.getElementById('solar-list');
    const dsoList = document.getElementById('dso-list');
    const constellationZodiac = document.getElementById('constellation-zodiac');
    const constellationNorthern = document.getElementById('constellation-northern');
    const constellationSouthern = document.getElementById('constellation-southern');

    // Clear lists
    if (adoptedList) adoptedList.innerHTML = '';
    if (solarList) solarList.innerHTML = '';
    if (dsoList) dsoList.innerHTML = '';
    if (constellationZodiac) constellationZodiac.innerHTML = '';
    if (constellationNorthern) constellationNorthern.innerHTML = '';
    if (constellationSouthern) constellationSouthern.innerHTML = '';

    // Populate Adopted Stars (with checkboxes next to them)
    activeStars.forEach(star => {
        if (star.isPlanet || star.isDSO) return;
        if (!star.isAdopted) return; // Catalog stars are not listed, only adopted stars

        const li = document.createElement('li');
        li.className = 'star-item';
        li.dataset.id = star.id;

        // Custom checkbox for visibility of this star
        const checkboxLabel = document.createElement('label');
        checkboxLabel.className = 'checkbox-container star-item-checkbox';
        checkboxLabel.style.paddingLeft = '18px';

        const checkboxInput = document.createElement('input');
        checkboxInput.type = 'checkbox';
        checkboxInput.checked = star.isTicked !== false;

        const checkmarkSpan = document.createElement('span');
        checkmarkSpan.className = 'checkmark';
        checkmarkSpan.style.height = '14px';
        checkmarkSpan.style.width = '14px';

        checkboxLabel.appendChild(checkboxInput);
        checkboxLabel.appendChild(checkmarkSpan);

        const infoDiv = document.createElement('div');
        infoDiv.innerHTML = `
            <div class="star-item-name">${star.name}</div>
            <div class="star-item-catalog">${star.catalog}</div>
        `;

        const badgeSpan = document.createElement('span');
        badgeSpan.className = 'star-item-type';
        badgeSpan.style.color = star.color || '#fff';
        badgeSpan.innerText = '★ Adopted';

        li.appendChild(checkboxLabel);
        li.appendChild(infoDiv);
        li.appendChild(badgeSpan);

        // Click handlers to select/fly to star
        const handleSelect = () => {
            selectStarById(star.id);
            flyToStar(star);
        };
        infoDiv.addEventListener('click', handleSelect);
        badgeSpan.addEventListener('click', handleSelect);

        // Checkbox change handler
        checkboxInput.addEventListener('change', (e) => {
            star.isTicked = e.target.checked;
            const sprite = starSprites.find(s => s.userData.id === star.id);
            if (sprite) {
                sprite.visible = isShowAdoptedStars && star.isTicked;
            }
            updateScreenOverlays();
        });

        adoptedList?.appendChild(li);
    });

    // Populate Solar System list (Planets only)
    const solarItems = starSprites
        .map(s => s.userData)
        .filter(star => star && star.isPlanet);

    solarItems.forEach(star => {
        const li = document.createElement('li');
        li.className = 'star-item';
        li.dataset.id = star.id;

        const infoDiv = document.createElement('div');
        infoDiv.innerHTML = `
            <div class="star-item-name">${star.name}</div>
            <div class="star-item-catalog">${star.catalog}</div>
        `;

        const badgeSpan = document.createElement('span');
        badgeSpan.className = 'star-item-type';
        badgeSpan.style.color = star.color || '#4af3ff';
        badgeSpan.innerText = 'Planet';

        li.appendChild(infoDiv);
        li.appendChild(badgeSpan);

        li.addEventListener('click', () => {
            selectStarById(star.id);
            flyToStar(star);
        });

        solarList?.appendChild(li);
    });

    // Populate Deep Sky Objects list (DSOs and Giant Stars)
    const dsoItems = starSprites
        .map(s => s.userData)
        .filter(star => star && (star.isDSO || star.isGiantStar));

    dsoItems.forEach(star => {
        const li = document.createElement('li');
        li.className = 'star-item';
        li.dataset.id = star.id;

        const infoDiv = document.createElement('div');
        infoDiv.innerHTML = `
            <div class="star-item-name">${star.name}</div>
            <div class="star-item-catalog">${star.catalog || 'Giant Star'}</div>
        `;

        const badgeSpan = document.createElement('span');
        badgeSpan.className = 'star-item-type';
        badgeSpan.style.color = star.isGiantStar ? '#ffdd66' : (star.color || '#ff88ff');
        badgeSpan.innerText = star.isGiantStar ? 'Giant Star' : 'DSO';

        li.appendChild(infoDiv);
        li.appendChild(badgeSpan);

        li.addEventListener('click', () => {
            selectStarById(star.id);
            flyToStar(star);
        });

        dsoList?.appendChild(li);
    });

    // Populate Constellations list partitioned by Zodiac, Northern, Southern
    const constellationMap = [];
    constellationLinesData.features.forEach(feature => {
        const abbrev = feature.id;
        const fullName = CONSTELLATIONS_FULL[abbrev] || abbrev;
        constellationMap.push({ id: abbrev, name: fullName.toUpperCase() });
    });

    // Sort alphabetically
    constellationMap.sort((a, b) => a.name.localeCompare(b.name));

    // Recompute centroids dynamically from line coordinates for fly-to
    constellationMap.forEach(constell => {
        const feature = constellationLinesData.features.find(f => f.id === constell.id);
        if (!feature) return;

        let avgRa = 0;
        let avgDec = 0;
        let count = 0;
        const geom = feature.geometry;
        const linesToDraw = geom.type === 'MultiLineString' ? geom.coordinates : [geom.coordinates];

        linesToDraw.forEach(line => {
            line.forEach(pt => {
                let ra = pt[0];
                if (ra < 0) ra += 360;
                avgRa += ra;
                avgDec += pt[1];
                count++;
            });
        });

        const cRa = count > 0 ? avgRa / count : 0;
        const cDec = count > 0 ? avgDec / count : 0;

        const constellationObj = {
            id: constell.id,
            name: constell.name,
            ra: cRa,
            dec: cDec
        };

        const li = document.createElement('li');
        li.className = 'star-item';
        li.dataset.id = constell.id;
        li.innerHTML = `
            <div class="star-item-name">${constell.name}</div>
            <span class="star-item-type" style="color: var(--text-secondary)">Constellation</span>
        `;

        li.addEventListener('click', () => {
            flyToConstellation(constellationObj);
        });

        const category = getConstellationCategory(constell.id);
        if (category === 'zodiac') {
            constellationZodiac?.appendChild(li);
        } else if (category === 'northern') {
            constellationNorthern?.appendChild(li);
        } else {
            constellationSouthern?.appendChild(li);
        }
    });
}

// Event Listeners for controls and window
function setupEventListeners() {
    // Add dropdown chevrons and collapsible section functionality
    document.querySelectorAll('.section-header').forEach(header => {
        // Add chevron span if not already present
        const titleSpan = header.querySelector('.section-title');
        if (titleSpan && !titleSpan.querySelector('.section-chevron')) {
            const chevron = document.createElement('span');
            chevron.className = 'section-chevron';
            chevron.innerHTML = '▼';
            chevron.style.marginRight = '8px';
            chevron.style.display = 'inline-block';
            chevron.style.transition = 'transform 0.2s ease';
            titleSpan.insertBefore(chevron, titleSpan.firstChild);
        }

        header.style.cursor = 'pointer';

        header.addEventListener('click', (e) => {
            // Ignore click if it's on a checkbox or checkmark container
            if (e.target.closest('.checkbox-container')) return;

            header.classList.toggle('collapsed');
            
            const isConstellations = header.querySelector('.section-title').textContent.includes('Constellations');
            let nextEl = header.nextElementSibling;
            const chevron = header.querySelector('.section-chevron');
            const isCollapsed = header.classList.contains('collapsed');
            
            if (chevron) {
                chevron.style.transform = isCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)';
            }

            if (isConstellations) {
                while (nextEl && !nextEl.classList.contains('section-header')) {
                    if (isCollapsed) {
                        nextEl.style.display = 'none';
                    } else {
                        nextEl.style.display = '';
                    }
                    nextEl = nextEl.nextElementSibling;
                }
            } else {
                if (nextEl && nextEl.tagName === 'UL') {
                    if (isCollapsed) {
                        nextEl.style.display = 'none';
                    } else {
                        nextEl.style.display = '';
                    }
                }
            }
        });
    });

    // Remove star button handler
    const removeBtn = document.getElementById('remove-star-btn');
    if (removeBtn) {
        removeBtn.addEventListener('click', () => {
            if (selectedStar && selectedStar.isAdopted) {
                const starId = selectedStar.id;
                
                // Remove from activeStars and localStorage
                removeAdoptedStar(starId);
                
                const localAdoptedStr = localStorage.getItem('adopted_stars_db');
                if (localAdoptedStr) {
                    try {
                        let adopted = JSON.parse(localAdoptedStr);
                        adopted = adopted.filter(s => s.id !== starId);
                        localStorage.setItem('adopted_stars_db', JSON.stringify(adopted));
                    } catch (e) {
                        console.error(e);
                    }
                }
                
                // Deselect and re-setup UI list
                deselectStar();
                setupUI();
            }
        });
    }

    // Window resize
    window.addEventListener('resize', onWindowResize);

    // Sidebar toggles
    const sidebar = document.getElementById('sidebar');
    const sidebarToggle = document.getElementById('sidebar-toggle');
    sidebarToggle.addEventListener('click', () => {
        sidebar.classList.toggle('sidebar-closed');
    });

    // Close info card
    document.getElementById('close-info').addEventListener('click', () => {
        deselectStar();
    });

    // Fly-to button in card
    document.getElementById('flyto-btn').addEventListener('click', () => {
        if (selectedStar) {
            flyToStar(selectedStar);
        }
    });

    // Section header master checkboxes
    const toggleShowAdopted = document.getElementById('toggle-show-adopted');
    const toggleShowSolar = document.getElementById('toggle-show-solar');
    const toggleShowDsos = document.getElementById('toggle-show-dsos');
    const toggleShowConstellations = document.getElementById('toggle-show-constellations');

    if (toggleShowAdopted) {
        toggleShowAdopted.addEventListener('change', (e) => {
            isShowAdoptedStars = e.target.checked;
            starSprites.forEach(sprite => {
                const star = sprite.userData;
                if (star && star.isAdopted) {
                    sprite.visible = isShowAdoptedStars && (star.isTicked !== false);
                }
            });
            updateScreenOverlays();
        });
    }

    if (toggleShowSolar) {
        toggleShowSolar.addEventListener('change', (e) => {
            isShowSolarSystem = e.target.checked;
            planetsGroup.visible = isShowSolarSystem;
            updateScreenOverlays();
        });
    }

    if (toggleShowDsos) {
        toggleShowDsos.addEventListener('change', (e) => {
            isShowDsos = e.target.checked;
            dsosGroup.visible = isShowDsos;
            updateScreenOverlays();
        });
    }

    if (toggleShowConstellations) {
        toggleShowConstellations.addEventListener('change', (e) => {
            isShowConstellations = e.target.checked;
            
            isConstLinesOn = isShowConstellations;
            constellationLinesGroup.visible = isConstLinesOn;
            
            isConstLabelsOn = isShowConstellations;
            document.querySelectorAll('.star-label.constellation').forEach(el => {
                el.style.display = isConstLabelsOn ? 'block' : 'none';
            });
            
            document.getElementById('toggle-const-lines')?.classList.toggle('active', isConstLinesOn);
            document.getElementById('toggle-const-labels')?.classList.toggle('active', isConstLabelsOn);
            
            updateScreenOverlays();
        });
    }

    // Search bar filter & live query
    searchInput.addEventListener('input', (e) => {
        const val = e.target.value.toLowerCase();
        const items = document.querySelectorAll('.star-item');
        
        items.forEach(item => {
            const name = item.querySelector('.star-item-name').innerText.toLowerCase();
            const catalog = item.querySelector('.star-item-catalog')?.innerText.toLowerCase() || '';
            if (name.includes(val) || catalog.includes(val)) {
                item.style.display = 'flex';
            } else {
                item.style.display = 'none';
            }
        });
    });

    const searchSpinner = document.getElementById('search-spinner');

    searchInput.addEventListener('keydown', async (e) => {
        if (e.key === 'Enter') {
            const query = searchInput.value.trim();
            if (!query) return;

            const originalPlaceholder = searchInput.placeholder;
            searchInput.disabled = true;
            searchInput.placeholder = `Searching for "${query}"...`;
            searchSpinner?.classList.remove('hidden');

            try {
                const cleanQuery = query.replace(/epic/gi, '').trim();
                const isStarId = /^\d+$/.test(cleanQuery);

                if (isStarId) {
                    // Direct lookup by ID
                    const star = await fetchAndAddAdoptedStar(cleanQuery, true);
                    if (!star) {
                        showCustomAlert(`No adopted star with ID "${cleanQuery}" found on nonprofit.adoptastar.org.`);
                    }
                } else {
                    // Name-based bulk search
                    const response = await fetch(`/api/adoptastar/search?search[name]=${encodeURIComponent(query)}&commit=Search`);
                    if (!response.ok) throw new Error(`Search failed: ${response.statusText}`);
                    const html = await response.text();

                    const parser = new DOMParser();
                    const doc = parser.parseFromString(html, 'text/html');
                    const rows = Array.from(doc.querySelectorAll('tr'));
                    const foundStars = [];

                    // Create an offline local lookup Map for O(1) retrieval
                    const localLookup = new Map();
                    activeStars.forEach(s => localLookup.set(s.id, s));
                    if (starData && starData.stars) {
                        starData.stars.forEach(s => {
                            if (!localLookup.has(s.id)) {
                                localLookup.set(s.id, s);
                            }
                        });
                    }

                    rows.forEach(row => {
                        const cells = row.querySelectorAll('td');
                        if (cells.length >= 3) {
                            const catalog = cells[0].textContent.trim();
                            const adopterName = cells[1].textContent.trim();
                            const linkEl = cells[2].querySelector('a');
                            if (linkEl) {
                                const href = linkEl.getAttribute('href');
                                const starId = href.split('/').pop();
                                const fullId = `EPIC${starId}`;

                                // Look up in our offline database to see if we already know its properties / magnitude
                                const localKnown = localLookup.get(fullId);

                                foundStars.push({
                                    id: fullId,
                                    starId: starId,
                                    name: adopterName,
                                    catalog: catalog,
                                    ra: localKnown ? localKnown.ra : 0,
                                    dec: localKnown ? localKnown.dec : 0,
                                    mag: localKnown ? localKnown.mag : 12.0, // defaults to 12.0 (faint) if unknown
                                    color: localKnown ? localKnown.color : '#4af3ff',
                                    isAdopted: true,
                                    isPendingFetch: !localKnown,
                                    dedication: localKnown ? localKnown.dedication : `Adopted by ${adopterName}.`
                                });
                            }
                        }
                    });

                    if (foundStars.length === 0) {
                        showCustomAlert(`No adopted stars found matching "${query}" on nonprofit.adoptastar.org.`);
                    } else {
                        // Sort by brightness: lowest magnitude first (brightest)
                        foundStars.sort((a, b) => a.mag - b.mag);
                        showSearchModal(foundStars);
                    }
                }
            } catch (err) {
                console.error("Search failed:", err);
                showCustomAlert("Error searching database. Please try again.");
            } finally {
                searchInput.disabled = false;
                searchInput.placeholder = originalPlaceholder;
                searchInput.value = '';
                searchSpinner?.classList.add('hidden');
                searchInput.focus();
            }
        }
    });

    // Modal controls wiring
    const modal = document.getElementById('search-modal');
    const checkAll = document.getElementById('modal-check-all');
    const resultsList = document.getElementById('modal-results-list');
    const closeModal = () => {
        modal.classList.add('hidden');
    };

    document.getElementById('close-search-modal')?.addEventListener('click', closeModal);
    document.getElementById('modal-cancel-btn')?.addEventListener('click', closeModal);

    // Custom Alert Modal controls wiring
    document.getElementById('alert-modal-ok-btn')?.addEventListener('click', () => {
        document.getElementById('alert-modal').classList.add('hidden');
    });

    checkAll?.addEventListener('change', (e) => {
        const val = e.target.checked;
        resultsList?.querySelectorAll('input[type="checkbox"]').forEach(cb => {
            cb.checked = val;
        });
    });

    document.getElementById('modal-confirm-btn')?.addEventListener('click', async () => {
        const checkboxes = Array.from(resultsList.querySelectorAll('input[type="checkbox"]'));
        
        for (const cb of checkboxes) {
            const starId = cb.dataset.starId;
            const fullId = `EPIC${starId}`;
            const resultStar = currentSearchResults.find(s => s.starId === starId);
            
            if (cb.checked) {
                const alreadyExists = activeStars.some(s => s.id === fullId);
                if (!alreadyExists) {
                    // Fetch details in background which will automatically create/update the sprite at correct coordinates and update the list
                    fetchAndAddAdoptedStar(starId, false);
                }
            } else {
                removeAdoptedStar(fullId);
            }
        }

        const adoptedOnly = activeStars.filter(s => s.isAdopted);
        localStorage.setItem('adopted_stars_db', JSON.stringify(adoptedOnly));

        setupUI();
        closeModal();
    });

    // Mouse Interaction (Click & Hover)
    const raycaster = new THREE.Raycaster();
    raycaster.params.Sprite = { threshold: 4.0 };
    const mouse = new THREE.Vector2();

    window.addEventListener('mousemove', (e) => {
        if (e.target.closest('#nexus-sidebar') || e.target.closest('#nexus-mobile-toggle') || e.target.closest('#nexus-backdrop') || e.target.closest('#sidebar') || e.target.closest('#control-bar') || e.target.closest('#info-card') || e.target.closest('.modal-container') || e.target.closest('.modal')) {
            return;
        }

        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(starSprites);

        if (intersects.length > 0) {
            document.body.style.cursor = 'pointer';
            const star = intersects[0].object.userData;
            
            if (hoveredStar && hoveredStar.id !== star.id && !hoveredStar.isAdopted) {
                const label = document.getElementById(`label-${hoveredStar.id}`);
                if (label) label.style.display = 'none';
            }
            hoveredStar = star;
            const label = document.getElementById(`label-${star.id}`);
            if (label) label.style.display = 'block';
        } else {
            document.body.style.cursor = 'default';
            if (hoveredStar && !hoveredStar.isAdopted && (!selectedStar || selectedStar.id !== hoveredStar.id)) {
                const label = document.getElementById(`label-${hoveredStar.id}`);
                if (label) label.style.display = 'none';
                hoveredStar = null;
            }
        }
    });

    let mousedownPos = { x: 0, y: 0 };
    window.addEventListener('mousedown', (e) => {
        mousedownPos.x = e.clientX;
        mousedownPos.y = e.clientY;
    });

    window.addEventListener('click', (e) => {
        if (e.target.closest('#nexus-sidebar') || e.target.closest('#nexus-mobile-toggle') || e.target.closest('#nexus-backdrop') || e.target.closest('#sidebar') || e.target.closest('#control-bar') || e.target.closest('#info-card') || e.target.closest('.modal-container') || e.target.closest('.modal')) {
            return;
        }

        const dx = e.clientX - mousedownPos.x;
        const dy = e.clientY - mousedownPos.y;
        if (Math.sqrt(dx*dx + dy*dy) > 5) {
            return;
        }

        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(starSprites);

        if (intersects.length > 0) {
            const star = intersects[0].object.userData;
            selectStarById(star.id);
        } else {
            deselectStar();
        }
    });

    // Custom Telescope-style Zoom (Camera FOV scroll)
    window.addEventListener('wheel', (e) => {
        if (e.target.closest('#nexus-sidebar') || e.target.closest('#nexus-backdrop') || e.target.closest('.sidebar-sections') || e.target.closest('.modal-container') || e.target.closest('#sidebar') || e.target.closest('#info-card')) return;
        
        // Tweak target Field of View (FOV)
        targetFov += e.deltaY * 0.03;
        targetFov = Math.max(10, Math.min(75, targetFov));
    });

    // Bottom Toolbar controls
    document.getElementById('toggle-const-lines').addEventListener('click', (e) => {
        isConstLinesOn = !isConstLinesOn;
        constellationLinesGroup.visible = isConstLinesOn;
        e.currentTarget.classList.toggle('active', isConstLinesOn);
        const toggleShowConstellations = document.getElementById('toggle-show-constellations');
        if (toggleShowConstellations) {
            toggleShowConstellations.checked = isConstLinesOn || isConstLabelsOn;
            isShowConstellations = toggleShowConstellations.checked;
        }
    });

    document.getElementById('toggle-const-labels').addEventListener('click', (e) => {
        isConstLabelsOn = !isConstLabelsOn;
        e.currentTarget.classList.toggle('active', isConstLabelsOn);
        document.querySelectorAll('.star-label.constellation').forEach(el => {
            el.style.display = isConstLabelsOn ? 'block' : 'none';
        });
        const toggleShowConstellations = document.getElementById('toggle-show-constellations');
        if (toggleShowConstellations) {
            toggleShowConstellations.checked = isConstLinesOn || isConstLabelsOn;
            isShowConstellations = toggleShowConstellations.checked;
        }
    });

    document.getElementById('toggle-const-art').addEventListener('click', (e) => {
        isConstArtOn = !isConstArtOn;
        constellationArtGroup.visible = isConstArtOn;
        e.currentTarget.classList.toggle('active', isConstArtOn);
    });

    document.getElementById('toggle-dsos').addEventListener('click', (e) => {
        isDsosOn = !isDsosOn;
        e.currentTarget.classList.toggle('active', isDsosOn);
        
        isShowSolarSystem = isDsosOn;
        planetsGroup.visible = isShowSolarSystem;
        const toggleShowSolar = document.getElementById('toggle-show-solar');
        if (toggleShowSolar) toggleShowSolar.checked = isShowSolarSystem;

        isShowDsos = isDsosOn;
        dsosGroup.visible = isShowDsos;
        const toggleShowDsos = document.getElementById('toggle-show-dsos');
        if (toggleShowDsos) toggleShowDsos.checked = isShowDsos;

        updateScreenOverlays();
    });

    document.getElementById('toggle-grid').addEventListener('click', (e) => {
        isGridOn = !isGridOn;
        equatorialGridGroup.visible = isGridOn;
        e.currentTarget.classList.toggle('active', isGridOn);
    });

    document.getElementById('toggle-atmosphere').addEventListener('click', (e) => {
        isAtmosphereOn = !isAtmosphereOn;
        atmosphereMesh.visible = isAtmosphereOn;
        e.currentTarget.classList.toggle('active', isAtmosphereOn);
        
        if (isAtmosphereOn) {
            scene.background = new THREE.Color(isNightMode ? 0x1f0000 : 0x0c173d);
        } else {
            scene.background = new THREE.Color(isNightMode ? 0x030000 : 0x040612);
        }
    });

    // Night Mode Toggle (Changes colors to dim astronomical red)
    document.getElementById('toggle-night').addEventListener('click', (e) => {
        isNightMode = !isNightMode;
        document.body.classList.toggle('night-mode', isNightMode);
        e.currentTarget.classList.toggle('active', isNightMode);

        // Update Three.js objects
        const gridColor = isNightMode ? 0xff0000 : 0x2c6496;
        equatorialGridGroup.children.forEach(line => {
            line.material.color.set(gridColor);
        });

        const constLineColor = isNightMode ? 0x880000 : 0x2c6496;
        constellationLinesGroup.children.forEach(line => {
            line.material.color.set(constLineColor);
        });

        const constArtColor = isNightMode ? 0xff3333 : 0x4af3ff;
        constellationArtGroup.children.forEach(line => {
            line.material.color.set(constArtColor);
        });

        // Atmosphere & Milky Way colors
        if (isNightMode) {
            atmosphereMesh.material.uniforms.colorZenith.value.set(0x120000);
            atmosphereMesh.material.uniforms.colorHorizon.value.set(0x350000);
            scene.background = new THREE.Color(isAtmosphereOn ? 0x1f0000 : 0x030000);
            if (milkyWayMesh) {
                milkyWayMesh.material.color.set(0xff3333);
                milkyWayMesh.material.opacity = 0.12;
            }
        } else {
            atmosphereMesh.material.uniforms.colorZenith.value.set(0x0a1435);
            atmosphereMesh.material.uniforms.colorHorizon.value.set(0x1c3570);
            scene.background = new THREE.Color(isAtmosphereOn ? 0x0c173d : 0x040612);
            if (milkyWayMesh) {
                milkyWayMesh.material.color.set(0xffffff);
                milkyWayMesh.material.opacity = 0.45; // slightly brighter milky way for better depth
            }
        }
    });

    // --- Data Management Buttons ---
    
    // Clear Data
    document.getElementById('clear-data-btn').addEventListener('click', () => {
        if (confirm("Are you sure you want to clear all adopted stars? This action cannot be undone.")) {
            localStorage.removeItem('adopted_stars_db');
            window.location.reload();
        }
    });

    // Export Data
    document.getElementById('export-data-btn').addEventListener('click', () => {
        let exportData = [];
        const localData = localStorage.getItem('adopted_stars_db');
        if (localData) {
            try { exportData = JSON.parse(localData); } catch(e) {}
        }
        
        // Clean up before exporting
        exportData = exportData.map(star => {
            const cleanStar = { ...star };
            delete cleanStar.labelEl;
            return cleanStar;
        });

        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportData, null, 2));
        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute("href", dataStr);
        downloadAnchorNode.setAttribute("download", "adopted_stars_backup.json");
        document.body.appendChild(downloadAnchorNode); // required for firefox
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
    });

    // Import Data
    const importFileInput = document.getElementById('import-file-input');
    document.getElementById('import-data-btn').addEventListener('click', () => {
        importFileInput.click();
    });

    importFileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = function(event) {
            try {
                const importedData = JSON.parse(event.target.result);
                if (Array.isArray(importedData)) {
                    let currentData = [];
                    const localData = localStorage.getItem('adopted_stars_db');
                    if (localData) {
                        try { currentData = JSON.parse(localData); } catch(e) {}
                    }
                    
                    const mergedData = [...currentData];
                    let addedCount = 0;
                    
                    importedData.forEach(star => {
                        if (!mergedData.some(s => s.id === star.id)) {
                            star.isAdopted = true;
                            delete star.labelEl; // Strip bad data before merging
                            mergedData.push(star);
                            addedCount++;
                        }
                    });

                    if (addedCount > 0) {
                        localStorage.setItem('adopted_stars_db', JSON.stringify(mergedData));
                        alert(`Successfully imported ${addedCount} new adopted stars! The page will now reload.`);
                        window.location.reload();
                    } else {
                        alert("No new stars to import. All stars in the file are already adopted.");
                    }
                } else {
                    alert("Invalid JSON format. Expected an array of star objects.");
                }
            } catch (err) {
                console.error(err);
                alert("Failed to parse the JSON file.");
            }
        };
        reader.readAsText(file);
        importFileInput.value = '';
    });


    // Load adopted star by ID
    const loadStarInput = document.getElementById('load-star-id-input');
    const loadStarBtn = document.getElementById('btn-load-star');
    const loadSpinner = document.getElementById('load-star-spinner');

    const handleLoadStar = async () => {
        const starId = loadStarInput.value.trim();
        if (!starId) {
            showCustomAlert('Please enter a star ID (e.g. 231001110).');
            return;
        }

        // Show spinner and disable button
        loadSpinner.classList.remove('hidden');
        loadStarBtn.disabled = true;

        const result = await fetchAndAddAdoptedStar(starId, true);

        // Hide spinner and enable button
        loadSpinner.classList.add('hidden');
        loadStarBtn.disabled = false;

        if (result) {
            loadStarInput.value = '';
        }
    };

    if (loadStarBtn && loadStarInput) {
        loadStarBtn.addEventListener('click', handleLoadStar);
        loadStarInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                handleLoadStar();
            }
        });
    }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// Fetch detailed coordinates and information for a pending live-searched star
async function fetchPendingStarDetails(star) {
    const catalogEl = document.getElementById('info-star-catalog');
    if (!catalogEl) return;
    
    catalogEl.innerHTML = `<span class="btn-spinner inline-spinner"></span> Fetching details...`;

    try {
        const result = await fetchAndAddAdoptedStar(star.starId, false);
        if (result) {
            // Update selectedStar reference
            const updatedStar = activeStars.find(s => s.id === star.id);
            if (updatedStar) {
                // If it is still the selected star, update card details
                if (selectedStar && selectedStar.id === star.id) {
                    selectedStar = updatedStar;
                    
                    catalogEl.innerText = selectedStar.catalog;
                    const raDisplay = selectedStar.coordStr ? selectedStar.coordStr.split(',')[0].trim() : (selectedStar.ra.toFixed(3) + '°');
                    const decDisplay = selectedStar.coordStr ? selectedStar.coordStr.split(',')[1].trim() : (selectedStar.dec.toFixed(3) + '°');
                    document.getElementById('info-ra').innerText = raDisplay;
                    document.getElementById('info-dec').innerText = decDisplay;
                    document.getElementById('info-star-dedication').innerText = selectedStar.dedication;

                    // Update Nearby Stars list since we now have real coordinates
                    updateNearbyStarsList(selectedStar);

                    targetRing.classList.remove('hidden');

                    // Fly camera to the new coordinates
                    flyToStar(selectedStar);
                }
            }
        } else {
            catalogEl.innerText = 'Failed to load details';
        }
    } catch (e) {
        console.error("Error loading pending star details:", e);
        catalogEl.innerText = 'Failed to load details';
    }
}

// Select a star in the system
function selectStarById(id) {
    const star = activeStars.find(s => s.id === id);
    if (!star) return;

    selectedStar = star;

    // Ensure label DOM exists
    getOrCreateStarLabelDOM(star);

    // Highlight in lists
    document.querySelectorAll('.star-item').forEach(el => {
        el.classList.toggle('selected', el.dataset.id === id);
    });

    // Show label
    document.querySelectorAll('.star-label').forEach(el => {
        if (el.id === `label-${id}`) {
            el.style.display = 'block';
            el.style.visibility = 'visible';
            el.classList.add('adopted');
        } else {
            // Revert non-adopted labels back to normal if they aren't zoomed in
            const starId = el.id.replace('label-', '');
            const matchingStar = activeStars.find(s => s.id === starId);
            if (matchingStar && !matchingStar.isAdopted && camera.fov >= 35) {
                const label = document.getElementById(`label-${starId}`);
                if (label) label.style.display = 'none';
            }
        }
    });

    const isPending = selectedStar.isPendingFetch;

    // Populate Info card details
    document.getElementById('info-star-name').innerText = selectedStar.name;
    document.getElementById('info-star-catalog').innerText = isPending ? 'Loading details...' : selectedStar.catalog;
    
    const raDisplay = isPending ? 'Fetching...' : (selectedStar.coordStr ? selectedStar.coordStr.split(',')[0].trim() : (selectedStar.ra.toFixed(3) + '°'));
    const decDisplay = isPending ? 'Fetching...' : (selectedStar.coordStr ? selectedStar.coordStr.split(',')[1].trim() : (selectedStar.dec.toFixed(3) + '°'));
    document.getElementById('info-ra').innerText = raDisplay;
    document.getElementById('info-dec').innerText = decDisplay;
    const safeMag = (isNaN(selectedStar.mag) || selectedStar.mag === null || selectedStar.mag === undefined) ? 12.0 : selectedStar.mag;
    document.getElementById('info-mag').innerText = safeMag.toFixed(1);
    
    // Dedication / Description
    const dedBox = document.getElementById('info-dedication-box');
    const dedText = document.getElementById('info-star-dedication');
    if ((selectedStar.isAdopted || selectedStar.isGiantStar) && selectedStar.dedication) {
        dedBox.style.display = 'block';
        dedText.innerText = selectedStar.dedication;
    } else {
        dedBox.style.display = 'none';
    }

    // Color dot (with color picker for adopted stars)
    const colorVal = document.getElementById('info-color');
    if (selectedStar.isAdopted) {
        colorVal.innerHTML = `
            <input type="color" id="star-color-picker" value="${selectedStar.color || '#4af3ff'}" style="vertical-align: middle; border: none; outline: none; background: none; width: 22px; height: 22px; cursor: pointer; padding: 0; margin-right: 6px;">
            <span style="vertical-align: middle;">Adopted Accent</span>
        `;
        const picker = document.getElementById('star-color-picker');
        picker.addEventListener('input', (e) => {
            const newColor = e.target.value;
            selectedStar.color = newColor;
            
            // Save to database
            const localAdoptedStr = localStorage.getItem('adopted_stars_db');
            if (localAdoptedStr) {
                try {
                    const adopted = JSON.parse(localAdoptedStr);
                    const starIndex = adopted.findIndex(s => s.id === selectedStar.id);
                    if (starIndex !== -1) {
                        adopted[starIndex].color = newColor;
                        localStorage.setItem('adopted_stars_db', JSON.stringify(adopted));
                    }
                } catch (err) {
                    console.error(err);
                }
            }

            // Update 3D Sprite material color
            const sprite = starSprites.find(s => s.userData.id === selectedStar.id);
            if (sprite) {
                sprite.material.color.set(newColor);
            }

            // Update badge color in the left panel list item
            const listItem = document.querySelector(`.star-item[data-id="${selectedStar.id}"] .star-item-type`);
            if (listItem) {
                listItem.style.color = newColor;
            }
        });
    } else {
        const emissionLabel = selectedStar.isGiantStar ? (selectedStar.classType || 'Giant Star') : 'Star Emission';
        colorVal.innerHTML = `
            <span class="color-dot" style="color: ${selectedStar.color || '#fff'}; background-color: ${selectedStar.color || '#fff'}; vertical-align: middle;"></span>
            <span style="vertical-align: middle;">${emissionLabel}</span>
        `;
    }

    // Toggle Remove Button
    const removeBtn = document.getElementById('remove-star-btn');
    if (removeBtn) {
        if (selectedStar.isAdopted) {
            removeBtn.classList.remove('hidden');
        } else {
            removeBtn.classList.add('hidden');
        }
    }

    // Populate Nearby Stars Section
    updateNearbyStarsList(selectedStar);

    // Show card
    infoCard.classList.remove('hidden');
    
    if (isPending) {
        targetRing.classList.add('hidden');
        fetchPendingStarDetails(selectedStar);
    } else {
        targetRing.classList.remove('hidden');
    }
}

function deselectStar() {
    if (selectedStar && !selectedStar.isPendingFetch && !selectedStar.isAdopted && camera.fov >= 35) {
        if (selectedStar.labelEl) selectedStar.labelEl.style.display = 'none';
    }
    
    selectedStar = null;
    document.querySelectorAll('.star-item').forEach(el => el.classList.remove('selected'));
    infoCard.classList.add('hidden');
    targetRing.classList.add('hidden');

    const removeBtn = document.getElementById('remove-star-btn');
    if (removeBtn) {
        removeBtn.classList.add('hidden');
    }

    targetFov = 60; // Zoom back out when deselecting
}

// Smoothly point the camera toward a star
function flyToStar(star) {
    if (star.isPendingFetch) return; // Wait until details are fetched

    // Record tracking targets
    flyTargetStar = star;
    flyTargetConstellation = null;

    // 1. Compute star's current absolute position (accounting for celestial rotation)
    const basePos = raDecToVector3(star.ra, star.dec);
    basePos.applyEuler(celestialSphereGroup.rotation);

    // 2. The camera view direction is opposite of its position vector.
    // To look at basePos, the camera must be placed at: -normalize(basePos) * orbitRadius
    flyTargetCameraPos.copy(basePos).normalize().multiplyScalar(-0.05); // Match camera radius

    // 3. Begin fly animation
    flyStartCameraPos.copy(camera.position);
    flyStartTime = performance.now();
    isFlying = true;
    controls.enabled = false;
    
    targetFov = 25; // Smoothly zoom in to focus on target star
}

// Smoothly pan camera to the brightest star in a constellation, or fallback to the centroid
function flyToConstellation(constellation) {
    const fullName = CONSTELLATIONS_FULL[constellation.id] || constellation.name;
    let targetRa = constellation.ra;
    let targetDec = constellation.dec;
    let targetStar = null;

    if (fullName) {
        // Find all stars belonging to this constellation in activeStars
        const constStars = activeStars.filter(s => s.constellation && s.constellation.toLowerCase() === fullName.toLowerCase());
        if (constStars.length > 0) {
            targetStar = constStars.reduce((brightest, current) => {
                return (current.mag < brightest.mag) ? current : brightest;
            }, constStars[0]);
            targetRa = targetStar.ra;
            targetDec = targetStar.dec;
        }
    }

    // Record tracking targets
    flyTargetStar = targetStar;
    flyTargetConstellation = targetStar ? null : constellation;

    // Fly camera to these coordinates
    const basePos = raDecToVector3(targetRa, targetDec);
    basePos.applyEuler(celestialSphereGroup.rotation);
    flyTargetCameraPos.copy(basePos).normalize().multiplyScalar(-0.05);

    flyStartCameraPos.copy(camera.position);
    flyStartTime = performance.now();
    isFlying = true;
    controls.enabled = false;

    // Zoom in nicely depending on if we have a star or not
    targetFov = targetStar ? Math.max(30, Math.min(45, targetStar.mag * 8)) : 45;

    // Highlight/select the target star if we found one!
    if (targetStar) {
        selectStarById(targetStar.id);
    }
}

// Render and Animation Loop
function animate(time) {
    try {
        requestAnimationFrame(animate);
        frameCount++;
        if (frameCount <= 5) {
            console.log("animate frame:", frameCount, "time:", time, "lastTime:", lastTime);
        }

        const deltaTime = (time - lastTime) / 1000;
        lastTime = time;

        // 1. Handle time passage (celestial sphere rotation around Y-axis)
        if (!isTimePaused) {
            // Base rate: 1 degree per 10 seconds under timeMultiplier = 1
            const baseRate = (Math.PI / 180) / 10;
            skyRotationAngle += deltaTime * timeMultiplier * baseRate;
            celestialSphereGroup.rotation.y = skyRotationAngle;
        }

        const fov = camera.fov;

        // Smooth zoom Field of View (FOV) interpolation
        if (Math.abs(camera.fov - targetFov) > 0.01) {
            camera.fov += (targetFov - camera.fov) * 0.12; // Eased lerp step
            camera.updateProjectionMatrix();
        }

        // 2. Magnitude Culling & Scale adjustment based on camera zoom (mimicking professional planetarium)
        // Zoomed out (FOV = 75): show only bright stars (mag <= 3.5).
        // Zoomed in (FOV = 10): reveal faint stars (mag <= 6.5).
        const visibleMagLimit = 3.5 + Math.max(0, Math.min(3.0, (75 - fov) * (3.0 / 65))); // [3.5, 6.5]

        const pulseScale = 1.0 + Math.sin(time * 0.005) * 0.15;

        starSprites.forEach(sprite => {
            const star = sprite.userData;
            if (!star) return;

            // Adopted stars visibility based on master toggle and individual ticked state
            if (star.isAdopted) {
                sprite.visible = isShowAdoptedStars && (star.isTicked !== false);
                if (sprite.visible) {
                    let safeMag = star.mag;
                    if (isNaN(safeMag) || safeMag === null || safeMag === undefined) safeMag = 12.0;

                    const baseSize = Math.max(1.0, 5.0 - safeMag) * 2.0;
                    sprite.scale.set(baseSize * pulseScale, baseSize * pulseScale, 1);
                    
                    // Pulsing opacity
                    sprite.material.opacity = 0.8 + Math.sin(time * 0.005) * 0.2;
                }
                return;
            }

            // Planets & DSOs visibility is toggled by isShowSolarSystem and isShowDsos
            if (star.isPlanet) {
                sprite.visible = isShowSolarSystem;
                return;
            }
            if (star.isDSO) {
                sprite.visible = isShowDsos;
                return;
            }

            // Normal catalog stars magnitude culling
            const isHighlighted = (selectedStar && selectedStar.id === star.id) || (hoveredStar && hoveredStar.id === star.id);
            if (star.mag > visibleMagLimit && !isHighlighted) {
                sprite.visible = false;
                if (star.labelEl) star.labelEl.style.display = 'none';
            } else {
                sprite.visible = true;

                // Adjust sprite size based on magnitude & zoom
                // Brighter stars (lower magnitude) are larger
                // Sanitize magnitude to prevent infinite scale / NaN poisoning
                let safeMag = star.mag;
                if (isNaN(safeMag) || safeMag === null || safeMag === undefined) safeMag = 12.0;

                const normMag = (6.5 - safeMag) / 8.0; // [0, 1]
                const baseSize = 0.6 + normMag * 2.8; // size range [0.6, 3.4]
                
                // Scale down slightly when zoomed in to keep them sharp, like Stellarium
                const zoomScale = Math.max(0.4, Math.min(1.0, fov / 75));
                const finalSize = baseSize * zoomScale;
                
                sprite.scale.set(finalSize, finalSize, 1);
                sprite.material.opacity = 0.25 + normMag * 0.75;
            }
        });

        // 3. Interpolate camera position during "Fly-To" animation
        if (isFlying) {
            const elapsed = time - flyStartTime;
            const t = Math.min(1.0, elapsed / flyDuration);
            
            // Smooth easing function (cubic ease-out)
            const ease = 1 - Math.pow(1 - t, 3);
            
            // Dynamically calculate target position based on rotation to prevent rotation drift / off-center
            let targetRa = 0;
            let targetDec = 0;
            if (flyTargetStar) {
                targetRa = flyTargetStar.ra;
                targetDec = flyTargetStar.dec;
            } else if (flyTargetConstellation) {
                targetRa = flyTargetConstellation.ra;
                targetDec = flyTargetConstellation.dec;
            }
            const basePos = raDecToVector3(targetRa, targetDec);
            basePos.applyEuler(celestialSphereGroup.rotation);
            flyTargetCameraPos.copy(basePos).normalize().multiplyScalar(-0.05);

            camera.position.lerpVectors(flyStartCameraPos, flyTargetCameraPos, ease);
            camera.lookAt(0, 0, 0);

            if (t >= 1.0) {
                isFlying = false;
                controls.enabled = true;
                
                // Sync OrbitControls internally with new camera position instantly without damping lag
                const prevDamping = controls.enableDamping;
                controls.enableDamping = false;
                controls.update();
                controls.enableDamping = prevDamping;
            }
        } else {
            controls.update();
        }

        // 4. Project 3D coordinate elements onto 2D screen overlays (Labels & Target Ring)
        updateScreenOverlays();

        renderer.render(scene, camera);
    } catch (e) {
        console.error("CRITICAL error in animate loop:", e);
        window.animateError = e.message + "\n" + e.stack;
    }
}

// Custom alert modal helper
function showCustomAlert(message) {
    const alertModal = document.getElementById('alert-modal');
    const alertMessage = document.getElementById('alert-modal-message');
    if (alertModal && alertMessage) {
        alertMessage.innerText = message;
        alertModal.classList.remove('hidden');
    }
}

// Lazy label creator helper to avoid bloat and cache DOM reference
function getOrCreateStarLabelDOM(star) {
    if (star.labelEl) return star.labelEl;
    let el = document.getElementById(`label-${star.id}`);
    if (!el) {
        el = document.createElement('div');
        el.className = `star-label ${star.isAdopted ? 'adopted' : ''} ${star.isPlanet ? 'planet' : ''} ${star.isDSO ? 'dso' : ''}`;
        el.id = `label-${star.id}`;
        el.innerText = star.name;
        labelsContainer.appendChild(el);
    }
    star.labelEl = el;
    return el;
}

// Project 3D star coordinates to 2D CSS coordinates on the overlay canvas
function updateScreenOverlays() {
    const widthHalf = window.innerWidth / 2;
    const heightHalf = window.innerHeight / 2;
    const fov = camera.fov;

    // 1. Update Star Labels (Only check active and visible ones)
    const candidates = [];

    starSprites.forEach(sprite => {
        const star = sprite.userData;
        if (!star) return;

        // Skip normal stars that are culled
        if (!sprite.visible) {
            if (star.labelEl) star.labelEl.style.display = 'none';
            return;
        }

        // Determine if this star is allowed to display a label
        let allowed = false;
        let priority = 0;

        if (selectedStar && selectedStar.id === star.id) {
            allowed = true;
            priority = 1000;
        } else if (hoveredStar && hoveredStar.id === star.id) {
            allowed = true;
            priority = 900;
        } else if (star.isPlanet) {
            allowed = isShowSolarSystem;
            priority = 800;
        } else if (star.isDSO) {
            allowed = isShowDsos;
            priority = 700;
        } else if (star.isAdopted) {
            allowed = isShowAdoptedStars && (star.isTicked !== false);
            priority = 500 - star.mag;
        } else if (star.mag <= 1.5) {
            allowed = true;
            priority = 600;
        }

        if (allowed) {
            tempV.copy(sprite.position);
            tempV.applyEuler(celestialSphereGroup.rotation);
            tempV.project(camera);

            if (tempV.z <= 1 && tempV.x >= -1.05 && tempV.x <= 1.05 && tempV.y >= -1.05 && tempV.y <= 1.05) {
                const x = (tempV.x * widthHalf) + widthHalf;
                const y = -(tempV.y * heightHalf) + heightHalf;
                candidates.push({
                    star,
                    x,
                    y,
                    priority
                });
            } else {
                if (star.labelEl) star.labelEl.style.display = 'none';
            }
        } else {
            if (star.labelEl) star.labelEl.style.display = 'none';
        }
    });

    // Sort candidates by priority descending
    candidates.sort((a, b) => b.priority - a.priority);

    const placed = [];
    const minDistX = 85;
    const minDistY = 22;

    candidates.forEach(cand => {
        let overlap = false;
        for (const p of placed) {
            if (Math.abs(cand.x - p.x) < minDistX && Math.abs(cand.y - p.y) < minDistY) {
                overlap = true;
                break;
            }
        }

        const label = getOrCreateStarLabelDOM(cand.star);
        if (overlap) {
            label.style.display = 'none';
        } else {
            label.style.left = `${cand.x}px`;
            label.style.top = `${cand.y}px`;
            label.style.transform = 'translate(-50%, -100%)';
            label.style.visibility = 'visible';
            label.style.display = 'block';
            placed.push({ x: cand.x, y: cand.y });
        }
    });

    // 2. Update Constellation Labels (At center of constellation)
    if (isConstLabelsOn) {
        // Project and position constellation labels dynamically based on line coordinates
        constellationLinesData.features.forEach(feature => {
            const abbrev = feature.id;
            const label = document.getElementById(`label-const-${abbrev}`);
            if (!label) return;

            // Compute center of constellation from coordinates
            let avgRa = 0;
            let avgDec = 0;
            let count = 0;
            const geom = feature.geometry;
            const linesToDraw = geom.type === 'MultiLineString' ? geom.coordinates : [geom.coordinates];
            
            linesToDraw.forEach(line => {
                line.forEach(pt => {
                    let ra = pt[0];
                    if (ra < 0) ra += 360;
                    avgRa += ra;
                    avgDec += pt[1];
                    count++;
                });
            });

            if (count > 0) {
                tempV.copy(raDecToVector3(avgRa / count, avgDec / count));
                tempV.applyEuler(celestialSphereGroup.rotation);
                tempV.project(camera);

                if (tempV.z <= 1 && tempV.x >= -1.05 && tempV.x <= 1.05 && tempV.y >= -1.05 && tempV.y <= 1.05) {
                    const x = (tempV.x * widthHalf) + widthHalf;
                    const y = -(tempV.y * heightHalf) + heightHalf;

                    // Collision check: check if it overlaps with any star or constellation label in 'placed'
                    let overlap = false;
                    const constMinDistX = 100; // slightly wider for constellation names
                    const constMinDistY = 30;

                    for (const p of placed) {
                        if (Math.abs(x - p.x) < constMinDistX && Math.abs(y - p.y) < constMinDistY) {
                            overlap = true;
                            break;
                        }
                    }

                    if (overlap) {
                        label.style.visibility = 'hidden';
                        label.style.display = 'none';
                    } else {
                        label.style.left = `${x}px`;
                        label.style.top = `${y}px`;
                        label.style.transform = 'translate(-50%, -50%)';
                        label.style.visibility = 'visible';
                        label.style.display = 'block';
                        // Record placed location to prevent other constellation labels or elements from overlapping
                        placed.push({ x, y });
                    }
                } else {
                    label.style.visibility = 'hidden';
                    label.style.display = 'none';
                }
            } else {
                label.style.visibility = 'hidden';
                label.style.display = 'none';
            }
        });
    } else {
        document.querySelectorAll('.star-label.constellation').forEach(el => {
            el.style.visibility = 'hidden';
            el.style.display = 'none';
        });
    }

    // 3. Project Cardinal Labels (N, E, S, W) on the horizon
    if (isGridOn) {
        const CARDINAL_POINTS = [
            { name: 'N', ra: 0, dec: 0 },
            { name: 'E', ra: 90, dec: 0 },
            { name: 'S', ra: 180, dec: 0 },
            { name: 'W', ra: 270, dec: 0 }
        ];
        CARDINAL_POINTS.forEach(pt => {
            const el = document.getElementById(`cardinal-${pt.name}`);
            if (!el) return;

            tempV.copy(raDecToVector3(pt.ra, pt.dec));
            tempV.applyEuler(celestialSphereGroup.rotation);
            tempV.project(camera);

            if (tempV.z <= 1 && tempV.x >= -1.05 && tempV.x <= 1.05 && tempV.y >= -1.05 && tempV.y <= 1.05) {
                const x = (tempV.x * widthHalf) + widthHalf;
                const y = -(tempV.y * heightHalf) + heightHalf;
                el.style.left = `${x}px`;
                el.style.top = `${y}px`;
                el.style.display = 'block';
            } else {
                el.style.display = 'none';
            }
        });
    } else {
        document.querySelectorAll('.cardinal-label').forEach(el => el.style.display = 'none');
    }

    // 4. Update Target Ring position on selected star
    if (selectedStar) {
        const sprite = starSprites.find(s => s.userData.id === selectedStar.id);
        if (sprite) {
            tempV.copy(sprite.position);
            tempV.applyEuler(celestialSphereGroup.rotation);
            tempV.project(camera);

            if (tempV.z <= 1) {
                const x = (tempV.x * widthHalf) + widthHalf;
                const y = -(tempV.y * heightHalf) + heightHalf;
                
                targetRing.style.left = `${x}px`;
                targetRing.style.top = `${y}px`;
                targetRing.style.display = 'block';
            } else {
                targetRing.style.display = 'none';
            }
        }
    }
}

// Initialize App
init();
