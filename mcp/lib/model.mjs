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

/** Designs are written as HTML/SVG code, so they need a text model. Plain "auto" reads the brief, and a picture-heavy
 * brief ("flat vector illustration, glowing planet") gets routed to an image model; "auto:general" is the model set in
 * Assimilis's Settings. ASSIMILIS_DESIGN_MODEL overrides it. */
export const DEFAULT_MODEL = process.env.ASSIMILIS_DESIGN_MODEL || 'auto:general';

/** One chat completion, streamed: text arrives as it is written, so a long deck never hits Node fetch's 300 s
 * wait-for-headers limit. Returns the assistant text and the model that answered. */
export async function chat({ system, user, model = DEFAULT_MODEL, maxTokens = 16000, timeoutMs = 600_000 }) {
  if (!model || /^(assimilis-)?auto$/i.test(String(model).trim())) model = DEFAULT_MODEL;
  const r = await fetch(`${ASSIMILIS_BASE}/chat/completions`, {
    method: 'POST',
    headers: headers(),
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model,
      stream: true,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });
  if (!r.ok) throw new Error(`Assimilis chat -> ${r.status}: ${(await r.text()).slice(0, 400)}`);
  let out = '';
  let answered = model;
  let usage = null;
  const take = (line) => {
    if (!line.startsWith('data:')) return;
    const raw = line.slice(5).trim();
    if (!raw || raw === '[DONE]') return;
    let frame;
    try { frame = JSON.parse(raw); } catch { return; }
    if (frame.error) throw new Error(`Assimilis chat: ${JSON.stringify(frame.error).slice(0, 400)}`);
    if (frame.model) answered = frame.model;
    if (frame.usage) usage = frame.usage;
    const piece = frame?.choices?.[0]?.delta?.content ?? frame?.choices?.[0]?.message?.content;
    if (typeof piece === 'string') out += piece;
  };
  if ((r.headers.get('content-type') || '').includes('text/event-stream')) {
    const decoder = new TextDecoder();
    let buf = '';
    for await (const chunk of r.body) {
      buf += decoder.decode(chunk, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) { take(buf.slice(0, nl).trim()); buf = buf.slice(nl + 1); }
    }
    take(buf.trim());
  } else {
    const data = JSON.parse(await r.text());
    const content = data?.choices?.[0]?.message?.content;
    out = Array.isArray(content) ? content.map((c) => c.text || '').join('') : String(content || '');
    answered = data.model || model;
    usage = data.usage || null;
  }
  const failed = out.match(/^\s*\[Error: ([^\]]*)\]\s*$/);
  if (failed) throw new Error(`Assimilis chat: ${failed[1]}`);
  if (!out.trim()) throw new Error('Assimilis returned an empty answer.');
  return { text: out, model: answered, usage };
}
