(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const fmt = (t) => { t = Math.max(0, t || 0); return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; };
  const SONG = window.SONG;
  const audio = $('#audio');
  const body = document.body;

  let toastT;
  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 1700);
  }

  // ───── parse LRC: [mm:ss.xx]text · optional <mm:ss.xx>word tags · empty row = line end ─────
  const tm = (m, s) => +m * 60 + +s;
  const lines = [];
  for (const raw of SONG.lrc.split(/\r?\n/)) {
    const m = raw.match(/^\s*\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
    if (!m) continue;
    const t = tm(m[1], m[2]), text = m[3].trim();
    if (!text) { const p = lines[lines.length - 1]; if (p && p.end == null) p.end = t; continue; }
    const L = { t, end: null, words: [] };
    const re = /<(\d+):(\d+(?:\.\d+)?)>([^<]*)/g;
    let x;
    while ((x = re.exec(text))) {
      const s = x[3].trim();
      if (s) L.words.push({ t: tm(x[1], x[2]), text: s }); else if (L.words.length) L.end = tm(x[1], x[2]);
    }
    L.timed = L.words.length > 0;
    if (!L.timed) L.words = text.split(/\s+/).map((s) => ({ text: s }));
    L.text = L.words.map((q) => q.text).join(' ');
    lines.push(L);
  }
  lines.sort((a, b) => a.t - b.t);
  lines.forEach((L, i) => {
    const nx = lines[i + 1];
    let end = L.end != null ? L.end : L.t + clamp(L.text.length * 0.2 + 1, 2.5, 9);
    if (nx) end = Math.min(end, nx.t - 0.05);
    L.end = Math.max(end, L.t + 0.6);
    if (L.timed) {
      L.words.forEach((q, k) => { const n = L.words[k + 1]; q.e = Math.max(n ? n.t : L.end, q.t + 0.12); });
    } else { // spread words across the line by letters
      const span = (L.end - L.t) * 0.88, tot = L.words.reduce((s, q) => s + q.text.length + 1, 0);
      let acc = 0;
      L.words.forEach((q) => { const n = q.text.length + 1; q.t = L.t + (acc / tot) * span; q.e = L.t + ((acc + n) / tot) * span; acc += n; });
    }
  });

  const SHIFT_KEY = 'usseewa:shift';
  let shift = 0;
  try { const s = JSON.parse(localStorage.getItem(SHIFT_KEY)); if (s && s.src === SONG.lrc) shift = s.shift; } catch { /* ignore */ }

  function stateAt(t) {
    let a = -1;
    for (let i = 0; i < lines.length; i++) { if (lines[i].t <= t) a = i; else break; }
    const singing = a >= 0 && t < lines[a].end;
    return { a, singing, idx: singing ? a : a + 1 };
  }
  const dur = () => (isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0);

  // ───── lyric card ─────
  const prevEl = $('#lPrev'), curEl = $('#lCur'), nextEl = $('#lNext'), drops = $('#drops');
  function words(el, L) {
    el.textContent = '';
    if (!L) return;
    L.words.forEach((q, k) => {
      const s = document.createElement('span');
      s.className = 'w';
      s.textContent = q.text + (k < L.words.length - 1 ? ' ' : '');
      q.el = s; q.state = ''; q.p = -1;
      el.appendChild(s);
    });
  }

  // ───── starfield: twinkling stars, slow drift, the odd shooting star ─────
  const Stars = (() => {
    const cv = $('#stars'), g = cv.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, dpr = 1, stars = [], shooters = [], last = performance.now(), energy = 0.4, energyT = 0.4;
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = cv.width = Math.max(1, Math.round(innerWidth * dpr));
      H = cv.height = Math.max(1, Math.round(innerHeight * dpr));
      const n = Math.round(clamp((innerWidth * innerHeight) / 2600, 120, 520));
      stars = Array.from({ length: n }, () => ({
        x: Math.random() * W, y: Math.random() * H, z: Math.random(),
        ph: Math.random() * 6.28, sp: 0.6 + Math.random() * 2.2,
        hue: Math.random() < 0.15 ? '255,80,110' : Math.random() < 0.3 ? '90,184,255' : '255,255,255',
      }));
    }
    function step(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      energy += (energyT - energy) * Math.min(1, dt * 1.5);
      const bg = g.createRadialGradient(W * 0.5, H * 1.1, 0, W * 0.5, H * 1.1, H * 1.3);
      bg.addColorStop(0, '#3a0a1c'); bg.addColorStop(0.45, '#160812'); bg.addColorStop(1, '#050509');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // faint milky band
      const band = g.createLinearGradient(0, H * 0.2, W, H * 0.8);
      band.addColorStop(0, 'rgba(255,59,92,0)'); band.addColorStop(0.5, `rgba(255,59,92,${0.05 + energy * 0.04})`); band.addColorStop(1, 'rgba(255,59,92,0)');
      g.fillStyle = band; g.fillRect(0, 0, W, H);
      const drift = reduced ? 0 : (3 + energy * 6) * dpr * dt;
      for (const s of stars) {
        s.x -= drift * (0.3 + s.z); if (s.x < 0) s.x += W;
        const tw = 0.55 + 0.45 * Math.sin(now / 1000 * s.sp + s.ph);
        const r = (0.4 + s.z * 1.3) * dpr;
        g.fillStyle = `rgba(${s.hue},${(0.25 + s.z * 0.6) * tw * (0.75 + energy * 0.35)})`;
        g.beginPath(); g.arc(s.x, s.y, r, 0, 6.283); g.fill();
      }
      if (!reduced && Math.random() < dt * (0.08 + energy * 0.25)) {
        const a = Math.PI * (0.12 + Math.random() * 0.12);
        shooters.push({ x: Math.random() * W * 0.8 + W * 0.2, y: Math.random() * H * 0.4, vx: -Math.cos(a) * 900 * dpr, vy: Math.sin(a) * 900 * dpr, life: 1 });
      }
      shooters = shooters.filter((s) => s.life > 0);
      for (const s of shooters) {
        s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt * 1.4;
        const tail = g.createLinearGradient(s.x, s.y, s.x - s.vx * 0.12, s.y - s.vy * 0.12);
        tail.addColorStop(0, `rgba(255,120,140,${s.life})`); tail.addColorStop(1, 'rgba(255,120,140,0)');
        g.strokeStyle = tail; g.lineWidth = 2 * dpr; g.lineCap = 'round';
        g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 0.12, s.y - s.vy * 0.12); g.stroke();
      }
      requestAnimationFrame(step);
    }
    resize();
    let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 120); });
    requestAnimationFrame(step);
    return { energy(v) { energyT = v; } };
  })();
  const paper = $('#paper'), lbar = $('#lbar');
  const swap = (el) => { el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap'); };

  // all-lyrics menu
  const list = $('#menuList');
  const items = lines.map((L, i) => {
    const li = document.createElement('li');
    const t = document.createElement('span'); t.className = 't';
    const x = document.createElement('span'); x.textContent = L.text;
    li.append(t, x);
    li.addEventListener('click', () => { jump(i); if (innerWidth < 1150) setMenu(false); });
    list.appendChild(li);
    L.tEl = t;
    return li;
  });
  const refreshTimes = () => lines.forEach((L) => { L.tEl.textContent = fmt(L.t + shift); });
  refreshTimes();
  const menuOpen = () => body.classList.contains('menu-open');
  const scrollMenu = (i, behavior = 'smooth') => { const li = items[i]; if (li) list.scrollTo({ top: li.offsetTop - list.clientHeight * 0.38, behavior }); };
  function setMenu(open) {
    body.classList.toggle('menu-open', open);
    $('#btnList').setAttribute('aria-expanded', String(open));
    $('#menu').setAttribute('aria-hidden', String(!open));
    if (open) requestAnimationFrame(() => scrollMenu(shown, 'auto'));
  }
  $('#btnList').addEventListener('click', () => setMenu(!menuOpen()));
  $('#btnMenuClose').addEventListener('click', () => setMenu(false));


  // ───── frame loop ─────
  let shown = -2, wasSinging = null, dragging = false;
  const seek = $('#seek'), timeEl = $('#time');

  function frame() {
    const t = audio.currentTime - shift;
    const st = stateAt(t);
    if (st.idx !== shown) {
      shown = st.idx;
      prevEl.textContent = lines[shown - 1] ? lines[shown - 1].text : '';
      words(curEl, lines[shown]);
      swap(curEl);
      if (lines[shown] && /ussee/i.test(lines[shown].text) && !audio.paused) { paper.classList.remove('punch'); void paper.offsetWidth; paper.classList.add('punch'); }
      nextEl.textContent = lines[shown + 1] ? lines[shown + 1].text : '';
      items.forEach((li, i) => li.classList.toggle('on', i === shown));
      if (menuOpen()) scrollMenu(shown);
    }
    if (st.singing !== wasSinging) { wasSinging = st.singing; curEl.classList.toggle('wait', !st.singing); }

    const L = lines[shown];
    if (L) {
      for (const q of L.words) {
        const p = clamp((t - q.t) / (q.e - q.t), 0, 1);
        if (p !== q.p) { q.p = p; q.el.style.setProperty('--p', p.toFixed(3)); }
        const s = p >= 1 ? 'inked' : p > 0 ? 'on' : '';
        if (s !== q.state) { q.state = s; q.el.className = 'w' + (s ? ' ' + s : ''); }
      }
      lbar.style.setProperty('--lp', clamp((t - L.t) / (L.end - L.t), 0, 1).toFixed(3));
    }
    const singingNow = st.singing && !audio.paused;
    paper.style.setProperty('--glow-k', singingNow ? '1' : '0');
    Stars.energy(audio.paused ? 0.2 : singingNow ? 1 : 0.5);

    // countdown dots before a line that follows a pause
    const gapStart = st.a >= 0 ? lines[st.a].end : 0;
    const left = L ? L.t - t : 0;
    const counting = !st.singing && L && left > 0 && left <= 3 && L.t - gapStart >= 3;
    drops.classList.toggle('show', !!counting);
    if (counting) [...drops.children].forEach((d, k) => d.classList.toggle('on', left <= 3 - k));

    const D = dur(), f = D ? clamp(audio.currentTime / D, 0, 1) : 0;
    if (!dragging) seek.value = Math.round(f * 1000);
    timeEl.textContent = `${fmt(audio.currentTime)} / ${fmt(D)}`;
    requestAnimationFrame(frame);
  }

  // ───── controls ─────
  const play = () => audio.play().catch(() => toast('Press play to start'));
  const toggle = () => (audio.paused ? play() : audio.pause());
  function jump(i) {
    const L = lines[clamp(i, 0, lines.length - 1)]; if (!L) return;
    audio.currentTime = Math.max(0, L.t + shift - 0.8);
    if (audio.paused) play();
  }
  function prevLine() { const t = audio.currentTime - shift, st = stateAt(t); jump(st.a < 0 ? 0 : t - lines[st.a].t > 1.6 ? st.a : st.a - 1); }
  function nextLine() { const st = stateAt(audio.currentTime - shift); if (st.a + 1 < lines.length) jump(st.a + 1); }

  seek.addEventListener('pointerdown', () => { dragging = true; });
  addEventListener('pointerup', () => { dragging = false; });
  seek.addEventListener('input', () => { if (dur()) audio.currentTime = (seek.value / 1000) * dur(); });
  $('#vol').addEventListener('input', (e) => { audio.volume = +e.target.value; });
  $('#btnPlay').addEventListener('click', toggle);
  $('#bPrev').addEventListener('click', prevLine);
  $('#bNext').addEventListener('click', nextLine);
  $('#btnStart').addEventListener('click', () => { audio.currentTime = 0; play(); });
  $('#btnAgain').addEventListener('click', () => { audio.currentTime = 0; play(); });
  const toggleFull = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); };
  $('#btnFull').addEventListener('click', toggleFull);

  audio.addEventListener('play', () => { body.classList.add('playing'); $('#open').classList.remove('show'); $('#close').classList.remove('show'); });
  audio.addEventListener('pause', () => body.classList.remove('playing'));
  audio.addEventListener('ended', () => $('#close').classList.add('show'));
  audio.addEventListener('error', () => {
    if (!audio.getAttribute('src')) return;
    $('#open').classList.remove('show'); const m = $('#missing'); m.hidden = false; m.classList.add('show');
  });

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === ' ' || k === 'k' || k === 'K') toggle();
    else if (k === 'ArrowUp') prevLine();
    else if (k === 'ArrowDown') nextLine();
    else if (k === 'ArrowLeft') audio.currentTime = Math.max(0, audio.currentTime - 5);
    else if (k === 'ArrowRight') audio.currentTime = Math.min(dur(), audio.currentTime + 5);
    else if (k === 'l' || k === 'L') setMenu(!menuOpen());
    else if (k === 'f' || k === 'F') toggleFull();
    else if (k === 'Escape') setMenu(false);
    else if (k === '-' || k === '=') {
      shift = Math.round((shift + (k === '=' ? 0.1 : -0.1)) * 10) / 10;
      try { localStorage.setItem(SHIFT_KEY, JSON.stringify({ src: SONG.lrc, shift })); } catch { /* ignore */ }
      refreshTimes(); shown = -2;
      toast(shift === 0 ? 'Lyrics timing reset' : `Lyrics ${shift > 0 ? 'later' : 'earlier'} by ${Math.abs(shift).toFixed(1)}s`);
    } else return;
    e.preventDefault();
  });

  function load(file) {
    if (!file) return;
    audio.src = URL.createObjectURL(file);
    const m = $('#missing'); m.hidden = true; m.classList.remove('show');
    $('#open').classList.add('show');
  }
  $('#pick').addEventListener('change', (e) => load(e.target.files[0]));
  addEventListener('dragover', (e) => { e.preventDefault(); body.classList.add('dragging'); });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) body.classList.remove('dragging'); });
  addEventListener('drop', (e) => { e.preventDefault(); body.classList.remove('dragging'); load(e.dataTransfer.files[0]); });

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: SONG.title, artist: SONG.artist });
      navigator.mediaSession.setActionHandler('previoustrack', prevLine);
      navigator.mediaSession.setActionHandler('nexttrack', nextLine);
    } catch { /* unsupported */ }
  }

  $('#title').textContent = $('#openTitle').textContent = SONG.title;
  $('#artist').textContent = $('#openArtist').textContent = SONG.artist;
  document.title = `${SONG.title} — ${SONG.artist} · Karaoke`;
  if (innerWidth >= 1150) setMenu(true);
  audio.src = encodeURIComponent(SONG.audio);
  requestAnimationFrame(frame);
})();
