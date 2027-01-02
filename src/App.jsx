import { useEffect, useRef, useState } from 'react';
import { Home, Undo2, Redo2, Save, Upload, Film, Type, Music, Sparkles, FileText, Wand2, ListChecks, Bot, FolderOpen, Mic, AudioLines, Eye, EyeOff, SkipBack, SkipForward, ChevronLeft, ChevronRight, Play, Pause, Volume2, Maximize, Scissors, Copy, Trash2, Plus, Minus, FlipHorizontal, Clapperboard } from 'lucide-react';
import { svgToPng } from './media.js';
import Preview from './Preview.jsx';
import Script from './Script.jsx';
import Assistant from './Assistant.jsx';
import Wave from './Wave.jsx';
import Projects from './Projects.jsx';
import Create, { RATIOS } from './Create.jsx';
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
    audio: saved.audio ?? (saved.music ? [{ ...saved.music, id: 'music', track: 'music', at: 0, start: 0, length: 60, volume: 0.25, loop: true }] : []),
    muted: saved.muted ?? {}, folders: saved.folders ?? [], library: saved.library ?? saved.clips ?? [] });
  const { clips, captions, audio, muted, library, folders = [] } = p;
  const [newFolder, setNewFolder] = useState('');
  const [renaming, setRenaming] = useState(null);
  const [opened, setOpened] = useState(null);
  const [chosen, setChosen] = useState([]); // highlighted library paths
  const [box, setBox] = useState(null);
  const [track, setTrack] = useState('sfx');
  const [sel, setSel] = useState(0);
  const [capSel, setCapSel] = useState(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('My Project');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('Create');
  const [right, setRight] = useState('Video');
  const [exported, setExported] = useState('');
  const [script, setScript] = useState(() => { try { return JSON.parse(localStorage.getItem('cutroom-script'))?.script ?? null; } catch { return null; } });
  useEffect(() => { try { localStorage.setItem('cutroom-script', JSON.stringify({ script })); } catch {} }, [script]);
  const [panels, setPanels] = useState({ library: true, properties: true });
  const players = useRef(new Map()), past = useRef([]), future = useRef([]), clipboard = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [ratio, setRatio] = useState(() => RATIOS[localStorage.getItem('cutroom-ratio')] ? localStorage.getItem('cutroom-ratio') : '9:16');
  useEffect(() => { localStorage.setItem('cutroom-ratio', ratio); }, [ratio]);
  const size = RATIOS[ratio];
  const [assistant, setAssistant] = useState({ checking: true, label: 'AI' });
  const [volume, setVolume] = useState(1);
  const [query, setQuery] = useState('');
  const [title, setTitle] = useState(() => localStorage.getItem('cutroom-title') || 'Untitled Project');
  useEffect(() => { localStorage.setItem('cutroom-title', title); }, [title]);
  const latest = useRef();
  latest.current = p; // separation is slow, so read the project as it is when it finishes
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
    const k = captions.find(c => c.id === capSel), a = audio.find(x => x.id === capSel);
    if (a) return addAudio({ ...a, at: a.at + len(a) });
    if (k) change({ captions: [...captions, { ...k, id: crypto.randomUUID(), y: (k.y ?? 1450) - 150 }] });
    else if (selected) setClips(clips.toSpliced(sel + 1, 0, { ...selected }), sel + 1);
  };
  function removeMedia(f, everywhere) {
    const used = audio.some(a => a.path === f.path) || clips.some(c => c.path === f.path);
    if (everywhere && used && !window.confirm(`${f.name} is on the timeline. Remove it there too? Your file on disk stays.`)) return;
    change({ library: library.filter(x => x.path !== f.path),
      ...(everywhere && { clips: clips.filter(c => c.path !== f.path), audio: audio.filter(a => a.path !== f.path) }) });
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
    let frame, last = performance.now(), now = t;
    const tick = stamp => {
      now = Math.min(total, now + Math.max(0, stamp - last) / 1000); last = stamp;
      setTime(now);
      if (now >= total) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  // Keep one player per audio clip in step with the playhead
  useEffect(() => {
    const map = players.current;
    for (const [id, el] of map) if (!audio.some(a => a.id === id)) { el.pause(); map.delete(id); }
    for (const a of audio) {
      let el = map.get(a.id);
      if (!el) map.set(a.id, el = new Audio(a.url));
      const offset = t - a.at, length = len(a);
      if (!playing || muted[a.track] || offset < 0 || offset >= length) { el.pause(); continue; }
      el.loop = !!a.loop; el.playbackRate = a.speed ?? 1;
      const fade = Math.min(1, a.fadeIn ? offset / a.fadeIn : 1, a.fadeOut ? (length - offset) / a.fadeOut : 1);
      el.volume = clamp((a.volume ?? 1) * fade * volume, 0, 1);
      const want = a.start + offset * (a.speed ?? 1), at = a.loop && el.duration ? want % el.duration : want;
      if (el.paused || Math.abs(el.currentTime - at) > 0.3) el.currentTime = at;
      if (el.paused) el.play().catch(() => {});
    }
  }, [playing, t, audio, muted, volume]);

  const addAudio = item => { const id = crypto.randomUUID(); change({ audio: [...audio, { ...item, id, volume: 1, fadeIn: 0, fadeOut: 0 }] }); setCapSel(id); };
  // Split the selected video or audio clip into Voice, Music and SFX lanes
  async function separate() {
    const item = audio.find(x => x.id === capSel), source = item ?? (capSel ? null : selected);
    if (!source || source.image) return setStatus('Select a video or audio clip first');
    if (!item && source.volume === 0) return setStatus('This clip is muted. Select its audio clip instead.');
    setBusy(true); setStatus('Separating audio… The first time downloads the model.');
    try {
      const stems = await window.api.splitStems({ path: source.path, start: source.start, length: source.length });
      if (!stems) return setStatus(`${source.name} has no sound`);
      const now = latest.current, i = now.clips.indexOf(source);
      if (item ? !now.audio.includes(source) : i < 0) return setStatus('The clip changed while separating. Try again.');
      const at = item ? source.at : now.clips.slice(0, i).reduce((s, c) => s + len(c), 0);
      const lanes = { dialogue: 'voice', music: 'music', effects: 'sfx' };
      const added = stems.map(s => ({ id: crypto.randomUUID(), track: lanes[s.name], path: s.path, url: s.url,
        name: `${s.name} - ${source.name}`, at, start: 0, length: source.length, max: source.length,
        speed: source.speed ?? 1, loop: !!source.loop, volume: source.volume ?? 1,
        fadeIn: source.fadeIn ?? 0, fadeOut: source.fadeOut ?? 0 }));
      record(now); setPlaying(false);
      setP({ ...now, clips: item ? now.clips : now.clips.map((c, j) => j === i ? { ...c, volume: 0 } : c),
        audio: [...now.audio.filter(a => a !== source), ...added] });
      setCapSel(null);
      setStatus(`Separated ${source.name} into dialogue, music and effects`);
    } catch (e) { setStatus('Separation failed. ' + e.message); }
    finally { setBusy(false); }
  }
  const editAudio = (id, patch, keep) => change({ audio: audio.map(a => a.id === id ? { ...a, ...patch } : a) }, keep);
  const dragAudio = (id, edge) => (state, d) => ({ ...state, audio: state.audio.map(a => {
    if (a.id !== id) return a;
    const speed = a.speed ?? 1;
    if (!edge) return { ...a, at: Math.max(0, a.at + d) };
    if (edge === 'to') return { ...a, length: clamp(a.length + d * speed, 0.2, a.loop ? 36000 : a.max - a.start) };
    const cut = clamp(d * speed, Math.max(-a.start, -a.at * speed), a.length - 0.2);
    return { ...a, at: a.at + cut / speed, start: a.start + cut, length: a.length - cut };
  }) });

  // Music volume detector: how loud the Music lane is at the playhead
  const [levels, setLevels] = useState({});
  const asked = useRef(new Set());
  useEffect(() => {
    for (const a of audio) {
      if (a.track !== 'music' || asked.current.has(a.path)) continue;
      asked.current.add(a.path);
      window.api.levels(a.path).then(peaks => setLevels(old => ({ ...old, [a.path]: peaks })))
        .catch(() => setStatus(`Can’t read the volume of ${a.name}`));
    }
  }, [audio]);
  const loudness = muted.music ? 0 : audio.filter(a => a.track === 'music').reduce((most, a) => {
    const offset = t - a.at, length = len(a), peaks = levels[a.path];
    if (!peaks?.length || offset < 0 || offset >= length) return most;
    const i = Math.floor((a.start + offset * (a.speed ?? 1)) * 10);
    const fade = Math.min(1, a.fadeIn ? offset / a.fadeIn : 1, a.fadeOut ? (length - offset) / a.fadeOut : 1);
    return Math.max(most, (peaks[a.loop ? i % peaks.length : i] ?? 0) * (a.volume ?? 1) * fade);
  }, 0);
  const db = loudness > 0 ? 20 * Math.log10(loudness) : -60;

  const togglePlay = () => {
    if (!clips.length) return;
    if (!playing && t >= total) setTime(0);
    setPlaying(!playing);
  };
  const pick = i => { if (clips[i]) { setPlaying(false); setSel(i); setCapSel(null); setTime(startOf(i)); } };

  async function importMedia(dropped) {
    const media = [], items = [];
    for (const f of (Array.isArray(dropped) ? dropped : await window.api.open('all'))) {
      if (f.audio) { const max = await duration(f.url); if (max) items.push({ ...f, max }); continue; }
      const max = f.image ? Infinity : await duration(f.url);
      if (!max) { setStatus(`Can’t read ${f.name}`); continue; }
      const clip = { ...f, ...DEFAULTS, start: 0, max, length: f.image ? 3 : max };
      media.push(clip); items.push(clip);
    }
    if (items.length) change({ clips: [...clips, ...media], library: [...library, ...items] });
  }
  const use = async f => f.audio ? addAudio({ path: f.path, url: f.url, name: f.name, track, at: t, start: 0,
      length: f.max ?? await duration(f.url), max: f.max ?? await duration(f.url) }) : setClips([...clips, { ...DEFAULTS, start: 0, length: 3, max: f.image ? Infinity : f.max, ...f }], clips.length);

  function split() {
    const a = audio.find(x => x.id === capSel);
    if (a) {
      const cut = (t - a.at) * (a.speed ?? 1);
      if (cut < 0.2 || a.length - cut < 0.2) return;
      return change({ audio: audio.flatMap(x => x !== a ? [x] : [{ ...a, length: cut, fadeOut: 0 },
        { ...a, id: crypto.randomUUID(), at: t, start: a.start + cut, length: a.length - cut, fadeIn: 0 }]) });
    }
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
    if (capSel) { change({ captions: captions.filter(k => k.id !== capSel), audio: audio.filter(a => a.id !== capSel) }); setCapSel(null); }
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
  function captionsFor(scenes) {
    const added = [];
    let from = 0;
    for (const s of scenes) {
      const words = String(s.narration || s.dialogue || '').split(/\s+/).filter(Boolean);
      const seconds = Number(s.duration) || 3, parts = Math.ceil(words.length / 8);
      for (let i = 0; i < parts; i++) added.push({ id: crypto.randomUUID(), text: words.slice(i * 8, i * 8 + 8).join(' '),
        from: from + i * seconds / parts, to: from + (i + 1) * seconds / parts });
      from += seconds;
    }
    return added;
  }
  function addSubtitles(scenes) {
    const added = captionsFor(scenes);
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
  // Render each scene as its own clip, so every scene can be edited separately
  async function generateVideo(plan, report, only) {
    const made = [];
    for (const [i, scene] of plan.scenes.entries()) {
      if (only !== undefined && i !== only) continue;
      report(`Rendering scene ${i + 1} of ${plan.scenes.length}…`);
      const picture = scene.image && library.find(f => f.image && f.name === scene.image);
      if (!scene.code && !picture && !scene.svg) throw new Error(`Scene ${i + 1} has no picture. Click Make video to draw it.`);
      const job = { seconds: scene.duration, size, camera: scene.camera, name: `Scene ${i + 1}` };
      const file = scene.code ? await window.api.animRender({ ...job, code: scene.code })
        : await window.api.renderScene({ ...job, ...(picture ? { image: picture.path } : { png: await svgToPng(scene.svg, size, i) }) });
      const max = await duration(file.url);
      if (!max) throw new Error(`Scene ${i + 1} did not render.`);
      made.push({ ...file, ...DEFAULTS, start: 0, max, length: max, folder: plan.title || 'Untitled video', scene: `plan-${i}` });
    }
    if (only !== undefined) return addGenerated(made[0], made[0].scene);
    // The new video replaces the timeline; Ctrl+Z brings the old one back
    setPlaying(false); setSel(0); setTime(0); setCapSel(null);
    setP(old => {
      record(old);
      return { ...old, clips: made, library: [...old.library, ...made], captions: captionsFor(plan.scenes) };
    });
  }
  const [projectId, setProjectId] = useState(() => localStorage.getItem('cutroom-project') || crypto.randomUUID());
  useEffect(() => { localStorage.setItem('cutroom-project', projectId); }, [projectId]);
  const hasWork = !!(clips.length || captions.length || audio.length || library.length || script);
  const archive = () => hasWork && window.api.projects('save', { id: projectId, name: title, ratio, data: { p, script } });
  // Swap the whole editor to another project. Undo does not cross projects.
  function show(id, data, name, shape) {
    past.current = []; future.current = [];
    setPlaying(false); setSel(0); setCapSel(null); setTime(0); setChosen([]); setOpened(null); setExported('');
    setProjectId(id); setP(data.p); setScript(data.script); setTitle(name); if (shape) setRatio(shape);
  }
  // Save the current work, then start empty. Files in "keep" (this prompt's uploads) come along.
  async function startNew(keep = []) {
    const saved = hasWork ? projectId : null;
    await archive();
    show(crypto.randomUUID(), { p: { clips: [], captions: [], audio: [], muted: {}, folders: [], library: library.filter(f => keep.includes(f.name)) }, script: null }, 'Untitled Project');
    return saved;
  }
  async function openProject(id, keepCurrent = true) {
    try {
      if (keepCurrent) await archive();
      const project = await window.api.projects('load', id);
      show(project.id, project.data, project.name, project.ratio);
    } catch (e) { setStatus(e.message); }
  }
  const newProject = () => startNew().then(() => setTab('Create'));
  // Create keeps running across re-renders, so it calls the newest version of these
  const latest_ = useRef();
  latest_.current = { generateVideo, startNew, openProject, setTitle };

  // Actions the connected Claude app may run; each argument is checked here
  const agent = useRef();
  agent.current = async (name, a) => {
    const n = (v, min, max) => { if (!Number.isFinite(v)) throw new Error('Expected a number'); return Math.min(max, Math.max(min, v)); };
    const find = (wantAudio) => {
      const f = library.find(x => x.name === a.name && !!x.audio === wantAudio);
      if (!f) throw new Error(`Not in the library: ${a.name}. Ask the user to import it.`);
      return f;
    };
    if (name === 'get_project') return { clips: clips.map((c, index) => ({ index, name: c.name, start: startOf(index), length: len(c) })),
      captions: captions.map(({ text, from, to }) => ({ text, from, to })), audio: audio.map(x => ({ name: x.name, track: x.track, at: x.at })),
      library: library.map(f => ({ name: f.name, type: f.audio ? 'audio' : f.image ? 'picture' : 'video' })), script, exported };
    if (name === 'view_media') {
      const f = find(false);
      return { viewPath: f.path, at: f.image ? 0 : n(a.at ?? 0, 0, 36000) };
    }
    if (name === 'animate_scenes') {
      const good = {}, failed = {};
      for (const { index, code } of a.scenes ?? []) {
        const scene = script?.scenes[index];
        try {
          if (!scene) throw new Error('No scene at that index');
          await window.api.animCheck({ code, size, seconds: scene.duration });
          good[index] = code;
        } catch (e) { failed[index] = e.message.replace(/^Error invoking remote method '[^']+': /, '').slice(0, 200); }
      }
      setScript(s => ({ ...s, scenes: s.scenes.map((x, i) => good[i] ? { ...x, code: good[i] } : x) }));
      return { drawn: Object.keys(good), failed };
    }
    if (name === 'add_music' || name === 'add_sfx') {
      if (!script) throw new Error('Call set_script first.');
      const total = script.scenes.reduce((s, x) => s + (Number(x.duration) || 5), 0), isMusic = name === 'add_music';
      const cues = isMusic ? [{ type: 'music', at: 0 }] : (a.cues ?? []).slice(0, 40);
      const files = {}, made = [];
      for (const cue of cues) {
        const file = files[cue.type] ??= await window.api.synth(isMusic ? { ...a, type: 'music', seconds: total } : { type: cue.type });
        made.push({ path: file.path, url: file.url, name: file.name, max: file.max, id: crypto.randomUUID(), generated: true,
          track: isMusic ? 'music' : 'sfx', at: n(cue.at, 0, total), start: 0, length: file.max, volume: isMusic ? 0.35 : 0.8, fadeIn: 0, fadeOut: 0 });
      }
      // A new soundtrack replaces the earlier generated one, never your own audio
      setP(old => {
        record(old);
        return { ...old, audio: [...old.audio.filter(x => !(x.generated && x.track === (isMusic ? 'music' : 'sfx'))), ...made],
          library: [...old.library, ...Object.values(files).map(f => ({ ...f, folder: script.title || 'Untitled video' }))] };
      });
      return 'Done';
    }
    if (name === 'set_script') {
      if (!Array.isArray(a.scenes) || !a.scenes.length) throw new Error('scenes is empty');
      setScript({ title: String(a.title), characters: a.characters ?? [], scenes: a.scenes.map(s => ({ ...s, duration: n(s.duration ?? 5, 1, 600) })) });
    } else if (name === 'captions_from_script') {
      if (!script) throw new Error('No script yet');
      addSubtitles(script.scenes);
    } else if (name === 'add_clip') {
      const f = find(false), max = f.image ? Infinity : await duration(f.url);
      if (!max) throw new Error('That file cannot be played');
      setClips([...clips, { ...f, ...DEFAULTS, start: 0, max, length: f.image ? 3 : max }], clips.length);
    } else if (name === 'edit_clip') {
      const c = clips[a.index];
      if (!c) throw new Error('No clip at that index');
      const next = { ...c };
      for (const [key, min, max] of [['scale', 0.2, 2], ['x', -1080, 1080], ['y', -1920, 1920], ['speed', 0.5, 2], ['volume', 0, 2]]) if (a[key] !== undefined) next[key] = n(a[key], min, max);
      if (a.length !== undefined) next.length = n(a.length, 0.2, c.image ? 600 : c.max - c.start);
      if (['none', 'gray', 'sepia'].includes(a.filter)) next.filter = a.filter;
      if (typeof a.fade === 'boolean') next.fade = a.fade;
      const list = clips.toSpliced(a.index, 1);
      list.splice(a.move_to === undefined ? a.index : Math.round(n(a.move_to, 0, list.length)), 0, next);
      setClips(list);
    } else if (name === 'add_text') {
      const from = n(a.from, 0, 36000);
      change({ captions: [...captions, { id: crypto.randomUUID(), text: String(a.text), from, to: n(a.to, from + 0.2, 36000) }] });
    } else if (name === 'add_sound') {
      const f = find(true), length = f.max ?? await duration(f.url);
      if (!['voice', 'music', 'sfx'].includes(a.track)) throw new Error('Unknown track');
      addAudio({ path: f.path, url: f.url, name: f.name, track: a.track, at: n(a.at, 0, 36000), start: 0, length, max: length });
    } else if (name === 'export_video') {
      if (busy) throw new Error('Mark Room is busy');
      if (!clips.length) throw new Error('The timeline is empty');
      exportVideo();
      return 'Save window opened. Wait for the user, then check "exported" in get_project.';
    }
    return 'Done';
  };
  useEffect(() => window.api.onAgent(async ({ id, name, args }) => {
    try { window.api.agentResult({ id, result: await agent.current(name, args) }); }
    catch (e) { window.api.agentResult({ id, error: e.message }); }
  }), []);

  async function exportVideo() {
    if (!clips.length) return setStatus('Add a clip before exporting');
    const canvas = Object.assign(document.createElement('canvas'), { width: size[0], height: size[1] });
    const caps = captions.map(k => { drawCaption(canvas, [k]); return { from: k.from, to: k.to, png: canvas.toDataURL() }; });
    setPlaying(false); setBusy(true); setStatus('Exporting…');
    try {
      const out = await window.api.export({ clips, captions: caps, size, audio: audio.filter(a => !muted[a.track]) });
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
    ['Idea', !!script, 'Tell the assistant your idea', 'Open assistant', () => setTab('Assistant')],
    ['Script', !!script, script ? `${script.scenes.length} scenes` : 'No script', 'Edit script', () => setTab('Script')],
    ['Voice', false, 'Not built yet'],
    ['Sounds', audio.length > 0, `${audio.length} audio clips`, 'Add sounds', () => setTab('Sounds')],
    ['Shots', !!script && clips.length >= script.scenes.length, `${clips.length} clips${script ? ` for ${script.scenes.length} scenes` : ''}`, 'Import media', importMedia],
    ['Captions', captions.length > 0, `${captions.length} captions`, script && 'Make from script', () => addSubtitles(script.scenes)],
    ['Done', !!exported, exported || 'Not exported', 'Export', exportVideo]
  ];
  const at = s => `${total ? s / total * 100 : 0}%`;
  const slider = (key, label, min, max, step, base) => (
    <label key={key} className="prop"><span>{label}</span>
      <input type="range" min={min} max={max} step={step} disabled={!selected} value={selected?.[key] ?? base}
        onPointerDown={snapshot} onChange={e => update({ [key]: +e.target.value }, false)} />
      <output>{selected?.[key] ?? base}</output></label>
  );
  const icon = (Icon, label, action, cls = '') => <button className={'icon ' + cls} title={label} aria-label={label} onClick={action}><Icon size={17} /></button>;
  const media = library.map(f => f).filter(f => (tab === 'Audio' ? f.audio : true) && f.name.toLowerCase().includes(query.toLowerCase()));
  const card = (f, i) => (
    <div key={i} data-path={f.path} className={chosen.includes(f.path) ? 'media chosen' : 'media'} draggable
      onDragStart={e => e.dataTransfer.setData('text/media', JSON.stringify(chosen.includes(f.path) ? chosen : [f.path]))}
      onClickCapture={e => { if (e.ctrlKey || e.metaKey || e.shiftKey) { e.stopPropagation(); toggle(f.path); } else setChosen([]); }}>
      <button className="item" title={`Add ${f.name}`} onClick={() => use(f)}><Thumb f={f} />{!f.image && f.max && <em>{clock(Math.ceil(f.max)).slice(3)}</em>}<small>{f.name}</small></button>
      <button title="Remove from library only" onClick={() => removeMedia(f, false)}>✕</button>
      <button title="Remove from project and timeline" onClick={() => removeMedia(f, true)}>🗑</button>
    </div>
  );
  const folderNames = [...new Set([...folders, ...library.map(f => f.folder)].filter(Boolean))];
  function addFolder() {
    const name = newFolder.trim();
    if (!name || folderNames.includes(name)) return setStatus(name ? 'That folder already exists.' : 'Type a folder name first.');
    change({ folders: [...folders, name] }); setNewFolder('');
  }
  // Renaming to nothing removes the folder; its files stay in the library
  function editFolder(from, to) {
    setRenaming(null);
    if (from === to || (to && folderNames.includes(to))) return to !== from && setStatus('That folder already exists.');
    change({ folders: folderNames.map(n => n === from ? to : n).filter(Boolean),
      library: library.map(f => f.folder === from ? { ...f, folder: to || undefined } : f) });
  }
  const dragged = e => {
    try { const paths = JSON.parse(e.dataTransfer.getData('text/media')); return library.filter(f => paths.includes(f.path)); } catch { return []; }
  };
  function moveTo(e, folder) {
    const paths = dragged(e).map(f => f.path);
    if (!paths.length) return; // files from your computer are handled by the window
    e.preventDefault(); e.stopPropagation(); setChosen([]);
    if (library.some(f => paths.includes(f.path) && f.folder !== folder))
      change({ folders: folderNames, library: library.map(f => paths.includes(f.path) ? { ...f, folder } : f) });
  }
  const toggle = path => setChosen(c => c.includes(path) ? c.filter(x => x !== path) : [...c, path]);
  // Drag a box over empty space to highlight several clips
  function select(e) {
    if (e.button !== 0 || e.target.closest('button, input, select, label, .media, .dir')) return;
    e.preventDefault();
    const panel = e.currentTarget, x = e.clientX, y = e.clientY;
    setChosen([]);
    const move = m => {
      const r = { left: Math.min(x, m.clientX), top: Math.min(y, m.clientY), width: Math.abs(m.clientX - x), height: Math.abs(m.clientY - y) };
      setBox(r);
      setChosen([...panel.querySelectorAll('.media')].filter(el => {
        const b = el.getBoundingClientRect();
        return b.right > r.left && b.left < r.left + r.width && b.bottom > r.top && b.top < r.top + r.height;
      }).map(el => el.dataset.path));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', () => { window.removeEventListener('pointermove', move); setBox(null); }, { once: true });
  }
  // Put several library items on the timeline in one step
  function addMany(items) {
    const visual = items.filter(f => !f.audio).map(f => ({ ...DEFAULTS, start: 0, length: 3, max: f.image ? Infinity : f.max, ...f }));
    const sounds = items.filter(f => f.audio).map(f => ({ path: f.path, url: f.url, name: f.name, max: f.max, length: f.max, id: crypto.randomUUID(),
      track, at: t, start: 0, volume: 1, fadeIn: 0, fadeOut: 0 }));
    change({ clips: [...clips, ...visual], audio: [...audio, ...sounds] });
    setChosen([]);
  }
  const RAIL = [['Create', Wand2], ['Projects', FolderOpen], ['Media', Film], ['Text', Type], ['Audio', Music], ['Effects', Sparkles], ['Script', FileText], ['AI Video', Clapperboard], ['Assistant', Bot], ['Pipeline', ListChecks]];

  return (
    <div id="app" className={tab === 'Create' || tab === 'Projects' ? 'creating' : ''} onDragOver={e => e.preventDefault()}
      onDrop={async e => { e.preventDefault(); if (e.dataTransfer.files.length) importMedia(await window.api.dropped(e.dataTransfer.files)); }}>
      <header>
        <div className="logo"><Clapperboard size={30} /><div><b>Mark Room</b><small>AI Video Editor</small></div></div>
        {icon(Home, 'Media home', () => setTab('Media'))}
        <Menu name="File" items={[['New project', newProject], ['Import media', importMedia], ['Export MP4', exportVideo]]} />
        <input className="title" aria-label="Project name" value={title} onChange={e => setTitle(e.target.value)} />
        <span role="status">{status === 'My Project' ? '' : status}</span>
        <button className="ai-status" title="Open the Assistant" onClick={() => setTab('Assistant')}>
          <i className={assistant.active ? 'dot live' : assistant.checking ? 'dot wait' : 'dot'} />
          {assistant.label}<small>{assistant.active ? 'Active' : assistant.checking ? 'Checking…' : 'Not connected'}</small>
        </button>
        {icon(Undo2, 'Undo (Ctrl+Z)', undo)}{icon(Redo2, 'Redo (Ctrl+Y)', redo)}
        <button onClick={async () => { try { save(); await archive(); setStatus('Project saved'); } catch (e) { setStatus(e.message); } }}><Save size={16} /> Save</button>
        <button className="primary" disabled={busy} onClick={exportVideo}><Upload size={16} /> Export</button>
      </header>
      <nav>{RAIL.map(([name, Icon]) => <button key={name} title={name} className={tab === name ? 'on' : ''} onClick={() => setTab(name)}><Icon size={21} /><span>{name}</span></button>)}</nav>
      <Create visible={tab === 'Create'} ratio={ratio} setRatio={setRatio} script={script} setScript={setScript} openEditor={() => setTab('Media')} onImport={importMedia} onGenerate={(...a) => latest_.current.generateVideo(...a)} onStart={keep => latest_.current.startNew(keep)}
        onFail={id => latest_.current.openProject(id, false)} onTitle={name => latest_.current.setTitle(name)} />
      <Projects visible={tab === 'Projects'} currentId={projectId} onOpen={id => (id === projectId ? Promise.resolve() : openProject(id)).then(() => setTab('Media'))} onNew={newProject}
        onSaveCurrent={async () => { await archive(); }} onRenamed={setTitle}
        onDeleteCurrent={() => show(crypto.randomUUID(), { p: { clips: [], captions: [], audio: [], muted: {}, folders: [], library: [] }, script: null }, 'Untitled Project')} />
      <section className="left" onPointerDown={select} onDrop={e => moveTo(e, opened ?? undefined)}>
        {box && <div className="marquee" style={box} />}
        {(tab === 'Media' || tab === 'Audio') ? <>
          <h3>{tab === 'Audio' ? 'Audio' : 'Local Media'}</h3>
          <button className="drop" onClick={() => importMedia()}><Upload size={28} />Drag &amp; drop files here<small>or click to browse</small></button>
          <input type="search" placeholder="Search media…" aria-label="Search media" value={query} onChange={e => setQuery(e.target.value)} />
          {tab === 'Audio' && <label>Add sounds to<select value={track} onChange={e => setTrack(e.target.value)}><option value="sfx">Effects track</option><option value="music">Music track</option><option value="voice">Voice track</option></select></label>}
          <div className="row">
            <input aria-label="New folder name" placeholder="New folder name" value={newFolder} onChange={e => setNewFolder(e.target.value)} onKeyDown={e => e.key === 'Enter' && addFolder()} />
            <button onClick={addFolder}>+ Folder</button>
          </div>
          {chosen.length > 1 && <small>{chosen.length} highlighted. Drag any of them.</small>}
          {folderNames.includes(opened) && !query ? <>
            <div className="dir-head">
              <button onClick={() => setOpened(null)} onDrop={e => moveTo(e, undefined)} title="Back (drop clips here to take them out)">← Back</button>
              {renaming === opened
                ? <input autoFocus aria-label="Folder name" defaultValue={opened}
                    onBlur={e => { const to = e.target.value.trim() || opened; editFolder(opened, to); if (!folderNames.includes(to)) setOpened(to); }}
                    onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); }} />
                : <b>📂 {opened}</b>}
              <button title="Rename folder" onClick={() => setRenaming(opened)}>✎</button>
              <button title="Delete folder, keep its files" onClick={() => { editFolder(opened, ''); setOpened(null); }}>✕</button>
            </div>
            <div className="grid">{media.filter(f => f.folder === opened).map(card)}</div>
            {!media.some(f => f.folder === opened) && <small>Empty. Go back and drag clips onto this folder.</small>}
          </> : <div className="grid">
            {!query && [...folderNames].reverse().map(folder => {
              const inside = media.filter(f => f.folder === folder);
              return (
                <button key={folder} className="dir" title={`Open ${folder}`} onClick={() => setOpened(folder)}
                  onDragOver={e => e.currentTarget.classList.add('over')} onDragLeave={e => e.currentTarget.classList.remove('over')}
                  onDrop={e => { e.currentTarget.classList.remove('over'); moveTo(e, folder); }}>
                  <span className="pocket">
                    <span className="peek">{inside.slice(0, 3).map(f => <span key={f.path}><Thumb f={f} /></span>)}</span>
                    <span className="flap">{inside.length}</span>
                  </span>
                  <small>{folder}</small>
                </button>
              );
            })}
            {(query ? media : media.filter(f => !f.folder)).map(card)}
          </div>}
        </> : <h3>{tab}</h3>}
        {tab === 'Text' && <>
          <textarea rows="3" aria-label="Text to add" placeholder="Type your text" value={text} onChange={e => setText(e.target.value)} />
          <button className="primary" onClick={addText}>Add text at playhead</button>
          {script && <button onClick={() => addSubtitles(script.scenes)}>Make captions from script</button>}
        </>}
        {tab === 'Effects' && <>
          <p>Select a video clip on the timeline first.</p>
          <button className={selected?.fade ? 'primary' : ''} onClick={() => update({ fade: !selected.fade })}>Fade transition</button>
          {[['none', 'No filter'], ['gray', 'Black and white'], ['sepia', 'Sepia']].map(([value, label]) => (
            <button key={value} className={(selected?.filter ?? 'none') === value ? 'primary' : ''} onClick={() => update({ filter: value })}>{label}</button>
          ))}
        </>}
        {tab === 'Pipeline' && stages.map(([name, done, detail, label, action], i) => (
          <div key={name} className={done ? 'stage done' : 'stage'}>
            <b>{done ? '✓' : i + 1} {name}</b><small>{detail}</small>
            {label && <button disabled={busy} onClick={action}>{label}</button>}
          </div>
        ))}
        {tab === 'Script' && <Script script={script} setScript={setScript} />}
        <div hidden={tab !== 'AI Video'}><Studio script={script} setScript={setScript} onVideo={addGenerated} /></div>
        <div className="fill" hidden={tab !== 'Assistant'}><Assistant onStatus={setAssistant} /></div>
      </section>
      <main>
        <Preview clip={clips[index]} offset={t - startOf(index)} playing={playing} volume={volume} size={size}
          captions={captions.filter(k => t >= k.from && t < k.to)}
          onSelect={id => { setCapSel(id); setRight('Video'); }}
          onMove={(id, x, y, first) => { if (first) snapshot(); editText(id, { x, y }, false); }} />
        <div className="controls">
          {icon(SkipBack, 'Go to start', () => { setPlaying(false); setTime(0); })}
          {icon(ChevronLeft, 'Previous clip', () => pick(index - 1))}
          {icon(playing ? Pause : Play, playing ? 'Pause' : 'Play', togglePlay, 'primary')}
          {icon(ChevronRight, 'Next clip', () => pick(index + 1))}
          {icon(SkipForward, 'Go to end', () => { setPlaying(false); setTime(total); })}
          <Volume2 size={17} /><input type="range" min="0" max="1" step="0.05" aria-label="Preview volume" value={volume} onChange={e => setVolume(+e.target.value)} />
          {icon(Maximize, 'Fullscreen', () => document.getElementById('screen').requestFullscreen())}
        </div>
        <div className="under">
        <select aria-label="Aspect ratio" value={ratio} onChange={e => setRatio(e.target.value)}>{Object.keys(RATIOS).map(r => <option key={r}>{r}</option>)}</select>
        <div className="time">{clock(t)} / {clock(total)}</div>
        <label className="level">Music <meter min="-60" max="0" low="-18" high="-6" optimum="-30" value={Math.max(-60, Math.min(0, db))} />
          <small>{db > -60 ? `${db.toFixed(0)} dB` : 'silent'}</small></label>
        </div>
      </main>
      <section className="right">
        <div className="row">{['Video', 'Audio', 'Speed', 'Adjust'].map(n => <button key={n} className={right === n ? 'on' : ''} onClick={() => setRight(n)}>{n}</button>)}</div>
        {captions.filter(k => k.id === capSel).map(k => (
          <div key={k.id} className="stage">
            <label>Text<textarea id="text-content" value={k.text} onFocus={snapshot} onChange={e => editText(k.id, { text: e.target.value }, false)} /></label>
            <label>Size<input type="range" min="30" max="220" value={k.size ?? 90} onPointerDown={snapshot} onChange={e => editText(k.id, { size: +e.target.value }, false)} /></label>
            <label>Color<input type="color" value={k.color ?? '#ffffff'} onChange={e => editText(k.id, { color: e.target.value })} /></label>
            <button onClick={duplicate}>Duplicate text</button><button onClick={remove}>Delete text</button>
          </div>
        ))}
        {audio.filter(a => a.id === capSel).map(a => (
          <div key={a.id} className="stage">
            <b>{a.name}</b>
            {[['volume', 'Volume', 2], ['fadeIn', 'Fade in (s)', 5], ['fadeOut', 'Fade out (s)', 5]].map(([key, label, max]) => (
              <label key={key}>{label} <small>{a[key] ?? 0}</small><input type="range" min="0" max={max} step="0.05" value={a[key] ?? 0}
                onPointerDown={snapshot} onChange={e => editAudio(a.id, { [key]: +e.target.value }, false)} /></label>
            ))}
            <button disabled={busy} onClick={separate}>Audio separator</button>
          </div>
        ))}
        {!selected && !capSel && <p className="empty">Select a clip on the timeline to change its size, sound, speed and colour.</p>}
        {selected && !capSel && right === 'Video' && <>
          <h3>Transform</h3>
          {slider('scale', 'Scale', 0.2, 2, 0.05, 1)}{slider('x', 'Position X', -1080, 1080, 10, 0)}{slider('y', 'Position Y', -1920, 1920, 10, 0)}
          {slider('rotation', 'Rotate', -180, 180, 1, 0)}{slider('opacity', 'Opacity', 0, 1, 0.05, 1)}
          <button onClick={() => update({ flip: !selected.flip })}><FlipHorizontal size={16} /> Flip</button>
        </>}
        {selected && !capSel && right === 'Audio' && <>
          {slider('volume', 'Volume', 0, 2, 0.05, 1)}
          {selected && !selected.image && <button disabled={busy} onClick={separate}>Audio separator</button>}
        </>}
        {selected && !capSel && right === 'Speed' && slider('speed', 'Speed', 0.5, 2, 0.05, 1)}
        {selected && !capSel && right === 'Adjust' && <>
          {slider('brightness', 'Brightness', -0.5, 0.5, 0.05, 0)}{slider('contrast', 'Contrast', 0.5, 1.5, 0.05, 1)}{slider('saturation', 'Saturation', 0, 2, 0.05, 1)}
        </>}
      </section>
      <footer onDrop={e => { const items = dragged(e); if (items.length) { e.preventDefault(); e.stopPropagation(); addMany(items); } }}>
        <div className="tools">
          {icon(Undo2, 'Undo', undo)}{icon(Redo2, 'Redo', redo)}
          {icon(Scissors, 'Split at playhead (S)', split)}
          <button onClick={trim} title="Remove the part before the playhead">Trim</button>
          {icon(Copy, 'Duplicate (Ctrl+D)', duplicate)}{icon(Trash2, 'Delete (Del)', remove)}
          {icon(Type, 'Add text', () => { setTab('Text'); addText(); })}
          <button disabled={busy} onClick={separate} title="Split the selected clip into dialogue, music and effects">Audio separator</button>
          <span />
          <button onClick={() => { setTab('Audio'); importMedia(); }}><Plus size={15} /> Add audio</button>
          <button onClick={() => setZoom(1)}>Fit</button>
          {icon(Minus, 'Zoom out', () => setZoom(z => Math.max(1, z - 0.5)))}
          <input type="range" min="1" max="8" step="0.5" aria-label="Zoom" value={zoom} onChange={e => setZoom(+e.target.value)} />
          {icon(Plus, 'Zoom in', () => setZoom(z => Math.min(8, z + 0.5)))}
        </div>
        <div className="scroll"><div className="tracks" style={{ width: `${zoom * 100}%` }} onClick={e => {
          const box = e.currentTarget.querySelector('.lane').getBoundingClientRect();
          setPlaying(false); setTime(Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * total);
        }}>
          <span />
          <div className="lane ruler">{[0, 1, 2, 3, 4, 5].map(i => <span key={i} style={{ left: `${i * 18}%` }}>{clock(total * i * 0.18).replace(/^00:0?/, '')}</span>)}</div>
          <span className="name"><Type size={15} /> Text</span>
          <div className="lane">{captions.map(k => (
            <button key={k.id} className={'text' + (capSel === k.id ? ' on' : '')} style={{ left: at(k.from), width: at(k.to - k.from) }}
              onPointerDown={e => { setCapSel(k.id); drag(e, dragText(k.id)); }}
              onDoubleClick={() => { setRight('Video'); setTimeout(() => document.getElementById('text-content')?.focus()); }}>
              {handle(dragText(k.id, 'from'))}{k.text}{handle(dragText(k.id, 'to'))}</button>
          ))}</div>
          <span className="name"><Film size={18} /> Scenes</span>
          <div className="lane tall">{clips.map((c, i) => (
            <button key={i} className={'video' + (i === sel && !capSel ? ' on' : '')} style={{ left: at(startOf(i)), width: at(len(c)) }}
              onPointerDown={e => { setSel(i); setCapSel(null); drag(e, moveClip(i)); }}>
              {handle(trimClip(i, true))}<span className="frame"><Thumb f={c} /></span><span className="label">{i + 1}. {c.name.replace(/\.\w+$/, '')}</span>{handle(trimClip(i, false))}</button>
          ))}</div>
          {[['original', 'Video audio', Film], ['voice', 'Voiceover', Mic], ['music', 'Music', Music], ['sfx', 'SFX', AudioLines]].filter(([key]) => key !== 'original' || audio.some(a => a.track === key)).map(([key, name, Icon]) => [
            <button key={key} className="name" title={muted[key] ? `Turn ${name} on` : `Turn ${name} off`} onClick={e => { e.stopPropagation(); change({ muted: { ...muted, [key]: !muted[key] } }); }}>
              <Icon size={18} /> {name} <i>{muted[key] ? <EyeOff size={16} /> : <Eye size={16} />}</i></button>,
            <div key={key + 'lane'} className={`lane sound ${key}${muted[key] ? ' off' : ''}`}>{audio.filter(a => a.track === key).map(a => (
              <button key={a.id} title={a.name} className={'music' + (capSel === a.id ? ' on' : '')} style={{ left: at(a.at), width: at(len(a)) }}
                onPointerDown={e => { setCapSel(a.id); drag(e, dragAudio(a.id)); }}>
                {handle(dragAudio(a.id, 'from'))}<Wave path={a.path} start={a.start} length={a.length} />{handle(dragAudio(a.id, 'to'))}</button>
            ))}</div>
          ])}
          {!clips.length && <p className="track-hint">Your timeline is empty. Create a video, or drag clips here from Media.</p>}
          <div className="head" style={{ left: `calc(132px + (100% - 132px) * ${total ? t / total : 0})` }} />
        </div></div>
      </footer>
    </div>
  );
}
