import { useEffect, useRef, useState } from 'react';

export default function Studio({ script, setScript, onVideo }) {
  const [config, setConfig] = useState(null);
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [settings, setSettings] = useState({ width: 832, height: 480, fps: 16, seed: 1, negative: 'blurry, distorted, watermark' });
  const [jobs, setJobs] = useState({});
  const queue = useRef([]), running = useRef(null);
  const patch = (id, data) => setJobs(j => ({ ...j, [id]: { ...j[id], ...data } }));

  useEffect(() => {
    window.api.comfy('config').then(c => { setConfig(c); setUrl(c.url); });
    return window.api.onProgress(progress => running.current && patch(running.current, { progress }));
  }, []);

  const call = async (action, arg, ok) => {
    try { const r = await window.api.comfy(action, arg); setNote(ok?.(r) ?? ''); return r; } catch (e) { setNote(e.message); }
  };
  async function work() {
    if (running.current) return;
    for (let next; (next = queue.current.shift());) {
      running.current = next.id;
      patch(next.id, { status: 'Running', progress: 0, error: '' });
      try {
        const file = await window.api.comfy('generate', next.request);
        await onVideo(file, next.id);
        patch(next.id, { status: 'Completed', url: file.url });
      } catch (e) { patch(next.id, { status: 'Failed', error: e.message }); }
      running.current = null;
    }
  }
  function add(indexes) {
    const scenes = script.scenes.map(s => ({ ...s, id: s.id ?? crypto.randomUUID() }));
    setScript({ ...script, scenes });
    for (const i of indexes) {
      const s = scenes[i];
      if (running.current === s.id || queue.current.some(q => q.id === s.id)) continue;
      // Frame counts of 8n+1 suit both Wan and LTX
      const frames = Math.round((Number(s.duration) || 5) * settings.fps / 8) * 8 + 1;
      queue.current.push({ id: s.id, request: { ...settings, frames, image: s.image,
        negative: s.negative ?? settings.negative, prompt: [s.prompt || s.visual, s.camera].filter(Boolean).join('. ') } });
      patch(s.id, { status: 'Pending', error: '' });
    }
    work();
  }
  async function cancel(id) {
    if (running.current === id) return call('cancel');
    queue.current = queue.current.filter(q => q.id !== id);
    patch(id, { status: 'Cancelled' });
  }
  const edit = (i, data) => setScript({ ...script, scenes: script.scenes.map((s, j) => j === i ? { ...s, ...data } : s) });

  return (
    <div className="script">
      <input aria-label="ComfyUI address" value={url} onChange={e => setUrl(e.target.value)} />
      <button onClick={() => call('url', url, device => `Connected: ${device}`)}>Test connection</button>
      {['text', 'image'].map(k => (
        <button key={k} onClick={async () => { const c = await call('workflow', k); if (c) setConfig(c); }}>
          {config?.workflows[k] ? '✓ ' : ''}Load {k}-to-video workflow
        </button>
      ))}
      {['width', 'height', 'fps', 'seed'].map(k => (
        <label key={k}>{k}<input type="number" value={settings[k]} onChange={e => setSettings({ ...settings, [k]: +e.target.value })} /></label>
      ))}
      <button onClick={() => call('free', null, () => 'Models unloaded')}>Free GPU memory</button>
      <small role="status">{note}</small>
      {!script ? <p>Write a script with the AI assistant first.</p> : <>
        <button className="primary" onClick={() => add(script.scenes.map((_, i) => i))}>Generate all scenes</button>
        {script.scenes.map((s, i) => {
          const job = jobs[s.id] ?? {};
          return (
            <article key={s.id ?? i}>
              <h3>Scene {i + 1}: {job.status ?? 'Not generated'} {job.status === 'Running' && `${job.progress}%`}</h3>
              <label>Visual prompt<textarea rows="3" value={s.prompt ?? ''} onChange={e => edit(i, { prompt: e.target.value })} /></label>
              <label>Negative prompt<textarea rows="2" value={s.negative ?? settings.negative} onChange={e => edit(i, { negative: e.target.value })} /></label>
              <button onClick={async () => { const [f] = await window.api.open('media'); if (f?.image) edit(i, { image: f.path }); }}>Choose reference image</button>
              {s.image && <button onClick={() => edit(i, { image: null })}>Remove {s.image.split(/[\\/]/).pop()}</button>}
              {job.url && <video src={job.url} controls />}
              {job.error && <small>{job.error}</small>}
              {['Pending', 'Running'].includes(job.status)
                ? <button onClick={() => cancel(s.id)}>Cancel</button>
                : <button onClick={() => add([i])}>{job.status ? 'Generate again' : 'Generate'}</button>}
            </article>
          );
        })}
      </>}
    </div>
  );
}
