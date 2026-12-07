(function (g) {
  'use strict';
  // Presentation only: no course state, scientific model or rendering changes.
  if (g.MaterialsReading) return;
  function rich(node, value) {
    if (!node) return;
    node.replaceChildren();
    String(value).split('**').forEach((part, i) => {
      if (i % 2) { const strong = document.createElement('strong'); strong.textContent = part; node.append(strong); }
      else node.append(document.createTextNode(part));
    });
  }
  function flow(node, reading) {
    if (!node || !reading) return;
    node.replaceChildren();
    node.classList.toggle('reading-comparison', reading.kind === 'compare');
    node.setAttribute('aria-label', reading.kind === 'compare' ? '핵심 비교' : '핵심 원리 흐름');
    for (const label of reading.flow) { const li = document.createElement('li'); li.textContent = label; node.append(li); }
  }
  g.MaterialsReading = { rich, flow };

  // The unchanged Cooper lab pauses rendering outside the viewport. Keep its
  // scene visible when starting it from controls below a long mobile figure.
  const lab = document.getElementById('materialsLab');
  if (lab) lab.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !['cp-play', 'cp-lattice'].includes(button.id)) return;
    if (button.id === 'cp-play' && button.getAttribute('aria-pressed') === 'true') return;
    const stage = lab.querySelector('.cp-stage');
    if (!stage) return;
    const box = stage.getBoundingClientRect();
    if (box.bottom <= 0 || box.top >= g.innerHeight) {
      stage.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  }, true);
})(window);
