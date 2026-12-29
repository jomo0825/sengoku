// 結盟的規則：遊戲和整局模擬共用同一份。g = { own(), loy(), near(p), turn(), me() }；turn 是「年 × 4 ＋ 季」
const makePact = g => {
  const LIMIT = 5, MAX = 2, COST = 50, OPEN = [[5, 8], [1, 3, 1564 * 4], [1, 4, 1564 * 4], [3, 4, 1564 * 4]];          // 1560 年的史實：淺井朝倉、甲相駿三國同盟（1564 年期滿）
  const blank = () => ({ pacts: [], fought: {}, calm: {}, shame: {} }), key = (a, b) => a < b ? `${a}-${b}` : `${b}-${a}`, count = c => g.own().filter(v => v === c).length; let s = blank();
  const find = (a, b) => s.pacts.find(v => v.a === a && v.b === b || v.a === b && v.b === a), allied = (a, b) => a !== b && !!find(a, b), of = c => s.pacts.filter(v => v.a === c || v.b === c).map(v => v.a === c ? v.b : v.a);
  const touch = (a, b) => g.own().some((c, p) => c === a && g.near(p).some(q => g.own()[q] === b));
  const drop = (a, b) => { s.pacts = s.pacts.filter(v => v !== find(a, b)); s.calm[key(a, b)] = g.turn() + 1; };
  const api = {
    LIMIT, COST, allied, of, touch, get state() { return s; }, set state(v) { s = v ?? blank(); }, fresh: () => ({ ...blank(), pacts: OPEN.map(([a, b, end]) => ({ a, b, old: 1, ...(end && { end }) })) }), opening: c => OPEN.filter(v => v[0] === c || v[1] === c).map(v => v[0] === c ? v[1] : v[0]),
    peace: (a, b) => allied(a, b) || g.turn() < (s.calm[key(a, b)] ?? 0),          // 盟友不能互打；解除之後到下一季才能開戰
    foe(a, b) { let r = -1, m = 2; for (let c = 0; c < 11; c++) { const n = count(c); if (c !== a && c !== b && n > m && touch(c, a) && touch(c, b) && !allied(c, a) && !allied(c, b)) { m = n; r = c; } } return r; },          // 共同的敵人：三國以上、和兩家都接壤的最大勢力
    block(a, b) { if (allied(a, b)) return '已經是盟友'; if (!touch(a, b)) return '沒有街道相連'; if (count(a) >= LIMIT || count(b) >= LIMIT) return '有一方已達五國'; if (of(a).length >= MAX) return '我方已有兩個盟友'; if (of(b).length >= MAX) return '對方已有兩個盟友'; if (g.turn() - (s.fought[key(a, b)] ?? -99) < 4) return '一年內交戰過'; if (g.turn() < (s.calm[key(a, b)] ?? 0)) return '才剛解除同盟'; return ''; },
    odds(a, b, p) { const r = [['基本', 30]]; if (api.foe(a, b) >= 0) r.push(['有共同的敵人', 30]); if (g.loy()[p] > 70) r.push(['民心高', 15]); if (count(b) === 1) r.push(['對方只剩一國', 15]); if (g.turn() < (s.shame[a] ?? 0)) r.push(['背棄過盟友', -40]); return { list: r, sum: Math.max(5, Math.min(90, r.reduce((t, v) => t + v[1], 0))) }; },
    sign(a, b) { s.pacts.push({ a, b }); }, fight(a, b) { s.fought[key(a, b)] = g.turn(); },
    cut(a, b) { drop(a, b); s.shame[a] = g.turn() + 8; g.own().forEach((c, p) => { if (c === a) g.loy()[p] = Math.max(0, g.loy()[p] - 10); }); },          // a 主動撤盟：民心下降，兩年內不容易再找到盟友
    sweep() { const out = []; for (const v of [...s.pacts]) { const n = [count(v.a), count(v.b)], why = !n[0] || !n[1] ? 'dead' : Math.max(...n) >= LIMIT ? 'limit' : v.end && g.turn() >= v.end ? 'end' : ''; if (why) { drop(v.a, v.b); out.push({ ...v, why }); } } return out; },
    // 聯合進攻：a 請盟友 b 一起打 c。謝禮是人數的一半，最少 10 金；拒絕之後同一季不能再問
    fee: n => Math.max(10, Math.ceil(n / 2)), will: (b, c) => count(c) >= 3 ? 70 : 35, refuse(a, b) { (s.no ??= {})[key(a, b)] = g.turn(); }, refused: (a, b) => s.no?.[key(a, b)] === g.turn(),
    season() {          // 電腦的外交：為了對付共同的敵人結盟，敵人沒了就可能散夥；歷史上的盟友不會主動背棄
      const out = [], me = g.me(); for (let a = 0; a < 11; a++) for (let b = a + 1; b < 11; b++) { if (!count(a) || !count(b)) continue; const v = find(a, b), foe = api.foe(a, b); if (v) { if (!v.old && foe < 0 && Math.random() < .06) { const by = a === me ? b : b === me ? a : Math.random() < .5 ? a : b, to = by === a ? b : a; api.cut(by, to); out.push({ kind: 'cut', a: by, b: to }); } } else if (foe >= 0 && Math.random() < .12 && !api.block(a, b)) { if (a === me || b === me) out.push({ kind: 'ask', a: a === me ? b : a, b: me, foe }); else { api.sign(a, b); out.push({ kind: 'sign', a, b, foe }); } } } return out;
    }
  }; return api;
};
