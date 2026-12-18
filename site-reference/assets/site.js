/* Ricochet landing reference: every animation on the page.
   All output lines are copied from the Ricochet README, RESULTS.md, the real
   adapters and the real exported spec. Nothing here talks to a network. */
(function () {
  'use strict';
  var RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var el = function (tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };

  /* Run fn while el is on screen; stop() when it leaves. */
  function whileVisible(node, start, stop, margin) {
    if (!node) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) start(); else if (stop) stop(); });
    }, { rootMargin: margin || '0px' });
    io.observe(node);
  }

  /* A cancellable schedule. Under reduced motion every step runs at once. */
  function Timeline() { this.ids = []; }
  Timeline.prototype.at = function (ms, fn) {
    if (RM) { fn(); return; }
    this.ids.push(setTimeout(fn, ms));
  };
  Timeline.prototype.clear = function () { this.ids.forEach(clearTimeout); this.ids = []; };

  /* A mouse pointer that glides between real elements of a console and clicks them.
     Positions are measured from the live layout at the moment of each move. */
  function Pointer(box) {
    var c = el('div', 'cursor', '<svg viewBox="0 0 15 17" aria-hidden="true"><path d="M1.5 1.2v12.6l3.3-3.1 2.4 5.3 2.3-1-2.3-5.2h4.6z" fill="#fff" stroke="#111018" stroke-width="1.1" stroke-linejoin="round"/></svg><span class="ring"></span>');
    c.setAttribute('aria-hidden', 'true');
    if (!RM) box.appendChild(c);
    var x = null, y = null;
    function aim(t, fx, fy) {
      var b = box.getBoundingClientRect(), r = t.getBoundingClientRect();
      return [r.left - b.left + r.width * (fx == null ? 0.5 : fx), r.top - b.top + r.height * (fy == null ? 0.5 : fy)];
    }
    return {
      move: function (t, fx, fy, dur) {
        if (RM || !t || !t.getClientRects().length) return;
        var p = aim(t, fx, fy);
        if (x === null) {
          var b = box.getBoundingClientRect();
          c.style.transitionDuration = '0s,0s';
          c.style.transform = 'translate(' + (b.width * 0.72) + 'px,' + (b.height * 0.86) + 'px)';
          void c.offsetWidth; x = b.width * 0.72; y = b.height * 0.86;
        }
        var d = dur || clamp(360 + Math.hypot(p[0] - x, p[1] - y) * 0.6, 420, 1050);
        c.style.transitionDuration = d + 'ms,.3s';
        c.style.transform = 'translate(' + p[0] + 'px,' + p[1] + 'px)';
        c.classList.add('on'); x = p[0]; y = p[1];
      },
      press: function (t) {
        if (RM) return;
        c.classList.remove('press'); void c.offsetWidth; c.classList.add('press');
        if (t) { t.classList.add('pressed'); setTimeout(function () { t.classList.remove('pressed'); }, 170); }
        setTimeout(function () { c.classList.remove('press'); }, 560);
      },
      hide: function () { c.classList.remove('on'); }
    };
  }

  /* ---------- nav, reveal ---------- */
  var nav = $('#nav');
  function onScrollNav() { if (nav) nav.classList.toggle('scrolled', window.scrollY > 8); }
  window.addEventListener('scroll', onScrollNav, { passive: true }); onScrollNav();

  if (RM) $$('.rv').forEach(function (n) { n.classList.add('in'); });
  else {
    var rio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    $$('.rv').forEach(function (n) { rio.observe(n); });
  }

  /* ---------- hero story console ---------- */
  (function hero() {
    var story = $('#story'); if (!story) return;
    var log = $('#log'), typed = $('#typed'), send = $('#send'), title = $('#storyTitle');
    var flow = $('#flow'), wires = $('#wires'), cut = $('#cut'), cnt = $('#cnt');
    var reportRows = $('#reportRows'), specCode = $('#specCode'), specTerm = $('#specTerm');
    var tabs = $$('#storyTabs button'), paneTabs = $$('#paneTabs span');
    var nodes = { browser: $('#n-browser'), store: $('#n-store'), obs: $('#n-obs'), adapter: $('#n-adapter') };
    var tl = new Timeline(), cur = 0, D = 10500, fillAnim = null, visible = false, waiting = false;
    var PH = typed.textContent, inputBox = $('.c-input', story);
    var ptr = Pointer(story), hovered = null;
    function point(at, t, fx, fy) { tl.at(at, function () { ptr.move(typeof t === 'function' ? t() : t, fx, fy); }); }
    function click(at, t, fn) { tl.at(at, function () { ptr.press(typeof t === 'function' ? t() : t); if (fn) fn(); }); }
    function hover(at, k) { tl.at(at, function () { if (hovered) hovered.classList.remove('hov'); if (typeof k === 'function') k = k(); hovered = k ? (nodes[k] || k) : null; if (hovered) hovered.classList.add('hov'); }); }

    function setPane(v) {
      paneTabs.forEach(function (t) { t.classList.toggle('on', t.dataset.v === v); });
      $$('.pane-view', story).forEach(function (p) { p.classList.toggle('on', p.dataset.v === v); });
    }
    function show(k, on) { nodes[k].classList.toggle('hide', on === false); }
    function state(k, text, dot) {
      $('.st', nodes[k]).textContent = text;
      var d = $('.dot', nodes[k]); d.className = 'dot' + (dot ? ' ' + dot : '');
      nodes[k].classList.toggle('flash', dot === 'bad');
      nodes[k].classList.toggle('good', dot === 'good');
      if (dot === 'good') d.className = 'dot';
    }
    function box(k) { var n = nodes[k]; return { x: n.offsetLeft, y: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight }; }
    function edge(a, b) {
      var A = box(a), B = box(b);
      if (Math.abs(A.y - B.y) < 20) {
        return A.x < B.x ? [A.x + A.w, A.y + A.h / 2, B.x, B.y + B.h / 2] : [A.x, A.y + A.h / 2, B.x + B.w, B.y + B.h / 2];
      }
      return A.y < B.y ? [A.x + A.w / 2, A.y + A.h, B.x + B.w / 2, B.y] : [A.x + A.w / 2, A.y, B.x + B.w / 2, B.y + B.h];
    }
    function drawWires() {
      var pairs = [['adapter', 'browser'], ['browser', 'store'], ['store', 'obs']];
      wires.innerHTML = pairs.filter(function (p) {
        return !nodes[p[0]].classList.contains('hide') && !nodes[p[1]].classList.contains('hide');
      }).map(function (p) {
        var e = edge(p[0], p[1]);
        return '<path class="wire" d="M' + e[0] + ' ' + e[1] + ' L' + e[2] + ' ' + e[3] + '"/>';
      }).join('');
    }
    function packet(a, b, cls, dur, cutAt) {
      if (RM) return;
      var e = edge(a, b), p = el('div', 'packet' + (cls ? ' ' + cls : ''));
      flow.appendChild(p);
      var end = cutAt ? [e[0] + (e[2] - e[0]) * cutAt, e[1] + (e[3] - e[1]) * cutAt] : [e[2], e[3]];
      var anim = p.animate([
        { transform: 'translate(' + (e[0] - 4) + 'px,' + (e[1] - 4) + 'px)' },
        { transform: 'translate(' + (end[0] - 4) + 'px,' + (end[1] - 4) + 'px)' }
      ], { duration: dur || 700, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
      anim.onfinish = function () {
        if (cutAt) {
          p.classList.add('cut');
          cut.style.left = end[0] + 'px'; cut.style.top = end[1] + 'px'; cut.classList.add('on');
          p.animate([{ opacity: 1 }, { opacity: 0, transform: 'translate(' + (end[0] - 4) + 'px,' + (end[1] + 10) + 'px) scale(.4)' }], { duration: 500, fill: 'forwards' }).onfinish = function () { p.remove(); };
        } else p.remove();
      };
    }
    function trim() { while (log.children.length > 16) log.removeChild(log.firstChild); }
    function add(node) { node.classList.add('fade-in'); log.appendChild(node); trim(); return node; }
    function step(text) { return add(el('div', 'step run', '<i></i><span>' + text + '</span>')); }
    function done(s, ok) { s.classList.remove('run'); s.classList.add(ok === false ? 'bad' : 'ok'); }
    function line(tag, cls, text) { return add(el('div', 'step ' + (cls === 'bad' ? 'bad' : 'ok'), '<i></i><span><code>' + esc(text) + '</code></span>')); }
    function result(t, sub, tag, cls) {
      return add(el('div', 'result', '<b>' + (tag ? '<span class="tag ' + (cls || 'pu') + '">' + tag + '</span>' : '') + t + '</b><span>' + esc(sub) + '</span>'));
    }
    function count(n) { cnt.textContent = 'saved ' + n; }
    function type(text, start, dur) {
      point(start - 640, typed, 0.18, 0.5);
      click(start - 120, null, function () { inputBox.classList.add('focus'); });
      tl.at(start, function () { typed.classList.remove('ph'); typed.textContent = ''; });
      var n = text.length, d = dur || Math.min(1800, n * 28);
      for (var i = 1; i <= n; i++) (function (i) { tl.at(start + d * i / n, function () { typed.textContent = text.slice(0, i); }); })(i);
      tl.at(start + d + 60, function () { send.classList.add('go'); ptr.move(send, 0.45, 0.55, 380); });
      click(start + d + 470, send);
      tl.at(start + d + 640, function () {
        send.classList.remove('go'); inputBox.classList.remove('focus'); typed.classList.add('ph'); typed.textContent = PH;
        add(el('div', 'msg-user', esc(text)));
      });
      return start + d + 640;
    }

    function reset(i) {
      tl.clear(); log.innerHTML = ''; typed.classList.add('ph'); typed.textContent = PH; send.classList.remove('go');
      inputBox.classList.remove('focus'); if (hovered) { hovered.classList.remove('hov'); hovered = null; }
      $$('.packet', flow).forEach(function (p) { p.remove(); });
      cut.classList.remove('on'); setPane('flow');
      var all = i > 0;
      Object.keys(nodes).forEach(function (k) { show(k, all); });
      state('browser', 'Idle'); state('store', 'Online'); state('obs', 'Read-only'); state('adapter', 'expected 1');
      count(0); reportRows.innerHTML = ''; specCode.innerHTML = ''; specTerm.innerHTML = '';
      requestAnimationFrame(drawWires);
    }

    var SCENES = [
      function scan() {
        title.textContent = 'Scan the store checkout';
        var t = type('npx ricochet scan --adapter adapters/store-checkout.json', 700);
        point(t + 950, function () { return nodes.store; }, 0.62, 0.4); hover(t + 1700, 'store');
        var s1, s2;
        tl.at(t + 200, function () { show('adapter'); s1 = step('Reading <code>adapters/store-checkout.json</code>'); drawWires(); });
        tl.at(t + 600, function () { show('browser'); show('store'); drawWires(); });
        tl.at(t + 900, function () { show('obs'); drawWires(); });
        tl.at(t + 1200, function () { done(s1); s2 = step('Running 4 scenarios through the real page'); state('browser', 'Running', 'wait'); });
        var out = [
          ['PASS', 'ok', 'baseline: PASS (expected 1, observed 1)', 1],
          ['FAIL', 'bad', 'lost-ack: FAIL (expected 1, observed 2)', 2],
          ['PASS', 'ok', 'slow-ack: PASS (expected 1, observed 1)', 1],
          ['PASS', 'ok', 'intent-twice: PASS (expected 2, observed 2)', 2]
        ];
        out.forEach(function (o, k) {
          var at = t + 1700 + k * 1150;
          tl.at(at, function () { count(0); packet('browser', 'store', '', 600); });
          tl.at(at + 650, function () { count(o[3]); packet('store', 'obs', 'reply', 450); });
          tl.at(at + 1000, function () { line(o[0], o[1], o[2]); state('obs', o[1] === 'bad' ? 'observed 2' : 'Read-only', o[1] === 'bad' ? 'bad' : ''); });
        });
        point(t + 2850, function () { return nodes.obs; }, 0.7, 0.72); hover(t + 3500, 'obs');
        tl.at(t + 6400, function () { done(s2); state('browser', 'Done'); state('obs', 'Read-only'); });
        hover(t + 6500, null);
        tl.at(t + 6700, function () { var r = result('reports\\scan-store-checkout.html', '1 of 4 scenarios failed: lost-ack', 'Report', 'pu'); tl.at(250, function () { ptr.move(r, 0.4, 0.35); }); });
      },
      function drop() {
        title.textContent = 'Lost-ack: drop the reply';
        var t = type('npx ricochet run --adapter adapters/store-checkout.json --scenario lost-ack', 700);
        var s1, s2, s3;
        point(t - 260, function () { return nodes.browser; }, 0.66, 0.68); hover(t + 100, 'browser');
        click(t + 190, function () { return nodes.browser; });
        tl.at(t + 200, function () { s1 = step('Click <code>[data-testid=place-order]</code>'); state('browser', 'Placing order', 'wait'); packet('browser', 'store', '', 800); });
        tl.at(t + 1100, function () { done(s1); s2 = step('<code>route.fetch()</code> reached POST /api/orders'); state('store', 'Order saved', 'good'); });
        tl.at(t + 1700, function () { packet('store', 'obs', 'reply', 600); });
        tl.at(t + 2350, function () { count(1); done(s2); s3 = step('Observer read before the reply: <code>orders.length = 1</code>'); });
        tl.at(t + 3200, function () { done(s3); var s = step("<code>route.abort('connectionreset')</code>"); packet('store', 'browser', 'reply', 900, 0.5); tl.at(950, function () { done(s, false); }); });
        point(t + 1300, function () { return nodes.store; }, 0.6, 0.62); hover(t + 1900, 'store');
        tl.at(t + 4300, function () { state('browser', 'Network error', 'bad'); });
        point(t + 3900, function () { return nodes.browser; }, 0.58, 0.72); hover(t + 4400, 'browser');
        tl.at(t + 5000, function () { result('The page shows an error', 'The order is already saved: saved 1', 'Saved 1', 'ok'); });
      },
      function retry() {
        title.textContent = 'Retry the way a person would';
        count(1); state('browser', 'Network error', 'bad'); state('store', 'Order saved', 'good');
        var s0 = step('The checkout page shows an error'); done(s0, false);
        var s1, s2;
        point(0, function () { return nodes.browser; }, 0.66, 0.68); hover(600, 'browser');
        click(1000, function () { return nodes.browser; });
        tl.at(1000, function () { s1 = step('Retry: click <code>[data-testid=place-order]</code> again'); state('browser', 'Retrying', 'wait'); });
        point(2300, function () { return nodes.obs; }, 0.72, 0.72); hover(2900, 'obs');
        tl.at(1400, function () { packet('browser', 'store', '', 800); });
        tl.at(2300, function () { done(s1); s2 = step('The store accepted a second POST /api/orders'); state('store', 'Saved again', 'bad'); packet('store', 'obs', 'reply', 600); });
        tl.at(3000, function () { count(2); state('obs', 'observed 2', 'bad'); done(s2, false); packet('store', 'browser', 'reply', 800); });
        tl.at(3900, function () { state('browser', 'Order placed'); });
        tl.at(4600, function () { line('FAIL', 'bad', 'lost-ack: FAIL (expected 1, observed 2) rc-d9526ac8-5e8e-4626-838d-d97d960ac9a5'); });
        tl.at(5600, function () { result('One checkout, two saved orders', 'retry path: click again', 'FAIL', 'bad'); });
      },
      function observe() {
        title.textContent = 'Read the verdicts';
        var s1;
        point(0, paneTabs[1]);
        click(620, paneTabs[1], function () { setPane('report'); s1 = step('Opening <code>reports/scan-store-checkout.html</code>'); });
        var rows = [
          ['baseline', 'PASS', 1, 1], ['lost-ack', 'FAIL', 1, 2], ['slow-ack', 'PASS', 1, 1], ['intent-twice', 'PASS', 2, 2]
        ];
        rows.forEach(function (r, k) {
          tl.at(1200 + k * 900, function () {
            var bad = r[1] === 'FAIL';
            var tr = el('tr', 'fade-in', '<td>' + r[0] + '</td><td><span class="tag ' + (bad ? 'bad' : 'ok') + '">' + r[1] + '</span></td><td>' + r[2] + '</td><td>' + r[3] +
              '</td><td><div class="bar"><i' + (bad ? ' class="bad"' : '') + '></i></div></td>');
            reportRows.appendChild(tr);
            var bar = $('i', tr);
            requestAnimationFrame(function () { requestAnimationFrame(function () { bar.style.width = (r[3] / 2 * 100) + '%'; }); });
          });
        });
        point(2300, function () { return reportRows.children[1] || reportRows; }, 0.3, 0.55);
        hover(2700, function () { return reportRows.children[1]; });
        tl.at(4900, function () { done(s1); step('Verdicts come from <code>orders.length</code>, not the page'); });
        tl.at(6100, function () { result('Saved state decides the verdict', 'PASS, FAIL, FLAKY or UNVERIFIED', 'Observer', 'pu'); });
      },
      function exportSpec() {
        title.textContent = 'Export a failing spec';
        point(0, paneTabs[2]);
        click(560, paneTabs[2], function () { setPane('spec'); });
        var t = type('npx ricochet export rc-fbe34f3b-1fea-4c27-bd51-4b6bc3ac2d41 --out exported/', 1300);
        var code = [
          '<span class="c">// Generated by Ricochet from run rc-fbe34f3b-... (lost-ack)</span>',
          '<span class="k">import</span> { test, expect } <span class="k">from</span> <span class="s">\'@playwright/test\'</span>;',
          '',
          'test(<span class="s">"lost confirmation + retry must not create a second order"</span>, <span class="k">async</span> ({ page }) => {',
          '  <span class="k">await</span> route.fetch({ headers, maxRedirects: <span class="n">0</span> });',
          '  <span class="k">const</span> after = <span class="k">await</span> observe();',
          '  <span class="k">return</span> route.abort(<span class="s">\'connectionreset\'</span>);',
          '  <span class="c">// ...retry: click [data-testid=place-order]</span>',
          '  <span class="k">const</span> count = <span class="k">await</span> observe();',
          '  expect(count).toBe(<span class="n">1</span>);',
          '});'
        ];
        tl.at(t + 200, function () { add(el('div', 'step ok', '<i></i><span><code>exported\\store-checkout-lost-ack.spec.ts</code></span>')); });
        code.forEach(function (c, k) { tl.at(t + 500 + k * 180, function () { specCode.innerHTML += c + '\n'; }); });
        var t2 = t + 500 + code.length * 180 + 200;
        tl.at(t2, function () { step('npx playwright test exported/store-checkout-lost-ack.spec.ts'); });
        var term = [
          ['dim', 'Commit observed before abort: true (orders=1)'],
          ['', 'Saved results: 2'],
          ['grn', '    Expected: 1'],
          ['red', '    Received: 2'],
          ['red', '  1 failed']
        ];
        term.forEach(function (r, k) { tl.at(t2 + 600 + k * 260, function () { specTerm.innerHTML += '<div class="' + r[0] + '">' + esc(r[1]) + '</div>'; }); });
        point(t2 + 700, specTerm, 0.3, 0.7);
        tl.at(t2 + 2200, function () { result('A standalone regression test', 'Imports only @playwright/test', 'Spec', 'pu'); });
      }
    ];

    function go(i, user) {
      cur = (i + SCENES.length) % SCENES.length;
      tabs.forEach(function (b, k) {
        b.setAttribute('aria-selected', k === cur ? 'true' : 'false');
        var f = $('.fill', b);
        if (k !== cur) { f.getAnimations && f.getAnimations().forEach(function (a) { a.cancel(); }); f.style.transform = k < cur ? 'scaleX(0)' : 'scaleX(0)'; }
      });
      reset(cur);
      SCENES[cur]();
      if (fillAnim) { fillAnim.cancel(); fillAnim = null; }
      if (RM) return;
      var fill = $('.fill', tabs[cur]);
      fillAnim = fill.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: D, easing: 'linear', fill: 'forwards' });
      fillAnim.onfinish = function () {
        fill.style.transform = 'scaleX(0)'; fillAnim.cancel(); fillAnim = null;
        if (visible && !document.hidden) go(cur + 1); else waiting = true;
      };
      if (!visible && !user) { fillAnim.pause(); }
    }
    tabs.forEach(function (b) { b.addEventListener('click', function () { go(+b.dataset.i, true); }); });
    paneTabs.forEach(function (t) { t.addEventListener('click', function () { setPane(t.dataset.v); }); });
    window.addEventListener('resize', function () { drawWires(); });
    var started = false;
    whileVisible(story, function () {
      visible = true;
      if (!started) { started = true; go(0); return; }
      if (fillAnim) fillAnim.play();
      if (waiting) { waiting = false; go(cur + 1); }
    }, function () { visible = false; if (fillAnim) fillAnim.pause(); });
    document.addEventListener('visibilitychange', function () {
      if (!fillAnim) return; if (document.hidden) fillAnim.pause(); else if (visible) fillAnim.play();
    });
  })();

  /* ---------- rail marker ---------- */
  (function rail() {
    var track = $('#track'), marker = $('#marker'), fill = $('#railFill'); if (!track) return;
    var secs = $$('.sec', track), stations = $$('.station', track);
    var MH = 98;
    function update() {
      var r = track.getBoundingClientRect(), mid = window.innerHeight * 0.45;
      var y = clamp(mid - r.top - MH / 2, 0, r.height - MH);
      marker.style.transform = 'translateY(' + y + 'px)';
      fill.style.height = (y + MH / 2) + 'px';
      var color = secs[0].dataset.color;
      secs.forEach(function (s) { if (s.getBoundingClientRect().top < mid) color = s.dataset.color; });
      marker.style.color = color;
      stations.forEach(function (st) { st.classList.toggle('on', st.getBoundingClientRect().top < mid + 4); });
    }
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  })();

  /* ---------- section 1: canvas console cycling adapters ---------- */
  (function canvasConsole() {
    var stage = $('#ccStage'); if (!stage) return;
    var svg = $('#ccWires'), name = $('#ccName'), env = $('#ccEnv'), act = $('#ccAct');
    var A = [
      { n: 'store-checkout', env: 'localhost:4100', page: ['checkout page', '/?customer={{runId}}'], op: 'POST /api/orders', obs: ['GET /__test/orders', 'orders.length'], retry: 'click again', v: ['lost-ack', 'FAIL (2)'], act: '4 scenarios · 1 FAIL' },
      { n: 'conduit-comment', env: '127.0.0.1:4300', page: ['article page', 'comment form'], op: 'POST /api/articles/*/comments', obs: ['GET /api/articles/{{slug}}/comments', 'comments'], retry: 'retype, post again', v: ['lost-ack + slow-ack', 'FAIL (2)'], act: '4 scenarios · 2 FAIL' },
      { n: 'conduit-article', env: '127.0.0.1:4300', page: ['editor', 'title, description, body'], op: 'POST /api/articles', obs: ['GET /api/articles?limit=100', 'articles'], retry: 'reload, refill, publish', v: ['lost-ack', 'FAIL (2), 10/10'], act: 'Moleculer + NeDB' },
      { n: 'express-article', env: '127.0.0.1:4301', page: ['editor', 'title, description, body'], op: 'POST /api/articles', obs: ['GET /api/articles?limit=100', 'articles'], retry: 'reload, refill, publish', v: ['lost-ack', 'FAIL (2), 10/10'], act: 'Express + Sequelize + SQLite' }
    ];
    var built = [], idx = 0, timer = null, pk = [];
    var cc = $('#canvasConsole'), ptr = Pointer(cc), scanBtn = $('.top-actions .pu', cc);
    function layout() {
      var W = stage.clientWidth, H = stage.clientHeight, wide = W > 640;
      var nw = wide ? 184 : 160;
      if (wide) return [[W * 0.05, H * 0.2], [W * 0.05 + nw + W * 0.07, H * 0.2], [W * 0.05 + nw + W * 0.07, H * 0.58], [W * 0.05 + 2 * (nw + W * 0.07), H * 0.39]];
      return [[12, 16], [W - nw - 12, H * 0.27], [12, H * 0.52], [W - nw - 12, H * 0.76]].map(function (p) { return [p[0], Math.min(p[1], H - 92)]; });
    }
    function node(ic, t, s, st, dot) {
      return el('div', 'node hide', '<div class="nt"><span class="ic">' + ic + '</span>' + esc(t) + '</div><div class="ns">' + esc(s) + '</div><div class="nf"><span class="dot' + (dot ? ' ' + dot : '') + '"></span><span class="st">' + esc(st) + '</span></div>');
    }
    function centerEdge(a, b) {
      var A = { x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight }, B = { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight };
      var ax = A.x + A.w / 2, ay = A.y + A.h / 2, bx = B.x + B.w / 2, by = B.y + B.h / 2;
      if (Math.abs(ay - by) < 30) return [A.x + (bx > ax ? A.w : 0), ay, B.x + (bx > ax ? 0 : B.w), by];
      if (Math.abs(ax - bx) < 30) return [ax, A.y + (by > ay ? A.h : 0), bx, B.y + (by > ay ? 0 : B.h)];
      return [A.x + (bx > ax ? A.w : 0), ay, B.x + (bx > ax ? 0 : B.w), by];
    }
    function wiresFor(ns) {
      var pairs = [[0, 1], [1, 2], [2, 3]];
      svg.innerHTML = pairs.map(function (p) {
        var e = centerEdge(ns[p[0]], ns[p[1]]), mx = (e[0] + e[2]) / 2;
        return '<path class="wire" d="M' + e[0] + ' ' + e[1] + ' C' + mx + ' ' + e[1] + ',' + mx + ' ' + e[3] + ',' + e[2] + ' ' + e[3] + '"/>';
      }).join('');
      return pairs.map(function (p) { return centerEdge(ns[p[0]], ns[p[1]]); });
    }
    function travel(e, cls, dur) {
      if (RM) return;
      var p = el('div', 'packet' + (cls ? ' ' + cls : '')); stage.appendChild(p); pk.push(p);
      var mx = (e[0] + e[2]) / 2, frames = [];
      for (var i = 0; i <= 12; i++) {
        var t = i / 12, u = 1 - t;
        var x = u * u * u * e[0] + 3 * u * u * t * mx + 3 * u * t * t * mx + t * t * t * e[2];
        var y = u * u * u * e[1] + 3 * u * u * t * e[1] + 3 * u * t * t * e[3] + t * t * t * e[3];
        frames.push({ transform: 'translate(' + (x - 4) + 'px,' + (y - 4) + 'px)' });
      }
      p.animate(frames, { duration: dur, easing: 'ease-in-out', fill: 'forwards' }).onfinish = function () { p.remove(); };
    }
    function showAdapter(a) {
      built.forEach(function (n) { n.classList.add('hide'); });
      var old = built; setTimeout(function () { old.forEach(function (n) { n.remove(); }); }, 450);
      name.textContent = a.n; env.textContent = a.env; act.textContent = a.act;
      var ns = [
        node('Cr', a.page[0], a.page[1], 'retry: ' + a.retry, 'wait'),
        node('Op', 'operation', a.op, 'route.fetch() first'),
        node('Ob', 'observer', a.obs[0], 'count: ' + a.obs[1]),
        node('V', a.v[0], a.n, a.v[1], 'bad')
      ];
      var pos = layout();
      ns.forEach(function (n, k) { n.style.left = pos[k][0] + 'px'; n.style.top = pos[k][1] + 'px'; stage.appendChild(n); });
      built = ns;
      var edges;
      ns.forEach(function (n, k) { setTimeout(function () { n.classList.remove('hide'); }, RM ? 0 : 120 + k * 160); });
      setTimeout(function () { edges = wiresFor(ns); }, RM ? 0 : 60);
      if (!RM) {
        ptr.move(scanBtn, 0.5, 0.6);
        setTimeout(function () { ptr.press(scanBtn); }, 620);
        setTimeout(function () { ptr.move(ns[3], 0.62, 0.66); ns[3].classList.add('hov'); }, 2500);
        setTimeout(function () { travel(edges[0], '', 700); }, 900);
        setTimeout(function () { travel(edges[1], 'reply', 600); }, 1650);
        setTimeout(function () { travel(edges[2], 'cut', 700); }, 2300);
        setTimeout(function () { travel(edges[0], '', 700); }, 3100);
      }
    }
    function tick() { showAdapter(A[idx]); idx = (idx + 1) % A.length; }
    whileVisible(stage, function () {
      if (timer || RM) { if (RM && !built.length) tick(); return; }
      tick(); timer = setInterval(tick, 4800);
    }, function () { clearInterval(timer); timer = null; });
    window.addEventListener('resize', function () {
      if (!built.length) return; var pos = layout();
      built.forEach(function (n, k) { n.style.left = pos[k][0] + 'px'; n.style.top = pos[k][1] + 'px'; });
      wiresFor(built);
    });
  })();

  /* ---------- section 2: network card ---------- */
  (function network() {
    var card = $('#netcard'); if (!card) return;
    var cv = $('#netParticles'), ctx = cv.getContext('2d'), A = $('#svcA'), B = $('#svcB'), pill = $('#pill');
    var aSt = $('#svcAst'), bSt = $('#svcBst');
    var W, H, dpr, parts = [], raf = null, t0 = 0, lastBurst = -1;
    function place() {
      W = card.clientWidth; H = card.clientHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var narrow = W < 440;
      A.style.left = (narrow ? 14 : 26) + 'px'; A.style.top = (narrow ? 34 : 54) + 'px';
      B.style.right = (narrow ? 14 : 26) + 'px'; B.style.bottom = (narrow ? 34 : 54) + 'px';
    }
    // Particles run down from the page card, across through the pill, then down into the store card.
    function route() {
      var ra = A.getBoundingClientRect(), rb = B.getBoundingClientRect(), rc = card.getBoundingClientRect();
      var ax = ra.left - rc.left + ra.width * 0.5, ay = ra.bottom - rc.top, bx = rb.left - rc.left + rb.width * 0.5, by = rb.top - rc.top;
      var my = H / 2 + 34;
      return [[ax, ay], [ax, my], [bx, my], [bx, by]];
    }
    function along(pts, t) {
      var lens = [], total = 0;
      for (var i = 1; i < pts.length; i++) { var l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); lens.push(l); total += l; }
      var d = t * total;
      for (var k = 0; k < lens.length; k++) {
        if (d <= lens[k] || k === lens.length - 1) { var f = lens[k] ? Math.min(1, d / lens[k]) : 1; return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f]; }
        d -= lens[k];
      }
    }
    function burst(kind) {
      var pts = route(); if (kind === 'rep') pts = pts.slice().reverse();
      for (var i = 0; i < 16; i++) {
        parts.push({ pts: pts, t: -i * 0.07, sp: 0.5 + Math.random() * 0.12, j: (Math.random() - 0.5) * 10, kind: kind, dead: false, vx: 0, vy: 0, life: 1, x: 0, y: 0 });
      }
    }
    function frame(now) {
      if (!t0) t0 = now; var cyc = ((now - t0) / 1000) % 4.6;
      if (cyc < 0.3 && lastBurst !== 0) { lastBurst = 0; burst('req'); aSt.textContent = 'Place order'; bSt.textContent = 'waiting'; }
      if (cyc > 1.6 && lastBurst === 0) { lastBurst = 1; bSt.textContent = 'saved 1'; }
      if (cyc > 2.3 && lastBurst === 1) { lastBurst = 2; burst('rep'); }
      if (cyc > 3.3 && lastBurst === 2) { lastBurst = 3; aSt.textContent = 'Network error'; }
      ctx.clearRect(0, 0, W, H);
      parts.forEach(function (p) {
        if (p.t < 0) { p.t += 1 / 60; return; }
        if (!p.dead) {
          p.t += p.sp / 60;
          var t = Math.min(p.t, 1), q = along(p.pts, t), horiz = Math.abs(q[1] - (H / 2 + 34)) < 1;
          p.x = q[0] + (horiz ? 0 : p.j); p.y = q[1] + (horiz ? p.j : 0);
          if (p.kind === 'rep' && t >= 0.5) { p.dead = true; p.vx = (Math.random() - 0.5) * 2.4; p.vy = (Math.random() - 0.3) * 2; }
          if (t >= 1) p.life = 0;
        } else { p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.life -= 0.025; }
        if (p.life <= 0) return;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.kind === 'req' ? '#6fd6a5' : (p.dead ? '#ff6b70' : '#b9f0d4');
        ctx.fillRect(Math.round(p.x) - 2, Math.round(p.y) - 2, 4, 4);
      });
      ctx.globalAlpha = 1;
      parts = parts.filter(function (p) { return p.life > 0; });
      raf = requestAnimationFrame(frame);
    }
    place();
    window.addEventListener('resize', place);
    var shown = false;
    function separate() {
      if (shown) return; shown = true;
      A.style.transform = 'translate(40px,40px)'; B.style.transform = 'translate(-40px,-40px)';
      if (RM) { A.style.transform = B.style.transform = 'none'; pill.classList.add('on'); bSt.textContent = 'saved 1'; aSt.textContent = 'Network error'; return; }
      requestAnimationFrame(function () { requestAnimationFrame(function () { A.style.transform = 'none'; B.style.transform = 'none'; }); });
      setTimeout(function () { pill.classList.add('on'); }, 1100);
    }
    whileVisible(card, function () { separate(); if (!RM && !raf) { setTimeout(function () { if (!raf) raf = requestAnimationFrame(frame); }, 1400); } },
      function () { if (raf) cancelAnimationFrame(raf); raf = null; t0 = 0; parts = []; lastBurst = -1; });
  })();

  /* ---------- section 3: retry paths multiply and merge ---------- */
  (function scale() {
    var card = $('#scalecard'); if (!card) return;
    function rep(cls, title, sub, st) {
      return el('div', 'rep ' + cls, '<b><svg width="16" height="16" style="color:#f1c08a"><use href="#i-cursor"/></svg>' + esc(title) + '</b><small>' + esc(sub) + '</small><div class="st"><i></i><span>' + esc(st) + '</span></div>');
    }
    var paths = [
      ['Click again', 'store-checkout', 'retry path 1'],
      ['Refill and submit', 'conduit-comment', 'retry path 2'],
      ['Reload, refill, submit', 'conduit-article', 'retry path 3']
    ];
    var scen = [['baseline', 'expected 1'], ['lost-ack', 'reply dropped'], ['slow-ack', 'reply held 4 s'], ['intent-twice', 'expected 2']];
    var dupes = paths.map(function (p) { return rep('dupe', p[0], p[1], p[2]); });
    var quads = scen.map(function (s) { return rep('dupe', s[0], 'scenario', s[1]); });
    var main = rep('main', 'Place order', 'POST /api/orders', 'saved 1');
    dupes.concat(quads).forEach(function (d) { d.style.opacity = 0; card.appendChild(d); });
    card.appendChild(main);
    var tl = new Timeline(), loop = null;
    function set(n, tf, op) { n.style.transform = tf; if (op != null) n.style.opacity = op; }
    function cycle() {
      tl.clear();
      var W = card.clientWidth, dx = Math.min(150, W / 2 - 80), dy = 118;
      var mainSt = $('.st span', main);
      dupes.concat(quads).forEach(function (d) { set(d, 'none', 0); });
      set(main, 'none'); mainSt.textContent = 'saved 1';
      dupes.forEach(function (d, k) {
        tl.at(300 + k * 700, function () { set(d, 'translateY(' + (-(k + 1) * 34) + 'px) scale(' + (1 - (k + 1) * 0.05) + ')', 1); set(main, 'translateY(' + ((k + 1) * 20) + 'px)'); mainSt.textContent = 'retry ' + (k + 1) + ' of 3'; });
      });
      tl.at(3000, function () { dupes.forEach(function (d) { set(d, 'none', 0); }); set(main, 'none'); mainSt.textContent = '3 retry paths'; });
      var dirs = [[0, -dy], [dx, 0], [0, dy], [-dx, 0]];
      tl.at(4300, function () {
        set(main, 'scale(.62)'); mainSt.textContent = '4 scenarios';
        quads.forEach(function (q, k) { set(q, 'translate(' + dirs[k][0] + 'px,' + dirs[k][1] + 'px) scale(.62)', 1); });
      });
      tl.at(7000, function () { quads.forEach(function (q) { set(q, 'scale(.62)', 0); }); });
      tl.at(7700, function () { set(main, 'none'); mainSt.textContent = 'saved 1'; });
    }
    if (RM) { var W = card.clientWidth, dx = Math.min(150, W / 2 - 80); var d = [[0, -118], [dx, 0], [0, 118], [-dx, 0]]; main.style.transform = 'scale(.62)'; $('.st span', main).textContent = '4 scenarios'; quads.forEach(function (q, k) { q.style.opacity = 1; q.style.transform = 'translate(' + d[k][0] + 'px,' + d[k][1] + 'px) scale(.62)'; }); return; }
    whileVisible(card, function () { if (loop) return; cycle(); loop = setInterval(cycle, 9000); }, function () { clearInterval(loop); loop = null; tl.clear(); });
  })();

  /* ---------- section 4: observe dashboard ---------- */
  (function monitor() {
    var mon = $('#mon'); if (!mon) return;
    var q = $('#qField'), run = $('#qRun'), bars = $('#bars'), heat = $('#heat'), hc = $('#heatCount'), lg = $('#lineG'), logRows = $('#logRows');
    var groups = [['baseline', [1, 1, 1]], ['lost-ack', [2, 2, 2]], ['slow-ack', [1, 2, 0]], ['intent-twice', [2, 2, 0]]];
    var colors = ['#8a43e1', '#3b6fe0', '#3fb27f'];
    groups.forEach(function (g) {
      var grp = el('div', 'grp');
      g[1].forEach(function (v, k) { var b = el('b'); b.style.background = colors[k]; b.dataset.v = v; if (!v) b.style.opacity = 0; grp.appendChild(b); });
      grp.appendChild(el('small', null, g[0])); bars.appendChild(grp);
    });
    var rowsH = ['comment lost-ack', 'comment slow-ack', 'article lost-ack', 'express lost-ack'], cells = [];
    rowsH.forEach(function (r) { heat.appendChild(el('span', null, r)); for (var i = 0; i < 10; i++) { var c = el('i'); heat.appendChild(c); cells.push(c); } });
    var logs = [
      ['ok', 'baseline: PASS (expected 1, observed 1) rc-697a2a8b-25aa-499c-90f5-9f8aa42aa344'],
      ['', 'lost-ack: FAIL (expected 1, observed 2) rc-a058455f-81ab-49ad-a727-cf8f34dc4dbc'],
      ['', 'slow-ack: FAIL (expected 1, observed 2) rc-85b87f01-154c-4168-ac04-cc08f267ba67'],
      ['ok', 'intent-twice: PASS (expected 2, observed 2) rc-3c1c87bc-09b0-417b-9702-c6142e2e4ac8'],
      ['ok', 'reports\\scan-conduit-comment.html']
    ];
    logs.forEach(function (l) {
      var name = l[1].split(':')[0];
      var tr = el('tr', null, '<td class="' + l[0] + '">' + esc(name.indexOf('\\') > -1 ? 'report' : name) + '</td><td>' + esc(l[1]) + '</td>');
      logRows.appendChild(tr);
    });
    // observer count during a lost-ack run: 0, then 1 after route.fetch(), reply dropped, then 2 after the retry
    var path = 'M0 100 L90 100 L90 56 L240 56 L240 12 L400 12';
    lg.innerHTML = '<g stroke="rgba(255,255,255,.06)"><line x1="0" y1="12" x2="400" y2="12"/><line x1="0" y1="56" x2="400" y2="56"/><line x1="0" y1="100" x2="400" y2="100"/></g>' +
      '<line x1="150" y1="4" x2="150" y2="108" stroke="#e5484d" stroke-dasharray="3 4" stroke-width="1.5" vector-effect="non-scaling-stroke"/>' +
      '<path id="lgPath" d="' + path + '" fill="none" stroke="#c9a8ff" stroke-width="2" vector-effect="non-scaling-stroke"/>';
    var lp = $('#lgPath', lg);
    var tl = new Timeline(), loop = null, CMD = 'npx ricochet scan --adapter adapters/conduit-comment.json';
    var ptr = Pointer(mon), bigBlk = $('.blk', mon);
    function resetAll() {
      tl.clear();
      q.innerHTML = '<span class="ph">Type a ricochet command</span>'; q.classList.remove('focus');
      $$('b', bars).forEach(function (b) { b.style.height = '0px'; });
      cells.forEach(function (c) { c.classList.remove('on'); }); hc.textContent = '0 of 40';
      $$('tr', logRows).forEach(function (r) { r.classList.remove('on'); });
      lp.style.transition = 'none'; lp.style.strokeDasharray = '800'; lp.style.strokeDashoffset = '800';
    }
    function cycle() {
      resetAll();
      tl.at(0, function () { ptr.move(q, 0.2, 0.5); });
      tl.at(620, function () { ptr.press(q); q.classList.add('focus'); });
      for (var i = 1; i <= CMD.length; i++) (function (i) { tl.at(760 + i * 26, function () { q.textContent = CMD.slice(0, i); }); })(i);
      var t = 760 + CMD.length * 26 + 120;
      tl.at(t - 420, function () { ptr.move(run, 0.45, 0.55, 420); });
      tl.at(t, function () { ptr.press(run); q.classList.remove('focus'); });
      tl.at(t + 1300, function () { ptr.move(bigBlk, 0.62, 0.55); });
      tl.at(t + 400, function () { $$('b', bars).forEach(function (b) { b.style.height = (b.dataset.v * 50) + 'px'; }); });
      tl.at(t + 600, function () { lp.style.transition = 'stroke-dashoffset 2.4s ease'; lp.style.strokeDashoffset = '0'; });
      cells.forEach(function (c, k) { tl.at(t + 700 + k * 70, function () { c.classList.add('on'); hc.textContent = (k + 1) + ' of 40'; }); });
      $$('tr', logRows).forEach(function (r, k) { tl.at(t + 900 + k * 500, function () { r.classList.add('on'); }); });
    }
    if (RM) { cycle(); lp.style.strokeDashoffset = '0'; return; }
    whileVisible(mon, function () { if (loop) return; cycle(); loop = setInterval(cycle, 13000); }, function () { clearInterval(loop); loop = null; });
  })();

  /* ---------- section 5: export stack + spec preview ---------- */
  (function exportSec() {
    var prev = $('#specPrev');
    if (prev) prev.innerHTML = [
      '<span style="color:#6f6d80">// Generated by Ricochet from run rc-fbe34f3b-1fea-4c27-bd51-4b6bc3ac2d41 (lost-ack)</span>',
      '<span style="color:#6f6d80">// Invariant: One deliberate checkout creates exactly one saved order</span>',
      '<span style="color:#6f6d80">// for this test customer.</span>',
      '<span style="color:#c79bff">import</span> { test, expect } <span style="color:#c79bff">from</span> <span style="color:#8fd6b0">\'@playwright/test\'</span>;',
      '',
      'test(<span style="color:#8fd6b0">"lost confirmation + retry must not create a second order"</span>,',
      '  <span style="color:#c79bff">async</span> ({ page, request, context }) => {',
      '  <span style="color:#c79bff">if</span> (seen === <span style="color:#f0b37e">1</span>) {',
      '    <span style="color:#c79bff">await</span> route.fetch({ headers, maxRedirects: <span style="color:#f0b37e">0</span>, timeout: <span style="color:#f0b37e">10000</span> });',
      '    <span style="color:#c79bff">const</span> after = <span style="color:#c79bff">await</span> observe().catch(() => <span style="color:#c79bff">null</span>);',
      '    <span style="color:#c79bff">return</span> route.abort(<span style="color:#8fd6b0">\'connectionreset\'</span>);',
      '  }',
      '  <span style="color:#6f6d80">// retry: click [data-testid=place-order]</span>',
      '  <span style="color:#c79bff">const</span> count = <span style="color:#c79bff">await</span> observe();',
      '  expect(count).toBe(<span style="color:#f0b37e">1</span>);',
      '});'
    ].join('\n');
    var stack = $('#stack'); if (!stack || RM) return;
    var wins = $$('.win', stack), loop = null;
    function tick() {
      var top = null;
      wins.forEach(function (w) { var p = +w.dataset.p; if (p === 0) top = w; else w.dataset.p = p - 1; });
      if (top) { top.dataset.p = -1; setTimeout(function () { top.style.transition = 'none'; top.dataset.p = 3; void top.offsetWidth; top.style.transition = ''; }, 820); }
    }
    whileVisible(stack, function () { if (!loop) loop = setInterval(tick, 2600); }, function () { clearInterval(loop); loop = null; });
  })();

  /* ---------- proof marquee from real output ---------- */
  (function marquee() {
    var mq = $('#mq'); if (!mq) return;
    var cards = [
      ['Store fixture', 'npx ricochet scan --adapter adapters/store-checkout.json', [['r', 'lost-ack: FAIL (expected 1, observed 2)'], ['g', 'baseline: PASS (expected 1, observed 1)']]],
      ['Moleculer Conduit', 'npx ricochet scan --adapter adapters/conduit-comment.json', [['r', 'slow-ack: FAIL (expected 1, observed 2)'], ['g', 'intent-twice: PASS (expected 2, observed 2)']]],
      ['Exported spec', 'npx playwright test exported/repro/conduit-comment-lost-ack.spec.ts', [['', 'Commit observed before abort: true (saved=1)'], ['r', 'Expected: 1  Received: 2']]],
      ['Express Conduit', 'npx ricochet run --adapter adapters/express-article.json --scenario baseline', [['g', 'baseline: PASS (expected 1, observed 1)']]],
      ['Moleculer launcher', 'npm run conduit:moleculer', [['', 'Using moleculer-examples@7f36e3518cd9e2f9afb5d708c82758fd2f30de67'], ['g', 'Ricochet target moleculer ready: http://127.0.0.1:4300']]],
      ['Store fixture', 'npx cross-env TEST_HOOKS=1 npm run store:buggy', [['g', 'Ricochet store (buggy) at http://localhost:4100; test hooks on']]],
      ['Repeat runs', 'RESULTS.md', [['r', 'Moleculer comment lost-ack: FAIL (2), 10/10'], ['r', 'Express article lost-ack: FAIL (2), 10/10']]],
      ['Install', 'npm ci --no-audit --no-fund', [['', 'added 97 packages in 14s']]]
    ];
    var html = cards.map(function (c) {
      return '<div class="mcard"><b><svg width="16" height="16" style="color:#c9a8ff"><use href="#logo"/></svg>' + esc(c[0]) + '</b><small>' + esc(c[1]) + '</small><p>' +
        c[2].map(function (l) { return '<span class="' + l[0] + '">' + esc(l[1]) + '</span>'; }).join('<br>') + '</p></div>';
    }).join('');
    mq.innerHTML = html + html.replace(/class="mcard"/g, 'class="mcard" aria-hidden="true"');
  })();

  /* ---------- split-flap board ---------- */
  (function board() {
    var b = $('#board'); if (!b) return;
    var ROWS = [['SCENARIOS', '4'], ['RETRY PATHS', '3'], ['APPS TESTED', '3'], ['DOUBLE SAVES', '40'], ['AI AT RUNTIME', '0']];
    var CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    var flaps = [], played = false, cols = 0;
    // Seeded so the pattern stays the same across resizes.
    function rnd(i) { var x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }
    function build() {
      var W = b.clientWidth - 20;
      // Small cells: about 26px each on desktop, never fewer than the text needs.
      var n = clamp(Math.floor(W / 27), 21, 40);
      if (n === cols) return; cols = n;
      b.innerHTML = ''; flaps = [];
      var LW = 13, GAP = 2, NW = 2, BW = LW + GAP + NW;
      // The text block sits a little left of centre, so the left half carries slightly more.
      var start = Math.max(0, Math.floor((n - BW) / 2) - 1), mid = start + BW / 2 - 0.5;
      ROWS.forEach(function (r, ri) {
        var row = el('div', 'brow'); row.style.gridTemplateColumns = 'repeat(' + n + ',minmax(0,1fr))';
        var chars = new Array(n).fill(' ');
        for (var i = 0; i < r[0].length; i++) chars[start + i] = r[0][i];
        for (var j = 0; j < r[1].length; j++) chars[start + BW - r[1].length + j] = r[1][j];
        chars.forEach(function (c, k) {
          var isNum = k >= start + LW + GAP && k < start + BW;
          var seed = rnd(ri * 97 + k), cls = 'flap' + (isNum ? ' hi' : ' lbl');
          if (c === ' ') {
            // Blank flaps fade out toward both edges; the left edge holds on a little longer.
            var d = (k - mid) / (k < mid ? mid + 2 : n - mid);
            var op = clamp(1 - Math.pow(Math.abs(d), 1.6) * 1.05, 0, 1) * (0.75 + seed * 0.35);
            if (op < 0.06) op = 0;
            cls += seed > 0.82 ? ' t1' : seed < 0.22 ? ' t2' : '';
            var f0 = el('div', cls, '<span class="ch">&nbsp;</span>'); f0.style.opacity = op.toFixed(2);
            f0.dataset.c = c; row.appendChild(f0); flaps.push(f0); return;
          }
          if (!isNum) cls += seed > 0.7 ? ' hi' : seed < 0.25 ? ' lo' : '';
          var f = el('div', cls, '<span class="ch">' + (played || RM ? c : '&nbsp;') + '</span>');
          f.dataset.c = c; row.appendChild(f); flaps.push(f);
        });
        b.appendChild(row);
      });
    }
    function play() {
      if (played || RM) return; played = true;
      flaps.forEach(function (f, k) {
        var target = f.dataset.c; if (target === ' ') return;
        var col = k % cols, spins = 6 + Math.floor(Math.random() * 6), i = 0, ch = $('.ch', f);
        setTimeout(function spin() {
          f.classList.remove('flip'); void f.offsetWidth; f.classList.add('flip');
          ch.textContent = i < spins ? CH[Math.floor(Math.random() * CH.length)] : target;
          if (i++ < spins) setTimeout(spin, 70);
        }, col * 28);
      });
    }
    build();
    window.addEventListener('resize', function () { build(); });
    whileVisible(b, play);
  })();

  /* ---------- carriage doors ---------- */
  (function doors() {
    var sec = $('#boarding'), L = $('#doorL'), R = $('#doorR'), hint = $('#doorsHint'); if (!sec || RM) { if (hint && RM) hint.style.display = 'none'; return; }
    function update() {
      var r = sec.getBoundingClientRect(), span = sec.offsetHeight - window.innerHeight;
      var p = clamp(-r.top / (span * 0.7), 0, 1), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      L.style.transform = 'translateX(' + (-e * 101) + '%)';
      R.style.transform = 'translateX(' + (e * 101) + '%)';
      hint.style.opacity = String(clamp(1 - p * 4, 0, 1));
    }
    window.addEventListener('scroll', update, { passive: true }); window.addEventListener('resize', update); update();
  })();

  /* ---------- copy install command ---------- */
  (function copy() {
    var btn = $('#copyCmd'), code = $('#cmdText'); if (!btn) return;
    btn.addEventListener('click', function () {
      var label = $('span', btn), text = code.textContent;
      function sel() { var r = document.createRange(); r.selectNodeContents(code); var s = getSelection(); s.removeAllRanges(); s.addRange(r); label.textContent = 'Press Ctrl+C'; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { label.textContent = 'Copied'; setTimeout(function () { label.textContent = 'Copy'; }, 1600); }, sel);
      } else sel();
    });
  })();
})();
