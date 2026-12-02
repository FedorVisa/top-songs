import { LED_FONT } from './led.js';

export function initializeLEDField(canvas, tracks, reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')) {
  const context = canvas.getContext('2d');
  let dotPitch = 0;
  const cutoutDigits = [
    ['010', '110', '010', '010', '010', '010', '111'],
    ['11111', '10001', '10001', '10001', '10001', '10001', '11111'],
    ['11111', '10001', '10001', '10001', '10001', '10001', '11111'],
  ];
  const ribbons = [];
  let active = false;
  let width = 0;
  let height = 0;
  let offset = 0;
  let lastTime = 0;
  let animationFrame = 0;

  function createRibbon(tracks) {
    const letters = tracks.flatMap(track => {
      const title = track.title.toUpperCase()
        .replace(/[—–−]/g, '-')
        .replace(/[’‘]/g, "'")
        .replace(/[“”]/g, '"');
      return Array.from(title).map(character => ({
        glyph: LED_FONT[character] ||
          LED_FONT[character.normalize('NFD').replace(/[\u0300-\u036f]/g, '')] ||
          LED_FONT['?'],
        color: track.accent,
      }));
    });
    const ribbon = document.createElement('canvas');
    ribbon.width = letters.length * 6 * dotPitch;
    ribbon.height = 7 * dotPitch;
    const pen = ribbon.getContext('2d');
    letters.forEach(({ glyph, color }, index) => {
      pen.fillStyle = color;
      glyph.split('/').forEach((row, y) => {
        Array.from(row).forEach((pixel, x) => {
          pen.globalAlpha = pixel === '1' ? 1 : .1;
          pen.beginPath();
          pen.arc((index * 6 + x + .5) * dotPitch, (y + .5) * dotPitch, dotPitch * .35, 0, Math.PI * 2);
          pen.fill();
        });
      });
    });
    return ribbon;
  }

  function paint() {
    context.clearRect(0, 0, width, height);
    const rowHeight = 7 * dotPitch + 8;
    for (let row = 0; row * rowHeight < height; row++) {
      const ribbon = ribbons[row % ribbons.length];
      const phase = (offset * (1 + row % 4 * .12) + row * 179) % ribbon.width;
      for (let x = -phase; x < width; x += ribbon.width) {
        context.drawImage(ribbon, x, row * rowHeight);
      }
    }

    context.save();
    context.globalCompositeOperation = 'destination-out';
    const digitGap = 1;
    const columns = cutoutDigits.reduce((sum, digit) => sum + digit[0].length, 0) +
      digitGap * (cutoutDigits.length - 1);
    const cellSize = Math.min(width * .78 / columns, height * .64 / 7);
    let left = (width - columns * cellSize) / 2;
    const top = (height - 7 * cellSize) / 2;
    context.beginPath();
    for (const digit of cutoutDigits) {
      digit.forEach((row, y) => {
        Array.from(row).forEach((pixel, x) => {
          if (pixel === '1') context.rect(left + x * cellSize, top + y * cellSize, cellSize, cellSize);
        });
      });
      left += (digit[0].length + digitGap) * cellSize;
    }
    context.fill();
    context.restore();
  }

  function resize() {
    if (!active) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const nextPitch = width <= 800 ? 2 : 3;
    if (dotPitch !== nextPitch) {
      dotPitch = nextPitch;
      ribbons.length = 0;
      for (let index = 0; index < tracks.length; index += 10) {
        ribbons.push(createRibbon(tracks.slice(index, index + 10)));
      }
    }
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint();
  }

  function advance(time) {
    offset += Math.min(time - lastTime, 50) * .025;
    lastTime = time;
    paint();
    animationFrame = requestAnimationFrame(advance);
  }

  function updateMotion() {
    cancelAnimationFrame(animationFrame);
    if (!active) return;
    if (document.hidden || reducedMotion.matches) {
      paint();
      return;
    }
    lastTime = performance.now();
    animationFrame = requestAnimationFrame(advance);
  }

  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', updateMotion);
  reducedMotion.addEventListener('change', updateMotion);

  return {
    setActive(value) {
      active = value;
      if (active) {
        resize();
        canvas.dataset.ready = 'true';
      }
      updateMotion();
    },
  };
}
