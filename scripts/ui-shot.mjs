// Starts the app with remote debugging, runs steps in the interface and saves screenshots.
//   node scripts/ui-shot.mjs <out-dir> <steps.json|-> [-- app arguments]
// Each step: { "eval": "js expression (awaited)" } | { "shot": "name" } | { "wait": ms } | { "waitFor": "js expression" }
//            | { "second": ["args"] } (starts a second instance with these arguments, as the shell would)
//            | { "write": ["file", "text"] } (changes a file as another program would)
//            | { "type": "text" } | { "key": "f", "code": "KeyF", "mods": 9 } | { "click": [x, y] } (real input events)
//            | { "drag": [x1, y1, x2, y2] } (real drag and drop with the mouse, through every point in between)
//            | { "mouse": [x1, y1, x2, y2], "hold": true? } (press, move, release: drags made with mouse events; with
//              "hold" the button stays down until a step { "release": [x, y] }, to take a screenshot in the middle)
// Steps "-" = only a screenshot named "start". Requires `npm run build` first.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const [outDir, stepsFile, ...rest] = process.argv.slice(2);
const appArgs = rest[0] === '--' ? rest.slice(1) : rest;
const steps = !stepsFile || stepsFile === '-' ? [{ shot: 'start' }] : JSON.parse(readFileSync(stepsFile, 'utf8'));
mkdirSync(outDir, { recursive: true });

const require = createRequire(join(process.cwd(), 'packages/app/package.json'));
const electron = require('electron');
const port = 9300 + Math.floor(Math.random() * 500);
const env = { ...process.env, BINDMD_USER_DATA: process.env.BINDMD_USER_DATA ?? resolve(outDir, 'profile') };
const child = spawn(electron, [`--remote-debugging-port=${port}`, resolve('packages/app'), ...appArgs], { stdio: ['ignore', 'pipe', 'pipe'], env });
child.stdout.on('data', (d) => process.stdout.write(`[app] ${d}`));
child.stderr.on('data', (d) => { const s = String(d); if (!/DevTools listening|Electron Security Warning/.test(s)) process.stderr.write(`[app] ${s}`); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 100 && !target; i++) {
  await sleep(200);
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    target = list.find((t) => t.type === 'page' && !t.url.startsWith('devtools'));
  } catch { /* not ready yet */ }
}
if (!target) { console.error('no page'); child.kill(); process.exit(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
let dragWaiter = null;
ws.addEventListener('message', (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Input.dragIntercepted' && dragWaiter) { dragWaiter(msg.params.data); dragWaiter = null; }
  if (msg.method === 'Runtime.consoleAPICalled') console.log('[console]', msg.params.args.map((a) => a.value ?? a.description).join(' '));
  if (msg.method === 'Runtime.exceptionThrown') console.log('[exception]', msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'evaluation failed');
  return r.result?.result?.value;
};
await send('Runtime.enable');
await send('Page.enable');
await evaluate(`new Promise(r => { const ok = () => document.querySelector('.app') ? r() : setTimeout(ok, 50); ok(); })`);
await sleep(400);

process.on('uncaughtException', (e) => { console.error(e); child.kill(); process.exit(1); });
for (const s of steps) {
  if (s.eval) {
    try { const v = await evaluate(s.eval); if (v !== undefined) console.log('[eval]', JSON.stringify(v)); }
    catch (e) { console.log('[eval error]', e.message.split(String.fromCharCode(10))[0]); }
  }
  if (s.second) {
    const code = await new Promise((r) => spawn(electron, [resolve('packages/app'), ...s.second], { stdio: 'ignore', env }).on('exit', r));
    console.log('[second instance exited]', code);
  }
  if (s.type) await send('Input.insertText', { text: s.type });
  if (s.key) {
    // { "key": "f", "code": "KeyF", "mods": 1 Alt | 2 Ctrl | 4 Meta | 8 Shift }
    const base = { modifiers: s.mods ?? 0, key: s.key, code: s.code ?? '', windowsVirtualKeyCode: s.vk ?? s.key.toUpperCase().charCodeAt(0) };
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  }
  if (s.click) {
    const [x, y] = s.click;
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }
  if (s.drag) {
    const [x1, y1, x2, y2] = s.drag;
    await send('Input.setInterceptDrags', { enabled: true });
    const started = new Promise((r) => { dragWaiter = r; });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 5; i++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1, y: y1 + i * 2, button: 'left', buttons: 1 });
    const data = await Promise.race([started, sleep(2000).then(() => null)]);
    if (!data) console.log('[drag] did not start');
    else {
      await send('Input.dispatchDragEvent', { type: 'dragEnter', x: x1, y: y1, data });
      const n = 12;
      for (let i = 1; i <= n; i++) {
        await send('Input.dispatchDragEvent', { type: 'dragOver', x: x1 + ((x2 - x1) * i) / n, y: y1 + ((y2 - y1) * i) / n, data });
        await sleep(30);
      }
      await send('Input.dispatchDragEvent', { type: 'drop', x: x2, y: y2, data });
      console.log('[drag] dropped');
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', clickCount: 1 });
    await send('Input.setInterceptDrags', { enabled: false });
  }
  if (s.mouse) {
    // press, move in steps, release: dragging handled with mouse events (splitters, tabs)
    const [x1, y1, x2, y2] = s.mouse;
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', buttons: 1, clickCount: 1 });
    const n = 15;
    for (let i = 1; i <= n; i++) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1 + ((x2 - x1) * i) / n, y: y1 + ((y2 - y1) * i) / n, button: 'left', buttons: 1 });
      await sleep(20);
    }
    if (!s.hold) await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', buttons: 0, clickCount: 1 });
  }
  if (s.release) await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: s.release[0], y: s.release[1], button: 'left', buttons: 0, clickCount: 1 });
  if (s.write) { writeFileSync(s.write[0], s.write[1]); console.log('[write]', s.write[0]); }
  if (s.wait) await sleep(s.wait);
  if (s.waitFor) {
    const until = Date.now() + (s.timeout ?? 30000);
    while (!(await evaluate(`!!(${s.waitFor})`))) { if (Date.now() > until) { console.log('[timeout]', s.waitFor); break; } await sleep(100); }
  }
  if (s.shot) {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(outDir, `${s.shot}.png`), Buffer.from(r.result.data, 'base64'));
    console.log('[shot]', join(outDir, `${s.shot}.png`));
  }
}
ws.close();
child.kill();
process.exit(0);
