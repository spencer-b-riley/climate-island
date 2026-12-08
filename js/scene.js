/* Bobo's City: a cartoon SVG city on an island that changes with every choice.
   Scene.create(container) returns an object with:
     setStats(temp)        – the climate look and Bobo's face (temperature in °C above normal)
     event(id)             – Bobo goes to where the situation happens (returns a Promise)
     outcome(id, good)     – plays what the choice does (returns a Promise)
     payoff(id)            – a reward 2 turns later (solar panels, wind turbines, a bike gang…)
     setTime(t)            – 'morning' | 'day' | 'evening' | 'night'
     setWeather(w)         – 'clear' | 'rain' | 'storm'
     react(kind, ms)       – Bobo's face: 'yay' | 'scared' | 'cold' | 'hot' | 'sad' | 'think'
     say(text, ms)         – speech bubble above Bobo
   Every part of the drawing has a data-k="name" so it can be shown/hidden.

   The city has three rows (back to front): the school + shops, the houses, and the road.
   Bobo walks between the back and the front through the little side street (x = 232), and is
   drawn behind the houses while in the back row, so nothing ever overlaps the wrong way. */

const Scene = (() => {
  let uid = 0;
  const NS = 'http://www.w3.org/2000/svg';
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sfx = (name) => { if (typeof Sound !== 'undefined') Sound.play(name); };
  // Further back in the city = smaller (y is where the feet are)
  const depthK = (y) => clamp(1 - (468 - y) * 0.0028, 0.55, 1.05);

  /* ── little drawing helpers ── */
  const item = (k, x, y, inner, cls = 'pop', hidden = true) =>
    `<g transform="translate(${x} ${y})"><g data-k="${k}" class="${cls}${hidden ? ' hide' : ''}">${inner}</g></g>`;

  // little z's floating up from an animal that's asleep (night only, see style.css); flip: inside a mirrored animal
  const zz = (x, y, size = 10, flip = false) => `<g class="zzz" transform="translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}">
      <text class="z1" font-size="${size}" font-weight="900" fill="#e8f0ff">z</text><text class="z2" x="${(size * 0.6).toFixed(1)}" y="${(-size * 0.65).toFixed(1)}" font-size="${(size * 0.8).toFixed(1)}" font-weight="900" fill="#e8f0ff">z</text></g>`;
  const fish = (color = '#ff8c42') => `
    <ellipse cx="0" cy="0" rx="14" ry="8" fill="${color}"/>
    <path d="M-12 0 L-24 -8 L-22 0 L-24 8Z" fill="${color}"/>
    <path d="M-2 -7 Q2 -13 6 -7" fill="${color}" stroke="#00000022"/>
    <g class="eye-open"><circle cx="7" cy="-2" r="2.6" fill="#fff"/><circle cx="7.6" cy="-2" r="1.4" fill="#23313f"/></g>
    <path class="eye-shut" d="M4.6 -2 q2.4 2.2 4.8 0" stroke="#23313f" stroke-width="1.3" fill="none" stroke-linecap="round"/>${zz(10, -10, 13)}`;

  const bottle = (x, y, r, sc = 1) => `
    <g transform="translate(${x} ${y}) rotate(${r}) scale(${sc})">
      <rect x="-5" y="-16" width="10" height="16" rx="3" fill="#a8e0f5" stroke="#4fb0d8" stroke-width="1.5"/>
      <rect x="-2.5" y="-21" width="5" height="5" rx="1" fill="#2f80ed"/>
      <rect x="-5" y="-11" width="10" height="4" fill="#ff6fa8" opacity=".8"/></g>`;

  const turtle = (x, y, s = 1) => `
    <g transform="translate(${x} ${y}) scale(${s})">
      <ellipse cx="-11" cy="5" rx="5" ry="3" fill="#8fd16a"/><ellipse cx="9" cy="6" rx="5" ry="3" fill="#8fd16a"/>
      <ellipse cx="17" cy="-2" rx="6" ry="5" fill="#8fd16a"/><circle cx="19" cy="-3" r="1.3" fill="#23313f"/>
      <ellipse cx="0" cy="0" rx="16" ry="10" fill="#4f9a3a"/>
      <path d="M-8 -4 l5 -4 h6 l5 4 l-5 4 h-6Z M-14 2 h6 M8 2 h6" stroke="#3d7a2c" stroke-width="1.6" fill="none"/></g>`;

  const flower = (x, y, c) => `
    <g transform="translate(${x} ${y})"><path d="M0 0 V-10" stroke="#3d9a2e" stroke-width="2"/>
      <circle cx="-3" cy="-12" r="3" fill="${c}"/><circle cx="3" cy="-12" r="3" fill="${c}"/>
      <circle cx="0" cy="-15" r="3" fill="${c}"/><circle cx="0" cy="-9.5" r="3" fill="${c}"/>
      <circle cx="0" cy="-12" r="2" fill="#ffd23f"/></g>`;

  const flies = (x, y) => `<g class="flies" transform="translate(${x} ${y})">${[[0, 0, 0], [10, -6, -0.3], [-8, -10, -0.6], [4, -14, -0.45]].map(([fx, fy, d], k) =>
    `<g transform="translate(${fx} ${fy})"><g class="fly-bug f${k % 2}" style="animation-delay:${d}s"><ellipse class="fwing" cx="-1.3" cy="-1.9" rx="2.1" ry="1.1" fill="#eef4f8" stroke="#9aa5b1" stroke-width=".3"/><ellipse class="fwing" cx="1.3" cy="-1.9" rx="2.1" ry="1.1" fill="#eef4f8" stroke="#9aa5b1" stroke-width=".3"/><ellipse rx="2.3" ry="1.6" fill="#2a2a2a"/></g></g>`).join('')}</g>`;
  // a fish that didn't make it in the too-warm sea (cartoon: belly up, x eye)
  const deadFish = (x, y, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-9 0 Q-2 6 6 2 L11 6 V-5 L6 -2 Q-2 -6 -9 0Z" fill="#b4bfb2" stroke="#6f7d6d" stroke-width="1"/><path d="M-6.4 -1.6 l2.4 2.4 M-4 -1.6 l-2.4 2.4" stroke="#3b4540" stroke-width="1"/></g>`;

  // simple repeatable "random" so every screen draws the same stars
  const rnd = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const STARS = `<svg viewBox="0 0 1200 300" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">${Array.from({ length: 70 }, (_, k) =>
    `<circle cx="${(rnd(k + 1) * 1200).toFixed(0)}" cy="${(rnd(k + 99) * 290).toFixed(0)}" r="${k % 3 ? 1.6 : 2.4}" fill="#fffbe8"/>`).join('')}</svg>`;

  // Seagull with flapping wings (faces right)
  /* Flapping wings: each wing is one shape that bends at the wrist. We morph it smoothly between
     a few poses (up, glide, down) with SVG <animate>, so the wing really flaps instead of just tilting. */
  const f1 = (v) => Math.round(v * 10) / 10;
  const wingD = ([wx, wy], [tx, ty], back = 6, tipBack = 4) => {
    const len = Math.hypot(tx - wx, ty - wy) || 1, dx = (tx - wx) / len, dy = (ty - wy) / len;
    const nx = dy, ny = -dx;   // the side the feathers trail to
    return `M2 -1 Q${f1(wx)} ${f1(wy)} ${f1(tx)} ${f1(ty)} L${f1(tx + nx * tipBack - dx * 2)} ${f1(ty + ny * tipBack - dy * 2)} Q${f1(wx + nx * back * 1.6)} ${f1(wy + ny * back * 1.6)} -5 2Z`;
  };
  const tipD = ([wx, wy], [tx, ty]) => {
    const len = Math.hypot(tx - wx, ty - wy) || 1, dx = (tx - wx) / len, dy = (ty - wy) / len, nx = dy, ny = -dx;
    return `M${f1(tx)} ${f1(ty)} L${f1(tx - dx * 7)} ${f1(ty - dy * 7)} L${f1(tx - dx * 6 + nx * 3)} ${f1(ty - dy * 6 + ny * 3)} L${f1(tx + nx * 3 - dx * 2)} ${f1(ty + ny * 3 - dy * 2)}Z`;
  };
  const morph = (fn, poses, seq, dur, times) => `<animate attributeName="d" dur="${dur}s" repeatCount="indefinite" calcMode="spline"
      values="${seq.map((k) => fn(...poses[k])).join(';')}" keyTimes="${times}" keySplines="${seq.slice(1).map(() => '.45 0 .55 1').join(';')}"/>`;
  /* Seagull wing poses: [wrist, tip]. A real wingbeat: a strong downstroke with the wing spread wide ('up' → 'down'),
     then a quick upstroke with the wing bent in at the wrist ('fold') so it slips back up. 'glide' = wings out, still. */
  const GULL_NEAR = { up: [[-6, -13], [-17, -27]], down: [[-7, 4], [-16, 17]], fold: [[-5, -9], [-23, -8]], glide: [[-10, -7], [-30, -6]] };
  const GULL_FAR = { up: [[-4, -13], [-13, -25]], down: [[-5, 2], [-12, 13]], fold: [[-3, -9], [-19, -9]], glide: [[-8, -8], [-25, -8]] };
  /* One flight pattern, like real gulls: a burst of wingbeats, then a long glide. The body rises a little on every
     downstroke (that's the wing pushing air down) and sinks slowly while gliding, nose up while flapping, a bit
     down while gliding. Every gull gets its own number of beats, speed and glide, so they never flap in step. */
  function gullPlan(flaps, period, glide) {
    const steps = [];   // [wing pose, time, body y, body tilt]
    let t = 0, y = 2.4;
    steps.push(['glide', 0, y, 3]);
    t += 0.2; steps.push(['up', t, y + 0.3, -2]);
    for (let n = 0; n < flaps; n++) {
      t += period * 0.55; y -= 1.5; steps.push(['down', t, y, -4]);
      t += period * 0.25; y += 0.5; steps.push(['fold', t, y, -3]);
      t += period * 0.2; y += 0.15; steps.push(['up', t, y, -2]);
    }
    t += 0.24; steps.push(['glide', t, y, 0]);
    t += glide; steps.push(['glide', t, 2.4, 3]);
    return { steps, dur: t };
  }
  const SPLINE = '.42 0 .58 1';
  const planAnim = (plan, attr, fmt, begin, extra = '') => {
    const { steps, dur } = plan;
    return `<animate${attr === 'd' ? '' : 'Transform'} attributeName="${attr === 'd' ? 'd' : 'transform'}"${extra} begin="${begin}s" dur="${dur.toFixed(2)}s" repeatCount="indefinite" calcMode="spline"
      values="${steps.map(fmt).join(';')}" keyTimes="${steps.map((st) => +(st[1] / dur).toFixed(4)).join(';')}" keySplines="${steps.slice(1).map(() => SPLINE).join(';')}"/>`;
  };
  const gullWing = (poses, fill, tipFill, stroke, plan, begin) => `<path d="${wingD(...poses.glide)}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width=".7"` : ''}>${planAnim(plan, 'd', (st) => wingD(...poses[st[0]]), begin)}</path>
      <path d="${tipD(...poses.glide)}" fill="${tipFill}">${planAnim(plan, 'd', (st) => tipD(...poses[st[0]]), begin)}</path>`;
  const gull = (plan, begin) => `<g class="gull"><g>
      ${planAnim(plan, 'translate', (st) => `0 ${st[2].toFixed(2)}`, begin, ' type="translate"')}${planAnim(plan, 'rotate', (st) => st[3], begin, ' type="rotate" additive="sum"')}
      ${gullWing(GULL_FAR, '#b9c2ca', '#3a3f47', null, plan, begin)}
      <path d="M-15 1 C-11 -3 2 -4.5 9 -2 C13 -0.5 14 1.5 11 2.6 C3 4.8 -8 4.2 -15 2.6 L-21 2Z" fill="#fff"/><path d="M-15 1.4 L-21 2 L-15 2.8Z" fill="#9aa3ad"/>
      <circle cx="10" cy="-2" r="3.4" fill="#fff"/><path d="M13 -2.4 L18.5 -1.2 L13 0Z" fill="#f2c94c"/><circle cx="17" cy="-1" r=".7" fill="#e63946"/><circle cx="11" cy="-2.8" r=".8" fill="#23313f"/>
      ${gullWing(GULL_NEAR, '#eef1f4', '#2b2f36', '#9aa3ad', plan, begin)}</g></g>`;
  // (alt = how far up and down the bird drifts while it flies, and how slowly: so they don't all fly on one line;
  //  plan = [wingbeats in a burst, seconds per beat, seconds of gliding])
  const gullFlight = (k, y, sc, dur, delay, left = false, alt = [24, 9], plan = [4, 0.42, 1.6]) =>
    `<g data-k="birds${k}" class="fade"><g class="fly${left ? ' left' : ''}" style="animation-duration:${dur}s;animation-delay:${delay}s"><g class="alt" style="--alt:${alt[0]}px;animation-duration:${alt[1]}s;animation-delay:${-alt[1] * 0.4}s"><g transform="translate(0 ${y}) scale(${left ? -sc : sc} ${sc})">${gull(gullPlan(...plan), delay)}</g></g></g></g>`;
  // an airliner, far away and high up (with a white trail); it only comes by now and then
  const PLANE = `<path d="M-34 -1 H-190" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".45"/>
      <path d="M-30 0 Q-30 -5 -24 -5 H22 Q30 -5 34 0 Q30 4 22 4 H-24 Q-30 4 -30 0Z" fill="#f4f6f8" stroke="#c8cdd3" stroke-width="1"/>
      <path d="M-4 -2 L-14 -15 H-8 L8 -2Z" fill="#cfd8e0"/><path d="M-4 2 L-12 12 H-6 L8 2Z" fill="#b8c4cf"/>
      <path d="M-26 -4 L-32 -14 H-26 L-18 -4Z" fill="#2f80ed"/><path d="M26 -3 Q30 -2 31 0 H24Z" fill="#9fd3f3"/>
      ${[-16, -10, -4, 2, 8, 14].map((x) => `<circle cx="${x}" cy="-1" r="1" fill="#9fd3f3"/>`).join('')}`;

  const tree = (x, y, sc = 1) => `<g transform="translate(${x} ${y}) scale(${sc})"><g class="tree">
      <ellipse cx="3" cy="0" rx="18" ry="4.5" fill="#23313f" opacity=".16"/>
      <path d="M-4 0 L-3 -30 L3 -30 L4 0Z" fill="#9b6a3c"/>
      <g class="crown"><circle cx="0" cy="-44" r="18" class="leaf"/><circle cx="-13" cy="-33" r="12" class="leaf dark"/><circle cx="13" cy="-34" r="13" class="leaf dark"/>
      <circle cx="-6" cy="-50" r="6" fill="#fff" opacity=".2"/></g></g></g>`;
  const bush = (x, y, sc) => `<g transform="translate(${x} ${y}) scale(${sc})">
      <circle cx="-12" cy="-8" r="11" class="bush-d"/><circle cx="11" cy="-9" r="12" class="bush-d"/><circle cx="0" cy="-16" r="13" class="bush-l"/>
      <circle cx="-10" cy="-12" r="2" class="berry"/><circle cx="8" cy="-17" r="2" class="berry"/></g>`;
  // street lamp; flip = the arm points left
  const lamp = (x, y, flip, sc = 1) => `<g transform="translate(${x} ${y}) scale(${flip ? -sc : sc} ${sc})"><path d="M0 0 V-44 Q0 -52 8 -52 H11" stroke="#4a5563" stroke-width="3" fill="none"/>
      <rect x="8" y="-55" width="11" height="5" rx="2" fill="#4a5563"/><rect x="9.5" y="-51" width="8" height="3" rx="1" class="lampbulb"/></g>`;

  // Coral reef in the sea in front of the city; it bleaches when the sea gets too warm
  const CORAL = {
    staghorn: `<path d="M0 0 C-1 -10 -9 -15 -13 -27 M0 0 C1 -12 4 -21 2 -35 M0 -5 C6 -11 12 -16 16 -27 M2 -22 C-2 -26 -5 -31 -6 -37 M-7 -17 C-13 -19 -17 -21 -21 -23 M15 -24 C19 -27 21 -30 22 -34"
        stroke="currentColor" stroke-width="5.5" stroke-linecap="round" fill="none"/>
      <g fill="#ffffff" opacity=".35"><circle cx="-13" cy="-27" r="2.6"/><circle cx="2" cy="-35" r="2.6"/><circle cx="16" cy="-27" r="2.6"/><circle cx="-6" cy="-37" r="2.3"/></g>`,
    brain: `<path d="M-19 0 Q-20 -21 0 -22 Q20 -21 19 0Z" fill="currentColor"/>
      <path d="M-14 -3 q3 -7 6 -2 t6 -3 t6 1 t5 -2 M-11 -10 q3 -5 6 -1 t6 -2 t6 0 M-6 -16 q3 -3 6 0 t5 -1" stroke="#00000030" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
    fan: `<path d="M-1 0 L0 -7 C-20 -9 -24 -28 -12 -38 C-4 -44 6 -44 13 -38 C24 -28 20 -9 1 -7 L1 0Z" fill="currentColor" opacity=".9"/>
      <path d="M0 -7 C-6 -18 -12 -26 -12 -36 M0 -7 C0 -20 0 -30 1 -42 M0 -7 C6 -18 12 -26 13 -36" stroke="#00000028" stroke-width="1.3" fill="none"/>`,
    tube: `<rect x="-14" y="-18" width="8" height="18" rx="3" fill="currentColor"/><rect x="-4" y="-28" width="8" height="28" rx="3" fill="currentColor"/><rect x="6" y="-14" width="8" height="14" rx="3" fill="currentColor"/>`,
    table: `<path d="M-2 0 V-14 M2 0 V-14" stroke="currentColor" stroke-width="3"/><path d="M-22 -15 Q0 -24 22 -15 Q0 -11 -22 -15Z" fill="currentColor"/>
      <g fill="#ffffff" opacity=".3"><circle cx="-12" cy="-16" r="1.4"/><circle cx="-3" cy="-18" r="1.4"/><circle cx="7" cy="-18" r="1.4"/><circle cx="15" cy="-16" r="1.4"/></g>`,
    pillar: `<g fill="currentColor"><rect x="-12" y="-26" width="7" height="26" rx="3.5"/><rect x="-3" y="-36" width="7" height="36" rx="3.5"/><rect x="6" y="-20" width="7" height="20" rx="3.5"/></g>
      <g fill="#00000022"><circle cx="-8.5" cy="-18" r="1.2"/><circle cx="0.5" cy="-28" r="1.2"/><circle cx="0.5" cy="-14" r="1.2"/><circle cx="9.5" cy="-10" r="1.2"/></g>`,
    sponge: `<path d="M-10 0 L-12 -24 Q0 -29 12 -24 L10 0Z" fill="currentColor"/><ellipse cx="0" cy="-24.5" rx="9.5" ry="3" fill="#00000035"/>
      <g fill="#00000020"><circle cx="-5" cy="-14" r="1.6"/><circle cx="4" cy="-9" r="1.6"/><circle cx="2" cy="-18" r="1.4"/></g>`,
    mushroom: `<path d="M-15 0 Q-15 -15 0 -15 Q15 -15 15 0Z" fill="currentColor"/><path d="M0 -14 V-1 M-7 -12 L-4 -1 M7 -12 L4 -1 M-12 -7 L-8 -1 M12 -7 L8 -1" stroke="#00000025" stroke-width="1.2"/>`,
    whip: `<path d="M-6 0 Q-11 -15 -4 -30 M0 0 Q3 -18 -1 -38 M5 0 Q10 -14 7 -28" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
    bubble: `<g fill="currentColor"><circle cx="-7" cy="-5" r="5.5"/><circle cx="3" cy="-6" r="6.5"/><circle cx="-2" cy="-15" r="5.5"/><circle cx="8" cy="-15" r="4.5"/></g>
      <g fill="#ffffff" opacity=".35"><circle cx="-8.5" cy="-7" r="1.6"/><circle cx="1.5" cy="-8.5" r="1.8"/><circle cx="-3.5" cy="-17" r="1.5"/></g>`,
    anemone: `<ellipse cx="0" cy="-3" rx="9" ry="4" fill="currentColor"/>
      <g class="sway-soft" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"><path d="M-7 -4 q-6 -8 -4 -15 M-3 -5 q-3 -9 0 -17 M2 -5 q3 -9 1 -17 M6 -4 q6 -8 4 -15"/></g>`,
  };
  const coral = (x, y, type, col, sc = 1) => `<g transform="translate(${x} ${y}) scale(${sc})"><g class="coral c-${col}">${CORAL[type]}</g></g>`;
  // the long reef: a bumpy rock ridge all along the sea floor, covered in all kinds of coral
  const REEF_KINDS = ['staghorn', 'sponge', 'brain', 'table', 'anemone', 'whip', 'pillar', 'mushroom', 'fan', 'bubble', 'tube'];
  // Corals scattered all over the shallow water around the island (the light "lagoon"): not right at the shore,
  // not out in the deep (darker) water, and never where the bridges, their pillars or the pier are.
  const LAGOON = { cx: 400, cy: 450, rx: 590, ry: 170 };
  const SCATTER = (() => {
    const inLagoon = (x, y) => ((x - LAGOON.cx) / LAGOON.rx) ** 2 + ((y - LAGOON.cy) / LAGOON.ry) ** 2 < 0.86;
    const fromShore = (x, y) => Math.hypot(Math.max(-6 - x, 0, x - 806), Math.max(296 - y, 0, y - 534));   // (distance to the island)
    const PILLARS = [-300, -200, -100, -10, 870, 960, 1060, 1160];
    const clear = (x, y) => {
      if ((x < 20 || x > 780) && y > 446 && y < 500) return false;                               // the road bridge
      if (PILLARS.some((px) => x > px - 16 && x < px + 28) && ((y > 318 && y < 380) || (y > 470 && y < 560))) return false;   // its pillars
      if (x > 684 && x < 742 && y > 490 && y < 590) return false;                                 // the harbour pier
      return true;
    };
    let corals = '', weeds = '', k = 0;
    for (let gy = 342; gy < 640; gy += 14) {
      for (let gx = -230; gx < 1040; gx += 24) {
        const n = gy * 7 + gx;
        const x = gx + (rnd(n) - 0.5) * 18, y = gy + (rnd(n + 3) - 0.5) * 9;
        if (!inLagoon(x, y) || fromShore(x, y) < 30 || !clear(x, y) || rnd(n + 7) < 0.5) continue;
        const sc = +(0.24 + clamp((y - 340) / 290, 0, 1) * 0.32).toFixed(2);   // (smaller further back)
        corals += coral(+x.toFixed(1), +y.toFixed(1), REEF_KINDS[k % REEF_KINDS.length], 'abcde'[(k * 3) % 5], sc);
        if (k % 3 === 1) weeds += `<g transform="translate(${(x + 10 * sc / 0.4).toFixed(1)} ${y.toFixed(1)}) scale(${(sc / 0.4).toFixed(2)})"><g class="kelp" style="animation-delay:${(-k * 0.37 % 3).toFixed(2)}s;animation-duration:${3 + (k % 3) * 0.6}s">
          <path d="M0 0 C-3 -6 3 -11 0 -18 M3 0 C6 -5 1 -9 4 -13" stroke="${k % 2 ? '#3f9b5f' : '#58b26e'}" stroke-width="2.2" fill="none" stroke-linecap="round"/></g></g>`;
        k++;
      }
    }
    return { corals, weeds };
  })();
  // the deep water further out is darker (two soft steps)
  const DEEP = [[1.12, 0.14], [1.32, 0.16]].map(([f, o]) => {
    const rx = LAGOON.rx * f, ry = LAGOON.ry * f, l = LAGOON.cx - rx, r = LAGOON.cx + rx;
    return `<path d="M-900 285 H1900 V1000 H-900Z M${l} ${LAGOON.cy} A${rx} ${ry} 0 1 0 ${r} ${LAGOON.cy} A${rx} ${ry} 0 1 0 ${l} ${LAGOON.cy}Z" fill="#06305a" opacity="${o}" fill-rule="evenodd"/>`;
  }).join('');

  // Critters
  const butterfly = (x, y, col, d) => `<g transform="translate(${x} ${y}) scale(.6)"><g class="flutter" style="animation-delay:${d}s"><g class="bfly">
      <ellipse class="bwing" cx="-5" cy="-3" rx="6" ry="4.5" fill="${col}"/><ellipse class="bwing" cx="5" cy="-3" rx="6" ry="4.5" fill="${col}"/>
      <ellipse class="bwing" cx="-4" cy="3" rx="4" ry="3" fill="${col}"/><ellipse class="bwing" cx="4" cy="3" rx="4" ry="3" fill="${col}"/>
      <rect x="-1" y="-6" width="2" height="11" rx="1" fill="#23313f"/></g></g></g>`;
  const bee = (x, y, d) => `<g transform="translate(${x} ${y}) scale(.55)"><g class="beefly" style="animation-delay:${d}s">
      <ellipse class="bwing" cx="-1" cy="-5" rx="3.5" ry="2.4" fill="#e8f7ff" opacity=".9"/>
      <ellipse cx="0" cy="0" rx="5.5" ry="3.8" fill="#ffd23f"/><path d="M-1.6 -3.6 v7.2 M1.8 -3.6 v7.2" stroke="#23313f" stroke-width="1.5"/><circle cx="5" cy="-0.5" r="1.4" fill="#23313f"/></g></g>`;
  const crab = (x, y, d) => `<g transform="translate(${x} ${y}) scale(.55)"><g class="scuttle" style="animation-delay:${d}s"><g class="crab-body">
      <path d="M-7 2 l-5 4 M-4 3 l-3 5 M7 2 l5 4 M4 3 l3 5" stroke="#e8573f" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="0" cy="0" rx="9" ry="5.5" fill="#ff6b4a"/><path d="M-4 -4 v-5 M4 -4 v-5" stroke="#e8573f" stroke-width="1.6"/><circle cx="-4" cy="-9" r="1.8" fill="#23313f"/><circle cx="4" cy="-9" r="1.8" fill="#23313f"/>
      <circle cx="-12" cy="-3" r="3.5" fill="#ff6b4a"/><circle cx="12" cy="-3" r="3.5" fill="#ff6b4a"/></g>
      <path class="crab-mound" d="M-11 5 Q-6 -1 0 -1.5 Q6 -1 11 5Z" fill="#cdb98c"/><path class="crab-mound" d="M-5 1.5 q5 -2.5 10 0" stroke="#a8956a" stroke-width="1" fill="none"/></g></g>`;
  // A hawk/eagle gliding high above the city: broad wings with spread "finger" feathers at the tips,
  // a few slow, deep flaps and then a long glide
  // a broad hawk wing (shoulder at 0,0, pointing back), with the feather "fingers" at the tip
  const HAWK_WING = 'M0 0 C-6 -6 -18 -9 -30 -8 L-33 -11 L-32.5 -7.5 L-36.5 -8.5 L-34.5 -5.5 L-38.5 -5 L-34.5 -2.6 L-37.5 -1 L-31 .4 C-22 3 -10 4.2 0 3Z';
  const HAWK_T = '0;.1;.22;.34;.46;.6;1';   // (two slow flaps, then a long glide)
  const tilt = (vals) => `<animateTransform attributeName="transform" type="rotate" dur="6s" repeatCount="indefinite" calcMode="spline" values="${vals}" keyTimes="${HAWK_T}" keySplines="${Array(6).fill('.45 0 .55 1').join(';')}"/>`;
  const HAWK = `<g class="hawk-side"><animateTransform attributeName="transform" type="translate" dur="6s" repeatCount="indefinite" calcMode="spline"
      values="0 2;0 2.6;0 0.6;0 1.3;0 -0.6;0 -0.3;0 2" keyTimes="${HAWK_T}" keySplines="${Array(6).fill('.45 0 .55 1').join(';')}"/>
      <g transform="translate(1 -3)"><g>${tilt('34;50;16;46;18;34;34')}<path d="${HAWK_WING}" fill="#5a3a1e" transform="scale(.82 .7)"/></g></g>
      <path d="M-16 1 L-29 -2.5 L-30 2 L-28 6 L-16 3.5Z" fill="#a0673a"/><path d="M-27 -1.5 L-27.5 4.5 M-23 -0.5 L-23.5 4.5" stroke="#5a3a1e" stroke-width="1.2"/>
      <path d="M-17 1 C-11 -4.5 4 -6 12 -3.5 C16 -2 18 0.5 15.5 2.5 C8 5.5 -6 5 -16 3.5Z" fill="#7a4e2a"/>
      <path d="M1 2.2 C7 3.8 12 2.8 15 1.2 C12 -1 6 -1 1 2.2Z" fill="#ead8b8"/>
      <circle cx="14" cy="-3.6" r="4.2" fill="#f4f1ea"/><path d="M17.6 -4.8 Q21.6 -4.2 20.4 -1.2 L17.8 -1.8Z" fill="#f2c94c" stroke="#8a6a1e" stroke-width=".5"/>
      <circle cx="15.4" cy="-4.4" r="1.1" fill="#ffd23f"/><circle cx="15.6" cy="-4.4" r=".55" fill="#23313f"/><path d="M13 -6.4 L17 -5.6" stroke="#6b5a4a" stroke-width="1"/>
      <g transform="translate(2 -1)"><g>${tilt('24;40;4;36;6;24;24')}<path d="${HAWK_WING}" fill="#8a5a33" stroke="#4a2e16" stroke-width=".7"/>
        <path d="M-6 -1 C-14 -3 -22 -3 -29 -2 M-6 1.5 C-14 0 -21 0 -28 .5" stroke="#5a3a1e" stroke-width=".7" fill="none" opacity=".7"/></g></g></g>`;
  // A pigeon on the pavement that pecks at the ground (faces left; feet at 0,0)
  const pigeon = (x, y, flip, d) => `<g transform="translate(${x} ${y}) scale(${flip ? -0.6 : 0.6} .6)"><g class="pigeon-walk" style="animation-delay:${d}s"><g class="peck" style="animation-delay:${d * 0.7}s">
      <path d="M-1.5 -1 v1.6 M1.6 -1 v1.6" stroke="#e8573f" stroke-width="1"/>
      <path d="M-5 -6 Q-5 -10 0 -10 Q6 -10 9 -7 L11 -5 Q6 -1 0 -1 Q-4 -1 -5 -6Z" fill="#9aa5b1"/>
      <path d="M0 -9 Q6 -9 9 -6.5 L7 -4 Q3 -6 0 -6Z" fill="#7d8691"/><path d="M5 -8 l2 1 M6 -7 l2 1" stroke="#4a5563" stroke-width=".7"/>
      <path d="M-3 -7 Q-6 -12 -4 -13.5 Q-1 -12 -1 -8Z" fill="#6aa58f"/><circle cx="-4.5" cy="-13" r="2.6" fill="#8a93a0"/>
      <path d="M-7 -13 l-2 .7 l2 .5Z" fill="#4a5563"/><circle cx="-5" cy="-13.4" r=".55" fill="#ff8c42"/>${zz(-2, -18, 10, flip)}</g></g></g>`;
  // A nest in a tree with two hungry chicks (and mom bringing food)
  const NEST = `<g class="nest">
      <path d="M-9 0 Q-9 6 0 6 Q9 6 9 0Z" fill="#8b5a2b"/><path d="M-9 0 Q0 3 9 0 M-8 2 L7 4 M-6 4 L8 1" stroke="#c98f4f" stroke-width="1" fill="none"/>
      <g data-k="nestLife" class="fade"><g class="chick" style="animation-delay:-.3s"><circle cx="-3.5" cy="-1" r="2.6" fill="#ffd23f"/><path d="M-3.5 -2.4 l-1.3 -2 l2.6 0Z" fill="#ff8c42"/></g>
      <g class="chick"><circle cx="2.5" cy="-1.2" r="2.6" fill="#ffd23f"/><path d="M2.5 -2.6 l-1.3 -2 l2.6 0Z" fill="#ff8c42"/></g>
      <g transform="translate(11 -1) scale(.8)">MOM</g></g></g>`;
  const songbird = (x, y, c, d) => `<g transform="translate(${x} ${y}) scale(.7)"><g class="hop" style="animation-delay:${d}s">
      <ellipse cx="0" cy="-5" rx="6" ry="4.6" fill="${c}"/><circle cx="5" cy="-9" r="3.4" fill="${c}"/><path d="M8 -9.5 l3.5 1 l-3.5 1Z" fill="#ffb627"/>
      <circle class="eye-open" cx="6" cy="-10" r=".9" fill="#23313f"/><path class="eye-shut" d="M5 -10 q1 .9 2 0" stroke="#23313f" stroke-width=".8" fill="none"/>
      <path d="M-5 -6 l-6 -3 l1 5Z" fill="${c}"/><path d="M-1 -1 v2 M2 -1 v2" stroke="#8b5a2b" stroke-width="1"/>${zz(7, -15, 9)}</g></g>`;
  const cow = (x, y, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -1 : 1} 1)">
      <rect x="-16" y="-24" width="30" height="16" rx="7" fill="#fff" stroke="#23313f" stroke-width="1.5"/>
      <path d="M-8 -24 q4 6 -2 10 q-6 -2 -4 -10Z M6 -21 q5 2 3 8 q-6 0 -3 -8Z" fill="#23313f"/>
      <path d="M-12 -9 v9 M-6 -9 v9 M6 -9 v9 M11 -9 v9" stroke="#23313f" stroke-width="2.6"/>
      <rect x="11" y="-31" width="13" height="13" rx="4" fill="#fff" stroke="#23313f" stroke-width="1.5"/><ellipse cx="21" cy="-21" rx="5" ry="3.6" fill="#ffb3c7"/>
      <circle cx="16" cy="-27" r="1.4" fill="#23313f"/><path d="M13 -31 l-3 -4 M22 -31 l3 -4" stroke="#c9a227" stroke-width="2"/>
      <path d="M-16 -20 q-6 2 -5 10" stroke="#23313f" stroke-width="1.5" fill="none"/></g>`;

  const solar = (w, n) => `<g class="solar">${Array.from({ length: n }, (_, k) =>
    `<rect x="${k * (w + 2)}" y="0" width="${w}" height="10" rx="1" fill="#2f5d9e" stroke="#9cc3ff" stroke-width="1"/><path d="M${k * (w + 2) + w / 2} 0 V10 M${k * (w + 2)} 5 H${k * (w + 2) + w}" stroke="#9cc3ff" stroke-width=".8"/>`).join('')}</g>`;

  const turbine = (x, y, sc, d) => `<g transform="translate(${x} ${y}) scale(${sc})"><path d="M-3 0 L-1.5 -64 L1.5 -64 L3 0Z" fill="#eef2f5" stroke="#c8d0d8" stroke-width="1"/>
      <g transform="translate(0 -64)"><g class="spin" style="animation-delay:${d}s">${[0, 120, 240].map((a) =>
        `<path transform="rotate(${a})" d="M-2.5 0 Q-4.5 -16 0 -32 Q3.5 -16 2.5 0Z" fill="#fff" stroke="#c8d0d8" stroke-width="1"/>`).join('')}</g><circle r="3.6" fill="#dfe5ea"/></g></g>`;

  // a puff of smoke that rises and fades (used by cars, chimneys and the power plant)
  const puffs = (x, y, n, r, col, dur = 4) => Array.from({ length: n }, (_, k) =>
    `<circle class="smoke" cx="${x}" cy="${y}" r="${r}" fill="${col}" style="animation-duration:${dur}s;animation-delay:${(-k * dur / n).toFixed(2)}s"/>`).join('');
  // the volcano island far away (small and a bit hazy, so it feels far)
  const vtree = (x, y, sc = 1) => `<g transform="translate(${x} ${y}) scale(${sc})"><path d="M0 0 V-5" stroke="#7a5a3a" stroke-width="1.4"/><circle cx="0" cy="-7.5" r="3.8" class="vleaf"/></g>`;
  const vgoat = (x, y, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -0.9 : 0.9} .9)"><ellipse cx="0" cy="-3" rx="3.4" ry="2" fill="#fff"/><circle cx="3.4" cy="-4.6" r="1.4" fill="#fff"/><path d="M-2 -1.5 v2 M2 -1.5 v2" stroke="#6b5a4a" stroke-width=".8"/></g>`;
  const VOLCANO = `<g class="volcano" transform="translate(616 291) scale(1.15)">
      <ellipse cx="0" cy="0" rx="100" ry="6" fill="#efe0b0"/>
      <path class="v-land" d="M-94 0 C-72 -9 -54 -20 -36 -42 C-27 -54 -20 -61 -13 -64 L12 -64 C20 -60 28 -50 38 -36 C53 -18 72 -8 94 0Z"/>
      <path class="v-rock" d="M-13 -64 L12 -64 C10 -56 6 -50 2 -44 C-2 -50 -8 -56 -13 -64Z"/><path d="M-12 -64 L11 -64 L7 -61 L-9 -61Z" fill="#6b5448"/>
      <g class="v-steam">${puffs(0, -66, 3, 5, '#f4f6f8', 6)}</g>
      <g data-k="vt1" class="fade">${vtree(-74, -4)}${vtree(-62, -7)}${vtree(66, -5)}${vtree(78, -2)}${vtree(-46, -14, .9)}</g>
      <g data-k="vt2" class="fade">${vtree(-36, -24, .9)}${vtree(40, -20, .9)}${vtree(52, -12)}${vtree(-54, -12)}${vtree(-26, -34, .8)}</g>
      <g data-k="vt3" class="fade">${vtree(28, -34, .8)}${vtree(-18, -42, .75)}${vtree(18, -44, .75)}${vtree(-84, -2)}${vtree(86, -1)}${vtree(-8, -6)}${vtree(10, -8)}</g>
      <g data-k="vAnimals" class="fade">${vgoat(-30, -14)}${vgoat(-22, -16, true)}${vgoat(34, -12, true)}</g>
      <g data-k="vBirds" class="fade"><g transform="translate(0 -84)">
        <g class="oval" style="animation-duration:11s"><path class="vwing" d="M-3 0 q1.5 -1.6 3 0 q1.5 -1.6 3 0" stroke="#4a5563" stroke-width="1" fill="none"/></g>
        <g class="oval" style="animation-duration:14s;animation-delay:-6s"><path class="vwing" d="M-2.5 0 q1.25 -1.4 2.5 0 q1.25 -1.4 2.5 0" stroke="#4a5563" stroke-width=".9" fill="none"/></g></g></g>
      <ellipse cx="0" cy="-30" rx="96" ry="40" fill="#d8eefc" opacity=".18"/>
    </g>`;

  /* ── vehicles (side view, facing right; the origin is where the wheels touch the ground) ── */
  const exhaust = (x) => `<g class="exhaust"><circle cx="${x}" cy="-8" r="3"/><circle cx="${x - 5}" cy="-11" r="4" style="animation-delay:-.27s"/><circle cx="${x - 11}" cy="-14" r="5" style="animation-delay:-.54s"/></g>`;
  const wheel = (x, r = 7) => `<circle cx="${x}" cy="${-r + 2}" r="${r}" fill="#2b2f36"/><circle cx="${x}" cy="${-r + 2}" r="${r * 0.42}" fill="#b8c0c8"/>`;
  // a little monkey head looking out of a window (faces right)
  const monkeyHead = (x, y, fur, cls = '') => `<g class="${cls}" transform="translate(${x} ${y})"><circle cx="-4.6" cy="-.5" r="2.4" fill="${fur}"/><circle r="5.2" fill="${fur}"/>
      <ellipse cx="2.2" cy="1" rx="3.4" ry="3" fill="#e8c39e"/><circle cx="1.6" cy="-1.5" r=".95" fill="#23313f"/><path d="M1.2 2.4 q1.6 1.3 3.2 -.2" stroke="#5a2d0c" stroke-width=".8" fill="none"/></g>`;
  const car = (c, fur = '#7a4a24', back = monkeyHead(-3, -23, '#8b5a2b'), driver = true) => `${exhaust(-38)}
      <path class="cbody" d="M-32 -8 Q-32 -19 -24 -19 L-16 -19 L-8 -31 L12 -31 L22 -19 L28 -19 Q34 -19 34 -11 L34 -6 L-32 -6Z" fill="${c}"/>
      <path d="M-5 -28 L3 -28 L3 -20 L-11 -20Z M7 -28 L11 -28 L18 -20 L7 -20Z" fill="#cfefff"/>
      ${driver ? monkeyHead(11, -23, fur) : ''}<g class="passenger">${back}</g>
      <rect x="27" y="-16" width="6" height="4" rx="1" fill="#fff3a8"/><rect x="-32" y="-16" width="4" height="4" fill="#ff5b4a"/><path class="beam" d="M33 -14 L80 -24 L80 -2Z"/>
      ${wheel(-17)}${wheel(17)}`;
  // more kinds of vehicles driving around town (all facing right, wheels on y = 0, each with a monkey driver)
  const van = (c, fur) => `${exhaust(-40)}
      <path class="cbody" d="M-35 -7 V-33 Q-35 -38 -30 -38 H15 Q21 -38 25 -31 L31 -21 Q36 -20 36 -12 V-7Z" fill="${c}"/>
      <path d="M16 -34 H19 Q22 -33 24 -29 L28 -22 H16Z" fill="#cfefff"/>
      ${[-29, -16, -3].map((x) => `<rect x="${x}" y="-33" width="10" height="9" rx="1.5" fill="#cfefff"/>`).join('')}
      ${monkeyHead(21, -26, fur)}<path d="M-35 -17 H36" stroke="#fff" stroke-width="2" opacity=".45"/>
      <rect x="31" y="-15" width="5" height="4" rx="1" fill="#fff3a8"/><rect x="-35" y="-15" width="3" height="4" fill="#ff5b4a"/><path class="beam" d="M36 -13 L82 -23 L82 -1Z"/>
      ${wheel(-21)}${wheel(21)}`;
  const pickup = (c, fur) => `${exhaust(-38)}
      <path class="cbody" d="M-35 -7 V-21 H1 V-30 Q1 -34 5 -34 H15 L23 -22 Q34 -21 34 -12 V-7Z" fill="${c}"/>
      <path d="M6 -31 H14 L20 -23 H6Z" fill="#cfefff"/><rect x="-31" y="-28" width="13" height="7" rx="1" fill="#c98f4f" stroke="#8b5a2b" stroke-width="1"/>
      <rect x="-15" y="-26" width="9" height="5" rx="1" fill="#2fb35a"/>${monkeyHead(11, -24, fur)}
      <rect x="29" y="-16" width="5" height="4" rx="1" fill="#fff3a8"/><rect x="-35" y="-16" width="3" height="4" fill="#ff5b4a"/><path class="beam" d="M34 -14 L80 -24 L80 -2Z"/>
      ${wheel(-21, 7.5)}${wheel(21, 7.5)}`;
  const boxTruck = (c, fur) => `${exhaust(-46)}
      <rect class="cbody" x="-44" y="-42" width="52" height="35" rx="2" fill="#f7f7f7" stroke="#c8cdd3" stroke-width="1.5"/><path d="M-38 -27 h40" stroke="${c}" stroke-width="5"/>
      <path class="cbody" d="M9 -33 H22 L32 -20 Q36 -19 36 -12 V-7 H8 V-31Z" fill="${c}"/><path d="M13 -30 H21 L28 -21 H13Z" fill="#cfefff"/>${monkeyHead(20, -23, fur)}
      <rect x="31" y="-15" width="5" height="4" rx="1" fill="#fff3a8"/><path class="beam" d="M36 -13 L82 -23 L82 -1Z"/>
      ${wheel(-31)}${wheel(-16)}${wheel(23)}`;
  const bus = (c, fur) => `${exhaust(-56)}
      <rect class="cbody" x="-54" y="-42" width="104" height="36" rx="6" fill="${c}"/>
      ${[-48, -34, -20, -6, 8, 22].map((x) => `<rect x="${x}" y="-37" width="11" height="12" rx="1.5" fill="#cfefff"/>`).join('')}
      <path d="M37 -37 H45 Q49 -37 49 -32 V-23 H37Z" fill="#cfefff"/>${monkeyHead(42, -29, fur)}
      ${[[-42.5, '#a0673a'], [-14.5, '#5c3a1e'], [-0.5, '#c08850'], [27.5, '#7a4a24']].map(([x, f]) => monkeyHead(x, -29.5, f)).join('')}
      <path d="M-54 -19 H50" stroke="#fff" stroke-width="2.5" opacity=".7"/><rect x="45" y="-15" width="5" height="4" rx="1" fill="#fff3a8"/><path class="beam" d="M50 -13 L96 -23 L96 -1Z"/>
      ${wheel(-36)}${wheel(33)}`;
  const MODELS = { car: (c, fur) => car(c, fur), van, pickup, boxTruck, bus };
  // the family car: dad drives; mom, Bobo and the little sister sit in the back
  const BACK_FAMILY = `<g transform="translate(-8.6 -22.5) scale(.62)">${monkeyHead(0, 0, '#a0703f')}</g><g transform="translate(-3.6 -22.5) scale(.66)">${monkeyHead(0, 0, '#8b5a2b')}</g><g transform="translate(1 -21.5) scale(.5)">${monkeyHead(0, 0, '#b07a44')}</g>`;
  const familyCar = (c, back = BACK_FAMILY) => car(c, '#6b4423', back);
  // a car seen from behind (driving up a driveway or the little street); heads = who's inside
  const headBack = (x, fur, sc = 1) => `<g transform="translate(${x} -27) scale(${sc})"><circle cx="-3.6" cy="0" r="1.6" fill="${fur}"/><circle cx="3.6" cy="0" r="1.6" fill="${fur}"/><circle r="3.6" fill="${fur}"/></g>`;
  const carRear = (c, heads = '') => `${exhaust(-8).replace('class="exhaust"', 'class="exhaust" transform="translate(0 2)"')}
      <path class="cbody" d="M-12 -24 Q-11 -34 0 -34 Q11 -34 12 -24Z" fill="${c}"/><path d="M-9 -24.5 Q-8.5 -31.5 0 -31.5 Q8.5 -31.5 9 -24.5Z" fill="#cfefff"/>
      <g class="passenger">${heads}</g>
      <rect x="-17" y="-25" width="34" height="19" rx="6" fill="${c}"/><rect x="-15" y="-20" width="6" height="3.4" rx="1" fill="#ff5b4a"/><rect x="9" y="-20" width="6" height="3.4" rx="1" fill="#ff5b4a"/>
      <rect x="-5" y="-15" width="10" height="4.4" rx="1" fill="#fff" stroke="#9aa5b1" stroke-width=".6"/><rect x="-17" y="-9" width="34" height="3" fill="#23313f" opacity=".28"/>
      <rect x="-15.5" y="-7" width="7" height="7" rx="2" fill="#2b2f36"/><rect x="8.5" y="-7" width="7" height="7" rx="2" fill="#2b2f36"/>`;
  const carFront = (c, fur = '#7a4a24') => `
      <path class="cbody" d="M-12 -24 Q-11 -34 0 -34 Q11 -34 12 -24Z" fill="${c}"/><path d="M-9 -24.5 Q-8.5 -31.5 0 -31.5 Q8.5 -31.5 9 -24.5Z" fill="#cfefff"/>
      <g transform="translate(-4 -27)"><circle r="3.6" fill="${fur}"/><ellipse cx="0" cy="1" rx="2.4" ry="2" fill="#e8c39e"/><circle cx="-1" cy="-.6" r=".6" fill="#23313f"/><circle cx="1" cy="-.6" r=".6" fill="#23313f"/></g>
      <rect x="-17" y="-25" width="34" height="19" rx="6" fill="${c}"/><circle cx="-11" cy="-17" r="3" fill="#fff3a8"/><circle cx="11" cy="-17" r="3" fill="#fff3a8"/>
      <rect x="-6" y="-16" width="12" height="5" rx="1.5" fill="#23313f" opacity=".45"/><rect x="-17" y="-9" width="34" height="3" fill="#23313f" opacity=".28"/>
      <rect x="-15.5" y="-7" width="7" height="7" rx="2" fill="#2b2f36"/><rect x="8.5" y="-7" width="7" height="7" rx="2" fill="#2b2f36"/>`;
  const truck = `${exhaust(-52)}
      <rect x="-48" y="-50" width="64" height="42" rx="3" fill="#f7f7f7" stroke="#c8cdd3" stroke-width="2"/>
      <path d="M-38 -36 h44 M-38 -26 h44" stroke="#ffb627" stroke-width="5"/>
      <path d="M17 -38 L34 -38 L45 -23 L45 -8 L17 -8Z" fill="#2f80ed"/><path d="M22 -34 L32 -34 L40 -23 L22 -23Z" fill="#cfefff"/>${monkeyHead(29, -28, '#a0673a')}
      ${wheel(-32, 8)}${wheel(-12, 8)}${wheel(30, 8)}`;
  const carriage = (x) => `<rect x="${x}" y="-40" width="62" height="34" rx="6" fill="#f4f6f8" stroke="#c8cdd3" stroke-width="1.5"/>
      <rect x="${x}" y="-17" width="62" height="5" fill="#2f80ed"/>
      <rect class="win" x="${x + 6}" y="-34" width="14" height="11" rx="2"/><rect class="win" x="${x + 42}" y="-34" width="14" height="11" rx="2"/>
      <rect x="${x + 25}" y="-36" width="12" height="28" rx="2" fill="#9aa5b1"/>${wheel(x + 12, 5)}${wheel(x + 50, 5)}`;
  // window frames: the white cross, like on Bobo's house ([x, y, width, height] of each window)
  const winFrames = (wins, sw = 1.5) => `<path d="${wins.map(([x, y, w, h]) => `M${x + w / 2} ${y} V${y + h} M${x} ${y + h / 2} H${x + w}`).join(' ')}" stroke="#fff" stroke-width="${sw}"/>`;
  // The details of a house roof (a triangle from (l, b) up to (cx, top) and down to (r, b)): the right slope a little in
  // the shade, rows of tiles with their joints staggered, a darker strip along the eaves, a ridge cap on top and a
  // round attic window with a white frame (it lights up at night like the other windows)
  const roofDetail = (l, r, top, b, dark) => {
    const cx = (l + r) / 2, h = b - top, rows = Math.max(3, Math.round(h / 9)), edge = (y) => (b - y) / h;
    let tiles = '', joints = '';
    for (let k = 1; k < rows; k++) {
      const y = b - (h * k) / rows, f = edge(y), x1 = l + (cx - l) * f + 2, x2 = r - (r - cx) * f - 2;
      tiles += `M${x1.toFixed(1)} ${y.toFixed(1)} H${x2.toFixed(1)} `;
    }
    for (let k = 0; k < rows - 1; k++) {
      const y1 = b - (h * k) / rows, y2 = b - (h * (k + 1)) / rows, f = edge(y2);
      const x1 = l + (cx - l) * f + 5, x2 = r - (r - cx) * f - 5;
      for (let x = x1 + (k % 2 ? 6 : 0); x < x2; x += 12) joints += `M${x.toFixed(1)} ${(y1 - 1).toFixed(1)} V${(y2 + 1).toFixed(1)} `;
    }
    const wy = top + h * 0.55, wr = Math.max(3.5, h * 0.11);
    return `<path d="M${cx} ${top} L${r} ${b} H${cx}Z" fill="#000" opacity=".08"/>
      <path d="${tiles}" stroke="${dark}" stroke-width="1.3" opacity=".55" fill="none"/>
      <path d="${joints}" stroke="${dark}" stroke-width="1" opacity=".4" fill="none"/>
      <path d="M${l - 2} ${b} H${r + 2}" stroke="${dark}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="${cx}" cy="${top + 1.6}" r="2.4" fill="${dark}"/>
      <circle class="win" cx="${cx}" cy="${wy.toFixed(1)}" r="${wr.toFixed(1)}"/>
      <path d="M${cx} ${(wy - wr).toFixed(1)} V${(wy + wr).toFixed(1)} M${cx - wr} ${wy.toFixed(1)} H${cx + wr}" stroke="#fff" stroke-width="1.2"/>
      <circle cx="${cx}" cy="${wy.toFixed(1)}" r="${wr.toFixed(1)}" fill="none" stroke="#fff" stroke-width="1.5"/>`;
  };
  /* The walls, windows and doors in as much detail as the roofs (see roofDetail).
     wallDetail: weatherboards (houses), bricks (the school, the thrift store), panels (the mall) or ribbed metal
     (the power plant), with the roof's shadow along the top, a darker base along the bottom and light corner trims.
     (x, y, w, h: the wall; eave: how far down the shadow under the roof reaches) */
  const wallDetail = (x, y, w, h, dark, kind = 'boards', eave = 3) => {
    let lines = '', joints = '';
    const top = y + eave, base = y + h - 4;
    if (kind === 'boards') for (let yy = top + 3.4; yy < base - 1; yy += 4.2) lines += `M${x + 2} ${yy.toFixed(1)} H${x + w - 2} `;
    if (kind === 'bricks') {
      for (let yy = top + 3.6, k = 0; yy < base - 0.5; yy += 3.6, k++) {
        lines += `M${x + 2} ${yy.toFixed(1)} H${x + w - 2} `;
        for (let xx = x + 4 + (k % 2 ? 4.5 : 0); xx < x + w - 3; xx += 9) joints += `M${xx.toFixed(1)} ${(yy - 3.6).toFixed(1)} V${yy.toFixed(1)} `;
      }
    }
    if (kind === 'panels') {
      for (let xx = x + 20; xx < x + w - 4; xx += 20) lines += `M${xx} ${top} V${base} `;
      lines += `M${x + 2} ${(top + (base - top) * 0.42).toFixed(1)} H${x + w - 2} `;
    }
    if (kind === 'metal') for (let xx = x + 4; xx < x + w - 2; xx += 4) lines += `M${xx} ${top} V${base} `;
    return `<path d="${lines}" stroke="${dark}" stroke-width="${kind === 'metal' ? 1 : 0.8}" opacity="${kind === 'panels' ? 0.45 : 0.3}" fill="none"/>
      ${joints ? `<path d="${joints}" stroke="${dark}" stroke-width=".7" opacity=".25" fill="none"/>` : ''}
      <rect x="${x}" y="${y}" width="${w}" height="${eave}" fill="#000" opacity=".12"/>
      <rect x="${x}" y="${base}" width="${w}" height="4" fill="${dark}" opacity=".45"/><path d="M${x} ${base} H${x + w}" stroke="#fff" stroke-width=".8" opacity=".35"/>
      <path d="M${x + 1} ${top} V${base} M${x + w - 1} ${top} V${base}" stroke="#fff" stroke-width="2" opacity=".3"/>`;
  };
  // around each window: a white frame, a lintel above, a sill below and a soft reflection on the glass
  const winDetail = (wins, frame = '#fff') => wins.map(([x, y, w, h]) => `<rect x="${x - 2.6}" y="${y - 4}" width="${w + 5.2}" height="2" rx=".6" fill="#000" opacity=".14"/>
      <rect x="${x - 0.9}" y="${y - 0.9}" width="${w + 1.8}" height="${h + 1.8}" rx="1.6" fill="none" stroke="${frame}" stroke-width="1.5"/>
      <rect x="${x - 2.6}" y="${y + h + 0.7}" width="${w + 5.2}" height="2.2" rx=".6" fill="#f4f1ea"/><path d="M${x - 2.2} ${y + h + 3.2} H${x + w + 2.2}" stroke="#000" stroke-width=".8" opacity=".16"/>
      <path d="M${x + 1.8} ${(y + h * 0.62).toFixed(1)} L${(x + w * 0.42).toFixed(1)} ${y + 1.8}" stroke="#fff" stroke-width="1.6" opacity=".32" stroke-linecap="round"/>`).join('');
  // a front door: a trim round it, two raised panels (or glass, for a shop), a little window at the top, a brass
  // knob and a stone step (shop: a glass door with a handle)
  const doorDetail = (x, y, w, h, c, dark, shop = false) => {
    const ix = x + 2.6, iw = w - 5.2, gh = shop ? h * 0.55 : 4.6, py = y + gh + 4.6, ph = (y + h - 3 - py - 2) / 2;
    return `<rect x="${x - 2}" y="${y - 2}" width="${w + 4}" height="${h + 2}" rx="1.6" fill="#f4f1ea"/><rect x="${x - 2}" y="${y - 2}" width="${w + 4}" height="${h + 2}" rx="1.6" fill="none" stroke="#000" stroke-width=".6" opacity=".15"/>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="${c}"/>
      <rect x="${ix}" y="${y + 2.6}" width="${iw}" height="${gh}" rx="1" fill="#cfefff" stroke="${dark}" stroke-width=".9"/>
      <path d="M${ix + 1.4} ${y + 2.6 + gh * 0.7} L${ix + iw * 0.45} ${y + 4}" stroke="#fff" stroke-width="1.2" opacity=".5" stroke-linecap="round"/>
      ${shop ? `<path d="M${x + w - 4} ${y + h * 0.66} v4" stroke="#e8edf2" stroke-width="1.6" stroke-linecap="round"/>`
    : `<rect x="${ix}" y="${py.toFixed(1)}" width="${iw}" height="${ph.toFixed(1)}" rx=".8" fill="none" stroke="${dark}" stroke-width="1"/>
      <rect x="${ix}" y="${(py + ph + 2).toFixed(1)}" width="${iw}" height="${ph.toFixed(1)}" rx=".8" fill="none" stroke="${dark}" stroke-width="1"/>
      <circle cx="${x + w - 3.4}" cy="${(y + h * 0.56).toFixed(1)}" r="1.5" fill="#ffd23f" stroke="#c99a12" stroke-width=".6"/>`}
      <rect x="${x - 4}" y="${y + h - 0.4}" width="${w + 8}" height="2.8" rx="1" fill="#c9c2b0"/><path d="M${x - 4} ${y + h + 2.2} H${x + w + 4}" stroke="#000" stroke-width=".7" opacity=".18"/>`;
  };
  // a double door with glass panes and push bars (the school, the mall)
  const doubleDoor = (x, y, w, h, c, dark) => `<rect x="${x - 2}" y="${y - 2}" width="${w + 4}" height="${h + 2}" rx="1.5" fill="#f4f1ea"/>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>
      <rect x="${x + 2}" y="${y + 2.5}" width="${w / 2 - 3.5}" height="${(h * 0.48).toFixed(1)}" rx=".8" fill="#cfefff"/><rect x="${x + w / 2 + 1.5}" y="${y + 2.5}" width="${w / 2 - 3.5}" height="${(h * 0.48).toFixed(1)}" rx=".8" fill="#cfefff"/>
      <path d="M${x + 3} ${(y + h * 0.4).toFixed(1)} L${x + w / 2 - 3} ${y + 4} M${x + w / 2 + 2.5} ${(y + h * 0.4).toFixed(1)} L${x + w - 3} ${y + 4}" stroke="#fff" stroke-width="1.1" opacity=".5"/>
      <path d="M${x + w / 2} ${y} V${y + h}" stroke="${dark}" stroke-width="1.6"/>
      <path d="M${x + w / 2 - 5} ${(y + h * 0.64).toFixed(1)} h3.4 M${x + w / 2 + 1.6} ${(y + h * 0.64).toFixed(1)} h3.4" stroke="#e8edf2" stroke-width="1.5" stroke-linecap="round"/>
      <rect x="${x - 4}" y="${y + h - 0.4}" width="${w + 8}" height="2.8" rx="1" fill="#c9c2b0"/>`;
  // a tall building's windows: a thin frame round each one and a sill under it (xs: the columns; rows from y0, step apart)
  const towerWins = (xs, y0, step, n, w, h) => {
    let fr = '', sills = '';
    for (let r = 0; r < n; r++) xs.forEach((x) => {
      const y = y0 + r * step;
      fr += `M${x - 0.5} ${y - 0.5} h${w + 1} v${h + 1} h${-(w + 1)}Z `;
      sills += `M${x - 1.2} ${y + h + 1} h${w + 2.4} `;
    });
    return `<path d="${fr}" stroke="#fff" stroke-width=".9" opacity=".75" fill="none"/><path d="${sills}" stroke="#fff" stroke-width="1.3" opacity=".6"/>`;
  };
  // a tall building's floors: a line between each floor, a light edge at the top and the shady right side
  const towerDetail = (x, y, w, h, y0, step, n, dark) => {
    let floors = '';
    for (let k = 1; k <= n; k++) floors += `M${x + 2} ${(y0 + k * step - 3).toFixed(1)} H${x + w - 2} `;
    return `<rect x="${x + w * 0.74}" y="${y}" width="${(w * 0.26).toFixed(1)}" height="${h}" fill="#000" opacity=".07"/>
      <path d="${floors}" stroke="${dark}" stroke-width=".8" opacity=".35" fill="none"/>
      <path d="M${x} ${y + 0.6} H${x + w}" stroke="#fff" stroke-width="1.2" opacity=".45"/>`;
  };
  // little rocks and pebbles on the beach (always in the same spots: a fixed pseudo-random sequence)
  const PEBBLES = (() => {
    let seed = 7;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const tones = ['#b9ad9c', '#9c9284', '#cfc3b0', '#8a8279', '#d8cbb6'];
    let out = '';
    for (let k = 0; k < 70; k++) {
      const x = 40 + rnd() * 650, y = 471 + rnd() * 30, r = 0.8 + rnd() * 1.6;
      if (x > 690) continue;
      out += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(r * 1.4).toFixed(1)}" ry="${r.toFixed(1)}" fill="${tones[k % 5]}"/>`;
    }
    // a few bigger rocks with a light top
    [[96, 494], [258, 498], [402, 489], [548, 497], [664, 487]].forEach(([x, y], k) => {
      const w = 4 + (k % 3) * 1.5;
      out += `<path d="M${x - w} ${y} Q${x - w * 0.8} ${y - w * 0.9} ${x} ${y - w} Q${x + w * 0.9} ${y - w * 0.8} ${x + w} ${y}Z" fill="#8f877c"/><path d="M${x - w * 0.5} ${y - w * 0.6} Q${x} ${y - w * 0.95} ${x + w * 0.5} ${y - w * 0.7}" stroke="#c9c0b2" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
    });
    return out;
  })();
  // front of the train at x = 0; a carriage door is at x = -98
  const TRAIN = `${carriage(-194)}${carriage(-129)}
      <path d="M-64 -42 H-12 Q6 -42 8 -24 L8 -6 H-64Z" fill="#e63946"/><path d="M-64 -17 H8" stroke="#fff" stroke-width="4"/>
      <path d="M-16 -36 H-4 Q3 -36 4 -26 H-16Z" fill="#cfefff"/><rect class="win" x="-56" y="-35" width="12" height="11" rx="2"/><rect class="win" x="-38" y="-35" width="12" height="11" rx="2"/>
      <circle cx="6" cy="-12" r="2.6" fill="#fff3a8"/><path class="beam" d="M8 -13 L62 -25 L62 0Z"/>${wheel(-50, 5)}${wheel(-26, 5)}${wheel(-6, 5)}`;
  const SHIP = `<g transform="scale(.8)">${puffs(-36, -60, 3, 7, '#8a8f98', 3.5)}
      <path d="M-70 -14 H64 L52 4 H-62Z" fill="#c0392b"/><path d="M-70 -14 H64 L62 -8 H-68Z" fill="#23313f"/>
      <rect x="-60" y="-30" width="22" height="16" fill="#2f80ed"/><rect x="-36" y="-30" width="22" height="16" fill="#ffb627"/><rect x="-12" y="-30" width="22" height="16" fill="#2fb35a"/><rect x="12" y="-30" width="22" height="16" fill="#e63946"/>
      <rect x="-48" y="-46" width="22" height="16" fill="#e63946"/><rect x="-24" y="-46" width="22" height="16" fill="#2f80ed"/><rect x="0" y="-46" width="22" height="16" fill="#ffb627"/>
      <rect x="38" y="-38" width="18" height="24" fill="#f4f6f8"/><rect x="-40" y="-60" width="8" height="14" fill="#555b63"/></g>`;

  const sailboat = (c, fur) => `<g class="boat-rock"><path d="M-26 -6 H26 L18 6 H-20Z" fill="${c}"/>
      <path d="M-24.6 -2 H24.2 M-22.6 2 H21.4" stroke="#000" stroke-width=".7" opacity=".22"/><path d="M-20 6 H18 L17 3.6 H-21Z" fill="#000" opacity=".25"/>
      <circle cx="-12" cy="-1" r="1.6" fill="#cfefff" stroke="#fff" stroke-width=".8"/><circle cx="-4" cy="-1" r="1.6" fill="#cfefff" stroke="#fff" stroke-width=".8"/>
      <path d="M-26 -6 H26" stroke="#fff" stroke-width="2"/><path d="M-27 -6 L-24.5 -9 M27 -6 L24.5 -9" stroke="#fff" stroke-width="1.4"/>
      <path d="M2.6 -32 h3.2 v3.6 h-3.2Z" fill="#ffd45a" stroke="#6b5a4a" stroke-width=".8"/><path d="M2.2 -32.6 h4 M4.2 -32.6 v-1.6" stroke="#6b5a4a" stroke-width=".8"/>
      <path d="M-2 -6 V-52" stroke="#6b5a4a" stroke-width="2.5"/><path d="M0 -50 L22 -10 H0Z" fill="#fff"/><path d="M-4 -46 L-22 -10 H-4Z" fill="#f4f6f8"/><path d="M-2 -52 l10 3 l-10 3Z" fill="#ffd23f"/>
      ${monkeyHead(12, -11, fur)}</g>`;
  const WHALE = `<g class="whale-bob"><path d="M-34 0 L-50 -16 L-45 0 L-52 10Z" fill="#4a6fa5"/>
      <path d="M-36 6 Q-32 -18 0 -20 Q30 -20 36 2 Q20 10 -36 6Z" fill="#4a6fa5"/><path d="M-26 4 Q0 10 32 2" stroke="#9cc0ea" stroke-width="3" fill="none"/>
      <circle cx="20" cy="-7" r="2.3" fill="#23313f"/><circle cx="20.8" cy="-7.7" r=".8" fill="#fff"/><path d="M24 -1 q6 3 10 -1" stroke="#23313f" stroke-width="1.6" fill="none"/>
      <circle cx="14" cy="-2" r="3" fill="#ff9aa2" opacity=".6"/>
      <g class="spout"><path d="M6 -20 q-6 -14 -14 -16 M6 -20 v-20 M6 -20 q6 -14 14 -16" stroke="#dff4ff" stroke-width="3.2" fill="none" stroke-linecap="round"/>
        <circle cx="-9" cy="-37" r="3.2" fill="#dff4ff"/><circle cx="21" cy="-37" r="3.2" fill="#dff4ff"/><circle cx="6" cy="-44" r="3.2" fill="#dff4ff"/></g>
      <ellipse cx="0" cy="8" rx="46" ry="4.5" fill="#e6f9ff" opacity=".75"/></g>`;

  // A friend monkey (different fur and shirt). hat = party hat.
  const BOW = '<path d="M14 -24 l11 -7 v14Z M14 -24 l-10 -8 v15Z" fill="#ff5b7a" stroke="#c9304f" stroke-width="1.5"/><circle cx="14" cy="-24" r="3.4" fill="#ff8fa3"/>';
  // Mom looks like a grown-up: a dress, a pearl necklace and a handbag (body), eyelashes (head); no bow (that's the sister's)
  const MOM_DRESS = (c) => `<path d="M-19 2 Q-24 16 -29 27 H29 Q24 16 19 2Z" fill="${c}"/><path d="M-27 24 H27" stroke="#fff" stroke-width="2.5" opacity=".5"/>`;
  const MOM_BODY = `${[-12, -8, -4, 0, 4, 8, 12].map((x) => `<circle cx="${x}" cy="${-19 + Math.abs(x) * -0.12 + (12 - Math.abs(x)) * 0.35}" r="2.1" fill="#fff" stroke="#d9dde2" stroke-width=".6"/>`).join('')}
      <path d="M22 4 Q30 0 34 12" stroke="#7a4b24" stroke-width="2" fill="none"/><rect x="26" y="11" width="15" height="12" rx="3" fill="#ffb627" stroke="#c98a12" stroke-width="1.5"/><path d="M26 15 h15" stroke="#c98a12" stroke-width="1.2"/>`;
  const MOM_LASHES = '<path d="M-14 -9 l-4 -3 M-12 -12 l-2 -4 M14 -9 l4 -3 M12 -12 l2 -4" stroke="#23313f" stroke-width="1.8" stroke-linecap="round"/>';
  const TIE = '<path d="M0 -21 l-4 4 l4 21 l4 -21Z" fill="#e63946"/><path d="M-5 -24 h10 l-5 4Z" fill="#c0392b"/>';
  // the delivery driver: a yellow cap, and the parcel held in front of him with both hands (see the new toy)
  const CAP = '<path d="M-25 -10 C-26 -39 26 -39 25 -10Z" fill="#ffb627"/><path d="M-24 -11 Q0 -1 24 -11 Q0 -6 -24 -11Z" fill="#e09b12"/><circle cx="0" cy="-32" r="2.6" fill="#e09b12"/>';
  const PARCEL = (fur) => `<g class="parcel"><rect x="-32" y="-22" width="64" height="52" rx="2" fill="#c98f4f" stroke="#8b5a2b" stroke-width="3.5"/>
      <path d="M-32 -22 H32 L25 -32 H-25Z" fill="#d9a36a" stroke="#8b5a2b" stroke-width="3.5" stroke-linejoin="round"/><path d="M0 -32 V30" stroke="#e6c27a" stroke-width="7"/>
      <circle cx="-31" cy="4" r="6" fill="${fur}"/><circle cx="31" cy="4" r="6" fill="${fur}"/></g>`;
  const buddy = (fur, shirt, hat, face = '#f2d4b5', extra = '') => `<g class="bd-bob">
      <path d="M16 12 C46 14 52 -18 34 -26 C26 -28 24 -18 32 -16" stroke="${fur}" stroke-width="6" fill="none" stroke-linecap="round"/>
      <ellipse class="foot fl" cx="-11" cy="24" rx="9" ry="6" fill="${fur}"/><ellipse class="foot fr" cx="11" cy="24" rx="9" ry="6" fill="${fur}"/>
      <ellipse cx="0" cy="0" rx="22" ry="26" fill="${shirt}"/>${extra === 'mom' ? MOM_DRESS(shirt) : ''}<path d="M-12 -18 Q0 -10 12 -18" stroke="#fff" stroke-width="3" fill="none" opacity=".6"/>
      <path d="M-18 -8 Q-34 6 -24 20 M18 -8 Q34 6 24 20" stroke="${shirt}" stroke-width="9" fill="none" stroke-linecap="round"/>
      <circle cx="-24" cy="21" r="5" fill="${fur}"/><circle cx="24" cy="21" r="5" fill="${fur}"/>
      ${extra === 'tie' ? TIE : ''}${extra === 'mom' ? MOM_BODY : ''}${extra === 'courier' ? PARCEL(fur) : ''}
      <g class="umbrella"><path d="M14 18 L4 -86" stroke="#6b4423" stroke-width="3" stroke-linecap="round"/><path d="M-44 -78 Q2 -118 48 -78 Q36 -85 25 -78 Q14 -85 2 -78 Q-10 -85 -21 -78 Q-32 -85 -44 -78Z" fill="#ff5b4a" stroke="#c0392b" stroke-width="2.5" stroke-linejoin="round"/><path d="M2 -78 Q4 -100 2 -112 M-21 -78 Q-14 -98 0 -110 M25 -78 Q18 -98 4 -110" stroke="#c0392b" stroke-width="1.6" fill="none"/></g>
      <g transform="translate(0 -40)">
        <circle cx="-26" cy="0" r="10" fill="${fur}"/><circle cx="-26" cy="0" r="6" fill="${face}"/><circle cx="26" cy="0" r="10" fill="${fur}"/><circle cx="26" cy="0" r="6" fill="${face}"/>
        <circle cx="0" cy="0" r="26" fill="${fur}"/><ellipse cx="0" cy="8" rx="18" ry="14" fill="${face}"/>
        <circle cx="-8" cy="-4" r="9" fill="${face}"/><circle cx="8" cy="-4" r="9" fill="${face}"/>
        <circle cx="-7" cy="-4" r="3.6" fill="#23313f"/><circle cx="7" cy="-4" r="3.6" fill="#23313f"/><circle cx="-6" cy="-5.5" r="1.2" fill="#fff"/><circle cx="8" cy="-5.5" r="1.2" fill="#fff"/>
        <path d="M-9 10 Q0 21 9 10 Z" fill="#5a2d0c"/><circle cx="-15" cy="6" r="4" fill="#ff9aa2" opacity=".6"/><circle cx="15" cy="6" r="4" fill="#ff9aa2" opacity=".6"/>
        ${SHADES}
        ${extra === 'bow' ? BOW : ''}${extra === 'mom' ? MOM_LASHES : ''}${extra === 'courier' ? CAP : ''}
        ${hat ? `<path d="M-15 -20 L5 -66 L17 -16Z" fill="${hat}"/><path d="M-9 -32 L13 -28 M-3 -46 L10 -43" stroke="#fff" stroke-width="3"/><circle cx="5" cy="-66" r="5" fill="#ffd23f"/>` : ''}
      </g></g>`;
  // Eclipse glasses (dark lenses), shown only during a solar eclipse
  const SHADES = `<g class="shades"><path d="M-18 -9 h14 v7 q-7 6 -14 0Z M4 -9 h14 v7 q-7 6 -14 0Z" fill="#14171c" stroke="#ffd23f" stroke-width="1.6"/>
      <path d="M-4 -7 h8 M-18 -8 l-8 -3 M18 -8 l8 -3" stroke="#ffd23f" stroke-width="2"/></g>`;
  const MONKEY_SC = 0.4;   // how big a monkey is in the city (smaller than a car, much smaller than a truck or a bus)
  const MONKEY_FIT = `translate(0 ${-30 * MONKEY_SC}) scale(${MONKEY_SC})`;   // Bobo-sized, standing on the origin
  const HEAD_H = 100 * MONKEY_SC;   // (from the feet to the top of the head)
  const RIDE_SC = 0.35;             // a monkey on a bike (the same size as a walking monkey)
  // A monkey riding a bike, seen from the side (faces right; the wheels touch the ground at y = 0).
  // shirt = null: just fur with a light belly (Bobo). The legs pedal and the wheels turn.
  const sideWheel = (x) => `<g transform="translate(${x} -15)"><circle r="15" fill="none" stroke="#23313f" stroke-width="4"/>
      <g class="wheelspin"><path d="M-13 0 H13 M0 -13 V13 M-9 -9 L9 9 M9 -9 L-9 9" stroke="#9aa5b1" stroke-width="1.3"/></g><circle r="2.6" fill="#555b63"/></g>`;
  const sideRider = (fur, shirt, pack = false) => `<g class="rider">
      <path d="M-12 -50 C-30 -48 -36 -64 -28 -75" stroke="${fur}" stroke-width="5" fill="none" stroke-linecap="round"/>
      ${pack ? '<rect x="-28" y="-77" width="15" height="25" rx="5" fill="#ff6b4a"/><rect x="-28" y="-62" width="6" height="7" rx="2" fill="#e04f30"/>' : ''}
      <g transform="translate(-6 -44)"><g class="leg-b"><path d="M0 0 L12 12 L8 27" stroke="${fur}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/><ellipse cx="10" cy="28" rx="5" ry="3" fill="${fur}" opacity=".75"/></g></g>
      ${sideWheel(-27)}${sideWheel(27)}<circle cx="23" cy="-33" r="2.6" fill="#fff3a8"/><path class="beam" d="M25 -32 L66 -42 L66 -20Z"/>
      <path d="M-27 -15 L0 -15 L-8 -38 Z M0 -15 L19 -38 L-8 -38 M27 -15 L19 -38 L17 -48 M12 -49 H23" stroke="#ff5b4a" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M-15 -40 H-2" stroke="#23313f" stroke-width="4.5" stroke-linecap="round"/><circle cx="0" cy="-15" r="4" fill="#555b63"/>
      <ellipse cx="-5" cy="-55" rx="11" ry="15" transform="rotate(22 -5 -55)" fill="${shirt || fur}"/>
      ${shirt ? '' : '<ellipse cx="-1" cy="-54" rx="5.5" ry="10" transform="rotate(22 -1 -54)" fill="#e8c39e"/>'}
      ${pack ? '<path d="M-14 -66 Q-6 -60 -2 -48" stroke="#e04f30" stroke-width="3.5" fill="none" stroke-linecap="round"/>' : ''}
      <g transform="translate(-6 -44)"><g class="leg-a"><path d="M0 0 L12 12 L8 27" stroke="${fur}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="10" cy="28" rx="5" ry="3" fill="${fur}"/></g></g>
      <path d="M0 -63 Q10 -57 17 -48" stroke="${shirt || fur}" stroke-width="6" stroke-linecap="round" fill="none"/><circle cx="17" cy="-48" r="3.5" fill="${fur}"/>
      <g transform="translate(6 -76)">
        <circle cx="-9" cy="-2" r="6" fill="${fur}"/><circle cx="-9" cy="-2" r="3.5" fill="#e8c39e"/><circle r="13" fill="${fur}"/>
        <ellipse cx="5" cy="1" rx="8" ry="8.5" fill="#e8c39e"/><ellipse cx="11" cy="5" rx="6" ry="4.5" fill="#e8c39e"/>
        <circle cx="6" cy="-2" r="2.3" fill="#23313f"/><circle cx="6.8" cy="-2.8" r=".8" fill="#fff"/><circle cx="15.5" cy="3.6" r=".9" fill="#5a2d0c"/>
        <path d="M9 8 q4 3 8 -1" stroke="#5a2d0c" stroke-width="1.4" fill="none" stroke-linecap="round"/><circle cx="2.5" cy="5" r="2.6" fill="#ff9aa2" opacity=".55"/>
      </g></g>`;
  // Friends come in different shades: golden, dark brown, red-brown, grey…
  const FRIENDS = { golden: ['#d4a24c', '#f6e2c4'], dark: ['#4a3426', '#d9b38c'], red: ['#b0602e', '#f2d4b5'], grey: ['#8d8f94', '#ece2d6'], tan: ['#c98a5a', '#f6dcc0'],
    // Bobo's family: dad, mom and little sister
    dad: ['#6b4423', '#e3bb94'], mom: ['#a0703f', '#f2d4b5'], sister: ['#b07a44', '#f6dcc0'] };
  // the delivery van: the box truck, with its driver (grey, in a yellow cap like the one he wears outside) in the cab
  const VAN = truck.replace(monkeyHead(29, -28, '#a0673a'), monkeyHead(29, -28, FRIENDS.grey[0], 'cab-driver')
    .replace(/<\/g>$/, '<path d="M-5.6 -.8 C-5.8 -7.6 5.6 -7.6 5.4 -.8Z" fill="#ffb627"/><path d="M3.4 -2 h4.6 q0 1.5 -2.2 1.5 h-2.4Z" fill="#e09b12"/></g>'));
  const backRider = (fur) => `<g class="rider back-rider">
      <ellipse cx="22" cy="-12" rx="5" ry="11.5" fill="none" stroke="#23313f" stroke-width="3.5"/>
      <path d="M22 -12 L15 -40 M8 -42 H23" stroke="#ff5b4a" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <g class="pedal-l"><path d="M-3 -40 Q-10 -29 -6 -19" stroke="${fur}" stroke-width="6.5" fill="none" stroke-linecap="round" opacity=".8"/><ellipse cx="-6" cy="-17" rx="4" ry="2.6" fill="${fur}" opacity=".8"/></g>
      <ellipse cx="2" cy="-14" rx="6.5" ry="14" fill="none" stroke="#23313f" stroke-width="4"/><ellipse cx="2" cy="-14" rx="2" ry="4" fill="#555b63"/>
      <path d="M2 -14 L2 -37 M-5 -39 H9" stroke="#ff5b4a" stroke-width="4" fill="none" stroke-linecap="round"/>
      <g class="pedal-r"><path d="M8 -40 Q15 -29 11 -19" stroke="${fur}" stroke-width="6.5" fill="none" stroke-linecap="round"/><ellipse cx="11" cy="-17" rx="4" ry="2.6" fill="${fur}"/></g>
      <path d="M-6 -42 C-18 -40 -22 -52 -15 -58" stroke="${fur}" stroke-width="5" fill="none" stroke-linecap="round"/>
      <ellipse cx="3" cy="-55" rx="13" ry="16" fill="${fur}"/>
      <path d="M-8 -62 Q-3 -51 7 -43 M14 -62 Q19 -52 16 -44" stroke="${fur}" stroke-width="5.5" fill="none" stroke-linecap="round"/>
      <path d="M-4 -70 Q-7 -75 -3 -78 M11 -70 Q14 -75 10 -78" stroke="#e04f30" stroke-width="3" fill="none" stroke-linecap="round"/>
      <rect x="-7" y="-71" width="20" height="25" rx="6" fill="#ff6b4a"/><rect x="-4" y="-58" width="14" height="9" rx="2.5" fill="#e04f30"/><path d="M-4 -64 H10" stroke="#ffd23f" stroke-width="1.6"/>
      <circle cx="-10" cy="-82" r="5" fill="${fur}"/><circle cx="-10" cy="-82" r="2.8" fill="#e8c39e"/><circle cx="16" cy="-82" r="5" fill="${fur}"/><circle cx="16" cy="-82" r="2.8" fill="#e8c39e"/>
      <circle cx="3" cy="-82" r="13" fill="${fur}"/><path d="M-2 -91 Q3 -95 8 -91" stroke="#6b4423" stroke-width="2" fill="none" stroke-linecap="round"/></g>`;
  const frontRider = (fur, shirt, pack = false) => `<g class="rider front-rider">
      <g class="pedal-l"><path d="M-6 -40 Q-12 -29 -8 -19" stroke="${fur}" stroke-width="6.5" fill="none" stroke-linecap="round"/><ellipse cx="-8" cy="-17" rx="4" ry="2.6" fill="${fur}"/></g>
      <g class="pedal-r"><path d="M6 -40 Q12 -29 8 -19" stroke="${fur}" stroke-width="6.5" fill="none" stroke-linecap="round"/><ellipse cx="8" cy="-17" rx="4" ry="2.6" fill="${fur}"/></g>
      <ellipse cx="0" cy="-14" rx="6.5" ry="14" fill="none" stroke="#23313f" stroke-width="4"/><ellipse cx="0" cy="-14" rx="2" ry="4" fill="#555b63"/>
      <path d="M0 -14 V-40 M-15 -45 H15" stroke="#ff5b4a" stroke-width="4" fill="none" stroke-linecap="round"/>
      <ellipse cx="0" cy="-55" rx="13" ry="16" fill="${shirt || fur}"/>${shirt ? '' : '<ellipse cx="0" cy="-52" rx="7.5" ry="10" fill="#e8c39e"/>'}
      ${pack ? '<path d="M-9 -68 V-50 M9 -68 V-50" stroke="#e04f30" stroke-width="3.4" stroke-linecap="round"/>' : ''}
      <path d="M-10 -63 Q-16 -54 -14 -45 M10 -63 Q16 -54 14 -45" stroke="${shirt || fur}" stroke-width="5.5" fill="none" stroke-linecap="round"/>
      <g transform="translate(0 -82)"><circle cx="-13" cy="0" r="5" fill="${fur}"/><circle cx="-13" cy="0" r="2.8" fill="#e8c39e"/><circle cx="13" cy="0" r="5" fill="${fur}"/><circle cx="13" cy="0" r="2.8" fill="#e8c39e"/>
        <circle r="13" fill="${fur}"/><ellipse cx="0" cy="4" rx="9" ry="7" fill="#e8c39e"/><circle cx="-4" cy="-2" r="4.4" fill="#e8c39e"/><circle cx="4" cy="-2" r="4.4" fill="#e8c39e"/>
        <circle cx="-3.6" cy="-2" r="1.8" fill="#23313f"/><circle cx="3.6" cy="-2" r="1.8" fill="#23313f"/><path d="M-4.5 5 Q0 9.5 4.5 5" stroke="#5a2d0c" stroke-width="1.6" fill="none" stroke-linecap="round"/></g></g>`;
  // a small parked bike (side view) for the bike racks
  const PARKED_BIKE = '<g transform="scale(.29)"><circle cx="-26" cy="-14" r="14" fill="none" stroke="#23313f" stroke-width="4"/><circle cx="26" cy="-14" r="14" fill="none" stroke="#23313f" stroke-width="4"/><path d="M-26 -14 L0 -14 L-8 -36 Z M0 -14 L18 -36 L-8 -36 M26 -14 L18 -36 L16 -44 M11 -45 H22 M-14 -38 H-2" stroke="#ff5b4a" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>';
  const rack = (x, y, k) => `<g transform="translate(${x} ${y})"><path d="${[0, 8, 16, 24].map((rx) => `M${rx} 0 v-7 q0 -4 4 -4 q4 0 4 4 v7`).join(' ')}" stroke="#8a939d" stroke-width="1.6" fill="none"/>
      <g data-k="bikes_${k}" class="fade hide"><g transform="translate(6 0)">${PARKED_BIKE}</g>${[2, 3, 4].map((n) => `<g data-k="bikes${n}_${k}" class="fade hide" transform="translate(${6 + (n - 1) * 8} 0)">${PARKED_BIKE}</g>`).join('')}</g></g>`;
  const rider = (fur, shirt, x) => `<g class="tcar" data-lane="bike" data-x="${x}" style="transform:translateX(${x}px)"><g transform="translate(0 466.5) scale(.32)">${sideRider(fur, shirt)}</g></g>`;

  // cars looping along the road (lane A goes left, lane B goes right), each with a happy monkey driver
  const LANE_A = 468, LANE_B = 477;
  // (big vehicles are drawn bigger: a bus or a delivery truck is much taller than a monkey)
  const MODEL_SCALE = { car: 1.15, van: 1.2, pickup: 1.17, boxTruck: 1.45, bus: 1.45 };
  const MODEL_SIZE = { car: [-32, 34], van: [-35, 36], pickup: [-35, 34], boxTruck: [-44, 36], bus: [-54, 50] };   // (back and front, facing right)
  // a vehicle on the main road, starting at x (the traffic model drives it, see "Smart traffic")
  // (the traffic model picks each vehicle's kind and colour: mostly little cars, big ones only now and then)
  const laneCar = (lane, x) => `<g class="tcar puffing" data-lane="${lane}" data-x="${x}" style="transform:translateX(${x}px)"><g></g></g>`;

  function buildSVG(u) {
    const piers = (y, h) => [-300, -200, -100, -10, 870, 960, 1060, 1160].map((x) =>
      `<rect x="${x}" y="${y}" width="12" height="${h}" fill="#9aa5b1"/>`).join('');
    return `
<svg class="scene-main" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Bobo's City" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="${u}beachClip"><rect x="-200" y="486" width="1200" height="200"/></clipPath>
    <pattern id="${u}tufts" width="26" height="17" patternUnits="userSpaceOnUse"><path d="M3 13 l1.4 -4 l1.4 4 M7 13 l.8 -3 M15 6 l1.2 -3.6 l1.2 3.6 M21 15 l1 -3 l1 3 M11 16 l.7 -2.5" stroke="#2e6b2a" stroke-width=".9" fill="none" opacity=".5"/></pattern>
    <linearGradient id="${u}sea" gradientUnits="userSpaceOnUse" x1="0" y1="285" x2="0" y2="900"><stop offset="0" class="st-sea-top"/><stop offset=".35" class="st-sea-bot"/><stop offset="1" class="st-sea-deep"/></linearGradient>
  </defs>
  <g class="camera">

  <g data-k="skyClouds"></g>
  <!-- airplanes now and then, high up (far away, so they're small) -->
  <g class="plane" style="animation-duration:150s;animation-delay:-120s"><g transform="translate(0 112) scale(.32)">${PLANE}</g></g>
  <g class="plane left" style="animation-duration:210s;animation-delay:-40s"><g transform="translate(0 138) scale(-.22 .22)">${PLANE}</g></g>
  ${gullFlight(1, 128, 0.5, 30, -4, false, [16, 13], [4, 0.42, 1.7])}${gullFlight(2, 228, 0.28, 40, -20, true, [10, 11], [3, 0.36, 2.3])}${gullFlight(3, 540, 0.6, 26, -11, false, [8, 9], [5, 0.46, 1.2])}
  <!-- one hawk circling high above the city -->
  <g data-k="hawk" class="fade"><g class="hawk-fly"><g class="alt" style="--alt:40px;animation-duration:17s"><g transform="translate(0 165) scale(-0.55 0.55)">${HAWK}</g></g></g></g>

  <g data-k="seaFx"></g>

  <!-- far away: a volcano island; its trees and animals come and go with the climate -->
  <g data-k="boltsBack"></g>
  ${VOLCANO}
  <g data-k="boltsFar"></g>
  ${DEEP}<ellipse class="lagoon" cx="${LAGOON.cx}" cy="${LAGOON.cy}" rx="${LAGOON.rx}" ry="${LAGOON.ry}"/>
  <!-- offshore wind turbines (a reward): standing in the sea, in front of its darker deep water -->
  ${item('turbines', 0, 0, `${turbine(36, 300, 1, 0)}${turbine(82, 296, 0.85, -0.7)}${turbine(122, 293, 0.7, -1.3)}`, 'fade')}
  <g data-k="farFish" class="fade"><g class="swim" style="animation-duration:60s;animation-delay:-10s"><g transform="translate(0 346) scale(.28)">${fish('#ffd23f')}</g></g>
    <g class="swim" style="animation-duration:66s;animation-delay:-25s"><g transform="translate(0 360) scale(.3)">${fish('#7ad3ff')}</g></g></g>

  <!-- bridges: the train and the road go across the sea to the other towns -->
  <!-- corals and seaweed on the sea floor (under everything else in the sea) -->
  <g data-k="reef" class="reef">${SCATTER.corals}</g>
  <g data-k="seaweed" class="fade">${SCATTER.weeds}</g>
  <!-- the island -->
  <path class="foam" d="M30 298 C160 284 640 284 770 298 C808 304 814 360 812 432 C810 508 790 538 744 538 L56 538 C10 538 -10 508 -12 432 C-14 360 -6 304 30 298Z" fill="none" stroke="#e6f9ff" stroke-width="5" opacity=".7"/>
  <path d="M34 296 C160 282 640 282 766 296 C800 302 808 360 806 430 C804 502 786 534 744 534 L56 534 C14 534 -4 502 -6 430 C-8 360 0 302 34 296Z" fill="#fbe3a2"/>
  <path data-k="seaRise" class="sea-rise" clip-path="url(#${u}beachClip)" d="M34 296 C160 282 640 282 766 296 C800 302 808 360 806 430 C804 502 786 534 744 534 L56 534 C14 534 -4 502 -6 430 C-8 360 0 302 34 296Z" fill="none" stroke="url(#${u}sea)"/>
  <path class="grass" d="M44 304 C170 292 630 292 756 304 C786 310 792 360 790 430 C788 478 770 490 738 490 L62 490 C30 490 12 478 10 430 C8 360 14 310 44 304Z"/>
  <path class="grass light" d="M60 310 C180 300 620 300 740 310 C766 316 770 340 760 352 L40 352 C30 340 34 316 60 310Z"/>
  <path d="M44 304 C170 292 630 292 756 304 C786 310 792 360 790 430 C788 478 770 490 738 490 L62 490 C30 490 12 478 10 430 C8 360 14 310 44 304Z" fill="url(#${u}tufts)"/>
  <!-- the bridge pillars: they stand on the beach and in the water -->
  ${piers(320, 50)}${piers(478, 70)}

  <!-- lightning behind the skyscrapers (the buildings hide the bottom of it, so it looks far away) -->
  <g data-k="boltsMid"></g>
  <!-- far back: skyscrapers and the power plant -->
  <g class="towers" data-bake="towers">
<rect x="282" y="312" width="198" height="5" rx="2.5" fill="#23313f" opacity=".16"/>
    <rect x="286" y="190" width="40" height="124" fill="#8fb3d9"/><rect x="286" y="190" width="40" height="8" fill="#6f93b9"/>${towerDetail(286, 190, 40, 124, 204, 13, 7, '#6f93b9')}
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((r) => `<rect class="win${(r * 3 + 2) % 5 < 2 ? ' unlit' : ''}" x="292" y="${204 + r * 13}" width="10" height="7"/><rect class="win${(r * 3 + 4) % 5 < 2 ? ' unlit' : ''}" x="310" y="${204 + r * 13}" width="10" height="7"/>`).join('')}${towerWins([292, 310], 204, 13, 8, 10, 7)}
    <rect x="332" y="140" width="52" height="174" fill="#f2c94c"/>${towerDetail(332, 140, 52, 174, 152, 14, 10, '#c9a02f')}<path d="M332 140 L358 118 L384 140Z" fill="#e0a92f"/><path d="M358 118 V100" stroke="#e0a92f" stroke-width="3"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => `<rect class="win${(r * 3 + 6) % 5 < 2 ? ' unlit' : ''}" x="339" y="${152 + r * 14}" width="10" height="8"/><rect class="win${(r * 3 + 8) % 5 < 2 ? ' unlit' : ''}" x="353" y="${152 + r * 14}" width="10" height="8"/><rect class="win${(r * 3 + 10) % 5 < 2 ? ' unlit' : ''}" x="367" y="${152 + r * 14}" width="10" height="8"/>`).join('')}${towerWins([339, 353, 367], 152, 14, 11, 10, 8)}
    <rect x="390" y="172" width="46" height="142" fill="#ff9f80"/><rect x="390" y="172" width="46" height="6" fill="#e9805e"/>${towerDetail(390, 172, 46, 142, 186, 14, 8, '#d9704e')}
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((r) => `<rect class="win${(r * 3 + 12) % 5 < 2 ? ' unlit' : ''}" x="397" y="${186 + r * 14}" width="12" height="8"/><rect class="win${(r * 3 + 14) % 5 < 2 ? ' unlit' : ''}" x="417" y="${186 + r * 14}" width="12" height="8"/>`).join('')}${towerWins([397, 417], 186, 14, 9, 12, 8)}
    <rect x="442" y="222" width="34" height="92" fill="#9fd8c9"/>${towerDetail(442, 222, 34, 92, 232, 13, 5, '#6fb8a5')}
    ${[0, 1, 2, 3, 4, 5].map((r) => `<rect class="win${(r * 3 + 16) % 5 < 2 ? ' unlit' : ''}" x="448" y="${232 + r * 13}" width="9" height="7"/><rect class="win${(r * 3 + 18) % 5 < 2 ? ' unlit' : ''}" x="462" y="${232 + r * 13}" width="9" height="7"/>`).join('')}${towerWins([448, 462], 232, 13, 6, 9, 7)}
    ${item('solarTowers', 0, 0, `<g transform="translate(334 132) scale(.5)">${solar(14, 6)}</g><g transform="translate(392 164)">${solar(9, 4)}</g>`, 'fade')}
  </g>
  <!-- the railway (behind the power plant and the power line: they stand closer to us) -->
  <rect x="-800" y="316" width="2600" height="6" fill="#8b7a68"/><path d="M-800 316 H1800" stroke="#4a5563" stroke-width="2"/>
  <g data-k="trains"><g class="trainrun" style="animation-duration:26s;animation-delay:-6s"><g transform="translate(0 316) scale(.95)" class="train">${TRAIN}</g></g>
    <g data-k="train2" class="fade hide"><g class="trainrun back" style="animation-duration:26s;animation-delay:-19s"><g transform="translate(0 316) scale(-.95 .95)" class="train">${TRAIN}</g></g></g></g>
  <g data-k="trainFx"></g>
  <!-- energy: electricity flows from the power plant to the city along the wire -->
  <g class="powerline"><path d="M490 262 V318 M560 262 V318 M626 262 V318" stroke="#6b5a4a" stroke-width="3"/><path d="M484 262 H632 M484 262 L490 256 L496 262" stroke="#6b5a4a" stroke-width="2" fill="none"/>
    <path d="M478 266 Q522 274 560 266 Q596 274 653 266" stroke="#3a3f47" stroke-width="1.6" fill="none"/>
    <g data-k="energy" class="energy">${[0, 1, 2, 3].map((k) => `<circle cx="652" cy="268" r="3.4" style="animation-delay:${-k * 0.75}s"/>`).join('')}</g></g>
  <g class="plant" data-bake="plant">
    <g data-k="plantSmoke" class="plant-smoke">
      <g data-k="ps1" class="fade">${puffs(744, 214, 4, 9, '#9aa3ad', 5)}</g>
      <g data-k="ps2" class="fade hide">${puffs(744, 214, 4, 14, '#7f8893', 4.4)}</g>
      <g data-k="ps3" class="fade hide">${puffs(744, 214, 5, 20, '#6b737d', 4)}</g>
      <g data-k="ps4" class="fade hide">${puffs(744, 214, 5, 27, '#555c66', 3.6)}</g>
    </g>
    ${item('plantBurst', 0, 0, puffs(744, 214, 6, 24, '#4b525c', 2.2), 'fade')}
