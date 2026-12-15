/* Living About portrait.
   The photo stays as it is; only the face is swapped, from a grid of 25 x 13 head poses rendered from this one
   photo with LivePortrait (yaw -15..15 deg, pitch -10..10 deg) plus two blink frames. One shared soft mask
   blends the face into the photo. Desktop: the face follows the cursor. No mouse: small glances. Both blink.
   Loads only when the About section comes near; until then (and with reduced motion) the static photo shows. */
(function () {
    'use strict';
    var img = document.querySelector('img.about-portrait');
    if (!img || !window.requestAnimationFrame || !window.IntersectionObserver) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (navigator.connection && navigator.connection.saveData) return;

    // sprite layout: cells of CW x CH, drawn at DW x DH at (X, Y) on the 600px photo; blink frames in row ROWS
    var M = { cols: 25, rows: 13, cw: 184, ch: 184, x: 158, y: 43, dw: 283, dh: 283, base: 600 };
    var COLS = M.cols, ROWS = M.rows, B = M.base;
    var hasMouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    var cells = new Image(), mask = new Image(), started = false, inView = false, canvas, ctx;
    var face = document.createElement('canvas'), fctx, buf = document.createElement('canvas'), bctx;
    face.width = buf.width = M.dw; face.height = buf.height = M.dh;
    fctx = face.getContext('2d'); bctx = buf.getContext('2d');

    var cur = { x: 0, y: 0 }, vel = { x: 0, y: 0 }, tgt = { x: 0, y: 0 };
    var lastT = 0, lastMove = -1e9, blinkAt = -1, nextBlink = 0, idleNext = 0, raf = 0;
    var ptr = null, lastScroll = -1e9;                 // last cursor position; when the page last scrolled

    function load() {
        if (started) return; started = true;
        var n = 0, done = function () { if (++n === 2) whenPhotoReady(begin); };
        mask.onload = done; cells.onload = done;
        cells.onerror = function () {                       // no AVIF support: fall back to WebP once
            if (cells.src.indexOf('.webp') < 0) cells.src = 'images/portrait-face.webp?v=1';
        };
        mask.src = 'images/portrait-face-mask.png?v=2';
        cells.src = 'images/portrait-face.avif?v=1';
    }
    function whenPhotoReady(fn) {
        if (img.complete && img.naturalWidth) fn();
        else img.addEventListener('load', fn, { once: true });
    }

    function begin() {
        canvas = document.createElement('canvas');
        canvas.width = canvas.height = B;
        canvas.className = img.className;                   // same size, border, reveal and hover styling
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', img.alt);
        ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, B, B);
        var pic = img.closest('picture') || img;
        pic.parentNode.insertBefore(canvas, pic);
        pic.style.display = 'none';
        nextBlink = performance.now() + 1800;
        if (hasMouse) window.addEventListener('pointermove', onMove, { passive: true });
        window.addEventListener('scroll', onScroll, { passive: true });
        document.addEventListener('visibilitychange', kick);
        new IntersectionObserver(function (es) { inView = es[0].isIntersecting; kick(); }).observe(canvas);
    }

    function kick() {
        if (!raf && inView && !document.hidden) { lastT = 0; raf = requestAnimationFrame(tick); }
    }

    function onMove(e) { ptr = { x: e.clientX, y: e.clientY }; aim(); }

    // scrolling moves the portrait under a still cursor, so re-aim at the cursor; on phones (no cursor)
    // look toward the middle of the screen: up while the portrait sits low, down once it has risen past the middle
    function onScroll() {
        if (!inView) return;
        if (hasMouse) { if (ptr) aim(); return; }
        var r = canvas.getBoundingClientRect(), eye = r.top + r.height * 0.27;
        tgt.y = clamp((innerHeight / 2 - eye) / (innerHeight * 0.45));
        tgt.x = 0;
        lastScroll = performance.now();
        idleNext = lastScroll + 2000;                    // glances resume ~2 s after scrolling stops
        kick();
    }

    function aim() {
        var e = { clientX: ptr.x, clientY: ptr.y };
        var r = canvas.getBoundingClientRect();
        var cx = r.left + r.width / 2, cy = r.top + r.height * 0.27;   // about where the eyes are
        // each direction scales by the distance to that edge of the screen, so the full turn is reachable both ways
        var dx = e.clientX - cx, dy = e.clientY - cy;
        tgt.x = clamp(dx / Math.max(160, (dx < 0 ? cx : innerWidth - cx) * 0.85));
        tgt.y = clamp(dy / Math.max(160, (dy < 0 ? cy : innerHeight - cy) * 0.85));
        lastMove = performance.now();
        kick();
    }
    function clamp(v) { return v < -1 ? -1 : v > 1 ? 1 : v; }
    // rest exactly on a rendered pose, so the still face is one sharp frame
    function snap(v, n) { return Math.round((v + 1) / 2 * (n - 1)) / (n - 1) * 2 - 1; }

    function cell(c, i, j, a) {
        c.globalAlpha = a;
        c.drawImage(cells, i * M.cw, j * M.ch, M.cw, M.ch, 0, 0, M.dw, M.dh);
    }
    function row(c, i0, i1, j, fx) { cell(c, i0, j, 1); if (fx) cell(c, i1, j, fx); }

    function render(now) {
        // 1. the face: one pose, or neighbouring poses mixed while moving (they are 1.25-1.67 deg apart)
        fctx.globalCompositeOperation = 'source-over';
        var b = blinkAt < 0 ? -1 : blinkStep(now - blinkAt);
        if (b >= 0 && Math.abs(cur.x) < 0.2 && Math.abs(cur.y) < 0.2) {
            cell(fctx, b, ROWS, 1);
        } else {
            var gx = (cur.x + 1) / 2 * (COLS - 1), gy = (cur.y + 1) / 2 * (ROWS - 1);
            var i0 = Math.floor(gx), j0 = Math.floor(gy), fx = gx - i0, fy = gy - j0;
            if (fx < 0.04) fx = 0; else if (fx > 0.96) { fx = 0; i0++; }
            if (fy < 0.04) fy = 0; else if (fy > 0.96) { fy = 0; j0++; }
            var i1 = Math.min(i0 + 1, COLS - 1), j1 = Math.min(j0 + 1, ROWS - 1);
            row(fctx, i0, i1, j0, fx);
            if (fy) { row(bctx, i0, i1, j1, fx); fctx.globalAlpha = fy; fctx.drawImage(buf, 0, 0); }
        }
        // 2. cut it out with the soft mask
        fctx.globalAlpha = 1;
        fctx.globalCompositeOperation = 'destination-in';
        fctx.drawImage(mask, 0, 0, M.dw, M.dh);
        // 3. photo under the face area, then the face on top
        ctx.globalAlpha = 1;
        ctx.drawImage(img, M.x, M.y, M.dw, M.dh, M.x, M.y, M.dw, M.dh);
        ctx.drawImage(face, M.x, M.y);
    }
    function blinkStep(t) {                                 // half, closed, half, open: ~180 ms
        if (t < 50) return 0; if (t < 120) return 1; if (t < 180) return 0;
        blinkAt = -1; return -1;
    }

    function tick(now) {
        raf = 0;
        if (!inView || document.hidden) return;
        if (!hasMouse) {                                    // phones: mostly looking at you, a glance now and then
            if (now > idleNext && now - lastScroll > 2000) {
                var glance = Math.random() < 0.45;
                tgt.x = glance ? (Math.random() * 2 - 1) * 0.7 : 0;
                tgt.y = glance ? (Math.random() * 2 - 1) * 0.35 : 0;
                idleNext = now + (glance ? 1400 + Math.random() * 900 : 2600 + Math.random() * 2600);
            }
        } else if (now - lastMove > 3000) { tgt.x = 0; tgt.y = 0; }

        // critically damped spring: eases in and out like a real head turn, independent of frame rate
        var dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016); lastT = now;
        var w = hasMouse ? 9 : 4.5;
        var tx = snap(tgt.x, COLS), ty = snap(tgt.y, ROWS);
        cur.x += (vel.x += (w * w * (tx - cur.x) - 2 * w * vel.x) * dt) * dt;
        cur.y += (vel.y += (w * w * (ty - cur.y) - 2 * w * vel.y) * dt) * dt;
        if (Math.abs(tx - cur.x) < 0.002 && Math.abs(vel.x) < 0.01) { cur.x = tx; vel.x = 0; }
        if (Math.abs(ty - cur.y) < 0.002 && Math.abs(vel.y) < 0.01) { cur.y = ty; vel.y = 0; }

        if (now > nextBlink) { blinkAt = now; nextBlink = now + 2800 + Math.random() * 4200; }
        render(now);
        raf = requestAnimationFrame(tick);
    }

    new IntersectionObserver(function (es, o) {
        if (es[0].isIntersecting) { o.disconnect(); load(); }
    }, { rootMargin: '600px 0px' }).observe(img);
})();
