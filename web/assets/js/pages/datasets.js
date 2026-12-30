// Uploads, the datasets that are stored, and what one of them holds.
import { h, fill, icon, ICONS, notify, confirm } from '../dom.js';
import { get, post, remove, upload } from '../api.js';
import { Panel, blank, reason, stopped } from '../load.js';
import { Timeline } from '../charts.js';
import { count, plural, bytes, minute, percent, ago } from '../format.js';
import { link, go } from '../route.js';
import { live } from '../live.js';
import { heading, section, figures, severityBars, serviceBars, covers, steps } from '../parts.js';

const FORMATS = [['', 'Find out'], ['text', 'Text'], ['json', 'JSON'], ['csv', 'CSV']];
const LINES = [['', 'Indented lines continue an entry'], ['timestamp', 'Lines without a time continue an entry'], ['off', 'Every line is an entry']];
const OUTCOMES = { imported: 'stored', continued: 'stored what was new', known: 'was stored before', failed: 'could not be read' };

const NUMBERS = new Set(['Size', 'Entries', 'Errors', 'Warnings']);

const options = (name, label, list) => h('label', {}, label, h('select', { name }, list.map(([value, text]) => h('option', { value }, text))));

/** Everything about how a log is read, for uploads and imports alike. */
const reading = () => h('div', { class: 'more-filters' }, options('format', 'Format', FORMATS), options('multiline', 'Several lines', LINES),
  h('label', {}, 'Zone of times that name none', h('input', { name: 'zone', placeholder: '+05:30', pattern: '(UTC|[+\\-]\\d{2}:?\\d{2})', title: 'UTC, or an offset such as +05:30' })),
  h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'again' }), 'Store it again if it is known'));

const chosen = form => Object.fromEntries(['format', 'multiline', 'zone'].map(n => [n, form.elements[n].value.trim()]).filter(([, v]) => v).concat(form.elements.again.checked ? [['again', true]] : []));

/** One dataset. */
function openOne(main, id) {
  const timeline = new Timeline({ title: 'Entries over time', height: 180, pick: (from, to) => go(link('logs', { dataset: id, from, to })) });
  const title = h('h1', {}, `Dataset ${id}`), about = h('p', { class: 'about' }), numbers = h('div'), levels = h('div'), services = h('div'), files = h('tbody');
  const toLogs = params => link('logs', { dataset: id, ...params });
  const panel = new Panel(numbers, timeline.node, h('div', { class: 'columns' }, section('Severity', null, levels), section('Services', null, services)),
    section('Files', null, h('div', { class: 'scroll' }, h('table', { class: 'plain' }, h('thead', {}, h('tr', {}, ['File', 'Size', 'Entries', 'Errors', 'Warnings', ''].map(t => h('th', { scope: 'col', class: NUMBERS.has(t) ? 'number' : undefined }, t || h('span', { class: 'unseen' }, 'Remark'))))), files))));
  main.append(h('a', { class: 'more', href: '#/datasets' }, 'All datasets'),
    h('header', { class: 'heading' }, h('div', {}, title, about), h('div', { class: 'row' }, h('a', { class: 'button main', href: toLogs() }, 'Open in the explorer'), h('a', { class: 'button', href: link('overview', { dataset: id }) }, 'Overview'))), panel.node);
  panel.load(signal => Promise.all([get(`datasets/${encodeURIComponent(id)}`, {}, signal), get('stats', { dataset: id, top: 8, steps: steps() }, signal)]), ([{ dataset: d, files: list }, { report: r }]) => {
    title.textContent = d.name;
    fill(about, `${d.kind === 'watch' ? 'Watched' : 'Imported'} ${minute(d.started)} UTC. `, r.entries > 0 && `Entries from ${covers(r)}. `, d.redacted ? 'Secrets were hidden before storing.' : h('b', {}, 'Stored with its secrets.'), d.options && ` Options: ${d.options}`);
    fill(numbers, figures([{ label: 'Entries stored', value: d.stored, note: d.stored < d.entries ? `of ${count(d.entries)} read` : undefined }, { label: 'Errors', value: d.errors, kind: 'error', note: `${percent(d.errors / Math.max(d.stored, 1))} of entries` }, { label: 'Warnings', value: d.warnings, kind: 'warn' }, { label: 'Files', value: d.files }]));
    timeline.node.hidden = !r.timeline.length;
    if (r.timeline.length) timeline.show(r);
    fill(levels, severityBars(r, toLogs));
    fill(services, r.services.length ? serviceBars(r, toLogs) : h('p', { class: 'quiet' }, 'No entry names a service.'));
    fill(files, list.map(f => h('tr', {}, h('th', { scope: 'row' }, f.path), h('td', { class: 'number' }, bytes(f.bytes)), h('td', { class: 'number' }, count(f.stored)), h('td', { class: 'number' }, count(f.errors)), h('td', { class: 'number' }, count(f.warnings)),
      h('td', {}, f.error ?? (f.continues_dataset ? h('a', { href: `#/datasets/${f.continues_dataset}` }, `continues dataset ${f.continues_dataset}`) : '')))));
  });
  return { close() { panel.stop(); timeline.destroy(); } };
}

