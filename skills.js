// Imported skills are text instructions only. Nothing inside them is ever executed.
const { app, ipcMain, dialog } = require('electron');
const fs = require('fs'), path = require('path');

const dir = () => { const d = path.join(app.getPath('userData'), 'skills'); fs.mkdirSync(d, { recursive: true }); return d; };
// Bundled animation styles (MIT, see styles/LICENSE) plus the skills the user imported
const read = (folder, builtin) => fs.readdirSync(folder).filter(f => f.endsWith('.md')).map(file => {
  const text = fs.readFileSync(path.join(folder, file), 'utf8');
  const head = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  const field = key => head.match(new RegExp(`^${key}:\\s*["']?(.*?)["']?\\s*$`, 'm'))?.[1];
  return { id: builtin ? `style:${file}` : file, builtin, name: field('name') || file.replace(/\.md$/, ''), description: field('description') || '', text };
});
const list = () => [...read(path.join(__dirname, 'styles'), true), ...read(dir(), false)];
ipcMain.handle('skills:list', list);
ipcMain.handle('skills:import', async () => {
  const r = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'], filters: [{ name: 'Skill', extensions: ['md'] }] });
  for (const file of r.filePaths) {
    const text = fs.readFileSync(file, 'utf8');
    if (!text.trim() || text.length > 50000) throw new Error(`${path.basename(file)} is empty or over 50,000 characters.`);
    // A SKILL.md is named after its folder
    const base = /^skill\.md$/i.test(path.basename(file)) ? path.basename(path.dirname(file)) : path.basename(file, '.md');
    fs.writeFileSync(path.join(dir(), `${base.replace(/[^\w-]+/g, '-')}.md`), text);
  }
  return list();
});
ipcMain.handle('skills:remove', (_, id) => { if (list().some(s => s.id === id)) fs.rmSync(path.join(dir(), id)); return list(); });
