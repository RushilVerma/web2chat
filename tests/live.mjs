// Checks the two real sites from the plan. Never presses Proceed or submits anything.
import assert from 'node:assert/strict';
import path from 'node:path';
import { layer, output, report } from './helper.mjs';

const shot = (page, name) => page.screenshot({ path: path.join(output, `${name}.png`) });
const FOSCOS = 'https://foscos.fssai.gov.in/public/fbo/open-eligibility/N';
const WIKI = 'https://en.wikipedia.org/wiki/Food_safety';


const foscos = (name) => async (page, click) => {
  await page.waitForFunction(() => document.querySelector('select')?.options.length > 10, { timeout: 25000 });
  await click();
  await shot(page, `${name}-start`);
  await layer.choose(page, 'Select the state', 'Maharashtra');
  await layer.press(page, 'Food Services');
  await layer.press(page, 'Restaurants');
  await layer.press(page, 'Annual Turnover upto');
  await shot(page, `${name}-chosen`);
  const real = () => page.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()).find((t) => t.startsWith('Food Services')));
  assert.equal(await real(), 'Food Services (1)');
  const rows = await layer.rows(page);
  assert.equal(rows.filter((r) => /^Food Services > [^>]+$/.test(r)).length, 10, rows.join('\n'));
  assert.equal(rows.filter((r) => !r.includes(' > ')).length, 5);
  assert.ok((await layer.overflow(page)) <= 0, 'sideways scrolling');
  await layer.press(page, 'Original');
  await shot(page, `${name}-original`);
  assert.equal(await real(), 'Food Services (1)');
  await layer.press(page, 'Optimised');
  assert.match(await layer.text(page), /Food Services\s+1 chosen/);
};
const article = (name) => async (page, click) => {
  await click();
  await shot(page, name);
  const [ours, theirs] = await page.evaluate(() => {
    const ours = [...document.querySelector('web2chat-layer').shadowRoot.querySelectorAll('section')].map((s) => s.dataset.section);
    const theirs = [...document.querySelectorAll('.mw-parser-output :is(h2,h3,h4)')].map((h) => h.innerText.trim()).filter(Boolean);
    return [ours, theirs];
  });
  console.log(`      ${name}: ${ours.length} sections shown; left out: ${theirs.filter((t) => !ours.includes(t)).join(', ') || 'none'}`);
  assert.deepEqual(ours.slice(1), theirs.filter((t) => ours.includes(t)), 'order differs');
  assert.ok(theirs.filter((t) => !ours.includes(t)).every((t) => /^(References|Notes|Further reading|External links)$/.test(t)));
  assert.ok((await layer.overflow(page)) <= 0, 'sideways scrolling');
  if (name.endsWith('phone')) await layer.press(page, 'Jump to a section');
  await layer.press(page, 'Food recall');
  const top = await page.$eval('web2chat-layer', (h) => h.shadowRoot.querySelector('[data-section="Food recall"]').getBoundingClientRect().top);
  assert.ok(top > 0 && top < 400, `section at ${top}`);
  await layer.press(page, 'Original');
  assert.equal(await layer.view(page), 'original');
};

const phone = [375, 812];
await report({
  'FoSCoS on desktop': { url: FOSCOS, run: foscos('foscos-desktop') },
  'FoSCoS at 375 px': { url: FOSCOS, size: phone, run: foscos('foscos-phone') },
  'Wikipedia on desktop': { url: WIKI, run: article('wikipedia-desktop') },
  'Wikipedia at 375 px': { url: WIKI, size: phone, run: article('wikipedia-phone') },
});
