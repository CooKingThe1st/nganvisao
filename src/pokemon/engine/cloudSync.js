const CLOUD_ENDPOINT = '/api/vgc/cloud';

async function parseResponse(res) {
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = { ok: false, error: `HTTP ${res.status}` };
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.code || 'ERROR';
    throw err;
  }
  return data;
}

export async function fetchCloudVault(passcode) {
  const res = await fetch(CLOUD_ENDPOINT, {
    method: 'GET',
    headers: {
      'X-Admin-Passcode': passcode,
    },
  });
  return parseResponse(res);
}

export async function saveCloudSlot(passcode, { slotId, name, myTeam, oppTeam, doubles, shinyView }) {
  const res = await fetch(CLOUD_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Passcode': passcode,
    },
    body: JSON.stringify({
      action: 'save',
      slotId,
      name,
      myTeam,
      oppTeam,
      doubles,
      shinyView,
    }),
  });
  return parseResponse(res);
}

export async function deleteCloudSlot(passcode, slotId) {
  const res = await fetch(CLOUD_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Passcode': passcode,
    },
    body: JSON.stringify({
      action: 'delete',
      slotId,
    }),
  });
  return parseResponse(res);
}
