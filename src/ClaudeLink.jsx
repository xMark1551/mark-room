import { useEffect, useState } from 'react';

export default function ClaudeLink() {
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const read = () => window.api.agent('status').then(setS);
    read();
    const timer = setInterval(read, 2000);
    return () => clearInterval(timer);
  }, []);
  if (!s) return null;
  const code = `claude mcp add --scope user markroom -- node "${s.script}"`;
  const desktop = JSON.stringify({ mcpServers: { markroom: { command: 'node', args: [s.script] } } });
  return (
    <div className="stage">
      <b>Claude subscription (your own Claude app)</b>
      <small role="status">{!s.on ? 'Not connected' : !s.client ? 'Waiting for Claude…' : `Last heard from ${s.client} at ${new Date(s.lastSeen).toLocaleTimeString()} · ${s.count} actions`}</small>
      <button className="primary" onClick={async () => {
        try { setS(await window.api.agent('open')); setError(''); } catch (e) { setError(e.message); }
      }}>Open Claude Code</button>
      <small>A Claude Code window opens. Sign in there (type /login if it does not ask).</small>
      {error && <small role="alert">{error}</small>}
      <button onClick={async () => setS(await window.api.agent('toggle', !s.on))}>{s.on ? 'Disconnect' : 'Allow Claude to connect'}</button>
      {s.on && <>
        <small>Claude Code: run this once, then sign in with /login.</small>
        <textarea readOnly rows="3" aria-label="Claude Code command" value={code} />
        <small>Or Claude Desktop: add this to claude_desktop_config.json, then restart it.</small>
        <textarea readOnly rows="3" aria-label="Claude Desktop config" value={desktop} />
        <small>Chat in Claude. The edits appear here. Your plan’s usage limits apply, and Claude shows any limit or sign-in errors.</small>
      </>}
    </div>
  );
}
