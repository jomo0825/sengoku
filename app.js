// 介面層：畫面、聲音、觸控／鍵盤／手把、遊戲庫與存檔
{
const $ = id => document.getElementById(id);
const ctx = $('screen').getContext('2d', { alpha: false });
let image, px32;
function sizeTo(w, h) { if (image?.width === w && image.height === h) return; $('screen').width = w; $('screen').height = h; image = ctx.createImageData(w, h); px32 = new Uint32Array(image.data.buffer); }
sizeTo(256, 240);
function draw() {
  if (nes.system !== 'snes') { sizeTo(256, 240); px32.set(nes.ppu.frame); }
  else {                                 // 高解析或交錯模式只有單邊加倍時，補齊另一邊以維持比例
    const f = nes.pixels, w = nes.width, h = nes.height, big = w > 256 || h > 240, W = big ? 512 : 256, H = big && h <= 240 ? h * 2 : h, sx = w / W, sy = h / H;
    sizeTo(W, H);
    if (sx === 1 && sy === 1) px32.set(f); else for (let y = 0, o = 0; y < H; y++) for (let x = 0, l = Math.floor(y * sy) * w; x < W; x++) px32[o++] = f[l + Math.floor(x * sx)];
  }
  ctx.putImageData(image, 0, 0);
}
const HD = { id: 'tenka-hd', name: '天下之卷（高解析版）', rom: true };   // 不是 ROM：hd/ 裡的網頁遊戲，直接嵌在外殼上
const BUILTIN = [                        // 內建的自製遊戲；ROM 改版時要換 id，舊存檔與新 ROM 不相容
  { id: 'tenka-b6', name: '天下之卷（SNES 版）', rom: () => TENKA_SNES_B_ROM, calm: true, snd: 0x148000, moves: true },
  { id: 'tenka-s3', name: '天下之卷（早期 SNES 版）', rom: () => TENKA_SNES_ROM, calm: true, snd: 0x48000 },
  { id: 'tenka-2', name: '天下之卷（NES 版）', rom: () => TENKA_ROM, calm: true },
];
let nes = null, game = null, paused = false;

/* ---- 儲存：IndexedDB，不能用時退回記憶體 ---- */
const mem = { roms: new Map(), saves: new Map() };
const dbReady = new Promise(done => {
  try {
    const r = indexedDB.open('pocket8', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('roms'); r.result.createObjectStore('saves'); };
    r.onsuccess = () => done(r.result); r.onerror = () => done(null);
  } catch { done(null); }
});
async function store(kind, op, ...args) {
  const db = await dbReady, m = mem[kind];
  if (!db) {
    if (op === 'put') return m.set(args[1], args[0]);
    if (op === 'getAll') return [...m.values()];
    return m[op === 'delete' ? 'delete' : 'get'](args[0]);
  }
  return new Promise((ok, no) => {
    const t = db.transaction(kind, op.startsWith('get') ? 'readonly' : 'readwrite'), r = t.objectStore(kind)[op](...args);
    t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error || new Error('儲存空間不足'));
  });
}
const pref = (() => { try { return JSON.parse(localStorage.getItem('pocket8') || '{}'); } catch { return {}; } })();
const setPref = (k, v) => { pref[k] = v; try { localStorage.setItem('pocket8', JSON.stringify(pref)); } catch { /* 無痕模式 */ } };

let toastT;
function toast(msg) { $('toast').textContent = msg; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 2400); }

/* ---- 載入遊戲 ---- */
async function unzip(b) {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let e = b.length - 22;
  while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('ZIP 檔案損壞');
  let p = d.getUint32(e + 16, true);
  for (let n = d.getUint16(e + 10, true); n--;) {
    const len = d.getUint16(p + 28, true), name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + len));
    if (/\.(nes|sfc|smc)$/i.test(name)) {
      const at = d.getUint32(p + 42, true), from = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true);
      const raw = b.subarray(from, from + d.getUint32(p + 20, true)), method = d.getUint16(p + 10, true);
      if (method === 0) return { name, data: raw.slice() };
      if (method !== 8) break;
      return { name, data: new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) };
    }
    p += 46 + len + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  throw new Error('ZIP 裡沒有可讀取的 .nes、.sfc 或 .smc 檔');
}
function hash(b) { let h = 0x811c9dc5; for (const x of b) h = Math.imul(h ^ x, 0x01000193); return 'r' + (h >>> 0).toString(16) + b.length; }

