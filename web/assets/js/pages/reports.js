// Saved reports: making them, reading them, and comparing two datasets.
import { h, fill, icon, ICONS, notify, confirm } from '../dom.js';
import { get, post, remove, address } from '../api.js';
import { Panel, blank, reason } from '../load.js';
import { Timeline, Pairs, bars } from '../charts.js';
import { count, compact, plural, minute, percent, ago, tail } from '../format.js';
import { scope, go, change, current } from '../route.js';
import { datasetName, knownDatasets } from '../scope.js';
import { heading, section, figures, severity, severityBars, serviceBars, errorBars, anomalies, keywords, covers, menu, save, trend, words, steps, CATEGORIES } from '../parts.js';

const FORMATS = [['html', 'Web page'], ['csv', 'CSV, error groups'], ['json', 'JSON'], ['text', 'Text']];

/** Links that save a report in each form. The server makes the files. */
const exportMenu = id => menu('Export', ICONS.download, FORMATS.map(([format, text]) => h('a', { href: address(`reports/${id}/export`, { format }), download: '' }, text)));

async function drop(r, done) {
  if (!await confirm({ title: `Delete the report "${r.name}"?`, text: 'The entries that it is about stay.', action: 'Delete' })) return;
  try {
    await remove(`reports/${r.id}`);
    notify('The report was deleted.');
    done();
  } catch (error) { notify(reason(error), 'error'); }
}

/** One saved report. */
function openOne(main, id) {
  const timeline = new Timeline({ title: 'Entries over time', height: 220 });
  const title = h('h1', {}, `Report ${id}`), about = h('p', { class: 'about' }), actions = h('div', { class: 'row' });
  const parts = Object.fromEntries(['numbers', 'errors', 'levels', 'services', 'unusual', 'messages', 'common'].map(n => [n, h('div')]));
  const none = text => h('p', { class: 'quiet' }, text);
  const panel = new Panel(parts.numbers, timeline.node,
    h('div', { class: 'columns wide-left' }, section('Most frequent errors', null, parts.errors), section('Severity', null, parts.levels)),
    h('div', { class: 'columns' }, section('Services', null, parts.services), section('Unusual periods', null, parts.unusual)),
    h('div', { class: 'columns' }, section('Most frequent messages', null, parts.messages), section('Frequent words', null, parts.common)));
  main.append(h('a', { class: 'more', href: '#/reports' }, 'All reports'), h('header', { class: 'heading' }, h('div', {}, title, about), actions), panel.node);
  panel.load(signal => get(`reports/${encodeURIComponent(id)}`, {}, signal), ({ info, analysis: { report: r } }) => {
    title.textContent = info.name;
    fill(about, `Made ${minute(info.created)} UTC from ${info.source}. ${r.entries ? `Entries from ${covers(r)}.` : ''}`);
    fill(actions, exportMenu(info.id), h('button', { type: 'button', class: 'button', on: { click: () => drop(info, () => go('#/reports')) } }, icon(ICONS.bin), 'Delete'));
    if (!r.entries) return blank('This report is empty', 'No entry passed its filters when it was made.');
    fill(parts.numbers, figures([
      { label: 'Entries', value: r.entries }, { label: 'Errors', value: r.errors, kind: 'error', note: `${percent(r.error_rate)} of entries` }, { label: 'Warnings', value: r.warnings, kind: 'warn' },
      { label: 'Different errors', value: r.error_group_count }, { label: 'Services', value: r.service_count }]));
    timeline.node.hidden = !r.timeline.length;
    if (r.timeline.length) timeline.show(r, r.anomalies.filter(a => !a.template && a.kind !== 'volume_burst'));
    fill(parts.errors, r.error_groups.length ? errorBars(r) : none('No errors.'));
    fill(parts.levels, severityBars(r));
    fill(parts.services, r.services.length ? serviceBars(r) : none('No entry names a service.'));
    fill(parts.unusual, anomalies(r.anomalies.slice(0, 8)));
    fill(parts.messages, bars(r.message_groups.map(g => ({ name: g.template, title: g.example, value: g.entries, parts: [{ value: g.errors, swatch: 'error' }, { value: g.warnings, swatch: 'warn' }, { value: g.entries - g.errors - g.warnings, swatch: 'rest' }] })), { isLog: true }));
    fill(parts.common, keywords(r.keywords));
  });
  return { close() { panel.stop(); timeline.destroy(); } };
}

const CHANGES = { new: 'appeared', rising: 'rose', steady: 'did not change more than by chance', falling: 'fell', stopped: 'stopped' };

