// Makes original music and sound effects as WAV files, from what the AI asks for. No samples or downloads.
const { app, ipcMain } = require('electron');
const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const SR = 44100, TAU = Math.PI * 2;

const hz = midi => 440 * 2 ** ((midi - 69) / 12);
const tri = p => 2 * Math.abs(2 * (p - Math.floor(p + 0.5))) - 1;
const limit = (v, min, max, fallback) => Number.isFinite(+v) ? Math.min(max, Math.max(min, +v)) : fallback;

function add(buffer, at, seconds, wave, volume, attack = 0.01) {
  const from = Math.round(at * SR), n = Math.round(seconds * SR);
  for (let i = 0; i < n && from + i < buffer.length; i++) {
    const t = i / SR;
    buffer[from + i] += wave(t) * volume * Math.min(1, t / attack, (seconds - t) / Math.min(0.08, seconds / 2));
  }
}

function music({ seconds, bpm, chords, melody }) {
  const out = new Float32Array(Math.round(limit(seconds, 1, 600, 20) * SR)), beat = 60 / limit(bpm, 50, 180, 100);
  const names = (Array.isArray(chords) && chords.length ? chords : ['C', 'Am', 'F', 'G']).slice(0, 32).map(String);
  const notes = (Array.isArray(melody) ? melody : []).slice(0, 256).map(n => limit(n, 0, 96, 0));
  const length = out.length / SR;
  for (let bar = 0, t = 0; t < length; bar++, t += beat * 4) {
    const [, letter = 'C', accidental = '', minor = ''] = names[bar % names.length].match(/^([A-G])([#b]?)(m(?!aj))?/) ?? [];
    const root = 48 + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[letter] + (accidental === '#' ? 1 : accidental ? -1 : 0);
    for (const step of [0, minor ? 3 : 4, 7]) add(out, t, beat * 4, s => Math.sin(TAU * hz(root + step) * s), 0.09, 0.15);
    for (let b = 0; b < 4; b++) add(out, t + b * beat, beat * 0.8, s => Math.sin(TAU * hz(root - 12) * s) * Math.exp(-3 * s), 0.25);
  }
  // Melody notes are half a beat each; 0 is a rest
  for (let i = 0, t = 0; notes.length && t < length; i++, t += beat / 2) {
    const note = notes[i % notes.length];
    if (note) add(out, t, beat / 2, s => tri(hz(note) * s) * Math.exp(-4 * s), 0.16);
  }
  for (let i = 0, n = Math.min(out.length, SR * 2); i < n; i++) out[out.length - 1 - i] *= i / n;
  return out;
}

const noise = () => Math.random() * 2 - 1;
const sweep = (from, to, d) => t => Math.sin(TAU * (from * t + (to - from) * t * t / (2 * d)));
const SFX = {
  pop: [0.12, t => sweep(300, 900, 0.12)(t) * Math.exp(-25 * t)],
  click: [0.05, t => noise() * Math.exp(-120 * t)],
  ding: [1, t => (Math.sin(TAU * 1318 * t) + 0.5 * Math.sin(TAU * 2637 * t)) / 1.5 * Math.exp(-4 * t)],
  boing: [0.6, t => Math.sin(TAU * 220 * t + 6 * Math.sin(TAU * 12 * t)) * Math.exp(-5 * t)],
  whoosh: [0.6, t => noise() * Math.sin(Math.PI * t / 0.6) ** 3 * 0.6],
  impact: [0.7, t => (sweep(160, 40, 0.7)(t) + noise() * Math.exp(-30 * t)) / 2 * Math.exp(-6 * t)],
  explosion: [1.5, t => (noise() + sweep(90, 30, 1.5)(t)) / 2 * Math.exp(-3 * t)],
  footstep: [0.15, t => (noise() * 0.4 + Math.sin(TAU * 90 * t)) * Math.exp(-35 * t)],
  rise: [1, t => sweep(200, 1200, 1)(t) * t * 0.5],
  fail: [0.9, t => tri((t < 0.3 ? 392 : t < 0.6 ? 370 : 349) * t) * 0.6]
};

ipcMain.handle('synth', (_, job) => {
  let samples;
  if (job.type === 'music') samples = music(job);
  else {
    if (!Object.hasOwn(SFX, job.type)) throw new Error(`Unknown sound effect. Use one of: ${Object.keys(SFX).join(', ')}`);
    const [seconds, wave] = SFX[job.type];
    samples = new Float32Array(Math.round(seconds * SR));
    add(samples, 0, seconds, wave, 0.7, 0.002);
  }
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  [[16, 16], [20, 1], [22, 1], [32, 2], [34, 16]].forEach(([at, v]) => at === 16 ? wav.writeUInt32LE(v, at) : wav.writeUInt16LE(v, at));
  wav.writeUInt32LE(SR, 24); wav.writeUInt32LE(SR * 2, 28); wav.write('data', 36); wav.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  const dir = path.join(app.getPath('userData'), 'generated');
  fs.mkdirSync(dir, { recursive: true });
  const name = `${job.type === 'music' ? 'Music' : job.type}.wav`, file = path.join(dir, `${Date.now()}-${name}`);
  fs.writeFileSync(file, wav);
  return { path: file, url: pathToFileURL(file).href, name, audio: true, max: samples.length / SR };
});
