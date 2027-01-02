// Ready-made drawing kit for AI scenes, loaded inside the locked-down stage.
// x and y are 0..1 of the frame; sizes are 0..1 of the frame height. One call draws a whole animated thing.
window.makeKit = (ctx, t, W, H) => {
  const X = v => v * W, Y = v => v * H, S = v => v * H, rad = a => a * Math.PI / 180;
  const box = (x, y, w, h, color, r = 0) => { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
  const oval = (x, y, rx, ry, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2); ctx.fill(); };
  const at = (x, y, draw, angle = 0, flip = 1) => { ctx.save(); ctx.translate(x, y); ctx.rotate(rad(angle)); ctx.scale(flip, 1); draw(); ctx.restore(); };
  return {
    // Smooth value from a to b between times t0 and t1
    ease: (a, b, t0, t1) => { const p = Math.min(1, Math.max(0, (t - t0) / (t1 - t0))); return a + (b - a) * p * p * (3 - 2 * p); },
    cam: (x = 0.5, y = 0.5, zoom = 1) => { ctx.translate(W / 2, H / 2); ctx.scale(zoom, zoom); ctx.translate(-X(x), -Y(y)); },
    bg: ({ sky = ['#7ec8ff', '#dff3ff'], ground = '#6abf5b', horizon = 0.72 } = {}) => {
      const g = ctx.createLinearGradient(0, 0, 0, Y(horizon)); g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]);
      // Drawn wider than the frame, so camera moves never show an edge
      ctx.fillStyle = g; ctx.fillRect(-W, -H, W * 3, H * 3); ctx.fillStyle = ground; ctx.fillRect(-W, Y(horizon), W * 3, H * 2);
    },
    box: (x, y, w, h, color, round = 0) => box(X(x) - S(w) / 2, Y(y) - S(h), S(w), S(h), color, S(round)),
    oval: (x, y, w, h, color) => oval(X(x), Y(y), S(w) / 2, S(h) / 2, color),
    sun: (x, y, s, color = '#ffd84d') => { oval(X(x), Y(y), S(s) * 0.8, S(s) * 0.8, color + '44'); oval(X(x), Y(y), S(s) / 2, S(s) / 2, color); },
    cloud: (x, y, s, color = '#ffffff') => { const cx = X(x) + S(0.006) * t; [[-0.45, 0, 0.3], [0, -0.14, 0.42], [0.45, 0, 0.32]].forEach(([a, b, r]) => oval(cx + S(s * a), Y(y) + S(s * b), S(s * r), S(s * r * 0.75), color)); },
    tree: (x, y, s, { leaf = '#3f9d4b', blocky } = {}) => at(X(x), Y(y), () => {
      const u = S(s); box(-u * 0.07, -u * 0.45, u * 0.14, u * 0.45, '#8a5a34');
      if (blocky) box(-u * 0.3, -u, u * 0.6, u * 0.6, leaf); else { oval(-u * 0.16, -u * 0.58, u * 0.22, u * 0.2, leaf); oval(u * 0.16, -u * 0.58, u * 0.22, u * 0.2, leaf); oval(0, -u * 0.76, u * 0.26, u * 0.24, leaf); }
    }, Math.sin(t * 1.3 + x * 9) * 1.5),
    house: (x, y, s, { wall = '#f0c98b', roof = '#b5483a' } = {}) => at(X(x), Y(y), () => {
      const u = S(s); box(-u / 2, -u * 0.6, u, u * 0.6, wall); ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(-u * 0.6, -u * 0.6); ctx.lineTo(0, -u); ctx.lineTo(u * 0.6, -u * 0.6); ctx.fill();
      box(-u * 0.1, -u * 0.34, u * 0.2, u * 0.34, '#7a4a2b'); box(-u * 0.38, -u * 0.46, u * 0.18, u * 0.18, '#bfe6ff'); box(u * 0.2, -u * 0.46, u * 0.18, u * 0.18, '#bfe6ff');
    }),
    // y is the feet. The walk cycle, blinking and mouth are animated for you.
    person: (x, y, s, o = {}) => {
      const { skin = '#f2bd8f', hair = '#4a2f1d', shirt = '#3b82f6', pants = '#334155', dir = 1, walk, talk, mood = 'happy', shape = 'round', rot = 0, cape } = o;
      const u = S(s), stick = shape === 'stick', r = shape === 'blocky' ? 0 : u * 0.06, step = walk ? Math.sin(t * 9) : 0;
      const limb = (px, py, length, width, color, angle, tip) => at(px, py, () => {
        box(-width / 2, 0, width, length, color, stick ? width / 2 : r); if (tip && !stick) box(-width / 2, length - width * 0.9, width, width * 0.9, tip, r);
      }, angle);
      const g = stick ? 0 : 1, lean = stick ? 12 : 0, w = stick ? u * 0.03 : u * 0.1, ink = '#222222', body = stick ? ink : shirt;
      at(X(x), Y(y) - Math.abs(step) * u * 0.02 + (walk ? 0 : Math.sin(t * 2.4) * u * 0.004), () => {
        if (cape) { ctx.fillStyle = cape; ctx.beginPath(); ctx.moveTo(-u * 0.12, -u * 0.66); ctx.lineTo(u * 0.12, -u * 0.66); ctx.lineTo(-u * 0.1, -u * 0.18); ctx.lineTo(-u * (0.36 + Math.sin(t * 5) * 0.04), -u * 0.2); ctx.fill(); }
        limb(-u * 0.07 * g, -u * 0.35, u * 0.35, w * 1.15, stick ? ink : pants, lean + step * 28, ink); limb(u * 0.07 * g, -u * 0.35, u * 0.35, w * 1.15, stick ? ink : pants, -lean - step * 28, ink);
        limb(-u * 0.16 * g, -u * 0.64, u * 0.3, w, body, o.armL ?? 8 + lean * 2 - step * 30, skin);
        stick ? box(-w / 2, -u * 0.68, w, u * 0.36, ink, w / 2) : box(-u * 0.16, -u * 0.68, u * 0.32, u * 0.36, shirt, r);
        limb(u * 0.16 * g, -u * 0.64, u * 0.3, w, body, o.wave ? -150 + Math.sin(t * 10) * 18 : o.armR ?? -8 - lean * 2 + step * 30, skin);
        at(0, -u * 0.84, () => {
          const q = u * 0.17;
          if (stick) { oval(0, 0, q, q, ink); oval(0, 0, q * 0.86, q * 0.86, '#ffffff'); }
          else { box(-q, -q, q * 2, q * 2, skin, shape === 'blocky' ? 0 : q * 0.85); box(-q * 1.04, -q * 1.1, q * 2.08, q * 0.65, hair, shape === 'blocky' ? 0 : q * 0.5); }
          const shut = mood === 'sleep' || t % 3.2 < 0.12, eye = mood === 'shock' ? 0.2 : 0.13;
          for (const e of [-0.28, 0.48]) {
            shut ? box(q * (e - 0.14), q * 0.02, q * 0.28, q * 0.07, ink) : oval(q * e, q * 0.02, q * eye, q * eye * 1.25, ink);
            if (mood === 'angry') at(q * e, -q * 0.28, () => box(-q * 0.2, 0, q * 0.4, q * 0.09, ink), e < 0 ? 22 : -22);
          }
          if (talk || mood === 'shock') oval(q * 0.1, q * 0.5, q * 0.22, q * (talk ? 0.06 + 0.16 * Math.abs(Math.sin(t * 11)) : 0.24), '#7a1f1f');
          else { ctx.strokeStyle = ink; ctx.lineWidth = q * 0.09; ctx.beginPath(); mood === 'sad' || mood === 'angry' ? ctx.arc(q * 0.1, q * 0.72, q * 0.26, Math.PI * 1.2, Math.PI * 1.8) : ctx.arc(q * 0.1, q * 0.36, q * 0.28, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); }
        }, Math.sin(t * 1.9) * 2 + (o.tilt ?? 0));
      }, rot, dir < 0 ? -1 : 1);
    }
  };
};
