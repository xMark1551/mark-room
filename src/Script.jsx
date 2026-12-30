import { useEffect, useState } from 'react';

const load = () => { try { return JSON.parse(localStorage.getItem('cutroom-script')) || {}; } catch { return {}; } };
const FIELDS = ['narration', 'dialogue', 'visual', 'camera', 'animation', 'music', 'sfx', 'prompt'];
const OPTIONS = { type: ['Short-form (TikTok/Reels/Shorts)', 'YouTube', 'Educational', 'Documentary', 'Animated story'] };

export default function Script({ onSubtitles }) {
  const [saved] = useState(load);
  const [form, setForm] = useState(saved.form ?? { idea: '', type: OPTIONS.type[0], seconds: 60, language: 'English', tone: 'friendly', audience: 'general', genre: '', style: '2D animation' });
  const [script, setScript] = useState(saved.script ?? null);
  const [ai, setAi] = useState(null);
  const [key, setKey] = useState('');
  const [change, setChange] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { window.api.aiSettings().then(setAi); }, []);
  useEffect(() => { try { localStorage.setItem('cutroom-script', JSON.stringify({ form, script })); } catch {} }, [form, script]);

  async function saveAi() {
    try {
      setAi(await window.api.aiSave({ provider: ai.provider, model: ai.models[ai.provider], key }));
      setKey(''); setStatus('AI settings saved');
    } catch (e) { setStatus(e.message); }
  }
  async function generate(instruction) {
    if (!form.idea.trim()) return setStatus('Type your video idea first.');
    setBusy(true); setStatus('Writing… this can take a while.');
    try {
      setScript(await window.api.aiScript(instruction ? { ...form, instruction, currentScript: script } : form));
      setStatus('Done');
    } catch (e) { setStatus(e.message); }
    setBusy(false);
  }
  const scene = (i, patch) => setScript({ ...script, scenes: script.scenes.map((s, j) => j === i ? { ...s, ...patch } : s) });

  return (
    <div className="script">
      <aside>
        {ai && <>
          <h3>AI settings</h3>
          <select aria-label="Provider" value={ai.provider} onChange={e => setAi({ ...ai, provider: e.target.value })}>
            <option value="gemini">Gemini</option><option value="openai">OpenAI</option><option value="ollama">Ollama (local)</option>
          </select>
          <input aria-label="Model" placeholder="Model name" value={ai.models[ai.provider]}
            onChange={e => setAi({ ...ai, models: { ...ai.models, [ai.provider]: e.target.value } })} />
          {ai.provider !== 'ollama' && <input type="password" aria-label="API key" value={key} onChange={e => setKey(e.target.value)}
            placeholder={ai.hasKey[ai.provider] ? 'Key saved' : 'API key'} />}
          <button onClick={saveAi}>Save settings</button>
        </>}
        <h3>Video idea</h3>
        <textarea rows="4" value={form.idea} onChange={e => setForm({ ...form, idea: e.target.value })} placeholder="A robot learns to plant rice" />
        <select aria-label="Type" value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
          {OPTIONS.type.map(o => <option key={o}>{o}</option>)}
        </select>
        {['seconds', 'language', 'tone', 'audience', 'genre', 'style'].map(k => (
          <label key={k}>{k}<input value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} /></label>
        ))}
        <button className="primary" disabled={busy} onClick={() => generate()}>Generate script</button>
      </aside>
      <section>
        <p role="status">{status}</p>
        {script && <>
          <div className="tools">
            <input value={change} onChange={e => setChange(e.target.value)} placeholder="Ask for changes: shorten, expand, translate…" aria-label="Changes" />
            <button disabled={busy || !change.trim()} onClick={() => generate(change)}>Rewrite</button>
            <button onClick={() => onSubtitles(script.scenes)}>Add as subtitles</button>
          </div>
          <h2>{script.title}</h2>
          {script.characters?.map(c => <p key={c.name}><b>{c.name}:</b> {c.description}</p>)}
          {script.scenes.map((s, i) => (
            <article key={i}>
              <h3>Scene {i + 1} <input type="number" min="1" aria-label="Seconds" value={s.duration} onChange={e => scene(i, { duration: +e.target.value })} /> s</h3>
              {FIELDS.map(f => <label key={f}>{f}<textarea rows="2" value={s[f] ?? ''} onChange={e => scene(i, { [f]: e.target.value })} /></label>)}
            </article>
          ))}
        </>}
      </section>
    </div>
  );
}
