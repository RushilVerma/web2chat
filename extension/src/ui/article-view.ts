import { sectionBlocks } from '../reader/article';
import { clean } from '../reader/dom';
import type { ArticleModel } from '../reader/model';
import { h } from './h';

const ALLOWED =
  /^(P|UL|OL|LI|DL|DT|DD|PRE|CODE|BLOCKQUOTE|FIGURE|FIGCAPTION|TABLE|CAPTION|THEAD|TBODY|TFOOT|TR|TH|TD|B|STRONG|I|EM|SUB|SUP|BR|Q|CITE|KBD|VAR|SMALL|MARK|S|DEL|INS|ABBR|TIME)$/;
const DROP = '.reference,.mw-editsection,.noprint,script,style,template,button,input,select,textarea,iframe,object,embed,video,audio,svg';

/** Rebuilds content from a short list of allowed tags. No attributes, scripts or styles come across. */
function copy(node: Node): Node | null {
  if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.nodeValue ?? '');
  if (!(node instanceof HTMLElement) || node.matches(DROP) || getComputedStyle(node).display === 'none') return null;

  if (node instanceof HTMLImageElement) {
    const src = node.currentSrc || node.src;
    if (!/^(https?:|data:image\/)/.test(src)) return null;
    const small = node.width > 0 && node.width < 60;
    return h('img', { src, alt: node.alt, loading: 'lazy', className: small ? 'inline' : '' });
  }
  let target: Node;
  if (node instanceof HTMLAnchorElement && /^https?:/.test(node.href) && node.href.split('#')[0] !== location.href.split('#')[0])
    target = h('a', { href: node.href });
  else if (ALLOWED.test(node.tagName)) {
    const e = document.createElement(node.tagName);
    if (node instanceof HTMLTableCellElement) {
      if (node.colSpan > 1) e.setAttribute('colspan', String(node.colSpan));
      if (node.rowSpan > 1) e.setAttribute('rowspan', String(node.rowSpan));
    }
    target = e;
  } else target = document.createDocumentFragment();
  for (const child of node.childNodes) {
    const c = copy(child);
    if (c) target.appendChild(c);
  }
  return target;
}

export function articleView(model: ArticleModel): HTMLElement {
  const targets = new Map<string, HTMLElement>();
  const jump = (id: string) => (e: Event) => {
    e.preventDefault();
    const target = targets.get(id)!;
    (e.currentTarget as Element).closest('details')?.removeAttribute('open');
    target.scrollIntoView({ block: 'start' });
    target.focus({ preventScroll: true });
  };

  const body = model.sections.map((s, i) => {
    const heading = i === 0 && s.title === 'Introduction' ? null : h(s.level <= 2 ? 'h2' : 'h3', {}, s.title);
    const section = h('section', { tabIndex: -1, 'data-section': s.title, 'data-id': s.id }, heading);
    for (const block of sectionBlocks.get(s.id) ?? []) {
      const made = copy(block) ?? '';
      if (block.getAttribute('role') === 'note') section.append(h('p', { className: 'hint' }, clean((block as HTMLElement).innerText)));
      else section.append(block.tagName === 'TABLE' ? h('div', { className: 'table' }, made as Node) : made);
    }
    targets.set(s.id, section);
    return section;
  });

  const list = () =>
    h(
      'ol',
      {},
      ...model.sections.map((s) =>
        h('li', { className: s.level > 2 ? 'sub' : '' }, h('a', { href: '#', onclick: jump(s.id) }, s.title)),
      ),
    );
  const minutes = Math.max(1, Math.round(model.sections.reduce((n, s) => n + s.text.split(/\s+/).length, 0) / 220));

  return h(
    'main',
    { className: 'article' },
    h('nav', { className: 'contents wide', 'aria-label': 'Sections' }, list()),
    h(
      'article',
      {},
      h('h1', {}, model.title),
      h('p', { className: 'meta' }, `About ${minutes} min to read, ${model.sections.length} sections`),
      h('details', { className: 'contents narrow', 'data-key': 'contents' }, h('summary', {}, 'Jump to a section'), list()),
      ...body,
      h(
        'p',
        { className: 'gap' },
        'Citation marks, side boxes and site menus are left out of this view',
        model.leftOut.length ? `, and so are these sections: ${model.leftOut.join(', ')}` : '',
        '. They are all on the original page.',
      ),
    ),
  );
}
