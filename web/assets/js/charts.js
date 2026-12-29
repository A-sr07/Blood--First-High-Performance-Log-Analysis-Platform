// Charts, drawn by Chart.js, and lists with bars, which need no library.
import { h, fill } from './dom.js';
import { count, compact, time, span, instant } from './format.js';

let library;
/** Chart.js, loaded when the first chart is wanted. */
const chartjs = () => library ??= import('/assets/vendor/chart.umd.min.js').then(() => {
  const { Chart } = globalThis;
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.size = 12;
  Chart.defaults.color = color('--ink-2');
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.animation = false;
  Chart.defaults.plugins.legend.display = false;
  Object.assign(Chart.defaults.plugins.tooltip, {
    backgroundColor: color('--raised'), borderColor: color('--edge'), borderWidth: 1, titleColor: color('--ink'), bodyColor: color('--ink'),
    padding: 10, cornerRadius: 4, boxWidth: 10, boxHeight: 2, boxPadding: 6, displayColors: true, caretSize: 0, multiKeyBackground: 'transparent',
  });
  return Chart;
}, error => { library = undefined; throw error; });

const color = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** The parts of the timeline from the baseline up. Errors are lowest, so that they can be compared. */
const LAYERS = [
  { name: 'Errors', color: '--error', of: s => s.errors },
  { name: 'Warnings', color: '--warn', of: s => s.warnings },
  { name: 'Other entries', color: '--rest', of: s => s.entries - s.errors - s.warnings },
];

/** Explains the colours of a chart. */
export const legend = parts => h('ul', { class: 'legend' }, parts.map(p => h('li', {}, h('i', { class: `swatch ${p.swatch}` }), p.name)));

const axis = extra => ({ border: { color: color('--edge') }, grid: { color: color('--line'), drawTicks: false }, ...extra });

/** Text for a moment on the axis, as short as the whole period allows. */
function tick(ms, whole) {
  const text = instant(ms);
  if (whole > 300 * 86_400_000) return text.slice(0, 10);
  if (whole > 40 * 86_400_000 || ms % 86_400_000 === 0) return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return whole > 600_000 ? text.slice(11, 16) : text.slice(11, 19);
}

/** Moments for the axis that a person would choose. */
function ticks(from, to, most) {
  const seconds = [1, 5, 10, 30, 60, 300, 600, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 172800, 604800, 2419200, 7776000, 31536000];
  const step = (seconds.find(s => (to - from) / 1000 / s <= most) ?? 31536000 * Math.ceil((to - from) / 31536e6 / most)) * 1000;
  const out = [];
  for (let at = Math.ceil(from / step) * step; at <= to; at += step) out.push(at);
  return out;
}

/** Marks unusual periods behind the bars. */
const periods = {
  id: 'periods',
  beforeDatasetsDraw(chart, _, { list = [] }) {
    const { ctx, chartArea: area, scales: { x } } = chart;
    ctx.save();
    for (const p of list) {
      const left = Math.max(x.getPixelForValue(Date.parse(p.start)), area.left);
      const right = Math.min(Math.max(x.getPixelForValue(Date.parse(p.end)), left + 3), area.right);
      if (right <= left) continue;
      ctx.fillStyle = color('--mark');
      ctx.fillRect(left, area.top, right - left, area.height);
      ctx.fillStyle = color('--ink');
      ctx.fillRect(left, area.top, right - left, 2);
    }
    ctx.restore();
  },
};

