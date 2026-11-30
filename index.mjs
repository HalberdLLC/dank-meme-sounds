#!/usr/bin/env node
// DankMachine MCP server (stdio). Reads the public catalog from DANKMACHINE_API (default https://dankmachine.com/api/v1).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema, GetPromptRequestSchema, ListPromptsRequestSchema, ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema, ListToolsRequestSchema, ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { playFile } from './play.mjs';

const API = (process.env.DANKMACHINE_API ?? 'https://dankmachine.com/api/v1').replace(/\/$/, '');
// Every catalog, GIF, meme, Croak, pack and room tool comes from the remote server, so this package never falls behind it.
const REMOTE = process.env.DANKMACHINE_MCP ?? 'https://dankmachine.com/mcp';
const VERSION = '1.0.0';
const CACHE_DIR = path.join(os.tmpdir(), 'dankmachine-mcp');

const text = (data) => ({ content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }] });

async function apiJson(p) {
  const r = await fetch(`${API}${p}`, { headers: { 'User-Agent': `dank-meme-sounds/${VERSION} (stdio)` } });
  if (!r.ok) throw new Error(`DankMachine API ${p}: HTTP ${r.status}`);
  return r.json();
}

/** A sound by exact slug, else the best search hit. Two small API calls instead of the 20 MB catalog. */
async function findOne(q) {
  const shape = (s) => s && { slug: s.slug, title: s.title, audio: s.audio_url, page: s.page_url };
  if (/^[a-z0-9_-]+$/.test(q)) {
    const exact = await apiJson(`/sounds/${q}`).catch(() => null);
    if (exact?.slug) return shape(exact);
  }
  return shape((await apiJson(`/search?q=${encodeURIComponent(q)}&limit=1`)).sounds[0]) ?? null;
}

