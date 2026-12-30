import { clean, HOST_TAG, idOf, isSiteChrome, isVisible } from './dom';
import type { Certainty, Control, FormModel, Item, Link, Option, Risk } from './model';

const SKIP_TAGS = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|CANVAS|VIDEO|AUDIO|OBJECT|OPTION|DATALIST)$/i;
const BUTTON_TYPES = /^(button|submit|reset|image)$/;
const RISKY =
  /\b(submit|proceed|pay|payment|buy|order|checkout|delete|remove|send|confirm|apply|register|sign ?up|log ?in|sign ?in|publish|post|book|transfer|agree|accept)\b/i;
const PRIVATE =
  /passw|passcode|\botp\b|one.?time.?(code|pass)|\bcvv\b|\bcvc\b|card.?(no|num)|aadhaa?r|\bpan\b(?! (india|asia))|passport|\bssn\b|social.?security|account.?(no|num)|\bupi\b|\bmpin\b/i;
const PRIVATE_AUTOCOMPLETE = /password|one-time-code|^cc-/;
const TOGGLE_CLASS = /(^|[\s_-])(accordion|collapsible|expander|toggle|disclosure)([\s_-]|$)/i;
const MAX_LABEL = 160;

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
interface Entry {
  el: Element;
  item: Item;
}

const isField = (e: Element): e is Field => /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName);
const isTick = (e: Element): e is HTMLInputElement =>
  e.tagName === 'INPUT' && /^(radio|checkbox)$/.test((e as HTMLInputElement).type);

/** Things that act as buttons, including ones that are only styled to look like it. */
function isButton(e: Element): boolean {
  if (e.tagName === 'BUTTON' || e.tagName === 'SUMMARY') return true;
  if (e.tagName === 'INPUT') return BUTTON_TYPES.test((e as HTMLInputElement).type);
  if (e.tagName === 'A') return /^(#|javascript:.*)?$/i.test((e.getAttribute('href') ?? '').trim());
  if (/^(button|tab|menuitem|switch)$/.test(e.getAttribute('role') ?? '')) return true;
  const hinted =
    e.hasAttribute('onclick') || e.hasAttribute('aria-expanded') || TOGGLE_CLASS.test(e.getAttribute('class') ?? '');
  if (!hinted) return false;
  // A wrapper around real controls is not itself a button.
  return !e.querySelector('input,select,textarea,button,a[href]') && clean(e.textContent).length <= MAX_LABEL;
}

function textOfIds(e: Element, attr: string): string {
  const root = e.getRootNode() as Document | ShadowRoot;
  return clean((e.getAttribute(attr) ?? '').split(/\s+/).map((id) => (id && root.getElementById?.(id)?.textContent) || '').join(' '));
}

const humanise = (s: string): string =>
  clean(s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-.[\]]+/g, ' '));

