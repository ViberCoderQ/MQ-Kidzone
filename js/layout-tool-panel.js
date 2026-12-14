// Lets a grown-up flip ANY layout tool's floating panel (Chores Screen Layout, Home Screen
// Buttons, Reward Shop Items) to the other side of the screen -- added after the panel turned
// out to sit right on top of whatever it was meant to preview. One shared button + preference
// added here for all three panels, not duplicated per-tool, since wanting it out of the way in
// one almost always means wanting it out of the way in every one. Runs once at load, after every
// tool above has already built its own panel (loaded last in index.html), so every
// .kz-layout-tool-panel already exists in the DOM by the time this runs.
(() => {
  const SIDE_KEY = 'family-app.layout-tool-panel-side';
  function pinnedLeft() { return getData(SIDE_KEY, false); }
  function labelFor(btn) { btn.textContent = pinnedLeft() ? '➡️ Move to Right' : '⬅️ Move to Left'; }
  const panels = [...document.querySelectorAll('.kz-layout-tool-panel')];
  const flipButtons = [];
  function applyToAll() {
    panels.forEach((panel) => panel.classList.toggle('kz-pinned-left', pinnedLeft()));
    flipButtons.forEach(labelFor);
  }
  panels.forEach((panel) => {
    const head = panel.querySelector('.chores-layout-head');
    const title = head && head.querySelector('strong');
    if (!head || !title) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'big-btn';
    btn.addEventListener('click', () => {
      setData(SIDE_KEY, !pinnedLeft());
      applyToAll();
    });
    title.insertAdjacentElement('afterend', btn);
    flipButtons.push(btn);
  });
  applyToAll();
})();
