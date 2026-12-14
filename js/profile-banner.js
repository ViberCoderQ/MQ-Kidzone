// Profile banner: circular photo (or colored-initial fallback) + name + coin count, drawn over
// assets/profile-banner/banner.png. Currently only mounted on the Home screen (see
// renderHomeProfileBanner() in js/app.js, which calls these), kept as its own small file rather
// than inlined there so the same avatar-fallback/text-fit behavior can be reused on another
// screen later without duplicating it. Pure rendering helpers only -- no state of its own, no
// event listeners (those stay on the existing #home-profile-chip/#home-coin-chip buttons in
// app.js, since the IDs/click handlers didn't change).

// Shrinks el's font-size, from whatever its CSS already computes, just enough that its text fits
// inside el's own box -- down to a floor of minRatio times that size, never grows it. Clears any
// previous shrink first so a later, shorter name starts fresh from the real CSS size instead of
// ratcheting down forever from the last call's result.
function fitBannerText(el, minRatio) {
  el.style.fontSize = '';
  const max = parseFloat(getComputedStyle(el).fontSize);
  if (!max) return;
  const min = max * (minRatio || 0.5);
  let size = max;
  el.style.fontSize = size + 'px';
  while (el.scrollWidth > el.clientWidth && size > min) {
    size -= 1;
    el.style.fontSize = size + 'px';
  }
}

// Same photo-or-colored-initial pattern as js/kid-rewards.js's chores banner avatar, plus an
// onerror fallback for a broken/deleted photo URL (not just a missing one) -- avatarEl is a
// plain leaf container (e.g. #home-banner-avatar); its content is fully replaced each call.
function renderBannerAvatar(avatarEl, profile) {
  avatarEl.style.setProperty('--avatar-color', profile.avatarColor);
  if (!profile.photoUrl) { renderBannerAvatarFallback(avatarEl, profile); return; }
  const img = document.createElement('img');
  img.alt = '';
  img.onerror = () => renderBannerAvatarFallback(avatarEl, profile);
  img.src = profile.photoUrl;
  avatarEl.replaceChildren(img);
}

function renderBannerAvatarFallback(avatarEl, profile) {
  const esc = AppBridge.escapeHtml;
  avatarEl.innerHTML = `<span class="profile-avatar-fallback">${esc(profile.name.charAt(0).toUpperCase())}</span>`;
}