/** The same numbers as a table, for everyone who does not see the chart or wants to copy them. */
const table = (caption, head, rows) => h('details', { class: 'twin' }, h('summary', {}, 'Show as a table'),
  h('div', { class: 'scroll' }, h('table', { class: 'plain' }, h('caption', { class: 'unseen' }, caption),
    h('thead', {}, h('tr', {}, head.map(t => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, rows.map(r => h('tr', {}, r.map((c, i) => h(i ? 'td' : 'th', i ? {} : { scope: 'row' }, c))))))));

/** Rows in the table under a chart at most. */
const MOST_ROWS = 400;

/**
 * Entries over time, with errors and warnings. `pick(from, to)` is called with two moments when
 * the person chooses a part with the mouse or a finger.
 */
export class Timeline {
  #chart;
  #canvas = h('canvas', { role: 'img' });
  #twin = h('div');
  #hint = h('p', { class: 'hint' });
  #data;
  #layers;
  #pick;

  constructor({ title, height = 220, pick, only }) {
    this.#pick = pick;
    this.#layers = only === 'errors' ? LAYERS.slice(0, 1) : LAYERS;
    this.title = title;
    const plot = h('div', { class: 'plot' }, this.#canvas);
    plot.style.height = `${height}px`;
    if (pick) this.#choose(plot);
    this.node = h('figure', { class: 'chart' },
      h('figcaption', {}, h('span', { class: 'chart-title' }, title), this.#layers.length > 1 && legend(this.#layers.map(l => ({ name: l.name, swatch: l.color.slice(2) })))),
      plot, this.#hint, this.#twin);
  }

  /** `report` is the server's; `marks` are periods to point out. */
  async show(report, marks = []) {
    const steps = report.timeline.map(s => ({ ...s, at: Date.parse(s.start) }));
    const length = report.interval_seconds * 1000;
    const from = steps[0]?.at ?? 0, to = (steps.at(-1)?.at ?? 0) + length;
    const data = this.#data = { steps, length, from, to, marks };
    const Chart = await chartjs();
    if (data !== this.#data) return;
    fill(this.#hint, steps.length > 0 && `One bar is ${span(report.interval_seconds)}. Times are UTC.${this.#pick ? ' Drag across the chart to look at a part of it.' : ''}`);
    this.#canvas.setAttribute('aria-label', `${this.title}: ${count(report.entries)} entries and ${count(report.errors)} errors from ${time(steps[0]?.start)} to ${time(steps.at(-1)?.start)}. The table below has the numbers.`);
    fill(this.#twin, steps.length > 0 && table(this.title, ['From', 'Entries', 'Errors', 'Warnings'], steps.slice(0, MOST_ROWS).map(s => [time(s.start), count(s.entries), count(s.errors), count(s.warnings)])),
      steps.length > MOST_ROWS && h('p', { class: 'hint' }, `The table has the first ${MOST_ROWS} of ${count(steps.length)} steps.`));
    if (this.#chart) {
      this.#chart.data.datasets.forEach((d, i) => { d.data = this.#points(this.#layers[i]); });
      this.#limits(this.#chart.options);
      this.#chart.update('none');
    } else {
      this.#chart = this.#make(Chart);
    }
  }

  #points(layer) { return this.#data.steps.map(s => ({ x: s.at + this.#data.length / 2, y: layer.of(s) })); }

  #limits(options) {
    Object.assign(options.scales.x, { min: this.#data.from, max: this.#data.to });
    options.plugins.periods.list = this.#data.marks;
  }

  #make(Chart) {
    const surface = color('--ground');
    const options = {
      interaction: { mode: 'index', intersect: false, axis: 'x' },
      scales: {
        x: axis({ type: 'linear', stacked: true, offset: false, grid: { display: false },
          afterBuildTicks: scale => { scale.ticks = ticks(scale.min, scale.max, Math.max(2, scale.width / 76)).map(value => ({ value })); },
          ticks: { autoSkip: false, maxRotation: 0, padding: 6, callback: value => tick(value, this.#data.to - this.#data.from) } }),
        y: axis({ stacked: true, beginAtZero: true, border: { display: false }, ticks: { maxTicksLimit: 5, padding: 8, precision: 0, callback: value => value < 10_000 ? count(value) : compact(value) } }),
      },
      plugins: {
        periods: {},
        tooltip: { callbacks: {
          title: items => { const s = this.#data.steps[items[0].dataIndex]; return this.#data.length < 2000 ? time(s.start) : `${time(s.start)}  to  ${instant(s.at + this.#data.length).slice(11, 19)}`; },
          label: item => ` ${count(item.raw.y)}  ${item.dataset.label.toLowerCase()}`,
          labelColor: item => ({ backgroundColor: item.dataset.backgroundColor, borderColor: item.dataset.backgroundColor }),
        } },
      },
    };
    this.#limits(options);
    return new Chart(this.#canvas, {
      type: 'bar',
      data: { datasets: this.#layers.map(l => ({
        label: l.name, data: this.#points(l), backgroundColor: color(l.color), borderColor: surface, borderSkipped: 'bottom',
        borderWidth: c => c.chart.scales.x && this.#thickness(c.chart) > 5 ? { top: 1, left: 0, right: 0 } : 0,
        barThickness: c => this.#thickness(c.chart),
      })) },
      options,
      plugins: [periods],
    });
  }

  /** As wide as a step, with a little air, but always visible. */
  #thickness(chart) {
    const { from, to, length } = this.#data;
    const slot = (chart.chartArea?.width ?? chart.width) * length / Math.max(to - from, 1);
    return Math.min(Math.max(slot > 4 ? slot - 2 : slot * 0.8, 1.5), 24);
  }

  /** Lets the person drag across the chart. */
  #choose(plot) {
    const band = h('div', { class: 'band', hidden: true });
    plot.append(band);
    plot.classList.add('choosable');
    let start = null;
    const place = e => {
      const area = this.#chart.chartArea;
      return Math.min(Math.max(e.clientX - plot.getBoundingClientRect().left, area.left), area.right);
    };
    const draw = at => {
      band.style.left = `${Math.min(start, at)}px`;
      band.style.width = `${Math.abs(at - start)}px`;
    };
    plot.addEventListener('pointerdown', e => {
      if (!this.#chart || e.button !== 0) return;
      start = place(e);
      plot.setPointerCapture(e.pointerId);
    });
    plot.addEventListener('pointermove', e => {
      if (start === null) return;
      band.hidden = Math.abs(place(e) - start) < 6;
      draw(place(e));
    });
    plot.addEventListener('pointerup', e => {
      if (start === null) return;
      const [a, b] = [start, place(e)].sort((x, y) => x - y);
      start = null;
      if (band.hidden) return;
      band.hidden = true;
      const { length } = this.#data, { x } = this.#chart.scales;
      // Whole steps, so that the numbers are those of the bars.
      const from = Math.floor(x.getValueForPixel(a) / length) * length;
      const to = Math.max(Math.ceil(x.getValueForPixel(b) / length) * length, from + length);
      this.#pick(instant(from), instant(to - 1));
    });
    plot.addEventListener('pointercancel', () => { start = null; band.hidden = true; });
  }

  destroy() {
    this.#data = null;
    this.#chart?.destroy();
  }
}

/** Pairs of columns: a share in one dataset beside that in another. */
export class Pairs {
  #chart;
  #canvas = h('canvas', { role: 'img' });
  #twin = h('div');
  #gone = false;

  constructor({ title, names }) {
    this.title = title;
    this.names = names;
    const plot = h('div', { class: 'plot' }, this.#canvas);
    plot.style.height = '240px';
    this.node = h('figure', { class: 'chart' }, h('figcaption', {}, h('span', { class: 'chart-title' }, title), legend([{ name: names[0], swatch: 'before' }, { name: names[1], swatch: 'after' }])), plot, this.#twin);
  }

  /** `rows` have a name and, for each side, a number and its share of all. */
  async show(rows) {
    const Chart = await chartjs();
    if (this.#gone) return;
    const side = (i, name) => ({ label: this.names[i], data: rows.map(r => r.shares[i] * 100), numbers: rows.map(r => r.numbers[i]), backgroundColor: color(name), maxBarThickness: 24, borderRadius: { topLeft: 3, topRight: 3 }, categoryPercentage: 0.6, barPercentage: 0.9 });
    this.#canvas.setAttribute('aria-label', `${this.title}. The table below has the numbers.`);
    fill(this.#twin, table(this.title, ['', ...this.names], rows.map(r => [r.name, ...[0, 1].map(i => `${count(r.numbers[i])} (${(r.shares[i] * 100).toFixed(1)}%)`)])));
    this.#chart = new Chart(this.#canvas, {
      type: 'bar',
      data: { labels: rows.map(r => r.name), datasets: [side(0, '--before'), side(1, '--after')] },
      options: {
        interaction: { mode: 'index', intersect: false },
        scales: { x: axis({ grid: { display: false }, ticks: { padding: 6 } }), y: axis({ beginAtZero: true, border: { display: false }, ticks: { maxTicksLimit: 5, padding: 8, callback: v => `${v}%` } }) },
        plugins: { tooltip: { callbacks: {
          label: item => ` ${item.raw.toFixed(1)}%  ${item.dataset.label}, ${count(item.dataset.numbers[item.dataIndex])} entries`,
          labelColor: item => ({ backgroundColor: item.dataset.backgroundColor, borderColor: item.dataset.backgroundColor }),
        } } },
      },
    });
  }

  destroy() { this.#gone = true; this.#chart?.destroy(); }
}

/**
 * A ranking with bars on one baseline. Rows have a `name`, a `value`, what to print for it, and
 * maybe `parts` that divide the bar, or a `href`. `isLog` is for names that are messages.
 */
export function bars(rows, { most = Math.max(...rows.map(r => r.value), 1), isLog = false } = {}) {
  return h('ol', { class: isLog ? 'bars log' : 'bars' }, rows.map(r => {
    const name = r.href ? h('a', { href: r.href }, r.name) : h('span', {}, r.name);
    const parts = r.parts ?? [{ value: r.value, swatch: r.swatch ?? 'rest' }];
    return h('li', { title: r.title },
      h('span', { class: 'bar-name' }, name),
      h('span', { class: 'bar-value' }, r.text ?? count(r.value)),
      h('span', { class: 'bar', 'aria-hidden': 'true' }, parts.filter(p => p.value > 0).map(p => h('i', { class: `swatch ${p.swatch}`, width: `${Math.max(p.value / most * 100, 0.4)}%` }))));
  }));
}
