// Exercise manual saving with the real editor and simulated canvas and database.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {JSDOM}=require(require.resolve('jsdom',{paths:[__dirname,__dirname+'/../../Quest Review/qa']}))
const read=path=>fs.readFileSync(__dirname+'/../'+path,'utf8')
const w=new JSDOM(read('assets/free-draw/index.html'),{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true}).window
const d=w.document
let reads=0,boxed=false,recordPath
Object.assign(w,{ResizeObserver:class{observe(){} disconnect(){}},Path2D:class{constructor(){return new Proxy({},{get:()=>()=>{}})}},DOMMatrix:class{translate(){return this} scale(){return this} rotate(){return this}},structuredClone,
  matchMedia:()=>({matches:false}),requestAnimationFrame:fn=>w.setTimeout(()=>fn(w.performance.now()),5)})
Object.defineProperty(w.HTMLImageElement.prototype,'naturalWidth',{get:()=>1448})
Object.defineProperty(w.HTMLImageElement.prototype,'naturalHeight',{get:()=>1086})
w.HTMLCanvasElement.prototype.getContext=function(){
 return this.ctx??=new Proxy({canvas:this,stroke:path=>recordPath?.(path),createPattern:()=>({setTransform(){},uncloneable(){}}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),getImageData:(x,y,w,h)=>{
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
 for(const name of ['Underwater','Castle','Desert','City','Dinosaurs','Winter']){
  d.querySelector('[data-act=scenes]').click()
  const cards=[...d.querySelectorAll('.scene-grid button')]
  assert.equal(cards.length,12)
  const card=cards.find(el=>el.textContent===name)
  assert.equal(card.querySelector('img').getAttribute('src'),'scene-thumb-'+name+'.png')
  card.click()
  assert.equal(page.ops.at(-1).name,name)
  assert(page.ops.at(-1).illustrated)
  d.querySelector('[data-act=undo]').click()
  assert.equal(page.ops.length,0)
 }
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
 // Four-way Spiderweb should process every point but draw only new paths
 // during a frame. The exact release render must still match a full redo.
 act('tools');click('Spiderweb')
 act('effects');click('Four-way')
 {
  const c=pad.getContext('2d'),raf=w.requestAnimationFrame,Path=w.Path2D
  const image=c.drawImage,queue=[],paths=[]
  let restores=0
  const event={pointerType:'mouse',button:0,pointerId:9,clientX:50,clientY:80,preventDefault(){}}
  w.requestAnimationFrame=fn=>queue.push(fn)
  w.Path2D=class{
   constructor(){this.steps=[]}
   moveTo(...p){this.steps.push(['M',...p])}
   lineTo(...p){this.steps.push(['L',...p])}
   quadraticCurveTo(...p){this.steps.push(['Q',...p])}
  }
  c.drawImage=()=>restores++
  recordPath=p=>{if(p?.steps)paths.push(p.steps)}
  pad.onpointerdown(event)
  for(let f=0;f<60;f++){
   paths.length=0
   for(let i=1;i<=10;i++){
    const n=f*10+i
    pad.onpointermove({...event,clientX:50+Math.abs(n%120-60)*12,clientY:120+Math.round(80*Math.sin(n*.08))})
   }
   assert.equal(queue.length,1)
   assert.equal(paths.length,0)
   queue.shift()()
   assert.equal(paths.length,12)
   assert(paths[1].length<=12,'preview must not redraw the entire line')
  }
  pad.onpointermove({...event,clientX:200,clientY:190})
  paths.length=0
  pad.onpointerup(event);pad.onlostpointercapture(event)
  const web=blank.ops.at(-1)
  assert.equal(web.mirror,'Four-way')
  assert.equal(web.pts.length,602)
  assert(web.links.length>0)
  assert.equal(restores,2,'restore once for the tap icon and once for final blending')
  queue.shift()()
  assert.equal(paths.length,12,'queued frames stop on release')
  const final=paths.splice(0)
  act('undo');paths.length=0;act('redo')
  assert(JSON.stringify(paths.slice(-12))===JSON.stringify(final),'redo must restore all web strands')
  w.Path2D=Path;w.requestAnimationFrame=raf;recordPath=null;c.drawImage=image
 }
 act('tools');click('Chain')
 {
  const c=pad.getContext('2d'),rect=c.rect,boxes=[]
  const event={pointerType:'mouse',button:0,pointerId:9,clientX:30,clientY:40,preventDefault(){}}
  c.rect=(...box)=>boxes.push(box)
  pad.onpointerdown(event)
  assert.equal(boxes.length,4)
  const [x,y,width,height]=boxes[0]
  assert.deepEqual(boxes[3],[pad.width-x-width,pad.height-y-height,width,height])
  boxes.length=0
  pad.onpointermove({...event,clientX:640,clientY:350})
  pad.onpointerup(event);pad.onlostpointercapture(event)
  assert.equal(boxes.length,4)
  c.rect=rect
 }
 act('effects');click('Off')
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
 // A dense stroke must use one connected path per layer. Extra input
 // samples must never produce extra translucent caps at the joins.
 for(const [name,layers] of [['Markers',1],['Crayons',2],['Colored Pencils',2],['Chalk',2],['Brushes',4]]){
  act('tools');click(name)
  paths.length=0
  const widths=[],previousTranslate=highlighter.translate
  const rounded=name==='Brushes'||name==='Crayons'
  if(rounded){
   highlighter.translate=()=>assert.fail(name+' layers must share a centerline')
   highlighter.stroke=path=>{paths.push(path.steps);widths.push(highlighter.lineWidth)}
  }
  pad.onpointerdown(start)
  for(let i=1;i<=32;i++)pad.onpointermove({...start,clientX:90+i*12,clientY:90+Math.min(i,32-i)*8})
  pad.onpointerup(start);pad.onlostpointercapture(start)
  highlighter.translate=previousTranslate
  const stroke=blank.ops.at(-1)
  assert(stroke.continuous && stroke.medium===name)
  assert.equal(!!stroke.waxGrain,name==='Crayons')
  assert.equal(paths.length,layers*2,name+' tap and final frame only')
  for(const path of paths.slice(-layers)){
   assert.equal(path.filter(step=>step[0]==='move').length,1)
   if(rounded){
    assert.equal(path.filter(step=>step[0]==='curve').length,stroke.pts.length-1)
    assert.deepEqual(path.at(-1).slice(1),Array.from(stroke.pts.at(-1)))
    if(name==='Crayons'){
     const [edge,body]=widths.slice(-2)
     assert(edge>stroke.size && edge<=stroke.size+3.00001)
     assert(body<stroke.size && body>=stroke.size*.9)
    }else assert(widths.every(w=>w>=stroke.size*.9 && w<=stroke.size*1.1))
   }else assert.equal(path.filter(step=>step[0]==='line').length,stroke.pts.length)
  }
 }
 w.Path2D=oldPath
 highlighter.stroke=previousStroke
 act('undo');act('redo')
 assert(blank.ops.at(-1).continuous)
 for(let i=0;i<5;i++)act('undo')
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
 const action=label=>[...d.querySelectorAll('#item-actions button')].find(b=>b.textContent===label).click()
 const thickness=()=>d.querySelector('#draw-panel input[aria-label="Outline thickness"]')
 const weight=o=>o.art.size*o.size/o.art.w
 const span=o=>(o.art.pts[1][0]-o.art.pts[0][0])*o.size/o.art.w
 for(const name of ['Square','Triangle','Pentagon','Line','Circle']){
  act('shapes');click(name)
  pad.onpointerdown(start)
  pad.onpointermove({...start,clientX:570,clientY:410})
  pad.onpointerup(start);pad.onlostpointercapture(start)
  const before=blank.ops.at(-1),count=blank.ops.length
  assert.equal(before.art.label,name)
  action('Thickness')
  const slider=thickness()
  for(const n of [4,45,32]){
   slider.value=n;slider.dispatchEvent(new w.Event('input'))
   assert.equal(blank.ops.length,count)
  }
  slider.dispatchEvent(new w.Event('change'))
  const after=blank.ops.at(-1)
  assert.equal(blank.ops.length,count+1)
  assert(Math.abs(weight(after)-32*.55)<.001)
  assert(Math.abs(span(before)-span(after))<.001)
  assert.deepEqual(before.pts,after.pts)
  const fixedWeight=()=>{
   const edited=blank.ops.at(-1)
   assert(Math.abs(weight(edited)-weight(after))<.001,name+' horizontal weight')
   assert(Math.abs(edited.art.size*edited.size*edited.heightRatio/edited.art.h-weight(after))<.001,name+' vertical weight')
   return edited
  }
  function dragHandle(side,x,y){
   const handle=d.querySelector('#item-frame .'+side)
   handle.onpointerdown(start)
   pad.onpointermove({...start,clientX:start.clientX+x,clientY:start.clientY+y})
   pad.onpointerup(start);pad.onlostpointercapture(start)
   return fixedWeight()
  }
  const wider=dragHandle('e',200,0)
  assert(wider.size>after.size+50)
  assert(Math.abs(span(wider)-span(after))>1)
  const taller=dragHandle('s',0,160)
  assert(taller.size*taller.heightRatio>wider.size*wider.heightRatio+35)
  if(name!=='Circle')dragHandle('nw',-40,10)
  act('size')
  const resize=d.querySelector('input[aria-label="Item size"]')
  resize.value=50
  resize.dispatchEvent(new w.Event('input'))
  resize.dispatchEvent(new w.Event('change'))
  const smaller=fixedWeight()
  assert(smaller.size<taller.size)
  action('Thickness')
  assert.equal(thickness().value,'32')
  action('Thickness')
  const finger={...start,clientX:smaller.pts[0][0]*1024/320,clientY:smaller.pts[0][1]*628/200}
  const second={...finger,pointerId:8,clientX:finger.clientX+60}
  pad.onpointerdown(finger);pad.onpointerdown(second)
  pad.onpointermove({...second,clientX:second.clientX+40,clientY:second.clientY+20})
  for(const e of [second,finger]){pad.onpointerup(e);pad.onlostpointercapture(e)}
  const pinched=fixedWeight()
  assert(pinched.size>smaller.size)
  action('Copy')
  fixedWeight()
  action('Done')
  act('undo');assert.equal(blank.ops.at(-1),pinched)
  while(blank.ops.length>count+1)act('undo')
  assert.equal(blank.ops.at(-1),after)
  act('undo');assert.equal(blank.ops.at(-1),before)
  act('redo');assert.equal(blank.ops.at(-1),after)
 }
 const shapePage=JSON.parse(JSON.stringify(blank))
 w.drawingEditor.stop()
 w.drawingEditor.start({...options,drawing:shapePage,fromGallery:true})
 act('shapes');click('Edit Shape')
 const center={...start,clientX:330,clientY:250}
 pad.onpointerdown(center);pad.onpointerup(center);pad.onlostpointercapture(center)
 action('Thickness')
 assert.equal(thickness().value,'32')
 action('Done')
 mark()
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
