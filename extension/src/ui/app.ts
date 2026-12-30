import { elementOf, HOST_TAG } from '../reader/dom';
import { readPage } from '../reader/index';
import type { Control, PageModel } from '../reader/model';
import { run, type Action } from '../runner/runner';
import { articleView } from './article-view';
import { formView } from './form-view';
import { h } from './h';
import { css } from './styles';

type View = 'optimised' | 'original';

export class App {
  private host = document.createElement(HOST_TAG);
  private root = this.host.attachShadow({ mode: 'open' });
  private scroller = h('div', { className: 'scroller' });
  private status = h('p', { className: 'status', role: 'status' });
  private view: View = 'original';
  private busy = false;
  private shown = '';
  private wasInert = false;
  private timer = 0;
  private optimisedButton = h('button', { type: 'button', onclick: () => this.optimise() }, 'Optimised');
  private originalButton = h('button', { type: 'button', onclick: () => this.original() }, 'Original');
  private observer = new MutationObserver(() => {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.refresh(), 400);
  });

  constructor() {
    const bar = h(
      'header',
      { className: 'bar' },
      h('span', { className: 'site' }, location.hostname.replace(/^www\./, '')),
      h('div', { className: 'switch', role: 'group', 'aria-label': 'Page view' }, this.optimisedButton, this.originalButton),
    );
    this.root.append(h('style', {}, css), h('div', { className: 'shell' }, bar, this.status, this.scroller));
    // Keep typing here from setting off the site's keyboard shortcuts.
    for (const type of ['keydown', 'keyup', 'keypress']) this.host.addEventListener(type, (e) => e.stopPropagation());
  }

  toggle() {
    if (this.view === 'optimised') this.original();
    else this.optimise();
  }

  optimise() {
    if (this.view === 'optimised') return;
    if (!this.host.isConnected) document.documentElement.append(this.host);
    const model = readPage();
    if (model.type === 'unsupported') {
      this.setView('original');
      return this.say(`web2chat can't improve this page yet. ${model.reason}`);
    }
    this.setView('optimised');
    this.say('');
    this.shown = '';
    this.render(model);
    this.observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  }

  /** The page itself was never changed, so hiding our layer is all it takes. */
  original() {
    this.setView('original');
    this.say('');
  }

  private setView(view: View) {
    if (view === 'optimised' && this.view !== 'optimised') {
      this.wasInert = document.body.inert;
      document.body.inert = true; // stops Tab from reaching the hidden page
    } else if (view === 'original') {
      this.observer.disconnect();
      clearTimeout(this.timer);
      if (this.view === 'optimised') document.body.inert = this.wasInert;
    }
    this.view = view;
    this.host.dataset.view = view;
    this.optimisedButton.setAttribute('aria-pressed', String(view === 'optimised'));
    this.originalButton.setAttribute('aria-pressed', String(view === 'original'));
  }

  private say(message: string) {
    this.status.textContent = message;
  }

  private refresh() {
    if (this.view !== 'optimised' || this.busy) return;
    const active = this.root.activeElement as HTMLInputElement | null;
    // Do not redraw under someone who is still typing. Their change event triggers a redraw anyway.
    if (active?.matches('input:not([type=radio],[type=checkbox]),textarea') && active.value !== active.defaultValue) return;
    this.render(readPage());
  }

  private render(model: PageModel) {
    if (model.type === 'unsupported') {
      this.original();
      return this.say(`This step can't be shown in the optimised view. ${model.reason}`);
    }
    const next = JSON.stringify(model);
    if (next === this.shown) return;
    this.shown = next;

    const top = this.scroller.scrollTop;
    const focused = this.root.activeElement?.getAttribute('data-id');
    const open = [...this.root.querySelectorAll('details[open]')].map((d) => d.getAttribute('data-key'));
    this.scroller.replaceChildren(
      model.type === 'form'
        ? formView(model, { act: (a, c, t) => void this.act(a, c, t), handOver: (id) => this.handOver(id) })
        : articleView(model),
    );
    for (const key of open) this.root.querySelector(`details[data-key="${key}"]`)?.setAttribute('open', '');
    this.scroller.scrollTop = top;
    if (focused) this.root.querySelector<HTMLElement>(`[data-id="${focused}"]`)?.focus({ preventScroll: true });
  }

  private async act(action: Action, control: Control, trusted: boolean) {
    if (this.busy) return;
    this.busy = true;
    this.host.toggleAttribute('data-busy', true);
    this.say('');
    try {
      const result = await run(action, control, trusted);
      if (this.view !== 'optimised') return;
      this.shown = ''; // always redraw from what the page really says
      this.render(result.model);
      if (!result.ok) this.say(result.message);
    } finally {
      this.busy = false;
      this.host.toggleAttribute('data-busy', false);
    }
  }

  private handOver(id: string) {
    this.original();
    const e = elementOf(id) as HTMLElement | null;
    e?.scrollIntoView({ block: 'center' });
    e?.focus();
  }
}
