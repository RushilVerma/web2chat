import type { ArticleModel, Control, FormModel, Item } from '../reader/model';
import type { Action } from '../runner/runner';

/** What the chat server is told about a page. 'user' controls are named but can never be used by the chat. */
export interface ChatControl {
  id: string;
  kind: 'select' | 'choice' | 'check' | 'text' | 'group' | 'user';
  label: string;
  value?: string;
  options?: string[];
  open?: boolean;
  inside?: string;
  disabled?: boolean;
}
export type ChatPage =
  | { type: 'form'; title: string; notes: string[]; controls: ChatControl[] }
  | { type: 'article'; title: string; titles: string[]; sections: { id: string; title: string; text: string }[] };
export interface Move {
  id: string;
  value: string;
}

const MAX_OPTIONS = 80;
/** Rows show a count such as "Food Services (1)". The count changes, so it is not part of the name. */
const plain = (label: string) => label.replace(/\s*\(\d{1,3}\)$/, '');

export function formPage(model: FormModel): ChatPage {
  const controls: ChatControl[] = [];
  const add = (items: Item[], inside?: string) => {
    for (const item of items) {
      if (item.t !== 'control') continue;
      const c = item.control;
      const base = { id: c.id, label: plain(c.label), inside, disabled: c.disabled || undefined };
      if (c.kind === 'button' && c.row && c.risk === 'safe') {
        controls.push({ ...base, kind: 'group', open: !!c.children?.length });
        add(c.children ?? [], base.label);
      } else if (c.kind === 'button' || c.kind === 'handover' || (c.options?.length ?? 0) > MAX_OPTIONS) {
        controls.push({ ...base, kind: 'user' });
      } else {
        const options = c.options?.filter((o) => !o.disabled).map((o) => o.label);
        controls.push({ ...base, kind: c.kind, value: c.value, options });
      }
    }
  };
  add(model.items);
  const notes = model.items.flatMap((i) => (i.t === 'text' ? [i.text] : [])).slice(0, 4);
  return { type: 'form', title: model.title, notes, controls };
}

/** Turns a move from the chat into an action, or null when it is not something the chat may do. */
export function toAction(move: Move, control: Control): { action: Action; done: string } | null {
  const name = plain(control.label);
  if (control.risk !== 'safe' || control.disabled) return null;
  if (control.kind === 'button')
    return control.row && !control.children?.length ? { action: { do: 'click', id: control.id }, done: `opened ${name}` } : null;
  if (control.kind === 'select' || control.kind === 'choice') {
    const option = control.options!.find((o) => o.label === move.value && !o.disabled);
    if (!option) return null;
    return { action: { do: control.kind === 'select' ? 'select' : 'choose', id: control.id, option: option.id }, done: name ? `chose ${option.label} for "${name.replace(/[.:]$/, '')}"` : `chose ${option.label}` };
  }
  if (control.kind === 'check') return { action: { do: 'check', id: control.id, on: move.value === 'on' }, done: `${move.value === 'on' ? 'ticked' : 'unticked'} ${name}` };
  if (control.kind === 'text') return { action: { do: 'fill', id: control.id, text: move.value }, done: `wrote "${move.value}" in "${name.replace(/[.:]$/, '')}"` };
  return null;
}

const COMMON = new Set('a an and are as at be by can do does for from has have how i in is it its me my of on or should tell that the their this to was what when where which who why will with you about'.split(' '));
const words = (s: string) =>
  (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !COMMON.has(w)).map((w) => (w.length > 4 ? w.replace(/(ies|es|s|ing|ed)$/, '') : w));

const PER_SECTION = 2400;

/** Sends only the few sections that match the question, because a small model cannot take a whole article. */
export function articlePage(model: ArticleModel, question: string, count = 3): ChatPage {
  const wanted = [...new Set(words(question))];
  const bags = model.sections.map((s) => ({ s, title: words(s.title), body: words(s.text) }));
  const rarity = new Map(wanted.map((w) => [w, Math.log(1 + bags.length / (1 + bags.filter((b) => b.body.includes(w) || b.title.includes(w)).length))]));
  const score = (body: string[], title: string[] = []) =>
    wanted.reduce((n, w) => {
      const hits = body.filter((x) => x === w).length;
      return n + rarity.get(w)! * ((hits * 2.2) / (hits + 1.2 + body.length / 400) + (title.includes(w) ? 2 : 0));
    }, 0);
  const best = bags
    .map((b, i) => ({ ...b, score: score(b.body, b.title) + (i === 0 ? 0.05 : 0) }))
    .filter((b) => b.body.length)
    .sort((a, b) => b.score - a.score)
    .slice(0, count);
  const trim = (text: string) => {
    if (text.length <= PER_SECTION) return text;
    // Keep the best paragraphs of a long section, in their original order.
    const parts = text.split('\n').map((p, i) => ({ p: p.slice(0, PER_SECTION), i, score: score(words(p)) }));
    let room = PER_SECTION;
    const kept = [...parts].sort((a, b) => b.score - a.score || a.i - b.i).filter(({ p }) => p.length <= room && (room -= p.length) >= 0);
    return kept.sort((a, b) => a.i - b.i).map(({ p }) => p).join('\n');
  };
  return {
    type: 'article',
    title: model.title,
    titles: model.sections.map((s) => s.title),
    sections: best.map(({ s }) => ({ id: s.id, title: s.title, text: trim(s.text) })),
  };
}