// 自製遊戲補了新音色後，舊進度的音源記憶體裡沒有它：讀檔時照 ROM 補齊（snd = 音源資料在 ROM 的位置）
function refit(s, rom, snd) {
  const N = 0xD600, d = s.data, key = rom.subarray(snd + 1500, snd + 1564), old = 48;          // 前 48 位元組是原本 12 種音色的目錄，兩版相同才補
  for (let i = d.indexOf(key[0]); i >= 0; i = d.indexOf(key[0], i + 1)) {
    const b = i - 1500; if (b < 0 || !key.every((v, k) => d[i + k] === v)) continue;
    for (let k = 0; k < old; k++) if (d[b + k] !== rom[snd + k]) return s;
    const data = d.slice(); data.set(rom.subarray(snd, snd + N), b); return { ...s, data };
  }
  return s;
}
// 改版後的進度搬移：存檔是整台主機的快照，新版不能直接讀；把領地、兵糧、年份等數字挑出來，填進新版的標題畫面再接著玩
const RAM = [...'RAM:131072:'].map(c => c.charCodeAt(0));
function wram(data) { for (let i = data.indexOf(82); i >= 0; i = data.indexOf(82, i + 1)) if (RAM.every((c, k) => data[i + k] === c)) return data.subarray(i + RAM.length, i + RAM.length + 0x2000); throw new Error('存檔裡找不到記憶體'); }
function pickState(data, at, size) {
  const m = wram(data), g = {}; for (const k in size) g[k] = m.slice(at[k], at[k] + size[k]);
  const me = g.me[0], y = g.year[0] | g.year[1] << 8; if (me > 10 || y < 1560 || y > 1700 || g.cur[0] > 15 || g.season[0] > 3) return null;       // 還沒選大名，沒有進度可搬
  if (g.own.some(c => c > 10)) g.own.fill(me);                                       // 正在播全破動畫
  else if (g.fighting[0]) {                                                          // 打到一半：出征的兵先回到原本的國
    const n = g.bn[0] | g.bn[1] << 8, a = g.ac[0], sol = p => g.sol[p * 2] | g.sol[p * 2 + 1] << 8, c = g.cur[0];
    const near = [...g.own.keys()].filter(p => g.own[p] === a && g.acted[p] && (p === c || TENKA_B_SAVES.adj[c] >> p & 1)).sort((p, q) => sol(p) - sol(q)), p = g.own[c] === a ? c : near[0];
    if (p !== undefined && n && sol(p) !== n) { const v = Math.min(999, sol(p) + n); g.sol[p * 2] = v; g.sol[p * 2 + 1] = v >> 8; }
  }
  return g;
}
async function migrate(id, bytes) {
  const M = TENKA_B_SAVES;
  for (const slot of [':auto', ':manual']) {
    if (await store('saves', 'get', id + slot)) continue;
    for (const old of Object.keys(M.old)) {
      const s = await store('saves', 'get', old + slot), g = s?.data && pickState(s.data, M.old[old], M.size); if (!g) continue;
      const n = await createSnes(bytes), run = k => { while (k--) { n.skip = true; n.frame(); } }, tap = k => { n.buttons[0] = SPAD[3]; run(4); n.buttons[0] = 0; run(k); };
      run(120); tap(150);                                                            // 跳過開場，停在標題
      const t = n.save(), m = wram(t.data); for (const k in g) if (!/^(fighting|bn|ac)$/.test(k)) m.set(g[k], M.at[k]); m[M.at.resume] = 1; n.load(t); tap(120);
      const r = n.save(); if (wram(r.data)[M.at.resume]) throw new Error('搬移沒有完成'); await store('saves', 'put', r, id + slot); moved = true; break;      // 舊存檔留著不刪
    }
  }
}
let moved = false;
// 模擬器和 ROM 用到才載入，預設的高解析版不必等它們
const VER = document.currentScript?.src.split('?')[1]; let parts;
const engine = () => parts ??= Promise.all(['nes.js', 'snes9x.js', 'tenka-snes.js', 'tenka-snes-b.js', 'tenka.js'].map(f => new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = f + (VER ? '?' + VER : ''); s.async = false; s.onload = ok; s.onerror = () => no(new Error('載入失敗，請檢查網路')); document.head.append(s);
}))).catch(e => { parts = null; throw e; });

