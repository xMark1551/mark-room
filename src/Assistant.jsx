import { useEffect, useState } from 'react';

const load = () => { try { return JSON.parse(localStorage.getItem('cutroom-chat')) || []; } catch { return []; } };

const MODELS = [
  ['claude-fable-5-2', 'Fable 5.2', 'Hardest, longest tasks'],
  ['claude-opus-5-6', 'Opus 5.6', 'Complex work'],
  ['claude-sonnet-5-6', 'Sonnet 5.6', 'Everyday use'],
  ['claude-haiku-5-5', 'Haiku 5.5', 'Fastest'],
  ...[['fable-5', 'Fable 5'], ['opus-5-5', 'Opus 5.5'], ['opus-5', 'Opus 5'], ['sonnet-5-5', 'Sonnet 5.5'], ['sonnet-5', 'Sonnet 5'],
    ['opus-4-8', 'Opus 4.8'], ['opus-4-7', 'Opus 4.7'], ['opus-4-6', 'Opus 4.6'], ['sonnet-4-6', 'Sonnet 4.6']].map(([id, name]) => [`claude-${id}`, name, 'Older model'])
];
const nameOf = id => MODELS.find(m => m[0] === id)?.[1] ?? id;

export default function Assistant() {
  const [model, setModel] = useState(() => localStorage.getItem('cutroom-model') || 'claude-sonnet-5-6');
  useEffect(() => { localStorage.setItem('cutroom-model', model); }, [model]);
  const [chat, setChat] = useState(load);
  const [text, setText] = useState('');
  const [state, setState] = useState('Checking…');
  const [busy, setBusy] = useState(false);

  const check = () => window.api.claude('status').then(setState);
  // Recheck when the window regains focus, such as after signing in
  useEffect(() => { check(); window.addEventListener('focus', check); return () => window.removeEventListener('focus', check); }, []);
  useEffect(() => { try { localStorage.setItem('cutroom-chat', JSON.stringify(chat.slice(-50))); } catch {} }, [chat]);
  const say = (who, message) => setChat(c => [...c, { who, message }]);

  async function send() {
    const message = text.trim();
    if (!message || busy) return;
    setText(''); say('You', message); setBusy(true);
    try {
      const reply = await window.api.claude('send', { text: message, model });
      // Label each reply with the model that actually answered
      say(`Claude · ${nameOf(reply.model ?? model)}`, reply.text);
    }
    catch (e) { say('Error', e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); setText(message); check(); }
    setBusy(false);
  }
  async function connect() {
    try { await window.api.agent('open'); } catch (e) { say('Error', e.message); }
  }

  return (
    <div className="assistant">
      <small role="status">Claude: {state}</small>
      {state !== 'Connected' && <div className="row"><button className="primary" onClick={connect}>Connect Claude account</button><button onClick={check}>Check again</button></div>}
      <div className="chat">{chat.map((m, i) => <p key={i} style={{ whiteSpace: 'pre-wrap' }}><b>{m.who}</b><br />{m.message}</p>)}{busy && <p role="status">Claude is working…</p>}</div>
      <textarea rows="3" aria-label="Message" placeholder="Ask Claude to write a script or edit the timeline" value={text} onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
      <details className="picker" onMouseLeave={e => { e.currentTarget.open = false; }}>
        <summary aria-label="Change model">{nameOf(model)} ▾</summary>
        <div>{MODELS.map(([id, name, note]) => (
          <button key={id} disabled={busy} className={id === model ? 'on' : ''}
            onClick={e => { setModel(id); e.currentTarget.closest('details').open = false; }}>
            <b>{name}</b><small>{note}</small>{id === model && ' ✓'}</button>
        ))}</div>
      </details>
      <div className="row">
        <button onClick={() => { window.api.claude('new'); setChat([]); }} disabled={busy}>New chat</button>
        {busy ? <button onClick={() => window.api.claude('stop')}>Stop</button> : <button className="primary" disabled={state !== 'Connected'} onClick={send}>Send</button>}
      </div>
    </div>
  );
}
