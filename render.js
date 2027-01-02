// Turns one scene picture into an MP4 clip with a camera move.
const { app, ipcMain } = require('electron');
const fs = require('fs'), path = require('path');
const { execFile } = require('child_process');
const { pathToFileURL } = require('url');
const ffmpeg = require('ffmpeg-static').replace('app.asar', 'app.asar.unpacked');

ipcMain.handle('render:scene', async (_, { png, image, seconds, size: [W, H], camera = '', name }) => {
  if (![W, H].every(n => Number.isInteger(n) && n >= 320 && n <= 2520)) throw new Error('Unsupported size');
  const dir = path.join(app.getPath('userData'), 'generated');
  fs.mkdirSync(dir, { recursive: true });
  const base = `${Date.now()}-${String(name).replace(/[^\w -]+/g, '').slice(0, 40)}`;
  const out = path.join(dir, `${base}.mp4`);
  let source = image;
  if (png) {
    source = path.join(dir, `${base}.png`);
    fs.writeFileSync(source, Buffer.from(png.slice(png.indexOf(',') + 1), 'base64'));
  } else if (!/\.(png|jpe?g|webp)$/i.test(source)) throw new Error('Not a picture');
  const frames = Math.round(Math.min(600, Math.max(1, Number(seconds) || 5)) * 30);
  const move = String(camera).toLowerCase();
  const pan = /pan|track/.test(move), out_ = /out/.test(move);
  const z = pan ? '1.12' : out_ ? `1.15-0.15*on/${frames}` : `1+0.15*on/${frames}`;
  const x = pan ? `(iw-iw/zoom)*${/left/.test(move) ? `(1-on/${frames})` : `on/${frames}`}` : '(iw-iw/zoom)/2';
  const vf = `scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},zoompan=z='${z}':x='${x}':y='(ih-ih/zoom)/2':d=${frames}:s=${W}x${H}:fps=30,format=yuv420p`;
  await new Promise((ok, fail) => execFile(ffmpeg, ['-y', '-v', 'error', '-i', source, '-vf', vf, '-frames:v', String(frames), '-c:v', 'libx264', out],
    { maxBuffer: 1e7 }, (e, _o, err) => e ? fail(new Error(String(err).slice(-300))) : ok()));
  return { path: out, url: pathToFileURL(out).href, name: path.basename(out).replace(/^\d+-/, ''), image: false };
});

// Loudness peaks (20 per second) for drawing a waveform on the timeline
ipcMain.handle('wave', (_, file) => new Promise(ok => execFile(ffmpeg,
  ['-v', 'error', '-i', String(file), '-map', 'a:0', '-ac', '1', '-ar', '4000', '-f', 's16le', 'pipe:1'],
  { encoding: 'buffer', maxBuffer: 1e8 }, (e, out) => {
    const peaks = [];
    for (let i = 0; !e && i < out.length; i += 400) {
      let max = 0;
      for (let j = i; j < Math.min(i + 400, out.length - 1); j += 2) max = Math.max(max, Math.abs(out.readInt16LE(j)));
      peaks.push(max);
    }
    const top = peaks.reduce((a, b) => Math.max(a, b), 1);
    ok(peaks.map(p => Math.round(p / top * 100) / 100));
  })));
