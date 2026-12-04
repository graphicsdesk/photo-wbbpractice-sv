/**
 * Special photo classes (see "Special classes" in styles/spectate.css).
 *
 * .action — consecutive .action photos are merged into one block that keeps
 *   the first photo's caption. On desktop, once the caption reaches the middle
 *   of the screen it holds, and scrolling steps through the photos like stop
 *   motion (and backwards when scrolling up).
 *
 * .zoom — once the caption reaches the middle of the screen it holds, and the
 *   photo slowly zooms in (a timed animation, not tied to scroll). Scrolling
 *   back up into the hold from below zooms it back out.
 */

const DESKTOP = window.matchMedia('(min-width: 1025px)');

// Merge each run of consecutive .image.action siblings into the first one
function mergeActionRuns() {
  const groups = [];
  document.querySelectorAll('.image.action').forEach(el => {
    const prev = el.previousElementSibling;
    if (prev && prev.classList.contains('action') && prev.isConnected) {
      // Belongs to the run started by an earlier element
      const group = groups[groups.length - 1];
      group.querySelector('.image-stage').appendChild(el.querySelector('img'));
      el.remove();
    } else {
      groups.push(el);
    }
  });

  groups.forEach(group => {
    const frames = group.querySelectorAll('.image-stage img');
    frames[0].classList.add('is-active');
    group.style.setProperty('--frames', frames.length);
  });
  return groups;
}

// How far (px) the block has scrolled past the top of the screen, and how
// long the caption hold lasts (px)
function measure(el) {
  const caption = el.querySelector('.image-caption-container');
  const vh = window.innerHeight;
  return {
    // The caption reaches the middle of the screen when s = 0. Measured from
    // inside the top border (the dark strip) to match where the CSS sticks it.
    s: -(el.getBoundingClientRect().top + el.clientTop) - vh / 2,
    hold: caption ? caption.offsetHeight - vh : vh,
  };
}

function updateAction(group) {
  const frames = group.querySelectorAll('.image-stage img');
  const { s, hold } = measure(group);
  const n = frames.length;
  const index = Math.min(n - 1, Math.max(0, Math.floor((s / hold) * n)));
  frames.forEach((img, i) => img.classList.toggle('is-active', i === index));
}

// Scroll lock while a zoom animation plays. Blocks wheel/trackpad, touch and
// keyboard scrolling (dragging the scrollbar still works).
const SCROLL_KEYS = new Set([
  ' ', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End',
]);
let scrollLocked = false;
function blockScroll(e) {
  if (!scrollLocked) return;
  if (e.type === 'keydown') {
    const tag = (e.target.tagName || '').toLowerCase();
    if (!SCROLL_KEYS.has(e.key) || tag === 'input' || tag === 'textarea') return;
  }
  e.preventDefault();
}
['wheel', 'touchmove', 'keydown'].forEach(type =>
  window.addEventListener(type, blockScroll, { passive: false }),
);

function lockScrollUntilZoomEnds(el) {
  const img = el.querySelector('.image-stage img');
  const duration =
    parseFloat(getComputedStyle(img).transitionDuration) * 1000 || 0;
  if (!duration) return;

  scrollLocked = true;
  let done = false;
  const unlock = () => {
    if (done) return;
    done = true;
    scrollLocked = false;
    img.removeEventListener('transitionend', unlock);
  };
  img.addEventListener('transitionend', unlock);
  setTimeout(unlock, duration + 100); // fallback
}

function setZoom(el, zoomed, animate) {
  if (el.classList.contains('is-zoomed') === zoomed) return;
  el.classList.toggle('is-zoomed', zoomed);
  if (animate) lockScrollUntilZoomEnds(el);
}

// Zoom state depends on which way the caption hold was entered:
// from above -> zoom in, from below -> zoom out
const zoomRegions = new Map();
function updateZoom(el) {
  const { s, hold } = measure(el);
  const region = s < 0 ? 'above' : s > hold ? 'below' : 'hold';
  const prev = zoomRegions.get(el);
  if (region === prev) return;
  zoomRegions.set(el, region);

  // Only pause scrolling when the zoom is triggered by entering the hold
  const entering = prev !== undefined && region === 'hold';
  if (region === 'above') setZoom(el, false, false);
  else if (region === 'below') setZoom(el, true, false);
  else if (prev === 'below') setZoom(el, false, entering);
  else setZoom(el, true, entering);
}

export default function initScrolly() {
  const actionGroups = mergeActionRuns();
  const zooms = [...document.querySelectorAll('.image.zoom')];
  if (!actionGroups.length && !zooms.length) return;

  let ticking = false;
  function update() {
    ticking = false;
    if (!DESKTOP.matches) return;
    actionGroups.forEach(updateAction);
    zooms.forEach(updateZoom);
  }
  function requestUpdate() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(update);
    }
  }

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  update();
}
