// Unpacks an uploaded ZIP into the app's own folder. Only known file types, with size limits.
const { app, ipcMain } = require('electron');
const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { unzipSync, strFromU8 } = require('fflate');

const MEDIA = /\.(mp4|mov|mkv|webm|png|jpe?g|webp|mp3|wav|m4a|aac|ogg)$/i;
const TEXT = /\.(txt|md|json|csv|srt)$/i;

ipcMain.handle('unzip', (_, file) => {
  if (!/\.zip$/i.test(file) || fs.statSync(file).size > 200e6) throw new Error('Choose a ZIP file under 200 MB.');
  let total = 0, count = 0, skipped = 0;
  const entries = unzipSync(fs.readFileSync(file), { filter: f => {
    if (f.name.endsWith('/') || f.name.startsWith('__MACOSX/')) return false;
    const ok = (MEDIA.test(f.name) || (TEXT.test(f.name) && f.originalSize <= 50000)) && count < 200 && total + f.originalSize <= 300e6;
    if (ok) { count++; total += f.originalSize; } else skipped++;
    return ok;
  } });
  const dir = path.join(app.getPath('userData'), 'uploads', String(Date.now()));
  fs.mkdirSync(dir, { recursive: true });
  const media = [], docs = [];
  let text = 0;
  for (const [entry, data] of Object.entries(entries)) {
    // Keep only the file name, so nothing can be written outside the folder
    let name = path.basename(entry.replace(/\\/g, '/')).replace(/[<>:"|?*]/g, '_');
    if (TEXT.test(name)) {
      if ((text += data.length) <= 150000) docs.push({ name, text: strFromU8(data) });
      else skipped++;
      continue;
    }
    for (let i = 2; fs.existsSync(path.join(dir, name)); i++) name = `${i}-${path.basename(entry)}`;
    const saved = path.join(dir, name);
    fs.writeFileSync(saved, data);
    media.push({ path: saved, url: pathToFileURL(saved).href, name, image: /\.(png|jpe?g|webp)$/i.test(name), audio: /\.(mp3|wav|m4a|aac|ogg)$/i.test(name) });
  }
  return { media, docs, skipped };
});
