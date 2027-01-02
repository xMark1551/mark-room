import { useEffect, useState } from 'react';
import { Sparkles, Upload, Trash2 } from 'lucide-react';

export const RATIOS = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350], '3:4': [1080, 1440], '21:9': [2520, 1080] };
const NAMES = { claude: 'Claude', gemini: 'Gemini', codex: 'Codex' };
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };

export default function Create({ visible, ratio, setRatio, script, openEditor }) {
  const [prompt, setPrompt] = useState(() => read('cutroom-prompt', ''));
  const [history, setHistory] = useState(() => read('cutroom-history', []));
  const [models, setModels] = useState([]);
  const [choice, setChoice] = useState('');
  const [skills, setSkills] = useState([]);
  const [picked, setPicked] = useState(() => read('cutroom-skills', []));
  const [seconds, setSeconds] = useState(60);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { localStorage.setItem('cutroom-prompt', JSON.stringify(prompt)); }, [prompt]);
  useEffect(() => { localStorage.setItem('cutroom-history', JSON.stringify(history)); }, [history]);
  useEffect(() => { localStorage.setItem('cutroom-skills', JSON.stringify(picked)); }, [picked]);
  // Only models from connected providers are offered
  useEffect(() => {
    if (!visible) return;
    Promise.all(Object.keys(NAMES).map(async p => {
      const i = await window.api.chat('info', p);
      return i.connected ? i.models.map(([id, name]) => [`${p}|${id}`, `${NAMES[p]} · ${name}`]) : [];
    })).then(all => setModels(all.flat()));
    window.api.skills('list').then(setSkills);
  }, [visible]);
  const model = models.find(m => m[0] === choice)?.[0] ?? models.find(m => m[0].includes('sonnet-5-6'))?.[0] ?? models[0]?.[0] ?? '';
  const active = skills.filter(s => picked.includes(s.id));
  const skillCall = async (action, id) => { try { setSkills(await window.api.skills(action, id)); } catch (e) { setStatus(e.message); } };

  async function create() {
    if (busy) return;
    if (!prompt.trim()) return setStatus('Describe your video first.');
    if (!model) return setStatus('Connect an AI in the Editor’s Assistant tab first.');
    const [provider, id] = model.split('|');
    setBusy(true); setStatus('Planning the story and storyboard… this can take a few minutes.');
    const entry = { prompt, ratio, model: id, skills: active.map(s => s.name), date: new Date().toISOString() };
    const text = [
      ...active.map(s => `<skill name="${s.name}">\n${s.text}\n</skill>`),
      `Create a video plan. Aspect ratio ${ratio}, about ${seconds} seconds.`,
      'Call set_script with the title, characters and scenes (duration, narration, dialogue, visual, camera, animation, sfx, music, prompt), framed for that aspect ratio. Then call captions_from_script. Finish with a two-sentence summary.',
      `Request: ${prompt}`
    ].join('\n\n');
    let result = 'Done';
    try {
      await window.api.chat('new');
      const before = localStorage.getItem('cutroom-script');
      const reply = await window.api.chat('send', { provider, text, model: id });
      if (localStorage.getItem('cutroom-script') === before) result = 'No script was saved';
      setStatus(result === 'Done' ? reply : `${result}. The AI replied: ${reply}`);
    } catch (e) { result = 'Failed'; setStatus(e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
    setHistory(h => [{ ...entry, result }, ...h].slice(0, 30));
    setBusy(false);
  }

  return (
    <div className="create" hidden={!visible}>
      <h1>What video do you want to make?</h1>
      <textarea rows="5" aria-label="Video prompt" placeholder="A 2-minute funny cartoon about a lazy superhero who accidentally saves a city" value={prompt} onChange={e => setPrompt(e.target.value)} />
      <div className="options">
        <label>AI model<select value={model} onChange={e => setChoice(e.target.value)}>
          {!models.length && <option value="">No AI connected</option>}
          {models.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        <label>Aspect ratio<select value={ratio} onChange={e => setRatio(e.target.value)}>{Object.keys(RATIOS).map(r => <option key={r}>{r}</option>)}</select></label>
        <label>Seconds<input type="number" min="5" max="600" value={seconds} onChange={e => setSeconds(+e.target.value)} /></label>
        <details><summary>Skills ({active.length}) ▾</summary>
          <div>
            {skills.map(s => (
              <div key={s.id} className="skill" title={s.description}>
                <label><input type="checkbox" checked={picked.includes(s.id)} onChange={e => setPicked(e.target.checked ? [...picked, s.id] : picked.filter(x => x !== s.id))} /> {s.name}</label>
                <button aria-label={`Delete ${s.name}`} onClick={() => { if (window.confirm(`Delete the skill ${s.name}?`)) skillCall('remove', s.id); }}><Trash2 size={15} /></button>
              </div>
            ))}
            <button onClick={() => skillCall('import')}><Upload size={15} /> Import skill (.md)</button>
          </div>
        </details>
        {busy ? <button className="create-button" onClick={() => window.api.chat('stop')}>Stop</button>
          : <button className="primary create-button" onClick={create}><Sparkles size={20} /> Create</button>}
      </div>
      <p role="status">{status}</p>
      {script && <>
        <div className="row"><h2>{script.title}</h2><button className="primary" onClick={openEditor}>Open in Editor</button></div>
        <div className="board">{script.scenes.map((s, i) => (
          <article key={i}><div style={{ aspectRatio: ratio.replace(':', '/') }}>{s.visual || s.prompt}</div><b>Scene {i + 1} · {s.duration}s</b><small>{s.narration || s.dialogue}</small></article>
        ))}</div>
      </>}
      {history.length > 0 && <><h3>Recent prompts</h3>
        {history.map(h => <button key={h.date} className="past" onClick={() => { setPrompt(h.prompt); setRatio(h.ratio); }}>{h.ratio} · {h.result} · {h.prompt}</button>)}</>}
    </div>
  );
}
