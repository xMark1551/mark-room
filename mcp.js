// Bridge that Claude Code or Claude Desktop starts: passes MCP messages to the running Mark Room app.
const fs = require('fs'), path = require('path'), os = require('os');
require('readline').createInterface({ input: process.stdin }).on('line', async line => {
  let message;
  try { message = JSON.parse(line); } catch { return; }
  if (message.id === undefined) return; // notifications need no reply
  try {
    const { port, token } = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.markroom-agent.json'), 'utf8'));
    const r = await fetch(`http://127.0.0.1:${port}`, { method: 'POST', body: line, headers: { authorization: `Bearer ${token}` } });
    process.stdout.write(await r.text() + '\n');
  } catch {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: message.id, error: { code: -32000, message: 'Open Mark Room and turn on the Claude connection first.' } }) + '\n');
  }
});
