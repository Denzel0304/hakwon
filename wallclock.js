/* =========================================================
   wallclock.js — 벽시계 (PC 전용 · index.html에서만 불러옴)
   - 자리: 메인 화면 오른쪽 빈 공간, 세로 높이의 위쪽 약 1/3
     · 화면 내용(본문 폭 1080px · 넓은 표 포함)의 오른쪽 끝부터 #main 오른쪽 끝까지 남는 폭을 1초마다 재서 크기를 맞춤
     · 남는 폭이 MIN_W 미만이면 숨김 (큰 달력·시간표처럼 전체 폭을 쓰는 화면, 좁은 창 등)
   - 테마 5가지: 기본 · 미니멀 · 역 시계 · 클래식(로마 숫자) · 플립(마지막) — 시계를 클릭하면 다음 테마
     · 초침: 기본·미니멀은 부드럽게 계속 / 역 시계·클래식은 1초마다 똑딱
     · 고른 테마는 이 PC localStorage mg77wc_theme 에 기억 (mg77_ 접두사가 아니라 로그아웃해도 남음)
   - 색은 앱 테마(설정 > 테마)의 색 변수를 따라감
   - 숨겨져 있거나 다른 탭에 가 있으면 그리기를 멈춤
   - 무슨 오류가 나도 시계만 표시하지 않고, 다른 기능에는 영향 없음
   ========================================================= */
