// Server and prompt checks with a stand-in for the model.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { answerDirectly, buildRequest, readReply } from '../server/prompt.mjs';
import { narrow } from '../server/ranges.mjs';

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

const picks = (body) => buildRequest(body).format.anyOf.flatMap((m) => m.properties.move.enum ?? m.properties.move.const);
const pick = (move, because = 'Kochi', more = {}) => readReply(ask, JSON.stringify({ because, move, ...more }));

test('only real, enabled controls are offered as moves', () => {
  assert.deepEqual(picks(ask), ['write in Name', 'State = Kerala', 'open Food', 'ask', 'finished']);
});
test('a control already used for this request is not offered again', () => {
  assert.deepEqual(picks({ ...ask, done: [{ id: 'c1', text: '' }, { id: 'c2', text: '' }] }), ['write in Name', 'ask', 'finished']);
});
test('replies outside the allowed moves are rejected', () => {
  assert.deepEqual(pick('State = Kerala').move, { id: 'c1', value: 'Kerala' });
  for (const bad of ['open Proceed', 'State = Mars', 'tick News', 'State = Goa']) assert.throws(() => pick(bad));
  assert.throws(() => readReply(ask, 'not json'));
});
test('a choice that does not rest on the person\'s own words becomes a question', () => {
  const guess = pick('State = Kerala', 'lives in Kerala');
  assert.equal(guess.move, null);
  assert.match(guess.say, /don't want to guess.*State/);
  assert.equal(pick('write in Name', '', { text: 'Asha' }).move, null);
});
test('it stays inside the group it opened and then stops without asking the model', () => {
  const group = (id, label, open, inside) => ({ id, kind: 'group', label, open, inside });
  const bands = { id: 'g1', kind: 'choice', label: '', inside: 'Cafe', value: '', options: ['up to 1 Cr', 'more than 1 Cr'] };
  const form = { type: 'form', title: '', controls: [group('a', 'Food', true), group('b', 'Cafe', true, 'Food'), bands, group('c', 'Hotel', false, 'Food'), { id: 'x', kind: 'user', label: 'Proceed' }] };
  const done = [{ id: 'a', text: '' }, { id: 'b', text: '' }];
  const cafe = (words) => ({ page: form, messages: [{ role: 'user', text: words }], done });
  assert.deepEqual(picks(cafe('cafe, 80 lakh')), ['Cafe = up to 1 Cr', 'ask', 'finished']);
  assert.match(answerDirectly(cafe('a cafe')).say, /Which of these fits Cafe/);
  assert.match(answerDirectly({ ...cafe('cafe, 80 lakh'), done: [...done, { id: 'g1', text: '' }] }).say, /press "Proceed"/);
  assert.equal(answerDirectly(cafe('cafe, 80 lakh')), null);
});
test('finished never claims work that was not done', () => {
  assert.match(pick('finished').say, /nothing to change/);
  const reply = readReply({ ...ask, done: [{ id: 'c1', text: 'x' }] }, '{"because":"","move":"finished"}');
  assert.match(reply.say, /press "Proceed" yourself/);
});
test('amounts are matched to ranges by arithmetic', () => {
  const bands = ['Annual Turnover more than 50 Cr [Central]', 'Annual Turnover more than 1.5 Cr to 50 Cr [State]', 'Annual Turnover upto Rs. 1.5Cr [Registration]'];
  const at = (said) => narrow(bands, '', said).map((b) => bands.indexOf(b));
  for (const [said, want] of [
    ['turnover of 80 lakh', [2]], ['1.5 crore a year', [2]], ['Rs 1,50,00,001', [1]], ['about 2 cr', [1]], ['60 crores', [0]], ['₹12,00,000', [2]],
    ['I have a restaurant', []], ['2 shops in Kochi', []], ['5 lakh a month', []], ['between 1 crore and 3 crore', []],
  ]) assert.deepEqual(at(said), want, said);
  assert.deepEqual(narrow(['Goa', 'Kerala'], '', 'x'), ['Goa', 'Kerala']);
  assert.deepEqual(narrow(['0 to 5 lakh', '5 to 10 lakh', 'Above 10 lakh'], '', '7 lakh'), ['5 to 10 lakh']);
});
test('a corrected amount replaces the earlier one', () => {
  const controls = [{ id: 'g1', kind: 'choice', label: 'Turnover', value: '', options: ['up to 1 Cr', 'more than 1 Cr'] }];
  const messages = [{ role: 'user', text: '80 lakh' }, { role: 'bot', text: 'ok' }, { role: 'user', text: 'sorry, it is 3 crore' }];
  assert.deepEqual(picks({ page: { type: 'form', title: '', controls }, messages }), ['Turnover = more than 1 Cr', 'ask', 'finished']);
});
test('an article answer keeps only a section that exists', () => {
  const article = { page: { type: 'article', title: 'Tides', titles: ['Moon'], sections: [{ id: 's1', title: 'Moon', text: 'x' }] } };
  assert.equal(readReply(article, '{"say":"a","section":"s1"}').section, 's1');
  assert.equal(readReply(article, '{"say":"a","section":"none"}').section, null);
});

test('the server answers the extension and refuses web pages', async (t) => {
  const model = createServer((req, res) => res.end(JSON.stringify(
    req.url === '/api/chat' ? { message: { content: '{"because":"Kochi","move":"State = Kerala"}' } } : { models: [] })));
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