export function readForm(title: string): FormModel {
  const entries: Entry[] = [];
  const links = new Map<string, Link>();
  const gaps: string[] = [];
  const consumed = new Set<Node>();
  const radios = new Map<string, Control>();
  let buffer = '';
  let bufferHasPlainText = false;
  let bufferEl: Element = document.body;

  const flush = () => {
    const text = clean(buffer);
    if (bufferHasPlainText && /[\p{L}\p{N}]/u.test(text)) entries.push({ el: bufferEl, item: { t: 'text', text } });
    buffer = '';
    bufferHasPlainText = false;
  };

  /** Text just before an unlabelled field is most likely its label. */
  const takePrecedingText = (e: Element): string => {
    const waiting = clean(buffer);
    if (waiting && waiting.length <= MAX_LABEL) {
      buffer = '';
      bufferHasPlainText = false;
      return waiting;
    }
    flush();
    const last = entries.at(-1);
    if (last?.item.t !== 'text' || last.item.text.length > MAX_LABEL) return '';
    let near: Element | null = e;
    for (let i = 0; i < 4 && near; i++) near = near.parentElement;
    if (!near?.contains(last.el)) return '';
    entries.pop();
    return last.item.text;
  };

  /** Tick boxes usually have their text after them. */
  const takeFollowingText = (e: Element): string => {
    const parts: string[] = [];
    let node: Node | null = e.nextSibling;
    while (node) {
      if (node instanceof Element && (node.tagName === 'BR' || isField(node) || node.querySelector('input,select,textarea'))) break;
      const text = clean(node.textContent);
      if (text) {
        parts.push(text);
        consumed.add(node);
      }
      node = node.nextSibling;
    }
    return clean(parts.join(' ')).slice(0, MAX_LABEL * 2);
  };

  const nameOf = (e: Field): { label: string; certainty: Certainty } => {
    const own =
      clean(e.getAttribute('aria-label')) ||
      textOfIds(e, 'aria-labelledby') ||
      clean([...(e.labels ?? [])].map(labelText).join(' ')) ||
      clean(e.title);
    if (own) return { label: own, certainty: 'sure' };
    const near = isTick(e) ? takeFollowingText(e) || takePrecedingText(e) : takePrecedingText(e);
    if (near) return { label: near, certainty: 'guess' };
    const hint = clean(e.getAttribute('placeholder')) || humanise(e.name || e.id);
    return hint && !/^\d+$/.test(hint) ? { label: hint, certainty: 'guess' } : { label: 'Unlabelled field', certainty: 'unclear' };
  };

  const addControl = (el: Element, control: Control) => entries.push({ el, item: { t: 'control', control } });

  const readField = (e: Field) => {
    const { label, certainty } = nameOf(e);
    flush();
    const base = { id: idOf(e), label, certainty, risk: 'safe' as Risk, disabled: e.matches(':disabled') };
    const type = e instanceof HTMLInputElement ? e.type : '';
    const isPrivate =
      type === 'password' ||
      PRIVATE_AUTOCOMPLETE.test(e.autocomplete) ||
      (!isTick(e) && e.tagName !== 'SELECT' && PRIVATE.test(`${label} ${humanise(e.name)} ${humanise(e.id)} ${e.getAttribute('placeholder') ?? ''}`));
    if (isPrivate) return addControl(e, { ...base, kind: 'handover', reason: 'private', value: '' });
    if (type === 'file') return addControl(e, { ...base, kind: 'handover', reason: 'file', value: '' });

    if (e instanceof HTMLSelectElement) {
      if (e.multiple) return addControl(e, { ...base, kind: 'handover', reason: 'multiple', value: '' });
      const options: Option[] = [...e.options].map((o, i) => ({
        id: String(i),
        label: clean(o.label || o.text) || '(blank)',
        selected: o.selected,
        disabled: o.disabled,
      }));
      return addControl(e, { ...base, kind: 'select', options, value: options.find((o) => o.selected)?.label ?? '' });
    }
    if (type === 'radio') {
      const option: Option = { id: base.id, label, selected: (e as HTMLInputElement).checked, disabled: base.disabled };
      const key = e.name ? `${e.form ? idOf(e.form) : ''}|${e.name}` : `parent|${idOf(e.parentElement ?? e)}`;
      const group = radios.get(key);
      if (group) {
        group.options!.push(option);
        if (option.selected) group.value = label;
        return;
      }
      const holder = e.closest('[role=radiogroup]');
      const control: Control = {
        ...base,
        id: `g${base.id}`,
        kind: 'choice',
        disabled: false,
        label: holder ? clean(holder.getAttribute('aria-label')) || textOfIds(holder, 'aria-labelledby') : '',
        certainty: 'sure',
        options: [option],
        value: option.selected ? label : '',
      };
      radios.set(key, control);
      return addControl(e, control);
    }
    if (type === 'checkbox') return addControl(e, { ...base, kind: 'check', value: (e as HTMLInputElement).checked ? 'on' : 'off' });
    addControl(e, {
      ...base,
      kind: 'text',
      inputType: e.tagName === 'TEXTAREA' ? 'textarea' : type,
      placeholder: clean(e.getAttribute('placeholder')),
      value: e.value,
    });
  };

  const readButton = (e: Element) => {
    flush();
    const input = e instanceof HTMLInputElement ? e : null;
    const label =
      clean(e.getAttribute('aria-label')) ||
      (input ? clean(input.value || input.alt) : clean((e as HTMLElement).innerText)) ||
      clean(e.getAttribute('title')) ||
      (input?.type === 'submit' ? 'Submit' : '');
    if (!label) return;
    const submits = (e instanceof HTMLButtonElement && !!e.form && e.type === 'submit') || /^(submit|image)$/.test(input?.type ?? '');
    addControl(e, {
      id: idOf(e),
      kind: 'button',
      label,
      certainty: 'sure',
      risk: submits || RISKY.test(label) ? 'confirm' : 'safe',
      disabled: e.matches(':disabled') || e.getAttribute('aria-disabled') === 'true',
      value: '',
    });
  };

  const walk = (node: Node) => {
    if (consumed.has(node)) return;
    if (node.nodeType === Node.TEXT_NODE) {
      if (clean(node.nodeValue)) {
        if (!clean(buffer)) bufferEl = node.parentElement ?? document.body;
        bufferHasPlainText = true;
      }
      buffer += node.nodeValue ?? '';
      return;
    }
    if (!(node instanceof Element) || SKIP_TAGS.test(node.tagName) || node.localName === HOST_TAG) return;
    const e = node;
    if (e.tagName === 'BR') return flush();
    if (isTick(e) ? !isVisible(e) && ![...(e.labels ?? [])].some(isVisible) : !isVisible(e)) {
      if (getComputedStyle(e).display === 'contents') e.childNodes.forEach(walk);
      return;
    }
    if (isSiteChrome(e)) {
      e.querySelectorAll('a[href]').forEach((a) => addLink(a as HTMLAnchorElement));
      return;
    }
    if (e.tagName === 'IFRAME') {
      const box = e.getBoundingClientRect();
      if (box.width > 200 && box.height > 100) gaps.push('Part of this page is an embedded frame. See it on the original page.');
      return;
    }
    if (isButton(e)) return readButton(e);
    if (isField(e)) return readField(e);
    if (e.tagName === 'A') {
      addLink(e as HTMLAnchorElement);
      const plain = bufferHasPlainText;
      buffer += ` ${(e as HTMLElement).innerText} `;
      bufferHasPlainText = plain;
      return;
    }
    if (e.tagName === 'LABEL' && (e as HTMLLabelElement).control) {
      // Its text belongs to the field, so only look for the field itself.
      e.querySelectorAll('input,select,textarea,button').forEach(walk);
      return;
    }
    if (/^(H[1-6]|LEGEND)$/.test(e.tagName) && !e.querySelector('input,select,textarea,button')) {
      flush();
      const text = clean((e as HTMLElement).innerText);
      const level = e.tagName === 'LEGEND' ? 3 : Number(e.tagName[1]);
      if (text) entries.push({ el: e, item: { t: 'heading', text, level } });
      return;
    }
    const block = !/^(inline|contents)$/.test(getComputedStyle(e).display);
    if (block) flush();
    e.childNodes.forEach(walk);
    if (block) flush();
  };

  const addLink = (a: HTMLAnchorElement) => {
    const label = clean(a.innerText) || clean(a.getAttribute('aria-label') ?? a.title);
    if (label && /^https?:/.test(a.href) && !links.has(a.href)) links.set(a.href, { label, href: a.href });
  };

  walk(document.body);
  flush();

  const { items, other } = arrange(entries);
  return { type: 'form', title, items: dropEmptyHeadings(items), other, links: [...links.values()], gaps: [...new Set(gaps)] };
}

