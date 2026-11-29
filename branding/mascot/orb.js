// Vitruvian mascot: an iridescent particle orb drawn on a <canvas>. No dependencies.
//
//   <canvas id="orb" style="width:240px;height:240px"></canvas>
//   <script src="orb.js"></script>
//   <script>
//     const orb = VitruvianOrb.create(document.getElementById('orb'));
//     orb.setMood('wrong');   // 'idle' | 'wrong' | 'corrected'
//     orb.destroy();          // stop drawing and remove listeners
//   </script>
//
// The orb is always a round sphere. Moods: wrong = soft coral spikes grow out; corrected = it turns green
// and rings of light travel from its centre to its edge. 'confused' is still accepted (older callers) and
// shows the idle orb. The surface rises a little toward the pointer when it moves over the canvas (no clicks).
// With prefers-reduced-motion the orb stays still (no spin, sway, light waves or pointer pull).
(function (root) {
  'use strict';

  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

  // Iridescent ring around the silhouette: violet, lavender, teal, peach, pink.
  const RING = [[155, 123, 255], [130, 143, 255], [95, 212, 200], [244, 177, 131], [229, 143, 216]];
  const CORAL = [235, 87, 87], GREEN = [76, 183, 130], LAVENDER = [130, 143, 255], WAVE = [225, 255, 238];
  const MOODS = {
    idle:      { tint: LAVENDER, tw: 0,   spike: 0, glow: 0 },
    wrong:     { tint: CORAL,    tw: .5,  spike: 1, glow: 0 },
    corrected: { tint: GREEN,    tw: .82, spike: 0, glow: 1 },
  };
  // Older names still accepted, so callers built for the first orb keep working.
  const ALIASES = { confused: 'idle' };

  // Caches are keyed by dot count; cap them so a canvas whose width keeps changing can't grow them forever.
  const CACHE_MAX = 8;
  function cached(cache, n, build) {
    if (!cache.has(n)) {
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value); // oldest first
      cache.set(n, build());
    }
    return cache.get(n);
  }

  // Points on a Fibonacci sphere (golden-angle spacing), cached per count.
  const sphereCache = new Map();
  const sphere = (n) => cached(sphereCache, n, () => {
    const ga = Math.PI * (3 - Math.sqrt(5));
    return Array.from({ length: n }, (_, i) => {
      const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), th = i * ga;
      return [Math.cos(th) * r, y, Math.sin(th) * r];
    });
  });

  // Spike axes, fixed on the body. Each point stores how close it is to its nearest axis.
  const SPIKE_COUNT = 22;
  const SPIKES = Array.from({ length: SPIKE_COUNT }, (_, i) => {
    const y = 1 - 2 * (i + .5) / SPIKE_COUNT, r = Math.sqrt(1 - y * y), th = i * 2.39996 + .7;
    return [Math.cos(th) * r, y, Math.sin(th) * r];
  });
  const SPIKE_HEIGHT = .28; // in radii: low, soft bumps rather than sharp points
  const spikeCache = new Map();
  const spikeWeights = (n) => cached(spikeCache, n, () => sphere(n).map(([x, y, z]) => {
    let best = 0, axis = 0;
    SPIKES.forEach((d, j) => { const v = x * d[0] + y * d[1] + z * d[2]; if (v > best) { best = v; axis = j; } });
    return [Math.pow(best, 70), axis];
  }));

  // Light waves (corrected): a ring leaves the centre of the disc every WAVE_EVERY s and reaches the rim in
  // WAVE_CROSS s. Returns how strongly a dot at distance d (0 centre, 1 rim) is lit at time tc.
  const WAVE_EVERY = 1.8, WAVE_CROSS = 2.2, WAVE_WIDTH = .14;
  function waveGlow(d, tc) {
    let g = 0;
    for (let k = 0; k < 2; k++) {
      const age = (tc % WAVE_EVERY) + k * WAVE_EVERY; // the newest ring and the one before it
      if (age > tc) continue;
      const pos = age / WAVE_CROSS;
      if (pos > 1.15) continue;
      g += Math.exp(-(((d - pos) / WAVE_WIDTH) ** 2)) * (1 - .5 * pos) * 1.25;
    }
    return g;
  }

  /**
   * @param {HTMLCanvasElement} canvas  Sized with CSS; the orb is drawn centred in it.
   * @param {{ scale?: number, mood?: 'idle' | 'wrong' | 'corrected' }} [opts]  scale = orb radius / canvas width (default 0.2).
   */
  function create(canvas, opts = {}) {
    const ctx = canvas.getContext('2d');
    const scale = opts.scale ?? .2;
    // prefers-reduced-motion, watched live: the orb holds still and only redraws when something changes.
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    let reduced = !!mq?.matches;
    const S = { ...MOODS.idle, tint: [...MOODS.idle.tint] };
    let mood = 'idle', correctedAt = -99, visible = true, raf = 0, last = performance.now(), t = Math.random() * 20, dirty = true;
    const p = { x: 0, y: 0, sx: 0, sy: 0, on: false, hover: 0, w: 0, h: 0, dpr: 1, started: false };
    const snapToMood = () => Object.assign(S, MOODS[mood], { tint: [...MOODS[mood].tint] });
    const onMotionPref = () => { reduced = !!mq?.matches; if (reduced) snapToMood(); dirty = true; };
    mq?.addEventListener?.('change', onMotionPref);

    // Without a CSS size the canvas lays out at its own pixel size, so every resize on a 2x screen would
    // double it. Fix such a canvas at its first measured size.
    if (!canvas.style.width && !canvas.style.height && typeof getComputedStyle === 'function') {
      const cs = getComputedStyle(canvas);
      if (cs.width === `${canvas.width}px` && cs.height === `${canvas.height}px`) {
        canvas.style.width = cs.width; canvas.style.height = cs.height;
      }
    }

    function size() {
      const r = canvas.getBoundingClientRect();
      p.dpr = Math.min(2, root.devicePixelRatio || 1); p.w = r.width; p.h = r.height;
      canvas.width = Math.round(r.width * p.dpr); canvas.height = Math.round(r.height * p.dpr);
      dirty = true;
    }
    function setMood(name) {
      const next = ALIASES[name] ?? name;
      if (!MOODS[next]) throw new Error(`Unknown mood: ${name}`);
      if (next === 'corrected' && mood !== 'corrected') correctedAt = performance.now() / 1000;
      mood = next; dirty = true;
      if (reduced) snapToMood(); // jump straight to the end state
    }
    const onMove = (e) => { const r = canvas.getBoundingClientRect(); p.x = e.clientX - r.left; p.y = e.clientY - r.top; p.on = true; };
    const onLeave = () => { p.on = false; };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerenter', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    // ResizeObserver is missing in some test DOMs (jsdom); the loop re-measures on its own if it is.
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null;
    ro?.observe(canvas); size();
    // Don't burn frames while the orb is off-screen.
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; }) : null;
    io?.observe(canvas);

    function ease() {
      const m = MOODS[mood];
      // Gentle on purpose: green fades in over ~1.5 s; spikes grow out over ~0.5 s and melt back a little slower.
      const k = m.tint === GREEN ? .026 : .05;
      S.tint = mix(S.tint, m.tint, k); S.tw = lerp(S.tw, m.tw, k);
      S.spike = lerp(S.spike, m.spike, m.spike > S.spike ? .057 : .041);
      S.glow = lerp(S.glow, m.glow, .023);
    }
    const ring = (u) => { u = ((u % 1) + 1) % 1; const f = u * RING.length, i = f | 0; return mix(mix(RING[i], RING[(i + 1) % RING.length], f - i), S.tint, S.tw); };

    function draw() {
      if (!reduced) { p.hover = lerp(p.hover, p.on ? 1 : 0, .06); p.sx = lerp(p.sx, p.x, .12); p.sy = lerp(p.sy, p.y, .12); }
      const cx = p.w / 2, cy = p.h / 2, R = p.w * scale;
      const vx = (p.sx - cx) / R, vy = (p.sy - cy) / R, m = Math.hypot(vx, vy) || 0;
      let dir = m < 1 ? [vx, vy, Math.sqrt(1 - m * m)] : [vx / m, vy / m, 0];
      if (!dir.every(Number.isFinite)) dir = [0, 0, 1];
      const prox = .55 * p.hover * clamp(1.5 - m, 0, 1);
      const gl = S.glow, tc = performance.now() / 1000 - correctedAt;

      ctx.setTransform(p.dpr, 0, 0, p.dpr, 0, 0); ctx.clearRect(0, 0, p.w, p.h);
      const c1 = ring(t * .02), c2 = ring(t * .02 + .45);
      const g = ctx.createRadialGradient(cx, cy, R * .3, cx, cy, R * 1.9);
      g.addColorStop(0, rgba(c1, .16 * (1 + prox * .4 + gl * .45))); g.addColorStop(.45, rgba(c2, .07 * (1 + gl * .45))); g.addColorStop(1, rgba(c2, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, p.w, p.h);

      // Slow spin plus a slight tilt toward the pointer.
      const ry = t * .12 + vx * .1 * p.hover, rx = .35 + vy * .08 * p.hover;
      const ca = Math.cos(ry), sa = Math.sin(ry), cc = Math.cos(rx), sc = Math.sin(rx);
      // Dot count and size follow the drawn size, so small orbs don't turn to mush.
      const N = clamp(Math.round(R * R * .32), 260, 4200), P = sphere(N), SW = spikeWeights(N), ds = clamp(R / 140, .4, .85), sp = S.spike;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < N; i++) {
        const [x, y, z] = P[i];
        const x1 = x * ca + z * sa, z1 = -x * sa + z * ca, q1 = y * cc - z1 * sc, q2 = y * sc + z1 * cc;
        const w = prox * Math.pow(Math.max(0, x1 * dir[0] + q1 * dir[1] + q2 * dir[2]), 7);
        const [sw, axis] = SW[i], spk = sp * sw * (reduced ? 1 : .95 + .1 * Math.sin(t * 3.5 + axis * 2.3)); // slow sway
        // Light waves: on the front of the disc, from its centre (distance 0) to its rim (1).
        const wv = gl > .01 && !reduced ? gl * (q2 > 0 ? 1 : .35) * waveGlow(Math.hypot(x1, q1), tc) : 0;
        const r = 1 + .22 * w + SPIKE_HEIGHT * spk + .004 * wv; // no wobble: the body stays a sphere
        const persp = 1 / (1 - q2 * r * .22);
        const sx = cx + x1 * r * R * persp, sy = cy + q1 * r * R * persp;
        const depth = (q2 + 1) / 2, rim = 1 - Math.abs(q2);
        let col = ring(.12 + Math.atan2(q1, x1) / (2 * Math.PI) * .9 + x * .12 + t * .015);
        col = mix(col, [168, 140, 255], (1 - rim) * .55 * depth * (1 - .9 * gl));
        col = mix(col, [255, 255, 255], w * .5);
        if (spk > .01) col = mix(col, [255, 140, 130], Math.min(1, spk * 2));
        if (wv > .01) col = mix(col, WAVE, Math.min(1, wv));
        const a = (.05 + .75 * depth ** 1.6) * (.75 + .35 * rim) + w * .45 + spk * .6 + wv * .5 * (.4 + .6 * depth);
        ctx.fillStyle = rgba(col, Math.min(1, a));
        ctx.beginPath(); ctx.arc(sx, sy, (.35 + .62 * depth + w * .8 + wv * .9) * ds + .25, 0, 6.2832); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    function loop(now) {
      raf = requestAnimationFrame(loop); // schedule first, so one bad frame never stops the animation
      const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
      if (!visible) return;
      // Inline viewers can lay the canvas out after load: wait until it has a real size.
      if (!(p.w > 10) || canvas.width !== Math.round(p.w * p.dpr)) { size(); if (!(p.w > 10)) return; }
      if (!p.started) { p.started = true; p.x = p.sx = p.w / 2; p.y = p.sy = p.h / 2; }
      if (!reduced) { t += dt; ease(); } else if (!dirty) return; // still frame: nothing changed, don't redraw
      dirty = false;
      try { draw(); } catch (e) { console.error('VitruvianOrb', e); }
    }
    if (opts.mood) setMood(opts.mood);
    raf = requestAnimationFrame(loop);

    return {
      setMood,
      get mood() { return mood; },
      destroy() {
        cancelAnimationFrame(raf); ro?.disconnect(); io?.disconnect();
        mq?.removeEventListener?.('change', onMotionPref);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerenter', onMove);
        canvas.removeEventListener('pointerleave', onLeave);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); // leave a clean canvas for reuse
      },
    };
  }

  root.VitruvianOrb = { create, MOODS: Object.keys(MOODS) };
})(typeof window !== 'undefined' ? window : globalThis);
