// Server and prompt checks with a stand-in for the model.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { buildRequest, readReply } from '../server/prompt.mjs';

const page = {
  type: 'form', title: 'Permit',
  controls: [
    { id: 'c1', kind: 'select', label: 'State', value: 'Goa', options: ['Goa', 'Kerala'] },
    { id: 'c2', kind: 'group', label: 'Food', open: false },
    { id: 'c3', kind: 'text', label: 'Name', value: '' },
    { id: 'c4', kind: 'user', label: 'Proceed' },
    { id: 'c5', kind: 'check', label: 'News', value: 'off', disabled: true },
  ],
};
const ask = { page, messages: [{ role: 'user', text: 'I am in Kochi' }] };

test('only real, enabled controls are offered as moves', () => {
  const { format } = buildRequest(ask);
  assert.deepEqual(format.anyOf.map((m) => m.properties.id.const), ['c1', 'c2', 'c3', 'done']);
  assert.deepEqual(format.anyOf[0].properties.value.enum, ['Kerala']);
});
test('a group that was already opened is not offered again', () => {
  const { format } = buildRequest({ ...ask, done: ['open Food'] });
  assert.ok(!format.anyOf.some((m) => m.properties.id.const === 'c2'));
});
test('replies outside the allowed moves are rejected', () => {
  assert.deepEqual(readReply(ask, '{"left":"","id":"c1","value":"Kerala"}').move, { id: 'c1', value: 'Kerala' });
  for (const bad of ['{"id":"c4","value":"open"}', '{"id":"c1","value":"Mars"}', '{"id":"c5","value":"on"}', '{"id":"c99","value":"x"}', 'not json'])
    assert.throws(() => readReply(ask, bad));
});
test('an article answer keeps only a section that exists', () => {
  const article = { page: { type: 'article', title: 'Tides', titles: ['Moon'], sections: [{ id: 's1', title: 'Moon', text: 'x' }] } };
  assert.equal(readReply(article, '{"say":"a","section":"s1"}').section, 's1');
  assert.equal(readReply(article, '{"say":"a","section":"none"}').section, null);
});

test('the server answers the extension and refuses web pages', async (t) => {
  const model = createServer((req, res) => res.end(JSON.stringify(
    req.url === '/api/chat' ? { message: { content: '{"left":"","id":"c1","value":"Kerala"}' } } : { models: [] })));
  await new Promise((r) => model.listen(0, '127.0.0.1', r));
  const port = 18000 + (process.pid % 2000);
  const child = spawn(process.execPath, [path.join(import.meta.dirname, '../server/index.mjs')], {
    env: { ...process.env, WEB2CHAT_PORT: port, WEB2CHAT_OLLAMA_URL: `http://127.0.0.1:${model.address().port}` },
  });
  t.after(() => { child.kill(); model.close(); });
  const post = (url, origin, body = {}) => fetch(`http://127.0.0.1:${port}${url}`, { method: 'POST', headers: origin ? { origin } : {}, body: JSON.stringify(body) });
  const mine = 'chrome-extension://abc';
  let health;
  for (let i = 0; i < 50 && health?.state !== 'ready'; i++) {
    await new Promise((r) => setTimeout(r, 100));
    health = await post('/health', mine).then((r) => r.json(), () => null);
  }
  assert.equal(health.state, 'ready');
  assert.deepEqual(await (await post('/chat', mine, ask)).json(), { say: '', move: { id: 'c1', value: 'Kerala' } });
  assert.equal((await post('/chat', 'https://example.com', ask)).status, 403);
  assert.equal((await post('/chat', null, ask)).status, 403);
  assert.equal((await post('/chat', mine, { page: 'x'.repeat(400_000) })).status, 413);
});
