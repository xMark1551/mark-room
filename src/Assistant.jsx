import { useEffect, useState } from 'react';

const load = () => { try { return JSON.parse(localStorage.getItem('cutroom-chat')) || []; } catch { return []; } };

const PROVIDERS = { claude: 'Claude', gemini: 'Gemini', codex: 'Codex' };

export default function Assistant({ onStatus }) {
  const [chat, setChat] = useState(load);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [provider, setProvider] = useState(() => localStorage.getItem('cutroom-provider') || 'claude');
  const [models, setModels] = useState(() => { try { return JSON.parse(localStorage.getItem('cutroom-models')) || {}; } catch { return {}; } });
  const [info, setInfo] = useState(null);
  const [key, setKey] = useState('');

  const check = () => window.api.chat('info', provider).then(i => setInfo({ ...i, provider }));
  // Recheck when the window regains focus, such as after signing in
  useEffect(() => { setInfo(null); check(); window.addEventListener('focus', check); return () => window.removeEventListener('focus', check); }, [provider]);
  useEffect(() => { localStorage.setItem('cutroom-provider', provider); localStorage.setItem('cutroom-models', JSON.stringify(models)); }, [provider, models]);
  const current = info?.provider === provider ? info : null;
  const list = current?.models ?? [];
  const preferred = { claude: 'claude-sonnet-5-6', gemini: 'gemini-flash-latest' }[provider];
  const model = list.find(m => m[0] === models[provider])?.[0] ?? list.find(m => m[0] === preferred)?.[0] ?? list[0]?.[0];
  const nameOf = id => list.find(m => m[0] === id)?.[1] ?? id ?? 'No model';
  // Tell the top bar which AI is selected and whether it is connected
  const active = !!current?.connected;
  const label = `${PROVIDERS[provider]}${active && model ? ` · ${nameOf(model)}` : ''}`;
  useEffect(() => { onStatus({ checking: !current, active, label }); }, [!current, active, label]);
  useEffect(() => { try { localStorage.setItem('cutroom-chat', JSON.stringify(chat.slice(-50))); } catch {} }, [chat]);
  const say = (who, message) => setChat(c => [...c, { who, message }]);

  async function send() {
    const message = text.trim();
    if (!message || busy) return;
    setText(''); say('You', message); setBusy(true);
    const who = `${PROVIDERS[provider]} · ${nameOf(model)}`;
    try { say(who, await window.api.chat('send', { provider, text: message, model })); }
    catch (e) { say('Error', clean(e)); setText(message); check(); }
    setBusy(false);
  }
  const clean = e => e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  async function connect() {
    try {
      if (provider === 'gemini') { await window.api.aiSave({ provider: 'gemini', model: 'gemini-flash-latest', key }); setKey(''); check(); }
      else await window.api.chat('connect', provider);
    } catch (e) { say('Error', clean(e)); }
  }

  return (
    <div className="assistant">
      <div className="row">{Object.entries(PROVIDERS).map(([id, name]) => (
        <button key={id} disabled={busy} className={id === provider ? 'on' : ''} onClick={() => setProvider(id)}>{name}</button>
      ))}</div>
      <small role="status">{!current ? 'Checking…' : current.connected ? 'Connected' : current.error ?? 'Not connected'}</small>
      {current && !current.connected && <>
        {provider === 'gemini' && <input type="password" aria-label="Gemini API key" placeholder="Gemini API key" value={key} onChange={e => setKey(e.target.value)} />}
        <div className="row"><button className="primary" onClick={connect}>{provider === 'gemini' ? 'Save key' : `Connect ${PROVIDERS[provider]}`}</button><button onClick={check}>Check again</button></div>
      </>}
      <div className="chat">{chat.map((m, i) => <p key={i} style={{ whiteSpace: 'pre-wrap' }}><b>{m.who}</b><br />{m.message}</p>)}{busy && <p role="status">{PROVIDERS[provider]} is working…</p>}</div>
      <textarea rows="3" aria-label="Message" placeholder="Ask to write a script or edit the timeline" value={text} onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
      <details className="picker" onMouseLeave={e => { e.currentTarget.open = false; }}>
        <summary aria-label="Change model">{nameOf(model)} ▾</summary>
        <div>{list.map(([id, name]) => (
          <button key={id} disabled={busy} className={id === model ? 'on' : ''}
            onClick={e => { setModels({ ...models, [provider]: id }); e.currentTarget.closest('details').open = false; }}>
            <b>{name}</b>{id === model && ' ✓'}</button>
        ))}</div>
      </details>
      <div className="row">
        <button onClick={() => { window.api.chat('new'); setChat([]); }} disabled={busy}>New chat</button>
        {busy ? <button onClick={() => window.api.chat('stop')}>Stop</button> : <button className="primary" disabled={!current?.connected} onClick={send}>Send</button>}
      </div>
    </div>
  );
}
