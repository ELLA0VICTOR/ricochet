/* Original art for the Ricochet landing page: a painted dusk sky for the hero
   and a halftone mountain scene with a skipping ball for the footer.
   Everything is drawn at runtime; no image files are used. */
{
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Small seeded random so the sky looks the same on every load.
  const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ---------- hero: painted dusk sky ---------- */
  const heroArt = document.getElementById('heroArt');
  const hero = heroArt && heroArt.parentElement;

  function cloudPath(r, cx, cy, w, h, lumps) {
    // A soft cloud silhouette: a run of overlapping ellipses along a slanted base.
    let d = '';
    for (let i = 0; i < lumps; i++) {
      const t = i / (lumps - 1 || 1);
      const x = cx - w / 2 + t * w + (r() - .5) * w * .08;
      const peak = Math.sin(t * Math.PI);
      const ry = h * (.35 + .65 * peak) * (.7 + r() * .5);
      const rx = (w / lumps) * (1.1 + r() * .9);
      const y = cy - ry * .35 + (r() - .5) * h * .2;
      d += `M${x - rx},${y}a${rx},${ry} 0 1,0 ${rx * 2},0a${rx},${ry} 0 1,0 ${-rx * 2},0`;
    }
    return d;
  }

  function streakPath(r, x, y, len, thick, tilt) {
    // Long wispy streaks like brush strokes, tilted up to the right.
    const pts = [];
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push([x + t * len, y - t * len * tilt + Math.sin(t * 6 + r() * 2) * thick * .3]);
    }
    let top = `M${pts[0][0]},${pts[0][1]}`;
    let bot = '';
    pts.forEach(([px, py], i) => {
      const k = Math.sin((i / n) * Math.PI) * thick * (.6 + r() * .6);
      top += `L${px},${py - k}`;
      bot = `L${px},${py + k * .5}` + bot;
    });
    return top + bot + 'Z';
  }

  function ridge(r, w, base, amp, step, rough) {
    let d = `M0,${base}`;
    let y = base;
    for (let x = 0; x <= w + step; x += step) {
      y += (r() - .5) * rough;
      y = Math.max(base - amp, Math.min(base + amp * .2, y + (base - amp * .4 - y) * .04));
      d += `L${x},${y.toFixed(1)}`;
    }
    return d;
  }

  function drawHero() {
    if (!hero) return;
    const w = hero.clientWidth, h = hero.clientHeight;
    const r = rng(91);
    const skyH = h - Math.min(520, h * .34);
    let stars = '';
    for (let i = 0; i < Math.round(w * h / 5200); i++) {
      const s = r() < .08 ? 1.6 : .5 + r() * .8;
      stars += `<circle cx="${(r() * w).toFixed(0)}" cy="${(r() * skyH).toFixed(0)}" r="${s.toFixed(2)}" opacity="${(.25 + r() * .6).toFixed(2)}"/>`;
    }
    let clouds = '', strokes = '';
    const fills = ['#4c4059', '#57455f', '#433a54', '#5d4a63'];
    // puffy banks low in the sky
    const banks = [[.12, .62, .38, .16], [.9, .55, .3, .14], [.5, .78, .5, .1], [.03, .32, .22, .08], [.82, .2, .26, .07]];
    banks.forEach(([fx, fy, fw, fh], i) => {
      const d = cloudPath(r, fx * w, fy * skyH, fw * w, fh * skyH, 7 + (i % 3));
      clouds += `<path d="${d}" fill="${fills[i % fills.length]}" opacity="${(.55 + r() * .3).toFixed(2)}"/>`;
      strokes += `<path d="${d}" />`;
    });
    // streaks
    for (let i = 0; i < 16; i++) {
      const x = r() * w * 1.1 - w * .1;
      const y = r() * skyH * .95;
      const len = w * (.12 + r() * .28);
      const d = streakPath(r, x, y, len, 10 + r() * 28, .12 + r() * .18);
      clouds += `<path d="${d}" fill="${fills[(i + 1) % fills.length]}" opacity="${(.4 + r() * .35).toFixed(2)}"/>`;
      if (i % 2 === 0) strokes += `<path d="${d}" />`;
    }
    const far = ridge(r, w, h - 300, 200, 26, 60);
    const mid = ridge(r, w, h - 220, 140, 20, 42);
    const near = ridge(r, w, h - 150, 70, 16, 26);
    // Each layer is drawn once into its own image, so the painted filters are
    // rasterised a single time and the drift is a cheap composited transform.
    const pad = 80, W2 = w + pad * 2;
    const defs = `<defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#1b2033"/><stop offset=".45" stop-color="#232740"/>
          <stop offset=".72" stop-color="#3a3350"/><stop offset=".86" stop-color="#6b4d63"/><stop offset="1" stop-color="#2c3238"/>
        </linearGradient>
        <filter id="paint" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency=".011 .02" numOctaves="3" seed="7"/>
          <feDisplacementMap in="SourceGraphic" scale="46"/>
        </filter>
        <filter id="ink" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="3"/>
          <feDisplacementMap in="SourceGraphic" scale="22"/>
        </filter>
        <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#13111c" stop-opacity="0"/><stop offset="1" stop-color="#1d2228" stop-opacity=".85"/></linearGradient>
      </defs>`;
    const layer = (vw, body, left, drift) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${vw}" height="${h}" viewBox="0 0 ${vw} ${h}">${defs}${body}</svg>`;
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      // Paint the SVG into a plain bitmap canvas once; the filters never run again.
      const c = document.createElement('canvas');
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      c.width = Math.round(vw * dpr); c.height = Math.round(h * dpr);
      c.style.cssText = `position:absolute;top:0;left:${left}px;width:${vw}px;height:${h}px;pointer-events:none;${drift ? 'will-change:transform;' : ''}`;
      const img = new Image();
      img.onload = () => { c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); };
      img.src = url;
      return c;
    };
    const base = layer(w, `<rect width="${w}" height="${h}" fill="url(#sky)"/><g fill="#fff">${stars}</g>`, 0, false);
    const cl = layer(W2, `<g transform="translate(${pad},0)" filter="url(#paint)">${clouds}</g>`, -pad, true);
    const st = layer(W2, `<g transform="translate(${pad},0)" filter="url(#ink)" fill="none" stroke="#2a2438" stroke-width="2" opacity=".55">${strokes}</g>`, -pad, true);
    const land = layer(w, `<path d="${far}L${w},${h}L0,${h}Z" fill="#5b4461" filter="url(#paint)" opacity=".9"/>
      <path d="${mid}L${w},${h}L0,${h}Z" fill="#433a4f" filter="url(#paint)"/>
      <path d="${near}L${w},${h}L0,${h}Z" fill="#2d3539"/>
      <rect y="${h - 260}" width="${w}" height="260" fill="url(#haze)"/>`, 0, false);
    heroArt.replaceChildren(base, cl, st, land);
    if (!reduce) {
      [cl, st].forEach((g, i) => {
        g.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${i ? -28 : 36}px)` }],
          { duration: 38000 + i * 9000, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' });
      });
    }
  }

  /* ---------- footer: halftone scene ---------- */
  const ht = document.getElementById('halftone');
  const ballC = document.getElementById('ballCanvas');
  let scene = null;

  function luminanceScene(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const r = rng(5);
    const groundY = h * .78;
    // far mountains
    const mtn = (base, amp, shade, rough) => {
      g.beginPath(); g.moveTo(0, h);
      let y = base;
      for (let x = 0; x <= w + 10; x += 8) {
        y += (r() - .5) * rough;
        y += (base - amp * .5 - y) * .03;
        g.lineTo(x, Math.min(base, y));
      }
      g.lineTo(w, h); g.closePath();
      const grd = g.createLinearGradient(0, base - amp, 0, base + 40);
      grd.addColorStop(0, `rgba(255,255,255,${shade})`);
      grd.addColorStop(1, `rgba(255,255,255,${shade * .35})`);
      g.fillStyle = grd; g.fill();
    };
    mtn(h * .5, h * .34, .5, 34);
    mtn(h * .62, h * .22, .34, 24);
    // wordmark
    const fs = Math.min(w * .17, h * .36);
    g.font = `600 ${fs}px Inter, system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(255,255,255,.74)';
    g.fillText('Ricochet', w / 2, h * .64);
    // ground band
    const gg = g.createLinearGradient(0, groundY - 10, 0, h);
    gg.addColorStop(0, 'rgba(255,255,255,.4)');
    gg.addColorStop(.2, 'rgba(255,255,255,.22)');
    gg.addColorStop(1, 'rgba(255,255,255,.08)');
    g.fillStyle = gg; g.fillRect(0, groundY, w, h - groundY);
    // darken towards the bottom so the footer cards sit on calm ground
    const fade = g.createLinearGradient(0, h * .82, 0, h);
    fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,.85)');
    g.fillStyle = fade; g.fillRect(0, 0, w, h);
    return { lum: g.getImageData(0, 0, w, h).data, groundY, fs };
  }

  function halftone(ctx, lum, w, h, cell, color) {
    ctx.fillStyle = color;
    for (let y = cell / 2, row = 0; y < h; y += cell, row++) {
      for (let x = (row % 2 ? cell : cell / 2); x < w; x += cell) {
        const v = lum[((y | 0) * w + (x | 0)) * 4] / 255;
        if (v < .04) continue;
        const rad = Math.sqrt(v) * cell * .52;
        ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.2832); ctx.fill();
      }
    }
  }

  function drawScene() {
    if (!ht) return;
    const w = ht.clientWidth, h = ht.clientHeight;
    if (!w || !h) return;
    ht.width = w; ht.height = h; ballC.width = w; ballC.height = h;
    const ctx = ht.getContext('2d');
    ctx.fillStyle = '#13111c'; ctx.fillRect(0, 0, w, h);
    // perspective ceiling grid
    ctx.strokeStyle = 'rgba(120,110,160,.12)'; ctx.lineWidth = 1;
    const vy = h * .34, cx = w / 2;
    for (let i = -14; i <= 14; i++) { ctx.beginPath(); ctx.moveTo(cx + i * w * .08, 0); ctx.lineTo(cx + i * w * .012, vy); ctx.stroke(); }
    for (let j = 0; j < 7; j++) { const y = vy * Math.pow(j / 7, 1.8); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    const glow = ctx.createRadialGradient(cx, 0, 0, cx, 0, w * .35);
    glow.addColorStop(0, 'rgba(138,67,225,.16)'); glow.addColorStop(1, 'rgba(138,67,225,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, vy);
    const { lum, groundY, fs } = luminanceScene(w, h);
    const cell = w < 700 ? 3.2 : 4.2;
    halftone(ctx, lum, w, h, cell, 'rgba(150,140,185,.9)');
    // cloud sprite (halftone), drifts across the top of the mountains
    const cw = Math.round(w * .5), chh = Math.round(h * .22);
    const cc = document.createElement('canvas'); cc.width = cw; cc.height = chh;
    const cg = cc.getContext('2d');
    const lc = document.createElement('canvas'); lc.width = cw; lc.height = chh;
    const lg = lc.getContext('2d');
    const r = rng(11);
    lg.fillStyle = '#000'; lg.fillRect(0, 0, cw, chh);
    for (let i = 0; i < 26; i++) {
      const x = cw * (.1 + r() * .8), y = chh * (.45 + (r() - .5) * .4), rr = chh * (.12 + r() * .22);
      const gr = lg.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, 'rgba(255,255,255,.42)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      lg.fillStyle = gr; lg.beginPath(); lg.arc(x, y, rr, 0, 6.2832); lg.fill();
    }
    halftone(cg, lg.getImageData(0, 0, cw, chh).data, cw, chh, cell, 'rgba(170,160,205,.75)');
    scene = { w, h, groundY, cell, cloud: cc, fs, t0: performance.now() };
    if (reduce) frame(performance.now() + 9000, true);
  }

  function frame(now, once) {
    if (!scene) return;
    const { w, h, groundY, cell, cloud } = scene;
    const g = ballC.getContext('2d');
    g.clearRect(0, 0, w, h);
    const t = (now - scene.t0) / 1000;
    // cloud drift
    const cx = ((t * 18) % (w + cloud.width)) - cloud.width;
    g.drawImage(cloud, cx, h * .16);
    // skipping ball: ricochets off the ground in shrinking hops, then loops
    const period = 9, span = w + 200;
    const p = (t % period) / period;
    const trail = [];
    const pos = q => {
      const x = -100 + q * span;
      const hops = [.0, .24, .44, .6, .73, .83, .91, 1];
      let k = 0; while (k < hops.length - 2 && q > hops[k + 1]) k++;
      const a = hops[k], b = hops[k + 1];
      const u = (q - a) / (b - a);
      const height = h * .34 * Math.pow(.62, k);
      return [x, groundY - 10 - 4 * height * u * (1 - u)];
    };
    for (let i = 0; i < 46; i++) {
      const q = p - i * .006;
      if (q < 0) break;
      trail.push(pos(q));
    }
    trail.forEach(([x, y], i) => {
      const a = 1 - i / trail.length;
      g.fillStyle = `rgba(201,168,255,${(a * .8).toFixed(3)})`;
      g.beginPath(); g.arc(x, y, Math.max(.6, cell * .45 * a), 0, 6.2832); g.fill();
    });
    const [bx, by] = pos(p);
    // ball as a halftone disc
    const R = Math.max(10, w * .009);
    g.fillStyle = 'rgba(235,228,255,.95)';
    for (let yy = -R; yy <= R; yy += cell) for (let xx = -R; xx <= R; xx += cell) {
      const d = Math.hypot(xx, yy) / R;
      if (d > 1) continue;
      g.beginPath(); g.arc(bx + xx, by + yy, cell * .5 * (1 - d * .5), 0, 6.2832); g.fill();
    }
    // shadow on the ground
    const sh = 1 - Math.min(1, (groundY - by) / (h * .34));
    g.fillStyle = `rgba(0,0,0,${(.35 * sh).toFixed(2)})`;
    g.beginPath(); g.ellipse(bx, groundY + 4, R * 1.4, R * .35, 0, 0, 6.2832); g.fill();
    if (!once) raf = requestAnimationFrame(frame);
  }

  let raf = 0, sceneVisible = false;
  if (ht) {
    new IntersectionObserver(es => {
      sceneVisible = es[0].isIntersecting;
      cancelAnimationFrame(raf);
      if (sceneVisible && !reduce) raf = requestAnimationFrame(frame);
    }).observe(ht);
  }

  let rt = 0;
  const redraw = () => { drawHero(); drawScene(); };
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(redraw, 200); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw); else addEventListener('load', redraw);
  redraw();
}