<rect x="640" y="338" width="124" height="6" rx="3.0" fill="#23313f" opacity=".16"/><rect x="643" y="331" width="118" height="8" rx="2" fill="#c9c2b0"/><path d="M643 331 H761" stroke="#fff" stroke-width="1.5" opacity=".6"/>
    <rect x="650" y="276" width="86" height="58" rx="3" fill="#a9b2bc"/>${wallDetail(650, 276, 86, 58, '#8a939d', 'metal', 4)}<rect x="650" y="270" width="86" height="8" fill="#8a939d"/>
    <rect x="658" y="298" width="28" height="36" rx="1" fill="#5b636d"/><path d="M660 300 h24 v34 h-24Z" fill="#7d8691"/>
    <path d="${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => `M660 ${303.5 + k * 3.5} H684`).join(' ')}" stroke="#5b636d" stroke-width=".9" opacity=".7"/><rect x="668" y="330" width="8" height="2" rx="1" fill="#4a5563"/>
    <rect class="win" x="694" y="288" width="12" height="10"/><rect class="win" x="712" y="288" width="12" height="10"/>${winDetail([[694, 288, 12, 10], [712, 288, 12, 10]], '#e8edf2')}
    <path d="M734 334 L738 216 L750 216 L754 334Z" fill="#f4f6f8"/><path d="M737 236 h14 M736 260 h16 M735 284 h18" stroke="#e63946" stroke-width="9"/>
    <path d="M668 288 l6 -9 l-2 6 h6 l-7 10 l2 -7Z" fill="#ffd23f"/>
    <!-- where the power line goes in: a transformer box on the roof, with the wire on its insulator -->
    <rect x="655" y="259" width="15" height="11" rx="1.5" fill="#7d8691" stroke="#5b636d" stroke-width="1"/><path d="M658 262 h9 M658 265 h9" stroke="#5b636d" stroke-width="1"/>
    <path d="M653 266 h2" stroke="#3a3f47" stroke-width="1.6"/><circle cx="653.2" cy="266" r="1.8" fill="#e8e1d0" stroke="#8a7a66" stroke-width=".8"/>
    <path d="M664 268 l2 -4 l-1 2.6 h2.4 l-2.6 4 l.8 -2.8Z" fill="#ffd23f"/>
  </g>

  <g class="station closed" data-bake="station">