const WallClock = (function () {
  'use strict';
  const LS = 'mg77wc_theme';
  const THEMES = ['analog', 'minimal', 'station', 'classic', 'flip'];
  const NAMES = { analog: '기본', minimal: '미니멀', station: '역 시계', classic: '클래식', flip: '플립' };
  const HANDS = ['analog', 'minimal', 'station', 'classic'];      // 바늘 시계
  const TICK = { station: 1, classic: 1 };                         // 1초마다 똑딱 움직이는 초침
  const MIN_W = 170;          // 이보다 좁으면 숨김
  const GAP = 24;             // 본문·화면 끝과의 여백
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const NS = 'http://www.w3.org/2000/svg';
  const p2 = (n) => String(n).padStart(2, '0');

  let el = null, faceEl = null, dateEl = null, dotsEl = null;
  let theme = 'analog';
  let shown = false, raf = 0, lastSec = -1, box = { w: 0, h: 0 };
  let parts = {};             // 지금 테마의 그리기 대상

  try { const t = localStorage.getItem(LS); if (THEMES.includes(t)) theme = t; } catch (e) {}

  /* ---------- 틀 ---------- */
  function build() {
    if (el) return;
    el = document.createElement('div');
    el.id = 'wclock';
    el.title = '클릭하면 시계 모양이 바뀝니다';
    el.innerHTML = '<div class="wc-face"></div><div class="wc-date"></div><div class="wc-dots"></div>';
    faceEl = el.querySelector('.wc-face');
    dateEl = el.querySelector('.wc-date');
    dotsEl = el.querySelector('.wc-dots');
    el.addEventListener('click', next);
    document.body.appendChild(el);
  }

  function next() {
    theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
    try { localStorage.setItem(LS, theme); } catch (e) {}
    el.classList.add('wc-fade');
    setTimeout(() => { el.classList.remove('wc-fade'); draw(); }, 160);
  }

  /* ---------- 자리 · 크기 ---------- */
  // 본문 내용의 오른쪽 끝 (넘치는 표 포함 · 스크롤 상자 안에서 잘리는 부분은 제외)
  function contentRight(main, mr) {
    let r = mr.left + (parseFloat(getComputedStyle(main).paddingLeft) || 0);
    for (const ch of main.children) {
      const b = ch.getBoundingClientRect();
      if (b.width && b.right > r) r = b.right;
    }
    main.querySelectorAll('table').forEach(t => {
      let x = t.getBoundingClientRect().right;
      if (x <= r) return;
      for (let p = t.parentElement; p && p !== main; p = p.parentElement) {
        if (getComputedStyle(p).overflowX !== 'visible') { x = Math.min(x, p.getBoundingClientRect().right); }
      }
      if (x > r) r = x;
    });
    return r;
  }

  function place() {
    try {
      const main = document.getElementById('main');
      const ok = main && document.body.classList.contains('app-on') && !document.body.classList.contains('m-body');
      if (!ok) { hide(); return; }
      const mr = main.getBoundingClientRect();
      const innerR = mr.left + main.clientLeft + main.clientWidth;     // 세로 스크롤바 제외
      const left = contentRight(main, mr) + GAP, right = innerR - GAP;
      const w = Math.floor(right - left);
      const top = mr.top + 26;
      const h = Math.floor(Math.max(0, window.innerHeight / 3 - 26));
      if (w < MIN_W || h < 140) { hide(); return; }
      build();
      el.style.left = left + 'px'; el.style.top = top + 'px';
      el.style.width = w + 'px'; el.style.height = h + 'px';
      const resized = w !== box.w || h !== box.h;
      box = { w, h };
      if (!shown) { shown = true; el.classList.add('on'); draw(); start(); }
      else if (resized) draw();
    } catch (e) { console.warn('[mg77] 벽시계 자리 계산 실패', e); hide(); }
  }

  function hide() {
    if (!shown) return;
    shown = false;
    if (el) el.classList.remove('on');
    stop();
  }

  /* ---------- 그리기 ---------- */
  function svg(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  // 날짜 줄·점 높이를 뺀 시계 칸
  function faceBox() {
    const fs = Math.max(12, Math.min(18, Math.round(box.h * 0.065)));
    dateEl.style.fontSize = fs + 'px';
    return { w: box.w, h: box.h - fs * 1.6 - 16 };
  }

  function draw() {
    if (!el || !shown) return;
    faceEl.innerHTML = '';
    faceEl.className = 'wc-face wc-' + theme;
    parts = {};
    dotsEl.innerHTML = THEMES.map(t => `<i class="${t === theme ? 'on' : ''}" title="${NAMES[t]}"></i>`).join('');
    const fb = faceBox();
    try {
      if (theme === 'flip') drawFlip(fb);
      else drawHands(fb, theme);
    } catch (e) { console.warn('[mg77] 벽시계 그리기 실패', e); }
    lastSec = -1;
    tick(true);
  }

  /* 바늘 시계 (기본 · 미니멀 · 역 시계 · 클래식) — viewBox 200, 바늘은 12시 방향으로 그린 뒤 돌림 */
  const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  function drawHands(fb, kind) {
    const s = Math.floor(Math.min(fb.w, fb.h));
    const g = svg('svg', { viewBox: '0 0 200 200', width: s, height: s }, faceEl);
    const at = (r, i, n) => { const a = i * (360 / n) * Math.PI / 180; return [100 + r * Math.sin(a), 100 - r * Math.cos(a)]; };
    const ticks = (n, r1, r2, cls, skip) => {
      for (let i = 0; i < n; i++) {
        if (skip && skip(i)) continue;
        const [x1, y1] = at(r1, i, n), [x2, y2] = at(r2, i, n);
        svg('line', { x1, y1, x2, y2, class: cls }, g);
      }
    };
    parts.h = svg('g', {}); parts.m = svg('g', {}); parts.s = svg('g', {});

    if (kind === 'minimal') {
      svg('circle', { cx: 100, cy: 100, r: 94, class: 'mn-bg' }, g);
      for (let i = 0; i < 12; i++) { const [x, y] = at(83, i, 12); svg('circle', { cx: x, cy: y, r: i % 3 === 0 ? 3.4 : 1.9, class: 'mn-dot' }, g); }
      svg('line', { x1: 100, y1: 100, x2: 100, y2: 54, class: 'mn-h' }, parts.h);
      svg('line', { x1: 100, y1: 100, x2: 100, y2: 26, class: 'mn-m' }, parts.m);
      svg('line', { x1: 100, y1: 110, x2: 100, y2: 20, class: 'mn-s' }, parts.s);
      g.append(parts.h, parts.m, parts.s);
      svg('circle', { cx: 100, cy: 100, r: 3.6, class: 'mn-cap' }, g);
      svg('circle', { cx: 100, cy: 100, r: 1.3, class: 'mn-cap2' }, g);
    } else if (kind === 'station') {
      svg('circle', { cx: 100, cy: 100, r: 95, class: 'st-rim' }, g);
      ticks(60, 87, 80, 'st-tk', i => i % 5 === 0);
      ticks(12, 87, 66, 'st-tk big');
      svg('polygon', { points: '95.2,120 104.8,120 103.6,49 96.4,49', class: 'st-hd' }, parts.h);
      svg('polygon', { points: '96.6,120 103.4,120 102.6,20 97.4,20', class: 'st-hd' }, parts.m);
      svg('line', { x1: 100, y1: 130, x2: 100, y2: 44, class: 'st-s' }, parts.s);
      svg('circle', { cx: 100, cy: 37, r: 8, class: 'st-sd' }, parts.s);
      g.append(parts.h, parts.m, parts.s);
      svg('circle', { cx: 100, cy: 100, r: 2.6, class: 'st-sd' }, g);
    } else if (kind === 'classic') {
      svg('circle', { cx: 100, cy: 100, r: 97, class: 'cl-rim' }, g);
      svg('circle', { cx: 100, cy: 100, r: 91, class: 'cl-bg' }, g);
      svg('circle', { cx: 100, cy: 100, r: 87, class: 'cl-ln' }, g);
      svg('circle', { cx: 100, cy: 100, r: 81, class: 'cl-ln' }, g);
      ticks(60, 87, 81, 'cl-tk');
      ticks(12, 87, 78, 'cl-tk big');
      ROMAN.forEach((t, i) => {
        const [x, y] = at(66, i, 12);
        const n = svg('text', { x, y, class: 'cl-num', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g);
        n.textContent = t;
      });
      svg('circle', { cx: 100, cy: 100, r: 24, class: 'cl-ln thin' }, g);
      // 시침: 줄기 + 고리 + 마름모 끝
      svg('line', { x1: 100, y1: 110, x2: 100, y2: 62, class: 'cl-shaft' }, parts.h);
      svg('circle', { cx: 100, cy: 72, r: 5, class: 'cl-ring' }, parts.h);
      svg('polygon', { points: '100,44 106.5,56 100,64 93.5,56', class: 'cl-hd' }, parts.h);
      // 분침
      svg('line', { x1: 100, y1: 112, x2: 100, y2: 36, class: 'cl-shaft m' }, parts.m);
      svg('circle', { cx: 100, cy: 56, r: 3.6, class: 'cl-ring m' }, parts.m);
      svg('polygon', { points: '100,20 104.5,29 100,36 95.5,29', class: 'cl-hd' }, parts.m);
      // 초침: 가는 바늘 + 꼬리 원
      svg('line', { x1: 100, y1: 122, x2: 100, y2: 22, class: 'cl-s' }, parts.s);
      svg('circle', { cx: 100, cy: 116, r: 3.2, class: 'cl-sd' }, parts.s);
      g.append(parts.h, parts.m, parts.s);
      svg('circle', { cx: 100, cy: 100, r: 5, class: 'cl-cap' }, g);
      svg('circle', { cx: 100, cy: 100, r: 2, class: 'cl-cap2' }, g);
    } else {
      // 기본
      svg('circle', { cx: 100, cy: 100, r: 96, class: 'an-rim' }, g);
      svg('circle', { cx: 100, cy: 100, r: 90, class: 'an-bg' }, g);
      ticks(60, 86, 81, 'an-tk', i => i % 5 === 0);
      ticks(12, 86, 76, 'an-tk big');
      for (let n = 1; n <= 12; n++) {
        const [x, y] = at(64, n, 12);
        const t = svg('text', { x, y, class: 'an-num', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g);
        t.textContent = n;
      }
      svg('line', { x1: 100, y1: 112, x2: 100, y2: 52, class: 'an-h' }, parts.h);
      svg('line', { x1: 100, y1: 114, x2: 100, y2: 30, class: 'an-m' }, parts.m);
      svg('line', { x1: 100, y1: 122, x2: 100, y2: 24, class: 'an-s' }, parts.s);
      g.append(parts.h, parts.m, parts.s);
      svg('circle', { cx: 100, cy: 100, r: 5, class: 'an-cap' }, g);
      svg('circle', { cx: 100, cy: 100, r: 2, class: 'an-cap2' }, g);
    }
  }

  /* 플립 */
  function flipCard(cls) {
    const c = document.createElement('div');
    c.className = 'fc ' + (cls || '');
    c.innerHTML = '<div class="fc-up"><span></span></div><div class="fc-dn"><span></span></div><div class="fc-fu"><span></span></div><div class="fc-fd"><span></span></div>';
    c._v = '';
    return c;
  }
  function setFlip(c, v, anim) {
    if (c._v === v) return;
    const old = c._v;
    const sp = c.querySelectorAll('span');      // up, dn, fu, fd
    c._v = v;
    if (!anim || !old) { sp[0].textContent = sp[1].textContent = sp[2].textContent = sp[3].textContent = v; c.classList.remove('go'); return; }
    sp[0].textContent = v; sp[1].textContent = old; sp[2].textContent = old; sp[3].textContent = v;
    c.classList.remove('go'); void c.offsetWidth; c.classList.add('go');
    clearTimeout(c._t);
    c._t = setTimeout(() => { sp[1].textContent = v; sp[2].textContent = v; c.classList.remove('go'); }, 620);
  }
  function drawFlip(fb) {
    // 카드 폭 = 높이 × 1.2 (시·분), 초 카드는 0.62배
    const fh = Math.floor(Math.min(fb.h * 0.82, fb.w / (1.2 * 2 + 1.2 * 0.62 + 0.5)));
    const row = document.createElement('div');
    row.className = 'fl-row';
    row.style.setProperty('--fh', fh + 'px');
    faceEl.appendChild(row);
    parts.fh = flipCard(); parts.fm = flipCard(); parts.fs = flipCard('sm');
    const colon = document.createElement('div'); colon.className = 'fl-col'; colon.innerHTML = '<i></i><i></i>';
    row.append(parts.fh, colon, parts.fm, parts.fs);
  }

  /* ---------- 시간 갱신 ---------- */
  function tick(force) {
    const now = new Date();
    const H = now.getHours(), M = now.getMinutes(), S = now.getSeconds(), ms = now.getMilliseconds();
    const secChanged = S !== lastSec;
    if (secChanged) {
      lastSec = S;
      if (!force) place();                       // 1초마다 자리 확인 (화면 내용·창 크기가 바뀐 경우)
      if (!shown) return;
      dateEl.textContent = `${now.getMonth() + 1}월 ${now.getDate()}일 ${WD[now.getDay()]}요일`;
    }
    if (HANDS.includes(theme) && parts.h) {
      const sf = TICK[theme] ? S : S + ms / 1000, mf = M + (S + ms / 1000) / 60, hf = (H % 12) + mf / 60;
      parts.h.setAttribute('transform', `rotate(${hf * 30} 100 100)`);
      parts.m.setAttribute('transform', `rotate(${mf * 6} 100 100)`);
      parts.s.setAttribute('transform', `rotate(${sf * 6} 100 100)`);
    } else if (theme === 'flip' && parts.fh) {
      if (secChanged) { setFlip(parts.fh, p2(H), !force); setFlip(parts.fm, p2(M), !force); setFlip(parts.fs, p2(S), !force); }
    }
  }

  function loop() {
    raf = 0;
    if (!shown || document.hidden) return;
    try { tick(false); } catch (e) { console.warn('[mg77] 벽시계 갱신 실패', e); }
    if (shown) raf = requestAnimationFrame(loop);
  }
  function start() { if (!raf && shown && !document.hidden) raf = requestAnimationFrame(loop); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  /* ---------- 시작 ---------- */
  function init() {
    // 화면을 다시 그릴 때마다 바로 자리 확인
    if (typeof App !== 'undefined' && typeof App.render === 'function') {
      const r0 = App.render;
      App.render = function (...a) {
        const out = r0.apply(this, a);
        try { place(); } catch (e) {}
        return out;
      };
    }
    window.addEventListener('resize', place);
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else { place(); start(); } });
    // 숨겨져 있는 동안(공간 부족·로그인 화면)에도 1초마다 다시 나올 수 있는지 확인
    setInterval(() => { if (!shown && !document.hidden) place(); }, 1000);
    place();
  }
  init();

  return { place, next };
})();
