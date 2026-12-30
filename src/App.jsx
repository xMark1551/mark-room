import { useEffect, useRef, useState } from 'react';
import Preview from './Preview.jsx';
import Script from './Script.jsx';
import Assistant from './Assistant.jsx';
import Studio from './Studio.jsx';
import { drawCaption, duration } from './media.js';

const load = () => { try { return JSON.parse(localStorage.getItem('cutroom')) || {}; } catch { return {}; } };
const DEFAULTS = { scale: 1, rotation: 0, opacity: 1, volume: 1, speed: 1, filter: 'none', fade: false };
const PROPS = [['scale', 'Scale', 0.2, 2, 0.05], ['rotation', 'Rotation', -180, 180, 1], ['opacity', 'Opacity', 0, 1, 0.05],
  ['volume', 'Volume', 0, 2, 0.05], ['speed', 'Speed', 0.5, 2, 0.05]];
const len = c => c.length / (c.speed ?? 1); // seconds on the timeline
const clock = s => new Date(Math.floor(s) * 1000).toISOString().slice(11, 19);
const Thumb = ({ f }) => f.audio ? <i>♪</i> : f.image ? <img src={f.url} alt="" /> : <video src={f.url + '#t=0.1'} muted preload="metadata" />;
const Menu = ({ name, items }) => (
  <details onClick={e => { if (e.target.tagName === 'BUTTON') e.currentTarget.open = false; }}
    onMouseLeave={e => { e.currentTarget.open = false; }}>
    <summary>{name}</summary>
    <div>{items.map(([label, fn]) => <button key={label} onClick={fn}>{label}</button>)}</div>
  </details>
);

