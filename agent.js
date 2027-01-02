// Local tool server for the user's own Claude app (MCP). Mark Room never sees a Claude login.
const { app, ipcMain, BrowserWindow, shell } = require('electron');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');

const LINK = path.join(os.homedir(), '.markroom-agent.json'); // read by mcp.js
let server = null, token = '', client = '', lastSeen = 0, count = 0;
const waiting = new Map();

const str = { type: 'string' }, num = { type: 'number' };
const tool = (name, description, properties = {}, required = []) => ({ name, description, inputSchema: { type: 'object', properties, required } });
const TOOLS = [
  tool('get_project', 'Read clips, captions, audio, library names, script and last export. Call this first.'),
  tool('set_script', 'Save a story with characters and scenes (storyboard).', { title: str,
    characters: { type: 'array', items: { type: 'object', properties: { name: str, description: str } } },
    scenes: { type: 'array', items: { type: 'object', properties: { duration: num, narration: str, dialogue: str, visual: str, camera: str, animation: str, music: str, sfx: str, prompt: str } } } }, ['title', 'scenes']),
  tool('captions_from_script', 'Replace all captions with the script narration.'),
  tool('add_clip', 'Add a picture or video from the library to the end of the timeline.', { name: str }, ['name']),
  tool('edit_clip', 'Change a timeline clip. index starts at 0. x and y are pixels on a 1080x1920 frame (camera framing).',
    { index: num, length: num, move_to: num, scale: num, x: num, y: num, speed: num, volume: num, filter: { enum: ['none', 'gray', 'sepia'] }, fade: { type: 'boolean' } }, ['index']),
  tool('add_text', 'Add a text overlay. Times in seconds.', { text: str, from: num, to: num }, ['text', 'from', 'to']),
  tool('add_sound', 'Add library audio to the timeline.', { name: str, track: { enum: ['voice', 'music', 'sfx'] }, at: num }, ['name', 'track', 'at']),
  tool('export_video', 'Open the save window so the user can render the MP4. Check get_project afterwards.')
];

function runInApp(name, args) {
  const window = BrowserWindow.getAllWindows()[0];
  if (!window) throw new Error('Mark Room has no open window.');
  const id = crypto.randomUUID();
  window.webContents.send('agent:call', { id, name, args });
  return new Promise((ok, fail) => {
    const timer = setTimeout(() => { waiting.delete(id); fail(new Error('Mark Room did not answer.')); }, 30000);
    waiting.set(id, r => { clearTimeout(timer); r.error ? fail(new Error(r.error)) : ok(r.result); });
  });
}
ipcMain.on('agent:result', (_, { id, ...reply }) => { waiting.get(id)?.(reply); waiting.delete(id); });

async function handle({ method, params }) {
  if (method === 'initialize') {
    client = params.clientInfo?.name ?? 'MCP client';
    return { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'markroom', version: '1.0.0' } };
  }
  if (method === 'tools/list') return { tools: TOOLS };
  if (method === 'tools/call') {
    if (!TOOLS.some(t => t.name === params.name)) throw new Error('Unknown tool');
    count++;
    try { return { content: [{ type: 'text', text: JSON.stringify(await runInApp(params.name, params.arguments ?? {})) }] }; }
    catch (e) { return { isError: true, content: [{ type: 'text', text: e.message }] }; }
  }
  return {};
}

function start() {
  if (server) return Promise.resolve();
  return new Promise(ready => {
  token = crypto.randomBytes(24).toString('hex');
  server = http.createServer((req, res) => {
    if (req.method !== 'POST' || req.headers.authorization !== `Bearer ${token}`) return res.writeHead(403).end();
    let body = '';
    req.on('data', d => { body += d; if (body.length > 1e6) req.destroy(); });
    req.on('end', async () => {
      let id = null;
      try {
        const message = JSON.parse(body);
        id = message.id;
        lastSeen = Date.now();
        res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: await handle(message) }));
      } catch (e) { res.end(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32603, message: e.message } })); }
    });
  }).listen(0, '127.0.0.1', () => { fs.writeFileSync(LINK, JSON.stringify({ port: server.address().port, token }), { mode: 0o600 }); ready(); });
  });
}
module.exports = { start };
function stop() {
  server?.close(); server = null; client = ''; lastSeen = 0; count = 0;
  fs.rmSync(LINK, { force: true });
}
const status = () => ({ on: !!server, client, lastSeen, count, script: path.join(__dirname, 'mcp.js') });
ipcMain.handle('agent:status', status);
ipcMain.handle('agent:toggle', (_, on) => { stop(); if (on) start(); return status(); });
// Opens the official Claude Code in its own window. It handles sign-in itself, in the browser.
ipcMain.handle('agent:open', async () => {
  if (process.platform !== 'win32') throw new Error('This button works on Windows only. Run "claude" in a terminal.');
  await start();
  const file = path.join(app.getPath('userData'), 'open-claude.cmd');
  const bridge = path.join(__dirname, 'mcp.js').replace(/%/g, '%%');
  fs.writeFileSync(file, ['@echo off', 'chcp 65001 >nul',
    'where claude >nul 2>nul || (echo Claude Code is not installed yet. & pause & exit /b)',
    `call claude mcp add --scope user markroom -- node "${bridge}" >nul 2>nul`,
    'call claude auth login', 'pause'].join('\r\n'));
  const error = await shell.openPath(file);
  if (error) throw new Error(error);
  return status();
});
app.on('will-quit', stop);
