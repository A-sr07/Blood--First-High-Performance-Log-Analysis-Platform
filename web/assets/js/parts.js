// Pieces that several pages show.
import { h, icon } from './dom.js';
import { count, compact, percent, plural, minute, time } from './format.js';
import { bars } from './charts.js';
import { link } from './route.js';

export const SEVERITIES = ['FATAL', 'ERROR', 'WARN', 'NOTICE', 'INFO', 'DEBUG', 'TRACE', 'UNKNOWN'];
export const CATEGORIES = ['timeout', 'database', 'network', 'authentication', 'permission', 'memory', 'storage', 'configuration', 'invalid_input', 'not_found', 'crash', 'other'];

export const words = name => name.replaceAll('_', ' ');

/** The level of an entry: always a word, and a mark in its colour. */
export const severity = name => h('span', { class: 'sev', 'data-sev': name }, name);

/** The title of a page, with what it shows and what can be done there. */
export const heading = (title, about, ...actions) => h('header', { class: 'heading' }, h('div', {}, h('h1', {}, title), about), h('div', { class: 'row' }, actions));

export const section = (title, about, ...content) => h('section', {}, h('div', { class: 'section-head' }, h('h2', {}, title), about), content);

/** Large numbers in one row. */
export const figures = items => h('dl', { class: 'figures' }, items.map(f => h('div', { 'data-kind': f.kind }, h('dt', {}, f.label), h('dd', {}, h('strong', { title: typeof f.value === 'number' ? count(f.value) : undefined }, typeof f.value === 'number' ? compact(f.value) : f.value), f.note && h('span', {}, f.note)))));

/** How many entries each severity has, from the worst down. */
export function severityBars(report, toLogs) {
  return bars(report.severities.filter(s => s.entries > 0 || ['ERROR', 'WARN', 'INFO'].includes(s.severity)).map(s => ({
    name: s.severity, value: s.entries, swatch: `sev-${s.severity.toLowerCase()}`, text: [h('b', {}, compact(s.entries)), h('span', { class: 'part' }, percent(s.entries / Math.max(report.entries, 1)))],
    href: toLogs && s.entries > 0 ? toLogs({ severity: s.severity }) : undefined,
  })));
}

export function serviceBars(report, toLogs) {
  return bars(report.services.map(s => ({
    name: s.service, value: s.entries, text: [h('b', {}, compact(s.entries)), h('span', { class: 'part long' }, plural(s.errors, 'error'))],
    parts: [{ value: s.errors, swatch: 'error' }, { value: s.warnings, swatch: 'warn' }, { value: s.entries - s.errors - s.warnings, swatch: 'rest' }],
    href: toLogs?.({ service: s.service }),
  })));
}

const TRENDS = { new: 'new', rising: 'rising', steady: 'steady', falling: 'falling', stopped: 'stopped' };
const ARROWS = { new: 'M8 3v10M3 8h10', rising: 'M4 12 12 4M6 4h6v6', steady: 'M3 8h10', falling: 'M4 4l8 8M12 6v6H6', stopped: 'M4 4h8v8H4z' };

/** How the errors of a group changed from the first to the second half of the period. */
export const trend = name => name && h('span', { class: 'trend', 'data-trend': name, title: name === 'new' ? 'Not in the first half of the period' : 'From the first to the second half of the period' }, icon(ARROWS[name]), TRENDS[name]);

/** The most frequent errors in a report, as a ranking. */
export function errorBars(report, toLogs) {
  return bars(report.error_groups.map(g => ({
    name: g.template, title: g.example, value: g.errors, swatch: 'error',
    text: [trend(g.trend), h('b', {}, compact(g.errors))],
    href: toLogs?.(g),
  })), { isLog: true });
}

const KINDS = { error_burst: 'Many errors', volume_burst: 'Many entries', volume_drop: 'Few entries' };

/** Periods that differ from those before them, in words. */
export function anomalies(list, pick) {
  if (!list.length) return h('p', { class: 'quiet' }, 'No unusual periods. Each step is compared with the average of the 20 before it.');
  return h('ol', { class: 'unusual' }, list.map(a => {
    const what = a.kind === 'error_burst' ? 'errors' : 'entries';
    const when = `${minute(a.start)} to ${time(a.end).slice(a.end.slice(0, 10) === a.start.slice(0, 10) ? 11 : 0, 16)}`;
    return h('li', {},
      h('b', { 'data-kind': a.kind }, KINDS[a.kind] ?? words(a.kind)),
      pick ? h('button', { type: 'button', class: 'plain-link', on: { click: () => pick(a) } }, when) : h('span', {}, when),
      h('span', {}, `${count(a.count)} ${what}. The most in one step was ${count(a.extreme)}, where ${count(Math.round(a.usual * 10) / 10)} are usual.`.replace('The most', a.kind === 'volume_drop' ? 'The least' : 'The most')),
      a.template && h('code', {}, a.template));
  }));
}

export const keywords = list => h('ul', { class: 'words' }, list.map(k => h('li', {}, k.keyword, h('span', {}, compact(k.entries)))));

/** What period a report covers. */
export const covers = report => report.first_event ? `${minute(report.first_event)} to ${minute(report.last_event)} UTC` : 'no entry has a time';

export const steps = () => matchMedia('(max-width: 700px)').matches ? 70 : 180;

/** The address of the explorer with these filters, in the same scope. */
export const logs = params => link('logs', params);

/** Gives the browser a file to save. */
export function save(blobs, name, type) {
  const url = URL.createObjectURL(new Blob(blobs, { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** A button that opens a list of actions. */
export function menu(label, path, items) {
  const box = h('details', { class: 'menu' }, h('summary', { class: 'button' }, path && icon(path), label), h('div', { class: 'menu-list' }, items));
  box.addEventListener('click', e => { if (e.target.closest('.menu-list a, .menu-list button')) box.open = false; });
  return box;
}
