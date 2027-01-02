import { useEffect, useState } from 'react';
import { Pencil, Type, Copy, Trash2, Film } from 'lucide-react';

export default function Projects({ visible, currentId, onOpen, onNew, onSaveCurrent, onRenamed, onDeleteCurrent }) {
  const [list, setList] = useState([]);
  const [query, setQuery] = useState('');
  const [renaming, setRenaming] = useState(null);
  const [error, setError] = useState('');
  const refresh = async () => setList(await window.api.projects('list'));
  const run = async job => { try { setError(''); await job(); await refresh(); } catch (e) { setError(e.message); } };
  // Save the open project first, so it is listed with its latest work
  useEffect(() => { if (visible) run(onSaveCurrent); }, [visible]);

  const rename = (x, name) => {
    setRenaming(null);
    if (!name || name === x.name) return;
    run(async () => { await window.api.projects('rename', { id: x.id, name }); if (x.id === currentId) onRenamed(name); });
  };
  const remove = x => {
    if (!window.confirm(`Delete the project ${x.name}? This cannot be undone.`)) return;
    run(async () => { if (x.id === currentId) onDeleteCurrent(); await window.api.projects('remove', x.id); });
  };

  return (
    <div className="create" hidden={!visible}>
      <div className="row"><h1>Projects</h1><button className="primary" onClick={onNew}>+ New project</button></div>
      <input type="search" aria-label="Search projects" placeholder="Search projects…" value={query} onChange={e => setQuery(e.target.value)} />
      {error && <p role="alert">{error}</p>}
      {!list.length && <p>No saved projects yet.</p>}
      <div className="boxes">{list.filter(x => x.name.toLowerCase().includes(query.toLowerCase())).map(x => (
        <article key={x.id} className="project">
          <button className="cover" title={`Edit ${x.name}`} onClick={() => onOpen(x.id)}>
            {!x.cover ? <Film size={28} /> : x.cover.image ? <img src={x.cover.url} alt="" /> : <video src={x.cover.url + '#t=1'} muted preload="metadata" />}
          </button>
          <div>
            {renaming === x.id
              ? <input autoFocus aria-label="Project title" defaultValue={x.name} onBlur={e => rename(x, e.target.value.trim())}
                  onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') setRenaming(null); }} />
              : <h3>{x.name}{x.id === currentId ? ' (open now)' : ''}</h3>}
            <small>{new Date(x.updated).toLocaleString()} · {x.clips} clips · {x.ratio}</small>
            <span className="actions">
              <button title="Edit" aria-label="Edit" className="primary" onClick={() => onOpen(x.id)}><Pencil size={16} /></button>
              <button title="Rename" aria-label="Rename" onClick={() => setRenaming(x.id)}><Type size={16} /></button>
              <button title="Duplicate" aria-label="Duplicate" onClick={() => run(() => window.api.projects('duplicate', x.id))}><Copy size={16} /></button>
              <button title="Delete" aria-label="Delete" onClick={() => remove(x)}><Trash2 size={16} /></button>
            </span>
          </div>
        </article>
      ))}</div>
    </div>
  );
}
