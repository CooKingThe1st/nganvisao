const VAULT_KEY = 'vgc_admin_vault_v1';
const MAX_SLOTS = 12;

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function verifyPasscode(request, env) {
  const expected = env?.ADMIN_PASSCODE || 'iloveuet';
  const provided = request.headers.get('X-Admin-Passcode') || '';
  if (!provided || provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

async function readVault(kv) {
  const raw = await kv.get(VAULT_KEY);
  if (!raw) return { updatedAt: null, slots: [] };
  try {
    const parsed = JSON.parse(raw);
    return {
      updatedAt: parsed.updatedAt || null,
      slots: Array.isArray(parsed.slots) ? parsed.slots : [],
    };
  } catch {
    return { updatedAt: null, slots: [] };
  }
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  // Always check passcode first so unauthorized callers cannot probe storage
  if (!verifyPasscode(request, env)) {
    return jsonResponse({ ok: false, code: 'UNAUTHORIZED', error: 'Invalid admin passcode.' }, 401);
  }

  const kv = env?.VGC_TEAMS_KV;
  if (!kv) {
    return jsonResponse(
      {
        ok: false,
        code: 'KV_NOT_BOUND',
        error: 'Cloudflare KV binding VGC_TEAMS_KV is not configured on this Pages project yet.',
      },
      503
    );
  }

  if (request.method === 'GET') {
    const vault = await readVault(kv);
    return jsonResponse({
      ok: true,
      storage: 'cloudflare-kv',
      updatedAt: vault.updatedAt,
      slots: vault.slots,
    });
  }

  if (request.method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ ok: false, error: 'Invalid JSON body.' }, 400);
    }

    const vault = await readVault(kv);
    const now = new Date().toISOString();

    if (body.action === 'delete') {
      const targetId = String(body.slotId || '');
      vault.slots = vault.slots.filter((s) => s.id !== targetId);
      vault.updatedAt = now;
      await kv.put(VAULT_KEY, JSON.stringify(vault));
      return jsonResponse({ ok: true, storage: 'cloudflare-kv', updatedAt: now, slots: vault.slots });
    }

    if (body.action === 'save') {
      const name = String(body.name || 'My VGC Team').trim().slice(0, 48) || 'My VGC Team';
      const myTeam = Array.isArray(body.myTeam) ? body.myTeam.slice(0, 6) : [];
      const oppTeam = Array.isArray(body.oppTeam) ? body.oppTeam.slice(0, 6) : [];
      const slotId = body.slotId ? String(body.slotId) : `team_${Date.now().toString(36)}`;

      const record = {
        id: slotId,
        name,
        updatedAt: now,
        doubles: body.doubles !== false,
        shinyView: Boolean(body.shinyView),
        myTeam,
        oppTeam,
      };

      const existingIdx = vault.slots.findIndex((s) => s.id === slotId || s.name.toLowerCase() === name.toLowerCase());
      if (existingIdx !== -1) {
        record.id = vault.slots[existingIdx].id;
        vault.slots[existingIdx] = record;
      } else {
        vault.slots.unshift(record);
        if (vault.slots.length > MAX_SLOTS) {
          vault.slots = vault.slots.slice(0, MAX_SLOTS);
        }
      }

      vault.updatedAt = now;
      await kv.put(VAULT_KEY, JSON.stringify(vault));
      return jsonResponse({
        ok: true,
        storage: 'cloudflare-kv',
        savedSlot: record,
        updatedAt: now,
        slots: vault.slots,
      });
    }

    return jsonResponse({ ok: false, error: 'Unsupported action.' }, 400);
  }

  return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405);
}
