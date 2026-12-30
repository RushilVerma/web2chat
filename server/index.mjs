// Local bridge between the extension and an Ollama model. Listens on this computer only.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { answerDirectly, buildRequest, readReply } from './prompt.mjs';

const PORT = Number(process.env.WEB2CHAT_PORT ?? 8787);
const MODEL = process.env.WEB2CHAT_MODEL ?? 'qwen3.5:4b';
// Not Ollama's usual port, so another Ollama on this computer is left alone.
const OLLAMA = process.env.WEB2CHAT_OLLAMA_URL ?? 'http://127.0.0.1:11436';
const CONTEXT = Number(process.env.WEB2CHAT_CONTEXT ?? 8192);
const MAX_BODY = 300_000;

let state = 'loading'; // then 'ready', or 'error' with a reason
let reason = '';
let child;

const options = { temperature: 0, num_ctx: CONTEXT, num_predict: 500 };

async function ollama(path, body, signal) {
  const res = await fetch(OLLAMA + path, body ? { method: 'POST', body: JSON.stringify(body), signal } : { signal });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error ?? `Ollama answered ${res.status}`);
  return data;
}

async function prepare() {
  const answers = () => ollama('/api/tags', null, AbortSignal.timeout(2000)).then(() => true, () => false);
  if (!(await answers())) {
    console.log(`Starting Ollama at ${OLLAMA}`);
    child = spawn('ollama', ['serve'], { env: { ...process.env, OLLAMA_HOST: new URL(OLLAMA).host }, stdio: 'ignore', windowsHide: true });
    child.on('error', () => { reason = 'Ollama is not installed.'; });
    for (let i = 0; i < 30 && !reason && !(await answers()); i++) await new Promise((r) => setTimeout(r, 500));
    if (reason) throw new Error(reason);
  }
  console.log(`Loading ${MODEL}. The first time can take a few minutes.`);
  const began = Date.now();
  await ollama('/api/generate', { model: MODEL, keep_alive: '60m', options });
  console.log(`Ready after ${Math.round((Date.now() - began) / 1000)} s`);
}

async function chat(body, signal) {
  if (state !== 'ready') throw new Error(state === 'loading' ? 'The model is still loading.' : reason);
  const direct = answerDirectly(body);
  if (direct) return direct;
  const request = buildRequest(body);
  const data = await ollama('/api/chat', { model: MODEL, stream: false, think: false, keep_alive: '60m', options, ...request }, signal);
  return readReply(body, data.message.content);
}

const server = createServer(async (req, res) => {
  const send = (status, data) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
  // Web pages cannot fake these headers, so only a browser extension gets through.
  if (!/^(chrome|moz)-extension:\/\//.test(req.headers.origin ?? '') || !/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host ?? ''))
    return send(403, { error: 'Only the browser extension can use this.' });
  if (req.method !== 'POST') return send(405, { error: 'Use POST.' });
  if (req.url === '/health') return send(200, { state, reason, model: MODEL });
  if (req.url !== '/chat') return send(404, { error: 'Not found.' });

  const gone = new AbortController();
  res.on('close', () => gone.abort());
  try {
    let raw = '';
    for await (const part of req) if ((raw += part).length > MAX_BODY) return send(413, { error: 'That page is too large for the chat.' });
    send(200, await chat(JSON.parse(raw), gone.signal));
  } catch (e) {
    if (!gone.signal.aborted) send(500, { error: e.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`web2chat server on http://127.0.0.1:${PORT}`);
  prepare().then(() => { state = 'ready'; }, (e) => { state = 'error'; reason = e.message; console.error(`Could not load the model: ${reason}`); });
});
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Is the server already running?` : e.message); process.exit(1); });

// Only stops the Ollama this script started.
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { child?.kill(); process.exit(0); });
