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
  function updatePicker(root, title, index, total) {
    const picker = root.querySelector('#chapterPicker');
    if (!picker) return;
    const mobile = g.matchMedia('(max-width: 760px)');
    const label = picker.querySelector('#chapterPickerCurrent');
    if (label) label.textContent = (index + 1) + ' / ' + total + ' · ' + title;
    if (!picker.dataset.ready) {
      picker.dataset.ready = 'true';
      const resize = () => { picker.open = !mobile.matches; };
      resize(); mobile.addEventListener('change', resize);
      picker.addEventListener('click', e => {
        if (mobile.matches && e.target.closest('button[data-chapter]')) {
          picker.open = false;
          picker.querySelector('summary').focus?.({ preventScroll: true });
        }
      });
    }
  }
  function resultFeedback(root, number, state, output, model) {
    const mount = root.querySelector('#readingResults'), metrics = root.querySelector('#metrics');
    if (!mount || !metrics) return;
    const crystal = number === 1 && state.chapter === 3 && state.mode === 'metal' && state.structure !== 'schematic';
    const load = number === 2 && [2, 3].includes(state.chapter);
    const phase = number === 3 && [0, 1, 2, 3, 6].includes(state.chapter);
    const active = crystal || load || phase;
    mount.hidden = !active;
    root.dataset.readingResult = crystal ? 'crystal' : load ? 'load' : phase ? 'phase' : '';
    (active ? mount : root.querySelector('#metricsHome')).append(metrics);
    const graphic = root.querySelector('#resultGraphic'); graphic.replaceChildren();
    const meaning = root.querySelector('#resultMeaning');
    if (!active) return;
    const label = (index, value) => { if (metrics.children[index]) metrics.children[index].querySelector('dt').textContent = value; };
    const bar = (values, colors, names) => {
      const line = document.createElement('div'); line.className = 'meaning-bar'; line.setAttribute('aria-hidden', 'true');
      values.forEach((value, i) => { const segment = document.createElement('span'); segment.style.width = value + '%'; segment.style.background = colors[i]; segment.dataset.value = value; line.append(segment); });
      const legend = document.createElement('p'); legend.className = 'meaning-legend';
      names.forEach((name, i) => { const item = document.createElement('span'); item.style.borderColor = colors[i]; item.textContent = name; legend.append(item); });
      graphic.append(legend, line);
    };
    if (crystal) {
      label(0, '배위수 · 최근접 이웃 수'); label(1, '원자충진율 · 이상 구의 부피 비율');
      meaning.textContent = state.layers !== 'all' || state.cutaway ? '층 숨김·절개는 일부만 보여 줍니다. 수치는 숨긴 원자까지 포함한 전체 격자 기준입니다.' : '주황색 기준 원자와 연결선 끝의 이웃을 비교하세요. 구의 표현을 바꿔도 원자 자리와 배위수는 같습니다.';
      const packing = parseFloat(output.metrics[1][1]);
      bar([packing], ['#71dfe5'], ['원자충진율 · 이상 단위격자 부피 기준']);
      const note = document.createElement('p'); note.className = 'result-note'; note.textContent = '막대의 빈 부분은 실제 재료의 기공률을 뜻하지 않습니다.'; graphic.append(note);
      if (['FCC', 'HCP'].includes(state.structure)) {
        const stack = document.createElement('div'); stack.className = 'stacking-comparison'; stack.setAttribute('aria-label', '조밀층의 적층 순서 개념 비교');
        for (const [name, sequence] of [['FCC', 'ABCABC'], ['HCP', 'ABABAB']]) {
          const row = document.createElement('p'); row.classList.toggle('is-current', name === state.structure); row.append(document.createTextNode(name + ' · '));
          for (const layer of sequence) { const chip = document.createElement('span'); chip.textContent = layer; chip.dataset.layerSymbol = layer; row.append(chip); }
          stack.append(row);
        }
        graphic.append(stack);
      }
    } else if (load) {
      const q = model.derive(state).parallel;
      label(0, '뼈의 하중 분담'); label(1, '임플란트의 하중 분담'); label(2, '공통 변위 δ · 길이 변화량');
      meaning.textContent = '탄성계수 E는 재료의 성질, 축강성 k=EA/L은 단면·길이까지 포함한 부품의 성질입니다. 같은 변위에서 강성이 큰 쪽이 하중을 더 받습니다.';
      bar([q.boneForce / q.totalForce * 100, q.implantForce / q.totalForce * 100], [g.LearningGeometry.colors.green, g.LearningGeometry.colors.load], ['뼈', '임플란트']);
    } else {
      const values = output.metrics.slice(0, 2).map(pair => parseFloat(pair[1]));
      const phaseState = model.derive(state);
      meaning.textContent = state.mode === 'superelastic' ? (phaseState.superelasticValid ? '하중으로 생긴 마르텐사이트가 제하 때 되돌아갑니다. 상 분율 막대와 와이어의 휨을 함께 비교하세요.' : '현재 온도는 이 모형의 초탄성 범위 밖입니다. 하중을 제거하는 조작과 가열 회복은 서로 다릅니다.') : state.chapter === 6 ? (state.constrained ? '상은 바뀌어도 고정 구속이 코일의 길이 변화를 막습니다. 상 분율과 상대 변위를 구분해 보세요.' : state.biasSpring ? '가열 시 역변태로 코일이 수축합니다. 냉각 시에는 편향 스프링의 외력이 다시 늘립니다.' : '가열 회복 뒤 냉각만으로 원래 길이가 돌아오지는 않습니다. 편향 스프링 유무를 비교하세요.') : '내부 상과 전체 형상은 다른 정보입니다. 저온에서 방향 영역이 재배열되면 변형이 남고, 가열 역변태로 회복될 수 있습니다.';
      bar(values, [g.LearningGeometry.colors.electron, g.LearningGeometry.colors.load], ['오스테나이트', '마르텐사이트 · 모형 분율']);
    }
  }
  g.MaterialsReading = { rich, flow, updatePicker, resultFeedback };

  // Variable controls sit next to the hydrogen scene. Explicit playback from
  // the lower process card should reveal it before its visibility-gated clock runs.
  const hydrogen = document.getElementById('hydrogenLearning');
  if (hydrogen) hydrogen.addEventListener('click', event => {
    const button = event.target.closest('#playScene');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    const stage = hydrogen.querySelector('#viewport');
    if (!stage) return;
    const box = stage.getBoundingClientRect();
    if (box.bottom <= 0 || box.top >= g.innerHeight) stage.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, true);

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
