// Screenshot slides in their final (all-clicks-revealed) state, 1920x1080.
// Usage:  node tools/capture.mjs [first] [last]            (1-based, inclusive)
// Env:    URL=http://localhost:5190/   (default: dist-single/index.html — run `npm run single` first)
//         OUT=<folder>                 (default: exports/slides)
//         STEPS=all|0                  (default all: click through every step before the shot)
// Prints PAGE ERROR / CONSOLE lines for any runtime error — treat those as bugs.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync, mkdtempSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const here = dirname(dirname(fileURLToPath(import.meta.url)));
const target = process.env.URL || pathToFileURL(join(here, 'dist-single', 'index.html')).href;
const out = process.env.OUT || join(here, 'exports', 'slides');
mkdirSync(out, { recursive: true });
const B = ['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
if (!B) { console.error('Install Brave or Google Chrome first.'); process.exit(1); }

const port = 9300 + Math.floor(Math.random() * 600);
const profile = mkdtempSync(join(tmpdir(), 'deck-capture-'));
const br = spawn(B, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${port}`, '--window-size=1920,1080', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const quit = (code) => { try { br.kill(); } catch {} process.exit(code); };
setTimeout(() => { console.error('Timed out after 15 minutes.'); quit(1); }, 900000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tabs;
for (let i = 0; i < 75; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (tabs.some((t) => t.type === 'page')) break; } catch {} await sleep(200); }
if (!tabs) { console.error('Browser did not start.'); quit(1); }
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = {}; let errors = 0;
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
  if (m.method === 'Runtime.exceptionThrown') { errors++; console.error('PAGE ERROR:', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); }
  if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) { console.error(`CONSOLE ${m.params.type}:`, m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 400)); }
};
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend[i] = res; ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => rej(new Error(`${method} timed out`)), 30000); });
const ev = async (x) => (await cdp('Runtime.evaluate', { expression: x, returnByValue: true })).result?.result?.value;

await cdp('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await cdp('Page.enable'); await cdp('Runtime.enable');
const sep = target.includes('?') ? '&' : '?';
await cdp('Page.navigate', { url: target.split('#')[0] + sep + 'capture' });
for (let i = 0; i < 60 && !(await ev('!!window.__deck')); i++) await sleep(250);
await sleep(2000);
const total = await ev('window.__deck.count');
const ids = await ev('window.__deck.ids');
const first = +(process.argv[2] || 1), last = Math.min(+(process.argv[3] || total), total);
for (let n = first; n <= last; n++) {
  await ev(`window.__deck.go(${n - 1})`);
  await sleep(1300);
  const steps = process.env.STEPS === '0' ? 0 : (await ev('window.__deck.stepsOf()')) || 0;
  for (let k = 0; k < steps; k++) { await ev('window.__deck.fwd()'); await sleep(700); }
  await sleep(2600);
  const shot = await cdp('Page.captureScreenshot', { format: 'png' });
  const file = join(out, `Slide ${String(n).padStart(2, '0')} ${ids[n - 1]}.png`);
  writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
  console.log(`Slide ${n}/${last} ${ids[n - 1]} (${steps} clicks)`);
}
console.log(errors ? `${errors} page errors` : 'no page errors');
ws.close(); quit(0);
