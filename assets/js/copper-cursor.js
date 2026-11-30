(function (global) {
  'use strict';

  function assessLoop(xs, ys, n) {
    if (n < 14) return { ok: false, reason: 'count' };
    var cx = 0;
    var cy = 0;
    var i;
    for (i = 0; i < n; i++) {
      cx += xs[i];
      cy += ys[i];
    }
    cx /= n;
    cy /= n;

    var mean = 0;
    for (i = 0; i < n; i++) {
      var dx = xs[i] - cx;
      var dy = ys[i] - cy;
      mean += Math.sqrt(dx * dx + dy * dy);
    }
    mean /= n;
    if (mean < 26 || mean > 440) return { ok: false, reason: 'radius', mean: mean };

    var variance = 0;
    var acc = 0;
    var absSum = 0;
    var path = 0;
    for (i = 0; i < n; i++) {
      var rdx = xs[i] - cx;
      var rdy = ys[i] - cy;
      var radius = Math.sqrt(rdx * rdx + rdy * rdy);
      var delta = radius - mean;
      variance += delta * delta;
      if (i > 0) {
        var a1 = Math.atan2(ys[i - 1] - cy, xs[i - 1] - cx);
        var a2 = Math.atan2(ys[i] - cy, xs[i] - cx);
        var turn = a2 - a1;
        if (turn > Math.PI) turn -= Math.PI * 2;
        else if (turn < -Math.PI) turn += Math.PI * 2;
        acc += turn;
        absSum += Math.abs(turn);
        var sx = xs[i] - xs[i - 1];
        var sy = ys[i] - ys[i - 1];
        path += Math.sqrt(sx * sx + sy * sy);
      }
    }
    var stdRatio = Math.sqrt(variance / n) / mean;
    var gapx = xs[0] - xs[n - 1];
    var gapy = ys[0] - ys[n - 1];
    var gap = Math.sqrt(gapx * gapx + gapy * gapy);
    var wobble = absSum / (Math.abs(acc) + 0.001);
    var ok = stdRatio <= 0.58 &&
      Math.abs(acc) >= 5.15 &&
      path >= mean * 4.05 &&
      gap <= mean * 1.5 &&
      wobble <= 1.85;
    return {
      ok: ok,
      acc: acc,
      mean: mean,
      std: stdRatio,
      path: path,
      gap: gap,
      wobble: wobble,
      cx: cx,
      cy: cy
    };
  }

  if (typeof module !== 'undefined' && module.exports && (typeof window === 'undefined' || typeof document === 'undefined')) {
    module.exports = { assessLoop: assessLoop };
    return;
  }

  var fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var root = document.documentElement;

  function watch(mq, fn) {
    if (mq.addEventListener) mq.addEventListener('change', fn);
    else if (mq.addListener) mq.addListener(fn);
  }

  function syncCursorClass() {
    root.classList.toggle('ak-cursor', fine.matches);
    if (!fine.matches) visible = false;
  }

  var sparkCanvas = document.createElement('canvas');
  var arrowCanvas = document.createElement('canvas');
  sparkCanvas.className = 'ak-layer ak-sparks';
  arrowCanvas.className = 'ak-layer ak-arrow';
  var layerStyle = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;';
  sparkCanvas.style.cssText = layerStyle + 'z-index:70;mix-blend-mode:screen;';
  arrowCanvas.style.cssText = layerStyle + 'z-index:71;';
  sparkCanvas.setAttribute('aria-hidden', 'true');
  arrowCanvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(sparkCanvas);
  document.body.appendChild(arrowCanvas);

  if (typeof CSS !== 'undefined' && CSS.supports && CSS.supports('mix-blend-mode', 'plus-lighter')) {
    sparkCanvas.style.mixBlendMode = 'plus-lighter';
  }

  var sparkCtx = sparkCanvas.getContext('2d', { alpha: true });
  var arrowCtx = arrowCanvas.getContext('2d', { alpha: true });

  var POOL = 200;
  var parts = new Array(POOL);
  var free = new Array(POOL);
  var i;
  for (i = 0; i < POOL; i++) {
    parts[i] = { on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, silver: false, grav: 700 };
    free[i] = POOL - 1 - i;
  }
  var alive = 0;

  function cap() {
    return reduce.matches ? 18 : 168;
  }

  function spawn(x, y, ang, speed, life, size, silver, grav) {
    if (alive >= cap() || free.length === 0) return null;
    var index = free.pop();
    var p = parts[index];
    p.on = true;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(ang) * speed;
    p.vy = Math.sin(ang) * speed;
    p.life = life;
    p.max = life;
    p.size = size;
    p.silver = silver;
    p.grav = grav;
    alive += 1;
    return p;
  }

  function kill(index) {
    if (!parts[index].on) return;
    parts[index].on = false;
    free.push(index);
    alive -= 1;
  }

  function burst(x, y, kind) {
    var reduced = reduce.matches;
    var count = kind === 'circle' ? (reduced ? 8 : 108) : kind === 'double' ? (reduced ? 7 : 84) : (reduced ? 3 : 18);
    var iBurst;
    for (iBurst = 0; iBurst < count; iBurst++) {
      var silver = Math.random() < (kind === 'tap' ? 0.22 : 0.3);
      var ang = Math.random() * Math.PI * 2;
      var speed = 70 + Math.random() * (kind === 'tap' ? 260 : 780);
      var life = 0.32 + Math.random() * (kind === 'tap' ? 0.32 : 0.72);
      var size = (silver ? 0.7 : 0.85) + Math.random() * (kind === 'tap' ? 1.15 : 2.5);
      var p = spawn(x, y, ang, speed, life, size, silver, 480 + Math.random() * 560);
      if (!p) break;
      p.vy -= 50 + Math.random() * (kind === 'tap' ? 70 : 240);
    }
    ensure();
  }

  function emitMove(x, y, dx, dy, pxPerS) {
    if (overField) return;
    var count;
    if (reduce.matches) count = pxPerS > 1100 ? 1 : 0;
    else if (pxPerS < 90) count = 0;
    else if (pxPerS < 300) count = 1;
    else if (pxPerS < 750) count = 3;
    else if (pxPerS < 1500) count = 6;
    else count = 10;
    if (overClick && count > 1) count = Math.max(1, Math.round(count * 0.45));
    if (count <= 0 || (dx === 0 && dy === 0)) return;
    var base = Math.atan2(dy, dx) + Math.PI;
    var n;
    for (n = 0; n < count; n++) {
      var silver = Math.random() < 0.2;
      var ang = base + (Math.random() - 0.5) * 1.2;
      var speed = 140 + Math.random() * (160 + Math.min(pxPerS, 2200) * 0.32);
      var life = 0.26 + Math.random() * 0.48;
      var size = 0.55 + Math.random() * 1.7;
      var p = spawn(x, y, ang, speed, life, size, silver, 620 + Math.random() * 420);
      if (!p) return;
      p.vy -= 20 + Math.random() * 80;
    }
  }

  var SMAX = 48;
  var bufX = new Float64Array(SMAX);
  var bufY = new Float64Array(SMAX);
  var bufT = new Float64Array(SMAX);
  var bufN = 0;
  var bufI = 0;
  var tmpX = new Float64Array(SMAX);
  var tmpY = new Float64Array(SMAX);
  var tmpT = new Float64Array(SMAX);
  var coolUntil = 0;

  function pushSample(x, y, t) {
    if (bufN > 0) {
      var last = (bufI + SMAX - 1) % SMAX;
      var dx = x - bufX[last];
      var dy = y - bufY[last];
      if (dx * dx + dy * dy < 36) return;
    }
    bufX[bufI] = x;
    bufY[bufI] = y;
    bufT[bufI] = t;
    bufI = (bufI + 1) % SMAX;
    if (bufN < SMAX) bufN += 1;
  }

  function clearSamples() {
    bufN = 0;
    bufI = 0;
  }

  function recentCount(now) {
    var n = 0;
    var start = bufN < SMAX ? 0 : bufI;
    var k;
    for (k = 0; k < bufN; k++) {
      var idx = (start + k) % SMAX;
      if (now - bufT[idx] > 2200) continue;
      tmpX[n] = bufX[idx];
      tmpY[n] = bufY[idx];
      tmpT[n] = bufT[idx];
      n += 1;
    }
    return n;
  }

  function checkCircle(now, x, y) {
    if (now < coolUntil) return;
    var n = recentCount(now);
    if (n < 14) return;
    if (tmpT[n - 1] - tmpT[0] < 180) return;
    var result = assessLoop(tmpX, tmpY, n);
    if (!result.ok) return;
    coolUntil = now + 880;
    clearSamples();
    burst(x, y, 'circle');
  }

  var mouseX = 0;
  var mouseY = 0;
  var prevMouseX = 0;
  var prevMouseY = 0;
  var moveDX = 0;
  var moveDY = 0;
  var lastMoveAt = 0;
  var arrowX = 0;
  var arrowY = 0;
  var ringX = 0;
  var ringY = 0;
  var prevAX = 0;
  var prevAY = 0;
  var angle = -2.45;
  var tilt = 0;
  var visible = false;
  var primed = false;
  var overField = false;
  var overClick = false;
  var running = false;
  var lastFrame = 0;
  var raf = 0;
  var restAngle = -2.45;

  function tagName(el) {
    return el && el.tagName ? el.tagName : '';
  }

  function isField(el) {
    while (el && el !== document.body) {
      var tag = tagName(el);
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (tag === 'INPUT') {
        var type = (el.getAttribute('type') || 'text').toLowerCase();
        if (type === 'button' || type === 'submit' || type === 'reset' || type === 'checkbox' || type === 'radio' || type === 'range' || type === 'file' || type === 'color' || type === 'image') {
          return false;
        }
        return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  function isClickable(el) {
    while (el && el !== document.body) {
      var tag = tagName(el);
      if (tag === 'A' || tag === 'BUTTON' || tag === 'SUMMARY' || tag === 'LABEL') return true;
      el = el.parentElement;
    }
    return false;
  }

  function classify(x, y) {
    var el = document.elementFromPoint(x, y);
    overField = isField(el);
    overClick = !overField && isClickable(el);
  }

  function onMove(event) {
    if (!fine.matches) return;
    if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    var now = performance.now();
    if (!primed) {
      primed = true;
      arrowX = ringX = prevAX = event.clientX;
      arrowY = ringY = prevAY = event.clientY;
      prevMouseX = event.clientX;
      prevMouseY = event.clientY;
    }
    prevMouseX = mouseX;
    prevMouseY = mouseY;
    moveDX = event.clientX - (primed ? mouseX : event.clientX);
    moveDY = event.clientY - (primed ? mouseY : event.clientY);
    lastMoveAt = now;
    mouseX = event.clientX;
    mouseY = event.clientY;
    visible = true;
    classify(mouseX, mouseY);
    pushSample(mouseX, mouseY, now);
    checkCircle(now, mouseX, mouseY);
    ensure();
  }

  var lastTap = 0;
  var lastTapX = 0;
  var lastTapY = 0;

  function onDown(event) {
    var fineMouse = fine.matches && event.pointerType === 'mouse';
    if (fineMouse) return;
    var now = performance.now();
    var near = Math.hypot(event.clientX - lastTapX, event.clientY - lastTapY) < 40;
    if (now - lastTap < 340 && near) burst(event.clientX, event.clientY, 'double');
    else burst(event.clientX, event.clientY, 'tap');
    lastTap = now;
    lastTapX = event.clientX;
    lastTapY = event.clientY;
  }

  function onDouble(event) {
    if (!fine.matches) return;
    burst(event.clientX, event.clientY, 'double');
  }

  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('dblclick', onDouble);
  document.documentElement.addEventListener('pointerleave', function () {
    visible = false;
  });
  window.addEventListener('blur', function () {
    visible = false;
  });

  function wrapAngle(d) {
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function update(dt) {
    var follow = reduce.matches ? 1 : 1 - Math.pow(1 - 0.38, dt / 0.01667);
    var ringFollow = reduce.matches ? 1 : 1 - Math.pow(1 - 0.12, dt / 0.01667);
    var angleFollow = reduce.matches ? 1 : 1 - Math.pow(1 - 0.16, dt / 0.01667);
    prevAX = arrowX;
    prevAY = arrowY;
    if (primed) {
      arrowX += (mouseX - arrowX) * follow;
      arrowY += (mouseY - arrowY) * follow;
      ringX += (mouseX - ringX) * ringFollow;
      ringY += (mouseY - ringY) * ringFollow;
    }
    var moving = performance.now() - lastMoveAt < 140 && Math.hypot(moveDX, moveDY) > 2;
    var aim = restAngle;
    if (!reduce.matches && moving) aim = Math.atan2(moveDY, moveDX);
    angle += wrapAngle(aim - angle) * angleFollow;
    var desiredTilt = 0;
    if (!reduce.matches && moving) desiredTilt = clamp(moveDX / 26, -0.36, 0.36);
    tilt += (desiredTilt - tilt) * (reduce.matches ? 1 : 0.18);
    var moved = Math.hypot(arrowX - prevAX, arrowY - prevAY);
    var pxPerS = dt > 0 ? moved / dt : 0;
    if (visible && primed && moved > 0.35) emitMove(arrowX, arrowY, arrowX - prevAX, arrowY - prevAY, pxPerS);

    var index;
    for (index = 0; index < POOL; index++) {
      var p = parts[index];
      if (!p.on) continue;
      var drag = Math.exp(-1.15 * dt);
      p.vx *= drag;
      p.vy *= drag;
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) kill(index);
    }
    return visible || alive > 0;
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function sparkColor(t, silver) {
    var r;
    var g;
    var b;
    if (silver) {
      if (t < 0.18) {
        r = 255; g = 255; b = 255;
      } else if (t < 0.55) {
        var u = (t - 0.18) / 0.37;
        r = mix(255, 214, u);
        g = mix(255, 224, u);
        b = mix(255, 232, u);
      } else {
        var v = (t - 0.55) / 0.45;
        r = mix(214, 150, v);
        g = mix(224, 160, v);
        b = mix(232, 170, v);
      }
    } else if (t < 0.12) {
      r = 255; g = 252; b = 236;
    } else if (t < 0.34) {
      var p = (t - 0.12) / 0.22;
      r = mix(255, 255, p);
      g = mix(244, 176, p);
      b = mix(210, 64, p);
    } else if (t < 0.68) {
      var q = (t - 0.34) / 0.34;
      r = mix(255, 214, q);
      g = mix(176, 96, q);
      b = mix(64, 36, q);
    } else {
      var s = (t - 0.68) / 0.32;
      r = mix(214, 168, s);
      g = mix(96, 72, s);
      b = mix(36, 32, s);
    }
    return [r | 0, g | 0, b | 0];
  }

  function drawSparks() {
    var dpr = fit(sparkCanvas, sparkCtx);
    sparkCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    sparkCtx.lineCap = 'round';
    var index;
    for (index = 0; index < POOL; index++) {
      var p = parts[index];
      if (!p.on) continue;
      var t = 1 - p.life / p.max;
      var fade = t < 0.62 ? 1 : 1 - (t - 0.62) / 0.38;
      var rgb = sparkColor(t, p.silver);
      var trail = Math.min(0.055, 0.012 + p.life * 0.05);
      var x0 = p.x - p.vx * trail;
      var y0 = p.y - p.vy * trail;
      sparkCtx.beginPath();
      sparkCtx.moveTo(x0, y0);
      sparkCtx.lineTo(p.x, p.y);
      sparkCtx.strokeStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (0.28 * fade) + ')';
      sparkCtx.lineWidth = p.size * 3.1;
      sparkCtx.stroke();
      sparkCtx.beginPath();
      sparkCtx.moveTo(x0, y0);
      sparkCtx.lineTo(p.x, p.y);
      var core = t < 0.22 ? (p.silver ? '255,255,255' : '255,250,232') : rgb[0] + ',' + rgb[1] + ',' + rgb[2];
      sparkCtx.strokeStyle = 'rgba(' + core + ',' + (0.95 * fade) + ')';
      sparkCtx.lineWidth = Math.max(0.6, p.size * (1.15 - t * 0.55));
      sparkCtx.stroke();
      if (t < 0.28) {
        sparkCtx.fillStyle = p.silver ? 'rgba(255,255,255,' + (0.9 * fade) + ')' : 'rgba(255,248,230,' + (0.95 * fade) + ')';
        sparkCtx.beginPath();
        sparkCtx.arc(p.x, p.y, Math.max(0.7, p.size * 0.55), 0, Math.PI * 2);
        sparkCtx.fill();
      }
    }
    return dpr;
  }

  function traceArrow(ctx) {
    ctx.beginPath();
    ctx.moveTo(0, 0.4);
    ctx.lineTo(13.4, 16.6);
    ctx.lineTo(5.15, 15.15);
    ctx.lineTo(5.15, 34.4);
    ctx.lineTo(-5.15, 34.4);
    ctx.lineTo(-5.15, 15.15);
    ctx.lineTo(-13.4, 16.6);
    ctx.closePath();
  }

  function drawArrow() {
    fit(arrowCanvas, arrowCtx);
    arrowCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (!visible || !primed || !fine.matches || overField) return;

    var scale = overClick ? 0.78 : 1.08;
    var alpha = overClick ? 0.68 : 1;
    var stretch = 1;
    if (!reduce.matches && performance.now() - lastMoveAt < 140) {
      stretch = 1 + clamp(Math.hypot(moveDX, moveDY) / 90, 0, 0.08);
    }

    arrowCtx.save();
    arrowCtx.translate(ringX, ringY);
    arrowCtx.globalAlpha = alpha * 0.95;
    var ringR = overClick ? 16 : 24;
    arrowCtx.beginPath();
    arrowCtx.arc(0, 0, ringR, 0, Math.PI * 2);
    arrowCtx.strokeStyle = 'rgba(18, 16, 14, 0.35)';
    arrowCtx.lineWidth = 3.4;
    arrowCtx.stroke();
    arrowCtx.beginPath();
    arrowCtx.arc(0, 0, ringR, 0, Math.PI * 2);
    arrowCtx.strokeStyle = 'rgba(236, 242, 245, 0.95)';
    arrowCtx.lineWidth = 1.35;
    arrowCtx.stroke();
    arrowCtx.beginPath();
    arrowCtx.arc(0, 0, ringR, angle - 0.55, angle + 0.85);
    arrowCtx.strokeStyle = 'rgba(222, 146, 82, 0.95)';
    arrowCtx.lineWidth = 2.15;
    arrowCtx.stroke();
    arrowCtx.restore();

    arrowCtx.save();
    arrowCtx.translate(arrowX, arrowY);
    arrowCtx.rotate(angle + Math.PI / 2);
    arrowCtx.scale(scale, scale);
    arrowCtx.transform(1, 0, tilt * 0.85, stretch, 0, 0);
    arrowCtx.globalAlpha = alpha;

    arrowCtx.save();
    arrowCtx.translate(2.4, 4.2);
    arrowCtx.fillStyle = 'rgba(14, 11, 9, 0.28)';
    traceArrow(arrowCtx);
    arrowCtx.fill();
    arrowCtx.restore();

    arrowCtx.save();
    arrowCtx.translate(1.15, 1.55);
    var alum = arrowCtx.createLinearGradient(-14, 0, 12, 36);
    alum.addColorStop(0, '#f7fbfc');
    alum.addColorStop(0.28, '#d5dee4');
    alum.addColorStop(0.46, '#ffffff');
    alum.addColorStop(0.62, '#8e9aa2');
    alum.addColorStop(1, '#d9e2e7');
    arrowCtx.fillStyle = alum;
    traceArrow(arrowCtx);
    arrowCtx.fill();
    arrowCtx.restore();

    var copper = arrowCtx.createLinearGradient(-12, 0, 14, 34);
    copper.addColorStop(0, '#f3c9a2');
    copper.addColorStop(0.2, '#e0944e');
    copper.addColorStop(0.37, '#fff1dc');
    copper.addColorStop(0.48, '#c4622e');
    copper.addColorStop(0.76, '#7e3b1c');
    copper.addColorStop(1, '#d48448');
    arrowCtx.fillStyle = copper;
    traceArrow(arrowCtx);
    arrowCtx.fill();

    arrowCtx.save();
    traceArrow(arrowCtx);
    arrowCtx.clip();
    var sheen = arrowCtx.createLinearGradient(-10 + tilt * 8, 0, 8 + tilt * 8, 30);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.42, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,246,232,0.42)');
    sheen.addColorStop(0.58, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    arrowCtx.fillStyle = sheen;
    arrowCtx.fillRect(-20, -4, 40, 42);

    var band = arrowCtx.createLinearGradient(0, 23.2, 0, 30.2);
    band.addColorStop(0, '#f8fbfc');
    band.addColorStop(0.35, '#c5d0d6');
    band.addColorStop(0.55, '#ffffff');
    band.addColorStop(1, '#7f8c94');
    arrowCtx.fillStyle = band;
    arrowCtx.fillRect(-5.15, 23.4, 10.3, 6.5);
    arrowCtx.fillStyle = 'rgba(255,255,255,0.85)';
    arrowCtx.fillRect(-5.15, 23.55, 10.3, 1.05);

    arrowCtx.beginPath();
    arrowCtx.moveTo(-0.4, 1.6);
    arrowCtx.lineTo(-11.6, 14.8);
    arrowCtx.strokeStyle = 'rgba(244, 250, 252, 0.92)';
    arrowCtx.lineWidth = 1.15;
    arrowCtx.lineCap = 'round';
    arrowCtx.stroke();
    arrowCtx.restore();

    arrowCtx.lineWidth = 0.8;
    arrowCtx.strokeStyle = 'rgba(28, 16, 10, 0.55)';
    traceArrow(arrowCtx);
    arrowCtx.stroke();
    arrowCtx.restore();
  }

  function fit(canvas, ctx) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, window.innerWidth);
    var h = Math.max(1, window.innerHeight);
    var pw = Math.round(w * dpr);
    var ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return dpr;
  }

  function frame(now) {
    if (document.hidden) {
      running = false;
      return;
    }
    var dt = lastFrame ? Math.min(0.034, (now - lastFrame) / 1000) : 0.016;
    lastFrame = now;
    var again = update(dt);
    drawSparks();
    drawArrow();
    if (again) raf = window.requestAnimationFrame(frame);
    else running = false;
  }

  function ensure() {
    if (running || document.hidden) return;
    running = true;
    lastFrame = 0;
    raf = window.requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      running = false;
      window.cancelAnimationFrame(raf);
    } else if (visible || alive > 0) {
      ensure();
    }
  });

  window.addEventListener('resize', function () {
    if (visible || alive > 0) ensure();
  });

  syncCursorClass();
  watch(fine, syncCursorClass);
  global.akCursor = { assessLoop: assessLoop };
})(typeof window !== 'undefined' ? window : this);