export default function open(main, route) {
  if (route.id) return openOne(main, route.id);
  let health = null, picked = [], cursor, sets = [];
  const stop = new AbortController();

  // Uploads, one after another
  const queue = [];
  let sending = false;
  const picker = h('input', { type: 'file', multiple: true, class: 'unseen', id: 'files', on: { change: () => { add(picker.files); picker.value = ''; } } });
  const list = h('ul', { class: 'queue', 'aria-live': 'polite' });
  const form = h('form', { on: { submit: e => e.preventDefault() } }, h('details', {}, h('summary', {}, 'How to read the log'), reading()));
  const zone = h('div', { class: 'drop' }, h('label', { for: 'files', class: 'button main' }, icon(ICONS.upload), 'Choose log files'), picker,
    h('p', {}, 'or drop them here. Text, JSON lines and CSV, also packed with gzip. ', h('span', { id: 'limit' })));
  for (const name of ['dragenter', 'dragover']) zone.addEventListener(name, e => { e.preventDefault(); zone.dataset.over = ''; });
  for (const name of ['dragleave', 'drop']) zone.addEventListener(name, e => { e.preventDefault(); delete zone.dataset.over; });
  zone.addEventListener('drop', e => add(e.dataTransfer.files));

  function add(files) {
    if (!form.reportValidity()) return;
    for (const file of files) {
      const bar = h('progress', { max: 1, value: 0, 'aria-label': `Upload of ${file.name}` }), said = h('span', {}, 'waits');
      const row = h('li', {}, h('b', {}, file.name), h('span', {}, bytes(file.size)), bar, said);
      list.prepend(row);
      const finish = (state, ...text) => { row.dataset.state = state; bar.remove(); fill(said, text); };
      if (file.size === 0) finish('failed', 'The file is empty.');
      else if (health && file.size > health.max_upload) finish('failed', `Larger than ${bytes(health.max_upload)}. Use "logforge import" for this file.`);
      else queue.push({ file, bar, said, finish, how: chosen(form) });
    }
    send();
  }

  async function send() {
    if (sending) return;
    sending = true;
    for (let job; (job = queue.shift());) {
      job.said.textContent = 'is sent';
      try {
        const answer = await upload(job.file, job.how, { signal: stop.signal, progress: part => { job.bar.value = part; if (part === 1) { job.bar.removeAttribute('value'); job.said.textContent = 'is being stored'; } } });
        const f = answer.files[0];
        job.finish('done', answer.dataset
          ? [`${plural(answer.stored, 'entry', 'entries')} ${OUTCOMES[f.outcome]}. `, answer.redacted > 0 && `Secrets were hidden in ${count(answer.redacted)}. `, h('a', { href: link('overview', { dataset: answer.dataset }) }, 'Show them')]
          : [`This log was stored before. `, f.earlier_dataset && h('a', { href: `#/datasets/${f.earlier_dataset}` }, `See dataset ${f.earlier_dataset}`)]);
      } catch (error) {
        if (stopped(error)) return;
        job.finish('failed', reason(error), ' ', h('button', { type: 'button', class: 'plain-link', on: { click: e => { e.target.closest('li').remove(); add([job.file]); } } }, 'Try again'));
      }
      read();
    }
    sending = false;
  }

  // Files in the import folder of the server
  const paths = h('input', { name: 'files', required: true, placeholder: 'app.log, old/app.log.1', autocomplete: 'off', spellcheck: 'false' });
  const importForm = h('form', { hidden: true, on: { submit: importFiles } }, h('details', {}, h('summary', {}, 'Import from the folder of the server'),
    h('p', { class: 'hint' }, 'Files in the folder that the server was started with, with "--import-dir". This also works for logs that are too large to upload.'),
    h('label', {}, 'Files, separated by commas', paths), reading(), h('button', { class: 'button main' }, 'Import')));
  async function importFiles(e) {
    e.preventDefault();
    const button = importForm.querySelector('button.main');
    button.disabled = true;
    try {
      const answer = await post('datasets', { files: paths.value.split(',').map(p => p.trim()).filter(Boolean), ...chosen(importForm) });
      notify(answer.dataset ? `${plural(answer.stored, 'entry is', 'entries are')} stored in dataset ${answer.dataset}.` : 'These files were stored before.');
      if (answer.dataset) paths.value = '';
      read();
    } catch (error) { notify(reason(error), 'error'); }
    button.disabled = false;
  }

  // The list
  const rows = h('tbody'), rest = h('p', { class: 'hint' });
  const compare = h('button', { type: 'button', class: 'button', disabled: true, on: { click: () => { const [a, b] = [...picked].sort((x, y) => x - y); go(link('reports/compare', { old: a, new: b })); } } }, 'Compare chosen');
  const table = h('table', { class: 'plain stack' }, h('thead', {}, h('tr', {}, ['', 'Dataset', 'State', 'Entries', 'Errors', 'Warnings', 'Stored', ''].map(t => h('th', { scope: 'col', class: NUMBERS.has(t) ? 'number' : undefined }, t || h('span', { class: 'unseen' }, 'Actions'))))), rows);
  const panel = new Panel(table, rest);
  main.append(heading('Datasets', h('p', { class: 'about' }, 'Each upload, import or time of watching makes one dataset.')), section('Add logs', null, zone, form, importForm, list), section('Stored datasets', compare, panel.node));

  function pick(id, isOn) {
    picked = picked.filter(p => p !== id);
    if (isOn) picked.push(id);
    // The one that was picked first gives way.
    picked = picked.slice(-2);
    for (const box of rows.querySelectorAll('input')) box.checked = picked.includes(Number(box.value));
    compare.disabled = picked.length !== 2;
  }

  async function drop(d) {
    if (!await confirm({ title: `Delete ${d.name}?`, text: `Its ${plural(d.stored, 'entry is', 'entries are')} deleted for good. Saved reports about them stay.`, action: 'Delete' })) return;
    try {
      const { entries } = await remove(`datasets/${d.id}`);
      notify(`${plural(entries, 'entry was', 'entries were')} deleted.`);
      pick(d.id, false);
    } catch (error) { notify(reason(error), 'error'); }
    read();
  }

  function show({ datasets, next }) {
    sets = cursor ? [...sets, ...datasets] : datasets;
    fill(rest, next && h('button', { type: 'button', class: 'button', on: { click: () => { const at = cursor; cursor = next; read(true).catch(() => { cursor = at; }); } } }, 'Show more'));
    if (!sets.length) return blank('No datasets yet', 'Add a log above, or run "logforge import app.log".');
    const using = live.monitor?.dataset;
    fill(rows, sets.map(d => h('tr', {},
      h('td', {}, h('input', { type: 'checkbox', value: String(d.id), checked: picked.includes(d.id), 'aria-label': `Choose ${d.name} to compare`, on: { change: e => pick(d.id, e.target.checked) } })),
      h('th', { scope: 'row' }, h('a', { href: `#/datasets/${d.id}` }, d.name), h('span', {}, ` #${d.id}`)),
      h('td', { 'data-l': 'State' }, h('span', { class: 'status', 'data-state': d.id === using ? 'running' : d.state }, d.id === using ? 'receives entries' : d.state)),
      h('td', { class: 'number', 'data-l': 'Entries' }, count(d.stored)), h('td', { class: 'number', 'data-l': 'Errors' }, count(d.errors)), h('td', { class: 'number', 'data-l': 'Warnings' }, count(d.warnings)), h('td', { 'data-l': 'Stored', title: `${minute(d.started)} UTC` }, ago(d.started)),
      h('td', {}, h('div', { class: 'row end' }, h('a', { class: 'button', href: link('overview', { dataset: d.id, from: undefined, to: undefined, last: undefined }) }, 'Show'),
        h('button', { type: 'button', class: 'button bare', 'aria-label': `Delete ${d.name}`, title: d.id === using ? 'It receives the entries of watched files' : 'Delete', disabled: d.id === using, on: { click: () => drop(d) } }, icon(ICONS.bin)))))));
  }

  const read = async more => { if (more !== true) cursor = undefined; await panel.load(signal => get('datasets', { limit: 50, cursor }, signal), show); };
  const offs = [live.on('datasets', () => read()), live.on('monitor', () => read())];
  read();
  get('health').then(answer => {
    health = answer;
    document.getElementById('limit')?.append(`Up to ${bytes(answer.max_upload)} each.`);
    importForm.hidden = !answer.imports;
  }).catch(() => {});

  return { close() { offs.forEach(off => off()); panel.stop(); stop.abort(); } };
}
