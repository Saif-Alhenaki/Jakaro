/* جكارو — محرك اللعبة (قوانيننا)
   اللاعبين: 0 أنت (تحت) · 1 خصم اليمين · 2 شريكك (فوق) · 3 خصم اليسار
   الدور يمشي لليمين: 0 → 1 → 2 → 3 */
(function (G) {
  'use strict';
  const N = 76, SIDE = 19, START_OFF = 9; // خانة الطلوع = الزاوية
  const ENT = N - 2; // خانة دخول البيت: نص الحافة، خانتين قبل خانة الطلوع
  // تقدّم الحجر: الخانة اللي بعد مدخل البيت وقبل الطلوع تعتبر قبل البداية (لازم لفة كاملة)
  const progRaw = (pos, S) => { const p = (pos - S + N) % N; return p > ENT ? p - N : p; };

  // ---------- عشوائية حقيقية 100% (crypto) ----------
  const CR = G.crypto || (typeof require === 'function' ? require('crypto').webcrypto : null);
  const buf = new Uint32Array(1);
  function rndInt(n) { // رقم عشوائي من 0 إلى n-1 بدون أي انحياز
    const lim = Math.floor(0x100000000 / n) * n;
    let x;
    do { CR.getRandomValues(buf); x = buf[0]; } while (x >= lim);
    return x % n;
  }
  function shuffle(a) { // Fisher–Yates
    for (let i = a.length - 1; i > 0; i--) { const j = rndInt(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // ---------- الورق ----------
  const rank = c => (c % 13) + 1;           // 1=إكة ... 11=ولد 12=بنت 13=شايب
  const suit = c => Math.floor(c / 13);     // 0♠ 1♥ 2♦ 3♣
  const RANK_AR = { 1: 'الإكة', 11: 'الولد', 12: 'البنت', 13: 'الشايب' };
  const rankAr = r => RANK_AR[r] || String(r);
  const SORT = { 13: 0, 1: 1, 12: 2, 11: 3, 10: 4, 9: 5, 8: 6, 7: 7, 6: 8, 5: 9, 4: 10, 3: 11, 2: 12 };
  const sortHand = h => h.sort((a, b) => SORT[rank(a)] - SORT[rank(b)] || suit(a) - suit(b));

  // ---------- اللوحة ----------
  const armOf = (dir, p) => dir === 'L' ? (4 - p) % 4 : p;
  const startIdx = (dir, p) => armOf(dir, p) * SIDE + START_OFF;
  const partner = p => (p + 2) % 4;
  const teamOf = p => p % 2;

  function trackOcc(st) {
    const occ = new Int8Array(N).fill(-1);
    for (let i = 0; i < 16; i++) { const m = st.m[i]; if (m.loc === 1) occ[m.pos] = i; }
    return occ;
  }
  // الحجر اللي واقف في خانة طلوعه = بوابة: ما أحد يتعداه ولا ينأكل ولا ينبدل (بس الـ5 تدفعه)
  const isGate = (st, i) => { const m = st.m[i]; return m.loc === 1 && m.pos === st.starts[m.o]; };
  function homeOcc(st, o, j) {
    for (let k = o * 4; k < o * 4 + 4; k++) { const m = st.m[k]; if (m.loc === 2 && m.pos === j) return true; }
    return false;
  }
  const progOf = (st, i) => { const m = st.m[i]; return progRaw(m.pos, st.starts[m.o]); };

  // حركة لقدام s خطوات (بمسار صاحب الحجر). ترجع null إذا ما تصير
  function fwd(st, occ, mi, s) {
    const m = st.m[mi], o = m.o, S = st.starts[o];
    const path = [];
    if (m.loc === 2) {
      const k = m.pos + s; if (k > 3) return null;
      for (let j = m.pos + 1; j <= k; j++) { if (homeOcc(st, o, j)) return null; path.push({ loc: 2, pos: j, o }); }
      return { to: { loc: 2, pos: k }, kill: -1, path };
    }
    if (m.loc !== 1) return null;
    const prog = progRaw(m.pos, S), np = prog + s;
    if (np <= ENT) {
      for (let i = 1; i <= s; i++) {
        const h = (m.pos + i) % N, q = occ[h];
        if (q >= 0 && q !== mi && isGate(st, q)) return null;
        path.push({ loc: 1, pos: h });
        if (i === s) return { to: { loc: 1, pos: h }, kill: q === mi ? -1 : q, path };
      }
    }
    const k = np - ENT - 1; if (k > 3) return null;
    for (let pr = prog + 1; pr <= ENT; pr++) {
      const h = (S + pr) % N, q = occ[h];
      if (q >= 0 && q !== mi && isGate(st, q)) return null;
      path.push({ loc: 1, pos: h });
    }
    for (let j = 0; j <= k; j++) { if (homeOcc(st, o, j)) return null; path.push({ loc: 2, pos: j, o }); }
    return { to: { loc: 2, pos: k }, kill: -1, path };
  }
  // رجوع لورا (الـ4)
  function back(st, occ, mi, s) {
    const m = st.m[mi]; if (m.loc !== 1) return null;
    const path = [];
    for (let i = 1; i <= s; i++) {
      const h = (m.pos - i + N) % N, q = occ[h];
      if (q >= 0 && q !== mi && isGate(st, q)) return null;
      path.push({ loc: 1, pos: h });
      if (i === s) return { to: { loc: 1, pos: h }, kill: q === mi ? -1 : q, path };
    }
    return null;
  }
  // إخراج حجر من القاعدة (الشايب أو الإكة)
  function outRes(st, occ, o) {
    let bi = -1;
    for (let k = o * 4; k < o * 4 + 4; k++) if (st.m[k].loc === 0) { bi = k; break; }
    if (bi < 0) return null;
    const S = st.starts[o], q = occ[S];
    if (q >= 0 && st.m[q].o === o) return null; // عندك حجر واقف بوابة → ما تطلّع
    return { mi: bi, to: { loc: 1, pos: S }, kill: q, path: [{ loc: 1, pos: S }] };
  }

  function allHome(st, o) { for (let k = o * 4; k < o * 4 + 4; k++) if (st.m[k].loc !== 2) return false; return true; }
  // مين الأحجار اللي تلعبها: أحجارك، أو أحجار شريكك بعد ما تخلص وتنزّل الشايب، أو -1 (لازم شايب)
  function ctrl(st, p) { if (!allHome(st, p)) return p; return st.act[p] ? partner(p) : -1; }

  function cloneBoard(st) { return { starts: st.starts, rules: st.rules, act: st.act.slice(), stop: st.stop.slice(), m: st.m.map(x => ({ o: x.o, loc: x.loc, pos: x.pos })) }; }

  // كل الحركات القانونية لورقة وحدة
  function movesFor(st, p, card) {
    const r = rank(card), out = [], o = ctrl(st, p);
    if (o < 0) { if (r === 13) out.push({ c: card, t: 'act' }); return out; }
    const occ = trackOcc(st);
    const mine = [o * 4, o * 4 + 1, o * 4 + 2, o * 4 + 3];
    const walk = (s, t) => { for (const mi of mine) if (fwd(st, occ, mi, s)) out.push({ c: card, t, parts: [{ mi, s }] }); };
    const doOut = () => { const res = outRes(st, occ, o); if (res) out.push({ c: card, t: 'out', mi: res.mi }); };
    switch (r) {
      case 13: doOut(); break;
      case 1: doOut(); walk(1, 'walk'); break;
      case 11:
        for (const a of mine) {
          if (st.m[a].loc !== 1 || isGate(st, a)) continue;
          for (let b = 0; b < 16; b++) {
            if (st.m[b].o === o || st.m[b].loc !== 1 || isGate(st, b)) continue; // لازم حجرك + حجر غيرك
            out.push({ c: card, t: 'swap', a, b });
          }
        }
        break;
      case 10: {
        walk(10, 'walk');
        const tg = st.rules.tenAny ? [(p + 1) % 4, (p + 3) % 4] : [(p + 1) % 4];
        for (const x of tg) out.push({ c: card, t: 'stop', tg: x });
        break;
      }
      case 7: {
        walk(7, 'seven');
        for (const a of mine) {
          for (let x = 1; x <= 6; x++) {
            const r1 = fwd(st, occ, a, x); if (!r1) continue;
            const s2 = cloneBoard(st); applyPart(s2, a, r1);
            const occ2 = trackOcc(s2);
            for (const b of mine) {
              if (b === a) continue;
              if (fwd(s2, occ2, b, 7 - x)) out.push({ c: card, t: 'seven', parts: [{ mi: a, s: x }, { mi: b, s: 7 - x }] });
            }
          }
        }
        break;
      }
      case 5:
        for (let mi = 0; mi < 16; mi++) if (st.m[mi].loc === 1 && fwd(st, occ, mi, 5)) out.push({ c: card, t: 'push', parts: [{ mi, s: 5 }] });
        break;
      case 4:
        for (const mi of mine) if (back(st, occ, mi, 4)) out.push({ c: card, t: 'back', parts: [{ mi, s: -4 }] });
        break;
      default: walk(r, 'walk');
    }
    return out;
  }
  function anyLegal(st, p, hand) {
    const seen = {};
    for (const c of hand) { const r = rank(c); if (seen[r]) continue; seen[r] = 1; if (movesFor(st, p, c).length) return true; }
    return false;
  }

  function freeBaseSlot(st, o) {
    for (let s = 0; s < 4; s++) { let used = false; for (let k = o * 4; k < o * 4 + 4; k++) if (st.m[k].loc === 0 && st.m[k].pos === s) used = true; if (!used) return s; }
    return 0;
  }
  function killM(st, q) { if (q < 0) return; const s = freeBaseSlot(st, st.m[q].o); st.m[q].loc = 0; st.m[q].pos = s; }
  function applyPart(st, mi, res) { if (res.kill >= 0) killM(st, res.kill); st.m[mi].loc = res.to.loc; st.m[mi].pos = res.to.pos; }

  // تطبيق الحركة على اللوحة. ترجع أحداث للعرض
  function applyMove(st, p, mv) {
    const ev = [];
    if (mv.t === 'burn') return ev;
    if (mv.t === 'act') { st.act[p] = true; ev.push({ t: 'act', p }); return ev; }
    if (mv.t === 'stop') { st.stop[mv.tg]++; ev.push({ t: 'stop', tg: mv.tg }); return ev; }
    if (mv.t === 'out') {
      const o = st.m[mv.mi].o, res = outRes(st, trackOcc(st), o);
      if (!res) throw new Error('bad out');
      const from = { loc: 0, pos: st.m[res.mi].pos, o };
      const victim = res.kill;
      applyPart(st, res.mi, res);
      ev.push({ t: 'mv', mi: res.mi, from, path: res.path, kill: victim });
      return ev;
    }
    if (mv.t === 'swap') {
      const A = st.m[mv.a], B = st.m[mv.b];
      const pa = A.pos; A.pos = B.pos; B.pos = pa;
      ev.push({ t: 'swap', a: mv.a, b: mv.b });
      return ev;
    }
    for (const pt of mv.parts) {
      const occ = trackOcc(st);
      const res = pt.s > 0 ? fwd(st, occ, pt.mi, pt.s) : back(st, occ, pt.mi, -pt.s);
      if (!res) throw new Error('bad part');
      const from = { loc: st.m[pt.mi].loc, pos: st.m[pt.mi].pos, o: st.m[pt.mi].o };
      const victim = res.kill;
      applyPart(st, pt.mi, res);
      ev.push({ t: 'mv', mi: pt.mi, from, path: res.path, kill: victim });
    }
    return ev;
  }

  function teamDone(st, t) { return allHome(st, t) && allHome(st, t + 2); }

  // ---------- اللعبة ----------
  function newGame(opts) {
    const rules = { dir: opts.dir === 'L' ? 'L' : 'R', tenAny: !!opts.tenAny, tenRandom: !!opts.tenRandom, fairAK: !!opts.fairAK };
    const st = {
      v: 1, rules,
      starts: [0, 1, 2, 3].map(p => startIdx(rules.dir, p)),
      m: [], act: [false, false, false, false], stop: [0, 0, 0, 0],
      hands: [[], [], [], []], round: 0, starter: rndInt(4), turn: 0,
      played: [], last: null, log: [], winner: -1, turns: 0,
      diffs: opts.diffs || [0, 1, 1, 1], activeMs: 0, created: Date.now()
    };
    for (let o = 0; o < 4; o++) for (let k = 0; k < 4; k++) st.m.push({ o, loc: 0, pos: k });
    dealRound(st, true);
    return st;
  }
  function dealRound(st, first) {
    st.round++;
    if (!first) st.starter = (st.starter + 1) % 4; // كل جولة يبدأ اللي على اليمين
    st.turn = st.starter;
    st.played = [];
    const all = []; for (let c = 0; c < 52; c++) all.push(c);
    if (st.rules.fairAK && st.round <= 2) {
      const ak = shuffle(all.filter(c => rank(c) === 1 || rank(c) === 13));
      const rest = shuffle(all.filter(c => rank(c) !== 1 && rank(c) !== 13));
      for (let p = 0; p < 4; p++) st.hands[p] = sortHand(ak.slice(p * 2, p * 2 + 2).concat(rest.slice(p * 11, p * 11 + 11)));
    } else {
      shuffle(all);
      for (let p = 0; p < 4; p++) st.hands[p] = sortHand(all.slice(p * 13, p * 13 + 13));
    }
  }
  // وش لازم يسوي اللاعب اللي عليه الدور
  function turnMode(st) {
    const p = st.turn;
    if (st.winner >= 0) return 'over';
    if (st.stop[p] > 0) return 'stopped';
    return anyLegal(st, p, st.hands[p]) ? 'play' : 'burn';
  }
  function takeCard(st, p, c) {
    const i = st.hands[p].indexOf(c); if (i < 0) throw new Error('card not in hand');
    st.hands[p].splice(i, 1); st.played.push(c);
  }
  const sig = mv => JSON.stringify([mv.c, mv.t, mv.parts || null, mv.mi ?? null, mv.a ?? null, mv.b ?? null, mv.tg ?? null]);
  function doPlay(st, p, mv) {
    if (st.turn !== p || turnMode(st) !== 'play') throw new Error('not your play');
    if (!movesFor(st, p, mv.c).some(x => sig(x) === sig(mv))) throw new Error('illegal move');
    takeCard(st, p, mv.c);
    const ev = applyMove(st, p, mv);
    st.last = { p, c: mv.c, t: mv.t };
    const mt = teamOf(p);
    if (teamDone(st, mt)) st.winner = mt; else if (teamDone(st, 1 - mt)) st.winner = 1 - mt;
    advance(st);
    return ev;
  }
  // حرق ورقة (ما عندك لعب) أو رمي ورقة (انوقفت بالعشرة)
  function doDiscard(st, p, c) {
    const mode = turnMode(st);
    if (st.turn !== p || mode === 'over') throw new Error('cannot discard'); // تقدر تحرق أي ورقة حتى لو عندك لعب
    if (mode === 'stopped') st.stop[p]--;
    takeCard(st, p, c);
    st.last = { p, c, t: mode === 'stopped' ? 'stopped' : 'burn' };
    advance(st);
    return mode;
  }
  function advance(st) {
    st.turns++;
    if (st.winner >= 0) return;
    st.turn = (st.turn + 1) % 4;
    if (st.hands.every(h => h.length === 0)) dealRound(st, false);
  }
  function randomCard(hand) { return hand[rndInt(hand.length)]; }

  // اللي يشوفه البوت: اللوحة + ورقه هو بس + الورق اللي انلعب (مكشوف للكل)
  function viewFor(st, p) {
    return {
      me: p, rules: st.rules, starts: st.starts, act: st.act.slice(), stop: st.stop.slice(),
      m: st.m.map(x => ({ o: x.o, loc: x.loc, pos: x.pos })),
      hand: st.hands[p].slice(), counts: st.hands.map(h => h.length),
      played: st.played.slice(), round: st.round, turn: st.turn
    };
  }

  const E = {
    N, ENT, progRaw, SIDE, START_OFF, rndInt, shuffle, rank, suit, rankAr, sortHand, armOf, startIdx, partner, teamOf,
    trackOcc, isGate, fwd, back, outRes, ctrl, allHome, movesFor, anyLegal, applyMove, cloneBoard, progOf,
    newGame, dealRound, turnMode, doPlay, doDiscard, randomCard, viewFor, teamDone, sig
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = E; else G.JK = E;
})(typeof globalThis !== 'undefined' ? globalThis : this);
