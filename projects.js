// Saved projects: one JSON file each. Media stays where it is on disk.
const { app, ipcMain } = require('electron');
const fs = require('fs'), path = require('path');

const dir = () => { const d = path.join(app.getPath('userData'), 'projects'); fs.mkdirSync(d, { recursive: true }); return d; };
const file = id => { if (!/^[\w-]+$/.test(id)) throw new Error('Bad project id'); return path.join(dir(), `${id}.json`); };

ipcMain.handle('projects:save', (_, project) => {
  const target = file(project.id);
  // Write to a temporary file first, so a crash cannot leave half a project
  fs.writeFileSync(`${target}.tmp`, JSON.stringify({ ...project, updated: Date.now() }));
  fs.renameSync(`${target}.tmp`, target);
});
ipcMain.handle('projects:list', () => fs.readdirSync(dir()).filter(f => f.endsWith('.json')).flatMap(f => {
  try {
    const { id, name, updated, ratio, data } = JSON.parse(fs.readFileSync(path.join(dir(), f), 'utf8'));
    // A random picture or video from the project is its cover
    const visuals = [...data.p.clips, ...data.p.library].filter(x => !x.audio);
    const cover = visuals[Math.floor(Math.random() * visuals.length)];
    return [{ id, name, updated, ratio, clips: data.p.clips.length, cover: cover && { url: cover.url, image: !!cover.image } }];
  } catch { return []; }
}).sort((a, b) => b.updated - a.updated));
ipcMain.handle('projects:load', (_, id) => JSON.parse(fs.readFileSync(file(id), 'utf8')));
ipcMain.handle('projects:remove', (_, id) => fs.rmSync(file(id), { force: true }));
const change = (from, patch) => fs.writeFileSync(file(patch.id ?? from), JSON.stringify({ ...JSON.parse(fs.readFileSync(file(from), 'utf8')), ...patch, updated: Date.now() }));
ipcMain.handle('projects:rename', (_, { id, name }) => { if (String(name).trim()) change(id, { name: String(name).trim().slice(0, 100) }); });
ipcMain.handle('projects:duplicate', (_, id) => {
  const { name } = JSON.parse(fs.readFileSync(file(id), 'utf8'));
  change(id, { id: require('crypto').randomUUID(), name: `${name} copy` });
});
