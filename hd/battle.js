// 天下之卷 卡牌合戰：規則和 SNES 版相同。突擊剋奇襲、奇襲剋堅守、堅守剋突擊；最多八天
// makeBattle(工具) → { fight({ ac, dc, n, m, ta, td, cst, place, deckA, deckD }) → { win, a, d, cst }, tick, on }
window.makeBattle = K => {
  const { app, D, PIXI: { Container, Sprite, Graphics, Text, Assets }, soldierTex, glowTex, slashTex, puffTex, tween, wait, play, drum, pick, setSpeed, rnd, calm } = K, $ = s => document.querySelector(s), rn = n => Math.random() * n | 0;
  const TYPE = ['突擊', '堅守', '奇襲'], BEAT = [2, 0, 1], TACT = ['火計', '伏兵', '鼓舞', '偵察', '動員', '斷糧', '鐵砲', '工兵'], beats = (a, b) => BEAT[a] === b;
  const CRY = ['一段擊', '二段擊', '三段擊'], DESC = ['燒掉敵軍八分之一', '今日若勝，傷害加倍', '今日我軍攻擊力增半', '看穿敵人今日的牌', '就地動員，補充兵力', '今日敵軍攻擊力減半', '齊射，不受城防影響', '破壞敵城的城防'];
  const arena = app.stage.addChild(new Container()), back = arena.addChild(new Container()), dirt = arena.addChild(new Container()), field = arena.addChild(new Container()), fx = arena.addChild(new Container()), top = arena.addChild(new Container()); arena.visible = false; field.sortableChildren = true;
  const ui = $('#fight'), hand = $('#hand'), msg = $('#msg'), mid = $('#duel'); let B = null, now = 0, bg, shake = 0;
  const face = (i, cls = '') => { const e = document.createElement('i'); e.className = 'face ' + cls; e.style.setProperty('--i', i); return e; };

  // ---------- 版面：依畫面大小排兵 ----------
  function layout() {
    if (!B) return; const w = app.screen.width, h = app.screen.height, narrow = w < 600, foot = h - (ui.classList.contains('side') ? 0 : $('#deck').offsetHeight), s = Math.max(w / 1536, h / 1024);
    bg.scale.set(s); bg.position.set(Math.min(0, Math.max(w - 1536 * s, w / 2 - (narrow ? 985 : 860) * s)), Math.min(0, Math.max(h - 1024 * s, h * .39 - 471 * s))); const horizon = bg.y + 500 * s, low = foot - Math.max(8, h * .02), room = Math.max(40, low - horizon);
    const H = Math.max(62, Math.min(215, room * .8, w * .27)), cols = narrow ? 3 : w < 900 ? 4 : 5, gap = Math.min(H * .3, room * .2), cw = Math.min(H * .62, w * .36 / cols); Object.assign(B, { w, h, H, cols, slots: cols * 3, cx: w / 2 });
    B.side.forEach((q, k) => q.men.forEach((m, i) => { const r = i % 3, c = i / 3 | 0, d = k ? 1 : -1; m.r = r; m.z = H / 384 * (.84 + r * .08); m.hx = w / 2 + d * (Math.max(H * .42, w * .085) + c * cw + (2 - r) * cw * .32); m.hy = low - (2 - r) * gap; m.on = c < cols; if (!B.moving) { m.x = m.hx; m.y = m.hy; } }));
    B.unit = Math.max(1, Math.ceil(Math.max(B.side[0].n0 + (B.join?.n ?? 0), B.side[1].n0 + (B.aid?.n ?? 0)) / B.slots)); muster(true);
  }
  // 依剩下的兵力決定畫面上站幾個人；少掉的倒下
  function muster(now_) { B.side.forEach((q, k) => { const want = q.n ? Math.max(1, Math.min(B.slots, Math.ceil(q.n / B.unit))) : 0; let live = q.men.filter(m => m.on && !m.down); q.men.forEach(m => { if (!m.on) m.s.visible = m.sh.visible = false; });
    if (live.length > want) live.sort((a, b) => a.pri - b.pri).slice(0, live.length - want).forEach(m => fall(m, k, now_));
    else if (live.length < want) q.men.filter(m => m.on && m.down).slice(0, want - live.length).forEach(m => { m.down = 0; m.s.rotation = 0; m.s.alpha = 0; m.x = m.hx + (k ? 1 : -1) * B.w * .3; tween(700, t => { m.s.alpha = m.sh.alpha = t; m.x = m.hx + (k ? 1 : -1) * B.w * .3 * (1 - t); m.f = t < 1 ? [1, 0, 2, 0][(now / 120 | 0) & 3] : 0; }); }); q.men.forEach(m => { if (m.on) m.s.visible = m.sh.visible = true; }); }); }
  function fall(m, k, quick) { m.down = 1; if (quick) { m.s.alpha = m.sh.alpha = 0; return; } const s = k ? 1.45 : -1.45; if (Math.random() < .5) pick('hurt', 5, { v: rnd(.3, .55), rate: rnd(.88, 1.05), pan: k ? .5 : -.5 }); tween(620, t => { m.s.rotation = s * Math.min(1, t * 1.6); m.s.alpha = m.sh.alpha = 1 - Math.max(0, t - .55) / .45; }); }

  // ---------- 效果 ----------
  const spark = (x, y, o = {}) => { const s = fx.addChild(new Sprite(o.tex || glowTex)), a = o.a ?? 1, z = (o.z ?? .2) * B.H / 110, vx = o.vx ?? 0, vy = o.vy ?? 0; s.anchor.set(.5); s.position.set(x, y); s.tint = o.tint ?? 0xffffff; s.rotation = o.r ?? 0; s.alpha = a; s.scale.set(z); if (o.add) s.blendMode = 'add'; tween(o.ms ?? 500, t => { s.position.set(x + vx * t, y + vy * t + (o.g ?? 0) * t * t); s.scale.set(z * (1 + t * (o.grow ?? 1))); s.alpha = a * (1 - t); if (t === 1) s.destroy(); }); };
  const smoke = (x, y, n = 6, tint = 0xb9b0c4) => { for (let i = 0; i < n; i++) spark(x + rnd(-20, 20), y - rnd(0, B.H * .6), { tex: puffTex, tint, a: .42, z: rnd(.35, .7), vx: rnd(-30, 30), vy: rnd(-40, -5), ms: rnd(420, 760), grow: .9 }); };
  function floatNum(k, v, good, dy = 0) { if (!v) return; const l = B.side[k].men.filter(m => m.on && !m.down), x = l.length ? l.reduce((a, m) => a + m.x, 0) / l.length : B.cx + (k ? 1 : -1) * B.w * .22, y = (l[0]?.hy ?? B.h * .6) - B.H * 1.05, t = top.addChild(new Text({ text: (good ? '+' : '−') + v, style: { fontFamily: '"Noto Sans TC",Arial,sans-serif', fontWeight: '900', fontSize: 64, fill: good ? '#8df08a' : '#ff5a48', stroke: { color: '#14090a', width: 12, join: 'round' } } })); t.anchor.set(.5); const z = Math.max(.6, Math.min(1, B.w / 1000)); tween(1500, q => { t.position.set(x, y - B.H * dy - 34 * Math.min(1, q * 2)); t.scale.set(z * (q < .12 ? 1.9 - q * 7.5 : 1)); t.alpha = q > .7 ? (1 - q) / .3 : 1; if (q === 1) t.destroy(); }); }
  // 招式發動：金字招式名從己方陣上方斜切進來
  function shout(k, s) { const l = B.side[k].men.filter(m => m.on && !m.down), t = top.addChild(new Text({ text: s, style: { fontFamily: '"Noto Serif TC","Noto Sans TC",serif', fontWeight: '900', fontSize: 84, letterSpacing: 6, fill: '#ffe08a', stroke: { color: '#5a0f0c', width: 16, join: 'round' } } })), z = Math.max(.46, Math.min(.95, B.w / 1150)), d = k ? 1 : -1; t.anchor.set(.5); const half = t.width * z / 2, y = Math.max($(k ? '#foeBar' : '#myBar').getBoundingClientRect().bottom + 42 * z + 4, (l[0]?.hy ?? B.h * .6) - B.H * 2.2), x = Math.max(half + 6, Math.min(B.w - half - 6, B.w * (.5 + d * .31))); t.rotation = -.05; tween(1500, q => { const e = 1 - (1 - Math.min(1, q * 5)) ** 3; t.position.set(x + d * B.w * .22 * (1 - e), y); t.scale.set(z * (1.35 - .35 * e)); t.alpha = q > .72 ? (1 - q) / .28 : e; if (q === 1) t.destroy(); }); }
  function flare(k) { const q = B.side[k], d = k ? 1 : -1, live = B.side[k].men.filter(m => m.on && !m.down); shout(k, q.cry + (q.up > 1 ? ` ×${q.up}` : '')); if (!/！/.test(q.cry)) return; shake = 14; drum(.12, 1.2, .75); live.forEach(m => spark(m.x, m.y - B.H * .5, { tint: hue(q.c), add: 1, a: .34, z: 1, ms: 700 }));
    if (gift(q).volley) { play('volley', { v: .8, pan: d * .3 }); live.forEach(m => { spark(m.x - d * B.H * .4, m.y - B.H * .5, { tint: 0xffe9a0, add: 1, z: .8, ms: 200 }); spark(m.x - d * B.H * .5, m.y - B.H * .5, { tex: puffTex, tint: 0xd9d4cc, a: .7, z: .4, vx: -d * rnd(30, 90), vy: rnd(-30, 0), ms: 1300, grow: 2 }); }); } }
  const hue = c => D.color[c].reduce((a, v) => a * 256 + v, 0);
  const again = (e, k) => { e.classList.remove(k); void e.offsetWidth; e.classList.add(k); };
  const say = (s, hot) => { again(msg, 'go'); msg.replaceChildren(...String(s).split('*').map((v, i) => i & 1 ? Object.assign(document.createElement('b'), { textContent: v }) : v)); msg.classList.toggle('hot', !!hot); };
  // 名牌下的小字：技巧正在生效，或只差一步
  // 每項是 [名稱, 效果, 說明]：名牌上寫「名稱 效果」，點「技」看說明
  const mood = k => {
    const q = B.side[k], s = gift(q), f = gift(B.side[k ^ 1]), n = s.volley && q.win ? 1 + s.volley * Math.min(3, q.win) : 0, left = EARLY - B.day + 1;
    return [q.mul === 3 && ['鼓舞', '攻擊 ×1.5', '今天攻擊 ×1.5'], (q.starve || q.mul === 1) && ['斷糧', q.starve && q.mul !== 1 ? '訓練減半' : '攻擊減半', q.starve && q.mul !== 1 ? '城裡沒有米，守軍訓練減半' : '今天攻擊減半'], q.amb && ['伏兵', '勝則 ×2', '今天猜贏，攻擊再 ×2'], q.spy && ['偵察', '看穿敵牌', '今天看得到敵軍要出的牌'],
      n && [`連勝 ${q.win}`, `再勝 ×${n}`, `明天再猜贏，發動${CRY[Math.min(3, q.win) - 1]}，攻擊 ×${n}；猜輸或平手就從頭算`], q.run && [`${TYPE[s.combo]}連勝 ${q.run}`, '再勝 ×2', `再用${TYPE[s.combo]}猜贏一次，發動${s.war[0]}，攻擊 ×2`],
      s.early && left > 0 && [s.war[0], `攻擊 ×${s.early}`, `攻擊 ×${s.early}，${left > 1 ? `還有 ${left} 天` : '今天最後一天'}${s.heal ? '；每天補回殺敵數三成的兵' : ''}`], s.big && q.n > B.side[k ^ 1].n && [s.war[0], `攻擊 ×${s.big}`, `兵力比對方多，攻擊 ×${s.big}`], s.last && q.n < q.n0 / 2 && [s.war[0], `攻擊 ×${s.last}`, `兵力不到一半，攻擊 ×${s.last}`],
      s.wall && k && ['籠城', `城防 ×${s.wall}`, `守城時城防效果 ×${s.wall}`], f.fear && ['中計', `訓練 −${f.fear}`, `中了${D.clans[B.side[k ^ 1].c]}的詭計，訓練 −${f.fear}`]].filter(Boolean);
  };
  // 名牌放得下就寫出效果，放不下只留名稱，再放不下就收成「＋n」；全部的說明都在「技」裡
  const DUE = () => ['', '後天', '明天'][B.day] ?? '今天', coming = k => { const a = k ? B.aid : B.join, n = k ? '援軍' : '盟軍'; return a ? [[n, `${a.n} 人${DUE()}到`, `${a.n} 人從${a.from}趕來，${DUE()}到`]] : []; };
  const badge = (e, k) => { const m = [...coming(k), ...mood(k)], put = v => { e.textContent = v.join('・'); return e.scrollWidth <= e.clientWidth; }; if (put(m.map(v => v.slice(0, 2).join(' ')))) return; const s = m.map(v => v[0]); for (let n = s.length; n > 0; n--) if (put([...s.slice(0, n - 1), s[n - 1] + (n < s.length ? ` ＋${s.length - n}` : '')])) return; };
  const explain = async k => { if (!B || ui.classList.contains('act')) return; const q = B.side[k], m = [...coming(k), ...mood(k)]; await K.sheet({ title: `${D.clans[q.c]}${D.lords[q.c]}的戰鬥技巧`, war: q.c, list: m.map(v => [v[0], v[2]]), text: m.length ? '' : '現在沒有正在生效的狀態。', ok: '' }); };
  [['#myBar', 0], ['#foeBar', 1]].forEach(([q, k]) => $(q).onclick = () => explain(k));
  function hud() { B.side.forEach((q, k) => { const e = $(k ? '#foeBar' : '#myBar'); const st = e.querySelector('strong'), was = +st.textContent, w = Math.min(100, q.n / q.n0 * 100) + '%'; if (q.seen && q.n < was) again(e, 'hit'); q.seen = 1; st.textContent = q.n; e.querySelector('u').style.width = w; e.querySelector('i').style.setProperty('--hp', w); const fact = [['訓練', drill(k)], ...(k ? [['城防', B.cst]] : [])]; e.querySelector('em').replaceChildren(...fact.map(([n, v]) => { const t = document.createElement('span'); t.append(n + ' ', Object.assign(document.createElement('b'), { textContent: v })); return t; })); badge(e.querySelector('small'), k); }); const dt = `第 ${B.day} 日`; if ($('#day').textContent !== dt) { $('#day').textContent = dt; again($('#day'), 'go'); } $('#wall').textContent = `城防 ${B.cst}`; }

  // ---------- 規則 ----------
  const lose = (k, v) => { const q = B.side[k]; q.n = Math.max(0, q.n - v); return v; };
  const gift = q => SKILL[q.c] ?? {}, drill = k => Math.max(0, B.side[k].trn - (gift(B.side[k ^ 1]).fear ?? 0)), EARLY = 3;          // 技巧的數字在 skill.js
  // 當天的戰鬥技巧：回傳攻擊倍率，q.cry 是發動時要喊的招式名。猜輸或平手，連勝就從頭算
  function art(k, won, card) {
    const q = B.side[k], s = gift(q), first = B.day <= EARLY; q.win = won ? (q.win ?? 0) + 1 : 0; q.run = won && card === s.combo ? (q.run ?? 0) + 1 : 0; q.cry = ''; let v = 1;
    if (s.volley && q.win > 1) { const n = Math.min(3, q.win - 1);          // 第一勝只是平常的勝利，連勝才有段擊
      v = 1 + s.volley * n; q.cry = CRY[n - 1] + (n > 2 ? '！' : ''); }
    if (q.run >= 2) { v = 2; q.cry = s.war[0] + '！'; } if (s.crit && Math.random() < s.crit) { v = 2; q.cry = s.war[0] + '！'; }
    if (s.early && first) { v = s.early; if (!s.heal) q.cry = s.war[0] + '！'; } if (s.big && q.n > B.side[k ^ 1].n) v = s.big; if (s.last && q.n < q.n0 / 2) { v = s.last; q.cry = s.war[0] + '！'; } q.up = v; return v;
  }
  const blow = (k, win, lost, card) => { const q = B.side[k], s = gift(q); let v = Math.floor((q.n >> 3) * (50 + drill(k)) / 100) + rn(3) + (q.n >> 5) + 1; if (win) { v += v >> 1; if (q.amb) v *= 2; } if (lost) { v = Math.floor(v * (s.grit ?? .5)); } const a = art(k, win, card); if (lost && s.grit) q.cry = s.war[0]; return Math.floor((v * q.mul >> 1) * a); };

  const dmg = (ta, td) => { const w = beats(ta, td) ? 0 : beats(td, ta) ? 1 : 2; let x = blow(0, w === 0, w === 1, ta), y = blow(1, w === 1, w === 0, td); const c = B.cst * (gift(B.side[1]).wall ?? 1); x = Math.floor(x * 10 / (10 + Math.floor(c / 14))); y += Math.floor(y * (c >> 2) / 100); return [x, y]; };
  // 雙方同時扣兵；重整旗鼓補回的人數另外回傳
  const trade = (x, y) => { const [A, E] = B.side, k = [Math.min(x, E.n), Math.min(y, A.n)]; lose(1, x); lose(0, y); if (!A.n && !E.n) A.n = 1; return B.side.map((q, i) => { const h = gift(q).heal; return h && B.day <= EARLY && q.n ? Math.min(q.n0 - q.n, Math.floor(k[i] * h)) : 0; }); };
  const routs = (k) => { const q = B.side[k], f = B.side[k ^ 1]; return q.n && q.n < Math.floor(q.n0 / (gift(q).last ? 12 : 6)) && f.n > q.n; };
  // 武田愛用突擊、上杉愛用奇襲（四成機會）；兩家對上時互相摸透了，就各憑本事
  const habit = k => { const a = gift(B.side[k]).combo, b = gift(B.side[k ^ 1]).combo; return a !== undefined && b === undefined && Math.random() < .4 ? a : -1; };

  // 援軍：第 AID 天一早趕到守方，人數併進來、訓練取平均
  const AID = 3, reinforce = k => { const key = k ? 'aid' : 'join', a = B[key]; if (!a || B.day < AID || !B.side[0].n || !B.side[1].n) return 0; const q = B.side[k]; q.trn = Math.round((q.n * q.trn + a.n * a.trn) / (q.n + a.n)); q.n += a.n; q.n0 += a.n; B[key] = null; B[k ? 'got' : 'joined'] = a.n; return a.n; };          // k：0 攻方的盟軍，1 守方的援軍
  async function arrive(k) {
    const from = B[k ? 'aid' : 'join']?.from, n = reinforce(k); if (!n) return; ui.classList.add('act'); hand.replaceChildren(); play('horn_go', { v: .85 }); say(k ? `${D.clans[B.side[1].c]}援軍從 *${from}* 趕到！` : `${D.clans[B.side[0].c]}的盟軍從 *${from}* 趕到！`, k); drum(.3, 1); const feet = play('march', { v: .8, loop: true, fade: .1 }); await wait(500); muster(); hud(); floatNum(k, n, 1); B.side[k].men.filter(m => m.on && !m.down).forEach(m => smoke(m.hx + B.w * (k ? .12 : -.12), m.hy, 1, 0xb09a78)); await wait(1300); feet.stop(.4);
  }

  async function tactic(k, i) {
    const q = B.side[k], f = B.side[k ^ 1], s = q.deck.splice(i, 1)[0], d = k ? 1 : -1; ui.classList.add('act'); say(`${D.clans[q.c]}使出 *${TACT[s]}*：${k && s === 7 ? '加固城防' : DESC[s]}`, 1); mid.replaceChildren(face(3 + s, 'solo')); mid.className = 'on'; drum(0, 1); drum(.2, .7, 1.1); await wait(1150); mid.className = '';
    let v = 0, g = 0; const live = B.side[k ^ 1].men.filter(m => m.on && !m.down);
    if (s === 0) { v = Math.min(f.n - 1, (f.n >> 3) + 3); play('fire', { v: 1 }); shake = 5; const t0 = now; let last = 0; await tween(1500, () => { if (now - last < 26) return; last = now; const m = live[rn(live.length)]; if (!m) return; const e = Math.min(1, (now - t0) / 300); spark(m.x + rnd(-.3, .3) * B.H, m.y - rnd(0, .2) * B.H, { tint: [0xff5a18, 0xffa030, 0xffe070][rn(3)], add: 1, a: .9 * e, z: rnd(.3, .75), vy: -B.H * rnd(.5, 1.1), vx: rnd(-14, 14), ms: rnd(450, 800), grow: -.7 }); }); }
    if (s === 6) { v = Math.min(f.n - 1, Math.floor(q.n / 10) + 4); play('volley', { v: 1, pan: d * .3 }); shake = 12; const mine = q.men.filter(m => m.on && !m.down); for (let j = 0; j < 14; j++) { const m = mine[rn(mine.length)], x = m.x - d * B.H * .4, y = m.y - B.H * .5; spark(x, y, { tint: 0xffe9a0, add: 1, z: .7, ms: 160 }); spark(x, y, { tex: puffTex, tint: 0xd9d4cc, a: .7, z: .3, vx: -d * rnd(30, 90), vy: rnd(-30, 0), ms: 1300, grow: 2 }); const e = live[rn(live.length)]; if (e) spark(e.x, e.y - B.H * rnd(.2, .6), { tint: 0xffb060, add: 1, z: .3, ms: 200 }); await wait(j < 13 ? 45 : 500); } }
    if (s === 1) { q.amb = 1; play('march', { v: .5, fade: .2 }).stop(1); q.men.filter(m => m.on && !m.down && m.r === 0).forEach(m => smoke(m.hx, m.hy, 3, 0x6a7a58)); await wait(700); }
    if (s === 2) { q.mul = 3; play('charge', { v: .8 }); q.men.filter(m => m.on && !m.down).forEach(m => { spark(m.x, m.y - B.H * .5, { tint: 0xffd860, add: 1, a: .7, z: 1, ms: 900 }); tween(500, t => m.up = Math.sin(t * 3.1416) * B.H * .12); }); await wait(1000); }
    if (s === 3) { q.spy = 1; await wait(500); }
    if (s === 4) { g = Math.min(999 - q.n, (q.n0 >> 3) + 8); q.n += g; play('horn', { v: .5 }); muster(); floatNum(k, g, 1); hud(); await wait(1100); }
    if (s === 5) { f.mul = 1; live.forEach(m => spark(m.x, m.y - B.H * .5, { tint: 0x6a4a80, a: .5, z: .9, ms: 900, vy: 30 })); drum(0, 1, .7); await wait(800); }
    if (s === 7) { B.cst = k ? Math.min(100, B.cst + 15) : Math.max(0, B.cst - 25); drum(0, 1.2, .7); shake = 10; const x = bg.x + 985 * bg.scale.x, y = bg.y + 430 * bg.scale.y; for (let j = 0; j < 10; j++) spark(x + rnd(-90, 90) * bg.scale.x, y + rnd(-20, 20), { tex: puffTex, tint: 0xc8b89a, a: .7, z: rnd(.3, .6), vy: rnd(-40, 0), ms: 1000 }); await wait(800); }
    if (v) { lose(k ^ 1, v); muster(); floatNum(k ^ 1, v); hud(); await wait(900); } hud();
  }

  // ---------- 選牌 ----------
  function choose(foeType) {
    return new Promise(done => {
      ui.classList.remove('act'); setSpeed(1); const q = B.side[B.p], e = B.side[B.p ^ 1], count = [0, 1, 2].map(t => e.hand.filter(v => v === t).length); let sel = -1; const all = [], unpick = () => { if (sel < 0) return; sel = -1; all.forEach(c => c.classList.remove('sel')); say(tip()); };
      const tip = t => q.spy ? `看穿了！敵軍今日出 *${TYPE[foeType]}*` : `敵軍手牌：${TYPE.map((n, i) => `${n} *${count[i]}*`).join('　')}`;
      const mk = (i, name, sub, act, cls = '') => { const b = document.createElement('button'); b.className = 'card ' + cls; b.style.setProperty('--k', all.length); b.setAttribute('aria-label', name + '，' + sub); b.append(face(i), Object.assign(document.createElement('span'), { textContent: sub })); b.onclick = () => { if (ui.classList.contains('act')) return; act(b); }; all.push(b); return b; };
      const draw = () => {
        all.length = 0; const war = q.hand.map((t, i) => mk(t, TYPE[t], `剋${TYPE[BEAT[t]]}`, () => { ui.classList.add('act'); pick('clash', 3, { v: .25, rate: 1.5 }); done(i); }, q.spy && beats(t, foeType) ? 'good' : ''));
        const spells = q.used ? [] : q.deck.slice(0, 3).map((s, i) => mk(3 + s, TACT[s], '軍略', b => { drum(0, .25, 1.6); if (sel === i) return unpick(); sel = i; all.forEach(c => c.classList.toggle('sel', c === b)); say(`*${TACT[s]}*：${B.p && s === 7 ? '加固城防' : DESC[s]}`); const go = Object.assign(document.createElement('button'), { className: 'chip use', textContent: '使用' }), no = Object.assign(document.createElement('button'), { className: 'chip', textContent: '取消' }), row = document.createElement('span'); row.className = 'ask_'; row.append(go, no); msg.append(row); no.onclick = unpick;
          go.onclick = async () => { if (sel !== i || ui.classList.contains('act')) return; sel = -1; q.used = 1; hand.replaceChildren(); await tactic(B.p, i); if (e.n < 2) return done(0); ui.classList.remove('act'); draw(); }; }, 'spell'));
        const a = document.createElement('div'), z = document.createElement('div'); a.className = z.className = 'fan'; a.append(...war); z.append(...spells); hand.replaceChildren(a, ...(spells.length ? [z] : [])); say(tip()); layout();
      };
      $('#flee').onclick = () => { if (!ui.classList.contains('act')) { ui.classList.add('act'); done(-1); } }; $('#auto').onclick = () => { if (!ui.classList.contains('act')) { ui.classList.add('act'); done(-2); } }; B.unpick = unpick; draw();
    });
  }

  // ---------- 一天的交鋒 ----------
  async function clash(ta, td) {
    const w = beats(ta, td) ? 0 : beats(td, ta) ? 1 : 2, T = [ta, td]; mid.replaceChildren(face(ta), Object.assign(document.createElement('em'), { textContent: '對' }), face(td)); mid.className = 'on flip'; drum(0, 1); await wait(620); pick('clash', 8, { v: .6 }); say(w === 2 ? `雙方都出 *${TYPE[ta]}*，勢均力敵！` : `*${TYPE[T[w]]}* 剋 *${TYPE[T[w ^ 1]]}*，${D.clans[B.side[w].c]}佔上風！`, 1); if (w < 2) { mid.children[w ? 2 : 0].classList.add('best'); mid.children[w ? 0 : 2].classList.add('worst'); } await wait(1050); mid.className = '';
    B.moving = 1; const reach = [T[0] === 1 ? .1 : T[1] === 1 ? .95 : .52, T[1] === 1 ? .1 : T[0] === 1 ? .95 : .52]; if (T[0] === 1 && T[1] === 1) reach[0] = reach[1] = .5; const front = Math.max(B.H * .42, B.w * .085) * 2 - B.H * .75, live = k => B.side[k].men.filter(m => m.on && !m.down), to = (k, m) => m.hx + (k ? -1 : 1) * Math.max(front, B.H * .2) * reach[k];
    const feet = play('march', { v: .8, loop: true, fade: .1, rate: 1.25 }); play('charge', { v: .9 });
    for (const k of [0, 1]) if (T[k] === 2) live(k).forEach((m, i) => { if (i % 2) { m.sneak = 1; smoke(m.x, m.y, 3, 0xb3a6cc); tween(260, t => m.s.alpha = m.sh.alpha = 1 - t); } });
    await tween(850, t => { const e = t * t * (3 - 2 * t); for (const k of [0, 1]) live(k).forEach(m => { m.x = m.hx + (to(k, m) - m.hx) * e; m.f = T[k] === 1 && reach[k] < .2 ? 0 : [1, 0, 2, 0][(now / 105 + m.ph | 0) & 3]; }); });
    for (const k of [0, 1]) live(k).forEach(m => { if (m.sneak) { m.x = to(k, m) + (k ? -1 : 1) * B.H * .5; smoke(m.x, m.y, 3, 0xb3a6cc); tween(200, t => m.s.alpha = m.sh.alpha = t); m.sneak = 0; } });
    feet.stop(.3); const din = play('battle', { v: .75, loop: true, fade: .15 }); let hit = 0, gap = 0, done = 0;
    const n0 = B.side.map(q => q.n); const [x, y] = dmg(ta, td); let back = [0, 0]; const kill = () => { back = trade(x, y); };
    await tween(1900, t => { for (const k of [0, 1]) live(k).forEach(m => { const v = Math.sin(now / 90 + m.ph * 5); m.f = v > 0 ? 3 : 0; m.lx = (k ? -1 : 1) * Math.max(0, v) * B.H * .12; });
      if (now - hit > gap) { hit = now; gap = rnd(90, 210); const a = live(0), b = live(1), p = a.length && b.length ? (Math.max(...a.map(m => m.x)) + Math.min(...b.map(m => m.x))) / 2 : B.cx, q = (a[0] || b[0])?.hy ?? B.h * .6, X = p + rnd(-.5, .5) * B.H, Y = q - rnd(-.1, .75) * B.H; spark(X, Y, { tex: slashTex, z: rnd(.5, 1), r: rnd(-1.2, 1.2), ms: 200, grow: .6, add: 1 }); for (let i = 0; i < 6; i++) spark(X, Y, { tint: [0xffe070, 0xff7030][i & 1], add: 1, z: .1, vx: rnd(-90, 90), vy: rnd(-110, 0), g: 110, ms: 420, grow: -.5 }); spark(X, q, { tex: puffTex, tint: 0x9a8462, a: .4, z: .4, ms: 800, vy: -10 }); pick('clash', 8, { v: rnd(.5, .9), rate: rnd(.92, 1.08), pan: (X - B.cx) / B.w * 2 }); shake = 4; }
      if (!done && t > .45) { done = 1; kill(); for (const k of [0, 1]) if (B.side[k].cry) flare(k); hud(); muster(); floatNum(1, n0[1] - B.side[1].n); floatNum(0, n0[0] - B.side[0].n); drum(0, 1.1, .8); shake = 11; } });
    din.stop(.9); for (const k of [0, 1]) if (back[k]) { B.side[k].n += back[k]; shout(k, gift(B.side[k]).war[0]); floatNum(k, back[k], 1, .36); muster(); } const from = B.side.map((_, k) => live(k).map(m => [m, m.x])); from.flat().forEach(([m]) => m.lx = 0); say(w === 2 ? '不分勝負，各自收兵。' : `${D.clans[B.side[w].c]}${B.side[w].amb ? '伏兵齊出，大勝！' : '取勝！'}`, 1); hud();
    await tween(800, t => from.flat().forEach(([m, a]) => { m.x = a + (m.hx - a) * t; m.f = t < 1 ? [1, 0, 2, 0][(now / 120 + m.ph | 0) & 3] : 0; })); B.moving = 0;
  }

  // 從第 B.day 日一路算到分出勝負：同一套傷害，雙方隨機出牌，不用軍略牌
  function rush() {
    const [A, E] = B.side; let days = 0; for (; B.day < 9 && A.n && E.n; B.day++) { days++; reinforce(0); reinforce(1); const h = [habit(0), habit(1)].map(v => v < 0 ? rn(3) : v), up = trade(...dmg(...h)); B.side.forEach((q, k) => q.n += up[k]); for (const q of B.side) Object.assign(q, { mul: 2, amb: 0, spy: 0 }); if (routs(1)) E.n = 0; if (routs(0)) break; }
    return days;
  }
  // 自動：瞬間算完整場，再用一段短短的混戰交代結果
  async function auto() {
    const n0 = B.side.map(q => q.n), from = B.day, had = B.got, had0 = B.joined; hand.replaceChildren(); const days = rush(), end = B.day; if (B.got > had) n0[1] += B.got; if (B.joined > had0) n0[0] += B.joined; B.day = from + days - 1;
    say(`兩軍混戰 *${days}* 日…`, 1); mid.className = ''; play('charge', { v: .8 }); const din = play('battle', { v: .75, loop: true, fade: .1 }); let hit = 0; const live = k => B.side[k].men.filter(m => m.on && !m.down);
    await tween(900, () => { if (now - hit < 70) return; hit = now; const y = live(0)[0]?.hy ?? B.h * .6, X = B.cx + rnd(-.9, .9) * B.H, Y = y - rnd(-.1, .8) * B.H; spark(X, Y, { tex: slashTex, z: rnd(.5, 1), r: rnd(-1.2, 1.2), ms: 200, grow: .6, add: 1 }); spark(X, y, { tex: puffTex, tint: 0x9a8462, a: .5, z: .6, ms: 700, vy: -14 }); pick('clash', 8, { v: rnd(.5, .9), rate: rnd(.92, 1.08) }); shake = 5; });
    din.stop(.6); hud(); muster(); const loss = B.side.map((q, k) => n0[k] - q.n); floatNum(0, loss[0]); floatNum(1, loss[1]); drum(0, 1.1, .8); say(`激戰 *${days}* 日：我軍折損 *${loss[B.p]}*，敵軍折損 *${loss[B.p ^ 1]}*${B.got > had || B.joined > had0 ? '（援軍趕到）' : ''}`, 1); await wait(1500); B.day = end;
  }

  // 別家互打：同一套算法，不顯示
  function sim({ ac, dc, n, m, ta, td, cst, aid, join }) { const old = B; B = { day: 1, cst, aid: aid && { ...aid }, join: join && { ...join }, got: 0, joined: 0, side: [n, m].map((v, k) => ({ c: k ? dc : ac, n: v, n0: Math.max(1, v), trn: k ? td : ta, mul: 2 })) }; const [A, E] = B.side; rush(); const r = { win: !E.n && A.n > 0, a: A.n, d: E.n, got: B.got, joined: B.joined }; B = old; return r; }

  const api = { DESC, sim,
    get on() { return arena.visible; }, layout, state: () => B,
    tick(dt) { now += dt; if (!arena.visible || !B) return; shake *= .87; const q = calm ? 0 : shake; arena.position.set(rnd(-q, q), rnd(-q, q)); B.side.forEach((d, k) => d.men.forEach(m => { const s = m.s, br = m.f === 0 && !m.down ? Math.sin(now / 420 + m.ph) * .008 : 0; s.texture = soldierTex(d.c)[m.f]; s.scale.set((k ? -1 : 1) * m.z, m.z * (1 + br)); s.position.set(m.x + (m.lx || 0), m.y - (m.up || 0)); s.zIndex = m.y; m.sh.position.set(m.x, m.y); m.sh.scale.set(m.z * 3.4); })); },
    async fight({ ac, dc, n, m, ta, td, cst, place, deckA, deckD, side = 0, starve, aid, join }) {
      const veil = $('#veil'); veil.className = 'on'; await wait(420); await Assets.load('img/bg_battle.webp').then(t => { t.source.autoGenerateMipmaps = true; bg ??= back.addChild(new Sprite(t)); });
      document.body.classList.add('fight'); const mk = (c, k, num, trn, deck) => ({ c, n: num, n0: Math.max(1, num), trn, deck, mul: 2, amb: 0, spy: 0, used: 0, hand: Array.from({ length: 4 }, () => rn(3)), men: Array.from({ length: 15 }, (_, i) => { const s = field.addChild(new Sprite(soldierTex(c)[0])), sh = dirt.addChild(new Graphics().ellipse(0, 0, 26, 7).fill({ color: 0, alpha: .38 })); s.anchor.set(150 / 420, .99); return { s, sh, x: 0, y: 0, z: .3, f: 0, ph: rnd(0, 4), pri: Math.random() + (4 - (i / 3 | 0)) * .5, down: 0 }; }) });
      B = { day: 1, cst, side: [mk(ac, 0, n, ta, deckA), mk(dc, 1, m, td, deckD)], moving: 0, p: side, aid: aid && { ...aid }, join: join && { ...join }, got: 0, joined: 0 }; B.side[1].starve = !!starve; $('#flee').hidden = !!side; [['#myBar', ac], ['#foeBar', dc]].forEach(([q, c]) => { const e = $(q); e.style.setProperty('--c', `rgb(${D.color[c]})`); e.querySelector('img').src = `img/lord${c}.webp`; e.querySelector('span').textContent = D.clans[c] + D.lords[c]; });
      arena.visible = true; K.world.visible = false; hand.replaceChildren(); mid.className = ''; ui.hidden = false; ui.classList.add('act'); K.fit(); layout(); hud(); say(`*${place}之戰*　${starve ? '守軍斷糧，戰力大減　' : ''}我軍「*${SKILL[side ? dc : ac].war[0]}*」對敵軍「*${SKILL[side ? ac : dc].war[0]}*」`, 1); B.side.forEach((q, k) => q.men.forEach(v => v.x = v.hx + (k ? 1 : -1) * B.w * .35)); B.moving = 1; veil.className = ''; play('horn', { v: .55 });
      await tween(1300, t => B.side.forEach((q, k) => q.men.forEach(v => { v.x = v.hx + (k ? 1 : -1) * B.w * .35 * (1 - t); v.f = t < 1 ? [1, 0, 2, 0][(now / 130 + v.ph | 0) & 3] : 0; }))); B.moving = 0; await wait(500); let fled = false; const [A, E] = B.side;
      for (B.day = 1; B.day < 9 && A.n && E.n; B.day++) {
        const P = B.side[side], F = B.side[side ^ 1]; for (const q of B.side) Object.assign(q, { mul: 2, amb: 0, spy: 0, used: 0 }); hud(); await arrive(0); await arrive(1); let pf = rn(4); const love = F.hand.indexOf(habit(side ^ 1)); if (love >= 0) pf = love; if (F.deck.length && P.n > 1 && !rn(3)) await tactic(side ^ 1, rn(F.deck.length));
        const pp = await choose(F.hand[pf]); if (pp === -2) { await auto(); break; } if (pp < 0) { fled = true; break; } if (E.n < 2 && A.n) { E.n = 0; muster(); hud(); break; } if (A.n < 2 && E.n) break;
        hand.querySelectorAll('.fan:first-child .card')[pp]?.classList.add('gone'); if (F.spy) F.hand.forEach((t, i) => { if (beats(t, P.hand[pp])) pf = i; }); const t = side ? [F.hand[pf], P.hand[pp]] : [P.hand[pp], F.hand[pf]]; P.hand[pp] = rn(3); F.hand[pf] = rn(3); await clash(...t);
        if (routs(1)) { E.n = 0; say(`${D.clans[dc]}軍潰散了！`, 1); muster(); hud(); await wait(900); } if (routs(0)) { say(`${D.clans[ac]}軍撐不住了…`, 1); await wait(900); break; }
      }
      const win = !E.n && A.n > 0, good = win === !side; ui.classList.add('act'); hand.replaceChildren(); const r = $('#result'); r.textContent = good ? '勝' : fled ? '退' : '敗'; r.className = good ? 'on win' : 'on'; say(win ? side ? `*${place}* 失守…` : `*${place}* 陷落！` : side ? `守住了 *${place}*！` : fled ? '鳴金收兵，撤回本國。' : B.day > 8 ? '八日攻城不下，只好退兵。' : '敗退…', 1);
      if (good) { play('victory', { v: 1 }); [.05, .85, 1.62].forEach(t => drum(t, .9)); B.side[side].men.forEach(v => { if (!v.down) tween(2600, t => v.up = Math.abs(Math.sin(t * 9 + v.ph)) * B.H * .09); }); } else { drum(.1, 1, .8); drum(.8, .9, .7); } await wait(good ? 2700 : 2000);
      veil.className = 'on'; await wait(420); r.className = ''; const out = { win, a: A.n, d: E.n, cst: B.cst, got: B.got, joined: B.joined }; for (const q of B.side) q.men.forEach(v => { v.s.destroy(); v.sh.destroy(); }); fx.removeChildren().forEach(c => c.destroy()); top.removeChildren().forEach(c => c.destroy()); B = null; arena.visible = false; K.world.visible = true; ui.hidden = true; document.body.classList.remove('fight'); setSpeed(1); K.fit(); veil.className = ''; return out;
    } };
  ui.addEventListener('pointerdown', e => { if (ui.classList.contains('act')) setSpeed(2.6); else if (!e.target.closest('button,#msg')) B?.unpick?.(); });          // 點戰場空白處也能取消選牌
  addEventListener('keydown', e => { if (ui.hidden || ui.classList.contains('act')) return; if (e.key === 'Escape') return B?.unpick?.(); const c = [...hand.querySelectorAll('.card')], i = c.indexOf(document.activeElement), d = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 }[e.key]; if (d) { e.preventDefault(); c[(i + d + c.length) % c.length]?.focus(); } else if (/^[1-7]$/.test(e.key)) c[e.key - 1]?.click(); });
  return api;
};