<rect x="186" y="329" width="94" height="5" rx="2.5" fill="#23313f" opacity=".16"/><rect x="188" y="321" width="90" height="9" fill="#c9c2b0"/><path d="M188 321 H278" stroke="#fff" stroke-width="2" opacity=".6"/>
    <rect x="188" y="327.6" width="90" height="2.6" fill="#9a9284"/><rect x="188" y="321" width="90" height="9.2" fill="none" stroke="#7e766a" stroke-width="1"/>
    <path d="M190.5 323.6 H275.5" stroke="#ffd23f" stroke-width="1.1" stroke-dasharray="3 2"/>
    <path d="M196 321 V292 M270 321 V292" stroke="#6b5a4a" stroke-width="3"/><path d="M182 292 H284 L278 284 H188Z" fill="#e63946"/>
    <rect x="220" y="294" width="26" height="9" rx="2" fill="#2f80ed"/><path d="M226 300 h14" stroke="#fff" stroke-width="2"/>
    <path d="M258 292 v3" stroke="#4a5563" stroke-width="1"/><path d="M255 295 h6 l-1 3.4 h-4Z" fill="#ffe9a3" stroke="#4a5563" stroke-width=".8"/>
  </g>

  <!-- trees in the background -->
  ${tree(22, 340, 0.62)}${tree(412, 336, 0.62)}${tree(508, 330, 0.55)}${tree(782, 338, 0.62)}
  <!-- the tree between the shop and the power plant: behind the shop, in front of the plant (drawn before the shops) -->
  ${tree(643, 340, 0.75)}
  <!-- a nest at the top of the tree; the chicks are gone when it gets too hot -->
  <g transform="translate(647 297)">${NEST.replace('MOM', songbird(0, 0, '#ff5b4a', 0))}</g>

  <!-- back row: the friend's house, thrift store, mall (and the paths in front of them) -->
  <!-- the streets up to the school, the station and the shops: asphalt, just like the main road -->
  <!-- (it ends left of the school in a turning circle, with the pavement round it; past the park it stops at the
       park's car park, and the grass beyond is the cows' field) -->
  <circle cx="31" cy="371.5" r="13.6" class="pave"/>
  <rect x="26" y="362" width="696" height="4" class="pave"/>
  <rect x="26" y="366" width="696" height="11" class="road"/>
  <circle cx="31" cy="371.5" r="10" class="road"/><path d="M33.4 361.8 A10 10 0 1 0 33.4 381.2" stroke="#b5ad9b" stroke-width=".9" fill="none"/>
  <path d="M46 371.5 H214 M250 371.5 H712" stroke="#fff" stroke-width="1.1" stroke-dasharray="8 7" opacity=".8"/>
  <!-- (it goes on past the shops to the power plant: a driveway up to the plant's door, and a car park for the park) -->
  <rect x="655" y="336" width="36" height="27" class="pave"/>
  <rect x="661" y="336" width="24" height="31" class="road"/><path d="M673 340 V362" stroke="#fff" stroke-width="1.1" stroke-dasharray="5 5" opacity=".8"/>
  <path d="M661 336 V366 M685 336 V366" stroke="#b5ad9b" stroke-width="1"/><path d="M655.4 336 V362.4 M690.6 336 V362.4" stroke="#c4bca9" stroke-width=".8"/>
  <rect x="642" y="375" width="70" height="21" class="road"/><path d="M642.5 377 V395.5 H711.5 V377" stroke="#d6dbe0" stroke-width="1" fill="none"/><path d="M677 380 v14" stroke="#fff" stroke-width="1.2" opacity=".85"/>
  <g fill="#fff" opacity=".8" font-size="7" font-weight="900" font-family="Arial, sans-serif" text-anchor="middle"><text x="659.5" y="393">P</text><text x="694.5" y="393">P</text></g>
  <rect x="218" y="330.7" width="28" height="127.3" class="road"/><path d="M232 336 V364 M232 380 V440" stroke="#fff" stroke-width="1.1" stroke-dasharray="7 6" opacity=".8"/>
  <!-- parking bays on the street (school, station, shops) and bike racks -->
  <!-- the school's car park, across the street from the school -->
  <rect x="98" y="375" width="56" height="21" class="road"/><path d="M98.5 377 V395.5 H153.5 V377" stroke="#d6dbe0" stroke-width="1" fill="none"/>
  <text x="126" y="392" text-anchor="middle" fill="#fff" opacity=".8" font-size="7" font-weight="900" font-family="Arial, sans-serif">P</text>
  <!-- the shops' car park, right across the street from the thrift store and the mall -->
  <rect x="482" y="375" width="112" height="21" class="road"/><path d="M482.5 377 V395.5 H593.5 V377" stroke="#d6dbe0" stroke-width="1" fill="none"/><path d="M538 380 v14" stroke="#fff" stroke-width="1.2" opacity=".85"/>
  <g fill="#fff" opacity=".8" font-size="7" font-weight="900" font-family="Arial, sans-serif" text-anchor="middle"><text x="511" y="393">P</text><text x="565" y="393">P</text></g>
  <!-- a little car park by the station, to the right of the little street -->
  <rect x="244" y="333" width="56" height="21" class="road"/><path d="M246 333.5 H299.5 V353.5 H246" stroke="#d6dbe0" stroke-width="1" fill="none"/>
  <text x="274" y="351" text-anchor="middle" fill="#fff" opacity=".8" font-size="6" font-weight="900" font-family="Arial, sans-serif">P</text>
  ${rack(182, 365, 'school')}${rack(304, 356, 'station')}
  <!-- the recycling center (a reward) behind Bobo's house -->
  ${item('recycling', 358, 362, `<rect x="-24" y="-34" width="48" height="34" rx="3" fill="#2fb35a"/><path d="M-28 -34 H28 L24 -41 H-24Z" fill="#23863e"/>
      <g transform="translate(0 -20.5) scale(1.25) translate(-16 -16)"><path d="M14.87 9.6 A6.5 6.5 0 0 1 21.63 12.75 M22.11 18.22 A6.5 6.5 0 0 1 16 22.5 M11.02 20.18 A6.5 6.5 0 0 1 10.37 12.75" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round"/><path d="M19.52 13.71 L23.38 11.21 L22.5 15.77Z M16.22 20.19 L16.46 24.79 L12.95 21.74Z M12.26 14.09 L8.16 12 L12.56 10.49Z" fill="#fff" stroke="#fff" stroke-width=".5" stroke-linejoin="round"/></g>
      <rect x="-22" y="-7" width="11" height="7" fill="#2f80ed"/><rect x="-6" y="-7" width="11" height="7" fill="#ffd23f"/><rect x="10" y="-7" width="11" height="7" fill="#9aa5b1"/>`)}
  <!-- the veggie garden (a reward for the veggie meal): on the grass behind Bobo's house, between the recycling center
       and the thrift store (above the roof, so it shows) -->
  ${item('veggieGarden', 0, 0, `<rect x="379" y="345" width="31" height="7.5" rx="2.5" fill="#8b5a2b"/><path d="M381 347.5 H408" stroke="#6b4423" stroke-width="1.2" opacity=".6"/>${[385, 394.5, 404].map((x, k) =>
    `<g transform="translate(${x} 346)"><path d="M0 0 q-6 -8 -2 -14 M0 0 q6 -8 2 -14 M0 0 V-12" stroke="#3d9a2e" stroke-width="2.4" fill="none"/>${k % 2 ? '<circle cx="0" cy="-2" r="3" fill="#ff8c42"/>' : '<circle cx="0" cy="-6" r="5" fill="#7fe06a"/>'}</g>`).join('')}
      ${bee(392, 324, 0)}`)}
  <g class="school closed" data-bake="school">
<rect x="36" y="361" width="144" height="5" rx="2.5" fill="#23313f" opacity=".16"/><rect x="40" y="312" width="136" height="50" fill="#ffcf5a"/>${wallDetail(40, 312, 136, 50, '#d99a2b', 'bricks', 4)}<rect x="36" y="306" width="144" height="7" rx="2" fill="#c98f4f"/>
    <path d="M90 306 V290 L108 276 L126 290 V306Z" fill="#ffcf5a" stroke="#c98f4f" stroke-width="3"/><circle cx="108" cy="292" r="7" fill="#fff" stroke="#23313f" stroke-width="1.5"/>
    <path data-k="clockH" class="clock-hand" d="M108 292 V288.6" stroke="#23313f" stroke-width="1.6" stroke-linecap="round"/><path data-k="clockM" class="clock-hand" d="M108 292 V286.6" stroke="#23313f" stroke-width="1.1" stroke-linecap="round"/><circle cx="108" cy="292" r="1" fill="#23313f"/>
    ${[50, 70, 136, 156].map((x) => `<rect class="win" x="${x}" y="320" width="13" height="12" rx="1"/><rect class="win" x="${x}" y="337" width="13" height="11" rx="1"/>`).join('')}
    ${winDetail([50, 70, 136, 156].flatMap((x) => [[x, 320, 13, 12], [x, 337, 13, 11]]))}
    ${doubleDoor(98, 336, 20, 26, '#2f80ed', '#1d5fae')}
    <text x="108" y="328" text-anchor="middle" font-size="9" font-weight="900" fill="#c0392b">A B C</text>
    <path d="M108 276 V264" stroke="#9aa5b1" stroke-width="2"/><path d="M109 264 l12 4 l-12 4Z" fill="#ff6fa8" class="flag"/>
    ${item('solarSchool', 46, 296, solar(10, 3), 'fade')}
    ${item('swapBox', 74, 362, `<rect x="-12" y="-14" width="24" height="14" rx="2" fill="#c98f4f" stroke="#8b5a2b" stroke-width="1.5"/><circle cx="-5" cy="-17" r="4" fill="#ff5b4a"/><rect x="0" y="-22" width="8" height="8" fill="#2f80ed"/><path d="M-9 -7 h18" stroke="#fff" stroke-width="2"/>`)}
  </g>
  <g class="thrift closed" data-bake="thrift">
<rect x="420" y="361" width="84" height="5" rx="2.5" fill="#23313f" opacity=".16"/><rect x="424" y="324" width="76" height="38" fill="#b388ff"/>${wallDetail(424, 324, 76, 38, '#8a5fd8', 'bricks', 10)}<rect x="420" y="308" width="84" height="15" rx="3" fill="#7e57c2"/>
    <path d="M462 315.5 V313.6 q0 -2.4 2.3 -2.4 q2.1 0 2.1 2" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round"/>
    <path d="M462 315.5 L450.5 320.5 H473.5Z" stroke="#fff" stroke-width="1.9" fill="none" stroke-linejoin="round"/>
    ${[0, 1, 2, 3, 4, 5, 6].map((k) => `<path d="M${420 + k * 12} 323 h12 v6 q-6 5 -12 0Z" fill="${k % 2 ? '#fff' : '#ff6fa8'}"/>`).join('')}
    <rect class="win" x="430" y="336" width="20" height="18" rx="2"/><path d="M434 340 l3 -2 h6 l3 2 l-2 3 v8 h-8 v-8Z" fill="#2fb35a"/>
    <rect class="win" x="476" y="336" width="18" height="18" rx="2"/>${winDetail([[430, 336, 20, 18], [476, 336, 18, 18]], '#5e35b1')}
    ${doorDetail(455, 338, 16, 24, '#5e35b1', '#4527a0', true)}
    ${item('clothesRack', 505, 362, `<path d="M-14 0 V-24 H14 V0" stroke="#6b5a4a" stroke-width="2" fill="none"/><path d="M-11 -24 l-2 4 v12 h8 v-12 l-2 -4Z" fill="#ff6fa8"/><path d="M-1 -24 l-2 4 v12 h8 v-12 l-2 -4Z" fill="#ffd23f"/><path d="M8 -24 l-2 4 v12 h7 v-12 l-2 -4Z" fill="#2f80ed"/>`)}
  </g>
  <g class="mall closed" data-bake="mall">
<rect x="510" y="361" width="128" height="5" rx="2.5" fill="#23313f" opacity=".16"/><rect x="514" y="300" width="120" height="62" fill="#8fb3d9"/>${wallDetail(514, 300, 120, 62, '#6f93b9', 'panels', 4)}<rect x="510" y="294" width="128" height="8" rx="2" fill="#6f93b9"/>
    <rect x="548" y="304" width="52" height="15" rx="4" fill="#ff5b4a"/><path d="M566 309 h16 l-2 8 h-12Z M569 309 q5 -7 10 0" fill="none" stroke="#fff" stroke-width="2"/>
    ${[520, 538, 600, 618].map((x) => `<rect class="win" x="${x}" y="324" width="12" height="14" rx="1"/>`).join('')}
    ${winDetail([520, 538, 600, 618].map((x) => [x, 324, 12, 14]))}
    ${doubleDoor(560, 330, 28, 32, '#b9d4ee', '#5f83a9')}
    <text x="609" y="347" font-size="9" font-weight="900" fill="#fff">SALE</text>
  </g>
  <!-- (the shop's bike rack stands on the pavement in front of the shop, so it's drawn after it) -->
  ${rack(596, 365, 'mall')}
  ${item('cows', 0, 0, `<path d="M694 362 V348 M782 362 V348 M694 351 H782 M694 357 H782" stroke="#a0673a" stroke-width="2"/>
      <g transform="translate(714 362) scale(.8)">${cow(0, 0, false)}</g><g transform="translate(756 360) scale(.8)">${cow(0, 0, true)}</g>
      <g class="cow-gas">${puffs(700, 340, 3, 5, '#a6b48a', 3)}</g>`)}

  <!-- the bike group (a reward): Bobo's two friends ride to school together -->
  <g data-k="bikeFriends" class="fade hide"><g class="to-school"><g transform="translate(0 376) scale(-.18 .18)">${sideRider('#d4a24c', '#ffd23f')}</g>
    <g transform="translate(20 377) scale(-.18 .18)">${sideRider('#b0602e', '#2fb35a')}</g></g></g>
  <!-- street lights along the street at the back -->
  ${lamp(30, 362, false, 0.7)}${lamp(412, 362, false, 0.7)}
  <g data-k="backFx"></g>
  <!-- Bobo walks here while in the back row (so the houses stay in front of Bobo) -->
  <g data-k="backLayer"></g>
  <!-- on the near side of the street at the back (in front of whoever walks or rides along it) -->
  ${lamp(252, 384, false, 0.7)}${lamp(612, 384, true, 0.7)}
  <!-- road signs: the shops' car park and the park's (each on the left of its car park) -->
  <g class="signs">
    <path d="M636 396 V372" stroke="#6b7280" stroke-width="1.6"/><rect x="631" y="367" width="10" height="10" rx="2" fill="#2f80ed"/><text x="636" y="375" text-anchor="middle" font-size="7.5" font-weight="900" fill="#fff" font-family="Arial, sans-serif">P</text>
    <path d="M475 396 V372" stroke="#6b7280" stroke-width="1.6"/><rect x="470" y="367" width="10" height="10" rx="2" fill="#2f80ed"/><text x="475" y="375" text-anchor="middle" font-size="7.5" font-weight="900" fill="#fff" font-family="Arial, sans-serif">P</text>
  </g>

  <!-- front row: the houses, the garden, the park (drawn 20 lower than the numbers inside) -->
  <g transform="translate(0 20)">
  <!-- Bobo's driveway, to the right of the house (the family car parks at the top) -->
  <path d="M416 438 V392 Q416 388 420 388 H448 Q452 388 452 392 V438Z" class="road"/>
  <rect x="14" y="426" width="772" height="12" class="pave"/>
  <!-- the bike lane on this side of the road (Bobo bikes here, so he never has to cross the cars) -->
  <rect x="-800" y="432.5" width="2600" height="5.5" fill="#4c9a6a"/><path d="M-800 432.5 H1800" stroke="#fff" stroke-width="1" opacity=".8"/>
  ${[60, 180, 520, 700].map((x) => `<g transform="translate(${x} 435.35) scale(.05)" opacity=".7"><circle cx="-28" cy="0" r="14" fill="none" stroke="#fff" stroke-width="8"/><circle cx="28" cy="0" r="14" fill="none" stroke="#fff" stroke-width="8"/><path d="M-28 0 L-6 0 L10 -18 L28 0" stroke="#fff" stroke-width="8" fill="none"/></g>`).join('')}
  <!-- a zebra crossing where the little street meets the main road (asphalt, the cars drive across it) -->
  <rect x="218" y="426" width="28" height="12" class="road"/>
  <path d="M221 428 v8 M226 428 v8 M231 428 v8 M236 428 v8 M241 428 v8" stroke="#fff" stroke-width="3" opacity=".85"/>
  ${item('parkedCar', 434, 422, `<g transform="scale(.94)">${carRear('#e63946')}</g>`, 'fade', false)}
  <!-- a second friend's house, on the far left -->
  <g class="friend-house" data-bake="house1">
<rect x="26" y="425" width="72" height="5" rx="2.5" fill="#23313f" opacity=".16"/><rect x="30" y="392" width="64" height="34" fill="#bde3a0"/>${wallDetail(30, 392, 64, 34, '#86b968', 'boards', 5)}<path d="M22 394 L62 362 L102 394Z" fill="#3fa08f"/>${roofDetail(22, 102, 362, 394, '#2b7a6c')}
    <rect class="win" x="37" y="401" width="15" height="12" rx="1"/><rect class="win" x="74" y="401" width="14" height="12" rx="1"/>${winDetail([[37, 401, 15, 12], [74, 401, 14, 12]])}${winFrames([[37, 401, 15, 12], [74, 401, 14, 12]])}${doorDetail(56, 404, 12, 22, '#8b5a2b', '#6b4423')}
  </g>
  <g class="friend-house" data-bake="house2">
<rect x="128" y="425" width="76" height="5" rx="2.5" fill="#23313f" opacity=".16"/><rect x="132" y="388" width="68" height="38" fill="#ffb3c7"/>${wallDetail(132, 388, 68, 38, '#e0849e', 'boards', 5)}<path d="M124 390 L166 356 L208 390Z" fill="#c94f6d"/>${roofDetail(124, 208, 356, 390, '#9e3a54')}
    <rect class="win" x="139" y="398" width="16" height="13" rx="1"/><rect class="win" x="178" y="398" width="15" height="13" rx="1"/>${winDetail([[139, 398, 16, 13], [178, 398, 15, 13]])}${winFrames([[139, 398, 16, 13], [178, 398, 15, 13]])}${doorDetail(160, 402, 13, 24, '#8b5a2b', '#6b4423')}
  </g>
  ${lamp(212, 432, true)}
  <g data-k="boboHouse" class="bobo-house" data-bake="boboHouse">
<rect x="286" y="425" width="128" height="5" rx="2.5" fill="#23313f" opacity=".16"/><rect x="290" y="374" width="120" height="52" fill="#7fd3f7"/>${wallDetail(290, 374, 120, 52, '#4fa9d0', 'boards', 6)}<path d="M290 374 H410" stroke="#5fb3d7" stroke-width="3"/>
    <rect x="386" y="340" width="13" height="26" fill="#c0392b"/>
    <path d="M280 377 L350 334 L420 377Z" fill="#ff8c42"/>${roofDetail(280, 420, 334, 377, '#d4601f')}<path d="M280 377 L350 334 L420 377" stroke="#e06b28" stroke-width="3" fill="none"/>
    ${item('houseSmoke', 0, 0, puffs(392, 334, 4, 9, '#8a8f98', 4), 'fade')}
    <rect class="win hw" x="300" y="386" width="28" height="20" rx="2"/><rect class="win hw" x="372" y="386" width="28" height="20" rx="2"/>
    ${item('houseLit', 0, 0, `<rect x="300" y="386" width="28" height="20" rx="2" fill="#ffe27a"/><rect x="372" y="386" width="28" height="20" rx="2" fill="#ffe27a"/>`, 'fade')}
    ${winDetail([[300, 386, 28, 20], [372, 386, 28, 20]])}
    <path d="M314 386 V406 M300 396 H328 M386 386 V406 M372 396 H400" stroke="#fff" stroke-width="2"/>
    ${item('tv', 0, 0, `<rect x="303" y="390" width="14" height="9" rx="1" fill="#6fd0ff" class="tv-flicker"/>`, 'fade')}
    <!-- TV time: a little clock above the TV window; its hands go round once (an hour of TV) while Bobo is inside.
         At bedtime the same clock runs through the night, from nine in the evening to seven in the morning -->
    ${item('tvClock', 316, 327, `<circle r="12" fill="#fff" stroke="#23313f" stroke-width="2.2"/>
      <path d="M0 -9.4 V-7.4 M9.4 0 H7.4 M0 9.4 V7.4 M-9.4 0 H-7.4" stroke="#23313f" stroke-width="1.7" stroke-linecap="round"/>
      <path class="tvc-h" d="M0 0 L4.5 2.6" stroke="#23313f" stroke-width="2.4" stroke-linecap="round"/>
      <path class="tvc-m" d="M0 0 V-8.4" stroke="#e63946" stroke-width="1.8" stroke-linecap="round"/><circle r="1.7" fill="#23313f"/>`, 'pop tv-clock')}
    ${doorDetail(341, 396, 18, 30, '#8b5a2b', '#6b4423')}
    ${item('solarRoof', 0, 0, `<g transform="translate(356 341) rotate(31.5)">${solar(11, 4)}</g><g transform="translate(296 368) rotate(-31.5)">${solar(11, 3)}</g>`, 'fade')}
    <!-- the solar water heater (a reward for the quick shower): on the roof's left side, near the top (the solar panels go below it) -->
    ${item('solarHeater', 336.2, 351.7, `<g transform="rotate(-31.6)"><rect x="-4" y="-6" width="22" height="9" rx="1" fill="#2f5d9e" stroke="#9cc3ff"/><rect x="2" y="-13" width="12" height="7" rx="3" fill="#dfe5ea"/></g>`)}
    ${item('acUnit', 0, 0, `<rect x="276" y="400" width="18" height="14" rx="2" fill="#dfe5ea" stroke="#9aa5b1" stroke-width="1.5"/><path d="M279 404 h12 M279 408 h12" stroke="#9aa5b1" stroke-width="1.5"/>`, 'fade')}
    ${item('acAir', 0, 0, `<g class="ac-air" transform="translate(696 0) scale(-1 1)"><path d="M426 404 q8 -3 16 0 M426 410 q9 -3 18 0"/></g>`, 'fade')}
    ${item('fan', 384, 426, `<path d="M0 0 V-18" stroke="#4a5563" stroke-width="2.5"/><ellipse cx="0" cy="0" rx="7" ry="2" fill="#4a5563"/><circle cx="0" cy="-24" r="9" fill="none" stroke="#4a5563" stroke-width="1.5"/>
      <g transform="translate(0 -24)"><g class="spin fast-spin"><path d="M0 0 L-3 -8 L3 -8Z M0 0 L-3 8 L3 8Z M0 0 L-8 -3 L-8 3Z M0 0 L8 -3 L8 3Z" fill="#7fd3f7"/></g></g>`)}
    ${item('steam', 0, 0, puffs(386, 388, 4, 8, '#ffffff', 2), 'fade')}
    ${item('bathBubbles', 0, 0, `<g class="bubbles-up">${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<circle cx="${376 + (k % 4) * 9}" cy="392" r="${4 + (k % 3) * 2}" fill="#ffffffcc" stroke="#4fb0d8" stroke-width="1.5" style="animation-delay:${-k * 0.3}s"/>`).join('')}</g>`, 'fade')}
    ${item('boxClosed', 400, 436, `<path d="M-13 0 V-17 H13 V0Z" fill="#c98f4f" stroke="#8b5a2b" stroke-width="1.5"/><path d="M-13 -17 H13 L10 -21 H-10Z" fill="#d9a36a" stroke="#8b5a2b" stroke-width="1.5"/><path d="M0 -21 V0" stroke="#e6c27a" stroke-width="3"/><path d="M-9 -8 h6" stroke="#8b5a2b" stroke-width="1.2"/>`)}
    ${item('boxPile', 400, 436, `<path d="M-13 0 V-17 H13 V0Z" fill="#c98f4f" stroke="#8b5a2b" stroke-width="1.5"/><path d="M-13 -17 L-21 -24 L-12 -22Z M13 -17 L21 -24 L12 -22Z" fill="#d9a36a" stroke="#8b5a2b" stroke-width="1.5"/>
      <circle cx="-6" cy="-18" r="2.2" fill="#fff"/><circle cx="-1" cy="-19.5" r="2.2" fill="#f4f6f8"/><circle cx="5" cy="-18" r="2.2" fill="#fff"/><path d="M-26 0 q4 -6 9 -2 q3 2 6 0" stroke="#dfe5ea" stroke-width="3" fill="none" stroke-linecap="round"/>`)}
  </g>
  ${item('shadeTrees', 0, 0, `${tree(270, 425, 0.95)}${tree(552, 425, 0.9)}`)}   <!-- (on the grass, not on the bike lane; the second one shades the garden table) -->
  ${item('partyChairs', 0, 0, [462, 482, 528].map((x) => `<g transform="translate(${x} 420)"><rect x="-8" y="-21" width="16" height="3.4" rx="1.5" fill="#8b5a2b"/><path d="M-6.5 -18 V0 M6.5 -18 V0" stroke="#8b5a2b" stroke-width="2.4"/><rect x="-9" y="-3" width="18" height="3.4" rx="1" fill="#a0673a"/></g>`).join(''), 'fade')}
  <g class="garden">
    <path d="M466 420 H544 M472 420 L466 434 M538 420 L544 434 M476 420 V434 M534 420 V434" stroke="#8b5a2b" stroke-width="3.5"/>
    ${item('sortBins', 0, 0, `<rect x="560" y="420" width="10" height="14" rx="1.5" fill="#2fb35a"/><rect x="573" y="420" width="10" height="14" rx="1.5" fill="#2f80ed"/><rect x="586" y="420" width="10" height="14" rx="1.5" fill="#ffd23f"/>
      <path d="M559 420 h12 M572 420 h12 M585 420 h12" stroke="#23313f" stroke-width="2"/>`)}
    ${item('trashBag', 572, 436, `<path d="M-10 0 Q-14 -14 -4 -18 L-2 -22 L4 -22 L5 -18 Q14 -14 10 0Z" fill="#3a3f47"/><path d="M-2 -22 l-3 -4 M4 -22 l3 -4" stroke="#3a3f47" stroke-width="2"/>`)}
    ${item('trashPile', 0, 0, `<path d="M560 436 Q556 420 566 418 L568 414 L573 414 L574 418 Q584 422 580 436Z" fill="#3a3f47"/><path d="M576 436 Q574 424 584 422 L586 418 L591 418 L592 422 Q600 426 596 436Z" fill="#4a5060"/>
      <rect x="586" y="428" width="8" height="5" fill="#ff5b4a" transform="rotate(-20 590 430)"/><g class="trash-flies">${flies(578, 410)}</g>`, 'fade')}
  </g>
  ${lamp(462, 432)}
  <!-- the playground (in the park, behind the fountain): a slide, where Bobo goes to play, and swings -->
  <g class="playground">
    <path d="M652 409 V422" stroke="#9aa5b1" stroke-width="2"/>
    <path d="M668 422 V392 M678 422 V392" stroke="#2f80ed" stroke-width="2.4"/><path d="M668 416 H678 M668 410 H678 M668 404 H678 M668 398 H678" stroke="#2f80ed" stroke-width="1.6"/>
    <path d="M664 391 V385 H680 V391" stroke="#ffb627" stroke-width="2" fill="none"/><rect x="662" y="390" width="20" height="4" rx="1.5" fill="#ffb627"/>
    <path d="M664 394 C655 396 655 418 641 421" stroke="#ff6fa8" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M663 393 C655 395 654 416 642 419" stroke="#ffd1e4" stroke-width="1.2" fill="none" stroke-linecap="round"/>
    <ellipse cx="660" cy="422.5" rx="22" ry="2.6" fill="#23313f" opacity=".12"/>
    <path d="M698 402 L705 377 L712 402 M726 402 L733 377 L740 402 M703 377 H735" stroke="#e63946" stroke-width="2.4" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M711 378 V395 M717 378 V395 M721 378 V393 M727 378 V393" stroke="#6b7280" stroke-width="1"/><rect x="709.5" y="394.5" width="9" height="2.4" rx="1" fill="#8b5a2b"/><rect x="719.5" y="392.5" width="9" height="2.4" rx="1" fill="#8b5a2b"/>
  </g>
  <g class="park">
    <!-- the drinks machine: on the grass behind the pavement, left of the slide (so whoever comes down the slide
         lands next to it, never on it) -->
    <ellipse cx="612" cy="424.6" rx="15" ry="2.4" fill="#23313f" opacity=".14"/>
    <rect x="601" y="384" width="22" height="40" rx="3" fill="#e63946"/><rect x="605" y="389" width="14" height="20" rx="1" fill="#cfefff"/>
    ${[0, 1, 2].map((r) => `<rect x="607" y="${391 + r * 6}" width="4" height="4" fill="#2f80ed"/><rect x="613" y="${391 + r * 6}" width="4" height="4" fill="#ff6fa8"/>`).join('')}
    <rect x="608" y="413" width="8" height="4" fill="#23313f"/>
    <path d="M692 432 V414" stroke="#9aa5b1" stroke-width="5"/><path d="M682 414 H702 Q702 420 692 420 Q682 420 682 414Z" fill="#9aa5b1"/><path d="M692 414 Q694 404 699 410" stroke="#7fd3f7" stroke-width="2" fill="none"/>
    ${bush(722, 428, 0.8)}<ellipse cx="760" cy="426" rx="24" ry="4.5" fill="#23313f" opacity=".16"/>${tree(770, 425, 0.85)}
  </g>

  ${rack(298, 426, 'home')}
  <!-- pigeons pecking on the pavement (behind the road, so the cars drive in front of them) -->
  <g data-k="pigeons" class="fade">${pigeon(188, 430, false, 0)}${pigeon(596, 430, true, -1.1)}</g>
  <!-- the toy in front of Bobo's house -->
  ${item('toyBroken', 384, 436, `<g transform="rotate(-14)"><path d="M-14 -10 h28 v8 h-28Z" fill="#ff5b4a"/><circle cx="-8" cy="0" r="4" fill="#23313f"/></g><circle cx="12" cy="0" r="4" fill="#23313f"/><path d="M2 -14 l3 -4 l2 4" stroke="#23313f" stroke-width="1.5" fill="none"/>`)}
      ${item('toyFixed', 384, 436, `<path d="M-14 -10 h28 v8 h-28Z" fill="#ff5b4a"/><path d="M-6 -16 h12 v6 h-12Z" fill="#cfefff"/><circle cx="-8" cy="0" r="4" fill="#23313f"/><circle cx="8" cy="0" r="4" fill="#23313f"/><path d="M-2 -6 h4" stroke="#ffd23f" stroke-width="3"/>`)}
      ${item('toyNew', 384, 436, `<path d="M-14 -10 h28 v8 h-28Z" fill="#2f80ed"/><path d="M-6 -16 h12 v6 h-12Z" fill="#cfefff"/><circle cx="-8" cy="0" r="4" fill="#23313f"/><circle cx="8" cy="0" r="4" fill="#23313f"/>`)}
  </g>

  <!-- Bobo -->
  <g data-k="midLayer"><g data-k="walkerWrap" transform="translate(400 400)"><g class="walker"><rect data-k="boboBox" x="-18" y="-56" width="36" height="56" fill="#000" opacity="0" pointer-events="none"/><g transform="${MONKEY_FIT}"><g data-k="monkey"><g class="mjump"><g class="bob">
    <path d="M16 12 C46 14 52 -18 34 -26 C26 -28 24 -18 32 -16" stroke="#7a4a24" stroke-width="6" fill="none" stroke-linecap="round"/>
    <g data-k="mPack" class="fade hide"><rect x="-29" y="-20" width="58" height="38" rx="10" fill="#ff6b4a"/><rect x="-29" y="2" width="10" height="10" rx="2" fill="#e04f30"/><rect x="19" y="2" width="10" height="10" rx="2" fill="#e04f30"/></g>
    <ellipse class="foot fl" cx="-11" cy="24" rx="9" ry="6" fill="#7a4a24"/><ellipse class="foot fr" cx="11" cy="24" rx="9" ry="6" fill="#7a4a24"/>
    <ellipse cx="0" cy="0" rx="22" ry="26" fill="#8b5a2b"/>
    <ellipse cx="0" cy="6" rx="13" ry="16" fill="#e8c39e"/>
    <g data-k="mMud" class="fade hide"><circle cx="-8" cy="8" r="5" fill="#6b4423"/><circle cx="7" cy="-6" r="4" fill="#6b4423"/><circle cx="4" cy="16" r="3.5" fill="#6b4423"/><circle cx="-14" cy="-10" r="3" fill="#6b4423"/></g>
    <g data-k="mStraps" class="fade hide"><path d="M-13 -22 V10 M13 -22 V10" stroke="#e04f30" stroke-width="5" stroke-linecap="round"/></g>
    <path d="M-18 -8 Q-34 6 -24 20" stroke="#8b5a2b" stroke-width="9" fill="none" stroke-linecap="round"/>
    <path d="M18 -8 Q34 6 24 20" stroke="#8b5a2b" stroke-width="9" fill="none" stroke-linecap="round"/>
    <g data-k="mSweater" class="fade hide"><ellipse cx="0" cy="2" rx="23.5" ry="26" fill="#4f8fd6"/><path d="M-21 -4 H21 M-23 6 H23" stroke="#fff" stroke-width="3" opacity=".85"/><path d="M-10 -24 Q0 -16 10 -24" stroke="#2f6fb5" stroke-width="4" fill="none"/>
      <path d="M-18 -8 Q-32 4 -25 16 M18 -8 Q32 4 25 16" stroke="#4f8fd6" stroke-width="10.5" fill="none" stroke-linecap="round"/></g>
    <g data-k="mJacketCool" class="fade hide"><ellipse cx="0" cy="2" rx="23.5" ry="26" fill="#2fb35a"/><path d="M0 -24 V26" stroke="#ffd23f" stroke-width="2.5"/><circle cx="-11" cy="8" r="4.5" fill="#ff6fa8"/><path d="M8 -6 l6 0 l-3 6Z" fill="#ffd23f"/>
      <path d="M-18 -8 Q-32 4 -25 16 M18 -8 Q32 4 25 16" stroke="#2fb35a" stroke-width="10.5" fill="none" stroke-linecap="round"/><path d="M-10 -24 L0 -14 L10 -24" stroke="#23863e" stroke-width="3.5" fill="none"/></g>
    <g data-k="mJacketPlain" class="fade hide"><ellipse cx="0" cy="2" rx="23.5" ry="26" fill="#a3adb8"/><path d="M0 -24 V26" stroke="#7d8691" stroke-width="2"/>
      <path d="M-18 -8 Q-32 4 -25 16 M18 -8 Q32 4 25 16" stroke="#a3adb8" stroke-width="10.5" fill="none" stroke-linecap="round"/></g>
    <g data-k="mBottle" class="fade hide"><g transform="translate(26 14) rotate(-10)"><rect x="-5" y="-18" width="10" height="20" rx="4" fill="#2fb35a"/><rect x="-3" y="-23" width="6" height="5" rx="1" fill="#1d8f43"/><circle cx="0" cy="-8" r="2.5" fill="#ffd23f"/></g></g>
    <g data-k="mPlastic" class="fade hide"><g transform="translate(26 14) rotate(-10)">${bottle(0, 2, 0, 1.1)}</g></g>
    <g data-k="mGlass" class="fade hide"><g transform="translate(26 12)"><path d="M-5 -14 h10 l-1.5 15 h-7Z" fill="#cfefff" stroke="#7fd3f7" stroke-width="1.5"/><rect x="-4" y="-8" width="8" height="8" fill="#7fd3f7" opacity=".6"/></g></g>
    <g data-k="mCarry" class="fade hide"><g transform="translate(-26 10) rotate(8)"><path d="M-10 -12 h20 l3 22 h-26Z" fill="#2fb35a" stroke="#1d8f43" stroke-width="2"/><circle cx="-3" cy="2" r="3.6" fill="#ff6fa8"/><path d="M4 -6 l5 0 l-2.5 5Z" fill="#ffd23f"/></g></g>
    <g class="umbrella"><path d="M14 18 L4 -86" stroke="#6b4423" stroke-width="3" stroke-linecap="round"/><path d="M-44 -78 Q2 -118 48 -78 Q36 -85 25 -78 Q14 -85 2 -78 Q-10 -85 -21 -78 Q-32 -85 -44 -78Z" fill="#ff5b4a" stroke="#c0392b" stroke-width="2.5" stroke-linejoin="round"/><path d="M2 -78 Q4 -100 2 -112 M-21 -78 Q-14 -98 0 -110 M25 -78 Q18 -98 4 -110" stroke="#c0392b" stroke-width="1.6" fill="none"/></g>
    <g data-k="mBag" class="fade hide"><g transform="translate(-27 16)"><rect x="-8" y="-8" width="16" height="16" rx="1.5" fill="#ff5b4a"/><path d="M-4 -8 q4 -7 8 0" stroke="#c0392b" stroke-width="2" fill="none"/></g></g>
    <g transform="translate(0 -40)">
      <circle cx="-26" cy="0" r="10" fill="#8b5a2b"/><circle cx="-26" cy="0" r="6" fill="#e8c39e"/>
      <circle cx="26" cy="0" r="10" fill="#8b5a2b"/><circle cx="26" cy="0" r="6" fill="#e8c39e"/>
      <circle cx="0" cy="0" r="26" fill="#8b5a2b"/>
      <ellipse cx="0" cy="8" rx="18" ry="14" fill="#e8c39e"/>
      <circle cx="-8" cy="-4" r="9" fill="#e8c39e"/><circle cx="8" cy="-4" r="9" fill="#e8c39e"/>
      <g class="eyes"><circle cx="-7" cy="-4" r="3.6" fill="#23313f"/><circle cx="7" cy="-4" r="3.6" fill="#23313f"/>
      <circle cx="-6" cy="-5.5" r="1.2" fill="#fff"/><circle cx="8" cy="-5.5" r="1.2" fill="#fff"/></g>
      ${SHADES}
      <circle cx="-2.5" cy="5" r="1.4" fill="#5a2d0c"/><circle cx="2.5" cy="5" r="1.4" fill="#5a2d0c"/>
      <g data-k="mHappy" class="fade mood"><path d="M-9 10 Q0 21 9 10 Z" fill="#5a2d0c"/><path d="M-5 14 Q0 18 5 14" fill="#ff8fa3"/><circle cx="-15" cy="6" r="4" fill="#ff9aa2" opacity=".6"/><circle cx="15" cy="6" r="4" fill="#ff9aa2" opacity=".6"/></g>
      <g data-k="mMeh" class="fade hide mood"><path d="M-7 13 Q0 15 7 13" stroke="#5a2d0c" stroke-width="2.5" fill="none" stroke-linecap="round"/></g>
      <g data-k="mSad" class="fade hide mood"><path d="M-8 16 Q0 8 8 16" stroke="#5a2d0c" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M-12 2 q-3 6 0 8 q3 -2 0 -8Z" fill="#7cc9ef"/></g>
      <g data-k="mMudFace" class="fade hide"><circle cx="14" cy="-14" r="4" fill="#6b4423"/><circle cx="-16" cy="8" r="3" fill="#6b4423"/></g>
      <g data-k="mHat" class="fade hide"><path d="M-15 -20 L5 -66 L17 -16Z" fill="#ff6fa8"/><path d="M-9 -32 L13 -28 M-3 -46 L10 -43" stroke="#fff" stroke-width="3"/><circle cx="5" cy="-66" r="5" fill="#ffd23f"/></g>
      <!-- reactions (shown by Scene.react) -->
      <g class="r r-yay"><path d="M-11 -3 q4 -6 8 0 M3 -3 q4 -6 8 0" stroke="#23313f" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M-10 9 Q0 25 10 9Z" fill="#5a2d0c"/><path d="M-5 15 Q0 20 5 15" fill="#ff8fa3"/>
        <path class="heart" d="M32 -30 c-3 -6 -11 -2 -6 4 l6 6 l6 -6 c5 -6 -3 -10 -6 -4Z" fill="#ff5a7a"/><path class="heart" style="animation-delay:-.4s" d="M-34 -24 c-2 -4 -8 -1 -4 3 l4 4 l4 -4 c4 -4 -2 -7 -4 -3Z" fill="#ff5a7a"/></g>
      <g class="r r-scared"><circle cx="-8" cy="-4" r="7" fill="#fff" stroke="#23313f" stroke-width="1.5"/><circle cx="8" cy="-4" r="7" fill="#fff" stroke="#23313f" stroke-width="1.5"/>
        <circle cx="-8" cy="-4" r="2.6" fill="#23313f"/><circle cx="8" cy="-4" r="2.6" fill="#23313f"/><ellipse cx="0" cy="14" rx="5" ry="6" fill="#5a2d0c"/>
        <text x="30" y="-22" font-size="24" font-weight="900" fill="#ff5b4a">!</text></g>
      <g class="r r-cold"><rect x="-8" y="10" width="16" height="7" rx="2" fill="#fff" stroke="#5a2d0c" stroke-width="1.5"/><path d="M-4 10 v7 M0 10 v7 M4 10 v7" stroke="#5a2d0c" stroke-width="1"/>
        <circle cx="-15" cy="6" r="4.5" fill="#8fc8ff" opacity=".85"/><circle cx="15" cy="6" r="4.5" fill="#8fc8ff" opacity=".85"/>
        <g transform="translate(34 -26)" stroke="#8fc8ff" stroke-width="2" stroke-linecap="round"><path d="M0 -6 V6 M-5.2 -3.0 L5.2 3.0 M-5.2 3.0 L5.2 -3.0"/></g><g transform="translate(-37 -19)" stroke="#8fc8ff" stroke-width="2" stroke-linecap="round"><path d="M0 -5 V5 M-4.3 -2.5 L4.3 2.5 M-4.3 2.5 L4.3 -2.5"/></g></g>
      <g class="r r-hot"><path d="M-7 13 q3.5 -3 7 0 t7 0" stroke="#5a2d0c" stroke-width="2.4" fill="none"/><path class="drip" d="M20 -18 q-4 7 0 9 q4 -2 0 -9Z M-22 -12 q-3 5 0 7 q3 -2 0 -7Z" fill="#6fc3f5"/></g>
      <g class="r r-sad"><path d="M-8 16 Q0 8 8 16" stroke="#5a2d0c" stroke-width="2.5" fill="none" stroke-linecap="round"/><path class="drip" d="M-12 2 q-3 6 0 8 q3 -2 0 -8Z M12 2 q-3 6 0 8 q3 -2 0 -8Z" fill="#7cc9ef"/></g>
      <g class="r r-think"><circle cx="4" cy="13" r="2.8" fill="#5a2d0c"/><text x="28" y="-22" font-size="24" font-weight="900" fill="#2f80ed">?</text></g>
    </g>
  </g></g></g></g>
    <g data-k="mRide" class="fade hide"><g class="ride-dir" transform="scale(${RIDE_SC} ${RIDE_SC})"><g class="rv-back">${backRider('#8b5a2b')}</g><g class="rv-front" style="display:none">${frontRider('#8b5a2b', null, true)}</g></g></g>
  </g></g></g>
  <g data-k="buddies"></g>
  <!-- the table top and what's on it are drawn in front of Bobo (Bobo stands behind the table) -->
  <g class="garden-top" transform="translate(0 20)"><rect x="462" y="416" width="86" height="5" rx="2" fill="#c98f4f"/>
    ${item('partyCloth', 0, 0, `<path d="M460 414 H550 V424 q-6 5 -11 0 q-6 5 -11 0 q-6 5 -12 0 q-6 5 -11 0 q-6 5 -12 0 q-6 5 -11 0 q-6 5 -11 0 q-6 5 -11 0Z" fill="#ff8ad8"/>`, 'fade')}
    ${item('balloons', 0, 0, `<!-- tied to the corners of the party table (a little knot), and they sway around that knot -->
      <g class="balloon" style="transform-origin:463px 415px"><path d="M463 415 Q452 401 445 385" stroke="#fff" stroke-width="1.2" fill="none"/><ellipse cx="445" cy="373" rx="9" ry="11" fill="#ff5b4a"/><path d="M443 383.5 h4 l-2 2.6Z" fill="#ff5b4a"/></g>
      <g class="balloon" style="transform-origin:463px 415px;animation-delay:-1s"><path d="M463 415 Q446 409 430 397" stroke="#fff" stroke-width="1.2" fill="none"/><ellipse cx="430" cy="386" rx="8" ry="10" fill="#ffd23f"/><path d="M428 395.5 h4 l-2 2.4Z" fill="#ffd23f"/></g>
      <g class="balloon" style="transform-origin:547px 415px;animation-delay:-2s"><path d="M547 415 Q560 401 567 385" stroke="#fff" stroke-width="1.2" fill="none"/><ellipse cx="567" cy="373" rx="9" ry="11" fill="#2f80ed"/><path d="M565 383.5 h4 l-2 2.6Z" fill="#2f80ed"/></g>
      <circle cx="463" cy="415" r="2.2" fill="#fff" stroke="#c2185b" stroke-width=".9"/><circle cx="547" cy="415" r="2.2" fill="#fff" stroke="#c2185b" stroke-width=".9"/>`)}
    ${item('cake', 505, 414, `<rect x="-11" y="-12" width="22" height="12" rx="2" fill="#fff0f5" stroke="#ff8ad8" stroke-width="1.5"/><path d="M-11 -7 q4 3 7 0 q4 3 7 0 q4 3 8 0" stroke="#ff8ad8" stroke-width="1.5" fill="none"/>
      <path d="M-4 -12 v-6 M4 -12 v-6" stroke="#2f80ed" stroke-width="2"/><g class="flicker"><circle cx="-4" cy="-20" r="2" fill="#ffb627"/></g><g class="flicker"><circle cx="4" cy="-20" r="2" fill="#ffb627"/></g>`)}
    ${item('platesReal', 0, 0, `<ellipse cx="482" cy="414" rx="8" ry="2.6" fill="#fff" stroke="#2f80ed" stroke-width="1.5"/><ellipse cx="530" cy="414" rx="8" ry="2.6" fill="#fff" stroke="#2f80ed" stroke-width="1.5"/>
      <rect x="490" y="405" width="6" height="9" rx="1" fill="#fff" stroke="#2fb35a" stroke-width="1.3"/><rect x="515" y="405" width="6" height="9" rx="1" fill="#fff" stroke="#2fb35a" stroke-width="1.3"/>`)}
    ${item('platesPlastic', 0, 0, `<ellipse cx="482" cy="414" rx="8" ry="2.6" fill="#ffb627"/><ellipse cx="530" cy="414" rx="8" ry="2.6" fill="#7fe06a"/>
      <path d="M489 404 h7 l-1 10 h-5Z" fill="#ff5b4a"/><path d="M515 404 h7 l-1 10 h-5Z" fill="#2f80ed"/><path d="M493 404 l3 -7 M519 404 l3 -7" stroke="#ff8ad8" stroke-width="1.5"/>`)}
    ${item('tacos', 0, 0, `<ellipse cx="505" cy="414" rx="14" ry="3.6" fill="#fff" stroke="#2fb35a" stroke-width="1.5"/><path d="M494 412 q6 -14 12 0Z" fill="#ffcf5a" stroke="#d9a33a"/><path d="M504 412 q6 -14 12 0Z" fill="#ffcf5a" stroke="#d9a33a"/>
      <circle cx="499" cy="407" r="2" fill="#7fe06a"/><circle cx="509" cy="407" r="2" fill="#ff5b4a"/><circle cx="511" cy="409" r="1.6" fill="#8b5a2b"/>`)}
    ${item('burger', 505, 414, `<ellipse cx="0" cy="0" rx="14" ry="3.6" fill="#fff" stroke="#c94f4f" stroke-width="1.5"/><path d="M-9 -3 q9 -14 18 0Z" fill="#e0a64a"/><rect x="-10" y="-4" width="20" height="3" rx="1" fill="#7fe06a"/><rect x="-10" y="-2" width="20" height="3" rx="1" fill="#7a3b1e"/>`)}
  </g>

  <!-- the road + bike lane in front (they go over the bridges to the other towns) -->
  <g transform="translate(0 20)">
  <rect x="-800" y="438" width="2600" height="21" class="road"/><path d="M-800 448.5 H1800" stroke="#fff" stroke-width="2" stroke-dasharray="14 12" opacity=".8"/>
  <path d="M-800 437.5 H1800 M-800 459.5 H1800" stroke="#c8cdd3" stroke-width="2"/>
  <!-- the zebra crossings in front of Bobo's house and in front of the pier (to the beach) -->
  ${[317, 699].map((x) => `<rect x="${x}" y="437" width="26" height="32" class="road"/>
  <g fill="#fff" opacity=".92">${[440, 445, 450, 455, 460, 465].map((y) => `<rect x="${x + 3}" y="${y}" width="20" height="2.2"/>`).join('')}</g>`).join('')}
  <rect x="-800" y="459" width="2600" height="9" fill="#4c9a6a"/><path d="M-800 459.5 H1800" stroke="#fff" stroke-width="1.6"/><path d="M-800 468 H1800" stroke="#c8cdd3" stroke-width="2"/>
  ${[100, 300, 500, 700].map((x) => `<g transform="translate(${x} 463.7) scale(.1)" opacity=".6"><circle cx="-28" cy="0" r="14" fill="none" stroke="#fff" stroke-width="7"/><circle cx="28" cy="0" r="14" fill="none" stroke="#fff" stroke-width="7"/><path d="M-28 0 L-6 0 L10 -18 L28 0" stroke="#fff" stroke-width="7" fill="none"/></g>`).join('')}
  <!-- cars, vans, a pickup, a delivery truck and a bus (more of them come when the family drives a lot) -->
  <!-- (the far lane is drawn first, so the near lane is always in front of it) -->
  <g data-k="traffic">${laneCar('A', 700)}</g>
  <g data-k="traffic2" class="fade hide">${laneCar('A', -300)}</g>
  <g data-k="traffic3" class="fade hide">${laneCar('A', 200)}</g>
  <!-- the family car (and other cars of the story) in the far lane: behind the cars in the near lane
       (this part of the drawing is 20 lower; the story's cars use the plain numbers, so it's moved back up) -->
  <g data-k="roadFxA" transform="translate(0 -20)"></g>
  <g data-k="trafficB">${laneCar('B', 250)}</g>
  <g data-k="traffic2B" class="fade hide">${laneCar('B', 1000)}</g>
  <g data-k="traffic3B" class="fade hide">${laneCar('B', -200)}</g>
  <g data-k="cyclists" class="fade hide">${rider('#8d8f94', '#ffd23f', 200)}</g>
  </g>
  <g data-k="roadFx"></g>

  <!-- the beach + the sea in front -->
  <g transform="translate(0 24)">
  <g class="pebbles">${PEBBLES}</g>
  ${[110, 286, 520, 650].map((x) => lamp(x, 468)).join('')}
  ${item('beachTrash', 0, 0, `${bottle(612, 482, 80, 1.1)}${bottle(640, 480, -60, 1.1)}<path d="M582 482 l10 -3 l2 5Z" fill="#ff6fa8"/>`, 'fade')}
  ${item('beachTurtle', 652, 480, `<g class="float">${turtle(0, 0, 0.8)}</g>`)}
  <g data-k="crabs" class="fade">${crab(150, 484, 0)}${crab(470, 486, -5)}</g>
  ${item('heatJunk', 0, 0, `${deadFish(392, 485, -8)}${deadFish(536, 489, 12)}${bottle(452, 486, 70, 0.9)}${bottle(298, 489, -50, 0.8)}<path d="M600 487 l9 -3 l2 5 l-8 2Z" fill="#ff6fa8" opacity=".9"/>`, 'fade')}
  ${item('cleanBeach', 600, 486, `<path d="M0 0 V-22" stroke="#8b5a2b" stroke-width="2.5"/><rect x="-16" y="-36" width="32" height="18" rx="3" fill="#fff8e1" stroke="#8b5a2b" stroke-width="2"/>
    <g transform="translate(-6 -27) scale(.5)"><path d="M-12 0 Q-4 -9 6 -3 L12 -9 V9 L6 3 Q-4 9 -12 0Z" fill="#4fc3f7"/></g><path d="M8.5 -22.5 L4.6 -26.4 A2.2 2.2 0 0 1 8.5 -29.2 A2.2 2.2 0 0 1 12.4 -26.4Z" fill="#ff5b4a"/>
    <g transform="translate(24 0)"><path d="M-6 -12 H6 L5 0 H-5Z" fill="#2fb35a" stroke="#23863e" stroke-width="1.2"/><rect x="-7" y="-14.5" width="14" height="3" rx="1" fill="#23863e"/></g>
    <g transform="translate(40 0)"><path d="M-6 -12 H6 L5 0 H-5Z" fill="#2f80ed" stroke="#1d5fae" stroke-width="1.2"/><rect x="-7" y="-14.5" width="14" height="3" rx="1" fill="#1d5fae"/></g>`)}
  </g>
  <!-- the harbor: a wooden pier with a crane -->
  <g class="harbor">
    <path d="M700 512 H724 V566 H700Z" fill="#b5773f"/><path d="M700 520 H724 M700 530 H724 M700 540 H724 M700 550 H724 M700 560 H724" stroke="#8b5a2b" stroke-width="1.2"/>
    <path d="M703 566 V578 M721 566 V578" stroke="#6b4423" stroke-width="3"/>
    <!-- a lamp at the end of the pier (it shines at night) -->
    <path d="M720 564 V538" stroke="#4a5563" stroke-width="2"/><path d="M716.5 531 h7 l-1 7 h-5Z" fill="#ffe9a3" stroke="#4a5563" stroke-width="1.2"/>
    <path d="M715.5 531 h9 l-4.5 -3.5Z" fill="#4a5563"/>
    <path d="M708 548 V498 L742 498 M708 512 L722 498 M742 498 V512" stroke="#ffb627" stroke-width="3" fill="none"/><rect x="738" y="512" width="8" height="6" fill="#555b63"/>
    <!-- a trash bin on the beach by the pier -->
    <g transform="translate(684 507)"><path d="M-5 -12 H5 L4.2 0 H-4.2Z" fill="#2fb35a" stroke="#23863e" stroke-width="1.2"/><rect x="-6" y="-14.5" width="12" height="3" rx="1" fill="#23863e"/><path d="M-1.8 -9 V-3 M1.8 -9 V-3" stroke="#fff" stroke-width=".9" opacity=".8"/></g>
  </g>
  <!-- when the sea gets too warm: plastic and dead fish floating -->
  ${item('seaJunk', 0, 0, `<g class="float">${deadFish(186, 552, 170)}${bottle(420, 566, 95, 1)}${deadFish(612, 556, 190)}<path d="M300 560 q6 -6 12 0 q-6 4 -12 0Z" fill="#e8eef2" opacity=".85"/></g>`, 'fade')}
  <g data-k="fish">
    <g class="swim" style="animation-duration:34s"><g transform="translate(0 562) scale(.6)">${fish()}</g></g>
    <g class="swim" style="animation-delay:-14s;animation-duration:40s"><g transform="translate(0 574) scale(.45)">${fish('#ffd23f')}</g></g>
    <g class="swim" style="animation-delay:-24s;animation-duration:30s"><g transform="translate(0 616) scale(.55)">${fish('#ff6fa8')}</g></g>
  </g>
  <g data-k="seaTurtle" class="fade"><g class="swim" style="animation-duration:75s;animation-delay:-50s"><g transform="translate(0 600) scale(1.1)"><g class="float">${turtle(0, 0, 1)}</g></g></g></g>
  ${item('seaBottles', 0, 0, [[52, 548, 80, 1], [772, 558, -60, 0.3], [300, 570, 100, 1], [560, 560, 30, -1]].map(([x, y, r, wx], k) =>
    `<g class="wander" style="--wx:${wx};animation-duration:${34 + k * 6}s;animation-delay:${-k * 9}s"><g class="float" style="animation-delay:-${k}s">${bottle(x, y, r, 1.3)}</g></g>`).join(''), 'fade')}
  <g data-k="boats" class="fade">
    <g class="sail" style="animation-duration:90s;animation-delay:-30s"><g transform="translate(0 566) scale(.8)">${sailboat('#2f80ed', '#a0673a')}</g></g>
    <g class="sail" style="animation-duration:120s;animation-delay:-85s"><g transform="translate(0 598)">${sailboat('#ff5b4a', '#7a4a24')}</g></g>
  </g>
  ${item('whale', 600, 584, WHALE)}

  <!-- animals and bugs (they come and go with the climate) -->
  <g data-k="butterflies" class="fade">${butterfly(660, 410, '#ff8ad8', 0)}${butterfly(588, 404, '#ffd23f', -5)}${butterfly(742, 414, '#8fd3ff', -9)}</g>
  <g data-k="songbirds" class="fade">${songbird(164, 377, '#ff5b4a', 0)}${songbird(350, 355, '#2f80ed', -1.2)}${songbird(704, 432, '#ffb627', -2.2)}</g>
  <g data-k="bees" class="fade">${bee(712, 432, 0)}${bee(745, 428, -2.4)}</g>
  <g data-k="bugs1" class="fade hide">${flies(318, 438)}${flies(690, 428)}</g>
  <g data-k="bugs2" class="fade hide">${flies(150, 430)}${flies(505, 418)}${flies(420, 360)}${flies(760, 432)}</g>
  <!-- heat shimmer: little wavy lines rising off the hot road and roofs (only when it's very hot) -->
  ${item('heatHaze', 0, 0, `<g class="heat-lines">${[[96, 474], [188, 474], [306, 476], [420, 474], [540, 476], [650, 474], [760, 476],
    [150, 360], [470, 360], [600, 362], [340, 372], [108, 300], [574, 296]].map(([x, y], k) =>
    `<g transform="translate(${x} ${y})"><g class="shimmer" style="animation-delay:${(-k * 0.37 % 1.8).toFixed(2)}s"><path d="M-5 0 q2.5 -3.5 0 -7 q-2.5 -3.5 0 -7 M0 -2 q2.5 -3.5 0 -7 q-2.5 -3.5 0 -7 M5 0 q2.5 -3.5 0 -7 q-2.5 -3.5 0 -7"/></g></g>`).join('')}</g>`, 'fade')}

  <g data-k="fx"></g>

  <g data-k="frontLayer"></g>
  <!-- the crane stands in the middle of the pier, so whoever waits on the pier behind it (Pip, Bobo) is behind it:
       its upper part again, over the people (exactly on top of the one in the harbor, so it looks the same) -->
  <path d="M708 523 V498 L742 498 M708 512 L722 498 M742 498 V512" stroke="#ffb627" stroke-width="3" fill="none"/><rect x="738" y="512" width="8" height="6" fill="#555b63"/>
  <g data-k="fxTop"></g>
  </g>
</svg>`;
  }

  // Lights and the speech bubble: a second transparent SVG drawn above the night tint
  /* Lit windows at night: drawn above the night's dark tint (in the top drawing), so they really shine. Warm light,
     the window frames dark against it, a soft glow around the houses' windows. ([x, y, width, height] of each window,
     in the city's own numbers; the front row of houses is drawn 20 lower.) */
  const LIT = '#ffd45a', LIT_FRAME = '#9a6a2a';
  const CAM_BOX_ALL = [-300, -60, 1400, 700];   // (everything the drawing can show, for masks; the same as CAM_BOX)
  // (each window its own group with its box in data-r, so it can be hidden while somebody walks in front of it)
  const litRects = (wins, u = '', halo = 0) => wins.map(([x, y, w, h]) => `<g class="lw" data-r="${x},${y},${w},${h}">${halo
    ? `<circle cx="${x + w / 2}" cy="${y + h / 2 + 1}" r="${halo}" fill="url(#${u}glow)" opacity=".55"/>` : ''}<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="${LIT}"/>
    <path d="M${x + w / 2} ${y} V${y + h} M${x} ${y + h / 2} H${x + w}" stroke="${LIT_FRAME}" stroke-width="1.4"/></g>`).join('');
  const litAttic = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${LIT}"/>
      <path d="M${cx} ${cy - r} V${cy + r} M${cx - r} ${cy} H${cx + r}" stroke="${LIT_FRAME}" stroke-width="1.1"/>`;
  const halos = (u, pts, r) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${u}glow)" opacity=".55"/>`).join('');
  // a train's lights at night: its headlight and beam (the same spot as TRAIN's lamp; its windows glow in the drawing itself)
  const trainLights = (u) => `<circle cx="6" cy="-12" r="7" fill="url(#${u}glow)"/><path d="M8 -13 L62 -25 L62 0Z" fill="url(#${u}beam)"/>`;
  // the flats in the towers that are lit (the same ones as in the drawing), with their glow only above the railway
  const TOWER_GLOWS = (() => {
    const out = [];
    const col = (rows, xs, y0, dy, w, h, off) => { for (let r = 0; r < rows; r++) xs.forEach((x, n) => { const y = y0 + r * dy; if ((r * 3 + off + n * 2) % 5 >= 2 && y + h <= 270) out.push([x + w / 2, y + h / 2]); }); };
    col(8, [292, 310], 204, 13, 10, 7, 2);
    col(11, [339, 353, 367], 152, 14, 10, 8, 6);
    col(9, [397, 417], 186, 14, 12, 8, 12);
    col(6, [448, 462], 232, 13, 9, 7, 16);
    return out;
  })();
  /* The moon, 40 units across around its middle (it's scaled to fit the sky, see moonUp in the scene): a fat crescent,
     lit from the lower right (where the sun went down), getting dimmer toward the line where its night side begins (and
     its tips fading into it), with a few soft grey seas, its dark side very faintly lit by the Earth (and hiding the
     stars behind it), and a soft glow on the lit side only, fading out before the rooftops. moonSky keeps all of it in
     the clear sky over the station (in city units). */
  const MOON_LIT = 'M0 -20A20 20 0 0 1 0 20A4.5 20 0 0 0 0 -20Z';
  const MOON_DEFS = (u) => `<radialGradient id="${u}moonGlow"><stop offset="0" stop-color="#fff3d2" stop-opacity=".34"/><stop offset=".5" stop-color="#fff3d2" stop-opacity=".19"/><stop offset=".76" stop-color="#fff3d2" stop-opacity=".06"/><stop offset="1" stop-color="#fff3d2" stop-opacity="0"/></radialGradient>
  <radialGradient id="${u}moonDark" cx=".4" cy=".45" r=".62"><stop offset="0" stop-color="#162249"/><stop offset="1" stop-color="#131f44"/></radialGradient>
  <linearGradient id="${u}moonLit" gradientUnits="userSpaceOnUse" x1="2.5" y1="0" x2="20" y2="0"><stop offset="0" stop-color="#18244b"/><stop offset=".12" stop-color="#232f58"/><stop offset=".25" stop-color="#8b8991"/><stop offset=".4" stop-color="#ded3b2"/><stop offset=".65" stop-color="#f5eed6"/><stop offset="1" stop-color="#fffbec"/></linearGradient>
  <radialGradient id="${u}moonSea"><stop offset="0" stop-color="#868893" stop-opacity=".44"/><stop offset=".55" stop-color="#868893" stop-opacity=".3"/><stop offset="1" stop-color="#868893" stop-opacity="0"/></radialGradient>
  <clipPath id="${u}moonLitClip"><path d="${MOON_LIT}"/></clipPath>
  <linearGradient id="${u}moonLow" gradientUnits="userSpaceOnUse" x1="0" y1="13" x2="0" y2="21"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
  <mask id="${u}moonGlowFade" maskUnits="userSpaceOnUse" x="-40" y="-40" width="80" height="80"><rect x="-40" y="-40" width="80" height="80" fill="url(#${u}moonLow)"/></mask>
  <clipPath id="${u}moonSky"><rect x="150" y="-100" width="129" height="377"/></clipPath>`;
  const MOON = (u) => `<circle cx="6.9" cy="1.2" r="27" fill="url(#${u}moonGlow)" mask="url(#${u}moonGlowFade)"/>
    <g transform="rotate(10)"><circle r="20" fill="url(#${u}moonDark)"/><path d="${MOON_LIT}" fill="url(#${u}moonLit)"/>
      <g clip-path="url(#${u}moonLitClip)" fill="url(#${u}moonSea)"><ellipse cx="14.3" cy="-8.6" rx="3.4" ry="2.8"/><ellipse cx="12" cy="3.6" rx="3" ry="5.2" transform="rotate(-12 12 3.6)"/><ellipse cx="9.4" cy="-2.6" rx="2.8" ry="4.6"/><ellipse cx="12.6" cy="11.4" rx="2.4" ry="1.9"/><ellipse cx="16.8" cy="-0.6" rx="1.5" ry="2.2"/></g></g>`;
  /* Each building is drawn into one picture (assets/city/<name>.png), so a phone paints one image instead of a few
     hundred little shapes, and nothing inside a building can end up in the wrong order. What changes stays live:
     the windows (they light up at night: they sit under the picture, which has holes where they are), whatever
     moves or comes and goes (the clock's hands, the flag, smoke, the rewards) and the writing.
     The drawings here stay the source: the pictures are made from them (tools/bake-buildings.html, see README), and
     until a picture has loaded (or if it's missing) the drawing itself is shown, so nothing ever pops in.
     BAKED: where each picture goes, in its building's own coordinates. */
  const BAKED = {
    towers: [281, 97, 200, 221], plant: [639, 215, 126, 130], station: [181, 283, 104, 52], school: [35, 262, 146, 105],
    thrift: [419, 307, 86, 60], mall: [509, 293, 130, 74], house1: [17, 360, 90, 71], house2: [119, 354, 94, 77], boboHouse: [275, 331, 150, 100],
  };
  const BAKE_V = '1';                   // (changes when the pictures are made again, so no old copy is used)
  const BAKE_UNDER = ['houseLit'];      // (live, but under the picture: the lit windows, behind the window frames)
  const BAKE_LIVE = /\b(flag|clock-hand|smoke|spin|tv-flicker|bubbles-up|ac-air|tv-clock)\b/;
  function bakeLive(el, root) {
    if (el.tagName === 'text') return true;
    for (let e = el; e && e !== root; e = e.parentNode) {
      if (e.hasAttribute('data-k') || BAKE_LIVE.test(e.getAttribute('class') || '')) return true;
    }
    return false;
  }
  // a building's shapes: the windows, and the ones that go into the picture
  function bakeParts(root) {
    const all = [...root.querySelectorAll('rect, path, circle, ellipse, polygon, polyline, line, text, image')];
    const wins = all.filter((e) => e.classList.contains('win'));
    return { all, wins, statics: all.filter((e) => !e.classList.contains('win') && !bakeLive(e, root)) };
  }
  function useBaked(b) {
    const box = BAKED[b.dataset.bake];
    if (!box) return;
    const src = `assets/city/${b.dataset.bake}.png?v=${BAKE_V}`, pre = new Image();
    pre.src = src;
    const ready = pre.decode ? pre.decode() : new Promise((ok, no) => { pre.onload = ok; pre.onerror = no; });
    ready.then(() => {
      if (!b.isConnected || b.querySelector(':scope > image.baked')) return;
      const { wins, statics } = bakeParts(b);
      const top = (e) => { while (e.parentNode !== b) e = e.parentNode; return e; };
      const under = [...new Set(wins.concat(BAKE_UNDER.map((k) => b.querySelector(`[data-k="${k}"]`)).filter(Boolean)).map(top))]
        .sort((p, q) => (p.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      const img = document.createElementNS(NS, 'image');
      img.setAttribute('class', 'baked'); img.setAttribute('href', src); img.setAttribute('preserveAspectRatio', 'none');
      ['x', 'y', 'width', 'height'].forEach((a, n) => img.setAttribute(a, box[n]));
      statics.forEach((e) => e.remove());
      b.prepend(img);
      under.reverse().forEach((e) => b.prepend(e));
    }).catch(() => {});   // (no picture: the drawing stays)
  }

  function buildTopSVG(u) {
    return `
<svg class="scene-top" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid meet" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <defs><mask id="${u}winMask" maskUnits="userSpaceOnUse" x="-300" y="-60" width="1400" height="700"><rect x="-300" y="-60" width="1400" height="700" fill="#fff"/>
    <g data-k="occCars" class="occluder" transform="translate(0 20)"></g><g data-k="occVeh" class="occluder"></g><g data-k="occPeople" class="occluder"></g></mask>
  <linearGradient id="${u}beam" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff6c4" stop-opacity=".8"/><stop offset="1" stop-color="#fff6c4" stop-opacity="0"/></linearGradient>
  <radialGradient id="${u}glow"><stop offset="0" stop-color="#fff2a8" stop-opacity=".95"/><stop offset=".35" stop-color="#ffcf5a" stop-opacity=".55"/><stop offset="1" stop-color="#ffb03a" stop-opacity="0"/></radialGradient>
  ${MOON_DEFS(u)}</defs>
  <!-- the moon (nights only, see moonUp in the scene): above the night's dark tint, so it really shines -->
  <g data-k="moon" class="moon" clip-path="url(#${u}moonSky)"><g data-k="moonAt" transform="translate(238 258) scale(.85)">${MOON(u)}</g></g>
  <!-- bedtime (s.sleep): z's float up from Bobo's bedroom window while he's asleep. Up here, above the night's dark
       tint, so they show well (nothing walks in front of the house's upper window) -->
  ${item('sleepZ', 404, 402, zz(0, 0, 17), 'fade')}
  <!-- a slight glow on the tall buildings' lit flats -->
  <g class="lit-wins"><g data-glow="lamps">${TOWER_GLOWS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" fill="url(#${u}glow)" opacity=".3"/>`).join('')}</g></g>
  <!-- the trains' lights (the same motion as the trains below); whatever stands in front of the railway (the
       station, the school, the shops, the power plant, trees) hides them, like it hides the train: the mask -->
  <g class="lit-wins" mask="url(#${u}railMask)">
    <g data-glow="trains"><g class="trainrun" style="animation-duration:26s;animation-delay:-6s"><g transform="translate(0 316) scale(.95)">${trainLights(u)}</g></g></g>
    <g data-glow="train2"><g class="trainrun back" style="animation-duration:26s;animation-delay:-19s"><g transform="translate(0 316) scale(-.95 .95)">${trainLights(u)}</g></g></g>
  </g>
  <!-- the electricity on the power line glows: the same dots with the same motion as below (see s.energy) -->
  <g data-k="energyGlow" class="energy energy-glow">${[0, 1, 2, 3].map((k) => `<circle cx="652" cy="268" r="5.5" style="fill:url(#${u}glow);stroke:none;opacity:.5;animation-delay:${-k * 0.75}s"/>`).join('')}</g>
  <!-- headlights: every car's beam and glow, moved along with the car (see the traffic and vehicle() code) -->
  <g class="lit-wins"><g data-k="carLights" data-glow="lamps" transform="translate(0 20)"></g><g data-k="vehLights" data-glow="lamps" mask="url(#${u}railMask)"></g></g>
  <!-- the boats' lanterns: the same sailing motion as the boats below, so they stay on their masts -->
  <g class="lit-wins boat-lights"><g data-glow="boats">
    <g class="sail" style="animation-duration:90s;animation-delay:-30s"><g transform="translate(0 566) scale(.8)"><circle cx="4.2" cy="-30.2" r="9" fill="url(#${u}glow)"/><rect x="2.6" y="-32" width="3.2" height="3.6" fill="#ffe27a"/></g></g>
    <g class="sail" style="animation-duration:120s;animation-delay:-85s"><g transform="translate(0 598)"><circle cx="4.2" cy="-30.2" r="9" fill="url(#${u}glow)"/><rect x="2.6" y="-32" width="3.2" height="3.6" fill="#ffe27a"/></g></g>
  </g></g>
  <g class="lit-wins">
    <g data-glow="lamps" mask="url(#${u}winMask)">${litRects([[37, 421, 15, 12], [74, 421, 14, 12], [139, 418, 16, 13], [178, 418, 15, 13]], u, 13)}${litAttic(62, 399.6, 3.5)}${litAttic(166, 394.7, 3.7)}</g>
    <g data-glow="boboWin" mask="url(#${u}winMask)">${litRects([[300, 406, 28, 20], [372, 406, 28, 20]], u, 19)}${litAttic(350, 377.6, 4.7)}</g>
  </g>
  <g class="glows">
    <circle data-glow="lamps" cx="199" cy="398" r="20" fill="url(#${u}glow)"/>
    <circle data-glow="lamps" cx="476" cy="398" r="20" fill="url(#${u}glow)"/>
    <circle data-glow="houseLit" cx="314" cy="416" r="24" fill="url(#${u}glow)"/>
    <circle data-glow="houseLit" cx="386" cy="416" r="24" fill="url(#${u}glow)"/>
    <circle data-glow="lamps" cx="704" cy="294" r="14" fill="url(#${u}glow)"/>
    <circle data-glow="lamps" cx="720" cy="534.5" r="17" fill="url(#${u}glow)"/>
    <circle data-glow="lamps" cx="258" cy="297" r="13" fill="url(#${u}glow)"/>
    ${[[40, 326], [422, 326], [262, 348], [602, 348]].map(([x, y]) => `<circle data-glow="lamps" cx="${x}" cy="${y}" r="13" fill="url(#${u}glow)"/>`).join('')}
    ${[110, 286, 520, 650].map((x) => `<circle data-glow="lamps" cx="${x + 14}" cy="440" r="20" fill="url(#${u}glow)"/>`).join('')}
  </g>
  <!-- lightning close by, up in the clouds (storms only; see strike() in the scene) -->
  <g data-k="boltsNear"></g>
  <g data-k="bubble" class="bubble hide"><g class="bubble-in">
    <path data-k="bubbleBox" d="" fill="#fff" stroke="#23313f" stroke-width="2.2" stroke-linejoin="round"/>
    <text data-k="bubbleText" x="0" y="-16" text-anchor="middle" font-size="16.5" font-weight="800" fill="#23313f"></text>
  </g></g>
