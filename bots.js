/* جكارو — البوتات (سهل · وسط · صعب · خرافي)
   البوت ياخذ viewFor() بس: اللوحة + ورقه هو + الورق اللي انلعب. ما يشوف ورق أحد ولا ورق شريكه. */
(function (G) {
  'use strict';
  const E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : G.JK;
  const N = E.N, rank = E.rank;
  const rnd = Math.random;
  const LEG = { top: 8, samples: 14, plies: 10, dw: 0.4, keep: 0.6, hard: 0.15, budget: 350 };

  // الورق اللي يقدر يوصل لمسافة d (لقدام)
  const REACH = { 1: [1, 7], 2: [2, 7], 3: [3, 7], 4: [7], 5: [5, 7], 6: [6, 7], 7: [7], 8: [8], 9: [9], 10: [10], 12: [12] };

  function mVal(sim, i) {
    const m = sim.m[i];
    if (m.loc === 0) return 0;
    if (m.loc === 2) return 100 + m.pos * 3;
    return 20 + E.progRaw(m.pos, sim.starts[m.o]);
  }

  // ورق ما ينشاف (عند الثلاثة الباقين) — من المعلومات المكشوفة بس
  function poolOf(view) {
    const u = new Array(14).fill(4); u[0] = 0;
    for (const c of view.hand) u[rank(c)]--;
    for (const c of view.played) u[rank(c)]--;
    let U = 0; for (let r = 1; r <= 13; r++) U += u[r];
    return { u, U };
  }
  function pHas(pool, ranks, h) {
    let uR = 0; for (const r of ranks) uR += pool.u[r];
    const U = pool.U;
    if (uR <= 0 || h <= 0) return 0;
    if (U - uR < h) return 1;
    let q = 1; for (let i = 0; i < h; i++) q *= (U - uR - i) / (U - i);
    return 1 - q;
  }

  // مجموع الخطر على أحجار فريق "victimTeam" من اللاعبين "attackers"
  function threatSum(sim, victimTeam, attackers, probFn) {
    const occ = E.trackOcc(sim);
    let total = 0;
    for (let x = 0; x < 16; x++) {
      const X = sim.m[x];
      if (X.o % 2 !== victimTeam || X.loc !== 1 || E.isGate(sim, x)) continue;
      let safe = 1;
      for (const e of attackers) {
        const co = E.ctrl(sim, e);
        const rs = {};
        if (co >= 0) {
          for (let k = co * 4; k < co * 4 + 4; k++) {
            const Y = sim.m[k]; if (Y.loc !== 1) continue;
            const d = (X.pos - Y.pos + N) % N;
            if (REACH[d]) { const r = E.fwd(sim, occ, k, d); if (r && r.to.loc === 1 && r.to.pos === X.pos) for (const q of REACH[d]) rs[q] = 1; }
            if ((Y.pos - X.pos + N) % N === 4) { const r = E.back(sim, occ, k, 4); if (r && r.to.pos === X.pos) rs[4] = 1; }
          }
          if (X.pos === sim.starts[co]) { for (let k = co * 4; k < co * 4 + 4; k++) if (sim.m[k].loc === 0) { rs[13] = 1; rs[1] = 1; break; } }
        }
        if (!rs[5]) {
          for (let k = 0; k < 16; k++) {
            const Y = sim.m[k]; if (k === x || Y.loc !== 1) continue;
            if ((X.pos - Y.pos + N) % N !== 5) continue;
            const r = E.fwd(sim, occ, k, 5); if (r && r.to.loc === 1 && r.to.pos === X.pos) { rs[5] = 1; break; }
          }
        }
        const ranks = Object.keys(rs).map(Number);
        if (!ranks.length) continue;
        let pr = probFn(e, ranks);
        if (sim.stop[e] > 0) pr *= 0.5;
        safe *= (1 - pr);
      }
      total += mVal(sim, x) * (1 - safe);
    }
    return total;
  }

  function evalBoard(sim, p, ctx) {
    const t = p % 2;
    if (E.teamDone(sim, t)) return 100000;
    if (E.teamDone(sim, 1 - t)) return -100000;
    let s = 0;
    for (let i = 0; i < 16; i++) { const v = mVal(sim, i); s += (sim.m[i].o % 2 === t) ? v : -v; }
    // خلّص أحجاره وما نزّل الشايب = ضايع
    for (const q of [p, (p + 2) % 4]) if (E.allHome(sim, q) && !sim.act[q] && !E.allHome(sim, (q + 2) % 4)) s -= 6;
    if (ctx && ctx.dw) {
      const enemies = [(p + 1) % 4, (p + 3) % 4];
      s -= ctx.dw * threatSum(sim, t, enemies, (e, rs) => pHas(ctx.pool, rs, ctx.counts[e]));
      const mates = [p, (p + 2) % 4];
      s += ctx.dw * 0.3 * threatSum(sim, 1 - t, mates, (e, rs) => e === p ? (ctx.handAfter.some(c => rs.includes(rank(c))) ? 0.9 : 0) : pHas(ctx.pool, rs, ctx.counts[e]));
    }
    return s;
  }

  function baseCount(sim, p) { const o = E.ctrl(sim, p); if (o < 0) return 0; let n = 0; for (let k = o * 4; k < o * 4 + 4; k++) if (sim.m[k].loc === 0) n++; return n; }
  function gateHere(sim, p) { const o = E.ctrl(sim, p); if (o < 0) return false; for (let k = o * 4; k < o * 4 + 4; k++) if (E.isGate(sim, k)) return true; return false; }

  // قيمة إنك تخلّي الورقة عندك لبعدين
  function keepVal(sim, p, r, hand, level) {
    const o = E.ctrl(sim, p);
    const b = baseCount(sim, p);
    const dup = hand.filter(c => rank(c) === r).length > 1;
    let v;
    if (o < 0) v = r === 13 ? 60 : 0;
    else if (level === 1) v = r === 13 || r === 1 ? (b > 0 ? 12 : 1) : r === 10 ? 4 : 0;
    else switch (r) {
      case 13: v = b > 0 ? 12 + 5 * b : 2; break;
      case 1: v = b > 0 ? 8 + 4 * b : 4; break;
      case 4: v = gateHere(sim, p) ? 12 : 5; break;
      case 10: v = 9; break;
      case 11: v = 7; break;
      case 7: v = 8; break;
      case 5: v = 6; break;
      case 12: v = 3; break;
      default: v = 2;
    }
    return dup ? v * 0.55 : v;
  }

  function allMoves(sim, p, hand) {
    const seen = {}, out = [];
    for (const c of hand) { const r = rank(c); if (seen[r]) continue; seen[r] = 1; for (const mv of E.movesFor(sim, p, c)) out.push(mv); }
    if (out.length) for (const r in seen) out.push({ c: hand.find(c => rank(c) === +r), t: 'burn' }); // الحرق خيار دايم
    return out;
  }
  function afterMove(sim, p, mv) { const s2 = E.cloneBoard(sim); E.applyMove(s2, p, mv); return s2; }
  function handWithout(hand, c) { const h = hand.slice(); h.splice(h.indexOf(c), 1); return h; }

  function scoreMoves(view, level, moves) {
    const p = view.me;
    const pool = poolOf(view);
    const res = [];
    for (const mv of moves) {
      const after = afterMove(view, p, mv);
      const handAfter = handWithout(view.hand, mv.c);
      const ctx = level >= 2 ? { dw: level === 3 ? 0.75 : 0.6, pool, counts: view.counts, handAfter } : null;
      let s = evalBoard(after, p, ctx) - keepVal(view, p, rank(mv.c), view.hand, level);
      if (mv.t === 'stop') s += level >= 2 ? 6 : 5;
      res.push({ mv, s, after });
    }
    return res;
  }

  // أفضل رد للخصم (بنظرة بسيطة) على يد متوقعة
  function bestReply(sim, e, hand) {
    const moves = allMoves(sim, e, hand);
    if (!moves.length) return sim;
    let best = null, bs = -Infinity;
    for (const mv of moves) {
      if (mv.t === 'stop') continue;
      const a = afterMove(sim, e, mv);
      const s = evalBoard(a, e, null) - keepVal(sim, e, rank(mv.c), hand, 1);
      if (s > bs) { bs = s; best = a; }
    }
    return best || sim;
  }
  function sampleHand(view, count) {
    const pool = [];
    const known = new Set(view.hand.concat(view.played));
    for (let c = 0; c < 52; c++) if (!known.has(c)) pool.push(c);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    return pool.slice(0, count);
  }

  // لعب سريع (وسط) داخل المحاكاة
  function quickPick(sim, p, hand) {
    const moves = allMoves(sim, p, hand);
    if (!moves.length) return null;
    let best = null, bs = -Infinity;
    for (const mv of moves) {
      const a = afterMove(sim, p, mv);
      let s = evalBoard(a, p, null) - keepVal(sim, p, rank(mv.c), hand, 1);
      if (mv.t === 'stop') s += 5;
      if (s > bs) { bs = s; best = { mv, a }; }
    }
    return best;
  }
  // يكمل اللعب كم دور بأيادي متوقعة للباقين (من الورق اللي ما انشاف بس)
  function shuffledPool(view) {
    const pool = [];
    const known = new Set(view.hand.concat(view.played));
    for (let c = 0; c < 52; c++) if (!known.has(c)) pool.push(c);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    return pool;
  }
  function rollout(view, after, handAfter, plies, pool) {
    const p = view.me;
    const hands = [[], [], [], []];
    let k = 0;
    for (let q = 0; q < 4; q++) { if (q === p) { hands[q] = handAfter.slice(); continue; } hands[q] = pool.slice(k, k + view.counts[q]); k += view.counts[q]; }
    let sim = after, turn = (p + 1) % 4;
    for (let i = 0; i < plies; i++) {
      if (E.teamDone(sim, 0) || E.teamDone(sim, 1)) break;
      const h = hands[turn];
      if (!h.length) break;
      if (sim.stop[turn] > 0) {
        sim = E.cloneBoard(sim); sim.stop[turn]--;
        h.splice(h.indexOf(chooseDiscard({ me: turn, hand: h, m: sim.m, starts: sim.starts, act: sim.act, stop: sim.stop, rules: sim.rules }, 1)), 1);
      } else {
        const pick = quickPick(sim, turn, h);
        if (pick) { sim = pick.a; h.splice(h.indexOf(pick.mv.c), 1); }
        else h.splice(h.indexOf(chooseDiscard({ me: turn, hand: h, m: sim.m, starts: sim.starts, act: sim.act, stop: sim.stop, rules: sim.rules }, 1)), 1);
      }
      turn = (turn + 1) % 4;
    }
    return sim;
  }

  function choosePlay(view, diff) {
    const p = view.me;
    const moves = allMoves(view, p, view.hand);
    if (!moves.length) return null;
    if (diff === 0) { // سهل
      if (rnd() < 0.45) { const real = moves.filter(m => m.t !== 'burn'); return real[Math.floor(rnd() * real.length)]; }
      const sc = scoreMoves(view, 1, moves); for (const x of sc) x.s += (rnd() - 0.5) * 30;
      return sc.reduce((a, b) => b.s > a.s ? b : a).mv;
    }
    if (diff === 1) { const sc = scoreMoves(view, 1, moves); return sc.reduce((a, b) => b.s > a.s ? b : a).mv; }
    if (diff === 2) { const sc = scoreMoves(view, 2, moves); return sc.reduce((a, b) => b.s > a.s ? b : a).mv; }
    // خرافي: يشوف أفضل الحركات ويجرب ردود الخصم اللي بعده على أيادي محتملة (بدون غش)
    const sc = scoreMoves(view, 3, moves).sort((a, b) => b.s - a.s);
    const top = sc.slice(0, LEG.top);
    if (top.length === 1) return top[0].mv;
    const pool = poolOf(view);
    const deals = []; for (let i = 0; i < LEG.samples; i++) deals.push(shuffledPool(view));
    let best = null, bs = -Infinity;
    const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
    for (const x of top) {
      if (best && (typeof performance !== 'undefined' ? performance : Date).now() - t0 > LEG.budget) break; // ما يعلّق الجوال
      const handAfter = handWithout(view.hand, x.mv.c);
      let sum = 0;
      for (let i = 0; i < LEG.samples; i++) {
        const end = rollout(view, x.after, handAfter, LEG.plies, deals[i]);
        sum += evalBoard(end, p, { dw: LEG.dw, pool, counts: view.counts.map(() => 6), handAfter: [] });
      }
      const t = sum / LEG.samples - LEG.keep * keepVal(view, p, rank(x.mv.c), view.hand, 2) + LEG.hard * x.s;
      if (t > bs) { bs = t; best = x.mv; }
    }
    return best;
  }

  // يختار وش يرمي (حرق أو انوقف)
  function chooseDiscard(view, diff) {
    if (diff === 0) return view.hand[Math.floor(rnd() * view.hand.length)];
    const lvl = diff === 1 ? 1 : 2;
    let best = view.hand[0], bv = Infinity;
    for (const c of view.hand) { const v = keepVal(view, view.me, rank(c), view.hand, lvl) + rank(c) * 0.01; if (v < bv) { bv = v; best = c; } }
    return best;
  }

  const B = { choosePlay, chooseDiscard, evalBoard, poolOf, pHas, LEG };
  if (typeof module !== 'undefined' && module.exports) module.exports = B; else G.JKBot = B;
})(typeof globalThis !== 'undefined' ? globalThis : this);
