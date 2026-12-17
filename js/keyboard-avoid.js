// Keeps whatever text field is focused visible above the on-screen keyboard, regardless of which
// iPad (or orientation, or split/floating keyboard) is in use. Every screen (.screen) and popup
// (.overlay) in this app is sized via position:fixed;inset:0 -- iOS Safari doesn't shrink that
// kind of layout when the keyboard shows, it only shrinks the VISUAL viewport and draws the
// keyboard on top, so a field that was already "in view" by the page's own (unshrunk) layout can
// still end up hidden underneath it. --kz-vvh tracks the real, live visualViewport height, so
// style.css can size those containers to whatever's ACTUALLY visible instead of guessing one
// fixed keyboard height that would only ever be right for a single specific device.
(() => {
  function applyVisualViewportHeight() {
    const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    document.documentElement.style.setProperty('--kz-vvh', h + 'px');
  }
  applyVisualViewportHeight();
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', applyVisualViewportHeight);
  } else {
    window.addEventListener('resize', applyVisualViewportHeight);
  }

  // --kz-vvh alone gets the container's own height right, so the browser's native "scroll the
  // focused field into view" has an accurate, already-shrunk viewport to work with -- but that
  // native behavior still isn't perfectly reliable across every iOS version/field position, so
  // nudge it directly too, once the keyboard's show animation (and the resulting viewport resize)
  // has actually finished rather than just started.
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!el.matches || !el.matches('input, textarea')) return;
    setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
  });
})();
