import { findArticle, readArticle } from './article';
import { clean, isVisible } from './dom';
import { readForm } from './form';
import { controlsIn, type PageModel } from './model';

const SEARCH_NAMES = /^(q|s|query|search|keyword)/i;

/** Decides what kind of page this is and reads it. Never changes the page. */
export function readPage(): PageModel {
  const heading = [...document.querySelectorAll('h1')].find((h) => isVisible(h) && clean(h.innerText));
  const title = clean(heading?.innerText) || clean(document.title) || location.hostname;

  const article = findArticle();
  const form = readForm(title);
  const fields = controlsIn(form.items).filter((c) => c.kind !== 'button');
  const longText = article.textLength >= 2500 && article.paragraphs >= 4;
  if (longText && fields.length <= 5) return readArticle(article.root, title);

  // A lone search box on a page full of links is a list page, not a form.
  const onlySearch = fields.length === 1 && fields[0].kind === 'text' && isSearch();
  const manyLinks = form.links.length > 60;
  if (fields.length && !(onlySearch || (manyLinks && fields.length < 3))) {
    if (heading) form.items = form.items.filter((i) => !(i.t === 'heading' && i.text === title));
    return form;
  }
  return {
    type: 'unsupported',
    title,
    reason: manyLinks ? 'This looks like a list or dashboard page.' : 'There is no form or long article here.',
  };
}

const isSearch = () =>
  [...document.querySelectorAll<HTMLInputElement>('input')].some(
    (i) => isVisible(i) && (i.type === 'search' || SEARCH_NAMES.test(i.name || i.id)),
  );