/** Two datasets side by side. */
function openComparison(main) {
  const choice = (name, label) => h('label', {}, label, h('select', { name, on: { change: e => change({ [name]: e.target.value }) } }));
  const before = choice('old', 'Before'), after = choice('new', 'After'), body = h('div', { class: 'stacked' });
  const actions = h('button', { type: 'button', class: 'button', hidden: true, on: { click: () => save([JSON.stringify(shown, null, 2)], `logforge-compare-${current().params.get('old')}-${current().params.get('new')}.json`, 'application/json') } }, icon(ICONS.download), 'Save as JSON');
  const panel = new Panel(body);
  let shown, charts = [];
  main.append(h('a', { class: 'more', href: '#/reports' }, 'All reports'), heading('Compare datasets', h('p', { class: 'about' }, 'Shares and rates are compared, so the logs can have different sizes.'), actions),
    h('div', { class: 'row versus' }, before, h('button', { type: 'button', class: 'button bare', 'aria-label': 'Swap the two', title: 'Swap', on: { click: () => change({ old: current().params.get('new'), new: current().params.get('old') }) } }, icon('M5 3 2 6l3 3M2 6h9M11 7l3 3-3 3M14 10H5')), after), panel.node);

  const groups = (title, list, total, text) => list.length > 0 && section(title, h('span', { class: 'hint' }, total > list.length ? `${list.length} of ${count(total)}` : count(total)),
    h('div', { class: 'scroll' }, h('table', { class: 'plain changes stack' }, h('caption', { class: 'unseen' }, title), h('thead', {}, h('tr', {}, ['Error', 'Before', 'After', text].map((t, i) => h('th', { scope: 'col', class: i === 1 || i === 2 ? 'number' : undefined }, t)))),
      h('tbody', {}, list.map(g => h('tr', {}, h('th', { scope: 'row', title: g.example }, severity(g.severity), ' ', g.template), h('td', { class: 'number', 'data-l': 'Before' }, count(g.before)), h('td', { class: 'number', 'data-l': 'After' }, count(g.after)),
        h('td', { 'data-l': text }, trend(g.change), ` ${g.before_per_1000.toFixed(1)} to ${g.after_per_1000.toFixed(1)}`)))))));

  function show(c, names) {
    shown = c;
    actions.hidden = false;
    charts.forEach(chart => chart.destroy());
    const share = (n, all) => all ? n / all : 0;
    const rows = list => list.map(s => ({ name: s.name, numbers: [s.before, s.after], shares: [share(s.before, c.entries.before), share(s.after, c.entries.after)] }));
    const pair = (label, p, kind) => ({ label, value: `${compact(p.before)} / ${compact(p.after)}`, kind });
    const levels = new Pairs({ title: 'Share of each severity', names }), services = new Pairs({ title: 'Share of each service', names });
    charts = [levels, services];
    levels.show(rows(c.severities.filter(s => s.before + s.after > 0)));
    services.show(rows(c.services));
    fill(body,
      h('p', { class: 'verdict' }, 'The share of errors ', h('b', {}, CHANGES[c.error_change] ?? c.error_change), `: ${percent(c.error_rate_before)} before, ${percent(c.error_rate_after)} after.`, !c.complete && ' An analysis reached its limit, so errors may be missing below.'),
      figures([pair('Entries, before / after', c.entries), pair('Errors', c.errors, 'error'), pair('Warnings', c.warnings, 'warn'), { label: 'New errors', value: c.new_group_count }, { label: 'Errors that are gone', value: c.gone_group_count }]),
      h('div', { class: 'columns' }, levels.node, c.services.length > 0 && services.node),
      groups('New errors', c.new_groups, c.new_group_count, 'Per 1,000 entries'), groups('Errors that changed', c.changed_groups, c.changed_group_count, 'Per 1,000 entries'), groups('Errors that are gone', c.gone_groups, c.gone_group_count, 'Per 1,000 entries'),
      h('p', { class: 'hint' }, c.steady_group_count > 0 ? `${plural(c.steady_group_count, 'other error')} did not change more than by chance.` : ''));
  }

  return {
    update({ params }) {
      const [a, b] = [params.get('old') ?? '', params.get('new') ?? ''];
      actions.hidden = true;
      panel.load(async signal => {
        // The list may not have arrived when this page is the first.
        const list = knownDatasets().length ? knownDatasets() : (await get('datasets', { limit: 200 }, signal)).datasets;
        for (const [label, value] of [[before, a], [after, b]]) {
          const select = label.querySelector('select');
          fill(select, h('option', { value: '' }, 'Choose a dataset'), list.map(d => h('option', { value: String(d.id) }, `${tail(d.name)}  (#${d.id})`)), value && !list.some(d => String(d.id) === value) && h('option', { value }, `Dataset ${value}`));
          select.value = value;
        }
        const name = id => `${tail(list.find(d => String(d.id) === id)?.name ?? 'dataset', 26)} #${id}`;
        return a && b && a !== b ? { comparison: await get('datasets/compare', { old: a, new: b, top: 12 }, signal), names: [name(a), name(b)] } : { few: list.length < 2 };
      }, ({ comparison, names, few }) => {
        if (comparison) return show(comparison, names);
        if (few) return blank('Two datasets are needed', 'Add the log from before a change and the one from after it.', h('a', { class: 'button main', href: '#/datasets' }, 'Add logs'));
        return a && a === b ? blank('These are the same dataset', 'Choose another one on one side.') : blank('Choose two datasets', 'For example, the logs from before and after a release.');
      });
    },
    close() { panel.stop(); charts.forEach(c => c.destroy()); },
  };
}

