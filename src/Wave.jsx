import { useEffect, useState } from 'react';

const cache = new Map();

// The part of the file's waveform that this clip plays
export default function Wave({ path, start, length }) {
  const [peaks, setPeaks] = useState([]);
  useEffect(() => {
    if (!cache.has(path)) cache.set(path, window.api.wave(path));
    cache.get(path).then(setPeaks).catch(() => {});
  }, [path]);
  if (!peaks.length) return null;
  const count = Math.min(600, Math.max(2, Math.round(length * 20)));
  // Looping music repeats its peaks
  const bars = Array.from({ length: count }, (_, i) => peaks[Math.floor((start + i / count * length) * 20) % peaks.length] || 0);
  return (
    <svg className="wave" viewBox={`0 0 ${count} 100`} preserveAspectRatio="none" aria-hidden="true">
      <path d={bars.map((p, i) => `M${i + 0.5} ${50 - Math.max(2, p * 46)}V${50 + Math.max(2, p * 46)}`).join('')} />
    </svg>
  );
}
