import { useEffect, useRef, useState } from 'react';
import { Folder, Film, FileText, Search, Plus, MoreHorizontal, Sparkles } from 'lucide-react';

const ago = time => {
  const minutes = Math.max(0, Math.round((Date.now() - time) / 60000));
  if (minutes < 60) return minutes ? `${minutes} min ago` : 'just now';
  return minutes < 1440 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1440)} d ago`;
};
const TABS = [['All', Folder, () => true], ['Videos', Film, x => x.clips > 0], ['Drafts', FileText, x => !x.clips]];

export default function Projects({ visible, currentId, onOpen, onNew, onSaveCurrent, onRenamed, onDeleteCurrent }) {
  const [list, setList] = useState([]);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('All');
  const [sort, setSort] = useState('new');
  const [renaming, setRenaming] = useState(null);
  const [error, setError] = useState('');
  const search = useRef();
  const refresh = async () => setList(await window.api.projects('list'));
  const run = async job => { try { setError(''); await job(); await refresh(); } catch (e) { setError(e.message); } };
  // Save the open project first, so it is listed with its latest work
  useEffect(() => { if (visible) run(onSaveCurrent); }, [visible]);
  useEffect(() => {
    if (!visible) return;
    const key = e => { if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); search.current.focus(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [visible]);

  const rename = (x, name) => {
    setRenaming(null);
    if (!name || name === x.name) return;
    run(async () => { await window.api.projects('rename', { id: x.id, name }); if (x.id === currentId) onRenamed(name); });
  };
  const remove = x => {
    if (!window.confirm(`Delete the project ${x.name}? This cannot be undone.`)) return;
    run(async () => { if (x.id === currentId) onDeleteCurrent(); await window.api.projects('remove', x.id); });
  };
  const filter = TABS.find(t => t[0] === tab)[2];
  const shown = list.filter(x => filter(x) && x.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : b.updated - a.updated);

  return (
    <div className="projects" hidden={!visible}>
      <div className="pbar">
        <div className="tabs">{TABS.map(([name, Icon, test]) => (
          <button key={name} className={tab === name ? 'sel' : ''} onClick={() => setTab(name)}><Icon size={16} /> {name} <small>{list.filter(test).length}</small></button>
        ))}</div>
        <label className="search"><Search size={17} />
          <input ref={search} aria-label="Search projects" placeholder="Search projects" value={query} onChange={e => setQuery(e.target.value)} /><kbd>Ctrl K</kbd></label>
        <select aria-label="Sort projects" value={sort} onChange={e => setSort(e.target.value)}><option value="new">Newest first</option><option value="name">By name</option></select>
        <button className="primary" onClick={onNew}><Plus size={18} /> Create new</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!shown.length && <p className="empty">Nothing here yet.</p>}
      <div className="pgrid">{shown.map(x => (
        <article key={x.id} className="pcard">
          <button className="thumb" title={`Open ${x.name}`} onClick={() => onOpen(x.id)}>
            {!x.cover ? <span><Sparkles size={26} />New idea</span> : x.cover.image ? <img src={x.cover.url} alt="" /> : <video src={x.cover.url + '#t=1'} muted preload="metadata" />}
            <b className="badge">{x.id === currentId ? 'Open now' : x.clips ? 'Ready' : 'Draft'}</b>
            <b className="badge ratio">{x.ratio}</b>
          </button>
          <div className="info">
            <span className="badge">{x.clips ? 'Video' : 'Draft'}</span>
            {renaming === x.id
              ? <input autoFocus aria-label="Project title" defaultValue={x.name} onBlur={e => rename(x, e.target.value.trim())}
                  onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') setRenaming(null); }} />
              : <h3>{x.name}</h3>}
            <small>{x.clips ? `${x.clips} clips` : 'No clips yet'}</small>
            <small>Edited {ago(x.updated)}</small>
            <div className="foot">
              <button onClick={() => onOpen(x.id)}>{x.clips ? 'Open' : 'Continue'} →</button>
              <details onMouseLeave={e => { e.currentTarget.open = false; }} onClick={e => { if (e.target.closest('div')) e.currentTarget.open = false; }}>
                <summary aria-label="More actions"><MoreHorizontal size={18} /></summary>
                <div>
                  <button onClick={() => setRenaming(x.id)}>Rename</button>
                  <button onClick={() => run(() => window.api.projects('duplicate', x.id))}>Duplicate</button>
                  <button onClick={() => remove(x)}>Delete</button>
                </div>
              </details>
            </div>
          </div>
        </article>
      ))}</div>
    </div>
  );
}
