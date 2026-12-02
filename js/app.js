import { initializeAtlas, writeArchiveHash } from './atlas.js';
import { initializePosterTypography } from './poster-layout.js';

const posterLayout = document.body.dataset.layout === 'poster';

const glyphs = ' .,:;il!|/\\trfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$';
const asciiStates = new WeakMap();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const slideTransitionDuration = 480;
const wheelStepThreshold = 24;
const wheelGestureGap = 150;
const swipeThreshold = 36;

const num = n => String(n).padStart(2, '0');

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function paintGlyph(state, cell, glyphIndex = cell.glyph, clear = true) {
  const { ctx, dx, dy } = state;
  if (clear) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(cell.x * dx, cell.y * dy, dx, dy);
    ctx.clip();
    ctx.clearRect(cell.x * dx, cell.y * dy, dx, dy);
  }
  ctx.fillStyle = cell.color;
  ctx.fillText(glyphs[glyphIndex], (cell.x + .5) * dx, (cell.y + .53) * dy, dx * .98);
  if (clear) ctx.restore();
}

function drawDetailed(canvas, image) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const cols = 142;
  const rows = 71;
  const dx = size / cols;
  const dy = size / rows;

  const sample = document.createElement('canvas');
  sample.width = cols;
  sample.height = rows;
  const sampleContext = sample.getContext('2d');
  sampleContext.drawImage(image, 0, 0, cols, rows);
  const pixels = sampleContext.getImageData(0, 0, cols, rows).data;

  ctx.clearRect(0, 0, size, size);
  ctx.font = `${dy * .93}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const state = { ctx, dx, dy, cells: [], changed: [] };
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const offset = (y * cols + x) * 4;
      const r = pixels[offset];
      const g = pixels[offset + 1];
      const b = pixels[offset + 2];
      const brightness = Math.pow((.2126 * r + .7152 * g + .0722 * b) / 255, .73);
      const glyph = Math.round(brightness * (glyphs.length - 1));
      if (!glyph) continue;

      const red = Math.min(255, Math.round(r * .97 + 27));
      const green = Math.min(255, Math.round(g * .97 + 27));
      const blue = Math.min(255, Math.round(b * .97 + 27));
      const alpha = Math.min(1, .78 + .23 * brightness);
      const cell = { x, y, glyph, color: `rgba(${red},${green},${blue},${alpha})` };
      state.cells.push(cell);
      paintGlyph(state, cell, glyph, false);
    }
  }
  asciiStates.set(canvas, state);
}

function restoreGlyphs(canvas) {
  const state = canvas && asciiStates.get(canvas);
  if (!state) return;
  for (const cell of state.changed) paintGlyph(state, cell);
  state.changed = [];
}

function createSlide(track, position, trackCount) {
  const section = make('section', 'slide');
  section.id = track.id;
  section.setAttribute('aria-label', `${position}. ${track.artist} — ${track.title}`);
  section.style.setProperty('--tone', track.accent);
  section.style.setProperty('--glow', track.glow);
  section.style.setProperty('--base', track.bg);

  const art = make('div', 'art');
  const canvas = make('canvas', 'ascii-cover');
  canvas.width = 1000;
  canvas.height = 1000;
  canvas.setAttribute('aria-hidden', 'true');

  const image = make('img', 'original-cover');
  image.alt = `Original cover — ${track.album}`;
  image.loading = trackCount <= 30 || position <= 2 ? 'eager' : 'lazy';
  image.decoding = 'async';
  image.onload = () => {
    drawDetailed(canvas, image);
    canvas.dataset.ready = 'true';
  };
  image.src = track.cover;
  const coverLink = make('a', 'cover-link');
  const youtubeSearch = new URL('https://www.youtube.com/results');
  youtubeSearch.searchParams.set('search_query', `${track.artist} ${track.title}`);
  coverLink.href = track.youtube || youtubeSearch.href;
  coverLink.target = '_blank';
  coverLink.rel = 'noopener noreferrer';
  coverLink.setAttribute('aria-label', `Open ${track.artist} — ${track.title} on YouTube (new tab)`);
  image.draggable = false;
  coverLink.append(image);
  art.append(canvas, coverLink);

  const content = make('div', 'content');
  const rank = make('p', 'rank', `Track ${num(position)} / ${num(trackCount)}`);
  const heading = make('h1', 'title');
  heading.classList.toggle('compact', track.title.length > 10 && track.lines.length === 1);
  heading.classList.toggle('long', track.lines.length >= 4);
  for (const line of track.lines) heading.append(make('span', '', line));
  if (posterLayout) heading.textContent = track.title;

  const artist = make('p', 'artist', track.artist);
  const album = make('div', 'album');
  const albumCopy = make('div', 'album-copy');
  albumCopy.append(make('small', '', 'Album'), make('b', '', track.album));
  album.append(albumCopy, make('span', 'year', String(track.year)));

  content.append(rank, heading, artist, album);
  section.append(art, content);
  if (posterLayout) {
    const wordmark = make('div', 'poster-wordmark', track.title);
    wordmark.setAttribute('aria-hidden', 'true');
    section.prepend(canvas, wordmark);
  }
  return section;
}

function initializeDeck(tracks) {
  const deck = document.getElementById('deck');
  const gallery = document.getElementById('gallery-view');
  const current = document.getElementById('current');

  document.getElementById('total').textContent = num(tracks.length);
  document.getElementById('edition').textContent = `${num(tracks.length)} records / vol. 01`;

  let index = 0;
  let animatedCanvas = null;
  let animationFrame = 0;
  let transitionFrame = 0;
  let galleryOpen = false;

  const sections = tracks.map((track, i) => {
    const section = createSlide(track, i + 1, tracks.length);
    deck.append(section);
    return section;
  });

  function animateGlyphs() {
    if (!galleryOpen) return;
    if (document.hidden || reducedMotion.matches) {
      restoreGlyphs(animatedCanvas);
      return;
    }

    const canvas = sections[index]?.querySelector('.ascii-cover');
    const state = canvas && asciiStates.get(canvas);
    if (!state || !state.cells.length) return;
    if (animatedCanvas !== canvas) {
      restoreGlyphs(animatedCanvas);
      animatedCanvas = canvas;
    }
    restoreGlyphs(canvas);

    const { cells } = state;
    const count = Math.min(45, cells.length);
    for (let i = 0; i < count; i++) {
      const randomIndex = i + Math.floor(Math.random() * (cells.length - i));
      const cell = cells[randomIndex];
      cells[randomIndex] = cells[i];
      cells[i] = cell;

      const delta = Math.random() < .5 ? -1 : 1;
      let glyph = Math.max(1, Math.min(glyphs.length - 1, cell.glyph + delta * (1 + Math.floor(Math.random() * 4))));
      if (glyph === cell.glyph) glyph = cell.glyph === 1 ? 2 : cell.glyph - 1;
      paintGlyph(state, cell, glyph);
      state.changed.push(cell);
    }
    canvas.dataset.frame = String(++animationFrame);
  }

  function activate(i, updateHash = true) {
    if (i < 0 || i >= tracks.length) return;
    index = i;
    sections.forEach((section, j) => section.classList.toggle('active', i === j));
    current.textContent = num(i + 1);
    document.documentElement.style.setProperty('--accent', tracks[i].accent);
    if (updateHash) writeArchiveHash(`#${tracks[i].id}`);
  }

  function go(i, instant = false, updateHash = true) {
    i = Math.max(0, Math.min(tracks.length - 1, i));
    const to = sections[i].offsetTop;
    if (instant || reducedMotion.matches) {
      cancelAnimationFrame(transitionFrame);
      transitionFrame = 0;
      deck.classList.remove('transitioning');
      deck.scrollTo({ top: to, behavior: 'instant' });
      activate(i, updateHash);
      return;
    }
    if (transitionFrame) return;

    const from = deck.scrollTop;
    if (from === to) return;
    const startTime = performance.now();
    deck.classList.add('transitioning');

    function advance(now) {
      const elapsed = Math.max(0, now - startTime);
      const progress = reducedMotion.matches ? 1 : Math.min(1, elapsed / slideTransitionDuration);
      const eased = progress * progress * (3 - 2 * progress);
      deck.scrollTo({ top: from + (to - from) * eased, behavior: 'instant' });
      if (progress >= .5 && i !== index) activate(i, updateHash);

      if (progress < 1) {
        transitionFrame = requestAnimationFrame(advance);
      } else {
        transitionFrame = 0;
        deck.classList.remove('transitioning');
      }
    }

    transitionFrame = requestAnimationFrame(advance);
  }

  let pending = false;
  deck.addEventListener('scroll', () => {
    if (!galleryOpen || pending || transitionFrame) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (!galleryOpen || transitionFrame) return;
      const scrollTop = deck.scrollTop;
      let nearest = 0;
      let bestDistance = Infinity;
      sections.forEach((section, i) => {
        const distance = Math.abs(section.offsetTop - scrollTop);
        if (distance < bestDistance) {
          nearest = i;
          bestDistance = distance;
        }
      });
      if (nearest !== index) activate(nearest);
    });
  }, { passive: true });

  let wheelDelta = 0;
  let lastWheelTime = -Infinity;
  let wheelStepTaken = false;
  deck.addEventListener('wheel', event => {
    if (!deck.classList.contains('step-scroll') || !event.cancelable || event.ctrlKey || event.shiftKey) return;
    const isPixelDelta = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL;
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.preventDefault();

    if (event.timeStamp - lastWheelTime > wheelGestureGap) {
      wheelDelta = 0;
      wheelStepTaken = false;
    }
    lastWheelTime = event.timeStamp;
    if (wheelStepTaken || transitionFrame) return;

    wheelDelta += isPixelDelta ? event.deltaY : Math.sign(event.deltaY) * wheelStepThreshold;
    if (Math.abs(wheelDelta) < wheelStepThreshold) return;
    wheelStepTaken = true;
    go(index + Math.sign(wheelDelta));
  }, { passive: false });

  let touchStart = null;
  deck.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || !deck.classList.contains('step-scroll')) return;
    touchStart = event.isPrimary ? { x: event.clientX, y: event.clientY } : null;
  });
  deck.addEventListener('pointerup', event => {
    if (event.pointerType !== 'touch' || !event.isPrimary || !touchStart) return;
    const dx = event.clientX - touchStart.x;
    const dy = touchStart.y - event.clientY;
    touchStart = null;
    if (Math.abs(dy) >= swipeThreshold && Math.abs(dy) > Math.abs(dx)) go(index + Math.sign(dy));
  });
  deck.addEventListener('pointercancel', event => {
    if (event.pointerType === 'touch') touchStart = null;
  });

  document.addEventListener('keydown', event => {
    if (!galleryOpen || gallery.inert || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    let target;
    if (['ArrowDown', 'PageDown'].includes(event.key)) target = index + 1;
    else if (['ArrowUp', 'PageUp'].includes(event.key)) target = index - 1;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = tracks.length - 1;
    else return;
    event.preventDefault();
    go(target, event.key === 'Home' || event.key === 'End');
  });

  function alignViewport() {
    if (!galleryOpen) return;
    // Preserve scrolling within a slide when it is taller than the viewport.
    deck.classList.toggle('step-scroll', sections[0].offsetHeight <= deck.clientHeight);
    go(index, true, false);
  }

  window.addEventListener('resize', alignViewport);
  setInterval(animateGlyphs, 250);
  return {
    get index() { return index; },
    async prepare(position) {
      const image = sections[position].querySelector('.original-cover');
      image.loading = 'eager';
      try {
        await image.decode();
      } catch {
        // A failed cover still allows opening the track's text and metadata.
      }
    },
    open(position) {
      index = position;
      galleryOpen = true;
      sections[index].querySelector('.original-cover').loading = 'eager';
      alignViewport();
    },
    close() {
      if (!galleryOpen) return;
      galleryOpen = false;
      cancelAnimationFrame(transitionFrame);
      transitionFrame = 0;
      deck.classList.remove('transitioning');
      wheelDelta = 0;
      lastWheelTime = -Infinity;
      wheelStepTaken = false;
      touchStart = null;
      restoreGlyphs(animatedCanvas);
      animatedCanvas = null;
    },
  };
}

async function loadTracks() {
  const response = await fetch(new URL('../data/tracks.json', import.meta.url), {
    cache: 'no-cache',
  });
  if (!response.ok) throw new Error(`Track data request failed with HTTP ${response.status}`);
  const tracks = await response.json();
  if (!Array.isArray(tracks) || !tracks.length) throw new Error('Track data is empty or invalid');
  return tracks;
}

loadTracks().then(tracks => {
  if (posterLayout && !location.hash) writeArchiveHash(`#${tracks[0].id}`);
  const gallery = initializeDeck(tracks);
  if (posterLayout) initializePosterTypography(document.getElementById('deck'));
  initializeAtlas(tracks, gallery, reducedMotion);
}).catch(error => {
  console.error(error);
  document.getElementById('load-error').hidden = false;
});
