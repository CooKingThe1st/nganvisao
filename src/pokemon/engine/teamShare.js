import QRCode from 'qrcode';
import { createBuildFromSpecies, getSpecies } from './dexIndex.js';

const EV_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

function packMon(mon) {
  if (!mon || !mon.speciesId) return null;
  const flags = (mon.teraActive ? 1 : 0) | (mon.shiny ? 2 : 0);
  const evs = EV_KEYS.map((k) => Number(mon.evs?.[k]) || 0);
  const ivs = EV_KEYS.map((k) => (mon.ivs?.[k] !== undefined ? Number(mon.ivs[k]) : 31));
  const hasCustomIv = ivs.some((v) => v !== 31);
  const tuple = [
    mon.speciesId,
    Number(mon.level) || 50,
    mon.ability || '',
    mon.item || '',
    mon.teraType || '',
    flags,
    mon.nature || 'Hardy',
    evs,
    (mon.moves || []).filter(Boolean).slice(0, 4),
  ];
  if (hasCustomIv) tuple.push(ivs);
  return tuple;
}

function unpackMon(tuple) {
  if (!Array.isArray(tuple) || !tuple[0]) return null;
  const sp = getSpecies(tuple[0]);
  if (!sp) return null;
  const flags = Number(tuple[5]) || 0;
  const evArr = Array.isArray(tuple[7]) ? tuple[7] : [0, 0, 0, 0, 0, 0];
  const ivArr = Array.isArray(tuple[9]) ? tuple[9] : [31, 31, 31, 31, 31, 31];
  const evs = {};
  const ivs = {};
  EV_KEYS.forEach((k, i) => {
    evs[k] = Number(evArr[i]) || 0;
    ivs[k] = ivArr[i] !== undefined ? Number(ivArr[i]) : 31;
  });

  return createBuildFromSpecies(sp, {
    level: Number(tuple[1]) || 50,
    ability: tuple[2] || sp.ab[0] || '',
    item: tuple[3] || '',
    teraType: tuple[4] || sp.types[0] || 'Normal',
    teraActive: Boolean(flags & 1),
    shiny: Boolean(flags & 2),
    nature: tuple[6] || 'Hardy',
    evs,
    ivs,
    moves: Array.isArray(tuple[8]) ? tuple[8].slice(0, 4) : [],
  });
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64) {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function deflateBytes(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const buf = await new Response(cs.readable).arrayBuffer();
  return new Uint8Array(buf);
}

async function inflateBytes(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser does not support DecompressionStream');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * Encodes team state into a compact shareable URL string (`https://.../pokemon/#team=z...`).
 */
export async function buildShareUrl({ myTeam, oppTeam, doubles = true, shinyView = false, includeOpp = false }) {
  const payload = {
    v: 1,
    d: doubles ? 1 : 0,
    s: shinyView ? 1 : 0,
    m: (myTeam || []).map(packMon),
  };
  if (includeOpp && (oppTeam || []).some(Boolean)) {
    payload.o = (oppTeam || []).map(packMon);
  }

  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  let token = '';
  try {
    const compressed = await deflateBytes(jsonBytes);
    if (compressed && compressed.length < jsonBytes.length) {
      token = `z.${bytesToBase64Url(compressed)}`;
    }
  } catch {
    // fallback to uncompressed
  }
  if (!token) {
    token = `u.${bytesToBase64Url(jsonBytes)}`;
  }

  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  return `${baseUrl}#team=${token}`;
}

/**
 * Decodes a `#team=...` hash (or full URL) back into team arrays + flags.
 */
export async function decodeShareToken(rawHashOrUrl) {
  if (!rawHashOrUrl) return null;
  const match = String(rawHashOrUrl).match(/(?:^|[#?&])team=([zu]\.[A-Za-z0-9_-]+)/);
  if (!match) return null;

  const token = match[1];
  const mode = token[0];
  const b64 = token.slice(2);
  const rawBytes = base64UrlToBytes(b64);

  const jsonBytes = mode === 'z' ? await inflateBytes(rawBytes) : rawBytes;
  const payload = JSON.parse(new TextDecoder().decode(jsonBytes));

  if (!payload || !Array.isArray(payload.m)) return null;

  const myTeam = payload.m.slice(0, 6).map(unpackMon);
  while (myTeam.length < 6) myTeam.push(null);

  let oppTeam = null;
  if (Array.isArray(payload.o)) {
    oppTeam = payload.o.slice(0, 6).map(unpackMon);
    while (oppTeam.length < 6) oppTeam.push(null);
  }

  return {
    myTeam,
    oppTeam,
    doubles: payload.d !== 0,
    shinyView: Boolean(payload.s),
  };
}

/**
 * Renders a crisp local SVG QR code for any share URL.
 */
export async function generateQrSvg(url) {
  return QRCode.toString(url, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#070b18',
      light: '#ffffff',
    },
  });
}
