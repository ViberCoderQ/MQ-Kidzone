// Presentation only. KidRewards owns assignment, submission and refresh.
function createChoreBoard(screen) {
  const root = screen.querySelector('#live-board');
  const find = selector => root.querySelector(selector);
  const list = screen.querySelector('#chore-list');
  const empty = screen.querySelector('#chore-empty');
  const scroll = find('.board-scroll');
  const next = find('.board-next');
  const scene = find('#board-scene');
  const title = find('#live-kz-chores-sign-name');
  const balance = find('.board-coins');
  const progress = find('.board-progress');
  let previous, kid;
  // Source rectangles use the prototype's 720 x 540 coordinate system.
  // Match artwork by meaning, never by list position or the child's ID.
  const cards = [
    [/^brush (?:your |my )?teeth$/, '1faa5', 2, 'todo', 263.5, 52.5],
    [/^make (?:your |my |the )?bed$/, '1f6cf', 3, 'waiting', 261.5, 52.5],
    [/^pick up (?:your |my |the )?toys$/, '1f9f8', 3, 'approved', 263.5, 53.5],
    [/^clear (?:your |my |the )?plate$/, '1f37d', 2, 'todo', 263, 53.5],
    [/^put away (?:your |my |the )?clothes$/, '1f455', 3, 'approved', 263.5, 54],
    [/^water (?:your |my |the )?plants$/, '1fab4', 2, 'todo', 263.5, 54]
  ];
  function decorate(card, chore, entry) {
    const name = chore.name.toLowerCase().trim().replace(/\s+/g, ' ');
    const match = cards.findIndex(([pattern]) => pattern.test(name));
    const usePicture = match < 0 || chore.picture?.type === 'image' ||
      (chore.picture?.value && chore.picture.value.codePointAt(0) !== parseInt(cards[match][1], 16));
    // Only the plate card leaves a clear border on all sides for custom pictures.
    const index = usePicture ? 3 : match;
    const [, , value, printedState, x, y] = cards[index];
    card.classList.add('board-cell');
    card.classList.toggle('custom-picture', Boolean(usePicture));
    card.classList.toggle('custom-name', Boolean(usePicture));
    card.classList.toggle('custom-price', Number(chore.coins) !== value);
    card.classList.toggle('replace-status', (entry?.status || 'todo') !== printedState);
    card.style.backgroundPosition = -(40 + 320 * (index % 2)) + 'px ' + (-176 - 106 * Math.floor(index / 2)) + 'px';
    card.style.setProperty('--status-x', x + 'px');
    card.style.setProperty('--status-y', y + 'px');
    card.querySelector('.chore-card-coins').textContent = String(chore.coins);
    if (String(chore.coins).length > 1) card.classList.add('wide-price');
  }


  function boardSize(width, height) {
    const ratio = width / height;
    const cols = ratio < .79 ? 1 : ratio < 1.69 ? 2 : 3;
    const sceneW = Math.max(720, ratio * (cols === 3 ? 440 : 420));
    const scale = width / sceneW;
    const sceneH = height / scale;
    const trayH = sceneH - 222;
    const slotW = sceneW * 8 / 9 / cols;
    const visible = Math.max(1, Math.round(trayH * 320 / (106 * slotW)));
    const slotH = trayH / visible;
    return {sceneW, sceneH, scale, cols, visible, slotW, slotH,
      cardScale: Math.min(slotW / 320, slotH / 106)};
  }
  function updateArrow() {
    const end = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 2;
    next.classList.toggle('up', end);
    next.setAttribute('aria-label', end ? 'Earlier chores' : 'More chores');
  }
  scroll.addEventListener('scroll', updateArrow);
  next.onclick = () => scroll.scrollBy({ top: scroll.clientHeight * (next.classList.contains('up') ? -1 : 1), behavior: 'smooth' });
  find('.board-home').onclick = () => AppBridge.enterHome();
  function fit() {
    if (!root.clientWidth || !root.clientHeight) return;
    const box = boardSize(root.clientWidth, root.clientHeight);
    const first = previous ? Math.round(scroll.scrollTop / previous.slotH) * previous.cols : 0;
    scene.style.width = box.sceneW + 'px';
    scene.style.height = box.sceneH + 'px';
    scene.style.setProperty('--board-scale', String(box.scale));
    scene.style.transform = 'scale(' + box.scale + ')';
    const { cols, visible, slotH, slotW, cardScale } = box;
    const cells = list.children;
    const rows = Math.ceil(cells.length / cols);
    list.style.height = cells.length ? Math.max(rows, visible) * slotH + 'px' : '0';
    scroll.querySelectorAll('.board-stop').forEach(stop => stop.remove());
    for (let r = 0; r <= rows - visible; r++) {
      const stop = document.createElement('div');
      stop.className = 'board-stop';
      stop.style.top = r * slotH + 'px';
      scroll.appendChild(stop);
    }
    Array.from(cells).forEach((cell, i) => {
      const row = Math.floor(i / cols);
      const count = Math.min(cols, cells.length - row * cols);
      cell.style.left = ((cols - count) / 2 * slotW + i % cols * slotW + (slotW - 320 * cardScale) / 2) + 'px';
      cell.style.top = (row * slotH + (slotH - 106 * cardScale) / 2) + 'px';
      cell.style.transform = 'scale(' + cardScale + ')';
    });
    title.style.fontSize = '71px';
    const length = title.getComputedTextLength?.();
    if (length > 564) title.style.fontSize = 71 * 564 / length + 'px';
    for (const label of list.querySelectorAll('.custom-name .chore-card-name')) {
      label.style.fontSize = '';
      for (let size = 5.8; size >= 3 && label.scrollHeight > label.clientHeight + 1; size -= .3) label.style.fontSize = size + 'cqw';
    }
    next.hidden = list.children.length <= box.cols * box.visible;
    scroll.scrollTop = Math.floor(first / box.cols) * box.slotH;
    previous = box;
    updateArrow();
  }
  new ResizeObserver(fit).observe(root);
  function show(legacy) {
    screen.classList.toggle('live-chores', !legacy);
    screen.classList.toggle('kz-chores-redesign', legacy);
    (legacy ? screen : scroll).append(list, empty);
    previous = null;
    scroll.scrollTop = 0;
  }
  function refresh(profile, approved, total, amount) {
    if (!screen.classList.contains('live-chores')) return;
    if (kid !== profile.id) { kid = profile.id; previous = null; }
    title.textContent = profile.name + '\u2019s Chores';
    find('.board-photo').replaceChildren(screen.querySelector('#kz-chores-avatar').firstElementChild.cloneNode(true));
    const digits = document.createElement('span');
    digits.textContent = String(amount);
    balance.replaceChildren(digits);
    balance.classList.toggle('original-balance', Number(amount) === 120);
    digits.style.fontSize = Math.min(31, 108 / balance.textContent.length) + 'px';
    balance.setAttribute('aria-label', AppBridge.coinWords(amount));
    balance.onclick = () => Voice.speak(AppBridge.coinWords(amount));
    const count = approved + ' of ' + total;
    find('.board-count').textContent = count;
    find('.board-fill').style.width = (total ? approved * 100 / total : 0) + '%';
    progress.setAttribute('aria-label', count + ' chores approved');
    progress.onclick = () => Voice.speak(title.textContent + '. ' + count + ' chores approved.');
    fit();
  }
  return { show, refresh, decorate };
}
