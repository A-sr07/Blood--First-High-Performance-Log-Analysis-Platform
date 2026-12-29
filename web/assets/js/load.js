// Shows a part of a page while its data is loading, missing, broken or there.
import { h, fill } from './dom.js';

/** Runs one request at a time. A newer one ends the one before it. */
export class Latest {
  #controller;
  signal() {
    this.stop();
    this.#controller = new AbortController();
    return this.#controller.signal;
  }
  stop() { this.#controller?.abort(new DOMException('replaced', 'AbortError')); }
}

export const stopped = error => error?.name === 'AbortError';

/** Tells of a failure that no part of the page shows. */
export const reason = error => error.status === undefined ? `Something went wrong: ${error.message}` : error.message;

/** A sentence in place of content, and what to do about it. */
export const blank = (title, text, ...actions) => h('div', { class: 'blank' }, h('p', { class: 'blank-title' }, title), text && h('p', {}, text), actions.length > 0 && h('div', { class: 'row' }, actions));

const failure = (error, retry) => h('div', { class: 'blank', role: 'alert' },
  h('p', { class: 'blank-title' }, error.status === 0 ? 'No connection to the server' : 'This could not be loaded'), h('p', {}, reason(error)),
  h('button', { type: 'button', class: 'button', on: { click: retry } }, 'Try again'));

/**
 * A part of a page with content that comes from the server. While newer content is on its way, the
 * old stays visible, but pale, so that nothing jumps.
 */
export class Panel {
  #latest = new Latest();
  #body;
  #state = h('div', { class: 'state' });

  constructor(...content) {
    this.#body = h('div', { class: 'panel-body', hidden: true }, ...content);
    this.node = h('div', { class: 'panel' }, this.#state, this.#body);
  }

  /** Fills the panel. When `show` returns an element, that one is shown instead of the content. */
  async load(read, show) {
    const signal = this.#latest.signal();
    this.node.setAttribute('aria-busy', 'true');
    const slow = setTimeout(() => { if (this.#body.hidden && !signal.aborted) fill(this.#state, h('p', { class: 'loading' }, 'Loading')); }, 200);
    let instead;
    try {
      const data = await read(signal);
      if (signal.aborted) return;
      this.#body.hidden = false;
      instead = show(data);
    } catch (error) {
      if (signal.aborted || stopped(error)) return;
      if (error.status === undefined) console.error(error);
      instead = failure(error, () => this.load(read, show));
    } finally {
      clearTimeout(slow);
    }
    this.#body.hidden = Boolean(instead);
    fill(this.#state, instead);
    this.node.removeAttribute('aria-busy');
  }

  stop() { this.#latest.stop(); }
}
