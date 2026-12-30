export function drawCaption(canvas, text) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 1080, 1920);
  if (!text) return;
  g.font = '900 90px "Segoe UI", sans-serif'; g.textAlign = 'center';
  g.lineWidth = 16; g.lineJoin = 'round'; g.strokeStyle = '#000'; g.fillStyle = '#fff';
  g.strokeText(text, 540, 1450, 1000); g.fillText(text, 540, 1450, 1000);
}
export const duration = url => new Promise(ok => {
  const v = document.createElement('video');
  v.onloadedmetadata = () => ok(v.duration); v.onerror = () => ok(0); v.src = url;
});
