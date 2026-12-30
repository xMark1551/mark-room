import { useEffect, useRef } from 'react';
import { drawCaption } from './media.js';

const FILTERS = { gray: 'grayscale(1)', sepia: 'sepia(1)' };

export default function Preview({ clip, offset, playing, caption }) {
  const video = useRef(), canvas = useRef();
  const speed = clip?.speed ?? 1;
  useEffect(() => {
    const v = video.current;
    if (!clip || clip.image) return v.pause();
    if (v.src !== clip.url) v.src = clip.url;
    v.playbackRate = speed;
    v.volume = Math.min(1, clip.volume ?? 1);
    const want = clip.start + offset * speed;
    if (!playing || Math.abs(v.currentTime - want) > 0.3) v.currentTime = want;
    if (playing && v.paused) v.play().catch(() => {});
    if (!playing) v.pause();
  }, [clip, offset, playing]);
  useEffect(() => drawCaption(canvas.current, caption), [caption]);
  // Fade in and out over half a second, same as the export
  const fade = clip?.fade ? Math.max(0, Math.min(1, offset / 0.5, (clip.length / speed - offset) / 0.5)) : 1;
  const style = clip && { transform: `scale(${clip.scale ?? 1}) rotate(${clip.rotation ?? 0}deg)`,
    opacity: (clip.opacity ?? 1) * fade, filter: FILTERS[clip.filter] };
  return (
    <div id="screen">
      <div id="frame">
        <video ref={video} style={style} hidden={!clip || clip.image} />
        {clip?.image && <img src={clip.url} style={style} alt="" />}
        <canvas ref={canvas} width="1080" height="1920" />
      </div>
    </div>
  );
}
