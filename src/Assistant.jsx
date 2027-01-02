import { useEffect, useState } from 'react';

const load = () => { try { return JSON.parse(localStorage.getItem('cutroom-chat')) || []; } catch { return []; } };
const TYPES = ['TikTok / Reels', 'YouTube', 'Educational', 'Documentary', 'Animated story', 'Cinematic', 'Explainer', 'Commercial'];

export default function Assistant({ script, setScript }) {
  const [chat, setChat] = useState(load);
  const [ai, setAi] = useState(null);
  const [key, setKey] = useState('');
  const [note, setNote] = useState('');
  const [text, setText] = useState('');
  const [form, setForm] = useState({ type: TYPES[0], seconds: 60, language: 'English' });
  const [proposal, setProposal] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { window.api.aiSettings().then(setAi); }, []);
  useEffect(() => { try { localStorage.setItem('cutroom-chat', JSON.stringify(chat.slice(-50))); } catch {} }, [chat]);
  const say = (who, message) => setChat(c => [...c, { who, message }]);

  async function saveAi() {
    try {
      setAi(await window.api.aiSave({ provider: ai.provider, model: ai.models[ai.provider], key }));
      setKey(''); setNote('Settings saved');
    } catch (e) { setNote(e.message); }
  }
  async function send(fresh) {
    const message = text.trim();
    if (!message) return;
    setText(''); say('You', message); setBusy(true);
    try {
      const current = !fresh && script;
      const next = await window.api.aiScript(current ? { ...form, instruction: message, currentScript: script } : { ...form, idea: message });
      setProposal(next);
      say('AI', `“${next.title}”, ${next.scenes.length} scenes. ` + next.scenes.map((s, i) => `${i + 1}. ${s.narration || s.visual}`).join(' '));
    } catch (e) { say('Error', e.message); setText(message); }
    setBusy(false);
  }

  return (
    <div className="assistant">
      {ai && <details>
        <summary>AI: {ai.provider} · {ai.provider !== 'ollama' && !ai.hasKey[ai.provider] ? 'no key' : 'set'}</summary>
        <select aria-label="Provider" value={ai.provider} onChange={e => setAi({ ...ai, provider: e.target.value })}>
          <option value="claude">Claude</option><option value="gemini">Gemini</option><option value="openai">OpenAI</option><option value="ollama">Ollama (local)</option>
        </select>
        <input aria-label="Model" placeholder="Model name" value={ai.models[ai.provider]} onChange={e => setAi({ ...ai, models: { ...ai.models, [ai.provider]: e.target.value } })} />
        {ai.provider !== 'ollama' && <input type="password" aria-label="API key" value={key} onChange={e => setKey(e.target.value)} placeholder={ai.hasKey[ai.provider] ? 'Key saved' : 'API key'} />}
        <button onClick={saveAi}>Save settings</button>
        <small>{note}</small>
      </details>}
      <div className="row">
        <select aria-label="Video type" value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>{TYPES.map(o => <option key={o}>{o}</option>)}</select>
        <input type="number" aria-label="Length in seconds" title="Seconds" value={form.seconds} onChange={e => setForm({ ...form, seconds: +e.target.value })} />
        <input aria-label="Language" value={form.language} onChange={e => setForm({ ...form, language: e.target.value })} />
      </div>
      <div className="chat">{chat.map((m, i) => <p key={i}><b>{m.who}</b><br />{m.message}</p>)}{busy && <p role="status">Writing…</p>}</div>
      {proposal && <button className="primary" onClick={() => { setScript(proposal); setProposal(null); }}>Apply changes to script</button>}
      <textarea rows="3" aria-label="Message" value={text} onChange={e => setText(e.target.value)} placeholder={script ? 'Ask for a change to the script' : 'Describe your video'} />
      <div className="row">
        <button disabled={busy} onClick={() => send(true)}>Generate new script</button>
        <button className="primary" disabled={busy || !script} onClick={() => send(false)}>Rewrite script</button>
      </div>
    </div>
  );
}
