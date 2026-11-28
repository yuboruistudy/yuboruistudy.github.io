(() => {
  'use strict';

  function mountField() {
    const canvas = document.getElementById('field');
    const ctx = canvas?.getContext('2d', { alpha: false });
    if (!ctx) return;

    const scene = canvas.closest('section') || canvas.parentElement;
    const sky = document.createElement('canvas');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const economical = navigator.hardwareConcurrency <= 4 || navigator.connection?.saveData;
    const far = 17;
    const near = 0.82;
    let width = 0, height = 0, dpr = 1, compact = false;
    let columns, prevX, prevY, nextX, nextY, wire, flash, ground, orbit;
    let frame = 0, last = 0, time = 0, visible = true;
    let pointerX = 0, pointerY = 0, cameraX = 0, cameraY = 0;

    function motionAllowed() {
      const setting = document.documentElement.dataset.motion;
      return setting ? setting === 'on' : !reduced.matches;
    }

    function gradient(stops) {
      const color = ctx.createLinearGradient(0, 0, width, 0);
      stops.forEach(([point, value]) => color.addColorStop(point, value));
      return color;
    }

    function paintAtmosphere() {
      sky.width = Math.round(width);
      sky.height = Math.round(height);
      const c = sky.getContext('2d');
      c.fillStyle = '#090815';
      c.fillRect(0, 0, width, height);

      function glow(x, y, rx, ry, rgb, opacity) {
        c.save();
        c.translate(width * x, height * y);
        c.scale(width * rx, height * ry);
        const gradient = c.createRadialGradient(0, 0, 0, 0, 0, 1);
        gradient.addColorStop(0, 'rgba(' + rgb + ',' + opacity + ')');
        gradient.addColorStop(0.45, 'rgba(' + rgb + ',' + opacity * 0.43 + ')');
        gradient.addColorStop(1, 'rgba(' + rgb + ',0)');
        c.fillStyle = gradient;
        c.fillRect(-1, -1, 2, 2);
        c.restore();
      }
      glow(0.7, 0.42, 0.67, 0.61, '88,43,159', 0.42);
      glow(0.9, 0.50, 0.38, 0.30, '24,119,151', 0.29);
      glow(0.47, 0.53, 0.53, 0.17, '85,48,165', 0.30);
      glow(0.12, 0.20, 0.38, 0.53, '24,33,96', 0.22);

      let seed = 8311;
      function random() {
        seed = (1664525 * seed + 1013904223) >>> 0;
        return seed / 4294967296;
      }
      const stars = Math.min(138, Math.round(width * height / 5200));
      for (let i = 0; i < stars; i++) {
        const x = random() * width, y = random() * height * 0.63;
        const intensity = random();
        const r = 0.38 + intensity * intensity * 0.81;
        c.fillStyle = 'rgba(208,224,255,' + (0.17 + intensity * 0.55) + ')';
        c.beginPath();
        c.arc(x, y, r, 0, 2 * Math.PI);
        c.fill();
        if (i % 29 === 11) {
          c.fillRect(x - 2.5, y - 0.34, 5, 0.68);
          c.fillRect(x - 0.34, y - 2.5, 0.68, 5);
        }
      }

      // A single tilted instrument orbit crosses the sky, with a faint offset echo.
      orbit = {
        x: width * 0.77, y: height * (compact ? 0.29 : 0.34),
        rx: Math.max(width * 0.31, height * 0.28), ry: height * 0.162, angle: -0.28,
      };
      c.save();
      c.translate(orbit.x, orbit.y);
      c.rotate(orbit.angle);
      c.lineWidth = 0.85;
      c.strokeStyle = 'rgba(153,166,255,0.24)';
      c.beginPath();
      c.ellipse(0, 0, orbit.rx, orbit.ry, 0, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = 'rgba(102,180,209,0.13)';
      c.beginPath();
      c.ellipse(0, 0, orbit.rx * 1.036, orbit.ry * 1.09, 0, 3.2, 5.76);
      c.stroke();
      c.restore();
    }

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      const w = Math.round(bounds.width), h = Math.round(bounds.height);
      if (!w || !h) return;
      const small = w < 700;
      const pixelBudget = small || economical ? 1150000 : 2300000;
      const ratio = Math.min(window.devicePixelRatio || 1, small || economical ? 1.4 : 1.75,
        Math.sqrt(pixelBudget / (w * h)));
      if (w === width && h === height && ratio === dpr) return;
      width = w;
      height = h;
      compact = small;
      dpr = ratio;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      wire = gradient([[0,'#60d9fa'],[0.21,'#529ce2'],[0.46,'#8e76fb'],
        [0.67,'#c48cff'],[0.83,'#829dff'],[1,'#65e5ec']]);
      flash = gradient([[0,'#8ef8ff'],[0.40,'#ad9cff'],[0.68,'#edc3ff'],[1,'#aafff6']]);
      ground = gradient([[0,'#071825'],[0.28,'#0c142c'],[0.53,'#18112e'],
        [0.74,'#1a1233'],[1,'#0a1b2d']]);
      const n = compact || economical ? 74 : 118;
      const extent = (w / h) * 16.6;
      columns = Float32Array.from({ length: n + 1 }, (_, i) => {
        const u = (i * 2 - n) / n;
        return extent * (0.29 * u + 0.71 * u * u * u);
      });
      prevX = new Float32Array(n + 1);
      prevY = new Float32Array(n + 1);
      nextX = new Float32Array(n + 1);
      nextY = new Float32Array(n + 1);
      paintAtmosphere();
      if (!document.hidden && visible) paint(motionAllowed() ? time : 0);
    }

    function orbitLight(t) {
      const angle = 4.36 + t * 0.12;
      ctx.save();
      ctx.translate(orbit.x, orbit.y);
      ctx.rotate(orbit.angle);
      ctx.strokeStyle = 'rgba(144,207,255,.6)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.ellipse(0, 0, orbit.rx, orbit.ry, 0, angle - 0.12, angle);
      ctx.stroke();
      ctx.fillStyle = '#d5efff';
      ctx.shadowBlur = 7;
      ctx.shadowColor = '#63cfff';
      ctx.beginPath();
      ctx.arc(orbit.rx * Math.cos(angle), orbit.ry * Math.sin(angle), 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function paint(t) {
      if (!width || !height) return;
      ctx.globalAlpha = 1;
      ctx.drawImage(sky, 0, 0, width, height);
      orbitLight(t);

      const travel = 3.2 + t * 0.36;
      const step = compact || economical ? 0.29 : 0.235;
      const xEye = cameraX * 0.17;
      const horizon = height * (compact ? 0.52 : 0.40) + cameraY * height * 0.008;
      const xCenter = width * (compact ? 0.53 : 0.55) + cameraX * width * 0.007;
      const lens = height * (compact ? 0.48 : 0.64);
      const eyeHeight = compact ? 2.84 : 2.73;
      const lastColumn = columns.length - 1;
      let first = true, start = 0, end = lastColumn;
      let row = Math.floor((travel + far) / step);
      for (; row * step - travel > near; row--) {
        const worldZ = row * step;
        const z = worldZ - travel;
        const projection = lens / z;
        // Follow the two banks of a curved valley. Smaller folds break up their silhouettes.
        const valley = 0.68 * Math.sin(worldZ * 0.46) + 0.52 * Math.sin(worldZ * 0.17 - 1);
        const westRidge = valley - 2.55 + 0.55 * Math.sin(worldZ * 0.74);
        const eastRidge = valley + 2.95 + 0.62 * Math.sin(worldZ * 0.55 + 0.8);
        const westPeak = 1.22 + 0.46 * Math.sin(worldZ * 0.81) + 0.28 * Math.cos(worldZ * 0.32);
        const eastPeak = 1.47 + 0.56 * Math.cos(worldZ * 0.71 - 0.5) + 0.24 * Math.sin(worldZ * 0.26);
        while (start + 1 < end && xCenter + (columns[start + 1] - xEye) * projection < -4) start++;
        while (end - 1 > start && xCenter + (columns[end - 1] - xEye) * projection > width + 4) end--;
        for (let i = start; i <= end; i++) {
          const x = columns[i];
          const dxWest = x - westRidge, dxEast = x - eastRidge;
          const relief = westPeak * Math.exp(-dxWest * dxWest * 0.50)
            + eastPeak * Math.exp(-dxEast * dxEast * 0.37)
            + 0.24 * Math.sin(1.18 * x + 0.62 * worldZ)
            + 0.19 * Math.cos(0.73 * x - 1.03 * worldZ)
            + 0.075 * Math.sin(2.33 * x + 1.77 * worldZ);
          nextX[i] = xCenter + (x - xEye) * projection;
          nextY[i] = horizon + (eyeHeight - relief) * projection;
        }

        const fog = (1 - z / far) ** 1.32;
        const wave = Math.max(0, Math.cos(z * 1.12 + t * 0.82 - 3.7)) ** 24;
        if (!first) {
          // Paint back to front so the near ridges occlude the wire on the far bank.
          ctx.beginPath();
          ctx.moveTo(prevX[start], prevY[start]);
          for (let i = start + 1; i <= end; i++) ctx.lineTo(prevX[i], prevY[i]);
          for (let i = end; i >= start; i--) ctx.lineTo(nextX[i], nextY[i]);
          ctx.closePath();
          ctx.fillStyle = ground;
          ctx.globalAlpha = 0.30 + fog * 0.64;
          ctx.fill();
          ctx.strokeStyle = wire;
          ctx.lineWidth = 0.68 + fog * 0.34;
          ctx.globalAlpha = 0.11 + fog * 0.58;
          ctx.beginPath();
          for (let i = start; i <= end; i++) {
            ctx.moveTo(prevX[i], prevY[i]);
            ctx.lineTo(nextX[i], nextY[i]);
          }
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(nextX[start], nextY[start]);
        for (let i = start + 1; i <= end; i++) ctx.lineTo(nextX[i], nextY[i]);
        if (wave > 0.43 && fog > 0.18) {
          ctx.strokeStyle = flash;
          ctx.lineWidth = 3.9;
          ctx.globalAlpha = wave * fog * 0.17;
          ctx.stroke();
        }
        ctx.strokeStyle = wave > 0.46 ? flash : wire;
        ctx.lineWidth = 0.65 + fog * 0.53 + wave * 0.44;
        ctx.globalAlpha = Math.min(0.96, 0.09 + fog * 0.69 + wave * 0.24);
        ctx.stroke();
        [prevX, nextX] = [nextX, prevX];
        [prevY, nextY] = [nextY, prevY];
        first = false;
      }
      ctx.globalAlpha = 1;
    }

    function loop(now) {
      frame = 0;
      const interval = 1000 / (compact || economical ? 24 : 30);
      if (!last || now - last >= interval - 1) {
        const elapsed = last ? Math.min((now - last) / 1000, 0.09) : 0;
        last = now;
        time += elapsed;
        cameraX += (pointerX - cameraX) * 0.09;
        cameraY += (pointerY - cameraY) * 0.09;
        paint(time);
      }
      frame = requestAnimationFrame(loop);
    }

    function sync() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      if (document.hidden || !visible) return;
      if (motionAllowed()) frame = requestAnimationFrame(loop);
      else {
        cameraX = cameraY = pointerX = pointerY = 0;
        paint(0);
      }
    }
    scene.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || !motionAllowed()) return;
      const bounds = canvas.getBoundingClientRect();
      pointerX = (event.clientX - bounds.left) / bounds.width * 2 - 1;
      pointerY = (event.clientY - bounds.top) / bounds.height * 2 - 1;
    }, { passive: true });
    scene.addEventListener('pointerleave', () => { pointerX = pointerY = 0; });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(canvas);
    }
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
    else window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('motionchange', sync);
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener?.('change', sync);
    resize();
    sync();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountField, { once: true });
  else mountField();
})();
