// Drive the real editor's Save button and Gallery code without touching user data.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {JSDOM}=require(require.resolve('jsdom',{paths:[__dirname,__dirname+'/../../Quest Review/qa']}))
const read=path=>fs.readFileSync(__dirname+'/../'+path,'utf8')
const w=new JSDOM(read('assets/free-draw/index.html'),{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true}).window
const d=w.document
Object.assign(w,{ResizeObserver:class{observe(){} disconnect(){}},Path2D:class{moveTo(){} lineTo(){} quadraticCurveTo(){}},structuredClone,
  matchMedia:()=>({matches:false}),requestAnimationFrame:fn=>w.setTimeout(()=>fn(w.performance.now()),5)})
Object.defineProperty(w.HTMLImageElement.prototype,'naturalWidth',{get:()=>1448})
Object.defineProperty(w.HTMLImageElement.prototype,'naturalHeight',{get:()=>1086})
w.HTMLCanvasElement.prototype.getContext=function(){
 return this.ctx??=new Proxy({canvas:this,createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),createPattern:()=>({}),getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),createLinearGradient:()=>({addColorStop(){}})},{
  get:(t,k)=>t[k]??(()=>{})
 })
}
const exportsSeen=[]
w.HTMLCanvasElement.prototype.toBlob=function(callback,type){
 exportsSeen.push([this.width,this.height,type])
 w.setTimeout(()=>callback(new w.Blob([type==='image/jpeg'?'small':'longer preview'],{type})),1)
}
w.HTMLCanvasElement.prototype.toDataURL=()=>{throw Error('Synchronous encoding used')}
w.eval('animal-inks designs free'.split(' ').map(f=>read('assets/free-draw/'+f+'.js')).join('\n;\n'))
const rows=new Map()
let saved=false,failSave=true
w.db={transaction:()=>({objectStore:name=>({put(value){rows.set(name+ (value.id||value.profileId),structuredClone(value))},get(id){return rows.get(name+id)}})})}
w.eval(read('js/gallery.js')+'\nopenGalleryDb=async()=>db;txDone=async()=>{};idbRequest=async req=>req;window.saveProject=saveDrawingProject')
const wait=()=>new Promise(r=>setTimeout(r,65))
async function test(){
 const page={w:1600,h:940,ops:[]}
 w.drawingEditor.start({drawing:page,choices:{},item:null,persist:async()=>{},
  save:(canvas,drawing,edits,choices)=>failSave?Promise.reject(new w.DOMException('full','QuotaExceededError')):w.saveProject('one',null,canvas,drawing,{profileId:'one',choices,draft:null}),
  finish:ok=>{saved=ok}})
 await wait()
 d.querySelector('[data-act=scenes]').click()
 const space=[...d.querySelectorAll('.scene-grid button')].find(el=>el.textContent==='Space')
 assert(space)
 space.click()
 const pad=d.getElementById('draw-paper')
 pad.getBoundingClientRect=()=>({left:0,top:0,width:1024,height:628})
 pad.setPointerCapture=()=>{}
 pad.releasePointerCapture=()=>{}
 pad.onpointerdown({pointerType:'mouse',button:0,pointerId:1,clientX:100,clientY:101,preventDefault(){}})
 pad.onpointerup({pointerType:'mouse',button:0,pointerId:1,clientX:100,clientY:101,preventDefault(){}})
 pad.onlostpointercapture({pointerId:1})
 const log=w.console.error
 w.console.error=()=>{}
 d.querySelector('[data-act=save]').click()
 await wait()
 w.console.error=log
 assert.equal(saved,false)
 assert.equal(rows.size,0)
 assert(!d.getElementById('freedraw').hidden)
 assert.match(d.getElementById('draw-panel').textContent,/more space/)
 const recovery=label=>[...d.querySelectorAll('#draw-panel button')].find(b=>b.textContent===label)
 assert(recovery('Download picture'))
 failSave=false
 recovery('Try again').click()
 assert.equal(d.getElementById('draw-note').textContent,'Saving picture\u2026')
 d.querySelector('[data-act=save]').click()
 await wait()
 assert(saved,d.getElementById('draw-note').textContent)
 assert.equal(rows.size,2)
 const art=[...rows.values()].find(row=>row.drawing)
 assert.equal(art.drawing.ops[0].name,'Space')
 assert.equal(art.drawing.ops[1].kind,'pen')
 const tx=w.db.transaction
 let tries=0
 w.db.transaction=()=>{
  if(++tries===1)throw new w.DOMException('closed','InvalidStateError')
  return tx()
 }
 const state={profileId:'one',choices:{},draft:null}
 const retry=await w.saveProject('one',null,pad,page,state)
 assert.equal(tries,2)
 assert.equal(retry.drawing.ops[0].name,'Space')
 pad.width=1600;pad.height=940
 w.db.transaction=()=>{
  if(++tries===3)throw new w.DOMException('full','QuotaExceededError')
  return tx()
 }
 const compact=await w.saveProject('one',null,pad,page,state)
 assert(compact.dataUrl.startsWith('data:image/jpeg'))
 assert.equal(compact.drawing.ops[1].kind,'pen')
 assert.deepEqual(exportsSeen.at(-1),[960,564,'image/jpeg'])
 assert.equal(compact.drawing.w,1600)
 const nativeTimeout=w.setTimeout.bind(w)
 w.setTimeout=(fn,ms,...args)=>nativeTimeout(fn,ms===15000?15:ms,...args)
 let late,aborts=0
 const originalBlob=pad.toBlob
 pad.toBlob=cb=>{late=cb}
 const total=rows.size
 await assert.rejects(w.saveProject('one',null,pad,page,state),{name:'TimeoutError'})
 late(new w.Blob(['late'],{type:'image/png'}))
 await wait()
 assert.equal(rows.size,total,'a late preview must not write')
 pad.toBlob=originalBlob
 w.db.transaction=()=>({abort(){aborts++},objectStore:()=>({put(){}})})
 w.eval('txDone=()=>new Promise(()=>{})')
 await assert.rejects(w.saveProject('one',null,pad,page,state),{name:'TimeoutError'})
 assert.equal(aborts,1)
 console.log('Async encoding, double tap, stalled preview and stalled transaction passed.')
 console.log('Space scene save, quota warning, retry, connection recovery, smaller preview and editable steps passed.')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close())
