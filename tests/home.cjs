// Offline exercise of Home with real markup, grid creation, controls and layout tool.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { JSDOM } = require(require.resolve('jsdom', { paths: [__dirname, __dirname + '/../../Quest Review/qa'] }));
const read = file => fs.readFileSync(__dirname + '/../' + file, 'utf8');
const w = new JSDOM(read('index.html'), {runScripts:'outside-only'}).window;
const d = w.document, get = id => d.getElementById(id), home = get('home-screen');
let W = 0, H = 0, inset = 0, resize, route, speech, drawCount = 0;
Object.defineProperties(home,{clientWidth:{get:()=>W},clientHeight:{get:()=>H}});
let topInset=0,bottomInset=null;
Object.defineProperties(get('home-safe'),{
  offsetLeft:{get:()=>inset},offsetTop:{get:()=>topInset},
  clientWidth:{get:()=>W-2*inset},clientHeight:{get:()=>H-topInset-(bottomInset??inset/2)}
});
// Simulate the viewport still reporting the previous landscape scroll offset.
get('home-safe').getBoundingClientRect = () => ({x:inset-480,y:0,width:W-inset*2,height:H-inset/2});
let sign;
get('home-meadow').getContext = () => ({
  drawImage(img,sx,sy,sw,sh,...dest){
    drawCount++;
    if(W>=H){assert.equal(sx,0);assert.equal(sw,img.naturalWidth);assert.equal(dest[2],W);}
    if(sy>600 && sh>200)sign=dest;
  }, createLinearGradient:()=>({addColorStop(){}}), save(){}, restore(){}, fillRect(){}
});
Object.assign(w, {
  requestAnimationFrame:fn=>{queueMicrotask(fn);return 1;},
  ResizeObserver: class { constructor(cb){ resize=cb; } observe(){} },
  Image: class { naturalWidth=1670; naturalHeight=942; },
  Voice: {speak: text => {speech=text;}},
  getData:(key,fallback)=>key==='family-app.home-buttons-DRAFT' ? {computer:{
    chores:{x:14.6,y:62,w:34.7}, store:{x:50.2,y:64,w:35.4},
    'profile-banner-name':{x:39.27,y:17.96,w:51,size:10},
    'profile-banner-coins':{x:35.3,y:22.2,w:51.9,size:7}
  }} : fallback, setData(){}, escapeHtml:t=>t, AppBridge:{escapeHtml:t=>t},
  getActiveProfile:()=>({id:'child', name:'Sample', avatarColor:'#ddd'}), spendableCoins:()=>72,
  setActiveProfileId:id=>assert.equal(id,null), showProfileScreen:()=>{route='signout';},
  showScreen:id=>{route=id;}, showToast:()=>{route='soon';},
  KidRewards:{choresLeftToday:()=>4,openChores(){route='chores';},openStore(){route='store';}},
  Games:{pendingCountForActive:()=>2,openGamesScreen(){route='games';}},
  Music:{open(){route='music';}},Learning:{openSubject:id=>{route=id;}}
});
const app=read('js/app.js'), config=read('js/config.js');
w.eval(config.slice(config.indexOf('const SECTIONS'), config.indexOf('];',config.indexOf('const SECTIONS'))+2) +
  '\nconst homeProfileChip = document.getElementById("home-profile-chip");\n' + read('js/profile-banner.js') + '\n' +
  app.slice(app.indexOf('  const sectionGrid ='),app.indexOf('  // ---- My coins')) +
  '\nwindow.enterHome=enterHome;window.fitBannerText=fitBannerText;');
