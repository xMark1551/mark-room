const { app, BrowserWindow, ipcMain, dialog, utilityProcess } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { pathToFileURL } = require('url');
require('./ai.js');
require('./comfy.js');
require('./agent.js');
require('./chat.js');
require('./skills.js');
require('./zip.js');
require('./render.js');
require('./anim.js');
require('./synth.js');
require('./projects.js');
const ffmpeg = require('ffmpeg-static').replace('app.asar', 'app.asar.unpacked');

const TYPES = { media: ['mp4','mov','webm','mkv','png','jpg','jpeg','webp'], music: ['mp3','wav','m4a','aac','ogg'] };
TYPES.all = [...TYPES.media, ...TYPES.music];

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 1200, height: 800, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') } });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
});
app.on('window-all-closed', () => app.quit());

const info = p => ({ path: p, url: pathToFileURL(p).href, name: path.basename(p),
  image: /\.(png|jpe?g|webp)$/i.test(p), audio: /\.(mp3|wav|m4a|aac|ogg)$/i.test(p) });
// Files dropped on the window: keep only types the editor supports
ipcMain.handle('info', (_, paths) => paths.filter(p => TYPES.all.includes(path.extname(p).slice(1).toLowerCase())).map(info));
ipcMain.handle('open', async (_, kind) => {
  const r = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'],
    filters: [{ name: kind, extensions: TYPES[kind] }] });
  return r.filePaths.map(info);
});

const run = args => new Promise((ok, fail) =>
  execFile(ffmpeg, ['-y', ...args], { maxBuffer: 1 << 26 }, (e, _, err) => e ? fail(new Error(err.slice(-600))) : ok()));
const hasAudio = file => new Promise(ok =>
  execFile(ffmpeg, ['-i', file], (_, __, err) => ok(/Audio:/.test(err))));

// Split a sound into dialogue, music and sound effects
const runModel = data => new Promise((ok, fail) => {
  const child = utilityProcess.fork(path.join(__dirname, 'separate.mjs'));
  child.once('message', m => { m.error ? fail(new Error(m.error)) : ok(); child.kill(); });
  child.once('exit', code => fail(new Error(`Separation stopped (code ${code}).`)));
  child.postMessage(data);
});
ipcMain.handle('splitStems', async (_, { path: file, start, length }) => {
  if (!await hasAudio(file)) return null;
  // Saved projects point at these files, so they live in the app's data folder, not in temp
  const root = path.join(app.getPath('userData'), 'stems');
  fs.mkdirSync(root, { recursive: true });
  const dir = fs.mkdtempSync(path.join(root, 'split-'));
  try {
    const pcm = ['-f', 'f32le', '-ar', '44100', '-ac', '2'];
    const input = path.join(dir, 'input.f32');
    await run(['-ss', String(start), '-t', String(length), '-i', file, '-vn', ...pcm, input]);
    const names = ['dialogue', 'music', 'effects'];
    const outputs = Object.fromEntries(names.map(n => [n, path.join(dir, `${n}.f32`)]));
    await runModel({ input, outputs });
    const stems = [];
    for (const name of names) {
      const wav = path.join(dir, `${name}.wav`);
      await run([...pcm, '-i', outputs[name], wav]);
      fs.rmSync(outputs[name]);
      stems.push({ name, path: wav, url: pathToFileURL(wav).href });
    }
    fs.rmSync(input);
    return stems;
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw e;
  }
});

// Loudness of a sound, one peak (0 to 1) for every 0.1 s
ipcMain.handle('levels', (_, file) => new Promise((ok, fail) =>
  execFile(ffmpeg, ['-i', file, '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { encoding: 'buffer', maxBuffer: 1 << 28 }, (e, out) => {
    if (e) return fail(e);
    const peaks = [];
    for (let i = 0; i + 1 < out.length; i += 1600) {
      let peak = 0;
      for (let j = i; j + 1 < Math.min(i + 1600, out.length); j += 2) peak = Math.max(peak, Math.abs(out.readInt16LE(j)));
      peaks.push(peak / 32768);
    }
    ok(peaks);
  })));

