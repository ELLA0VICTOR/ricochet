/* Original art for the Ricochet landing page: a painted dusk sky for the hero
   and a halftone mountain scene with a skipping ball for the footer.
   The sky layers are generated from the reference SVGs by site-reference/render-hero.cjs. */
{
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Small seeded random so the sky looks the same on every load.
  const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ---------- hero: painted dusk sky ---------- */
  const heroArt = document.getElementById('heroArt');
  const hero = heroArt && heroArt.parentElement;

  const widths = [390, 768, 1440, 1920, 2560];
  let heroWidth = 0, heroVisible = true;
  function drawHero() {
    const width = widths.reduce((best, next) => Math.abs(next - innerWidth) < Math.abs(best - innerWidth) ? next : best);
    if (width === heroWidth) return;
    heroWidth = width;
    const layers = ['stars', 'cloud', 'ink', 'land'].map((name, i) => {
      const c = document.createElement('canvas');
      const moving = i === 1 || i === 2;
      c.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none';
      const img = new Image();
      img.onload = () => {
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        if (moving) {
          const span = c.width - 160;
          c.style.left = `${-8000 / span}%`;
          c.style.width = `${c.width / span * 100}%`;
        }
        c.getContext('2d').drawImage(img, 0, 0);
        if (moving && !reduce && c.isConnected) {
          const animation = c.animate([{ transform: 'translateX(0)' }, { transform: i === 1 ? 'translateX(36px)' : 'translateX(-28px)' }],
            { duration: i === 1 ? 38000 : 47000, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' });
          if (!heroVisible) animation.pause();
        }
      };
      img.src = `/assets/sky-${width}-${name}.v1.webp`;
      return c;
    });
    heroArt.replaceChildren(...layers);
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
    if (reduce) frame(scene.t0 + 4500, true);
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
  function refreshScene() {
    if (!sceneVisible) return;
    if (!scene || scene.w !== ht.clientWidth || scene.h !== ht.clientHeight) drawScene();
    cancelAnimationFrame(raf);
    if (!reduce) raf = requestAnimationFrame(frame);
  }
  if (ht) {
    new IntersectionObserver(es => {
      sceneVisible = es[0].isIntersecting;
      cancelAnimationFrame(raf);
      refreshScene();
    }).observe(ht);
  }
  if (hero) {
    new IntersectionObserver(([entry]) => {
      heroVisible = entry.isIntersecting;
      for (const animation of heroArt.getAnimations({ subtree: true })) {
        if (heroVisible) animation.play(); else animation.pause();
      }
    }).observe(heroArt);
    addEventListener('resize', drawHero, { passive: true });
    drawHero();
  }
  addEventListener('resize', refreshScene);
}
