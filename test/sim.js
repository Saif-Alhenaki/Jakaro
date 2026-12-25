// يشغّل ألعاب كاملة بين البوتات ويفحص إن ما فيه أخطاء
const E = require('../engine.js');
const B = require('../bots.js');
if (process.env.LEG) Object.assign(B.LEG, JSON.parse(process.env.LEG));
const assert = (c, m) => { if (!c) throw new Error(m); };

function check(st) {
  const seen = new Set();
  const home = new Set();
  for (const m of st.m) {
    if (m.loc === 1) { assert(!seen.has(m.pos), 'two marbles same hole ' + m.pos); seen.add(m.pos); assert(m.pos >= 0 && m.pos < E.N, 'pos range'); }
    if (m.loc === 2) { const k = m.o + ':' + m.pos; assert(!home.has(k), 'two in same home slot'); home.add(k); assert(m.pos >= 0 && m.pos <= 3, 'home range'); }
  }
  const lens = st.hands.map(h => h.length);
  assert(Math.max(...lens) - Math.min(...lens) <= 1, 'hands out of sync ' + lens);
  const all = st.hands.flat().concat(st.played);
  assert(new Set(all).size === all.length && all.length === 52, 'card count ' + all.length);
}

function play(diffs, rules, maxTurns = 4000) {
  const st = E.newGame({ ...rules, diffs });
  let t = 0;
  const counts = { stop: 0, burn: 0, swap: 0, seven: 0, push: 0, back: 0, act: 0, out: 0, walk: 0, kills: 0 };
  while (st.winner < 0 && t < maxTurns) {
    const p = st.turn, mode = E.turnMode(st);
    const view = E.viewFor(st, p);
    if (mode === 'play') {
      const mv = B.choosePlay(view, diffs[p]);
      assert(mv, 'bot returned no move');
      if (mv.t === 'burn') { E.doDiscard(st, p, mv.c); counts.choseBurn = (counts.choseBurn || 0) + 1; check(st); t++; continue; }
      const ev = E.doPlay(st, p, mv);
      counts[mv.t]++;
      for (const e of ev) if (e.kill >= 0 && e.kill !== undefined) counts.kills++;
    } else {
      const c = (mode === 'stopped' && st.rules.tenRandom) ? E.randomCard(st.hands[p]) : B.chooseDiscard(view, diffs[p]);
      E.doDiscard(st, p, c);
      counts[mode === 'burn' ? 'burn' : 'stop']++;
    }
    check(st);
    t++;
  }
  return { winner: st.winner, turns: t, rounds: st.round, counts };
}

const args = process.argv.slice(2);
const games = +args[0] || 200;
const dA = +(args[1] ?? 1), dB = +(args[2] ?? 1);
let wins = [0, 0], unfinished = 0, turns = 0, rounds = 0;
const tot = {};
const t0 = Date.now();
for (let g = 0; g < games; g++) {
  const rules = { dir: g % 2 ? 'L' : 'R', tenAny: g % 3 === 0, tenRandom: g % 4 === 0, fairAK: g % 5 === 0 };
  const r = play([dA, dB, dA, dB], rules);
  if (r.winner < 0) unfinished++; else wins[r.winner]++;
  turns += r.turns; rounds += r.rounds;
  for (const k in r.counts) tot[k] = (tot[k] || 0) + r.counts[k];
}
console.log(`team0(diff ${dA}) vs team1(diff ${dB}): wins`, wins, 'unfinished', unfinished,
  'avg turns', (turns / games).toFixed(0), 'avg rounds', (rounds / games).toFixed(1), 'ms/game', ((Date.now() - t0) / games).toFixed(0));
console.log('per game:', Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, (v / games).toFixed(1)])));
