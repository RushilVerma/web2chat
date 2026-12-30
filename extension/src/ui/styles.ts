// Pixel sizes on purpose: rem would follow the site's own root font size.
export const css = `
:host {
  all: initial;
  --bg: #f4f6f5; --card: #ffffff; --ink: #17211f; --soft: #56635f; --line: #d5dcd9;
  --accent: #0b5f59; --accent-ink: #ffffff; --tint: #e3efec; --warn: #8a4b00; --warn-bg: #fff4e2;
  position: fixed; inset: 0; z-index: 2147483647; display: block; color-scheme: light;
  font: 16px/1.5 system-ui, "Segoe UI", "Nirmala UI", sans-serif; color: var(--ink);
}
@media (prefers-color-scheme: dark) {
  :host {
    --bg: #121817; --card: #1b2322; --ink: #e6ecea; --soft: #a2b0ac; --line: #35413e;
    --accent: #6cc7bc; --accent-ink: #0b1f1c; --tint: #20332f; --warn: #ffc987; --warn-bg: #33270f;
    color-scheme: dark;
  }
}
*, *::before, *::after { box-sizing: border-box; }
.shell { height: 100%; display: flex; flex-direction: column; background: var(--bg); }
.panes { flex: 1; min-height: 0; display: flex; }
.scroller { flex: 1; min-width: 0; overflow: auto; overscroll-behavior: contain; }
.bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 16px; background: var(--card); border-bottom: 1px solid var(--line); }
.site { color: var(--soft); font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-toggle { margin-left: auto; min-height: 36px; padding: 6px 14px; border: 1px solid var(--line); border-radius: 9px; background: none; color: var(--ink); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.chat-toggle[aria-pressed=true] { background: var(--tint); border-color: var(--accent); }
.chat { display: none; flex: 0 0 360px; min-width: 0; flex-direction: column; background: var(--card); border-left: 1px solid var(--line); }
:host([data-chat]) .chat { display: flex; }
.log { flex: 1; overflow: auto; overscroll-behavior: contain; padding: 18px 16px; display: flex; flex-direction: column; gap: 10px; }
.log > * { flex: none; }
.log p { margin: 0; overflow-wrap: anywhere; }
.intro { color: var(--soft); font-size: 15px; }
.bubble { max-width: 88%; padding: 10px 14px; border-radius: 12px; font-size: 15px; }
.bubble.user { align-self: flex-end; background: var(--accent); color: var(--accent-ink); border-bottom-right-radius: 3px; }
.bubble.bot { align-self: flex-start; background: var(--tint); border-bottom-left-radius: 3px; }
.source { margin-top: 8px; padding: 6px 0; border: 0; background: none; color: var(--accent); font: inherit; font-weight: 600; text-align: left; text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
.did { padding-left: 22px; position: relative; color: var(--soft); font-size: 14px; }
.did::before { content: "\\2713"; position: absolute; left: 4px; color: var(--accent); }
.did.failed { color: var(--warn); }
.did.failed::before { content: "!"; color: var(--warn); font-weight: 700; }
.log[data-working]::after { content: "Working on it\\2026"; color: var(--soft); font-size: 14px; }
.chat-note { margin: 0; padding: 10px 16px; background: var(--warn-bg); color: var(--warn); font-size: 14px; }
.chat-note:empty { display: none; }
.chat form { padding: 12px 16px 16px; border-top: 1px solid var(--line); }
.chat textarea { display: block; width: 100%; resize: none; padding: 10px 12px; border: 1px solid var(--soft); border-radius: 8px; background: var(--bg); color: var(--ink); font: inherit; }
.chat form .actions { margin: 10px 0 0; }
[hidden] { display: none !important; }
.switch { display: flex; flex: none; padding: 3px; background: var(--bg); border: 1px solid var(--line); border-radius: 9px; }
.switch button { border: 0; border-radius: 6px; padding: 6px 12px; background: none; color: var(--soft); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.switch button[aria-pressed=true] { background: var(--accent); color: var(--accent-ink); }
.status { margin: 0; padding: 10px 16px; background: var(--warn-bg); color: var(--warn); font-size: 14px; }
.status:empty { display: none; }
:host([data-busy]) .bar { border-bottom-color: var(--accent); }
:host([data-busy]) main { opacity: .6; transition: opacity .15s .2s; }

/* Original view: only the switch stays, in a corner. */
:host([data-view=original]) { inset: auto 16px 16px auto; max-width: min(340px, calc(100vw - 32px)); }
:host([data-view=original]) .shell { height: auto; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; box-shadow: 0 4px 18px rgb(0 0 0 / .22); }
:host([data-view=original]) .panes, :host([data-view=original]) .chat-toggle, :host([data-view=original]) .site { display: none; }
:host([data-view=original]) .bar { padding: 5px; border: 0; justify-content: flex-end; }

button:focus-visible, a:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, summary:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
section:focus { outline: none; }
h1 { margin: 0 0 20px; font-size: 28px; line-height: 1.2; letter-spacing: -.01em; text-wrap: balance; overflow-wrap: anywhere; }
h2 { margin: 32px 0 12px; font-size: 20px; line-height: 1.3; }
h3 { margin: 24px 0 8px; font-size: 17px; line-height: 1.35; }
p { margin: 0 0 12px; }
a { color: var(--accent); text-underline-offset: 2px; overflow-wrap: anywhere; }
summary { cursor: pointer; font-weight: 600; }
.hint { color: var(--soft); font-size: 15px; }
.gap { margin-top: 32px; padding-top: 12px; border-top: 1px solid var(--line); color: var(--soft); font-size: 14px; }

.form { max-width: 680px; margin: 0 auto; padding: 32px 20px 64px; }
.notes { margin-bottom: 24px; padding: 12px 16px; background: var(--warn-bg); border-radius: 10px; }
.notes summary { color: var(--warn); }
.notes p { margin: 12px 0 0; font-size: 15px; }
.field { display: block; margin: 0 0 20px; padding: 0; border: 0; min-width: 0; }
.field .label, .field legend { display: block; margin-bottom: 6px; padding: 0; font-weight: 600; }
.field em { color: var(--warn); font-weight: 400; }
.field input, .field select, .field textarea { width: 100%; min-height: 46px; padding: 10px 12px; border: 1px solid var(--soft); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; }
.field input[type=color], .field input[type=range] { padding: 4px; }
.tick, .field .tick { display: flex; gap: 12px; align-items: flex-start; padding: 11px 12px; border-radius: 8px; cursor: pointer; }
.tick:hover { background: var(--tint); }
.tick:has(:checked) { background: var(--tint); font-weight: 600; }
.tick input, .field .tick input { flex: none; width: 20px; height: 20px; min-height: 0; margin: 2px 0 0; padding: 0; accent-color: var(--accent); }
.checks { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr)); margin: 0 0 20px; }
.handover { padding: 14px 16px; border: 1px dashed var(--soft); border-radius: 10px; }
.rows { margin: 0 0 24px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); overflow: hidden; }
.row + .row { border-top: 1px solid var(--line); }
.row > button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 12px 16px; border: 0; background: none; color: var(--ink); font: inherit; text-align: left; cursor: pointer; }
.row > button:focus-visible { outline-offset: -3px; }
.row > button:hover { background: var(--tint); }
.row.open > button { font-weight: 600; }
.row-title { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.chevron { flex: none; width: 8px; height: 8px; border: solid var(--soft); border-width: 0 2px 2px 0; transform: rotate(-45deg); }
.open > button .chevron { transform: rotate(45deg); }
.count { flex: none; padding: 2px 9px; border-radius: 99px; background: var(--accent); color: var(--accent-ink); font-size: 13px; font-weight: 600; }
.row-body { padding: 4px 16px 12px; }
.row-body .rows { margin-bottom: 8px; }
.row-body .field { margin-bottom: 8px; }
.actions { display: flex; flex-wrap: wrap; gap: 10px; margin: 0 0 20px; }
.btn { min-height: 44px; padding: 9px 18px; border: 1px solid var(--soft); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-weight: 600; cursor: pointer; }
.btn:hover { background: var(--tint); }
.btn.primary { border-color: var(--accent); background: var(--accent); color: var(--accent-ink); }
button:disabled { opacity: .5; cursor: not-allowed; }
.more { margin-top: 36px; padding-top: 16px; border-top: 1px solid var(--line); }
.more .actions { margin-top: 14px; }
.more ul { margin: 14px 0 0; padding: 0; list-style: none; columns: 2 240px; font-size: 15px; }
.more li { padding: 4px 0; break-inside: avoid; }

.article { display: grid; grid-template-columns: 250px minmax(0, 680px); gap: 48px; justify-content: center; padding: 40px 24px 80px; }
.contents ol { margin: 0; padding: 0; list-style: none; font-size: 14px; }
.contents a { display: block; padding: 5px 8px; border-radius: 6px; color: var(--soft); text-decoration: none; }
.contents a:hover { background: var(--tint); color: var(--ink); }
.contents .sub { padding-left: 14px; }
.contents.wide { position: sticky; top: 24px; align-self: start; max-height: calc(100vh - 110px); overflow: auto; }
.contents.narrow { display: none; margin-bottom: 24px; padding: 12px 16px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); }
.contents.narrow a { padding: 10px 4px; font-size: 15px; }
article section { scroll-margin-top: 16px; font: 18px/1.65 Charter, "Iowan Old Style", Georgia, "Nirmala UI", serif; }
article h1 { margin-bottom: 8px; font-size: 34px; }
article section h2, article section h3 { font-family: system-ui, "Segoe UI", "Nirmala UI", sans-serif; }
article h2 { font-size: 23px; }
article h3 { font-size: 18px; }
.meta { margin-bottom: 24px; color: var(--soft); font-size: 14px; }
article ul, article ol:not(.contents ol) { margin: 0 0 14px; padding-left: 24px; }
article li { margin: 4px 0; }
article img { max-width: 100%; height: auto; border-radius: 6px; }
article img.inline { vertical-align: middle; border-radius: 0; }
figure { margin: 20px 0; }
figcaption { color: var(--soft); font: 14px/1.45 system-ui, "Segoe UI", sans-serif; }
blockquote { margin: 16px 0; padding-left: 18px; border-left: 3px solid var(--line); }
pre { overflow: auto; padding: 14px; border-radius: 8px; background: var(--card); font-size: 14px; }
.table { overflow: auto; margin: 18px 0; font: 15px/1.45 system-ui, "Segoe UI", sans-serif; }
table { border-collapse: collapse; }
th, td { padding: 7px 10px; border: 1px solid var(--line); text-align: left; vertical-align: top; }
@media (max-width: 860px) {
  .article { display: block; max-width: 680px; margin: 0 auto; padding: 24px 18px 64px; }
  .contents.wide { display: none; }
  .contents.narrow { display: block; }
  article h1 { font-size: 28px; }
}
@media (max-width: 1240px) { :host([data-chat]) .article { display: block; max-width: 720px; margin: 0 auto; } :host([data-chat]) .contents.wide { display: none; } :host([data-chat]) .contents.narrow { display: block; } }
@media (max-width: 999px) {
  .chat { flex: 1; border-left: 0; }
  :host([data-chat]) .scroller { display: none; }
}
@media (max-width: 480px) {
  .site { display: none; }
  .chat-toggle { margin-left: 0; }
  .form { padding: 24px 16px 48px; }
  h1 { font-size: 24px; }
  .row-body { padding: 4px 8px 10px; }
}
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
`;
