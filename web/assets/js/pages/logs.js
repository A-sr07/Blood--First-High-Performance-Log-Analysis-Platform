// The explorer: search, filters, pages of entries, and one entry in full.
import { h, fill, icon, ICONS, debounce, notify } from '../dom.js';
import { get, part } from '../api.js';
import { Panel, Latest, blank, stopped, reason } from '../load.js';
import { Timeline } from '../charts.js';
import { count, plural, time, instant } from '../format.js';
import { current, change, scope, link, SCOPE } from '../route.js';
import { live } from '../live.js';
import { heading, severity, SEVERITIES, CATEGORIES, words, menu, save, steps } from '../parts.js';
import { nothing } from './overview.js';

/** Filters in the address, named as the server names them. */
const TEXT = ['q', 'any', 'exclude'];
const LISTS = ['severity', 'service', 'source', 'category'];
const SINGLE = ['mode', 'case_sensitive', 'level', 'request_id', 'group'];
const ORDER = ['sort', 'order'];

/** Above this many stored entries, matches are only counted on request. */
const COUNT_FREELY = 300_000;
/** How often a search that ran out of time goes on by itself. */
const GO_ON = 5;
/** Parts of an export that are joined into one file. */
const MOST_PARTS = 20;

const filters = params => Object.fromEntries([...TEXT, ...LISTS].map(n => [n, params.getAll(n)]).concat(SINGLE.map(n => [n, params.get(n)])).filter(([, v]) => v?.length));
const hasText = f => TEXT.some(n => f[n]);

/** Splits a message so that what was searched for stands out. Regular expressions are left to the server. */
function marked(text, f) {
  const terms = [...f.q ?? [], ...f.any ?? []];
  if (!terms.length || f.mode === 'regex') return text;
  const same = f.case_sensitive ? s => s : s => s.toLowerCase();
  const where = same(text), out = [];
  if (where.length !== text.length) return text;
  let at = 0;
  while (at < text.length) {
    let next = -1, length = 0;
    for (const t of terms) {
      const i = where.indexOf(same(t), at);
      if (i >= 0 && t && (next < 0 || i < next || i === next && t.length > length)) { next = i; length = t.length; }
    }
    if (next < 0) break;
    out.push(text.slice(at, next), h('mark', {}, text.slice(next, next + length)));
    at = next + length;
  }
  return [...out, text.slice(at)];
}

