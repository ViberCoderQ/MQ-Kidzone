function createBookBrowser(studio,openPage){
const cats=ANIMAL_CATEGORIES
const colors=[['#1389fc','#0349bf','#92d8ff'],['#5cc31d','#19752e','#bef989'],['#07bbad','#007177','#94fff0'],['#a147f6','#5828ae','#edbcff'],['#ff508c','#bd1d59','#ffc8df'],['#ff7617','#a43a0a','#ffd686'],['#f4394e','#af1b3a','#ffbbc5'],['#6951ec','#3a28a0','#bbbaff']]

const host=document.createElement('div')
host.id='book-browser';host.hidden=true
host.innerHTML='<section id="book-rail" tabindex="0" aria-label="Swipe through pictures"></section><footer><button id="book-prev" class="round" aria-label="Scroll left"></button><div id="book-progress"><span></span><div id="book-bar"><div id="book-thumb"></div></div></div><button id="book-next" class="round" aria-label="Scroll right"></button></footer>'
studio.append(host)
const $=selector=>host.querySelector(selector),rail=$('#book-rail')
let cat=null,homeX=0,pageX=0,drag=null,block=false
const voice='<svg viewBox="0 0 40 40"><path fill="white" d="M3 14H10L20 5V35L10 26H3Z"/><path d="M25 13Q32 20 25 27 M30 7Q42 20 30 33" fill="none" stroke="white" stroke-width="3.4" stroke-linecap="round"/></svg>'
const previews=new Map()
// Find the paper margin, keeping all ink and a safety inset.
function fit(img,item){
 if(previews.has(item.id)){img.src=previews.get(item.id);return}
 img.onload=()=>{
  img.onload=null
  const cv=document.createElement('canvas'),c=cv.getContext('2d')
  const k=900/Math.max(img.naturalWidth,img.naturalHeight),w=cv.width=Math.round(img.naturalWidth*k),h=cv.height=Math.round(img.naturalHeight*k)
  c.fillStyle='white';c.fillRect(0,0,w,h);c.drawImage(img,0,0,w,h)
  const data=c.getImageData(0,0,w,h).data
  let l=w,r=0,t=h,b=0
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   if(data[(y*w+x)*4]>190)continue
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
  }
  if(l>=r||t>=b)return
  const out=document.createElement('canvas');out.width=r-l+25;out.height=b-t+25
  out.getContext('2d').drawImage(cv,12-l,12-t)
  const url=out.toDataURL();cv.width=out.width=1;previews.set(item.id,url);img.src=url
 }
 img.src=item.src
}
function make(host,tag,cls){const n=document.createElement(tag);n.className=cls;host.append(n);return n}

function render(){
 const title=document.getElementById('art-title')
 title.textContent=cat?cat.name:'Coloring Book'
 title.setAttribute('aria-label',title.textContent)
 document.getElementById('art-back').setAttribute('aria-label',cat?'Back to categories':'Back to Coloring')
 rail.replaceChildren()
 const list=cat?cat.items:cats
 list.forEach((entry,i)=>{
  const card=make(rail,'article',''),palette=colors[(cat?cats.indexOf(cat):i)%colors.length]
  ;['--tone','--rim','--tint'].forEach((key,j)=>card.style.setProperty(key,palette[j]))
  const pick=make(card,'button','pick'),img=make(make(pick,'span','pic'),'img','')
  img.alt='';img.draggable=false
  fit(img,cat?entry:entry.items.find(p=>p.id===entry.cover)||entry.items[0])
  make(pick,'span','name').textContent=entry.name
  pick.onclick=()=>{if(cat){pageX=rail.scrollLeft;openPage(entry);return}else{homeX=rail.scrollLeft;cat=entry}render()}
  const sound=make(card,'button','round voice');sound.innerHTML=voice;sound.setAttribute('aria-label','Hear '+entry.name)
  sound.onclick=()=>Voice.speak(entry.name)
 })
 rail.scrollLeft=cat?pageX:homeX;update()
}
function update(){
 const max=rail.scrollWidth-rail.clientWidth,x=rail.scrollLeft
 $('#book-prev').disabled=x<2;$('#book-next').disabled=x>=max-2
 const count=rail.childElementCount
 $('#book-progress span').textContent=(max>2&&x<max-2?'Swipe left   \u2190   ':'')+count+(cat?' pages':' groups')
 $('#book-thumb').style.width=100*rail.clientWidth/Math.max(1,rail.scrollWidth)+'%'
 $('#book-thumb').style.marginLeft=100*x/Math.max(1,rail.scrollWidth)+'%'
}
for(const id of ['prev','next']){
 const delta=id==='prev'?-1:1
 $('#book-'+id).innerHTML='<svg viewBox="0 0 40 40"><path d="M'+(delta<0?'26 6L12 20L26 34':'14 6L28 20L14 34')+'" stroke="white" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
 $('#book-'+id).onclick=()=>rail.scrollBy({left:delta*rail.clientWidth*.8,behavior:'smooth'})
}

rail.onscroll=update
window.addEventListener('resize',update)
rail.onwheel=e=>{if(rail.scrollWidth>rail.clientWidth&&Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();rail.scrollBy({left:Math.sign(e.deltaY)*rail.clientWidth*.38,behavior:'smooth'})}}
rail.onpointerdown=e=>{block=false;if(e.pointerType==='mouse'&&!e.button)drag={x:e.clientX,left:rail.scrollLeft}}
rail.onpointermove=e=>{
 if(!drag)return
 const d=e.clientX-drag.x
 if(Math.abs(d)>5){block=true;rail.setPointerCapture(e.pointerId);rail.classList.add('grab')}
 if(block)rail.scrollLeft=drag.left-d
}
rail.onpointerup=rail.onpointercancel=()=>{drag=null;rail.classList.remove('grab')}
rail.addEventListener('click',e=>{if(block){e.stopPropagation();block=false}},true)
return {
 show(reset,id){
  if(reset){cat=null;pageX=homeX=0}
  if(id&&!cat?.items.some(o=>o.id===id)){
   cat=cats.find(group=>group.items.some(o=>o.id===id));pageX=0
  }
  host.hidden=false;render()
 },
 hide(){host.hidden=true},
 back(){if(!cat)return false;cat=null;pageX=0;render();return true}
}
}
