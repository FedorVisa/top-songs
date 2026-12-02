import { createLEDMarquee } from './led.js';
import { initializeLEDField } from './led-field.js';

const zoomEasing = 'cubic-bezier(.2, .75, .2, 1)';
const positionNumber = index => String(index + 1).padStart(2, '0');

export function writeArchiveHash(hash, push = false) {
  if (hash === location.hash) return;
  const url = location.pathname + location.search + hash;
  try {
    if (push) history.pushState(null, '', url);
    else history.replaceState(null, '', url);
  } catch {
    // Keep navigation usable when history is unavailable.
  }
}

export function initializeAtlas(tracks, gallery, reducedMotion) {
  const views = {
    intro: document.getElementById('intro-view'),
    map: document.getElementById('map-view'),
    gallery: document.getElementById('gallery-view'),
  };
  const intro = document.getElementById('intro-content');
  const enter = document.getElementById('enter-archive');
  const grid = document.getElementById('track-map');
  const readout = document.getElementById('map-readout');
  const deck = document.getElementById('deck');
  const labels = tracks.map((track, index) =>
    `${positionNumber(index)} · ${track.artist} — ${track.title}`);
  const trackIndex = new Map(tracks.map((track, index) => [`#${track.id}`, index]));
  const tiles = tracks.map((track, index) => {
    const tile = document.createElement('button');
    tile.className = 'archive-tile';
    tile.type = 'button';
    const number = document.createElement('span');
    number.className = 'archive-tile-number';
    number.textContent = positionNumber(index);
    tile.append(number, createLEDMarquee(track.title, track.accent));
    tile.setAttribute('aria-label', labels[index]);
    tile.style.setProperty('--tile-color', track.accent);
    tile.addEventListener('pointerenter', () => { readout.textContent = labels[index]; });
    tile.addEventListener('focus', () => { readout.textContent = labels[index]; });
    tile.addEventListener('click', () => {
      if (view === 'map') moveTo('gallery', index);
    });
    return tile;
  });
  grid.append(...tiles);
  const introField = initializeLEDField(document.getElementById('intro-led-field'), tracks, reducedMotion);
  enter.disabled = false;

  let view;
  let transition;
  let selectedTile;

  function show(next, index) {
    if (view === 'gallery' && next !== 'gallery') gallery.close();
    view = next;
    for (const [name, element] of Object.entries(views)) {
      element.hidden = name !== next;
      element.inert = element.hidden || Boolean(transition);
    }
    introField.setActive(next === 'intro');
    if (next === 'gallery') gallery.open(index);
    if (next === 'map') {
      selectedTile?.removeAttribute('aria-current');
      selectedTile = tiles[gallery.index];
      selectedTile.setAttribute('aria-current', 'true');
      readout.textContent = labels[gallery.index];
    }
  }

  function focusView() {
    const focusTarget = view === 'intro' ? enter : view === 'map' ? selectedTile : deck;
    focusTarget.focus({ preventScroll: view !== 'map' });
  }

  async function animate(element, keyframes, duration, signal, easing = zoomEasing) {
    signal.throwIfAborted();
    if (reducedMotion.matches || !element.animate) return;
    const animation = element.animate(keyframes, { duration, easing, fill: 'both' });
    const cancel = () => animation.cancel();
    signal.addEventListener('abort', cancel, { once: true });
    try {
      await animation.finished;
    } finally {
      signal.removeEventListener('abort', cancel);
      cancel();
    }
  }

  async function zoomBetweenTileAndTrack(next, index, signal) {
    const opening = next === 'gallery';
    if (opening) await gallery.prepare(index);
    signal.throwIfAborted();
    show(next, index);
    views.map.hidden = false;
    views.map.inert = true;
    views.gallery.hidden = false;
    views.gallery.inert = true;
    tiles[index].scrollIntoView({ block: 'nearest' });
    views.gallery.classList.add('archive-zooming');

    const tile = tiles[index].getBoundingClientRect();
    const frame = views.gallery.getBoundingClientRect();
    const centerX = tile.left + tile.width / 2;
    const centerY = tile.top + tile.height / 2;
    const cropped = `inset(${tile.top}px ${Math.max(0, frame.width - tile.right)}px ${Math.max(0, frame.height - tile.bottom)}px ${tile.left}px)`;
    const art = deck.querySelector('.slide.active .art');
    const artRect = art.getBoundingClientRect();
    const fullTransform = getComputedStyle(art).transform;
    const scale = Math.min(tile.width / artRect.width, tile.height / artRect.height);
    const smallTransform = `translate(${centerX - artRect.left - artRect.width / 2}px, ${centerY - artRect.top - artRect.height / 2}px) ${fullTransform} scale(${scale})`;
    const revealFrames = [{ clipPath: cropped }, { clipPath: 'inset(0px 0px 0px 0px)' }];
    const artFrames = [{ transform: smallTransform }, { transform: fullTransform }];
    const mapFrames = [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.06)', opacity: .35 }];
    if (!opening) {
      revealFrames.reverse();
      artFrames.reverse();
      mapFrames.reverse();
    }

    try {
      await Promise.all([
        animate(views.gallery, revealFrames, 260, signal),
        animate(art, artFrames, 260, signal),
        animate(views.map, mapFrames, 260, signal),
      ]);
    } finally {
      views.gallery.classList.remove('archive-zooming');
      views.map.hidden = view !== 'map';
      views.gallery.hidden = view !== 'gallery';
    }
  }

  async function moveTo(next, index = gallery.index) {
    if (transition || view === next) return;
    const controller = new AbortController();
    transition = controller;
    const { signal } = controller;
    views[view].inert = true;
    if (view === 'gallery') gallery.close();
    try {
      if (reducedMotion.matches) {
        show(next, index);
      } else if (view === 'intro') {
        show('map');
        views.intro.hidden = false;
        views.intro.inert = true;
        views.intro.classList.add('archive-intro-leaving');
        try {
          await animate(views.intro, [{ opacity: 1 }, { opacity: 0 }], 260, signal);
        } finally {
          views.intro.classList.remove('archive-intro-leaving');
          views.intro.hidden = view !== 'intro';
        }
      } else if (next === 'intro') {
        show('intro');
        await animate(intro, [{ opacity: 0 }, { opacity: 1 }], 260, signal);
      } else {
        await zoomBetweenTileAndTrack(next, index, signal);
      }
    } catch (error) {
      if (!signal.aborted) {
        console.error('Archive zoom failed', error);
        show(next, index);
      }
    } finally {
      if (transition === controller) {
        transition = null;
        views[view].inert = false;
        writeArchiveHash(next === 'intro' ? '' : next === 'map' ? '#map' : `#${tracks[index].id}`, true);
        focusView();
      }
    }
  }

  function syncLocation(focus = false) {
    const index = trackIndex.get(location.hash);
    const next = index !== undefined ? 'gallery' : location.hash === '#map' ? 'map' : 'intro';
    if (!transition && view === next && (next !== 'gallery' || gallery.index === index)) return;
    transition?.abort();
    transition = null;
    show(next, index);
    if (focus) focusView();
  }

  enter.addEventListener('click', () => moveTo('map'));
  document.getElementById('back-to-title').addEventListener('click', () => moveTo('intro'));
  document.getElementById('zoom-out').addEventListener('click', () => moveTo('map'));
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || transition) return;
    if (event.key === 'Escape' && view !== 'intro') {
      event.preventDefault();
      moveTo(view === 'gallery' ? 'map' : 'intro');
    }
  });
  window.addEventListener('popstate', () => syncLocation(true));
  window.addEventListener('hashchange', () => syncLocation(true));
  syncLocation();
}