export default function App() {
  const [saved] = useState(load);
  const [p, setP] = useState({ clips: saved.clips ?? [], captions: saved.captions ?? [],
    music: saved.music ?? null, library: saved.library ?? saved.clips ?? [] });
  const { clips, captions, music, library } = p;
  const [sel, setSel] = useState(0);
  const [capSel, setCapSel] = useState(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('My Project');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('Pipeline');
  const [right, setRight] = useState('Assistant');
  const [exported, setExported] = useState('');
  const [script, setScript] = useState(() => { try { return JSON.parse(localStorage.getItem('cutroom-script'))?.script ?? null; } catch { return null; } });
  useEffect(() => { try { localStorage.setItem('cutroom-script', JSON.stringify({ script })); } catch {} }, [script]);
  const [panels, setPanels] = useState({ library: true, properties: true });
  const audio = useRef(new Audio()), past = useRef([]), future = useRef([]), clipboard = useRef(null);
  const [zoom, setZoom] = useState(1);
  const record = state => { past.current = [...past.current.slice(-49), state]; future.current = []; };

  const total = clips.reduce((s, c) => s + len(c), 0);
  const t = Math.min(time, total);
  const startOf = i => clips.slice(0, i).reduce((s, c) => s + len(c), 0);
  let end = 0, index = clips.findIndex(c => (end += len(c)) > t);
  if (index < 0) index = clips.length - 1;
  const selected = clips[sel];

  const save = () => { try { localStorage.setItem('cutroom', JSON.stringify(p)); return true; } catch { return false; } };
  useEffect(() => { save(); }, [p]);

  // Every change goes through here, so it can be undone
  const change = (patch, keep = true) => {
    if (keep) record(p);
    setPlaying(false); setP(old => ({ ...old, ...patch }));
  };
  const setClips = (next, select = sel) => {
    change({ clips: next }); setCapSel(null);
    setSel(Math.max(0, Math.min(select, next.length - 1)));
  };
  const update = (patch, keep) => selected && change({ clips: clips.map((c, i) => i === sel ? { ...c, ...patch } : c) }, keep);
  const editText = (id, patch, keep) => change({ captions: captions.map(k => k.id === id ? { ...k, ...patch } : k) }, keep);
  const snapshot = () => record(p);
  const travel = (from, to) => { const state = from.current.pop(); if (state) { to.current.push(p); setPlaying(false); setP(state); setSel(0); setCapSel(null); } };
  const undo = () => travel(past, future), redo = () => travel(future, past);
  const duplicate = () => {
    const k = captions.find(c => c.id === capSel);
    if (k) change({ captions: [...captions, { ...k, id: crypto.randomUUID(), y: (k.y ?? 1450) - 150 }] });
    else if (selected) setClips(clips.toSpliced(sel + 1, 0, { ...selected }), sel + 1);
  };
  function removeMedia(f, everywhere) {
    const used = music?.path === f.path || clips.some(c => c.path === f.path);
    if (everywhere && used && !window.confirm(`${f.name} is on the timeline. Remove it there too? Your file on disk stays.`)) return;
    change({ library: library.filter(x => x.path !== f.path),
      ...(everywhere && { clips: clips.filter(c => c.path !== f.path), music: music?.path === f.path ? null : music }) });
    setSel(0);
  }
  // Drag on the timeline: apply(startingState, secondsMoved) returns the new state
  function drag(e, apply) {
    e.stopPropagation(); e.preventDefault();
    const scale = total / e.target.closest('.lane').getBoundingClientRect().width;
    const base = p, x = e.clientX;
    let moved = false;
    const move = m => {
      if (!moved && Math.abs(m.clientX - x) < 4) return;
      if (!moved) { record(base); moved = true; setPlaying(false); }
      setP(apply(base, (m.clientX - x) * scale));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', () => window.removeEventListener('pointermove', move), { once: true });
  }
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const dragText = (id, edge) => (state, d) => ({ ...state, captions: state.captions.map(k => {
    if (k.id !== id) return k;
    if (edge === 'from') return { ...k, from: clamp(k.from + d, 0, k.to - 0.2) };
    if (edge === 'to') return { ...k, to: Math.max(k.from + 0.2, k.to + d) };
    const from = Math.max(0, k.from + d);
    return { ...k, from, to: from + k.to - k.from };
  }) });
  const trimClip = (i, left) => (state, d) => ({ ...state, clips: state.clips.map((c, j) => {
    if (j !== i) return c;
    const s = d * (c.speed ?? 1), max = c.image ? Infinity : c.max;
    if (!left) return { ...c, length: clamp(c.length + s, 0.2, max - c.start) };
    const cut = clamp(s, c.image ? -Infinity : -c.start, c.length - 0.2);
    return { ...c, start: c.image ? 0 : c.start + cut, length: c.length - cut };
  }) });
  const moveClip = i => (state, d) => {
    const clip = state.clips[i], others = state.clips.toSpliced(i, 1);
    const middle = state.clips.slice(0, i).reduce((s, c) => s + len(c), 0) + len(clip) / 2 + d;
    let at = 0, before = 0;
    for (const c of others) { if (before + len(c) / 2 < middle) at++; before += len(c); }
    setSel(at);
    return { ...state, clips: others.toSpliced(at, 0, clip) };
  };
  const handle = apply => <u onPointerDown={e => drag(e, apply)} />;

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
  const pick = i => { if (clips[i]) { setPlaying(false); setSel(i); setCapSel(null); setTime(startOf(i)); } };

  async function importMedia() {
    const media = [], items = [];
    let song = music;
    for (const f of await window.api.open('all')) {
      if (f.audio) { song = f; items.push(f); continue; }
      const max = f.image ? Infinity : await duration(f.url);
      if (!max) { setStatus(`Can’t read ${f.name}`); continue; }
      const clip = { ...f, ...DEFAULTS, start: 0, max, length: f.image ? 3 : max };
      media.push(clip); items.push(clip);
    }
    if (items.length) change({ clips: [...clips, ...media], library: [...library, ...items], music: song });
  }
  const use = f => f.audio ? change({ music: f }) : setClips([...clips, { ...f }], clips.length);

  function split() {
    const c = clips[index];
    if (!c) return;
    const cut = (t - startOf(index)) * (c.speed ?? 1);
    if (cut < 0.2 || c.length - cut < 0.2) return;
    const second = { ...c, start: c.image ? 0 : c.start + cut, length: c.length - cut };
    setClips(clips.toSpliced(index, 1, { ...c, length: cut }, second), index + 1);
  }
  // Trim removes the part of the clip before the playhead
  function trim() {
    const c = clips[index];
    if (!c) return;
    const cut = (t - startOf(index)) * (c.speed ?? 1);
    if (cut < 0.1 || c.length - cut < 0.2) return;
    setTime(startOf(index));
    setClips(clips.toSpliced(index, 1, { ...c, start: c.image ? 0 : c.start + cut, length: c.length - cut }), index);
  }
  function remove() {
    if (capSel) { change({ captions: captions.filter(k => k.id !== capSel) }); setCapSel(null); }
    else if (selected) setClips(clips.toSpliced(sel, 1));
  }
  const cut = () => { if (selected) { clipboard.current = selected; setClips(clips.toSpliced(sel, 1)); } };
  const paste = () => clipboard.current && setClips(clips.toSpliced(sel + 1, 0, { ...clipboard.current }), sel + 1);
  function move(d) {
    const j = sel + d;
    if (!clips[j] || !selected) return;
    const next = [...clips];
    [next[sel], next[j]] = [next[j], next[sel]];
    setClips(next, j);
  }
  function addText() {
    if (!clips.length) return setStatus('Add a clip first');
    change({ captions: [...captions, { id: crypto.randomUUID(), text: text.trim() || 'Title', from: t, to: Math.min(t + 2, total) }] });
    setText('');
  }
  // Spread each scene's narration over its time, a few words per subtitle
  function addSubtitles(scenes) {
    const added = [];
    let from = 0;
    for (const s of scenes) {
      const words = String(s.narration || s.dialogue || '').split(/\s+/).filter(Boolean);
      const seconds = Number(s.duration) || 3, parts = Math.ceil(words.length / 8);
      for (let i = 0; i < parts; i++) added.push({ id: crypto.randomUUID(), text: words.slice(i * 8, i * 8 + 8).join(' '),
        from: from + i * seconds / parts, to: from + (i + 1) * seconds / parts });
      from += seconds;
    }
    change({ captions: added });
    setStatus(clips.length ? 'Subtitles added' : 'Subtitles added. Now add clips under them.');
  }
  // Put a generated scene on the timeline, replacing its earlier take
  async function addGenerated(file, scene) {
    const max = await duration(file.url);
    if (!max) throw new Error('The generated file cannot be played.');
    const clip = { ...file, ...DEFAULTS, start: 0, max, length: max, scene };
    setPlaying(false);
    setP(old => {
      record(old);
      const found = old.clips.some(c => c.scene === scene);
      let done = false;
      const next = found ? old.clips.flatMap(c => c.scene !== scene ? [c] : done ? [] : (done = true, [clip])) : [...old.clips, clip];
      return { ...old, clips: next, library: [...old.library, clip] };
    });
  }
  const newProject = () => { change({ clips: [], captions: [], music: null, library: [] }); setSel(0); setTime(0); };

  async function exportVideo() {
    if (!clips.length) return setStatus('Add a clip before exporting');
    const canvas = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 });
    const caps = captions.map(k => { drawCaption(canvas, [k]); return { from: k.from, to: k.to, png: canvas.toDataURL() }; });
    setPlaying(false); setBusy(true); setStatus('Exporting…');
    try {
      const out = await window.api.export({ clips, captions: caps, music });
      setStatus(out ? `Saved to ${out}` : 'Export cancelled');
      if (out) setExported(out);
    } catch (e) { setStatus('Export failed. ' + e.message); }
    setBusy(false);
  }

  useEffect(() => {
    const onKey = e => {
      if (e.target.matches('input:not([type=range]), textarea, select')) return;
      const key = e.key.toLowerCase();
      if (e.ctrlKey && key === 'z') undo();
      else if (e.ctrlKey && key === 'y') redo();
      else if (e.ctrlKey && key === 'd') duplicate();
      else if (e.ctrlKey && key === 's') setStatus(save() ? 'Project saved' : 'Could not save');
      else if (key === 'arrowleft' || key === 'arrowright') { setPlaying(false); setTime(clamp(t + (key === 'arrowleft' ? -0.1 : 0.1), 0, total)); }
      else if (e.ctrlKey && key === 'x') cut();
      else if (e.ctrlKey && key === 'v') paste();
      else if (e.ctrlKey || e.altKey) return;
      else if (key === ' ') togglePlay();
      else if (key === 's') split();
      else if (key === 'delete') remove();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // [name, done, detail, button label, action]
  const stages = [
    ['Idea', !!script, 'Tell the assistant your idea', 'Open assistant', () => setRight('Assistant')],
    ['Script', !!script, script ? `${script.scenes.length} scenes` : 'No script', 'Edit script', () => setTab('Script')],
    ['Voice', false, 'Not built yet'],
    ['Sounds', !!music, music?.name ?? 'No music', 'Choose music', () => setTab('Sounds')],
    ['Shots', !!script && clips.length >= script.scenes.length, `${clips.length} clips${script ? ` for ${script.scenes.length} scenes` : ''}`, 'Import media', importMedia],
    ['Captions', captions.length > 0, `${captions.length} captions`, script && 'Make from script', () => addSubtitles(script.scenes)],
    ['Done', !!exported, exported || 'Not exported', 'Export', exportVideo]
  ];
  const at = s => `${total ? s / total * 100 : 0}%`;
  return (
    <div id="app" style={{ gridTemplateColumns: `60px ${panels.library ? '250px' : '0'} minmax(0, 1fr) ${panels.properties ? '290px' : '0'}` }}>
      <header>
        <b>Mark Room</b>
        <Menu name="File" items={[['New project', newProject], ['Import media', importMedia], ['Export MP4', exportVideo]]} />
        <Menu name="Edit" items={[['Undo  Ctrl+Z', undo], ['Redo  Ctrl+Y', redo], ['Duplicate  Ctrl+D', duplicate], ['Cut  Ctrl+X', cut], ['Paste  Ctrl+V', paste], ['Move clip left', () => move(-1)], ['Move clip right', () => move(1)]]} />
        <Menu name="View" items={['library', 'properties'].map(n => [`Toggle ${n === 'library' ? 'left' : 'right'} panel`, () => setPanels({ ...panels, [n]: !panels[n] })])} />
        <span>{status}</span>
        <button onClick={() => setStatus(save() ? 'Project saved' : 'Could not save')}>Save</button>
        <button className="primary" disabled={busy} onClick={exportVideo}>Export</button>
      </header>
      <nav>{['Pipeline', 'Script', 'AI Video', 'Media', 'Sounds'].map(n => <button key={n} className={tab === n ? 'primary' : ''} onClick={() => setTab(n)}>{n}</button>)}</nav>
      <section className="left" hidden={!panels.library}>
        <h3>{tab}</h3>
        {tab === 'Pipeline' && stages.map(([name, done, detail, label, action], i) => (
          <div key={name} className={done ? 'stage done' : 'stage'}>
            <b>{done ? '✓' : i + 1} {name}</b><small>{detail}</small>
            {label && <button disabled={busy} onClick={action}>{label}</button>}
          </div>
        ))}
        {tab === 'Script' && <Script script={script} setScript={setScript} />}
        <div hidden={tab !== 'AI Video'}><Studio script={script} setScript={setScript} onVideo={addGenerated} /></div>
        {(tab === 'Media' || tab === 'Sounds') && <>
        <div className="grid">{library.filter(f => !!f.audio === (tab === 'Sounds')).map((f, i) => (
          <div key={i} className="media">
            <button className="item" title={`Add ${f.name}`} onClick={() => use(f)}><Thumb f={f} /><small>{f.name}</small></button>
            <button title="Remove from library only" onClick={() => removeMedia(f, false)}>✕</button>
            <button title="Remove from project and timeline" onClick={() => removeMedia(f, true)}>🗑</button>
          </div>
        ))}</div>
        <button onClick={importMedia}>+ Import {tab === 'Sounds' ? 'music' : 'media'}</button>
        </>}
      </section>
      <main>
        <h3>Preview</h3>
        <Preview clip={clips[index]} offset={t - startOf(index)} playing={playing}
          captions={captions.filter(k => t >= k.from && t < k.to)}
          onSelect={id => { setCapSel(id); setRight('Properties'); }}
          onMove={(id, x, y, first) => { if (first) snapshot(); editText(id, { x, y }, false); }} />
        <div className="controls">
          <button onClick={() => pick(index - 1)}>Previous</button>
          <button className="primary" onClick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
          <button onClick={() => pick(index + 1)}>Next</button>
          <span>{clock(t)} / {clock(total)}</span>
          <span>1080×1920 · 9:16</span>
          <button onClick={() => document.getElementById('screen').requestFullscreen()}>Fullscreen</button>
        </div>
      </main>
      <section className="right" hidden={!panels.properties}>
        <div className="row">{['Assistant', 'Properties'].map(n => <button key={n} className={right === n ? 'primary' : ''} onClick={() => setRight(n)}>{n}</button>)}</div>
        <div className="fill" hidden={right !== 'Assistant'}><Assistant script={script} setScript={setScript} /></div>
      <aside className="props" hidden={right !== 'Properties'}>
        {captions.filter(k => k.id === capSel).map(k => (
          <div key={k.id} className="stage">
            <label>Text<textarea id="text-content" value={k.text} onFocus={snapshot} onChange={e => editText(k.id, { text: e.target.value }, false)} /></label>
            <label>Size<input type="range" min="30" max="220" value={k.size ?? 90} onPointerDown={snapshot} onChange={e => editText(k.id, { size: +e.target.value }, false)} /></label>
            <label>Color<input type="color" value={k.color ?? '#ffffff'} onChange={e => editText(k.id, { color: e.target.value })} /></label>
            <button onClick={duplicate}>Duplicate text</button><button onClick={remove}>Delete text</button>
          </div>
        ))}
        {PROPS.map(([key, label, min, max, step]) => (
          <label key={key}>{label} <small>{selected?.[key] ?? DEFAULTS[key]}</small>
            <input type="range" min={min} max={max} step={step} disabled={!selected} value={selected?.[key] ?? DEFAULTS[key]}
              onPointerDown={snapshot} onChange={e => update({ [key]: +e.target.value }, false)} />
          </label>
        ))}
      </aside>
      </section>
      <footer>
        <div className="tools">
          <b>Timeline</b>
          <label>Zoom <input type="range" min="1" max="8" step="0.5" value={zoom} onChange={e => setZoom(+e.target.value)} /></label>
          <button onClick={cut}>Cut</button><button onClick={split}>Split</button><button onClick={trim}>Trim</button>
          <button onClick={remove}>Delete</button>
          <input value={text} onChange={e => setText(e.target.value)} placeholder="Text to add" aria-label="Text to add" />
          <button onClick={addText}>Add text</button>
          <button className={selected?.fade ? 'primary' : ''} onClick={() => update({ fade: !selected.fade })}>Transitions: fade</button>
          <select aria-label="Filters" value={selected?.filter ?? 'none'} onChange={e => update({ filter: e.target.value })}>
            <option value="none">Filters: none</option><option value="gray">Black and white</option><option value="sepia">Sepia</option>
          </select>
        </div>
        <div className="scroll"><div className="tracks" style={{ width: `${zoom * 100}%` }} onClick={e => {
          const box = e.currentTarget.querySelector('.lane').getBoundingClientRect();
          setPlaying(false); setTime(Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * total);
        }}>
          <span>Text</span>
          <div className="lane">{captions.map(k => (
            <button key={k.id} className={'text' + (capSel === k.id ? ' on' : '')} style={{ left: at(k.from), width: at(k.to - k.from) }}
              onPointerDown={e => { setCapSel(k.id); drag(e, dragText(k.id)); }}
              onDoubleClick={() => { setRight('Properties'); setTimeout(() => document.getElementById('text-content')?.focus()); }}>
              {handle(dragText(k.id, 'from'))}{k.text}{handle(dragText(k.id, 'to'))}</button>
          ))}</div>
          <span>Video</span>
          <div className="lane">{clips.map((c, i) => (
            <button key={i} className={'video' + (i === sel && !capSel ? ' on' : '')} style={{ left: at(startOf(i)), width: at(len(c)) }}
              onPointerDown={e => { setSel(i); setCapSel(null); drag(e, moveClip(i)); }}>
              {handle(trimClip(i, true))}{c.name}{handle(trimClip(i, false))}</button>
          ))}</div>
          <span>Audio</span>
          <div className="lane">{music && <button className="music" style={{ left: 0, width: '100%' }} title="Click to remove"
            onClick={() => change({ music: null })}>{music.name}</button>}</div>
          <div className="head" style={{ left: `calc(56px + (100% - 56px) * ${total ? t / total : 0})` }} />
        </div></div>
      </footer>
    </div>
  );
}
