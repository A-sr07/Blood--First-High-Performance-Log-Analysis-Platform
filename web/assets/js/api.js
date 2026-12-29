// Talks to the HTTP interface of LogForge. Nothing is computed here; the server does that.

export class ApiError extends Error {
  constructor(status, code, detail, wait = 0) {
    super(detail);
    this.status = status;
    this.code = code;
    this.wait = wait;
  }
}

/** The address with its parameters. Lists are repeated, and empty values left out. */
export function address(path, params = {}) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    for (const one of Array.isArray(value) ? value : [value]) if (one !== undefined && one !== null && one !== '' && one !== false) query.append(name, one);
  }
  const text = query.toString();
  return `/api/${path}${text && `?${text}`}`;
}

/** Why a request failed. The server explains itself in one form; `http` below it uses plain text. */
function problem(status, type, text, retryAfter) {
  let said = {};
  if (type?.includes('json')) try { said = JSON.parse(text); } catch { /* the text is used as it is */ }
  return new ApiError(status, said.code ?? 'unknown', said.detail ?? (text.trim().slice(0, 200) || `status ${status}`), Number(retryAfter) || 0);
}

const gone = () => new ApiError(0, 'offline', 'LogForge does not answer. Is "logforge serve" still running?');

const pause = (ms, signal) => new Promise((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
});

async function request(method, path, params, { signal, body } = {}) {
  let response;
  try {
    response = await fetch(address(path, params), { method, signal, headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    throw gone(error);
  }
  if (!response.ok) throw problem(response.status, response.headers.get('Content-Type'), await response.text(), response.headers.get('Retry-After'));
  return response;
}

/** Reads something. A server that is only busy is asked again twice. */
export async function get(path, params, signal) {
  for (let tries = 0; ; tries++) {
    try {
      return await (await request('GET', path, params, { signal })).json();
    } catch (error) {
      const busy = error.status === 429 || error.status === 503 && error.wait > 0 && error.wait <= 5;
      if (!busy || tries === 2) throw error;
      await pause(error.wait * 1000, signal);
    }
  }
}

export const post = async (path, body) => (await request('POST', path, {}, { body })).json();
export const remove = async path => { const r = await request('DELETE', path); return r.status === 204 ? null : r.json(); };

/** One part of an export, and where the next one begins. */
export async function part(params, signal) {
  const response = await request('GET', 'logs/export', params, { signal });
  return { blob: await response.blob(), next: response.headers.get('X-Next-Cursor') };
}

/** Sends a log as it is. `fetch` cannot tell how much has been sent, so this uses the older way. */
export function upload(file, params, { signal, progress }) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', address('logs/upload', { name: file.name, ...params }));
    x.upload.addEventListener('progress', e => progress(e.loaded / (e.total || 1)));
    x.addEventListener('load', () => x.status < 300 ? resolve(JSON.parse(x.responseText))
      : reject(problem(x.status, x.getResponseHeader('Content-Type'), x.responseText, x.getResponseHeader('Retry-After'))));
    x.addEventListener('error', () => reject(gone()));
    x.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError')));
    signal?.addEventListener('abort', () => x.abort(), { once: true });
    x.send(file);
  });
}
