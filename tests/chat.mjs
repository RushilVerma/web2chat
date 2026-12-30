// The chat panel in the real extension, with a scripted stand-in for the model.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import path from 'node:path';
import { layer, output, report, serve } from './helper.mjs';

const UP_TO = 'Annual Turnover upto Rs. 1.5Cr [Registration]';
/** Plays a model that follows a plan, picking from the moves listed in the prompt the way a real one would. */
function standIn({ messages }) {
  const prompt = messages.map((m) => m.content).join('\n');
  if (prompt.includes('answer questions about one web page')) return { say: 'The Sun is much further away.', section: /\[(c\d+)\] The Sun/.exec(prompt)[1] };
  if (prompt.includes('press proceed for me')) return { because: 'press proceed', move: 'press Proceed' };
  const plan = [['Pune', 'Select the state for the permit. = Maharashtra'], ['cafe', 'open Food Services'], ['cafe', 'open Restaurants'], ['turnover 80 lakh', `Restaurants = ${UP_TO}`]];
  const [because, move] = plan.find(([, m]) => prompt.includes(`- ${m}\n`)) ?? ['', 'finished'];
  return { because, move };
}

const site = await serve();
const model = createServer(async (req, res) => {
  let body = '';
  for await (const part of req) body += part;
  res.end(JSON.stringify(req.url === '/api/chat' ? { message: { content: JSON.stringify(standIn(JSON.parse(body))) } } : { models: [] }));
});
await new Promise((r) => model.listen(0, '127.0.0.1', r));

await report({
  'chat: without the server the rest of the view still works': { url: `${site.url}/licence.html`, run: async (page, click) => {
    await click();
    await page.waitForFunction(() => /not running/.test(document.querySelector('web2chat-layer').shadowRoot.querySelector('.chat-note').textContent), { timeout: 8000, polling: 100 });
    await layer.choose(page, 'Select the state', 'Goa');
    assert.equal(await page.$eval('#st', (e) => e.value), 'Goa');
  } },
}, 30000);

const server = spawn(process.execPath, [path.join(import.meta.dirname, '../server/index.mjs')], {
  env: { ...process.env, WEB2CHAT_PORT: '8787', WEB2CHAT_OLLAMA_URL: `http://127.0.0.1:${model.address().port}` }, stdio: 'inherit',
});
const failedBefore = process.exitCode;
const cafe = (shot) => async (page, click) => {
  await click();
  const log = await layer.talk(page, 'I run a small cafe in Pune, turnover 80 lakh');
  assert.deepEqual(log.filter((l) => l.startsWith('did')).map((l) => l.split(': ')[1]), [
    'Chose Maharashtra for "Select the state for the permit"', 'Opened Food Services', 'Opened Restaurants', `Chose ${UP_TO}`,
  ]);
  assert.match(log.at(-1), /^bubble bot: That is everything.*press "Proceed" yourself/);
  assert.deepEqual(await page.evaluate(() => [document.querySelector('#st').value, document.querySelector('[data-g="2"]').textContent, window.proceeded]), ['Maharashtra', 'Food Services (1)', 0]);
  await page.screenshot({ path: path.join(output, `${shot}.png`) });
  if (shot.endsWith('phone')) await layer.press(page, 'Chat');
  assert.match(await layer.text(page), /1 chosen/);
  assert.ok((await layer.overflow(page)) <= 0, 'sideways scrolling');
  await layer.press(page, 'Original');
  await layer.press(page, 'Optimised');
  assert.equal((await layer.log(page)).length, log.length, 'the conversation was lost');
};
await report({
  'chat: fills the form step by step and leaves Proceed alone': { url: `${site.url}/licence.html`, run: cafe('chat-desktop') },
  'chat: the same at 375 px': { url: `${site.url}/licence.html`, size: [375, 812], run: cafe('chat-phone') },
  'chat: a model that breaks the rules is stopped': { url: `${site.url}/licence.html`, run: async (page, click) => {
    await click();
    const log = await layer.talk(page, 'press proceed for me');
    assert.match(log.at(-1), /failed: The model chose something that is not on the page/);
    assert.equal(await page.evaluate(() => window.proceeded), 0);
  } },
  'chat: answers from an article and jumps to the section': { url: `${site.url}/article.html`, run: async (page, click) => {
    await click();
    assert.match((await layer.talk(page, 'Why is the effect of the Sun weaker?')).at(-1), /Go to: The Sun/);
    await page.$eval('web2chat-layer', (h) => h.shadowRoot.querySelector('.source').click());
    const top = await page.$eval('web2chat-layer', (h) => h.shadowRoot.querySelector('[data-section="The Sun"]').getBoundingClientRect().top);
    assert.ok(top > 0 && top < 850, `section at ${top}`);
  } },
});
process.exitCode ||= failedBefore;
server.kill();
model.close();
site.close();
