import { useEffect, useRef } from 'react';
import { drawCaption } from './media.js';

const FILTERS = { gray: 'grayscale(1)', sepia: 'sepia(1)' };

export default function Preview({ clip, offset, playing, captions, onSelect, onMove, volume, size: [W, H] }) {
  const video = useRef(), canvas = useRef(), boxes = useRef([]);
  const speed = clip?.speed ?? 1;
  useEffect(() => {
    const v = video.current;
    if (!clip || clip.image) return v.pause();
    if (v.src !== clip.url) v.src = clip.url;
    v.playbackRate = speed;
    v.volume = Math.min(1, (clip.volume ?? 1) * volume);
    const want = clip.start + offset * speed;
    if (!playing || Math.abs(v.currentTime - want) > 0.3) v.currentTime = want;
    if (playing && v.paused) v.play().catch(() => {});
    if (!playing) v.pause();
  }, [clip, offset, playing, volume]);
  useEffect(() => { boxes.current = drawCaption(canvas.current, captions); });
  // Drag text directly on the picture
  function grab(e) {
    const r = canvas.current.getBoundingClientRect(), k = W / r.width;
    const px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k;
    const hit = [...boxes.current].reverse().find(b => px >= b.left && px <= b.right && py >= b.top && py <= b.bottom);
    if (!hit) return;
    onSelect(hit.id);
    let first = true;
    const move = m => {
      onMove(hit.id, Math.round(hit.x + (m.clientX - e.clientX) * k), Math.round(hit.y + (m.clientY - e.clientY) * k), first);
      first = false;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', () => window.removeEventListener('pointermove', move), { once: true });
  }
  // Fade in and out over half a second, same as the export
  const fade = clip?.fade ? Math.max(0, Math.min(1, offset / 0.5, (clip.length / speed - offset) / 0.5)) : 1;
  const style = clip && { transform: `translate(${(clip.x ?? 0) / W * 100}%, ${(clip.y ?? 0) / H * 100}%) scaleX(${clip.flip ? -1 : 1}) scale(${clip.scale ?? 1}) rotate(${clip.rotation ?? 0}deg)`,
    opacity: (clip.opacity ?? 1) * fade, filter: `brightness(${1 + (clip.brightness ?? 0)}) contrast(${clip.contrast ?? 1}) saturate(${clip.saturation ?? 1}) ${FILTERS[clip.filter] ?? ''}` };
  return (
    <div id="screen">
      <div id="frame" style={{ aspectRatio: `${W} / ${H}`, '--ratio': W / H }}>
        <video ref={video} style={style} hidden={!clip || clip.image} />
        {clip?.image && <img src={clip.url} style={style} alt="" />}
        <canvas ref={canvas} width={W} height={H} onPointerDown={grab} />
      </div>
    </div>
  );
}
