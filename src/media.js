// Draws text overlays and returns their boxes, so the preview can drag them
export function drawCaption(canvas, items = []) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 1080, 1920);
  return items.map(({ id, text, x = 540, y = 1450, size = 90, color = '#ffffff' }) => {
    g.font = `900 ${size}px "Segoe UI", sans-serif`; g.textAlign = 'center';
    g.lineWidth = size / 6; g.lineJoin = 'round'; g.strokeStyle = '#000'; g.fillStyle = color;
    const lines = [''];
    for (const word of text.split(/\s+/)) {
      const i = lines.length - 1, next = lines[i] ? `${lines[i]} ${word}` : word;
      if (lines[i] && g.measureText(next).width > 1000) lines.push(word);
      else lines[i] = next;
    }
    const gap = size * 1.2;
    lines.forEach((line, i) => {
      const at = y - (lines.length - 1 - i) * gap;
      g.strokeText(line, x, at, 1000); g.fillText(line, x, at, 1000);
    });
    const width = Math.min(1000, Math.max(...lines.map(l => g.measureText(l).width)));
    return { id, x, y, left: x - width / 2, right: x + width / 2, top: y - (lines.length - 1) * gap - size, bottom: y + size * 0.3 };
  });
}
export const duration = url => new Promise(ok => {
  const v = document.createElement('video');
  v.onloadedmetadata = () => ok(v.duration); v.onerror = () => ok(0); v.src = url;
});
