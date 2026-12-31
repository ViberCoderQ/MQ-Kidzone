// The responsive home uses the original buttons and parent tuning controls.
(() => {
  // Retain the original per-device baselines for existing layout drafts.
  const BUTTONS = [
    { id: 'games', label: 'Games', computer: { x: 3.6, y: 45.6, w: 16 }, ipad: { x: 3.6, y: 50.6, w: 16.5 } },
    { id: 'coloring', label: 'Coloring', computer: { x: 18.7071, y: 45.6, w: 16 }, ipad: { x: 18.7071, y: 50.6, w: 16.5 } },
    { id: 'reading', label: 'Reading', computer: { x: 33.8143, y: 45.6, w: 16 }, ipad: { x: 33.8143, y: 50.6, w: 16.5 } },
    { id: 'math', label: 'Math', computer: { x: 48.9214, y: 45.6, w: 16 }, ipad: { x: 48.9214, y: 50.6, w: 16.5 } },
    { id: 'puzzles', label: 'Puzzles', computer: { x: 64.5286, y: 45.6, w: 16 }, ipad: { x: 64.5286, y: 50.6, w: 16.5 } },
    { id: 'music', label: 'Music', computer: { x: 80.1357, y: 45.6, w: 16 }, ipad: { x: 80.1357, y: 50.6, w: 16.5 } },
    { id: 'chores', label: 'My Chores', computer: { x: 14.6, y: 71.8, w: 34.7 }, ipad: { x: 12.1, y: 72.8, w: 38 } },
    { id: 'store', label: 'Rewards Store', computer: { x: 50.2, y: 72.1, w: 35.4 }, ipad: { x: 49.7, y: 73, w: 38.2 } },
    { id: 'settings', label: 'Grown-ups gear', computer: { x: 92, y: 2, w: 6.8 }, ipad: { x: 92, y: 2, w: 6.8 } },
    // Icon sprite sitting just left of the settings gear, same left-edge convention as every
    // other button here (no longer the old center-anchored text pill).
    { id: 'all-kids', label: 'All Kids Chores', computer: { x: 84, y: 2, w: 6.8 }, ipad: { x: 84, y: 2, w: 6.8 } },
    // Profile banner V2 (see home-overlay.css): x/y/w here are screen-relative, same as every
    // button above. Avatar/name are now independent buttons, both direct children of the
    // banner, so THEIR x/y/w are plain banner-relative percentages too (profile-banner-
    // regions.json's numbers, unscaled) -- unlike the V1 banner this replaces, where avatar/name
    // lived inside one shared "profile" button and needed rescaling into that button's own box.
    // Coins is the one exception: its x/y/w are still relative to its own enclosing hit-area
    // button (.profile-banner-coin-btn, a fixed, non-tunable box) rather than the banner, same
    // reasoning V1 already had for it -- the coin badge graphic needs its own bigger, fixed hit
    // target (regions.json's coinHit) independent of wherever the number itself is nudged to.
    { id: 'profile-banner', label: 'Profile Banner (whole)', computer: { x: 2, y: 2, w: 28 }, ipad: { x: 2, y: 2, w: 30 } },
    { id: 'profile-banner-avatar', label: 'Banner: Profile Picture', computer: { x: 5.8471, y: 12.0166, w: 25.1842 }, ipad: { x: 5.8471, y: 12.0166, w: 25.1842 } },
    // Name/coins also get a 4th field (size, font-size in cqw -- unlike x/y/w, this one DOES
    // read against the whole banner's own width, since container-type:inline-size is declared
    // on .profile-banner itself and cqw scoping follows the real DOM ancestor chain, not the
    // positioning/containing-block chain x/y/w above are subject to) -- see FIELD_UNIT/
    // SIZE_FIELD below.
    { id: 'profile-banner-name', label: 'Banner: Name', computer: { x: 39.27, y: 14.5, w: 51, size: 10 }, ipad: { x: 39.27, y: 14.5, w: 51, size: 10 }, fields: ['x', 'y', 'w', 'size'] },
    { id: 'profile-banner-coins', label: 'Banner: Coin Count', computer: { x: 34, y: 0, w: 60, size: 7 }, ipad: { x: 34, y: 0, w: 60, size: 7 }, fields: ['x', 'y', 'w', 'size'] },
  ];
  const ICON_IDS = ['games', 'coloring', 'reading', 'math', 'puzzles', 'music'];

  // Profile banner look & feel -- global (not per-device, unlike BUTTONS above: a grown-up
  // choosing "how the banner looks" has no reason to want different colors/fonts on an iPad vs a
  // computer, only different sizes/positions for the different background art). One shared text
  // color/outline/shadow for both name and coin count (home-overlay.css's .profile-banner-name,
  // .profile-banner-coins rule already treats them as one look), but separate font pickers since
  // the handoff asked for "Username font" and "Coin balance font" as distinct settings.
  const FONT_OPTIONS = [{ value: "'Arial Rounded MT Bold', Arial", label: 'Rounded' }, { value: "'Lilita One'", label: 'Lilita One' }, { value: 'sans-serif', label: 'System default' }];
  const STYLE_CONTROLS = [
    { id: 'profile-text-color', label: 'Text color', cssVar: '--kzb-profile-text-color', type: 'color', default: '#ffffff' },
    { id: 'profile-text-outline-color', label: 'Outline color', cssVar: '--kzb-profile-text-outline-color', type: 'color', default: '#020203' },
    { id: 'profile-text-outline-w', label: 'Outline thickness', cssVar: '--kzb-profile-text-outline-w', type: 'range', min: -0.1, max: 4, step: 0.1, unit: 'px', default: -0.1 },
    // onValue mirrors home-overlay.css's own fallback exactly -- the toggle just swaps the whole
    // shadow declaration in or out, rather than tracking offset/blur/color as separate controls.
    { id: 'profile-text-shadow', label: 'Text shadow', cssVar: '--kzb-profile-text-shadow', type: 'checkbox', default: false,
      onValue: '0 2px 0 var(--kzb-profile-text-outline-color, #020203), 0 3px 3px rgba(0, 0, 0, 0.35)', offValue: 'none' },
    { id: 'profile-name-font', label: 'Username font', cssVar: '--kzb-profile-name-font', type: 'select', options: FONT_OPTIONS, default: FONT_OPTIONS[0].value },
    { id: 'profile-coins-font', label: 'Coin balance font', cssVar: '--kzb-profile-coins-font', type: 'select', options: FONT_OPTIONS, default: FONT_OPTIONS[0].value },
  ];

  // Left/right had no bounds at all -- repeatedly tapping it could push a button to an extreme
  // value (e.g. -300%). On an iPad, that's triggered a real WebKit bug where aspect-ratio +
  // an extreme percentage offset on an absolutely-positioned element gets miscomputed and the
  // box (and sometimes the whole page's layout, which is why the tool itself went unresponsive
  // too) snaps toward the top-left. clampField keeps every value in a sane range so that can't
  // happen -- applied on every nudge AND when loading a saved draft, so a draft already pushed
  // out of range before this fix self-heals the next time the tool opens.
  // size (the profile banner's name/coin font-size field) is a raw cqw number, not a %, but
  // shares the same clamp-and-round treatment -- a generous 1-10 range (home-overlay.css reads
  // it as `calc(var(...) * 1cqw)`).
  const BOUNDS = { x: [-15, 105], y: [0, 100], w: [3, 70], size: [1, 10] };
  // '%' for every field except size, which home-overlay.css consumes as a bare cqw multiplier --
  // used both when writing CSS vars (applyLayout) and when generating the Copy CSS text.
  const FIELD_UNIT = { x: '%', y: '%', w: '%', size: '' };
  // Which raw state keys a given button has -- every button defaults to position/size (x/y/w);
  // profile-banner-name/-coins additionally have their own font-size (see BUTTONS' `fields`).
  function fieldKeysFor(id) {
    const entry = BUTTONS.find((b) => b.id === id);
    return (entry && entry.fields) || ['x', 'y', 'w'];
  }
  function clampField(field, value) {
    const [min, max] = BOUNDS[field];
    const clamped = Math.min(max, Math.max(min, value));
    // Rounded to 4dp -- repeatedly adding a 0.1 step with plain float math drifts into
    // junk like 72.79999999999997% (still fine visually, just ugly in a Copy CSS output).
    return Math.round(clamped * 10000) / 10000;
  }
  function clampButtonState(s, id) {
    const out = {};
    fieldKeysFor(id).forEach((f) => { out[f] = clampField(f, s[f]); });
    return out;
  }

  // Keep independent parent adjustments for computer and iPad.
  function isTouch() { return document.documentElement.classList.contains('is-ipad'); }
  // Lets a grown-up tune the iPad half of this tool from a computer (or vice versa) -- without
  // this, isTouch() only ever reflects whichever device is physically open right now, so the
  // OTHER device's values/CSS could only ever be edited by someone literally holding that
  // device. Forces the real html.is-ipad class itself (not a separate tool-only flag), which is
  // what every is-ipad-gated CSS rule app-wide reads -- so the preview behind this panel (or
  // revealed by the "Preview" button below) is pixel-accurate to the other device, background
  // art included, not just a numbers simulation. Captured once at load, before any toggling, so
  // Done can restore the device's own real state.
  const HOME_REAL_IS_IPAD = isTouch();
  function cssVarName(id, field) {
    return `--kzb-${id}-${field}${isTouch() ? '-ipad' : ''}`;
  }
  // Picks each button's computer or ipad defaults based on the CURRENT device -- called fresh
  // (not cached) for the same reason as isTouch() above, and critically, used everywhere a
  // "no draft yet" baseline is needed. Using a single shared default object here was the actual
  // bug behind "my iPad changes aren't showing up": applyLayout() runs unconditionally on every
  // page load, so with no per-device defaults, it was always pushing the computer's numbers
  // into the iPad's CSS variables (even on a device with zero saved draft), overwriting the
  // carefully-baked iPad fallback in home-overlay.css every single time -- not a caching issue
  // at all, so reloading/reopening/signing out could never have fixed it.
  function currentDefaults() {
    const d = {};
    BUTTONS.forEach((b) => { d[b.id] = { ...(isTouch() ? b.ipad : b.computer) }; });
    return d;
  }

  const home = document.getElementById('home-screen');
  const grid = document.getElementById('section-grid');
  if (!home || !grid) return;
  home.classList.add('kz-art-home');

  // Accessible label for every button -- independent of position, always applied.
  function applyLabels() {
    for (const btn of grid.querySelectorAll('button[data-section]')) {
      const id = btn.dataset.section;
      const match = BUTTONS.find((b) => b.id === id);
      const label = match ? match.label : id;
      btn.setAttribute('aria-label', label);
      btn.title = label;
      const badge = btn.querySelector('.tile-count, .soon-badge');
      if (badge) btn.setAttribute('aria-description', badge.textContent);
    }
  }
  // renderSectionGrid() (js/app.js) clears and rebuilds these buttons every time the kid
  // enters the home screen, so re-apply labels whenever that happens.
  new MutationObserver(() => { applyLabels(); positionHome(true); }).observe(grid, { childList: true });
  applyLabels();

  // Absolute positions from the original cropped scene are incompatible with the
  // responsive sign and new banner slots. Keep those drafts under their old key.
  const DRAFT_KEY = 'family-app.home-buttons-responsive-v2-DRAFT';
  // The draft is stored split by device (computer/ipad), same as the defaults -- a single
  // shared draft meant tuning something on an emulated iPad silently overwrote the computer's
  // saved values (and vice versa) the next time either loaded, since there was nothing to tell
  // the two apart once saved. On two genuinely separate physical devices this never showed up
  // (separate browser storage already keeps them apart), but testing both "devices" via one
  // browser's emulation toggle hit it on every switch.
  function loadDraft() {
    const all = getData(DRAFT_KEY, null) || {};
    return all[isTouch() ? 'ipad' : 'computer'] || {};
  }
  function saveDraft(s) {
    const all = getData(DRAFT_KEY, null) || {};
    all[isTouch() ? 'ipad' : 'computer'] = s;
    setData(DRAFT_KEY, all);
  }
  let state = { ...currentDefaults(), ...loadDraft() };
  BUTTONS.forEach(({ id }) => { state[id] = clampButtonState(state[id], id); });

  // Style draft: deliberately a separate key/object from the per-device one above, not folded
  // into `state` -- these aren't per-device, and every other piece of per-device machinery
  // (currentDefaults, clampButtonState, applyLayout, syncControls) assumes a flat {x,y,w,...}
  // shape keyed by BUTTONS id, which this isn't.
  const STYLE_DRAFT_KEY = 'family-app.home-banner-style-DRAFT';
  function loadStyleDefaults() {
    const d = {};
    STYLE_CONTROLS.forEach((c) => { d[c.id] = c.default; });
    return d;
  }
  function loadStyleDraft() { return getData(STYLE_DRAFT_KEY, null) || {}; }
  function saveStyleDraft(s) { setData(STYLE_DRAFT_KEY, s); }
  let styleState = { ...loadStyleDefaults(), ...loadStyleDraft() };
  // The lowest setting tracks banner size. Keep explicit pixel widths from saved drafts.
  function styleValue(c) {
    const value = styleState[c.id];
    if (c.type === 'checkbox') return value ? c.onValue : c.offValue;
    if (c.type === 'range') return Number(value) < 0 ? '.85cqw' : value + c.unit;
    return value;
  }
  function applyStyles() {
    STYLE_CONTROLS.forEach((c) => {
      root.setProperty(c.cssVar, styleValue(c));
    });
  }

  const root = document.documentElement.style;
  const safe = document.getElementById('home-safe');
  const canvas = document.getElementById('home-meadow');
  const art = new Image();
  const controls = {
    banner: document.getElementById('home-profile-banner'),
    dashboard: document.getElementById('all-kids-open'),
    settings: document.getElementById('home-parent-settings'),
    logo: home.querySelector('.home-logo'),
  };
  // Keep the sign and both controls in one 4:3 coordinate system.
  function signGeometry(W,H,x,y,w,h){
   // Stop the sign growing vertically on wide screens. Ease the bottom
   // margin down from tablet to laptop while respecting the safe area.
   const wide = Math.max(0, Math.min(1, (w / h - 1.5) / .25))
   const width = Math.min(W, w / .91, h * (1.85 - .25 * wide))
   const unit = width * .75
   const end = Math.min(H - unit * (.045 - .025 * wide), y + h)
   // The wood between the gold rails runs from y=696 to 864 in the 1670 x 942 scene.
   return {width,unit,end,base:end-unit*.265,center:end-unit*(.955-780/942)}
  }
  // Each half of the wood holds a complete pill and its audio control.
  // Leave the scenery unchanged when a wider screen has space for separate audio.
  function bannerControls(W,H,frame,id,dx,dy,scale){
   const height=frame.unit*168/942
   const lane=W*(1486-184)/1670/2
   const start=id==='chores'?W/2-lane:W/2
   const pad=lane*.025
   const room=lane-2*pad
   const audio=Math.min(62,Math.max(30,height*.44))
   // Preserve the existing pill dimensions on rotation. On phones the
   // speaker overlays the corner, so center the pill alone in its lane.
   const phone=Math.min(W,H)<=500
   const target=height*.92
   const audioSpace=room>=target*3.25+audio+height*.07?audio+height*.07:0
   const separate=!phone && audioSpace>0
   const extra=separate?audioSpace:0
   const ratio=Math.min(3.7,(room-audioSpace)/target)
   const h=Math.min(target*scale,height*.94,(room-extra)/ratio)
   const width=h*ratio
   const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
   const left=start+clamp((lane-width-extra)/2+dx,pad,lane-pad-width-extra)
   // Match the colored faces despite the clipboard rising above the blue pill.
   const offset=(id==='chores'?-10:10)*h/724
   const travel=Math.max(0,(height-h)/2-height*.02)
   const top=frame.center-h/2+clamp(offset+dy,-travel,travel)
   const size=separate?audio:Math.min(62,h*.39)
   const speaker=separate
     ?[left+width+height*.07,top+(h-size)/2,size,size]
     :[left+width*(phone?.965:.954)-size,top+(phone?h*.018:0),size,size]
   return {button:[left,top,width,h],speaker}
  }
  // Interpolate between phone, tablet and desktop proportions.
  function homePhotoScale(w,h){
   const ratio=w/h
   const stops=[[.60,.90],[.75,1],[4/3,1],[1194/834,.95],[16/9,.80],[844/390,.70],[2560/1080,.65]]
   let scale=stops[0][1]
   for(let i=1;i<stops.length;i++){
    const [start,a]=stops[i-1], [end,b]=stops[i]
    if(ratio<=start)break
    scale=a+(b-a)*Math.min(1,(ratio-start)/(end-start))
   }
   // Short landscape phones may have a 16:9 usable area after safe insets.
   if(ratio>1.5)scale=Math.min(scale,.70+.30*Math.max(0,Math.min(1,(h-430)/220)))
   return scale
  }
  function layout(W,H,x=0,y=0,w=W,h=H,photoPct=36){
   const boxes={},ratio=w/h,portrait=ratio<1.12,tall=ratio<.60
   const mid=x+w/2,top=y+.02*h
   const banner=Math.min(w*(portrait?.49:.29),h*.59)
   boxes.banner=[x+.02*w,top,banner,banner/3]
   const tool=Math.min(Math.max(46,w*(portrait?.135:.068)),h*.15,w*.19)
   boxes.settings=[x+.99*w-tool,top,tool,tool*.8]
   boxes.dashboard=[x+.98*w-2*tool,top,tool,tool*.8]
   const frame=signGeometry(W,H,x,y,w,h)
   const {base}=frame
   const cols=tall?2:portrait?3:6,rows=6/cols
   const zoneBottom=base-.008*h
   const zoneTop=portrait?y+h*(tall?.287:.32):y+h*.34
   const tile=Math.min(w*.93/cols,(zoneBottom-zoneTop)/rows*1.105)
   const step=Math.min(w*.94/cols,tile*1.23)
   const dy=tile*.904
   const first=zoneBottom-rows*dy
   ;['games','coloring','reading','math','puzzles','music'].forEach((key,i)=>{
    boxes[key]=[mid+(i%cols-(cols-1)/2)*step-tile/2,first+Math.floor(i/cols)*dy,tile,tile*1185/1327]
   })
   const logoTop=portrait?top+Math.max(banner/3,.8*tool)+h*.01:y+h*.05
   const available=first-logoTop-h*.01
   const reference=Math.min(available,h*(portrait?.24:.28),w*.365)
   const sideRoom=portrait?w*.94:2*Math.min(mid-boxes.banner[0]-banner,boxes.dashboard[0]-mid)-.03*w
   const logoHeight=Math.min(reference*homePhotoScale(w,h)*photoPct/36,available,sideRoom/1.04)
   const photoTop=logoTop+Math.max(0,(reference-logoHeight)/2)
   boxes.logo=[mid-logoHeight*.52,photoTop,logoHeight*1.04,logoHeight]
   return {boxes,frame}
  }
  // Keep every horizontal band at full width. Enlarging the outer 4.5% of
  // the image separately smears the trees and rocks on landscape phones.
  let lastPaint;
  function scenery(W,H,x,y,w,h){
   if(!art.naturalWidth||!W||!H)return
   const {unit,base,end}=signGeometry(W,H,x,y,w,h)
   const density=Math.min(devicePixelRatio||1,2,4096/Math.max(W,H))
   const key=[W,H,base,end,density].join('/')
   if(key===lastPaint)return
   canvas.width=Math.round(W*density);canvas.height=Math.round(H*density)
   const ctx=canvas.getContext('2d')
   if(!ctx)return
   const ys=[0,.69,.955,1]
   const dy=[0,base,end,H].map(n=>Math.round(n*density))
   const sw=art.naturalWidth,sh=art.naturalHeight
   const portrait=W<H
   if(portrait){
    const cw=canvas.width,ch=dy[1]
    const scale=Math.max(cw/sw,ch/(sh*ys[1]))
    const cropW=cw/scale,cropH=ch/scale
    ctx.drawImage(art,(sw-cropW)/2,sh*ys[1]-cropH,cropW,cropH,0,0,cw,ch)
    // Crossfade in the meadow just above the posts to hide the change of scale.
    const blend=Math.round(unit*density*.075)
    const fade=ctx.createLinearGradient(0,ch-blend,0,ch)
    fade.addColorStop(0,'transparent')
    fade.addColorStop(1,'black')
    ctx.save()
    ctx.globalCompositeOperation='destination-out'
    ctx.fillStyle=fade
    ctx.fillRect(0,ch-blend,cw,blend)
    ctx.globalCompositeOperation='destination-over'
    ctx.drawImage(art,0,sh*(ys[1]-.075),sw,sh*.075,0,ch-blend,cw,blend)
    ctx.restore()
   }
   for(let r=portrait?1:0;r<3;r++){
    ctx.drawImage(art,0,sh*ys[r],sw,sh*(ys[r+1]-ys[r]),
     0,dy[r],canvas.width,dy[r+1]-dy[r])
   }
   lastPaint=key
  }

  function place(el, left, top, width, height) {
    Object.assign(el.style, { left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' });
  }

  // Apply the parent's saved nudges relative to each device's responsive layout.
  function positionHome(redraw = false) {
    const W = home.clientWidth, H = home.clientHeight;
    if (!W || !H) return;
    if (home.scrollLeft || home.scrollTop) home.scrollLeft = home.scrollTop = 0;
    // All placements are relative to the home screen, independent of Safari's
    // visual viewport origin during rotation, focus changes, or app resume.
    const x = safe.offsetLeft, y = safe.offsetTop;
    const width = safe.clientWidth, height = safe.clientHeight;
    if (!width || !height) return;
    if (redraw) scenery(W, H, x, y, width, height);
    const defaults = currentDefaults();
    const photoPct = Number(controls.logo.dataset.photoPct) || 36;
    const {boxes,frame} = layout(W, H, x, y, width, height, photoPct);
    for (const id of ['chores','store']) {
      const base = defaults[id], saved = state[id];
      const {button,speaker} = bannerControls(W,H,frame,id,
        width*(saved.x-base.x)/100,height*(saved.y-base.y)/100,saved.w/base.w);
      const el = grid.querySelector('[data-section="' + id + '"]');
      const audio = grid.querySelector('[data-speak="' + id + '"]');
      if (el) place(el, ...button);
      if (audio) place(audio, ...speaker);
    }
    for (const [id, rect] of Object.entries(boxes)) {
      const el = controls[id] || grid.querySelector('[data-section="' + id + '"]');
      if (!el) continue;
      const key = ({ banner: 'profile-banner', dashboard: 'all-kids' })[id] || id;
      let [left, top, w, h] = rect;
      if (state[key]) {
        const base = defaults[key], saved = state[key];
        left += width * (saved.x - base.x) / 100;
        top += height * (saved.y - base.y) / 100;
        const ratio = saved.w / base.w;
        w *= ratio;
        h *= ratio;
      }
      place(el, left, top, w, h);
      const speaker = grid.querySelector('[data-speak="' + id + '"]');
      if (!speaker) continue;
      const size = Math.min(62, h * .56, Math.max(34, h * .29));
      place(speaker, left + w * .965 - size, top + h * .018, size, size);
    }
    fitBannerText(document.getElementById('home-profile-chip'), .5);
  }
  // The admin sliders and synced family settings both update this attribute.
  new MutationObserver(() => positionHome()).observe(controls.logo, {
    attributes: true, attributeFilter: ['data-photo-pct'],
  });
  art.onload = () => { lastPaint = null; positionHome(true); };
  art.src = 'icons/home-background.png';
  const observer = new ResizeObserver(() => positionHome(true));
  observer.observe(home);
  observer.observe(safe);
  let pendingFrame;
  function refreshHome() {
    if (pendingFrame) return;
    pendingFrame = requestAnimationFrame(() => {
      pendingFrame = null;
      positionHome(true);
    });
  }
  new MutationObserver(refreshHome).observe(home, {attributes:true, attributeFilter:['class']});
  window.addEventListener('pageshow', refreshHome);
  window.addEventListener('resize', refreshHome);
  window.addEventListener('orientationchange', refreshHome);
  window.visualViewport?.addEventListener('resize', refreshHome);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshHome();
  });
  canvas.addEventListener('contextrestored', () => { lastPaint = null; refreshHome(); });


  function applyLayout() {
    BUTTONS.forEach(({ id }) => {
      fieldKeysFor(id).forEach((f) => {
        root.setProperty(cssVarName(id, f), state[id][f] + FIELD_UNIT[f]);
      });
    });
    positionHome();
  }
  applyLayout();
  applyStyles();

  // Shared "nudge amount" for every step button -- individual AND the icon-row group -- so
  // one tap always means the same thing everywhere. Up/down on My Chores/Rewards Store gets
  // its own, smaller step (Y_STEP) -- those two are fine-tuning against a drawn banner, where
  // the regular step was too coarse to land precisely.
  const STEP = 0.5;
  const Y_STEP = 0.1;

  // Nudges every icon-row button's `field` by the same delta, relative to wherever each one
  // currently is -- NOT recomputed from some separately-tracked "group" baseline. An earlier
  // version kept the group's own x/y/size numbers and recalculated all six from scratch on
  // every group tap, which silently threw away any individual nudges made in between (the
  // group's stale baseline "won"). Reading each button's live current value here instead means
  // using the group controls can never reset anything -- it only ever moves whatever's there.
  function nudgeIconRow(field, delta) {
    ICON_IDS.forEach((id) => {
      state[id] = { ...state[id], [field]: clampField(field, state[id][field] + delta) };
    });
    applyLayout();
    syncControls();
    saveDraft(state);
  }

  // Left/right (and the icon-row group's left/right/up/down/size) are step buttons -- a fixed
  // nudge every tap -- instead of a slider: easier to nudge precisely than dragging a thumb,
  // and for the group specifically, a slider would need its own absolute "current value" that
  // can only describe one number even when the six buttons it affects have since drifted apart
  // (exactly the bug above). Up/down and Size stay sliders for the individual per-button rows,
  // where that problem doesn't apply -- except My Chores/Rewards Store's Up/down, which are
  // also step buttons (Y_STEP_IDS below): those two need fine, precise nudges while lining up
  // with the wooden banner, and a slider makes that guesswork instead of a known-size tap.
  const FIELDS = [['x', 'Left / right', 'step'], ['y', 'Up / down', 'slider', 0, 100], ['w', 'Size', 'slider', 3, 70]];
  const Y_STEP_IDS = ['chores', 'store'];
  // Appended for any button whose `fields` list includes 'size' (currently just the profile
  // banner's name/coin rows) -- a 4th slider for their own independent font-size, on top of the
  // x/y/w every button already gets.
  const SIZE_FIELD = ['size', 'Font size', 'slider', 1, 10];
  function fieldsFor(id) {
    const base = FIELDS.map(([field, fieldLabel, kind, min, max]) =>
      field === 'y' && Y_STEP_IDS.includes(id) ? [field, fieldLabel, 'step'] : [field, fieldLabel, kind, min, max]
    );
    return fieldKeysFor(id).includes('size') ? [...base, SIZE_FIELD] : base;
  }
  const GROUP_FIELDS = [
    ['x', 'Left / right', '◀ Left', 'Right ▶'],
    ['y', 'Up / down', '▲ Up', '▼ Down'],
    ['w', 'Size', '− Smaller', '+ Bigger'],
  ];
  const STEP_LABELS = { x: ['◀ Left', 'Right ▶'], y: ['▲ Up', '▼ Down'], w: ['− Smaller', '+ Bigger'] };

  function fieldHtml(scope, field, fieldLabel, kind, min, max, value) {
    const idBase = `hb-${scope}-${field}`;
    if (kind === 'step') {
      const [decLabel, incLabel] = STEP_LABELS[field];
      return `<label>${fieldLabel} <output id="${idBase}-val"></output></label>` +
        `<div class="chores-layout-actions">` +
        `<button type="button" class="big-btn" id="${idBase}-dec">${decLabel}</button>` +
        `<button type="button" class="big-btn" id="${idBase}-inc">${incLabel}</button>` +
        `</div>`;
    }
    return `<label for="${idBase}">${fieldLabel} <output id="${idBase}-val"></output></label>` +
      `<input type="range" id="${idBase}" min="${min}" max="${max}" step="0.1" value="${value}">`;
  }

  // Profile banner look & feel -- global controls (STYLE_CONTROLS above), same idBase (`hb-`
  // prefix + id) convention as fieldHtml so wiring below can find them by a simple
  // document.getElementById(ctrl.id), no scope/field split needed since these aren't per-device.
  function styleControlHtml(ctrl, value) {
    if (ctrl.type === 'color') {
      return `<label for="${ctrl.id}">${ctrl.label}</label><input type="color" id="${ctrl.id}" value="${value}">`;
    }
    if (ctrl.type === 'range') {
      return `<label for="${ctrl.id}">${ctrl.label} <output id="${ctrl.id}-val"></output></label>` +
        `<input type="range" id="${ctrl.id}" min="${ctrl.min}" max="${ctrl.max}" step="${ctrl.step}" value="${value}">`;
    }
    if (ctrl.type === 'checkbox') {
      return `<label class="switch-row"><span>${ctrl.label}</span><input type="checkbox" class="switch" id="${ctrl.id}" ${value ? 'checked' : ''}></label>`;
    }
    const options = ctrl.options.map((o) => `<option value="${o.value}"${o.value === value ? ' selected' : ''}>${o.label}</option>`).join('');
    return `<label for="${ctrl.id}">${ctrl.label}</label><select id="${ctrl.id}" class="name-input small-input">${options}</select>`;
  }

  const panel = document.createElement('aside');
  panel.id = 'home-layout-panel';
  panel.className = 'kz-layout-tool-panel hidden';
  panel.setAttribute('aria-label', 'Home button layout tool');
  panel.innerHTML =
    `<div class="chores-layout-head"><strong id="home-layout-title">Home Buttons Layout Tool (${isTouch() ? 'iPad' : 'Computer'})</strong>` +
    `<button type="button" id="home-layout-device-btn" class="big-btn"></button>` +
    `<button type="button" id="home-layout-done-btn" class="big-btn primary-btn">✅ Done</button></div>` +
    `<p class="parent-card-note">Tap the device button above to tune the OTHER device's values/` +
    `preview from here -- without it, the iPad half can only ever be edited by someone physically on an iPad.</p>` +
    `<button type="button" id="home-layout-preview-btn" class="big-btn" style="margin-top:10px;width:100%">👀 Preview (hide this panel)</button>` +
    `<div class="chores-layout-section">Icon row -- Games through Music, all six together (nudges each one by the same amount from wherever it already is)</div>` +
    GROUP_FIELDS.map(([field, fieldLabel, decLabel, incLabel]) =>
      `<label>${fieldLabel}</label>` +
      `<div class="chores-layout-actions">` +
      `<button type="button" class="big-btn" id="hb-group-${field}-dec">${decLabel}</button>` +
      `<button type="button" class="big-btn" id="hb-group-${field}-inc">${incLabel}</button>` +
      `</div>`
    ).join('') +
    // Lets whoever's nudging the profile banner see real text in the name/coin pills while they
    // work, even with no kid signed in (opening this tool straight from Setup lands on the
    // sign-in screen, where the banner would otherwise just sit blank) -- purely a preview, same
    // "adjust while looking at the real screen" spirit as every slider below; doesn't touch any
    // kid's real data and gets overwritten the next time Home renders for real (sign-in, or any
    // normal navigation back to it). One box each, not per-device -- the text itself doesn't
    // change between computer/iPad, only where it sits.
    `<div class="chores-layout-section">Profile Banner -- preview text (doesn't change any kid's real data)</div>` +
    `<label for="hb-preview-name">Sample name</label>` +
    `<input type="text" id="hb-preview-name" class="name-input" maxlength="40">` +
    `<label for="hb-preview-coins">Sample coin count</label>` +
    `<input type="number" id="hb-preview-coins" class="name-input" min="0" max="99999">` +
    BUTTONS.map(({ id, label }) => {
      const section = `<div class="chores-layout-section" data-device-label="${id}">${label} -- ${isTouch() ? 'iPad-only' : 'computer-only'} values</div>`;
      const rows = fieldsFor(id).map(([field, fieldLabel, kind, min, max]) =>
        fieldHtml(id, field, fieldLabel, kind, min, max, state[id][field])
      ).join('');
      return section + rows;
    }).join('') +
    // Shared for both computer and iPad -- see STYLE_CONTROLS above for why.
    `<div class="chores-layout-section">Profile Banner -- look &amp; feel (same on computer and iPad)</div>` +
    STYLE_CONTROLS.map((c) => styleControlHtml(c, styleState[c.id])).join('') +
    `<div class="chores-layout-actions">` +
    `<button type="button" id="home-layout-reset-btn" class="big-btn">Reset to Default</button>` +
    `<button type="button" id="home-layout-copy-btn" class="big-btn primary-btn">📋 Copy CSS</button>` +
    `</div>`;
  document.body.appendChild(panel);

  // Updates the title badge + every per-button "-- iPad-only/computer-only values" section
  // header to match the device setChoresPreviewDevice-style toggle below just switched to --
  // these are baked into the HTML as plain text at build time (above), so they don't update on
  // their own the way the actual field values (syncControls) already do.
  function refreshHomeDeviceLabels() {
    const title = document.getElementById('home-layout-title');
    if (title) title.textContent = `Home Buttons Layout Tool (${isTouch() ? 'iPad' : 'Computer'})`;
    BUTTONS.forEach(({ id, label }) => {
      const el = panel.querySelector(`[data-device-label="${id}"]`);
      if (el) el.textContent = `${label} -- ${isTouch() ? 'iPad-only' : 'computer-only'} values`;
    });
    const btn = document.getElementById('home-layout-device-btn');
    if (btn) btn.textContent = isTouch() ? '📱 Editing: iPad' : '💻 Editing: Computer';
  }
  function setHomePreviewDevice(wantIpad) {
    document.documentElement.classList.toggle('is-ipad', wantIpad);
    state = { ...currentDefaults(), ...loadDraft() };
    BUTTONS.forEach(({ id }) => { state[id] = clampButtonState(state[id], id); });
    applyLayout();
    syncControls();
    refreshHomeDeviceLabels();
  }

  // Small floating pill shown while the panel is hidden for a preview -- the only way back,
  // since the panel itself is gone. Not part of .kz-layout-tool-panel (that's the full-size
  // shell); this is deliberately tiny and out of the way so it doesn't block the preview.
  const previewBackBtn = document.createElement('button');
  previewBackBtn.type = 'button';
  previewBackBtn.id = 'home-layout-preview-back-btn';
  previewBackBtn.className = 'big-btn primary-btn hidden';
  previewBackBtn.textContent = '⬅ Back to Adjusting';
  Object.assign(previewBackBtn.style, {
    position: 'fixed', left: '50%', bottom: '16px', transform: 'translateX(-50%)',
    zIndex: '61', width: 'auto', padding: '10px 22px',
  });
  document.body.appendChild(previewBackBtn);

  // Profile banner preview text: mirrors whatever's really showing into the two inputs (so
  // opening the tool with a kid already signed in starts from his real name/coins, editable from
  // there), and pushes any edit straight back onto the live banner -- same fitBannerText() call
  // renderHomeProfileBanner() (js/app.js) itself uses, so long sample names shrink exactly the
  // same way a real one would.
  const previewNameInput = document.getElementById('hb-preview-name');
  const previewCoinsInput = document.getElementById('hb-preview-coins');
  function syncPreviewText() {
    const nameEl = document.getElementById('home-profile-chip');
    const coinsEl = document.getElementById('home-coin-count');
    if (previewNameInput) previewNameInput.value = (nameEl && nameEl.textContent) || 'Sample Name';
    if (previewCoinsInput) previewCoinsInput.value = (coinsEl && coinsEl.textContent) || '0';
  }
  previewNameInput.addEventListener('input', () => {
    const nameEl = document.getElementById('home-profile-chip');
    if (!nameEl) return;
    nameEl.textContent = previewNameInput.value;
    fitBannerText(nameEl, 0.5);
  });
  previewCoinsInput.addEventListener('input', () => {
    const coinsEl = document.getElementById('home-coin-count');
    if (coinsEl) coinsEl.textContent = previewCoinsInput.value;
  });

  function syncControls() {
    BUTTONS.forEach(({ id }) => {
      fieldsFor(id).forEach(([field, , kind]) => {
        const idBase = `hb-${id}-${field}`;
        const value = state[id][field];
        if (kind === 'slider') {
          const input = document.getElementById(idBase);
          if (input) input.value = value;
        }
        const out = document.getElementById(`${idBase}-val`);
        if (out) out.textContent = Math.round(value * 10) / 10 + FIELD_UNIT[field];
      });
    });
  }
  syncControls();
  refreshHomeDeviceLabels();

  GROUP_FIELDS.forEach(([field]) => {
    document.getElementById(`hb-group-${field}-dec`).addEventListener('click', () => nudgeIconRow(field, -STEP));
    document.getElementById(`hb-group-${field}-inc`).addEventListener('click', () => nudgeIconRow(field, STEP));
  });

  BUTTONS.forEach(({ id }) => {
    fieldsFor(id).forEach(([field, , kind]) => {
      const idBase = `hb-${id}-${field}`;
      const commit = () => {
        applyLayout();
        syncControls();
        saveDraft(state); // draft only, so re-opening keeps your in-progress numbers
        // fitBannerText() (js/profile-banner.js) left an inline font-size on the name text the
        // last time it auto-shrank to fit -- that inline style wins over this field's new CSS
        // var unconditionally, so without re-running it here, nudging this slider would silently
        // do nothing to the live preview for any kid whose name already needed shrinking.
        if (id === 'profile-banner-name' && field === 'size') {
          const nameEl = document.getElementById('home-profile-chip');
          if (nameEl) fitBannerText(nameEl, 0.5);
        }
      };
      if (kind === 'step') {
        const step = field === 'y' ? Y_STEP : STEP;
        document.getElementById(`${idBase}-dec`).addEventListener('click', () => {
          state = { ...state, [id]: { ...state[id], [field]: clampField(field, state[id][field] - step) } };
          commit();
        });
        document.getElementById(`${idBase}-inc`).addEventListener('click', () => {
          state = { ...state, [id]: { ...state[id], [field]: clampField(field, state[id][field] + step) } };
          commit();
        });
      } else {
        document.getElementById(idBase).addEventListener('input', (e) => {
          state = { ...state, [id]: { ...state[id], [field]: clampField(field, Number(e.target.value)) } };
          commit();
        });
      }
    });
  });

  function syncStyleControls() {
    STYLE_CONTROLS.forEach((c) => {
      const input = document.getElementById(c.id);
      if (!input) return;
      if (c.type === 'checkbox') input.checked = !!styleState[c.id];
      else input.value = styleState[c.id];
      if (c.type === 'range') {
        const out = document.getElementById(`${c.id}-val`);
        if (out) out.textContent = Number(styleState[c.id]) < 0 ? 'Auto' : styleValue(c);
      }
    });
  }
  STYLE_CONTROLS.forEach((c) => {
    const input = document.getElementById(c.id);
    const eventName = c.type === 'select' || c.type === 'checkbox' ? 'change' : 'input';
    input.addEventListener(eventName, () => {
      styleState = { ...styleState, [c.id]: c.type === 'checkbox' ? input.checked : input.value };
      applyStyles();
      positionHome();
      syncStyleControls();
      saveStyleDraft(styleState);
    });
  });

  document.getElementById('home-layout-open-btn').addEventListener('click', () => {
    window.AppBridge.enterHome();
    syncPreviewText();
    panel.classList.remove('hidden');
  });
  document.getElementById('home-layout-device-btn').addEventListener('click', () => setHomePreviewDevice(!isTouch()));
  document.getElementById('home-layout-done-btn').addEventListener('click', () => {
    panel.classList.add('hidden');
    previewBackBtn.classList.add('hidden');
    setHomePreviewDevice(HOME_REAL_IS_IPAD); // back to whichever device this really is
    window.AppBridge.enterParentArea();
  });
  document.getElementById('home-layout-preview-btn').addEventListener('click', () => {
    panel.classList.add('hidden');
    previewBackBtn.classList.remove('hidden');
  });
  previewBackBtn.addEventListener('click', () => {
    previewBackBtn.classList.add('hidden');
    panel.classList.remove('hidden');
  });
  document.getElementById('home-layout-reset-btn').addEventListener('click', () => {
    state = currentDefaults();
    applyLayout();
    syncControls();
    saveDraft(state);
    styleState = loadStyleDefaults();
    applyStyles();
    syncStyleControls();
    saveStyleDraft(styleState);
  });
  document.getElementById('home-layout-copy-btn').addEventListener('click', async () => {
    const text = `:root {\n` +
      `  /* ${isTouch() ? 'iPad' : 'Computer'} values */\n` +
      BUTTONS.map(({ id }) =>
        '  ' + fieldKeysFor(id).map((f) => `${cssVarName(id, f)}: ${state[id][f]}${FIELD_UNIT[f]};`).join(' ')
      ).join('\n') +
      `\n\n  /* Profile banner look & feel -- shared, not device-specific */\n` +
      STYLE_CONTROLS.map((c) => {
        const cssValue = styleValue(c);
        return `  ${c.cssVar}: ${cssValue};`;
      }).join('\n') +
      `\n}` +
      (isTouch() ? `\n/* paste the chores/store lines above as a plain :root { ... } block anywhere\n   in home-overlay.css -- no @media/class wrapper needed, these are just values; the\n   html.is-ipad-gated rules already in that file decide when each one actually gets used */` : '');
    const btn = document.getElementById('home-layout-copy-btn');
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = 'Copied!';
    } catch {
      prompt('Copy these CSS values and send them over:', text);
    }
    setTimeout(() => { btn.textContent = '📋 Copy CSS'; }, 1800);
  });
})();
