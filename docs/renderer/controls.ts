import MiniSearch from 'minisearch';
import { tokenizeDocSearch } from '../scripts/search-tokenizer.ts';
import { docCopy, documentLocale } from '../locales.ts';
import { dark, withBase } from './context.ts';

const locale = documentLocale(document.documentElement.lang);
const theme = document.querySelector<HTMLButtonElement>('.VPNavBarAppearance button')!;
function setTheme(value: boolean) {
  dark.value = value;
  document.documentElement.classList.toggle('dark', value);
  theme.setAttribute('aria-checked', String(value));
}
const preference = matchMedia('(prefers-color-scheme: dark)');
function syncTheme() {
  setTheme((localStorage.getItem('docs-theme') ?? (preference.matches ? 'dark' : 'light')) === 'dark');
}
syncTheme();
preference.addEventListener('change', syncTheme);
theme.onclick = () => {
  localStorage.setItem('docs-theme', dark.value ? 'light' : 'dark');
  syncTheme();
};

for (const button of document.querySelectorAll<HTMLButtonElement>('.mobile, .VPNavScreenMenuGroup button')) {
  const panel = document.getElementById(button.getAttribute('aria-controls')!)!;
  button.onclick = () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    panel.toggleAttribute('data-open', open);
    if (panel.id !== 'sidebar') panel.hidden = !open;
  };
}

const dialog = document.querySelector<HTMLDialogElement>('.VPLocalSearchBox')!;
const input = dialog.querySelector('input')!;
const results = dialog.querySelector('div')!;
let index: Promise<MiniSearch> | undefined;
async function loadIndex() {
  const response = await fetch(withBase('/search/' + locale + '.json'));
  if (!response.ok) throw new Error('Search index unavailable');
  const rows: Record<string, string>[] = await response.json();
  const search = new MiniSearch({
    fields: ['title', 'section', 'text'],
    storeFields: ['title', 'section', 'href'],
    tokenize: tokenizeDocSearch,
  });
  search.addAll(rows.map((row, id) => ({ ...row, id })));
  return search;
}
function openSearch() {
  dialog.showModal();
  input.focus();
  index ??= loadIndex();
}
document.querySelector<HTMLButtonElement>('.VPNavBarSearch button')!.onclick = openSearch;
dialog.querySelector('button')!.onclick = () => dialog.close();
input.oninput = async () => {
  const search = await index!;
  results.replaceChildren();
  const query = input.value.trim();
  if (!query) return;
  const matches = search.search(query, { prefix: true, boost: { title: 6, section: 3 }, combineWith: 'AND' });
  for (const row of matches.slice(0, 40)) {
    const link = document.createElement('a');
    link.href = row.href;
    link.className = 'result';
    link.textContent = [row.title, row.section].filter(Boolean).join(' · ');
    link.onclick = () => dialog.close();
    results.append(link);
  }
  if (!matches.length) results.textContent = docCopy[locale].noResults;
};
document.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === 'k') {
    event.preventDefault();
    openSearch();
  }
  if (!dialog.open) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    dialog.close();
    return;
  }
  const links = Array.from(results.querySelectorAll('a'));
  if (event.key === 'Enter' && event.target === input) links[0]?.click();
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const current = links.findIndex((link) => link === document.activeElement);
    (links[current + (event.key === 'ArrowDown' ? 1 : -1)] ?? input).focus();
  }
});
