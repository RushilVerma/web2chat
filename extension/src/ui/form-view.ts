import type { Control, FormModel, Item } from '../reader/model';
import type { Action } from '../runner/runner';
import { h } from './h';

export interface FormHandlers {
  act(action: Action, control: Control, trusted: boolean): void;
  handOver(id: string): void;
}

const REASONS = {
  private: 'Private details are never read here. Fill this in on the original page.',
  file: 'Files are added on the original page.',
  multiple: 'This list allows several choices. Use it on the original page.',
};
const FIELD_TYPES = /^(text|email|tel|url|number|date|month|week|time|datetime-local|search|color|range)$/;

export function formView(model: FormModel, on: FormHandlers): HTMLElement {
  // Long text around the first field is a notice. Long text further down is help, and stays where it was.
  const firstField = model.items.findIndex((i) => i.t === 'control');
  const nextPart = model.items.findIndex((i, n) => n > firstField && i.t === 'heading');
  const isNote = (i: Item, n: number) => i.t === 'text' && i.text.length > 60 && (nextPart < 0 || n < nextPart);
  const notes = model.items.filter(isNote).map((i) => (i as { text: string }).text);
  const rest = model.items.filter((i, n) => !isNote(i, n));
  return h(
    'main',
    { className: 'form' },
    h('h1', {}, model.title),
    notes.length > 0 &&
      h(
        'details',
        { className: 'notes', 'data-key': 'notes' },
        h('summary', {}, `Read before you start: ${notes.length} ${notes.length === 1 ? 'note' : 'notes'} from the site`),
        ...notes.map((n) => h('p', {}, n)),
      ),
    ...renderItems(rest, on),
    ...model.gaps.map((g) => h('p', { className: 'gap' }, g)),
    (model.links.length > 0 || model.other.length > 0) &&
      h(
        'details',
        { className: 'more', 'data-key': 'more' },
        h('summary', {}, 'Everything else on this page'),
        model.other.length > 0 && h('div', { className: 'actions' }, ...model.other.map((c) => button(c, on))),
        h('ul', {}, ...model.links.map((l) => h('li', {}, h('a', { href: l.href }, l.label)))),
      ),
  );
}

/** Keeps the page's order, but puts neighbouring buttons and tick boxes together. */
function renderItems(items: Item[], on: FormHandlers): HTMLElement[] {
  const out: HTMLElement[] = [];
  let run: { kind: string; box: HTMLElement } | null = null;
  const into = (kind: string, node: HTMLElement) => {
    if (run?.kind !== kind) {
      run = { kind, box: h('div', { className: kind }) };
      out.push(run.box);
    }
    run.box.append(node);
  };
  for (const item of items) {
    if (item.t === 'control' && item.control.row) into('rows', row(item.control, on));
    else if (item.t === 'control' && item.control.kind === 'button') into('actions', button(item.control, on));
    else if (item.t === 'control' && item.control.kind === 'check') into('checks', check(item.control, on));
    else {
      run = null;
      if (item.t === 'heading') out.push(h(item.level <= 2 ? 'h2' : 'h3', {}, item.text));
      else if (item.t === 'text') out.push(h('p', { className: 'hint' }, item.text));
      else out.push(field(item.control, on));
    }
  }
  return out;
}

/** "Food Services (1)" becomes a title and a count. */
function splitCount(label: string): { text: string; count: number } {
  const m = /^(.*\S)\s*\((\d{1,3})\)$/.exec(label);
  return m ? { text: m[1], count: Number(m[2]) } : { text: label, count: 0 };
}

function row(c: Control, on: FormHandlers): HTMLElement {
  const { text, count } = splitCount(c.label);
  const open = !!c.children?.length;
  return h(
    'section',
    { className: open ? 'row open' : 'row' },
    h(
      'button',
      {
        type: 'button',
        'data-id': c.id,
        'aria-expanded': String(open),
        disabled: c.disabled,
        onclick: (e: Event) => on.act({ do: 'click', id: c.id }, c, e.isTrusted),
      },
      h('span', { className: 'chevron', 'aria-hidden': 'true' }),
      h('span', { className: 'row-title' }, text),
      count > 0 && h('span', { className: 'count' }, `${count} chosen`),
    ),
    open && h('div', { className: 'row-body' }, ...renderItems(c.children!, on)),
  );
}

function button(c: Control, on: FormHandlers): HTMLElement {
  return h(
    'button',
    {
      type: 'button',
      className: c.risk === 'confirm' ? 'btn primary' : 'btn',
      'data-id': c.id,
      disabled: c.disabled,
      onclick: (e: Event) => on.act({ do: 'click', id: c.id }, c, e.isTrusted),
    },
    c.label,
  );
}

function check(c: Control, on: FormHandlers): HTMLElement {
  return h(
    'label',
    { className: 'tick' },
    h('input', {
      type: 'checkbox',
      'data-id': c.id,
      checked: c.value === 'on',
      disabled: c.disabled,
      onchange: (e: Event) => on.act({ do: 'check', id: c.id, on: (e.target as HTMLInputElement).checked }, c, e.isTrusted),
    }),
    h('span', {}, c.label),
  );
}

function field(c: Control, on: FormHandlers): HTMLElement {
  if (c.kind === 'choice')
    return h(
      'fieldset',
      { className: 'field' },
      c.label ? h('legend', {}, c.label) : null,
      ...c.options!.map((o) =>
        h(
          'label',
          { className: 'tick' },
          h('input', {
            type: 'radio',
            name: c.id,
            'data-id': o.id,
            checked: o.selected,
            disabled: o.disabled,
            onchange: (e: Event) => on.act({ do: 'choose', id: c.id, option: o.id }, c, e.isTrusted),
          }),
          h('span', {}, o.label),
        ),
      ),
    );

  const label = h('span', { className: 'label' }, c.label, c.certainty === 'unclear' && h('em', {}, ' (the site gives this field no name)'));
  if (c.kind === 'handover')
    return h(
      'div',
      { className: 'field handover' },
      label,
      h('p', { className: 'hint' }, REASONS[c.reason!]),
      h('button', { type: 'button', className: 'btn', 'data-id': c.id, onclick: () => on.handOver(c.id) }, 'Go to it on the original page'),
    );

  let input: HTMLElement;
  if (c.kind === 'select')
    input = h(
      'select',
      {
        'data-id': c.id,
        disabled: c.disabled,
        onchange: (e: Event) => on.act({ do: 'select', id: c.id, option: (e.target as HTMLSelectElement).value }, c, e.isTrusted),
      },
      ...c.options!.map((o) => h('option', { value: o.id, selected: o.selected, disabled: o.disabled }, o.label)),
    );
  else {
    const common = {
      'data-id': c.id,
      value: c.value,
      placeholder: c.placeholder ?? '',
      disabled: c.disabled,
      onchange: (e: Event) => on.act({ do: 'fill', id: c.id, text: (e.target as HTMLInputElement).value }, c, e.isTrusted),
    };
    input =
      c.inputType === 'textarea'
        ? h('textarea', { rows: 4, ...common })
        : h('input', { type: FIELD_TYPES.test(c.inputType ?? '') ? c.inputType : 'text', ...common });
  }
  return h('label', { className: 'field' }, label, input);
}
