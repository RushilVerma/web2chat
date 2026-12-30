import assert from 'node:assert/strict';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const root = path.resolve(import.meta.dirname, '..');
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => p && existsSync(p));
export const output = path.join(root, 'tests/output');

/** Starts the installed Chrome with a throwaway profile inside this folder, never the owner's profile. */
export async function start(name) {
  const profile = path.join(root, '.profile', name);
  await rm(profile, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: true, pipe: true, userDataDir: profile,
    enableExtensions: [path.join(root, 'extension')], args: ['--no-first-run', '--lang=en'],
  });
  const extension = [...(await browser.extensions()).values()].find((e) => e.name === 'web2chat');
  if (!extension) throw new Error('The extension did not load');
  const open = async (url, width = 1200, height = 850) => {
    const page = await browser.newPage();
    await page.setViewport({ width, height });
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    await page.goto(url, { waitUntil: 'load', timeout: 45000 });
    return page;
  };
  /** A real toolbar click, which is what grants access to the tab. */
  const click = async (page) => {
    // Straight after launch, Chrome lost about 1 toolbar click in 10. With this pause it lost 0 of 12.
    await new Promise((r) => setTimeout(r, 2000));
    await page.bringToFront();
    await page.triggerExtensionAction(extension);
    await page.waitForSelector('web2chat-layer[data-view]', { timeout: 8000 }).catch(async () => {
      const [worker] = await extension.workers();
      const state = worker
        ? await worker.evaluate(async () => {
            const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
            return { tab: tab?.id, badge: tab && (await chrome.action.getBadgeText({ tabId: tab.id })), listening: chrome.action.onClicked.hasListeners() };
          })
        : 'no background worker';
      throw new Error(`The toolbar click did nothing: ${JSON.stringify(state)}`);
    });
  };
  return { browser, open, click };
}

export async function serve() {
  const server = createServer(async (req, res) => {
    try {
      const body = await readFile(path.join(root, 'tests/pages', path.basename(req.url)));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

/** Helpers that work inside our layer. */
export const layer = {
  text: (page) => page.$eval('web2chat-layer', (h) => h.shadowRoot.querySelector('.scroller').innerText),
  status: (page) => page.$eval('web2chat-layer', (h) => h.shadowRoot.querySelector('.status').textContent),
  view: (page) => page.$eval('web2chat-layer', (h) => h.dataset.view),
  overflow: (page) => page.$eval('web2chat-layer', (h) => { const s = h.shadowRoot.querySelector('.scroller'); return s.scrollWidth - s.clientWidth; }),
  idle: (page) => page.waitForFunction(() => !document.querySelector('web2chat-layer').hasAttribute('data-busy'), { timeout: 8000, polling: 50 }),
  /** Every row with the rows it sits inside, e.g. "Food Services > Hotel". */
  rows: (page) => page.$eval('web2chat-layer', (h) => [...h.shadowRoot.querySelectorAll('.row')].map((r) => {
    const names = [];
    for (let n = r; n; n = n.parentElement.closest('.row')) names.unshift(n.querySelector('.row-title').textContent);
    return names.join(' > ');
  })),
  /** Sends a chat message and waits for the answer. Returns every line in the conversation. */
  async talk(page, text, timeout = 15000) {
    const root = (fn, arg) => page.evaluate(fn, arg);
    await page.waitForFunction(() => !document.querySelector('web2chat-layer').shadowRoot.querySelector('.chat [type=submit]').disabled, { timeout, polling: 100 });
    if (!(await root(() => document.querySelector('web2chat-layer').hasAttribute('data-chat')))) await layer.press(page, 'Chat');
    const box = await page.evaluateHandle(() => document.querySelector('web2chat-layer').shadowRoot.querySelector('.chat textarea'));
    await box.asElement().type(text);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('web2chat-layer').shadowRoot.querySelector('.log').hasAttribute('data-working'), { timeout, polling: 100 });
    return layer.log(page);
  },
  log: (page) => page.$eval('web2chat-layer', (h) => [...h.shadowRoot.querySelectorAll('.log > *')].map((e) => `${e.className}: ${e.innerText}`)),
  async press(page, text) {
    const handle = await page.evaluateHandle((t) => {
      const all = [...document.querySelector('web2chat-layer').shadowRoot.querySelectorAll('button,label.tick,summary,.contents a')];
      return all.find((e) => e.getClientRects().length && e.innerText.trim().startsWith(t));
    }, text);
    const e = handle.asElement();
    if (!e) throw new Error(`Nothing called "${text}" in the optimised view`);
    await e.click();
    await new Promise((r) => setTimeout(r, 30));
    await layer.idle(page);
  },
  async field(page, label) {
    const handle = await page.evaluateHandle((t) => [...document.querySelector('web2chat-layer').shadowRoot.querySelectorAll('label.field')]
      .find((l) => l.innerText.trim().startsWith(t))?.querySelector('input,select,textarea'), label);
    if (!handle.asElement()) throw new Error(`No field called "${label}"`);
    return handle.asElement();
  },
  async choose(page, label, optionText) {
    const e = await layer.field(page, label);
    const value = await e.evaluate((s, t) => [...s.options].find((o) => o.text === t).value, optionText);
    await e.select(value);
    await new Promise((r) => setTimeout(r, 30));
    await layer.idle(page);
  },
};

/** Runs named checks, each in its own browser because only the front tab draws. Three at a time. */
export async function report(tests, limitMs = 40000, workers = 3) {
  const queue = Object.entries(tests);
  let failed = 0;
  const worker = async (n) => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, { url, size = [], run }] = next;
      const began = Date.now();
      let session;
      let error;
      try {
        session = await start(`${process.pid}-${n}`);
        await Promise.race([
          (async () => {
            const page = await session.open(url, ...size);
            await run(page, () => session.click(page));
            assert.deepEqual(page.errors.filter((m) => /web2chat|content\.js/.test(m)), []);
          })(),
          new Promise((_, no) => setTimeout(() => no(new Error(`Took longer than ${limitMs / 1000} s`)), limitMs).unref()),
        ]);
      } catch (e) { error = e; }
      await session?.browser.close().catch(() => {});
      await rm(path.join(root, '.profile', `${process.pid}-${n}`), { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
      const time = `${((Date.now() - began) / 1000).toFixed(1)} s`;
      if (error) failed++;
      console.log(error ? `FAIL  ${name} (${time})\n      ${String(error.stack).split('\n').slice(0, 12).join('\n      ')}` : `ok    ${name} (${time})`);
    }
  };
  await Promise.all(Array.from({ length: workers }, (_, i) => worker(i + 1)));
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exitCode = failed ? 1 : 0;
}
