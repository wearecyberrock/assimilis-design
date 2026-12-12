#!/usr/bin/env node
/**
 * Assimilis Design MCP server (JSON-RPC 2.0 over stdio, no extra dependencies).
 *
 * This is the whole product: Assimilis Design runs as an MCP server only. It starts the
 * design daemon headless on first use (http://127.0.0.1:4181), generates designs with
 * models from Assimilis (/api/public/assimilis/v1), and exports PNG/PDF/PPTX/HTML.
 * Clients: Hermes inside Assimilis, Claude Code, Codex, Antigravity, any MCP host.
 * Logs go to stderr only; stdout carries protocol messages.
 */
import readline from 'node:readline';
import { TOOLS } from './lib/tools.mjs';

const VERSION = '2.0.0';
const BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));
const LISTED = TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));

async function handleMessage(msg) {
  if (!msg || typeof msg !== 'object' || typeof msg.method !== 'string') {
    return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
  }
  if (!Object.prototype.hasOwnProperty.call(msg, 'id')) return null; // notification
  const { id, method, params = {} } = msg;
  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: params.protocolVersion || '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'assimilis-design', version: VERSION },
        instructions: 'Design tools for Assimilis. For a new design call generate_design with the user\'s brief, then export_png / export_pdf / export_pptx. Every result gives preview_url (show it to the user or on the World canvas) and local paths.',
      },
    };
  }
  if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
  if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: LISTED } };
  if (method === 'tools/call') {
    const tool = BY_NAME.get(params?.name);
    if (!tool) return { jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${params?.name}` } };
    try {
      const out = await tool.handler(params?.arguments || {});
      return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out, isError: false } };
    } catch (err) {
      const payload = { error: err?.message || String(err) };
      process.stderr.write(`[assimilis-design] ${params?.name} failed: ${payload.error}\n`);
      return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(payload) }], structuredContent: payload, isError: true } };
    }
  }
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
}

// Answer requests concurrently; exit only after every pending answer is written.
const pending = new Set();
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  const job = (async () => {
    let resp;
    try {
      resp = await handleMessage(JSON.parse(trimmed));
    } catch (err) {
      resp = { jsonrpc: '2.0', id: null, error: { code: -32700, message: `Parse error: ${err.message}` } };
    }
    if (resp !== null) process.stdout.write(JSON.stringify(resp) + '\n');
  })();
  pending.add(job);
  job.finally(() => pending.delete(job));
});
rl.on('close', async () => {
  await Promise.allSettled([...pending]);
  // Let Node exit on its own once open sockets close: calling process.exit() while fetch
  // sockets are still closing trips a libuv assertion on Windows. The unref'd timer only
  // fires if something keeps the loop alive.
  process.exitCode = 0;
  setTimeout(() => process.exit(0), 5000).unref();
});
