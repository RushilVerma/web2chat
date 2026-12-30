// Read-only page check. Paste into a browser console, or run through a browser tool.
// Reports how hard a page would be for web2chat to read. Changes nothing on the page.
(() => {
  const visible = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const fields = [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(visible);
  const isButton = (e) => /^(button|submit|reset|image)$/.test(e.type);
  const named = (e) =>
    isButton(e) || (e.labels && e.labels.length) || e.getAttribute('aria-label') ||
    e.getAttribute('aria-labelledby') || e.title;
  const main = document.querySelector('main,[role=main],article');
  const html = document.documentElement.outerHTML.length;
  const text = clean(document.body.innerText).length;
  return {
    url: location.href,
    title: document.title,
    htmlKB: Math.round(html / 1024),
    textKB: Math.round(text / 1024),
    mainTextKB: main ? Math.round(clean(main.innerText).length / 1024) : null,
    links: [...document.querySelectorAll('a[href]')].filter(visible).length,
    buttons: [...document.querySelectorAll('button,[role=button]')].filter(visible).length,
    fields: fields.length,
    unlabelledFields: fields.filter((e) => !named(e)).length,
    headings: [...document.querySelectorAll('h1,h2,h3')].filter(visible).length,
    tables: document.querySelectorAll('table').length,
    iframes: document.querySelectorAll('iframe').length,
    passwordFields: document.querySelectorAll('input[type=password]').length,
    captcha: !!document.querySelector('[class*=captcha i],[id*=captcha i],iframe[src*=captcha i]'),
    mobileViewport: !!document.querySelector('meta[name=viewport]'),
    widthOverflowPx: Math.max(0, document.documentElement.scrollWidth - innerWidth),
  };
})();
