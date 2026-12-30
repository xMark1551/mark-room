const FIELDS = ['narration', 'dialogue', 'visual', 'camera', 'animation', 'music', 'sfx', 'prompt'];
const BLANK = { duration: 5, ...Object.fromEntries(FIELDS.map(f => [f, ''])) };

export default function Script({ script, setScript }) {
  if (!script) return <p>No script yet. Describe your video to the AI assistant.</p>;
  const scenes = next => setScript({ ...script, scenes: next });
  const edit = (i, patch) => scenes(script.scenes.map((s, j) => j === i ? { ...s, ...patch } : s));
  return (
    <div className="script">
      <h3>{script.title}</h3>
      {script.scenes.map((s, i) => (
        <article key={i}>
          <h3>Scene {i + 1} <input type="number" min="1" aria-label="Seconds" value={s.duration} onChange={e => edit(i, { duration: +e.target.value })} /> s</h3>
          {FIELDS.map(f => <label key={f}>{f}<textarea rows="2" value={s[f] ?? ''} onChange={e => edit(i, { [f]: e.target.value })} /></label>)}
          <button onClick={() => scenes(script.scenes.toSpliced(i, 1))}>Remove scene</button>
        </article>
      ))}
      <button onClick={() => scenes([...script.scenes, BLANK])}>+ Add scene</button>
    </div>
  );
}
