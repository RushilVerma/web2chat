import { clean, idOf, isSiteChrome, isVisible } from './dom';
import type { ArticleModel, Section } from './model';

const BLOCKS = 'h2,h3,h4,p,ul,ol,dl,pre,blockquote,figure,table,[role=note]';
/** Navigation, edit links, side boxes and reference lists. The last few are common wiki class names. */
const SKIP =
  'nav,aside,footer,form,[role=navigation],[role=complementary],[hidden],.noprint,.navbox,.sidebar,.reflist,.references,.mw-editsection';

const paragraphs = (root: Element) =>
  [...root.querySelectorAll('p')].filter((p) => !p.closest(SKIP) && clean(p.textContent).length > 40 && isVisible(p));
const lengthOf = (ps: Element[]) => ps.reduce((n, p) => n + clean(p.textContent).length, 0);

/** The smallest box that still holds nearly all of the paragraph text. */
export function findArticle(): { root: Element; textLength: number; paragraphs: number } {
  const all = paragraphs(document.body);
  const total = lengthOf(all);
  let root: Element = document.body;
  for (;;) {
    const next = [...root.children].find((c) => c.tagName !== 'P' && lengthOf(all.filter((p) => c.contains(p))) >= total * 0.85);
    if (!next || !total) break;
    root = next;
  }
  return { root, textLength: total, paragraphs: all.length };
}

/** Original elements for each section, kept out of the model because they are not plain data. */
export const sectionBlocks = new Map<string, Element[]>();

export function readArticle(root: Element, title: string): ArticleModel {
  sectionBlocks.clear();
  const sections: Section[] = [];
  const leftOut: string[] = [];
  let current: Section = { id: idOf(root), title: 'Introduction', level: 2, text: '' };
  let blocks: Element[] = [];

  const close = (next?: Section) => {
    // A heading with only subsections under it is still worth keeping.
    if (blocks.length || (next && next.level > current.level && current.title !== 'Introduction')) {
      current.text = blocks.map((b) => clean((b as HTMLElement).innerText)).join('\n');
      sections.push(current);
      sectionBlocks.set(current.id, blocks);
    } else if (current.title !== 'Introduction') leftOut.push(current.title);
    blocks = [];
  };

  for (const e of root.querySelectorAll(BLOCKS)) {
    if (e.closest(SKIP) || !isVisible(e)) continue;
    const text = clean((e as HTMLElement).innerText);
    if (/^H[234]$/.test(e.tagName)) {
      if (!text || e.closest('table,figure')) continue;
      const next: Section = { id: idOf(e), title: text, level: Number(e.tagName[1]), text: '' };
      close(next);
      current = next;
      continue;
    }
    if (blocks.some((b) => b.contains(e))) continue;
    if (!text && !e.querySelector('img')) continue;
    if (insideSiteChrome(e, root)) continue;
    blocks.push(e);
  }
  close();
  return { type: 'article', title, sections, leftOut };
}

function insideSiteChrome(e: Element, root: Element): boolean {
  for (let n: Element | null = e; n && n !== root; n = n.parentElement) if (isSiteChrome(n)) return true;
  return false;
}
