// Short instructions keep token use low: the kit draws the common things, so the AI writes only a few calls per scene.
const BLOCKY = ['minecraft', 'roblox', 'low-poly', 'ps2', 'sims'];

export const planPrompt = (prompt, ratio, look, files) => [
  `Plan a ${ratio} video. Do not draw anything yet. Call set_script once with title, characters (name and a one-line look: skin, hair, shirt and pants colours) and at most 8 scenes. Give each scene only duration, narration (one short sentence), visual (place, who is there, what they do, one or two sentences) and camera. Follow any length the request names. Reply with one sentence.`,
  look && `Visual style: ${look.name}.`,
  ...files.map(f => f.text !== undefined ? `<reference file="${f.name}">\n${f.text}\n</reference>`
    : `Uploaded file "${f.name}". ${f.audio ? 'You cannot hear it.' : 'Look at it once with view_media if it matters. To show it as a scene, add image: its exact file name to that scene.'}`),
  `Request: ${prompt}`
].filter(Boolean).join('\n\n');

const KIT = shape => `Each code is the body of (ctx, t, W, H, d, k) and draws the frame at t seconds of a d second scene. Use the kit k first; it already animates. Use ctx only for props the kit lacks.
x and y are 0..1 of the frame, sizes are 0..1 of frame HEIGHT, y is the bottom/feet.
k.cam(x,y,zoom) call first, can move with k.ease; k.ease(from,to,t0,t1)
k.bg({sky:[top,bottom],ground,horizon}); k.sun(x,y,s,color); k.cloud(x,y,s); k.tree(x,y,s,{leaf,blocky}); k.house(x,y,s,{wall,roof})
k.box(x,y,w,h,color,round); k.oval(x,y,w,h,color)
k.person(x,y,s,{skin,hair,shirt,pants,cape,dir:1|-1,walk,talk,wave,mood:'happy'|'sad'|'angry'|'shock'|'sleep',armL,armR,tilt,rot,shape}) s is about 0.35; arms in degrees
Always pass shape:'${shape}' to k.person. Example: k.cam(0.5,0.5,k.ease(1,1.2,0,d));k.bg();k.tree(0.2,0.75,0.3);k.person(k.ease(0.1,0.6,0,d),0.85,0.35,{shirt:'#e11',walk:t<d,shape:'${shape}'});
Fill the frame, put the action in the middle, change poses over time, no captions, no randomness. Keep each code under 1500 characters and each character's colours the same everywhere.`;

export function drawPrompt(script, indexes, ratio, look, note, sound) {
  const shape = look?.name === 'stick-figure' ? 'stick' : BLOCKY.includes(look?.name) ? 'blocky' : 'round';
  const taste = look?.text.match(/## Taste[\s\S]*?(?=\n## |$)/)?.[0] ?? '';
  const scenes = indexes.map(index => { const { duration, narration, visual, camera } = script.scenes[index]; return { index, duration, narration, visual, camera }; });
  const starts = script.scenes.map((_, i) => script.scenes.slice(0, i).reduce((s, x) => s + Number(x.duration), 0));
  return [
    `Animate these scenes of "${script.title}" (${ratio}) with ONE animate_scenes call that holds all of them. If it returns errors, resend only the failed scenes.`,
    KIT(shape),
    look && `Style: ${look.name}. ${look.description}\n${taste}`.slice(0, 1400) + '\nTake only the look from this. No brand logos or characters.',
    `Characters: ${JSON.stringify(script.characters ?? [])}`,
    `Scenes: ${JSON.stringify(scenes)}`,
    note && `Current code of this scene:\n${script.scenes[indexes[0]].code ?? 'none'}\nChange only this: ${note}`,
    sound && `Then call add_music once and add_sfx once, timed in seconds from the start of the video. Scenes start at ${starts.join(', ')}.`,
    'Reply with one short sentence.'
  ].filter(Boolean).join('\n\n');
}