export default function open(main) {
  let cursors = [null], shownFilters, page = null, limit = 50;
  const counting = new Latest(), entry = new Latest(), exporting = new Latest();

  // Search and filters
  const search = h('input', { id: 'search', type: 'search', placeholder: 'Search messages and fields', 'aria-label': 'Search', autocomplete: 'off', spellcheck: 'false' });
  const mode = h('select', { 'aria-label': 'How to read the search', on: { change: () => set({ mode: mode.value }) } }, [['', 'Text'], ['word', 'Whole words'], ['regex', 'Regular expression']].map(([value, text]) => h('option', { value }, text)));
  const sensitive = h('input', { type: 'checkbox', on: { change: () => set({ case_sensitive: sensitive.checked && 'true' }) } });
  const severities = h('div', { class: 'levels', role: 'group', 'aria-label': 'Severity' }, SEVERITIES.map(s => h('button', { type: 'button', 'data-sev': s, 'aria-pressed': 'false', on: { click: () => toggle('severity', s) } }, s)));
  const services = h('div', { class: 'menu-list checks' }), serviceMenu = h('details', { class: 'menu' }, h('summary', { class: 'button' }, 'Service'), services);
  const listed = text => text.split(',').map(t => t.trim()).filter(Boolean);
  const field = (name, label, hint) => h('label', {}, label, h('input', { name, placeholder: hint, autocomplete: 'off', spellcheck: 'false' }));
  const more = h('form', { class: 'more-filters', hidden: true, id: 'more-filters', on: { submit: e => { e.preventDefault(); applyMore(); }, change: () => applyMore() } },
    field('also', 'Also contains', 'timeout, user 102'), field('any', 'Any of these', 'smtp, imap'), field('exclude', 'None of these', 'health check'),
    field('source', 'Source file', 'api*.log'), field('request_id', 'Request', 'req-1008'),
    h('label', {}, 'Error category', h('select', { name: 'category' }, h('option', { value: '' }, 'Any'), CATEGORIES.map(c => h('option', { value: c }, words(c))))),
    h('button', { class: 'unseen' }, 'Apply'));
  const moreButton = h('button', { type: 'button', class: 'button', 'aria-expanded': 'false', 'aria-controls': 'more-filters', on: { click: () => { more.hidden = !more.hidden; moreButton.setAttribute('aria-expanded', String(!more.hidden)); } } }, 'More filters');
  const active = h('div', { class: 'active' });

  const set = (params, replace) => change({ entry: undefined, ...params }, replace);
  function toggle(name, value) {
    const now = current().params.getAll(name);
    set({ [name]: now.includes(value) ? now.filter(v => v !== value) : [...now, value] });
  }
  const typed = debounce(() => set({ q: [search.value, ...listed(more.elements.also.value)] }, true), 300);
  search.addEventListener('input', typed);
  search.addEventListener('keydown', e => { if (e.key === 'Enter') { typed.cancel(); set({ q: [search.value, ...listed(more.elements.also.value)] }); } });
  function applyMore() {
    const f = more.elements;
    set({ q: [search.value, ...listed(f.also.value)], any: listed(f.any.value), exclude: listed(f.exclude.value), source: listed(f.source.value), request_id: f.request_id.value.trim(), category: f.category.value });
  }

  // Results
  const summary = h('div', { class: 'matches' });
  const timeline = new Timeline({ title: 'Matching entries over time', height: 96, pick: (from, to) => set({ from, to, last: undefined }) });
  const sort = h('select', { 'aria-label': 'Order', on: { change: () => { const [s, o] = sort.value.split(' '); set({ sort: s === 'time' ? undefined : s, order: o === 'desc' ? undefined : o }); } } },
    [['time desc', 'Newest first'], ['time asc', 'Oldest first'], ['entry desc', 'Last stored first'], ['entry asc', 'First stored first']].map(([value, text]) => h('option', { value }, text)));
  const size = h('select', { 'aria-label': 'Entries on a page', on: { change: () => { limit = Number(size.value); cursors = [null]; read(); } } }, [50, 100, 200].map(n => h('option', { value: String(n) }, `${n} a page`)));
  const rows = h('tbody'), note = h('p', { class: 'hint', role: 'status' });
  const table = h('table', { class: 'entries' }, h('caption', { class: 'unseen' }, 'Entries. Use the arrow keys to move between them.'),
    h('thead', {}, h('tr', {}, ['Time (UTC)', 'Severity', 'Service', 'Message', 'Source'].map(t => h('th', { scope: 'col' }, t)))), rows);
  const step = (run, ...content) => h('button', { type: 'button', class: 'button', on: { click: run } }, content);
  const before = step(() => { cursors.pop(); turn(); }, icon(ICONS.back), 'Previous');
  const after = step(() => { cursors.push(page.next); turn(); }, 'Next', icon(ICONS.next));
  const place = h('span', { class: 'place' });
  const newer = h('button', { type: 'button', class: 'plain-link', hidden: true, on: { click: () => { newer.hidden = true; cursors = [null]; read(); offerCount(filters(current().params)); } } }, 'New entries were stored. Show them');
  const hear = live.on('entries', () => { newer.hidden = false; });
  const results = new Panel(table, note);
  const drawer = h('aside', { class: 'drawer', hidden: true, 'aria-label': 'One entry' });
  const exports = menu('Export', ICONS.download, [['csv', 'CSV'], ['jsonl', 'JSON Lines'], ['text', 'Text']].map(([format, text]) => h('button', { type: 'button', on: { click: () => download(format) } }, text)));

  main.append(heading('Explorer', null, exports),
    h('div', { class: 'filters' }, h('div', { class: 'search' }, search, mode, h('label', { class: 'check' }, sensitive, 'Match case')), h('div', { class: 'row' }, severities, h('span', { class: 'fill' }), serviceMenu, moreButton), more, active),
    summary, timeline.node,
    h('div', { class: 'results' }, h('div', { class: 'list' }, h('div', { class: 'row pager' }, sort, size, newer, h('span', { class: 'fill' }), place, before, after), results.node), drawer));
  timeline.node.hidden = true;

  // The list takes one stop of the Tab key, and the arrow keys move inside it.
  rows.addEventListener('keydown', e => {
    const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    const row = move && e.target.closest('tr');
    const next = row && (move > 0 ? row.nextElementSibling : row.previousElementSibling)?.querySelector('button');
    if (!next) return;
    e.preventDefault();
    next.focus();
    if (!drawer.hidden) next.click();
  });
  main.addEventListener('keydown', e => { if (e.key === 'Escape' && !drawer.hidden && !e.target.closest('.menu')) closeEntry(); });

  function closeEntry() {
    const id = current().params.get('entry');
    change({ entry: undefined }, true);
    rows.querySelector(`tr[data-id="${CSS.escape(id ?? '')}"] button`)?.focus();
  }

  const request = f => ({ ...scope(), ...f, ...Object.fromEntries(ORDER.map(n => [n, current().params.get(n)])) });

  /** Reads a page. A search that ran out of time goes on where it stopped, some times by itself. */
  async function readPage(f, signal) {
    const out = { entries: [], next: cursors.at(-1), searched: 0, complete: false };
    for (let tries = 0; tries < GO_ON && !out.complete; tries++) {
      const p = await get(hasText(f) ? 'logs/search' : 'logs', { ...request(f), limit: limit - out.entries.length, cursor: out.next }, signal);
      out.entries.push(...p.entries);
      out.searched += p.searched;
      out.next = p.next;
      out.complete = p.complete || !p.next || out.entries.length === limit;
    }
    return out;
  }

  function showPage(p, f) {
    page = p;
    const start = (cursors.length - 1) * limit;
    before.disabled = cursors.length === 1;
    after.disabled = !p.next;
    place.textContent = p.entries.length ? `${count(start + 1)} to ${count(start + p.entries.length)}` : '';
    fill(note, !p.complete && ['The search is taking long. ', `${count(p.searched)} entries were looked at so far. `, h('button', { type: 'button', class: 'button', on: { click: () => { cursors.push(p.next); turn(); } } }, 'Go on searching')]);
    if (!p.entries.length && p.complete) {
      if (cursors.length > 1) return blank('No more entries', 'The page before this one was the last.');
      if (Object.keys(f).length === 0) return nothing(live.totals ?? { entries: 0 });
      return blank('Nothing matches', 'No entry in this dataset and period passes all filters.', h('button', { type: 'button', class: 'button', on: { click: clear } }, 'Remove the filters'));
    }
    const chosen = current().params.get('entry');
    fill(rows, p.entries.map((e, i) => h('tr', { 'data-id': e.id, 'aria-current': String(e.id) === chosen && 'true' },
      h('td', { class: 'when' }, e.timestamp ? time(e.timestamp) : h('span', { class: 'quiet' }, 'no time')), h('td', {}, severity(e.severity)), h('td', { class: 'service' }, e.service ?? ''),
      h('td', { class: 'message' }, h('button', { type: 'button', tabIndex: i ? -1 : 0, on: { click: () => change({ entry: e.id }, true), focus: focused } }, marked(e.message || '(no message)', f))),
      h('td', { class: 'source', title: `${e.source}:${e.line}` }, h('div', {}, h('span', {}, e.source), `:${e.line}`)))));
  }

  /** The Tab key returns to the entry that was used last. */
  function focused(e) {
    for (const b of rows.querySelectorAll('button[tabindex="0"]')) b.tabIndex = -1;
    e.currentTarget.tabIndex = 0;
  }

  const read = () => { const f = filters(current().params); return results.load(signal => readPage(f, signal), p => showPage(p, f)); };
  const turn = async () => { await read(); table.closest('.list').scrollIntoView({ block: 'nearest' }); };
  const clear = () => { search.value = ''; more.reset(); set(Object.fromEntries([...TEXT, ...LISTS, ...SINGLE].map(n => [n, undefined]))); };

  /** How many entries match, and when they were written. */
  async function countMatches(f) {
    const signal = counting.signal();
    summary.setAttribute('aria-busy', 'true');
    try {
      const { report: r, complete } = await get('stats', { ...scope(), ...f, top: 1, steps: steps() }, signal);
      if (signal.aborted) return;
      fill(summary, h('p', { role: 'status' }, h('b', {}, plural(r.entries, 'entry matches', 'entries match')), `, with ${plural(r.errors, 'error')} and ${plural(r.warnings, 'warning')}.`, !complete && ' The count ran out of time and is too low.'));
      timeline.node.hidden = r.timeline.length === 0;
      if (r.timeline.length) timeline.show(r);
    } catch (error) {
      if (signal.aborted || stopped(error)) return;
      // The list says what is wrong with a search.
      fill(summary);
      timeline.node.hidden = true;
    }
    summary.removeAttribute('aria-busy');
  }

  function offerCount(f) {
    counting.stop();
    if (!live.totals || live.totals.entries <= COUNT_FREELY) return countMatches(f);
    timeline.node.hidden = true;
    fill(summary, h('p', {}, h('button', { type: 'button', class: 'button', on: { click: () => countMatches(f) } }, 'Count the matches'), ` This reads all ${count(live.totals.entries)} stored entries.`));
  }

  /** Shows what the address asks for in the controls, but leaves the one alone that is being used. */
  function showFilters(params, f) {
    const put = (input, value) => { if (input !== document.activeElement) input.value = value; };
    put(search, f.q?.[0] ?? '');
    mode.value = f.mode ?? '';
    sensitive.checked = Boolean(f.case_sensitive);
    for (const b of severities.children) b.setAttribute('aria-pressed', String(f.severity?.includes(b.dataset.sev) ?? false));
    const e = more.elements;
    put(e.also, (f.q ?? []).slice(1).join(', '));
    for (const name of ['any', 'exclude', 'source']) put(e[name], (f[name] ?? []).join(', '));
    put(e.request_id, f.request_id ?? '');
    put(e.category, f.category?.[0] ?? '');
    serviceMenu.firstChild.textContent = f.service ? `Service: ${f.service.length === 1 ? f.service[0] : f.service.length}` : 'Service';
    sort.value = `${params.get('sort') ?? 'time'} ${params.get('order') ?? 'desc'}`;
    const chip = (text, without) => h('button', { type: 'button', class: 'chip', title: 'Remove this filter', on: { click: () => set(without) } }, text, icon(ICONS.close));
    const chips = [];
    if (f.level) chips.push(chip(`${f.level} or worse`, { level: undefined }));
    if (f.group) chips.push(chip(`error group ${f.group}`, { group: undefined }));
    if (f.request_id) chips.push(chip(`request ${f.request_id}`, { request_id: undefined }));
    for (const name of ['service', 'source', 'category']) for (const v of f[name] ?? []) chips.push(chip(`${name} ${words(v)}`, { [name]: f[name].filter(x => x !== v) }));
    for (const v of (f.q ?? []).slice(1)) chips.push(chip(`contains ${v}`, { q: f.q.filter(x => x !== v) }));
    for (const v of f.any ?? []) chips.push(chip(`maybe ${v}`, { any: f.any.filter(x => x !== v) }));
    for (const v of f.exclude ?? []) chips.push(chip(`without ${v}`, { exclude: f.exclude.filter(x => x !== v) }));
    fill(active, chips, Object.keys(f).length > 0 && h('button', { type: 'button', class: 'plain-link', on: { click: clear } }, 'Remove all filters'));
  }

  serviceMenu.addEventListener('toggle', async () => {
    if (!serviceMenu.open) return;
    const chosen = current().params.getAll('service');
    try {
      const { services: list } = await get('services', { ...scope(), limit: 200 });
      const names = [...new Set([...chosen, ...list.map(s => s.service).filter(Boolean)])];
      const total = Object.fromEntries(list.map(s => [s.service, s.entries]));
      fill(services, names.length ? names.map(n => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: chosen.includes(n), on: { change: () => toggle('service', n) } }), n, h('span', {}, count(total[n] ?? 0)))) : h('p', { class: 'quiet' }, 'No entry names a service.'));
    } catch (error) { fill(services, h('p', { class: 'quiet' }, reason(error))); }
  });

  /** One entry with its original text, beside the list. */
  async function showEntry(id) {
    for (const row of rows.children) if (row.dataset.id === id) row.setAttribute('aria-current', 'true'); else row.removeAttribute('aria-current');
    const signal = entry.signal();
    if (!id) { drawer.hidden = true; return; }
    let e;
    try { e = await get(`logs/${encodeURIComponent(id)}`, {}, signal); } catch (error) {
      if (signal.aborted || stopped(error)) return;
      e = null;
      fill(drawer, head(`Entry ${id}`), h('p', { class: 'quiet' }, reason(error)));
      drawer.hidden = false;
      return;
    }
    if (signal.aborted) return;
    const at = e.timestamp && Date.parse(e.timestamp);
    const row = (name, value) => value !== undefined && value !== null && [h('dt', {}, name), h('dd', {}, value)];
    const only = params => link('logs', { entry: id, ...params });
    fill(drawer, head(severity(e.severity)),
      h('p', { class: 'said' }, e.message || '(no message)'),
      h('dl', {}, row('Time', e.timestamp ? `${time(e.timestamp)} UTC` : 'The entry has none'), row('Service', e.service), row('Thread', e.thread), row('Request', e.request_id),
        row('Source', `${e.source}, line ${count(e.line)}`), row('Dataset', h('a', { href: link('logs', { dataset: e.dataset, from: undefined, to: undefined, last: undefined, entry: id }) }, `#${e.dataset}`)), row('Problem', e.problem),
        Object.entries(e.fields ?? {}).map(([name, value]) => row(name, typeof value === 'string' ? value : JSON.stringify(value)))),
      h('div', { class: 'row' },
        e.request_id && h('a', { class: 'button', href: only({ request_id: e.request_id, from: undefined, to: undefined, last: undefined }) }, 'Whole request'),
        at && h('a', { class: 'button', href: only({ from: instant(at - 30_000), to: instant(at + 30_000), last: undefined }) }, '30 seconds around it'),
        e.service && h('a', { class: 'button', href: only({ service: e.service }) }, 'Same service')),
      h('div', { class: 'section-head' }, h('h3', {}, 'Original text'), h('button', { type: 'button', class: 'button', on: { click: () => copy(e.raw) } }, icon(ICONS.copy), 'Copy')),
      h('pre', { tabIndex: 0 }, e.raw),
      (e.truncated || e.lossy) && h('p', { class: 'hint' }, e.truncated && 'The entry was too long, so its end is missing. ', e.lossy && 'It was not valid UTF-8, so some characters were replaced.'));
    drawer.hidden = false;
  }
  const head = title => h('div', { class: 'section-head' }, h('h2', {}, title), h('button', { type: 'button', class: 'button bare', 'aria-label': 'Close the entry', on: { click: closeEntry } }, icon(ICONS.close)));

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); notify('Copied'); } catch { notify('The browser did not allow copying.', 'error'); }
  }

  /** Saves everything that matches. The server gives at most 50,000 entries at once, so parts are joined. */
  async function download(format) {
    const signal = exporting.signal(), blobs = [];
    const params = { ...request(filters(current().params)), format };
    notify('The export is being made.');
    try {
      let cursor;
      do {
        const p = await part({ ...params, cursor }, signal);
        blobs.push(p.blob);
        cursor = p.next;
      } while (cursor && blobs.length < MOST_PARTS);
      save(blobs, `logforge.${{ csv: 'csv', jsonl: 'jsonl', text: 'log' }[format]}`, blobs[0].type);
      if (cursor) notify('The export was too large and is not complete. Use "logforge export --stored" for all of it.', 'error');
    } catch (error) { if (!stopped(error)) notify(reason(error), 'error'); }
  }

  return {
    update({ params }) {
      const f = filters(params);
      const now = JSON.stringify([f, [...SCOPE, ...ORDER].map(n => params.get(n))]);
      if (now !== shownFilters) {
        shownFilters = now;
        newer.hidden = true;
        cursors = [null];
        showFilters(params, f);
        read();
        offerCount(f);
      }
      showEntry(params.get('entry'));
    },
    close() { hear(); typed.cancel(); results.stop(); counting.stop(); entry.stop(); exporting.stop(); timeline.destroy(); },
  };
}
