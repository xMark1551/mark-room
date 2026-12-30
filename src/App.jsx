import { useEffect, useRef, useState } from 'react';
import Preview from './Preview.jsx';
import { drawCaption, duration } from './media.js';

function load() {
  try { return JSON.parse(localStorage.getItem('cutroom')) || {}; } catch { return {}; }
}

export default function App() {
  const [saved] = useState(load);
  const [clips, setClips] = useState(saved.clips ?? []);
  const [captions, setCaptions] = useState(saved.captions ?? []);
  const [music, setMusic] = useState(saved.music ?? null);
  const [sel, setSel] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('Add a video or picture to start.');
  const [busy, setBusy] = useState(false);
  const audio = useRef(new Audio());

  const total = clips.reduce((s, c) => s + c.length, 0);
  const t = Math.min(time, total);
  const startOf = i => clips.slice(0, i).reduce((s, c) => s + c.length, 0);
  let end = 0;
  let index = clips.findIndex(c => (end += c.length) > t);
  if (index < 0) index = clips.length - 1;
  const selected = clips[sel];

  // Autosave the project
  useEffect(() => {
    try { localStorage.setItem('cutroom', JSON.stringify({ clips, captions, music })); } catch {}
  }, [clips, captions, music]);

  // Undo history for clips, captions and music
  const latest = useRef();
  latest.current = { clips, captions, music };
  const past = useRef([]);
  const snapshot = () => { past.current = [...past.current.slice(-49), latest.current]; };
  function undo() {
    const last = past.current.pop();
    if (!last) return;
    setPlaying(false); setClips(last.clips); setCaptions(last.captions); setMusic(last.music);
    setSel(s => Math.max(0, Math.min(s, last.clips.length - 1)));
  }
  function newProject() {
    snapshot(); setPlaying(false); setClips([]); setCaptions([]); setMusic(null); setSel(0); setTime(0);
  }

  useEffect(() => {
    if (!playing) return;
    const a = audio.current;
    if (music) {
      a.src = music.url; a.loop = true; a.volume = 0.25;
      a.onloadedmetadata = () => { a.currentTime = t % a.duration; };
      a.play().catch(() => {});
    }
    let frame, last = performance.now(), now = t;
    const tick = stamp => {
      now = Math.min(total, now + Math.max(0, stamp - last) / 1000); last = stamp;
      setTime(now);
      if (now >= total) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); a.pause(); };
  }, [playing]);

  const togglePlay = () => {
    if (!clips.length) return;
    if (!playing && t >= total) setTime(0);
    setPlaying(!playing);
  };
  // Any edit stops playback first
  const edit = (next, select = sel) => {
    snapshot(); setPlaying(false); setClips(next);
    setSel(Math.max(0, Math.min(select, next.length - 1)));
  };

  async function addMedia() {
    const added = [];
    for (const f of await window.api.open('media')) {
      const max = f.image ? Infinity : await duration(f.url);
      if (max) added.push({ ...f, start: 0, max, length: f.image ? 3 : max });
      else setStatus(`Can’t read ${f.name}. Try an MP4 file.`);
    }
    if (!added.length) return;
    snapshot(); setPlaying(false); setClips(old => [...old, ...added]);
  }
  async function addMusic() {
    const [f] = await window.api.open('music');
    if (f) { snapshot(); setPlaying(false); setMusic(f); }
  }
  function addCaption() {
    if (!text.trim() || !clips.length) return;
    snapshot();
    setCaptions([...captions, { id: crypto.randomUUID(), text: text.trim(), from: t, to: Math.min(t + 2, total) }]);
    setText('');
  }
  function setLength(value) {
    if (!selected) return;
    const length = Math.min(selected.max - selected.start, Math.max(0.2, value || selected.length));
    if (Math.abs(length - selected.length) < 0.05) return;
    edit(clips.map((c, i) => i === sel ? { ...c, length } : c));
  }
  // Trim the beginning, keeping the same end point
  function setStart(value) {
    if (!selected || selected.image || !Number.isFinite(value)) return;
    const start = Math.min(selected.max - 0.2, Math.max(0, value));
    if (Math.abs(start - selected.start) < 0.05) return;
    const length = Math.min(selected.max - start, Math.max(0.2, selected.start + selected.length - start));
    edit(clips.map((c, i) => i === sel ? { ...c, start, length } : c));
  }
  function split() {
    const c = clips[index], cut = t - startOf(index);
    if (!c || cut < 0.2 || c.length - cut < 0.2) return;
    const second = { ...c, start: c.image ? 0 : c.start + cut, length: c.length - cut };
    edit(clips.toSpliced(index, 1, { ...c, length: cut }, second), index + 1);
  }
  function move(d) {
    const j = sel + d;
    if (j < 0 || j >= clips.length) return;
    const next = [...clips];
    [next[sel], next[j]] = [next[j], next[sel]];
    edit(next, j);
  }
  async function exportVideo() {
    if (!clips.length) return setStatus('Add a clip before exporting.');
    const canvas = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 });
    const caps = captions.map(k => {
      drawCaption(canvas, k.text);
      return { from: k.from, to: k.to, png: canvas.toDataURL() };
    });
    setPlaying(false); setBusy(true); setStatus('Exporting…');
    try {
      const out = await window.api.export({ clips, captions: caps, music });
      setStatus(out ? `Saved to ${out}` : 'Export cancelled.');
    } catch (e) {
      setStatus('Export failed. ' + e.message);
    }
    setBusy(false);
  }

  useEffect(() => {
    const onKey = e => {
      if (e.target.matches('input:not([type=range])')) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'z') undo();
      else if (e.ctrlKey || e.metaKey || e.altKey) return;
      else if (key === ' ') togglePlay();
      else if (key === 's') split();
      else if (key === 'delete' && selected) edit(clips.toSpliced(sel, 1));
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <>
      <header><b>Cutroom</b><span>{status}</span><button id="export" disabled={busy} onClick={exportVideo}>Export MP4</button></header>
      <aside>
        <button onClick={addMedia}>Add videos or pictures</button>
        <button onClick={addMusic}>Add music</button>
        <span>{music?.name ?? 'No music'}</span>
        <label htmlFor="cap">Caption at playhead</label>
        <input id="cap" value={text} onChange={e => setText(e.target.value)} placeholder="Type a caption" />
        <button onClick={addCaption}>Add 2-second caption</button>
        {captions.map(k => (
          <button key={k.id} onClick={() => { snapshot(); setCaptions(captions.filter(x => x !== k)); }}>
            Remove “{k.text}” at {k.from.toFixed(1)} s
          </button>
        ))}
      </aside>
      <main>
        <Preview clip={clips[index]} offset={t - startOf(index)} playing={playing}
          caption={captions.filter(k => t >= k.from && t < k.to).map(k => k.text).join(' ')} />
        <div><button onClick={togglePlay}>{playing ? 'Pause' : 'Play'}</button> {t.toFixed(1)} / {total.toFixed(1)} s</div>
      </main>
      <aside>
        <span>{selected?.name ?? 'No clip selected'}</span>
        <label htmlFor="start">Start at (seconds)</label>
        <input id="start" type="number" min="0" step="0.1" disabled={!selected || selected.image}
          key={`start-${sel}-${selected?.start}`} defaultValue={selected?.start.toFixed(1)}
          onBlur={e => setStart(e.target.valueAsNumber)} onKeyDown={e => e.key === 'Enter' && e.target.blur()} />
        <label htmlFor="len">Length (seconds)</label>
        <input id="len" type="number" min="0.2" step="0.1" key={`${sel}-${selected?.length}`}
          defaultValue={selected?.length.toFixed(1)} onBlur={e => setLength(+e.target.value)}
          onKeyDown={e => e.key === 'Enter' && e.target.blur()} />
        <button onClick={split}>Split at playhead (S)</button>
        <button onClick={() => selected && edit(clips.toSpliced(sel + 1, 0, { ...selected }))}>Duplicate</button>
        <button onClick={() => move(-1)}>Move left</button>
        <button onClick={() => move(1)}>Move right</button>
        <button onClick={() => selected && edit(clips.toSpliced(sel, 1))}>Delete (Del)</button>
        <button onClick={undo}>Undo (Ctrl+Z)</button>
        <button onClick={newProject}>New project</button>
      </aside>
      <footer>
        <input id="seek" type="range" aria-label="Playhead" min="0" max={total} step="0.05" value={t}
          onChange={e => { setPlaying(false); setTime(+e.target.value); }} />
        <div id="track">
          {clips.map((c, i) => (
            <button key={i} className={'clip' + (i === sel ? ' on' : '')} title={c.name}
              style={{ width: Math.max(40, c.length * 40) }}
              onClick={() => { setPlaying(false); setSel(i); setTime(startOf(i)); }}>{c.name}</button>
          ))}
        </div>
      </footer>
    </>
  );
}
