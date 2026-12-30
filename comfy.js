// ComfyUI backend (main process). Runs your own API-format workflow, so any installed model works.
const { app, ipcMain, dialog } = require('electron');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { pathToFileURL } = require('url');
const WebSocket = require('ws');

const config = () => path.join(app.getPath('userData'), 'comfy.json');
const read = () => { try { return JSON.parse(fs.readFileSync(config(), 'utf8')); } catch { return { url: 'http://127.0.0.1:8188', workflows: {} }; } };
const write = c => { fs.writeFileSync(config(), JSON.stringify(c)); return c; };

async function api(route, body) {
  const r = await fetch(read().url + route, body && { method: 'POST',
    ...(body instanceof FormData ? { body } : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) });
  if (!r.ok) throw new Error(`ComfyUI ${r.status}: ${(await r.text()).slice(0, 400)}`);
  return r;
}

// Replace {{prompt}}, {{seed}} and the other markers anywhere in the workflow
const fill = (node, values) => {
  if (Array.isArray(node)) return node.map(n => fill(n, values));
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, fill(v, values)]));
  if (typeof node !== 'string') return node;
  const whole = node.match(/^\{\{(\w+)\}\}$/);
  if (whole && whole[1] in values) return values[whole[1]];
  return node.replace(/\{\{(\w+)\}\}/g, (m, k) => k in values ? values[k] : m);
};

ipcMain.handle('comfy:config', () => read());
ipcMain.handle('comfy:url', async (_, url) => {
  if (!/^https?:\/\/[\w.-]+(:\d+)?$/.test(url)) throw new Error('Use an address like http://127.0.0.1:8188');
  write({ ...read(), url });
  const stats = await (await api('/system_stats')).json();
  return stats.devices?.[0]?.name ?? 'Connected';
});
ipcMain.handle('comfy:workflow', async (_, kind) => {
  if (!['text', 'image'].includes(kind)) throw new Error('Unknown workflow type');
  const r = await dialog.showOpenDialog({ filters: [{ name: 'ComfyUI API workflow', extensions: ['json'] }] });
  if (r.canceled) return read();
  const text = fs.readFileSync(r.filePaths[0], 'utf8');
  if (!Object.values(JSON.parse(text)).every(n => n?.class_type)) throw new Error('Export the workflow in API format.');
  if (!text.includes('{{prompt}}')) throw new Error('Put {{prompt}} in the positive prompt box, then export again.');
  const c = read();
  c.workflows[kind] = r.filePaths[0];
  return write(c);
});

let current = null; // one GPU job at a time
ipcMain.handle('comfy:generate', async (event, job) => {
  if (current) throw new Error('A generation is already running.');
  const me = current = { id: null, cancelled: false };
  let socket;
  try {
    const kind = job.image ? 'image' : 'text', file = read().workflows[kind];
    if (!file) throw new Error(`Load a ${kind}-to-video workflow first.`);
    const num = (v, min, max) => Math.min(max, Math.max(min, Math.round(Number(v) || min)));
    const values = { prompt: String(job.prompt), negative: String(job.negative ?? ''), seed: num(job.seed, 0, 2 ** 48),
      width: num(job.width / 32, 8, 120) * 32, height: num(job.height / 32, 8, 120) * 32, frames: num(job.frames, 9, 1001) };
    if (job.image) {
      if (!/\.(png|jpe?g|webp)$/i.test(job.image)) throw new Error('Reference must be a picture.');
      const form = new FormData();
      form.append('image', new Blob([fs.readFileSync(job.image)]), crypto.randomUUID() + path.extname(job.image));
      values.image = (await (await api('/upload/image', form)).json()).name;
    }
    const client = crypto.randomUUID();
    socket = new WebSocket(`${read().url.replace(/^http/, 'ws')}/ws?clientId=${client}`);
    socket.on('error', () => {});
    socket.on('message', (data, binary) => {
      if (binary) return;
      const m = JSON.parse(data);
      // ComfyUI reports progress for each sampling node
      if (m.type === 'progress' && m.data.prompt_id === me.id) event.sender.send('comfy:progress', Math.round(m.data.value / m.data.max * 100));
    });
    const workflow = fill(JSON.parse(fs.readFileSync(file, 'utf8')), values);
    me.id = (await (await api('/prompt', { prompt: workflow, client_id: client })).json()).prompt_id;
    for (;;) {
      if (me.cancelled) throw new Error('Cancelled');
      const done = (await (await api(`/history/${me.id}`)).json())[me.id];
      if (done) {
        if (done.status?.status_str === 'error') throw new Error('ComfyUI failed. Check its console for the reason.');
        const out = Object.values(done.outputs).flatMap(o => Object.values(o).flat()).find(f => /\.(mp4|webm|mov|mkv)$/i.test(f?.filename));
        if (!out) throw new Error('The workflow saved no video. Add a Save Video node.');
        const video = await api('/view?' + new URLSearchParams({ filename: out.filename, subfolder: out.subfolder ?? '', type: out.type ?? 'output' }));
        const dir = path.join(app.getPath('userData'), 'generated');
        fs.mkdirSync(dir, { recursive: true });
        const saved = path.join(dir, `${Date.now()}${path.extname(out.filename)}`);
        fs.writeFileSync(saved, Buffer.from(await video.arrayBuffer()));
        return { path: saved, url: pathToFileURL(saved).href, name: path.basename(saved) };
      }
      await new Promise(ok => setTimeout(ok, 1500));
    }
  } finally {
    socket?.close();
    current = null;
  }
});
ipcMain.handle('comfy:cancel', async () => {
  if (!current) return;
  current.cancelled = true;
  if (current.id) { await api('/queue', { delete: [current.id] }); await api('/interrupt', { prompt_id: current.id }); }
});
ipcMain.handle('comfy:free', async () => { await api('/free', { unload_models: true, free_memory: true }); });
