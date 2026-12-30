export function drawCaption(canvas, text) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 1080, 1920);
  if (!text) return;
  g.font = '900 90px "Segoe UI", sans-serif'; g.textAlign = 'center';
  g.lineWidth = 16; g.lineJoin = 'round'; g.strokeStyle = '#000'; g.fillStyle = '#fff';
  // Wrap long captions instead of squeezing them into one line
  const lines = [''];
  for (const word of text.split(/\s+/)) {
    const i = lines.length - 1, next = lines[i] ? `${lines[i]} ${word}` : word;
    if (lines[i] && g.measureText(next).width > 1000) lines.push(word);
    else lines[i] = next;
  }
  lines.forEach((line, i) => {
    const y = 1450 - (lines.length - 1 - i) * 110;
    g.strokeText(line, 540, y, 1000); g.fillText(line, 540, y, 1000);
  });
}
export const duration = url => new Promise(ok => {
  const v = document.createElement('video');
  v.onloadedmetadata = () => ok(v.duration); v.onerror = () => ok(0); v.src = url;
});
