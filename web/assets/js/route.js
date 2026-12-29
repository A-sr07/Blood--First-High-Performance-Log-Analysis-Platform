// The address of a page: `#/logs?level=ERROR&dataset=3`. It holds every filter, so that a view can
// be bookmarked, sent to somebody and left with the back button.

/** Parts of the address that all pages share: the dataset and the period. */
export const SCOPE = ['dataset', 'from', 'to', 'last'];

/** Periods that end now, by their name in the address. */
export const PERIODS = [['15m', 'Last 15 minutes', 900], ['1h', 'Last hour', 3600], ['24h', 'Last 24 hours', 86400], ['7d', 'Last 7 days', 604800], ['30d', 'Last 30 days', 2592000]];

export function current() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [page = '', id] = path.split('/');
  return { page: page || 'overview', id, params: new URLSearchParams(query) };
}

/** The address of a page that keeps the scope, with `params` added. `undefined` takes one away. */
export function link(page, params = {}) {
  const now = current().params;
  const query = new URLSearchParams();
  for (const name of SCOPE) if (now.has(name)) query.set(name, now.get(name));
  for (const [name, value] of Object.entries(params)) {
    query.delete(name);
    for (const one of Array.isArray(value) ? value : [value]) if (one !== undefined && one !== null && one !== '' && one !== false) query.append(name, one);
  }
  const text = query.toString();
  return `#/${page}${text && `?${text}`}`;
}

/** Goes to an address. `replace` leaves no trace in the history. */
export function go(hash, replace = false) {
  if (hash === location.hash) return;
  if (replace) {
    history.replaceState(null, '', hash);
    dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = hash;
  }
}

/** Changes some parameters of this page, and keeps the others. */
export function change(params, replace = false) {
  const { page, id, params: now } = current();
  const all = {};
  for (const name of now.keys()) all[name] = now.getAll(name);
  go(link(id ? `${page}/${id}` : page, { ...all, ...params }), replace);
}

/** The scope as the server takes it. A period that ends now is worked out at each call. */
export function scope(params = current().params) {
  const period = PERIODS.find(p => p[0] === params.get('last'));
  return {
    dataset: params.get('dataset') ?? undefined,
    from: period ? new Date(Date.now() - period[2] * 1000).toISOString() : params.get('from') ?? undefined,
    to: period ? undefined : params.get('to') ?? undefined,
  };
}
