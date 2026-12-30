(function () {
  'use strict';

  let press = null;
  let visible = null;
  let suppress = null;
  let holdTimer;
  let closeTimer;

  const controlFor = (event) => event.target instanceof Element
    ? event.target.closest('button.compact-icon[data-icon-label]')
    : null;

  function hideLabel() {
    window.clearTimeout(closeTimer);
    visible?.removeAttribute('data-show-label');
    visible = null;
    suppress = null;
  }

  document.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    window.clearTimeout(holdTimer);
    hideLabel();
    press = null;

    const control = controlFor(event);
    if (!control || control.disabled || !['touch', 'pen'].includes(event.pointerType)) return;
    press = { control, pointer: event.pointerId, x: event.clientX, y: event.clientY, shown: false };
    holdTimer = window.setTimeout(() => {
      if (!press || !press.control.isConnected) return;
      visible = press.control;
      visible.setAttribute('data-show-label', '');
      press.shown = true;
    }, 480);
  });

  document.addEventListener('pointermove', (event) => {
    if (!press || event.pointerId !== press.pointer) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) {
      window.clearTimeout(holdTimer);
    }
  });

  document.addEventListener('pointerup', (event) => {
    if (!press || event.pointerId !== press.pointer) return;
    window.clearTimeout(holdTimer);
    if (press.shown) {
      suppress = press.control;
      closeTimer = window.setTimeout(hideLabel, 1200);
    }
    press = null;
  });

  document.addEventListener('pointercancel', (event) => {
    if (press?.pointer !== event.pointerId) return;
    window.clearTimeout(holdTimer);
    press = null;
    hideLabel();
  });

  document.addEventListener('click', (event) => {
    if (suppress && controlFor(event) === suppress && event.detail > 0) {
      event.preventDefault();
      event.stopImmediatePropagation();
      suppress = null;
    }
  }, true);

  document.addEventListener('contextmenu', (event) => {
    if (controlFor(event) && (press?.shown || ['touch', 'pen'].includes(event.pointerType))) {
      event.preventDefault();
    }
  });
}());
