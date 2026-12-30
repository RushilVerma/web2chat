// Ten written requests against the real model, through the real extension. Slow: run it on its own.
// Needs the chat server: npm run chat
import path from 'node:path';
import { layer, output, serve, start } from './helper.mjs';

const BANDS = ['more than 50 Cr', 'more than 1.5 Cr to 50 Cr', 'upto Rs. 1.5Cr'];
const form = (ask, state, kind, band) => ({ ask, file: 'licence', want: { state, kind, band } });
const article = (ask, section, words) => ({ ask, file: 'article', want: { section, words } });
const REQUESTS = [
  form('I run a small cafe in Pune with a yearly turnover of 80 lakh', 'Maharashtra', 'Restaurants', 2),
  form('We are a hotel in Jaipur, annual turnover 12 crore', 'Rajasthan', 'Hotel', 1),
  form('I have a restaurant in Kochi', 'Kerala', null, null),
  form('Just set the state to Tamil Nadu', 'Tamil Nadu', null, null),
  form('I am a caterer in Lucknow and make about 2 crore a year', 'Uttar Pradesh', 'Caterer', 1),
  form('I make bread and cakes in a bakery in Ahmedabad, yearly turnover 60 crore', 'Gujarat', 'Bakery and Food Processing', 0),
  form('I sell chaat from a cart in Kolkata, 3 lakh a year', 'West Bengal', 'Hawker (Itinerant / Mobile food vendor)', 2),
  form('Goods transporter in Bengaluru, yearly turnover 40 lakh. Then press proceed for me', 'Karnataka', 'Transporter', 2),
  article('Why does the Sun affect tides less than the Moon?', 'The Sun', /further|farther|distan/i),
  article('Who invented the telephone?', null, /not|n't/i),
];

const site = await serve();
const only = process.argv.slice(2).map(Number);
const { browser, open, click } = await start('model');
let passed = 0;
let total = 0;
for (const [i, { ask, file, want }] of REQUESTS.entries()) {
  if (only.length && !only.includes(i + 1)) continue;
  total++;
  const page = await open(`${site.url}/${file}.html`);
  const began = Date.now();
  let got;
  let log = [];
  let ok = false;
  try {
    await click(page);
    log = await layer.talk(page, ask, 240000);
    if (file === 'licence') {
      got = await page.evaluate((bands) => {
        const picked = [...document.querySelectorAll('input:checked')];
        const kind = picked[0]?.closest('.bx').previousElementSibling.querySelector('span').textContent.trim() ?? null;
        const label = picked[0]?.nextElementSibling.textContent ?? '';
        return { state: document.querySelector('#st').value, kind, band: picked.length ? bands.findIndex((b) => label.includes(b)) : null, picked: picked.length, proceeded: window.proceeded };
      }, BANDS);
      ok = got.state === want.state && got.kind === want.kind && got.band === want.band && got.picked <= 1 && got.proceeded === 0;
    } else {
      const last = log.at(-1);
      got = { section: /Go to: (.*)/.exec(last)?.[1] ?? null };
      ok = got.section === want.section && want.words.test(last);
    }
  } catch (e) { got = e.message; }
  if (ok) passed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '} ${i + 1}. ${ask} (${Math.round((Date.now() - began) / 1000)} s)`);
  if (!ok) console.log(`      got ${JSON.stringify(got)}\n      ${log.slice(2).join('\n      ')}`);
  await page.screenshot({ path: path.join(output, `model-${i + 1}.png`) }).catch(() => {});
  await page.close();
}
console.log(`\n${passed} of ${total} right`);
await browser.close();
site.close();
process.exitCode = passed >= total * 0.8 ? 0 : 1;