function labelText(l: HTMLLabelElement): string {
  const copy = l.cloneNode(true) as Element;
  copy.querySelectorAll('input,select,textarea,button,script,style').forEach((x) => x.remove());
  return copy.textContent ?? '';
}

/** Puts opened content inside the row that opened it, and moves site buttons out of the way. */
function arrange(entries: Entry[]): { items: Item[]; other: Control[] } {
  const signature = (e: Element) => `${e.tagName}.${e.classList[0] ?? ''}`;
  const buttons = entries.filter((x) => x.item.t === 'control' && x.item.control.kind === 'button');
  const peers = new Map<string, Element[]>();
  for (const b of buttons) peers.set(signature(b.el), [...(peers.get(signature(b.el)) ?? []), b.el]);

  // A row owns the largest box around it in which it comes first and which holds no other row of its kind.
  const firstIn = (box: Element) => entries.find((x) => box.contains(x.el))?.el;
  const boxOf = (e: Element): Element => {
    const same = peers.get(signature(e))!.filter((p) => p !== e);
    let box = e;
    for (let up = e.parentElement; up && up !== document.body; up = up.parentElement) {
      if (same.some((p) => up.contains(p)) || firstIn(up) !== e) break;
      box = up;
    }
    return box;
  };
  const scopes = new Map<Element, Element>();
  for (const { el, item } of buttons) {
    const { control } = item as { control: Control };
    if (control.risk === 'confirm') continue;
    const toggle = el.tagName === 'SUMMARY' || el.hasAttribute('aria-expanded') || TOGGLE_CLASS.test(el.getAttribute('class') ?? '');
    const same = peers.get(signature(el))!.filter((p) => p !== el);
    let box = boxOf(el);
    if (toggle) {
      if (!same.length || box === el) box = el.parentElement ?? el;
    } else {
      // Plain buttons only count as rows when a matching neighbour is built the same way.
      const twin = same.some((p) => {
        const other = boxOf(p);
        return other !== p && other.parentElement === box.parentElement && signature(other) === signature(box);
      });
      if (box === el || !twin) continue;
    }
    control.row = true;
    scopes.set(el, box);
  }

  const items: Item[] = [];
  const other: Control[] = [];
  const open: { scope: Element; control: Control }[] = [];
  let started = false;
  for (const { el, item } of entries) {
    while (open.length && !open.at(-1)!.scope.contains(el)) open.pop();
    if (item.t === 'heading' || (item.t === 'control' && (item.control.kind !== 'button' || item.control.row))) started = true;
    if (!started && item.t === 'control') {
      other.push(item.control);
      continue;
    }
    const parent = open.at(-1)?.control;
    if (parent) (parent.children ??= []).push(item);
    else items.push(item);
    const scope = scopes.get(el);
    if (scope && item.t === 'control') open.push({ scope, control: item.control });
  }
  return { items, other };
}

function dropEmptyHeadings(items: Item[]): Item[] {
  return items.filter((item, i) => {
    if (item.t !== 'heading') return true;
    const next = items[i + 1];
    return !!next && (next.t !== 'heading' || next.level > item.level);
  });
}
