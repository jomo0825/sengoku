// 開場故事（電影式分鏡）與統一結局。全部疊在遊戲上面，和地圖畫布無關
window.makeStory = K => {
  const { D, play, bgm, calm } = K, $ = s => document.querySelector(s), box = $('#story'), film = $('#film'), cap_ = $('#cap'), bgs = [...box.querySelectorAll('.bg')], man = $('#sLord'), talk = $('#talk'), who = $('#talk b'), words = $('#talk p'), ask = $('#ask'), tally = $('#tally'), mark = $('#mark'), skip = $('#skip');
  // 開場的時鐘：1／2／4 倍速都走這裡，字幕、鏡頭、打光、火焰一起加快（正式版沒有倍速按鈕）
  const pace = $('#pace') ?? document.createElement('button'), waits = new Set; let sp = 1, base = performance.now(), past = 0; const clock = () => past + (performance.now() - base) * sp;
  const sl = ms => new Promise(r => { const w = { end: clock() + ms, go() { clearTimeout(w.id); w.id = setTimeout(() => { waits.delete(w); r(); }, Math.max(0, w.end - clock()) / sp); } }; waits.add(w); w.go(); }), after = (f, ms) => sl(ms).then(f), drum = (t, ...a) => K.drum(t / sp, ...a);
  const speed = v => { past = clock(); base = performance.now(); sp = v; waits.forEach(w => w.go()); pace.textContent = v + ' 倍速'; pace.setAttribute('aria-label', `播放速度 ${v} 倍，按一下切換`); }, sync = () => { if (!on) return; for (const a of box.getAnimations({ subtree: true })) if (a.playbackRate !== sp) a.playbackRate = sp; requestAnimationFrame(sync); };
  const relief = makeRelief(calm, clock), fires = makeFire(calm, clock), awake = makeAwake(); const byobu = makeByobu(calm, clock), stand = $('#sLive'), honor = $('#honor'); let actor = null, on = false, tapped = null, quit = null, flip = 0;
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
    cap_.className = cls; { let i = 0; const ch = t => t.match(/.[，。？！]*/gu).map(v => css(el('span', '', { textContent: v }), { '--i': i++ })); cap_.replaceChildren(...(cls ? ch(text) : text.match(/[^，。？！]+[，。？！]*/gu).map(t => { const b = el('b'); b.append(...ch(t)); return b; }))); }          // 一句一塊：窄螢幕只在標點後面換行
    cap_.setAttribute('aria-label', text); void cap_.offsetWidth; cap_.classList.add('on'); await run(Promise.race([sl(1500 + text.length * 150 + hold), tap()])); tapped = null; cap_.classList.add('out'); await run(sl(480)); cap_.className = '';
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
  const lord = (c, cls = '') => { man.className = ''; stand.className = ''; if (c < 0) return; if (actor?.c === c) { box.style.setProperty('--c', rgb(c)); void stand.offsetWidth; stand.className = 'on ' + cls; return; } man.src = `img/lord${c}.webp`; man.alt = full(c); box.style.setProperty('--c', rgb(c)); void man.offsetWidth; man.className = 'on ' + cls; };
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
      const duo = async (a, b, epi, place, when, lines, foe = true, next = [], hold = 900) => {
        const side = (c, k, t) => { const h = css(el('div', 'half ' + k), { '--c': rgb(c) }), p = el('p', 'who_ ' + k); p.append(el('small', '', { textContent: t }), el('strong', '', { textContent: full(c) })); h.append(pic_(c, k === 'a' ? -1 : 1, k === 'a' ? 60 : 260)); return [h, p]; }; await ready(a, b);
        const v = el('div', 'shot versus ' + (foe ? 'foe' : 'ally')), n = el('p', 'place'); n.append(el('small', '', { textContent: when }), el('strong', '', { textContent: place })); const [ha, na] = side(a, 'a', epi[0]), [hb, nb] = side(b, 'b', epi[1]); v.append(ha, hb, el('i', 'blade'), n, na, nb);          // 人名疊在最上層，不跟著斜切的畫面一起被裁掉
       
        shot(v, 900); after(() => next.forEach(c => relief?.prep(c)), 3800); const okehazama = place === '桶狹間'; if (okehazama) play('duel_in', { v: .95, t: .02 }); else if (foe) { drum(.5, 1, .8); drum(1.1, .9, .8); } else play('shamisen', { v: .95, t: .35 / sp }); await run(sl(2100)); v.classList.add('cut'); relief?.hit(foe ? 1 : .45); if (okehazama) { flash(); play('duel_hit', { v: 1 }); } else if (foe) { flash(); play('clash1', { v: .9 }); play('charge', { v: .45 }); drum(0, 1.2, .7); } else drum(0, .7, 1.2); await run(sl(1300)); for (const t of lines) await cap(t, hold);
      };
      await duo(1, 2, ['甲斐之虎', '越後之龍'], '川中島', '宿敵', ['川中島已三度對陣，兩雄勝負未分。'], true, [5, 8], 750);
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

  // ---------- 統一天下：征途回放 → 上洛 → 御所 → 抉擇 → 史實的遺憾 → 金屏風 ----------
  const arm = () => { quit = {}; quit.p = new Promise((_, no) => quit.no = () => no('skip')); quit.p.catch(() => {}); tapped = null; }, part = async (f, tidy) => { arm(); skip.hidden = false; try { await f(); return true; } catch (e) { if (e !== 'skip') throw e; return false; } finally { skip.hidden = true; cap_.className = ''; tidy?.(); arm(); } };          // 一段可以跳過的戲：按「跳過」就直接到下一段
  const call = async c => { if (actor?.c === c) return actor; drop(); const a = await Promise.race([K.lend?.(c), sl(9000)]).catch(() => null); if (!a) return null; if (!on) { a.give(); return null; } const g = stand.getContext('2d'); a.echo(d => { if (!stand.className) return; if (stand.width !== d.width || stand.height !== d.height) { stand.width = d.width; stand.height = d.height; } g.globalCompositeOperation = 'copy'; g.drawImage(d, 0, 0); }); return actor = Object.assign(a, { c }); }, drop = () => { const a = actor; actor = null; stand.className = ''; a?.give(); };
  const SEASONS = ['春', '夏', '秋', '冬'], when = t => `${1560 + (t >> 2)} 年${SEASONS[t & 3]}`;
  // 一張全國地圖：每一國染成現在主人的顏色，和遊戲裡的地圖同一種染法
  const atlas = async s => {
    const mk = () => Object.assign(document.createElement('canvas'), { width: 1536, height: 864 }), cv = mk(), g = cv.getContext('2d'), base = mk(), b = base.getContext('2d'); for (const f of ['sea', 'land_spring']) { const i = await pic(`img/${f}.webp`); if (i.naturalWidth) b.drawImage(i, 0, 0, 1536, 864); } cv.className = 'dye'; g.drawImage(base, 0, 0); s.paper.append(cv);
    const tile = (p, c) => { const [m, x, y] = K.tiles[p], t = Object.assign(document.createElement('canvas'), { width: m.width, height: m.height }), h = t.getContext('2d'); h.drawImage(m, 0, 0); h.globalCompositeOperation = 'source-in'; h.drawImage(base, -x, -y); h.globalAlpha = .62; h.globalCompositeOperation = 'multiply'; h.fillStyle = `rgb(${D.color[c].map(v => v + (255 - v) * .12 | 0)})`; h.fillRect(0, 0, t.width, t.height); h.globalAlpha = 1; h.globalCompositeOperation = 'destination-in'; h.drawImage(m, 0, 0); return [t, x, y]; };
    const flags = D.names.map((_, p) => { const f = css(el('i', 'crest_'), at(p)); s.paper.append(f); return f; }), flag = (p, c) => css(flags[p], { '--c': rgb(c), '--k': c, '--ink': [0, 2, 9].includes(c) ? '#1c1424' : '#fff' }), tall = innerWidth / innerHeight < .8, look = p => { if (!tall) return; const r = s.paper.parentNode; if (p === null) { r.style.width = ''; r.style.translate = ''; return; } const w = 1.9; r.style.width = `${w * 100}vw`; r.style.translate = `${Math.max(-(w - 1) / 2, Math.min((w - 1) / 2, (.5 - D.x[p] / 1536) * w)) * 100}vw 0`; };
    return { look, paint(p, c, ms = 0) { const [t, x, y] = tile(p, c); flag(p, c); return new Promise(done => { const t0 = clock(), R = Math.hypot(t.width, t.height); (function f() { const k = ms && !calm ? Math.min(1, (clock() - t0) / ms) : 1; g.save(); if (k < 1) { g.beginPath(); g.arc(D.x[p], D.y[p], 12 + R * (1 - (1 - k) ** 2), 0, 7); g.clip(); } g.drawImage(t, x, y); g.restore(); if (k < 1 && cv.isConnected) requestAnimationFrame(f); else done(); })(); }); },
      burst(p, c, big) { const b = css(el('i', 'burst' + (big ? ' big' : '')), { ...at(p), '--c': rgb(c) }); s.paper.append(b); after(() => b.remove(), 1400); } };
  };
  async function campaign({ me, from, year, season = 0, log }) {          // 征途回放：照玩家這一局真正的順序，一國一國打下來
    const s = scroll(); s.classList.add('won', 'war'); const map = await atlas(s), n = D.clans[me], ev = log?.ev ?? [], base = log?.base ?? D.own.map((v, p) => p === from ? v : me), year_ = el('p', 'years'), note = el('p', 'feat'); s.append(year_, note);
    map.look(from); base.forEach((c, p) => map.paint(p, c)); year_.textContent = when(log?.from ?? 0); shot(s, 900); play('victory', { v: .8 }); await run(sl(2500)); await cap(ev.length ? '一卷地圖，記下了每一步。' : `${n}之名，傳遍十六國。`, 300);
    const own = [...base], alive = new Set(own), mine = ev.filter(e => e[2] === me).length, slot = Math.min(1100, Math.max(130, 15000 / (mine * 2.2 + ev.length - mine + 1))); let prev = log?.from ?? 0;
    for (const [i, [t, p, c]] of ev.entries()) {
      const old = own[p], hero = c === me, end = i === ev.length - 1; own[p] = c; if (t !== prev) { year_.textContent = when(t); prev = t; }
      map.paint(p, c, hero ? 620 : 380); const dead = alive.has(old) && !own.includes(old); if (dead) alive.delete(old);
      if (hero || dead) { note.className = 'feat'; void note.offsetWidth; note.textContent = dead ? `${hero ? `攻下${D.names[p]}，` : ''}${D.clans[old]}滅亡` : `攻下${D.names[p]}`; note.className = 'feat on' + (dead ? ' fell' : ''); }
      if (hero || dead) map.look(p); if (hero) { map.burst(p, c, dead || end); drum(0, dead || end ? 1.2 : .7, dead ? .7 : 1 + (i % 4) * .04); if (dead) play('clash' + i % 8, { v: .35 }); } else if (dead) drum(0, .5, .8);
      await run(sl(slot * (end ? 1.6 : hero ? dead ? 2.6 : 1.9 : .9)));
    }
    for (let p = 0; p < 16; p++) if (own[p] !== me) map.paint(p, me, 900);
    map.look(null); await run(sl(500)); year_.textContent = `${year} 年${SEASONS[season]}`; note.className = 'feat'; s.classList.add('glow'); for (let p = 0; p < 16; p++) after(() => map.burst(p, me), Math.hypot(D.x[p] - D.x[from], D.y[p] - D.y[from]) * 1.1); play('army', { v: .6, t: .1 }); drum(0, 1.3, .7); drum(.45, 1, .8); await run(sl(900)); await cap(`最後一面敵旗倒下，十六國盡歸${n}。`, 500);
    // 上洛：一筆朱線走到京都
    const to = 13, a = from === to ? 11 : from, [x1, y1, x2, y2] = [D.x[a], D.y[a], D.x[to], D.y[to]], mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 60; s.paper.insertAdjacentHTML('beforeend', `<svg class="way" viewBox="0 0 1536 864"><path pathLength="1" d="M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}"/><circle cx="${x2}" cy="${y2}" r="26"/></svg><i class="flag" style="--c:${rgb(me)};--k:${me};--ink:${[0, 2, 9].includes(me) ? '#1c1424' : '#fff'}"></i>`);
    const fl = s.paper.querySelector('.flag'), feet = play('march', { v: .7, loop: true }), T = 4600, t0 = clock(); (function go() { const t = calm ? 1 : Math.min(1, (clock() - t0) / T), q = t * t * (3 - 2 * t), b = (p, m, z) => (1 - q) ** 2 * p + 2 * q * (1 - q) * m + q * q * z; css(fl, { left: `${b(x1, mx, x2) / 15.36}%`, top: `${b(y1, my, y2) / 8.64}%` }); s.querySelector('path').style.strokeDashoffset = 1 - q; if (t < 1 && s.isConnected) requestAnimationFrame(go); else s.classList.add('there'); })();
    try { await cap(`${n}大軍，堂堂上洛。`, 2600); } finally { feet.stop(.6); }
  }

  // ---------- 金屏風 ----------
  const stand_ = cv => Object.assign(new Image(), { src: cv.toDataURL() });          // 開不了 3D 屏風時：平面的畫前面放一張定格
  const FAR = () => { const t = innerWidth / innerHeight; return t < .8 ? { eye: [.16, 1.25, 8.9], at: [.16, .50, 0], manX: -.62, manH: 1.42 } : { eye: [.86, 1.16, t < 1.5 ? 6.2 : 5.05], at: [.86, .76, 0], manX: -.98, manH: 1.30 }; };
  const spotAt = ([u, v, h]) => { const t = innerWidth / innerHeight, d = h / .64 * (t < .8 ? 1.45 : 1), z = Math.min(t < .8 ? 3.4 : 2.9, Math.max(1.15, d)), half = z * .32, y = Math.min(byobu.H - half * .82, Math.max(half * .72, (1 - v) * byobu.H)); return { x: (u - .5) * 2 * byobu.HALF, y, z }; };
  async function hall({ me, pick, year, wars, kills, season = 0, replay = false }) {
    const E = ENDING.lords[me], host = el('div', 'shot hall'), B = byobu, src = `img/end/${me}_${pick}.webp`, far = FAR(), tall = innerWidth / innerHeight < .8, side_ = tall ? ENDING.seat[`${me}_${pick}`]?.[2] : null, S = ENDING.spot?.[`${me}_${pick}`] ?? [[.8, .5, 1.1], [.5, .5, 1.1], [.2, .5, 1.1]]; tally.className = honor.className = ''; lord(-1); hush(); if (side_ != null) far.eye[0] = far.at[0] = side_;
    const got = call(me), ok = await Promise.race([B.art(src).then(() => B.on(host)), sl(20000)]).catch(e => (console.warn('屏風', e), false)); if (!ok) { host.classList.add('flat'); host.style.setProperty('--art', `url(${new URL(src, document.baseURI)})`); }
    got.then(async a => { if (!host.isConnected && !on) return; const v = a?.cv ?? await pic(`img/end/lord${me}.webp`); if (ok) B.body(v); else host.append(a?.cv ? stand_(a.cv) : v); }); B.set({ dark: 0, body: 0, house: .1, show: 0, man: 0, amt: 0, warm: 0, sweep: 2.4, ev: 1, seed: me * 3.7 + pick, haze: 1, sort: B.SORT[E.bit[pick]], hue: ENDING.hue[me % 2], tint: E.tint, manX: ENDING.seat[`${me}_${pick}`]?.[tall ? 1 : 0] ?? far.manX, manH: far.manH, eye: [0, .98, tall ? 7.4 : 5.2], at: [0, .84, 0], fov: .62 });
    shot(host, 500); let hum;
    await part(async () => {
      // 先是一座空白的金屏風：燭火點起來，金箔一張一張醒過來
      bgm.cue(...(pick ? ['title', 37] : ['autumn', 4]), 1.4); play('fire', { v: .0 }); B.to('dark', 1, 1600); B.to('body', 1, 2600); B.to('house', .5, 3800); after(() => B.to('body', .66, 2600), 3600); B.to('eye', [0, .95, tall ? 5.6 : 3.9], 9000, B.out); await run(sl(1700)); await cap(ENDING.turn, 400);
      // 畫從金箔底下浮出來，鏡頭貼上去，一扇一扇地看
      B.to('show', 1, 5200, t => t); play('turn_' + ['autumn', 'spring'][pick], { v: .55 }); await run(sl(900)); const L = E[pick ? 'yes' : 'no'];
      for (const [i, t] of L.entries()) { const p = spotAt(S[i]), dir = i & 1 ? -1 : 1, go = i ? 2000 : 2600; B.to('eye', [p.x + .10 * dir, p.y, p.z + .10], go, B.inOut); B.to('at', [p.x + .05 * dir, p.y - .01, 0], go, B.inOut); if (i === 1) B.to('amt', .55, 4000); after(() => { B.to('eye', [p.x - .16 * dir, p.y, p.z - .10], 7600, x => x); B.to('at', [p.x - .10 * dir, p.y - .01, 0], 7600, x => x); }, go); await run(sl(go * .5)); await cap(t, 200); }
      // 等樂句走到重音，再一口氣拉開
      const hit = pick ? 69 : 39, k = pick ? 'title' : 'autumn', w = hit - bgm.at(k); if (bgm.at(k) > 0 && w > 0 && w < 3) await run(sl(w * 1000));
    });
    // 大名坐在自己的天下前面
    const a = actor ?? await Promise.race([got, sl(2500)]); B.set({ dark: 1 }); B.to('house', .72, 2600); B.to('show', 1, 500); B.to('amt', 1, 2600); B.to('body', 1, 2400); if (tall) { const z = 1.98 / (.3205 * innerWidth / innerHeight); B.to('eye', [0, 1.3, z], 2400, B.inOut); B.to('at', [0, .7, 0], 2400, B.inOut); after(() => { if (!host.isConnected) return; B.to('eye', far.eye, 2600, B.inOut); B.to('at', far.at, 2600, B.inOut); }, calm ? 0 : 3600); } else { B.to('eye', far.eye, 3600, B.inOut); B.to('at', far.at, 3600, B.inOut); } drum(0, 1.3, .6); drum(.5, .9, .8); play('victory', { v: .75, t: .3 }); await sl(calm ? 0 : tall ? 3300 : 1300); B.to('man', 1, 1100); B.to('warm', .85, 1800); B.to('sweep', -2.6, 3800, x => x); await sl(calm ? 0 : 2300); if (E.act[pick]) a?.play(E.act[pick]);
    const i = me * 2 + pick, N = year - 1559, rank = LINES.lords[me][0]; honor.replaceChildren(css(el('i', 'art', { ariaLabel: E.name[pick] }), { '--i': i }), el('p', '', { textContent: full(me) }), css(el('i', 'seal_'), { '--k': me })); honor.className = 'on'; drum(.1, 1.3, .7); play('volley', { v: .22, t: .12 }); await sl(calm ? 0 : 1500);
    const rows = [['平定天下', `${N} 年・${ENDING.grade(N)}`], ['親歷合戰', `${wars} 場`], ['滅亡大名', `${kills} 家`], ['朝廷官位', pick ? rank : '辭而不受']], list = el('div', 'deeds'); rows.forEach(([t, v], k) => { const d = css(el('div'), { 'animation-delay': `${k * .22}s` }); d.append(el('span', '', { textContent: t }), el('strong', '', { textContent: v })); list.append(d); if (!calm) drum(k * .22, .35, 1.1); });
    if (!replay) ENDING.keep(me, pick, { year, wars, kills, season }), ENDING.hold(null); const pair = ENDING.has(me, 0) + ENDING.has(me, 1), other = pair < 2 ? `另一隻「${E.name[1 - pick]}」仍是空白的金箔` : `一雙湊齊，${D.clans[me]}的故事完整了`, p = el('p', 'pair'); p.append(el('b', '', { textContent: `${D.clans[me]}屏風　${pick ? '右隻' : '左隻'}` }), el('span', '', { textContent: other }));
    const btn = (t, c) => el('button', c, { textContent: t }), ok_ = btn(replay ? '闔上屏風' : '收入屏風之間', 'big'), card = btn('存成紀念圖', 'chip'), foot = el('div', 'foot'); foot.append(ok_, ...(ok ? [card] : [])); if (replay) { const t = btn('此畫來由', 'tale_'); t.onclick = () => origin(me, pick, t); p.append(t); } tally.replaceChildren(list, p, foot); tally.className = 'on hall_'; honor.className = 'on up'; card.onclick = () => poster({ me, pick, rows, far, B, card });
    await new Promise(r => ok_.onclick = r); tally.className = ''; honor.className = ''; B.to('dark', 0, 900); await sl(calm ? 0 : 950); B.off(); drop();
  }
  for (const t of ['gesturestart', 'gesturechange']) addEventListener(t, e => e.preventDefault(), { passive: false });          // iPhone：不讓兩指把整頁放大
  // 此畫來由：想看的人自己點
  function origin(me, pick, back) {
    const [name, from, text] = ENDING.tale[`${me}_${pick}`], v = el('div', 'origin'), d = el('div', 'srcnote'), x = el('button', 'chip', { textContent: '關閉' }), shut = e => { e?.stopPropagation(); v.remove(); removeEventListener('keydown', key, true); back.focus({ preventScroll: true }); }, key = e => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); shut(); } };
    Object.assign(d, { role: 'dialog', ariaModal: 'true', ariaLabel: '此畫來由' }); d.append(el('h3', '', { textContent: name }), el('small', '', { textContent: from }), el('p', '', { textContent: text }), el('small', '', { textContent: '遊戲新繪的屏風，由 AI 作畫、再經修整題字，不是古畫。' }), x); v.append(d); d.onclick = e => e.stopPropagation(); v.onclick = x.onclick = shut; addEventListener('keydown', key, true); box.append(v); x.focus({ preventScroll: true });
  }
  // 紀念圖：當場重畫一張 1080×1350，不是截螢幕
  async function poster({ me, pick, rows, far, B, card }) {
    const W = 1080, H = 1350, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d'), E = ENDING.lords[me], word = card.textContent; card.disabled = true; card.textContent = '繪製中…';
    try {
      const [art, mon] = await Promise.all([pic('img/end/honor.webp'), pic('img/crests.png'), document.fonts?.load('900 40px "Noto Serif TC"', full(me)).catch(() => 0)]); B.snap(W, H, { eye: [0, 1.12, 7.3], at: [0, .62, 0], manX: (ENDING.seat[`${me}_${pick}`]?.[1] ?? -.86), manH: 1.36, warm: .8, man: 1, dark: 1 }, v => g.drawImage(v, 0, 0, W, H));
      const q = g.createLinearGradient(0, H * .70, 0, H); q.addColorStop(0, '#0a060400'); q.addColorStop(.5, '#0a0604d0'); q.addColorStop(1, '#0a0604'); g.fillStyle = q; g.fillRect(0, H * .7, W, H * .3);
      const t = Object.assign(document.createElement('canvas'), { width: 230, height: 800 }), h = t.getContext('2d'); h.drawImage(art, (me * 2 + pick) * 230, 0, 230, 800, 0, 0, 230, 800); h.globalCompositeOperation = 'source-in'; const w = h.createLinearGradient(0, 0, 230, 800); [['#fff3c8', 0], ['#f0c050', .45], ['#b9781e', 1]].forEach(([k, o]) => w.addColorStop(o, k)); h.fillStyle = w; h.fillRect(0, 0, 230, 800); g.shadowColor = '#000'; g.shadowBlur = 22;
      for (let k = 0; k < 4; k++) g.drawImage(t, 0, k * 200, 230, 200, W / 2 - 360 + k * 180, 44, 180, 157); g.textAlign = 'center'; g.fillStyle = '#fff6e0'; g.font = '900 58px "Noto Serif TC",serif'; g.fillText(full(me), W / 2, H - 196); g.font = '700 31px "Noto Serif TC",serif'; g.fillStyle = '#ecd9a8'; g.fillText(rows.slice(0, 3).map(r => r.join(' ')).join('　'), W / 2, H - 132); g.font = '700 25px "Noto Serif TC",serif'; g.fillStyle = '#b79c66'; g.fillText('天下之卷　jomo0825.github.io/sengoku', W / 2, H - 66); g.shadowBlur = 0;
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .93)), name = `tenka_${me}_${pick}.jpg`, file = new File([blob], name, { type: 'image/jpeg' }); poster.last = c; if (parent !== window) { const u = URL.createObjectURL(blob), v = el('div', 'poster'), x = el('button', 'chip', { textContent: '關閉' }); v.append(el('img', '', { src: u, alt: full(me) + '紀念圖' }), el('p', '', { textContent: '長按圖片（電腦按右鍵）就能儲存' }), x); await new Promise(r => { x.onclick = e => { e.stopPropagation(); v.remove(); URL.revokeObjectURL(u); r(); }; box.append(v); x.focus({ preventScroll: true }); }); card.textContent = word; } else if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => {}); else { const a = el('a', '', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); } if (parent === window) card.textContent = '已存好';
    } catch (e) { console.warn('紀念圖', e); card.textContent = '這裡存不了'; } setTimeout(() => { card.disabled = false; card.textContent = word; }, 1800);
  }

  async function finale(won) {
    if (on) return; const { me, from = home(me), year } = won; open(false); byobu.off(); const n = D.clans[me], [rank, speak, yes, no] = LINES.lords[me], E = ENDING.lords[me]; bgm.play('spring');
    await part(() => campaign({ ...won, from })); hush(); shot(null, 900); for (const k of [0, 1]) pic(`img/end/${me}_${k}.webp`); const got = call(me);
    // 御所
    await part(async () => { bgm.play('winter', 1.5); scene('bg_court', 'slow lamps'); await run(sl(1700)); await say('公卿', `聖上在此。${full(me)}，近前聽旨。`); hush(); await run(Promise.race([got, sl(3000)])); scene('bg_court', 'dim still lamps'); lord(me, 'side'); await run(sl(900)); await say(full(me), speak); hush(); });
    lord(-1); bgm.play(null, 1.5); scene('bg_court', 'throne lamps'); await sl(2400); await say('天皇', '亂世得平，皆卿之功。卿欲何求？', 1);
    const pick = await new Promise(r => { ask.replaceChildren(...[[`受封${rank}`, 1], ['辭而不受', 0]].map(([t, v]) => { const b = el('button', 'big', { textContent: t, onclick: () => r(v) }); if (ENDING.has(me, v)) b.append(el('small', '', { textContent: '已收藏' })); return b; })); ask.className = 'on'; }); ask.className = ''; hush();
    await part(async () => {
      scene('bg_court', 'dim still lamps'); lord(me, 'side'); drum(0, 1, .7); await run(sl(700)); await say(full(me), pick ? yes : no); hush(); lord(-1); scene(null); await run(sl(900));
      // 史實的遺憾：一座燒盡的城，一句話
      bgm.play(null, .8); const [bg, wet] = ENDING.past[me].split(' '), k = el('div', 'shot fate' + (wet ? ' ' + wet : '')); k.style.setProperty('--bg', `url(${new URL(`img/${bg}.webp`, document.baseURI)})`); if (wet === 'snow') for (let q = 0; q < 110; q++) { const r = Math.random, z = r() ** 2; k.append(css(el('i', ''), { left: `${r() * 110 - 5}%`, width: `${3 + z * 9}px`, height: `${3 + z * 9}px`, opacity: .35 + .5 * r(), '--w': `${r() * 120 - 90}px`, '--y': r() * 100, 'animation-duration': `${9 - z * 5 + r() * 2}s`, 'animation-delay': `${-r() * 11}s` })); } await pic(`img/${bg}.webp`); shot(k, 1600); hum = play('fire', { v: .28, loop: true, fade: 2 }); await run(sl(1500)); await cap(E.fate, 1300); hum.stop(1.6); shot(null, 1300); await run(sl(1300));
    }, () => hum?.stop(.4)); lord(-1); hush(); scene(null);
    await hall({ ...won, pick }); bgm.play(null, .8); await close(); tally.className = honor.className = '';
  }
  let hum = null;

  // ---------- 屏風之間：十一雙屏風，走過的結局隨時可以再看 ----------
  const mock = me => { const base = [...D.own], own = [...base], ev = [], from = home(me); let t = 1; const q = D.names.map((_, p) => p).filter(p => own[p] !== me).sort((a, b) => Math.hypot(D.x[a] - D.x[from], D.y[a] - D.y[from]) - Math.hypot(D.x[b] - D.x[from], D.y[b] - D.y[from])); ev.push([1, q[9], own[q[12]]]); for (const p of q) { t += 1 + (p % 3); ev.push([t, p, me]); } return { me, from, year: 1560 + (t >> 2), season: t & 3, wars: 14, kills: 10, log: { from: 0, base, ev } }; };          // 試看用的假戰績
  let whole = false;
  async function room(peek = false) {
    if (on) return; open(false); box.classList.remove('film'); const keep = ENDING.all(), v = el('div', 'room'), h = el('header', ''), g = el('div', 'grid'), out = el('button', 'chip', { textContent: '返回' }), all = el('button', 'chip'); all.hidden = !peek && !$('#peek'); const word = () => all.textContent = !peek ? '試看全部' : whole ? '從征途開始看' : '只看屏風'; word(); let see; all.onclick = () => { if (!peek) return see(); whole = !whole; word(); }; h.append(el('h2', '', { textContent: '屏風之間' }), el('p', '', { textContent: ENDING.count() || peek ? `已收藏 ${ENDING.count()}／22 隻。同一位大名，受封與辭退各得一隻，合起來才是一雙。` : '以一位大名平定天下，就能得到一隻屏風。最後的抉擇不同，得到的也不同，湊齊兩隻才是一雙。' }), out, all); if (peek) v.classList.add('peek'); v.append(h, g);
    const pickd = new Promise(r => { out.onclick = () => r(null); see = () => r('peek'); D.clans.forEach((_, c) => { const f = el('figure', ENDING.has(c, 0) && ENDING.has(c, 1) ? 'full' : ''); for (const k of [1, 0]) { const o = keep[`${c}_${k}`] ?? (peek ? mock(c) : null), b = css(el('button', 'leaf' + (o ? ' got' : ''), { disabled: !o, ariaLabel: o ? `${full(c)}：${ENDING.lords[c].name[k]}` : `${full(c)}：尚未收藏` }), { '--n': c * 2 + k, '--k': c }); b.append(el('span', '', { textContent: o ? ENDING.lords[c].name[k] : '' })); if (o) b.onclick = () => r({ ...o, me: c, pick: k }); f.append(b); } f.append(el('figcaption', '', { textContent: full(c) })); g.append(f); }); }); box.append(v); out.focus({ preventScroll: true });
    const w = await pickd; if (!w) { v.remove(); await close(); return; } if (w === 'peek') { v.remove(); await close(); return room(true); } v.remove(); box.classList.add('film'); if (peek && whole) { on = false; await finale({ ...mock(w.me), replay: true }); } else { await hall({ ...w, replay: true }); await close(); } bgm.play('title', 1); await new Promise(r => setTimeout(r, 80)); return room(peek);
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
  return { hall, room, byobu, async hallTest(o) { open(false); await hall(o); await close(); }, get on() { return on; }, fires, speed, awake, relief, intro, finale, fall };
};
