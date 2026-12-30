import { elementOf, HOST_TAG } from '../reader/dom';
import { readPage } from '../reader/index';
import { controlsIn, type Control, type PageModel } from '../reader/model';

export type Action =
  | { do: 'select'; id: string; option: string }
  | { do: 'choose'; id: string; option: string }
  | { do: 'check'; id: string; on: boolean }
  | { do: 'fill'; id: string; text: string }
  | { do: 'click'; id: string };

export interface Result {
  ok: boolean;
  message: string;
  model: PageModel;
}

/** Resolves once the page has stopped changing for a moment. */
export function settle(quiet = 250, limit = 4000): Promise<void> {
  return new Promise((resolve) => {
    let timer = setTimeout(done, quiet);
    const stop = setTimeout(done, limit);
    const observer = new MutationObserver((changes) => {
      if (changes.every((c) => c.target instanceof Element && c.target.localName === HOST_TAG)) return;
      clearTimeout(timer);
      timer = setTimeout(done, quiet);
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    function done() {
      clearTimeout(timer);
      clearTimeout(stop);
      observer.disconnect();
      resolve();
    }
  });
}

/** Uses the browser's own setter so frameworks that track values notice the change. */
function setValue(e: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = e instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(e, value);
}

const fire = (e: Element, ...types: string[]) => types.forEach((t) => e.dispatchEvent(new Event(t, { bubbles: true })));

/**
 * Performs one action on the original page, waits, re-reads the page and reports what really happened.
 * `userClicked` must come from a trusted click: 'confirm' controls are refused without it.
 */
export async function run(action: Action, before: Control, userClicked: boolean): Promise<Result> {
  const fail = (message: string): Result => ({ ok: false, message, model: readPage() });
  if (before.risk === 'confirm' && !userClicked) return fail(`"${before.label}" needs your own click.`);
  if (before.kind === 'handover') return fail(`"${before.label}" has to be done on the original page.`);

  const e = elementOf(action.do === 'choose' ? action.option : action.id);
  if (!e) return fail('The page changed, so that option is no longer there.');
  if (e.matches(':disabled')) return fail('The site has switched that option off.');

  switch (action.do) {
    case 'select': {
      const select = e as HTMLSelectElement;
      select.selectedIndex = Number(action.option);
      fire(select, 'input', 'change');
      break;
    }
    case 'fill': {
      const field = e as HTMLInputElement;
      e.dispatchEvent(new FocusEvent('focus'));
      setValue(field, action.text);
      fire(field, 'input', 'change');
      e.dispatchEvent(new FocusEvent('blur'));
      break;
    }
    case 'check':
      if ((e as HTMLInputElement).checked !== action.on) (e as HTMLInputElement).click();
      break;
    default:
      (e as HTMLElement).click();
  }
  await settle();

  const model = readPage();
  if (action.do === 'click') return { ok: true, message: '', model };
  const after = model.type === 'form' ? controlsIn(model.items) : [];
  const now = after.find((c) => c.id === before.id) ?? after.find((c) => c.kind === before.kind && c.label === before.label);
  const wanted =
    action.do === 'fill' ? action.text
    : action.do === 'check' ? (action.on ? 'on' : 'off')
    : before.options?.find((o) => o.id === action.option)?.label;
  // If the control is gone the site moved on, which is normal for step-by-step forms.
  const ok = !now || now.value === wanted;
  return { ok, message: ok ? '' : `The site kept "${now!.value || 'nothing'}" instead of "${wanted}".`, model };
}
