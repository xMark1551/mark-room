// Assistant chat through the user's own Claude Code, signed in with their Claude plan. No API key is used.
// For personal use on your own computer and account.
const { app, ipcMain } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs'), path = require('path');
const agent = require('./agent.js');

const win = process.platform === 'win32';
let running = null, session = null;

function claude(args, input) {
  const env = { ...process.env };
  // Without these, Claude Code uses the plan login instead of billing an API key
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
  const options = { env, cwd: app.getPath('userData') };
  // Windows needs a shell to find claude.cmd. The user's text goes through stdin, never the command line.
  const child = win ? spawn(['claude', ...args.map(a => `"${a}"`)].join(' '), { ...options, shell: true }) : spawn('claude', args, options);
  child.stdin.on('error', () => {});
  child.stdin.end(input ?? '');
  const done = new Promise((ok, fail) => {
    let out = '', err = '';
    const timer = setTimeout(() => stop(child), 600000);
    child.stdout.on('data', d => out += d);
    child.stderr.on('data', d => err += d);
    child.on('error', () => fail(new Error('Claude Code is not installed.')));
    child.on('close', () => { clearTimeout(timer); ok({ out, err }); });
  });
  return { child, done };
}
const stop = child => win ? execFile('taskkill', ['/pid', String(child.pid), '/T', '/F']) : child.kill();

ipcMain.handle('claude:status', async () => {
  try {
    const { out } = await claude(['auth', 'status']).done;
    const s = JSON.parse(out);
    return s.loggedIn && s.authMethod === 'claude.ai' ? 'Connected' : 'Not connected';
  } catch { return 'Claude Code not found'; }
});

ipcMain.handle('claude:send', async (_, { text, model }) => {
  if (running) throw new Error('Claude is still working.');
  await agent.start();
  const config = path.join(app.getPath('userData'), 'markroom-mcp.json');
  fs.writeFileSync(config, JSON.stringify({ mcpServers: { markroom: { command: 'node', args: [path.join(__dirname, 'mcp.js')] } } }));
  // Only Mark Room's tools are available: no shell, file or web access
  const args = ['-p', '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--mcp-config', config, '--allowedTools', 'mcp__markroom'];
  if (model) {
    if (!/^[a-z0-9-]+$/.test(model)) throw new Error('Unknown model.');
    args.push('--model', model);
  }
  if (session) args.push('--resume', session);
  const intro = session ? '' : 'You are the assistant inside the Mark Room video editor. Use the markroom tools to read and change the project, and never claim a change you did not make with a tool. Keep replies short.\n\n';
  running = claude(args, intro + String(text));
  try {
    const { out, err } = await running.done;
    if (running.cancelled) throw new Error('Stopped.');
    let reply;
    try { reply = JSON.parse(out); } catch { throw new Error(err.trim().slice(0, 300) || 'Claude Code gave no reply.'); }
    if (reply.is_error) throw new Error(reply.result || 'Claude could not answer.');
    if (/^[\w-]+$/.test(reply.session_id)) session = reply.session_id;
    // The model that wrote the most output is the one that answered
    const used = Object.entries(reply.modelUsage ?? {}).sort((a, b) => b[1].outputTokens - a[1].outputTokens)[0]?.[0];
    return { text: reply.result, model: used?.replace(/(-\d{8})?(\[.*\])?$/, '') };
  } finally { running = null; }
});
ipcMain.handle('claude:stop', () => { if (running) { running.cancelled = true; stop(running.child); } });
ipcMain.handle('claude:new', () => { session = null; });