/* ---- 高解析版 ---- */
let frame = null;
async function openHd() {
  if (frame) return;
  await autosave(); nes = null; game = HD; held.clear(); push(); setPref('last', HD.id);
  frame = document.createElement('iframe'); frame.id = 'hd'; frame.title = '天下之卷'; frame.allow = 'fullscreen; autoplay; screen-wake-lock'; frame.src = 'hd/index.html' + (VER ? '?' + VER : ''); frame.onload = () => { inset(); frame?.contentWindow.focus(); };
  document.body.classList.add('hd'); document.body.append(frame);
}
function closeHd() { frame?.remove(); frame = null; document.body.classList.remove('hd'); }
// 手機全螢幕時滑出系統功能條，網頁會暫時變矮、安全區變大；先釘住版面不跟著變形，真的維持 8 秒才照新大小排
const root = document.documentElement, KEEP = 8000; let pin = null, grace = 0, settle = 0;
const live = () => { const c = getComputedStyle($('notch')); return { w: innerWidth, h: innerHeight, t: parseFloat(c.paddingTop), r: parseFloat(c.paddingRight), b: parseFloat(c.paddingBottom), l: parseFloat(c.paddingLeft) }; };
const isFull = () => matchMedia('(pointer:coarse)').matches && (document.fullscreenElement || matchMedia('(display-mode:fullscreen)').matches);
function inset() { if (!frame) return; const v = pin || live(); frame.contentWindow.postMessage({ safe: [v.t, v.r, v.b, v.l] }, '*'); }
function setPin(v) {
  clearTimeout(settle); settle = 0; if (v && !pin) grace = Date.now() + 1500; pin = v; root.classList.toggle('pin', !!v);
  for (const [k, n] of [['w', '--vw'], ['h', '--vh'], ['t', '--pt'], ['r', '--pr'], ['b', '--pb'], ['l', '--pl']]) v ? root.style.setProperty(n, v[k] + 'px') : root.style.removeProperty(n);
  inset();
}
function steady() {
  if (!isFull()) return setPin(null);
  const v = live(), p = pin, more = ['t', 'r', 'b', 'l'].some(k => p && v[k] > p[k]);
  if (!p || Date.now() < grace || v.w > p.w || v.h > p.h || v.w < p.w * .8 || v.h < p.h * .8 || (v.w > v.h) !== (p.w > p.h)) return setPin(v);   // 剛進全螢幕、轉向、變大或分割畫面：馬上照新的排
  if (v.w === p.w && v.h === p.h && !more) return setPin(v);
  settle ||= setTimeout(() => setPin(isFull() ? live() : null), KEEP);
}
addEventListener('resize', steady); new ResizeObserver(steady).observe($('notch'), { box: 'border-box' }); addEventListener('fullscreenchange', () => { pin = null; steady(); setTimeout(steady, 300); }); steady();
addEventListener('message', e => { if (frame && e.source === frame.contentWindow && e.data === 'tenka:menu') openMenu(); });

