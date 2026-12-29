// Starts the dashboard: shows the page that the address names, and the state of the connection.
import { h, fill, notify } from './dom.js';
import { blank } from './load.js';
import { current, go } from './route.js';
import { live } from './live.js';
import { count } from './format.js';
import { showScope, startScope } from './scope.js';

/** Each page has its module, which is loaded when somebody first goes there. */
const PAGES = {
  overview: { title: 'Overview', scope: true, load: () => import('./pages/overview.js') },
  logs: { title: 'Explorer', scope: true, load: () => import('./pages/logs.js') },
  errors: { title: 'Errors', scope: true, load: () => import('./pages/errors.js') },
  live: { title: 'Live', load: () => import('./pages/live.js') },
  datasets: { title: 'Datasets', load: () => import('./pages/datasets.js') },
  reports: { title: 'Reports', scope: true, load: () => import('./pages/reports.js') },
};

const main = document.getElementById('main');
let shown = { key: null, page: null };
let turn = 0;

/** Shows the page in the address. A page that is already there only gets the new parameters. */
async function show() {
  const route = current();
  const entry = PAGES[route.page];
  if (!entry) return go('#/overview', true);
  const mine = ++turn;
  const key = `${route.page}/${route.id ?? ''}`;
  for (const a of document.querySelectorAll('#nav a')) {
    if (a.dataset.page === route.page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  showScope(Boolean(entry.scope) && !route.id);
  if (shown.key === key) return shown.page.update?.(route);
  let open;
  try { ({ default: open } = await entry.load()); } catch { /* the server is gone */ }
  if (mine !== turn) return;
  if (!open) {
    shown.page?.close?.();
    shown = { key: null, page: null };
    const failure = blank('No connection to the server', 'This page could not be loaded. Is "logforge serve" still running?', h('button', { type: 'button', class: 'button', on: { click: show } }, 'Try again'));
    failure.setAttribute('role', 'alert');
    fill(main, failure);
    return;
  }
  const isFirst = shown.key === null;
  shown.page?.close?.();
  document.title = `${entry.title} - LogForge`;
  fill(main);
  const page = open(main, route);
  shown = { key, page };
  page.update?.(route);
  if (isFirst) return;
  scrollTo(0, 0);
  main.focus({ preventScroll: true });
}

/** The lamp in the corner: whether the page hears from the server, and what that says. */
function lamp() {
  const place = document.getElementById('connection'), text = document.getElementById('connection-text');
  const tell = () => {
    const files = live.monitor?.watching ? live.monitor.files.length : 0;
    const state = live.state !== 'open' ? live.state : files ? 'watching' : 'open';
    place.dataset.state = state;
    const words = { connecting: 'Connecting', lost: 'No connection', open: 'Connected', watching: `Watching ${count(files)} file${files === 1 ? '' : 's'}` }[state];
    if (text.textContent !== words) text.textContent = words;
  };
  for (const name of ['state', 'monitor', 'status']) live.on(name, tell);
  live.on('burst', b => notify(`Many errors: ${count(b.errors)} in ${b.seconds} seconds, where ${count(Math.round(b.usual))} are usual.`, 'error'));
}

document.addEventListener('click', e => {
  for (const open of document.querySelectorAll('details.menu[open]')) if (!open.contains(e.target)) open.open = false;
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') for (const open of document.querySelectorAll('details.menu[open]')) { open.open = false; open.querySelector('summary').focus(); }
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.target.closest('input, select, textarea, dialog')) {
    e.preventDefault();
    if (current().page === 'logs') document.getElementById('search')?.focus(); else go('#/logs');
  }
});

addEventListener('hashchange', show);
// A page that could not be loaded comes when the server is back.
live.on('state', () => { if (live.state === 'open' && !shown.page) show(); });
lamp();
live.start();
startScope();
// The other pages are fetched when there is nothing else to do, so that they open at once.
show().then(() => setTimeout(() => { for (const p of Object.values(PAGES)) p.load().catch(() => {}); }, 1000));
