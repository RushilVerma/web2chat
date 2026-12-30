import { next, type Done } from '../chat/client';
import { articlePage, formPage, toAction } from '../chat/snapshot';
import { elementOf, HOST_TAG } from '../reader/dom';
import { readPage } from '../reader/index';
import { controlsIn, type Control, type PageModel } from '../reader/model';
import { run, type Action, type Result } from '../runner/runner';
import { articleView } from './article-view';
import { ChatPanel } from './chat-panel';
import { formView } from './form-view';
import { h } from './h';
import { css } from './styles';

type View = 'optimised' | 'original';

/** Enough for a long form section, and an end to any loop. */
const MAX_MOVES = 12;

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
  private stopped = false;
  private chat = new ChatPanel({
    send: (text) => this.talk(text),
    stop: () => { this.stopped = true; },
    jump: (id) => this.jump(id),
  });
  private chatButton = h('button', { type: 'button', className: 'chat-toggle', onclick: () => this.showChat(!this.host.hasAttribute('data-chat')) }, 'Chat');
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
      this.chatButton,
      h('div', { className: 'switch', role: 'group', 'aria-label': 'Page view' }, this.optimisedButton, this.originalButton),
    );
    this.root.append(h('style', {}, css), h('div', { className: 'shell' }, bar, this.status, h('div', { className: 'panes' }, this.scroller, this.chat.element)));
    // Keep typing here from setting off the site's keyboard shortcuts.
    this.showChat(innerWidth >= 1000);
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
    this.chat.start(model.type);
    this.observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  }

  /** The page itself was never changed, so hiding our layer is all it takes. */
  original() {
    this.setView('original');
    this.say('');
  }

  private showChat(open: boolean) {
    this.host.toggleAttribute('data-chat', open);
    this.chatButton.setAttribute('aria-pressed', String(open));
  }

  private setView(view: View) {
    if (view === 'optimised' && this.view !== 'optimised') {
      this.wasInert = document.body.inert;
      document.body.inert = true; // stops Tab from reaching the hidden page
    } else if (view === 'original') {
      this.observer.disconnect();
      clearTimeout(this.timer);
      this.chat.leave();
      this.stopped = true;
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

  private async act(action: Action, control: Control, trusted: boolean): Promise<Result | undefined> {
    if (this.busy) return;
    this.busy = true;
    this.host.toggleAttribute('data-busy', true);
    this.say('');
    try {
      const result = await run(action, control, trusted);
      if (this.view !== 'optimised') return result;
      this.shown = ''; // always redraw from what the page really says
      this.render(result.model);
      if (!result.ok) this.say(result.message);
      return result;
    } finally {
      this.busy = false;
      this.host.toggleAttribute('data-busy', false);
    }
  }

  private jump(sectionId: string) {
    if (innerWidth < 1000) this.showChat(false);
    const target = this.root.querySelector<HTMLElement>(`section[data-id="${sectionId}"]`);
    target?.scrollIntoView({ block: 'start' });
    target?.focus({ preventScroll: true });
  }

  /** Asks for one move at a time and looks at the page again after each, until the model has something to say. */
  private async talk(text: string) {
    this.stopped = false;
    const done: Done[] = [];
    let failures = 0;
    try {
      while (!this.stopped) {
        const model = readPage();
        if (model.type === 'unsupported') return this.chat.problem("I can't read this step of the page.");
        const page = model.type === 'form' ? formPage(model) : articlePage(model, text);
        const reply = await next(page, this.chat.messages, done);
        if (this.stopped) break;
        if (model.type === 'article') {
          const section = model.sections.find((s) => s.id === reply.section);
          return this.chat.say('bot', reply.say || 'I could not find an answer.', section);
        }
        if (!reply.move) return this.chat.say('bot', reply.say || 'Done.');

        const control = controlsIn(model.items).find((c) => c.id === reply.move!.id);
        const step = control && toAction(reply.move, control);
        if (!step) return this.chat.problem('I tried something this page does not allow, so I stopped.');
        if (done.some((d) => d.id === control.id) || done.length >= MAX_MOVES)
          return this.chat.say('bot', 'I got stuck there. Please check the form and tell me what is missing.');
        const result = await this.act(step.action, control, false);
        const ok = !!result?.ok;
        done.push({ id: control.id, text: ok ? step.done : `tried but failed: ${step.done}` });
        this.chat.did(sentence(step.done) + (ok ? '' : `: this did not work. ${result?.message ?? ''}`), ok);
        if (!ok && ++failures >= 2) return this.chat.say('bot', 'The site did not accept that. Please try it yourself in the form.');
      }
      this.chat.did('Stopped', true);
    } catch (e) {
      this.chat.problem((e as Error).message);
    }
  }

  private handOver(id: string) {
    this.original();
    const e = elementOf(id) as HTMLElement | null;
    e?.scrollIntoView({ block: 'center' });
    e?.focus();
  }
}

const sentence = (s: string) => s[0].toUpperCase() + s.slice(1);
