// 天下之卷 Pixi 高解析地圖小樣：地圖、選國、出兵。規則只取最簡單的兵力比較，數值和 SNES 版同一份（data.js）
{
const W = 1536, H = 864, D = DATA, N = 16, $ = s => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, DONE = D.lords.map((_, c) => c);     // 已有高解析立繪的大名
const keep = []; const { Application, Container, Sprite, Texture, Graphics, TilingSprite, MeshPlane, Text, Assets, Rectangle, DisplacementFilter } = PIXI;
const hex = c => c[0] << 16 | c[1] << 8 | c[2], mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), rnd = (a, b) => a + Math.random() * (b - a), adj = (a, b) => D.adj[a] >> b & 1;
const Z = () => Array(N).fill(0);
let own = [...D.own], sol = [...D.sol], trn = [...D.trn], agr = [...D.agr], com = [...D.com], cst = [...D.cst], loy = Z(), gold = Z(), rice = Z(), acted = Z(), safe = Z(), year = 1560, season = 0, wars = 0, kills = 0, me = 0, decks = D.lords.map(() => []), cur = 8, mode = 'idle', busy = false;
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
// lastUp 每次放開都要記，不只按鈕：點地圖跳出視窗後，瀏覽器補送的 click 會落在剛出現的選項上，等於替玩家亂按
addEventListener('pointerup', e => { lastUp = performance.now(); const d = downs.get(e.pointerId); if (!d) return; downs.delete(e.pointerId); const r = d.b.getBoundingClientRect(), m = 16; if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 30 || e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m) fire(d.b); }, true);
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
  const sea = layer(), land = layer(), tint = layer(), lines = layer(), roads = layer(), shade = layer(), glow = layer(), ground = layer(), units = layer(), names = layer(), night = layer(), fx = layer(), sky = layer(), air = layer(); units.sortableChildren = true;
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

  // 街道：data.js 的 road 由 make_roads.py 沿平地與山谷算出來；選中的國，通往鄰國的路會亮起
  const lane = Object.entries(D.road).map(([k, v]) => { const pts = Array.from({ length: v.length / 2 }, (_, i) => ({ x: v[i * 2], y: v[i * 2 + 1] })), [p, q] = k.split('-').map(Number); return { p, q, pts }; });
  const trail = (g, v) => { g.moveTo(v[0].x, v[0].y); for (let i = 1; i < v.length - 1; i++) g.quadraticCurveTo(v[i].x, v[i].y, (v[i].x + v[i + 1].x) / 2, (v[i].y + v[i + 1].y) / 2); return g.lineTo(v.at(-1).x, v.at(-1).y); }, line = (l, v, width, color, alpha = 1) => trail(l, v).stroke({ width, color, alpha, cap: 'round', join: 'round' });
  { const g = roads.addChild(new Graphics()); for (const [w, c, a] of [[12, 0x2a1508, .5], [8.5, 0x7a4c22, 1], [6, 0xe6c388, 1], [2, 0xfff0c8, .55]]) for (const l of lane) line(g, l.pts, w, c, a); }
  for (const l of lane) { l.lit = roads.addChild(new Graphics()); line(l.lit, l.pts, 15, 0xffc030, .35); line(l.lit, l.pts, 7, 0xffe070); line(l.lit, l.pts, 2.5, 0xffffff); l.lit.alpha = 0; }
  // 每條路都是史實的街道，選目標時標出路名
  const WAY = { '越後-加賀': '北陸道', '加賀-越前': '北陸道', '越前-近江': '北國街道', '越前-美濃': '美濃街道', '近江-美濃': '中山道', '美濃-信濃': '中山道', '信濃-上野': '中山道', '上野-武藏': '中山道', '武藏-相模': '東海道', '相模-駿河': '東海道', '駿河-三河': '東海道', '三河-尾張': '東海道', '尾張-伊勢': '東海道', '伊勢-近江': '東海道', '近江-山城': '東海道', '山城-攝津': '西國街道', '尾張-美濃': '美濃路', '三河-信濃': '三州街道', '信濃-甲斐': '甲州街道', '甲斐-相模': '鎌倉往還', '甲斐-武藏': '甲州街道', '甲斐-駿河': '駿州往還', '信濃-越後': '北國街道', '越後-上野': '三國街道' }, wayOf = (p, q) => WAY[`${D.names[p]}-${D.names[q]}`] ?? WAY[`${D.names[q]}-${D.names[p]}`] ?? '';
  for (const l of lane) { const m = l.pts[l.pts.length >> 1], t = l.sign = names.addChild(new Text({ text: wayOf(l.p, l.q), style: { fontFamily: '"Noto Serif TC", serif', fontWeight: '900', fontSize: 40, fill: '#ffe39a', stroke: { color: '#3a1606', width: 12, join: 'round' } } })); t.anchor.set(.5); t.position.set(m.x, m.y); t.visible = false; }
  // 從 a 走到 b：沿街道的等距位置（t 從 0 到 1）
  const route = (a, b) => { const l = lane.find(l => l.p === a && l.q === b || l.p === b && l.q === a), v = l.p === a ? l.pts : [...l.pts].reverse(), d = [0]; for (let i = 1; i < v.length; i++) d.push(d[i - 1] + Math.hypot(v[i].x - v[i - 1].x, v[i].y - v[i - 1].y)); const len = d.at(-1); return { len, at: t => { const s = Math.max(0, Math.min(1, t)) * len; let i = 1; while (i < v.length - 1 && d[i] < s) i++; const k = (s - d[i - 1]) / (d[i] - d[i - 1]); return { x: v[i - 1].x + (v[i].x - v[i - 1].x) * k, y: v[i - 1].y + (v[i].y - v[i - 1].y) * k }; } }; };

  // 行軍：街道跟著部隊前進，一路染成那一家的顏色
  const advance = (a, b, c) => {
    const base = ground.addChild(new Graphics()), g = ground.addChild(new Graphics()), path = route(a, b), pts = q => { const n = Math.max(2, Math.ceil(q * path.len / 8)); return Array.from({ length: n + 1 }, (_, i) => path.at(q * i / n)); }, C = D.color[c], hex = f => C.reduce((v, k) => v << 8 | f(k), 0), main = hex(k => Math.round(k * .85 + 38)), core = hex(k => Math.round(k + (255 - k) * .62)); let at = 0; line(base, pts(1), 13, 0x140a06, .42); base.alpha = 0; tween(500, t => { if (!base.destroyed) base.alpha = t; });
    const to = q => { at = Math.max(0, Math.min(1, q)); g.clear(); if (at < .01) return; const v = pts(at), h = v.at(-1); const o = path.at(Math.max(0, at - 14 / path.len)), d = Math.atan2(h.y - o.y, h.x - o.x), tip = (n, color) => g.poly([[n * 1.5, 0], [-n * .7, n], [-n * .7, -n]].flatMap(([x, y]) => [h.x + x * Math.cos(d) - y * Math.sin(d), h.y + x * Math.sin(d) + y * Math.cos(d)])).fill(color); line(g, v, 26, core, .28); line(g, v, 17, 0x1a0c08); line(g, v, 13, 0xfff4d8); line(g, v, 9, main); tip(21, 0x1a0c08); tip(17, 0xfff4d8); tip(12, main); };
    return { path, to, slide: (q, ms) => { const s = at; return tween(ms, t => to(s + (q - s) * t)); }, end: ms => tween(ms, t => { base.alpha = g.alpha = 1 - t; if (t === 1) { base.destroy(); g.destroy(); } }) };
  };

  // 城、旗、名字
  const city = D.names.map((n, p) => {
    const c = new Container(), big = D.cst[p] >= 60, k = new Sprite(pic(big ? 'keep.webp' : 'castle.webp')), px_ = big ? 40 : 28; c.position.set(D.x[p], D.y[p]); c.zIndex = D.y[p]; k.anchor.set(.5, .86); k.scale.set(big ? .33 : .225); const pole = new Graphics().rect(px_, -74, 2.6, 78).fill(0x6a4018).rect(px_, -74, 1, 78).fill(0xb07a3a).circle(px_ + 1.3, -76, 3).fill(0xf0c24c);
    const f = new MeshPlane({ texture: flagTex[own[p]], verticesX: 9, verticesY: 3 }); f.position.set(px_ + 2, -72); f.scale.set(.3); const base = Float32Array.from(f.geometry.getBuffer('aPosition').data);
    const t = new Text({ text: n, style: { fontFamily: '"Noto Serif TC", serif', fontWeight: '900', fontSize: 40, fill: '#fff', stroke: { color: '#120c18', width: 10, join: 'round' } } }); t.anchor.set(.5, 0); t.scale.set(.6); t.position.set(D.x[p] - (p === 15 ? 47 : 0), D.y[p] + (p === 15 ? 4 : 13)); names.addChild(t);
    // 免戰牌：剛易主的城掛上，城主下次行動時拿下
    const stamp = (text, color) => { const seal = names.addChild(new Container()), w = new Text({ text, style: { fontFamily: '"Noto Serif TC", serif', fontWeight: '900', fontSize: 44, fill: '#fff6dc' } }); w.anchor.set(.5, .53); seal.addChild(new Graphics().circle(0, 0, 37).fill(0x1a0c08).circle(0, 0, 34).fill(0xe8c25a).circle(0, 0, 29).fill(color), w); seal.position.set(D.x[p] - 36, D.y[p] - 40); seal.visible = false; return seal; }, seal = stamp('免', 0xa81c16);
    c.addChild(k, pole, f); units.addChild(c); return { c, k, f, base, t, seal };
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
  const TACT = ['火計', '伏兵', '鼓舞', '偵察', '動員', '斷糧', '鐵砲', '工兵'], give = c => decks[c].length < 6 && decks[c].push(Math.random() * 8 | 0);
  const battle = makeBattle({ app, D, PIXI, soldierTex, glowTex, slashTex, puffTex: Texture.from(canvas(128, 128, g => { for (let i = 0; i < 9; i++) { const x = 64 + Math.cos(i * 2.4) * 22 * (i > 0), y = 64 + Math.sin(i * 2.4) * 20 * (i > 0), q = g.createRadialGradient(x, y, 0, x, y, 34); q.addColorStop(0, '#ffffff66'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } })), tween, wait, play, drum, pick, rnd, calm, world, setSpeed: v => speed = v, fit: () => { app.resize(); resize(); } }); app.renderer.on('resize', () => battle.layout());

  // ---------- 出兵 ----------
  const go = e => { e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }, say = s => { const h = $('#hint'), same = h.textContent === s; h.textContent = s; h.hidden = !s; if (!same) go(h); };
  const wipe = async f => { $('#veil').className = 'on'; await new Promise(r => setTimeout(r, calm ? 0 : 430)); f(); requestAnimationFrame(() => $('#veil').className = ''); };          // 一筆濃墨刷過去，換畫面
  const show = (el, ms) => { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); return wait(ms); };
  async function cutin(c, word, flip, dead) { const e = $('#cut'); e.classList.toggle('dead', !!dead); e.style.setProperty('--c', `rgb(${mix(D.color[c], [30, 10, 20], .35)})`); e.classList.toggle('flip', !!flip); portrait(e.querySelector('img'), c); e.querySelector('span').textContent = D.clans[c] + D.lords[c]; e.querySelector('strong').textContent = word; drum(0, 1); drum(.24, .75, 1.08); drum(.48, 1.1, .92); if (dead) { drum(.95, 1.2, .7); play('clash2', { v: .3, t: .93, rate: .7 }); drum(1.4, 1.4, .6); play('clash5', { v: .35, t: 1.38, rate: .6 }); } await show(e, dead ? 2900 : 1500); e.classList.remove('on'); }
  const gift = p => SKILL[own[p]], fare = (p, n) => Math.floor(n * (gift(p).food ?? 1) / 5), haul = p => Math.floor((rice[p] + 1) * 5 / (gift(p).food ?? 1)) - 1;          // 各家技巧（skill.js）；fare：n 人出兵要多少米，haul：現有的米最多帶幾人
  const power = (n, t) => (n >> 2) * (50 + t) / 25, count = c => own.filter(v => v === c).length, rn = n => Math.random() * n | 0, near = p => D.names.map((_, q) => q).filter(q => adj(p, q));
  const add = (a, p, v, cap = 999) => { const o = a[p]; a[p] = Math.max(0, Math.min(cap, o + v)); return a[p] - o; }, join = (p, n, t) => { n = Math.min(n, 999 - sol[p]); if (n <= 0) return; trn[p] = Math.round((sol[p] * trn[p] + n * t) / (sol[p] + n)); sol[p] += n; };
  const banner = s => { $('#banner').textContent = s; show($('#banner'), 0); }, center = (p, z = 1, ms = 500) => look(D.x[p], D.y[p], z, ms);
  // 城上跳出的數字
  function pop(p, text, color = '#fff', dy = 0) { const t = air.addChild(new Text({ text, style: { fontFamily: '"Noto Sans TC","Noto Serif TC",sans-serif', fontWeight: '900', fontSize: 60, fill: color, stroke: { color: '#120a0c', width: 13, join: 'round' } } })), z = Math.max(.42, 21 / 60 / (fit * cam.z)); t.anchor.set(.5); return tween(1700, k => { t.position.set(D.x[p], D.y[p] - 62 + dy - 34 * Math.min(1, k * 1.8)); t.scale.set(z * (k < .1 ? .5 + k * 6 : 1.1 - Math.min(.1, (k - .1) * .8))); t.alpha = k > .75 ? (1 - k) * 4 : 1; if (k === 1) t.destroy(); }); }
  const burst = (p, tint, n = 14, up = -70) => { for (let i = 0; i < n; i++) puff(D.x[p] + rnd(-34, 34), D.y[p] + rnd(-16, 14), { tint, a: .8, z: rnd(.08, .2), vx: rnd(-16, 16), vy: rnd(up, up * .3), ms: rnd(600, 1200), add: 1, grow: .4 }); };
  const squad = (p, thrust, ms = 1200) => { const v = [-1, 0, 1].map(i => { const s = soldier(own[p], D.x[p] - 30 + i * 30, D.y[p] + 34 + (i & 1) * 8, 1); s.alpha = 0; return s; }); return tween(ms, t => v.forEach((s, i) => { s.alpha = Math.min(1, t * 6, (1 - t) * 6); s.texture = soldierTex(s.c)[thrust ? Math.sin(now / 110 + i) > 0 ? 3 : 0 : 0]; if (t === 1) s.destroy(); })); };

  // ---------- 同盟：規則在 pact.js ----------
  const pact = makePact({ own: () => own, loy: () => loy, near: p => near(p), turn: () => year * 4 + season, me: () => me }), LIMIT_ = '任何一方達到五國，同盟就會自動解除';
  const seat = c => { let b = -1; for (let p = 0; p < N; p++) if (own[p] === c && (b < 0 || sol[p] > sol[b])) b = p; return b; };
  // 每次有城易主、每次換季都檢查：有人達到五國、同盟期滿，或其中一家滅亡
  async function sweep() {
    const all = pact.sweep(), out = all.filter(v => v.why === 'limit'), old = [...new Set(all.filter(v => v.why === 'end').flatMap(v => [v.a, v.b]))]; if (all.length) refresh();
    for (const v of out) { const big = count(v.a) >= pact.LIMIT ? v.a : v.b, mine = v.a === me || v.b === me; if (mine) { banner('同盟解除'); drum(0, 1, .8); drum(.5, .9, .7); } say(`${D.clans[big]}已達五國，${D.clans[v.a]}與${D.clans[v.b]}的同盟解除！${mine ? '下一季起就可能開戰' : ''}`); await wait(mine ? 3200 : 1500); if (mine) $('#banner').classList.remove('on'); }
    if (old.length) { const mine = old.includes(me); if (mine) { banner('盟約期滿'); drum(0, 1, .8); } say(`${old.map(c => D.clans[c]).join('、')}的同盟期滿解散。`); await wait(mine ? 3200 : 1800); if (mine) $('#banner').classList.remove('on'); }
  }
  async function propose(p, t) {
    const c = own[t], o = pact.odds(me, c, p), foe = pact.foe(me, c); if (!await sheet({ title: `與${D.clans[c]}結盟`, text: `成功率 ${o.sum}%：${o.list.map(([n, v]) => `${n}${v < 0 ? '−' : '＋'}${Math.abs(v)}`).join('、')}${foe >= 0 ? `（${D.clans[foe]}）` : ''}。`, warn: `結盟後互不攻打，可以互派援軍。注意：${LIMIT_}。現在我方 ${count(me)} 國，${D.clans[c]} ${count(c)} 國。`, back: '返回', ok: `派使者（金${pact.COST}）` })) return cancel();
    mode = 'idle'; clearReach(); gold[p] -= pact.COST; acted[p] = 1; refresh(); if (rn(100) >= o.sum) { drum(0, 1, .6); say(`${D.clans[c]}婉拒了結盟…`); pop(t, '婉拒', '#ff8a78'); return save(); }
    pact.sign(me, c); busy = true; refresh(); burst(t, 0x70b8ff, 24); burst(p, 0x70b8ff, 24); await cutin(c, '結盟！'); busy = false; refresh(); say(`與${D.clans[c]}結為盟友！記住：${LIMIT_}`); save();
  }
  async function askCut(c) {
    if (busy || over || !pact.allied(me, c)) return; if (!await sheet({ title: `與${D.clans[c]}撤盟？`, text: '我方各國民心 −10，兩年內較難再找到盟友。下一季起雙方才能開戰。', back: '返回', ok: '撤盟' })) return mode === 'aim' ? cancel() : undefined;
    pact.cut(me, c); mode = 'idle'; clearReach(); refresh(); drum(0, 1, .7); drum(.4, .8, .6); say(`與${D.clans[c]}的同盟解除了。`); for (let p = 0; p < N; p++) if (own[p] === me) pop(p, '民心 −10', '#d9a0ff'); save();
  }
  // 換季時電腦的外交
  async function envoys() {
    for (const e of pact.season()) {
      if (e.kind === 'ask') { if (pact.block(e.a, me)) continue; const s0 = speed; speed = 1; await center(seat(e.a), 1.2, 500); const yes = await sheet({ title: `${D.clans[e.a]}派來使者求盟`, text: `「${D.clans[e.foe]}勢大，願與貴家聯手。」結盟後互不攻打，可以互派援軍。`, warn: `注意：${LIMIT_}。現在我方 ${count(me)} 國，${D.clans[e.a]} ${count(e.a)} 國。`, back: '婉拒', ok: '結盟' }); speed = s0; if (yes) { pact.sign(e.a, me); refresh(); await cutin(e.a, '結盟！'); say(`與${D.clans[e.a]}結為盟友！`); } continue; }
      refresh(); const mine = e.b === me; if (e.kind === 'cut' && mine) { await center(seat(e.a), 1.2, 500); await cutin(e.a, '撤盟！', true); say(`${D.clans[e.a]}撕毀了與我方的同盟！下一季起可能開戰`); await wait(1800); } else { say(e.kind === 'cut' ? `${D.clans[e.a]}與${D.clans[e.b]}撤盟。` : `${D.clans[e.a]}與${D.clans[e.b]}結盟，共抗${D.clans[e.foe]}。`); await wait(1400); }
    }
  }

  // ---------- 援軍：街道直接相連的自家城和盟友能派，最多三分之一的兵，第三天才趕到 ----------
  const spare = (h, b) => Math.max(0, Math.min(Math.floor(sol[h] / 3), haul(h), 999 - sol[b])), helpers = (b, at) => near(b).filter(h => (own[h] === own[b] || own[h] !== at && pact.allied(own[h], own[b]) && !pact.peace(own[h], at)) && spare(h, b) >= 5), hname = (h, b) => D.names[h] + (own[h] === own[b] || own[h] === me ? '' : `（${D.clans[own[h]]}）`), sorted = (hs, b) => hs.sort((x, y) => spare(y, b) - spare(x, b));
  async function askAid(b, sent, ta, at, mate) {
    const ours = own[b] === me, hs = sorted(helpers(b, at).filter(h => ours || own[h] === me), b); if (!hs.length) return null; const cry = `${ours ? '' : `盟友${D.clans[own[b]]}的`}${D.names[b]}告急！`, info = `${D.clans[at]}軍 ${sent} 人・訓練 ${ta}${mate ? `，盟軍 ${mate.n} 人第三天到` : ''}。守軍 ${sol[b]} 人・訓練 ${trn[b]}・城防 ${cst[b]}`; speed = 1;
    for (;;) {
      let h = hs[0]; if (hs.length > 1) { const k = await sheet({ title: `${cry}從哪裡派援軍？`, text: info, back: '不派援軍', opts: hs.map(q => ({ name: hname(q, b), sub: `兵 ${sol[q]}・訓練 ${trn[q]}，最多派 ${spare(q, b)}` })) }); if (k === null) return null; h = hs[k]; }
      const max = spare(h, b), r = await sheet({ title: hs.length > 1 ? `${hname(h, b)}援軍` : `${cry}從${hname(h, b)}派援軍？`, text: info, back: hs.length > 1 ? '換一座城' : '不派援軍', fields: [{ key: 'n', name: '援軍', max, val: max }], note: v => `第三天趕到，耗米 ${fare(h, v.n)}，${D.names[h]}留守 ${sol[h] - v.n} 人`, ok: '派出' }); if (r) return r.n ? { h, n: r.n } : null; if (hs.length < 2) return null;
    }
  }
  // 電腦：勝負在兩可之間才派；差太多就不白送
  // ---------- 聯合進攻：只能請盟友，最多三分之一的兵、付得起多少請多少，第三天趕到，打下的城歸主攻方 ----------
  const lend = (h, p) => Math.min(Math.floor(sol[h] / 3), haul(h), gold[p] < 10 ? 0 : gold[p] * 2), mates = (p, t) => near(t).filter(h => h !== p && own[h] !== own[p] && own[h] !== own[t] && pact.allied(own[h], own[p]) && !pact.peace(own[h], own[t]) && Math.min(Math.floor(sol[h] / 3), haul(h)) >= 10).sort((x, y) => sol[y] - sol[x]);
  // 玩家請盟友。回傳 { h, n } 是談成，'no' 是被拒絕，null 是返回
  async function askJoin(p, t) {
    const hs = mates(p, t).filter(h => !pact.refused(me, own[h])); for (;;) {
      let h = hs[0]; if (hs.length > 1) { const k = await sheet({ title: '請哪位盟友一起進攻？', text: `從${D.names[p]}付謝禮，現有金 ${gold[p]}`, back: '返回', opts: hs.map(q => ({ name: hname(q, t), sub: `兵 ${sol[q]}・訓練 ${trn[q]}，最多請 ${lend(q, p)}，答應率 ${pact.will(own[q], own[t])}%` })) }); if (k === null) return null; h = hs[k]; }
      const max = lend(h, p), poor_ = gold[p] * 2 < Math.floor(sol[h] / 3), c = own[h], r = await sheet({ title: `請${hname(h, t)}聯合進攻`, text: `答應率 ${pact.will(c, own[t])}%${count(own[t]) >= 3 ? '（對手勢力大）' : ''}。第三天趕到，打下的城歸我方，活下來的盟軍會回去。`, warn: poor_ ? `金 ${gold[p]}，最多只請得起 ${max} 人` : '', fields: [{ key: 'n', name: '盟軍', min: 10, max, val: max }], note: v => `答應才付謝禮：金 ${pact.fee(v.n)}`, back: hs.length > 1 ? '換一家' : '返回', ok: '聯合出陣' });
      if (r) { if (rn(100) < pact.will(c, own[t])) return { h, n: r.n }; pact.refuse(me, c); drum(0, 1, .6); save(); return 'no'; } if (hs.length < 2) return null;
    }
  }
  // 電腦請盟友；盟友是玩家就開口問
  async function aiJoin(p, t, s, bw) {
    const c = own[p], alone = power(s, trn[p]) > bw, h = mates(p, t).find(h => lend(h, p) >= 10 && !pact.refused(c, own[h])); if (h === undefined || power(s, trn[p]) > bw * 1.8) return null; const max = lend(h, p); if (power(s, trn[p]) + .7 * power(max, trn[h]) <= bw) return null;
    if (own[h] !== me) { if (rn(100) < pact.will(own[h], own[t])) return { h, n: max }; pact.refuse(c, own[h]); return null; }
    const s0 = speed; speed = 1; await center(t, 1.2, 500); const r = await sheet({ title: `盟友${D.clans[c]}邀我方聯合進攻`, text: `目標：${D.clans[own[t]]}的${D.names[t]}（兵 ${sol[t]}・城防 ${cst[t]}）。${D.clans[c]}出兵 ${s} 人，打下的城歸${D.clans[c]}。`, warn: '派出的兵會有折損，活下來的回到原城。', fields: [{ key: 'n', name: '出借', min: 10, max, val: max }], note: v => `從${D.names[h]}派出，耗米 ${fare(h, v.n)}，留守 ${sol[h] - v.n} 人，收謝禮金 ${pact.fee(v.n)}`, back: '婉拒', ok: '出兵' }); speed = s0; if (r) return { h, n: r.n }; pact.refuse(c, me); return null;
  }
  const aiAid = (b, sent, ta, at) => { const h = sorted(helpers(b, at).filter(h => own[h] !== me), b)[0]; if (h === undefined) return null; const k = power(sent, ta) / Math.max(1, power(sol[b], trn[b]) * (1 + (cst[b] >> 2) / 50)); return k < .5 || k > 3 || spare(h, b) < 10 ? null : { h, n: spare(h, b) }; };

  // ---------- 出兵：玩家參戰就進卡牌合戰，別家互打只在地圖上走一趟 ----------
  let go_ = 0;
  // 援軍打完仗，沿街道走回原來的城
  function homeward(b, h, k, big) {
    const path = route(b, h), dir = D.x[h] >= D.x[b] ? 1 : -1, s = Array.from({ length: big ? 6 : 3 }, (_, i) => Object.assign(soldier(own[h], D.x[b], D.y[b], dir), { d: i })); pop(h, `援軍歸來 ${k}`, '#8df08a');
    tween(big ? 2000 : 1100, t => s.forEach(v => { if (t === 1) return v.destroy(); const q = Math.max(0, Math.min(1, t * 1.35 - v.d * .07)), o = path.at(q); step(v, o.x, o.y + 16); v.alpha = Math.min(1, q * 9, (1 - q) * 9); }));
  }
  async function attack(a, b, sent, mate) {
    const at_ = own[a], foe = own[b], mine = at_ === me, big = mine || foe === me, ta = trn[a], A = { x: D.x[a], y: D.y[a] }, B = { x: D.x[b], y: D.y[b] }, dir = B.x >= A.x ? 1 : -1; let got = ''; mode = 'march'; clearReach(); sol[a] -= sent; rice[a] = Math.max(0, rice[a] - fare(a, sent)); acted[a] = 1; if (mate) { const { h, n } = mate, f = pact.fee(n); sol[h] -= n; rice[h] = Math.max(0, rice[h] - fare(h, n)); gold[a] -= f; add(gold, h, f); mate.trn = trn[h]; pact.fight(own[h], foe); } refresh();
    const road = advance(a, b, at_), path = road.path, dist = path.len, pt = path.at, M = pt(.5), zoom = app.screen.width < 700 ? 1.7 : 2.1;
    if (big) { play('horn_go', { v: .85 }); say(mine ? '' : `${D.clans[at_]}軍 ${sent} 人攻向 ${D.names[b]}！`); await Promise.all([cutin(at_, mine ? '出陣！' : '來襲！', !mine), wait(500).then(() => look(M.x, M.y - 20, zoom, 1000))]); } else { say(`${D.clans[at_]}軍進攻${D.names[b]}…`); await center(b, 1, 450); }
    if (mate) { say(`盟友${D.clans[own[mate.h]]}從${D.names[mate.h]}出兵 ${mate.n} 人聯攻，第三天趕到！`); play('horn', { v: .5 }); pop(mate.h, `聯攻 ${mate.n}`, '#6fd6ff'); await wait(big ? 1500 : 700); }
    pact.fight(at_, foe); const help = await askAid(b, sent, ta, at_, mate) || (foe === me ? null : aiAid(b, sent, ta, at_)), ally = help && own[help.h] !== foe; if (help) { const { h, n } = help; sol[h] -= n; rice[h] = Math.max(0, rice[h] - fare(h, n)); help.trn = trn[h]; refresh(); if (big) { say(`${ally ? '盟友' + D.clans[own[h]] : ''}${D.names[h]}派出援軍 ${n} 人，第三天趕到！`); play('horn', { v: .5 }); } pop(h, `援軍 ${n}`, '#8df08a'); }
    const stop = Math.max(.35, 1 - 92 / dist), n = big ? Math.max(6, Math.min(12, Math.round(sent / 22) * 3)) : 3, m = big ? Math.max(3, Math.min(9, Math.round(sol[b] / 11))) : 3;
    const men = Array.from({ length: n }, (_, i) => Object.assign(soldier(at_, A.x, A.y, dir), { row: i / 3 | 0, col: i % 3 - 1, lag: (i / 3 | 0) * (34 / dist) })), guard = Array.from({ length: m }, (_, i) => { const s = soldier(foe, B.x, B.y, -dir); s.hx = B.x - dir * (14 + (i / 3 | 0) * 31) + rnd(-4, 4); s.hy = B.y + 28 + (i % 3 - 1) * 25; return s; }); let dust = 0, cry = 0; const walk = big ? 1700 + dist * 9 : 900 + dist * 4, feet = play('march', { v: big ? .75 : .5, loop: true }); drum(0, big ? .8 : .55); await lag();
    guard.forEach(s => tween(big ? 700 : 350, t => { step(s, B.x + (s.hx - B.x) * t, B.y + (s.hy - B.y) * t); if (t === 1) s.texture = soldierTex(foe)[0]; }));
    go_ = 1; await tween(walk, t => { road.to(Math.min(1 - 46 / dist, t * (stop + n / 3 * 34 / dist) + Math.min(1, t * 6) * 120 / dist)); men.forEach(s => { const q = Math.max(0, t * (stop + n / 3 * 34 / dist) - s.lag), p = pt(Math.min(stop - s.row * 32 / dist, q)); s.alpha = Math.min(1, q * 14); step(s, p.x + s.col * 11 * -dir, p.y + s.col * 24 + 16); }); if (now - dust > 90) { dust = now; const s = men[rn(n)]; if (s.alpha === 1) puff(s.x, s.y, { tint: 0xcdb084, a: .45, z: .12, ms: 800 }); } if (big && !cry && (1 - t) * walk < 1000) { cry = 1; play('charge', { v: 1 }); drum(0, 1, .9); } }); feet.stop(.4);
    const o = { ac: at_, dc: foe, n: sent, m: sol[b], ta, td: rice[b] ? trn[b] : trn[b] >> 1, cst: cst[b], place: D.names[b], deckA: decks[at_], deckD: decks[foe], side: mine ? 0 : 1, starve: !rice[b], aid: help && { n: help.n, trn: help.trn, from: hname(help.h, b) }, join: mate && { n: mate.n, trn: mate.trn, from: hname(mate.h, b) } }; let r;
    if (big) { wars++; bgm.play('battle', .8); await wait(450); r = await battle.fight(o); bgm.play(TUNE[season]); Object.assign(cam, { x: B.x, y: B.y - 20, z: zoom }); clampCam(); }
    else { r = battle.sim(o); let hit = 0; await tween(900, () => { men.concat(guard).forEach(s => s.texture = soldierTex(s.c)[Math.sin(now / 90 + s.k * 5) > 0 ? 3 : 0]); if (now - hit > 160) { hit = now; const x = B.x - dir * 50 + rnd(-20, 20), y = B.y + rnd(-26, 20); puff(x, y, { tex: slashTex, a: 1, z: .4, r: rnd(-1, 1), vx: 0, vy: 0, ms: 180, add: 1, tint: 0xffffff }); pick('clash', 8, { v: .22 }); } }); }
    const win = r.win; if (help) { if (!r.got) join(help.h, help.n, help.trn); else if (!win) { const k = Math.min(r.d - 1, Math.round(r.d * help.n / (help.n + sol[b]))); if (k > 0) { r.d -= k; join(help.h, k, help.trn); help.k = k; } } }          // 沒趕上就直接回原城；守住了，活下來的也回原城
    if (mate) { mate.k = r.joined ? Math.max(0, Math.min(r.a - 1, Math.round(r.a * mate.n / (mate.n + sent)))) : mate.n; if (r.joined) r.a -= mate.k; join(mate.h, mate.k, mate.trn); }          // 盟軍活下來的（或還沒趕到的）回原城
    if (win) {
      own[b] = at_; sol[b] = Math.max(1, r.a); trn[b] = Math.min(100, ta + 4); loy[b] = Math.floor(loy[b] * (gift(b).hold ?? 2 / 3)); cst[b] -= cst[b] >> 2; acted[b] = safe[b] = 1; if (rn(2) && give(at_)) got = TACT[decks[at_].at(-1)];
      road.slide(1, 650); const s = men, h = s.map(v => [v.x, v.y]); guard.forEach(v => tween(300, t => v.alpha = 1 - t)); s.forEach((v, i) => tween(650, t => { step(v, h[i][0] + (B.x - h[i][0]) * t, h[i][1] + (B.y - h[i][1]) * t); v.alpha = 1 - Math.max(0, t - .7) / .3; })); await wait(big ? 450 : 200); await conquer(b, at_); if (mate?.k && r.joined) homeward(b, mate.h, mate.k, big); if (big) { banner(mine ? `攻下${D.names[b]}！` : `${D.names[b]}失守…`); drum(0, 1.1); drum(.3, .9); } else say(`${D.names[b]}落入${D.clans[at_]}之手。`);
    } else {
      if (r.a > 0) join(a, r.a, ta); sol[b] = Math.max(1, r.d); add(trn, b, 3, 100); cst[b] -= cst[b] >> 3; if (big) { banner(mine ? `${D.names[b]}久攻不下…` : `守住了${D.names[b]}！`); drum(.1, 1, .8); drum(.8, .9, .7); if (!mine) play('victory', { v: .8 }); } if (help?.k) homeward(b, help.h, help.k, big); if (mate?.k && r.joined) homeward(b, mate.h, mate.k, big);
      road.slide(0, big ? 1400 : 700); men.forEach(s => { const h = [s.x, s.y]; s.scale.x *= -1; tween(big ? 1400 : 700, t => { step(s, h[0] + (A.x - h[0]) * t, h[1] + (A.y - h[1]) * t); s.alpha = 1 - Math.max(0, t - .7) / .3; }); });
    }
    await wait(big ? win ? 1900 : 1600 : 700); if (win && !count(foe)) { if (mine) kills++; if (big) await center(b, 1, 300); if (foe === me) lost = [D.names[b], at_]; else await cutin(foe, '滅亡', true, true); } road.end(300); if (big) await center(b, 1, 700); [...men, ...guard].forEach(s => s.destroy()); if (big) $('#banner').classList.remove('on'); refresh();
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
  const gifts = c => [['內政', SKILL[c].home], ['戰鬥', SKILL[c].war]].map(([k, [n, s]]) => { const p = document.createElement('p'), e = (t, v) => Object.assign(document.createElement(t), { textContent: v }); p.append(e('i', k), e('b', n), e('span', s)); return p; });
  const sheet = ({ title, art, text = '', warn, opts, fields, note, ok = '確定', back, card, extra }) => new Promise(done => {
    let res = null; const el = (t, o = {}) => Object.assign(document.createElement(t), o), f = el('form', { method: 'dialog' }), hint = el('p', { className: 'note' }), val = {}, upd = () => { hint.textContent = note ? note(val) : ''; hint.hidden = !note; }; f.append(el('h3', { textContent: title })); if (card != null) { const i = el('i', { className: 'face' }); i.style.setProperty('--i', card); f.append(i); } if (art != null) { const v = el('div', { className: 'gifts' }); v.append(...gifts(art)); f.append(v); } if (text) f.append(el('p', { textContent: text })); if (warn) f.append(el('p', { className: 'warn', textContent: warn }));
    (opts || []).forEach((o, i) => { const b = el('button', { type: 'button', className: 'opt', disabled: !!o.off }); b.append(el('b', { textContent: o.name }), el('span', { textContent: o.off || o.sub })); b.onclick = () => { res = i; shut(); }; f.append(b); });
    (fields || []).forEach(d => { val[d.key] = d.val; const l = el('label'), out_ = el('output', { textContent: d.val }), s = el('input', { type: 'range', min: d.min ?? 0, max: d.max, value: d.val }); s.setAttribute('aria-label', d.name); s.oninput = () => { val[d.key] = +s.value; out_.textContent = s.value; upd(); }; l.append(el('span', { textContent: d.name }), s, out_); f.append(l); }); f.append(hint); if (extra) { const b = el('button', { type: 'button', className: 'opt', disabled: !!extra.off }); b.append(el('b', { textContent: extra.name }), el('span', { textContent: extra.off || extra.sub })); b.onclick = () => { res = { ...val, extra: true }; shut(); }; f.append(b); }
    const row = el('div', { className: 'row' }), no = el('button', { type: 'button', className: 'chip', textContent: back ?? (fields || opts ? '返回' : '關閉') }); no.onclick = shut; row.append(no); if (fields || ok && !opts && card == null) { const y = el('button', { type: 'button', className: 'big', textContent: ok }); y.onclick = () => { res = fields ? val : true; shut(); }; row.append(y); } f.append(row); [...f.children].forEach((e, i) => e.style.setProperty('--n', i)); dlg.replaceChildren(f); upd(); dlg.onclose = () => done(res); dlg.show();          // 不用 showModal：Chrome 關掉它之後，偶爾忘了讓底下的按鈕恢復可點（亮著卻按不到）
  });
  const shut = () => { if (dlg.classList.contains('out')) return; dlg.classList.add('out'); setTimeout(() => { dlg.classList.remove('out'); dlg.close(); }, calm ? 0 : 150); };
  document.addEventListener('keydown', e => { if (!dlg.open) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } }, true); document.addEventListener('focusin', e => { if (dlg.open && !dlg.contains(e.target)) dlg.querySelector('input,button')?.focus(); });
  const poor = (p, n) => gold[p] < n ? `金不夠，需要 ${n}` : '';
  const done1 = (p, text, name, v, color, tint) => { acted[p] = 1; refresh(); say(`${D.names[p]}：${name}${v >= 0 ? '提升了' : '下降'} ${Math.abs(v)}`); burst(p, tint); pop(p, `${text} +${v}`, color); };
  const CMD = [
    ['開墾', '金20', p => poor(p, 20) || (agr[p] >= 200 && '農業已到頂'), p => { gold[p] -= 20; drum(0, .5, 1.3); done1(p, '農業', '農業', add(agr, p, (6 + rn(6)) * (gift(p).farm ?? 1) | 0, 200), '#a8f07a', 0x9be060); }],
    ['商業', '金20', p => poor(p, 20) || (com[p] >= 200 && '商業已到頂'), p => { gold[p] -= 20; drum(0, .5, 1.6); done1(p, '商業', '商業', add(com, p, (6 + rn(6)) * (gift(p).shop ?? 1) | 0, 200), '#ffd75e', 0xffd040); }],
    ['築城', '金20', p => poor(p, 20) || (cst[p] >= 100 && '城防已到頂'), p => { gold[p] -= 20; pick('clash', 8, { v: .3, rate: .7 }); drum(.1, .6, .8); for (let i = 0; i < 8; i++) puff(D.x[p] + rnd(-30, 30), D.y[p] + 8, { tint: 0xc8b89a, a: .6, z: .2, vy: -30 }); done1(p, '城防', '城防', add(cst, p, 6 + rn(6), 100), '#cfd8ff', 0xb0c0ff); }],
    ['安民', '米或金30', p => gold[p] < 30 && rice[p] < 30 ? '金和米都不夠 30' : loy[p] >= 100 && '民心已到頂', async p => { const k = await sheet({ title: '安撫民心', opts: [{ name: '施米', sub: '花米 30，民心上升', off: rice[p] < 30 && '米不夠' }, { name: '賞金', sub: '花金 30，民心上升', off: gold[p] < 30 && '金不夠' }] }); if (k === null) return; (k ? gold : rice)[p] -= 30; drum(0, .5, 1.4); done1(p, '民心', '民心', add(loy, p, 12 + rn(7), 100), '#ff9ec0', 0xff90b0); }],
    ['買賣', '不佔行動', p => gold[p] < 1 && rice[p] < 1 && '金和米都沒有', async p => { const k = PRICE[season], i = await sheet({ title: '米商', text: `${SPAN[season]}季行情：金 10 可買米 ${Math.floor(k * (gift(p).trade ?? 1))}`, opts: [{ name: '買米', sub: '用金買進兵糧', off: !gold[p] && '沒有金' }, { name: '賣米', sub: '賣掉兵糧換金', off: !rice[p] && '沒有米' }] }); if (i === null) return; const src = i ? rice : gold, conv = v => i ? Math.floor(v * 20 / (k * 3)) : Math.floor(v * k * (gift(p).trade ?? 1) / 10), r = await sheet({ title: i ? '賣米' : '買米', fields: [{ key: 'v', name: i ? '賣出米' : '付出金', max: src[p], val: Math.min(30, src[p]) }], note: v => `可以換到${i ? '金' : '米'} ${conv(v.v)}`, ok: '成交' }); if (!r || !r.v) return; src[p] -= r.v; const g = add(i ? gold : rice, p, conv(r.v)); drum(0, .4, 1.7); refresh(); say(`${i ? '賣米換到金' : '買進米'} ${g}`); pop(p, `${i ? '金' : '米'} +${g}`, '#ffd75e'); }],
    ['徵兵', '每兵金1', p => poor(p, 1) || (sol[p] >= 999 && '兵力已滿'), async p => { const g = gift(p), old = 30 + (g.vet ?? 0), come = n => Math.min(999 - sol[p], Math.floor(n * (g.draft ?? 1))), hurt = n => n ? Math.max(1, Math.round(((n >> 3) + 1) * (g.calm ?? 1))) : 0, room = 999 - sol[p], a = Math.min(gold[p], loy[p] * 2, room), b = Math.min(gold[p] >> 1, room), k = await sheet({ title: '招募士兵', opts: [{ name: '民兵', sub: `每兵金 1，訓練 ${old}，民心會下降`, off: !a && '無法徵兵' }, { name: '傭兵', sub: '每兵金 2，訓練 70', off: !b && '金不夠' }] }); if (k === null) return; const r = await sheet({ title: k ? '僱用傭兵' : '徵召民兵', fields: [{ key: 'n', name: '人數', max: k ? b : a, val: k ? b : a }], note: v => `花金 ${v.n * (k + 1)}${k ? '' : `，${g.draft ? `來 ${come(v.n)} 人，` : ''}民心約降 ${hurt(v.n)}`}`, ok: '招募' }); if (!r || !r.n) return; gold[p] -= r.n * (k + 1); const got = k ? r.n : come(r.n); join(p, got, k ? 70 : old); if (!k) add(loy, p, -hurt(r.n)); acted[p] = 1; play('march', { v: .5 }).stop(1.2); refresh(); squad(p); say(`${D.names[p]}：新兵 ${got} 人入伍`); pop(p, `兵 +${got}`, '#7fe3ff'); }],
    ['訓練', '免費', p => sol[p] < 1 ? '沒有士兵' : trn[p] >= 100 && '訓練已到頂', p => { [0, .3, .6].forEach(t => setTimeout(() => pick('clash', 8, { v: .35 }), t * 1000)); squad(p, 1); done1(p, '訓練', '訓練', add(trn, p, (8 + rn(6)) * (gift(p).train ?? 1) | 0, 100), '#ffb27a', 0xffa050); }],
    ['軍略', '金40', p => decks[me].length >= 6 ? '軍略牌已滿六張' : poor(p, 40), async p => { gold[p] -= 40; give(me); const k = decks[me].at(-1); refresh(); drum(0, .9); drum(.18, .6, 1.2); save(); await sheet({ title: `得到「${TACT[k]}」`, card: 3 + k, text: `${battle.DESC[k]}。手上有 ${decks[me].length} 張軍略牌，不佔行動。` }); }],
    ['謀略', '金40', p => poor(p, 40) || (!near(p).some(q => own[q] !== me) && '沒有相鄰的敵國'), p => aim('plot')],
    ['出兵', '耗米', p => sol[p] < 2 ? '兵力不足' : '', p => aim('war')]];
  const cmds = $('#cmds'); CMD.forEach(([n, s], i) => { const b = document.createElement('button'); b.append(Object.assign(document.createElement('b'), { textContent: n }), Object.assign(document.createElement('small'), { textContent: s })); b.style.setProperty('--ic', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9][i]); if (i === 9) b.className = 'war'; b.onclick = () => run(i); cmds.append(b); });
  async function run(i) { wake(); if (busy && !over) { say('行動進行中，請稍候…點地圖可加速'); return; } if (over) return; const p = cur, why = acted[p] ? '這一國本季已經行動過了' : CMD[i][2](p); if (why) { say(why); drum(0, .35, .7); return; } await CMD[i][3](p); if (mode === 'idle') save(); if (mode === 'idle' && acted[p]) wait(1500).then(() => { if (!busy && mode === 'idle') say(tip()); }); }
  const free = () => own.reduce((a, c, p) => a + (c === me && !acted[p]), 0), tip = () => over ? '按「重選大名」再玩一次' : free() ? `還有 ${free()} 國可以行動` : '全部行動完畢，請按「結束本季」';

  async function plot(p, t) {
    if (pact.allied(me, own[t])) return askCut(own[t]); const c = own[t], no = pact.block(me, c);
    const k = await sheet({ title: `對${D.names[t]}用計`, text: `煽動、收買被識破的機率約 ${25 + (cst[t] >> 2)}%`, opts: [{ name: '煽動', sub: '讓敵國民心下降' }, { name: '收買', sub: '讓敵兵投奔我方' }, { name: `與${D.clans[c]}結盟`, sub: `金 ${pact.COST}，成功率 ${pact.odds(me, c, p).sum}%`, off: no || poor(p, pact.COST) }] }); if (k === null) return cancel(); if (k === 2) return propose(p, t); mode = 'idle'; clearReach(); gold[p] -= 40; acted[p] = 1;
    if (rn(100) < 25 + (cst[t] >> 2)) { drum(0, 1, .6); say('計謀被識破了…'); pop(t, '識破！', '#ff6a58'); } else if (!k) { const v = -add(loy, t, -14 - rn(12)); gloom(t); say(`${D.names[t]}的民心下降 ${v}`); pop(t, `民心 −${v}`, '#d9a0ff'); } else { const v = Math.min((sol[t] >> 3) + 3, sol[t], 200, 999 - sol[p]); sol[t] -= v; join(p, v, trn[t]); squad(p); say(`敵兵 ${v} 人前來投奔`); pop(p, `兵 +${v}`, '#7fe3ff'); pop(t, `兵 −${v}`, '#ff8a78'); } refresh(); save();
  }
  const gloom = t => { drum(0, 1, .6); cam.shake = 6; for (let i = 0; i < 18; i++) puff(D.x[t] + rnd(-50, 50), D.y[t] + rnd(-26, 20), { tint: [0x5a2a78, 0xc03020][i & 1], a: .7, z: rnd(.2, .5), vy: rnd(-70, -20), ms: rnd(800, 1500) }); };
  async function war(p, t) {
    if (own[t] === me) { const r = await sheet({ title: `運往${D.names[t]}`, fields: [['sol', '兵', sol, 1], ['rice', '米', rice, 2], ['gold', '金', gold, 2]].map(([key, name, a, d]) => { const max = Math.min(a[p], 999 - a[t]); return { key, name, max, val: Math.floor(max / d) }; }), ok: '出發' }); if (!r || !(r.sol + r.rice + r.gold)) return cancel(); sol[p] -= r.sol; join(t, r.sol, trn[p]); rice[p] -= r.rice; rice[t] += r.rice; gold[p] -= r.gold; gold[t] += r.gold; acted[p] = 1; mode = 'idle'; clearReach(); busy = true; refresh(); const s = [0, 1, 2].map(i => Object.assign(soldier(me, D.x[p], D.y[p], D.x[t] >= D.x[p] ? 1 : -1), { d: i })), feet = play('march', { v: .5, loop: true }); road = advance(p, t, me); drum(0, .5); await lag(); await tween(1500, k => { road.to(k * 1.5); s.forEach(v => { const q = Math.max(0, Math.min(1, k * 1.2 - v.d * .1)), o = road.path.at(q); step(v, o.x, o.y + 16); v.alpha = Math.min(1, q * 9, (1 - q) * 9); }); }); feet.stop(.3); road.end(300); s.forEach(v => v.destroy()); busy = false; select(t); say(`隊伍抵達${D.names[t]}`); save(); return; }
    if (rice[p] < 1) { cancel(); say('沒有兵糧，無法遠征'); return; } const max = Math.min(sol[p], haul(p)), hs = mates(p, t), free = hs.filter(h => !pact.refused(me, own[h])); let r, mate = null, keep_ = Math.max(1, Math.floor(max * .8)), no = ''; for (;;) { r = await sheet({ title: `進攻${D.names[t]}`, text: `敵軍 ${sol[t]} 人・訓練 ${trn[t]}・城防 ${cst[t]}${rice[t] ? '' : '・斷糧中'}${helpers(t, me).length ? `。${helpers(t, me).map(q => hname(q, t)).join('、')}可能派援軍，第三天趕到` : ''}。敵軍戰法「${SKILL[own[t]].war[0]}」：${SKILL[own[t]].war[1]}。`, warn: no + (count(me) === pact.LIMIT - 1 && pact.of(me).length ? `攻下就滿五國，與${pact.of(me).map(c => D.clans[c]).join('、')}的同盟會自動解除！` : ''), fields: [{ key: 'n', name: '出兵', max, val: keep_ }], note: v => `耗米 ${fare(p, v.n)}，留守 ${sol[p] - v.n} 人`, ok: '出陣', extra: hs.length ? { name: '請盟友聯合進攻', sub: free.map(h => hname(h, t)).join('、') + '，要付謝禮', off: gold[p] < 10 ? '金不足 10，付不出謝禮' : !hs.some(h => !pact.refused(me, own[h])) ? '盟友這一季不出兵' : '' } : null }); if (!r?.extra) break; keep_ = Math.max(1, r.n); const v = await askJoin(p, t); if (v === 'no') no = '盟友婉拒了這次邀請，沒有收謝禮。'; else if (v) { mate = v; r.n = keep_; break; } } if (!r || !r.n) return cancel();
    busy = true; refresh(); const { win, got } = await attack(p, t, r.n, mate); speed = 1; mode = 'idle'; const end = await judge(); busy = false; if (end) return; select(win ? t : p); say(got ? `得到軍略牌「${got}」！` : tip()); save();
  }

  // ---------- 敵國的回合 ----------
  async function ai(p) {
    safe[p] = 0; const c = own[p], g = gift(p); let t = -1, fr = -1, front = 0, bw = 1e9, foe = -1, fw = 0; for (const q of near(p)) { if (own[q] === c) { if (fr < 0 || rn(2)) fr = q; continue; } front = 1; if (safe[q] || pact.peace(c, own[q])) continue; let w = power(sol[q], trn[q]); w += w * (cst[q] >> 2) / 50; if (own[q] === me) { foe = q; fw = w; } if (w < bw) { bw = w; t = q; } }
    if (foe >= 0 && year > 1560 && !rn(3)) { t = foe; bw = fw; }          // 有時會專程盯上玩家
    const s = sol[p] - (sol[p] >> 2); if (t >= 0) { const v = own[t] === me; bw = v && year < 1561 ? 1e9 : bw * (gift(t).est ?? 1) / 8 * (v ? 2 + rn(5) : 8 + rn(6)); }           // 第一年對玩家手下留情；別家互打比較謹慎，兵力才養得起來
    if (t >= 0 && s > 40 && rice[p] >= s / 5 && rn(3)) { const mate = bw < 1e9 ? await aiJoin(p, t, s, bw) : null; if (mate || power(s, trn[p]) > bw) return attack(p, t, s, mate); } acted[p] = 1;
    if (!front && sol[p] > 40 && fr >= 0) { sol[p] -= s; join(fr, s, trn[p]); return; }
    if (rice[p] < sol[p] / 5 && gold[p] >= 30) { gold[p] -= 20; add(rice, p, PRICE[season] * 2 * (g.trade ?? 1) | 0); } if (gold[p] >= 100 && decks[c].length < 4 && !rn(3)) { gold[p] -= 40; give(c); }
    if (t >= 0 && gold[p] >= 80 && !rn(10)) { gold[p] -= 40; const v = -add(loy, t, -12); if (own[t] === me) { await center(t, 1.3, 500); await cutin(c, '煽動！', true); gloom(t); say(`${D.clans[c]}派人煽動${D.names[t]}，百姓不安！`); await Promise.all([pop(t, `民心 −${v}`, '#d9a0ff'), wait(1700)]); refresh(); } return; }
    if (loy[p] < 40 && rice[p] >= 30) { rice[p] -= 30; add(loy, p, 10, 100); return; }
    if (front && gold[p] >= 40 && sol[p] < Math.max(180 + (year - 1560) * 20, t >= 0 ? sol[t] * 1.4 : 0) && rice[p] > sol[p] / 6 && rn(3)) { const n = Math.min(50, gold[p] - 20); gold[p] -= n; join(p, Math.round(n * (g.draft ?? 1)), 30 + (g.vet ?? 0)); add(loy, p, Math.round(-7 * (g.calm ?? 1))); return; }
    if (trn[p] < (g.train ? 85 : 70) && rn(2)) { add(trn, p, 10 * (g.train ?? 1), 100); return; } if (gold[p] >= 20) { gold[p] -= 20; const q = rn(5); add(q < 2 ? agr : q < 4 ? com : cst, p, (6 + rn(6)) * (q < 2 ? g.farm ?? 1 : q < 4 ? g.shop ?? 1 : 1) | 0, q < 4 ? 200 : 100); }
  }
  async function endSeason() {
    wake(); if (busy || over) return; cancel(); if (free() && !await sheet({ title: '結束本季？', text: `還有 ${free()} 國沒有行動。`, ok: '結束' })) return; busy = true; mode = 'ai'; refresh(); say('各國行動中…點地圖可加速');
    for (let c = 0; c < 11; c++) if (c !== me) for (let p = 0; p < N; p++) if (own[p] === c && !acted[p]) { mode = 'ai'; await ai(p); if (await judge()) { speed = 1; busy = false; return; } }
    await newSeason(); speed = 1; busy = false; mode = 'idle'; if (own[cur] !== me) cur = own.indexOf(me); refresh(); center(cur, 1, 500); save();
  }
  // 換季：商稅、秋收、軍糧、天災、民變
  async function newSeason() {
    mode = 'turn'; const s = (season + 1) % 4; if (!s) year++; let g = 0, f = 0; for (let p = 0; p < N; p++) { acted[p] = 0; if (own[p] === me) safe[p] = 0; const k = gift(p), a = add(gold, p, Math.floor((Math.floor(com[p] * (50 + loy[p]) / 400) + 5) * (k.gold ?? 1)) + (k.mine ?? 0)), b = s === 2 ? add(rice, p, Math.floor(agr[p] * (50 + loy[p]) / 100 * (k.rice ?? 1))) : 0; if (own[p] === me) { g += a; f += b; } const v = Math.floor(sol[p] / 10 * (k.food ?? 1)); if (rice[p] >= v) rice[p] -= v; else { rice[p] = 0; sol[p] -= sol[p] >> 3; add(agr, p, 2, 200); if (own[p] === me) pop(p, '缺糧！', '#ff6a58', 26); } if (loy[p] < 50) loy[p] += 3; if (k.loy && loy[p] < 90) loy[p] = Math.min(90, loy[p] + k.loy); }
    await look(W / 2, H / 2, 1, 600); bgm.play(null, .5); play('turn_' + TUNE[s], { v: 1 }); await lag(); $('#wash').style.setProperty('--w', ['#ffc4dcaa', '#c8ffb0aa', '#ffb060aa', '#d8ecffcc'][s]); $('#wash').className = ''; void $('#wash').offsetWidth; $('#wash').className = 'on'; banner(`${year} 年 ${SPAN[s]}`); await lay(s, 900); setTimeout(() => mode !== 'off' && !over && !story.on && bgm.play(TUNE[season]), 1500); ahead(); let news = `各國收取商稅，我方得金 ${g}${f ? `、收米 ${f}` : ''}。`; const p = rn(N), q = rn(4); let at_ = -1;
    if (s === 1 && q < 2) { at_ = p; const v = agr[p] >> 3; agr[p] -= v; news = `${D.names[p]}遭遇颱風，農業 −${v}。`; } else if (s === 2 && !q) { at_ = p; add(rice, p, 60); news = `${D.names[p]}大豐收，米 +60！我方收米 ${f}。`; } else if (s === 3 && !q) { at_ = p; const v = loy[p] >> 3; loy[p] -= v; news = `${D.names[p]}流行疫病，民心 −${v}。`; }
    refresh(); say(news); if (at_ >= 0) s === 2 ? burst(at_, 0xffd860, 24) : gloom(at_); await wait(2600);
    for (let k = 0; k < N; k++) if (loy[k] < 25 && !rn(3)) { sol[k] -= sol[k] >> 3; loy[k] += 15; if (own[k] === me) { gloom(k); say(`${D.names[k]}百姓起義，部分士兵逃散！`); pop(k, '民變！', '#ff6a58'); await wait(1800); } } $('#banner').classList.remove('on');
    await sweep(); await envoys(); say(tip());
  }
  let over = false, lost = null;
  async function judge() {
    if (count(me) && count(me) < N) await sweep();
    if (count(me) === N) { over = true; forget(); await cutin(me, '天下統一！'); say(`${year} 年，${D.clans[me]}${D.lords[me]}統一了天下！`); await story.finale({ me, from: cur, year, wars, kills }); busy = false; reopen(); } else if (!count(me)) { over = true; forget(); say(''); await story.fall({ me, place: lost?.[0] ?? '居城', by: lost?.[1] ?? 0, year, season, wars, kills }); busy = false; reopen(); } else return false; mode = 'idle'; refresh(); return true;
  }

  // ---------- 劇情要用到的地圖演出 ----------
  const story = makeStory({ quiet: k => live.quiet?.(k), D, play, drum, bgm, calm }); story.fires.at($('#gate .fly'));

  // ---------- 存檔：每次行動後記在瀏覽器裡 ----------
  const KEY = 'tenka-hd-1', pack = () => ({ own, sol, trn, agr, com, cst, loy, gold, rice, acted, safe, year, season, wars, kills, cur, me, decks, pact: pact.state }), save = () => { try { over || localStorage.setItem(KEY, JSON.stringify(pack())); } catch {} }, forget = () => { try { localStorage.removeItem(KEY); } catch {} }, load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v?.own?.length === N ? v : null; } catch { return null; } };
  const unpack = v => { ({ own, sol, trn, agr, com, cst, loy, gold, rice, acted, safe = Array(N).fill(0), year, wars = 0, kills = 0, cur, me, decks } = structuredClone(v)); pact.state = structuredClone(v.pact); };

  new ResizeObserver(() => { app.resize(); resize(); }).observe($('#stage'));

  // ---------- 選大名：十一張立繪開場就全部載好，疊在一起只切換透明度 ----------
  const TALE = ['尾張的風雲兒，用火繩槍改寫戰場。', '甲斐之虎，風林火山的騎馬軍團。', '越後之龍，自比毘沙門天的軍神。', '相模的雄獅，坐鎮關東穩健擴張。', '駿河的名門，高雅的東海霸主。', '越前的風雅之主，一乘谷的繁華。', '美濃的巨漢，守著險要的稻葉山城。', '畿內的實力者，離京都最近的人。', '近江的年輕猛將，義無反顧。', '伊勢的劍豪大名，一刀在手。', '加賀一向宗的法主，信眾如海。'];
  const home = c => { let b = -1; for (let p = 0; p < N; p++) if (D.own[p] === c && (b < 0 || D.sol[p] * (D.cst[p] + 50) > D.sol[b] * (D.cst[b] + 50))) b = p; return b; }, faces = $('#faces'); let pickC = me;
  const choose = c => { const d = Math.sign(c - pickC), old = pickC; pickC = c; $('#heroes').style.setProperty('--dir', d); $('#pick').style.setProperty('--c', `rgb(${mix(D.color[c], [20, 8, 14], .25)})`); if (d && !calm) { go($('#pick h2')); ['#pick h2', '#from', '#tale', '#gifts'].forEach((q, i) => $(q).animate([{ opacity: 0, transform: `translateX(${d * 46}px)` }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * 80, easing: 'cubic-bezier(.16,.9,.3,1)', fill: 'backwards' })); } const n = D.own.filter(v => v === c).length; HERO.forEach((h, i) => { h.classList.toggle('in', i === c); h.classList.toggle('was', i === old && old !== c); }); $('#pick h2').textContent = D.clans[c] + D.lords[c]; $('#from').textContent = `居城 ${D.names[home(c)]}・領地 ${n} 國${pact.opening(c).length ? `・盟友 ${pact.opening(c).map(q => D.clans[q]).join('、')}` : ''}・兵\u00a0${D.sol.reduce((a, v, p) => a + (D.own[p] === c ? v : 0), 0)}`; $('#tale').textContent = TALE[c]; $('#gifts').replaceChildren(...gifts(c)); [...faces.children].forEach((b, i) => b.setAttribute('aria-pressed', i === c)); if (old !== c) live.fresh?.(); live.show(); };
  // 會動的大名：載好就換掉靜態立繪；載不到、不支援 WebGL2 或玩家要求減少動態時，照舊用靜態圖
  // 大家共用一個 WebGL 畫布，畫完再貼到各自的畫布上，加再多位也只多用一個 WebGL
  // 記憶體：電腦全部留著；手機只留正在看的和左右兩位。離開畫面就連解開的圖一起清掉，回來時從瀏覽器暫存重讀
  const live = calm ? { show() {} } : (() => {
    const cast = [[0, Nobunaga, 'nobu'], [1, Shingen, 'shingen'], [2, Kenshin, 'kenshin'], [3, Hojo, 'hojo'], [4, Imagawa, 'imagawa'], [5, Asakura, 'asakura'], [6, Saito, 'saito'], [7, Miyoshi, 'miyoshi'], [8, Azai, 'azai'], [9, Kitabatake, 'kitabatake'], [10, Kennyo, 'kennyo']].map(([c, K, as]) => ({ c, K, as, dir: K.name.toLowerCase(), v: null, job: null, bad: false, img: HERO[c], cv: Object.assign(document.createElement('canvas'), { ariaLabel: HERO[c].alt }) }));
    // 角色動作發出的事件 → 遊戲裡現成的音效；只有正在看的那一位會出聲
    // 魔王大笑分兩輪，各是一段算好的音檔，從每輪第一聲「哈」起播；中途才切回來，就從對應的位置接著播
    let laugh = null, masked = 0; const HAHA = [.305, 2.961], hush = () => { [laugh?.s].flat().forEach(s => s?.stop(.2)); laugh = null; }, howl = k => { if (laugh?.dir !== 'shingen') laugh = { dir: 'shingen', s: [] }; laugh.s = [...laugh.s.slice(-1), play(k)]; };
    const FOLEY = { nobunaga: { impact: () => play('maou_hit', { v: 1.3 }), mask: () => { masked = window.nobu.pose.t; laugh = null; drum(0, .8, .6); }, ha: () => { const u = window.nobu.pose.t - masked, r = +(u > 2.8); if (laugh?.r === r) return; const at = Math.max(0, u - HAHA[r]); laugh = { dir: 'nobunaga', r, s: play('maou_laugh' + r, { v: [1.2, 1.5][r], ...at > .1 && { at, fade: .05 } }) }; } },
      shingen: { roar: () => howl('shingen_roar'), shout: () => howl('shingen_shout') } };          // 頭盔的赤獅子和信玄同時開口
    // 鬼面的火聲跟著畫面上的火線走，不看事件（mask 是燒完才發出）：火線一露出就響，燒完就收。從 0.3 秒播起，跳過音檔慢慢變大的那段
    let flame = null; const burning = l => { const b = l.v?.pose.burn, on = Array.isArray(b) && b.some(k => k > .06 && k < .95); if (on && !flame) flame = play('fire', { v: .5, at: .3, fade: .06 }); else if (!on && flame) { flame.stop(.35); flame = null; } };
    const box = $('#heroes'), view = new Application(); let boot = null, want = null, act = null, timer = 0, dead = false, hold = false, got = null, line = Promise.resolve();
    const shut = () => $('#pick').className === 'off', idle = ms => new Promise(r => setTimeout(r, ms)), clean = () => box.querySelectorAll('.ghost').forEach(e => e.remove());
    const swap = (l, to) => { const old = HERO[l.c]; if (old === to) return; const seen = old.classList.contains('in') && !shut(); to.className = old.className; to.style.animation = 'none'; HERO[l.c] = to; if (!seen) return old.replaceWith(to); old.classList.add('ghost'); old.after(to); to.animate({ opacity: [0, 1] }, 260).finished.then(() => old.remove(), () => old.remove()); };       // 原地淡入換上，不重播進場
    const all = matchMedia('(pointer:fine)').matches, keep = l => !dead && (shut() ? hold && l.c === pickC : all || [0, 1, 10].includes((l.c - pickC + 11) % 11)), file = (l, q) => `lord/${l.dir}_${q}.js`;
    // 一位大名的圖層包成一個檔案（make_pack.py）；讀進來就把全域的那份拿掉，不多佔記憶體
    const urls = (l, q) => new Promise((done, fail) => { const e = document.createElement('script'), k = `${l.dir}_${q}`; e.src = file(l, q); e.onload = () => { e.remove(); const p = window.LORD?.[k]; if (!p) return fail(Error(k)); delete window.LORD[k]; done(l.K.manifest.layers.map(o => 'data:image/webp;base64,' + p[o.name])); }; e.onerror = () => { e.remove(); fail(Error(`${k} 載不到`)); }; document.head.append(e); });
    const paste = l => { const s = view.canvas, d = l.cv; if (d.width !== s.width || d.height !== s.height) { d.width = s.width; d.height = s.height; } const x = l.x ??= d.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(s, 0, 0); };
    const only = l => cast.forEach(o => { if (o.v) o.v.visible = o === l; }), draw = l => { only(l); view.render(); paste(l); };
    const fit = () => { if (shut() && !hold) return; const k = Math.min(devicePixelRatio || 1, 2), w = Math.round(box.clientWidth * k), h = Math.round(box.clientHeight * k); if (!w || !h) return; view.renderer.resize(w, h); cast.forEach(l => l.v?.scale.set(w / 1024, h / 1536)); if (!view.ticker.started && act?.v) draw(act); };
    const quality = () => matchMedia('(pointer:fine)').matches && box.clientHeight * (devicePixelRatio || 1) > 1536 ? '2x' : '1x';           // 手機一律 1x
    const start = () => boot ??= (async () => {
      await view.init({ preference: 'webgl', backgroundAlpha: 0, antialias: true, autoStart: false, width: 8, height: 8 }); if (view.renderer.context?.webGLVersion !== 2) throw Error('沒有 WebGL2');
      view.canvas.addEventListener('webglcontextlost', lost); view.ticker.add(t => { if (act?.v) { act.v.update(t.deltaMS / 1000); burning(act); if (laugh && act.dir !== laugh.dir) hush(); } }); view.ticker.add(() => { if (act?.v) paste(act); }, null, PIXI.UPDATE_PRIORITY.UTILITY); fit(); new ResizeObserver(fit).observe(box);
    })().catch(e => { lost(); throw e; });
    const load = async l => { if (!keep(l)) { l.job = null; return; } try { await start(); const u = l.urls = await urls(l, quality()), v = await l.K.fromSources(l.K.manifest, Object.fromEntries(l.K.manifest.layers.map((o, i) => [o.name, u[i]])));
      if (!keep(l)) { v.destroy(); l.job = null; return await Assets.unload(u); } window[l.as] = l.v = view.stage.addChild(v); for (const [k, f] of Object.entries(FOLEY[l.dir] ?? {})) v.on(k, () => act === l && !shut() && f()); fit(); draw(l); if (act?.v) only(act); swap(l, l.cv); } catch (e) { l.bad = true; console.warn(HERO[l.c].alt + '改用靜態立繪', e); if (l.urls) await Assets.unload(l.urls).catch(() => {}); } };
    const make = l => l.job ??= line = line.then(() => load(l));          // 一位一位來，不會同時解開好幾位的圖
    const drop = l => { if (!l.v) return; if (act === l) { act = null; view.ticker?.stop(); } l.v.destroy(); window[l.as] = l.v = l.job = null; swap(l, l.img); l.cv.width = l.cv.height = 0; const u = l.urls; line = line.then(() => Assets.unload(u)).catch(() => {}); };          // 銷毀角色，顯示記憶體和解開的圖都還回去
    const trim = () => cast.forEach(l => { if (l !== act && !keep(l)) drop(l); });
    const free = () => { flame?.stop(.2); flame = null; hush(); view.ticker?.stop(); world.visible = true; act = null; cast.forEach(drop); if (view.renderer) view.renderer.resize(8, 8); };
    const lost = () => { dead = true; free(); cast.forEach(l => swap(l, l.img)); };
    const rest = async () => { await idle(1200); const c = pickC; for (const l of [...cast].sort((a, b) => Math.min((a.c - c + 11) % 11, (c - a.c + 11) % 11) - Math.min((b.c - c + 11) % 11, (c - b.c + 11) % 11))) { if (pickC !== c || shut()) return; if (keep(l) && !l.bad) { await make(l); await idle(120); } } };                    // 進場動畫演完，再由近到遠補上其他位
    const show = () => { const open = !shut() && !dead && $('#gate').className === 'off', l = open ? cast.find(o => o.c === pickC && !o.bad) ?? null : null; clearTimeout(timer); clean(); world.visible = !l; want = l; if (open) { hold = false; trim(); }
      if (l) make(l).then(() => { if (want !== l) return; if (!l.v) { if (l.bad) { act = null; view.ticker?.stop(); world.visible = true; } return; } act = l; only(l); view.ticker.start(); trim(); rest(); }); else timer = setTimeout(() => { if (hold) return; if (shut()) free(); else { view.ticker?.stop(); act = null; if (open) { trim(); rest(); } } }, 800); };
    // 開場電影的空檔：一開演就逐位下載（只進瀏覽器暫存，不佔顯示記憶體）；片尾前的黑幕先把第一位準備好
    const quiet = k => { if (k === 'ready') { hold = true; const l = cast.find(o => o.c === pickC && !o.bad); if (l) make(l); } else got ??= (async () => { for (const l of [...cast].sort((a, b) => (b.c === pickC) - (a.c === pickC))) { await new Promise(r => { const e = Object.assign(document.createElement('link'), { rel: 'preload', as: 'script', href: file(l, quality()) }); e.onload = e.onerror = () => { e.remove(); r(); }; setTimeout(r, 20000); document.head.append(e); }); await idle(250); } })(); };
    new MutationObserver(show).observe($('#pick'), { attributeFilter: ['class'] });
    return { show, quiet, fresh: () => cast.forEach(l => { HERO[l.c].style.animation = ''; }), view, cast };
  })();
  D.lords.forEach((l, c) => { const b = document.createElement('button'); b.style.cssText = `--c:rgb(${D.color[c]});--x:${c * 10}%;--n:${c}`; b.setAttribute('aria-label', D.clans[c] + l); b.onclick = () => { wake(); choose(c); drum(0, .3, 1.5); }; faces.append(b); });
  const fresh = c => ({ ...structuredClone({ own: D.own, sol: D.sol, trn: D.trn, agr: D.agr, com: D.com, cst: D.cst }), loy: Array(N).fill(60), gold: Array(N).fill(60), rice: Array(N).fill(90), acted: Array(N).fill(0), safe: Array(N).fill(0), pact: pact.fresh(), year: 1560, season: 0, wars: 0, kills: 0, cur: home(c), me: c, decks: D.lords.map((_, q) => Array.from({ length: q === c ? 3 : 2 }, () => rn(8))) });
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
    const p = cur, c = own[p], mine = c === me; $('h2').textContent = D.names[p]; $('#who').replaceChildren(Object.assign(document.createElement('i'), { style: `background:rgb(${D.color[c]})` }), mine && acted[p] && !over ? D.lords[c] + '・已行動' : D.clans[c] + D.lords[c]); const im = $('#lord img'), [ex, ey] = LINES.eye[c]; portrait(im, c); $('#lord').style.setProperty('--ex', ex / 1024); $('#lord').style.setProperty('--ey', ey / 1024); im.alt = D.clans[c] + D.lords[c]; $('#art').setAttribute('aria-label', im.alt + '的技巧');
    $('dl').replaceChildren(...[['兵', sol], ['訓練', trn], ['金', gold], ['米', rice], ['農業', agr], ['商業', com], ['民心', loy], ['城防', cst]].map(([k, a]) => { const d = document.createElement('div'); d.append(Object.assign(document.createElement('dt'), { textContent: k, style: `--ic:${{ 兵: 5, 訓練: 6, 金: 11, 米: 12, 農業: 0, 商業: 1, 民心: 3, 城防: 15 }[k]}` }), Object.assign(document.createElement('dd'), { textContent: roll(k, p, a[p]) })); if (k === '民心' && a[p] < 30) d.className = 'low'; const o = ROLL[k], w = o?.fly ? performance.now() - o.fly[1] : 9e3; if (o?.t) o.el = d.lastChild; if (w < 1200) { d.classList.add('hit'); const e = Object.assign(document.createElement('em'), { className: 'fly_' + (o.fly[0] < 0 ? ' down' : ''), textContent: (o.fly[0] < 0 ? '−' : '+') + Math.abs(o.fly[0]) }); e.setAttribute('aria-hidden', true); e.style.animationDelay = `-${w}ms`; d.append(e); } return d; }));
    cmds.hidden = !mine || mode === 'aim'; $('#note').hidden = mine && mode !== 'aim'; $('#note').textContent = mode === 'aim' ? '在地圖上點選目標' : !mine && pact.allied(me, c) ? `盟友領地。${LIMIT_}` : !mine ? `敵國領地${own.some((o, q) => o === me && adj(p, q)) ? '，與我方相鄰' : ''}${safe[p] ? '・免戰中' : ''}` : ''; $('#back').hidden = mode !== 'aim'; $('#unpact').hidden = mine || mode === 'aim' || busy || over || !pact.allied(me, c); const lock = busy || over || acted[p]; cmds.classList.toggle('lock', !!lock); [...cmds.children].forEach((b, i) => { const no = lock || CMD[i][2](p); b.style.setProperty('--n', i); b.classList.toggle('no', !!no); b.setAttribute('aria-disabled', !!no); });
    const day = `${year} 年 ${SPAN[season]}`; if ($('#date').textContent !== day) { $('#date').textContent = day; go($('#date')); } const e = $('#end'); e.disabled = busy || over; e.classList.toggle('ready', !busy && !over && !free());
  }
  function select(p) { const same = p === cur, dir = D.x[p] >= D.x[cur] ? 1 : -1; cur = p; refresh(); drum(0, .22, 1.7); prov[p].glow.alpha = 1.3; const g = ground.addChild(new Graphics().ellipse(0, 0, 54, 26).stroke({ color: 0xffe9a0, width: 5 })); g.position.set(D.x[p], D.y[p] + 4); tween(480, t => { g.scale.set(.8 + t * 1.3); g.alpha = 1 - t; if (t === 1) g.destroy(); }); if (!same && !calm) ['#lord', '#info', '#acts'].forEach((q, i) => $(q).animate([{ opacity: 0, transform: `translateX(${dir * (i ? 34 : 60)}px)`, filter: i ? 'none' : 'brightness(2)' }, { opacity: 1, transform: 'none', filter: 'none' }], { duration: 360, delay: i * 55, easing: 'cubic-bezier(.16,.9,.3,1)', fill: 'backwards' })); if (!same && !calm) document.querySelectorAll('#panel dl div').forEach((d, i) => d.animate([{ opacity: 0, transform: `translateX(${dir * 22}px)` }, { opacity: 1, transform: 'none' }], { duration: 280, delay: 90 + i * 26, easing: 'ease-out', fill: 'backwards' })); }
  const about = () => { if (busy || over || dlg.open || mode !== 'idle') return; const c = own[cur]; drum(0, .3, 1.5); sheet({ title: `${D.clans[c]}${D.lords[c]}的技巧`, art: c, back: '關閉', ok: '' }); };
  $('#lord').onclick = about;
  function clearReach() { prov.forEach(o => o.dim = 0); }
  let kind = 'war';
  function aim(k) { kind = k; mode = 'aim'; prov.forEach((o, q) => o.dim = q === cur ? 0 : adj(cur, q) ? own[q] !== me ? k === 'war' && (safe[q] || pact.peace(me, own[q])) ? 1 : -1 : k === 'war' ? -2 : 1 : 1); say(k === 'war' ? `從${D.names[cur]}：點敵國進攻，點自己的國家可以調兵運糧` : `從${D.names[cur]}用計：點一個發亮的鄰國，也可以談結盟`); refresh(); center(cur, 1, 400); }
  const oops = e => { console.error(e); busy = false; speed = 1; mode = 'idle'; clearReach(); refresh(); say(tip()); };          // 萬一中途出錯，把按鈕還給玩家
  function cancel() { if (busy) return; mode = 'idle'; clearReach(); say(tip()); refresh(); }
  function tap(p) { if (busy) { speed = 3.5; return; } if (p < 0) return; if (mode === 'aim') { if (prov[p].dim < 0) return (kind === 'war' ? war(cur, p) : plot(cur, p)).catch(oops); if (p === cur) return cancel(); say(own[p] === me ? '請選敵國' : kind === 'war' && adj(cur, p) && pact.allied(me, own[p]) ? `${D.clans[own[p]]}是盟友，不能進攻。要開戰得先撤盟` : kind === 'war' && adj(cur, p) && pact.peace(me, own[p]) ? '同盟剛解除，下一季才能開戰' : safe[p] && adj(cur, p) ? `${D.names[p]}剛易主，免戰中，等城主行動後才能進攻` : `${D.names[p]}不相鄰，到不了`); drum(0, .35, .7); return; } select(p); if (own[p] === me) say(tip()); }
  $('#back').onclick = cancel; $('#unpact').onclick = () => askCut(own[cur]).catch(oops); $('#mute').onclick = e => { muted = !muted; if (out) out.gain.value = muted ? 0 : .95; e.target.textContent = muted ? '聲音：關' : '聲音：開'; e.target.setAttribute('aria-pressed', muted); };

  // 觸控：點選、拖曳、雙指與滾輪縮放
  const pts = new Map(); let moved = 0, pinch = 0; const cv = $('#stage'), local = e => { const r = app.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, toWorld = (x, y) => [(x - world.x) / world.scale.x, (y - world.y) / world.scale.y];
  const nearest = (x, y) => { let b = -1, d = 42; for (let p = 0; p < N; p++) { const k = Math.hypot(x - D.x[p], y - D.y[p] + 16); if (k < d) { d = k; b = p; } } return b < 0 ? at(x, y) : b; };
  cv.addEventListener('pointerdown', e => { wake(); if (e.isPrimary) pts.clear(); if (!pts.size) moved = 0; pts.set(e.pointerId, local(e)); pinch = 0; });
  addEventListener('pointermove', e => { const o = pts.get(e.pointerId), n = local(e); if (!o) { hover = e.pointerType === 'mouse' && e.target === app.canvas ? nearest(...toWorld(...n)) : -1; return; } moved += Math.hypot(n[0] - o[0], n[1] - o[1]); pts.set(e.pointerId, n); if (busy) return;
    if (pts.size === 1 && moved > 8) { cam.x -= (n[0] - o[0]) / world.scale.x; cam.y -= (n[1] - o[1]) / world.scale.y; } else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) cam.z = Math.max(1, Math.min(2.6, cam.z * d / pinch)); pinch = d; } clampCam(); });
  cv.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });          // 地圖自己處理觸控，不要瀏覽器再補滑鼠事件（會撥到新視窗的滑桿）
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
    const ts = Math.max(.6, (app.screen.width < 700 ? 16 : 19) / 40 / z); city.forEach((c, p) => { c.t.scale.set(ts); c.seal.visible = !!safe[p]; c.seal.scale.set(Math.max(.42, 13 / 34 / z)); c.seal.alpha = c.c.alpha; const tone = story.on ? '#ffffff' : own[p] === me ? '#ffd84a' : pact.allied(me, own[p]) ? '#6fd6ff' : '#ffffff'; if (c.tone !== tone) c.t.style.fill = c.tone = tone; });      // 地名在畫面上不會小於 16–19 點；我方金色、盟友天藍、其他白色
    cursor.visible = !busy && !story.on; const q = mode === 'aim' && aimAt >= 0 ? aimAt : cur; cursor.x += (D.x[q] - cursor.x) * Math.min(1, k * 1.6); cursor.y += (D.y[q] + 4 - cursor.y) * Math.min(1, k * 1.6); ring.scale.set(1 + Math.sin(now / 200) * .07);
    for (const l of lane) { const on = !story.on && !busy && (l.p === cur || l.q === cur), w = !on ? 0 : mode === 'aim' ? .75 + Math.sin(now / 190) * .25 : .5; l.lit.alpha += (w - l.lit.alpha) * k; l.lit.visible = l.lit.alpha > .01; l.sign.visible = on && mode === 'aim'; l.sign.scale.set(Math.max(.34, 13 / 40 / z)); }
    clouds.forEach(o => { o.x += o.v * dt * .06; if (o.x > W + 100) { o.x = -600; o.y = rnd(-60, H - 80); } o.c.position.set(o.x, o.y); o.c.alpha = .3 * Math.max(.2, 1 - (cam.z - 1) * 1.5); o.s.position.set(o.x + 40, o.y + 90); });
    const [col, n, sz, vy] = FALL[season]; motes.forEach((m, i) => { m.visible = i < n; if (!m.visible) return; m.tint = col; m.px += (Math.sin(now / 900 + m.q) * .5 + .5) * dt * .04; m.py += vy * m.s * dt * .045; if (m.py > H) { m.py = -10; m.px = rnd(-100, W); } if (m.px > W) m.px = -10; m.position.set(m.px, m.py); m.rotation = season === 3 ? 0 : now / 600 + m.q; m.scale.set(sz * m.s); });
  });
  cursor.position.set(D.x[cur], D.y[cur]); cam.x = D.x[cur]; cam.y = D.y[cur]; clampCam(); document.fonts?.ready.then(() => city.forEach(c => { c.t.style.fontSize = 41; }));
  packed = () => ({ ...pack(), playing: $('#pick').className === 'off' });
  lay(season, 1); choose(me); $('main').inert = $('header').inert = true; await heroes; await Promise.all(['img/faces.webp', 'img/bg_stage.webp', 'img/cards.webp', 'img/bg_battle.webp', 'img/bg_kyoto.webp', 'img/bg_court.webp', 'img/story_map.webp', 'img/story_base.webp', 'img/story_clans.webp', 'img/story_mask.png', 'img/ink.png'].map(f => { const i = new Image(); i.src = f; keep.push(i); return i.decode().catch(() => {}); }));
  reopen(); $('#start').disabled = false; $('#enter').disabled = false; $('#enter').textContent = '開始'; bgm.warm('title'); if (saved?.playing && saved.gold) begin(saved);
  Assets.load(['sea_summer', 'land_summer', 'sea_autumn', 'land_autumn', 'sea_winter', 'land_winter', 'bg_battle'].map(f => `img/${f}.webp`)).catch(() => {});          // 換季和合戰的大圖在背景先抓
  window.sample = { live, cutin, owners: () => [...own], story_: () => story, hideNames: v => { names.visible = !v; cursor.visible = !v; night.visible = air.visible = sky.visible = shade.visible = !v; prov.forEach(o => { o.glow.alpha = 0; }); }, marching: () => go_, repaint() { for (let p = 0; p < N; p++) paint(p); }, lay, battle, story, bgm, lag, play, decks: () => decks, hurry: v => speed = v, begin: c => begin(fresh(c)), me: () => me, set: (k, p, v) => { if (k === 'year') year = p; else pack()[k][p] = v; refresh(); }, attack, ai, pact, envoys, sweep, turn: newSeason, endSeason, state: () => ({ ...pack(), mode, busy, over }), screen: p => [world.x + D.x[p] * world.scale.x, world.y + (D.y[p] - 16) * world.scale.y], fps: () => app.ticker.FPS, sounds: () => [Object.keys(buf).length, play.log ?? []], ac: () => ac, out: () => out };          // 給自動測試用
})().catch(e => { console.error(e); $('#hint').hidden = false; $('#hint').textContent = '這個裝置的瀏覽器開不了這張地圖（需要 WebGL）'; });
}
