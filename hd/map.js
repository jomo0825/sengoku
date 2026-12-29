// 天下之卷 Pixi 高解析地圖小樣：地圖、選國、出兵。規則只取最簡單的兵力比較，數值和 SNES 版同一份（data.js）
{
const W = 1536, H = 864, D = DATA, N = 16, $ = s => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, DONE = D.lords.map((_, c) => c);     // 已有高解析立繪的大名
const keep = []; const { Application, Container, Sprite, Texture, Graphics, TilingSprite, MeshPlane, Text, Assets, Rectangle, DisplacementFilter } = PIXI;
const hex = c => c[0] << 16 | c[1] << 8 | c[2], mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), rnd = (a, b) => a + Math.random() * (b - a), adj = (a, b) => D.adj[a] >> b & 1;
const Z = () => Array(N).fill(0);
let own = [...D.own], sol = [...D.sol], trn = [...D.trn], agr = [...D.agr], com = [...D.com], cst = [...D.cst], loy = Z(), gold = Z(), rice = Z(), acted = Z(), year = 1560, season = 0, wars = 0, kills = 0, me = 0, decks = D.lords.map(() => []), cur = 8, mode = 'idle', busy = false;
// 立繪先載：和地圖同時開始下載，全部解碼好才開放選擇
let got_ = 0; const bar = p => { $('#enter').textContent = `載入中… ${Math.round(p * 100)}%`; }, HERO = D.lords.map((_, c) => { const i = new Image(); i.decoding = 'sync'; i.alt = D.clans[c] + D.lords[c]; i.src = `img/lord${c}.webp`; $('#heroes').append(i); return i; }), heroes = Promise.all(HERO.map(i => i.decode().catch(() => {}).then(() => bar(++got_ / 11))));
let packed = null; window.claude?.hot?.snapshot?.(() => packed?.());
const saved = window.claude?.hot?.data;

// ---------- 按鈕手感：先看到凹下去、金光從指尖散開，0.13 秒後才執行 ----------
// 不靠瀏覽器的 click：手指稍微滑動、按鈕正在滑入時，手機都不會送 click，看起來就像按不下去。改成自己看「按在哪個鈕、放開時有沒有離開」
let held = null, queued = null, lastUp = -1e4; const PRESS = 130, downs = new Map();
const usable = b => { const d = document.querySelector('dialog[open]'); return b.isConnected && !b.disabled && b.getClientRects().length > 0 && !b.closest('[inert],.off,[hidden]') && (!d || d.contains(b) && !d.classList.contains('out')); };
function fire(b) {
  if (!usable(b)) return; if (held) { if (held !== b) queued = b; return; } held = b; try { wake(); } catch (e) { console.error(e); }          // 前一個還在凹下去：記著，等一下接著按
  const no = b.getAttribute('aria-disabled') === 'true'; b.classList.remove('tap', 'nope'); void b.offsetWidth; b.classList.add(no ? 'nope' : 'tap');
  setTimeout(() => { held = null; const q = queued; queued = null; if (usable(b)) b.click(); if (q) fire(q); }, PRESS); setTimeout(() => b.classList.remove('tap', 'nope'), 480);
}
// 瀏覽器說按到的是外框，但手指底下明明有按鈕：照座標把它找出來
const under = e => { const t = e.target; return t.closest?.('button') ?? (t.nodeType === 1 && t.tagName !== 'CANVAS' ? [...t.querySelectorAll('button')].find(b => { const r = b.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom && usable(b); }) : null); };
addEventListener('pointerdown', e => { const b = under(e); if (!b || b.disabled || e.button > 0) return; const r = b.getBoundingClientRect(); b.style.setProperty('--px', `${e.clientX - r.left}px`); b.style.setProperty('--py', `${e.clientY - r.top}px`); downs.set(e.pointerId, { b, x: e.clientX, y: e.clientY }); }, true);
addEventListener('pointerup', e => { const d = downs.get(e.pointerId); if (!d) return; downs.delete(e.pointerId); lastUp = performance.now(); const r = d.b.getBoundingClientRect(), m = 16; if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 30 || e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m) fire(d.b); }, true);
addEventListener('pointercancel', e => downs.delete(e.pointerId), true);
addEventListener('click', e => { const b = e.target.closest?.('button'); if (!b || !e.isTrusted) return; e.preventDefault(); e.stopImmediatePropagation(); if (performance.now() - lastUp > 700 || !e.detail) fire(b); }, true);          // 只剩鍵盤和輔助工具的 click

// ---------- 聲音：CC0 的真實錄音混成（make_sound.py），打包在 sound.js ----------
let ac, out, muted = false; const buf = {};
function wake() {
  if (!ac) { ac = new AudioContext(); const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 6; lim.attack.value = .002; lim.release.value = .16; out = ac.createGain(); out.gain.value = muted ? 0 : .95; out.connect(lim).connect(ac.destination);
    for (const k in SOUND) { const b = Uint8Array.from(atob(SOUND[k]), c => c.charCodeAt(0)); ac.decodeAudioData(b.buffer, v => buf[k] = v, () => {}); delete SOUND[k]; } }
  if (ac.state !== 'running') ac.resume(); bgm.go();
}
addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
// 播一個錄音；loop 的會傳回 { to(音量, 秒), stop(秒) }
function play(k, { v = 1, t = 0, rate = 1, pan = 0, loop = false, at = 0, fade = 0 } = {}) {
  if (!ac || !buf[k]) return { to() {}, stop() {} }; const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner?.() ?? ac.createGain(), n = ac.currentTime + t; s.buffer = buf[k]; s.playbackRate.value = rate; s.loop = loop; if (loop) { s.loopStart = .03; s.loopEnd = s.buffer.duration - .03; } if (p.pan) p.pan.value = pan; g.gain.setValueAtTime(fade ? 0 : v, n); if (fade) g.gain.linearRampToValueAtTime(v, n + fade); s.connect(g).connect(p).connect(out); s.start(n, at); (play.log ??= []).push(k);
  const to = (x, sec) => { const c = ac.currentTime; g.gain.cancelScheduledValues(c); g.gain.setValueAtTime(g.gain.value, c); g.gain.linearRampToValueAtTime(x, c + sec); }; return { to, stop(sec = .3) { to(0, sec); s.stop(ac.currentTime + sec + .05); } };
}
// 背景音樂：bgm/*.js 事先在背景載好；新歌準備好了舊歌才淡出，換歌不留空白。解碼後的聲音只留正在放的那一首
const LOUD = { title: 1, battle: .82, spring: .88, summer: .86, autumn: .95, winter: .95 }, bgm = { want: null, now: null, node: null, files: {}, load(k) { return window.BGM?.[k] ? Promise.resolve() : bgm.files[k] ??= new Promise(r => { const e = document.createElement('script'); e.src = `bgm/${k}.js`; e.onload = r; e.onerror = () => { delete bgm.files[k]; e.remove(); r(); }; document.head.append(e); }); },
  drop(fade) { const o = bgm.node; bgm.node = null; if (o) { const c = ac.currentTime; o.g.gain.cancelScheduledValues(c); o.g.gain.setValueAtTime(o.g.gain.value, c); o.g.gain.linearRampToValueAtTime(0, c + fade); o.s.stop(c + fade + .05); } },
  async warm(k) { await bgm.load(k); const v = window.BGM?.[k]; if (!v || bgm.hot?.k === k) return; const C = window.OfflineAudioContext ?? window.webkitOfflineAudioContext, b = await new C(2, 1, ac?.sampleRate ?? 48000).decodeAudioData(Uint8Array.from(atob(v[1]), c => c.charCodeAt(0)).buffer).catch(() => null); if (b) bgm.hot = { k, b }; },          // 先解碼好，按下去就能立刻出聲
  async go(fade = 1) {
    if (!ac || bgm.now === bgm.want) return; const k = bgm.now = bgm.want; if (!k) return bgm.drop(fade); if (bgm.node?.k === k) return;
    await bgm.load(k); const v = window.BGM?.[k]; if (bgm.now !== k) return; const hot = bgm.hot?.k === k && bgm.hot.b; bgm.hot = null; const b = hot || v && await ac.decodeAudioData(Uint8Array.from(atob(v[1]), c => c.charCodeAt(0)).buffer).catch(() => null); if (bgm.now !== k) return; bgm.drop(fade); if (!b) return;
    const s = ac.createBufferSource(), g = ac.createGain(), c = ac.currentTime; s.buffer = b; s.loop = true; s.loopStart = .25 + (v[2] ?? 0); s.loopEnd = .25 + v[0]; g.gain.setValueAtTime(0, c); g.gain.linearRampToValueAtTime(LOUD[k], c + .08); s.connect(g).connect(out); s.start(c, .25); bgm.node = { s, g, k, c };
  }, at: k => ac?.state === 'running' && bgm.node?.k === k ? ac.currentTime - bgm.node.c - (ac.outputLatency || ac.baseLatency || 0) : -1, /* 耳朵現在聽到這首歌的第幾秒；沒在放是 -1 */ play(k, fade) { bgm.want = k; return bgm.go(fade); }, again(k) { if (ac && bgm.now === k) { bgm.drop(.3); bgm.now = null; } return bgm.play(k); } };
const lag = () => new Promise(r => setTimeout(r, Math.min(260, ((ac?.outputLatency || ac?.baseLatency) ?? 0) * 1000)));          // 手機喇叭會慢一點才出聲，畫面等它
const drum = (t = 0, v = 1, rate = 1) => play('taiko', { t, v: v * .9, rate }), pick = (k, n, o) => play(k + (Math.random() * n | 0), o);

// ---------- 畫布上現畫的小圖 ----------
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d', { willReadFrequently: true }), w, h); return c; };
const glowTex = Texture.from(canvas(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(.35, '#fff8'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));
const slashTex = Texture.from(canvas(160, 40, g => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 34); g.quadraticCurveTo(80, -22, 160, 30); g.quadraticCurveTo(80, 4, 0, 34); g.fill(); }));
const petalTex = Texture.from(canvas(16, 16, g => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(8, 8, 7, 4, .6, 0, 7); g.fill(); }));
const cloudTex = [3, 8, 15].map(k => Texture.from(canvas(420, 180, g => { g.filter = 'blur(14px)'; g.fillStyle = '#fff'; for (let i = 0; i < 11; i++) { const a = Math.sin(k * 7.1 + i * 2.3) * .5 + .5, b = Math.sin(k * 3.7 + i * 5.1) * .5 + .5; g.beginPath(); g.ellipse(80 + a * 260, 80 + b * 40, 38 + b * 44, 18 + a * 20, 0, 0, 7); g.fill(); } })));
const wrap = (n, f) => canvas(n, n, g => { for (const x of [-n, 0, n]) for (const y of [-n, 0, n]) { g.save(); g.translate(x, y); f(g); g.restore(); } }), blobs = Array.from({ length: 60 }, () => [Math.random() * 256, Math.random() * 256, 14 + Math.random() * 26, Math.random() * 255 | 0, Math.random() * 255 | 0]);
const swellTex = Texture.from(wrap(256, g => { for (const [x, y, r, a, b] of blobs) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${a},${b},128,.7)`); q.addColorStop(1, `rgba(${a},${b},128,0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); } })); swellTex.source.addressMode = 'repeat';
const dashes = Array.from({ length: 34 }, () => [Math.random() * 512, Math.random() * 512, 8 + Math.random() * 22, .15 + Math.random() * .4]), glintTex = Texture.from(wrap(512, g => { g.lineCap = 'round'; for (const [x, y, l, a] of dashes) { g.strokeStyle = `rgba(190,220,255,${a})`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 4, x + l, y + 1); g.stroke(); } }));

