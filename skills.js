// The bundled animation styles. Only their text is used; nothing in them is executed.
const { app, ipcMain } = require('electron');
const fs = require('fs'), path = require('path');

// Bundled animation styles (MIT, see styles/LICENSE) 
const read = folder => fs.readdirSync(folder).filter(f => f.endsWith('.md')).map(file => {
  const text = fs.readFileSync(path.join(folder, file), 'utf8');
  const head = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  const field = key => head.match(new RegExp(`^${key}:\\s*["']?(.*?)["']?\\s*$`, 'm'))?.[1];
  return { id: `style:${file}`, name: field('name') || file.replace(/\.md$/, ''), description: field('description') || '', text };
});
const list = () => read(path.join(__dirname, 'styles'));
ipcMain.handle('skills:list', list);
