(() => {
  'use strict';

  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(any-hover: hover) and (any-pointer: fine)');
  const storageKey = 'borui-portfolio.motion';
  let preference;
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored === 'on' || stored === 'off') preference = stored;
  } catch {
    // File previews and browsers with storage disabled still support the switch.
  }

  function currentSetting() {
    return preference || (reducedMotion.matches ? 'off' : 'on');
  }

  root.dataset.motion = currentSetting();

  function mount() {
    const button = document.getElementById('motion-toggle');
    const label = document.getElementById('motion-label');
    const panels = document.querySelectorAll('.portrait-art, .project-art, .feature-copy');
    let frame = 0;
    let point;

    function reset(panel) {
      if (point?.panel === panel) {
        cancelAnimationFrame(frame);
        point = undefined;
        frame = 0;
      }
      delete panel.dataset.pointer;
      for (const property of ['--tilt-x', '--tilt-y', '--look-x', '--look-y', '--mx', '--my']) {
        panel.style.removeProperty(property);
      }
    }

    function applySetting() {
      const setting = currentSetting();
      root.dataset.motion = setting;
      button?.setAttribute('aria-pressed', String(setting === 'on'));
      if (label) label.textContent = setting === 'on' ? '动效开' : '动效关';
      panels.forEach(reset);
      document.dispatchEvent(new CustomEvent('motionchange', { detail: { enabled: setting === 'on' } }));
    }

    function drawPointer() {
      frame = 0;
      if (!point) return;
      const { panel, clientX, clientY } = point;
      const bounds = panel.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const x = Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width));
      const y = Math.max(0, Math.min(1, (clientY - bounds.top) / bounds.height));
      panel.dataset.pointer = 'active';
      panel.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      panel.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      if (panel.classList.contains('portrait-art')) {
        panel.style.setProperty('--tilt-x', ((0.5 - y) * 8).toFixed(2) + 'deg');
        panel.style.setProperty('--tilt-y', ((x - 0.5) * 8).toFixed(2) + 'deg');
        panel.style.setProperty('--look-x', ((x - 0.5) * 10).toFixed(2) + 'px');
        panel.style.setProperty('--look-y', ((y - 0.5) * 10).toFixed(2) + 'px');
      }
    }

    function track(event) {
      const panel = event.currentTarget;
      if (root.dataset.motion !== 'on' || !finePointer.matches || event.pointerType === 'touch') {
        if (panel.dataset.pointer || point?.panel === panel) reset(panel);
        return;
      }
      point = { panel, clientX: event.clientX, clientY: event.clientY };
      if (!frame) frame = requestAnimationFrame(drawPointer);
    }

    panels.forEach(panel => {
      panel.addEventListener('pointerenter', track, { passive: true });
      panel.addEventListener('pointermove', track, { passive: true });
      panel.addEventListener('pointerleave', () => reset(panel));
      panel.addEventListener('pointercancel', () => reset(panel));
    });
    finePointer.addEventListener('change', () => panels.forEach(reset));
    reducedMotion.addEventListener('change', () => {
      if (!preference) applySetting();
    });
    button?.addEventListener('click', () => {
      preference = currentSetting() === 'on' ? 'off' : 'on';
      try {
        window.localStorage.setItem(storageKey, preference);
      } catch {
        // Keep the choice in memory for this visit.
      }
      applySetting();
    });
    applySetting();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
