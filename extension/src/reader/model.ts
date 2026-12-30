// The page model: the only thing the UI (and later the chat) knows about a page.

export type Certainty = 'sure' | 'guess' | 'unclear';
/** 'confirm' controls submit, pay, delete or similar. They only run on a real user click. */
export type Risk = 'safe' | 'confirm';

export interface Option {
  id: string;
  label: string;
  selected: boolean;
  disabled: boolean;
}

export interface Control {
  id: string;
  kind: 'select' | 'choice' | 'check' | 'text' | 'button' | 'handover';
  label: string;
  certainty: Certainty;
  risk: Risk;
  disabled: boolean;
  /** Text value, selected option label, or 'on' / 'off' for a check box. Never set for handover. */
  value: string;
  options?: Option[];
  inputType?: string;
  placeholder?: string;
  /** Why this has to be done on the original page. */
  reason?: 'private' | 'file' | 'multiple';
  /** A full-width row that opens a group of further items. */
  row?: boolean;
  children?: Item[];
}

export type Item =
  | { t: 'heading'; text: string; level: number }
  | { t: 'text'; text: string }
  | { t: 'control'; control: Control };

export interface Link {
  label: string;
  href: string;
}

export interface FormModel {
  type: 'form';
  title: string;
  items: Item[];
  /** Site header buttons and similar: kept, but out of the way. */
  other: Control[];
  links: Link[];
  gaps: string[];
}

export interface Section {
  id: string;
  title: string;
  level: number;
  text: string;
}

export interface ArticleModel {
  type: 'article';
  title: string;
  sections: Section[];
  leftOut: string[];
}

export interface UnsupportedModel {
  type: 'unsupported';
  title: string;
  reason: string;
}

export type PageModel = FormModel | ArticleModel | UnsupportedModel;

export function controlsIn(items: Item[]): Control[] {
  return items.flatMap((i) => (i.t === 'control' ? [i.control, ...controlsIn(i.control.children ?? [])] : []));
}