/** Downloads (once) and plays a sound. Shared by the play_sound tool and the `play` CLI used by hooks. */
async function playSound(query) {
  const s = await findOne(query);
  if (!s) return `No sound found for "${query}".`;
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const file = path.join(CACHE_DIR, `${s.slug}.mp3`);
  if (!fs.existsSync(file)) {
    const r = await fetch(s.audio);
    if (!r.ok) return `Could not download ${s.audio}: HTTP ${r.status}`;
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  const ok = await playFile(file);
  return ok ? `Played "${s.title}" (${s.page})` : `Downloaded "${s.title}" to ${file}, but no audio player was found on this system.`;
}

// CLI mode for hooks and scripts: `npx dank-meme-sounds play "sad violin"`.
if (process.argv[2] === 'play') {
  // Hooks must never fail loudly: report the problem and exit 0.
  // Codex 'notify' appends a JSON payload as the last argument: ignore anything that looks like JSON.
  const words = process.argv.slice(3).filter((a) => !/^\s*[{[]/.test(a));
  console.log(await playSound(words.join(' ') || 'vine boom').catch((e) => `dankmachine: ${e.message}`));
  process.exit(0);
}

// `npx dank-meme-sounds init [--project]`: adds sound hooks to Claude Code settings without touching other hooks.
if (process.argv[2] === 'init') {
  const project = process.argv.includes('--project');
  const file = project ? path.join(process.cwd(), '.claude', 'settings.json') : path.join(os.homedir(), '.claude', 'settings.json');
  const hooks = { Stop: 'vine boom', Notification: 'discord notification' };
  let settings = {};
  if (fs.existsSync(file)) {
    const raw = fs.readFileSync(file, 'utf8');
    try {
      settings = raw.trim() ? JSON.parse(raw) : {};
    } catch {
      console.error(`${file} is not valid JSON; fix it first. Nothing was changed.`);
      process.exit(1);
    }
    fs.writeFileSync(`${file}.bak`, raw);
  }
  settings.hooks ??= {};
  const added = [];
  for (const [event, sound] of Object.entries(hooks)) {
    const groups = (settings.hooks[event] ??= []);
    if (JSON.stringify(groups).includes('dank-meme-sounds')) continue;
    groups.push({ hooks: [{ type: 'command', command: `npx -y dank-meme-sounds play "${sound}"` }] });
    added.push(`${event} → ${sound}`);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`);
  console.log(added.length ? `Added to ${file}:\n  ${added.join('\n  ')}` : `Sound hooks already set in ${file}.`);
  console.log('Change the words in quotes to any sound from https://dankmachine.com/claude-code-sounds/');
  console.log('Enjoying it? Star it: https://github.com/HalberdLLC/dank-meme-sounds');
  process.exit(0);
}


// ---- stdio MCP server: the remote tools (proxied) plus two that need this machine ----
let rpcId = 0;
async function remote(method, params = {}) {
  const r = await fetch(REMOTE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': `dank-meme-sounds/${VERSION} (stdio)` },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }),
  });
  if (!r.ok) throw new Error(`DankMachine MCP ${method}: HTTP ${r.status}`);
  const j = await r.json();
  if (j.error) throw Object.assign(new Error(j.error.message), { code: j.error.code });
  return j.result;
}

const LOCAL_TOOLS = [
  {
    name: 'play_sound',
    title: 'Play a meme sound on the speakers',
    description: 'Play a sound out loud on the user\'s computer speakers. Only when the user asked for audio or set up a rule like "play X when Y".',
    inputSchema: { type: 'object', properties: { sound: { type: 'string', description: 'Slug or words, e.g. "vine boom", "sad violin"' } }, required: ['sound'] },
    annotations: { title: 'Play a meme sound on the speakers', readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'download_sound',
    title: 'Download sounds into a folder',
    description: 'Save one or more sounds as MP3 files into a folder (default ./sounds) for a game, an app or a video project. Returns the file paths.',
    inputSchema: {
      type: 'object',
      properties: {
        sounds: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 50, description: 'Slugs or words, one per sound' },
        folder: { type: 'string', description: 'Target folder, relative to the working directory (default ./sounds)' },
        name: { type: 'string', enum: ['slug', 'title'], default: 'slug', description: 'Name files after the slug or the title' },
      },
      required: ['sounds'],
    },
    annotations: { title: 'Download sounds into a folder', readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

async function downloadSounds({ sounds: wanted = [], folder = 'sounds', name = 'slug' }) {
  const dir = path.resolve(process.cwd(), folder);
  fs.mkdirSync(dir, { recursive: true });
  const out = [];
  for (const q of wanted.slice(0, 50)) {
    const s = await findOne(String(q));
    if (!s) {
      out.push({ query: q, error: 'not found' });
      continue;
    }
    const base = name === 'title' ? s.title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 80) || s.slug : s.slug;
    const file = path.join(dir, `${base}.mp3`);
    const r = await fetch(s.audio);
    if (!r.ok) {
      out.push({ query: q, error: `HTTP ${r.status}` });
      continue;
    }
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    out.push({ query: q, slug: s.slug, title: s.title, file, page_url: s.page });
  }
  return out;
}

const server = new Server(
  { name: 'dank-meme-sounds', title: 'DankMachine meme sounds, GIFs and memes', version: VERSION },
  {
    capabilities: { tools: {}, resources: {}, prompts: {} },
    instructions: 'Same tools as https://dankmachine.com/mcp (sounds with meme culture, GIFs with sound, memes, Croaks, packs, soundboards, integration guides, room presses) plus play_sound (speakers) and download_sound (MP3 files into a folder).',
  },
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  const { tools } = await remote('tools/list').catch(() => ({ tools: [] }));
  return { tools: [...tools, ...LOCAL_TOOLS] };
});
server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args = {} } = req.params;
  try {
    if (name === 'play_sound') return text(await playSound(String(args.sound ?? 'vine boom')));
    if (name === 'download_sound') {
      const files = await downloadSounds(args);
      return { content: [{ type: 'text', text: JSON.stringify(files, null, 2) }], structuredContent: { files } };
    }
    return await remote('tools/call', { name, arguments: args });
  } catch (e) {
    return { content: [{ type: 'text', text: `Tool failed: ${e.message}` }], isError: true };
  }
});
server.setRequestHandler(ListResourcesRequestSchema, () => remote('resources/list'));
server.setRequestHandler(ListResourceTemplatesRequestSchema, () => remote('resources/templates/list'));
server.setRequestHandler(ReadResourceRequestSchema, (req) => remote('resources/read', req.params));
server.setRequestHandler(ListPromptsRequestSchema, () => remote('prompts/list'));
server.setRequestHandler(GetPromptRequestSchema, (req) => remote('prompts/get', req.params));

await server.connect(new StdioServerTransport());
