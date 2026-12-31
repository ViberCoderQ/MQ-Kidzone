// Exercise manual saving with the real editor and simulated canvas and database.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {JSDOM}=require(require.resolve('jsdom',{paths:[__dirname,__dirname+'/../../Quest Review/qa']}))
const read=path=>fs.readFileSync(__dirname+'/../'+path,'utf8')
const w=new JSDOM(read('assets/free-draw/index.html'),{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true}).window
const d=w.document
Object.assign(w,{ResizeObserver:class{observe(){} disconnect(){}},Path2D:class{constructor(){return new Proxy({},{get:()=>()=>{}})}},DOMMatrix:class{translate(){return this} scale(){return this} rotate(){return this}},structuredClone,
  matchMedia:()=>({matches:false}),requestAnimationFrame:fn=>w.setTimeout(()=>fn(w.performance.now()),5)})
Object.defineProperty(w.HTMLImageElement.prototype,'naturalWidth',{get:()=>1448})
Object.defineProperty(w.HTMLImageElement.prototype,'naturalHeight',{get:()=>1086})
w.HTMLCanvasElement.prototype.getContext=function(){
 return this.ctx??=new Proxy({canvas:this,createPattern:()=>({setTransform(){},uncloneable(){}}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),createLinearGradient:()=>({addColorStop(){}})},{
  get:(t,k)=>t[k]??(()=>{})
 })
}
w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,AA=='
w.eval('animal-inks designs free'.split(' ').map(f=>read('assets/free-draw/'+f+'.js')).join('\n;\n'))
const rows=new Map()
let saved=false,attempts=0
w.db={transaction:()=>({objectStore:name=>({put(value){rows.set(name+ (value.id||value.profileId),structuredClone(value))},get(id){return rows.get(name+id)}})})}
w.eval(read('js/gallery.js')+'\nopenGalleryDb=async()=>db;txDone=async()=>{};idbRequest=async req=>req;window.saveProject=saveDrawingProject')
const wait=()=>new Promise(r=>setTimeout(r,25))
async function test(){
 const page={w:320,h:200,ops:[]}
 const options={drawing:page,choices:{},item:null,persist:async()=>{attempts++},
  save:(canvas,drawing,edits,choices)=>w.saveProject('one',null,canvas,drawing,{profileId:'one',choices,draft:null}),
  finish:ok=>{saved=ok}}
 w.drawingEditor.start(options)
 await wait()
 d.querySelector('[data-act=scenes]').click()
 const fields=[...d.querySelectorAll('.scene-grid button')].find(el=>el.textContent==='Fields')
 assert(fields)
 fields.click()
 const pad=d.getElementById('draw-paper')
 pad.getBoundingClientRect=()=>({left:0,top:0,width:1024,height:628})
 pad.setPointerCapture=()=>{}
 pad.releasePointerCapture=()=>{}
 const click=label=>[...d.querySelectorAll('#draw-panel button')].find(b=>b.textContent===label||b.getAttribute('aria-label')===label).click()
 d.querySelector('[data-act=fill]').click()
 for(const [i,name] of ['Grass','Tiger'].entries()){
  d.querySelector('[data-act=tools]').click()
  if(!i)click('Designs')
  click(name)
  const e={pointerType:'mouse',button:0,pointerId:1,clientX:100+i*400,clientY:101,preventDefault(){}}
  pad.onpointerdown(e)
  pad.onpointerup(e)
  assert.equal(page.ops.at(-1).design.name,name)
 }
 const act=name=>d.querySelector('[data-act='+name+']').click()
 act('tools');click('Grass');act('fill')
 for(let i=0;i<100;i++){
  const e={pointerType:'mouse',button:0,pointerId:1,clientX:100+i,clientY:101,preventDefault(){}}
  pad.onpointerdown(e)
  for(let x=1;x<=100;x++)pad.onpointermove({...e,clientX:100+i+x*6})
  pad.onpointerup(e);pad.onlostpointercapture(e)
 }
 await new Promise(r=>setTimeout(r,500))
 w.dispatchEvent(new w.Event('pagehide'))
 assert.equal(attempts,0)
 assert.equal(rows.size,0)
 act('back');click('Keep drawing')
 assert.equal(d.getElementById('freedraw').hidden,false)
 const tx=w.db.transaction
 let tries=0
 w.db.transaction=()=>{
  if(++tries<=3)throw new Error('Transaction aborted')
  return tx()
 }
 const encodings=[]
 pad.toDataURL=(type,q)=>{
  encodings.push([type,q])
  return 'data:'+type+';base64,'+(q>.8?'AAAAAAAA':'AAAA')
 }
 const log=w.console.error
 w.console.error=()=>{}
 act('back');click('Save')
 await wait()
 w.console.error=log
 assert.equal(saved,false)
 assert.equal(d.getElementById('freedraw').hidden,false)
 assert.equal(rows.size,0)
 assert.equal(page.ops.at(-1).pts.length,101)
 assert.match(d.getElementById('draw-panel').textContent,/Download a copy/)
 encodings.length=0
 click('Try again')
 await wait()
 assert(saved)
 assert.deepEqual(encodings,[['image/jpeg',.95],['image/jpeg',.78]])
 const art=[...rows.values()].find(row=>row.drawing)
 assert.equal(art.drawing.ops[2].design.name,'Tiger')
 assert.equal(art.drawing.ops.length,103)
 assert(art.drawing.ops.at(-1).packedPoints)
 const reopened=w.openDrawingSteps(art.drawing)
 assert.equal(JSON.stringify(reopened.ops.at(-1).pts),JSON.stringify(page.ops.at(-1).pts))
 w.drawingEditor.start({...options,drawing:null})
 act('back')
 assert(d.getElementById('freedraw').hidden)
 w.drawingEditor.start({...options,drawing:null})
 act('scenes');click('Fields');act('back');click('Leave without saving')
 assert(d.getElementById('freedraw').hidden)
 assert.equal(tries,4)
 console.log('Fields, Grass, Tiger, 10,100 brush points, manual exit, no draft writes and generic save retry passed.')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close())
