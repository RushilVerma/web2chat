import { health, type Message } from '../chat/client';
import { h } from './h';

export interface ChatHandlers {
  send(text: string): Promise<void>;
  stop(): void;
  jump(sectionId: string): void;
}

/** The conversation lives only in this tab and is gone when the page is closed. */
export class ChatPanel {
  readonly messages: Message[] = [];
  private log = h('div', { className: 'log', role: 'log', 'aria-label': 'Conversation' });
  private note = h('p', { className: 'chat-note' });
  private input = h('textarea', { rows: 2, 'aria-label': 'Message', placeholder: 'Type what you need', onkeydown: (e: Event) => this.key(e as KeyboardEvent) });
  private sendButton = h('button', { type: 'submit', className: 'btn primary' }, 'Send');
  private stopButton = h('button', { type: 'button', className: 'btn', hidden: true, onclick: () => this.on.stop() }, 'Stop');
  readonly element = h(
    'aside',
    { className: 'chat', 'aria-label': 'Chat' },
    this.log,
    this.note,
    h('form', { onsubmit: (e: Event) => this.submit(e) }, this.input, h('div', { className: 'actions' }, this.sendButton, this.stopButton)),
  );
  private ready = false;
  private working = false;
  private timer = 0;

  constructor(private on: ChatHandlers) {}

  start(kind: 'form' | 'article') {
    if (!this.log.childElementCount)
      this.log.append(
        h('p', { className: 'intro' }, kind === 'form'
          ? 'Tell me what you need in your own words, and I will fill in what I can. You press the final button yourself.'
          : 'Ask a question about this page. I answer only from what is written here.'),
      );
    void this.check();
  }

  leave() {
    clearTimeout(this.timer);
  }

  private async check() {
    clearTimeout(this.timer);
    const h = await health();
    this.ready = h.state === 'ready';
    this.note.textContent = {
      ready: '',
      loading: 'The model is loading. The first time can take a few minutes.',
      error: `The model could not start. ${h.reason ?? ''}`,
      offline: 'The chat server is not running. Start it with "npm run chat". The rest of this view works without it.',
    }[h.state];
    this.update();
    if (!this.ready) this.timer = window.setTimeout(() => void this.check(), 3000);
  }

  private update() {
    this.sendButton.disabled = !this.ready || this.working;
    this.stopButton.hidden = !this.working;
    this.log.toggleAttribute('data-working', this.working);
  }

  private key(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) this.submit(e);
  }

  private submit(e: Event) {
    e.preventDefault();
    const text = this.input.value.trim();
    if (!text || !this.ready || this.working) return;
    this.input.value = '';
    this.say('user', text);
    this.working = true;
    this.update();
    void this.on.send(text).finally(() => {
      this.working = false;
      this.update();
      if (!this.ready) void this.check();
    });
  }

  say(role: 'user' | 'bot', text: string, section?: { id: string; title: string }) {
    this.messages.push({ role, text });
    this.add(
      h('div', { className: `bubble ${role}` }, h('p', {}, text),
        section && h('button', { type: 'button', className: 'source', onclick: () => this.on.jump(section.id) }, `Go to: ${section.title}`)),
    );
  }

  /** What really happened on the page, reported by us and not by the model. */
  did(text: string, ok: boolean) {
    this.add(h('p', { className: ok ? 'did' : 'did failed' }, text));
  }

  problem(text: string) {
    this.add(h('p', { className: 'did failed' }, text));
    this.ready = false; // look at the server again before the next message
  }

  private add(node: HTMLElement) {
    this.log.append(node);
    this.log.scrollTop = this.log.scrollHeight;
  }
}
