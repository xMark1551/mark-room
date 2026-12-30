import { useEffect, useRef } from 'react';
import { drawCaption } from './media.js';

export default function Preview({ clip, offset, playing, caption }) {
  const video = useRef(), canvas = useRef();
  useEffect(() => {
    const v = video.current;
    if (!clip || clip.image) return v.pause();
    if (v.src !== clip.url) v.src = clip.url;
    const want = clip.start + offset;
    if (!playing || Math.abs(v.currentTime - want) > 0.3) v.currentTime = want;
    if (playing && v.paused) v.play().catch(() => {});
    if (!playing) v.pause();
  }, [clip, offset, playing]);
  useEffect(() => drawCaption(canvas.current, caption), [caption]);
  return (
    <div id="screen">
      <video ref={video} hidden={!clip || clip.image} />
      {clip?.image && <img src={clip.url} alt="" />}
      <canvas ref={canvas} width="1080" height="1920" />
    </div>
  );
}
