// Offline integration tests. No family account, saved artwork or network needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require(require.resolve('jsdom', { paths: [__dirname, __dirname + '/../../Quest Review/qa'] }));
const read = file => fs.readFileSync(__dirname + '/../' + file, 'utf8');
const w = new JSDOM(read('index.html'), { url:'http://localhost/', pretendToBeVisual:true, runScripts:'outside-only' }).window;
const d = w.document, get = id => d.getElementById(id), app = read('js/app.js');
function block(file, start, end) {
  const a = file.indexOf(start), b = file.indexOf(end,a+1);
  assert(a>=0 && b>a, start);
  return file.slice(a,b);
}
const profile = {id:'one'}, rows = new Map();
const seed = (id,mode,more={}) => rows.set(id, {id,profileId:profile.id,mode,dataUrl:'data:image/png;base64,AA==',...more});
seed('first','draw');
seed('second',undefined,{templateId:'bear',replay:['data:image/jpeg;base64,QQ==','data:image/jpeg;base64,Qg==']});
profile.id='two';seed('other','draw');profile.id='one';
let screen, said, opened, deleted, paid=0, limited=false;
w.HTMLCanvasElement.prototype.getContext=function(){
  return this.ctx ||= {drawImage(){},fillRect(){},clearRect(){},setTransform(){}};
};
Object.assign(w, {
  GallerySync:{async sync(){return {changed:false,failed:false}}},
  ParentAuth:{getFamilyId:()=> 'home',onChange(){}},
  loadProfiles:()=>[{id:'one',name:'Alex'},{id:'two',name:'Sam'},{id:'three',name:'Jo'}],
  getData:(key,fallback)=>JSON.parse(w.localStorage.getItem(key)||'null')??fallback,
  FamilyFridge:{async sync(){return true},async change(){},list(id){return w.getData('family-app.fridge.'+id,[])},
    limit:()=>1,settings:()=>({mode:'auto'}),async preferences(v){w.savedPrefs=v},
    async read(show){show(Array.from({length:30},(_,i)=>({kid:'three',id:String(i),name:'Jo',mag:2,src:'data:image/jpeg;base64,AA=='})), '')}},
  ResizeObserver:class{observe(){}}, confirm:()=>true,
  Image:class{set src(v){this.naturalWidth=480;this.naturalHeight=336;this.onload?.();}},
  showScreen(id){screen=id;d.querySelectorAll('.screen').forEach(el=>el.classList.toggle('active',el.id===id));},
  enterHome(){screen='home';}, Voice:{speak(t){said=t;}},
  FreeDraw:{open(){screen='draw';}},showToast(){},openCanvas(mode){screen=mode;},
  getActiveProfile:()=>profile, galleryReady:Promise.resolve(),
  loadGallery: async id=>[...rows.values()].filter(p=>p.profileId===id),
  getArtwork: async id=>structuredClone(rows.get(id)),
  putArtwork: async piece=>{ if(limited && piece.replay) throw Error('quota'); rows.set(piece.id,structuredClone(piece)); },
  deleteArtworkFromGallery:async(id,key)=>{assert.equal(rows.get(key).profileId,id);deleted=key;rows.delete(key);},
  onEdit:(id,template)=>{opened={id,template};},
  CanvasEngine:{galleryReplay:()=>['a','b'],getCanvas:()=>({width:5,height:5,toDataURL:()=> 'new png'})},
  flashSaved(){},payColoringCoins(){paid++;}
});
const gallery=read('js/gallery.js');
w.eval([
  'let currentCanvasMode,currentTemplateId,editingArtworkId,openedFromGallery;const MAX_SAVE_DIMENSION=4096;',
  block(gallery,'function canvasToStoredDataUrl','async function deleteArtworkFromGallery'),
  read('js/fridge.js'), read('js/templates.js'), read('js/book.js'),
  block(app,'  // ---- Coloring section menu','  function drawThumb'),
  block(app,'  async function saveKidArtwork','  // Each picture pays once'),
  block(app,'  const galleryGrid =','    // Same Neon Mode reset'),
  'onEdit(editingArtworkId,currentTemplateId); } window.save=saveKidArtwork;'
].join('\n'));
const wait=()=>new Promise(resolve=>setImmediate(resolve));
async function test(){
  get('nav-coloring-book').click();
  const rail=get('book-rail'), cards=()=>rail.querySelectorAll('.pick');
  assert.equal(cards().length,8);
  rail.querySelector('.voice').click(); assert.equal(said,'Mammals');
  let total=0;
  rail.scrollLeft=130;
  for(let i=0;i<8;i++){
    cards()[i].click();
    total+=cards().length;
    assert.ok([...rail.querySelectorAll('img')].every(img=>img.src.includes('assets/templates/')));
    get('art-back').click();
    assert.equal(rail.scrollLeft,130);
  }
  assert.equal(total,34);
  cards()[0].click();cards()[0].click();assert.equal(screen,'draw');
  get('art-back').click();get('art-back').click();assert.equal(screen,'coloring-screen');
  const menu=d.querySelectorAll('#art-choices .art-choice');
  assert.equal(menu.length,3);
  for(const el of menu){
    said=screen=null;
    el.nextElementSibling.click();
    assert.equal(said,el.getAttribute('aria-label'));
    assert.equal(screen,null);
    el.click();
    assert.equal(screen,({draw:'draw',book:'category-screen',gallery:'gallery-screen'})[el.dataset.mode]);
  }
  await wait();
  const grid=get('gallery-grid'), filters=get('gallery-filter').children;
  assert.equal(grid.children.length,2);
  const action=name=>d.querySelector('.ice-view [aria-label="'+name+'"]');
  const pins=()=>JSON.parse(w.localStorage.getItem('family-app.fridge.'+profile.id)||'[]');
  assert.equal(grid.querySelectorAll('.line-sheet').length,2);
  filters[2].click();
  assert(grid.firstElementChild.hidden && !grid.lastElementChild.hidden);
  const book=grid.lastElementChild;
  book.click();
  const play=action('Replay drawing');
  play.click();assert.equal(play.textContent,'Stop');
  action('Back to Gallery').click();assert(play.textContent.includes('Replay'));
  book.click();action('Toggle fridge').click();
  assert.equal(pins()[0].id,'second');
  assert(get('fridge-switch').hidden);
  assert.equal(get('gallery-title').textContent,'Our Fridge');
  assert.equal(d.querySelectorAll('.ice-panel .ice-paper').length,31);
  assert.equal(d.querySelectorAll('.ice-panel').length,2);
  assert.equal(d.querySelectorAll('.artist-bar button').length,4);
  d.querySelector('.ice-panel .view-only').click();
  assert(!action('Delete drawing') && !action('Edit drawing') && !action('Take down'));
  action('Back to Our Fridge').click();
  d.querySelectorAll('.artist-bar button')[1].click();
  assert.equal(d.querySelectorAll('.ice-panel .ice-paper').length,1);
  get('gallery-back-btn').click();
  assert.equal(get('gallery-title').textContent,'Gallery');
  grid.firstElementChild.click();action('Toggle fridge').click();
  assert.equal(d.querySelectorAll('.swap-grid button').length,1);
  assert(action('Confirm replacement').disabled);
  d.querySelector('.swap-grid button').click();action('Confirm replacement').click();
  assert.equal(pins().length,1);assert.equal(pins()[0].id,'first');assert(rows.has('second'));
  get('gallery-back-btn').click();book.click();action('Toggle fridge').click();
  d.querySelector('.swap-grid button').click();action('Confirm replacement').click();
  get('gallery-back-btn').click();
  book.click();action('Open a copy').click();
  assert.deepEqual(opened,{id:null,template:'bear'});
  await w.save(profile);
  assert.equal(rows.size,4);
  assert.equal(rows.get('second').dataUrl,'data:image/png;base64,AA==');
  assert.equal([...rows.values()].at(-1).templateId,'bear');
  assert.equal([...rows.values()].at(-1).mode,'fill');
  await w.save(profile);assert.equal(rows.size,4);
  book.click();action('Edit drawing').click();
  assert.deepEqual(opened,{id:'second',template:'bear'});
  limited=true;
  await w.save(profile);assert.equal(rows.get('second').dataUrl,'new png');
  assert(!rows.get('second').replay);assert.equal(paid,3);
  get('nav-gallery').click();await wait();
  const updated=grid.querySelector('[data-paper="second"]');
  assert(updated.classList.contains('pinned'));
  updated.click();assert.equal(d.querySelector('.ice-mount img').getAttribute('src'),'new png');
  w.confirm=()=>false;action('Delete drawing').click();assert(rows.has('second'));
  w.confirm=()=>true;action('Delete drawing').click();await wait();assert.equal(deleted,'second');
  assert.equal(pins().length,0);
  grid.firstElementChild.click();action('Toggle fridge').click();
  assert.equal(pins().length,1);
  profile.id='two';get('nav-gallery').click();await wait();
  assert.equal(pins().length,0);
  assert.equal(grid.children.length,1);assert.equal(grid.firstElementChild.dataset.kind,'draw');
  filters[2].click();assert(!get('gallery-empty-hint').classList.contains('hidden'));
  get('gallery-back-btn').click();assert.equal(screen,'coloring-screen');
  get('coloring-back-btn').click();assert.equal(screen,'home');
  get('parent-fridge-btn').click();await wait();
  assert.equal(get('gallery-title').textContent,'Our Fridge');
  assert.equal(d.querySelector('.ice-panel .signature').textContent,'Jo');
  d.querySelector('[aria-label="Fridge settings"]').click();
  const mode=d.querySelector('.fridge-dialog select');mode.value='custom';mode.onchange();
  d.querySelector('.fridge-dialog input').value=8;
  action('Save fridge settings').click();await wait();assert.equal(w.savedPrefs.limits.one,8);
  d.querySelector('.ice-panel button').click();assert(action('Take down'));assert(!action('Edit drawing'));
  action('Take down').click();assert.equal(d.querySelectorAll('.ice-panel .ice-paper').length,29);
  get('gallery-back-btn').click();assert.equal(screen,'parent-screen');
  w.close();
  console.log('Coloring routes, speakers, filters, profile separation, stop replay, copy, edit, delete and full-storage retry passed.');
}
test().catch(e=>{console.error(e);process.exitCode=1;});

// A tiny synthetic canvas with two edits checks frame order and undo isolation.
function replayTest(){
  const canvas={width:2,height:1};
  const patch=(x,value)=>({x,y:0,before:{width:1,height:1,data:[value,0,0,255]}});
  const history=[patch(0,0),patch(1,0)];
  let pixels;
  const context={
    drawImage(){}, getImageData(){return {data:[1,0,0,255,2,0,0,255]};},
    putImageData(frame){pixels=frame.data;}
  };
  const document={createElement:()=>({getContext:()=>context,toDataURL:()=>pixels.join('')})};
  const fn=block(read('js/canvas-engine.js'),'  function galleryReplay()', '  function getCanvas()');
  const render=Function('canvas','undoStack','document',fn+';return galleryReplay()');
  assert.equal(render(canvas,[],document),null);
  assert.deepEqual(render(canvas,history,document),['000255000255','100255000255']);
  assert.equal(history.length,2);
  assert(render(canvas,Array(25).fill(history[0]),document).length<=12);
  console.log('Replay frame order, frame limit and undo isolation passed.');
}
replayTest();
