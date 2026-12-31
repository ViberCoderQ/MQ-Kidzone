// Finishing a sticker/text drag must not replay the whole picture's history.
// previewItem() already painted the correct final frame on every pointermove,
// so endDrag() should just record the op, not call render().
const fs=require('node:fs'),assert=require('node:assert/strict')
const {JSDOM}=require(require.resolve('jsdom',{paths:[__dirname,__dirname+'/../../Quest Review/qa']}))
const read=path=>fs.readFileSync(__dirname+'/../'+path,'utf8')
const w=new JSDOM(read('assets/free-draw/index.html'),{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true}).window
const d=w.document
let saveCount=0
Object.assign(w,{ResizeObserver:class{observe(){} disconnect(){}},Path2D:class{constructor(){return new Proxy({},{get:()=>()=>{}})}},DOMMatrix:class{translate(){return this} scale(){return this} rotate(){return this}},structuredClone,
  matchMedia:()=>({matches:false}),requestAnimationFrame:fn=>w.setTimeout(()=>fn(w.performance.now()),5)})
Object.defineProperty(w.HTMLImageElement.prototype,'naturalWidth',{get:()=>1448})
Object.defineProperty(w.HTMLImageElement.prototype,'naturalHeight',{get:()=>1086})
w.HTMLCanvasElement.prototype.getContext=function(){
 return this.ctx??=new Proxy({canvas:this,save(){saveCount++},createPattern:()=>({setTransform(){},uncloneable(){}}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),createLinearGradient:()=>({addColorStop(){}})},{
  get:(t,k)=>t[k]??(()=>{})
 })
}
w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,AA=='
w.eval('animal-inks designs free'.split(' ').map(f=>read('assets/free-draw/'+f+'.js')).join('\n;\n'))
const wait=ms=>new Promise(r=>w.setTimeout(r,ms))

async function test(){
 const page={w:1024,h:628,ops:[]}
 const options={drawing:page,choices:{},item:null,persist:async()=>{},save:async()=>{},finish(){}}
 w.drawingEditor.start(options)
 await wait(25)
 const pad=d.getElementById('draw-paper')
 pad.getBoundingClientRect=()=>({left:0,top:0,width:1024,height:628})
 pad.setPointerCapture=()=>{};pad.releasePointerCapture=()=>{}
 const act=name=>d.querySelector('[data-act='+name+']').click()
 const click=label=>[...d.querySelectorAll('#draw-panel button')].find(b=>b.textContent===label||b.getAttribute('aria-label')===label).click()
 const down=(x,y)=>pad.onpointerdown({pointerType:'mouse',button:0,pointerId:1,clientX:x,clientY:y,preventDefault(){}})
 const move=(x,y)=>pad.onpointermove({pointerType:'mouse',button:0,pointerId:1,clientX:x,clientY:y,preventDefault(){}})
 const up=(x,y)=>{
  const e={pointerType:'mouse',button:0,pointerId:1,clientX:x,clientY:y,isPrimary:true,preventDefault(){}}
  pad.onpointerup(e);pad.onlostpointercapture(e)
 }

 // A real page with real content behind the sticker -- a full rebuild would
 // have to replay every one of these, an incremental finalize should not.
 const FILLER=30
 for(let i=0;i<FILLER;i++){
  down(20+i*2,20);move(30+i*2,60);up(30+i*2,60)
 }
 assert.equal(page.ops.length,FILLER,'filler strokes recorded')

 act('stickers')
 click('Leafy tree')
 down(500,300);up(500,300)
 assert.equal(page.ops.length,FILLER+1)
 const placed=page.ops.at(-1)
 assert.equal(placed.kind,'item')
 assert.equal(placed.pts[0][0],500);assert.equal(placed.pts[0][1],300)

 // Drag the sticker to a new spot.
 down(500,300)
 move(560,340)
 saveCount=0 // only count work done by the finalize step below
 up(560,340)

 assert.equal(page.ops.length,FILLER+2,'drag finalize recorded one more op')
 const moved=page.ops.at(-1)
 assert.equal(moved.kind,'item')
 assert.equal(moved.id,placed.id)
 assert.equal(moved.pts[0][0],560);assert.equal(moved.pts[0][1],340)
 assert(saveCount<FILLER,'finalize must not replay every prior mark ('+saveCount+' save() calls for '+FILLER+' filler ops)')
 console.log('Sticker drag finalize stayed incremental ('+saveCount+' save() calls, well under the '+FILLER+' filler ops).')
 const animals={
  marine:['Jumping Dolphin','Sea Turtle','Humpback Whale','Octopus','Clownfish','Seahorse','Crab','Reef Shark','Sea Star'],
  bugs:['Butterfly','Bumblebee','Ladybug','Dragonfly','Caterpillar','Grasshopper','Ant','Snail','Rhinoceros Beetle'],
  birds:['Owl','Parrot','Toucan','Hummingbird','Penguin','Flamingo','Cardinal','Peacock','Bald Eagle'],
  safari:['Lion','Elephant','Giraffe','Zebra','Hippo','Rhino','Monkey','Cheetah','Meerkat'],
  farm:['Cow','Horse','Pig','Sheep','Goat','Hen','Duck','Donkey','Chick']
 }
 for(const [group,labels] of Object.entries(animals))for(const style of ['Simple','Detailed']){
  for(const label of labels){
   act('stickers')
   click(group[0].toUpperCase()+group.slice(1)+(['bugs','birds'].includes(group)?'':' Animals'))
   click(style)
   assert.equal(d.querySelectorAll('.sticker-grid canvas').length,9)
   click(label)
   down(400,250);up(400,250)
   const item=page.ops.at(-1)
   assert.equal(item.art.label,label)
   assert.equal(item.art.flora,group+style)
   assert.equal(item.art.outline,true)
  }
 }
 assert(page.ops.some(op=>op.art?.flora==='marineSimple'&&op.label==='Jumping Dolphin'))
 console.log('All 90 bug, bird, safari, farm and marine stickers placed with the selected style.')
}
test().catch(err=>{console.error(err);process.exitCode=1})
