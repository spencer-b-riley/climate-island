/* Bobo's City – main game flow.
   Screens: title → intro → 12 choices (with payoffs, and lessons after every 3) → ending → takeaways.
   Menu tabs: Play, My Games, Achievements, Privacy. */

(() => {
  'use strict';

  const START_T = 1.0;                   // the city's temperature (°C above the old normal)
  const PAYOFF_T = -0.03;                // reward when a green choice "comes back" 2 turns later
  const LOSE_T = 2.5;                    // this hot at the end = the island overheated (the game still goes on to the last choice)
  const PAYOFF_DELAY = 2;
  // It's never too late: after a lot of warming (over +1.5 °C), 3 or more green choices in a row
  // cool the city down a little (but only back to +1.5 °C: the rest is up to the rewards)
  const STREAK_T = -0.05, STREAK_FROM = 1.5;
  // Every extra car trip (after choosing the car for school) warms the city a tiny bit, but never
  // enough to make the player lose: at most +0.06 °C per game, and never close to the overheat line
  const CAR_T = 0.02, CAR_MAX = 0.06;
  const TURNS = CHOICES.length;          // 12
  const MIN_T = 1.0;                     // the planet is already about 1 °C warmer today
  const GAMES_PER_PAGE = 4;
  // How Bobo looks when each situation appears
  const REACT = { school: 'think', lights: 'think', bottle: 'hot', toy: 'sad', hot: 'hot', cold: 'cold', shower: 'think',
    party: 'yay', jacket: 'think', trip: 'yay', food: 'yay', litter: 'scared' };
  // Climate levels: below +1.3 °C, +1.7, +2.2, above
  const levelOf = (temp) => (temp < 1.3 ? 0 : temp < 1.7 ? 1 : temp < 2.2 ? 2 : 3);
  const RAIN_CHANCE = [0.12, 0.2, 0.3, 0.42];   // hotter = wilder weather

  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round2 = (v) => Math.round(v * 100) / 100;

  let store = Store.load();
  let lang = I18N[store.settings.lang] ? store.settings.lang : detectLang();
  let rerender = () => {};   // redraws the current screen (used when the language changes)
  let G = null;              // the game in progress
  let scene = null;
  let gamesPage = 0;

  function detectLang() {
    const l = (navigator.language || 'en').slice(0, 2).toLowerCase();
    return I18N[l] ? l : 'en';
  }

  /* ── text helpers ── */
  function fmt(s, vars = {}) {
    return String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  }
  const t = (key, vars) => esc(fmt(I18N[lang].ui[key] ?? I18N.en.ui[key] ?? key, vars));
  const L = () => I18N[lang];
  const ct = (idx, key) => esc(L().choices[idx][key]);
  // speech bubble (plain text, no HTML); screen readers hear it too (the bubble itself is a drawing)
  const sayLine = (fn) => {
    if (!scene) return;
    const text = fn(L().say);
    scene.say(text);
    const sr = document.getElementById('srSay');
    if (sr && text) sr.textContent = text;
  };
  // a phone (a small touch screen): it doesn't need the "Play on your phone" QR code
  const onPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
  // +1.35 °C (with the right decimal comma for each language). Two decimals everywhere, like the changes
  // (+0.35 °C, −0.03 °C), so the numbers on screen always add up and even a small reward shows
  const deg = (v, digits = 2) => `+${v.toFixed(digits).replace('.', lang === 'en' ? '.' : ',')} °C`;
  const degDelta = (d) => `${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d).toFixed(2).replace('.', lang === 'en' ? '.' : ',')} °C`;

  /* ── screen + chrome ── */
  function setScreen(html, { tab = null, home = false, brand = true } = {}) {
    document.documentElement.dataset.time = 'day';
    $('#screen').innerHTML = html;
    const tabs = $('#tabs');
    tabs.hidden = !tab;
    if (tab) renderTabs(tab);
    $('#homeBtn').hidden = !home;
    $('#infoBtn').hidden = tab !== 'title';   // (phones: the credits sit behind this "i", style.css)
    $('#brand').hidden = !brand;
    requestAnimationFrame(syncHorizon);
  }

  /* Line the page's sky/sea background up with the city drawing's horizon,
     so the sea "outside" the game sits at exactly the same level as inside. */
  function syncHorizon() {
    const svg = $('#screen svg.scene-main');
    if (!svg) return; // screens without the city keep the last horizon
    // Where the drawing sits on screen (worked out from its box, so the camera's sideways
    // slide on phones doesn't move the far-away sky: the sun and moon stay put)
    // (zoomed in, the drawing is bigger than the screen: data-view is the part the camera shows when at rest)
    const view = svg.dataset.view && svg.dataset.view.split(' ').map(Number);
    const box = svg.parentElement.getBoundingClientRect();
    const vb = view ? { x: view[0], y: view[1], width: view[2], height: view[3] } : svg.viewBox.baseVal;
    if (!box.width || !box.height) return;
    // (the camera's box reaches down behind the text card, so it doesn't change when the card does)
    const boxH = view && +svg.dataset.refh || box.height;
    const k = Math.min(box.width / vb.width, boxH / vb.height);
    const ctm = { a: k, d: k, e: box.left + (box.width - vb.width * k) / 2 - vb.x * k, f: box.top + (boxH - vb.height * k) / 2 - vb.y * k };
    const y = (v) => Math.round(ctm.f + ctm.d * v) + 'px';
    const root = document.documentElement.style;
    root.setProperty('--sky-top', y(0));
    root.setProperty('--horizon', y(285));
    root.setProperty('--deep', y(500));
    root.setProperty('--abyss', y(900));
    root.setProperty('--cloud-base', y(225));
    // city units -> screen pixels, so HTML layers (sun, moon) line up with the drawing
    root.setProperty('--u', ctm.a.toFixed(4) + 'px');
    root.setProperty('--ox', ctm.e.toFixed(1) + 'px');
    root.setProperty('--oy', ctm.f.toFixed(1) + 'px');
    root.setProperty('--view-top', y(vb.y));   // (the top of what the camera shows: the sun and moon sit just below it)
  }
  const horizonWatcher = new ResizeObserver(() => syncHorizon());
  document.addEventListener('scenezoom', () => syncHorizon());
  horizonWatcher.observe(document.getElementById('screen'));
  function watchScene(el) {
    horizonWatcher.disconnect();
    horizonWatcher.observe(document.getElementById('screen'));
    horizonWatcher.observe(el);
    syncHorizon();
  }

  function renderTabs(active) {
    const items = [['title', 'gamepad', 'tabPlay'], ['games', 'scroll', 'tabGames'], ['ach', 'trophy', 'tabAch'], ['privacy', 'lock', 'tabPrivacy']];
    $('#tabs').innerHTML = items.map(([id, emo, key]) =>
      `<button data-action="tab" data-tab="${id}" ${id === active ? 'aria-current="page"' : ''}><span class="ti">${Icon(emo)}</span>${t(key)}</button>`).join('');
  }

  function updateChrome() {
    document.documentElement.lang = lang;
    $('#langSel').value = lang;
    $('#langSel').setAttribute('aria-label', I18N[lang].ui.language);
    $('#langSel').title = I18N[lang].ui.language;
    for (const o of $('#langSel').options) o.title = I18N[o.value].label;
    const music = $('#musicBtn'), sfx = $('#sfxBtn');
    music.setAttribute('aria-pressed', String(store.settings.music));
    music.setAttribute('aria-label', I18N[lang].ui.music); music.title = I18N[lang].ui.music;
    sfx.setAttribute('aria-pressed', String(store.settings.sfx));
    sfx.innerHTML = Icon(store.settings.sfx ? 'sound' : 'mute');
    music.innerHTML = Icon('music');
    $('#homeBtn').innerHTML = Icon('home');
    $('#brand').innerHTML = `${Icon('monkey')} Bobo’s City`;
    sfx.setAttribute('aria-label', I18N[lang].ui.sound); sfx.title = I18N[lang].ui.sound;
    $('#homeBtn').setAttribute('aria-label', I18N[lang].ui.home); $('#homeBtn').title = I18N[lang].ui.home;
    $('#setBtn').innerHTML = Icon('gear');
    $('#setBtn').setAttribute('aria-label', I18N[lang].ui.settings); $('#setBtn').title = I18N[lang].ui.settings;
    $('#infoBtn').innerHTML = Icon('info');
    $('#infoBtn').setAttribute('aria-label', I18N[lang].ui.about); $('#infoBtn').title = I18N[lang].ui.about;
  }

  function setLang(l) {
    if (!I18N[l] || l === lang) return;
    lang = l;
    store.settings.lang = l;
    Store.save(store);
    if (G) G.langs.add(l);
    updateChrome();
    rerender();
  }

  /* ── modal + toast ── */
  function modal(html) {
    const m = $('#modal');
    m.innerHTML = `<div class="modal-back" data-action="modalBack"><div class="panel" role="dialog" aria-modal="true">${html}</div></div>`;
    m.hidden = false;
    const btn = m.querySelector('button');
    if (btn) btn.focus();
  }
  function closeModal() {
    $('#modal').hidden = true;
    $('#modal').innerHTML = '';
    modalResolve = null;
  }
  let modalResolve = null;
  function confirmBox(text) {
    return new Promise((resolve) => {
      // (the safe answer is the big button and has the focus, so a quick tap never quits or deletes by mistake)
      modal(`<p class="intro-text">${text}</p><div class="row">
        <button class="btn primary" data-action="confirmNo">${t('no')}</button>
        <button class="btn ghost" data-action="confirmYes">${t('yes')}</button></div>`);
      modalResolve = resolve;
    });
  }
  /* Settings: music, sound effects and the lessons (turning the lessons off isn't recommended, so it asks first) */
  function renderSettings() {
    const row = (action, label, on, note = '') => `<button class="set-row" data-action="${action}" role="switch" aria-checked="${on}">
      <span class="set-label">${label}${note ? `<small>${note}</small>` : ''}</span>
      <span class="switch" aria-hidden="true"><i></i></span><span class="set-state">${on ? t('on') : t('off')}</span></button>`;
    modal(`<h2>${Icon('gear')} ${t('settings')}</h2>
      <div class="set-list">
        ${row('setMusic', `${Icon('music')} ${t('music')}`, store.settings.music)}
        ${row('setSfx', `${Icon('sound')} ${t('sound')}`, store.settings.sfx)}
        ${row('setLessons', `${Icon('book')} ${t('lessonsSet')} <em class="rec">${t('recommended')}</em>`, lessonsOn(), t('lessonsNote'))}
      </div>
      <button class="btn primary" data-action="closeModal">${t('close')}</button>`);
  }
  function toast(icon, title, sub = '', long = false) {
    const el = document.createElement('div');
    el.className = 'toast' + (long ? ' long' : '');
    el.innerHTML = `<span class="emo">${Icon(icon)}</span><div>${title}${sub ? `<small>${sub}</small>` : ''}</div>`;
    const hud = $('.hud');   // (in a game: below the thermometer, so a toast never hides the temperature changing)
    $('#toasts').style.top = (hud ? Math.round(hud.getBoundingClientRect().bottom + 8) : 60) + 'px';
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), long ? 7300 : 3300);
  }

  /* ── achievements ── */
  function unlock(id) {
    if (store.ach[id]) return false;
    store.ach[id] = Date.now();
    Store.save(store);
    return true;
  }
  const achName = (id) => esc(L().ach[id][0]);
  const achIcon = (id) => ACHIEVEMENTS.find((a) => a.id === id).icon;
  function unlockWithToast(id) {
    if (!unlock(id)) return;
    toast(achIcon(id), t('newAch'), achName(id));
    Sound.play('achieve');
  }

  /* ═════════════════════ MENU SCREENS ═════════════════════ */

  let titleScene = null, starting = false;
  // The credits sit in the top left corner, beside the round buttons. On a narrow phone they wrap onto more lines,
  // so the logo moves down just enough that they never overlap (measured, so it fits every width and language).
  function fitCredits() {
    const c = $('.credits'), logo = $('.title-screen .logo');
    if (!c || !logo) return;
    logo.style.marginTop = '';
    const overlap = Math.ceil(c.getBoundingClientRect().bottom + 6 - logo.getBoundingClientRect().top);
    if (overlap > 0) logo.style.marginTop = overlap + 'px';
  }
  window.addEventListener('resize', fitCredits);

  function renderTitle() {
    rerender = renderTitle;
    G = null;
    setScreen(`
      <section class="screen title-screen">
        <h1 class="logo"><span class="w1">Bobo’s</span> <span class="w2">City</span></h1>
        <p class="subtitle">${t('subtitle')}</p>
        <div class="title-scene" id="titleScene" aria-hidden="true"></div>
        <div class="title-actions">
          <button class="btn primary big" data-action="play">${Icon('play')} ${t('play')}</button>
          <div class="lang-chips">${Object.keys(I18N).map((k) =>
            `<button data-action="setLang" data-lang="${k}" aria-pressed="${k === lang}">${I18N[k].label}</button>`).join('')}</div>
          ${onPhone() ? '' : `<button class="btn ghost small" data-action="qr">${Icon('phone')} ${t('phone')}</button>`}
        </div>
        <p class="credits">${t('credits')}</p>
      </section>`, { tab: 'title', brand: false });
    const s = Scene.create($('#titleScene'));
    s.setStats(START_T);
    s.showcase();
    s.calm();          // a calm title screen: just a few birds
    s.titleShow();     // …and Bobo playing around town (the camera follows him)
    titleScene = s;
    watchScene($('#titleScene'));
    fitCredits();
  }

  function renderGames() {
    rerender = renderGames;
    const games = store.games.slice().reverse();
    const pages = Math.max(1, Math.ceil(games.length / GAMES_PER_PAGE));
    gamesPage = clamp(gamesPage, 0, pages - 1);
    const list = games.slice(gamesPage * GAMES_PER_PAGE, (gamesPage + 1) * GAMES_PER_PAGE);
    const dateFmt = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    setScreen(`
      <section class="screen"><div class="panel wide">
        <h2>${t('gamesTitle')}</h2>
        <p class="muted small">${t('played', { n: store.games.length })} · ${Icon('lock')} ${t('savedLocal')}</p>
        ${games.length === 0 ? `<p class="intro-text">${Icon('monkey')} ${t('gamesEmpty')}</p><button class="btn primary" data-action="play">${Icon('play')} ${t('play')}</button>` : `
        <div class="game-list">${list.map((g) => {
          const e = ENDINGS[g.e] ? g.e : g.t >= LOSE_T ? 'overheated' : 'warming';   // (an ending that no longer exists: by its temperature)
          return `<div class="game-row"><span class="emo">${Icon(ENDINGS[e].icon)}</span>
            <div class="info"><b>${esc(L().endings[e][0])}</b><small>${esc(dateFmt.format(new Date(g.d)))}</small></div>
            <div class="mini">${Icon('thermo')} ${deg(g.t)}<br>${Icon('check')} ${g.g}/${TURNS}</div></div>`;
        }).join('')}</div>
        ${pages > 1 ? `<div class="pager"><button class="btn ghost small" data-action="pagePrev" ${gamesPage === 0 ? 'disabled' : ''} aria-label="${t('prev')}">${Icon('back')}</button>
          <span>${gamesPage + 1} / ${pages}</span>
          <button class="btn ghost small" data-action="pageNext" ${gamesPage >= pages - 1 ? 'disabled' : ''} aria-label="${t('next')}">${Icon('next')}</button></div>` : ''}
        <div class="row games-play"><button class="btn primary" data-action="play">${Icon('play')} ${t('play')}</button></div>`}
      </div></section>`, { tab: 'games' });
  }

  function renderAch() {
    rerender = renderAch;
    const got = ACHIEVEMENTS.filter((a) => store.ach[a.id]).length;
    setScreen(`
      <section class="screen"><div class="panel wide">
        <h2>${t('achTitle')}</h2>
        <p class="muted small">${t('achCount', { a: got, b: ACHIEVEMENTS.length })} · ${Icon('lock')} ${t('savedLocal')}</p>
        <div class="ach-grid">${ACHIEVEMENTS.map((a) => {
          const has = !!store.ach[a.id];
          const desc = esc(L().ach[a.id][1]);
          return `<div class="badge ${has ? 'got' : 'locked'}" title="${desc}">
            <span class="emo">${Icon(a.icon)}</span><b>${has ? '' : Icon('lock') + ' '}${achName(a.id)}</b><small>${desc}</small></div>`;
        }).join('')}</div>
      </div></section>`, { tab: 'ach' });
  }

  function renderPrivacy() {
    rerender = renderPrivacy;
    setScreen(`
      <section class="screen"><div class="panel wide privacy">
        <h2>${t('privTitle')}</h2>
        <p>${Icon('home')} ${t('priv1')}</p>
        <p>${Icon('no')} ${t('priv2')}</p>
        <p>${Icon('web')} ${t('priv3')}</p>
        <h3>${t('safeTitle')}</h3>
        <ul>${L().tips.map((tip, k) => `<li>${Icon(['secret', 'mask', 'adult', 'chat'][k])} ${esc(tip)}</li>`).join('')}</ul>
        <div class="row"><button class="btn danger small" data-action="deleteData">${Icon('trash')} ${t('del')}</button></div>
      </div></section>`, { tab: 'privacy' });
  }

  function showQR() {
    const url = location.href.split('#')[0];
    let svg = '';
    try {
      const qr = qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      svg = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    } catch (e) { svg = ''; }
    const local = /^(file:|https?:\/\/(localhost|127\.|\[::1\]|192\.168\.|10\.))/.test(url);
    modal(`<h2>${t('phone')}</h2><div class="qr">${svg}</div><p class="intro-text">${t('qrText')}</p>
      ${local ? `<p class="muted small">${t('qrLocal')}</p>` : `<p class="url">${esc(url)}</p>`}
      <button class="btn primary" data-action="closeModal">${t('close')}</button>`);
  }

  /* ═════════════════════ START A GAME ═════════════════════ */

  const shuffle = (arr) => {
    for (let k = arr.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [arr[k], arr[j]] = [arr[j], arr[k]]; }
    return arr;
  };

  function startGame() {
    // Getting to school always comes first and the birthday party comes later on (6th, 7th or 8th);
    // the others come in a random order every game.
    const party = CHOICES.findIndex((c) => c.id === 'party');
    const seq = [0, ...shuffle(CHOICES.map((_, k) => k).filter((k) => k !== 0 && k !== party))];
    seq.splice(5 + Math.floor(Math.random() * 3), 0, party);
    // Time of day only moves forward (morning → day → evening → night), like a real day.
    // When the next situation needs an earlier time (school is in the morning), a new day starts.
    const DAY = ['morning', 'day', 'evening', 'night'];
    let now = 0, days = 0;
    const times = [], newDay = [];
    seq.forEach((ci, turn) => {
      const ok = CHOICES[ci].times.map((tm) => DAY.indexOf(tm));
      const later = ok.filter((k) => k >= now);
      // (lunch is always on another day than school: if it would still be the first day, a new day starts)
      const fresh = turn > 0 && (!later.length || (CHOICES[ci].id === 'food' && days === 0));
      newDay.push(fresh);
      if (fresh) days++;
      now = turn === 0 ? Math.min(...ok) : !fresh ? Math.min(...later) : Math.min(...ok);
      times.push(DAY[now]);
      if (turn === 0) now = Math.max(now, 1);   // (school takes the morning: what comes next happens later in the day)
    });
    G = {
      seq, made: [], times, newDay, weather: [],
      // Super rare: a solar eclipse (about 1 game in 15), on a clear day from this turn on
      eclipseTurn: Math.random() < 1 / 15 ? 1 + Math.floor(Math.random() * 9) : -1, eclipseDone: false,
      temp: START_T, turn: 0, picks: [], order: [], payQueue: [],
      next: null, cardView: null, busy: false,
      ending: null, newAch: [], recapIdx: 0, lessonFrom: 0, lessonTo: 0, readSet: new Set(), langs: new Set([lang]),
      // (someone who has finished a game on this device before may skip the lessons; the first time they're read)
      playedBefore: store.games.length > 0 || !!store.ach.learner,
    };
    renderIntro();
  }

  function renderIntro() {
    rerender = renderIntro;
    setScreen(`
      <section class="screen"><div class="panel">
        <div class="big-emoji" aria-hidden="true">${Icon('monkey')}${Icon('city')}</div>
        <h2>${t('introTitle')}</h2>
        <p class="intro-text">${t('introText')}</p>
        <div class="meter-legend">
          <div><span>${Icon('thermo')}</span>${t('tempMeter')}</div>
        </div>
        <p class="intro-text">${t('introMeters')}</p>
        <button class="btn primary big" data-action="go">${t('go')} ${Icon('monkey')}</button>
      </div></section>`, { home: true });
  }

  /* ═════════════════════ THE GAME ═════════════════════ */

  function renderGame() {
    setScreen(`
      <section class="screen game" id="game">
        <div class="hud">
          <div class="dots" id="dots" aria-hidden="true">${'<span></span>'.repeat(TURNS)}</div>
          <div class="turn-txt" id="turnTxt"></div>
          <div class="meter thermo" id="mt" role="img"><span class="emo">${Icon('thermo')}</span>
            <div class="mcol"><small data-label="tempMeter"></small><div class="bar"><i></i></div></div><b>0</b></div>
        </div>
        <div class="scene-wrap" id="sceneWrap"></div>
        <div class="card" id="card" aria-live="polite"></div>
      </section>`, { home: true });
    scene = Scene.create($('#sceneWrap'));
    scene.setLines((key) => L().say[key] || '');
    scene.onCarTrip(carTrip);
    watchScene($('#sceneWrap'));
    labelHud();
    updateHud();
    rerender = () => { labelHud(); if (G.cardView) G.cardView(); };
  }

  function labelHud() {
    document.querySelectorAll('[data-label]').forEach((el) => { el.textContent = I18N[lang].ui[el.dataset.label]; });
    $('#mt').title = I18N[lang].ui.tempMeter;
    $('#mt').setAttribute('aria-label', `${I18N[lang].ui.tempMeter}: ${deg(G.temp)}`);
    $('#mt b').textContent = deg(G.temp).replace(' °C', '°');
  }

  // The thermometer follows the endings: cool blue up to the Climate Warrior line (+1.3 °C), then yellow warming
  // to orange (Warming Island, up to +2.0 °C), then orange to red at the overheat line. Never green: in this
  // game green means a good choice, and blue blended into yellow would pass through green.
  const WARRIOR_T = 1.3, HOT_T = 2.0;
  const BLUE = [79, 195, 247], YELLOW = [255, 210, 63], ORANGE = [255, 154, 60], RED = [255, 91, 74];
  const mix = (a, b, f) => `rgb(${a.map((v, n) => Math.round(v + (b[n] - v) * clamp(f, 0, 1))).join(', ')})`;
  function thermoColor(temp) {
    if (temp <= WARRIOR_T) return mix(BLUE, BLUE, 0);
    if (temp <= HOT_T) return mix(YELLOW, ORANGE, (temp - WARRIOR_T) / (HOT_T - WARRIOR_T));
    return mix(ORANGE, RED, (temp - HOT_T) / (LOSE_T - HOT_T));
  }
  // where a temperature sits on the bar: +0.8 °C = empty, +2.5 °C (the island overheats) = full
  const barPos = (temp) => +clamp((temp - 0.8) / (LOSE_T - 0.8) * 100, 0, 100).toFixed(1);

  function updateHud() {
    $('#mt .bar i').style.width = Math.max(4, barPos(G.temp)) + '%';
    $('#mt .bar i').style.backgroundColor = thermoColor(G.temp);
    const dots = $('#dots').children;
    for (let k = 0; k < TURNS; k++) {
      const pk = G.picks[G.seq[k]];
      dots[k].className = k < G.made.length ? (pk ? 'g' : 'b') : k === G.turn ? 'now' : '';
    }
    $('#turnTxt').textContent = `${Math.min(G.turn + 1, TURNS)}/${TURNS}`;
    scene.setStats(G.temp);
    labelHud();
  }

  function floatDelta(id, text, good) {
    const el = document.createElement('span');
    el.className = 'delta ' + (good ? 'up' : 'down');
    el.textContent = text;
    $('#' + id).appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }

  function applyDelta(dt) {
    const oldT = G.temp;
    G.temp = Math.max(MIN_T, round2(G.temp + dt));
    if (G.temp !== oldT) floatDelta('mt', degDelta(G.temp - oldT).replace(' °C', '°'), G.temp < oldT);
    updateHud();
    if (dt > 0) scene.droop(); else scene.jump();
    // the city just got warmer (and its weather wilder)
    if (levelOf(G.temp) > levelOf(oldT)) setTimeout(() => { if (G) toast('thermo', t('hotter')); }, 900);
  }

  const deltaChips = (dt) => `<div class="chips">
      <span class="chip ${dt <= 0 ? 'up' : 'down'}">${Icon('thermo')} ${degDelta(dt)}</span></div>`;

  // Bobo got into the car again: a little more CO₂ (see CAR_T)
  function carTrip() {
    if (!G || G.ending) return;
    const add = round2(Math.max(0, Math.min(CAR_T, CAR_MAX - (G.carHeat || 0), LOSE_T - 0.2 - G.temp)));
    if (add > 0) { G.carHeat = (G.carHeat || 0) + add; applyDelta(add); }
    toast('car', t('carTrip'), add > 0 ? degDelta(add) : '');
  }

  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  // While an animation plays, the card steps aside so the player can just watch.
  function cardWait() { G.cardView = () => {}; $('#card').classList.add('card-wait'); }
  function cardShow(view) { G.cardView = view; $('#card').classList.remove('card-wait'); view(); }

  function card(html) {
    const c = $('#card');
    c.innerHTML = html;
    c.style.animation = 'none';
    void c.offsetWidth;
    c.style.animation = '';
    c.scrollTop = 0;
  }

  /** Decides what happens next: a payoff, the next choice, or the ending. */
  function step() {
    const q = G.payQueue;
    if (q.length && q[0].due <= G.turn) return showPayoff(q.shift());
    if (G.turn < TURNS) return showChoice();
    if (q.length) return showPayoff(q.shift());
    finish();
  }

  async function showChoice() {
    const game = G, turn = G.turn, idx = G.seq[turn], ch = CHOICES[idx];
    if (G.order[idx] === undefined) G.order[idx] = Math.random() < 0.5; // good option first?
    // Weather: the hotter the city, the more rain and (when it's very hot) storms
    const lvl = levelOf(G.temp);
    const wet = turn > 0 && ch.id !== 'hot' && Math.random() < RAIN_CHANCE[lvl];
    G.weather[turn] = wet ? (lvl >= 3 ? 'storm' : 'rain') : 'clear';
    cardWait();
    sayLine(() => '');
    let from = turn > 0 ? G.times[turn - 1] : null;   // (the time of day in the city right now)
    if (turn === 1 && scene.atSchool()) {
      // the school day goes by first: Bobo goes in, the sun moves on, and school's out in the afternoon
      // (never at night). Bobo goes home right away (still in the afternoon: by bike, or dad picks him up),
      // and only then, if the next thing happens later (or on another day), time moves on again.
      await scene.schoolDay('day');
      if (G !== game) return;
      await scene.goHome();
      if (G !== game) return;
      from = 'day';
    }
    if (G.newDay[turn]) {
      // a new day: Bobo goes home to bed, the night goes by, and he comes out in the morning
      await Promise.race([scene.sleep(G.weather[turn]), wait(45000)]);
      if (G !== game) return;
      toast('sun', t('newDay'));
      from = 'morning';
    }
    const newSky = turn > 0 && (G.times[turn] !== from || (!G.newDay[turn] && G.weather[turn] !== G.weather[turn - 1]));
    scene.setTime(G.times[turn]);
    scene.setWeather(G.weather[turn]);
    if (G.weather[turn] === 'storm') Sound.play('storm');
    if (newSky) {             // the sky changes first (and finishes) before anything else moves…
      // (on a new day that goes on to something later in the day, like lunch, the morning goes by on the little
      // clock over Bobo's house while the sun moves on)
      const passing = G.newDay[turn] && G.times[turn] !== 'morning' ? scene.passTime(G.times[turn]) : null;
      await wait(Perf.tier === 'low' ? 1400 : 3000);
      if (passing) await passing;
      if (G !== game) return;
    }
    // …then Bobo goes to where the new situation happens (a long ride home plus TV time fits; the limit only
    // keeps the game going if something ever got stuck)…
    await Promise.race([scene.event(ch.id), wait(45000)]);
    if (G !== game) return;
    // …and only then the question appears
    scene.react(REACT[ch.id], 0);
    if (turn === 0) {
      sayLine((sy) => sy.hello);
      setTimeout(() => { if (G === game && G.turn === 0 && !G.made.length) sayLine((sy) => sy.choices[0][0]); }, 2200);
    } else sayLine((sy) => sy.choices[idx][0]);
    if (!G.eclipseDone && G.eclipseTurn >= 0 && turn >= G.eclipseTurn && G.times[turn] === 'day' && G.weather[turn] === 'clear') {
      G.eclipseDone = true;
      setTimeout(() => {
        if (G !== game || G.turn !== turn) return;
        scene.eclipse();   // (Bobo: "Whoa!"… and then the glasses go on)
        setTimeout(() => { if (G === game && G.turn === turn) sayLine((sy) => sy.eclipse); }, 2000);
        toast('moon', t('eclipseTitle'), t('eclipseTip'), true);
      }, 1600);
    }
    updateHud();
    cardShow(() => {
      const opts = [
        { good: true, txt: ct(idx, 'good'), emo: Icon(ch.good.icon) },
        { good: false, txt: ct(idx, 'bad'), emo: Icon(ch.bad.icon) },
      ];
      if (!G.order[idx]) opts.reverse();
      card(`
        <div class="card-head"><span class="pill">${t('turn', { n: turn + 1 })}</span><span class="topic">${ct(idx, 'topic')}</span></div>
        <p class="situation">${ct(idx, 'sit')}</p>
        <div class="choices">${opts.map((o) =>
          `<button class="choice-btn" data-action="pick" data-good="${o.good ? 1 : 0}"><span class="emo" aria-hidden="true">${o.emo}</span><span>${o.txt}</span></button>`).join('')}</div>`);
    });
    idleRestart();   // (Bobo only asks "are you still there?" once the player has had time to read the question)
  }

  async function pick(good) {
    if (G.busy || G.picks[G.seq[G.turn]] !== undefined) return;
    G.busy = true;
    const game = G, turn = G.turn, idx = G.seq[turn], ch = CHOICES[idx], d = good ? ch.good : ch.bad;
    G.picks[idx] = good;
    G.made.push(idx);
    // 1. the decision is made: the card steps aside
    cardWait();
    react0();
    Sound.play(good ? 'good' : 'bad');
    // 2. Bobo does it (bikes to school, takes the train, goes to the thrift store…)
    await Promise.race([scene.outcome(ch.id, good), wait(32000)]);   // (the longest, the toy delivery, takes about 19 s)
    if (G !== game) return;   // the player left the game meanwhile
    // the first choice decides how Bobo gets around town for the rest of the game
    if (ch.id === 'school') scene.setMode(good ? 'bike' : 'car');
    // 3. then the result: reaction, speech bubble, meters and the text card
    scene.react(good ? 'yay' : 'sad');
    sayLine((sy) => sy.choices[idx][good ? 1 : 2]);
    // a green streak (3 in a row) after a lot of warming cools the city down a little
    const n = G.made.length, prevGood = n > 2 && G.picks[G.made[n - 2]] && G.picks[G.made[n - 3]];
    const streak = good && prevGood && G.temp > STREAK_FROM;
    const dt = streak ? Math.max(STREAK_T, round2(STREAK_FROM - G.temp)) : d.t;
    applyDelta(dt);
    if (good) G.payQueue.push({ idx, due: turn + PAYOFF_DELAY });

    // After every 3 choices there's a short lesson break first (a few cards at a time, not all 12 at the end),
    // unless the lessons are turned off in the settings (then those 3 are simply left out).
    // Too hot doesn't end the game any more: the player makes all 12 choices and sees the whole island at the end.
    const lessonTime = G.made.length % LESSON_EVERY === 0;
    if (lessonTime && !lessonsOn()) G.lessonFrom = G.made.length;
    G.next = lessonTime && lessonsOn() ? () => { G.turn++; lessons(step); } : () => { G.turn++; step(); };
    if (G.temp >= LOSE_T && !G.overheatSaid) {
      G.overheatSaid = true;
      setTimeout(() => { if (G === game && !G.ending) toast('hot', t('overheatNow'), t('overheatTip'), true); }, 900);
    }
    cardShow(() => card(`
      <div class="card-head"><span class="pill">${t('turn', { n: turn + 1 })}</span><span class="topic">${ct(idx, 'topic')}</span></div>
      <div class="result"><span class="emo">${Icon(d.icon)}</span><p>${ct(idx, good ? 'resGood' : 'resBad')}</p></div>
      ${streak ? `<p class="note streak">${t('streak')}</p>` : ''}
      ${deltaChips(dt)}
      <div class="row end"><button class="btn primary" data-action="cont">${t('cont')} ${Icon('next')}</button></div>`));
    G.busy = false;
  }
  function react0() { sayLine(() => ''); scene.react(null); }

  async function showPayoff({ idx }) {
    const game = G, ch = CHOICES[idx];
    cardWait();
    sayLine(() => '');
    // (Bobo may come back from a trip first; then the camera glides over, the reward appears with its chime and
    // stays in the picture for a good moment, and the camera glides back to Bobo, see scene.js reveal)
    await Promise.race([scene.payoff(ch.id), wait(25000)]);
    if (G !== game) return;
    await wait(250);
    if (G !== game) return;
    scene.react('yay');
    sayLine((sy) => sy.choices[idx][3]);
    applyDelta(PAYOFF_T);
    G.next = step;
    cardShow(() => card(`
      <div class="card-head"><span class="pill">${G.turn < TURNS ? t('remember') : t('later')}</span><span class="topic">${ct(idx, 'topic')}</span></div>
      <div class="result"><span class="emo">${Icon(ch.good.icon)}</span><p>${ct(idx, 'payoff')}</p></div>
      <p class="because">${ct(idx, 'why')}</p>
      ${deltaChips(PAYOFF_T)}
      <div class="row end"><button class="btn primary" data-action="cont">${t('cont')} ${Icon('next')}</button></div>`));
  }

  /* ═════════════════════ ENDING ═════════════════════ */

  async function finish() {
    const game = G;
    const ending = G.temp >= LOSE_T ? 'overheated' : G.temp <= WARRIOR_T ? 'warrior' : G.temp <= HOT_T ? 'warming' : 'hot';
    if (ending === 'warrior' && !G.sawWhale) {
      // the sea is healthy, so a whale comes to say hello (the card waits so everyone can see it)
      G.sawWhale = true;
      G.next = null;
      cardWait();
      sayLine(() => '');
      scene.setTime('day');
      scene.setWeather('clear');
      await wait(600);
      if (G !== game) return;
      await scene.whale();   // (the camera glides out to sea, the whale comes up with a chime, and back to Bobo)
      if (G !== game) return;
      scene.react('yay');
      sayLine((sy) => sy.whale);
      await wait(2400);
      if (G !== game) return;
    }
    G.ending = ending;
    G.next = null;
    const greens = G.picks.filter(Boolean).length;
    store.games.push({ d: Date.now(), e: ending, t: G.temp, g: greens, c: G.made.length });
    Store.save(store);

    const earned = [];
    const check = (cond, id) => { if (cond && unlock(id)) earned.push(id); };
    check(true, 'first');
    check(ending === 'warrior', 'warrior');
    check(greens === TURNS, 'perfect');
    CHOICES.forEach((c, k) => check(G.picks[k] === true, CHOICE_ACH[c.id]));
    check(store.games.length >= 3, 'three');
    G.newAch = earned;

    // The whole island: the circle closes on Bobo and opens on the island from end to end (on phones the camera
    // was close up), so everyone sees how it has changed. The ending card is put in place in the dark.
    cardWait();
    sayLine(() => '');
    await wait(300);
    if (G !== game) return;
    const sceneMid = () => { const r = $('#sceneWrap').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, 0]; };
    await iris(() => {
      if (G !== game) return;
      $('#game').classList.add('ending');
      G.island = 'now';
      scene.overview(true);
      scene.setTime('day');
      scene.setWeather(endWeather());
      cardShow(endingView);
    }, scene.boboScreen(), sceneMid);
    if (G !== game) return;
    prepVideo();   // (the end video starts loading now, while the ending and the lessons are read)

    Sound.play(ending === 'warrior' ? 'win' : ending === 'warming' ? 'payoff' : 'lose');
    if (earned.length && !LOSS[ending]) setTimeout(() => Sound.play('achieve'), 900);   // (no jingle right after "Oh no!")
    if (ending === 'warrior') scene.react('yay', 0);
    else {
      scene.goHome().then(() => {
        if (!G || G.ending !== ending) return;
        scene.react({ warming: 'think', hot: 'hot', overheated: 'hot' }[ending], 0);
        sayLine((sy) => (ending === 'warming' ? '' : sy.heat));
      });
    }
  }
  const endWeather = () => (G.ending === 'hot' || G.ending === 'overheated' ? 'storm' : 'clear');
  // The island at the start of the game, or now (a button on the ending card, when it has changed)
  function islandAt(when) {
    if (!G || !G.ending || !scene) return;
    G.island = when;
    scene.setStats(when === 'start' ? START_T : G.temp);
    scene.setWeather(when === 'start' ? 'clear' : endWeather());
    document.querySelectorAll('#card [data-action="island"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.when === when)));
  }

  /* The videos (in English, with subtitles), which can always be skipped (Skip button or Escape): Bobo's welcome when
     Play is pressed (before he hurries home and the game starts), and the one at the very end, once per game, between
     the ending (and its lessons) and "what we can all do". Both use the same full-screen player; the end one can be
     watched again from a button on the last screen. */
  const VIDEOS = {
    intro: ['assets/video/intro.mp4', 'assets/video/intro.jpg'],
    ending: ['assets/video/ending.mp4', 'assets/video/ending.jpg'],
  };
  let videoBox = null, videoEnd = null;
  function prepVideo(which = 'ending') {
    if (!videoBox) {
      videoBox = document.createElement('div');
      videoBox.className = 'end-video';
      videoBox.hidden = true;
      videoBox.setAttribute('role', 'dialog');
      videoBox.setAttribute('aria-modal', 'true');
      videoBox.innerHTML = `<video playsinline preload="auto" controls
        controlslist="nodownload noplaybackrate" disablepictureinpicture></video>
        <button class="btn primary skip-video" data-action="skipVideo"></button>`;
      document.body.appendChild(videoBox);
    }
    const v = videoBox.querySelector('video');
    if (v.dataset.which !== which) {   // (it starts loading the right video now)
      v.dataset.which = which;
      [v.src, v.poster] = VIDEOS[which];
    }
  }
  // plays a video full screen; then() runs when it ends, is skipped (button or Escape), or can't play (offline)
  function playVideo(which, then) {
    prepVideo(which);
    const box = videoBox, v = box.querySelector('video'), skip = box.querySelector('.skip-video');
    box.setAttribute('aria-label', t('video'));
    skip.innerHTML = `${t('skip')} ${Icon('skip')}`;
    box.hidden = false;
    Sound.setMusic(false);   // (the video has its own sound)
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      videoEnd = null;
      v.removeEventListener('ended', end); v.removeEventListener('error', end);
      v.pause();
      box.hidden = true;
      try { v.currentTime = 0; } catch (e) { /* (not loaded yet) */ }
      Sound.setMusic(store.settings.music);
      then();
    };
    videoEnd = end;
    v.addEventListener('ended', end);
    v.addEventListener('error', end);   // (no video, e.g. offline: straight on)
    // (started right in the tap, so phones play it with sound; if a phone still says no, its play button shows)
    const pl = v.play();
    if (pl && pl.catch) pl.catch(() => {});
    skip.focus();
  }
  function endVideo(then) {
    if (!G || G.videoSeen) { then(); return; }
    G.videoSeen = true;
    const game = G;
    playVideo('ending', () => { if (G === game) then(); });
  }

  // The recap ("what did you learn") is read card by card. Only someone who has played a whole game on this device
  // before may skip it. (It can also be turned off completely in the settings, which isn't recommended.)
  const readOnce = () => !!(G && G.playedBefore);
  const lessonsOn = () => store.settings.lessons !== false;
  // Lessons come in small bites: after every 3 choices, the cards for those 3 (kids read a few at a time).
  // Whatever's left when the game ends comes at the end.
  const LESSON_EVERY = 3;
  const lessonsLeft = () => lessonsOn() && G.lessonFrom < G.made.length;
  function lessons(after) {
    G.lessonTo = G.made.length;
    G.recapIdx = G.lessonFrom;
    G.afterLesson = after;
    if (!G.ending) { scene.react('think', 0); sayLine((sy) => sy.lessonTime); }
    cardShow(recapView);
  }
  function lessonsDone() {
    G.lessonFrom = G.lessonTo;
    if (!lessonsLeft() && (G.ending || G.made.length >= TURNS)) unlockWithToast('learner');
    const after = G.afterLesson;
    G.afterLesson = null;
    if (!G.ending) { scene.react(null); sayLine(() => ''); }
    if (after) after();
  }
  // (the end video comes first, then what we can all do)
  const toTakeaways = () => endVideo(() => { G.cardView = takeawaysView; takeawaysView(); });

  // The endings that are a loss: their card stays calm (no yellow celebration strip next to "Oh no!")
  const LOSS = { hot: true, overheated: true };
  // (A player who has read the lessons once can play again right from the ending card; the first time,
  // the lessons come first, as the class wanted.)
  function endingView() {
    const e = G.ending, [title, text] = L().endings[e];
    const greens = G.picks.filter(Boolean).length;
    card(`
      <div class="end-top"><span class="end-emoji">${Icon(ENDINGS[e].icon)}</span><div>
        <h2>${esc(title)}</h2></div></div>
      <p class="end-text">${esc(fmt(text, { n: deg(G.temp).replace(/^\+| °C$/g, '') }))}</p>
      <p class="note">${t('tempNote')}</p>
      <div class="chips"><span class="chip">${Icon('thermo')} ${deg(G.temp)}</span><span class="chip">${Icon('check')} ${t('greenChoices', { n: greens })}</span></div>
      ${levelOf(G.temp) > levelOf(START_T) ? `<div class="island-cmp" role="group">${[['start', START_T], ['now', G.temp]].map(([k, v]) =>
        `<button class="chip" data-action="island" data-when="${k}" aria-pressed="${G.island === k}">${t(k === 'start' ? 'islandStart' : 'islandNow')} ${deg(v)}</button>`).join('')}</div>` : ''}
      ${G.newAch.length ? `<div class="new-ach${LOSS[e] ? ' calm' : ''}"><b>${LOSS[e] ? '' : Icon('trophy') + ' '}${t('newAch')}</b> ${G.newAch.map((id) =>
        G.newAch.length <= 2 ? `<span class="chip ach-chip">${Icon(achIcon(id))} ${achName(id)}</span>`
          : `<span class="ach-mini" title="${achName(id)}" aria-label="${achName(id)}">${Icon(achIcon(id))}</span>`).join('')}</div>` : ''}
      <div class="row">${lessonsLeft()
        ? `<button class="btn primary" data-action="recap">${Icon('book')} ${t('recapBtn')}</button>`
        : `<button class="btn primary" data-action="takeaways">${t('next')} ${Icon('next')}</button>`}
        ${readOnce() || !lessonsOn() ? `<button class="btn ghost" data-action="playAgain">${Icon('replay')} ${t('playAgain')}</button>` : ''}
      </div>`);
  }

  function recapView() {
    const from = G.lessonFrom, count = G.lessonTo - from;
    const pos = G.recapIdx, k = G.made[pos], good = G.picks[k], ch = CHOICES[k], read = G.readSet.has(pos);
    card(`
      <div class="recap">
        <div class="card-head"><span class="pill">${Icon('book')} ${pos - from + 1} / ${count}</span><span class="topic">${ct(k, 'topic')}</span>
          <span class="spacer"></span>${readOnce() ? `<button class="link-btn" data-action="lessonsDone">${t('skip')} ${Icon('skip')}</button>` : ''}</div>
        <p class="verdict ${good ? 'good' : 'bad'}">${good ? Icon('check') + ' ' + t('great') : Icon('think') + ' ' + t('couldBetter')}</p>
        <p>${t('youChose')} ${Icon(good ? ch.good.icon : ch.bad.icon)} ${ct(k, good ? 'good' : 'bad')}</p>
        <p>${ct(k, good ? 'recapGood' : 'recapBad')}</p>
        ${good ? '' : `<p><b>${t('better')}</b> ${Icon(ch.good.icon)} ${ct(k, 'good')}</p>`}
        <div class="fact"><b>${t('didYouKnow')}</b>${ct(k, 'fact')}</div>
        <div class="recap-nav">
          <button class="btn ghost small" data-action="recapPrev" ${pos === from ? 'disabled' : ''}>${Icon('back')} ${t('prev')}</button>
          <button class="read-check ${read ? 'on' : ''}" data-action="readIt" aria-pressed="${read}">${Icon(read ? 'check' : 'book')} ${t('readIt')}</button>
          <button class="btn primary small" data-action="recapNext" ${read || readOnce() ? '' : 'disabled'}>${t('next')} ${Icon('next')}</button>
        </div>
        ${read || readOnce() ? '' : `<p class="read-hint">${t('readHint')}</p>`}
      </div>`);
  }

  function takeawaysView() {
    card(`
      <h2 style="margin:0">${t('takeTitle')}</h2>
      <ul class="takeaways">${L().takeaways.map((tk, k) => `<li><span>${Icon(TAKEAWAY_ICONS[k])}</span>${esc(tk)}</li>`).join('')}</ul>
      <p class="note">${t('realNote')}</p>
      <div class="row">
        <button class="btn primary" data-action="playAgain">${Icon('replay')} ${t('playAgain')}</button>
        <button class="btn ghost" data-action="video" data-video="ending">${Icon('video')} ${t('watchEnd')}</button>
        <button class="btn ghost" data-action="menu">${Icon('home')} ${t('menu')}</button>
      </div>`);
  }

  /* ═════════════════════ SCREEN CHANGES ═════════════════════ */
  /* Like at the end of a cartoon: a dark circle closes in on Bobo (it pauses around him for a moment), the next
     screen is put in place in the dark, and the circle opens up again (on Bobo, if he's on the new screen).
     from / to: [x, y, size] on the screen (or a function giving that once the new screen is there); none = the middle. */
  // (drawn on a canvas: the graphics chip fills it almost for free, so the circle stays smooth on phones too)
  const irisEl = document.createElement('canvas');
  irisEl.className = 'iris';
  irisEl.hidden = true;
  document.body.appendChild(irisEl);
  const irisCtx = irisEl.getContext('2d');
  const IRIS_C = '#121826';
  let irisK = 1;
  function irisSize() {
    irisK = Math.min(devicePixelRatio || 1, 1.5);   // (a soft dark edge doesn't need every pixel)
    irisEl.width = Math.round(innerWidth * irisK);
    irisEl.height = Math.round(innerHeight * irisK);
  }
  function irisDraw(x, y, r) {
    irisCtx.globalCompositeOperation = 'source-over';
    irisCtx.fillStyle = IRIS_C;
    irisCtx.fillRect(0, 0, irisEl.width, irisEl.height);
    if (r <= 0) return;
    irisCtx.globalCompositeOperation = 'destination-out';
    irisCtx.beginPath();
    irisCtx.arc(x * irisK, y * irisK, r * irisK, 0, Math.PI * 2);
    irisCtx.fill();
  }
  function irisTo(x, y, r0, r1, ms) {
    return new Promise((done) => {
      const t0 = performance.now();
      const frame = (now) => {
        const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2;
        irisDraw(x, y, r0 + (r1 - r0) * e);
        if (k < 1) requestAnimationFrame(frame); else done();
      };
      requestAnimationFrame(frame);
    });
  }
  const frames = (n) => new Promise((done) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : done()); f(); });
  let irisBusy = false;
  // Leaving a finished game: the big text card steps aside first and the camera settles on Bobo, so the circle
  // closes on him (not on the text)
  let leaving = false;
  async function leaveGame(render, to = null) {
    if (leaving || irisBusy) return;
    leaving = true;
    try {
      const c = $('#card');
      if (c && scene && $('#game')) {
        c.classList.add('card-wait');
        await wait(280);
        c.style.display = 'none';   // (the city gets the whole screen and the camera glides to Bobo)
        await wait(700);
      }
      await iris(render, scene && $('#game') && scene.boboScreen(), to);
    } finally { leaving = false; }
  }
  async function iris(render, from = null, to = null) {
    if (irisBusy) return;
    irisBusy = true;
    irisSize();
    irisDraw(0, 0, 1e5);     // (fully open to start with)
    irisEl.hidden = false;   // (it also catches taps, so nothing gets pressed twice)
    try {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { render(); return; }
      const mid = () => [innerWidth / 2, innerHeight / 2, 0];
      const far = (x, y) => Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 4;
      const [x0, y0, h0] = from || mid();
      const ring = Math.max(60, (h0 || 0) * 0.95);             // (just around Bobo: all of him, head to feet)
      await irisTo(x0, y0, far(x0, y0), ring, 800);
      await wait(from ? 450 : 120);
      await irisTo(x0, y0, ring, 0, 280);
      irisDraw(0, 0, 0);
      render();
      await frames(2);                                         // (the new screen gets drawn in the dark…)
      await wait(300);                                         // (…and settles)
      const [x1, y1, h1] = (typeof to === 'function' ? to() : to) || mid();
      const ring1 = Math.max(60, (h1 || 0) * 0.95);
      await irisTo(x1, y1, 0, ring1, 280);
      await wait(to ? 300 : 80);
      await irisTo(x1, y1, ring1, far(x1, y1), 800);
    } finally {
      irisEl.hidden = true;
      irisBusy = false;
    }
  }

  /* ═════════════════════ INPUT ═════════════════════ */

  async function onAction(a, el) {
    switch (a) {
      case 'tab':
        ({ title: renderTitle, games: renderGames, ach: renderAch, privacy: renderPrivacy })[el.dataset.tab]();
        break;
      case 'play': {
        // Bobo hurries home and says "Let's go!", the circle closes in on him, and the game starts
        if (starting) break;
        starting = true;
        await new Promise((done) => playVideo('intro', done));   // (Bobo's welcome video first: it can be skipped)
        const ts = titleScene;
        if (ts) await Promise.race([ts.titleGo(L().say.letsGo), wait(4500)]);
        await iris(startGame, ts && ts.boboScreen());
        starting = false;
        break;
      }
      case 'setLang': setLang(el.dataset.lang); break;
      case 'qr': showQR(); break;
      case 'about': modal(`<h2>${t('about')}</h2><p class="intro-text">${t('credits')}</p>
        <button class="btn primary" data-action="closeModal">${t('close')}</button>`); break;
      case 'closeModal': closeModal(); break;
      case 'settings': renderSettings(); break;
      case 'setMusic': onAction('music'); renderSettings(); break;
      case 'setSfx': onAction('sfx'); renderSettings(); break;
      case 'setLessons':
        if (lessonsOn()) {
          // (not recommended: it asks first, and the safe answer is the big button)
          const off = await confirmBox(t('lessonsOffAsk'));
          if (off) store.settings.lessons = false;
        } else store.settings.lessons = true;
        Store.save(store);
        renderSettings();
        if (G && G.ending && G.cardView === endingView) endingView();   // (the ending card's buttons follow)
        break;
      case 'island': islandAt(el.dataset.when); break;
      case 'video': playVideo(el.dataset.video, () => { if (el.isConnected) el.focus(); }); break;
      case 'skipVideo': if (videoEnd) videoEnd(); break;
      case 'confirmYes': case 'confirmNo': {
        const r = modalResolve;
        closeModal();
        if (r) r(a === 'confirmYes');
        break;
      }
      case 'go': renderGame(); step(); break;
      case 'pick': pick(el.dataset.good === '1'); break;
      case 'cont': {
        const next = G && G.next;
        if (next) { G.next = null; next(); }
        break;
      }
      case 'recap': lessons(toTakeaways); break;
      case 'lessonsDone': lessonsDone(); break;
      case 'readIt': {
        G.readSet.add(G.recapIdx);
        el.classList.add('on');
        el.setAttribute('aria-pressed', 'true');
        el.innerHTML = `${Icon('check')} ${t('readIt')}`;
        const next = $('#card [data-action="recapNext"]'), hint = $('#card .read-hint');
        if (next) next.disabled = false;
        if (hint) hint.style.visibility = 'hidden';   // (keeps its space, so nothing moves under the finger)
        break;
      }
      case 'recapPrev': G.recapIdx = Math.max(G.lessonFrom, G.recapIdx - 1); recapView(); break;
      case 'recapNext':
        if (!G.readSet.has(G.recapIdx) && !readOnce()) break;   // (read it first: tick "I read this")
        if (G.recapIdx < G.lessonTo - 1) { G.recapIdx++; recapView(); }
        else lessonsDone();
        break;
      case 'takeaways': G.lessonFrom = G.made.length; toTakeaways(); break;
      case 'playAgain': leaveGame(startGame); break;
      case 'menu': leaveGame(renderTitle, () => titleScene && titleScene.boboScreen()); break;
      case 'home':
        if (G && !G.ending && $('#game')) {
          if (await confirmBox(t('quit'))) renderTitle();
        } else if (G && G.ending && $('#game')) leaveGame(renderTitle, () => titleScene && titleScene.boboScreen());
        else renderTitle();
        break;
      case 'pagePrev': gamesPage--; renderGames(); break;
      case 'pageNext': gamesPage++; renderGames(); break;
      case 'deleteData':
        if (await confirmBox(t('delConfirm'))) {
          store.games = [];
          // Achievements are only deleted if the player says yes to a second question.
          const alsoAch = Object.keys(store.ach).length > 0 && await confirmBox(t('delAchAsk'));
          if (alsoAch) store.ach = {};
          Store.save(store);
          toast('trash', alsoAch || !Object.keys(store.ach).length ? t('deleted') : t('deletedGames'));
          renderPrivacy();
        }
        break;
      case 'music':
        store.settings.music = !store.settings.music;
        Store.save(store);
        Sound.setMusic(store.settings.music);
        updateChrome();
        break;
      case 'sfx':
        store.settings.sfx = !store.settings.sfx;
        Store.save(store);
        Sound.setSfx(store.settings.sfx);
        updateChrome();
        break;
    }
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const a = el.dataset.action;
    if (a === 'modalBack') {
      if (e.target === el && !modalResolve) closeModal();
      return;
    }
    if (a !== 'pick') Sound.play('click');
    onAction(a, el);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && videoEnd) { videoEnd(); return; }
    if (e.key === 'Escape' && !$('#modal').hidden) {
      const r = modalResolve;
      closeModal();
      if (r) r(false);
    }
    // while a dialog is open, Tab only moves between its own buttons
    if (e.key === 'Tab' && !$('#modal').hidden) {
      const items = [...$('#modal').querySelectorAll('button, [href], input, select')].filter((el) => !el.disabled);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !$('#modal').contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !$('#modal').contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  });

  $('#langSel').addEventListener('change', (e) => setLang(e.target.value));

  // If nobody taps for a while during a question, Bobo asks if the player is still there
  // and asks for help (a different line each time). The first one comes 14 s after the question appears,
  // then one about every 15 s (kids may still be reading), and a reminder never talks over another bubble.
  const IDLE_FIRST = 14000;
  const readMs = (text) => clamp(1500 + text.length * 80, 3000, 7000);   // (as long as the bubble stays, see scene.say)
  let idleTimer = 0, lastIdle = -1, idleNext = IDLE_FIRST;
  function idleCheck() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      const waiting = G && !G.ending && scene && document.querySelector('#card:not(.card-wait) [data-good]');
      if (waiting && scene.speaking()) idleNext = 3000 + Math.random() * 2000;   // (someone's talking: try a bit later)
      else if (waiting) {
        const lines = L().say.idle;
        let k;
        do { k = Math.floor(Math.random() * lines.length); } while (lines.length > 1 && k === lastIdle);
        lastIdle = k;
        scene.react('think', 2600);
        scene.jump();
        scene.say(lines[k]);
        idleNext = readMs(lines[k]) + 9000 + Math.random() * 3000;
      } else idleNext = IDLE_FIRST;
      idleCheck();
    }, idleNext);
  }
  function idleRestart() { idleNext = IDLE_FIRST; idleCheck(); }
  ['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, idleRestart));
  idleCheck();

  // Browsers only allow sound after the first tap/click. On phones a finger touching the screen doesn't count yet,
  // only lifting it does, so the sound starts on the first of these that counts, and they stay until it really plays.
  const UNLOCK_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
  const firstTouch = (e) => {
    if (e.type === 'pointerdown' && e.pointerType !== 'mouse') return;
    Sound.unlock();
    if (store.settings.music) Sound.startMusic();
    if (Sound.running()) UNLOCK_EVENTS.forEach((ev) => window.removeEventListener(ev, firstTouch, true));
  };
  UNLOCK_EVENTS.forEach((ev) => window.addEventListener(ev, firstTouch, true));

  /* ── boot ── */
  Sound.setSfx(store.settings.sfx);
  if (!store.settings.music) Sound.setMusic(false);
  updateChrome();
  renderTitle();
})();