async function start(meta, bytes, resume = true) {
  await engine();
  const isNes = bytes[0] === 0x4e && bytes[1] === 0x45 && bytes[2] === 0x53 && bytes[3] === 0x1a;
  const next = isNes ? new NES(bytes) : await createSnes(bytes);           // 先建好，失敗時原本的遊戲不受影響
  if (meta.snd) { const load = next.load.bind(next); next.load = s => load(s?.data ? refit(s, bytes, meta.snd) : s); }
  await autosave();
  if (audio) next.apu.setRate(audio.sampleRate);
  if (meta.moves) try { await migrate(meta.id, bytes); } catch (e) { console.error(e); }
  const auto = resume && await store('saves', 'get', meta.id + ':auto').catch(() => null);
  if (auto) try { next.load(auto); } catch { /* 舊版存檔 */ }
  closeHd(); $('curtain').hidden = opened; nes = next; game = meta; document.body.classList.toggle('snes', !isNes); step = next.pal ? 1000 / 50.007 : STEP; setPref('last', meta.id); held.clear(); push(); paused = !opened; volume(); told();
}
async function openFile(file) {
  if (!file) return;
  try {
    if (file.size > 8 << 20) throw new Error('檔案太大，不像 NES 或 SNES 遊戲');
    let data = new Uint8Array(await file.arrayBuffer()), name = file.name;
    if (data[0] === 0x50 && data[1] === 0x4b) ({ name, data } = await unzip(data));
    const meta = { id: hash(data), name: name.split('/').pop().replace(/\.(nes|sfc|smc|zip)$/i, '') };
    await start(meta, data);
    await store('roms', 'put', { ...meta, data }, meta.id).catch(() => toast('可以玩，但裝置空間不足，沒存進遊戲庫'));
    if ($('sheet').open) $('sheet').close();
    toast(meta.name);
  } catch (e) { if ($('sheet').open) $('sheet').close(); toast('打不開：' + e.message); }
}
async function builtin(g, resume) {
  await engine();
  let b = Uint8Array.from(atob(g.rom()), c => c.charCodeAt(0));
  if (b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  await start({ id: g.id, name: g.name, calm: g.calm, snd: g.snd, moves: g.moves }, b, resume);
}
async function play(id) {
  if (id === HD.id) return openHd();
  const own = BUILTIN.find(g => g.id === id), r = !own && await store('roms', 'get', id).catch(() => null);
  if (r) await start({ id: r.id, name: r.name }, r.data); else await builtin(own || BUILTIN[0]);
}
async function autosave() { if (nes) await store('saves', 'put', nes.save(), game.id + ':auto').catch(() => {}); }

/* ---- 聲音 ---- */
let audio = null, gain, clock = 0;
function wake() {
  if (!audio) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audio = new AC({ latencyHint: 'interactive' });
    gain = audio.createGain(); gain.connect(audio.destination); volume(); audio.onstatechange = curtain;
    if (nes) nes.apu.setRate(audio.sampleRate);
  }
  if (audio.state !== 'running') audio.resume().catch(() => {});
}
function volume() { if (gain) gain.gain.value = !$('sound').checked ? 0 : (nes?.system === 'snes' ? 1.1 : 1.4) * ($('sheet').open ? .6 : 1); }
// 瀏覽器要等玩家碰過畫面才准出聲：先停在開場，點一下再開始，標題音樂才不會被跳過
let opened = false;
function curtain() { if (audio?.state === 'running' && !opened) begin(); }
function lift() { wake(); if (!opened) begin(); }
function begin() { opened = true; $('curtain').hidden = true; paused = false; told(); }
function told() { if (moved && opened) { moved = false; toast('舊進度已經搬到新版'); } }
for (const t of ['pointerup', 'touchend', 'click']) addEventListener(t, lift, true);     // 手機要在手指放開時才算數
function sendAudio() {
  if (!audio || audio.state !== 'running' || !nes.apu.n || $('fast').checked) return;
  const now = audio.currentTime, n = nes.apu.n;
  if (clock < now + 0.004) clock = now + 0.05;            // 斷流後重新留一點緩衝
  if (clock > now + 0.2) return;
  const b = audio.createBuffer(nes.apu.outR ? 2 : 1, n, audio.sampleRate);
  if (nes.apu.outR) b.getChannelData(1).set(nes.apu.outR.subarray(0, n));
  b.getChannelData(0).set(nes.apu.out.subarray(0, n));
  const s = audio.createBufferSource(); s.buffer = b; s.connect(gain); s.start(clock);
  clock += n / audio.sampleRate;
  // 微調取樣率，讓緩衝維持在 50 毫秒左右
  nes.apu.setRate(audio.sampleRate * (1 + Math.max(-0.005, Math.min(0.005, (0.05 - (clock - now)) * 0.1))));
}

/* ---- 主迴圈 ---- */
const STEP = 1000 / 60.0988;
let step = STEP, last = 0, owed = 0, ticks = 0;
function loop(t) {
  requestAnimationFrame(loop);
  let dt = Math.min(t - last, 100); last = t;
  if (!nes || paused || $('sheet').open && !game.calm) { owed = 0; return; }
  if (Math.abs(dt - step) < 1.5) dt = step;               // 60Hz 螢幕：一次更新剛好一格
  owed += dt;
  let n = Math.min(4, Math.floor(owed / step + 0.01));
  if (!n) return;
  owed = Math.max(0, owed - n * step); if (n === 4) owed = 0;
  readPads();
  if ($('fast').checked) n *= 3;
  try { while (n--) { nes.skip = n > 0; nes.frame(); sendAudio(); } }
  catch (e) { console.error(e); paused = true; toast('這個遊戲執行時出錯了'); return; }
  draw();
  if (++ticks % 600 === 0) autosave();
}

