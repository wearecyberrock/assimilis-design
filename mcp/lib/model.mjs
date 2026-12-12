// Models come only from Assimilis: its OpenAI-compatible provider at /api/public/assimilis/v1.
// The key is read at call time from the environment or from Assimilis's own settings file.
// It is never written into this repository.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const ASSIMILIS_BASE = (process.env.ASSIMILIS_PROVIDER_URL || 'http://127.0.0.1:8780/api/public/assimilis/v1').replace(/\/+$/, '');

function keyFileCandidates() {
  const out = [];
  if (process.env.ASSIMILIS_PROVIDER_KEY_FILE) out.push(process.env.ASSIMILIS_PROVIDER_KEY_FILE);
  if (process.env.ASSIMILIS_STATE_DIR) out.push(path.join(process.env.ASSIMILIS_STATE_DIR, 'assimilis-provider-key.json'));
  if (process.env.ASSIMILIS_HOME) out.push(path.join(process.env.ASSIMILIS_HOME, 'data', 'home', 'webui', 'assimilis-provider-key.json'));
  out.push(path.join(os.homedir(), 'Desktop', 'Assimilis', 'data', 'home', 'webui', 'assimilis-provider-key.json'));
  out.push(path.join(os.homedir(), '.hermes', 'webui', 'assimilis-provider-key.json'));
  return out;
}

export function providerKey() {
  if (process.env.ASSIMILIS_PROVIDER_KEY) return { key: process.env.ASSIMILIS_PROVIDER_KEY.trim(), source: 'env:ASSIMILIS_PROVIDER_KEY' };
  for (const f of keyFileCandidates()) {
    try {
      const k = JSON.parse(fs.readFileSync(f, 'utf-8'))?.key;
      if (typeof k === 'string' && k.trim()) return { key: k.trim(), source: f };
    } catch {
      /* try the next place */
    }
  }
  return { key: '', source: null };
}

function headers() {
  const { key } = providerKey();
  if (!key) throw new Error('No Assimilis provider key. Set ASSIMILIS_PROVIDER_KEY or start Assimilis once so it writes data/home/webui/assimilis-provider-key.json.');
  return { authorization: `Bearer ${key}`, 'content-type': 'application/json' };
}

export async function listModels() {
  const r = await fetch(`${ASSIMILIS_BASE}/models`, { headers: headers(), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Assimilis /models -> ${r.status}`);
  const data = await r.json();
  return (data.data || []).map((m) => ({ id: m.id, label: m.assimilis_label || m.name || m.id, type: m.assimilis_type || 'text', provider: m.assimilis_provider || m.owned_by }));
}

export async function modelStatus() {
  const { source } = providerKey();
  try {
    const models = await listModels();
    return { url: ASSIMILIS_BASE, key_source: source, reachable: true, models: models.filter((m) => m.type === 'text').length };
  } catch (e) {
    return { url: ASSIMILIS_BASE, key_source: source, reachable: false, error: e.message };
  }
}

/** One non-streaming chat completion. Returns the assistant text and the model that answered. */
export async function chat({ system, user, model = 'auto', maxTokens = 16000, timeoutMs = 600_000 }) {
  const r = await fetch(`${ASSIMILIS_BASE}/chat/completions`, {
    method: 'POST',
    headers: headers(),
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model,
      stream: false,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`Assimilis chat -> ${r.status}: ${text.slice(0, 400)}`);
  const data = JSON.parse(text);
  const content = data?.choices?.[0]?.message?.content;
  const out = Array.isArray(content) ? content.map((c) => c.text || '').join('') : String(content || '');
  if (!out.trim()) throw new Error('Assimilis returned an empty answer.');
  return { text: out, model: data.model || model, usage: data.usage || null };
}
