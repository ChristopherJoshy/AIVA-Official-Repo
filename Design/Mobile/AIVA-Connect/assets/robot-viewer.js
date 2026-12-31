(function () {
  const SENSITIVITY = 0.75;
  const KEY_STEP = 15;
  const MIN_VELOCITY = 0.015;
  const MAX_VELOCITY = 0.6;
  const GLIDE_DECAY = 0.84;

  const normalize = (value) => ((value % 360) + 360) % 360;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  document.querySelectorAll('[data-robot-viewer]').forEach((viewer) => {
    const card = viewer.querySelector('.robot-viewer__card');
    const output = viewer.querySelector('[data-robot-angle]');
    const figure = viewer.closest('figure');
    let angle = 0;
    let dragging = false;
    let pointerId = null;
    let lastX = 0;
    let lastTime = 0;
    let velocity = 0;
    let frame = 0;

    const render = () => {
      const rounded = Math.round(normalize(angle));
      card.style.setProperty('--robot-angle', `${angle}deg`);
      if (output) {
        output.textContent = `${String(rounded).padStart(3, '0')}°`;
      }
      viewer.setAttribute('aria-valuenow', String(rounded));
      viewer.setAttribute('aria-valuetext', `${rounded} degrees`);
    };

    const cancelGlide = () => {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      viewer.classList.remove('is-gliding');
    };

    const glide = () => {
      let previous = performance.now();
      viewer.classList.add('is-gliding');
      const step = (now) => {
        const delta = Math.min(now - previous, 48);
        previous = now;
        angle += velocity * delta;
        velocity *= Math.pow(GLIDE_DECAY, delta / 16);
        render();
        if (Math.abs(velocity) > MIN_VELOCITY) {
          frame = requestAnimationFrame(step);
        } else {
          frame = 0;
          viewer.classList.remove('is-gliding');
        }
      };
      frame = requestAnimationFrame(step);
    };

    viewer.setAttribute('role', 'slider');
    viewer.setAttribute('tabindex', '0');
    viewer.setAttribute('aria-label', 'Rotate robot model');
    viewer.setAttribute('aria-valuemin', '0');
    viewer.setAttribute('aria-valuemax', '359');
    viewer.setAttribute('aria-orientation', 'horizontal');
    viewer.classList.add('is-ready');
    if (figure) {
      figure.classList.add('is-robot-ready');
    }

    viewer.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) {
        return;
      }
      cancelGlide();
      dragging = true;
      pointerId = event.pointerId;
      viewer.setPointerCapture(pointerId);
      viewer.classList.add('is-dragging');
      lastX = event.clientX;
      lastTime = performance.now();
      velocity = 0;
    });

    viewer.addEventListener('pointermove', (event) => {
      if (!dragging || event.pointerId !== pointerId) {
        return;
      }
      const now = performance.now();
      const deltaX = event.clientX - lastX;
      const elapsed = Math.max(now - lastTime, 1);
      angle += deltaX * SENSITIVITY;
      velocity = Math.max(-MAX_VELOCITY, Math.min(MAX_VELOCITY, (deltaX * SENSITIVITY) / elapsed));
      lastX = event.clientX;
      lastTime = now;
      render();
    });

    const release = (event) => {
      if (!dragging || event.pointerId !== pointerId) {
        return;
      }
      dragging = false;
      viewer.classList.remove('is-dragging');
      if (viewer.hasPointerCapture(pointerId)) {
        viewer.releasePointerCapture(pointerId);
      }
      pointerId = null;
      if (!reducedMotion.matches && Math.abs(velocity) > MIN_VELOCITY) {
        glide();
      }
    };

    viewer.addEventListener('pointerup', release);
    viewer.addEventListener('pointercancel', release);

    viewer.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') {
        angle -= KEY_STEP;
      } else if (event.key === 'ArrowRight') {
        angle += KEY_STEP;
      } else if (event.key === 'Home') {
        angle = 0;
      } else {
        return;
      }
      event.preventDefault();
      render();
    });

    viewer.addEventListener('dblclick', () => {
      cancelGlide();
      angle = 0;
      render();
    });

    render();
  });
})();
