import { useEffect, useState } from 'react';

const load = () => { try { return JSON.parse(localStorage.getItem('cutroom-chat')) || []; } catch { return []; } };

export default function Assistant() {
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
    try { say('Claude', await window.api.claude('send', message)); }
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
      <div className="row">
        <button onClick={() => { window.api.claude('new'); setChat([]); }} disabled={busy}>New chat</button>
        {busy ? <button onClick={() => window.api.claude('stop')}>Stop</button> : <button className="primary" disabled={state !== 'Connected'} onClick={send}>Send</button>}
      </div>
    </div>
  );
}
