// What is stored, and what stands out in it.
import { h, fill } from '../dom.js';
import { get } from '../api.js';
import { Panel, blank } from '../load.js';
import { Timeline } from '../charts.js';
import { percent, plural, ago, minute, time } from '../format.js';
import { scope, link, change } from '../route.js';
import { live, follow } from '../live.js';
import { heading, section, figures, severity, severityBars, serviceBars, errorBars, anomalies, keywords, covers, steps, logs } from '../parts.js';

/** What an empty period or dataset shows, and the way out of it. */
export function nothing(totals) {
  if (!totals.entries) {
    return blank('No logs are stored yet', 'Upload a log to see it here, or run "logforge import app.log" and "logforge serve --watch app.log".', h('a', { class: 'button main', href: '#/datasets' }, 'Upload a log'));
  }
  return blank('No entries here', `${plural(totals.entries, 'entry is', 'entries are')} stored, but none in this dataset and period.`,
    h('button', { type: 'button', class: 'button', on: { click: () => change({ dataset: undefined, from: undefined, to: undefined, last: undefined }) } }, 'Show everything'));
}

export default function open(main) {
  const zoom = (from, to) => change({ from, to, last: undefined });
  const timeline = new Timeline({ title: 'Entries over time', height: 240, pick: zoom });
  const about = h('p', { class: 'about' }), numbers = h('div'), errors = h('div'), levels = h('div'), services = h('div'), unusual = h('div'), common = h('div');
  const latest = h('div'), recent = h('div');
  const allErrors = h('a', { class: 'more' }, 'All errors'), explorer = h('a', { class: 'more' }, 'Open the explorer');
  const report = new Panel(numbers, timeline.node,
    h('div', { class: 'columns wide-left' }, section('Most frequent errors', allErrors, errors), section('Severity', null, levels)),
    h('div', { class: 'columns' }, section('Services', null, services), section('Unusual periods', null, unusual)));
  const activity = new Panel(h('div', { class: 'columns wide-left' }, section('Latest entries', explorer, latest), section('Latest datasets', h('a', { href: '#/datasets', class: 'more' }, 'All datasets'), recent)),
    section('Frequent words', null, common));
  main.append(heading('Overview', about), report.node, activity.node);

  const showReport = ({ totals, report: r, complete }) => {
    fill(about, r.entries ? covers(r) : '', !complete && h('b', {}, ' The analysis ran out of time, so this covers only a part.'));
    activity.node.hidden = !r.entries;
    if (!r.entries) return nothing(totals);
    const running = live.monitor?.watching ? 1 : 0;
    const info = r.severities.find(s => s.severity === 'INFO').entries;
    fill(numbers, figures([
      { label: 'Log entries', value: r.entries },
      { label: 'Errors', value: r.errors, note: `${percent(r.error_rate)} of entries`, kind: 'error' },
      { label: 'Warnings', value: r.warnings, note: `${percent(r.warnings / r.entries)} of entries`, kind: 'warn' },
      { label: 'Information', value: info, note: `${percent(info / r.entries)} of entries` },
      { label: 'Datasets stored', value: totals.datasets, note: running ? '1 receives entries now' : 'none receives entries now' },
    ]));
    timeline.show(r, r.anomalies.filter(a => !a.template && a.kind !== 'volume_burst'));
    fill(errors, r.error_groups.length ? errorBars(r, g => link('errors', { open: g.template })) : h('p', { class: 'quiet' }, 'No errors.'));
    fill(levels, severityBars(r, logs));
    fill(services, r.services.length ? serviceBars(r, logs) : h('p', { class: 'quiet' }, 'No entry names a service.'));
    // Errors first: that there are more entries in the morning than at night is seldom a problem.
    const order = ['error_burst', 'volume_drop', 'volume_burst'];
    fill(unusual, anomalies(r.anomalies.filter(a => !a.template).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).slice(0, 6), a => zoom(a.start, a.end)));
    fill(common, keywords(r.keywords));
  };

  const showActivity = ([page, sets]) => {
    fill(latest, h('ul', { class: 'feed' }, page.entries.map(e => h('li', {}, h('time', {}, e.timestamp ? time(e.timestamp) : 'no time'), severity(e.severity),
      h('a', { href: logs({ sort: 'entry', entry: e.id }) }, e.message || '(no message)')))));
    fill(recent, h('ul', { class: 'sets' }, sets.datasets.map(d => h('li', {}, h('a', { href: link('overview', { dataset: d.id }) }, d.name),
      h('span', {}, `${plural(d.stored, 'entry', 'entries')}, ${plural(d.errors, 'error')}`), h('time', { title: minute(d.started) }, d.state === 'running' ? 'receiving now' : ago(d.started))))));
  };

  const read = () => Promise.all([
    report.load(signal => get('stats', { ...scope(), top: 8, steps: steps() }, signal), showReport),
    activity.load(signal => Promise.all([get('logs', { ...scope(), sort: 'entry', limit: 8 }, signal), get('datasets', { limit: 6 }, signal)]), showActivity),
  ]);
  const end = follow(read);
  const update = () => {
    allErrors.href = link('errors');
    explorer.href = link('logs', { sort: 'entry' });
    return read();
  };
  return { update, close() { end(); report.stop(); activity.stop(); timeline.destroy(); } };
}
