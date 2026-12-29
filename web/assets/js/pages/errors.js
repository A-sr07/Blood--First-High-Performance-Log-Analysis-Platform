// Which errors there are, how often each occurs, and when there were unusually many.
import { h, fill } from '../dom.js';
import { get } from '../api.js';
import { Panel } from '../load.js';
import { Timeline, bars } from '../charts.js';
import { count, compact, percent, plural, span, time, minute } from '../format.js';
import { scope, link, change, current } from '../route.js';
import { follow } from '../live.js';
import { heading, section, figures, anomalies, trend, severity, covers, steps, words, logs } from '../parts.js';
import { nothing } from './overview.js';

const PAGE = 50;

export default function open(main) {
  const zoom = (from, to) => change({ from, to, last: undefined });
  const timeline = new Timeline({ title: 'Errors over time', height: 200, pick: zoom, only: 'errors' });
  const about = h('p', { class: 'about' }), numbers = h('div'), unusual = h('div'), services = h('div'), rows = h('tbody'), rest = h('p', { class: 'hint' });
  const order = h('select', { 'aria-label': 'Order', on: { change: () => change({ sort: order.value === 'errors' ? undefined : order.value }) } }, h('option', { value: 'errors' }, 'Most errors first'), h('option', { value: 'latest' }, 'Latest first'));
  const table = h('table', { class: 'groups' }, h('caption', { class: 'unseen' }, 'Groups of similar errors'),
    h('thead', {}, h('tr', {}, ['Message', 'Category', 'Errors', 'Trend', 'Last seen (UTC)'].map(t => h('th', { scope: 'col' }, t)))), rows);
  const panel = new Panel(numbers, timeline.node,
    h('div', { class: 'columns' }, section('Unusual periods', null, unusual), section('Errors by service', null, services)),
    section('Similar errors', order, h('p', { class: 'hint' }, 'Messages that differ only in numbers, addresses and names are counted together.'), table, rest));
  main.append(heading('Errors', about), panel.node);
  let limit = PAGE, shownScope, detail = null, groups = null, known;

  function show([{ totals, report: r, complete }, page]) {
    fill(about, r.entries ? covers(r) : '', !complete && h('b', {}, ' The analysis ran out of time, so this covers only a part.'));
    if (!r.entries) return nothing(totals);
    fill(numbers, figures([
      { label: 'Errors', value: r.errors, kind: 'error', note: `${percent(r.error_rate)} of ${plural(r.entries, 'entry', 'entries')}` },
      { label: 'Fatal', value: r.severities[0].entries, kind: 'fatal' },
      { label: 'Different errors', value: r.error_group_count, note: 'after grouping' },
      { label: 'Repeated errors', value: r.repeated_error_count, note: 'occurred three times or more' },
    ]));
    timeline.show(r, r.anomalies.filter(a => !a.template && a.kind === 'error_burst'));
    fill(unusual, anomalies(r.anomalies.filter(a => a.kind === 'error_burst').slice(0, 8), a => zoom(a.start, a.end)));
    const failing = r.services.filter(s => s.errors > 0).sort((a, b) => b.errors - a.errors).slice(0, 8);
    fill(services, failing.length ? bars(failing.map(s => ({ name: s.service, value: s.errors, swatch: 'error', text: [h('b', {}, compact(s.errors)), h('span', { class: 'part long' }, `${percent(s.errors / s.entries)} of its entries`)], href: logs({ service: s.service, level: 'ERROR' }) }))) : h('p', { class: 'quiet' }, 'No service has errors.'));
    groups = page.groups;
    known = new Map(r.error_groups.map(g => [g.template, g]));
    showGroups();
    fill(rest, page.more && h('button', { type: 'button', class: 'button', on: { click: () => { limit += PAGE; read(); } } }, 'Show more'));
  }

  function showGroups() {
    detail?.close();
    detail = null;
    const most = Math.max(...groups.map(g => g.errors), 1), wanted = current().params.get('open');
    fill(rows, groups.map(g => group(g, known.get(g.template), most)));
    if (!groups.length) fill(rows, h('tr', {}, h('td', { colspan: 5, class: 'quiet' }, 'No errors.')));
    const row = wanted && [...rows.children].find(r => r.dataset.template === wanted);
    if (row) expand(row, groups.find(g => g.template === wanted), known.get(wanted));
  }

  function group(g, extra, most) {
    const isOpen = current().params.get('open') === g.template;
    const row = h('tr', { 'data-template': g.template },
      h('td', { class: 'message' }, h('button', { type: 'button', 'aria-expanded': String(isOpen), on: { click: () => change({ open: current().params.get('open') === g.template ? undefined : g.template }, true) } }, g.template)),
      h('td', {}, words(g.category)),
      h('td', { class: 'amount' }, h('b', {}, count(g.errors)), h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { class: 'swatch error', width: `${Math.max(g.errors / most * 100, 1)}%` }))),
      h('td', {}, trend(extra?.trend) ?? ''), h('td', { class: 'when' }, g.last ? time(g.last).slice(0, 19) : 'no time'));
    return row;
  }

  /** What is known about one group, below its row. */
  function expand(row, g, extra) {
    const chart = new Timeline({ title: 'This error over time', height: 120, pick: zoom, only: 'errors' });
    const where = h('p'), inner = new Panel(where, chart.node);
    row.after(h('tr', { class: 'detail' }, h('td', { colspan: 5 },
      extra && h('p', { class: 'said' }, extra.example),
      h('p', {}, extra && [severity(extra.severity), ' '], `First seen ${g.first ? minute(g.first) : 'at an unknown time'}, in ${plural(g.datasets, 'dataset')}. `, extra?.every_seconds != null && `One every ${span(extra.every_seconds)} on average. `),
      inner.node,
      h('div', { class: 'row' }, h('a', { class: 'button main', href: link('logs', { group: g.id, level: 'ERROR' }) }, `Show the ${plural(g.errors, 'entry', 'entries')}`)))));
    inner.load(signal => get('stats', { ...scope(), group: g.id, top: 5, steps: steps() }, signal), ({ report: r }) => {
      fill(where, r.services.length > 0 && `Reported by ${r.services.map(s => `${s.service} (${count(s.entries)})`).join(', ')}${r.service_count > 5 ? ' and others' : ''}.`);
      if (r.timeline.length) chart.show(r); else chart.node.hidden = true;
    });
    detail = { close() { inner.stop(); chart.destroy(); } };
  }

  const read = () => panel.load(signal => Promise.all([
    get('stats', { ...scope(), top: 100, steps: steps() }, signal),
    get('errors/groups', { ...scope(), limit, sort: current().params.get('sort') }, signal),
  ]), show);
  // A group that is open stays as it is, so that it can be read in peace.
  const end = follow(() => detail ? Promise.resolve() : read());

  return {
    update({ params }) {
      order.value = params.get('sort') ?? 'errors';
      const now = JSON.stringify([scope(params).dataset, params.get('from'), params.get('to'), params.get('last'), params.get('sort')]);
      if (now === shownScope && groups) {
        // Only another group was opened or closed.
        const place = document.activeElement?.closest?.('tr')?.dataset.template;
        showGroups();
        [...rows.children].find(r => r.dataset.template === place)?.querySelector('button').focus({ preventScroll: true });
        return;
      }
      limit = PAGE;
      groups = null;
      shownScope = now;
      return read();
    },
    close() { end(); panel.stop(); detail?.close(); timeline.destroy(); },
  };
}
