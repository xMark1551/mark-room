import { useEffect, useState } from 'react';

export default function Projects({ visible, currentId, onOpen, onNew }) {
  const [list, setList] = useState([]);
  const [query, setQuery] = useState('');
  const refresh = () => window.api.projects('list').then(setList);
  useEffect(() => { if (visible) refresh(); }, [visible, currentId]);

  return (
    <div className="create" hidden={!visible}>
      <div className="row"><h1>Projects</h1><button className="primary" onClick={onNew}>+ New project</button></div>
      <input type="search" aria-label="Search projects" placeholder="Search projects…" value={query} onChange={e => setQuery(e.target.value)} />
      {!list.length && <p>No saved projects yet. Your work is saved here when you start a new video.</p>}
      <div className="board">{list.filter(x => x.name.toLowerCase().includes(query.toLowerCase())).map(x => (
        <article key={x.id} className="stage">
          <b>{x.name}{x.id === currentId ? ' (open now)' : ''}</b>
          <small>{new Date(x.updated).toLocaleString()} · {x.clips} clips · {x.ratio}</small>
          <button className="primary" disabled={x.id === currentId} onClick={() => onOpen(x.id)}>Open</button>
          <button disabled={x.id === currentId} onClick={async () => {
            if (window.confirm(`Delete the project ${x.name}? This cannot be undone.`)) { await window.api.projects('remove', x.id); refresh(); }
          }}>Delete</button>
        </article>
      ))}</div>
    </div>
  );
}
