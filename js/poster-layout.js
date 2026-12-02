// Fit into a real, fixed-height text slot rather than guessing from character count.
function fitText(element, maximum, minimum) {
  if (!element.clientWidth || !element.clientHeight) return;
  let low = minimum;
  let high = maximum;
  const text = document.createRange();
  text.selectNodeContents(element);
  while (high - low > .25) {
    const size = (low + high) / 2;
    element.style.fontSize = `${size}px`;
    if (element.scrollHeight <= element.clientHeight + 1 &&
        element.scrollWidth <= element.clientWidth + 1 &&
        text.getClientRects().length <= 2) low = size;
    else high = size;
  }
  element.style.fontSize = `${low}px`;
}

export function initializePosterTypography(deck) {
  let frame;
  function scheduleFit() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      for (const slide of deck.querySelectorAll('.slide')) {
        const title = slide.querySelector('.title');
        const maximum = parseFloat(getComputedStyle(title).getPropertyValue('--title-maximum'));
        fitText(title, maximum, 10);
        fitText(slide.querySelector('.artist'), innerWidth <= 600 ? 18 : 23, 10);
      }
    });
  }
  // Opening the atlas gallery changes the deck from zero width to its viewport size.
  const observer = new ResizeObserver(scheduleFit);
  observer.observe(deck);
  window.addEventListener('resize', scheduleFit);
  document.fonts.ready.then(scheduleFit);
  scheduleFit();
}
