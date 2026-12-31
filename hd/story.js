// 開場故事（電影式分鏡）與統一結局。全部疊在遊戲上面，和地圖畫布無關
window.makeStory = K => {
  const { D, play, bgm, calm } = K, $ = s => document.querySelector(s), box = $('#story'), film = $('#film'), cap_ = $('#cap'), bgs = [...box.querySelectorAll('.bg')], man = $('#sLord'), talk = $('#talk'), who = $('#talk b'), words = $('#talk p'), ask = $('#ask'), tally = $('#tally'), mark = $('#mark'), skip = $('#skip');
  // 開場的時鐘：1／2／4 倍速都走這裡，字幕、鏡頭、打光、火焰一起加快（正式版沒有倍速按鈕）
  const pace = $('#pace') ?? document.createElement('button'), waits = new Set; let sp = 1, base = performance.now(), past = 0; const clock = () => past + (performance.now() - base) * sp;
  const sl = ms => new Promise(r => { const w = { end: clock() + ms, go() { clearTimeout(w.id); w.id = setTimeout(() => { waits.delete(w); r(); }, Math.max(0, w.end - clock()) / sp); } }; waits.add(w); w.go(); }), after = (f, ms) => sl(ms).then(f), drum = (t, ...a) => K.drum(t / sp, ...a);
  const speed = v => { past = clock(); base = performance.now(); sp = v; waits.forEach(w => w.go()); pace.textContent = v + ' 倍速'; pace.setAttribute('aria-label', `播放速度 ${v} 倍，按一下切換`); }, sync = () => { if (!on) return; for (const a of box.getAnimations({ subtree: true })) if (a.playbackRate !== sp) a.playbackRate = sp; requestAnimationFrame(sync); };
  const relief = makeRelief(calm, clock), fires = makeFire(calm, clock), awake = makeAwake(); let on = false, tapped = null, quit = null, flip = 0;
  const el = (t, cls = '', o = {}) => Object.assign(document.createElement(t), { className: cls }, o), css = (e, v) => { for (const k in v) e.style.setProperty(k, v[k]); return e; }, rgb = c => `rgb(${D.color[c]})`, full = c => D.clans[c] + D.lords[c];
  const home = c => D.own.reduce((b, v, p) => v === c && (b < 0 || D.sol[p] * (D.cst[p] + 50) > D.sol[b] * (D.cst[b] + 50)) ? p : b, -1), at = p => ({ '--x': `${D.x[p] / 15.36}%`, '--y': `${D.y[p] / 8.64}%` });
  const tap = () => new Promise(r => tapped = r), run = p => Promise.race([p, quit.p]);          // 按「跳過」時 quit 會中斷目前這一句
  box.addEventListener('click', e => { if (e.target.closest('button') || box.classList.contains('watch')) return; const f = tapped; tapped = null; f?.(); });
  addEventListener('keydown', e => { if (!on || e.target.closest?.('button')) return; if ([' ', 'Enter', 'z'].includes(e.key)) { e.preventDefault(); const f = tapped; tapped = null; f?.(); } else if (e.key === 'Escape' && !skip.hidden) skip.click(); });
  pace.onclick = () => speed(sp >= 4 ? 1 : sp * 2); speed(1);
  skip.onclick = () => quit?.no();

  // ---------- 鏡頭與字幕 ----------
  const shot = (node, fade = 1400) => { const old = [...film.children]; if (node) { node.style.setProperty('--fade', fade + 'ms'); film.append(node); void node.offsetWidth; node.classList.add('on'); } old.forEach(v => { v.classList.add('gone'); if (!node) { v.style.setProperty('--fade', fade + 'ms'); v.classList.remove('on'); } after(() => v.remove(), fade + 60); }); return node; };          // 新鏡頭溶進來；null = 淡出成黑
  async function cap(text, hold = 0, cls = '') {                          // 字幕：一個字一個字從霧裡浮出來，點一下就換下一句
    cap_.className = cls; cap_.replaceChildren(...text.match(/.[，。？！]*/gu).map((v, i) => css(el('span', '', { textContent: v }), { '--i': i }))); cap_.setAttribute('aria-label', text); void cap_.offsetWidth; cap_.classList.add('on'); await run(Promise.race([sl(1500 + text.length * 150 + hold), tap()])); tapped = null; cap_.classList.add('out'); await run(sl(480)); cap_.className = '';
  }
  // 天下之卷：一幅攤開的畫卷，整張地圖都在畫面裡
  const scroll = () => { const s = el('div', 'shot scroll'), r = el('div', 'roll'), p = el('div', 'paper'), m = el('div', 'map base'); p.append(m); r.append(p, el('i', 'rod l'), el('i', 'rod r')); s.append(r, el('p', 'name')); s.paper = p; return s; };
  // 著色：全部畫在同一張畫布上，一次只動一家（以前疊十一層大遮罩，手機會撐不住）
  const pics = {}, pic = src => pics[src] ??= (async () => { const i = new Image(); i.src = src; await i.decode().catch(() => new Promise(r => { if (i.complete) r(); else i.onload = i.onerror = r; })); if (!i.naturalWidth) delete pics[src]; return i; })();
  const sheet = () => Object.assign(document.createElement('canvas'), { width: 1152, height: 648 });
  const CUT = [[0,0,146,157,354,351],[148,0,472,444,444,30],[0,446,670,265,482,0],[672,446,363,413,789,138],[0,861,464,243,350,353],[466,861,223,177,210,156],[691,861,167,192,389,241],[860,861,256,416,0,232],[0,1279,257,382,176,195],[259,1279,138,229,242,385],[399,1279,193,222,320,38]];          // story_clans.webp 裡各家的 [x, y, 寬, 高, 貼到哪裡 x, y]（1152×648）
  const spread = (g, p, ms, R, put) => new Promise(done => { const t0 = clock(); (function f() { const t = ms && !calm ? Math.min(1, (clock() - t0) / ms) : 1; g.save(); if (t < 1) { g.beginPath(); g.arc(D.x[p] * .75, D.y[p] * .75, 15 + R * (1 - (1 - t) ** 2), 0, 7); g.clip(); } put(); g.restore(); if (t < 1 && g.canvas.isConnected) requestAnimationFrame(f); else done(); })(); });
  const inks = s => { const c = sheet(), g = c.getContext('2d'); c.className = 'dye'; s.paper.append(c);
    c.clan = async (k, p, ms) => { const i = await pic('img/story_clans.webp'), [x, y, w, h, l, t] = CUT[k]; await spread(g, p, ms, 460, () => g.drawImage(i, x, y, w, h, l, t, w, h)); };
    c.all = async (p, ms, dye) => { const [map, mask] = await Promise.all([pic('img/story_map.webp'), pic('img/story_mask.png')]), t = sheet(), h = t.getContext('2d'); h.drawImage(map, 0, 0, 1152, 648); h.globalCompositeOperation = 'color'; h.fillStyle = dye; h.fillRect(0, 0, 1152, 648); h.globalCompositeOperation = 'destination-in'; h.drawImage(mask, 5280, 0, 480, 270, 0, 0, 1152, 648); await spread(g, p, ms, 1300, () => g.drawImage(t, 0, 0)); }; return c; };

  // ---------- 對話（結局用） ----------
  const scene = (src, cls = '') => { const a = bgs[flip ^= 1], b = bgs[flip ^ 1]; a.className = 'bg'; void a.offsetWidth; a.style.backgroundImage = src ? `url(img/${src}.webp)` : 'none'; a.className = `bg on ${cls}`; b.className = b.className.replace(' on', ''); };
  const lord = (c, cls = '') => { man.className = ''; if (c < 0) return; man.src = `img/lord${c}.webp`; man.alt = full(c); box.style.setProperty('--c', rgb(c)); void man.offsetWidth; man.className = 'on ' + cls; };
  async function say(name, text, hold = 0) {                              // hold > 0：自動往下；0：等玩家點
    talk.className = 'on' + (name ? '' : ' plain'); who.textContent = name || ''; words.textContent = ''; let fast = false; tap().then(() => fast = true);
    for (const v of text) { words.textContent += v; if (!fast) await run(sl('，。？！；：…'.includes(v) ? 230 : 62)); } tapped = null; talk.classList.add('done'); await run(hold ? Promise.race([sl(fast ? hold / 3 : hold), tap()]) : tap()); talk.classList.remove('done');
  }
  const hush = () => talk.className = '', flash = () => { const f = $('#flash'); f.className = ''; void f.offsetWidth; f.className = 'on'; };
  const open = (can, set) => { on = true; box.style.zIndex = ''; quit = {}; quit.p = new Promise((_, no) => quit.no = () => no('skip')); quit.p.catch(() => {}); skip.hidden = pace.hidden = !can; if (!can) speed(1); film.replaceChildren(); cap_.className = ''; box.hidden = false; box.className = can ? 'film watch' : 'film'; awake.hold(); requestAnimationFrame(sync); fires.load(set); tally.className = mark.className = ask.className = ''; lord(-1); hush(); };
  async function close() { $('#veil').className = 'on'; await sl(calm ? 0 : 520); titleRider.off(); box.hidden = true; on = false; awake.free(); film.replaceChildren(); bgs.forEach(b => b.className = 'bg'); setTimeout(() => $('#veil').className = '', 60); }

  const pic_ = (c, side, wait) => { const d = css(el('div', 'pic'), { 'background-image': `url(img/lord${c}.webp)` }), v = relief?.lit(c, side, D.color[c], wait); if (v) d.append(v); return d; }, ready = (...a) => relief ? run(Promise.race([Promise.all(a.map(relief.prep)), sl(2500)])) : 0;          // 側滑進場時光從同一側掃過
  // 最後一幕（片名）：等音樂播到 HIT 秒（樂句收完、樂團重擊進來）才結束，最多等 MAX 毫秒；手機越順，這一幕就停越久；進到這一幕時已經過了那一點，就停 LAST 毫秒
  const LAST = 7000, MAX = 25000, HIT = 107.4, FADE = 2300, pos = () => sp === 1 ? bgm.at('title') : -1;
  const reach = (t, live) => new Promise(r => { const f = () => { if (!live.v || !on) return; const p = pos(); p >= t && p < t + 1 ? r() : setTimeout(f, 12); }; f(); });          // 偵測播放時間：曲子到第 t 秒時通知
  async function lastShot(setStage, enter) {
    const on_ = { v: true }, p = pos(), hit = p >= 0 && HIT - p > 3.2, wait = (t, ms) => run(Promise.race(hit ? [reach(t, on_), sl(ms)] : [sl(ms)])); let key = false;
    await Promise.race([wait(HIT - FADE / 1000 - .4, (hit ? MAX : LAST) - FADE - 400), tap().then(() => key = true)]); if (key) { on_.v = false; return false; }
    skip.hidden = pace.hidden = true; const fade = [film, mark].map(e => e.animate({ opacity: [1, 0] }, { duration: FADE, easing: 'cubic-bezier(.45,0,.7,1)', fill: 'forwards' }));
    await run(sl(FADE)); titleRider.off(); box.style.zIndex = 12; setStage?.(); await wait(HIT, hit ? 900 : 400); on_.v = false; enter?.();          // 全黑一瞬，重擊落下時大名現身
    await box.animate({ opacity: [1, 0] }, { duration: calm ? 1 : 240, easing: 'ease-out', fill: 'forwards' }).finished; box.hidden = true; on = false; awake.free(); film.replaceChildren(); [...fade, ...box.getAnimations()].forEach(a => a.cancel()); box.style.zIndex = ''; return true;
  }
  async function intro(setStage, enter) {
    if (on) return; open(true); const L = LINES.open, half = s => s.match(/[^。]+。/g); let fire, wind;
    try {
      // 一、黑幕：等音樂真的響起才開演，畫面和曲子才對得上（到川中島為止的長度要和音樂對齊，加減字幕時，總長要維持不變）
      await run(Promise.race([bgm.again('title'), sl(3000)])); K.quiet?.('fetch'); await run(sl(800)); await cap(L[0], 500, 'mid');
      // 二、燃燒的京都：鏡頭從大火慢慢移到五重塔
      { const k = el('div', 'shot kyoto'); await run(Promise.race([fires.at(k, 'kyoto'), sl(4000)])); shot(k, 1700); } fire = play('fire', { v: .6, loop: true, fade: 2.4 }); await run(sl(1500)); for (const t of half(L[1])) await cap(t, 800); await run(sl(400)); fire.stop(1.8); shot(null, 1400); await run(sl(1500)); fires.off();
      // 三、畫卷展開，十一家一一著色
      const s = scroll(), name = s.querySelector('.name'), order = D.lords.map((_, c) => c).sort((a, b) => D.x[home(a)] - D.x[home(b)]), land = inks(s), parts = order.map(c => { const p = home(c), t = css(el('b', 'tag', { textContent: D.clans[c] }), { ...at(p), '--c': rgb(c) }); s.paper.append(t); return [c, p, t]; });
      shot(s, 900); play('march', { v: .001 }); await run(sl(2400)); let done = false;
      const paint = (async () => { for (const [c, p, t] of parts) { if (!s.isConnected) return; t.classList.add('in'); land.clan(c, p, 850); drum(0, .62, 1 + (c % 4) * .05); name.className = 'name'; void name.offsetWidth; name.textContent = full(c); css(name, { '--c': rgb(c) }); name.className = 'name on'; await sl(900); } done = true; })();
      for (const t of half(L[2])) await cap(t, 1300); if (!done) await run(paint); name.className = 'name'; s.classList.add('glow'); relief?.prep(1); relief?.prep(2); await run(sl(1200));
      // 四、有交集的兩家同框，用史實介紹：敵對的隔著刀光，結盟的並肩
      const duo = async (a, b, epi, place, when, lines, foe = true, next = []) => {
        const side = (c, k, t) => { const h = css(el('div', 'half ' + k), { '--c': rgb(c) }), p = el('p', 'who_ ' + k); p.append(el('small', '', { textContent: t }), el('strong', '', { textContent: full(c) })); h.append(pic_(c, k === 'a' ? -1 : 1, k === 'a' ? 60 : 260)); return [h, p]; }; await ready(a, b);
        const v = el('div', 'shot versus ' + (foe ? 'foe' : 'ally')), n = el('p', 'place'); n.append(el('small', '', { textContent: when }), el('strong', '', { textContent: place })); const [ha, na] = side(a, 'a', epi[0]), [hb, nb] = side(b, 'b', epi[1]); v.append(ha, hb, el('i', 'blade'), n, na, nb);          // 人名疊在最上層，不跟著斜切的畫面一起被裁掉
       
        shot(v, 900); after(() => next.forEach(c => relief?.prep(c)), 3800); const okehazama = place === '桶狹間'; if (okehazama) play('duel_in', { v: .95, t: .02 }); else if (foe) { drum(.5, 1, .8); drum(1.1, .9, .8); } else play('shamisen', { v: .95, t: .35 / sp }); await run(sl(2100)); v.classList.add('cut'); relief?.hit(foe ? 1 : .45); if (okehazama) { flash(); play('duel_hit', { v: 1 }); } else if (foe) { flash(); play('clash1', { v: .9 }); play('charge', { v: .45 }); drum(0, 1.2, .7); } else drum(0, .7, 1.2); await run(sl(1300)); for (const t of lines) await cap(t, 900);
      };
      await duo(1, 2, ['甲斐之虎', '越後之龍'], '川中島', '宿敵', ['川中島三度對陣，兩雄勝負未分。'], true, [5, 8]);
      await duo(5, 8, ['越前名門', '近江新主'], '同盟', '盟友', ['朝倉與淺井，兩家世代盟好。'], false, [4, 0]);
      await duo(4, 0, ['東海霸主', '尾張風雲'], '桶狹間', '決戰', ['今川大軍西進，織田領兵迎擊。', half(L[3])[1]], true, [3, 6]);
      // 五、其餘各據一方的，一人一鏡
      const solo = [[3, '河越夜戰，以寡擊眾，威震關東。'], [6, '長良川一戰，弒父奪國。'], [7, '身為家臣，卻號令畿內。'], [9, '伊勢國司，也是一代劍豪。'], [10, '一聲號令，門徒百萬。']];
      for (let i = 0; i < solo.length; i++) { const [c, t] = solo[i]; await ready(c); if (solo[i + 1]) after(() => relief?.prep(solo[i + 1][0]), 1600); const h = css(el('div', 'shot hero ' + (i & 1 ? 'r' : 'l')), { '--c': rgb(c) }), p = el('p'); p.append(el('small', '', { textContent: D.names[home(c)] }), el('strong', '', { textContent: full(c) })); h.append(pic_(c, i & 1 ? 1 : -1, 60), p); shot(h, 620); drum(0, .8 + i * .05, 1); await run(sl(650)); await cap(t); }
      shot(null, 1300); await run(sl(1500));
      // 六、年號：人物都介紹完了，時間停在這一年；黑幕上只有四個字，趁這時把第一位大名準備好
      drum(0, 1.2, .6); after(() => { if (on) K.quiet?.('ready'); }, 1300); await cap('永祿三年', 1300, 'mid year'); await run(sl(300));
      // 七、十一雙眼睛
      titleRider.warm(); ['img/title_rider.webp', 'img/title_banners.webp', 'img/title_near_l.webp', 'img/title_near_r.webp', `img/title_${innerHeight > innerWidth ? 'tall' : 'wide'}.webp`].forEach(pic); const EYE = LINES.eye, g = el('div', 'shot gaze'), tall = innerHeight > innerWidth, cs = getComputedStyle(box), bar = parseFloat(cs.getPropertyValue('--bar')) / 100 * innerHeight, low = parseFloat(cs.getPropertyValue('--low')) || 0, sw = tall ? innerWidth : innerWidth / 11, sh = tall ? (innerHeight * .966 - 2 * bar - low) / 11 : innerHeight * .8, k = tall ? Math.min(sw / 420, sh / 57) : Math.max(sh / 1000, sw / 330);
      EYE.forEach(([x, y], c) => g.append(css(el('i'), { '--i': c, '--c': rgb(c), 'background-image': `url(img/lord${c}.webp)`, 'background-size': `${1024 * k}px auto`, 'background-position': `${sw / 2 - x * k}px ${Math.min(0, sh * (tall ? .6 : .42) - y * k)}px` }))); shot(g, 500); for (let i = 0; i < 11; i++) drum(i * .13, .4 + i * .05, 1.1); await run(sl(1900)); await cap('十一位大名，同時望向京都。', 1100); shot(null, 1000); await run(sl(1200));
      // 八、片名
      { const v = el('div', 'shot castle'); v.append(document.querySelector('#gate .vista').cloneNode(true)); fires.at(v); shot(v, 700); titleRider.on(v.querySelector('.rider')); } await run(sl(2000)); mark.className = 'on logo'; drum(0, 1.2); drum(.5, 1, .9); play('army', { v: .66, t: .1 }); if (await lastShot(setStage, enter)) return;
    } catch (e) { if (e !== 'skip') throw e; } fire?.stop(.3); await close();
  }

  async function finale({ me, from = home(me), year, wars, kills }) {
    open(false); const n = D.clans[me], [rank, speak, yes, no, endYes, endNo] = LINES.lords[me], S4 = ['spring', 'summer', 'autumn', 'winter']; bgm.play('spring');
    // 畫卷上，最後一塊土地染成自家顏色
    const s = scroll(); s.classList.add('won'); const land = inks(s); shot(s, 900); play('victory', { v: .9 }); await sl(2300); land.all(from, 2600, rgb(me)); drum(0, 1); drum(.4, .9); await say('', `最後一面敵旗倒下。${year}年，十六國盡歸${n}。`);
    // 上洛：一筆朱線走到京都
    hush(); const to = 13, a = from === to ? 11 : from, [x1, y1, x2, y2] = [D.x[a], D.y[a], D.x[to], D.y[to]], mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 60; s.paper.insertAdjacentHTML('beforeend', `<svg class="way" viewBox="0 0 1536 864"><path pathLength="1" d="M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}"/><circle cx="${x2}" cy="${y2}" r="26"/></svg><i class="flag" style="--c:${rgb(me)};--k:${me};--ink:${[0, 2, 9].includes(me) ? '#1c1424' : '#fff'}"></i>`);
    const fl = s.paper.querySelector('.flag'), feet = play('march', { v: .7, loop: true }), T = 5200, t0 = performance.now(); (function go() { const t = calm ? 1 : Math.min(1, (performance.now() - t0) / T), q = t * t * (3 - 2 * t), b = (p, m, z) => (1 - q) ** 2 * p + 2 * q * (1 - q) * m + q * q * z; css(fl, { left: `${b(x1, mx, x2) / 15.36}%`, top: `${b(y1, my, y2) / 8.64}%` }); s.querySelector('path').style.strokeDashoffset = 1 - q; if (t < 1 && s.isConnected) requestAnimationFrame(go); else s.classList.add('there'); })(); await say('', `${n}大軍，堂堂上洛。`); feet.stop(.6);
    hush(); shot(null, 1200); bgm.play('winter'); scene('bg_court', 'slow'); await sl(1700); await say('公卿', `聖上在此。${full(me)}，近前聽旨。`);
    hush(); scene('bg_court', 'dim still'); lord(me, 'side'); await sl(900); await say(full(me), speak);
    hush(); lord(-1); bgm.play(null, 1.5); scene('bg_court', 'throne'); await sl(2600); await say('天皇', '亂世得平，皆卿之功。卿欲何求？', 1);
    const pick = await new Promise(r => { ask.replaceChildren(...[[`受封${rank}`, 1], ['辭而不受', 0]].map(([t, v]) => el('button', 'big', { textContent: t, onclick: () => r(v) }))); ask.className = 'on'; }); ask.className = ''; hush();
    if (pick) { bgm.play('title'); scene('bg_stage', 'slow'); lord(me, 'side'); play('victory', { v: .8 }); flash(); await sl(900); await say(full(me), yes); await say('', endYes); }
    else { bgm.play('autumn'); scene('bg_battle', 'dusk'); lord(me, 'side'); await sl(900); await say(full(me), no); lord(-1); await say('', endNo); }
    // 四季流轉與戰績
    hush(); lord(-1); scene(null); const z = scroll(); z.classList.add('won', 'tally'); const sea = S4.map(k => { const m = css(el('div', 'map season'), { 'background-image': `url(img/land_${k}.webp),url(img/${k === 'spring' ? 'sea' : 'sea_' + k}.webp)` }); z.paper.append(m); return m; }); { const c = inks(z); c.classList.add('soft'); c.all(from, 0, rgb(me)); } shot(z, 1200); bgm.play('spring'); tally.replaceChildren(); tally.className = 'on'; await sl(1600);
    const rows = [['平定歲月', `${year - 1559} 年`], ['親歷合戰', `${wars} 場`], ['滅亡大名', `${kills} 家`], ['朝廷官位', pick ? rank : '辭而不受']]; for (let i = 0; i < 4; i++) { sea[i].classList.add('in'); play('turn_' + S4[i], { v: .8 }); const d = el('div'); d.append(el('span', '', { textContent: rows[i][0] }), el('strong', '', { textContent: rows[i][1] })); tally.append(d); await Promise.race([sl(2300), tap()]); }
    await tap(); tally.className = ''; bgm.play(null, .4); shot(null, 900); scene('bg_battle', 'dim still'); await sl(900); mark.replaceChildren(...['天下', '統一'].map(t => el('span', '', { textContent: t })), el('em', '', { textContent: full(me) })); mark.className = 'on stamp'; drum(.1, 1.3, .8); setTimeout(flash, 110); play('volley', { v: .35, t: .12 }); await sl(900); bgm.play('title'); play('victory', { v: 1 }); await sl(900); await tap(); mark.className = ''; await close(); mark.replaceChildren(Object.assign(new Image(), { src: 'img/logo.png', alt: '天下之卷' }), el('i', 'duo_ a'), el('i', 'duo_ b'));
  }
  // ---------- 玩家滅亡：落城之夜 → 大名的光熄滅 → 清晨倒下的軍旗 → 戰績 ----------
  async function banner(c) {                                              // 殘破的軍旗：布染成自家顏色、印家紋，隨風擺；旗桿折斷後往後倒
    const [cloth, pole, crest] = await Promise.all(['defeat_cloth.webp', 'defeat_pole.webp', 'crests.png'].map(f => pic('img/' + f))), W = 640, H = 960, mk = () => Object.assign(document.createElement('canvas'), { width: W, height: H }), dye = mk(), d = dye.getContext('2d'), stamp = Object.assign(document.createElement('canvas'), { width: 260, height: 260 }), t = stamp.getContext('2d'), draw = (g, i, ...a) => { if (i.naturalWidth) g.drawImage(i, ...a); };          // 有圖沒載到就少畫那一樣，畫面照常往下走
    t.imageSmoothingQuality = 'high'; draw(t, crest, c * 128, 0, 128, 128, 0, 0, 260, 260); t.globalCompositeOperation = 'source-in'; t.fillStyle = [0, 2, 9].includes(c) ? '#241a22' : '#f3ead8'; t.fillRect(0, 0, 260, 260);
    d.fillStyle = `rgb(${D.color[c].map(v => v * .86 + 12 | 0)})`; d.fillRect(0, 0, W, H); d.globalAlpha = .9; d.drawImage(stamp, 215, 285, 260, 260); d.globalAlpha = 1; d.globalCompositeOperation = 'multiply'; draw(d, cloth, 0, 0, W, H); d.globalCompositeOperation = 'destination-in'; draw(d, cloth, 0, 0, W, H);
    const v = el('div', 'nobori'), top = mk(), g = top.getContext('2d'); top.className = 'top'; v.append(el('i', 'shade'), top, Object.assign(new Image(), { src: 'img/defeat_mound.webp', alt: '', className: 'mound' }), el('i', 'dust')); let calmed = 0;
    (function f() { const n = clock() / 1000, a = v.classList.contains('down') ? (calmed = Math.min(1, calmed + .012), 1 - calmed) : 1; g.clearRect(0, 0, W, H); for (let y = 128; y < 780; y += 6) { const k = Math.max(0, (y - 145) / 640), x = calm ? 0 : a * (k * 13 * Math.sin(n * 2.1 - k * 4.2) + k * k * 9 * Math.sin(n * 3.7 - k * 7)); g.drawImage(dye, 0, y, W, 6.5, x + 4 * k, y, W, 6.5); } draw(g, pole, 0, 0, W, H); if (v.isConnected || !v.seen) { v.seen ||= v.isConnected; if (!calm && calmed < 1) requestAnimationFrame(f); } })();
    return v;
  }
  async function fall({ me, place, by, year, season, wars, kills }) {
    if (on) return; const tall = innerHeight > innerWidth, set = tall ? 'tall' : 'wide', flag = banner(me); open(true, set); relief?.prep(me); let fire, dawn; const S4 = ['春', '夏', '秋', '冬'];
    const morning = async () => { dawn = el('div', `shot dawn ${set}`); dawn.append(el('i', 'mist'), await flag); await Promise.race([pic(`img/defeat_dawn_${set}.webp`), sl(4000)]); fires.at(dawn, null, 1); };
    try {
      bgm.play('winter', 1.5); { const k = el('div', `shot siege ${set}`); await run(Promise.race([fires.at(k, set), sl(4000)])); shot(k, 1300); setTimeout(() => k.classList.add('quake'), 900 / sp); }
      fire = play('fire', { v: .75, loop: true, fade: 1.4 }); play('horn', { v: .5, t: .3 / sp }); drum(.9, 1.2, .55); await run(sl(900)); drum(.6, .8, .6); drum(1.5, 1, .5); drum(3.2, 1.2, .5); await cap(`${year} 年${S4[season]}，${place}落城。`); fire.stop(2); shot(null, 1100); await run(sl(1150)); fires.off();
      await ready(me); const h = css(el('div', 'shot hero l dying'), { '--c': `rgb(${D.color[me].map(v => v * .42 | 0)})` }), p = el('p'); p.append(el('small', '', { textContent: place }), el('strong', '', { textContent: full(me) })); h.append(pic_(me, -1, 0), p); shot(h, 900); drum(.2, .8, .6); await run(sl(1200)); h.classList.add('out'); drum(0, .6, .5); await cap(`敗於${D.clans[by]}，${D.clans[me]}家的燈火就此熄滅。`); shot(null, 1000); await run(sl(1050));
      await morning(); shot(dawn, 1700); await run(sl(2200)); dawn.classList.add('down'); play('clash3', { v: .5, rate: .6 }); await run(sl(1050)); drum(0, 1.3, .5); await run(sl(1100));
    } catch (e) { if (e !== 'skip') throw e; fire?.stop(.3); cap_.className = ''; if (!dawn?.isConnected) { if (!dawn) await morning(); dawn.classList.add('now'); shot(dawn, 700); } dawn.classList.add('down'); }
    // 戰績停在畫面上，由玩家自己決定何時離開
    skip.hidden = pace.hidden = true; speed(1); box.classList.remove('watch'); dawn.classList.add('rest'); const n = (year - 1560) * 4 + season + 1, rows = [['守業歲月', `${n >> 2 ? (n >> 2) + ' 年' : ''}${n & 3 ? ` ${n & 3} 季` : ''}`], ['親歷合戰', `${wars} 場`], ['滅亡大名', `${kills} 家`]];
    const done = new Promise(r => { const b = el('button', 'big', { textContent: '重選大名', onclick: r }); tally.replaceChildren(el('h2', '', { textContent: '家名斷絕' }), ...rows.map(([a, b], i) => { const v = css(el('div'), { 'animation-delay': `${.7 + i * .28}s` }); v.append(el('span', '', { textContent: a }), el('strong', '', { textContent: b })); return v; }), b); tally.className = 'on ruin'; b.focus({ preventScroll: true }); });
    drum(0, 1.2, .5); for (let i = 0; i < 3; i++) drum(.7 + i * .28, .45, .9); await done; bgm.play(null, .5); fires.off(); await close(); tally.className = '';
  }
  return { get on() { return on; }, fires, speed, awake, relief, intro, finale, fall };
};
