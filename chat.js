// Assistant chat through the user's own Claude Code, signed in with their Claude plan. No API key is used.
// For personal use on your own computer and account.
const { app, ipcMain } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs'), path = require('path');
const agent = require('./agent.js');
const ai = require('./ai.js');

const win = process.platform === 'win32';
let running = null;
const sessions = { claude: null, codex: null, gemini: [] };

function run(cmd, args, input) {
  const env = { ...process.env };
  // Without these, Claude Code uses the plan login instead of billing an API key
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
  delete env.OPENAI_API_KEY; delete env.CODEX_API_KEY;
  const options = { env, cwd: app.getPath('userData') };
  // Windows needs a shell to find claude.cmd. The user's text goes through stdin, never the command line.
  const child = win ? spawn([cmd, ...args.map(a => `"${a}"`)].join(' '), { ...options, shell: true }) : spawn(cmd, args, options);
  child.stdin.on('error', () => {});
  child.stdin.end(input ?? '');
  const done = new Promise((ok, fail) => {
    let out = '', err = '';
    const timer = setTimeout(() => stop(child), 600000);
    child.stdout.on('data', d => out += d);
    child.stderr.on('data', d => err += d);
    child.on('error', () => fail(new Error(`${cmd} is not installed.`)));
    child.on('close', () => { clearTimeout(timer); ok({ out, err }); });
  });
  return { child, done };
}
const stop = child => win ? execFile('taskkill', ['/pid', String(child.pid), '/T', '/F']) : child.kill();

const INTRO = 'You are the assistant inside the Mark Room video editor. Use the markroom tools to read and change the project, and never claim a change you did not make with a tool. Keep replies short.';

const CLAUDE = [['claude-fable-5-2', 'Fable 5.2'], ['claude-opus-5-6', 'Opus 5.6'], ['claude-sonnet-5-6', 'Sonnet 5.6'], ['claude-haiku-5-5', 'Haiku 5.5'],
  ...['fable-5', 'opus-5-5', 'opus-5', 'sonnet-5-5', 'sonnet-5', 'opus-4-8', 'opus-4-7', 'opus-4-6', 'sonnet-4-6'].map(id => [`claude-${id}`, id.replace(/^(\w)(\w+)-/, (_, a, b) => `${a.toUpperCase()}${b} `).replace('-', '.')])];

