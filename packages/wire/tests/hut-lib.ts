/** SPIKE (spike/hut) helpers. Never merges. */
import { Session, SERVER_URL, plain } from '../src/harness';
import { appendFileSync } from 'fs';
export const OUT = '/tmp/claude-1000/s/158513120366/scratchpad/hut-run.log';
export const HUT = '/tmp/claude-1000/s/158513120366/scratchpad/stranger/hut';
export const log = (...a: unknown[]): void => {
  const line = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ');
  appendFileSync(OUT, line + '\n');
};
export const say = async (s: Session, text: string, who = ''): Promise<string> => {
  const t0 = Date.now();
  try {
    const r = await s.cmd(text);
    const said = plain(await r.said()).trim();
    log(`${who}> ${text}   [${r.status}, ${Date.now() - t0} ms]\n   ${said.replace(/\n/g, '\n   ')}`);
    return said;
  } catch (e) {
    log(`${who}> ${text}   THREW ${(e as Error).message.slice(0, 600)}`);
    return '';
  }
};
/** Longest gap between answers of /healthz while `fn` runs, and the loop histogram before and after. */
export async function stall<T>(label: string, fn: () => Promise<T>): Promise<T> {
  const loop = async (): Promise<unknown> => ((await (await fetch(`${SERVER_URL()}/stats`)).json()) as { loop: unknown }).loop;
  const before = await loop();
  let on = true; let worst = 0; let n = 0; const over: number[] = [];
  const probe = (async () => {
    while (on) {
      const t = performance.now();
      await fetch(`${SERVER_URL()}/healthz`).catch(() => null);
      const d = performance.now() - t; n++;
      if (d > worst) worst = d;
      if (d > 100) over.push(Math.round(d));
      await new Promise((r) => setTimeout(r, 10));
    }
  })();
  const t0 = Date.now();
  try { return await fn(); } finally {
    const took = Date.now() - t0;
    on = false; await probe;
    log(`## ${label}: took ${took} ms; longest answer ${Math.round(worst)} ms over ${n} probes; over 100 ms: ${over.join(' ') || 'none'}`);
    log(`   loop before ${JSON.stringify(before)}`); log(`   loop after  ${JSON.stringify(await loop())}`);
  }
}
/** Every frame a session is sent, timed. */
export function watch(s: Session): { mark(): void; dump(label: string): void } {
  let seen: Array<[number, Record<string, unknown>, number]> = [];
  let t0 = Date.now();
  s.observe((f, bytes) => { seen.push([Date.now() - t0, f, bytes]); });
  return {
    mark() { seen = []; t0 = Date.now(); },
    dump(label) {
      log(`## second player, ${label}: ${seen.length} frame(s)`);
      for (const [t, f, b] of seen) log(`   +${t} ms ${b} B ${plain(JSON.stringify(f)).slice(0, 700)}`);
    },
  };
}
export const quiet = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
export function rest(s: Session) {
  const base = SERVER_URL(); const headers = { cookie: s.cookie }; let csrf = '';
  return {
    async read(path: string) { return (await (await fetch(`${base}/api/cms/read?backend=content&path=${encodeURIComponent(path)}`, { headers })).json()) as { body: string; version: string; message?: string }; },
    async write(path: string, data: unknown, version: string) {
      if (!csrf) csrf = ((await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string }).token;
      const r = await fetch(`${base}/api/cms/write`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': csrf }, body: JSON.stringify({ backend: 'content', path, body: JSON.stringify(data, null, 2), version }) });
      return `${r.status} ${JSON.stringify(await r.json())}`;
    },
  };
}