</svg>`;
  }

  // Full-screen layers drawn with plain HTML (the GPU fades and moves these cheaply)
  const BACKDROP = `<div class="backdrop" aria-hidden="true">
      <div class="bd-pan"><div class="bd bd-morning"></div><div class="bd bd-day"></div><div class="bd bd-evening"></div><div class="bd bd-night"><div class="bd-stars">${STARS}</div></div><div class="bd bd-eclipse"><div class="bd-stars">${STARS}</div></div></div>
      <div class="sun-lift"><div class="sun-html"><div data-k="heatGlow" class="sun-heat fade hide"></div><div class="sun-halo"></div><div class="sun-disc"></div><div class="sun-tint"></div><div class="corona"></div><div class="eclipse-moon"></div></div></div>
      <div class="bd-pan"><div class="bd-haze"></div><div class="bd-gloom"></div>
      <div class="bd-cover bd-rain"></div><div class="bd-cover bd-storm"></div></div>
    </div>`;
  const FX_LAYERS = `<div class="fx-html" aria-hidden="true">
      <div class="fxh fxh-tint"></div><div class="fxh fxh-heat"></div><div class="fxh fxh-dark"></div><div class="fxh fxh-flash"></div>
    </div>`;

  /* Where things are (x, y = where Bobo's feet are) */
  const P = {
    home: [350, 454], door: [350, 450], seat: [482, 440], friend: [166, 450], friend2: [62, 450], garden: [505, 454], vend: [634, 456], fountain: [676, 458], slide: [673, 446],
    school: [108, 365], shops: [517, 365], thrift: [462, 365], mall: [574, 365], station: [232, 326], pier: [716, 522], bin: [670, 506],
    curb: [350, 458], gapF: [232, 454], gapB: [232, 368], lane: [350, 487],
  };
  const BACK_Y = 400;   // above this line = the back row
  const CROSS_F = [330, 458], CROSS_B = [330, 494];   // the zebra crossing between the pavement and the beach
  const PIER_F = [712, 458], PIER_B = [712, 494];     // …and the one in front of the pier
  const HOME_ROUTE = [['A', 195, 270], ['B', 195, 470]];   // from the little street across lane A, then along lane B
  const ROAD_Y = 465;   // below this line = in front of the cars

  const DROP = '<path d="M0 -6 q-5 6 0 9 q5 -3 0 -9Z" fill="#7cc9ef"/>';
  const BOX = '<rect x="-10" y="-8" width="20" height="16" fill="#c98f4f" stroke="#8b5a2b" stroke-width="1.5"/>';
  const TOY = '<g transform="scale(.5)"><path d="M-14 -4 h28 v8 h-28Z" fill="#ff5b4a"/><circle cx="-8" cy="5" r="4" fill="#23313f"/><circle cx="8" cy="5" r="4" fill="#23313f"/></g>';
  const BALL = '<circle r="5" fill="#ffd23f" stroke="#ff8c42" stroke-width="2"/>';
  const LITTER = bottle(0, 0, 30, 0.8);   // (Pip's empty bottle)
  const WRAPPER = '<path d="M-5 -2 l9 -3 l2 5 l-8 2Z" fill="#ff6fa8"/>';
  const CUP = '<path d="M-3 -4 h6 l-1 8 h-4Z" fill="#fff" stroke="#2fb35a" stroke-width="1.2"/>';
  const PLASTIC = '<path d="M-3 -4 h6 l-1 8 h-4Z" fill="#ff5b4a"/>';

  /* What each choice shows. ev = Bobo goes to where it happens. good/bad = what the choice does:
     play() is the animation, apply() leaves lasting changes in the city (it runs at the end, or
     right away if the player moves on before the animation is done). pay = reward 2 turns later. */
  const ACTIONS = {
    school: {
      async ev(s) { s.wear('pack'); await s.travel(P.home); },
      good: {
        async play(s) {
          await s.go([316, 452]);              // Bobo's bike is in the rack by the house
          s.hide('bikes_home'); s.wear('bike'); await s.w(150);
          // along the bike lane, up the little street (seen from behind) to the bike rack at school
          await s.ridePath([[316, 455], [232, 455], [232, 374], [198, 374], [198, 368]]);   // (along the bike lane on our side of the road)
          s.wear('bike', false); s.show('bikes_school'); await s.w(150);
          s.remote = { bikes: 'school', people: [] };
          await s.go(P.school);
          s.sparkle(108, 330); s.jump(); await s.w(900);
        },
      },
      bad: {
        async play(s) {
          // dad drives Bobo in the family car: Bobo strolls over and climbs in the back…
          s.speed = 0.7;
          await s.go([444, 456]);
          await s.dadOut();
          await s.w(500);
          s.inside(true); await s.w(700);
          s.speed = 1;
          // …out of the driveway…
          const ride = await s.carOut(monkeyHead(-3, -23, '#8b5a2b'), headBack(-5, '#6b4423') + headBack(5, '#8b5a2b', 0.85));
          ride.cam = true;
          await ride.drive(232);                                         // along the street to the little street…
          ride.remove();
          const up = s.vehicle('roadFx', `<g transform="scale(.94)">${carRear('#e63946', headBack(-5, '#6b4423') + headBack(5, '#8b5a2b', 0.85))}</g>`, 232, LANE_A, 1);
          up.carry(true); up.cam = true;
          await up.move(232, LANE_A - 14, 400, 'ease-in');
          s.roadFree();
          await up.move(232, 384, 1200, 'ease-out');                    // …up the little street (seen from behind)…
          up.remove();
          // …left along the school street, and stop right at the school's front door
          const side = s.vehicle('backFx', car('#e63946', '#6b4423', monkeyHead(-3, -23, '#8b5a2b')), 232, 378, -1);
          side.carry(true); side.cam = true;
          await side.move(126, 378, 1300, 'ease-in-out');
          await side.move(126, 391, 600, 'ease-out');               // (into the school's car park)
          side.cam = false; side.carry(false);
          side.g.querySelector('.veh').innerHTML = car('#e63946', '#6b4423', '');   // (Bobo hops out of the back seat)
          // Bobo hops out at the front of the school, dad honks goodbye from the car
          await s.w(500);
          s.place([154, 380]); s.inside(false); await s.w(600);
          s.speed = 0.7; await s.go(P.school); s.speed = 1;
          sfx('honk'); s.jump(); await s.w(1200);
          // (dad's drive home keeps going while the result shows)
          (async () => {
            const back = s.vehicle('backFx', car('#e63946', '#6b4423', ''), 126, 391, 1);   // turns around…
            side.remove();
            await back.move(126, 378, 500, 'ease-in-out');
            await back.move(232, 378, 1000, 'ease-in-out'); back.remove();
            const down = s.vehicle('roadFx', `<g transform="scale(.94)">${carFront('#e63946', '#6b4423')}</g>`, 232, 384, 1);
            await down.move(232, LANE_A - 14, 1200, 'ease-out');                     // …down the little street…
            await s.roadClear(HOME_ROUTE);                                            // (dad waits until the road is clear)
            await down.move(232, LANE_B - 2, 500, 'ease-in-out'); down.remove();
            s.roadFree('A');   // (across lane A: those cars can go again)
            const home = s.vehicle('roadFx', familyCar('#e63946', ''), 232, LANE_B, 1);
            home.carry(true);
            await s.carPark(home);                                                   // …and home into the driveway
            s.dadIn();
          })().catch(() => {});
        },
        apply(s) { s.traffic++; },
      },
      pay(s) { s.show('cyclists'); s.reveal('bikeFriends', 330, 360); },
    },
    lights: {
      // TV time first: Bobo goes in, the lights and the TV go on, and the little clock above the house shows an
      // hour going by. Then he comes back out to play (and the game asks about the lights he left on)
      async ev(s) {
        await s.travel(P.home);
        s.line('tvTime'); s.jump(); await s.w(1400);
        await s.go(P.door); s.inside(true); await s.w(400);
        s.houseLights(true);
        const clock = s.q('tvClock');   // (the hands start at four o'clock every time)
        clock.classList.remove('run'); clock.querySelectorAll('.offcam').forEach((h) => h.classList.remove('offcam'));
        void clock.getBoundingClientRect(); clock.classList.add('run');
        s.show('tvClock'); await s.w(4400);
        s.hide('tvClock'); await s.w(500);
        s.inside(false); await s.w(500);
      },
      good: {
        async play(s) {
          await s.go(P.door); s.chop(); await s.w(500);
          s.houseLights(false); s.energy('slow'); await s.w(400);
          await s.slide();   // (out to play at the playground)
        },
      },
      bad: {
        async play(s) { s.energy('fast'); s.burst(); await s.slide(); await s.w(600); },
        apply(s) { s.energyBad++; s.houseLights(true); },
      },
      pay(s) { s.reveal(['solarRoof', 'solarSchool'], 350, 360); s.renew++; s.updatePlant(); },
    },
    bottle: {
      async ev(s) { await s.travel(P.fountain); },
      good: {
        async play(s) {
          s.wear('bottle');
          [0, 1, 2].forEach((k) => setTimeout(() => s.toss(694, 424, 690, 438, DROP, 420), k * 160));
          await s.w(900); s.sparkle(694, 420); s.jump(); await s.w(600);
        },
      },
      bad: {
        async play(s) {
          await s.go(P.vend); s.chop(); await s.w(600);
          s.toss(612, 434, 644, 440, bottle(0, 0, 0, 1), 500, () => s.wear('plastic')); await s.w(1100);
          s.wear('plastic', false);
          s.toss(644, 436, 612, 504, bottle(0, 0, 0, 1.1), 900); await s.w(1100);
        },
        apply(s) { s.show('beachTrash'); s.show('seaBottles'); s.seaHurt = true; },
      },
      pay(s) { s.hide('beachTrash'); s.reveal('beachTurtle', 652, 498); },
    },
    toy: {
      async ev(s) { await s.travel(P.home); s.show('toyBroken'); },
      good: {
        async play(s) {
          const f = s.buddy('golden', '#ffd23f', P.friend);
          f.appear();
          await f.go([398, 456]);
          s.chop(); f.chop(); await s.w(1100);
          s.hide('toyBroken'); s.show('toyFixed'); s.sparkle(380, 440);
          s.toss(398, 430, 350, 432, BALL, 600); await s.w(300);
          s.toss(350, 430, 398, 432, TOY, 600); await s.w(800);
          s.line('thanksBanjo'); f.jump(); await s.w(1800);   // (the friend who helped is Banjo)
          await f.go(P.friend); await f.enter();
        },
      },
      bad: {
        async play(s) {
          // the new toy comes from far away: a cargo ship brings it to the harbor, the crane lifts the parcel into a
          // delivery van, the van drives it over to Bobo's house and the driver carries it to the door
          s.hide('boats');
          const ship = s.vehicle('fx', SHIP, 1000, 578, 1, 1.1);
          const van = s.vehicle('roadFx', VAN, 1120, LANE_A, -1);
          s.look(748, 30000, 545);
          const docked = ship.move(784, 578, 3000, 'ease-out');
          van.vel = 110; const parked = van.drive(712);
          await docked; await parked;
          await s.w(300);
          // (up off the ship to the crane's hook, then over into the back of the van)
          await s.lift(BOX, [[752, 530], [742, 525, 650, 'ease-out'], [742, 525, 250], [748, 444, 550, 'ease-out'], [752, 450, 250, 'ease-in']]);
          const sail = (async () => { await ship.move(1100, 578, 2600, 'ease-in'); ship.remove(); s.show('boats'); })();
          sail.catch(() => {});
          // the van brings it to Bobo's house (the camera rides along)…
          van.cam = true; await van.drive(476); van.cam = false;
          await s.w(s.look(420, 9000, 456));
          // …the driver gets out with it, puts it down in front of the door, waves and drives off
          const cab = van.g.querySelector('.cab-driver');
          const d = s.buddy('grey', '#2f80ed', [432, 459], null, 'courier');
          if (cab) { cab.style.transition = 'opacity .4s'; cab.style.opacity = '0'; }
          d.appear(); await s.w(300);
          await d.go([400, 456]);
          d.chop(); await s.w(380);
          d.g.querySelector('.parcel').style.opacity = '0'; s.putDown('boxClosed');
          await d.walk(414, 457, 450, 'ease-out'); s.jump(); d.jump(); await s.w(900);
          await d.go([432, 459]); d.fade(false); if (cab) cab.style.opacity = '1';
          await s.w(450); d.remove();
          const away = van.drive(-400, { stop: false });
          s.jump(); await s.w(1200);   // (bye! and the van is past before Bobo goes to the box)
          // Bobo unpacks it…
          await s.go([392, 456]); s.chop(); await s.w(900);
          s.hide('boxClosed'); s.show('boxPile'); s.hide('toyBroken');
          // …the new toy jumps out, and the empty box and the packing are left as trash
          s.toss(412, 432, 384, 454, TOY, 650, () => { s.show('toyNew'); s.sparkle(384, 440); });
          await s.w(700); s.line('thanksMom'); await s.w(1800);   // (mom ordered it online)
          await s.go(P.home); await s.w(300);
          await away; van.remove();
        },
        apply(s) { s.hide('boxClosed'); s.show('boxPile'); },
      },
      pay(s) { s.reveal('swapBox', 74, 345); },
    },
    hot: {
      async ev(s) { s.show('heatGlow'); await s.travel(P.home); },
      good: {
        // open the windows, then cool down in the shade of the park tree with a cold drink (no electricity)
        async play(s) {
          s.q('boboHouse').classList.add('win-open'); await s.w(500);
          await s.go([756, 458]); s.wear('glass'); s.sparkle(756, 420); await s.w(1000);
        },
      },
      bad: {
        async play(s) { s.show('acUnit'); s.show('acAir'); await s.w(500); s.energy('fast'); s.burst(); await s.w(2000); },
        apply(s) { s.show('acUnit'); s.energyBad++; },
      },
      pay(s) { s.reveal('shadeTrees', 350, 410); },
    },
    cold: {
      async ev(s) { await s.travel(P.home); },
      good: {
        async play(s) { await s.go(P.door); s.inside(true); await s.w(700); s.wear('sweater'); s.inside(false); await s.go(P.home); s.sparkle(350, 420); await s.w(600); },
      },
      bad: {
        async play(s) { await s.go(P.door); s.inside(true); await s.w(500); s.show('houseSmoke'); s.energy('fast'); await s.w(1600); s.inside(false); await s.go(P.home); },
        apply(s) { s.show('houseSmoke'); s.energyBad++; },
      },
      pay(s) { s.reveal('turbines', 82, 250); s.renew++; s.updatePlant(); },
    },
    shower: {
      // it's night: Bobo is already home (no playing outside in the dark)
      async ev(s) { s.wear('mud'); await s.travel(P.home); },   // (he walks home, never pops up there)
      good: {
        async play(s) { await s.go(P.door); s.inside(true); await s.w(300); s.flash('steam', 1300); await s.w(1300); s.wear('mud', false); s.inside(false); s.sparkle(350, 420); await s.w(500); },
      },
      bad: {
        async play(s) { await s.go(P.door); s.inside(true); await s.w(300); s.show('bathBubbles'); s.energy('fast'); s.burst(); await s.w(2600); s.hide('bathBubbles'); s.wear('mud', false); s.inside(false); await s.w(300); },
        apply(s) { s.energyBad++; },
      },
      pay(s) { s.reveal('solarHeater', 338, 340); s.renew++; s.updatePlant(); },
    },
    party: {
      async ev(s) {
        if (s.pos()[1] < BACK_Y) await s.travel(P.home);   // (home first, the same way Bobo always gets around)
        s.wear('hat'); s.show('partyCloth'); s.show('balloons'); s.show('cake');
        const a = s.buddy('golden', '#ffd23f', P.friend, '#2f80ed'), b = s.buddy('red', '#2fb35a', P.friend2, '#ffd23f');
        a.appear(); b.appear();
        s.show('partyChairs');
        const ga = a.go([462, 440]), gb = b.go([528, 440]);   // (everybody sits down at the table)
        ga.catch(() => {}); gb.catch(() => {});
        // Bobo's family comes to the party too
        const fam = s.family(P.door, ['dad', 'mom', 'sister']);
        fam.forEach((m, k) => { m.kind = ['dad', 'mom', 'sister'][k]; m.appear(); });
        const gf = fam.map(async (m, k) => { await s.w(300 * k); await m.go([[402, 456], [580, 456], [598, 458]][k]); });
        gf.forEach((g) => g.catch(() => {}));
        await s.travel(P.garden);
        await s.go(P.seat);   // (Bobo sits on a chair, so everybody can see him above the cake)
        await Promise.all([ga, gb, ...gf]);
      },
      good: {
        async play(s) {
          s.show('platesReal'); await s.w(900);
          s.show('sortBins');
          [CUP, BALL, CUP].forEach((it, k) => setTimeout(() => s.toss(485 + k * 20, 430, 565 + k * 13, 440, it, 600), k * 260));
          await s.w(1000); s.buddies.forEach((b) => b.jump()); s.sparkle(578, 430); await s.w(600);
          s.partyOver();
        },
      },
      bad: {
        async play(s) {
          s.show('platesPlastic'); await s.w(900);
          s.show('trashBag');
          [PLASTIC, PLASTIC, PLASTIC].forEach((it, k) => setTimeout(() => s.toss(485 + k * 20, 430, 572, 440, it, 600), k * 220));
          await s.w(1300);
          s.partyOver();
        },
        apply(s) { s.show('trashPile'); },
      },
      pay(s) { s.reveal('recycling', 358, 330); },
    },
    jacket: {
      async ev(s) {
        // (still at school? school's over: home first.) Then to the shops, with a grown-up
        if (s.pos()[1] < BACK_Y && !(s.remote && s.remote.people.length)) await s.travel(P.home);
        await s.travel(P.shops, s.mode === 'car' ? ['dad'] : ['mom']);
      },
      good: {
        // a cool jacket from the thrift store (it's sunny, so Bobo carries it home)
        async play(s) {
          const grownUps = s.remote ? s.remote.people : [];
          await s.withMe(P.thrift, grownUps); s.inside(true); grownUps.forEach((m) => m.fade(false)); await s.w(1100);
          s.wear('carry'); s.inside(false); grownUps.forEach((m) => m.fade(true)); s.sparkle(462, 330); s.jump();
          s.line(s.mode === 'car' ? 'thanksDad' : 'thanksMom'); await s.w(1800);   // (whoever paid for it)
        },
      },
      bad: {
        async play(s) {
          // the new clothes come from a faraway factory: a cargo ship docks at the harbor and leaves again
          s.hide('boats');
          const ship = s.vehicle('fx', SHIP, 1000, 578, 1, 1.1);
          const delivery = (async () => {
            await ship.move(784, 578, 2600, 'ease-out');
            s.toss(770, 540, 714, 530, BOX, 600);
            await s.w(800);
            await ship.move(1100, 578, 2400, 'ease-in'); ship.remove(); s.show('boats');
          })();
          delivery.catch(() => {});
          const grownUps = s.remote ? s.remote.people : [];
          await s.withMe(P.mall, grownUps); s.inside(true); grownUps.forEach((m) => m.fade(false)); await s.w(1300);
          s.wear('bag'); s.inside(false); grownUps.forEach((m) => m.fade(true));
          s.line(s.mode === 'car' ? 'thanksDad' : 'thanksMom'); await s.w(1800);
          await delivery;
        },
      },
      pay(s) { s.reveal('clothesRack', 505, 340); },
    },
    trip: {
      async ev(s) {
        s.wear('pack'); await s.travel(P.home);
        // the whole family comes out of the house for the trip
        const fam = s.family(P.door);
        fam.forEach((m) => m.appear());
        await Promise.all(fam.map(async (m, k) => { await s.w(200 * k); await m.walk([376, 396, 414][k], [456, 456, 458][k]); }));
      },
      good: {
        async play(s) {
          // everybody goes to the station together (by bike or by car, like they always do)
          const fam = s.buddies.slice();
          fam.forEach((m, k) => { m.kind = ['dad', 'mom', 'sister'][k]; });
          await s.travel([240, 326], ['dad', 'mom', 'sister'], fam);
          const people = s.remote ? s.remote.people : fam;
          await Promise.all(people.map((m, k) => m.go([[204, 326], [220, 326], [258, 326]][k])));
          s.hide('trains');
          const tr = s.vehicle('trainFx', TRAIN, -700, 316, 1, 0.95);
          sfx('choo');
          await tr.move(325, 316, 3200, 'ease-out');
          people.forEach((m) => m.fade(false)); s.inside(true); await s.w(900);   // all aboard!
          tr.cam = true; tr.camDX = -93;   // (Bobo's on the train: the camera goes with it, centred on the carriages)
          await tr.move(1700, 316, 3400, 'ease-in'); tr.remove(); s.show('trains');
          people.forEach((m) => m.remove());
          if (s.remote) s.remote.people = [];
          s.away = 'train';    // back from Grandma's by train next time
        },
      },
      bad: {
        async play(s) {
          // everybody gets into the family car in the driveway
          const fam = s.buddies.slice();
          await Promise.all([s.go([444, 456]), ...fam.map((m, k) => m.walk([410, 424, 458][k], 454))]);
          await Promise.all(fam.map((m) => m.enter()));
          s.inside(true);
          const ride = await s.carOut(BACK_FAMILY, headBack(-6, '#6b4423') + headBack(0, '#a0703f', .9) + headBack(6, '#8b5a2b', .85), -150);
          sfx('honk');
          ride.cam = true;   // (Bobo's in the car: the camera follows it to the end of the island)
          await ride.drive(-60, { stop: false });
          s.roadFree();
          // off over the bridge to Grandma's: the game goes on right away (it doesn't wait for the car to get far)
          ride.cam = false;
          ride.drive(-650, { stop: false }).then(() => ride.remove(), () => ride.remove());
          s.away = 'car';
        },
        apply(s) { s.traffic++; s.hide('parkedCar'); },
      },
      pay(s) { s.reveal('train2', 400, 300); },
    },
    food: {
      async ev(s) { await s.travel(P.garden); s.show('partyChairs'); await s.go(P.seat); },   // (lunch at the table: sitting down)
      good: {
        async play(s) { s.show('tacos'); s.sparkle(505, 420); await s.w(800); s.jump(); await s.w(700); },
      },
      bad: {
        async play(s) {
          s.show('burger'); await s.w(900);
          const there = s.look(690, 9000); await s.w(there);
          s.show('cows'); s.sparkle(696, 340); await s.w(2200);
          await s.w(s.lookBack());
        },
        apply(s) { s.show('cows'); },
      },
      pay(s) { s.reveal('veggieGarden', 394, 338); },
    },
    litter: {
      // Pip (Bobo's friend from the green house) walks onto the pier with his trash… Bobo follows him
      async ev(s) {
        await s.travel(P.home);
        const f = s.buddy('red', '#2fb35a', P.friend2);
        f.appear(); f.keep = true; f.free = true;   // (Pip walks home by himself afterwards)
        const pip = f.go(P.pier); pip.catch(() => {});
        await s.w(1200);
        await s.go(P.bin);
        await pip;
      },
      good: {
        // Bobo stops him, takes the trash and puts it in the bin by the pier
        async play(s) {
          const f = s.buddies.find((b) => b.kind === 'red');
          await s.go([700, 516]);
          s.chop(); s.toss(716, 500, 702, 494, LITTER, 450); await s.w(600);
          await s.go(P.bin);
          s.toss(676, 494, 684, 496, LITTER, 500, () => s.sparkle(684, 490)); await s.w(700);
          if (f) { f.jump(); await s.w(600); s.walkHome(f); }
        },
      },
      bad: {
        // Pip throws it all into the sea: splash!
        async play(s) {
          const f = s.buddies.find((b) => b.kind === 'red');
          if (f) f.chop();
          s.toss(720, 498, 768, 572, LITTER, 800, () => s.splash(768, 574)); await s.w(300);
          s.toss(720, 498, 746, 578, WRAPPER, 750, () => s.splash(746, 580)); await s.w(900);
          s.show('seaBottles'); s.droop(); await s.w(900);
          if (f) s.walkHome(f);
        },
        apply(s) { s.show('seaBottles'); s.seaHurt = true; },
      },
      // the whole class cleans the beach (and the sea animals come back)
      pay(s) { s.hide('seaBottles'); s.hide('beachTrash'); s.seaHurt = false; s.reveal('cleanBeach', 620, 494); },
    },
  };

  const TIMES = ['morning', 'day', 'evening', 'night', 'eclipse'];

  function create(container) {
    const u = 's' + ++uid + '-';
    container.innerHTML = BACKDROP + buildSVG(u) + FX_LAYERS + buildTopSVG(u);
    const svg = container.querySelector('svg.scene-main');
    const q = (k) => container.querySelector(`[data-k="${k}"]`);
    container.insertAdjacentHTML('beforeend', '<div class="rain-fx" aria-hidden="true"></div>');
    // the birds' flapping wings (SMIL shape morphing) keep flapping on every device: a bird hanging still in the sky looks broken
    const wings = () => { if (svg.unpauseAnimations) svg.unpauseAnimations(); };
    if (typeof Perf !== 'undefined') { wings(Perf.tier); Perf.onChange(wings); }
    // A random sky every game: sometimes clear, sometimes a few clouds drifting by
    q('skyClouds').innerHTML = Array.from({ length: [0, 1, 1, 2, 2, 3][Math.floor(Math.random() * 6)] }, () => {
      const y = 40 + Math.random() * 110, sc = 0.6 + Math.random() * 0.7, dur = 90 + Math.random() * 70;
      return `<g class="drift" style="animation-duration:${dur.toFixed(0)}s;animation-delay:${(-Math.random() * dur).toFixed(0)}s"><g transform="translate(0 ${y.toFixed(0)}) scale(${sc.toFixed(2)})"><g class="cloud"><circle cx="0" cy="0" r="22"/><circle cx="24" cy="-8" r="26"/><circle cx="50" cy="2" r="20"/><rect x="0" y="0" width="50" height="20"/></g></g></g>`;
    }).join('');
    const wrap = q('walkerWrap'), walker = svg.querySelector('.walker'), monkey = q('monkey'), rideDir = svg.querySelector('.ride-dir');
    let mood = '';
    let time = 'day';
    let reactTimer = 0, bubbleTimer = 0, walkTimer = 0, walkEnd = 0;
    let boltTimer = 0;        // (the next lightning strike while there's a storm)
    /* ── Smart traffic ──
       Every vehicle on the main road (and the cyclist on the far bike lane) is driven here, a little every
       frame: it speeds up to its lane's speed, keeps a safe distance to whatever is ahead (the car in front,
       people on the zebra crossing, the family car pulling out) and brakes and starts again smoothly.
       Positions are measured along the direction of travel ("p"), so the same rules work for both lanes. */
    const LANES = { A: { dir: -1, v: 120, from: -1300, to: 500 }, B: { dir: 1, v: 138, from: -500, to: 1300 }, bike: { dir: 1, v: 55, from: -400, to: 1200 } };
    const ACCEL = 90, BRAKE = 360;
    // calm traffic: mostly little cars; a van, a bus or a truck only now and then, and never two at once
    const SMALL = ['car', 'car', 'car', 'pickup'], BIG = ['van', 'bus', 'boxTruck'];
    const PAINT = ['#ff6fa8', '#2f80ed', '#ffb627', '#7d5fff', '#2fb35a', '#1fa7a0', '#e8a33d', '#9aa5b1'], FURS = ['#7a4a24', '#a0673a', '#5c3a1e', '#c08850'];
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    // (where each model's headlight is, facing right)
    const HEADLIGHT = { car: [33, -14], van: [36, -13], pickup: [34, -14], boxTruck: [36, -13], bus: [50, -13] };
    function setModel(c, model) {
      const k = (c.lane === 'A' ? 0.92 : 0.96) * MODEL_SCALE[model], size = MODEL_SIZE[model];
      const place = `translate(0 ${(c.lane === 'A' ? LANE_A : LANE_B) - 20}) scale(${c.lane === 'A' ? -k : k} ${k})`;
      const look = MODELS[model](pick(PAINT), pick(FURS));
      c.el.firstElementChild.innerHTML = `<g transform="${place}">${look}</g>`;
      if (c.occ) c.occ.firstElementChild.innerHTML = `<g transform="${place}">${(look.match(/<(?:path|rect) class="cbody"[^>]*\/>/g) || []).join('')}</g>`;
      if (c.glow) {
        // the headlight's beam and glow (the windows turn warm at night, style.css: the faces stay in front of that light)
        const [hx, hy] = HEADLIGHT[model];
        c.glow.firstElementChild.innerHTML = `<g transform="${place}"><path d="M${hx} ${hy} L${hx + 48} ${hy - 11} L${hx + 48} ${hy + 12}Z" fill="url(#${u}beam)"/><circle cx="${hx - 1}" cy="${hy}" r="6" fill="url(#${u}glow)"/></g>`;
      }
      c.model = model; c.big = BIG.includes(model); c.rear = size[0] * k; c.front = size[1] * k;
    }
    const cars = [...container.querySelectorAll('.tcar')].map((el) => {
      const lane = el.dataset.lane, L = LANES[lane], group = el.parentNode.closest('[data-k]');
      const c = { el, lane, dir: L.dir, vmax: L.v, p: L.dir * +el.dataset.x, v: L.v, rear: -10, front: 10, group, on: !group.classList.contains('hide') };
      if (lane === 'bike') { c.rear = -30 * 0.32; c.front = 30 * 0.32; } else {
        // its headlights, in the top drawing (above the night's dark tint), moved along with it
        c.glow = document.createElementNS(NS, 'g'); c.glow.innerHTML = '<g></g>'; q('carLights').appendChild(c.glow);
        c.occ = document.createElementNS(NS, 'g'); c.occ.innerHTML = '<g></g>'; q('occCars').appendChild(c.occ);   // (see winMask)
        setModel(c, pick(SMALL));
        // (in its place from the start, and gone while the car is: the extra traffic starts hidden, and its lights
        // must not be left shining at the end of the road)
        c.glow.style.transform = c.occ.style.transform = el.style.transform;
        if (!c.on) c.glow.style.display = c.occ.style.display = 'none';
      }
      return c;
    });
    const zones = new Map();   // things the cars have to stop for: id → { lane, x1, x2 } (or a moving one: get() → [x1, x2, speed])
    const zoneP = (z) => {
      const L = LANES[z.lane], xs = z.get ? z.get() : [z.x1, z.x2, 0];
      if (!xs) return null;
      const a = L.dir * xs[0], b = L.dir * xs[1];
      return [Math.min(a, b), Math.max(a, b), Math.max(0, L.dir * (xs[2] || 0))];
    };
    const stopDist = (c) => (c.v * c.v) / (2 * BRAKE) + 12;
    // is this stretch of a lane free (nobody in it, and nobody too close to stop before it)?
    const laneFree = (lane, x1, x2, ahead = 0) => {
      const [a, b] = zoneP({ lane, x1, x2 });
      return cars.every((c) => !c.on || c.lane !== lane || c.p + c.rear > b || c.p + c.front < a - stopDist(c) - ahead);
    };
    // a family car on the main road is an obstacle exactly where it is, at its speed (the cars behind it follow it)
    let famIds = 0;
    const EASE = { linear: (t) => t, 'ease-in': (t) => t * t, 'ease-out': (t) => 1 - (1 - t) ** 2, ease: (t) => 1 - (1 - t) ** 2,
      'ease-in-out': (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2) };
    function trackOnRoad(v) {
      const id = 'car' + ++famIds;
      const zone = (laneY) => () => {
        const now = performance.now(), [x, y] = v.where(now), [xb] = v.where(now - 80);
        return Math.abs(y - laneY) < 4.5 ? [x - 38, x + 38, v.path ? (x - xb) / 0.08 : v.vel || 0] : null;
      };
      zones.set(id + ':A', { lane: 'A', get: zone(LANE_A) });
      zones.set(id + ':B', { lane: 'B', get: zone(LANE_B) });
      return id;
    }
    let lastTick = performance.now(), wasDark = false;
    function tick(now) {
      const dt = Math.min(0.05, (now - lastTick) / 1000);
      lastTick = now;
      if (!svg.isConnected) return;
      // (the headlights and window shadows only follow the cars once it gets dark: then every car, a parked one
      // too, is put in its place right away, so no light is left floating where a car was in the morning)
      const dark = time !== 'day' && time !== 'morning';
      if (dark !== wasDark) { wasDark = dark; cars.forEach((c) => { c.shown = null; }); }
      Object.keys(LANES).forEach((lane) => {
        const L = LANES[lane];
        const list = cars.filter((c) => c.lane === lane);
        list.forEach((c) => {
          // (hidden extra traffic, also on the slowest devices, isn't on the road at all; at night the extra cars
          // finish their trip and stay home till morning, see below)
          const extra = /^traffic[23]/.test(c.group.dataset.k);
          if (time !== 'night') c.resting = false;
          const on = !c.group.classList.contains('hide') && !(extra && document.documentElement.dataset.perf === 'low') && !c.resting;
          if (on && !c.on) { c.p = L.from - 300; c.v = L.v; }   // (more traffic: it drives in from off-screen)
          if (on !== c.on) { c.el.style.visibility = on ? '' : 'hidden'; if (c.glow) { c.glow.style.display = on ? '' : 'none'; c.occ.style.display = on ? '' : 'none'; } }
          c.on = on;
        });
        const going = list.filter((c) => c.on).sort((a, b) => b.p - a.p);
        const lz = [...zones.values()].filter((z) => z.lane === lane).map(zoneP).filter(Boolean);
        going.forEach((c, n) => {
          const nose = c.p + c.front;
          // whatever is closest ahead: the car in front, people crossing, the family car… and how fast it goes
          let gap = Infinity, leadV = c.vmax;
          if (n > 0) { gap = going[n - 1].p + going[n - 1].rear - nose; leadV = going[n - 1].v; }
          lz.forEach(([a, b, zv]) => { if (nose <= a + 2 && a - nose < gap) { gap = a - nose; leadV = zv; } });   // (already in it? drive on through)
          // keep a safe distance and otherwise just go as fast as the one in front (no stopping for nothing)
          const want = 20 + c.v * 0.3;
          const target = gap === Infinity ? c.vmax : clamp(leadV + (gap - want) * 1.6, 0, c.vmax);
          c.v = c.v < target ? Math.min(target, c.v + ACCEL * dt) : Math.max(target, c.v - BRAKE * dt);
          if (gap < 5) c.v = Math.min(c.v, leadV, gap < 2 ? 0 : leadV);
          c.p += c.v * dt;
        });
        // off-screen: come back round at the other end, behind the last car. (Only after everybody has moved:
        // otherwise the car behind would see it as "the car in front" for a moment and stop dead.)
        going.filter((c) => c.p + c.rear > L.to).forEach((c) => {
          // at night there's less traffic: an extra car that reaches the end of the road stays away till morning
          if (time === 'night' && /^traffic[23]/.test(c.group.dataset.k)) {
            c.resting = true; c.on = false; c.el.style.visibility = 'hidden'; if (c.glow) { c.glow.style.display = 'none'; c.occ.style.display = 'none'; } return;
          }
          const rest = going.filter((o) => o !== c && o.p + o.rear <= L.to), last = rest[rest.length - 1];
          if (lane !== 'bike') setModel(c, !cars.some((o) => o !== c && o.on && o.big) && Math.random() < 0.1 ? pick(BIG) : pick(SMALL));
          c.p = Math.min(L.from, last ? last.p + last.rear - c.front - 40 : L.from);
          c.shown = null;
        });
        going.forEach((c) => {
          const x = (c.dir * c.p).toFixed(1);
          if (x !== c.shown) {
            c.shown = x; c.el.style.transform = `translateX(${x}px)`;
            if (c.glow && dark) { c.glow.style.transform = c.el.style.transform; c.occ.style.transform = c.el.style.transform; }
          }
        });
      });
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    // wait (at most ~6 s) until these stretches of road are free, then the cars stop before them until let go
    async function claimRoad(id, stretches, wait = sleep) {
      for (let k = 0; k < 40 && !stretches.every(([l, x1, x2]) => laneFree(l, x1, x2)); k++) await wait(150);
      stretches.forEach(([lane, x1, x2], n) => zones.set(`${id}:${n}`, { lane, x1, x2 }));
    }
    const freeRoad = (id) => [...zones.keys()].forEach((k) => { if (k === id || k.startsWith(id + ':')) zones.delete(k); });
    // people walk over the zebra crossing: they wait until the cars (and bikes) can stop, the cars wait for them
    let crossIds = 0;
    const CROSS_STRETCH = (x) => [['A', x - 20, x + 20], ['B', x - 20, x + 20], ['bike', x - 20, x + 20]];
    const hooks = { carTrip: () => {} };   // (the game listens for car trips, see onCarTrip)
    let lineFor = () => '';   // (the game gives us Bobo's lines in the player's language, see setLines)
    let walkPos = [...P.home];
    let gen = 0;               // goes up whenever a new situation starts; old animations then stop
    let pending = null;        // the lasting changes of the choice that is still playing
    let climate = 1;
    let level = 0;
    const vehicles = [];
    const buddies = [];

    /* Camera: close up on the city, following Bobo (sideways and up and down), on phones and computers alike.
       It shows VIEW_H city units from top to bottom (as wide as the screen allows, up to the whole city), and
       slides the drawing (and the sky + sea behind it) with the GPU, so it stays smooth.
       To keep it light, the camera only moves when Bobo gets near the edge of the middle of the view, and it
       moves the few layers directly (no page-wide style changes). */
    let VIEW_H = 290;
    const svgs = container.querySelectorAll('svg.scene-main, svg.scene-top');
    const pans = container.querySelectorAll('.bd-pan');
    let vb = [0, 0, 800, 500], camFocus = 400, camFocusY = 454, follow = false;
    let camLeft = 0, camTop = 0, camKey = '', zoomKey = '', camU = 1;   // (camU: screen pixels per city unit)
    let viewPad = 0;    // (how much more of the city the screen shows left of the camera's box, in city units)
    let moonCap = Infinity, moonSpan = [0, 0];   // (while the moon is up and in the picture, the camera doesn't look any lower than this: see moonUp)
    let lookHold = 0;   // (until when the camera keeps looking at something else, see s.look)
    let revealing = null;   // (the reward that's being shown, see s.reveal)
    let wrapH = 0;      // (how tall the part of the city above the text card is, in pixels)
    let overviewOn = false;   // (the end of the game: the whole island from end to end, see overview)
    const CAM_BOX = [-300, -60, 1400, 700];   // (all the camera can ever see, with room to spare)
    function slide(tx, ty, ms, ease = 'ease-in-out') {
      const key = `${tx} ${ty}`;
      if (key === camKey) return;
      camKey = key;
      const tr = ms ? `transform ${Math.round(ms)}ms ${ease}` : 'none';
      svgs.forEach((el) => { el.style.transition = tr; el.style.transform = `translate3d(${tx}px, ${ty}px, 0)`; });
      pans.forEach((el) => { el.style.transition = tr; el.style.transform = `translate3d(0, ${ty}px, 0)`; });
      sunLift(vb[1] - ty / camU, tr);
      if (ms || !rideV) { clearTimeout(cullTimer); cullTimer = setTimeout(cullAnims, ms + 60); }
    }
    /* The sun stays near the top of the view (style.css: .zoomed .sun-html), but the sky and sea slide with the camera,
       so when the camera looks lower than usual (or the screen shows only a short strip of the city) the horizon
       comes up past it and the sun ended up over the sea. Now it rises with the horizon instead, so it's always in
       the sky, sitting on the horizon at the lowest. */
    const sunLiftEl = container.querySelector('.sun-lift');
    const HORIZON = 285, SUN_ROOM = 48;   // (the horizon in city units, app.js: syncHorizon; the whole sun fits above it)
    const SUN_DOWN = { morning: 56, day: 30, evening: 80, night: 120, eclipse: 30 };   // (how far below the top of the view the sun sits)
    let sunTop = 0;
    function sunLift(top, tr) {
      sunTop = top;
      if (!sunLiftEl) return;
      const dy = follow ? Math.min(0, HORIZON - SUN_ROOM - (top + (SUN_DOWN[time] || 30))) * camU : 0;
      sunLiftEl.style.transition = tr;
      sunLiftEl.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0)`;
    }
    function camTo(x, ms = 0, y = camFocusY, snap = false, ease = 'ease-in-out') {
      rideStop();   // (a glide takes over from the ride-along camera, from right where it is)
      camFocus = x; camFocusY = y;
      const r = container.getBoundingClientRect();
      if (!follow || !r.height) { camLeft = vb[0]; camTop = vb[1]; slide(0, 0, 0); return; }
      // W: how much of the city shows from side to side; H: from top to bottom, in the part above the text card
      const W = vb[2], H = Math.min(vb[3], r.height / camU);
      if (overviewOn) {   // (the whole island, in the middle of the part above the card, wherever Bobo goes)
        camLeft = vb[0]; camTop = ovTop(r.height / camU);
        slide(0, +(-(camTop - vb[1]) * camU).toFixed(1), ms, ease);
        return;
      }
      // sideways: keep Bobo in the middle 40% of the view
      if (W >= 800) camLeft = vb[0];
      else if (snap) camLeft = clamp(x - W / 2, 0, 800 - W);
      else camLeft = clamp(clamp(camLeft, x - W * 0.7, x - W * 0.3), 0, 800 - W);
      // up and down: Bobo's feet a little below the middle (only moves for a real change, like going to school)
      let wantTop = clamp(y - H * 0.76, 90, 590 - H);
      // (at night, with the moon in the picture, not so low that the bar at the top covers it: as long as Bobo still
      // shows well, the camera stays a little higher; if a very tall card needs more room, the moon sets instead)
      if (wantTop > moonCapAt(camLeft, W)) { if (y - H * 0.9 <= moonCap) wantTop = moonCap; else moonDown(); }
      if (snap || Math.abs(wantTop - camTop) > H * 0.1) camTop = wantTop;
      slide(+(-(camLeft - vb[0]) * camU).toFixed(1), +(-(camTop - vb[1]) * camU).toFixed(1), ms, ease);
    }
    /* The ride-along camera: while Bobo rides in a car or a train it follows it frame by frame, keeps it near the
       middle with a bit of room in front of it, and speeds up and slows down smoothly (like a spring), so it never
       falls behind and never jerks. (Walking uses camTo: people are slow, gentle glides are enough.) */
    let rideV = null, rideRAF = 0, rideLast = 0, rideX = 0, rideVX = 0, camVX = 0, camVY = 0;
    function smoothDamp(cur, target, vel, time, dt) {
      const om = 2 / time, x = om * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
      const change = cur - target, temp = (vel + om * change) * dt;
      let v = (vel - om * temp) * e, out = target + (change + temp) * e;
      if ((target - cur > 0) === (out > target)) { out = target; v = 0; }
      return [out, v];
    }
    function camNow() {   // where the camera really is right now (even halfway through a glide)
      const m = new DOMMatrixReadOnly(getComputedStyle(svgs[0]).transform);
      return [vb[0] - m.m41 / camU, vb[1] - m.m42 / camU];
    }
    function rideStart(v) {
      if (!follow || overviewOn || rideV === v) return;
      if (!rideV) { [camLeft, camTop] = camNow(); camVX = 0; camVY = 0; }
      rideV = v; rideLast = performance.now(); rideX = v.where()[0] + (v.camDX || 0); rideVX = 0;
      if (!rideRAF) rideRAF = requestAnimationFrame(rideFrame);
    }
    function rideStop() { rideV = null; if (rideRAF) cancelAnimationFrame(rideRAF); rideRAF = 0; }
    function rideFrame(now) {
      rideRAF = 0;
      const v = rideV;
      if (!v || !container.isConnected) { rideV = null; return; }
      const dt = clamp((now - rideLast) / 1000, 0.001, 0.05); rideLast = now;
      const on = v.cam && v.g.isConnected, [vx0, y] = v.where(now), x = vx0 + (v.camDX || 0);
      rideVX += ((x - rideX) / dt - rideVX) * Math.min(1, dt * 8); rideX = x;   // (its speed, smoothed)
      const W = vb[2], H = Math.min(vb[3], (wrapH || 300) / camU);
      const tx = !on ? camLeft : W >= 800 ? vb[0] : clamp(x + clamp(rideVX * 0.45, -W * 0.22, W * 0.22) - W / 2, 0, 800 - W);
      const ty = !on ? camTop : Math.min(clamp(y - H * 0.72, 90, 590 - H), moonCapAt(tx, W));
      [camLeft, camVX] = smoothDamp(camLeft, tx, camVX, 0.38, dt);
      [camTop, camVY] = smoothDamp(camTop, ty, camVY, 0.55, dt);
      slide(+(-(camLeft - vb[0]) * camU).toFixed(1), +(-(camTop - vb[1]) * camU).toFixed(1), 0);
      // (keeps riding along while it moves, and a moment longer until the camera has settled)
      const still = Math.abs(camVX) < 1.5 && Math.abs(camVY) < 1.5 && Math.abs(tx - camLeft) < 0.6 && Math.abs(ty - camTop) < 0.6;
      if (still && (!on || !v.moving)) { rideV = null; return; }
      rideRAF = requestAnimationFrame(rideFrame);
    }
    // the right end of what the camera can show (phones: the end of the island; wide screens: the edge of the screen)
    function viewRightEnd() {
      if (!follow || vb[2] < 800) return 800;
      const r = container.getBoundingClientRect();
      return 800 + Math.max(0, (r.width - 800 * camU) / 2) / camU;
    }
    function applyZoom() {
      const r = container.getBoundingClientRect();
      if (!r.height) return;
      follow = container.classList.contains('scene-wrap') || container.classList.contains('title-scene');
      const title = container.classList.contains('title-scene');
      /* The zoom never changes when the text card does. (It used to: each new card, taller or shorter, zoomed the
         whole city in or out, which was hard to follow on phones, and the browser had to draw the whole city again
         every time, so houses flashed and vanished for a moment.) So the zoom is worked out for everything from the
         top of the city down to the bottom of the game, which only changes with the screen itself. The card simply
         covers the lower part, and the camera glides to keep Bobo in the part above it. */
      const game = title ? null : container.parentElement;
      const gameBottom = game ? game.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(game).paddingBottom) || 0) : r.bottom;
      const under = gameBottom - r.bottom > 40;         // (the card is under the city: phones held upright, computers)
      const refH = under ? gameBottom - r.top : r.height;
      wrapH = r.height;
      // close up on phones; on wide screens (computers, tablets sideways) a little further out; on the title
      // screen further out still, under the logo. (With the card underneath, the city behind it counts too:
      // on a phone about 300 units show above a question, a bit more than before, so it's easier to follow.)
      VIEW_H = title ? 380 : under ? (r.width > refH ? 480 : 520) : r.width > r.height ? 350 : 290;
      const ov = overviewOn && follow && !title;
      const key = `${follow} ${ov} ${VIEW_H} ${Math.round(r.width)}x${Math.round(refH)} ${Math.round(r.left)}/${innerWidth}`;
      if (key === zoomKey) { camTo(camFocus, 500, camFocusY); return; }   // (only the card changed: no new zoom)
      zoomKey = key;
      // (the overview at the end: the island from end to end, as big as the width allows; the camera's box then
      // reaches all the way down behind the card)
      const W = ov ? 800 : Math.min(800, VIEW_H * r.width / refH);
      camU = Math.min(r.width / W, refH / VIEW_H);
      if (ov) VIEW_H = refH / camU;
      const seen = Math.min(VIEW_H, r.height / camU), top = ov ? ovTop(seen) : clamp(camFocusY - seen * 0.76, 90, 590 - seen);
      vb = follow ? [(800 - W) / 2, top, W, VIEW_H] : [0, 0, 800, 500];
      viewPad = follow ? (r.left + (r.width - W * camU) / 2) / camU : 0;
      container.classList.toggle('zoomed', follow);
      svgs.forEach((el) => {
        el.dataset.view = vb.map((v) => +v.toFixed(2)).join(' ');   // (what the camera shows at rest: app.js lines the sky up with it)
        if (!follow) { delete el.dataset.refh; el.setAttribute('viewBox', '0 0 800 500'); el.removeAttribute('style'); return; }
        el.dataset.refh = Math.round(refH);                          // (…in a box this tall, from the top of the city)
        // Zoomed in, the drawing is as big as the whole part of the city the camera can reach, so nothing
        // ever hangs outside its box (some browsers then drop it for a moment when the colours change)
        const u = camU, ox = (r.width - W * u) / 2, oy = (refH - VIEW_H * u) / 2;
        // (the drawing only needs to cover what the camera can ever show: the island's width, plus whatever the
        // window shows beside it, out to the window's edges wherever the camera is. The game's box is narrower than a
        // wide window (#app), so that's measured from the window's edges, not the box's. Smaller = much less work
        // for the graphics chip; it flashed on some Macs)
        const reachL = (r.left + ox) / u + 30, reachR = (innerWidth - r.right + ox) / u + 30;
        const bx = Math.max(CAM_BOX[0], -reachL), bw = Math.min(CAM_BOX[0] + CAM_BOX[2], 800 + reachR) - bx, [, by, , bh] = CAM_BOX;
        el.setAttribute('viewBox', [bx, by, bw, bh].join(' '));
        Object.assign(el.style, { position: 'absolute', left: (ox + (bx - vb[0]) * u).toFixed(1) + 'px', top: (oy + (by - vb[1]) * u).toFixed(1) + 'px',
          width: (bw * u).toFixed(1) + 'px', height: (bh * u).toFixed(1) + 'px' });
        camKey = '';
      });
      container.dispatchEvent(new Event('scenezoom', { bubbles: true }));
      const moonOn = q('moon').classList.contains('up');
      if (moonOn) moonCap = Infinity;
      camTo(camFocus, 0, camFocusY, true);   // (a new screen size: look at the same spot right away)
      if (moonOn) moonUp();   // (…and the moon fits the new sky)
    }
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(applyZoom).observe(container);
    // (a wider or narrower window can leave the game's box the same size, so the window is watched too)
    let winW = innerWidth;
    const onWinResize = () => {
      if (!container.isConnected) { removeEventListener('resize', onWinResize); return; }
      if (innerWidth !== winW) { winW = innerWidth; applyZoom(); }
    };
    addEventListener('resize', onWinResize);
    /* Little animations the camera can't see (bees, smoke, seaweed… on the other side of the island) are paused,
       so the phone only works on what's on screen; they start again as soon as the camera gets near.
       Things that travel across the whole city (trains, planes, birds, fish, the far cars) always keep going, and so does
       the electricity on the power line (its dots would bunch up if some of them stopped while the others went on). */
    const TRAVELS = /^(train|trainBack|plane|planeLeft|fly|flyLeft|swim|drift|driveR|toSchool|energy)$/;
    let cullTimer = 0;
    function cullAnims() {
      clearTimeout(cullTimer);
      if (!container.isConnected) return;
      cullTimer = setTimeout(cullAnims, 1500);
      if (!follow || !container.getAnimations) return;
      const vw = innerWidth, vh = innerHeight, mx = Math.max(80, vw * 0.35), my = Math.max(80, vh * 0.25), seen = new Set();
      container.getAnimations({ subtree: true }).forEach((a) => {
        const el = a.effect && a.effect.target;
        if (!a.animationName || !el || !el.classList || seen.has(el)) return;
        seen.add(el);
        if (TRAVELS.test(a.animationName)) { el.classList.remove('offcam'); return; }
        const r = el.getBoundingClientRect();
        const off = r.right < -mx || r.left > vw + mx || r.bottom < -my || r.top > vh + my;
        if (off !== el.classList.contains('offcam')) el.classList.toggle('offcam', off);
      });
    }
    setTimeout(cullAnims, 600);
    const CANCEL = { cancelled: true };
    const guard = (g) => { if (g !== gen) throw CANCEL; };

    const visible = (el) => el && !el.classList.contains('hide');
    // The train's lights are drawn above the night's tint, so the buildings and trees standing in front of the railway
    // cut them out (a mask made from those buildings' own shapes, all black, on white)
    {
      const top = container.querySelector('svg.scene-top'), defs = top.querySelector('defs');
      const mask = document.createElementNS(NS, 'mask');
      mask.id = u + 'railMask';
      mask.setAttribute('maskUnits', 'userSpaceOnUse');
      ['x', 'y', 'width', 'height'].forEach((a, n) => mask.setAttribute(a, CAM_BOX_ALL[n]));
      mask.innerHTML = `<rect x="${CAM_BOX_ALL[0]}" y="${CAM_BOX_ALL[1]}" width="${CAM_BOX_ALL[2]}" height="${CAM_BOX_ALL[3]}" fill="#fff"/>`;
      const fronts = ['.station', '.school', '.thrift', '.mall', '.plant', '.powerline'].map((sel) => svg.querySelector(sel))
        .concat([...svg.querySelectorAll('.tree')].filter((t) => /translate\(-?[\d.]+ 3[34]\d\)/.test(t.parentNode.getAttribute('transform') || '')).map((t) => t.parentNode));
      fronts.filter(Boolean).forEach((el) => {
        const c = el.cloneNode(true);
        c.removeAttribute('data-k'); c.querySelectorAll('[data-k]').forEach((n) => n.removeAttribute('data-k'));
        c.classList.add('occluder');
        mask.appendChild(c);
      });
      defs.appendChild(mask);
    }
    // the buildings: one picture each (see BAKED; the mask above keeps their drawn shapes)
    if (!window.__vectorCity) svg.querySelectorAll('[data-bake]').forEach(useBaked);
    // (the lit windows are drawn on top of everything, so Bobo's black copy in winMask cuts his shape out of their
    // light: he's in front of a window he walks past, as he should be, and the window stays lit)
    {
      const twin = wrap.cloneNode(true);
      twin.removeAttribute('data-k'); twin.querySelectorAll('[data-k]').forEach((n) => n.removeAttribute('data-k'));
      q('occPeople').appendChild(twin);
      const tw = twin.querySelector('.walker');
      const copy = () => {
        tw.setAttribute('style', walker.getAttribute('style') || ''); tw.setAttribute('class', walker.getAttribute('class') || '');
        twin.style.display = walkPos[1] >= BACK_Y ? '' : 'none';   // (behind the houses he doesn't cover their windows)
      };
      new MutationObserver(copy).observe(walker, { attributes: true, attributeFilter: ['style', 'class'] });
      copy();
    }
    // Street lamps: a lamp's glow goes out while somebody stands right in front of it (no glow behind a face).
    // Cars don't matter: the light simply shines on them. (The house windows don't need this: see winMask.)
    const litWins = [...container.querySelectorAll('.glows circle[data-glow="lamps"]')].map((el) => ({ el, shape: el, shrink: 0.3, off: false }));
    setInterval(() => {
      if (!container.isConnected || !(time === 'night' || time === 'evening' || time === 'eclipse')) return;
      const people = [];
      if (!walker.classList.contains('inside')) people.push(q('boboBox').getBoundingClientRect());
      buddies.forEach((b) => { if (b.g.isConnected && b.g.style.opacity !== '0') people.push(b.g.getBoundingClientRect()); });
      litWins.forEach((w) => {
        const k = w.shape.getBoundingClientRect(), dx = (k.width * w.shrink) / 2, dy = (k.height * w.shrink) / 2;
        const x1 = k.left + dx, x2 = k.right - dx, y1 = k.top + dy, y2 = k.bottom - dy;
        const off = people.some((b) => b.right > x1 && b.left < x2 && b.bottom > y1 && b.top < y2);
        if (off !== w.off) { w.off = off; w.el.classList.toggle('blocked', off); }
      });
    }, 100);
    function updateGlows() {
      const dark = time === 'night' || time === 'evening' || time === 'eclipse';
      container.querySelectorAll('[data-glow]').forEach((g) => {
        const k = g.dataset.glow;
        // (Bobo's house: lit at night, unless Bobo switched the lights off)
        const lit = k === 'lamps' || (k === 'boboWin' ? !q('boboHouse').classList.contains('lights-off') : visible(q(k)));
        g.classList.toggle('on', dark && lit);
        if (k !== 'lamps' && k !== 'boboWin' && k !== 'train2') g.classList.toggle('paused-copy', !lit);
      });
    }

    // back row = behind the houses; pavement = behind the cars on the road; bike lane = in front
    const layerFor = (y) => q(y < BACK_Y ? 'backLayer' : y < ROAD_Y ? 'midLayer' : 'frontLayer');
    /* Bobo walks to (x, y); resolves when there. */
    // cont: more steps follow right after this one (so Bobo keeps walking: no stopping, no restarting the steps)
    function walkTo(x, y, msWanted = 0, ease = 'ease-in-out', cont = false) {
      const [cx, cy] = walkPos;
      const dist = Math.hypot(x - cx, y - cy);
      const ms = msWanted || Math.max(300, dist * PACE * 1.15 / s.speed);   // (the same pace near and far)
      walker.style.transitionTimingFunction = ease;
      // switch layers at the start of a step (always in the side street, where nothing overlaps)
      const layer = layerFor(y);
      if (wrap.parentNode !== layer) {
        // moving to another layer would skip the slide (= a teleport), so settle where Bobo is first
        layer.appendChild(wrap);
        walker.style.transitionDuration = '0ms';
        void walker.getBoundingClientRect();
      }
      walkPos = [x, y];
      walker.style.transitionDuration = ms + 'ms';
      walker.style.transform = `translate(${x - 400}px, ${y - 400}px) scale(${depthK(y).toFixed(3)})`;
      walkEnd = performance.now() + ms;
      camTo(x, ms, y, false, ease);   // (the camera moves the same way: no stop-and-go at the corners)
      placeBubble(ms);
      const moving = dist > 4 || cont;
      monkey.classList.toggle('walking', moving);
      monkey.classList.toggle('running', moving && s.speed > 1.2);
      walker.classList.toggle('pedaling', moving);
      if (Math.abs(x - cx) > 2) rideDir.setAttribute('transform', `scale(${x < cx ? -RIDE_SC : RIDE_SC} ${RIDE_SC})`);
      const towardsUs = y - cy > Math.abs(x - cx);
      rideDir.querySelector('.rv-front').style.display = towardsUs ? '' : 'none';
      rideDir.querySelector('.rv-back').style.display = towardsUs ? 'none' : '';
      clearTimeout(walkTimer);
      return new Promise((done) => { walkTimer = setTimeout(() => { if (!cont) { monkey.classList.remove('walking', 'running'); walker.classList.remove('pedaling'); } done(); }, ms); });
    }
    /* A walk along a path is one smooth movement: it speeds up at the start, keeps the same pace round the corners
       (no stopping at each one) and slows down at the end. The start and end curves meet the walking pace exactly
       (the first one ends, the last one starts, at 1.5 times their average speed, and they take 1.5 times as long). */
    const PACE = 5.5;   // ms per city unit, walking
    const EASE_IN = 'cubic-bezier(.4, 0, .6, .4)', EASE_OUT = 'cubic-bezier(.4, .6, .6, 1)';
    function legPlan(from, path, pace) {
      const legs = [];
      let prev = from;
      path.forEach((p) => { const d = Math.hypot(p[0] - prev[0], p[1] - prev[1]); if (d > 0.5) legs.push({ p, d }); prev = p; });
      const n = legs.length;
      legs.forEach((l, k) => {
        if (n === 1) { l.ease = 'ease-in-out'; l.ms = Math.max(300, l.d * pace * 1.15); return; }
        const end = k === 0 || k === n - 1;
        l.ease = k === 0 ? EASE_IN : k === n - 1 ? EASE_OUT : 'linear';
        l.ms = Math.max(end ? 150 : 50, l.d * pace * (end ? 1.5 : 1));
      });
      return legs;
    }
    // the zebra crossings on a path (the steps that go across the road)
    function crossingsOn(from, path) {
      const out = [];
      let prev = from;
      path.forEach((p) => { if ([CROSS_B, CROSS_F, PIER_B, PIER_F].includes(p) && Math.abs(prev[1] - p[1]) > 20) out.push(p); prev = p; });
      return out;
    }
    // Plan a route: between the back and front rows Bobo always goes through the side street
    function route(from, to) {
      const beach = (p) => p[1] > 488;
      // (to and from the beach over whichever zebra crossing is on the way: the one by the house or the one by the pier)
      const [cf, cb] = Math.abs(from[0] - PIER_F[0]) + Math.abs(to[0] - PIER_F[0]) < Math.abs(from[0] - CROSS_F[0]) + Math.abs(to[0] - CROSS_F[0]) ? [PIER_F, PIER_B] : [CROSS_F, CROSS_B];
      if (beach(from) && !beach(to)) return [cb, cf, ...route(cf, to)];
      if (!beach(from) && beach(to)) return [...route(from, cf), cb, to];
      const back = (p) => p[1] < BACK_Y;
      if (back(from) === back(to)) return [to];
      return back(from) ? [[P.gapB[0], P.gapB[1]], [P.gapF[0], P.gapF[1]], to] : [[P.gapF[0], P.gapF[1]], [P.gapB[0], P.gapB[1]], to];
    }
    function place([x, y]) {
      placeQuiet([x, y]);
      camTo(x, 0, y);
    }
    function placeQuiet([x, y]) {
      walkPos = [x, y];
      const layer = layerFor(y);
      if (wrap.parentNode !== layer) layer.appendChild(wrap);
      walker.style.transitionDuration = '0ms';
      walker.style.transform = `translate(${x - 400}px, ${y - 400}px) scale(${depthK(y).toFixed(3)})`;
      void walker.getBoundingClientRect();
      walker.style.transitionDuration = '';
    }

    const WEAR = { pack: ['mPack', 'mStraps'], bike: ['mRide'], hat: ['mHat'], sweater: ['mSweater'], cool: ['mJacketCool'], plain: ['mJacketPlain'],
      mud: ['mMud', 'mMudFace'], bottle: ['mBottle'], plastic: ['mPlastic'], glass: ['mGlass'], bag: ['mBag'], carry: ['mCarry'] };

    const s = {
      q,
      pos: () => walkPos,
      speed: 1,
      traffic: 0,
      energyBad: 0,
      renew: 0,
      seaHurt: false,
      away: null,
      buddies,
      show(k) { const el = q(k); if (el) el.classList.remove('hide'); updateGlows(); },
      // there right away, without growing or fading in (when someone puts it down where it was in their hands)
      putDown(k) {
        const el = q(k); if (!el) return;
        el.style.transition = 'none'; el.classList.remove('hide'); void el.getBoundingClientRect(); el.style.transition = '';
        updateGlows();
      },
      hide(k) { const el = q(k); if (el) el.classList.add('hide'); updateGlows(); },
      flash(k, ms) { s.show(k); setTimeout(() => s.hide(k), ms); },
      wear(what, on = true) {
        WEAR[what].forEach((k) => q(k).classList.toggle('hide', !on));
        if (what === 'bike') walker.classList.toggle('riding', on);   // the side view on the bike replaces the front view
      },
      // Bobo goes in / comes out of a house, shop, car or train: the same gentle fade as everybody else
      inside(on, instant = false) {
        if (instant) { walker.style.transition = 'none'; walker.classList.toggle('inside', on); void walker.getBoundingClientRect(); walker.style.transition = ''; }
        else walker.classList.toggle('inside', on);
        if (on) q('bubble').classList.add('hide');
      },
      place,
      // The camera looks at something for a moment, gliding over calmly (never a jump), and says how long that
      // takes (ms). hold: Bobo's words don't bring it back before then. When Bobo fits on the screen too, it shows
      // both (on a phone Bobo stays in the picture whenever he can).
      look(x, hold = 0, y = camFocusY) {   // (y: how high or low it looks, like Bobo's feet; e.g. lower for the sea)
        lookHold = performance.now() + hold;
        const W = vb[2];
        if (!follow || W >= 800) return 0;
        if (!walker.classList.contains('inside') && Math.abs(x - walkPos[0]) < W * 0.6) x = (x + walkPos[0]) / 2;
        const far = Math.max(Math.abs(clamp(x - W / 2, 0, 800 - W) - camLeft), Math.abs(y - camFocusY));
        if (far < 3) return 0;
        const ms = clamp(far * 5, 1000, 2400);
        camTo(x, ms, y, true);
        return ms;
      },
      // …and back to Bobo (only if he isn't in the picture already); says how long that takes
      lookBack() {
        lookHold = 0;
        const W = vb[2];
        if (!follow || W >= 800 || walker.classList.contains('inside')) return 0;
        if (walkPos[0] > camLeft + W * 0.15 && walkPos[0] < camLeft + W * 0.85) return 0;
        const ms = clamp(Math.abs(clamp(walkPos[0] - W / 2, 0, 800 - W) - camLeft) * 4.5, 900, 2000);
        camTo(walkPos[0], ms, walkPos[1], true);
        return ms;
      },
      time: () => time,
      // wait, but stop if a new situation started meanwhile
      async w(ms) { const g = gen; await sleep(ms); guard(g); },
      async go(to) {
        const g = gen, path = route(walkPos, to), id = 'walk' + ++crossIds;
        try {
          // a zebra crossing on the way: wait for a gap before setting off (then the cars stop for Bobo),
          // so the walk itself never stops halfway
          const cross = crossingsOn(walkPos, path);
          if (cross.length) { await claimRoad(id, [].concat(...cross.map((p) => CROSS_STRETCH(p[0]))), s.w); guard(g); }
          const legs = legPlan(walkPos, path, PACE / s.speed);
          for (let k = 0; k < legs.length; k++) {
            await walkTo(legs[k].p[0], legs[k].p[1], legs[k].ms, legs[k].ease, k < legs.length - 1); guard(g);
            if (cross.includes(legs[k].p)) freeRoad(id);   // (across: the cars can go again)
          }
        } finally { freeRoad(id); }
      },
      // Bobo plays at the playground: up the slide's ladder, along the top, and whee, down the slide, then he
      // hops off onto the pavement (he doesn't stay standing on the grass in front of the slide)
      async slide() {
        const g = gen;
        await s.go(P.slide);
        await walkTo(673, 414, 900, 'ease-in-out'); guard(g);
        await walkTo(665, 412, 350, 'ease-out'); guard(g);
        await walkTo(643, 442, 550, 'cubic-bezier(.5, 0, .8, .6)'); guard(g);
        await walkTo(648, 455, 380, 'ease-out'); guard(g);
        s.jump(); await s.w(700);
      },
      // one smooth ride along the street: speeds up, cruises, slows down (and the camera glides along)
      async ride(to, speed = 0.13) {
        const g = gen;
        await walkTo(to[0], to[1], Math.max(600, Math.hypot(to[0] - walkPos[0], to[1] - walkPos[1]) / speed), 'cubic-bezier(.45, 0, .35, 1)');
        guard(g);
      },
      houseLights(on) { s.q('boboHouse').classList.toggle('lit', on); s.q('boboHouse').classList.toggle('lights-off', !on); s[on ? 'show' : 'hide']('houseLit'); s[on ? 'show' : 'hide']('tv'); },
      energy(speed) {
        const es = [q('energy'), q('energyGlow')];   // (the dots and their glow move together)
        // (faster or slower by speeding up their own motion, so they carry on from where they are, evenly spaced:
        // a different animation length made them jump and bunch up)
        const rate = (r) => es.forEach((e) => e.querySelectorAll('circle').forEach((c) => (c.getAnimations ? c.getAnimations() : []).forEach((a) => { a.playbackRate = r; })));
        es.forEach((e) => { e.classList.remove('fast', 'slow'); e.classList.add(speed); });
        rate(speed === 'fast' ? 2 : speed === 'slow' ? 3 / 7 : 1);
        clearTimeout(s.energyTimer);
        s.energyTimer = setTimeout(() => { es.forEach((e) => e.classList.remove('fast', 'slow')); rate(1); }, 3500);
      },
      burst() { s.flash('plantBurst', 2600); },
      // The family car backs out of the driveway (seen from behind) and drives off along the street (dad drives)
      async carOut(back, heads = headBack(-5, '#6b4423'), toX = 232) {
        await s.roadClear([['A', Math.min(toX, 434) - 100, 475]]);   // (dad looks both ways and goes when it's clear by the driveway)
        s.hide('parkedCar');
        const r = s.vehicle('roadFx', `<g transform="scale(.94)">${carRear('#e63946', heads)}</g>`, 434, 442, 1);
        r.carry(true);
        await r.move(434, 466, 1000, 'ease-in-out');
        r.remove();
        const v = s.vehicle('roadFx', familyCar('#e63946', back), 434, LANE_A, -1);
        v.carry(true);
        return v;
      },
      // …and comes back along the street (from the right) and drives up into the driveway
      async carPark(v, heads = headBack(-5, '#6b4423')) {
        const lane = v.y;
        await v.drive(434);
        if (lane === LANE_B) await s.roadClear([['A', 400, 470]]);   // (across lane A into the driveway)
        v.remove();
        const r = s.vehicle('roadFx', `<g transform="scale(.94)">${carRear('#e63946', heads)}</g>`, 434, lane, 1);
        r.carry(true);
        await r.move(434, 442, 1000, 'ease-in-out');
        s.show('parkedCar'); r.remove();
        s.roadFree();   // (parked: the other cars can go again)
      },
      // dad comes out of the house to drive, or goes back in after parking
      async dadOut() { const d = s.family(P.door, ['dad'])[0]; d.appear(); await d.walk(412, 452); await d.enter(); },
      dadIn() { const d = s.family([412, 452], ['dad'])[0]; d.appear(); (async () => { await d.go(P.door); await d.enter(); })().catch(() => {}); },
      // after the party: the friends walk home to their own houses, Bobo's family goes inside
      partyOver() {
        const homes = { golden: P.friend, red: P.friend2 };
        s.buddies.slice().forEach((m, k) => (async () => { await s.w(300 * k); await m.go(homes[m.kind] || P.door); await m.enter(); })().catch(() => {}));
      },
      // a reward appears: it pops in, a glowing ring pulses around it and stars burst out (so it's easy to notice)
      // (the camera first glides over to where it'll be, calmly, so you see it happen; it stays in the picture
      // for a good moment, and then the camera glides back to Bobo)
      reveal(keys, x, y) {
        revealing = (async () => {
          const there = s.look(x, 9000);   // (nothing Bobo says brings the camera back while the reward is shown)
          if (there) await s.w(there + 200);
          [].concat(keys).forEach((k) => { const el = q(k); s.show(k); if (el) restartAnim(el, 'reveal'); });
          sfx('payoff');
          const g = document.createElementNS(NS, 'g');
          g.setAttribute('transform', `translate(${x} ${y})`);
          g.innerHTML = '<circle class="ring" r="22"/><circle class="ring" r="22" style="animation-delay:.35s"/><circle class="ring" r="22" style="animation-delay:.7s"/>';
          q('fxTop').appendChild(g);
          setTimeout(() => g.remove(), 2400);
          [[0, 0], [-26, -10], [26, -12], [-12, 18], [14, 16]].forEach(([dx, dy], k) => setTimeout(() => s.sparkle(x + dx, y + dy), k * 160));
          await s.w(1600);
          // (the camera stays there, the card appears, and the player looks at it as long as they like;
          // it glides back to Bobo when the next thing starts, see event)
        })();
        revealing.catch(() => {});
        return revealing;
      },
      /* ── getting around ──
         The first choice of the game (bike or car to school) decides how Bobo gets around town.
         Bike: Bobo (and whoever comes along) rides, and leaves the bikes at a bike rack.
         Car: dad drives from the driveway, parks in a parking bay and walks along. */
      mode: 'walk',
      remote: null,   // where the family car or the bikes are while Bobo is across town
      // a grown-up or the sister riding a bike (side view; from behind going away; from the front coming towards us)
      cyclist(kind, at) {
        const look = { dad: '#2f80ed', mom: '#d94f8a', sister: '#ffd23f' }, [fur] = FRIENDS[kind];
        const size = kind === 'sister' ? RIDE_SC * 0.76 : RIDE_SC;
        const g = document.createElementNS(NS, 'g');
        g.classList.add('cv');
        g.innerHTML = `<g class="cv-side">${sideRider(fur, look[kind])}</g><g class="cv-back" style="display:none">${backRider(fur)}</g><g class="cv-front" style="display:none">${frontRider(fur, look[kind])}</g>`;
        const c = { g, x: at[0], y: at[1], dir: 1 };
        const set = (ms, ease) => {
          // (on our side of the road: behind the cars driving past, like the people on the pavement)
          const layer = c.y < BACK_Y ? q('backFx') : c.y < ROAD_Y ? q('buddies') : q('roadFx');
          if (g.parentNode !== layer) { layer.appendChild(g); g.style.transition = 'none'; void g.getBoundingClientRect(); }
          g.style.transition = ms ? `transform ${ms}ms ${ease}, opacity .4s` : 'none';
          g.style.transform = `translate(${c.x}px, ${c.y}px) scale(${(depthK(c.y) * size * c.dir).toFixed(3)}, ${(depthK(c.y) * size).toFixed(3)})`;
        };
        set(0);
        c.move = (x, y, ms, ease = 'linear') => {
          const dx = x - c.x, dy = y - c.y;
          const view = Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? 'front' : 'back') : 'side';
          if (Math.abs(dx) > 2) c.dir = dx < 0 ? -1 : 1;
          ['side', 'back', 'front'].forEach((v) => { g.querySelector('.cv-' + v).style.display = v === view ? '' : 'none'; });
          c.x = x; c.y = y; set(ms, ease);
          g.classList.add('walker', 'pedaling');
          const p = s.w(ms); p.catch(() => {}); return p;
        };
        c.remove = () => g.remove();
        return c;
      },
      // Bobo rides along a path; the others follow in a line just behind
      async ridePath(points, others = [], speed = 0.13) {
        // (one smooth ride, like walking: speeds up, the same pace round the corners, slows down; see legPlan)
        const plan = legPlan(walkPos.slice(), points, 1 / speed);
        if (!plan.length) return;
        const legs = plan.map((l) => [l.p, l.ms, l.ease]);
        const last = legs.length - 1, from = legs.length > 1 ? legs[last - 1][0] : walkPos;
        const along = [Math.sign(legs[last][0][0] - from[0]), Math.sign(legs[last][0][1] - from[1])];
        // (the others ride the same way at the same pace, each from where they are: someone who gets on their bike
        // further back takes longer to get to the first corner, never zooms there in Bobo's time)
        const follow = others.map((r, k) => (async () => {
          await sleep(420 * (k + 1));
          const back = 20 * (k + 1), pts = plan.map((l, n) => (n === last ? [l.p[0] - along[0] * back, l.p[1] - along[1] * back] : l.p));
          for (const l of legPlan([r.x, r.y], pts, 1 / speed)) await r.move(l.p[0], l.p[1], l.ms, l.ease);
        })().catch(() => {}));
        for (let n = 0; n < legs.length; n++) {
          const g = gen;
          await walkTo(legs[n][0][0], legs[n][0][1], legs[n][1], legs[n][2], n < last);
          guard(g);
        }
        await Promise.all(follow);
      },
      // grown-ups walking with Bobo (parental supervision) follow a step behind
      async withMe(to, people) {
        await Promise.all([s.go(to), ...people.map(async (m, k) => { await s.w(200 * (k + 1)); await m.go([to[0] + 18 * (k + 1), to[1] + 1]); })]);
      },
      // turn walking people into riders where they stand (and back)
      toBikes(people) { return people.map((m) => { const c = s.cyclist(m.kind, m.pos); m.remove(); return c; }); },
      toWalkers(riders, kinds) { return riders.map((r, k) => { const m = s.buddy(kinds[k], { dad: '#2f80ed', mom: '#ff6fa8', sister: '#ffd23f' }[kinds[k]], [r.x, r.y], null, kinds[k] === 'dad' ? 'tie' : 'bow', { dad: 1.1, mom: 1.04, sister: 0.76 }[kinds[k]]); m.kind = kinds[k]; r.remove(); return m; }); },
      // go somewhere: walk on the same side of town; across town by bike or by car (see s.mode)
      async travel(to, kinds = [], existing = null) {
        const there = to[1] < BACK_Y, here = walkPos[1] < BACK_Y;
        const people = s.remote ? s.remote.people : [];
        if (there === here || s.mode === 'walk') { await s.withMe(to, people); return; }
        if (there) await (s.mode === 'bike' ? s.bikeThere(to, kinds, existing) : s.driveThere(to, kinds, existing));
        else await (s.mode === 'bike' ? s.bikeHome(to) : s.driveHome(to));
      },
      rackFor(to) { return to[1] < 345 ? ['station', [318, 358]] : to[0] < 300 ? ['school', [198, 368]] : ['mall', [606, 370]]; },
      // where the family car parks: the station's car park (up the little street), or a bay on the street by the school / shops
      bayFor(to) {
        if (to[1] < 345) return { x: 274, y: 346, station: true };   // (up the little street to the station's car park)
        if (to[0] < 300) return { x: 126, y: 391, lot: true };        // (the school's car park, across the street)
        return { x: to[0] < 520 ? 511 : 565, y: 392, lot: true };     // (the shops' car park, across from the shop)
      },
      // where people stand when they get out of (or wait for) the parked car
      outOf(bay, k) {
        if (bay.lot) return k < 0 ? [bay.x + 28, bay.y - 11] : [bay.x - 28 - 12 * k, bay.y - 11];
        return bay.station ? (k < 0 ? [bay.x + 30, bay.y - 3] : [bay.x - 32 - 14 * k, bay.y - 3]) : (k < 0 ? [bay.x + 10, 367] : [bay.x - 10 + 14 * k, 367]);
      },
      // the street the car drives along to get to that bay (the shops' car park is just off the school street)
      streetY(bay) { return bay.station ? bay.y : 378; },
      // up the little street: to the school street, or all the way up to the station's car park
      upTo(bay) { return bay.station ? bay.y : 384; },
      async bikeThere(to, kinds, existing) {
        const [rk, rp] = s.rackFor(to);
        // everyone takes their bike from the rack at home and rides off together
        let people = existing || s.family(P.door, kinds);
        people.forEach((m, k) => { m.kind = kinds[k]; if (!existing) m.appear(); });
        await Promise.all([s.go([316, 452]), ...people.map((m, k) => m.walk(334 + 16 * k, 452))]);
        s.hide('bikes_home'); s.wear('bike');
        const riders = s.toBikes(people);
        await s.ridePath(rp[1] > 360 ? [[316, 455], [232, 455], [232, 374], [rp[0], 374], rp] : [[316, 455], [232, 455], [232, rp[1]], rp], riders);
        // park the bikes in the rack one by one: Bobo first, then the others as they get off
        s.wear('bike', false); s.show('bikes_' + rk);
        people = [];
        for (let n = 0; n < riders.length; n++) {
          await s.w(500);
          const [m] = s.toWalkers([riders[n]], [kinds[n]]);
          m.keep = true; people.push(m);
          s.show(`bikes${n + 2}_${rk}`);
        }
        s.remote = { bikes: rk, people };
        await s.withMe(to, people);
      },
      async bikeHome(to) {
        const r = s.remote || { bikes: s.rackFor(walkPos)[0], people: [] };
        const [rk, rp] = s.rackFor(walkPos[1] < 345 ? [0, 330] : walkPos[0] < 300 ? [100, 365] : [600, 365]);
        await Promise.all([s.go(rp), ...r.people.map((m, k) => m.go([rp[0] + 14 * (k + 1), rp[1]]))]);
        // everybody takes their bike out of the rack, one after another (Bobo last)
        const kinds = r.people.map((m) => m.kind), riders = [];
        for (let n = r.people.length - 1; n >= 0; n--) {
          s.hide(`bikes${n + 2}_${rk}`);
          riders[n] = s.toBikes([r.people[n]])[0];
          await s.w(450);
        }
        s.hide('bikes_' + rk); s.wear('bike');
        s.remote = null;
        await s.ridePath(rp[1] > 360 ? [[rp[0], 374], [232, 374], [232, 455], [316, 455]] : [[232, rp[1]], [232, 455], [316, 455]], riders);
        s.wear('bike', false); s.show('bikes_home');
        const people = s.toWalkers(riders, kinds);
        await Promise.all([s.go(to), ...people.map(async (m, k) => { await s.w(200 * k); await m.go(P.door); await m.enter(); })]);
      },
      // by car: dad drives; whoever comes along rides in the back
      async driveThere(to, kinds, existing) {
        const bay = s.bayFor(to), riders = kinds.filter((k) => k !== 'dad');
        await s.go([444, 456]);
        const fam = existing || s.family(P.door, ['dad', ...riders]);
        if (!existing) fam.forEach((m) => m.appear());
        await Promise.all(fam.map(async (m, k) => { await s.w(180 * k); await m.walk(408 + 14 * k, 452); await m.enter(); }));
        s.inside(true);
        hooks.carTrip();   // (Bobo got into the car again)
        const back = [monkeyHead(-3, -23, '#8b5a2b')].concat(riders.map((k, n) => `<g transform="translate(${-9 + n * 9} -22.5) scale(.55)">${monkeyHead(0, 0, FRIENDS[k][0])}</g>`)).join('');
        const v = await s.carOut(back);
        v.cam = true;
        await v.drive(232);
        v.remove();
        const up = s.vehicle('roadFx', `<g transform="scale(.94)">${carRear('#e63946', headBack(-5, '#6b4423') + headBack(5, '#8b5a2b', .85))}</g>`, 232, LANE_A, 1);
        up.carry(true); up.cam = true;
        await up.move(232, LANE_A - 14, 400, 'ease-in');
        s.roadFree();                                 // (off the main road: the other cars can go again)
        await up.move(232, s.upTo(bay), bay.station ? 2000 : 1200, 'ease-out');
        up.remove();
        const side = s.vehicle('backFx', car('#e63946', '#6b4423', back), 232, s.streetY(bay), bay.x < 232 ? -1 : 1);
        side.carry(true); side.cam = true;
        await side.move(bay.x, s.streetY(bay), Math.max(500, Math.abs(bay.x - 232) * 6), bay.lot ? 'ease-in-out' : 'ease-out');
        if (bay.lot) await side.move(bay.x, bay.y, 600, 'ease-out');   // (pull into the car park)
        // parked: everybody gets out, so the car is empty (nobody waits inside)
        side.g.querySelector('.veh').innerHTML = car('#e63946', '#6b4423', '', false);
        side.cam = false; side.carry(false); side.keep = true;
        s.place(s.outOf(bay, -1)); s.inside(false);
        const people = s.family(['dad', ...riders].map((_, k) => s.outOf(bay, k)), ['dad', ...riders]);
        people.forEach((m, k) => { m.kind = ['dad', ...riders][k]; m.keep = true; m.appear(); });
        s.remote = { car: side, bay, people };
        await s.withMe(to, people);
      },
      async driveHome(to) {
        let r = s.remote;
        if (!r || !r.car) {
          // dad comes to pick Bobo up. On a phone the camera stays with Bobo (it can't show both him and the house),
          // so dad comes round the corner from the main road; on a big screen we watch him drive over from home
          const bay = s.bayFor(walkPos);
          if (follow && vb[2] < 800) {
            s.hide('parkedCar');   // (dad took the car)
            await s.roadClear([['A', 170, 300]]);
          } else {
            const fam = s.family(P.door, ['dad']); fam[0].appear();
            await fam[0].walk(408, 452); await fam[0].enter();
            const v = await s.carOut('');
            v.cam = true;
            await v.drive(232); v.remove();
          }
          const up = s.vehicle('roadFx', `<g transform="scale(.94)">${carRear('#e63946', headBack(-5, '#6b4423'))}</g>`, 232, LANE_A, 1);
          up.carry(true); up.cam = true;
          await up.move(232, LANE_A - 14, 400, 'ease-in');
          s.roadFree();
          await up.move(232, s.upTo(bay), bay.station ? 2000 : 1200, 'ease-out'); up.remove();
          const side = s.vehicle('backFx', car('#e63946', '#6b4423', ''), 232, s.streetY(bay), bay.x < 232 ? -1 : 1);
          side.cam = true;
          await side.move(bay.x, s.streetY(bay), Math.max(500, Math.abs(bay.x - 232) * 6), bay.lot ? 'ease-in-out' : 'ease-out');
          if (bay.lot) await side.move(bay.x, bay.y, 600, 'ease-out');
          side.cam = false;
          r = { car: side, bay, people: [] };
        }
        // everybody walks to the car and gets in
        await Promise.all([s.go(s.outOf(r.bay, -1)), ...r.people.map((m, k) => m.go(s.outOf(r.bay, k)))]);
        await Promise.all(r.people.map((m) => m.enter()));
        s.inside(true);
        hooks.carTrip();
        const kinds = r.people.map((m) => m.kind).filter((k) => k !== 'dad');
        const back = [monkeyHead(-3, -23, '#8b5a2b')].concat(kinds.map((k, n) => `<g transform="translate(${-9 + n * 9} -22.5) scale(.55)">${monkeyHead(0, 0, FRIENDS[k][0])}</g>`)).join('');
        r.car.remove();
        s.remote = null;
        // back along the street, down the little street (coming towards us), along the main road and up the driveway
        const side = s.vehicle('backFx', car('#e63946', '#6b4423', back), r.bay.x, r.bay.y, r.bay.x < 232 ? 1 : -1);
        side.carry(true); side.cam = true;
        if (r.bay.lot) await side.move(r.bay.x, s.streetY(r.bay), 600, 'ease-in-out');   // (out of the car park)
        await side.move(232, s.streetY(r.bay), Math.max(500, Math.abs(r.bay.x - 232) * 6), 'ease-in-out'); side.remove();
        const down = s.vehicle('roadFx', `<g transform="scale(.94)">${carFront('#e63946', '#6b4423')}</g>`, 232, s.upTo(r.bay), 1);
        down.cam = true;
        await down.move(232, LANE_A - 14, r.bay.station ? 2000 : 1200, 'ease-out');   // (down to the main road… and stop)
        await s.roadClear(HOME_ROUTE);                                                   // (wait for a gap, then the cars wait for us)
        await down.move(232, LANE_B - 2, 500, 'ease-in-out'); down.remove();
        s.roadFree('A');   // (across lane A: those cars can go again)
        const home = s.vehicle('roadFx', familyCar('#e63946', back), 232, LANE_B, 1);
        home.carry(true); home.cam = true;
        await s.carPark(home, headBack(-5, '#6b4423') + headBack(5, '#8b5a2b', .85));
        // everybody gets out; the grown-ups (and the sister) go inside
        place([444, 456]); s.inside(false);
        const people = s.family([[410, 452]].concat(kinds.map((_, n) => [424 + n * 16, 454])), ['dad', ...kinds]);
        people.forEach((m) => m.appear());
        await Promise.all([s.go(to), ...people.map(async (m, k) => { await s.w(220 * k); await m.go(P.door); await m.enter(); })]);
      },
      setMode(m) { s.mode = m; },
      // Bobo comes back from Grandma's (by train or by car) before the next situation
      async arrive() {
        const how = s.away;
        s.away = null;
        if (how === 'train') {
          // Bobo's on the train: the camera waits where it comes in (the right end of the island) and rides along
          placeQuiet(P.station); s.inside(true, true); s.hide('trains');
          camTo(800, 800, 316); await s.w(800);
          const tr = s.vehicle('trainFx', TRAIN, Math.min(1600, viewRightEnd() + 300), 316, -1, 0.95);
          tr.cam = true; tr.camDX = 93;   // (centred on the carriages, where Bobo is)
          sfx('choo');
          await tr.move(139, 316, 3200, 'ease-out');
          tr.cam = false;
          // everybody gets off…
          s.inside(false);
          const fam = s.family([[206, 326], [222, 326], [258, 326]]);
          fam.forEach((m, k) => { m.kind = ['dad', 'mom', 'sister'][k]; m.keep = true; m.appear(); });
          await s.w(600);
          const leave = tr.move(-700, 316, 3200, 'ease-in');
          // …and they all go home together (the same way they came: by bike or by car)
          if (s.remote) s.remote.people = fam; else s.remote = { people: fam };
          if (s.mode === 'walk' || (!s.remote.car && !s.remote.bikes)) {
            s.remote = null;
            await Promise.all([s.go(P.home), ...fam.map(async (m, k) => { await s.w(220 * k); await m.go(P.door); await m.enter(); })]);
          } else await s.travel(P.home);
          await leave; tr.remove(); s.show('trains');
        } else if (how === 'car') {
          // Bobo's in the car: the camera waits at the right end of the road, and the car comes in from just out of
          // sight (not from far away) and the camera follows it home
          s.hide('parkedCar'); placeQuiet(P.home); s.inside(true, true);
          camTo(800, 800, LANE_A); await s.w(800);
          const x0 = Math.min(1400, viewRightEnd() + 50);
          await s.roadClear([['A', x0 - 120, x0 + 60]]);   // (room to come in)
          const c = s.vehicle('roadFx', familyCar('#e63946'), x0, LANE_A, -1);
          c.carry(true); c.vel = -140; c.cam = true;   // (already driving when it comes into view)
          await s.carPark(c, headBack(-6, '#6b4423') + headBack(0, '#a0703f', .9) + headBack(6, '#8b5a2b', .85));
          // the whole family gets out of the parked car and goes inside; Bobo stays out
          place([444, 456]); s.inside(false);
          const fam = s.family([[410, 452], [424, 454], [458, 454]]);
          fam.forEach((m) => m.appear());
          await s.w(500);
          await Promise.all([s.go(P.home), ...fam.map(async (m, k) => { await s.w(220 * k); await m.go(P.door); await m.enter(); })]);
        }
      },
      updatePlant() {
        // how much smoke the power plant makes: more energy used = more smoke; sun + wind power = less
        const lvl = clamp(1 + s.energyBad - s.renew, 0, 4);
        [1, 2, 3, 4].forEach((n) => q('ps' + n).classList.toggle('hide', n !== lvl));
        container.querySelector('.bd-haze').style.opacity = hazeFor();
      },
      vehicle(layer, inner, x, y, dir = 1, fixedScale = null) {
        const g = document.createElementNS(NS, 'g');
        g.innerHTML = `<g class="veh">${inner}</g>`;
        g.classList.add('vehicle');
        // (on the main road: the far lane goes behind the near lane's cars, the near lane in front of everything)
        q(layer === 'roadFx' && y <= (LANE_A + LANE_B) / 2 ? 'roadFxA' : layer).appendChild(g);
        const v = { g, x, y };
        let gl = null, mo = null, oc = null, mo2 = null;
        // (a black copy in the windows' mask, moving with it: only on the main road, in front of the houses; a car on
        // the back street is behind them, so it mustn't cut their windows' light)
        if (layer === 'roadFx' && inner.includes('class="cbody"')) {
          oc = document.createElementNS(NS, 'g');
          oc.innerHTML = `<g class="veh">${inner}</g>`;
          oc.querySelectorAll(':not(.cbody)').forEach((n) => { if (!n.querySelector('.cbody') && n.tagName !== 'g') n.remove(); });
          q('occVeh').appendChild(oc);
          const copy2 = () => { oc.setAttribute('style', g.getAttribute('style') || ''); };
          mo2 = new MutationObserver(copy2); mo2.observe(g, { attributes: true, attributeFilter: ['style'] });
          copy2();
        }
        if (inner.includes('class="beam"')) {
          gl = document.createElementNS(NS, 'g');
          gl.innerHTML = `<g class="veh">${inner}</g>`;
          gl.querySelectorAll('.beam').forEach((b) => {
            b.style.fill = `url(#${u}beam)`;
            const m = /M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/.exec(b.getAttribute('d') || '');
            if (m) b.insertAdjacentHTML('afterend', `<circle class="beam-dot" cx="${+m[1] - 1}" cy="${m[2]}" r="5" fill="url(#${u}glow)"/>`);
          });
          q('vehLights').appendChild(gl);
          const copy = () => { gl.setAttribute('class', (g.getAttribute('class') || '') + ' vglow'); gl.setAttribute('style', g.getAttribute('style') || ''); };
          mo = new MutationObserver(copy); mo.observe(g, { attributes: true, attributeFilter: ['style', 'class'] });
          copy();
        }
        const k = () => fixedScale || depthK(y);
        const set = () => { g.style.transform = `translate(${v.x}px, ${v.y}px) scale(${(k() * dir).toFixed(3)}, ${k().toFixed(3)})`; };
        g.style.transition = 'none'; set(); void g.getBoundingClientRect();
        // where it is right now (worked out from the move it's doing; the traffic needs this every frame)
        v.where = (now = performance.now()) => {
          const m = v.path;
          if (!m) return [v.x, v.y];
          const t = clamp((now - m.t0) / m.ms, 0, 1), e = (EASE[m.ease] || EASE['ease-in-out'])(t);
          return [m.x0 + (m.x1 - m.x0) * e, m.y0 + (m.y1 - m.y0) * e];
        };
        // along the main road like everybody else: speed up, keep a safe distance behind the car in front
        // (never driving into it), and slow down to stop at x2 (or drive on past it when stop is false)
        v.drive = (x2, { stop = true, v0 = Math.abs(v.vel || 0) } = {}) => {
          const lane = Math.abs(v.y - LANE_A) < Math.abs(v.y - LANE_B) ? 'A' : 'B', L = LANES[lane], dx = Math.sign(x2 - v.x) || 1;
          const g0 = gen, vmax = L.v * 1.4, FRONT = 36;
          let spd = v0, last = performance.now();
          v.path = null; v.vel = dx * spd;
          g.style.transition = 'opacity .6s'; g.classList.add('moving');
          v.moving = true;
          if (v.cam) rideStart(v);   // (the camera rides along, see rideFrame)
          const p = new Promise((done, fail) => {
            const frame = (now) => {
              if (gen !== g0 || !g.isConnected) { v.vel = 0; v.moving = false; fail(CANCEL); return; }
              const dt = Math.min(0.05, (now - last) / 1000), rem = (x2 - v.x) * dx;
              last = now;
              let gap = Infinity, leadV = vmax;
              if (dx === L.dir) {
                const me = L.dir * v.x;
                cars.forEach((c) => {
                  if (!c.on || c.lane !== lane || c.p <= me) return;
                  const d = c.p + c.rear - (me + FRONT);
                  if (d < gap) { gap = d; leadV = c.v; }
                });
              }
              let target = gap === Infinity ? vmax : clamp(leadV + (gap - (20 + spd * 0.3)) * 1.6, 0, vmax);
              if (stop) target = Math.min(target, Math.max(16, Math.sqrt(2 * 240 * Math.max(0, rem))));
              spd = spd < target ? Math.min(target, spd + 220 * dt) : Math.max(target, spd - 360 * dt);
              if (gap < 4) spd = Math.min(spd, leadV);
              const step = spd * dt;
              if (stop && rem <= step + 0.3) {
                v.x = x2; v.vel = 0; set(); g.classList.remove('moving');
                v.moving = false;
                done(); return;
              }
              v.x += dx * step; v.vel = dx * spd; set();
              if (!stop && rem <= step) { v.moving = false; done(); return; }
              requestAnimationFrame(frame);
            };
            requestAnimationFrame(frame);
          });
          p.catch(() => {});   // (fine to not wait for it)
          return p;
        };
        v.move = (x2, y2, ms, ease = 'ease-in-out') => {
          const [x0, y0] = v.where();
          v.path = { x0, y0, x1: x2, y1: y2, t0: performance.now(), ms: Math.max(1, ms), ease };
          v.x = x2; v.y = y2;
          g.classList.add('moving');   // (exhaust puffs while it drives)
          v.moving = true;
          clearTimeout(v.stop); v.stop = setTimeout(() => { g.classList.remove('moving'); v.moving = false; }, ms);
          if (v.cam) rideStart(v);   // (the camera rides along, see rideFrame)
          g.style.transition = `transform ${ms}ms ${ease}, opacity .6s`; set();
          const p = s.w(ms); p.catch(() => {});   // (fine to not wait for it)
          return p;
        };
        v.puff = (on) => g.classList.toggle('puffing', on);
        v.carry = (on) => g.classList.toggle('with-bobo', on);
        v.fadeIn = () => { g.style.opacity = '0'; void g.getBoundingClientRect(); g.style.transition = 'opacity .6s'; g.style.opacity = '1'; return v; };
        const tracked = layer === 'roadFx' ? trackOnRoad(v) : null;
        v.remove = () => { g.remove(); if (gl) { mo.disconnect(); gl.remove(); } if (oc) { mo2.disconnect(); oc.remove(); } if (tracked) freeRoad(tracked); };
        vehicles.push(v);
        return v;
      },
      // Bobo's family: dad (with a tie), mom (a dress, pearls and a handbag) and a little sister (with a bow).
      // The grown-ups are a head taller than Bobo, the sister is small.
      family(spots, who = ['dad', 'mom', 'sister']) {
        const look = { dad: ['#2f80ed', 'tie', 1.24], mom: ['#d94f8a', 'mom', 1.2], sister: ['#ffd23f', 'bow', 0.76] };
        return who.map((k, n) => s.buddy(k, look[k][0], Array.isArray(spots[0]) ? spots[n] : spots, null, look[k][1], look[k][2]));
      },
      // a friend monkey who can walk around
      buddy(kind, shirt, from, hat, extra = '', size = 1) {
        const [fur, face] = FRIENDS[kind];
        const g = document.createElementNS(NS, 'g');
        // (b.kind below: who this is, so they know which house is theirs)
        g.innerHTML = `<g class="mjump"><g transform="scale(${size}) ${MONKEY_FIT}">${buddy(fur, shirt, hat, face, extra)}</g></g>`;
        g.classList.add('buddy');
        q('buddies').appendChild(g);
        const b = { g, pos: from, kind };
        // a black copy in the windows' mask (winMask), moving with them, while they're in front of the houses
        const twin = g.cloneNode(true);
        q('occPeople').appendChild(twin);
        const twinCopy = () => { twin.setAttribute('style', g.getAttribute('style') || ''); twin.style.display = b.pos[1] >= BACK_Y ? '' : 'none'; };
        const twinMo = new MutationObserver(twinCopy); twinMo.observe(g, { attributes: true, attributeFilter: ['style'] });
        const set = (x, y, ms, ease = 'linear') => {
          const layer = y < BACK_Y ? q('backLayer') : y < ROAD_Y ? q('buddies') : q('frontLayer');
          if (g.parentNode !== layer) {
            // (moving to another layer would skip the slide: settle where we are first)
            layer.appendChild(g);
            g.style.transition = 'none';
            void g.getBoundingClientRect();
          }
          g.style.transition = ms ? `transform ${ms}ms ${ease}, opacity .4s` : 'none'; g.style.transform = `translate(${x}px, ${y}px) scale(${depthK(y).toFixed(3)})`;
        };
        set(from[0], from[1], 0); void g.getBoundingClientRect();
        // (a single step starts and stops gently; b.go strings steps together without stopping, like Bobo)
        b.walk = (x, y, msWanted = 0, ease = 'ease-in-out', cont = false) => {
          const ms = msWanted || Math.max(b.run ? 200 : 300, Math.hypot(x - b.pos[0], y - b.pos[1]) * (b.run ? 2.4 : PACE) * 1.15);
          b.pos = [x, y]; set(x, y, ms, ease);
          if (b.cam) camTo(x, ms, y, false, ease);
          g.classList.add('walking'); g.classList.toggle('running', !!b.run);
          const p = (b.free ? sleep(ms) : s.w(ms)).finally(() => { if (!cont) g.classList.remove('walking', 'running'); }); p.catch(() => {});
          return p;
        };
        // walk somewhere, through the side street if it's between the back and the front
        b.go = async (to) => {
          const path = route(b.pos, to), id = 'walk' + ++crossIds;
          try {
            const cross = crossingsOn(b.pos, path);
            if (cross.length) await claimRoad(id, [].concat(...cross.map((p) => CROSS_STRETCH(p[0]))), b.free ? sleep : s.w);
            const legs = legPlan(b.pos, path, b.run ? 2.4 : PACE);
            for (let k = 0; k < legs.length; k++) {
              await b.walk(legs[k].p[0], legs[k].p[1], legs[k].ms, legs[k].ease, k < legs.length - 1);
              if (cross.includes(legs[k].p)) freeRoad(id);
            }
          } finally { freeRoad(id); }
        };
        b.chop = () => restartAnim(g.querySelector('.mjump'), 'chop');
        b.jump = () => restartAnim(g.querySelector('.mjump'), 'jump');
        b.remove = () => { g.remove(); twinMo.disconnect(); twin.remove(); const k = buddies.indexOf(b); if (k >= 0) buddies.splice(k, 1); };
        b.fade = (on) => { g.style.transition = 'opacity .4s'; g.style.opacity = on ? '1' : '0'; };
        // come out of a door (fade in where they are) / go in through a door (fade out, then gone)
        b.appear = () => { g.style.transition = 'none'; g.style.opacity = '0'; void g.getBoundingClientRect(); b.fade(true); };
        b.enter = async () => { b.fade(false); await sleep(450); b.remove(); };
        buddies.push(b);
        return b;
      },
      chop() { restartAnim(svg.querySelector('.mjump'), 'chop'); },
      // The family car wants to drive on the main road: dad looks and goes as soon as nobody is close (no car in
      // those stretches, and none coming within ~140). The cars that catch up just slow down behind him.
      // wait for a gap in the traffic (at most 3 s: then the cars wait for us, so nobody sits there for long)
      async roadClear(stretches) {
        for (let k = 0; k < 20 && !stretches.every(([l, x1, x2]) => laneFree(l, x1, x2, 70)); k++) await s.w(150);
      },
      roadFree() {},
      // a friend walks back home by themselves and goes in (it keeps going while the next scene starts)
      walkHome(b) {
        const homes = { golden: P.friend, red: P.friend2 };
        b.free = true; b.keep = true;
        (async () => { await b.go(homes[b.kind] || P.friend); await b.enter(); })().catch(() => {});
      },
      /* something the crane lifts: it goes from point to point without spinning (path: [x, y] to start, then
         [x, y, ms, ease] for each stretch), and at the end it fades out where it is (into the van, say) */
      async lift(inner, [[x0, y0], ...path]) {
        const g = document.createElementNS(NS, 'g');
        g.innerHTML = inner;
        q('fxTop').appendChild(g);
        const at = (x, y) => { g.style.transform = `translate(${x}px, ${y}px)`; };
        g.style.transition = 'none'; at(x0, y0); void g.getBoundingClientRect();
        try {
          for (const [x, y, ms, ease = 'ease-in-out'] of path) {
            g.style.transition = `transform ${ms}ms ${ease}, opacity .35s`; at(x, y);
            await s.w(ms);
          }
          g.style.opacity = '0'; await s.w(350);
        } finally { g.remove(); }
      },
      /* throw something in an arc from (x1,y1) to (x2,y2) */
      toss(x1, y1, x2, y2, inner, ms = 800, after = null) {
        const g = document.createElementNS(NS, 'g');
        g.innerHTML = inner;
        q('fxTop').appendChild(g);
        const peak = Math.min(y1, y2) - 50 - Math.abs(x2 - x1) * 0.15, t0 = performance.now();
        const frame = (now) => {
          const k = Math.min(1, (now - t0) / ms);
          const x = x1 + (x2 - x1) * k;
          const y = (1 - k) * (1 - k) * y1 + 2 * (1 - k) * k * peak + k * k * y2;
          g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(k * 360 * Math.sign(x2 - x1 || 1)).toFixed(0)})`);
          if (k < 1) requestAnimationFrame(frame);
          else { g.remove(); if (after) after(); }
        };
        requestAnimationFrame(frame);
      },
      splash(x, y) {
        const g = document.createElementNS(NS, 'g');
        g.setAttribute('transform', `translate(${x} ${y})`);
        g.innerHTML = '<ellipse rx="10" ry="3" fill="none" stroke="#fff" stroke-width="2"/><ellipse rx="5" ry="1.6" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M-6 -2 l-3 -7 M0 -3 v-9 M6 -2 l3 -7" stroke="#cfefff" stroke-width="2" stroke-linecap="round"/>';
        q('fxTop').appendChild(g);
        g.animate([{ opacity: 1, transform: `translate(${x}px, ${y}px) scale(.4)` }, { opacity: 0, transform: `translate(${x}px, ${y}px) scale(1.6)` }], { duration: 900, easing: 'ease-out' }).onfinish = () => g.remove();
        sfx('splash');
      },
      sparkle(x, y) {
        const g = document.createElementNS(NS, 'g');
        g.setAttribute('transform', `translate(${x} ${y})`);
        g.innerHTML = `<g class="sparkle">${[0, 72, 144, 216, 288].map((a) =>
          `<g transform="rotate(${a})"><path d="M0 -14 l3 8 l8 1 l-6 5 l2 8 l-7 -4 l-7 4 l2 -8 l-6 -5 l8 -1z" fill="#fff36b" stroke="#ffb627" stroke-width="1"/></g>`).join('')}</g>`;
        q('fxTop').appendChild(g);
        setTimeout(() => g.remove(), 1300);
      },
      jump() { restartAnim(svg.querySelector('.mjump'), 'jump'); },
      line(key) { const text = lineFor(key); if (text) say(text); },   // Bobo says one of the game's lines (e.g. 'thanksMom')
      droop() { restartAnim(svg.querySelector('.mjump'), 'droop'); },
    };

    function restartAnim(el, cls) {
      el.classList.remove('jump', 'droop', 'chop', 'reveal');
      void el.getBoundingClientRect();
      el.classList.add(cls);
    }

    // Finish the last choice's lasting changes right away, and stop its animation
    function finishPending() {
      gen++;
      if (pending) { const p = pending; pending = null; p(s); }
    }
    // A new situation: clear away the last one's props, friends and vehicles
    function begin() {
      finishPending();
      s.roadFree();   // (a cut-short drive never leaves the traffic waiting)
      vehicles.splice(0).forEach((v) => { if (v.keep) vehicles.push(v); else v.remove(); });
      if (s.away !== 'car' && !(s.remote && s.remote.car)) s.show('parkedCar');   // (the family car is home, unless it's out)
      buddies.slice().forEach((b) => { if (!b.keep) b.remove(); });
      q('seaFx').innerHTML = ''; q('trainFx').innerHTML = '';
      s.show('trains');
      ['partyChairs', 'partyCloth', 'balloons', 'cake', 'platesReal', 'platesPlastic', 'sortBins', 'trashBag', 'tacos', 'burger', 'fan', 'acAir', 'steam', 'bathBubbles',
        'toyBroken', 'toyFixed', 'toyNew', 'boxClosed', 'heatGlow', 'tv', 'sleepZ', 'tvClock'].forEach(s.hide);
      s.q('tvClock').classList.remove('run', 'night', 'wake', 'to-day', 'to-evening', 'to-night');
      s.q('boboHouse').classList.remove('win-open', 'lit', 'lights-off');
      s.hide('houseLit');
      Object.keys(WEAR).forEach((w) => s.wear(w, false));
      s.inside(false);
      s.speed = 1;
      updateTraffic();
    }
    function updateTraffic() {
      ['traffic2', 'traffic2B'].forEach((k) => q(k).classList.toggle('hide', s.traffic < 1));
      ['traffic3', 'traffic3B'].forEach((k) => q(k).classList.toggle('hide', s.traffic < 2));
    }

    /* ── time of day + weather ── */
    // the school clock: morning 8 o'clock, day 3 (school's out), evening 6, night 9; the hands only go forwards
    const CLOCK = { morning: 8, day: 15, eclipse: 15, evening: 18, night: 21 };
    let clockAt = null;
    function setClock(t) {
      const h = CLOCK[t];
      if (h === undefined) return;
      const ahead = clockAt === null ? 0 : ((h - clockAt % 24) + 24) % 24;
      const first = clockAt === null || ahead > 14;   // (a fresh city: set the clock without spinning it)
      clockAt = clockAt === null ? h : clockAt + ahead;
      [['clockH', clockAt * 30], ['clockM', clockAt * 360]].forEach(([k, deg]) => {
        const el = q(k);
        el.style.transition = first ? 'none' : 'transform 5s ease-in-out';
        el.style.transform = `rotate(${deg}deg)`;
      });
    }
    /* The moon (nights only). It hangs low over the station, just left of the towers: nothing in the city ever stands
       in front of it there (and the clouds and planes are gone at night). It's part of the city's sky, so it moves with
       the city when the camera does. It comes up once Bobo is home and the question is on the screen, sized to fit the
       sky the camera shows above the roofs then (on a phone, a thin strip under the bar at the top: the camera looks up
       a little if there's very little sky), so the bar at the top never covers it. While it's in the picture, the camera
       doesn't look any lower; if a very long card later that night needs the room to show Bobo, the moon sets. */
    const MOON_X = 238, MOON_FLOOR = 275;   // (its lowest point: just above the trains and the station's roof)
    let moonTimer = 0;
    function moonDown() { clearTimeout(moonTimer); moonTimer = 0; moonCap = Infinity; q('moon').classList.remove('up'); }
    function moonUp() {
      // (first the camera settles exactly where it wants to be for the card on the screen, without its usual slack;
      // camTop is then the top of what it shows, just under the bar at the top of the screen)
      moonCap = Infinity;
      if (follow) camTo(camLeft + vb[2] / 2, 900, camFocusY, true);
      let R = Math.min((MOON_FLOOR - 2 - (follow ? camTop : 0)) / 2, 18);
      if (R < 12) {
        // (not much sky in the picture, like on a phone with a long question: the camera looks up a little to make
        // room for it, as long as Bobo still shows well; on a very small screen there's no moon)
        const H = Math.min(vb[3], container.getBoundingClientRect().height / camU);
        if (camFocusY - H * 0.9 > MOON_FLOOR - 2 - 24) { moonDown(); return; }
        R = 12;
      }
      q('moonAt').setAttribute('transform', `translate(${MOON_X} ${(MOON_FLOOR - R).toFixed(1)}) scale(${(R / 20).toFixed(3)})`);
      q('moon').classList.add('up');
      // (a taller text card later that night, like a reward's, doesn't take the camera any lower: the bar would cover the moon)
      moonCap = follow ? MOON_FLOOR - 2 * R - 2 : Infinity;
      moonSpan = [MOON_X - R, MOON_X + R * 1.7];   // (its glow reaches a little further right)
      if (follow && camTop > moonCap) camTo(camLeft + vb[2] / 2, 900, camFocusY, true);
    }
    // the overview's top edge for a view Hs tall: the whole island (from the hills to the beach, y 90 to 590) in the
    // middle when it fits, otherwise the city with a little sky
    function ovTop(Hs) { return Hs >= 500 ? 340 - Hs / 2 : clamp(370 - Hs / 2, 90, 590 - Hs); }
    // how low the camera may look with its left edge at x (no limit when the moon isn't up or isn't in the picture there)
    function moonCapAt(x, W) {
      return moonCap < Infinity && x - viewPad < moonSpan[1] && x + W + viewPad > moonSpan[0] ? moonCap : Infinity;
    }
    // (at night, once Bobo is home: if the camera doesn't show the moon's spot yet, it glides over a little first)
    async function moonView(g) {
      const W = vb[2], most = MOON_X - 18 * 1.4 - 14 + viewPad;   // (the furthest right the camera can be and still show it well)
      if (follow && W < 800 && camLeft > most + 2) {
        const to = Math.max(most, walkPos[0] - W * 0.75), ms = clamp((camLeft - to) * 6, 700, 1600);
        camTo(to + W / 2, ms, camFocusY, true);
        await sleep(ms);
      }
      // (the question appears right after this; the moon comes up just after that, once the camera has settled)
      clearTimeout(moonTimer);
      moonTimer = setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => {
        if (g === gen && time === 'night' && container.isConnected) moonUp();
      })), 250);
    }
    function setTime(t, fromEclipse = false) {
      if (!TIMES.includes(t)) t = 'day';
      if (!fromEclipse) endEclipse();
      if (t !== 'night') moonDown();
      time = t;
      document.documentElement.dataset.time = t;
      sunLift(sunTop, '');   // (a new time of day: the sun's new spot, gliding along with it, style.css: .sun-lift)
      container.querySelectorAll('.bd').forEach((el) => el.classList.toggle('bd-in', el.classList.contains('bd-' + t)));
      setClock(t);
      container.classList.toggle('heat-day', level >= 2 && (t === 'day'));
      q('heatHaze').classList.toggle('hide', !(level >= 2 && t === 'day'));
      updateGlows();
    }
    /* Super rare: a solar eclipse. The moon slides in front of the sun, it gets dark for a moment,
       and everybody puts on their (special!) eclipse glasses. */
    let eclipseTimer = 0, beforeEclipse = 'day';
    function eclipse() {
      if (container.classList.contains('eclipse-on')) return;
      // Bobo is surprised (jumps, big eyes, "Whoa!"), then puts on the eclipse glasses (style.css: .shades)
      s.jump(); react('scared', 1600);
      say(lineFor('eclipseWow'), 1800);
      beforeEclipse = time;
      container.classList.add('eclipse-on');
      setTime('eclipse', true);
      eclipseTimer = setTimeout(() => { const t = beforeEclipse; endEclipse(); setTime(t, true); }, 7200);
    }
    function endEclipse() {
      clearTimeout(eclipseTimer);
      container.classList.remove('eclipse-on');
    }
    function setWeather(w) {
      const wet = w === 'rain' || w === 'storm';
      svg.classList.toggle('rainy', wet);
      container.classList.toggle('raining', wet);
      container.classList.toggle('storming', w === 'storm');
      container.classList.toggle('fx-storm', w === 'storm');
      if (w === 'storm' && !boltTimer) boltTimer = setTimeout(lightning, 900);
      if (w !== 'storm') { clearTimeout(boltTimer); boltTimer = 0; }
    }

    /* Lightning: every strike is new, somewhere else, at a different distance. Far ones are thin and faint
       (behind the volcano, on the volcano, out at sea), middle ones disappear behind the skyscrapers,
       close ones flicker between the clouds. The flash on the screen is gentle, and bigger for closer ones. */
    const BOLT = {
      back: { layer: 'boltsBack', w: 0.7, top: [175, 215], op: 0.55, flash: 0.03 },
      far: { layer: 'boltsFar', w: 1.1, top: [120, 165], op: 0.75, flash: 0.05 },
      mid: { layer: 'boltsMid', w: 1.8, top: [40, 90], op: 0.85, flash: 0.08 },
      near: { layer: 'boltsNear', w: 2.6, top: [-10, 10], op: 0.95, flash: 0.13 },
    };
    const rnd = (a, b) => a + Math.random() * (b - a);
    // the top of the volcano island at x (or null if x isn't over the volcano)
    const volcanoY = (x) => {
      const l = Math.abs((x - 616) / 1.15);
      return l > 94 ? null : 291 - 1.15 * 64 * Math.pow(clamp(1 - (l - 13) / 81, 0, 1), 1.4);
    };
    const zigzag = (x0, y0, x1, y1, n) => {
      const pts = [[x0, y0]], wob = Math.abs(y1 - y0) * 0.09;
      for (let k = 1; k < n; k++) pts.push([x0 + (x1 - x0) * k / n + rnd(-wob, wob), y0 + (y1 - y0) * k / n + rnd(-wob, wob) * 0.4]);
      pts.push([x1, y1]);
      return pts;
    };
    const pathOf = (pts) => 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L');
    function strike(depth) {
      const d = BOLT[depth];
      let x0 = rnd(30, 770), x1, y1;
      if (depth === 'far' && Math.random() < 0.6) x0 = rnd(540, 700);   // (the volcano gets hit a lot)
      const y0 = rnd(d.top[0], d.top[1]);
      if (depth === 'near') { x1 = x0 + rnd(-60, 60); y1 = rnd(90, 160); }   // (between the clouds, high above the city)
      else {
        x1 = x0 + rnd(-30, 30);
        const v = depth === 'far' ? volcanoY(x1) : null;
        y1 = v !== null ? v : depth === 'mid' ? 292 : 288;
      }
      const main = zigzag(x0, y0, x1, y1, 7 + Math.floor(Math.random() * 4));
      const from = main[2 + Math.floor(Math.random() * 3)], side = Math.random() < 0.5 ? -1 : 1, len = (y1 - y0) * rnd(0.25, 0.4);
      const branch = zigzag(from[0], from[1], from[0] + side * len * 0.7, from[1] + len, 3);
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('fill', 'none'); g.setAttribute('stroke-linejoin', 'round'); g.setAttribute('stroke-linecap', 'round');
      g.innerHTML = `<path d="${pathOf(main)} ${pathOf(branch)}" stroke="#bcd4ff" stroke-width="${d.w * 3.2}" opacity=".3"/>`
        + `<path d="${pathOf(main)}" stroke="#fffdf0" stroke-width="${d.w}"/><path d="${pathOf(branch)}" stroke="#fffdf0" stroke-width="${d.w * 0.6}"/>`;
      g.style.opacity = '0';
      q(d.layer).appendChild(g);
      const steps = [{ opacity: 0 }, { opacity: d.op, offset: 0.06 }, { opacity: d.op * 0.15, offset: 0.22 }, { opacity: d.op * 0.9, offset: 0.32 }, { opacity: 0 }];
      g.animate(steps, { duration: 650 }).onfinish = () => g.remove();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const fl = container.querySelector('.fxh-flash');
        if (fl) fl.animate(steps.map((st) => ({ ...st, opacity: st.opacity / d.op * d.flash })), { duration: 650 });
      }
    }
    function lightning() {
      if (!svg.isConnected || !container.classList.contains('storming')) { boltTimer = 0; return; }
      const r = Math.random(), depth = r < 0.25 ? 'back' : r < 0.55 ? 'far' : r < 0.8 ? 'mid' : 'near';
      strike(depth);
      if (Math.random() < 0.3) setTimeout(() => { if (svg.isConnected) strike(['back', 'far', 'mid'][Math.floor(Math.random() * 3)]); }, rnd(250, 600));
      const slow = typeof Perf !== 'undefined' && Perf.tier === 'low' ? 1.8 : 1;
      boltTimer = setTimeout(lightning, rnd(1500, 4000) * slow);
    }

    /* ── reactions + speech bubble ── */
    function react(kind, ms = 2600) {
      clearTimeout(reactTimer);
      if (kind) monkey.dataset.react = kind; else delete monkey.dataset.react;
      if (kind === 'yay') s.jump();
      if (kind === 'sad') s.droop();
      if (kind && ms) reactTimer = setTimeout(() => delete monkey.dataset.react, ms);
    }
    const headTop = () => [walkPos[0], walkPos[1] - HEAD_H * depthK(walkPos[1])];
    let bubbleW = 120, bubbleLines = 1;
    const LINE_H = 19;   // (the bubble's line height: a long line wraps onto a second or third line)
    const bubbleScale = (feetY) => clamp(depthK(feetY) * 1.05, 0.72, 1.1);
    // keep the bubble inside the part of the city that's on screen (phones see only a slice of it)
    // The bubble always sits right above Bobo's head (its tail points at him). Only if the text box would stick out
    // of the screen does the box slide a little to the side, while the tail stays above his head.
    // the bubble's outline: a rounded box with the tail (pointing down at Bobo, at x = 0) as one shape
    const bubbleShape = (w, dx, lines = 1) => {
      const l = -w / 2 + dx, r = w / 2 + dx, t = -37 - (lines - 1) * LINE_H, b = -6, R = 12, tx = clamp(0, l + R + 8, r - R - 8);
      return `M${l + R} ${t} H${r - R} Q${r} ${t} ${r} ${t + R} V${b - R} Q${r} ${b} ${r - R} ${b} H${tx + 7} L${tx} ${b + 12} L${tx - 7} ${b}`
        + ` H${l + R} Q${l} ${b} ${l} ${b - R} V${t + R} Q${l} ${t} ${l + R} ${t}Z`;
    };
    const viewLeft = () => (vb[2] === 800 ? 0 : camLeft);
    // (sc = how big the bubble is drawn there: its box is bubbleW * sc wide in the city)
    const bubbleXY = (hx, hy, sc) => {
      const left = viewLeft(), right = left + vb[2], half = bubbleW * sc / 2;
      const cx = Math.max(left + half + 6, Math.min(right - half - 6, hx));
      const lim = Math.max(0, bubbleW / 2 - 16), dx = clamp((cx - hx) / sc, -lim, lim);
      q('bubbleBox').setAttribute('d', bubbleShape(bubbleW, dx, bubbleLines));
      const txt = q('bubbleText');
      txt.setAttribute('x', dx);
      [...txt.children].forEach((ts) => ts.setAttribute('x', dx));
      return [hx, hy - 8];
    };
    const bubbleTransform = (x, y, sc) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${sc.toFixed(3)})`;
    function placeBubble(ms = 0) {
      const b = q('bubble'), [hx, hy] = headTop(), sc = bubbleScale(walkPos[1]);
      const [x, y] = bubbleXY(hx, hy, sc);
      b.style.transition = ms ? `transform ${ms}ms ease-in-out, opacity .25s` : 'opacity .25s';
      b.style.transform = bubbleTransform(x, y, sc);
    }
    // If Bobo is already walking when talking, start the bubble above the head right now
    // and let it travel along for the rest of the walk.
    function placeBubbleWhileWalking() {
      const left = walkEnd - performance.now();
      if (left <= 30) { placeBubble(0); return; }
      const m = new DOMMatrixReadOnly(getComputedStyle(walker).transform);
      const b = q('bubble'), cx = 400 + m.m41, cy = 400 + m.m42;
      const [x0, y0] = bubbleXY(cx, cy - HEAD_H * m.d, bubbleScale(cy));
      b.style.transition = 'opacity .25s';
      b.style.transform = bubbleTransform(x0, y0, bubbleScale(cy));
      void b.getBoundingClientRect();
      const [hx, hy] = headTop(), [x1, y1] = bubbleXY(hx, hy, bubbleScale(walkPos[1]));
      b.style.transition = `transform ${Math.round(left)}ms ease-out, opacity .25s`;
      b.style.transform = bubbleTransform(x1, y1, bubbleScale(walkPos[1]));
    }
    // a friend says something (a little bubble above their head)
    function buddySay(b, text) {
      if (!text) return;
      const g = document.createElementNS(NS, 'g'), [x, y] = b.pos, k = depthK(y);
      g.innerHTML = `<path fill="#fff" stroke="#23313f" stroke-width="2.2" stroke-linejoin="round"/><text x="0" y="-16" text-anchor="middle" font-size="16.5" font-weight="800" fill="#23313f"></text>`;
      g.lastChild.textContent = text;
      q('bubble').parentNode.appendChild(g);
      const w = Math.min(420, g.lastChild.getComputedTextLength() + 22);
      g.firstChild.setAttribute('d', bubbleShape(w, 0));
      g.setAttribute('transform', `translate(${x} ${(y - HEAD_H * k - 8).toFixed(1)}) scale(${clamp(k * 1.05, 0.72, 1.1).toFixed(2)})`);
      setTimeout(() => g.remove(), 2200);
    }
    // How long a bubble stays: by the length of the text, so every language gets the same reading time
    // (a young reader needs about 1.5 s plus 80 ms per letter; never under 3 s, never over 7 s)
    const readMs = (text) => clamp(1500 + text.length * 80, 3000, 7000);
    // Split a line into as few lines as fit maxW (in the bubble's own units), with the lines as even as possible
    // (never one lonely word on the last line)
    function wrapLines(txt, text, maxW) {
      const seen = new Map();
      const width = (str) => {
        if (!seen.has(str)) { txt.textContent = str; seen.set(str, txt.getComputedTextLength() + 22); }
        return seen.get(str);
      };
      if (width(text) <= maxW || !text.includes(' ')) return [text];
      // how many lines it takes: fill each line as far as it goes
      const words = text.split(' '), lines = [];
      let cur = '';
      words.forEach((w) => {
        const next = cur ? `${cur} ${w}` : w;
        if (cur && width(next) > maxW) { lines.push(cur); cur = w; } else cur = next;
      });
      lines.push(cur);
      if (lines.length > 3 || words.length > 16) return lines;
      // then try every way to break the words into that many lines and keep the one whose longest line is shortest
      let best = lines, bestW = Math.max(...lines.map(width));
      const tryBreaks = (start, left, acc) => {
        if (left === 1) {
          const all = [...acc, words.slice(start).join(' ')], w = Math.max(...all.map(width));
          if (w <= maxW && w < bestW) { bestW = w; best = all; }
          return;
        }
        for (let end = start + 1; end <= words.length - (left - 1); end++) tryBreaks(end, left - 1, [...acc, words.slice(start, end).join(' ')]);
      };
      tryBreaks(0, lines.length, []);
      return best;
    }
    function say(text, ms = null) {
      const b = q('bubble'), txt = q('bubbleText'), box = q('bubbleBox');
      clearTimeout(bubbleTimer);
      // (only when Bobo can be seen: not inside a car or a house, and on the screen. If the camera looked away
      // for a moment, to a reward or the cows, it comes back to Bobo first: on a phone he's always followed)
      if (text && follow && !walker.classList.contains('inside') && performance.now() > lookHold) {
        const l0 = viewLeft();
        if (walkPos[0] < l0 + 12 || walkPos[0] > l0 + vb[2] - 12) s.lookBack();
      }
      const left = viewLeft(), onScreen = walkPos[0] > left - 10 && walkPos[0] < left + vb[2] + 10;
      if (!text || walker.classList.contains('inside') || !onScreen) { b.classList.add('hide'); return; }
      // A line too wide for the part of the city on screen (a phone sees only a slice) wraps onto two or
      // three lines, so Bobo's words are never cut off at the edge of the screen
      const lines = wrapLines(txt, text, Math.min(420, vb[2] / bubbleScale(walkPos[1]) - 24));
      txt.textContent = '';
      lines.forEach((line, n) => {
        const ts = document.createElementNS(NS, 'tspan');
        ts.setAttribute('x', 0);
        ts.setAttribute('y', -16 - (lines.length - 1 - n) * LINE_H);
        ts.textContent = line;
        txt.appendChild(ts);
      });
      bubbleLines = lines.length;
      bubbleW = Math.min(420, Math.max(...[...txt.children].map((ts) => ts.getComputedTextLength())) + 22);
      box.setAttribute('d', bubbleShape(bubbleW, 0, bubbleLines));
      placeBubbleWhileWalking();
      b.classList.remove('hide');
      restartAnim(b.querySelector('.bubble-in'), 'jump');
      if (ms !== 0) bubbleTimer = setTimeout(() => b.classList.add('hide'), ms || readMs(text));
    }

    function reset() {
      gen++; pending = null;
      svg.querySelectorAll('.pop[data-k], .fade[data-k]').forEach((el) => {
        const visibleAtStart = ['parkedCar', 'bikes_home', 'birds1', 'birds2', 'birds3', 'mHappy', 'ps1', 'farFish', 'crabs', 'butterflies', 'songbirds', 'bees', 'seaTurtle', 'boats', 'vt1', 'vt2', 'vt3', 'vAnimals', 'vBirds', 'hawk', 'pigeons', 'nestLife'];
        el.classList.toggle('hide', !visibleAtStart.includes(el.dataset.k));
      });
      q('fx').innerHTML = ''; q('fxTop').innerHTML = '';
      Object.assign(s, { traffic: 0, energyBad: 0, renew: 0, seaHurt: false, away: null, speed: 1 });
      endEclipse();
      moonDown();
      begin();
      place(P.home);
      mood = '';
      setWeather('clear');
      s.updatePlant();
    }

    const hazeFor = () => Math.min(0.6, [0, 0.14, 0.28, 0.42][level] + Math.max(0, s.energyBad - s.renew) * 0.04).toFixed(2);

    /* The climate look. temp = how much warmer than the old normal (the game starts at +1.0 °C).
       Cooler = green, birds, butterflies, fish. Hotter = dry and brown, bugs, the sea rises,
       the coral bleaches and the animals leave. */
    function setStats(temp) {
      climate = temp;
      level = temp < 1.3 ? 0 : temp < 1.7 ? 1 : temp < 2.2 ? 2 : 3;
      [1, 2, 3].forEach((n) => svg.classList.toggle('clim-' + n, level >= n));
      container.classList.toggle('clim-hot', level >= 3);
      container.querySelector('.bd-haze').style.opacity = hazeFor();
      q('seaRise').style.strokeWidth = [0, 10, 20, 30][level];
      ['birds1', 'birds2', 'birds3'].forEach((k, n) => q(k).classList.toggle('hide', level > [1, 0, 0][n]));
      q('butterflies').classList.toggle('hide', level >= 1);
      q('bees').classList.toggle('hide', level >= 1);
      q('songbirds').classList.toggle('hide', level >= 2);
      q('crabs').classList.toggle('hide', level >= 2);
      q('farFish').classList.toggle('hide', level >= 2);
      q('fish').classList.toggle('hide', level >= 3);
      q('seaTurtle').classList.toggle('hide', level >= 2 || s.seaHurt);
      q('vt3').classList.toggle('hide', level >= 1);
      q('vt2').classList.toggle('hide', level >= 2);
      q('vt1').classList.toggle('hide', level >= 3);
      q('vAnimals').classList.toggle('hide', level >= 2);
      q('hawk').classList.toggle('hide', level >= 2);
      q('nestLife').classList.toggle('hide', level >= 2);
      q('vBirds').classList.toggle('hide', level >= 2);
      q('bugs1').classList.toggle('hide', level < 2);
      q('heatJunk').classList.toggle('hide', level < 2);
      q('seaweed').classList.toggle('hide', level >= 2);    // (the seaweed dies off in a too-warm sea)   // (dead fish and plastic wash up on the beach…)
      q('seaJunk').classList.toggle('hide', level < 3);    // (…and float in the sea)
      q('bugs2').classList.toggle('hide', level < 3);
      svg.classList.toggle('coral-pale', level === 2);
      svg.classList.toggle('coral-bleached', level >= 3);
      setTime(time);
      const m = level <= 1 ? 'mHappy' : 'mMeh';   // (when it gets hot Bobo looks neutral, never sad: it's a game for kids)
      if (m !== mood) {
        ['mHappy', 'mMeh', 'mSad'].forEach((k) => q(k).classList.toggle('hide', k !== m));
        mood = m;
      }
    }

    reset();
    return {
      reset,
      setStats,
      setTime,
      setWeather,
      react,
      say,
      /* Bobo goes to where the next situation happens. Resolves on arrival. */
      event(id) {
        begin();
        const g = gen;
        // (if the camera is still over at a reward, it glides back to Bobo first)
        const back = s.lookBack();
        return (back ? s.w(back + 100) : Promise.resolve()).then(() => s.arrive()).then(() => ACTIONS[id].ev(s))
          .then(() => time === 'night' && moonView(g))   // (and at night the moon comes up)
          .catch((e) => { if (e !== CANCEL) throw e; }).then(() => g === gen);
      },
      /* Plays what the choice does. Resolves when the animation is finished. */
      outcome(id, good) {
        const a = ACTIONS[id][good ? 'good' : 'bad'];
        gen++;
        const g = gen;
        pending = a.apply || null;
        return a.play(s).catch((e) => { if (e !== CANCEL) throw e; }).then(() => {
          if (g === gen && pending) { const p = pending; pending = null; p(s); }
          updateTraffic(); s.updatePlant();
          return sleep(500);
        });
      },
      finishJobs: finishPending,
      /* The end of the game: the camera shows the whole island from end to end (on phones it was close up on Bobo).
         It changes in one go, so app.js does it while the circle has closed. */
      overview(on) {
        if (overviewOn === on) return;
        overviewOn = on;
        rideStop();
        zoomKey = '';
        applyZoom();
      },
      setMode: (m) => { s.mode = m; },   // 'bike' or 'car': how Bobo gets around town
      setLines: (fn) => { lineFor = fn; },
      // Is Bobo at the school door (after getting there in the morning)?
      atSchool: () => Math.hypot(walkPos[0] - P.school[0], walkPos[1] - P.school[1]) < 30,
      speaking: () => !q('bubble').classList.contains('hide'),
      // The school day goes by: Bobo goes in, the sun moves to later in the day, and after a while he comes out
      async schoolDay(t) {
        s.inside(true);
        await sleep(1200);
        setTime(t);
        await sleep(5000);
        s.inside(false); s.jump();
        say(lineFor('schoolOut'));
        await sleep(1500);
      },
      /* A new day: Bobo goes home and to bed. It gets dark, the moon comes up, the lights go out and z's float out of
         his window while a little clock runs through the night (nine in the evening to seven in the morning); then
         the sun comes up (with the new day's weather) and he comes out: "Good morning!" Resolves once he's out. */
      async sleep(weather = 'clear') {
        begin();
        const g = gen;
        try {
          const back = s.lookBack();
          if (back) await s.w(back + 100);
          await s.arrive();
          await s.travel(P.home);
          s.line('bedTime'); s.jump(); await s.w(1500);
          await s.go(P.door); s.inside(true); await s.w(300);
          if (time !== 'night') { setTime('night'); await s.w(2200); }
          moonView(g);   // (the moon comes up over the station)
          await s.w(1300);
          s.q('boboHouse').classList.add('lights-off'); updateGlows();   // (lights out…)
          s.show('sleepZ');                                              // (…and Bobo's asleep)
          await s.w(1000);
          const clock = s.q('tvClock');
          clock.querySelectorAll('.offcam').forEach((h) => h.classList.remove('offcam'));
          clock.classList.remove('run'); clock.classList.add('night');
          void clock.getBoundingClientRect();
          clock.classList.add('run'); s.show('tvClock');
          await s.w(2700);
          setTime('morning'); setWeather(weather);   // (the sun comes up while the clock gets to seven)
          await s.w(2200);
          s.hide('tvClock'); s.hide('sleepZ');
          s.q('boboHouse').classList.remove('lights-off'); updateGlows();
          await s.w(500);
          clock.classList.remove('run', 'night');
          s.inside(false); s.jump(); s.line('goodMorning'); await s.w(1600);
        } catch (e) { if (e !== CANCEL) throw e; }
        return g === gen;
      },
      // After Bobo wakes up, when the next thing happens later in the day (lunch, say): the little clock over the
      // house runs from seven o'clock to then while the sun moves on, so the morning clearly goes by first
      async passTime(to) {
        if (!['day', 'evening', 'night'].includes(to)) return;
        const clock = s.q('tvClock');
        clock.querySelectorAll('.offcam').forEach((h) => h.classList.remove('offcam'));
        clock.classList.remove('run', 'night', 'to-day', 'to-evening', 'to-night'); clock.classList.add('wake', 'to-' + to);
        void clock.getBoundingClientRect();
        clock.classList.add('run'); s.show('tvClock');
        try { await s.w(3900); s.hide('tvClock'); await s.w(500); } catch (e) { if (e !== CANCEL) throw e; }
        clock.classList.remove('run', 'wake', 'to-' + to);
      },
      onCarTrip: (fn) => { hooks.carTrip = fn; },   // fn() whenever Bobo gets into the car for a trip around town   // fn(key) → that speech bubble line in the current language
      /* A reward 2 turns later (if Bobo was away on a trip, Bobo comes back first) */
      // (resolves once the reward has been seen and the camera is back on Bobo)
      payoff(id) {
        begin();
        return s.arrive().catch((e) => { if (e !== CANCEL) throw e; })
          .then(() => { revealing = null; ACTIONS[id].pay(s); return revealing; })
          .catch((e) => { if (e !== CANCEL) throw e; });
      },
      eclipse,
      // the happy ending: a whale comes to say hello
      async whale() {
        const there = s.look(600, 9000);
        await sleep(there + 150);
        s.hide('boats'); s.show('whale'); sfx('payoff');
        await sleep(2600);
        await sleep(s.lookBack());
      },
      /* the end of the game: everyone goes home */
      goHome() { begin(); return s.travel(P.home).catch(() => {}); },
      // for the title screen: a happy, clean city
      calm() { container.classList.add('calm'); },
      /* The title screen: Bobo plays around the city and the camera follows him.
         titleGo(): he sprints home and says "Let's go!" (the game starts after that). */
      titleShow() {
        const g = gen;
        const spots = [[505, 456], [560, 456], [676, 458], [740, 456], [676, 458], [596, 452], [505, 456], [420, 456], [300, 452], [166, 452], [300, 452], [420, 456]];
        (async () => {
          for (let k = 0; g === gen; k++) {
            const to = spots[(k + 1) % spots.length];
            s.speed = k % 5 === 3 ? 0.85 : 0.5;                    // (strolling, and now and then a little jog)
            await s.go(to);
            s.speed = 1;
            const what = k % 4;                                    // then he does something there
            if (what === 0) { s.jump(); await s.w(700); s.jump(); }
            else if (what === 1) { s.chop(); s.toss(to[0], to[1] - 20, to[0] + 6, to[1] - 24, BALL, 700); await s.w(900); }
            else if (what === 2) { s.jump(); s.sparkle(to[0], to[1] - 26); }
            await s.w(900 + (k % 3) * 400);
          }
        })().catch(() => {});
      },
      // where Bobo is on the screen (the middle of him) and how tall he looks, in pixels
      // (worked out from where he stands in the city: the browser's box for a scaled figure can be a bit off)
      // where Bobo is on the screen: the middle of him, and how tall he looks (an invisible box around him, measured
      // by the browser itself, so it's right on every phone: iPhones leave the camera's slide out of getScreenCTM)
      boboScreen() {
        const r = q('boboBox').getBoundingClientRect();
        if (!r.height) return null;
        return [r.left + r.width / 2, r.top + r.height * 0.5, r.height];
      },
      async titleGo(line) {
        gen++;                                                      // (stop playing…)
        const m = new DOMMatrixReadOnly(getComputedStyle(walker).transform);
        place([400 + m.m41, 400 + m.m42]);                          // (…right where he is)
        s.speed = 1.1;
        await s.go(P.home);                                         // hurry home…
        s.speed = 1;
        s.jump();
        say(line, 2000);                                            // …"Let's go!"
        await sleep(1700);
      },
      showcase() { ['solarRoof', 'solarSchool', 'turbines', 'cyclists', 'bikeFriends', 'shadeTrees', 'veggieGarden'].forEach(s.show); s.renew = 3; s.updatePlant(); },
      jump: s.jump,
      droop: s.droop,
    };
  }

  return { create, bakeParts };
})();
