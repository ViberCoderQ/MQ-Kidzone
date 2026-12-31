// Exercise manual saving with the real editor and simulated canvas and database.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {JSDOM}=require(require.resolve('jsdom',{paths:[__dirname,__dirname+'/../../Quest Review/qa']}))
const read=path=>fs.readFileSync(__dirname+'/../'+path,'utf8')
const w=new JSDOM(read('assets/free-draw/index.html'),{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true}).window
const d=w.document
let reads=0,boxed=false
Object.assign(w,{ResizeObserver:class{observe(){} disconnect(){}},Path2D:class{constructor(){return new Proxy({},{get:()=>()=>{}})}},DOMMatrix:class{translate(){return this} scale(){return this} rotate(){return this}},structuredClone,
  matchMedia:()=>({matches:false}),requestAnimationFrame:fn=>w.setTimeout(()=>fn(w.performance.now()),5)})
Object.defineProperty(w.HTMLImageElement.prototype,'naturalWidth',{get:()=>1448})
Object.defineProperty(w.HTMLImageElement.prototype,'naturalHeight',{get:()=>1086})
w.HTMLCanvasElement.prototype.getContext=function(){
 return this.ctx??=new Proxy({canvas:this,createPattern:()=>({setTransform(){},uncloneable(){}}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),getImageData:(x,y,w,h)=>{
  if(this.id==='draw-paper')reads++
  const data=new Uint8ClampedArray(w*h*4).fill(255)
  for(let row=0;row<h;row++)data.fill(0,(row*w+(w>>1))*4,(row*w+(w>>1))*4+3)
  if(boxed&&w===320&&h===200&&this.id!=='draw-paper'){
   for(let y=10;y<=50;y++)for(let x=10;x<=50;x++){
    if(x===10||y===10||x===50||y===50)data.fill(0,(y*w+x)*4,(y*w+x)*4+3)
   }
  }
  return {data,width:w,height:h}
 },createLinearGradient:()=>({addColorStop(){}})},{
  get:(t,k)=>t[k]??(()=>{})
 })
}
w.HTMLCanvasElement.prototype.toBlob=undefined // browser fallback path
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
 const act=name=>d.querySelector('[data-act='+name+']').click()
 const tray=d.getElementById('draw-colors')
 assert(!d.querySelector('.draw-header [data-act=fill]'))
 act('tools');click('Fill')
 assert.equal(tray.querySelectorAll('use[href="#pail"]').length,48)
 tray.children[3].click()
 assert.equal(tray.querySelector('.current'),tray.children[3])
 act('tools');click('Brushes')
 assert.equal(tray.dataset.type,'3')
 assert.equal(tray.querySelector('.current'),tray.children[3])
 act('tools');click('Fill')
 act('erase')
 assert.equal(tray.dataset.type,'3')
 act('tools');click('Fill')
 for(const [i,name] of ['Grass','Tiger'].entries()){
  d.querySelector('[data-act=tools]').click()
  if(!i)click('Designs')
  click(name)
  assert.equal(d.querySelector('[data-act=fill]').getAttribute('aria-pressed'),'true')
  const e={pointerType:'mouse',button:0,pointerId:1,clientX:100+i*400,clientY:101,preventDefault(){}}
  pad.onpointerdown(e)
  pad.onpointerup(e)
  assert.equal(page.ops.at(-1).design.name,name)
 }
 act('tools');click('Grass');act('fill')
 assert.equal(d.querySelector('[data-act=fill]').getAttribute('aria-pressed'),'false')
 d.getElementById('draw-inside').click()
 const before=reads
 for(let i=0;i<100;i++){
  const e={pointerType:'mouse',button:0,pointerId:1,clientX:100+i,clientY:101,preventDefault(){}}
  pad.onpointerdown(e)
  for(let x=1;x<=100;x++)pad.onpointermove({...e,clientX:100+i+x*6})
  pad.onpointerup(e);pad.onlostpointercapture(e)
 }
 await new Promise(r=>setTimeout(r,500))
 assert.equal(reads,before,'Stay Inside must not read the painted sheet')
 assert(page.ops[3].inside)
 assert.equal(page.ops.at(-1).inside,page.ops[3].inside)
 assert.equal(page.ops.at(-1).inside.runs[2],160)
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
 const scene={w:320,h:200,ops:[{kind:'scene',name:'Fields',illustrated:true}]}
 w.drawingEditor.start({...options,drawing:scene,choices:{stayInside:true}})
 const mark=()=>{
  const e={pointerType:'touch',button:0,pointerId:2,clientX:100,clientY:101,preventDefault(){}}
  pad.onpointerdown(e);pad.onpointerup(e);pad.onlostpointercapture(e)
 }
 mark()
 assert(scene.ops.at(-1).inside)
 act('tools');click('Magic Tools');click('Rainbow')
 mark()
 assert.equal(scene.ops.at(-1).effect,'Rainbow')
 assert.equal(scene.ops.at(-1).inside,scene.ops[1].inside,'Rainbow follows original scene lines')
 act('tools');click('Water')
 mark()
 assert.equal(scene.ops.at(-1).effect,'Water')
 assert(scene.ops.at(-1).glassy&&scene.ops.at(-1).merge)
 assert.equal(scene.ops.at(-1).inside,scene.ops[1].inside)
 mark()
 act('undo');assert(scene.ops.at(-1).glassy)
 act('redo');assert(scene.ops.at(-1).glassy)
 act('tools');click('Merge On');click('Water')
 mark()
 assert(scene.ops.at(-1).glassy&&!scene.ops.at(-1).merge)
 act('tools');click('Merge Off');click('Water')
 act('tools');click('Fire')
 mark()
 assert.equal(scene.ops.at(-1).merge,true,'Other Magic tools still merge')
 assert(scene.ops.at(-1).inside)
 d.getElementById('draw-inside').click()
 mark()
 assert.equal(scene.ops.at(-1).inside,undefined)
 act('back');click('Leave without saving')
 const blank={w:320,h:200,ops:[]}
 w.drawingEditor.start({...options,drawing:blank,choices:{stayInside:true}})
 const atStart=reads
 mark()
 assert.equal(blank.ops.at(-1).inside,undefined)
 act('tools');click('Magic Tools');click('Rainbow')
 mark();mark()
 assert.equal(blank.ops.at(-1).inside,undefined,'Unlined paper and Magic paint have no boundaries')
 assert.equal(reads,atStart)
 act('tools');click('Drawing Tools');click('Highlighters')
 const highlighter=pad.getContext('2d'),paths=[],oldPath=w.Path2D
 const previousStroke=highlighter.stroke
 w.Path2D=class{
  constructor(src){this.steps=src?src.steps.slice():[]}
  moveTo(...args){this.steps.push(['move',...args])}
  quadraticCurveTo(...args){this.steps.push(['curve',...args])}
  lineTo(...args){this.steps.push(['line',...args])}
 }
 highlighter.stroke=path=>paths.push(path.steps)
 const start={pointerType:'mouse',button:0,pointerId:7,clientX:90,clientY:90,preventDefault(){}}
 pad.onpointerdown(start)
 for(const [clientX,clientY] of [[230,90],[230,270],[90,90]])pad.onpointermove({...start,clientX,clientY})
 pad.onpointerup(start);pad.onlostpointercapture(start)
 assert(blank.ops.at(-1).chisel)
 assert.equal(paths.length,2,'one tap preview and one continuous stroke on release')
 assert.equal(paths[0].length,2,'a single tap leaves a nib mark')
 assert.equal(paths[1].filter(s=>s[0]==='curve').length,3)
 assert.equal(highlighter.lineJoin,'round')
 assert(highlighter.globalAlpha>0&&highlighter.globalAlpha<1)
 w.Path2D=oldPath
 highlighter.stroke=previousStroke
 act('undo');act('redo')
 assert(blank.ops.at(-1).chisel)
 act('tools');click('Watercolors')
 const beforeWash=reads
 pad.onpointerdown(start)
 for(const [clientX,clientY] of [[170,120],[340,180],[450,125]])pad.onpointermove({...start,clientX,clientY})
 pad.onpointerup(start);pad.onlostpointercapture(start)
 const wash=blank.ops.at(-1)
 assert(wash.wash&&!wash.effect&&!wash.chisel)
 assert.equal(wash.pts.length,4)
 act('undo');assert(blank.ops.at(-1).chisel)
 act('redo');assert.equal(blank.ops.at(-1),wash)
 assert.equal(reads,beforeWash,'Watercolor must not sample the painted sheet')
 assert(!JSON.stringify(wash).includes('tiles'),'Keep temporary pigment out of saves')
 act('back');click('Leave without saving')
 boxed=true
 const item={id:'test',name:'Test'}
 const book={w:320,h:200,book:item,ops:[]}
 w.drawingEditor.start({...options,drawing:book,item,image:()=>new w.Image()})
 mark()
 assert.equal(book.ops.at(-1).inside.runs.length,39*3)
 act('tools');click('Magic Tools');click('Rainbow');mark()
 assert.equal(book.ops.at(-1).inside.runs.length,39*3)
 act('library');click('Leave without saving')
 const sticker={kind:'item',id:1,angle:0,size:40,pts:[[30,30]],fills:[],
  art:{kind:'stickers',label:'Star',pts:[[20,20]],w:40,h:40,fontSize:40}}
 const sheet={w:320,h:200,ops:[sticker]}
 w.drawingEditor.start({...options,drawing:sheet,choices:{stayInside:true}})
 mark()
 assert.equal(sheet.ops.at(-1).inside.runs.length,39*3)
 act('tools');click('Magic Tools');click('Water');mark()
 assert.equal(sheet.ops.at(-1).inside.runs.length,39*3)
 act('back');click('Leave without saving')
 boxed=false
 let recoveries=0
 const recovered={w:320,h:200,ops:[{kind:'scene',name:'Fields',illustrated:true}]}
 w.drawingEditor.start({...options,drawing:null,recover:()=>{recoveries++;return recovered}})
 assert.equal(recoveries,0)
 act('scenes');click('Recover old drawing')
 assert.equal(recoveries,1)
 assert.equal(d.querySelector('[data-act=undo]').disabled,false)
 act('back')
 w.drawingEditor.start({...options,drawing:null})
 act('back')
 assert(d.getElementById('freedraw').hidden)
 w.drawingEditor.start({...options,drawing:null})
 act('scenes');click('Fields');act('back');click('Leave without saving')
 assert(d.getElementById('freedraw').hidden)
 // The mocked canvas reports alternating colors after the design is laid down.
 // Ordinary pixel matching would pick one pixel, not the left half of the page.
 w.Path2D=class{pixels=0;rect(x,y,w,h){this.pixels+=w*h}}
 const surface=pad.getContext('2d'),sized=surface.getImageData
 let pixels
 surface.fill=path=>{pixels=path.pixels}
 surface.getImageData=(...args)=>{
  const image=sized(...args)
  for(let i=0;i<image.data.length;i+=4)image.data[i]=(i/4)%251
  return image
 }
 const old={w:320,h:200,ops:structuredClone(page.ops.slice(0,2))}
 w.drawingEditor.start({...options,drawing:old})
 act('tools');click('Fill');mark()
 assert.equal(pixels,160*200,'replace after reopening')
 act('undo');pixels=0;mark()
 assert.equal(pixels,160*200,'replace after undo')
 act('back');click('Leave without saving')
 assert.equal(tries,4)
 console.log('Fields, Grass, Tiger, 10,100 brush points, manual exit, no draft writes and generic save retry passed.')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close())
