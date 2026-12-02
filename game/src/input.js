// Keyboard and mouse input for Crescent Grand Prix.
// Driving keys: W/Up accelerates, S/Down brakes and reverses, A/D or the
// arrow keys steer, Space is the handbrake for drifting, Shift spends the
// boost meter. R puts the car back on the road, P pauses, M mutes.
// The mouse drives too: hold the button to accelerate and point where the
// car should go; clicks operate the menus.

export function createInputState(canvas) {
  const input = {
    keysDown: new Set(),
    keysPressed: new Set(),
    mouse: { x: 512, y: 320, down: false, clicked: false },
  };

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      event.preventDefault();
    }
    if (!input.keysDown.has(code)) input.keysPressed.add(code);
    input.keysDown.add(code);
  });
  window.addEventListener('keyup', (event) => {
    input.keysDown.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keysDown.clear();
    input.mouse.down = false;
  });

  function toCanvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }
  canvas.addEventListener('mousemove', (event) => {
    const point = toCanvasPoint(event);
    input.mouse.x = point.x;
    input.mouse.y = point.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = toCanvasPoint(event);
    input.mouse.x = point.x;
    input.mouse.y = point.y;
    input.mouse.down = true;
    input.mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
  });

  input.consumePressed = (code) => {
    const was = input.keysPressed.has(code);
    input.keysPressed.delete(code);
    return was;
  };
  input.endFrame = () => {
    input.keysPressed.clear();
    input.mouse.clicked = false;
  };
  return input;
}

export function readPlayerControls(input, carScreenPoint) {
  const down = (code) => input.keysDown.has(code);
  const controls = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };
  if (down('KeyW') || down('ArrowUp')) controls.throttle = 1;
  if (down('KeyS') || down('ArrowDown')) controls.brake = 1;
  if (down('KeyA') || down('ArrowLeft')) controls.steer -= 1;
  if (down('KeyD') || down('ArrowRight')) controls.steer += 1;
  if (down('Space')) controls.handbrake = true;
  if (down('ShiftLeft') || down('ShiftRight')) controls.boost = true;

  if (input.mouse.down && carScreenPoint) {
    controls.throttle = 1;
    const dx = input.mouse.x - carScreenPoint.x;
    const dy = input.mouse.y - carScreenPoint.y;
    if (Math.hypot(dx, dy) > 26) {
      controls.steer = Math.max(-1, Math.min(1, dx / 150));
      if (dy > 120) controls.brake = 0.7;
    }
  }
  return controls;
}

export function pointInRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}
