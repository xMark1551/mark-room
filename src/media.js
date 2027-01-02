// Draws text overlays and returns their boxes, so the preview can drag them
export function drawCaption(canvas, items = []) {
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  g.clearRect(0, 0, W, H);
  return items.map(({ id, text, x = W / 2, y = Math.round(H * 0.76), size = 90, color = '#ffffff' }) => {
    g.font = `900 ${size}px "Segoe UI", sans-serif`; g.textAlign = 'center';
    g.lineWidth = size / 6; g.lineJoin = 'round'; g.strokeStyle = '#000'; g.fillStyle = color;
    const lines = [''];
    for (const word of text.split(/\s+/)) {
      const i = lines.length - 1, next = lines[i] ? `${lines[i]} ${word}` : word;
      if (lines[i] && g.measureText(next).width > (W - 80)) lines.push(word);
      else lines[i] = next;
    }
    const gap = size * 1.2;
    lines.forEach((line, i) => {
      const at = y - (lines.length - 1 - i) * gap;
      g.strokeText(line, x, at, (W - 80)); g.fillText(line, x, at, (W - 80));
    });
    const width = Math.min((W - 80), Math.max(...lines.map(l => g.measureText(l).width)));
    return { id, x, y, left: x - width / 2, right: x + width / 2, top: y - (lines.length - 1) * gap - size, bottom: y + size * 0.3 };
  });
}
export const duration = url => new Promise(ok => {
  const v = document.createElement('video');
  v.onloadedmetadata = () => ok(v.duration); v.onerror = () => ok(0); v.src = url;
});

// An SVG shown through an image cannot run scripts or load anything from outside
export async function svgToPng(svg, [width, height], index) {
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  try { await img.decode(); } catch { throw new Error(`The drawing for scene ${index + 1} is broken. Click Create again.`); }
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  canvas.getContext('2d').drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/png');
}
