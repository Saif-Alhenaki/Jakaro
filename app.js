/* جكارو — الواجهة */
{
  'use strict';
  const E = window.JK, BOT = window.JKBot;
  const $ = id => document.getElementById(id);
  const NAMES = ['أنت', 'خصم اليمين', 'شريكك', 'خصم اليسار'];
  const DEF_COLORS = { bg: '#14513b', wood: '#d6a66c', p: ['#3b7cf0', '#e04848', '#2fae62', '#f0a92a'] };
  const PC = o => SET.colors.p[o];
  const DIFFS = ['سهل', 'وسط', 'صعب', 'خرافي'];
  const SUITS = ['♠', '♥', '♦', '♣'];
  const RL = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
  const rl = r => RL[r] || String(r);
  const SPEED = [{ d: 1200, s: 120 }, { d: 700, s: 80 }, { d: 320, s: 45 }];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- الحفظ (الجهاز + حسابك) ----------
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { } }
  };
  const DEF_SET = { v: 1, rev: 0, dir: 'R', tenAny: false, tenRandom: false, fairAK: false, speed: 1, lastE: 1, lastP: 1, hint: true };
  const validHex = h => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);
  function normSet(x) {
    const s = Object.assign({}, DEF_SET, x || {});
    const c = s.colors || {};
    s.colors = { bg: validHex(c.bg) ? c.bg : DEF_COLORS.bg, wood: validHex(c.wood) ? c.wood : DEF_COLORS.wood, p: [0, 1, 2, 3].map(i => validHex(c.p && c.p[i]) ? c.p[i] : DEF_COLORS.p[i]) };
    return s;
  }
  let SET = normSet(LS.get('jk.settings', {}));
  const rec = () => ({ w: 0, l: 0, q: 0, ms: 0 });
  const newStats = () => ({ v: 1, rev: 0, ms: 0, byE: [rec(), rec(), rec(), rec()], byP: [rec(), rec(), rec(), rec()], hist: [] });
  const normStats = x => (x && x.v === 1 && Array.isArray(x.byE)) ? Object.assign(newStats(), x) : newStats();
  let STATS = normStats(LS.get('jk.stats', null));

  const Cloud = { db: null, base: '', ok: {}, busy: {}, pend: {} };
  function saveSettings() { SET.rev = (SET.rev || 0) + 1; LS.set('jk.settings', SET); cloudSave('settings', SET); }
  function saveStats(cloud) { STATS.rev = (STATS.rev || 0) + 1; LS.set('jk.stats', STATS); if (cloud) cloudSave('stats', STATS); }
  function cloudSave(k, obj) {
    if (!Cloud.db || !Cloud.ok[k]) return;
    Cloud.pend[k] = JSON.parse(JSON.stringify(obj));
    if (Cloud.busy[k]) return;
    Cloud.busy[k] = true;
    (async () => {
      while (Cloud.pend[k]) { const o = Cloud.pend[k]; Cloud.pend[k] = null; try { await Cloud.db.doc(Cloud.base + k).set(o); } catch (e) { } }
      Cloud.busy[k] = false;
    })();
  }
  const timeout = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
  async function cloudInit() {
    try {
      if (!window.claude || !window.claude.use) return;
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      Cloud.db = db; Cloud.base = 'data/users/' + id + '/';
      for (const k of ['settings', 'stats']) {
        try {
          const snap = await timeout(db.doc(Cloud.base + k).get(), 10000);
          const local = k === 'stats' ? STATS : SET;
          if (snap.exists) {
            const c = snap.data();
            Cloud.ok[k] = true;
            if ((c.rev || 0) > (local.rev || 0)) {
              if (k === 'stats') { STATS = normStats(JSON.parse(JSON.stringify(c))); LS.set('jk.stats', STATS); }
              else { SET = normSet(JSON.parse(JSON.stringify(c))); LS.set('jk.settings', SET); applyTheme(); if (G) { drawBoard(); render(); } }
              refreshScreen();
            } else if ((local.rev || 0) > (c.rev || 0)) cloudSave(k, local);
          } else if (!(snap.metadata && snap.metadata.fromCache)) {
            Cloud.ok[k] = true;
            if ((local.rev || 0) > 0) cloudSave(k, local);
          }
        } catch (e) { }
      }
    } catch (e) { }
  }

  // ---------- الشاشات ----------
  let screen = 'menu', backTo = 'menu';
  function show(id) {
    tick();
    for (const s of document.querySelectorAll('.scr')) s.classList.toggle('on', s.id === id);
    screen = id;
    if (id === 'menu') drawMenu();
    if (id === 'setup') drawSetup();
    if (id === 'settings') drawSettings();
    if (id === 'stats') drawStats();
    lastTick = performance.now();
  }
  function refreshScreen() { if (screen === 'menu') drawMenu(); if (screen === 'stats') drawStats(); if (screen === 'settings') drawSettings(); }
  for (const b of document.querySelectorAll('[data-back]')) b.onclick = () => { const t = backTo; backTo = 'menu'; if (t === 'game') { show('game'); drawBoard(); render(); openPause(); } else show(t); };

  const fmtT = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const fmtLong = ms => { const m = Math.round(ms / 60000); if (m < 60) return m + ' دقيقة'; const h = Math.floor(m / 60); return h + ' ساعة ' + (m % 60) + ' د'; };
  const played = r => r.w + r.l + r.q;

  function drawMenu() {
    $('bResume').hidden = !LS.get('jk.save', null);
    const t = { w: 0, l: 0, q: 0 }; for (const r of STATS.byE) { t.w += r.w; t.l += r.l; t.q += r.q; }
    const n = played(t);
    $('mini').textContent = n ? `لعبت ${n} · فزت ${t.w} · وقت اللعب ${fmtLong(STATS.ms)}` : '';
  }
  $('bNew').onclick = () => {
    if (LS.get('jk.save', null)) {
      overlay(`<h2>عندك لعبة محفوظة</h2><p>إذا بدأت جديدة، القديمة تنحسب انسحاب.</p>
        <button class="btn" id="oA">كمّل القديمة</button><button class="btn gh" id="oB">ابدأ جديدة</button>`);
      $('oA').onclick = () => { closeOv(); resume(); };
      $('oB').onclick = () => { closeOv(); const s = LS.get('jk.save', null); if (s) recordResult('q', s); LS.del('jk.save'); show('setup'); };
    } else show('setup');
  };
  $('bResume').onclick = () => resume();
  $('bStats').onclick = () => { backTo = 'menu'; show('stats'); };
  $('bSet').onclick = () => { backTo = 'menu'; show('settings'); };
  $('bRules').onclick = () => { backTo = 'menu'; show('rules'); };

  function segHTML(opts, cur) { return opts.map((o, i) => `<button data-v="${i}" class="${i === cur ? 'on' : ''}">${o}</button>`).join(''); }
  function bindSeg(el, fn) { el.onclick = e => { const b = e.target.closest('button'); if (!b) return; fn(+b.dataset.v); }; }
  function drawSetup() {
    $('segE').innerHTML = segHTML(DIFFS, SET.lastE);
    $('segP').innerHTML = segHTML(DIFFS, SET.lastP);
  }
  bindSeg($('segE'), v => { SET.lastE = v; drawSetup(); });
  bindSeg($('segP'), v => { SET.lastP = v; drawSetup(); });
  $('bStart').onclick = () => { saveSettings(); startNew(); };

  // ---------- الإعدادات ----------
  const OPTS = [
    { k: 'dir', t: 'اتجاه مشي الأحجار', o: ['لليمين', 'لليسار'], v: ['R', 'L'] },
    { k: 'tenAny', t: 'العشرة توقف', o: ['اللي على يمينك', 'تختار أي خصم'], v: [false, true] },
    { k: 'tenRandom', t: 'الورقة اللي يرميها الموقوف', o: ['هو يختارها', 'عشوائية'], v: [false, true] },
    { k: 'fairAK', t: 'أول جولتين: الشايب والإكة بالتساوي', o: ['لا (عشوائي كامل)', 'نعم'], v: [false, true] },
    { k: 'speed', t: 'سرعة البوتات', o: ['بطيئة', 'عادية', 'سريعة'], v: [0, 1, 2] },
    { k: 'hint', t: 'تمييز الأوراق اللي تنلعب', o: ['شغّال', 'مطفي'], v: [true, false] }
  ];
  const SW = {
    bg: ['#14513b', '#0f3b5c', '#1d2a44', '#4a1d2a', '#3b2a1d', '#2b2f36', '#3a2050', '#e9e4d8'],
    wood: ['#d6a66c', '#e6c995', '#b07a45', '#7a4b2a', '#4a2e1e', '#8c3a2b', '#2b2724', '#efe6d2'],
    p: ['#3b7cf0', '#e04848', '#2fae62', '#f0a92a', '#8e5cf0', '#ff7a2f', '#ec5fa6', '#20c4c4', '#f2f0ea', '#26262b']
  };
  const CROWS = [{ k: 'bg', t: 'لون الخلفية' }, { k: 'wood', t: 'لون اللوحة' }, { k: 'p0', t: 'أحجارك' }, { k: 'p2', t: 'أحجار شريكك' }, { k: 'p1', t: 'أحجار خصم اليمين' }, { k: 'p3', t: 'أحجار خصم اليسار' }];
  const getC = k => k[0] === 'p' ? SET.colors.p[+k[1]] : SET.colors[k];
  const setC = (k, v) => { if (k[0] === 'p') SET.colors.p[+k[1]] = v; else SET.colors[k] = v; };
  function demoState() {
    const st = E.newGame({ dir: SET.dir });
    for (let o = 0; o < 4; o++) { const S = st.starts[o]; st.m[o * 4].loc = 1; st.m[o * 4].pos = (S + 6) % E.N; st.m[o * 4 + 1].loc = 1; st.m[o * 4 + 1].pos = (S + 31) % E.N; }
    st.m[2].loc = 2; st.m[2].pos = 3; st.m[3].loc = 1; st.m[3].pos = st.starts[0];
    st.turn = 0; st.last = { p: 2, c: 25, t: 'out' };
    return st;
  }
  let demo = null;
  function drawPreview() {
    const svg = $('pv'); if (!svg) return;
    if (!demo || demo.rules.dir !== SET.dir) demo = demoState();
    svg.innerHTML = boardBg(demo, 'pv') + boardFg(demo, 'pv');
    for (let i = 0; i < 16; i++) { const m = demo.m[i]; placeM(i, ...locXY(m.o, m.loc, m.pos), 'pv'); }
    paintInfo(demo, 'pv');
  }
  function drawSettings() {
    const swRow = (x) => {
      const list = x.k[0] === 'p' ? SW.p : SW[x.k], cur = getC(x.k);
      return `<div class="opt"><b>${x.t}</b><div class="sws" data-k="${x.k}">` +
        list.map(c => `<button class="sw${c.toLowerCase() === cur.toLowerCase() ? ' on' : ''}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('') +
        `<label class="sw${list.some(c => c.toLowerCase() === cur.toLowerCase()) ? '' : ' on'}" style="background:conic-gradient(#e04848,#f0a92a,#2fae62,#20c4c4,#3b7cf0,#8e5cf0,#e04848)"><span>+</span><input type="color" value="${cur}" aria-label="لون مخصص"></label></div></div>`;
    };
    $('setList').innerHTML = OPTS.map((x, i) => `<div class="opt"><b>${x.t}</b><div class="seg" data-i="${i}">${segHTML(x.o, x.v.indexOf(SET[x.k]))}</div></div>`).join('') +
      `<p class="note wide">${backTo === 'game' ? 'تغيير القوانين يبدأ من اللعبة الجاية. السرعة والألوان تتغير الحين.' : 'كل شي ينحفظ تلقائيًا. تغيير القوانين يطبّق على اللعبة الجديدة.'}</p>` +
      `<h2 class="wide" style="margin-top:22px">الألوان</h2><div><svg id="pv" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"></svg></div><div>` +
      CROWS.map(swRow).join('') + `</div><button class="btn gh wide" id="bResetC" style="margin-top:18px">رجّع الألوان الأصلية</button>`;
    for (const el of $('setList').querySelectorAll('.seg')) bindSeg(el, v => { const x = OPTS[+el.dataset.i]; SET[x.k] = x.v[v]; saveSettings(); drawSettings(); });
    for (const el of $('setList').querySelectorAll('.sws')) {
      const k = el.dataset.k;
      el.onclick = e => { const b = e.target.closest('button.sw'); if (!b) return; setC(k, b.dataset.c); colorsChanged(true); drawSettings(); };
      const inp = el.querySelector('input');
      inp.oninput = () => { if (validHex(inp.value)) { setC(k, inp.value); colorsChanged(false); } };
      inp.onchange = () => { if (validHex(inp.value)) { setC(k, inp.value); colorsChanged(true); drawSettings(); } };
    }
    $('bResetC').onclick = () => { SET.colors = JSON.parse(JSON.stringify(DEF_COLORS)); colorsChanged(true); drawSettings(); };
    drawPreview();
  }
  function colorsChanged(save) { applyTheme(); drawPreview(); if (save) saveSettings(); }

  // ---------- الإحصائيات ----------
  function drawStats() {
    const t = { w: 0, l: 0, q: 0 }; for (const r of STATS.byE) { t.w += r.w; t.l += r.l; t.q += r.q; }
    const n = played(t);
    const kp = (v, l) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`;
    const tbl = (arr, title) => `<h3>${title}</h3><table><thead><tr><th>الصعوبة</th><th>لعب</th><th>فوز</th><th>خسارة</th><th>انسحاب</th><th>الوقت</th></tr></thead><tbody>` +
      arr.map((r, i) => `<tr><td>${DIFFS[i]}</td><td>${played(r)}</td><td class="w">${r.w}</td><td class="l">${r.l}</td><td class="q">${r.q}</td><td>${fmtT(r.ms)}</td></tr>`).join('') + '</tbody></table>';
    const res = { w: '<span class="w">فوز</span>', l: '<span class="l">خسارة</span>', q: '<span class="q">انسحاب</span>' };
    const hist = STATS.hist.slice(0, 30).map(h => { const d = new Date(h.t); return `<tr><td>${d.getDate()}/${d.getMonth() + 1}</td><td>${DIFFS[h.e]}</td><td>${DIFFS[h.f]}</td><td>${res[h.r] || ''}</td><td>${fmtT(h.ms)}</td></tr>`; }).join('');
    $('statBody').innerHTML = `<div class="kpis">${kp(n, 'ألعاب')}${kp(t.w, 'فوز')}${kp(t.l, 'خسارة')}${kp(t.q, 'انسحاب')}${kp(n ? Math.round(t.w / n * 100) + '%' : '-', 'نسبة الفوز')}${kp(fmtT(STATS.ms), 'وقت اللعب')}</div>` +
      tbl(STATS.byE, 'حسب صعوبة الخصوم') + tbl(STATS.byP, 'حسب صعوبة شريكك') +
      (hist ? `<h3>آخر الألعاب</h3><table><thead><tr><th>اليوم</th><th>الخصوم</th><th>الشريك</th><th>النتيجة</th><th>المدة</th></tr></thead><tbody>${hist}</tbody></table>` : '') +
      `<p class="note">الوقت ينحسب بس وأنت داخل اللعبة (مو بالقائمة ولا وقت الإيقاف).</p><button class="btn gh" id="bReset" style="margin-top:24px">تصفير الإحصائيات</button>`;
    $('bReset').onclick = () => {
      overlay(`<h2>تصفير كل شي؟</h2><p>ما ترجع بعدها.</p><button class="btn" id="oA">لا</button><button class="btn gh" id="oB">نعم صفّر</button>`);
      $('oA').onclick = closeOv;
      $('oB').onclick = () => { const r = STATS.rev; STATS = newStats(); STATS.rev = r; saveStats(true); closeOv(); drawStats(); };
    };
  }

  // ---------- النافذة ----------
  function overlay(html) { $('ovBox').innerHTML = html; $('ov').classList.add('on'); }
  function closeOv() { $('ov').classList.remove('on'); }

  // ---------- الوقت ----------
  let lastTick = performance.now(), paused = false, G = null, sinceCloud = 0, sinceLocal = 0;
  const counting = () => screen === 'game' && G && G.winner < 0 && !paused && !document.hidden;
  function tick() {
    const now = performance.now(), d = now - lastTick;
    lastTick = now;
    if (!counting() || d <= 0 || d > 5000) return;
    G.activeMs += d; STATS.ms += d;
    STATS.byE[G.diffs[1]].ms += d; STATS.byP[G.diffs[2]].ms += d;
    sinceLocal += d; sinceCloud += d;
    if (sinceLocal > 5000) { sinceLocal = 0; saveStats(false); saveGame(); }
    if (sinceCloud > 60000) { sinceCloud = 0; cloudSave('stats', STATS); }
  }
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => {
    tick();
    if (document.hidden) { saveGame(); saveStats(true); }
    else if (screen === 'game' && G && !paused && G.winner < 0) schedule();
  });

  // ---------- الألوان ----------
  const hex2rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgb2hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (h, t, k) => { const x = hex2rgb(h), y = hex2rgb(t); return rgb2hex(x.map((v, i) => v + (y[i] - v) * k)); };
  const dark = (h, k) => mix(h, '#000000', k), light = (h, k) => mix(h, '#ffffff', k);
  const lum = h => { const [r, g, b] = hex2rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  function applyTheme() {
    const bg = SET.colors.bg, r = document.documentElement.style, lt = lum(bg) > .33;
    r.setProperty('--felt', bg); r.setProperty('--felt2', dark(bg, .5)); r.setProperty('--box', lt ? light(bg, .5) : dark(bg, .18));
    r.setProperty('--ink', lt ? '#1c1a16' : '#f7f1e3');
    r.setProperty('--mute', lt ? '#4a463e' : mix(bg, '#ffffff', .7));
    r.setProperty('--line', lt ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.16)');
    r.setProperty('--panel', lt ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.07)');
    document.documentElement.style.colorScheme = lt ? 'light' : 'dark';
  }

  // ---------- اللوحة (خشب مثل لوحة جكارو الحقيقية) ----------
  // شكل اللوحة الحقيقية: صليب، كل ذراع فيه عمودين + حافة 5 خانات + 4 خانات مايلة + البيت بالنص
  const U = 3.6;
  let DIR = 'R';
  function xf(x, y, a) { x = 50 + U * x; y = 50 + U * y; for (let k = 0; k < a; k++) { const t = x; x = y; y = 100 - t; } if (DIR === 'L') x = 100 - x; return [x, y]; }
  function armLocal(i) {
    if (i < 5) return [-2, 5.75 + i];
    if (i < 10) return [-2 + (i - 5), 10.75];
    if (i < 15) return [2, 9.75 - (i - 10)];
    const j = i - 14; return [2 + .75 * j, 5.75 - .75 * j];
  }
  const trackXY = t => xf(...armLocal(t % 19), Math.floor(t / 19));
  const homeXY = (o, k) => xf(0, 9.75 - k, E.armOf(DIR, o));
  const BASE_L = [[0, -1], [-1, 0], [1, 0], [0, 1]];
  const baseXY = (o, k) => xf(5.2 + BASE_L[k][0], 9.4 + BASE_L[k][1], E.armOf(DIR, o));
  const baseC = o => xf(5.2, 9.4, E.armOf(DIR, o));
  const labelXY = o => xf(8, 6, E.armOf(DIR, o));
  const locXY = (o, loc, pos) => loc === 1 ? trackXY(pos) : loc === 2 ? homeXY(o, pos) : baseXY(o, pos);
  const mXY = i => { const m = G.m[i]; return locXY(m.o, m.loc, m.pos); };
  const f1 = v => (+v).toFixed(2);
  const FONT = 'font-family="Tajawal,Tahoma,sans-serif"';

  // الطبقة الثابتة: الخشب والحفر والقواعد والبيوت
  function boardBg(st, px) {
    DIR = st.rules.dir;
    const wood = SET.colors.wood, frame = dark(wood, .4), groove = dark(wood, .28), lw = lum(wood) > .25;
    let h = `<defs>
      <filter id="${px}gr" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".03 .5" numOctaves="2" seed="5"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.9 0 0 0 -.68"/></filter>
      <clipPath id="${px}cl"><rect x="3.2" y="3.2" width="93.6" height="93.6" rx="2.6"/></clipPath>
      <radialGradient id="${px}hl" cx=".5" cy=".4" r=".62"><stop offset="0" stop-color="#000" stop-opacity=".78"/><stop offset=".72" stop-color="#000" stop-opacity=".58"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></radialGradient>
      <linearGradient id="${px}fr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light(frame, .18)}"/><stop offset="1" stop-color="${dark(frame, .25)}"/></linearGradient>
      <radialGradient id="${px}md" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="${dark(wood, .12)}"/><stop offset="1" stop-color="${dark(wood, .42)}"/></radialGradient>
    </defs>
    <rect x=".5" y=".5" width="99" height="99" rx="4.6" fill="url(#${px}fr)"/>
    <rect x="3.2" y="3.2" width="93.6" height="93.6" rx="2.6" fill="${wood}"/>
    <rect x="3.2" y="3.2" width="93.6" height="93.6" filter="url(#${px}gr)" clip-path="url(#${px}cl)" opacity=".3"/>
    <rect x="3.2" y="3.2" width="93.6" height="93.6" rx="2.6" fill="none" stroke="${dark(wood, .45)}" stroke-width=".45"/>
    <rect x="5.1" y="5.1" width="89.8" height="89.8" rx="1.8" fill="none" stroke="${dark(wood, .3)}" stroke-width=".22"/>
    <polygon points="${Array.from({ length: E.N }, (_, t) => trackXY(t).map(f1).join(',')).join(' ')}" fill="none" stroke="${groove}" stroke-width="3.9" stroke-linejoin="round" opacity=".35"/>`;
    // الأسهم
    for (let s = 0; s < 4; s++) {
      const [ax, ay] = trackXY(s * 19 + 6), [bx, by] = trackXY(s * 19 + 7);
      const mx = (ax + bx) / 2, my = (ay + by) / 2, L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
      const D = Math.hypot(mx - 50, my - 50), cx = mx + (mx - 50) / D * 3.3, cy = my + (my - 50) / D * 3.3;
      h += `<path d="M${f1(cx + ux * 1.1)} ${f1(cy + uy * 1.1)} L${f1(cx - ux * .9 - uy * .85)} ${f1(cy - uy * .9 + ux * .85)} L${f1(cx - ux * .9 + uy * .85)} ${f1(cy - uy * .9 - ux * .85)}Z" fill="${dark(wood, .5)}" opacity=".8"/>`;
    }
    // الوسط
    h += `<circle cx="50" cy="50" r="13.6" fill="url(#${px}md)" stroke="#caa24a" stroke-width=".6"/><circle cx="50" cy="50" r="12.5" fill="none" stroke="#caa24a" stroke-width=".2" opacity=".8"/>
      <text x="50" y="40" text-anchor="middle" font-size="2.3" font-weight="800" fill="#e9c66a" ${FONT}>جكارو</text>`;
    const hole = (x, y, r = 1.45) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="url(#${px}hl)"/><circle cx="${f1(x)}" cy="${f1(y + .12)}" r="${r}" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width=".22"/>`;
    for (let o = 0; o < 4; o++) {
      const c = PC(o);
      // البيت: شريط ملون من خانة الدخول للداخل
      const [ex, ey] = trackXY((st.starts[o] - 3 + E.N) % E.N), [hx, hy] = homeXY(o, 3);
      h += `<line x1="${f1(ex)}" y1="${f1(ey)}" x2="${f1(hx)}" y2="${f1(hy)}" stroke="${dark(c, .15)}" stroke-width="3.7" stroke-linecap="round" opacity=".85"/>`;
      h += `<line x1="${f1(ex)}" y1="${f1(ey)}" x2="${f1(hx)}" y2="${f1(hy)}" stroke="${light(c, .25)}" stroke-width="2.7" stroke-linecap="round" opacity=".55"/>`;
      // خانة الطلوع
      const [sx, sy] = trackXY(st.starts[o]);
      h += `<circle cx="${f1(sx)}" cy="${f1(sy)}" r="2.35" fill="${c}" stroke="${dark(c, .35)}" stroke-width=".35"/>`;
      // القاعدة في الزاوية
      const [bx, by] = baseC(o);
      h += `<circle cx="${f1(bx)}" cy="${f1(by)}" r="7.3" fill="${c}" stroke="${dark(c, .4)}" stroke-width=".45"/><circle cx="${f1(bx)}" cy="${f1(by)}" r="6.5" fill="none" stroke="${light(c, .45)}" stroke-width=".25" opacity=".8"/>`;
      for (let k = 0; k < 4; k++) { const [x, y] = baseXY(o, k); h += hole(x, y, 1.5); }
      for (let k = 0; k < 4; k++) { const [x, y] = homeXY(o, k); h += hole(x, y); }
    }
    for (let t = 0; t < E.N; t++) { const [x, y] = trackXY(t); h += hole(x, y); }
    return h;
  }
  // الطبقة المتحركة: الأسماء والورقة والأحجار
  function boardFg(st, px) {
    let h = '<defs>';
    for (let o = 0; o < 4; o++) { const c = PC(o); h += `<radialGradient id="${px}m${o}" cx=".36" cy=".32" r=".78"><stop offset="0" stop-color="${light(c, .6)}"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="${dark(c, .5)}"/></radialGradient>`; }
    h += '</defs>';
    for (let o = 0; o < 4; o++) {
      const [lx, ly] = labelXY(o);
      h += `<rect id="${px}lr${o}" x="${f1(lx - 11)}" y="${f1(ly - 3.3)}" width="22" height="8.2" rx="2.2" fill="${PC(o)}" opacity="0"/>`;
      h += `<text id="${px}lb${o}" x="${f1(lx)}" y="${f1(ly)}" text-anchor="middle" font-size="2.9" font-weight="800" ${FONT}><tspan class="n" x="${f1(lx)}">${NAMES[o]}</tspan><tspan class="c" x="${f1(lx)}" dy="3.4" font-size="2.45" font-weight="700"></tspan></text>`;
    }
    h += `<g id="${px}ctr"></g><g id="${px}ghosts"></g><g>`;
    for (let i = 0; i < 16; i++) {
      h += `<g class="mb" id="${px}mb${i}"><circle r="1.75" cx=".35" cy=".45" fill="#000" opacity=".35"/><circle r="1.72" fill="url(#${px}m${st.m[i].o})"/><ellipse rx=".7" ry=".45" cx="-.58" cy="-.7" fill="#fff" opacity=".55"/><circle class="rg" r="2.5"/></g>`;
    }
    return h + '</g>';
  }
  function placeM(i, x, y, px = '') { const el = $(px + 'mb' + i); if (el) el.style.transform = `translate(${f1(x)}px,${f1(y)}px)`; }
  // الأسماء + الورقة اللي انلعبت
  function paintInfo(st, px) {
    const ink = lum(SET.colors.wood) > .2 ? dark(SET.colors.wood, .78) : light(SET.colors.wood, .85);
    for (let o = 0; o < 4; o++) {
      const lb = $(px + 'lb' + o); if (!lb) continue;
      const cur = st.turn === o && st.winner < 0;
      $(px + 'lr' + o).setAttribute('opacity', cur ? '1' : '0');
      lb.setAttribute('fill', cur ? (lum(PC(o)) > .45 ? '#1d1a14' : '#fff') : ink);
      lb.querySelector('.n').textContent = (cur ? '◂ ' : '') + NAMES[o];
      let sub = st.hands[o].length + ' ورقة';
      if (st.stop[o] > 0) sub += ' · موقوف';
      if (E.allHome(st, o)) sub += st.act[o] ? ' · مع شريكه' : ' · خلّص';
      lb.querySelector('.c').textContent = sub;
    }
    let ch = '';
    if (st.last) {
      const r = E.rank(st.last.c), s = E.suit(st.last.c), red = s === 1 || s === 2, col = red ? '#c3262b' : '#1d1d1d';
      const tag = st.last.t === 'burn' ? 'حرق' : st.last.t === 'stopped' ? 'انوقف' : '';
      ch = `<rect x="44.2" y="41.6" width="11.6" height="16" rx="1.3" fill="#fffaf0" stroke="${PC(st.last.p)}" stroke-width=".75"/>
        <text x="50" y="50.2" text-anchor="middle" font-size="6" font-weight="800" fill="${col}" ${FONT}>${rl(r)}</text>
        <text x="50" y="55.8" text-anchor="middle" font-size="4.4" fill="${col}">${SUITS[s]}</text>
        <text x="50" y="61.2" text-anchor="middle" font-size="2.2" font-weight="800" fill="#f3e2b0" ${FONT}>${NAMES[st.last.p]}${tag ? ' · ' + tag : ''}</text>`;
    }
    $(px + 'ctr').innerHTML = ch;
  }
  function drawBoard() {
    $('boardBg').innerHTML = boardBg(G, '');
    $('board').innerHTML = boardFg(G, '');
    for (let i = 0; i < 16; i++) placeM(i, ...mXY(i));
  }

  function cardHTML(c, cls) { const r = E.rank(c), s = E.suit(c); return `<button class="card${s === 1 || s === 2 ? ' red' : ''}${cls ? ' ' + cls : ''}" data-c="${c}"><span>${rl(r)}</span><i>${SUITS[s]}</i></button>`; }

  function renderBoard() {
    for (let i = 0; i < 16; i++) placeM(i, ...mXY(i));
    renderInfo();
  }
  function renderInfo() {
    for (let i = 0; i < 16; i++) { const el = $('mb' + i); if (!el) continue; el.classList.toggle('can', ui.can.has(i)); el.classList.toggle('pick', ui.first === i || ui.picked.includes(i)); }
    paintInfo(G, '');
    $('ghosts').innerHTML = ui.ghosts.map(g => `<circle cx="${f1(g[0])}" cy="${f1(g[1])}" r="1" fill="${g[2]}" opacity=".85" stroke="#fff" stroke-width=".35"/>`).join('');
  }

  // ---------- الواجهة أثناء اللعب ----------
  const ui = { sel: null, kind: null, first: null, amount: null, picked: [], can: new Set(), onPick: null, ghosts: [], legal: null, busy: false, discardSel: null };
  let timer = null;
  function resetSel() { ui.sel = null; ui.kind = null; ui.first = null; ui.amount = null; ui.picked = []; ui.can = new Set(); ui.onPick = null; ui.ghosts = []; ui.discardSel = null; }

  function render() {
    if (!G) return;
    renderHand(); // يجهز الأحجار المتاحة قبل رسم اللوحة
    renderBoard();
  }
  function myMode() { return G.turn === 0 && G.winner < 0 ? E.turnMode(G) : null; }
  function legalOf(c) {
    if (!ui.legal) { ui.legal = {}; for (const x of G.hands[0]) ui.legal[x] = E.movesFor(G, 0, x); }
    return ui.legal[c] || [];
  }
  function renderHand() {
    const mode = ui.busy ? null : myMode();
    const waitRandom = mode === 'stopped' && G.rules.tenRandom;
    $('hand').innerHTML = G.hands[0].map(c => {
      let cls = '';
      if (mode === 'play' && SET.hint && !legalOf(c).length) cls = 'dim';
      if (ui.sel === c || ui.discardSel === c) cls += ' sel';
      return cardHTML(c, cls.trim());
    }).join('');
    for (const b of $('hand').querySelectorAll('.card')) b.disabled = !mode || waitRandom;
    let st = '', acts = [];
    if (G.winner >= 0) st = '';
    else if (G.turn !== 0 || ui.busy) st = G.turn === 0 ? '' : `دور ${NAMES[G.turn]}…`;
    else if (mode === 'stopped') {
      if (waitRandom) st = 'انوقفت! تنرمي ورقة عشوائية…';
      else { st = 'انوقفت! اختر ورقة ترميها'; if (ui.discardSel != null) acts.push({ l: 'ارمِ ' + E.rankAr(E.rank(ui.discardSel)), f: () => humanDiscard(ui.discardSel) }); }
    } else if (mode === 'burn') {
      st = 'ما عندك لعب — اختر ورقة تحرقها';
      if (ui.discardSel != null) acts.push({ l: 'احرق ' + E.rankAr(E.rank(ui.discardSel)), f: () => humanDiscard(ui.discardSel) });
    } else if (mode === 'play') {
      if (ui.sel == null) st = 'دورك';
      else { const r = buildCardUI(); st = r.st; acts = r.acts; }
    }
    if (ui.sel != null || ui.discardSel != null) acts.push({ l: 'إلغاء', g: 1, f: () => { resetSel(); render(); } });
    $('status').textContent = st;
    $('acts').innerHTML = acts.map((a, i) => `<button data-i="${i}" class="${a.g ? 'gh' : ''}">${esc(a.l)}</button>`).join('');
    $('acts').onclick = e => { const b = e.target.closest('button'); if (b) acts[+b.dataset.i].f(); };
  }

  const MARBLE_KINDS = { walk: 1, back: 1, push: 1, swap: 1, seven: 1 };
  function destGhost(mv) {
    const part = mv.parts && mv.parts[mv.parts.length - 1]; if (!part) return null;
    const sim = E.cloneBoard(G); E.applyMove(sim, 0, mv);
    const m = sim.m[part.mi]; return [...locXY(m.o, m.loc, m.pos), PC(m.o)];
  }
  // يبني الأزرار والأحجار المتاحة حسب الورقة المختارة
  function buildCardUI() {
    const c = ui.sel, r = E.rank(c), moves = legalOf(c), acts = [];
    let st = '';
    ui.can = new Set(); ui.ghosts = []; ui.onPick = null;
    for (const mv of moves) {
      if (mv.t === 'out') acts.push({ l: 'طلّع حجر', f: () => humanPlay(mv) });
      if (mv.t === 'act') acts.push({ l: 'نزّل الشايب والعب مع شريكك', f: () => humanPlay(mv) });
      if (mv.t === 'stop') acts.push({ l: 'وقّف ' + NAMES[mv.tg], f: () => humanPlay(mv) });
    }
    const mk = moves.filter(m => MARBLE_KINDS[m.t]);
    if (!mk.length) { st = acts.length ? 'اختر' : 'ما تنلعب'; return { st, acts }; }
    const kind = mk[0].t;
    if (kind === 'swap') {
      if (ui.first == null) {
        for (const m of mk) ui.can.add(m.a);
        st = 'اختر حجرك اللي تبدّله';
        ui.onPick = i => { ui.first = i; render(); };
      } else {
        for (const m of mk) if (m.a === ui.first) ui.can.add(m.b);
        st = 'اختر الحجر اللي تبدّل معه';
        ui.onPick = i => humanPlay(mk.find(m => m.a === ui.first && m.b === i));
      }
    } else if (kind === 'seven') {
      if (ui.first == null) {
        for (const m of mk) ui.can.add(m.parts[0].mi);
        st = 'السبعة: اختر الحجر';
        ui.onPick = i => {
          const opts = mk.filter(m => m.parts[0].mi === i);
          if (opts.length === 1) return humanPlay(opts[0]);
          ui.first = i; render();
        };
      } else if (ui.amount == null) {
        const opts = mk.filter(m => m.parts[0].mi === ui.first);
        const full = opts.find(m => m.parts.length === 1);
        if (full) { acts.unshift({ l: '7 كاملة', f: () => humanPlay(full) }); ui.ghosts.push(destGhost(full)); }
        const am = [...new Set(opts.filter(m => m.parts.length === 2).map(m => m.parts[0].s))].sort((a, b) => a - b);
        for (const a of am) acts.push({ l: a + ' هنا و' + (7 - a) + ' لحجر ثاني', f: () => { ui.amount = a; render(); } });
        st = 'كم تمشّي هذا الحجر؟';
      } else {
        const opts = mk.filter(m => m.parts.length === 2 && m.parts[0].mi === ui.first && m.parts[0].s === ui.amount);
        for (const m of opts) { ui.can.add(m.parts[1].mi); ui.ghosts.push(destGhost(m)); }
        st = `اختر الحجر اللي يمشي ${7 - ui.amount}`;
        ui.onPick = i => humanPlay(opts.find(m => m.parts[1].mi === i));
      }
    } else {
      for (const m of mk) { ui.can.add(m.parts[0].mi); const g = destGhost(m); if (g) ui.ghosts.push(g); }
      st = kind === 'push' ? 'اختر أي حجر تدفعه 5' : kind === 'back' ? 'اختر الحجر اللي يرجع 4' : `اختر الحجر (يمشي ${mk[0].parts[0].s})`;
      ui.onPick = i => humanPlay(mk.find(m => m.parts[0].mi === i));
    }
    if (acts.length) st += ' أو اضغط زر';
    return { st, acts };
  }

  $('hand').onclick = e => {
    const b = e.target.closest('.card'); if (!b || b.disabled) return;
    const c = +b.dataset.c, mode = myMode();
    if (mode === 'play') {
      if (!legalOf(c).length) return;
      resetSel(); ui.sel = c;
    } else if (mode === 'burn' || mode === 'stopped') { ui.discardSel = c; }
    render();
  };
  $('board').addEventListener('pointerdown', e => {
    if (!ui.onPick || !ui.can.size || ui.busy) return;
    const svg = $('board'), pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    let best = -1, bd = 4.2;
    for (const i of ui.can) { const [x, y] = mXY(i); const d = Math.hypot(x - p.x, y - p.y); if (d < bd) { bd = d; best = i; } }
    if (best >= 0) ui.onPick(best);
  });

  // ---------- السجل ----------
  function ownerName(o) { return o === 0 ? 'حجرك' : 'حجر ' + NAMES[o]; }
  function describe(p, mv, ev) {
    const cn = E.rankAr(E.rank(mv.c));
    let s = `${NAMES[p]}: ${cn} — `;
    const kills = ev.filter(e => e.kill >= 0).map(e => G.m[e.kill].o);
    switch (mv.t) {
      case 'out': s += 'طلّع حجر'; break;
      case 'act': s += 'نزّل الشايب وصار يلعب مع شريكه'; break;
      case 'stop': s += 'وقّف ' + NAMES[mv.tg]; break;
      case 'swap': s += 'بدّل ' + ownerName(G.m[mv.a].o) + ' مع ' + ownerName(G.m[mv.b].o); break;
      case 'push': { const o = G.m[mv.parts[0].mi].o; s += (o === p || (G.act[p] && o === (p + 2) % 4)) ? 'مشى 5' : 'دفع ' + ownerName(o) + ' 5'; break; }
      case 'back': s += 'رجع 4'; break;
      case 'seven': s += mv.parts.length === 2 ? `قسّم ${mv.parts[0].s} و${mv.parts[1].s}` : 'مشى 7'; break;
      default: s += 'مشى ' + mv.parts[0].s;
    }
    if (ev.some(e => e.t === 'mv' && e.path.some(q => q.loc === 2) && G.m[e.mi].loc === 2)) s += ' ودخّل البيت';
    if (kills.length) s += ' وأكل ' + kills.map(ownerName).join(' و');
    return s;
  }
  function addLog(s) { G.log.push(s); if (G.log.length > 60) G.log.shift(); }
  function showLog() {
    overlay(`<h2>السجل</h2>${G.log.slice().reverse().map(s => `<div class="lg">${esc(s)}</div>`).join('') || '<p>ما فيه شي للحين</p>'}<button class="btn" id="oA">رجوع</button>`);
    $('oA').onclick = openPause;
  }

  // ---------- الحركة ----------
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function animate(ev) {
    const sp = SPEED[SET.speed] || SPEED[1];
    for (const e of ev) {
      if (e.t === 'mv') {
        const el = $('mb' + e.mi); if (!el) continue;
        el.parentNode.appendChild(el);
        for (const q of e.path) { placeM(e.mi, ...locXY(q.loc === 2 ? q.o : G.m[e.mi].o, q.loc, q.pos)); await wait(sp.s); }
        if (e.kill >= 0) { await wait(sp.s); placeM(e.kill, ...mXY(e.kill)); await wait(sp.s * 2); }
      } else if (e.t === 'swap') {
        placeM(e.a, ...mXY(e.a)); placeM(e.b, ...mXY(e.b)); await wait(sp.s * 3);
      }
    }
  }
  async function humanPlay(mv) {
    if (!mv || ui.busy || G.turn !== 0) return;
    ui.busy = true; resetSel(); ui.legal = null;
    const round = G.round;
    let ev;
    try { ev = E.doPlay(G, 0, mv); } catch (err) { ui.busy = false; render(); return; }
    addLog(describe(0, mv, ev));
    renderHand(); renderInfo();
    await animate(ev);
    ui.busy = false;
    after(round);
  }
  function humanDiscard(c) {
    if (ui.busy || G.turn !== 0) return;
    const round = G.round;
    const mode = E.doDiscard(G, 0, c);
    addLog(`${NAMES[0]}: ${mode === 'stopped' ? 'انوقف ورمى' : 'حرق'} ${E.rankAr(E.rank(c))}`);
    resetSel(); ui.legal = null;
    after(round);
  }
  function after(round) {
    saveGame();
    if (G.round !== round) addLog(`جولة جديدة (${G.round}) — 13 ورقة لكل واحد`);
    render();
    if (G.winner >= 0) return gameOver();
    schedule();
  }
  function schedule() {
    clearTimeout(timer);
    if (!G || screen !== 'game' || paused || G.winner >= 0 || ui.busy) return;
    const sp = SPEED[SET.speed] || SPEED[1];
    const p = G.turn, mode = E.turnMode(G);
    if (p === 0) {
      if (mode === 'stopped' && G.rules.tenRandom) timer = setTimeout(() => { if (canAct()) humanDiscard(E.randomCard(G.hands[0])); }, sp.d + 400);
      return;
    }
    timer = setTimeout(botTurn, sp.d);
  }
  const canAct = () => G && screen === 'game' && !paused && G.winner < 0 && !ui.busy && !document.hidden;
  async function botTurn() {
    if (!canAct() || G.turn === 0) return;
    const p = G.turn, mode = E.turnMode(G), round = G.round;
    const view = E.viewFor(G, p); // البوت ما يشوف إلا ورقه
    const diff = G.diffs[p];
    if (mode === 'play') {
      const mv = BOT.choosePlay(view, diff);
      ui.busy = true;
      const ev = E.doPlay(G, p, mv);
      addLog(describe(p, mv, ev));
      renderInfo();
      await animate(ev);
      ui.busy = false;
    } else {
      const c = (mode === 'stopped' && G.rules.tenRandom) ? E.randomCard(G.hands[p]) : BOT.chooseDiscard(view, diff);
      E.doDiscard(G, p, c);
      addLog(`${NAMES[p]}: ${mode === 'stopped' ? 'انوقف ورمى' : 'ما عنده لعب وحرق'} ${E.rankAr(E.rank(c))}`);
    }
    ui.legal = null;
    after(round);
  }

  // ---------- بداية ونهاية ----------
  function startNew() {
    G = E.newGame({ dir: SET.dir, tenAny: SET.tenAny, tenRandom: SET.tenRandom, fairAK: SET.fairAK, diffs: [0, SET.lastE, SET.lastP, SET.lastE] });
    G.log = [];
    paused = false; resetSel(); ui.legal = null; ui.busy = false;
    show('game'); drawBoard();
    addLog(`بدأت اللعبة — يبدأ ${NAMES[G.turn]}`);
    saveGame(); render(); schedule();
  }
  function resume() {
    const s = LS.get('jk.save', null);
    if (!s || s.v !== 1) { LS.del('jk.save'); drawMenu(); return; }
    G = s; paused = false; resetSel(); ui.legal = null; ui.busy = false;
    show('game'); drawBoard();
    render(); schedule();
  }
  function saveGame() { if (G && G.winner < 0) LS.set('jk.save', G); }
  function recordResult(r, g) {
    const e = g.diffs[1], f = g.diffs[2];
    STATS.byE[e][r]++; STATS.byP[f][r]++;
    STATS.hist.unshift({ t: Date.now(), e, f, r, ms: Math.round(g.activeMs), rd: g.round });
    if (STATS.hist.length > 100) STATS.hist.length = 100;
    saveStats(true);
  }
  function gameOver() {
    tick(); clearTimeout(timer);
    const won = G.winner === 0;
    recordResult(won ? 'w' : 'l', G);
    LS.del('jk.save');
    overlay(`<h2>${won ? 'فزت أنت وشريكك!' : 'خسرتوا هالمرة'}</h2><p>الخصوم ${DIFFS[G.diffs[1]]} · شريكك ${DIFFS[G.diffs[2]]}<br>المدة ${fmtT(G.activeMs)} · ${G.round} جولات</p>
      <button class="btn" id="oA">لعبة ثانية</button><button class="btn gh" id="oB">القائمة</button>`);
    $('oA').onclick = () => { closeOv(); startNew(); };
    $('oB').onclick = () => { closeOv(); G = null; show('menu'); };
  }
  function openPause() {
    tick(); paused = true; clearTimeout(timer); saveGame(); saveStats(true);
    overlay(`<h2>موقفة</h2><p class="info"><b>الجولة ${G.round}</b> · الوقت <b>${fmtT(G.activeMs)}</b><br>الخصوم <b>${DIFFS[G.diffs[1]]}</b> · شريكك <b>${DIFFS[G.diffs[2]]}</b></p>
      <button class="btn" id="oA">متابعة</button>
      <button class="btn gh" id="oL">السجل</button>
      <button class="btn gh" id="oS">الإعدادات</button>
      <button class="btn gh" id="oR">القوانين</button>
      <button class="btn gh" id="oB">احفظ واطلع للقائمة</button>
      <button class="btn gh" id="oQ">انسحاب</button>`);
    $('oA').onclick = () => { closeOv(); tick(); paused = false; lastTick = performance.now(); render(); schedule(); };
    $('oS').onclick = () => { closeOv(); backTo = 'game'; show('settings'); };
    $('oL').onclick = showLog;
    $('oR').onclick = () => { closeOv(); backTo = 'game'; show('rules'); };
    $('oB').onclick = () => { closeOv(); saveGame(); G = null; paused = false; show('menu'); };
    $('oQ').onclick = () => {
      overlay(`<h2>تنسحب؟</h2><p>تنحسب انسحاب في الإحصائيات.</p><button class="btn" id="oA">لا، رجّعني</button><button class="btn gh" id="oB">نعم انسحب</button>`);
      $('oA').onclick = () => { closeOv(); openPause(); };
      $('oB').onclick = () => { closeOv(); recordResult('q', G); LS.del('jk.save'); G = null; paused = false; show('menu'); };
    };
  }
  $('bPause').onclick = () => { if (G && G.winner < 0) openPause(); };

  // ---------- تشغيل ----------
  function start(data) {
    applyTheme();
    if (data && data.inGame && LS.get('jk.save', null)) { resume(); openPause(); }
    else show('menu');
    cloudInit();
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) try { hot.snapshot(() => ({ inGame: !!(G && screen === 'game') })); } catch (e) { }
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
}