w.eval(read('js/home-overlay.js'));
const tile=id=>home.querySelector('[data-section="'+id+'"]');
const rect=el=>['left','top','width','height'].map(p=>parseFloat(el.style[p]));
async function run(){
  w.enterHome();
  await Promise.resolve();
  assert.equal(get('home-coin-count').textContent,'72');
  assert.equal(get('home-profile-chip').textContent,'Sample');
  assert.equal(home.querySelectorAll('.home-speaker').length,8);
  for ([W,H,inset] of [[1024,768,0],[768,1024,0],[1194,834,0],[834,1194,0],[390,844,0],[844,390,47],[375,667,0],[667,375,0],[1366,768,0],[1920,1080,0],[2560,1080,0]]){
    drawCount=0;resize();
    assert.equal(drawCount,W<H?4:3);
    const controls=home.querySelectorAll('[data-section],.home-speaker,#home-profile-banner,#home-parent-settings,#all-kids-open,.home-logo');
    assert.equal(controls.length,20);
    for(const el of controls){
      const [x,y,a,b]=rect(el);
      assert(x>=inset && y>=0 && a>0 && b>0 && x+a<=W-inset+.01 && y+b<=H-inset/2+.01,el.outerHTML);
    }
    // Compare the colored faces with the wood drawn between the gold rails.
    const [sx,sy,sw,sh]=sign;
    const center=sy+sh*(780/942-.69)/.265;
    const [left,top,width]=rect(tile("chores"));
    const [right,storeTop]=rect(tile("store"));
    const px=width/2172;
    assert(Math.abs(top+392*px-center)<1);
    assert(Math.abs(storeTop+372*px-center)<1);
    const gap=right+22*px-(left+2116*px);
    const edge=sw*184/1670;
    assert(gap>0 && Math.abs(left+28*px-sx-edge-gap)<1);
    assert(Math.abs(sx+sw-edge-right-2139*px-gap)<1);
    for(const id of ["chores","store"]){
      const [x,y,a,b]=rect(tile(id));
      const railTop=sy+sh*(696/942-.69)/.265;
      const railBottom=sy+sh*(864/942-.69)/.265;
      const clearance=(railBottom-railTop)*.05;
      assert(y>=railTop+clearance && y+b<=railBottom-clearance, id+' crosses the rail padding');
      assert(x>sx+edge && x+a<sx+sw-edge);
      const [l,t,u,v]=rect(home.querySelector("[data-speak="+id+"]"));
      assert(l>=x && t>=y && l+u<=x+a && t+v<=y+b);
    }
    const root=d.documentElement.style;
    assert.equal(root.getPropertyValue('--kzb-profile-banner-name-y'),'14.5%');
    assert.equal(root.getPropertyValue('--kzb-profile-banner-coins-y'),'0%');
    const rows=new Set([...home.querySelectorAll('[data-section]')].filter(b=>!['chores','store'].includes(b.dataset.section)).map(b=>b.style.top));
    assert.equal(rows.size,W/H<.6?3:W/H<1.12?2:1);
  }
  for([W,H,inset,topInset,bottomInset] of [[393,852,0,59,34],[852,393,59,0,21],[393,852,0,59,34],[844,390,47,0,21]]){
    home.scrollLeft=480;home.scrollTop=12;
    w.dispatchEvent(new w.Event('pageshow'));
    await Promise.resolve();
    assert.equal(home.scrollLeft,0);assert.equal(home.scrollTop,0);
    assert.equal(get('home-meadow').width,W);
    assert.equal(get('home-meadow').height,H);
    for(const el of home.querySelectorAll('[data-section],.home-speaker,.home-logo,#home-profile-banner,#home-parent-settings,#all-kids-open')){
      const [x,y,a,b]=rect(el);
      assert(x>=inset&&y>=topInset&&x+a<=W-inset+.01&&y+b<=H-bottomInset+.01,el.outerHTML);
    }
    const [x,,a]=rect(tile('games')),[right,,b]=rect(tile('music'));
    assert(Math.abs(x+a/2+right+b/2-W)<.01);
    drawCount=0;resize();assert.equal(drawCount,0);
  }
  topInset=0;bottomInset=null;
  const logo=home.querySelector('.home-logo');
  w.eval(app.slice(app.indexOf('  const homeLogoImg ='),app.indexOf('  function applyHomePhotoUrl')) + '\nwindow.applySize=applyHomePhotoSize;');
  for ([W,H,inset] of [[1024,768,0],[768,1024,0],[1366,768,0],[844,390,47],[390,844,0],[2560,1080,0]]) {
    resize();
    let previous=0;
    for (const pct of [20,36,70]) {
      w.applySize(pct);
      await Promise.resolve();
      assert.equal(get('home-photo-size-live').value,String(pct));
      const [x,y,width,height]=rect(logo);
      assert(Math.abs(width/height-1.04)<.001);
      // At the limit the photo stays one percent of the safe height above the tiles.
      assert(height>previous || (height===previous && Math.abs(y+height+(H-inset/2)*.01-rect(tile("games"))[1])<.01));
      assert(y+height<rect(tile('games'))[1]);
      for(const id of ['home-profile-banner','all-kids-open','home-parent-settings']){
        const [l,t,a,b]=rect(get(id));
        assert(x+width<=l || x>=l+a || y>=t+b);
      }
      previous=height;
    }
  }
  for(const button of home.querySelectorAll('.home-speaker')){
    const id=button.dataset.speak;
    route=speech=null;
    button.click();
    assert.equal(speech,tile(id).getAttribute('aria-label'));
    assert.equal(route,null);
    tile(id).click();
    assert.equal(route,({coloring:'coloring-screen',puzzles:'soon'})[id]||id);
  }
  const before=rect(tile('games'));
  get('hb-group-x-inc').click();
  assert(rect(tile('games'))[0]>before[0]);
  get('home-layout-reset-btn').click();
  assert.deepEqual(rect(tile('games')),before);
  get('home-banner-avatar').click();
  assert.equal(route,'signout');
  w.enterHome();
  await Promise.resolve();
  assert.equal(home.querySelectorAll('.home-speaker').length,8);
  w.close();
  console.log('Home passed 11 viewports, family photo sizing, eight speakers, navigation, profile, sign-out, layout adjustments and reset.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
