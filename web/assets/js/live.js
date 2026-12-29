// The one connection to the event stream, shared by all pages. Events carry numbers and never the
// text of entries.

const EVENTS = ['status', 'entries', 'datasets', 'monitor', 'burst'];

class Live extends EventTarget {
  /** `connecting`, `open` or `lost`. */
  state = 'connecting';
  totals = null;
  monitor = null;
  /** The entry that was stored last, as far as this page knows. */
  last = null;
  /** Keep the connection although nobody sees the page. */
  keep = false;
  #source;
  #retry;
  #wait = 1000;
  #hide;

  start() {
    document.addEventListener('visibilitychange', () => {
      clearTimeout(this.#hide);
      // A browser allows six connections to a server, and each open page would hold one of them.
      if (document.hidden) this.#hide = setTimeout(() => { if (!this.keep) this.#close(); }, 30_000);
      else if (!this.#source) this.#open();
    });
    addEventListener('pagehide', () => this.#close());
    addEventListener('pageshow', e => { if (e.persisted) this.#open(); });
    this.#open();
  }

  #close() {
    clearTimeout(this.#retry);
    this.#source?.close();
    this.#source = null;
  }

  #set(state) {
    if (state === this.state) return;
    this.state = state;
    this.dispatchEvent(new CustomEvent('state'));
  }

  #open() {
    this.#close();
    const source = this.#source = new EventSource('/api/stream');
    source.addEventListener('open', () => { this.#wait = 1000; this.#set('open'); });
    source.addEventListener('error', () => {
      if (source !== this.#source) return;
      this.#set('lost');
      // The browser tries again by itself after a lost connection, but not after a refusal.
      if (source.readyState !== EventSource.CLOSED) return;
      this.#close();
      this.#retry = setTimeout(() => this.#open(), this.#wait);
      this.#wait = Math.min(this.#wait * 2, 30_000);
    });
    for (const name of EVENTS) source.addEventListener(name, e => this.#take(name, JSON.parse(e.data)));
  }

  #take(name, data) {
    if (name === 'monitor') this.monitor = data;
    if (name === 'status') this.monitor = data.monitor;
    if (data.totals) {
      const before = this.totals;
      this.totals = data.totals;
      this.last = data.totals.last_entry;
      // What was stored while there was no connection counts as new.
      const isNew = name === 'entries' || before && (before.last_entry !== this.last || before.entries !== data.totals.entries);
      if (isNew) this.dispatchEvent(new CustomEvent('entries', { detail: data }));
    }
    if (name !== 'entries') this.dispatchEvent(new CustomEvent(name, { detail: data }));
  }

  /** Listens until the returned function is called. */
  on(name, listener) {
    const run = e => listener(e.detail);
    this.addEventListener(name, run);
    return () => this.removeEventListener(name, run);
  }
}

export const live = new Live();

/**
 * Calls `run` after entries have come or gone, but not more often than every five seconds, and less
 * often when it takes long. `run` returns a promise.
 */
export function follow(run) {
  let timer, busy = false, again = false, next = 0;
  const later = () => {
    if (timer || busy) { again = true; return; }
    timer = setTimeout(async () => {
      timer = undefined;
      busy = true;
      again = false;
      const start = performance.now();
      try { await run(); } finally {
        busy = false;
        next = performance.now() + Math.max(5000, 10 * (performance.now() - start));
        if (again) later();
      }
    }, Math.max(300, next - performance.now()));
  };
  const off = live.on('entries', later);
  return () => { off(); clearTimeout(timer); };
}
