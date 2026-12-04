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
})(window);
