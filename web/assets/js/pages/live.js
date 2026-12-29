// New entries as they are stored, with counters.
import { h, fill, icon, ICONS } from '../dom.js';
import { get } from '../api.js';
import { stopped, reason, Latest } from '../load.js';
import { count, compact, plural, time } from '../format.js';
import { legend } from '../charts.js';
import { live } from '../live.js';
import { heading, section, severity, SEVERITIES, figures, trend } from '../parts.js';
import { link } from '../route.js';

/** Entries kept in the list. */
const KEEP = 300;
/** More new entries than this are not all fetched; the newest are. */
const MOST = 500;
/** Length of a column in the small chart, and how many there are. */
const SLOT = 5000, SLOTS = 60;

export default function open(main) {
  let paused = false, start = live.totals, seen = live.last, waiting = 0, reading = false, tally = {};
  const hidden = new Set();
  const request = new Latest();
  const opened = Date.now();
  const slots = Array.from({ length: SLOTS }, () => ({ entries: 0, errors: 0 }));
  let slotAt = Math.floor(Date.now() / SLOT);

  const state = h('div', { class: 'watching' }), numbers = h('div'), pulse = h('div', { class: 'pulse', role: 'img' }), busiest = h('p', { class: 'hint' }), notice = h('p', { class: 'hint', role: 'status' });
  const list = h('ul', { class: 'feed tall', 'aria-label': 'New entries, newest first' });
  const levels = h('div', { class: 'levels', role: 'group', 'aria-label': 'Severities to show' });
  const fresh = h('div');
  const pauseButton = h('button', { type: 'button', class: 'button main', on: { click: () => pause(!paused) } });
  const empty = h('p', { class: 'quiet' }, 'Nothing has arrived since this page was opened. New entries appear here as soon as they are stored.');

  main.append(heading('Live', null, h('button', { type: 'button', class: 'button', on: { click: reset } }, 'Clear'), pauseButton),
    state, numbers,
    h('figure', { class: 'chart arrivals' }, h('figcaption', {}, h('span', { class: 'chart-title' }, `Arrivals in the last ${SLOT * SLOTS / 60_000} minutes`), legend([{ name: 'Errors', swatch: 'error' }, { name: 'Other entries', swatch: 'rest' }])), pulse, busiest),
    h('div', { class: 'columns wide-left arriving' }, section('New entries', null, levels, notice, empty, list), section('Latest errors', h('a', { class: 'more', href: '#/errors?sort=latest' }, 'All errors'), fresh)));

  function pause(on) {
    paused = on;
    fill(pauseButton, icon(on ? ICONS.play : ICONS.pause), on ? 'Resume' : 'Pause');
    pauseButton.setAttribute('aria-pressed', String(on));
    tell();
    if (!on) read();
  }

  /** What has been left out of the list, if anything. */
  function tell(text) {
    fill(notice, text ?? (paused ? `Paused. ${waiting ? `${plural(waiting, 'new entry waits', 'new entries wait')}.` : 'The counters go on.'}` : ''));
  }

  function reset() {
    start = live.totals;
    waiting = 0;
    tally = {};
    fill(list);
    empty.hidden = false;
    for (const s of slots) s.entries = s.errors = 0;
    showNumbers();
    showLevels();
  }

  function showState() {
    const m = live.monitor, parts = [];
    if (live.state === 'lost') parts.push(h('p', { class: 'warnings' }, 'The connection to the server is lost. It is tried again until it works, and no entry is missed.'));
    if (m?.error) parts.push(h('p', { class: 'warnings' }, `Watching ended: ${m.error}`));
    if (m?.burst) parts.push(h('p', { class: 'warnings' }, 'There are many more errors than usual right now.'));
    if (m?.waits) parts.push(h('p', { class: 'warnings' }, 'Another program uses the database, so new entries wait.'));
    if (m?.files.length) {
      parts.push(h('ul', {}, m.files.map(f => h('li', { 'data-state': f.state }, h('span', { class: 'lamp', 'aria-hidden': 'true' }), h('code', {}, f.path),
        h('span', {}, f.state === 'waiting' ? `cannot be read now${f.note ? `: ${f.note}` : ''}` : `${plural(f.stored, 'entry', 'entries')} stored${f.note ? `, ${f.note}` : ''}`)))));
    } else if (m) {
      parts.push(h('p', { class: 'quiet' }, 'No file is watched. Start the server with ', h('code', {}, 'logforge serve --watch app.log'), ' to follow one. Uploads and imports appear here too.'));
    }
    fill(state, parts);
  }

  function showNumbers() {
    const t = live.totals ?? { entries: 0, errors: 0, warnings: 0, last_entry: 0 }, s = start ?? t;
    // Deleting a dataset makes the totals smaller.
    const [errors, warnings] = [Math.max(t.errors - s.errors, 0), Math.max(t.warnings - s.warnings, 0)];
    const entries = Math.max(t.entries - s.entries, errors + warnings);
    fill(numbers, figures([
      { label: 'New entries', value: entries, note: 'since this page was opened' },
      { label: 'Errors', value: errors, kind: 'error' }, { label: 'Warnings', value: warnings, kind: 'warn' }, { label: 'Other entries', value: entries - errors - warnings },
    ]));
  }

  /** The severities of the entries in the list. Each one can be hidden. */
  function showLevels() {
    fill(levels, SEVERITIES.filter(s => tally[s]).map(s => h('button', { type: 'button', 'data-sev': s, 'aria-pressed': String(!hidden.has(s)), on: { click: () => { if (!hidden.delete(s)) hidden.add(s); showLevels(); showHidden(); } } }, `${s} ${compact(tally[s])}`)));
  }
  function showHidden() { for (const row of list.children) row.hidden = hidden.has(row.dataset.sev); }

  function movePulse() {
    const now = Math.floor(Date.now() / SLOT);
    for (; slotAt < now; slotAt++) { slots.shift(); slots.push({ entries: 0, errors: 0 }); }
    const most = Math.max(...slots.map(s => s.entries), 1);
    fill(pulse, slots.map(s => {
      const column = h('span'), errors = h('i', { class: 'swatch error' }), rest = h('i', { class: 'swatch rest' });
      errors.style.height = `${s.errors / most * 100}%`;
      rest.style.height = `${(s.entries - s.errors) / most * 100}%`;
      column.append(rest, errors);
      return column;
    }));
    const high = Math.max(...slots.map(s => s.entries));
    fill(busiest, high ? `One column is ${SLOT / 1000} seconds. The highest has ${plural(high, 'entry', 'entries')}.` : 'Nothing has arrived yet.');
    const sum = slots.reduce((n, s) => n + s.entries, 0);
    pulse.setAttribute('aria-label', `${plural(sum, 'new entry', 'new entries')} in the last ${SLOT * SLOTS / 60_000} minutes`);
  }

  function push(entries) {
    if (!entries.length) return;
    empty.hidden = true;
    const rows = entries.map(e => {
      tally[e.severity] = (tally[e.severity] ?? 0) + 1;
      return h('li', { 'data-sev': e.severity, hidden: hidden.has(e.severity) }, h('time', {}, e.timestamp ? time(e.timestamp).slice(11) : 'no time'), severity(e.severity), h('span', { class: 'service' }, e.service ?? ''),
        h('a', { href: link('logs', { sort: 'entry', entry: e.id }) }, e.message || '(no message)'));
    });
    list.prepend(...rows.reverse());
    while (list.children.length > KEEP) { tally[list.lastChild.dataset.sev]--; list.lastChild.remove(); }
    showLevels();
  }

  /** Fetches what was stored after the last entry in the list. */
  async function read() {
    if (paused || reading || seen === null) return;
    reading = true;
    const signal = request.signal();
    try {
      let skipped = 0;
      while (!paused && live.last > seen) {
        if (live.last - seen > MOST) {
          skipped = live.last - KEEP - seen;
          seen = live.last - KEEP;
        }
        const page = await get('logs', { sort: 'entry', order: 'asc', cursor: `e${seen}`, limit: KEEP }, signal);
        push(page.entries);
        seen = page.entries.at(-1)?.id ?? live.last;
      }
      waiting = 0;
      tell(skipped ? `So many entries arrived that ${count(skipped)} are not in this list. They are stored and in the explorer.` : undefined);
      readErrors();
    } catch (error) {
      if (!stopped(error)) tell(reason(error));
    }
    reading = false;
  }

  const errorRequest = new Latest();
  let errorsKnown = -1;
  async function readErrors() {
    if (live.totals?.errors === errorsKnown) return;
    errorsKnown = live.totals?.errors;
    const signal = errorRequest.signal();
    try {
      const { groups } = await get('errors/groups', { sort: 'latest', limit: 8 }, signal);
      fill(fresh, groups.length ? h('ul', { class: 'latest' }, groups.map(g => h('li', {}, h('a', { href: `#/errors?sort=latest&open=${encodeURIComponent(g.template)}` }, g.template), h('span', {}, g.first && Date.parse(g.first) >= opened && [trend('new'), ' since this page was opened, '], `${plural(g.errors, 'time')}, last ${g.last ? time(g.last).slice(0, 19) : 'at an unknown time'}`)))) : h('p', { class: 'quiet' }, 'No errors are stored.'));
    } catch (error) { if (!stopped(error)) fill(fresh, h('p', { class: 'quiet' }, reason(error))); }
  }

  const offs = [
    live.on('entries', data => {
      start ??= data.totals;
      const before = seen ?? 0;
      // An event names the totals, so the counters are right even for entries that are not fetched.
      const added = Math.max(data.added ?? data.totals.last_entry - before, 0);
      movePulse();
      slots.at(-1).entries += added;
      slots.at(-1).errors += Math.min(Math.max(data.totals.errors - (lastErrors ?? data.totals.errors), 0), added);
      lastErrors = data.totals.errors;
      movePulse();
      showNumbers();
      if (paused) { waiting = Math.max(live.last - seen, 0); tell(); }
      read();
    }),
    live.on('status', () => { if (start === null) { start = live.totals; seen = live.last; lastErrors = live.totals.errors; showNumbers(); } showState(); }),
    live.on('monitor', showState), live.on('state', showState), live.on('burst', showState),
  ];
  // The server tells when the state of a file changes, but not of each entry that it stored.
  const statusRequest = new Latest();
  let asking;
  offs.push(live.on('entries', () => asking ??= setTimeout(async () => {
    asking = undefined;
    try { live.monitor = await get('monitor', {}, statusRequest.signal()); showState(); } catch { /* the lamp tells of a lost connection */ }
  }, 1000)));
  let lastErrors = live.totals?.errors;
  const clock = setInterval(movePulse, SLOT);
  live.keep = true;
  pause(false);
  showState();
  showNumbers();
  movePulse();
  readErrors();

  return { close() { live.keep = false; clearInterval(clock); clearTimeout(asking); request.stop(); errorRequest.stop(); statusRequest.stop(); offs.forEach(off => off()); } };
}