/* ---- 輸入：每個來源各記一份，最後合併 ---- */
const held = new Map();                  // 來源 → 按鍵位元；位元順序 A B Select Start 上 下 左 右 X Y L R
const SPAD = [0x100, 1, 4, 8, 16, 32, 64, 128, 0x200, 2, 0x400, 0x800];
let padBits = 0, shown = 0;
function push() {
  let v = padBits; for (const b of held.values()) v |= b;
  if ($('sheet').open) v = 0;                    // 選單開著時按鍵不進遊戲
  if ((v & 0x30) === 0x30) v &= ~0x30; if ((v & 0xc0) === 0xc0) v &= ~0xc0;   // 不允許同時按相反方向
  if (nes) nes.buttons[0] = nes.system === 'snes' ? SPAD.reduce((o, b, i) => v >> i & 1 ? o | b : o, 0) : v & 255;
  if (v === shown) return;
  if (v & ~shown && held.size && $('buzz').checked && touching) try { navigator.vibrate?.(12); } catch { /* 不支援 */ }
  shown = v;
  document.querySelectorAll('[data-b]').forEach(e => e.classList.toggle('on', !!(v >> e.dataset.b & 1)));
  document.querySelectorAll('[data-d]').forEach(e => e.classList.toggle('on', !!(v >> e.dataset.d & 1)));
}
let touching = false;
function dirBits(e) {
  const r = $('dpad').getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
  if (Math.hypot(x, y) < r.width * 0.1) return 0;
  const o = Math.round(Math.atan2(y, x) / (Math.PI / 4)) & 7;                   // 八方向
  return [0x80, 0xa0, 0x20, 0x60, 0x40, 0x50, 0x10, 0x90][o];
}
function near(e) {                       // 手指可在 A、B 之間滑動，壓在中間等於一起按
  let bits = 0;
  document.querySelectorAll('.round').forEach(b => { const r = b.getBoundingClientRect(); if (Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width * 0.68) bits |= 1 << b.dataset.b; });
  return bits;
}
function zone(el, bits) {
  const move = e => { if (held.has(e.pointerId)) { held.set(e.pointerId, bits(e)); push(); } };
  const up = e => { if (held.delete(e.pointerId)) push(); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); if (!opened) return; touching = e.pointerType !== 'mouse'; wake(); try { el.setPointerCapture(e.pointerId); } catch { /* 模擬事件 */ } held.set(e.pointerId, bits(e)); push(); });
  el.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up);
}
zone($('dpad'), dirBits); zone($('right'), near);
document.querySelectorAll('.pill').forEach(b => zone(b, () => 1 << b.dataset.b));
document.addEventListener('contextmenu', e => { if (e.target.closest('#console')) e.preventDefault(); });

