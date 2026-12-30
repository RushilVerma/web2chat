export const HOST_TAG = 'web2chat-layer';

/** Trims, joins white space, and drops icon-font characters. */
export const clean = (s: string | null | undefined): string =>
  (s ?? '').replace(/[\uE000-\uF8FF\u200B\u00AD]/g, '').replace(/\s+/g, ' ').trim();

export const isVisible = (e: Element): boolean => e.checkVisibility({ visibilityProperty: true });

const CHROME_TAGS = /^(NAV|FOOTER)$|(^|-)(HEADER|FOOTER|NAVBAR)(-|$)/;
const CHROME_ROLES = /^(navigation|banner|contentinfo|search)$/;
const CHROME_NAMES = /(^|\s)(site-|page-|main-)?(footer|navbar|topbar|breadcrumbs?|site-header|main-header)(\s|$)/i;

/** True for the site's own header, menu and footer areas. */
export function isSiteChrome(e: Element): boolean {
  if (e.tagName === 'HEADER') return !e.closest('main,article,section,form');
  return (
    CHROME_TAGS.test(e.tagName) ||
    CHROME_ROLES.test(e.getAttribute('role') ?? '') ||
    CHROME_NAMES.test(e.id) ||
    CHROME_NAMES.test(e.getAttribute('class') ?? '')
  );
}

let counter = 0;
const ids = new WeakMap<Element, string>();
const elements = new Map<string, WeakRef<Element>>();

/** A stable id for as long as the page keeps the same element. */
export function idOf(e: Element): string {
  let id = ids.get(e);
  if (!id) {
    id = `c${++counter}`;
    ids.set(e, id);
    elements.set(id, new WeakRef(e));
  }
  return id;
}

export function elementOf(id: string): Element | null {
  const e = elements.get(id)?.deref();
  if (e?.isConnected) return e;
  elements.delete(id);
  return null;
}
