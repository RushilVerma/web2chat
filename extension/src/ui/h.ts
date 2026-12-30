type Child = Node | string | false | null | undefined;
type Props = Record<string, unknown>;

/** Creates an element. Text always goes in as text, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false || value === null) continue;
    if (key.startsWith('on')) e.addEventListener(key.slice(2), value as EventListener);
    else if (key in e && !key.includes('-') && key !== 'list') (e as unknown as Props)[key] = value;
    else e.setAttribute(key, value === true ? '' : String(value));
  }
  e.append(...children.filter((c): c is Node | string => !!c));
  return e;
}