async function geminiApi(route, body) {
  const key = ai.key('gemini');
  if (!key) throw new Error('Add your Gemini API key first.');
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${route}`, { method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: body && JSON.stringify(body),
    signal: AbortSignal.any([running?.abort.signal, AbortSignal.timeout(600000)].filter(Boolean)) });
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

// Connection status and the models each provider offers
const info = {
  claude: async () => {
    const s = JSON.parse((await run('claude', ['auth', 'status']).done).out);
    return { connected: s.loggedIn && s.authMethod === 'claude.ai', models: CLAUDE };
  },
  codex: async () => {
    const status = await run('codex', ['login', 'status']).done;
    const list = JSON.parse((await run('codex', ['debug', 'models']).done).out).models;
    return { connected: /Logged in using ChatGPT/i.test(status.out + status.err), models: list.filter(m => m.visibility === 'list').map(m => [m.slug, m.display_name]) };
  },
  gemini: async () => {
    if (!ai.key('gemini')) return { connected: false, models: [] };
    const { models } = await geminiApi('models?pageSize=200');
    return { connected: true, models: models.filter(m => m.name.startsWith('models/gemini') && m.supportedGenerationMethods.includes('generateContent'))
      .map(m => [m.name.slice(7), m.displayName]) };
  }
};

const send = {
  async claude(text, model, effort) {
    const config = path.join(app.getPath('userData'), 'markroom-mcp.json');
    fs.writeFileSync(config, JSON.stringify({ mcpServers: { markroom: { command: 'node', args: [path.join(__dirname, 'mcp.js')] } } }));
    // Only Mark Room's tools are available: no shell, file or web access
    const args = ['-p', '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--mcp-config', config, '--allowedTools', 'mcp__markroom', '--system-prompt', INTRO];
    if (effort && !/haiku/.test(model)) args.push('--effort', effort);
    if (model) args.push('--model', model);
    if (sessions.claude) args.push('--resume', sessions.claude);
    Object.assign(running, run('claude', args, text));
    const { out, err } = await running.done;
    let reply;
    try { reply = JSON.parse(out); } catch { throw new Error(err.trim().slice(0, 300) || 'Claude Code gave no reply.'); }
    if (reply.is_error) throw new Error(reply.result || 'Claude could not answer.');
    if (/^[\w-]+$/.test(reply.session_id)) sessions.claude = reply.session_id;
    return reply.result;
  },
  async codex(text, model, effort) {
    const bridge = path.join(__dirname, 'mcp.js');
    const args = ['exec', ...(sessions.codex ? ['resume'] : []), '--json', '--skip-git-repo-check',
      // No shell, read-only sandbox; only Mark Room's tools are approved
      '-c', "sandbox_mode='read-only'", '-c', 'features.shell_tool=false', '-c', 'features.unified_exec=false',
      '-c', "mcp_servers.markroom.command='node'", '-c', `mcp_servers.markroom.args=['${bridge}']`,
      '-c', "mcp_servers.markroom.default_tools_approval_mode='approve'"];
    if (effort) args.push('-c', `model_reasoning_effort='${effort}'`);
    if (model) args.push('-m', model);
    if (sessions.codex) args.push(sessions.codex);
    args.push('-');
    Object.assign(running, run('codex', args, sessions.codex ? text : `${INTRO}\n\n${text}`));
    const { out, err } = await running.done;
    const events = out.split('\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
    const failed = events.find(e => e.type === 'turn.failed');
    const replies = events.filter(e => e.type === 'item.completed' && e.item.type === 'agent_message').map(e => e.item.text);
    if (failed || !replies.length) throw new Error(failed?.error?.message ?? events.find(e => e.type === 'error')?.message ?? (err.trim().slice(-300) || 'Codex gave no reply.'));
    const id = events.find(e => e.type === 'thread.started')?.thread_id;
    if (/^[\w-]+$/.test(id ?? '')) sessions.codex = id;
    return replies.join('\n');
  },
  async gemini(text, model) {
    if (!/^[\w.-]+$/.test(model)) throw new Error('Choose a Gemini model.');
    const contents = [...sessions.gemini, { role: 'user', parts: [{ text }] }];
    const tools = [{ functionDeclarations: agent.tools.map(t => ({ name: t.name, description: t.description, parametersJsonSchema: t.inputSchema })) }];
    for (let step = 0; step < 12; step++) {
      if (running.cancelled) throw new Error('Stopped.');
      const content = (await geminiApi(`models/${model}:generateContent`, { systemInstruction: { parts: [{ text: INTRO }] }, contents, tools })).candidates?.[0]?.content;
      if (!content?.parts) throw new Error('Gemini gave no reply.');
      contents.push(content);
      const calls = content.parts.filter(p => p.functionCall).map(p => p.functionCall);
      if (!calls.length) {
        sessions.gemini = contents;
        return content.parts.map(p => p.text ?? '').join('');
      }
      const parts = [], images = [];
      for (const call of calls) {
        let response;
        try {
          if (!agent.tools.some(t => t.name === call.name)) throw new Error('Unknown tool');
          const result = await agent.runInApp(call.name, call.args ?? {});
          if (result?.viewPath) images.push({ inlineData: { mimeType: 'image/jpeg', data: await agent.look(result.viewPath, result.at) } });
          response = { result: result?.viewPath ? 'The picture is attached.' : result };
        } catch (e) { response = { error: e.message }; }
        parts.push({ functionResponse: { id: call.id, name: call.name, response } });
      }
      contents.push({ role: 'user', parts: [...parts, ...images] });
    }
    throw new Error('Gemini took too many steps. Try a smaller request.');
  }
};

const known = provider => { if (!Object.hasOwn(send, provider)) throw new Error('Unknown provider'); return provider; };
ipcMain.handle('chat:info', async (_, provider) => {
  try { return await info[known(provider)](); } catch (e) { return { connected: false, models: [], error: e.message }; }
});
ipcMain.handle('chat:send', async (_, { provider, text, model, effort }) => {
  if (effort && !['low', 'medium', 'high'].includes(effort)) throw new Error('Unknown effort.');
  if (running) throw new Error('The assistant is still working.');
  if (model && !/^[\w.-]+$/.test(model)) throw new Error('Unknown model.');
  await agent.start();
  running = { abort: new AbortController() };
  try { return await send[known(provider)](String(text), model, effort); }
  catch (e) { throw running.cancelled ? new Error('Stopped.') : e; }
  finally { running = null; }
});
// Opens the official sign-in, which runs in the browser
ipcMain.handle('chat:connect', (_, provider) => agent.signIn(known(provider)));
ipcMain.handle('chat:stop', () => { if (running) { running.cancelled = true; running.abort.abort(); if (running.child) stop(running.child); } });
ipcMain.handle('chat:new', () => { sessions.claude = sessions.codex = null; sessions.gemini = []; });
