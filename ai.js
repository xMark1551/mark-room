// AI providers. Runs in the main process only, so API keys never reach the UI.
const { app, ipcMain, safeStorage } = require('electron');
const fs = require('fs'), path = require('path');

const DEFAULTS = { claude: 'claude-sonnet-5-6', gemini: 'gemini-flash-latest', openai: '', ollama: 'llama3.2' };
const file = () => path.join(app.getPath('userData'), 'ai.json');
const read = () => { try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { return { provider: 'gemini', models: {}, keys: {} }; } };

async function post(url, headers, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body), signal: AbortSignal.timeout(600000) });
  if (!r.ok) throw new Error(`${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

// Each provider takes (model, key, system, user) and returns JSON text
const providers = {
  claude: async (model, key, system, user) => {
    const r = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      { model, max_tokens: 16000, system, messages: [{ role: 'user', content: user }] });
    if (r.stop_reason === 'max_tokens') throw new Error('The script was cut off. Ask for a shorter video.');
    return r.content.filter(b => b.type === 'text').map(b => b.text).join('');
  },
  gemini: async (model, key, system, user) => (await post(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    { 'x-goog-api-key': key },
    { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { responseMimeType: 'application/json' } }
  )).candidates?.[0]?.content?.parts?.map(p => p.text).join(''),
  openai: async (model, key, system, user) => (await post('https://api.openai.com/v1/chat/completions',
    { authorization: `Bearer ${key}` },
    { model, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }
  )).choices?.[0]?.message?.content,
  ollama: async (model, _, system, user) => (await post('http://127.0.0.1:11434/api/chat', {},
    { model, stream: false, format: 'json', messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }
  )).message?.content
};

const SYSTEM = `You write video scripts. Reply with JSON only:
{"title":"","characters":[{"name":"","description":""}],"scenes":[{"duration":5,"narration":"","dialogue":"","visual":"","camera":"","animation":"","music":"","sfx":"","prompt":""}]}
duration is in seconds and the durations add up to the requested length. prompt is a self-contained image/video generation prompt
that repeats each visible character's appearance. Write narration and dialogue in the requested language.`;

const settings = () => {
  const s = read();
  return { provider: s.provider, models: { ...DEFAULTS, ...s.models }, hasKey: { claude: !!s.keys.claude, gemini: !!s.keys.gemini, openai: !!s.keys.openai } };
};

ipcMain.handle('ai:settings', settings);
ipcMain.handle('ai:save', (_, { provider, model, key }) => {
  if (!providers[provider]) throw new Error('Unknown provider');
  const s = read();
  s.provider = provider;
  s.models[provider] = String(model).trim();
  if (key) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('This computer cannot encrypt the key.');
    s.keys[provider] = safeStorage.encryptString(key.trim()).toString('base64');
  }
  fs.writeFileSync(file(), JSON.stringify(s));
  return settings();
});
ipcMain.handle('ai:script', async (_, request) => {
  const s = read(), provider = s.provider, model = s.models[provider] || DEFAULTS[provider];
  if (!model) throw new Error('Enter a model name in AI settings.');
  if (provider !== 'ollama' && !s.keys[provider]) throw new Error('Add your API key in AI settings.');
  const key = s.keys[provider] && safeStorage.decryptString(Buffer.from(s.keys[provider], 'base64'));
  const text = await providers[provider](model, key, SYSTEM, JSON.stringify(request));
  const script = JSON.parse(String(text).trim().replace(/^```(json)?|```$/g, '').trim());
  if (!Array.isArray(script.scenes) || !script.scenes.length) throw new Error('The AI returned no scenes. Try again.');
  return script;
});

module.exports = { key: provider => { const saved = read().keys[provider]; return saved && safeStorage.decryptString(Buffer.from(saved, 'base64')); } };