ipcMain.handle('export', async (event, { clips, captions, audio = [], size = [1080, 1920] }) => {
  // Only the frame sizes the editor offers
  const sizes = ['1920x1080', '1080x1920', '1080x1080', '1080x1350', '1080x1440', '2520x1080'];
  const [W, H] = sizes.includes(size.join('x')) ? size : [1080, 1920];
  const save = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), { defaultPath: 'video.mp4', filters: [{ name: 'MP4', extensions: ['mp4'] }] });
  if (save.canceled) return null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-'));
  try {
    // 1. Make every clip the same size, frame rate and audio format
    const parts = [];
    for (const [i, c] of clips.entries()) {
      const out = path.join(tmp, `part${i}.mp4`);
      const input = c.image ? ['-loop', '1', '-i', c.path] : ['-ss', String(c.start), '-i', c.path];
      const sound = !c.image && await hasAudio(c.path);
      const { x = 0, y = 0, flip, brightness = 0, contrast = 1, saturation = 1, scale = 1, rotation = 0, opacity = 1, volume = 1, speed = 1, filter, fade } = c;
      const length = c.length / speed, angle = rotation * Math.PI / 180;
      const look = { gray: 'hue=s=0', sepia: 'colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131' }[filter];
      const fades = fade ? [`fade=t=in:d=0.5:alpha=1`, `fade=t=out:st=${Math.max(0, length - 0.5)}:d=0.5:alpha=1`] : [];
      const video = [`scale=${W}:${H}:force_original_aspect_ratio=decrease`, `scale=iw*${scale}:ih*${scale}`, 'setsar=1', ...(flip ? ['hflip'] : []), `eq=brightness=${brightness}:contrast=${contrast}:saturation=${saturation}`,
        ...(look ? [look] : []), `setpts=(PTS-STARTPTS)/${speed}`, 'fps=30', 'format=rgba',
        `rotate=${angle}:ow=rotw(${angle}):oh=roth(${angle}):c=none`, `colorchannelmixer=aa=${opacity}`, ...fades].join(',');
      const audio = sound ? `[0:a:0]atempo=${speed},volume=${volume},apad[a]` : '[1:a]anull[a]';
      await run([...input, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
        '-filter_complex', `color=black:s=${W}x${H}:r=30[bg];[0:v:0]${video}[fg];[bg][fg]overlay=(W-w)/2+${x}:(H-h)/2+${y},format=yuv420p[v];${audio}`,
        '-map', '[v]', '-map', '[a]', '-t', String(length), '-c:v', 'libx264', '-c:a', 'aac', '-ar', '48000', '-ac', '2', out]);
      parts.push(`file 'part${i}.mp4'`);
    }
    const list = path.join(tmp, 'list.txt'), joined = path.join(tmp, 'joined.mp4');
    fs.writeFileSync(list, parts.join('\n'));
    await run(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', joined]);

    // 2. Lay captions and music on top
    const args = ['-i', joined], filters = [];
    let v = '0:v', a = '0:a';
    captions.forEach((c, i) => {
      const png = path.join(tmp, `cap${i}.png`);
      fs.writeFileSync(png, Buffer.from(c.png.split(',')[1], 'base64'));
      args.push('-i', png);
      filters.push(`[${v}][${i + 1}:v]overlay=enable='between(t,${c.from},${c.to})'[v${i}]`);
      v = `v${i}`;
    });
    let count = captions.length;
    const mix = [];
    for (const c of audio) {
      if (!await hasAudio(c.path)) continue;
      const speed = c.speed ?? 1, length = c.length / speed, n = ++count;
      args.push(...(c.loop ? ['-stream_loop', '-1'] : []), '-i', c.path);
      const chain = [`atrim=start=${c.start}:duration=${c.length}`, 'asetpts=PTS-STARTPTS', `atempo=${speed}`, 'aresample=48000', `volume=${c.volume ?? 1}`];
      if (c.fadeIn) chain.push(`afade=t=in:d=${c.fadeIn}`);
      if (c.fadeOut) chain.push(`afade=t=out:st=${Math.max(0, length - c.fadeOut)}:d=${c.fadeOut}`);
      filters.push(`[${n}:a]${chain.join(',')},adelay=${Math.round(c.at * 1000)}:all=1[m${n}]`);
      mix.push(`[m${n}]`);
    }
    if (mix.length) {
      filters.push(`[0:a]${mix.join('')}amix=inputs=${mix.length + 1}:duration=first:normalize=0,alimiter=limit=0.95:level=0[a]`);
      a = 'a';
    }
    if (filters.length) args.push('-filter_complex', filters.join(';'));
    await run([...args, '-map', v === '0:v' ? v : `[${v}]`, '-map', a === '0:a' ? a : `[${a}]`,
      '-c:v', 'libx264', '-c:a', 'aac', '-movflags', '+faststart', save.filePath]);
    return save.filePath;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