export default function open(main, route) {
  if (route.id === 'compare') return openComparison(main);
  if (route.id) return openOne(main, route.id);
  let list = [], cursor;
  const covering = h('p', { class: 'hint' }), rows = h('tbody'), rest = h('p');
  const button = h('button', { class: 'button main' }, 'Make the report');
  const form = h('form', { class: 'make', on: { submit: make } },
    h('label', {}, 'Name', h('input', { name: 'name', required: true, maxLength: 200, autocomplete: 'off', placeholder: 'Errors in the first week' })),
    h('label', {}, 'Severity', h('select', { name: 'level' }, h('option', { value: '' }, 'All entries'), h('option', { value: 'WARN' }, 'Warnings and errors'), h('option', { value: 'ERROR' }, 'Errors only'))),
    h('label', {}, 'Error category', h('select', { name: 'category' }, h('option', { value: '' }, 'Any'), CATEGORIES.map(c => h('option', { value: c }, words(c))))),
    h('label', {}, 'Services, separated by commas', h('input', { name: 'service', autocomplete: 'off', placeholder: 'All services' })),
    h('label', {}, 'Containing', h('input', { name: 'q', autocomplete: 'off', placeholder: 'Any text' })),
    button);
  const table = h('table', { class: 'plain stack' }, h('thead', {}, h('tr', {}, ['Report', 'Covers', 'Entries', 'Errors', 'Made', ''].map(t => h('th', { scope: 'col', class: ['Entries', 'Errors'].includes(t) ? 'number' : undefined }, t || h('span', { class: 'unseen' }, 'Actions'))))), rows);
  const panel = new Panel(table, rest);
  main.append(heading('Reports', h('p', { class: 'about' }, 'A report keeps the numbers of today, also after its entries are deleted.'), h('a', { class: 'button', href: '#/reports/compare' }, 'Compare datasets')),
    section('New report', null, covering, form), section('Saved reports', null, panel.node));

  async function make(e) {
    e.preventDefault();
    const f = form.elements, { dataset, from, to } = scope();
    const split = v => v.split(',').map(t => t.trim()).filter(Boolean);
    button.disabled = true;
    button.textContent = 'Is being made';
    try {
      const r = await post('reports', { name: f.name.value, datasets: dataset ? [Number(dataset)] : [], from, to, level: f.level.value || undefined, category: split(f.category.value), service: split(f.service.value), q: f.q.value.trim() ? [f.q.value.trim()] : [], steps: steps() });
      go(`#/reports/${r.id}`);
    } catch (error) { notify(reason(error), 'error'); }
    button.disabled = false;
    button.textContent = 'Make the report';
  }

  function show({ reports, next }) {
    list = cursor ? [...list, ...reports] : reports;
    fill(rest, next && h('button', { type: 'button', class: 'button', on: { click: () => read(next) } }, 'Show more'));
    if (!list.length) return blank('No reports yet', 'Name one above to keep the current numbers.');
    fill(rows, list.map(r => h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#/reports/${r.id}` }, r.name)), h('td', { class: 'covers', 'data-l': 'Covers' }, r.source), h('td', { class: 'number', 'data-l': 'Entries' }, count(r.entries)), h('td', { class: 'number', 'data-l': 'Errors' }, count(r.errors)), h('td', { 'data-l': 'Made', title: `${minute(r.created)} UTC` }, ago(r.created)),
      h('td', {}, h('div', { class: 'row end' }, exportMenu(r.id), h('button', { type: 'button', class: 'button bare', 'aria-label': `Delete ${r.name}`, title: 'Delete', on: { click: () => drop(r, () => read()) } }, icon(ICONS.bin)))))));
  }
  const read = at => { cursor = at; return panel.load(signal => get('reports', { limit: 50, cursor }, signal), show); };
  read();
  return {
    update({ params }) {
      const { from, to } = scope(params);
      fill(covering, `It covers ${params.get('dataset') ? datasetName(params.get('dataset')) : 'all datasets'}${from ? ` from ${minute(from)}` : ''}${to ? ` to ${minute(to)}` : ''}, as chosen at the top of the page.`);
    },
    close() { panel.stop(); },
  };
}
