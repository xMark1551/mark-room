// Renders AI-written canvas animation in a locked-down hidden window: no Node, no app access, no network.
const { app, ipcMain, BrowserWindow, session } = require('electron');
const fs = require('fs'), path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const ffmpeg = require('ffmpeg-static').replace('app.asar', 'app.asar.unpacked');
const FPS = 24;

async function withStage({ code, size: [W, H] }, use) {
  if (![W, H].every(n => Number.isInteger(n) && n >= 320 && n <= 2520)) throw new Error('Unsupported size');
  if (typeof code !== 'string' || !code.trim() || code.length > 30000) throw new Error('Animation code is missing or over 30,000 characters.');
  session.fromPartition('anim').webRequest.onBeforeRequest((d, done) => done({ cancel: !d.url.startsWith('data:') }));
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'anim' } });
  win.isStage = true;
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // A stuck drawing (such as an endless loop) is stopped after a few seconds
  const run = js => {
    let timer;
    return Promise.race([win.webContents.executeJavaScript(js),
      new Promise((_, fail) => { timer = setTimeout(() => fail(new Error('The animation code took too long.')), 8000); })]).finally(() => clearTimeout(timer));
  };
  try {
    await win.loadURL(`data:text/html,<canvas width=${W} height=${H}></canvas>`);
    win.webContents.on('will-navigate', e => e.preventDefault());
    await run(fs.readFileSync(path.join(__dirname, 'kit.js'), 'utf8') + ';0');
    const error = await run(`try {
      const draw = new Function('ctx', 't', 'W', 'H', 'd', 'k', ${JSON.stringify(code)}), canvas = document.querySelector('canvas'), ctx = canvas.getContext('2d');
      window.frame = (t, d) => { ctx.reset(); draw(ctx, t, canvas.width, canvas.height, d, makeKit(ctx, t, canvas.width, canvas.height)); return canvas.toDataURL('image/jpeg', 0.92); };
      ''; } catch (e) { e.message; }`);
    if (error) throw new Error(error);
    return await use((t, d) => run(`window.frame(${t}, ${d})`).then(url => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')));
  } finally { win.destroy(); }
}
const clamp = s => Math.min(120, Math.max(1, Number(s) || 5));

ipcMain.handle('anim:check', (_, scene) => withStage(scene, async frame => {
  const d = clamp(scene.seconds);
  for (const t of [0, d / 2, d]) await frame(t, d);
}));

ipcMain.handle('anim:render', (_, scene) => withStage(scene, async frame => {
  const dir = path.join(app.getPath('userData'), 'generated');
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `${Date.now()}-${String(scene.name).replace(/[^\w -]+/g, '').slice(0, 40)}.mp4`);
  const child = spawn(ffmpeg, ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', out]);
  let err = '';
  child.stderr.on('data', d => err += d);
  child.stdin.on('error', () => {});
  const done = new Promise((ok, fail) => { child.on('error', fail); child.on('close', c => c === 0 ? ok() : fail(new Error(err.slice(-300)))); });
  done.catch(() => {});
  const d = clamp(scene.seconds);
  try {
    for (let i = 0; i < Math.round(d * FPS); i++) {
      if (!child.stdin.write(await frame(i / FPS, d))) await new Promise(ok => child.stdin.once('drain', ok));
    }
  } catch (e) { child.kill(); throw e; }
  child.stdin.end();
  await done;
  return { path: out, url: pathToFileURL(out).href, name: path.basename(out).replace(/^\d+-/, ''), image: false };
}));
