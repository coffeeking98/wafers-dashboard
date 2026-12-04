const evidenceOverlay = (() => {
  const drawer = document.querySelector('#risk-evidence');
  const panel = drawer.querySelector('.evidence-panel');
  const stage = drawer.querySelector('.evidence-cutaway-stage');
  const fold = drawer.querySelector('.evidence-cutaway-fold');
  const card = drawer.querySelector('.evidence-cutaway-card');
  const context = card.querySelector('.evidence-cutaway-context');
  const frame = card.querySelector('iframe');
  const sideBySide = window.matchMedia('(min-width: 900px)');
  const frameOrigin = location.protocol === 'file:' ? 'null' : location.origin;

  function placeCutaway() {
    stage.hidden = card.hidden || !sideBySide.matches;
    fold.hidden = card.hidden || sideBySide.matches;
    const host = sideBySide.matches ? stage : fold;
    if (card.parentElement !== host) host.append(card);
  }

  function showCutaway(factor, predictionContext) {
    card.hidden = !factor;
    fold.open = false;
    placeCutaway();
    frame.style.removeProperty('height');
    if (!factor) {
      frame.removeAttribute('src');
      return;
    }
    const [, name, , part] = factor;
    context.textContent = predictionContext;
    frame.title = `${predictionContext} 설비 절면도`;
    const query = new URLSearchParams({ embed: '1', view: 'alarm', part, desc: name });
    frame.src = `../app/web/ion-mill.html?${query}`;
  }

  sideBySide.addEventListener('change', placeCutaway);
  drawer.addEventListener('click', (event) => {
    if (event.target === drawer || event.target === stage) drawer.close();
  });
  drawer.addEventListener('close', () => {
    if (!drawer.open) showCutaway();
  });
  window.addEventListener('message', (event) => {
    if (!drawer.open || card.hidden || event.source !== frame.contentWindow || event.origin !== frameOrigin) return;
    if (event.data?.type === 'ion-mill:resize' && Number.isFinite(event.data.height)) {
      frame.style.height = `${Math.max(300, Math.min(680, event.data.height))}px`;
    }
    if (event.data?.type === 'ion-mill:close') drawer.close();
  });

  return { panel, showCutaway };
})();
