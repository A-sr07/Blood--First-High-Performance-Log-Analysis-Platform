// The bar above the pages: which dataset and which period they show.
import { h, fill, icon, ICONS } from './dom.js';
import { get } from './api.js';
import { count, minute } from './format.js';
import { current, change, PERIODS } from './route.js';
import { live } from './live.js';

const host = document.getElementById('scope');
const datasets = h('select', { id: 'scope-dataset', on: { change: () => change({ dataset: datasets.value, cursor: undefined }) } });
const from = h('input', { id: 'scope-from', type: 'datetime-local', step: '1' });
const to = h('input', { id: 'scope-to', type: 'datetime-local', step: '1' });
const label = h('span');
const presets = h('div', { class: 'menu-list' });
const period = h('details', { class: 'menu', id: 'scope-period' }, h('summary', { class: 'button' }, label), presets);
const reset = h('button', { type: 'button', class: 'plain-link', on: { click: () => change({ dataset: undefined, from: undefined, to: undefined, last: undefined }) } }, 'Show everything');

let known = [];

const choose = params => { period.open = false; change({ from: undefined, to: undefined, last: undefined, ...params }); };

function apply(e) {
  e.preventDefault();
  if (from.value && to.value && from.value > to.value) { to.setCustomValidity('The end is before the beginning.'); to.reportValidity(); return; }
  choose({ from: from.value && `${from.value.padEnd(19, ':00')}Z`, to: to.value && `${to.value.padEnd(19, ':00')}.999Z` });
}

function build() {
  fill(host,
    h('label', { for: 'scope-dataset', class: 'unseen' }, 'Dataset'), datasets,
    period, reset);
}

/** Shows the scope in the address. */
export function showScope(isShown) {
  host.hidden = !isShown;
  if (!isShown) return;
  const { params } = current();
  const dataset = params.get('dataset') ?? '', last = params.get('last');
  fill(datasets, h('option', { value: '' }, 'All datasets'), known.map(d => h('option', { value: String(d.id) }, `${d.name}  (#${d.id}, ${count(d.stored)})`)),
    dataset && !known.some(d => String(d.id) === dataset) && h('option', { value: dataset }, `Dataset ${dataset}`));
  datasets.value = dataset;
  const [a, b] = [params.get('from'), params.get('to')];
  const preset = PERIODS.find(p => p[0] === last);
  label.textContent = preset ? preset[1] : a && b ? `${minute(a)} to ${minute(b)}` : a ? `Since ${minute(a)}` : b ? `Until ${minute(b)}` : 'All time';
  from.value = a?.slice(0, 19) ?? '';
  to.value = b?.slice(0, 19) ?? '';
  const row = (isChosen, text, params) => h('button', { type: 'button', 'aria-pressed': String(isChosen), on: { click: () => choose(params) } }, text);
  fill(presets, row(!preset && !a && !b, 'All time', {}), PERIODS.map(p => row(p === preset, p[1], { last: p[0] })),
    h('form', { on: { submit: apply } },
      h('label', {}, 'From (UTC)', from), h('label', {}, 'To (UTC)', to),
      h('button', { class: 'button' }, 'Show this period')));
  reset.hidden = !dataset && !preset && !a && !b;
}

/** The datasets that the bar offers, read again when there are others. */
export async function startScope() {
  build();
  to.addEventListener('input', () => to.setCustomValidity(''));
  const read = async () => {
    try { known = (await get('datasets', { limit: 200 })).datasets; } catch { return; }
    if (!host.hidden && document.activeElement !== datasets) showScope(true);
  };
  live.on('datasets', read);
  await read();
}

export const datasetName = id => known.find(d => String(d.id) === String(id))?.name ?? `dataset ${id}`;
export const knownDatasets = () => known;
export { icon, ICONS };
