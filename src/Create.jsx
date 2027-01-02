import { useEffect, useState } from 'react';
import { planPrompt, drawPrompt } from './prompts.js';
import { Sparkles, Plus } from 'lucide-react';

export const RATIOS = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350], '3:4': [1080, 1440], '21:9': [2520, 1080] };
const NAMES = { claude: 'Claude', gemini: 'Gemini', codex: 'Codex' };
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };

export default function Create({ visible, ratio, setRatio, script, setScript, openEditor, onImport, onGenerate, onStart, onFail, onTitle }) {
  const [files, setFiles] = useState([]); // uploaded for this prompt
  const [prompt, setPrompt] = useState(() => read('cutroom-prompt', ''));
  const [history, setHistory] = useState(() => read('cutroom-history', []));
  const [models, setModels] = useState([]);
  const [choice, setChoice] = useState('');
  const [skills, setSkills] = useState([]);
  const [style, setStyle] = useState(() => read('cutroom-style', ''));
  useEffect(() => { localStorage.setItem('cutroom-style', JSON.stringify(style)); }, [style]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState({});

  useEffect(() => { localStorage.setItem('cutroom-prompt', JSON.stringify(prompt)); }, [prompt]);
  useEffect(() => { localStorage.setItem('cutroom-history', JSON.stringify(history)); }, [history]);
  // Only models from connected providers are offered
  useEffect(() => {
    if (!visible) return;
    Promise.all(Object.keys(NAMES).map(async p => {
      const i = await window.api.chat('info', p);
      return i.connected ? i.models.map(([id, name]) => [`${p}|${id}`, `${NAMES[p]} · ${name}`]) : [];
    })).then(all => setModels(all.flat()));
    window.api.skills().then(setSkills);
  }, [visible]);
  const model = models.find(m => m[0] === choice)?.[0] ?? models.find(m => m[0].includes('sonnet-5-6'))?.[0] ?? models[0]?.[0] ?? '';
  const look = skills.find(s => s.id === style);

  // Pictures, video and audio go to the media library. Text files are read into the prompt.
  async function upload(list) {
    const all = [...list], isText = f => /\.(txt|md|json|csv|srt)$/i.test(f.name), isZip = f => /\.zip$/i.test(f.name);
    try {
      setStatus('Reading files…');
      const media = await window.api.dropped(all.filter(f => !isText(f) && !isZip(f)));
      const docs = await Promise.all(all.filter(f => isText(f) && f.size <= 50000).map(async f => ({ name: f.name, text: await f.text() })));
      let skipped = all.filter(f => !isZip(f)).length - media.length - docs.length;
      // A ZIP is listed as one item; its files still go to the AI
      const zips = [], unpacked = [];
      for (const zip of all.filter(isZip)) {
        const found = await window.api.unzip(zip);
        unpacked.push(...found.media.map(f => ({ ...f, folder: zip.name }))); skipped += found.skipped;
        zips.push({ name: zip.name, items: [...found.media.map(f => ({ name: f.name, audio: f.audio })), ...found.docs] });
      }
      if (media.length + unpacked.length) await onImport([...media, ...unpacked]);
      const added = [...media.map(f => ({ name: f.name, audio: f.audio })), ...docs, ...zips];
      setFiles(old => [...old.filter(o => !added.some(a => a.name === o.name)), ...added]);
      setStatus(`Added ${added.map(a => a.name).join(', ') || 'nothing'}.${skipped ? ` ${skipped} skipped: unsupported type or too large.` : ''}`);
    } catch (e) { setStatus(e.message); }
  }

  const clean = e => e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  const saved = () => read('cutroom-script', {}).script;
  const ask = async (text, effort) => {
    const [provider, id] = model.split('|');
    await window.api.chat('new'); // a fresh chat each time, so old messages are not paid for again
    return window.api.chat('send', { provider, text, model: id, effort });
  };

  // Step 1: a cheap text plan to check and edit before anything is drawn
  async function create() {
    if (busy) return;
    if (!prompt.trim()) return setStatus('Describe your video first.');
    if (!model) return setStatus('Connect an AI in the Editor’s Assistant tab first.');
    setBusy(true); setStatus('Writing the plan…');
    let result = 'Planned', previous = null;
    try {
      const uploads = files.flatMap(f => f.items ?? [f]);
      // The old work goes to Projects, and the editor starts clean
      previous = await onStart(uploads.map(f => f.name));
      await new Promise(ok => setTimeout(ok, 100));
      const reply = await ask(planPrompt(prompt, ratio, look, uploads), 'low');
      const plan = saved();
      if (!plan) throw new Error(`No plan was saved. The AI replied: ${reply}`);
      onTitle(plan.title || 'Untitled video');
      setStatus('Check the plan below and edit anything you like. Then click Make video.');
    } catch (e) {
      result = 'Failed'; setStatus(clean(e));
      if (previous) { await onFail(previous); setStatus(`${clean(e)} Your previous project is open again.`); }
    }
    setHistory(h => [{ prompt, ratio, model, style: look?.name, date: new Date().toISOString(), result }, ...h].slice(0, 30));
    setBusy(false);
  }

  // Step 2: draw only the scenes that have no drawing yet, then render on this computer
  async function make() {
    if (busy) return;
    const todo = script.scenes.flatMap((s, i) => s.code || s.image || s.svg ? [] : [i]);
    if (todo.length && !model) return setStatus('Connect an AI first.');
    setBusy(true);
    try {
      if (todo.length) {
        setStatus(`Drawing ${todo.length} scene${todo.length > 1 ? 's' : ''}… this can take a few minutes.`);
        const sound = !read('cutroom', {}).audio?.some(a => a.generated);
        await ask(drawPrompt(script, todo, ratio, look, '', sound), 'medium');
        const missing = saved().scenes.flatMap((s, i) => s.code || s.image || s.svg ? [] : [i + 1]);
        if (missing.length) throw new Error(`Not drawn yet: scene ${missing.join(', ')}. Click Make video again to draw only those.`);
      }
      await onGenerate(saved(), setStatus);
      setStatus('Video ready in Media.');
      openEditor();
    } catch (e) { setStatus(clean(e)); }
    setBusy(false);
  }

  // Fix one scene without touching, or paying for, the others
  async function redo(i) {
    const note = (notes[i] ?? '').trim();
    if (busy || !note) return setStatus('Type what to change in that scene first.');
    if (!model) return setStatus('Connect an AI first.');
    setBusy(true); setStatus(`Redrawing scene ${i + 1} only…`);
    try {
      const before = script.scenes[i].code;
      await ask(drawPrompt(script, [i], ratio, look, note, false), 'medium');
      if (saved().scenes[i].code === before) throw new Error(`Scene ${i + 1} did not change. Try describing it differently.`);
      await onGenerate(saved(), setStatus, i);
      setNotes({ ...notes, [i]: '' }); setStatus(`Scene ${i + 1} is updated on the timeline.`);
    } catch (e) { setStatus(clean(e)); }
    setBusy(false);
  }
  // Changing what a scene shows means it must be drawn again; changing its words does not
  const edit = (i, patch) => setScript({ ...script, scenes: script.scenes.map((s, j) => j !== i ? s : { ...s, ...patch, ...('visual' in patch && { code: undefined }) }) });

  return (
    <div className="create" hidden={!visible} onDragOver={e => e.preventDefault()}
      onDrop={e => { e.preventDefault(); e.stopPropagation(); upload(e.dataTransfer.files); }}>
      <h1>What video do you want to make?</h1>
      <p className="lead">Describe your idea, pick a style, and get an editable video.</p>
      <div className="composer">
        <textarea rows="5" aria-label="Video prompt" placeholder="A 2-minute funny cartoon about a lazy superhero who accidentally saves a city" value={prompt} onChange={e => setPrompt(e.target.value)} />
        {files.length > 0 && <div className="uploads">
          {files.map(f => <button key={f.name} title="Remove from this prompt" onClick={() => setFiles(files.filter(x => x !== f))}>{f.name} ✕</button>)}
        </div>}
        <div className="options">
          <label className="plus" title="Upload files, or drop them here"><Plus size={20} />
            <input type="file" multiple hidden aria-label="Upload files" accept=".mp4,.mov,.mkv,.webm,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a,.aac,.ogg,.txt,.md,.json,.csv,.srt,.zip"
              onChange={e => { upload(e.target.files); e.target.value = ''; }} /></label>
          <select aria-label="AI model" title="AI model" value={model} onChange={e => setChoice(e.target.value)}>
            {!models.length && <option value="">No AI connected</option>}
            {models.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
          <select aria-label="Aspect ratio" title="Aspect ratio" value={ratio} onChange={e => setRatio(e.target.value)}>{Object.keys(RATIOS).map(r => <option key={r}>{r}</option>)}</select>
          <select aria-label="Animation style" title="Animation style" value={style} onChange={e => setStyle(e.target.value)}>
            <option value="">Flat cartoon</option>{skills.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          {busy ? <button className="create-button" onClick={() => window.api.chat('stop')}>Stop</button>
            : <button className="primary create-button" onClick={create}><Sparkles size={18} /> Create</button>}
        </div>
      </div>
      {look && <small className="about">{look.description}</small>}
      {!prompt && <div className="ideas">{['A lazy superhero accidentally saves the city', 'Why the sky is blue, explained for kids', 'A robot learns to plant rice'].map(idea =>
        <button key={idea} onClick={() => setPrompt(idea)}>{idea}</button>)}</div>}
      {status && <p className="status" role="status">{busy && <i className="spin" />}{status}</p>}
      {script && <>
        <div className="row"><h2>{script.title}</h2>
          <button className="primary" disabled={busy} onClick={make}>{script.scenes.some(s => !s.code && !s.image && !s.svg) ? 'Make video' : 'Render again (no AI)'}</button>
          <button onClick={openEditor}>Open in Editor</button></div>
        <div className="board">{script.scenes.map((s, i) => (
          <article key={i} className="stage">
            <b>Scene {i + 1} · {s.duration}s {s.code ? '· drawn' : ''}</b>
            <label>What we see<textarea rows="3" disabled={busy} value={s.visual ?? ''} onChange={e => edit(i, { visual: e.target.value })} /></label>
            <label>Caption<textarea rows="2" disabled={busy} value={s.narration ?? ''} onChange={e => edit(i, { narration: e.target.value })} /></label>
            {s.code ? <div className="row"><input aria-label={`Change scene ${i + 1}`} placeholder="Change this scene…" value={notes[i] ?? ''} onChange={e => setNotes({ ...notes, [i]: e.target.value })} />
              <button disabled={busy} onClick={() => redo(i)}>Redo</button></div>
              : <button disabled={busy || script.scenes.length < 2} onClick={() => setScript({ ...script, scenes: script.scenes.toSpliced(i, 1) })}>Remove scene</button>}
          </article>
        ))}</div>
      </>}
      {history.length > 0 && <><h3>Recent prompts</h3>
        {history.map(h => <button key={h.date} className="past" onClick={() => { setPrompt(h.prompt); setRatio(h.ratio); }}>{h.ratio} · {h.result} · {h.prompt}</button>)}</>}
    </div>
  );
}
