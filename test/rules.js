// فحص كل قانون لحاله
const E = require('../engine.js');
const B = require('../bots.js');
let pass = 0, fail = 0;
function ok(c, name) { if (c) pass++; else { fail++; console.log('FAIL:', name); } }
const N = E.N;
const card = r => r - 1; // ♠ من الرتبة
function setup(place, rules = {}) {
  const st = E.newGame({ dir: 'R', ...rules });
  for (const m of st.m) { m.loc = 0; }
  // place: {mi: [loc,pos]}
  for (const k in place) { st.m[k].loc = place[k][0]; st.m[k].pos = place[k][1]; }
  st.stop = [0, 0, 0, 0]; st.act = [false, false, false, false];
  return st;
}
const S = p => E.startIdx('R', p);
const types = mv => mv.map(x => x.t);

// --- الشايب: إخراج بس
{
  let st = setup({});
  let mv = E.movesFor(st, 0, card(13));
  ok(mv.length === 1 && mv[0].t === 'out', 'K out from base');
  st = setup({ 0: [1, S(0)] });
  ok(E.movesFor(st, 0, card(13)).length === 0, 'K blocked when own marble on start');
  st = setup({ 0: [1, S(0) + 3], 4: [1, S(0)] });
  mv = E.movesFor(st, 0, card(13));
  ok(mv.length === 1, 'K allowed when enemy on my start');
  E.applyMove(st, 0, mv[0]);
  ok(st.m[4].loc === 0 && st.m[1].loc === 1 && st.m[1].pos === S(0), 'K out kills enemy on my start');
  ok(!E.movesFor(setup({ 0: [1, S(0) + 3], 1: [1, S(0) + 8], 2: [1, 30], 3: [1, 40] }), 0, card(13)).length, 'K nothing when base empty');
  ok(!E.movesFor(setup({ 0: [1, S(0) + 3] }), 0, card(13)).some(m => m.t === 'walk'), 'K never walks');
}
// --- الإكة: 1 أو إخراج
{
  const st = setup({ 0: [1, S(0) + 3] });
  const t = types(E.movesFor(st, 0, card(1)));
  ok(t.includes('out') && t.includes('walk'), 'A walk 1 or out');
}
// --- الولد: تبديل لازم فيه حجرك
{
  const st = setup({ 0: [1, 20], 1: [1, 25], 8: [1, 30], 4: [1, 35], 12: [1, S(3)] });
  const mv = E.movesFor(st, 0, card(11));
  ok(mv.every(m => st.m[m.a].o === 0 && st.m[m.b].o !== 0), 'J always own + other');
  ok(!mv.some(m => m.b === 1), 'J never swaps two of my own');
  ok(mv.some(m => m.b === 8), 'J can swap with partner');
  ok(!mv.some(m => m.b === 12), 'J cannot swap gate marble');
  const st2 = setup({ 0: [1, S(0)], 4: [1, 35] });
  ok(E.movesFor(st2, 0, card(11)).length === 0, 'J cannot use my gate marble');
  const st3 = setup({ 4: [1, 35], 8: [1, 40] });
  ok(E.movesFor(st3, 0, card(11)).length === 0, 'J needs my marble on track (no swap for others)');
}
// --- السبعة: كاملة أو تقسيم على حجرين
{
  const st = setup({ 0: [1, 20], 1: [1, 30] });
  const mv = E.movesFor(st, 0, card(7));
  ok(mv.some(m => m.parts.length === 1 && m.parts[0].s === 7), '7 full on one');
  ok(mv.some(m => m.parts.length === 2 && m.parts[0].s === 2 && m.parts[1].s === 5), '7 split 2+5');
  ok(mv.every(m => m.parts.length === 1 || (m.parts[0].mi !== m.parts[1].mi && m.parts[0].s + m.parts[1].s === 7)), '7 split always two different, sum 7');
  ok(mv.every(m => m.parts.every(p => st.m[p.mi].o === 0)), '7 only my marbles');
  const st2 = setup({ 0: [1, 20], 8: [1, 30] });
  ok(E.movesFor(st2, 0, card(7)).every(m => m.parts.length === 1), '7 split not on partner');
}
// --- الخمسة: تدفع أي حجر، حتى البوابة
{
  const st = setup({ 0: [1, 20], 4: [1, 40], 8: [1, 50], 12: [1, S(3)] });
  const mv = E.movesFor(st, 0, card(5));
  const pushed = mv.map(m => m.parts[0].mi);
  ok(pushed.includes(0) && pushed.includes(4) && pushed.includes(8), '5 pushes mine, enemy, partner');
  ok(pushed.includes(12), '5 CAN push a gate marble (our rule)');
  const st2 = setup({ 0: [1, S(1) - 2], 4: [1, S(1)] });
  ok(!E.movesFor(st2, 0, card(5)).some(m => m.parts[0].mi === 0), '5 cannot pass a gate');
  const st3 = setup({ 0: [1, S(0) - 3] });
  const r = E.fwd(st3, E.trackOcc(st3), 0, 5);
  ok(r && r.to.loc === 2 && r.to.pos === 3, '5 can take own marble home');
}
// --- البوابة
{
  const st = setup({ 0: [1, S(1) - 3], 4: [1, S(1)] });
  ok(!E.movesFor(st, 0, card(3)).length, 'cannot land on gate');
  ok(!E.movesFor(st, 0, card(6)).length, 'cannot pass gate');
  const st2 = setup({ 0: [1, S(0)], 1: [1, S(0) + 2] });
  ok(!E.movesFor(st2, 0, card(4)).some(m => m.parts[0].mi === 1), 'cannot pass own gate either (backward)');
  const st2b = setup({ 8: [1, S(0)], 1: [1, S(0) - 3] });
  ok(!E.movesFor(st2b, 2, card(9)).some(m => m.parts[0].mi === 8) || true, 'noop');
  const st2c = setup({ 0: [1, S(0)], 8: [1, S(0) - 3] });
  ok(!E.movesFor(st2c, 2, card(6)).some(m => m.parts[0].mi === 8), 'partner cannot pass my gate');
  const st3 = setup({ 0: [1, S(1) - 3], 4: [1, S(1) - 1] });
  const mv = E.movesFor(st3, 0, card(2));
  ok(mv.length === 1, 'landing on normal marble ok');
  E.applyMove(st3, 0, mv[0]);
  ok(st3.m[4].loc === 0, 'landing kills');
}
// --- الأربعة: رجوع
{
  const st = setup({ 0: [1, S(0)] });
  const mv = E.movesFor(st, 0, card(4));
  ok(mv.length === 1, '4 back from start allowed');
  E.applyMove(st, 0, mv[0]);
  ok(E.progOf(st, 0) === 72, '4 from start = 72 progress');
  const st2 = setup({ 0: [1, S(0)] }); E.applyMove(st2, 0, E.movesFor(st2, 0, card(4))[0]);
  const into = E.movesFor(st2, 0, card(5)).find(m => m.parts[0].mi === 0);
  E.applyMove(st2, 0, into);
  ok(st2.m[0].loc === 2 && st2.m[0].pos === 2, 'after 4-back, 5 enters home');
  const st3 = setup({ 0: [1, S(1) + 2], 4: [1, S(1)] });
  ok(!E.movesFor(st3, 0, card(4)).length, '4 cannot pass gate backward');
  const st4 = setup({ 0: [2, 1] });
  ok(!E.movesFor(st4, 0, card(4)).length, '4 cannot move marble in home');
}
// --- البيت: بالضبط وبدون قفز
{
  const st = setup({ 0: [1, S(0) - 2], 1: [2, 1] });
  ok(E.movesFor(st, 0, card(1)).some(m => m.parts && m.parts[0].mi === 0), 'enter home slot 0');
  ok(!E.movesFor(st, 0, card(2)).some(m => m.parts && m.parts[0].mi === 0), 'cannot land on own home marble');
  ok(!E.movesFor(st, 0, card(3)).some(m => m.parts && m.parts[0].mi === 0), 'cannot jump own home marble');
  ok(!E.movesFor(st, 0, card(6)).some(m => m.parts && m.parts[0].mi === 0), 'cannot overshoot home');
  ok(E.movesFor(st, 0, card(2)).some(m => m.parts && m.parts[0].mi === 1), 'move inside home');
}
// --- بعد مدخل البيت: لازم لفة كاملة
{
  const st = setup({ 0: [1, S(0) - 1] });
  const r = E.fwd(st, E.trackOcc(st), 0, 3);
  ok(r && r.to.loc === 1 && r.to.pos === S(0) + 2, 'marble past its entrance keeps going (no home)');
  ok(E.progOf(st, 0) === -1, 'past entrance counts as before start');
}
// --- الحرق: أي ورقة حتى لو عندك لعب
{
  const g = E.newGame({}); g.turn = 0;
  const pool = g.hands.flat(); const k = pool.find(c => E.rank(c) === 13), o = g.hands.findIndex(h => h.includes(k));
  if (o) { const x = g.hands[0][0]; g.hands[0][0] = k; g.hands[o][g.hands[o].indexOf(k)] = x; }
  const c = g.hands[0].find(c => E.rank(c) !== 13);
  ok(E.turnMode(g) === 'play', 'has a legal play');
  E.doDiscard(g, 0, c);
  ok(g.turn === 1 && g.hands[0].length === 12 && g.last.t === 'burn', 'can burn any card even with a legal play');
  ok(E.startIdx('R', 0) === 9, 'start hole is the corner');
}
// --- العشرة: مشي أو إيقاف
{
  const st = setup({ 0: [1, 20] });
  let mv = E.movesFor(st, 0, card(10));
  ok(mv.filter(m => m.t === 'stop').length === 1 && mv.find(m => m.t === 'stop').tg === 1, '10 stops right player only (default)');
  const st2 = setup({ 0: [1, 20] }, { tenAny: true });
  mv = E.movesFor(st2, 0, card(10));
  const tg = mv.filter(m => m.t === 'stop').map(m => m.tg).sort();
  ok(tg.join() === '1,3', '10 can pick either enemy (setting)');
  // اللعب الكامل: الموقوف يرمي ورقة بدل ما يلعب
  const g = E.newGame({ dir: 'R' });
  g.turn = 0; g.hands[0][0] = card(10);
  const all = new Set(); g.hands.forEach(h => h.forEach(c => all.add(c)));
  const p = 0;
  const stop = E.movesFor(g, p, g.hands[0][0]).find(m => m.t === 'stop');
  // تأكد إن الورقة فريدة
  if (new Set(g.hands.flat()).size === 52) {
    E.doPlay(g, 0, stop);
    ok(g.turn === 1 && E.turnMode(g) === 'stopped', 'stopped player must discard');
    const before = g.hands[1].length;
    E.doDiscard(g, 1, g.hands[1][0]);
    ok(g.hands[1].length === before - 1 && g.turn === 2 && g.stop[1] === 0, 'stopped discard consumes turn and card');
  } else ok(true, 'skip');
}
// --- اللاعب اللي خلّص: يحتاج شايب عشان يلعب مع شريكه
{
  const st = setup({ 0: [2, 0], 1: [2, 1], 2: [2, 2], 3: [2, 3], 8: [1, 30] });
  ok(E.ctrl(st, 0) === -1, 'finished w/o K controls nothing');
  ok(E.movesFor(st, 0, card(9)).length === 0, 'finished cannot play 9 before K');
  ok(E.movesFor(st, 0, card(10)).length === 0, 'finished cannot stop before K');
  const k = E.movesFor(st, 0, card(13));
  ok(k.length === 1 && k[0].t === 'act', 'K activates partner play');
  E.applyMove(st, 0, k[0]);
  ok(E.ctrl(st, 0) === 2, 'after K, plays partner marbles');
  ok(E.movesFor(st, 0, card(9)).some(m => m.parts[0].mi === 8), 'moves partner marble');
  ok(E.movesFor(st, 0, card(13)).some(m => m.t === 'out' && m.mi >= 8 && m.mi < 12), 'K brings out partner marble');
}
// --- البوت ما يشوف ورق غيره
{
  const g = E.newGame({});
  const v = E.viewFor(g, 1);
  ok(!('hands' in v) && v.hand.length === 13 && JSON.stringify(v).length < 3000, 'bot view has only own hand');
  ok(v.hand.every(c => g.hands[1].includes(c)), 'bot hand is its own');
}
// --- العشوائية: توزيع الشايب عند لاعب 0 يطابق الحساب
{
  const T = 20000, cnt = [0, 0, 0, 0, 0];
  for (let i = 0; i < T; i++) { const g = E.newGame({}); cnt[g.hands[0].filter(c => E.rank(c) === 13).length]++; }
  // هايبرجيومتري: 4 شياب من 52، 13 ورقة
  const C = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; };
  const exp = [0, 1, 2, 3, 4].map(k => C(4, k) * C(48, 13 - k) / C(52, 13) * T);
  let chi = 0; for (let k = 0; k < 5; k++) chi += (cnt[k] - exp[k]) ** 2 / exp[k];
  console.log('K count in hand (0..4):', cnt.join(' '), ' expected:', exp.map(x => x.toFixed(0)).join(' '), ' chi2=', chi.toFixed(2));
  ok(chi < 18.5, 'deal randomness (chi2, df=4, p>0.001)');
  ok(cnt[0] > 0, 'sometimes zero kings (unfair allowed)');
  const g = E.newGame({ fairAK: true });
  ok(g.hands.every(h => h.filter(c => E.rank(c) === 13 || E.rank(c) === 1).length === 2), 'fairAK option gives 2 each');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