(async () => {
  const app = new Application(); await app.init({ background: '#123f8e', resizeTo: $('#view'), preference: 'webgl', antialias: true, autoDensity: true, resolution: Math.min(devicePixelRatio || 1, 2) }); $('#view').append(app.canvas); app.canvas.setAttribute('aria-label', '十六國地圖');
  Assets.setPreferences({ preferWorkers: false, preferCreateImageBitmap: false });
  const files = ['sea.webp', 'land_spring.webp', 'prov.png', 'ashigaru.webp', 'ashigaru_dye.png', 'castle.webp', 'keep.webp', 'crests.png'].map(f => 'img/' + f), tex = await Assets.load(files, p => $('#hint').textContent = `載入中… ${Math.round(p * 100)}%`), pic = f => tex['img/' + f], raw = f => pic(f).source.resource;
  for (const f of ['castle.webp', 'keep.webp', 'land_spring.webp', 'sea.webp']) pic(f).source.autoGenerateMipmaps = true;                                      // 縮小時才不會閃爍
  const crest = (c, color, n = 128) => canvas(n, n, g => { g.drawImage(raw('crests.png'), c * 128, 0, 128, 128, 0, 0, n, n); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, n, n); }), DARK = [0, 2, 9], ink = c => DARK.includes(c) ? '#1c1424' : '#fff', mon = D.color.map((_, c) => crest(c, '#f1cf7c').toDataURL());
  const flagTex = D.color.map((c, i) => { const v = Texture.from(canvas(150, 104, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, 0); [0, .22, .45, .7, 1].forEach((t, k) => q.addColorStop(t, `rgb(${mix(c, k & 1 ? [255, 255, 255] : [20, 10, 30], k & 1 ? .16 : .2)})`)); g.fillStyle = q; g.fillRect(0, 0, w, h); g.strokeStyle = '#0006'; g.lineWidth = 3; g.strokeRect(0, 0, w, h); g.drawImage(crest(i, ink(i)), 28, 5, 94, 94); })); v.source.autoGenerateMipmaps = true; return v; });
  const portrait = (img, c) => { const has = DONE.includes(c), src = has ? `img/lord${c}.webp` : mon[c]; img.parentNode.classList.toggle('mon', !has); if (img.getAttribute('src') !== src) img.src = src; };

  // ---------- 圖層 ----------
  const world = new Container(), layer = () => world.addChild(new Container()); app.stage.addChild(world);
  const sea = layer(), land = layer(), tint = layer(), lines = layer(), shade = layer(), glow = layer(), ground = layer(), units = layer(), names = layer(), night = layer(), fx = layer(), sky = layer(), air = layer(); units.sortableChildren = true;
  const water = sea.addChild(new Container()), swell = sea.addChild(new Sprite(swellTex)), glint = sea.addChild(new TilingSprite({ texture: glintTex, width: W, height: H })); swell.renderable = false; swell.scale.set(1.6); glint.blendMode = 'add'; if (!calm) water.filters = [new DisplacementFilter({ sprite: swell, scale: 9 })]; water.filterArea = new Rectangle(0, 0, W, H);
  // 四季：同一條海岸線的四組地圖，換季時淡入
  const SEASON = [['春', 'sea.webp', 'land_spring.webp'], ['夏', 'sea_summer.webp', 'land_summer.webp'], ['秋', 'sea_autumn.webp', 'land_autumn.webp'], ['冬', 'sea_winter.webp', 'land_winter.webp']]; let turn = 0;
  const lay = async (s, ms) => {
    const id = ++turn, t = await Assets.load(SEASON[s].slice(1).map(f => 'img/' + f)); if (id !== turn) return; season = s; $('#date').textContent = `${year} 年 ${SEASON[s][0]}`;
    const add = [[water, 1], [land, 2]].map(([l, i]) => { const x = t['img/' + SEASON[s][i]]; x.source.autoGenerateMipmaps = true; const v = l.addChild(new Sprite(x)); v.alpha = 0; return v; });
    await tween(ms, k => add.forEach(v => v.alpha = k)); add.forEach(v => { const l = v.parent; if (l) while (l.children[0] !== v) l.children[0].destroy(); });
  };

  // 各國的色塊、內側光邊、暗幕：由一張遮罩圖拆出來
  const mask = new Image(); mask.src = 'img/prov.png'; await mask.decode(); let px; canvas(W, H, g => { g.drawImage(mask, 0, 0); px = g.getImageData(0, 0, W, H).data; });
  const at = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? -1 : px[((y | 0) * W + (x | 0)) * 4] / 15 - 1;
  const box = Array.from({ length: N }, () => [W, H, 0, 0]); for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const k = at(x, y); if (k >= 0) { const b = box[k]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + 2); b[3] = Math.max(b[3], y + 2); } }
  const prov = box.map(([x0, y0, x1, y1], k) => {
    const w = x1 - x0, h = y1 - y0, fill = canvas(w, h, g => { const im = g.createImageData(w, h), d = im.data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, j = ((y + y0) * W + x + x0) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = px[j] / 15 - 1 === k ? px[j + 1] : 0; } g.putImageData(im, 0, 0); });
    const solid = canvas(w, h, g => { const im = fill.getContext('2d').getImageData(0, 0, w, h); for (let i = 3; i < im.data.length; i += 4) if (im.data[i]) im.data[i] = 255; g.putImageData(im, 0, 0); });
    const rim = r => canvas(w, h, g => { const inv = canvas(w + 40, h + 40, q => { q.fillStyle = '#fff'; q.fillRect(0, 0, w + 40, h + 40); q.globalCompositeOperation = 'destination-out'; q.drawImage(solid, 20, 20); }); g.filter = `blur(${r}px)`; g.drawImage(inv, -20, -20); if (r > 4) g.drawImage(inv, -20, -20); g.filter = 'none'; g.globalCompositeOperation = 'destination-in'; g.drawImage(solid, 0, 0); });
    const mk = (c, l, blend) => { const s = new Sprite(Texture.from(c)); s.position.set(x0, y0); if (blend) s.blendMode = blend; return l.addChild(s); };
    const o = { fill: mk(fill, tint, 'multiply'), solid, x0, y0, rim: mk(rim(1.3), lines), dark: mk(solid, shade), glow: mk(rim(11), glow, 'add') }; o.dark.tint = 0x060a1c; o.dark.alpha = 0; o.glow.alpha = 0; o.dim = 0; return o;
  });
  const tone = c => hex(mix(D.color[c], [255, 255, 255], .12)), paint = p => { prov[p].fill.tint = tone(own[p]); prov[p].rim.tint = 0xe9bf62; }; for (let p = 0; p < N; p++) paint(p);

  // 城、旗、名字
  const city = D.names.map((n, p) => {
    const c = new Container(), big = D.cst[p] >= 60, k = new Sprite(pic(big ? 'keep.webp' : 'castle.webp')), px_ = big ? 40 : 28; c.position.set(D.x[p], D.y[p]); c.zIndex = D.y[p]; k.anchor.set(.5, .86); k.scale.set(big ? .33 : .225); const pole = new Graphics().rect(px_, -74, 2.6, 78).fill(0x6a4018).rect(px_, -74, 1, 78).fill(0xb07a3a).circle(px_ + 1.3, -76, 3).fill(0xf0c24c);
    const f = new MeshPlane({ texture: flagTex[own[p]], verticesX: 9, verticesY: 3 }); f.position.set(px_ + 2, -72); f.scale.set(.3); const base = Float32Array.from(f.geometry.getBuffer('aPosition').data);
    const t = new Text({ text: n, style: { fontFamily: '"Noto Serif TC", serif', fontWeight: '900', fontSize: 40, fill: '#fff', stroke: { color: '#120c18', width: 10, join: 'round' } } }); t.anchor.set(.5, 0); t.scale.set(.6); t.position.set(D.x[p] - (p === 15 ? 47 : 0), D.y[p] + (p === 15 ? 4 : 13)); names.addChild(t);
    c.addChild(k, pole, f); units.addChild(c); return { c, k, f, base, t };
  });
  const cursor = ground.addChild(new Container()), ring = cursor.addChild(new Graphics().ellipse(0, 0, 54, 26).stroke({ color: 0x1a0f08, width: 9 }).ellipse(0, 0, 54, 26).stroke({ color: 0xffd766, width: 5 }));

  // 雲與影子、飄落物
  const clouds = Array.from({ length: 7 }, (_, i) => { const t = cloudTex[i % 3], s = shade.addChild(new Sprite(t)), c = sky.addChild(new Sprite(t)), o = { s, c, x: rnd(-300, W), y: rnd(-60, H - 80), v: rnd(.12, .3) }; s.tint = 0; s.alpha = .16; c.alpha = .3; c.scale.set(rnd(.8, 1.3)); s.scale.copyFrom(c.scale); return o; });
  const FALL = [[0xffc4d8, 34, .5, .9], [0xffffff, 0, 0, 0], [0xf08030, 30, .6, 1.1], [0xffffff, 80, .45, .6]], motes = Array.from({ length: 80 }, () => { const m = air.addChild(new Sprite(petalTex)); m.anchor.set(.5); return Object.assign(m, { px: rnd(0, W), py: rnd(0, H), s: rnd(.5, 1.1), q: rnd(0, 6) }); });

  // ---------- 鏡頭 ----------
  const cam = { x: W / 2, y: H / 2, z: 1, shake: 0 }; let fit = 1;
  const clampCam = () => { const w = app.screen.width / fit / cam.z / 2, h = app.screen.height / fit / cam.z / 2; cam.x = w * 2 > W ? W / 2 : Math.max(w, Math.min(W - w, cam.x)); cam.y = h * 2 > H ? H / 2 : Math.max(h, Math.min(H - h, cam.y)); };
  const resize = () => { fit = Math.max(app.screen.width / W, app.screen.height / H); clampCam(); };
  app.renderer.on('resize', resize); app.resize(); resize();

  // ---------- 動畫小工具 ----------
  const jobs = new Set(); let speed = 1, now = 0;
  const tween = (ms, f) => new Promise(r => { let t = 0; const j = dt => { t = Math.min(1, t + dt / ms); try { f(t); } catch (e) { console.error(e); t = 1; } if (t === 1) { jobs.delete(j); r(); } }; jobs.add(j); }), wait = ms => tween(ms, () => {}), ease = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
  const look = (x, y, z, ms) => { const a = { ...cam }; return tween(calm ? 1 : ms, t => { t = ease(t); cam.x = a.x + (x - a.x) * t; cam.y = a.y + (y - a.y) * t; cam.z = a.z + (z - a.z) * t; clampCam(); }); };
  const puff = (x, y, o = {}) => { const s = fx.addChild(new Sprite(o.tex || glowTex)); s.anchor.set(.5); s.position.set(x, y); s.tint = o.tint ?? 0xd8c090; if (o.add) s.blendMode = 'add'; const a = o.a ?? .5, z = o.z ?? .3, vx = o.vx ?? rnd(-10, 10), vy = o.vy ?? -14, g = o.g ?? 0; s.rotation = o.r ?? 0; s.scale.set(z); s.alpha = a; tween(o.ms ?? 700, t => { s.position.set(x + vx * t, y + vy * t + g * t * t); s.scale.set(z * (1 + t * (o.grow ?? 1))); s.alpha = a * (1 - t); if (t === 1) s.destroy(); }); };

  // ---------- 小兵：背旗與甲冑染成各家顏色，斗笠和袖子保持原色 ----------
  const troop = {};
  const dye = canvas(1680, 400, g => g.drawImage(raw('ashigaru_dye.png'), 0, 0)).getContext('2d').getImageData(0, 0, 1680, 400).data, mid = [0, 1, 2, 3].map(f => { let x = 0, y = 0, n = 0; for (let v = 0; v < 180; v++) for (let u = f * 420; u < f * 420 + 420; u++) if (dye[(v * 1680 + u) * 4] > 128) { x += u; y += v; n++; } return [x / n, y / n]; });
  const soldierTex = c => troop[c] ??= (() => { const cv = canvas(1680, 400, g => { g.drawImage(raw('ashigaru.webp'), 0, 0); const im = g.getImageData(0, 0, 1680, 400), d = im.data, k = D.color[c]; for (let i = 0; i < d.length; i += 4) { const w = dye[i] / 255; if (w) { const l = Math.min(1.15, (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 205); for (let j = 0; j < 3; j++) d[i + j] += (k[j] * l - d[i + j]) * w; } } g.putImageData(im, 0, 0); mid.forEach(([x, y]) => g.drawImage(crest(c, ink(c)), x - 17, y - 30, 34, 34)); }), src = Texture.from(cv).source; src.autoGenerateMipmaps = true; src.updateMipmaps?.(); return [0, 1, 2, 3].map(i => new Texture({ source: src, frame: new Rectangle(i * 420, 0, 420, 400) })); })();
  const soldier = (c, x, y, dir) => { const s = units.addChild(new Sprite(soldierTex(c)[0])); s.anchor.set(150 / 420, .99); s.size_ = .185; s.dir = dir; s.scale.set(s.size_ * dir, s.size_); s.position.set(x, y); s.zIndex = y; s.k = rnd(0, 4); s.c = c; return s; };
  const step = (s, x, y) => { const f = (now / 150 + s.k) | 0; s.texture = soldierTex(s.c)[[1, 0, 2, 0][f & 3]]; s.position.set(x, y - (f & 1) * 2.5); s.zIndex = y; };

  // ---------- 合戰 ----------
  const TACT = ['火計', '伏兵', '鼓舞', '偵察', '援軍', '斷糧', '鐵砲', '工兵'], give = c => decks[c].length < 6 && decks[c].push(Math.random() * 8 | 0);
  const battle = makeBattle({ app, D, PIXI, soldierTex, glowTex, slashTex, puffTex: Texture.from(canvas(128, 128, g => { for (let i = 0; i < 9; i++) { const x = 64 + Math.cos(i * 2.4) * 22 * (i > 0), y = 64 + Math.sin(i * 2.4) * 20 * (i > 0), q = g.createRadialGradient(x, y, 0, x, y, 34); q.addColorStop(0, '#ffffff66'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } })), tween, wait, play, drum, pick, rnd, calm, world, setSpeed: v => speed = v, fit: () => { app.resize(); resize(); } }); app.renderer.on('resize', () => battle.layout());

  // ---------- 出兵 ----------
  const go = e => { e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }, say = s => { const h = $('#hint'), same = h.textContent === s; h.textContent = s; h.hidden = !s; if (!same) go(h); };
  const wipe = async f => { $('#veil').className = 'on'; await new Promise(r => setTimeout(r, calm ? 0 : 430)); f(); requestAnimationFrame(() => $('#veil').className = ''); };          // 一筆濃墨刷過去，換畫面
  const show = (el, ms) => { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); return wait(ms); };
  async function cutin(c, word, flip, dead) { const e = $('#cut'); e.classList.toggle('dead', !!dead); e.style.setProperty('--c', `rgb(${mix(D.color[c], [30, 10, 20], .35)})`); e.classList.toggle('flip', !!flip); portrait(e.querySelector('img'), c); e.querySelector('span').textContent = D.clans[c] + D.lords[c]; e.querySelector('strong').textContent = word; drum(0, 1); drum(.24, .75, 1.08); drum(.48, 1.1, .92); if (dead) { drum(.95, 1.2, .7); play('clash2', { v: .3, t: .93, rate: .7 }); drum(1.4, 1.4, .6); play('clash5', { v: .35, t: 1.38, rate: .6 }); } await show(e, dead ? 2900 : 1500); e.classList.remove('on'); }
  const power = (n, t) => (n >> 2) * (50 + t) / 25, count = c => own.filter(v => v === c).length, rn = n => Math.random() * n | 0, near = p => D.names.map((_, q) => q).filter(q => adj(p, q));
  const add = (a, p, v, cap = 999) => { const o = a[p]; a[p] = Math.max(0, Math.min(cap, o + v)); return a[p] - o; }, join = (p, n, t) => { n = Math.min(n, 999 - sol[p]); if (n <= 0) return; trn[p] = Math.round((sol[p] * trn[p] + n * t) / (sol[p] + n)); sol[p] += n; };
  const banner = s => { $('#banner').textContent = s; show($('#banner'), 0); }, center = (p, z = 1, ms = 500) => look(D.x[p], D.y[p], z, ms);
  // 城上跳出的數字
  function pop(p, text, color = '#fff', dy = 0) { const t = air.addChild(new Text({ text, style: { fontFamily: '"Noto Sans TC","Noto Serif TC",sans-serif', fontWeight: '900', fontSize: 60, fill: color, stroke: { color: '#120a0c', width: 13, join: 'round' } } })), z = Math.max(.42, 21 / 60 / (fit * cam.z)); t.anchor.set(.5); return tween(1700, k => { t.position.set(D.x[p], D.y[p] - 62 + dy - 34 * Math.min(1, k * 1.8)); t.scale.set(z * (k < .1 ? .5 + k * 6 : 1.1 - Math.min(.1, (k - .1) * .8))); t.alpha = k > .75 ? (1 - k) * 4 : 1; if (k === 1) t.destroy(); }); }
  const burst = (p, tint, n = 14, up = -70) => { for (let i = 0; i < n; i++) puff(D.x[p] + rnd(-34, 34), D.y[p] + rnd(-16, 14), { tint, a: .8, z: rnd(.08, .2), vx: rnd(-16, 16), vy: rnd(up, up * .3), ms: rnd(600, 1200), add: 1, grow: .4 }); };
  const squad = (p, thrust, ms = 1200) => { const v = [-1, 0, 1].map(i => { const s = soldier(own[p], D.x[p] - 30 + i * 30, D.y[p] + 34 + (i & 1) * 8, 1); s.alpha = 0; return s; }); return tween(ms, t => v.forEach((s, i) => { s.alpha = Math.min(1, t * 6, (1 - t) * 6); s.texture = soldierTex(s.c)[thrust ? Math.sin(now / 110 + i) > 0 ? 3 : 0 : 0]; if (t === 1) s.destroy(); })); };

  // ---------- 出兵：玩家參戰就進卡牌合戰，別家互打只在地圖上走一趟 ----------
  let go_ = 0;
  async function attack(a, b, sent) {
    const at_ = own[a], foe = own[b], mine = at_ === me, big = mine || foe === me, ta = trn[a], A = { x: D.x[a], y: D.y[a] }, B = { x: D.x[b], y: D.y[b] }, dir = B.x >= A.x ? 1 : -1; let got = ''; mode = 'march'; clearReach(); sol[a] -= sent; rice[a] = Math.max(0, rice[a] - Math.floor(sent / 5)); acted[a] = 1; refresh();
    const dist = Math.hypot(B.x - A.x, B.y - A.y), nx = -(B.y - A.y) / dist, ny = (B.x - A.x) / dist, bow = Math.min(46, dist * .16) * (dir > 0 ? -1 : 1), M = { x: (A.x + B.x) / 2 + nx * bow, y: (A.y + B.y) / 2 + ny * bow }, pt = t => ({ x: (1 - t) ** 2 * A.x + 2 * t * (1 - t) * M.x + t * t * B.x, y: (1 - t) ** 2 * A.y + 2 * t * (1 - t) * M.y + t * t * B.y }), zoom = app.screen.width < 700 ? 1.7 : 2.1;
    if (big) { play('horn_go', { v: .85 }); say(mine ? '' : `${D.clans[at_]}軍 ${sent} 人攻向 ${D.names[b]}！`); await Promise.all([cutin(at_, mine ? '出陣！' : '來襲！', !mine), wait(500).then(() => look(M.x, M.y - 20, zoom, 1000))]); } else { say(`${D.clans[at_]}軍進攻${D.names[b]}…`); await center(b, 1, 450); }
    const road = ground.addChild(new Graphics()), stop = Math.max(.35, 1 - 92 / dist), n = big ? Math.max(6, Math.min(12, Math.round(sent / 22) * 3)) : 3, m = big ? Math.max(3, Math.min(9, Math.round(sol[b] / 11))) : 3;
    tween(700, t => { road.clear(); for (let q = 0; q < t; q += 15 / dist) { const p = pt(q); road.circle(p.x, p.y, 5).fill({ color: 0x1a0c08, alpha: .8 }).circle(p.x, p.y, 3).fill(mine ? 0xffe08a : 0xff8a6a); } });
    const men = Array.from({ length: n }, (_, i) => Object.assign(soldier(at_, A.x, A.y, dir), { row: i / 3 | 0, col: i % 3 - 1, lag: (i / 3 | 0) * (34 / dist) })), guard = Array.from({ length: m }, (_, i) => { const s = soldier(foe, B.x, B.y, -dir); s.hx = B.x - dir * (14 + (i / 3 | 0) * 31) + rnd(-4, 4); s.hy = B.y + 28 + (i % 3 - 1) * 25; return s; }); let dust = 0, cry = 0; const walk = big ? 1700 + dist * 9 : 900 + dist * 4, feet = play('march', { v: big ? .75 : .5, loop: true }); drum(0, big ? .8 : .55); await lag();
    guard.forEach(s => tween(big ? 700 : 350, t => { step(s, B.x + (s.hx - B.x) * t, B.y + (s.hy - B.y) * t); if (t === 1) s.texture = soldierTex(foe)[0]; }));
    go_ = 1; await tween(walk, t => { men.forEach(s => { const q = Math.max(0, t * (stop + n / 3 * 34 / dist) - s.lag), p = pt(Math.min(stop - s.row * 32 / dist, q)); s.alpha = Math.min(1, q * 14); step(s, p.x + s.col * 11 * -dir, p.y + s.col * 24 + 16); }); if (now - dust > 90) { dust = now; const s = men[rn(n)]; if (s.alpha === 1) puff(s.x, s.y, { tint: 0xcdb084, a: .45, z: .12, ms: 800 }); } if (big && !cry && (1 - t) * walk < 1000) { cry = 1; play('charge', { v: 1 }); drum(0, 1, .9); } }); feet.stop(.4);
    const o = { ac: at_, dc: foe, n: sent, m: sol[b], ta, td: rice[b] ? trn[b] : trn[b] >> 1, cst: cst[b], place: D.names[b], deckA: decks[at_], deckD: decks[foe], side: mine ? 0 : 1, starve: !rice[b] }; let r;
    if (big) { wars++; bgm.play('battle', .8); await wait(450); r = await battle.fight(o); bgm.play(TUNE[season]); Object.assign(cam, { x: B.x, y: B.y - 20, z: zoom }); clampCam(); }
    else { r = battle.sim(o); let hit = 0; await tween(900, () => { men.concat(guard).forEach(s => s.texture = soldierTex(s.c)[Math.sin(now / 90 + s.k * 5) > 0 ? 3 : 0]); if (now - hit > 160) { hit = now; const x = B.x - dir * 50 + rnd(-20, 20), y = B.y + rnd(-26, 20); puff(x, y, { tex: slashTex, a: 1, z: .4, r: rnd(-1, 1), vx: 0, vy: 0, ms: 180, add: 1, tint: 0xffffff }); pick('clash', 8, { v: .22 }); } }); }
    const win = r.win;
    if (win) {
      own[b] = at_; sol[b] = Math.max(1, r.a); trn[b] = Math.min(100, ta + 4); loy[b] = Math.floor(loy[b] * 2 / 3); cst[b] -= cst[b] >> 2; acted[b] = 1; if (rn(2) && give(at_)) got = TACT[decks[at_].at(-1)];
      const s = men, h = s.map(v => [v.x, v.y]); guard.forEach(v => tween(300, t => v.alpha = 1 - t)); s.forEach((v, i) => tween(650, t => { step(v, h[i][0] + (B.x - h[i][0]) * t, h[i][1] + (B.y - h[i][1]) * t); v.alpha = 1 - Math.max(0, t - .7) / .3; })); await wait(big ? 450 : 200); await conquer(b, at_); if (big) { banner(mine ? `攻下${D.names[b]}！` : `${D.names[b]}失守…`); drum(0, 1.1); drum(.3, .9); } else say(`${D.names[b]}落入${D.clans[at_]}之手。`);
    } else {
      if (r.a > 0) join(a, r.a, ta); sol[b] = Math.max(1, r.d); add(trn, b, 3, 100); cst[b] -= cst[b] >> 3; if (big) { banner(mine ? `${D.names[b]}久攻不下…` : `守住了${D.names[b]}！`); drum(.1, 1, .8); drum(.8, .9, .7); if (!mine) play('victory', { v: .8 }); }
      men.forEach(s => { const h = [s.x, s.y]; s.scale.x *= -1; tween(big ? 1400 : 700, t => { step(s, h[0] + (A.x - h[0]) * t, h[1] + (A.y - h[1]) * t); s.alpha = 1 - Math.max(0, t - .7) / .3; }); });
    }
    await wait(big ? win ? 1900 : 1600 : 700); if (win && !count(foe)) { if (mine) kills++; if (big) await center(b, 1, 300); if (foe === me) lost = [D.names[b], at_]; else await cutin(foe, '滅亡', true, true); } tween(300, t => { road.alpha = 1 - t; if (t === 1) road.destroy(); }); if (big) await center(b, 1, 700); [...men, ...guard].forEach(s => s.destroy()); if (big) $('#banner').classList.remove('on'); refresh();
    return { win, got };
  }
  async function conquer(p, c) {                                        // 新主人的顏色從城往外擴散
    const o = prov[p], s = tint.addChild(new Sprite(o.fill.texture)), g = tint.addChild(new Graphics().circle(0, 0, 100).fill(0xffffff)), ring = fx.addChild(new Graphics().circle(0, 0, 100).stroke({ color: 0xfff0b0, width: 8 })); s.position.copyFrom(o.fill.position); s.blendMode = 'multiply'; s.tint = tone(c); g.position.set(D.x[p], D.y[p]); ring.position.copyFrom(g.position); ring.blendMode = 'add'; ring.scale.y = .7; s.mask = g; const old = o.fill, r = Math.max(o.fill.width, o.fill.height) / 90;
    city[p].f.texture = flagTex[c]; for (let i = 0; i < 26; i++) puff(D.x[p], D.y[p] - 20, { tex: petalTex, tint: [hex(D.color[c]), 0xffffff, 0xf0c24c][i % 3], a: 1, z: .7, vx: rnd(-150, 150), vy: rnd(-150, -40), g: 170, ms: 1300, grow: 0, r: rnd(0, 6) });
    const white = glow.addChild(new Sprite(Texture.from(o.solid))); white.position.copyFrom(o.fill.position); white.blendMode = 'add'; await tween(900, t => { const k = ease(t) * r + .01; g.scale.set(k); ring.scale.set(k, k * .8); ring.alpha = 1 - t; white.alpha = .7 * (1 - t); old.alpha = 1 - t * .9; }); s.mask = null; s.destroy(); g.destroy(); ring.destroy(); white.destroy(); old.alpha = 1; paint(p);
  }
  // ---------- 內政 ----------
  const TUNE = ['spring', 'summer', 'autumn', 'winter'];
  const SPAN = ['春', '夏', '秋', '冬'], PRICE = [12, 9, 24, 15], dlg = $('#sheet');
  // 選項或滑桿的小視窗；取消會得到 null
  const sheet = ({ title, text = '', opts, fields, note, ok = '確定', card }) => new Promise(done => {
    let res = null; const el = (t, o = {}) => Object.assign(document.createElement(t), o), f = el('form', { method: 'dialog' }), hint = el('p', { className: 'note' }), val = {}, upd = () => { hint.textContent = note ? note(val) : ''; hint.hidden = !note; }; f.append(el('h3', { textContent: title })); if (card != null) { const i = el('i', { className: 'face' }); i.style.setProperty('--i', card); f.append(i); } if (text) f.append(el('p', { textContent: text }));
    (opts || []).forEach((o, i) => { const b = el('button', { type: 'button', className: 'opt', disabled: !!o.off }); b.append(el('b', { textContent: o.name }), el('span', { textContent: o.off || o.sub })); b.onclick = () => { res = i; shut(); }; f.append(b); });
    (fields || []).forEach(d => { val[d.key] = d.val; const l = el('label'), out_ = el('output', { textContent: d.val }), s = el('input', { type: 'range', min: 0, max: d.max, value: d.val }); s.setAttribute('aria-label', d.name); s.oninput = () => { val[d.key] = +s.value; out_.textContent = s.value; upd(); }; l.append(el('span', { textContent: d.name }), s, out_); f.append(l); }); f.append(hint);
    const row = el('div', { className: 'row' }), no = el('button', { type: 'button', className: 'chip', textContent: fields || opts ? '返回' : '關閉' }); no.onclick = shut; row.append(no); if (fields || ok && !opts && card == null) { const y = el('button', { type: 'button', className: 'big', textContent: ok }); y.onclick = () => { res = fields ? val : true; shut(); }; row.append(y); } f.append(row); [...f.children].forEach((e, i) => e.style.setProperty('--n', i)); dlg.replaceChildren(f); upd(); dlg.onclose = () => done(res); dlg.show();          // 不用 showModal：Chrome 關掉它之後，偶爾忘了讓底下的按鈕恢復可點（亮著卻按不到）
  });
  const shut = () => { if (dlg.classList.contains('out')) return; dlg.classList.add('out'); setTimeout(() => { dlg.classList.remove('out'); dlg.close(); }, calm ? 0 : 150); };
  document.addEventListener('keydown', e => { if (!dlg.open) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } }, true); document.addEventListener('focusin', e => { if (dlg.open && !dlg.contains(e.target)) dlg.querySelector('input,button')?.focus(); });
  const poor = (p, n) => gold[p] < n ? `金不夠，需要 ${n}` : '';
  const done1 = (p, text, name, v, color, tint) => { acted[p] = 1; refresh(); say(`${D.names[p]}：${name}${v >= 0 ? '提升了' : '下降'} ${Math.abs(v)}`); burst(p, tint); pop(p, `${text} +${v}`, color); };
  const CMD = [
    ['開墾', '金20', p => poor(p, 20) || (agr[p] >= 200 && '農業已到頂'), p => { gold[p] -= 20; drum(0, .5, 1.3); done1(p, '農業', '農業', add(agr, p, 6 + rn(6), 200), '#a8f07a', 0x9be060); }],
    ['商業', '金20', p => poor(p, 20) || (com[p] >= 200 && '商業已到頂'), p => { gold[p] -= 20; drum(0, .5, 1.6); done1(p, '商業', '商業', add(com, p, 6 + rn(6), 200), '#ffd75e', 0xffd040); }],
    ['築城', '金20', p => poor(p, 20) || (cst[p] >= 100 && '城防已到頂'), p => { gold[p] -= 20; pick('clash', 8, { v: .3, rate: .7 }); drum(.1, .6, .8); for (let i = 0; i < 8; i++) puff(D.x[p] + rnd(-30, 30), D.y[p] + 8, { tint: 0xc8b89a, a: .6, z: .2, vy: -30 }); done1(p, '城防', '城防', add(cst, p, 6 + rn(6), 100), '#cfd8ff', 0xb0c0ff); }],
    ['安民', '米或金30', p => gold[p] < 30 && rice[p] < 30 ? '金和米都不夠 30' : loy[p] >= 100 && '民心已到頂', async p => { const k = await sheet({ title: '安撫民心', opts: [{ name: '施米', sub: '花米 30，民心上升', off: rice[p] < 30 && '米不夠' }, { name: '賞金', sub: '花金 30，民心上升', off: gold[p] < 30 && '金不夠' }] }); if (k === null) return; (k ? gold : rice)[p] -= 30; drum(0, .5, 1.4); done1(p, '民心', '民心', add(loy, p, 12 + rn(7), 100), '#ff9ec0', 0xff90b0); }],
    ['買賣', '不佔行動', p => gold[p] < 1 && rice[p] < 1 && '金和米都沒有', async p => { const k = PRICE[season], i = await sheet({ title: '米商', text: `${SPAN[season]}季行情：金 10 可買米 ${k}`, opts: [{ name: '買米', sub: '用金買進兵糧', off: !gold[p] && '沒有金' }, { name: '賣米', sub: '賣掉兵糧換金', off: !rice[p] && '沒有米' }] }); if (i === null) return; const src = i ? rice : gold, conv = v => i ? Math.floor(v * 20 / (k * 3)) : Math.floor(v * k / 10), r = await sheet({ title: i ? '賣米' : '買米', fields: [{ key: 'v', name: i ? '賣出米' : '付出金', max: src[p], val: Math.min(30, src[p]) }], note: v => `可以換到${i ? '金' : '米'} ${conv(v.v)}`, ok: '成交' }); if (!r || !r.v) return; src[p] -= r.v; const g = add(i ? gold : rice, p, conv(r.v)); drum(0, .4, 1.7); refresh(); say(`${i ? '賣米換到金' : '買進米'} ${g}`); pop(p, `${i ? '金' : '米'} +${g}`, '#ffd75e'); }],
    ['徵兵', '每兵金1', p => poor(p, 1) || (sol[p] >= 999 && '兵力已滿'), async p => { const room = 999 - sol[p], a = Math.min(gold[p], loy[p] * 2, room), b = Math.min(gold[p] >> 1, room), k = await sheet({ title: '招募士兵', opts: [{ name: '民兵', sub: '每兵金 1，訓練 30，民心會下降', off: !a && '無法徵兵' }, { name: '傭兵', sub: '每兵金 2，訓練 70', off: !b && '金不夠' }] }); if (k === null) return; const r = await sheet({ title: k ? '僱用傭兵' : '徵召民兵', fields: [{ key: 'n', name: '人數', max: k ? b : a, val: k ? b : a }], note: v => `花金 ${v.n * (k + 1)}${k ? '' : `，民心約降 ${v.n ? (v.n >> 3) + 1 : 0}`}`, ok: '招募' }); if (!r || !r.n) return; gold[p] -= r.n * (k + 1); join(p, r.n, k ? 70 : 30); if (!k) add(loy, p, -(r.n >> 3) - 1); acted[p] = 1; play('march', { v: .5 }).stop(1.2); refresh(); squad(p); say(`${D.names[p]}：新兵 ${r.n} 人入伍`); pop(p, `兵 +${r.n}`, '#7fe3ff'); }],
    ['訓練', '免費', p => sol[p] < 1 ? '沒有士兵' : trn[p] >= 100 && '訓練已到頂', p => { [0, .3, .6].forEach(t => setTimeout(() => pick('clash', 8, { v: .35 }), t * 1000)); squad(p, 1); done1(p, '訓練', '訓練', add(trn, p, 8 + rn(6), 100), '#ffb27a', 0xffa050); }],
    ['軍略', '金40', p => decks[me].length >= 6 ? '軍略牌已滿六張' : poor(p, 40), async p => { gold[p] -= 40; give(me); const k = decks[me].at(-1); refresh(); drum(0, .9); drum(.18, .6, 1.2); save(); await sheet({ title: `得到「${TACT[k]}」`, card: 3 + k, text: `${battle.DESC[k]}。手上有 ${decks[me].length} 張軍略牌，不佔行動。` }); }],
    ['謀略', '金40', p => poor(p, 40) || (!near(p).some(q => own[q] !== me) && '沒有相鄰的敵國'), p => aim('plot')],
    ['出兵', '耗米', p => sol[p] < 2 ? '兵力不足' : '', p => aim('war')]];
  const cmds = $('#cmds'); CMD.forEach(([n, s], i) => { const b = document.createElement('button'); b.append(Object.assign(document.createElement('b'), { textContent: n }), Object.assign(document.createElement('small'), { textContent: s })); b.style.setProperty('--ic', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9][i]); if (i === 9) b.className = 'war'; b.onclick = () => run(i); cmds.append(b); });
  async function run(i) { wake(); if (busy && !over) { say('行動進行中，請稍候…點地圖可加速'); return; } if (over) return; const p = cur, why = acted[p] ? '這一國本季已經行動過了' : CMD[i][2](p); if (why) { say(why); drum(0, .35, .7); return; } await CMD[i][3](p); if (mode === 'idle') save(); if (mode === 'idle' && acted[p]) wait(1500).then(() => { if (!busy && mode === 'idle') say(tip()); }); }
  const free = () => own.reduce((a, c, p) => a + (c === me && !acted[p]), 0), tip = () => over ? '按「重選大名」再玩一次' : free() ? `還有 ${free()} 國可以行動` : '全部行動完畢，請按「結束本季」';

  async function plot(p, t) {
    const k = await sheet({ title: `對${D.names[t]}用計`, text: `被識破的機率約 ${25 + (cst[t] >> 2)}%`, opts: [{ name: '煽動', sub: '讓敵國民心下降' }, { name: '收買', sub: '讓敵兵投奔我方' }] }); if (k === null) return cancel(); mode = 'idle'; clearReach(); gold[p] -= 40; acted[p] = 1;
    if (rn(100) < 25 + (cst[t] >> 2)) { drum(0, 1, .6); say('計謀被識破了…'); pop(t, '識破！', '#ff6a58'); } else if (!k) { const v = -add(loy, t, -14 - rn(12)); gloom(t); say(`${D.names[t]}的民心下降 ${v}`); pop(t, `民心 −${v}`, '#d9a0ff'); } else { const v = Math.min((sol[t] >> 3) + 3, sol[t], 200, 999 - sol[p]); sol[t] -= v; join(p, v, trn[t]); squad(p); say(`敵兵 ${v} 人前來投奔`); pop(p, `兵 +${v}`, '#7fe3ff'); pop(t, `兵 −${v}`, '#ff8a78'); } refresh(); save();
  }
  const gloom = t => { drum(0, 1, .6); cam.shake = 6; for (let i = 0; i < 18; i++) puff(D.x[t] + rnd(-50, 50), D.y[t] + rnd(-26, 20), { tint: [0x5a2a78, 0xc03020][i & 1], a: .7, z: rnd(.2, .5), vy: rnd(-70, -20), ms: rnd(800, 1500) }); };
  async function war(p, t) {
    if (own[t] === me) { const r = await sheet({ title: `運往${D.names[t]}`, fields: [['sol', '兵', sol, 1], ['rice', '米', rice, 2], ['gold', '金', gold, 2]].map(([key, name, a, d]) => { const max = Math.min(a[p], 999 - a[t]); return { key, name, max, val: Math.floor(max / d) }; }), ok: '出發' }); if (!r || !(r.sol + r.rice + r.gold)) return cancel(); sol[p] -= r.sol; join(t, r.sol, trn[p]); rice[p] -= r.rice; rice[t] += r.rice; gold[p] -= r.gold; gold[t] += r.gold; acted[p] = 1; mode = 'idle'; clearReach(); busy = true; refresh(); const s = [0, 1, 2].map(i => Object.assign(soldier(me, D.x[p], D.y[p], D.x[t] >= D.x[p] ? 1 : -1), { d: i })), feet = play('march', { v: .5, loop: true }); drum(0, .5); await lag(); await tween(1500, k => s.forEach(v => { const q = Math.max(0, Math.min(1, k * 1.2 - v.d * .1)); step(v, D.x[p] + (D.x[t] - D.x[p]) * q, D.y[p] + (D.y[t] - D.y[p]) * q + 16); v.alpha = Math.min(1, q * 9, (1 - q) * 9); })); feet.stop(.3); s.forEach(v => v.destroy()); busy = false; select(t); say(`隊伍抵達${D.names[t]}`); save(); return; }
    if (rice[p] < 1) { cancel(); say('沒有兵糧，無法遠征'); return; } const max = Math.min(sol[p], rice[p] * 5 + 4), r = await sheet({ title: `進攻${D.names[t]}`, text: `敵軍 ${sol[t]} 人・訓練 ${trn[t]}・城防 ${cst[t]}${rice[t] ? '' : '・斷糧中'}`, fields: [{ key: 'n', name: '出兵', max, val: Math.max(1, Math.floor(max * .8)) }], note: v => `耗米 ${Math.floor(v.n / 5)}，留守 ${sol[p] - v.n} 人`, ok: '出陣' }); if (!r || !r.n) return cancel();
    busy = true; refresh(); const { win, got } = await attack(p, t, r.n); speed = 1; mode = 'idle'; const end = await judge(); busy = false; if (end) return; select(win ? t : p); say(got ? `得到軍略牌「${got}」！` : tip()); save();
  }

  // ---------- 敵國的回合 ----------
  async function ai(p) {
    const c = own[p]; let t = -1, fr = -1, front = 0, bw = 1e9, foe = -1, fw = 0; for (const q of near(p)) { if (own[q] === c) { if (fr < 0 || rn(2)) fr = q; continue; } front = 1; let w = power(sol[q], trn[q]); w += w * (cst[q] >> 2) / 50; if (own[q] === me) { foe = q; fw = w; } if (w < bw) { bw = w; t = q; } }
    if (foe >= 0 && year > 1560 && !rn(3)) { t = foe; bw = fw; }          // 有時會專程盯上玩家
    const s = sol[p] - (sol[p] >> 2); if (t >= 0) { const v = own[t] === me; bw = v && year < 1561 ? 1e9 : bw / 8 * (v ? 2 + rn(5) : 8 + rn(6)); }           // 第一年對玩家手下留情；別家互打比較謹慎，兵力才養得起來
    if (front && s > 40 && rice[p] >= s / 5 && power(s, trn[p]) > bw && rn(3)) return attack(p, t, s); acted[p] = 1;
    if (!front && sol[p] > 40 && fr >= 0) { sol[p] -= s; join(fr, s, trn[p]); return; }
    if (rice[p] < sol[p] / 5 && gold[p] >= 30) { gold[p] -= 20; add(rice, p, PRICE[season] * 2); } if (gold[p] >= 100 && decks[c].length < 4 && !rn(3)) { gold[p] -= 40; give(c); }
    if (t >= 0 && gold[p] >= 80 && !rn(10)) { gold[p] -= 40; const v = -add(loy, t, -12); if (own[t] === me) { await center(t, 1.3, 500); await cutin(c, '煽動！', true); gloom(t); say(`${D.clans[c]}派人煽動${D.names[t]}，百姓不安！`); await Promise.all([pop(t, `民心 −${v}`, '#d9a0ff'), wait(1700)]); refresh(); } return; }
    if (loy[p] < 40 && rice[p] >= 30) { rice[p] -= 30; add(loy, p, 10, 100); return; }
    if (front && gold[p] >= 40 && sol[p] < Math.max(180 + (year - 1560) * 20, sol[t] * 1.4) && rice[p] > sol[p] / 6 && rn(3)) { const n = Math.min(50, gold[p] - 20); gold[p] -= n; join(p, n, 30); add(loy, p, -7); return; }
    if (trn[p] < 70 && rn(2)) { add(trn, p, 10, 100); return; } if (gold[p] >= 20) { gold[p] -= 20; const q = rn(5); add(q < 2 ? agr : q < 4 ? com : cst, p, 6 + rn(6), q < 4 ? 200 : 100); }
  }
  async function endSeason() {
    wake(); if (busy || over) return; cancel(); if (free() && !await sheet({ title: '結束本季？', text: `還有 ${free()} 國沒有行動。`, ok: '結束' })) return; busy = true; mode = 'ai'; refresh(); say('各國行動中…點地圖可加速');
    for (let c = 0; c < 11; c++) if (c !== me) for (let p = 0; p < N; p++) if (own[p] === c && !acted[p]) { mode = 'ai'; await ai(p); if (await judge()) { speed = 1; busy = false; return; } }
    await newSeason(); speed = 1; busy = false; mode = 'idle'; if (own[cur] !== me) cur = own.indexOf(me); refresh(); center(cur, 1, 500); save();
  }
  // 換季：商稅、秋收、軍糧、天災、民變
  async function newSeason() {
    mode = 'turn'; const s = (season + 1) % 4; if (!s) year++; let g = 0, f = 0; for (let p = 0; p < N; p++) { acted[p] = 0; const a = add(gold, p, Math.floor(com[p] * (50 + loy[p]) / 400) + 5), b = s === 2 ? add(rice, p, Math.floor(agr[p] * (50 + loy[p]) / 100)) : 0; if (own[p] === me) { g += a; f += b; } const v = Math.floor(sol[p] / 10); if (rice[p] >= v) rice[p] -= v; else { rice[p] = 0; sol[p] -= sol[p] >> 3; add(agr, p, 2, 200); if (own[p] === me) pop(p, '缺糧！', '#ff6a58', 26); } if (loy[p] < 50) loy[p] += 3; }
    await look(W / 2, H / 2, 1, 600); bgm.play(null, .5); play('turn_' + TUNE[s], { v: 1 }); await lag(); $('#wash').style.setProperty('--w', ['#ffc4dcaa', '#c8ffb0aa', '#ffb060aa', '#d8ecffcc'][s]); $('#wash').className = ''; void $('#wash').offsetWidth; $('#wash').className = 'on'; banner(`${year} 年 ${SPAN[s]}`); await lay(s, 900); setTimeout(() => mode !== 'off' && !over && !story.on && bgm.play(TUNE[season]), 1500); ahead(); let news = `各國收取商稅，我方得金 ${g}${f ? `、收米 ${f}` : ''}。`; const p = rn(N), q = rn(4); let at_ = -1;
    if (s === 1 && q < 2) { at_ = p; const v = agr[p] >> 3; agr[p] -= v; news = `${D.names[p]}遭遇颱風，農業 −${v}。`; } else if (s === 2 && !q) { at_ = p; add(rice, p, 60); news = `${D.names[p]}大豐收，米 +60！我方收米 ${f}。`; } else if (s === 3 && !q) { at_ = p; const v = loy[p] >> 3; loy[p] -= v; news = `${D.names[p]}流行疫病，民心 −${v}。`; }
    refresh(); say(news); if (at_ >= 0) s === 2 ? burst(at_, 0xffd860, 24) : gloom(at_); await wait(2600);
    for (let k = 0; k < N; k++) if (loy[k] < 25 && !rn(3)) { sol[k] -= sol[k] >> 3; loy[k] += 15; if (own[k] === me) { gloom(k); say(`${D.names[k]}百姓起義，部分士兵逃散！`); pop(k, '民變！', '#ff6a58'); await wait(1800); } } $('#banner').classList.remove('on');
    say(tip());
  }
  let over = false, lost = null;
  async function judge() {
    if (count(me) === N) { over = true; forget(); await cutin(me, '天下統一！'); say(`${year} 年，${D.clans[me]}${D.lords[me]}統一了天下！`); await story.finale({ me, from: cur, year, wars, kills }); busy = false; reopen(); } else if (!count(me)) { over = true; forget(); say(''); await story.fall({ me, place: lost?.[0] ?? '居城', by: lost?.[1] ?? 0, year, season, wars, kills }); busy = false; reopen(); } else return false; mode = 'idle'; refresh(); return true;
  }

  // ---------- 劇情要用到的地圖演出 ----------
  const story = makeStory({ quiet: k => live.quiet?.(k), D, play, drum, bgm, calm }); story.fires.at($('#gate .fly'));

  // ---------- 存檔：每次行動後記在瀏覽器裡 ----------
  const KEY = 'tenka-hd-1', pack = () => ({ own, sol, trn, agr, com, cst, loy, gold, rice, acted, year, season, wars, kills, cur, me, decks }), save = () => { try { over || localStorage.setItem(KEY, JSON.stringify(pack())); } catch {} }, forget = () => { try { localStorage.removeItem(KEY); } catch {} }, load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v?.own?.length === N ? v : null; } catch { return null; } };
  const unpack = v => { ({ own, sol, trn, agr, com, cst, loy, gold, rice, acted, year, wars = 0, kills = 0, cur, me, decks } = structuredClone(v)); };

  new ResizeObserver(() => { app.resize(); resize(); }).observe($('#stage'));

  // ---------- 選大名：十一張立繪開場就全部載好，疊在一起只切換透明度 ----------
  const TALE = ['尾張的風雲兒，用火繩槍改寫戰場。', '甲斐之虎，風林火山的騎馬軍團。', '越後之龍，自比毘沙門天的軍神。', '相模的雄獅，坐鎮關東穩健擴張。', '駿河的名門，高雅的東海霸主。', '越前的風雅之主，一乘谷的繁華。', '美濃的巨漢，守著險要的稻葉山城。', '畿內的實力者，離京都最近的人。', '近江的年輕猛將，義無反顧。', '伊勢的劍豪大名，一刀在手。', '加賀一向宗的法主，信眾如海。'];
  const home = c => { let b = -1; for (let p = 0; p < N; p++) if (D.own[p] === c && (b < 0 || D.sol[p] * (D.cst[p] + 50) > D.sol[b] * (D.cst[b] + 50))) b = p; return b; }, faces = $('#faces'); let pickC = me;
  const choose = c => { const d = Math.sign(c - pickC), old = pickC; pickC = c; $('#heroes').style.setProperty('--dir', d); $('#pick').style.setProperty('--c', `rgb(${mix(D.color[c], [20, 8, 14], .25)})`); if (d && !calm) { go($('#pick h2')); ['#pick h2', '#from', '#tale'].forEach((q, i) => $(q).animate([{ opacity: 0, transform: `translateX(${d * 46}px)` }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * 80, easing: 'cubic-bezier(.16,.9,.3,1)', fill: 'backwards' })); } const n = D.own.filter(v => v === c).length; HERO.forEach((h, i) => { h.classList.toggle('in', i === c); h.classList.toggle('was', i === old && old !== c); }); $('#pick h2').textContent = D.clans[c] + D.lords[c]; $('#from').textContent = `居城 ${D.names[home(c)]}・領地 ${n} 國・兵 ${D.sol.reduce((a, v, p) => a + (D.own[p] === c ? v : 0), 0)}`; $('#tale').textContent = TALE[c]; [...faces.children].forEach((b, i) => b.setAttribute('aria-pressed', i === c)); if (old !== c) live.fresh?.(); live.show(); };
  // 會動的大名：載好就換掉靜態立繪；載不到、不支援 WebGL2 或玩家要求減少動態時，照舊用靜態圖
  // 大家共用一個 WebGL 畫布，畫完再貼到各自的畫布上，加再多位也只多用一個 WebGL
  // 記憶體：電腦全部留著；手機只留正在看的和左右兩位。離開畫面就連解開的圖一起清掉，回來時從瀏覽器暫存重讀
  const live = calm ? { show() {} } : (() => {
    const cast = [[0, Nobunaga, 'nobu'], [1, Shingen, 'shingen'], [2, Kenshin, 'kenshin'], [3, Hojo, 'hojo'], [4, Imagawa, 'imagawa'], [9, Kitabatake, 'kitabatake']].map(([c, K, as]) => ({ c, K, as, dir: K.name.toLowerCase(), v: null, job: null, bad: false, img: HERO[c], cv: Object.assign(document.createElement('canvas'), { ariaLabel: HERO[c].alt }) }));
    const box = $('#heroes'), view = new Application(); let boot = null, want = null, act = null, timer = 0, dead = false, hold = false, got = null, line = Promise.resolve();
    const shut = () => $('#pick').className === 'off', idle = ms => new Promise(r => setTimeout(r, ms)), clean = () => box.querySelectorAll('.ghost').forEach(e => e.remove());
    const swap = (l, to) => { const old = HERO[l.c]; if (old === to) return; const seen = old.classList.contains('in') && !shut(); to.className = old.className; to.style.animation = 'none'; HERO[l.c] = to; if (!seen) return old.replaceWith(to); old.classList.add('ghost'); old.after(to); to.animate({ opacity: [0, 1] }, 260).finished.then(() => old.remove(), () => old.remove()); };       // 原地淡入換上，不重播進場
    const all = matchMedia('(pointer:fine)').matches, keep = l => !dead && (shut() ? hold && l.c === pickC : all || [0, 1, 10].includes((l.c - pickC + 11) % 11)), urls = (l, q) => l.K.manifest.layers.map(o => `img/${l.dir}/${q}/${o.name}.webp`);
    const paste = l => { const s = view.canvas, d = l.cv; if (d.width !== s.width || d.height !== s.height) { d.width = s.width; d.height = s.height; } const x = l.x ??= d.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(s, 0, 0); };
    const only = l => cast.forEach(o => { if (o.v) o.v.visible = o === l; }), draw = l => { only(l); view.render(); paste(l); };
    const fit = () => { if (shut() && !hold) return; const k = Math.min(devicePixelRatio || 1, 2), w = Math.round(box.clientWidth * k), h = Math.round(box.clientHeight * k); if (!w || !h) return; view.renderer.resize(w, h); cast.forEach(l => l.v?.scale.set(w / 1024, h / 1536)); if (!view.ticker.started && act?.v) draw(act); };
    const quality = () => matchMedia('(pointer:fine)').matches && box.clientHeight * (devicePixelRatio || 1) > 1536 ? '2x' : '1x';           // 手機一律 1x
    const start = () => boot ??= (async () => {
      await view.init({ preference: 'webgl', backgroundAlpha: 0, antialias: true, autoStart: false, width: 8, height: 8 }); if (view.renderer.context?.webGLVersion !== 2) throw Error('沒有 WebGL2');
      view.canvas.addEventListener('webglcontextlost', lost); view.ticker.add(t => act?.v?.update(t.deltaMS / 1000)); view.ticker.add(() => { if (act?.v) paste(act); }, null, PIXI.UPDATE_PRIORITY.UTILITY); fit(); new ResizeObserver(fit).observe(box);
    })().catch(e => { lost(); throw e; });
    const load = async l => { if (!keep(l)) { l.job = null; return; } try { await start(); const u = l.urls = urls(l, quality()), v = await l.K.fromSources(l.K.manifest, Object.fromEntries(l.K.manifest.layers.map((o, i) => [o.name, u[i]])));
      if (!keep(l)) { v.destroy(); l.job = null; return await Assets.unload(u); } window[l.as] = l.v = view.stage.addChild(v); fit(); draw(l); if (act?.v) only(act); swap(l, l.cv); } catch (e) { l.bad = true; console.warn(HERO[l.c].alt + '改用靜態立繪', e); if (l.urls) await Assets.unload(l.urls).catch(() => {}); } };
    const make = l => l.job ??= line = line.then(() => load(l));          // 一位一位來，不會同時解開好幾位的圖
    const drop = l => { if (!l.v) return; if (act === l) { act = null; view.ticker?.stop(); } l.v.destroy(); window[l.as] = l.v = l.job = null; swap(l, l.img); l.cv.width = l.cv.height = 0; const u = l.urls; line = line.then(() => Assets.unload(u)).catch(() => {}); };          // 銷毀角色，顯示記憶體和解開的圖都還回去
    const trim = () => cast.forEach(l => { if (l !== act && !keep(l)) drop(l); });
    const free = () => { view.ticker?.stop(); world.visible = true; act = null; cast.forEach(drop); if (view.renderer) view.renderer.resize(8, 8); };
    const lost = () => { dead = true; free(); cast.forEach(l => swap(l, l.img)); };
    const rest = async () => { await idle(1200); const c = pickC; for (const l of [...cast].sort((a, b) => Math.min((a.c - c + 11) % 11, (c - a.c + 11) % 11) - Math.min((b.c - c + 11) % 11, (c - b.c + 11) % 11))) { if (pickC !== c || shut()) return; if (keep(l) && !l.bad) { await make(l); await idle(120); } } };                    // 進場動畫演完，再由近到遠補上其他位
    const show = () => { const open = !shut() && !dead && $('#gate').className === 'off', l = open ? cast.find(o => o.c === pickC && !o.bad) ?? null : null; clearTimeout(timer); clean(); world.visible = !l; want = l; if (open) { hold = false; trim(); }
      if (l) make(l).then(() => { if (want !== l) return; if (!l.v) { if (l.bad) { act = null; view.ticker?.stop(); world.visible = true; } return; } act = l; only(l); view.ticker.start(); trim(); rest(); }); else timer = setTimeout(() => { if (hold) return; if (shut()) free(); else { view.ticker?.stop(); act = null; if (open) { trim(); rest(); } } }, 800); };
    // 開場電影的空檔：一開演就逐位下載（只進瀏覽器暫存，不佔顯示記憶體）；片尾前的黑幕先把第一位準備好
    const quiet = k => { if (k === 'ready') { hold = true; const l = cast.find(o => o.c === pickC && !o.bad); if (l) make(l); } else got ??= (async () => { for (const l of [...cast].sort((a, b) => (b.c === pickC) - (a.c === pickC))) { await Promise.all(urls(l, quality()).map(u => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = u; }))); await idle(250); } })(); };
    new MutationObserver(show).observe($('#pick'), { attributeFilter: ['class'] });
    return { show, quiet, fresh: () => cast.forEach(l => { HERO[l.c].style.animation = ''; }), view, cast };
  })();
  D.lords.forEach((l, c) => { const b = document.createElement('button'); b.style.cssText = `--c:rgb(${D.color[c]});--x:${c * 10}%;--n:${c}`; b.setAttribute('aria-label', D.clans[c] + l); b.onclick = () => { wake(); choose(c); drum(0, .3, 1.5); }; faces.append(b); });
  const fresh = c => ({ ...structuredClone({ own: D.own, sol: D.sol, trn: D.trn, agr: D.agr, com: D.com, cst: D.cst }), loy: Array(N).fill(60), gold: Array(N).fill(60), rice: Array(N).fill(90), acted: Array(N).fill(0), year: 1560, season: 0, wars: 0, kills: 0, cur: home(c), me: c, decks: D.lords.map((_, q) => Array.from({ length: q === c ? 3 : 2 }, () => rn(8))) });
  const ahead = () => setTimeout(() => bgm.load('battle').then(() => bgm.load(TUNE[(season + 1) % 4])), 2500);          // 合戰和下一季的音樂先載好
  function begin(v) { unpack(v); for (const k in ROLL) { cancelAnimationFrame(ROLL[k].t); delete ROLL[k]; } over = false; for (let p = 0; p < N; p++) paint(p); clearReach(); mode = 'idle'; if (season !== v.season) lay(v.season, 1); Object.assign(cam, { x: D.x[cur], y: D.y[cur], z: 1 }); clampCam(); cursor.position.set(D.x[cur], D.y[cur]); refresh(); say(tip()); $('#gate').className = $('#pick').className = 'off'; $('main').inert = $('header').inert = false; bgm.play(TUNE[v.season]); save(); ahead(); }
  // 全螢幕：嵌在口袋八位元裡時由最外層的頁面放大，手機瀏覽器才都肯；不支援（例如 iPhone）就不顯示按鈕
  { let host = document; try { if (parent !== window && parent.document.documentElement) host = parent.document; } catch {} const docs = host === document ? [document] : [host, document], is = () => docs.find(d => d.fullscreenElement ?? d.webkitFullscreenElement), ok = docs.some(d => d.fullscreenEnabled ?? d.webkitFullscreenEnabled), both = [$('#full'), $('#full2')], sync = () => { $('#full').classList.toggle('in', !!is()); $('#full').setAttribute('aria-label', is() ? '離開全螢幕' : '全螢幕'); $('#full2').textContent = is() ? '離開全螢幕' : '全螢幕'; };
    const enter = async () => { let bad; for (const d of docs) for (const o of [{ navigationUI: 'hide' }, undefined]) try { const e = d.documentElement; await (e.requestFullscreen ?? e.webkitRequestFullscreen).call(e, o); return; } catch (e) { bad = e; } throw bad; };
    both.forEach(b => { b.hidden = !ok; b.onclick = async () => { const d = is(); try { if (d) await (d.exitFullscreen ?? d.webkitExitFullscreen).call(d); else await enter(); sync(); } catch (e) { console.error(e); $('#full2').textContent = '無法全螢幕'; say(`這個瀏覽器不讓網頁全螢幕（${e?.name ?? '不明原因'}）`); } }; });
    for (const d of docs) for (const t of ['fullscreenchange', 'webkitfullscreenchange']) { d.addEventListener(t, sync); addEventListener('pagehide', () => d.removeEventListener(t, sync)); } sync(); }
  function reopen() { if (busy) return; cancel(); choose(me); const v = load(); $('#cont').hidden = !v; if (v) $('#cont').textContent = `繼續：${D.clans[v.me]}家 ${v.year} 年${SPAN[v.season]}`; $('#pick').className = ''; if ($('#gate').className === 'off') bgm.play('title'); $('main').inert = $('header').inert = true; }
  const launch = f => wipe(() => { f(); document.body.classList.add('enter'); setTimeout(() => document.body.classList.remove('enter'), 1900); });
  $('#start').onclick = () => { wake(); play('horn', { v: .7 }); launch(() => begin(fresh(pickC))); }; $('#cont').onclick = () => { wake(); play('horn', { v: .7 }); const v = load(); if (v) launch(() => begin(v)); }; $('#again').onclick = () => { if (!busy) wipe(reopen); }; const film = async () => { $('#pick').className = 'off'; let on = false; const enter = () => { if (on) return; on = true; $('#pick').className = ''; HERO.forEach(h => h.classList.remove('in', 'was')); void $('#heroes').offsetWidth; choose(pickC); }; await story.intro(() => { HERO.forEach(h => h.classList.remove('in', 'was')); $('#pick').className = ''; }, enter); enter(); bgm.play('title'); bgm.load('spring'); }; $('#tell').onclick = film;
  $('#enter').onclick = () => { wake(); $('#gate').className = 'off'; story.fires.off(); return film(); }; $('#end').onclick = () => endSeason().catch(oops);

  // ---------- 選國與面板 ----------
  // 數字不會突然跳掉：同一國的數值變了，就在半秒內滾到新的值並亮一下
  const ROLL = {}; function roll(k, p, v) { const o = ROLL[k]; if (!o || o.p !== p) { cancelAnimationFrame(o?.t); ROLL[k] = { p, v, s: v }; return v; } if (o.v !== v) { cancelAnimationFrame(o.t); const a = o.s, t0 = performance.now(); o.v = v; o.fly = [v - Math.round(a), t0]; const f = t => { const q = Math.max(0, Math.min(1, (t - t0) / 550)); o.s = Math.round(a + (v - a) * (1 - (1 - q) ** 3)); if (o.el) { o.el.textContent = o.s; o.el.className = q < 1 ? v > a ? 'up' : 'down' : ''; } o.t = q < 1 ? requestAnimationFrame(f) : 0; }; o.t = requestAnimationFrame(f); } return o.s; }
  function refresh() {
    const p = cur, c = own[p], mine = c === me; $('h2').textContent = D.names[p]; $('#who').replaceChildren(Object.assign(document.createElement('i'), { style: `background:rgb(${D.color[c]})` }), mine && acted[p] && !over ? D.lords[c] + '・已行動' : D.clans[c] + D.lords[c]); const im = $('#lord img'), [ex, ey] = LINES.eye[c]; portrait(im, c); $('#lord').style.setProperty('--ex', ex / 1024); $('#lord').style.setProperty('--ey', ey / 1024); im.alt = D.clans[c] + D.lords[c];
    $('dl').replaceChildren(...[['兵', sol], ['訓練', trn], ['金', gold], ['米', rice], ['農業', agr], ['商業', com], ['民心', loy], ['城防', cst]].map(([k, a]) => { const d = document.createElement('div'); d.append(Object.assign(document.createElement('dt'), { textContent: k, style: `--ic:${{ 兵: 5, 訓練: 6, 金: 11, 米: 12, 農業: 0, 商業: 1, 民心: 3, 城防: 15 }[k]}` }), Object.assign(document.createElement('dd'), { textContent: roll(k, p, a[p]) })); if (k === '民心' && a[p] < 30) d.className = 'low'; const o = ROLL[k], w = o?.fly ? performance.now() - o.fly[1] : 9e3; if (o?.t) o.el = d.lastChild; if (w < 1200) { d.classList.add('hit'); const e = Object.assign(document.createElement('em'), { className: 'fly_' + (o.fly[0] < 0 ? ' down' : ''), textContent: (o.fly[0] < 0 ? '−' : '+') + Math.abs(o.fly[0]) }); e.setAttribute('aria-hidden', true); e.style.animationDelay = `-${w}ms`; d.append(e); } return d; }));
    cmds.hidden = !mine || mode === 'aim'; $('#note').hidden = mine && mode !== 'aim'; $('#note').textContent = mode === 'aim' ? '在地圖上點選目標' : !mine ? `敵國領地${own.some((o, q) => o === me && adj(p, q)) ? '，與我方相鄰' : ''}` : ''; $('#back').hidden = mode !== 'aim'; const lock = busy || over || acted[p]; cmds.classList.toggle('lock', !!lock); [...cmds.children].forEach((b, i) => { const no = lock || CMD[i][2](p); b.style.setProperty('--n', i); b.classList.toggle('no', !!no); b.setAttribute('aria-disabled', !!no); });
    const day = `${year} 年 ${SPAN[season]}`; if ($('#date').textContent !== day) { $('#date').textContent = day; go($('#date')); } const e = $('#end'); e.disabled = busy || over; e.classList.toggle('ready', !busy && !over && !free());
  }
  function select(p) { const same = p === cur, dir = D.x[p] >= D.x[cur] ? 1 : -1; cur = p; refresh(); drum(0, .22, 1.7); prov[p].glow.alpha = 1.3; const g = ground.addChild(new Graphics().ellipse(0, 0, 54, 26).stroke({ color: 0xffe9a0, width: 5 })); g.position.set(D.x[p], D.y[p] + 4); tween(480, t => { g.scale.set(.8 + t * 1.3); g.alpha = 1 - t; if (t === 1) g.destroy(); }); if (!same && !calm) ['#lord', '#info', '#acts'].forEach((q, i) => $(q).animate([{ opacity: 0, transform: `translateX(${dir * (i ? 34 : 60)}px)`, filter: i ? 'none' : 'brightness(2)' }, { opacity: 1, transform: 'none', filter: 'none' }], { duration: 360, delay: i * 55, easing: 'cubic-bezier(.16,.9,.3,1)', fill: 'backwards' })); if (!same && !calm) document.querySelectorAll('#panel dl div').forEach((d, i) => d.animate([{ opacity: 0, transform: `translateX(${dir * 22}px)` }, { opacity: 1, transform: 'none' }], { duration: 280, delay: 90 + i * 26, easing: 'ease-out', fill: 'backwards' })); }
  function clearReach() { prov.forEach(o => o.dim = 0); }
  let kind = 'war';
  function aim(k) { kind = k; mode = 'aim'; prov.forEach((o, q) => o.dim = q === cur ? 0 : adj(cur, q) ? own[q] !== me ? -1 : k === 'war' ? -2 : 1 : 1); say(k === 'war' ? `從${D.names[cur]}：點敵國進攻，點自己的國家可以調兵運糧` : `從${D.names[cur]}用計：點一個發亮的敵國`); refresh(); center(cur, 1, 400); }
  const oops = e => { console.error(e); busy = false; speed = 1; mode = 'idle'; clearReach(); refresh(); say(tip()); };          // 萬一中途出錯，把按鈕還給玩家
  function cancel() { if (busy) return; mode = 'idle'; clearReach(); say(tip()); refresh(); }
  function tap(p) { if (busy) { speed = 3.5; return; } if (p < 0) return; if (mode === 'aim') { if (prov[p].dim < 0) return (kind === 'war' ? war(cur, p) : plot(cur, p)).catch(oops); if (p === cur) return cancel(); say(own[p] === me ? '請選敵國' : `${D.names[p]}不相鄰，到不了`); drum(0, .35, .7); return; } select(p); if (own[p] === me) say(tip()); }
  $('#back').onclick = cancel; $('#mute').onclick = e => { muted = !muted; if (out) out.gain.value = muted ? 0 : .95; e.target.textContent = muted ? '聲音：關' : '聲音：開'; e.target.setAttribute('aria-pressed', muted); };

  // 觸控：點選、拖曳、雙指與滾輪縮放
  const pts = new Map(); let moved = 0, pinch = 0; const cv = $('#stage'), local = e => { const r = app.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, toWorld = (x, y) => [(x - world.x) / world.scale.x, (y - world.y) / world.scale.y];
  const nearest = (x, y) => { let b = -1, d = 42; for (let p = 0; p < N; p++) { const k = Math.hypot(x - D.x[p], y - D.y[p] + 16); if (k < d) { d = k; b = p; } } return b < 0 ? at(x, y) : b; };
  cv.addEventListener('pointerdown', e => { wake(); if (e.isPrimary) pts.clear(); if (!pts.size) moved = 0; pts.set(e.pointerId, local(e)); pinch = 0; });
  addEventListener('pointermove', e => { const o = pts.get(e.pointerId), n = local(e); if (!o) { hover = e.pointerType === 'mouse' && e.target === app.canvas ? nearest(...toWorld(...n)) : -1; return; } moved += Math.hypot(n[0] - o[0], n[1] - o[1]); pts.set(e.pointerId, n); if (busy) return;
    if (pts.size === 1 && moved > 8) { cam.x -= (n[0] - o[0]) / world.scale.x; cam.y -= (n[1] - o[1]) / world.scale.y; } else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) cam.z = Math.max(1, Math.min(2.6, cam.z * d / pinch)); pinch = d; } clampCam(); });
  const up = e => { const o = pts.get(e.pointerId); pts.delete(e.pointerId); if (o && e.type === 'pointerup' && moved <= 8) tap(nearest(...toWorld(...o))); }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); if (!busy) { cam.z = Math.max(1, Math.min(2.6, cam.z * Math.exp(-e.deltaY * .0012))); clampCam(); } }, { passive: false });
  addEventListener('keydown', e => { if (battle.on || story.on || dlg.open || $('#gate').className !== 'off') return; if ($('#pick').className !== 'off') { const v = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (v) { e.preventDefault(); choose((pickC + v + 11) % 11); } return; } const k = { ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0], ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1] }[e.key]; if (e.key === 'Escape') return cancel(); if (!k || busy) return; e.preventDefault(); const from = mode === 'aim' && aimAt >= 0 ? aimAt : cur; let b = -1, best = 1e9; for (let p = 0; p < N; p++) { const x = D.x[p] - D.x[from], y = D.y[p] - D.y[from], f = x * k[0] + y * k[1], s = Math.abs(x * k[1] + y * k[0]); if (p !== from && f > 0 && f + s * 2 < best) { best = f + s * 2; b = p; } } if (b < 0) return; if (mode === 'aim') { aimAt = b; hover = b; } else { select(b); look(D.x[b], D.y[b], cam.z, 300); } });
  addEventListener('keydown', e => { if ($('#pick').className === 'off' && !dlg.open && !battle.on && !story.on && e.key === 'Enter' && e.target === document.body) { wake(); if (mode === 'aim' && aimAt >= 0) { tap(aimAt); aimAt = -1; } else if (mode === 'idle') cmds.querySelector('button')?.focus(); } });
  let hover = -1, aimAt = -1;

  // ---------- 每一格 ----------
  app.ticker.add(tk => {
    const dt = Math.min(50, tk.deltaMS) * speed, k = Math.min(1, dt / 130); now += dt; for (const j of [...jobs]) j(dt); battle.tick(dt); if (battle.on) return; cam.shake *= .86; const sh = calm ? 0 : cam.shake, z = fit * cam.z; world.scale.set(z); world.position.set(app.screen.width / 2 - cam.x * z + rnd(-sh, sh), app.screen.height / 2 - cam.y * z + rnd(-sh, sh));
    swell.position.set(now * .012 % 409.6, now * .007 % 409.6); glint.tilePosition.x = -now * .009; glint.tilePosition.y = now * .004; glint.alpha = .5 + Math.sin(now / 900) * .22;
    prov.forEach((o, p) => { const want = o.dim === 1 ? .62 : 0; o.dark.alpha += (want - o.dark.alpha) * k; const g = o.dim < 0 ? .55 + Math.sin(now / 190) * .35 : p === hover || p === cur && !busy && !story.on ? .5 : 0; o.glow.alpha += (g - o.glow.alpha) * k; o.glow.tint = o.dim === -1 ? 0xffd860 : o.dim === -2 ? 0x70c8ff : 0xffffff; const c = city[p]; c.c.alpha += ((o.dim === 1 ? .45 : 1) - c.c.alpha) * k; c.t.alpha = c.c.alpha; if (c.own !== own[p]) { c.own = own[p]; c.f.texture = flagTex[own[p]]; }
      const buf = c.f.geometry.getBuffer('aPosition'), d = buf.data; for (let i = 0; i < d.length; i += 2) { const x = c.base[i] / 150; d[i] = c.base[i] - x * 5; d[i + 1] = c.base[i + 1] + Math.sin(now / 170 - x * 5.2 + p) * 9 * x + x * 4; } buf.update(); });
    const ts = Math.max(.6, (app.screen.width < 700 ? 16 : 19) / 40 / z); for (const c of city) c.t.scale.set(ts);      // 地名在畫面上不會小於 16–19 點
    cursor.visible = !busy && !story.on; const q = mode === 'aim' && aimAt >= 0 ? aimAt : cur; cursor.x += (D.x[q] - cursor.x) * Math.min(1, k * 1.6); cursor.y += (D.y[q] + 4 - cursor.y) * Math.min(1, k * 1.6); ring.scale.set(1 + Math.sin(now / 200) * .07);
    clouds.forEach(o => { o.x += o.v * dt * .06; if (o.x > W + 100) { o.x = -600; o.y = rnd(-60, H - 80); } o.c.position.set(o.x, o.y); o.c.alpha = .3 * Math.max(.2, 1 - (cam.z - 1) * 1.5); o.s.position.set(o.x + 40, o.y + 90); });
    const [col, n, sz, vy] = FALL[season]; motes.forEach((m, i) => { m.visible = i < n; if (!m.visible) return; m.tint = col; m.px += (Math.sin(now / 900 + m.q) * .5 + .5) * dt * .04; m.py += vy * m.s * dt * .045; if (m.py > H) { m.py = -10; m.px = rnd(-100, W); } if (m.px > W) m.px = -10; m.position.set(m.px, m.py); m.rotation = season === 3 ? 0 : now / 600 + m.q; m.scale.set(sz * m.s); });
  });
  cursor.position.set(D.x[cur], D.y[cur]); cam.x = D.x[cur]; cam.y = D.y[cur]; clampCam(); document.fonts?.ready.then(() => city.forEach(c => { c.t.style.fontSize = 41; }));
  packed = () => ({ ...pack(), playing: $('#pick').className === 'off' });
  lay(season, 1); choose(me); $('main').inert = $('header').inert = true; await heroes; await Promise.all(['img/faces.webp', 'img/bg_stage.webp', 'img/cards.webp', 'img/bg_battle.webp', 'img/bg_kyoto.webp', 'img/bg_court.webp', 'img/story_map.webp', 'img/story_base.webp', 'img/story_clans.webp', 'img/story_mask.png', 'img/ink.png'].map(f => { const i = new Image(); i.src = f; keep.push(i); return i.decode().catch(() => {}); }));
  reopen(); $('#start').disabled = false; $('#enter').disabled = false; $('#enter').textContent = '開始'; bgm.warm('title'); if (saved?.playing && saved.gold) begin(saved);
  Assets.load(['sea_summer', 'land_summer', 'sea_autumn', 'land_autumn', 'sea_winter', 'land_winter', 'bg_battle'].map(f => `img/${f}.webp`)).catch(() => {});          // 換季和合戰的大圖在背景先抓
  window.sample = { live, cutin, owners: () => [...own], story_: () => story, hideNames: v => { names.visible = !v; cursor.visible = !v; night.visible = air.visible = sky.visible = shade.visible = !v; prov.forEach(o => { o.glow.alpha = 0; }); }, marching: () => go_, repaint() { for (let p = 0; p < N; p++) paint(p); }, lay, battle, story, bgm, lag, play, decks: () => decks, hurry: v => speed = v, begin: c => begin(fresh(c)), me: () => me, set: (k, p, v) => { if (k === 'year') year = p; else pack()[k][p] = v; refresh(); }, attack, turn: newSeason, endSeason, state: () => ({ ...pack(), mode, busy, over }), screen: p => [world.x + D.x[p] * world.scale.x, world.y + (D.y[p] - 16) * world.scale.y], fps: () => app.ticker.FPS, sounds: () => [Object.keys(buf).length, play.log ?? []], ac: () => ac, out: () => out };          // 給自動測試用
})().catch(e => { console.error(e); $('#hint').hidden = false; $('#hint').textContent = '這個裝置的瀏覽器開不了這張地圖（需要 WebGL）'; });
}
