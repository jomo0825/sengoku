// 標題主視覺（天空、旗海與士兵、武士、貼著鏡頭的大旗，由後到前）的版面與進場。遊戲和「開場調整頁」共用這一份，調好的數字直接換掉 VISTA
// size：flags 是畫面寬的 %，其他是畫面高的 %；x：偏移（畫面寬 %，nl 從左緣、nr 從右緣、其他從中央算）；y：底邊離畫面底（畫面高 %）；rise：進場距離（畫面高 %，負的往下沉）
window.VISTA = {
  tall: {sky: {rise: -7}, flags: {size: 164, x: 0, y: 0, rise: 36}, rider: {size: 76, x: 0, y: -1, rise: 78}, nl: {size: 118, x: -68, y: -75, rise: 82}, nr: {size: 128, x: -46, y: -79, rise: 70}},
  wide: {sky: {rise: -7}, flags: {size: 106, x: 0, y: -38, rise: 40}, rider: {size: 98, x: 0, y: -7, rise: 74}, nl: {size: 187, x: -24, y: -130, rise: 76}, nr: {size: 213, x: -13, y: -148, rise: 132}},
  move: {time: 3.5, wait: 0.6, kick: 0.95, gap: 0.35, sway: 3.1, beat: 7, fog: 1},
};
window.vistaCSS = (v, m, vw = 'vw', vh = 'vh', at = '.vista') => {
  const go = (n, more = '') => `animation:vrise ${m.time}s cubic-bezier(.2,${m.kick},.2,1) calc(var(--lag,0s) + ${(m.wait + n * m.gap).toFixed(3)}s) both${more}`, H = (l, ar) => `height:${l.size}${vh};width:${(l.size * ar).toFixed(2)}${vh}`, mid = (w, u, x) => `left:calc(50% + ${x}${vw});margin-left:${(-w / 2).toFixed(2)}${u}`, r = l => `--far:${l.rise}${vh}`, { sky, rider, flags, nl, nr } = v, tilt = (s, b) => `,vsway ${b}s ease-in-out infinite alternate;--tilt:${s}deg`;
  return `${at} .sky{${r(sky)};inset:-9% -4%;${go(0, ',vsky 30s ease-in-out infinite alternate')}}${at} .fog{--far:14${vh};opacity:${m.fog};${go(0, ',vfog 16s ease-in-out infinite alternate')}}
${at} :is(.rider,.flags,.nl,.nr){inset:auto;will-change:translate}
${at} .rider{${r(rider)};${H(rider, 2 / 3)};${mid(rider.size * 2 / 3, vh, rider.x)};bottom:${rider.y}${vh};${go(2)}}
${at} .flags{${r(flags)};width:${flags.size}${vw};height:${(flags.size / 1.5).toFixed(2)}${vw};${mid(flags.size, vw, flags.x)};bottom:${flags.y}${vh};${go(1)}}
${at} .nl{${r(nl)};${H(nl, .625)};left:${nl.x}${vw};bottom:${nl.y}${vh};${go(3, tilt(m.sway, m.beat))}}
${at} .nr{${r(nr)};${H(nr, 366 / 1030)};right:${nr.x}${vw};bottom:${nr.y}${vh};${go(3, tilt(m.sway, m.beat * 1.2))}}`;
};
if (document.querySelector('#gate')) document.head.append(Object.assign(document.createElement('style'), { textContent: `@media(orientation:portrait){${vistaCSS(VISTA.tall, VISTA.move)}}@media(orientation:landscape){${vistaCSS(VISTA.wide, VISTA.move)}}` }));