// 鍵盤：每個動作一個鍵（順序同上面的位元），在選單裡可以改
const KEYNAME = ['A', 'B', 'Select', 'Start', '上', '下', '左', '右', 'X', 'Y', 'L', 'R'], KEYORDER = [4, 5, 6, 7, 0, 1, 2, 3, 8, 9, 10, 11];
const KEYDEF = ['ArrowLeft', 'ArrowDown', 'Space', 'Enter', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowRight', 'KeyQ', 'KeyE'];
let keys = Array.isArray(pref.keys) && pref.keys.length === 12 ? pref.keys.slice() : KEYDEF.slice(), asking = -1, swallow = '';
const KEYTEXT = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: '空白鍵', Enter: 'Enter', ShiftLeft: '左 Shift', ShiftRight: '右 Shift', Backspace: '倒退鍵', CapsLock: 'Caps Lock', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`' };
const keyText = c => KEYTEXT[c] || c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, '數字鍵盤 ');
function drawKeys() {
  $('keymap').replaceChildren(...KEYORDER.map(i => {
    const b = document.createElement('button'), n = document.createElement('span'), k = document.createElement('kbd');
    n.textContent = KEYNAME[i]; k.textContent = asking === i ? '按一個鍵…' : keyText(keys[i]); b.dataset.k = i; if (i > 7) b.className = 'sk'; if (asking === i) b.classList.add('ask');
    b.setAttribute('aria-label', `${KEYNAME[i]}：${k.textContent}，按下可更改`); b.onclick = () => { ask(asking === i ? -1 : i); }; b.append(n, k); return b;
  }));
  const [a, b, sel, st, u, d, l, r, x, y, L, R] = keys.map(keyText), dir = [u, l, d, r].every(v => v.length === 1) ? [u, l, d, r].join(' ') : [u, d, l, r].join('、'), sk = document.createElement('span');
  sk.className = 'sk'; sk.textContent = `，X＝${x}，Y＝${y}，L＝${L}，R＝${R}`;
  $('keys').replaceChildren(`鍵盤：移動＝${dir}，A＝${a}，B＝${b}，Select＝${sel}，Start＝${st}`, sk, '。可在選單裡更改，也支援手把。');
  $('hint').textContent = `移動＝${dir}　A＝${a}　B＝${b}　Start＝${st}`;
}
function ask(i) { asking = i; drawKeys(); if (i >= 0) $('keymap').querySelector('.ask').focus(); }
function setKey(c) {                     // 已被別的動作用掉的鍵就互換，不會有兩個動作搶同一個鍵
  const o = keys.indexOf(c), i = asking; if (o >= 0) keys[o] = keys[i]; keys[i] = c; setPref('keys', keys); asking = -1; drawKeys(); $('keymap').querySelector(`[data-k="${i}"]`).focus();
  $('keynote').textContent = o >= 0 && o !== i ? `${KEYNAME[i]} 改成 ${keyText(c)}；原本用這個鍵的 ${KEYNAME[o]} 換成 ${keyText(keys[o])}。` : `${KEYNAME[i]} 改成 ${keyText(c)}。`;
}
addEventListener('keydown', e => {
  document.body.classList.add('kbd');
  if (asking >= 0) {
    e.preventDefault(); e.stopPropagation(); swallow = e.code;
    if (e.code === 'Escape') { $('keynote').textContent = ''; ask(-1); } else if (!e.code || /^(Tab|F\d+|Control|Meta|Alt|OS|ContextMenu)/.test(e.code)) $('keynote').textContent = '這個鍵瀏覽器要用，請換一個。'; else setKey(e.code);
    return;
  }
  const i = keys.indexOf(e.code);
  if ($('sheet').open || e.ctrlKey || e.metaKey || e.altKey || i < 0) return;
  if ((e.code === 'Enter' || e.code === 'Space') && e.target.closest?.('.chip')) return;                // 讓鍵盤仍能按上方按鈕
  e.preventDefault(); if (!opened) { lift(); return; } wake(); touching = false; held.set(e.code, 1 << i); push();
}, true);
addEventListener('keyup', e => { if (e.code === swallow) { swallow = ''; e.preventDefault(); } if (held.delete(e.code)) { e.preventDefault(); push(); } }, true);
$('sheet').addEventListener('cancel', e => { if (asking >= 0 || swallow === 'Escape') { e.preventDefault(); if (asking >= 0) ask(-1); } });
$('keyreset').onclick = () => { keys = KEYDEF.slice(); setPref('keys', undefined); ask(-1); $('keynote').textContent = '已恢復預設。'; };
drawKeys();
// 螢幕閱讀器或鍵盤的 click 沒有 pointer 事件，補一個短按
document.querySelectorAll('[data-b]').forEach(b => b.addEventListener('click', e => { if (e.detail === 0) { held.set(b, 1 << b.dataset.b); push(); setTimeout(() => { held.delete(b); push(); }, 80); } }));
function readPads() {
  let v = 0, pads = [];
  try { pads = navigator.getGamepads?.() || []; } catch { /* 被瀏覽器擋下 */ }
  for (const p of pads) {
    if (!p) continue;
    const b = i => p.buttons[i]?.pressed;
    v |= (b(1) ? 1 : 0) | (b(0) ? 2 : 0) | (b(8) ? 4 : 0) | (b(9) ? 8 : 0) | (b(3) ? 256 : 0) | (b(2) ? 512 : 0) | (b(4) ? 1024 : 0) | (b(5) ? 2048 : 0);
    v |= (b(12) || p.axes[1] < -0.5 ? 16 : 0) | (b(13) || p.axes[1] > 0.5 ? 32 : 0) | (b(14) || p.axes[0] < -0.5 ? 64 : 0) | (b(15) || p.axes[0] > 0.5 ? 128 : 0);
  }
  if (v !== padBits) { padBits = v; push(); }
}

/* ---- 選單 ---- */
async function openMenu() {
  held.clear(); push();
  $('sheet-title').textContent = game.name;
  $('load').disabled = !await store('saves', 'get', game.id + ':manual').catch(() => null);
  await drawLib();
  if (!$('sheet').open) $('sheet').showModal();
  push(); volume();                              // 回合制的遊戲不暫停，音樂繼續放、小聲一點
}
async function drawLib() {
  const roms = (await store('roms', 'getAll').catch(() => [])).sort((a, b) => a.name.localeCompare(b.name));
  $('lib').replaceChildren(...[HD, ...BUILTIN, ...roms].map(r => {
    const li = document.createElement('li'), p = document.createElement('button');
    p.className = 'play' + (r.id === game.id ? ' now' : ''); p.textContent = r.name;
    p.onclick = async () => { try { if (r.id !== game.id) await play(r.id); $('sheet').close(); } catch (e) { toast('打不開：' + e.message); } };
    li.append(p);
    if (!r.rom) {
      const d = document.createElement('button'); d.className = 'del'; d.textContent = '刪除'; d.setAttribute('aria-label', '刪除 ' + r.name);
      d.onclick = async () => {
        if (!d.dataset.sure) { d.dataset.sure = 1; d.textContent = '連同進度刪除？'; return; }
        if (r.id === game.id) { await builtin(BUILTIN[0]); $('sheet-title').textContent = game.name; }
        await store('roms', 'delete', r.id); await store('saves', 'delete', r.id + ':auto'); await store('saves', 'delete', r.id + ':manual');
        $('load').disabled = !await store('saves', 'get', game.id + ':manual'); drawLib();
      };
      li.append(d);
    }
    return li;
  }));
}
$('menu').onclick = () => { wake(); openMenu(); };
$('close').onclick = () => $('sheet').close();
$('sheet').addEventListener('close', () => { $('keynote').textContent = ''; if (asking >= 0) ask(-1); volume(); $('menu').blur(); frame?.contentWindow.focus(); });
$('sheet').addEventListener('click', e => { if (e.target === $('sheet') && e.offsetY < 0) $('sheet').close(); });
$('save').onclick = async () => { try { await store('saves', 'put', nes.save(), game.id + ':manual'); toast('進度已儲存'); } catch (e) { toast('沒存成功：' + e.message); } $('sheet').close(); };
$('load').onclick = async () => { try { nes.load(await store('saves', 'get', game.id + ':manual')); toast('已回到儲存點'); } catch (e) { toast(e.message); } $('sheet').close(); };
$('reset').onclick = () => { nes.reset(); $('sheet').close(); };
$('full').onclick = async () => { $('sheet').close(); try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { toast('這裡不能切換全螢幕'); } };
for (const [k, def] of [['sound', true], ['crt', false], ['buzz', true], ['fast', false]]) {
  $(k).checked = k === 'fast' ? false : pref[k] ?? def;
  $(k).onchange = () => { setPref(k, $(k).checked); apply(); };
}
function apply() { document.body.classList.toggle('crt', $('crt').checked); volume(); }
apply();
$('add').onclick = () => { wake(); $('file').click(); };
$('file').onchange = e => { openFile(e.target.files[0]); e.target.value = ''; };
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); openFile(e.dataTransfer.files[0]); });
addEventListener('blur', () => { held.clear(); push(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { autosave(); audio?.suspend(); } else { if (audio) audio.resume().catch(() => {}); }
});

const first = pref.seen === HD.id ? pref.last : HD.id;   // 新遊戲上架後第一次打開先亮相
setPref('seen', HD.id);
paused = true; $('curtain').hidden = false; wake();                  // 允許自動出聲的瀏覽器會直接開始
play(first || HD.id).catch(() => builtin(BUILTIN[0], false)).then(() => requestAnimationFrame(loop));
}
