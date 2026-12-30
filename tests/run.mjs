import assert from 'node:assert/strict';
import { layer, report, serve } from './helper.mjs';

const site = await serve();
const at = (file) => `${site.url}/${file}.html`;

async function chooseRestaurants(page) {
  await layer.choose(page, 'Select the state', 'Beta');
  await layer.press(page, 'Food Services');
  await layer.press(page, 'Restaurants');
  await layer.press(page, 'Up to 1.5 Cr');
}

await report({
  'form: choices reach the original page and survive switching': { url: at('form'), run: async (page, click) => {
    await click();
    const first = await layer.text(page);
    assert.match(first, /2 notes from the site/);
    assert.doesNotMatch(first, /DOCUMENTS/);
    await chooseRestaurants(page);
    const real = () => page.evaluate(() => [document.querySelector('#st').value, document.querySelector('[data-g="1"]').textContent, document.querySelectorAll('input:checked').length]);
    assert.deepEqual(await real(), ['B', 'Food Services (1)', 1]);
    assert.match(await layer.text(page), /Food Services\s+1 chosen/);
    assert.deepEqual(await layer.rows(page), ['Maker', 'Food Services', 'Food Services > Restaurants', 'Food Services > Hotel', 'Head Office']);
    await layer.press(page, 'Original');
    assert.equal(await layer.view(page), 'original');
    assert.equal(await page.evaluate(() => document.body.inert), false);
    assert.deepEqual(await real(), ['B', 'Food Services (1)', 1]);
    await page.click('[data-g="0"]'); // the original page is usable again
    await layer.press(page, 'Optimised');
    assert.match(await layer.text(page), /1 chosen/);
    assert.equal(await layer.view(page), 'optimised');
  } },
  'form: Proceed needs a real click': { url: at('form'), size: [375, 800], run: async (page, click) => {
    await click();
    await chooseRestaurants(page);
    await page.$eval('web2chat-layer', (h) => [...h.shadowRoot.querySelectorAll('button')].find((b) => b.innerText === 'Proceed').click());
    await layer.idle(page);
    assert.equal(await page.evaluate(() => window.proceeded), 0);
    assert.match(await layer.status(page), /needs your own click/);
    await layer.press(page, 'Proceed');
    assert.equal(await page.evaluate(() => window.proceeded), 1);
    assert.ok((await layer.overflow(page)) <= 0, 'sideways scrolling at 375 px');
  } },
  'private: secrets are never shown, other fields work': { url: at('private'), run: async (page, click) => {
    await click();
    const html = await page.$eval('web2chat-layer', (h) => h.shadowRoot.innerHTML + [...h.shadowRoot.querySelectorAll('input')].map((i) => i.value).join());
    for (const secret of ['hunter2-secret', '998877', '1234-5678']) assert.ok(!html.includes(secret), `leaked ${secret}`);
    assert.equal(await (await layer.field(page, 'PIN code')).evaluate((e) => e.value), '411001');
    assert.match(await layer.text(page), /the site gives this field no name|zz9/);
    assert.doesNotMatch(await layer.text(page), /Read before you start/);
    assert.match(await layer.text(page), /Help\s+This help text/);
    const name = await layer.field(page, 'Full name');
    await name.type('Asha');
    await page.keyboard.press('Tab');
    await layer.idle(page);
    assert.equal(await page.$eval('#n', (e) => e.value), 'Asha');
    await layer.press(page, 'Send me news');
    await layer.press(page, 'Large');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[name=news],[name=s]')].map((e) => e.checked)), [true, false, true]);
    await (await layer.field(page, 'Limited')).type('abcdef');
    await page.keyboard.press('Tab');
    await new Promise((r) => setTimeout(r, 30));
    await layer.idle(page);
    assert.match(await layer.status(page), /kept "abc"/);
    await layer.press(page, 'Go to it on the original page');
    assert.equal(await layer.view(page), 'original');
    assert.equal(await page.evaluate(() => document.activeElement.name), 'p');
  } },
  'article: sections in order, side content out, nothing executable copied': { url: at('article'), run: async (page, click) => {
    await click();
    const sections = await page.$eval('web2chat-layer', (h) => [...h.shadowRoot.querySelectorAll('section')].map((s) => s.dataset.section));
    assert.deepEqual(sections, ['Introduction', 'Causes', 'The Moon', 'The Sun', 'Data']);
    const text = await layer.text(page);
    assert.match(text, /Not to be confused/);
    assert.match(text, /Mumbai/);
    assert.match(text, /these sections: References/);
    for (const gone of ['SIDEBOX', 'FOOTER TEXT', '[1]']) assert.ok(!text.includes(gone), `${gone} is still there`);
    const bad = await page.$eval('web2chat-layer', (h) => h.shadowRoot.querySelectorAll('.scroller script,.scroller [onerror],.scroller [onclick]').length);
    assert.equal(bad, 0);
    await layer.press(page, 'Jump to a section'); // folded away while the chat is open at this width
    await layer.press(page, 'The Sun');
    const top = await page.$eval('web2chat-layer', (h) => h.shadowRoot.querySelector('[data-section="The Sun"]').getBoundingClientRect().top);
    assert.ok(top > 0 && top < 850, `section at ${top}`);
  } },
  'list: says it is unsupported and stays on the original': { url: at('list'), run: async (page, click) => {
    await click();
    assert.equal(await layer.view(page), 'original');
    assert.match(await layer.status(page), /can't improve this page yet/);
  } },
});
site.close();
