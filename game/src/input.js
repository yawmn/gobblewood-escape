// Input: keyboard + pointer, with action edges (pressed this frame) and held
// state. Every action has a keyboard key and a pointer equivalent, so the
// game is playable with keyboard or mouse/touch alone.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

export function createInput(canvas) {
  let jumpHeld = false;
  let jumpPressed = false;
  let slideHeld = false;
  let actions = 0;

  function keyDown(event) {
    if (event.repeat) return;
    switch (event.code) {
      case 'Space':
      case 'ArrowUp':
      case 'KeyW':
        jumpHeld = true;
        jumpPressed = true;
        actions |= ACTION_CONFIRM;
        event.preventDefault();
        break;
      case 'ArrowDown':
      case 'KeyS':
        slideHeld = true;
        event.preventDefault();
        break;
      case 'KeyP':
      case 'Escape':
        actions |= ACTION_PAUSE;
        break;
      case 'KeyM':
        actions |= ACTION_MUTE;
        break;
      case 'KeyR':
        actions |= ACTION_RESTART;
        break;
      case 'Enter':
        actions |= ACTION_CONFIRM;
        break;
      default:
        break;
    }
  }

  function keyUp(event) {
    switch (event.code) {
      case 'Space':
      case 'ArrowUp':
      case 'KeyW':
        jumpHeld = false;
        break;
      case 'ArrowDown':
      case 'KeyS':
        slideHeld = false;
        break;
      default:
        break;
    }
  }

  // Pointer: tap/click = jump; hold the lower third = slide. A tap also
  // confirms on title/end screens (handled as ACTION_CONFIRM).
  function pointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    const y = (event.clientY - rect.top) / rect.height;
    if (y > 0.66) slideHeld = true;
    else {
      jumpHeld = true;
      jumpPressed = true;
    }
    actions |= ACTION_CONFIRM;
    event.preventDefault();
  }

  function pointerUp() {
    jumpHeld = false;
    slideHeld = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointerdown', pointerDown);
  window.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    // Consumed once per frame by the loop: { jumpPressed, jumpHeld, slideHeld }.
    takeFrame() {
      const frame = { jumpPressed, jumpHeld, slideHeld };
      jumpPressed = false;
      return frame;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    // Test hook: drive the game without real hardware.
    inject(frame) {
      if (frame.jumpPressed) jumpPressed = true;
      if (frame.jumpHeld !== undefined) jumpHeld = frame.jumpHeld;
      if (frame.slideHeld !== undefined) slideHeld = frame.slideHeld;
      if (frame.actions) actions |= frame.actions;
    },
  };
}
