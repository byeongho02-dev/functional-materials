(function (g) {
  'use strict';
  const D = g.MaterialsApplications;
  if (!D || g.MaterialsCases) return;
  const base = new URL('../', document.currentScript.src);
  const mounted = new WeakMap();
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function link(text, href) {
    const node = element('a', text);
    node.href = new URL(href, base).href;
    node.target = '_blank'; node.rel = 'noopener noreferrer';
    return node;
  }
  function navigate(root, target) {
    if (target.chapter !== undefined) {
      const button = root.querySelector('#chapterNav [data-chapter="' + target.chapter + '"]');
      if (!button) return;
      if (!button.hasAttribute('aria-current')) button.click();
    }
    if (target.select) {
      const select = root.querySelector('#objectSelect');
      if (select && Array.from(select.options).some(o => o.value === target.select)) {
        select.value = target.select;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    const destination = root.querySelector(target.to || '#viewport');
    if (!destination) return;
    // Reuse the existing course state and native controls, including keyboard selection.
    if (!destination.hasAttribute('tabindex')) destination.tabIndex = -1;
    destination.scrollIntoView({ block: 'center', behavior: 'instant' });
    destination.focus({ preventScroll: true });
  }
  function render(root, host, item, id) {
    host.replaceChildren(); host.hidden = !item;
    if (!item) return;
    const asset = D.assets[item.asset];
    host.classList.toggle('ml-case-portrait', asset.width / asset.height < .85);
    host.classList.toggle('ml-case-wide', asset.width / asset.height > 2.6);
    host.dataset.case = id;
    delete host.dataset.imageError;
    const brief = item.reading;
    const details = element('details');
    details.append(element('summary', '사례의 원리·모형 대응·자료'));
    const fullPart = element('p');
    const heading = element('header', '', 'ml-case-heading');
    heading.append(element('p', item.type, 'ml-case-kicker'), element('h3', brief?.title || item.title));
    host.append(heading);
    const grid = element('div', '', 'ml-case-grid');
    const figure = element('figure');
    const picture = element('div', '', 'ml-case-picture');
    const zoom = link('','assets/applications/' + asset.file);
    zoom.className = 'ml-case-zoom'; zoom.setAttribute('aria-label', item.title + ' · 원본 크기로 보기 (새 창)');
    const img = element('img');
    img.src = new URL('assets/applications/' + asset.file, base).href;
    img.alt = item.alt; img.width = asset.width; img.height = asset.height;
    img.loading = 'lazy'; img.decoding = 'async';
    img.addEventListener('error', () => {
      img.hidden = true; img.style.display = 'none';
      picture.append(element('p', '이미지를 불러오지 못했습니다. 아래 원본·출처 링크에서 확인할 수 있습니다.'));
      host.dataset.imageError = 'true';
    }, { once: true });
    zoom.append(img); picture.append(zoom); figure.append(picture);
    const caption = element('figcaption');
    caption.append(element('p', brief?.caption || item.caption), element('p', '', 'ml-case-credit'));
    const credit = caption.lastChild;
    credit.append(document.createTextNode(asset.author + ' · '), link(asset.license, asset.licenseURL), document.createTextNode(' · '), link('원본·출처 ↗', asset.source), document.createTextNode(' · '), link('자료 이용 기록', 'ASSET_CREDITS.md'));
    figure.append(caption);
    const prose = element('div', '', 'ml-case-prose');
    prose.append(element('p', item.lead, 'ml-case-lead'), element('p', brief?.connection || item.cause));
    details.append(element('p', item.caption), element('p', item.cause));
    const originalApplication = root.querySelector('#lessonApplication');
    if (originalApplication) details.append(element('p', originalApplication.textContent));
    if (item.parts) {
      const parts = element('div', '', 'ml-case-parts');
      parts.setAttribute('role', 'group'); parts.setAttribute('aria-label', '실제 부위와 원리 모형 연결');
      const explanation = element('div', '', 'ml-case-part-detail');
      explanation.id = id + '-part'; explanation.setAttribute('aria-live', 'polite');
      const update = index => {
        const part = item.parts[index];
        for (const b of parts.children) b.setAttribute('aria-pressed', String(Number(b.dataset.part) === index));
        for (const b of picture.querySelectorAll('.ml-case-marker')) b.setAttribute('aria-pressed', String(Number(b.dataset.part) === index));
        explanation.replaceChildren(element('h4', part.name), element('p', part.brief || part.text));
        fullPart.textContent = part.name + '：' + part.text;
        if (part.target) {
          const action = element('button', part.action); action.type = 'button';
          action.addEventListener('click', () => navigate(root, part.target)); explanation.append(action);
        }
      };
      item.parts.forEach((part, index) => {
        const button = element('button', (index + 1) + '. ' + part.name); button.type = 'button'; button.dataset.part = index;
        button.setAttribute('aria-controls', explanation.id); button.addEventListener('click', () => update(index)); parts.append(button);
        if (part.at) {
          const marker = element('button', String(index + 1), 'ml-case-marker'); marker.type = 'button'; marker.dataset.part = index;
          marker.style.left = part.at[0] + '%'; marker.style.top = part.at[1] + '%';
          marker.setAttribute('aria-label', part.name); marker.setAttribute('aria-controls', explanation.id);
          marker.addEventListener('click', () => update(index)); picture.append(marker);
        }
      });
      prose.append(parts, explanation); details.append(fullPart); update(0);
    } else if (item.mapping) {
      const dl = element('dl', '', 'ml-case-mapping');
      for (const [a, b] of item.mapping) { const row = element('div'); row.append(element('dt', a), element('dd', b)); dl.append(row); }
      details.append(dl);
    }
    prose.append(element('p', brief?.scope || item.boundary, 'ml-case-boundary'));
    details.append(element('p', item.boundary));
    if (item.advanced) {
      details.append(element('p', item.advanced));
      const refs = element('ul');
      for (const ref of item.refs || []) { const li = element('li'); li.append(link(ref[0], ref[1])); refs.append(li); }
      details.append(refs);
    }
    prose.append(details);
    if (item.target) {
      const action = element('button', item.action || '이 원리를 기존 모형에서 보기'); action.type = 'button';
      action.addEventListener('click', () => navigate(root, item.target)); prose.append(action);
    }
    grid.append(figure, prose); host.append(grid);
  }
  function update(root, course, chapter, variant) {
    if (!root) return;
    const config = D.context(course, chapter, variant), key = [course, chapter, config?.asset].join(':');
    let entry = mounted.get(root);
    if (!entry) {
      const anchor = root.querySelector('[data-application-anchor]');
      if (!anchor) return;
      const host = element('section', '', 'ml-real-case'); host.setAttribute('aria-label', '실제 사례와 학습 모형의 연결');
      anchor.append(host); entry = { host, key: null }; mounted.set(root, entry);
    }
    for (const intro of root.querySelectorAll('[data-application-intro]')) intro.hidden = !!config;
    if (entry.key === key) return;
    entry.key = key;
    render(root, entry.host, config, 'case-' + course + '-' + chapter);
  }
  g.MaterialsCases = { update };
  for (const topic of ['emi', 'super', 'meta']) {
    const panel = document.getElementById('panel-' + topic);
    if (panel) update(panel, 'electromagnetic', topic);
  }
})(window);
