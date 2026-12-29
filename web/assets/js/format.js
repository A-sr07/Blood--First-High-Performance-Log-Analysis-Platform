// Numbers and times as text. All times are UTC, as the server sends them.

const whole = new Intl.NumberFormat('en');
const short = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

export const count = n => whole.format(n);
/** Long numbers get shorter from 100,000. */
export const compact = n => n < 100_000 ? whole.format(n) : short.format(n);
export const plural = (n, one, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;

export function percent(part) {
  if (!part) return '0%';
  const p = part * 100;
  return p < 0.1 ? '<0.1%' : `${p.toFixed(p < 10 ? 1 : 0)}%`;
}

export function bytes(n) {
  for (const unit of ['bytes', 'KB', 'MB']) {
    if (n < 1000) return `${unit === 'bytes' ? n : n.toFixed(n < 10 ? 1 : 0)} ${unit}`;
    n /= 1000;
  }
  return `${n.toFixed(1)} GB`;
}

/** `2026-01-02 08:01:12.031` for a time from the server. */
export function time(text) {
  if (!text) return 'no time';
  const [day, clock = ''] = text.replace('Z', '').split('T');
  const [seconds, fraction] = clock.split('.');
  return `${day} ${seconds}${fraction ? `.${fraction.slice(0, 3).padEnd(3, '0')}` : ''}`;
}

/** The end of a long path, where the name of the file is. */
export const tail = (text, most = 34) => text.length > most ? `…${text.slice(1 - most)}` : text;

export const minute = text => time(text).slice(0, 16);

/** A moment in milliseconds as the server reads it. */
export const instant = ms => new Date(ms).toISOString();

export function span(seconds) {
  for (const [length, name] of [[86400, 'day'], [3600, 'hour'], [60, 'minute']]) {
    if (seconds >= length) return plural(Math.round(seconds / length * 10) / 10, name);
  }
  return plural(Math.round(seconds * 10) / 10, 'second');
}

export function ago(text) {
  const seconds = Math.max(0, (Date.now() - Date.parse(text)) / 1000);
  return seconds < 5 ? 'just now' : `${span(seconds < 60 ? Math.round(seconds) : seconds).replace(/\.\d/, '')} ago`;
}
