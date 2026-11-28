(() => {
  'use strict';

  function mountTrustDiagram() {
    const canvas = document.getElementById('trust-diagram');
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    if (!canvas.hasAttribute('tabindex')) canvas.tabIndex = 0;
    canvas.style.touchAction = 'pan-y';
    canvas.style.cursor = 'grab';

    // Each bit gives the sign of one coordinate. An edge changes just one bit.
    const vertices = Array.from({ length: 16 }, (_, index) =>
      [0, 1, 2, 3].map(axis => (index & (1 << axis)) ? 1 : -1)
    );
    const edges = [];
    vertices.forEach((_, index) => {
      for (let axis = 0; axis < 4; axis += 1) {
        const neighbor = index ^ (1 << axis);
        if (index < neighbor) edges.push({ start: index, end: neighbor, axis });
      }
    });

    let yaw = -0.55;
    let pitch = 0.33;
    let phase = 0.15;
    let pointer = null;
    let frame = null;
    let visible = !('IntersectionObserver' in window);
    let lastTick = null;
    let lastInteraction = -Infinity;
    let signalTime = 0;
    const motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const signalPaths = [
      { path: [0, 1, 3, 7, 15, 14, 12, 8], color: '179,253,132', offset: 0.55 },
      { path: [3, 11, 9, 13, 5, 4, 6, 2], color: '170,143,255', offset: 2.5 },
      { path: [2, 6, 14, 10], color: '124,227,255', offset: 1.3 }
    ];

    function allowsMotion() {
      const setting = document.documentElement.dataset.motion;
      return setting ? setting === 'on' : !motionPreference?.matches;
    }

    function project([x, y, z, w]) {
      // Rotate through the XW and ZW planes, then project 4D → 3D → 2D.
      const x4 = x * Math.cos(phase) - w * Math.sin(phase);
      const w4 = x * Math.sin(phase) + w * Math.cos(phase);
      const z4 = z * Math.cos(0.12) - w4 * Math.sin(0.12);
      const depth4 = z * Math.sin(0.12) + w4 * Math.cos(0.12);
      const scale4 = 3.0 / (3.0 - depth4);
      const side = x4 * Math.cos(yaw) + z4 * Math.sin(yaw);
      const forward = -x4 * Math.sin(yaw) + z4 * Math.cos(yaw);
      const height = y * Math.cos(pitch) - forward * Math.sin(pitch);
      const depth = (y * Math.sin(pitch) + forward * Math.cos(pitch)) * scale4;
      const scale3 = 7 / (7 - depth);
      return { x: side * scale4 * scale3, y: -height * scale4 * scale3, depth };
    }

    function draw(time) {
      frame = null;
      if (!visible || document.hidden) return;
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      const animate = allowsMotion();
      const elapsed = lastTick === null ? 0 : Math.min((time - lastTick) / 1000, 0.05);
      lastTick = animate ? time : null;
      if (animate) {
        signalTime += elapsed * 0.82;
        if (!pointer && time - lastInteraction > 1300) {
          yaw += elapsed * 0.18;
          phase += elapsed * 0.045;
        }
      }
      const ratio = window.devicePixelRatio || 1;
      const pixelWidth = Math.max(1, Math.round(width * ratio));
      const pixelHeight = Math.max(1, Math.round(height * ratio));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
      context.clearRect(0, 0, width, height);
      const radius = Math.min(height * 0.65, width * 0.56);
      const aura = context.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, radius);
      aura.addColorStop(0, 'rgba(98,66,228,0.23)');
      aura.addColorStop(0.58, 'rgba(62,69,175,0.09)');
      aura.addColorStop(1, 'rgba(8,12,27,0)');
      context.fillStyle = aura;
      context.fillRect(0, 0, width, height);

      const points = vertices.map(project);
      const xs = points.map(point => point.x);
      const ys = points.map(point => point.y);
      const left = Math.min(...xs), right = Math.max(...xs);
      const top = Math.min(...ys), bottom = Math.max(...ys);
      const scale = Math.min(width * 0.83 / (right - left), height * 0.80 / (bottom - top));
      for (const point of points) {
        point.x = width / 2 + (point.x - (left + right) / 2) * scale;
        point.y = height / 2 + (point.y - (top + bottom) / 2) * scale;
      }

      // A light wash on two cell faces keeps their orientation legible.
      for (const [indices, color] of [
        [[8, 9, 11, 10], 'rgba(93,146,255,0.095)'],
        [[0, 2, 6, 4], 'rgba(156,86,255,0.145)']
      ]) {
        context.beginPath();
        indices.forEach((id, i) => {
          const { x, y } = points[id];
          if (i === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        });
        context.closePath();
        context.fillStyle = color;
        context.fill();
      }

      const depthOfEdge = edge => points[edge.start].depth + points[edge.end].depth;
      const strokes = edges.slice().sort((a, b) => depthOfEdge(a) - depthOfEdge(b));
      context.lineCap = 'round';
      for (const edge of strokes) {
        const a = points[edge.start], b = points[edge.end];
        const near = Math.min(1, Math.max(0, (depthOfEdge(edge) + 4) / 8));
        const outer = edge.start >= 8;
        const bridge = edge.axis === 3;
        const color = bridge ? '134,149,255' : outer ? '121,222,255' : '184,129,255';
        const opacity = bridge ? 0.43 + 0.27 * near : 0.57 + 0.42 * near;
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.lineTo(b.x, b.y);
        if (!bridge) {
          context.lineWidth = pointer ? 7.2 : 5.0;
          context.strokeStyle = 'rgba(' + color + ',' + (0.035 + near * 0.045) + ')';
          context.stroke();
        }
        context.strokeStyle = 'rgba(' + color + ',' + opacity + ')';
        context.lineWidth = bridge ? 1.0 : outer ? 1.35 + near * 0.55 : 1.2 + near * 0.38;
        context.stroke();
      }

      points.forEach((point, id) => {
        const selected = id === 7 || id === 12;
        if (selected) {
          context.beginPath();
          context.arc(point.x, point.y, 6.4, 0, Math.PI * 2);
          context.strokeStyle = 'rgba(225,247,126,0.40)';
          context.lineWidth = 0.85;
          context.stroke();
        }
        context.beginPath();
        context.arc(point.x, point.y, selected ? 3.2 : 1.9, 0, Math.PI * 2);
        context.fillStyle = selected ? '#d6ff98' : id >= 8 ? '#c7f7ff' : '#e4c7ff';
        context.fill();
      });

      for (const { path, color, offset } of signalPaths) {
        const position = (signalTime + offset) % path.length;
        const edge = Math.floor(position), t = position - edge;
        const a = points[path[edge]], b = points[path[(edge + 1) % path.length]];
        const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        const tail = Math.max(0, t - 0.23);
        const tailX = a.x + (b.x - a.x) * tail, tailY = a.y + (b.y - a.y) * tail;
        if (Math.hypot(x - tailX, y - tailY) > 0.5) {
          const streak = context.createLinearGradient(tailX, tailY, x, y);
          streak.addColorStop(0, 'rgba(' + color + ',0)');
          streak.addColorStop(1, 'rgba(' + color + ',0.96)');
          context.beginPath();
          context.moveTo(tailX, tailY);
          context.lineTo(x, y);
          context.lineWidth = 2.25;
          context.strokeStyle = streak;
          context.stroke();
        }
        const halo = context.createRadialGradient(x, y, 0, x, y, 8.5);
        halo.addColorStop(0, 'rgba(' + color + ',0.78)');
        halo.addColorStop(0.32, 'rgba(' + color + ',0.35)');
        halo.addColorStop(1, 'rgba(' + color + ',0)');
        context.fillStyle = halo;
        context.fillRect(x - 8.5, y - 8.5, 17, 17);
        context.fillStyle = '#f4ffff';
        context.beginPath();
        context.arc(x, y, 1.55, 0, Math.PI * 2);
        context.fill();
      }
      if (animate) requestDraw();
    }

    function requestDraw() {
      if (visible && !document.hidden && frame === null) frame = window.requestAnimationFrame(draw);
    }

    function syncMotion() {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
      lastTick = null;
      requestDraw();
    }

    function rotate(dx, dy) {
      yaw += dx * 0.008;
      phase += dx * 0.0025;
      pitch += dy * 0.008;
      lastInteraction = performance.now();
      requestDraw();
    }

    canvas.addEventListener('pointerdown', event => {
      if (pointer || event.button !== 0) return;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
      requestDraw();
    });
    canvas.addEventListener('pointermove', event => {
      if (!pointer || event.pointerId !== pointer.id) return;
      rotate(event.clientX - pointer.x, event.clientY - pointer.y);
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    });
    function release(event) {
      if (!pointer || event.pointerId !== pointer.id) return;
      pointer = null;
      canvas.style.cursor = 'grab';
      lastInteraction = performance.now();
      requestDraw();
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('lostpointercapture', release);
    canvas.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      rotate(event.key === 'ArrowLeft' ? -13 : 13, 0);
    });

    if ('ResizeObserver' in window) new ResizeObserver(requestDraw).observe(canvas);
    window.addEventListener('resize', requestDraw);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        syncMotion();
      }).observe(canvas);
    }
    document.addEventListener('motionchange', syncMotion);
    document.addEventListener('visibilitychange', syncMotion);
    motionPreference?.addEventListener('change', syncMotion);

    function watchPixelRatio() {
      if (!window.matchMedia) return;
      const query = window.matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
      if (!query.addEventListener) return;
      query.addEventListener('change', () => {
        requestDraw();
        watchPixelRatio();
      }, { once: true });
    }
    watchPixelRatio();
    requestDraw();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountTrustDiagram, { once: true });
  } else {
    mountTrustDiagram();
  }
})();
