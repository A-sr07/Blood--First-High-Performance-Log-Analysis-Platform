// Builds the page. Text always becomes text and never HTML, because logs can hold anything.

const PROPERTIES = new Set(['value', 'checked', 'disabled', 'hidden', 'open', 'multiple', 'required', 'indeterminate', 'selected', 'tabIndex']);

/** An element. `props` holds attributes, properties, `class`, and `on` with listeners. */
export function h(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false && !PROPERTIES.has(name)) continue;
    if (name === 'on') for (const [event, listener] of Object.entries(value)) node.addEventListener(event, listener);
    else if (name === 'width') node.style.width = value;
    else if (PROPERTIES.has(name)) node[name] = value;
    else node.setAttribute(name, value === true ? '' : value);
  }
  add(node, children);
  return node;
}

function add(node, children) {
  for (const child of children.flat(Infinity)) if (child !== undefined && child !== null && child !== false) node.append(child);
}

/** Replaces what a node holds. */
export function fill(node, ...children) {
  node.replaceChildren();
  add(node, children);
  return node;
}

const SVG = 'http://www.w3.org/2000/svg';

/** An icon of 16 by 16 from one path. */
export function icon(path) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(SVG, 'path');
  line.setAttribute('d', path);
  svg.append(line);
  return svg;
}

export const ICONS = {
  close: 'M4 4l8 8M12 4l-8 8',
  back: 'M10 3 5 8l5 5',
  next: 'M6 3l5 5-5 5',
  upload: 'M8 10.5v-8M4.5 6 8 2.5 11.5 6M2.5 10.5v3h11v-3',
  download: 'M8 2.5v8M4.5 7 8 10.5 11.5 7M2.5 10.5v3h11v-3',
  bin: 'M2.5 4.5h11M6 4V2.5h4V4M4 4.5l.6 9h6.8l.6-9M6.7 7v4M9.3 7v4',
  copy: 'M5.5 5.5v-3h8v8h-3M2.5 5.5h8v8h-8z',
  pause: 'M5.5 3.5v9M10.5 3.5v9',
  play: 'M5 3.5v9l7-4.5z',
};

/** A short message in the corner, also for screen readers. */
export function notify(text, kind = 'info') {
  const note = h('p', { class: 'note', 'data-kind': kind }, text);
  document.getElementById('notes').append(note);
  setTimeout(() => note.remove(), kind === 'error' ? 9000 : 5000);
}

/** Asks before something that cannot be undone. Resolves to whether the person agreed. */
export function confirm({ title, text, action }) {
  return new Promise(resolve => {
    const dialog = h('dialog', { class: 'ask', 'aria-labelledby': 'ask-title', on: { close: () => { dialog.remove(); resolve(dialog.returnValue === 'yes'); } } },
      h('h2', { id: 'ask-title' }, title), h('p', {}, text),
      h('div', { class: 'row end' },
        h('button', { type: 'button', class: 'button', on: { click: () => dialog.close('no') } }, 'Cancel'),
        h('button', { type: 'button', class: 'button danger', on: { click: () => dialog.close('yes') } }, action)));
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** Waits until calls stop coming for `ms`. */
export function debounce(run, ms) {
  let timer;
  const later = (...args) => { clearTimeout(timer); timer = setTimeout(() => run(...args), ms); };
  later.cancel = () => clearTimeout(timer);
  return later;
}
