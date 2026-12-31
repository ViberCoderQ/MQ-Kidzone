// Saved artwork remains in the app's Gallery database. Only IDs and display
// geometry are kept with the child's local settings and included in backups.
function createFridge(studio,gallery,host,exit){
 const $=id=>document.getElementById(id), header=studio.querySelector('header')
 const title=$('gallery-title'),filters=$('gallery-filter')
 const make=(tag,cls,parent)=>{const node=document.createElement(tag);node.className=cls;parent.append(node);return node}
 function btn(parent,cls,text,label,click){
  const b=make('button',cls,parent);b.type='button';b.textContent=text;b.setAttribute('aria-label',label);b.title=label;b.onclick=click;return b
 }
 const toggle=btn(header,'ice-btn','🧲 Our Fridge','Our Fridge',()=>switchView(true))
 toggle.id='fridge-switch';toggle.hidden=true
 const familyBtn=btn(header,'ice-btn','\u2699 Limits','Fridge settings',manage)
 familyBtn.hidden=true
 const rail=make('section','ice-scroll',studio),surface=make('div','ice-panel',rail)
 const surfaceTemplate=()=>'<div class="ice-doors"></div><div class="ice-bar"></div><div class="ice-bottom"></div>'
 surface.innerHTML=surfaceTemplate()
 const tray=make('aside','ice-tray',studio)
 const tab=btn(tray,'ice-tab','','Artwork drawer',()=>drawer(!expanded))
 const strip=make('div','ice-strip',tray),magnets=make('div','ice-magnets',tray)
 const colors=['#f51b36','#087aff','#0eba49','#ffb512','#b227ef','#ff6c07','#ff388a','#04bdde']
 const names=['Red','Blue','Green','Star','Purple','Orange','Heart','Turquoise']
 const more=btn(tray,'ice-more','\u203a','More artwork',()=>{
  const end=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-2
  strip.scrollBy({left:end?-strip.scrollWidth:strip.clientWidth*.85,behavior:'smooth'})
 })
 strip.onwheel=e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){strip.scrollLeft+=e.deltaY;e.preventDefault()}}
 function updateStrip(){
  const end=strip.scrollWidth-strip.clientWidth
  const icon=strip.scrollLeft>=end-2?'\u2039':'\u203a'
  if(more.disabled!==(end<=2))more.disabled=end<=2
  if(more.textContent!==icon)more.textContent=icon
 }
 strip.onscroll=updateStrip
 new ResizeObserver(updateStrip).observe(strip)
 const controls=make('div','ice-adjust',tray)
 for(const [text,label,ds,da] of [['\u2212','Smaller',-.12,0],['+','Larger',.12,0],['\u21b6','Turn left',0,-10],['\u21b7','Turn right',0,10]]){
  btn(controls,'',text,label,()=>{
   const p=pinFor(selected)
   if(!p)return
   const next={...p,size:clamp(p.size+ds,.52,1.95),angle:p.angle+da}
   put(bound(next))
  })
 }
 function pageArrow(dir,label){
  const button=btn(studio,'ice-page '+(dir<0?'prev':'next'),'',label,()=>page(dir))
  button.setAttribute('aria-controls','gallery-grid')
  button.innerHTML='<svg aria-hidden="true" viewBox="0 0 40 40"><path d="M14 8L26 20L14 32" fill="none" stroke="white" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  return button
 }
 const prev=pageArrow(-1,'Previous drawings')
 const next=pageArrow(1,'More drawings')
 const scroll=btn(studio,'ice-down','⌄','Scroll down the fridge',()=>rail.scrollBy({top:(atEnd()?-1:1)*rail.clientHeight*.72,behavior:'smooth'}))
 const viewer=make('section','ice-view',studio),viewerNav=make('nav','ice-view-nav',viewer),mount=make('div','ice-mount',viewer),actions=make('div','ice-actions',viewer)
 const toast=make('div','ice-toast',studio);toast.setAttribute('role','status')
 const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
 let current,onDoor=false,expanded=false,selected=null,opened=null,gesture=null,moveFrame=0,timer
 const cards=new Map()
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
 const pinFor=id=>current.pins.find(p=>p.id===id)
 const atEnd=()=>rail.scrollTop+rail.clientHeight>=rail.scrollHeight-3
 function hint(msg){toast.textContent=msg;toast.hidden=false;clearTimeout(timer);timer=setTimeout(()=>toast.hidden=true,2300)}
 function owns(state=current){
  return !!state&&state===current&&getActiveProfile()?.id===state.profileId
 }
 function persist(){
  current.revision++
  if(!owns()||current.parent)return
  try{
   localStorage.setItem(current.key,JSON.stringify(current.pins.filter(p=>!cards.get(p.id)?.remote)))
   const session=current
   host.api.sync(current.profileId).then(ok=>{
    if(session!==current)return
    if(!ok)hint('Saved here. Family sync pending.')
    else{
     const saved=host.api.list(current.profileId)
     for(const p of session.pins)if(p.replace&&!saved.find(q=>q.id===p.id)?.replace)delete p.replace
    }
   })
  }catch{hint('Storage full. Fridge changes may not be saved.')}
 }
 function drawer(open){
  expanded=open;tray.classList.toggle('expanded',open)
  tab.textContent=open?'⌄':'⌃  🧲';tab.setAttribute('aria-expanded',String(open))
  scroll.style.bottom=open?'26%':'8%'
 }
 function page(dir){gallery.scrollBy({left:dir*gallery.clientWidth*.98,behavior:reduced()?'instant':'smooth'})}
 const dots=make('div','line-dots',studio)
 // Measured heights along each rope in the 1448 x 1086 background.
 const lines=[
  [219,245,260,268,273,275,273,268,260,246,225],
  [484,509,521,528,531,532,531,528,521,509,486],
  [742,768,780,784,786,787,786,783,777,763,738]
 ]
 let positions=[],lineWidth=0,lineHeight=0,step=0,lastOffset=NaN,lastDot=-1
 // Geometry is constant between resizes and changes to the filtered collection.
 function prepareLines(){
  const left=(lineWidth-gallery.offsetWidth)/2
  positions=Array.from(gallery.querySelectorAll('figure:not([hidden])'),(fig,i)=>({
   fig,x:left+fig.offsetLeft+fig.offsetWidth/2,row:i%3
  }))
  step=positions.length>3?positions[3].x-positions[0].x:0
 }
 function measureLines(){
  if(!current||onDoor||gallery.hidden)return
  lineWidth=studio.clientWidth
  lineHeight=innerHeight
  lastOffset=NaN;lastDot=-1
  prepareLines()
  const pages=Math.ceil(gallery.scrollWidth/Math.max(1,gallery.clientWidth)-.06)
  dots.replaceChildren()
  if(pages>1&&gallery.clientWidth)for(let i=0;i<pages;i++){
   btn(dots,'','', 'Page '+(i+1),()=>gallery.scrollTo({left:i*gallery.clientWidth,behavior:reduced()?'instant':'smooth'}))
  }
 }
 function hang(offset,end){
  if(!lineWidth||lastOffset===offset)return
  lastOffset=offset
  const width=lineWidth
  // Skip offscreen columns, including for very long galleries.
  const start=step>0?Math.max(0,Math.floor((offset-positions[0].x-width*.2)/step)*3):0
  for(let j=start;j<positions.length;j++){
   const {fig,x,row}=positions[j]
   if(x-offset>width*1.2)break
   const t=(x-offset)*10/width
   if(t< -2||t>12)continue
   const u=clamp(t,0,10),i=Math.min(9,Math.floor(u)),line=lines[row]
   // Interpolate the rope and its tangent together so the sheet turns
   // smoothly as its clip moves between measured points.
   const f=u-i,delta=line[i+1]-line[i]
   const m0=i?(line[i+1]-line[i-1])/2:delta
   const m1=i<9?(line[i+2]-line[i])/2:delta
   const a=m0+m1-2*delta,b=3*delta-2*m0-m1
   const y=line[i]+f*(m0+f*(b+f*a))
   const slope=m0+f*(2*b+3*f*a)
   const degrees=Math.atan2(slope*lineHeight/1086,width/10)*180/Math.PI
   const rise=(y/1086-.258-row*.236+.0048)*lineHeight
   fig.style.transform='translate3d(0,'+rise.toFixed(2)+'px,0) rotate('+degrees.toFixed(3)+'deg)'
  }
  const active=Math.round(offset/Math.max(1,end)*(dots.childElementCount-1))
  if(active!==lastDot){
   dots.children[lastDot]?.setAttribute('aria-pressed','false')
   dots.children[active]?.setAttribute('aria-pressed','true')
   lastDot=active
  }
 }
 function arrows(){
  const hidden=!current||onDoor
  // Complete layout reads before writing transforms. Avoid touching the
  // fridge, controls or page indicators on every pixel of horizontal travel.
  const offset=hidden?0:gallery.scrollLeft
  const end=hidden?0:gallery.scrollWidth-gallery.clientWidth
  const hideLeft=hidden||offset<3,hideRight=hidden||offset>=end-3
  if(dots.hidden!==hidden)dots.hidden=hidden
  if(prev.hidden!==hideLeft)prev.hidden=hideLeft
  if(next.hidden!==hideRight)next.hidden=hideRight
  if(!hidden)hang(offset,end)
  else if(current)updateRail()
 }
 function updateRail(){
  const icon=atEnd()?'\u2303':'\u2304'
  if(scroll.textContent!==icon)scroll.textContent=icon
 }
 gallery.onscroll=arrows
 rail.onscroll=updateRail
 gallery.onwheel=e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){gallery.scrollLeft+=e.deltaY;e.preventDefault()}}
 const alignPages=new ResizeObserver(()=>{
  measureLines()
  studio.style.setProperty('--page-middle','56.5vh')
  arrows()
 })
 alignPages.observe(gallery)
 alignPages.observe(filters)
 function filter(kind){
  if(!current)return
  current.kind=kind
  for(const b of filters.children)b.setAttribute('aria-pressed',String(b.dataset.kind===kind))
  let visible=0
  for(const f of cards.values()){
   if(f.remote)continue
   f.hidden=kind!=='all'&&kind!==f.dataset.kind
   if(!f.hidden)visible++
  }
  $('gallery-empty-hint').classList.toggle('hidden',visible>0)
  gallery.scrollLeft=0;measureLines();arrows()
 }
 // Only fridge magnets use independent starting angles.
 function tilt(id){
  let h=2166136261
  for(const ch of id)h=Math.imul(h^ch.charCodeAt(0),16777619)
  for(let i=0;i<2;i++)h=Math.imul(h^(h>>>16),0x45d9f3b)
  const n=h>>>0
  return (n%2?1:-1)*(1.65+(n%211)/100)
 }
 function register(piece){
  const id=piece.id,fig=make('figure','',gallery)
  fig.dataset.kind=piece.mode==='fill'||piece.templateId?'book':'draw'
  fig.dataset.paper=id
  fig.page=piece
  cards.set(id,fig)
  const sheet=make('div','line-sheet',fig)
  const peg=make('span','line-peg',fig);peg.setAttribute('aria-hidden','true')
  fig.tabIndex=0;fig.setAttribute('role','button')
  fig.setAttribute('aria-label',fig.dataset.kind==='book'?'Saved coloring page':'Saved drawing')
  fig.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();view(id)}}
  fig.onclick=e=>{if(e.detail===0&&!opened)view(id)}
  // Keep the full PNG for the viewer. The scrolling and moving sheets
  // share a small, flattened version including any book outlines.
  const cv=fig.thumb=make('canvas','line-preview',sheet)
  cv.width=480;cv.height=336
  const image=new Image()
  image.onload=()=>{
   if(cards.get(id)!==fig)return
   const c=cv.getContext('2d')
   const scale=Math.min(464/image.naturalWidth,320/image.naturalHeight)
   const w=image.naturalWidth*scale,h=image.naturalHeight*scale
   c.fillStyle='white';c.fillRect(0,0,480,336)
   c.drawImage(image,(480-w)/2,(336-h)/2,w,h)
   for(const b of studio.querySelectorAll('.ice-paper'))if(b.dataset.paper===id)paint(b,cv)
  }
  image.onerror=()=>{if(cards.get(id)===fig)hint('Could not load a picture.')}
  image.src=piece.dataUrl
 }
 function open(profileId,pieces,kind){
  close()
  studio.classList.add('collection')
  current={profileId,revision:0,filter:null,key:'family-app.fridge.'+profileId,pins:[],kind}
  for(const piece of pieces)if(piece.profileId===profileId)register(piece)
  try{
   const pins=JSON.parse(localStorage.getItem(current.key)||'[]')
   const seen=new Set()
   if(Array.isArray(pins))for(const p of pins){
    if(!p||!cards.has(p.id)||seen.has(p.id)||![p.x,p.y,p.size,p.angle,p.mag].every(Number.isFinite))continue
    seen.add(p.id)
    current.pins.push({id:p.id,page:p.page||0,replace:p.replace,x:clamp(p.x,0,1),y:clamp(p.y,0,7),angle:p.angle,
     size:clamp(p.size,.52,1.95),mag:clamp(Math.round(p.mag),0,7)})
   }
  }catch{hint('Could not restore the fridge layout.')}
  switchView(false);filter(kind)
  refreshFamily()
 }
 const artistBar=make('nav','artist-bar',studio)
 studio.insertBefore(artistBar,rail)
 artistBar.hidden=true
 const colorsByName={blue:'#2271ed',orange:'#ff9225',green:'#27b85b',red:'#ed4141',purple:'#9547df',pink:'#f15a9a',gold:'#e6ae12',silver:'#8492a8'}
 const artistFor=id=>cards.get(id)?.page.profileId
 const canMove=id=>current.parent||artistFor(id)===current.profileId
 const artists=()=>host.kids()
 const artist=id=>artists().find(k=>k.id===id)||{id,name:'Artist'}
 const myPins=id=>current.pins.filter(p=>artistFor(p.id)===id)
 const allowance=id=>host.api.limit(id)
 function badge(parent,kid){
  const el=make('span','artist-badge',parent)
  el.style.setProperty('--rim',colorsByName[kid.dashboardColor]||kid.avatarColor||'#3079ee')
  el.textContent=kid.name.slice(0,1).toUpperCase()
  if(kid.photoUrl){
   const img=make('img','',el);img.alt='';img.onerror=()=>img.remove();img.src=kid.photoUrl
  }
 }
 function artistFilters(){
  artistBar.replaceChildren()
  function filterButton(id,label,kid){
   const b=btn(artistBar,'', '',label,()=>{
    current.filter=id;rail.scrollTop=0;selected=null;render()
   })
   if(kid)badge(b,kid)
   make('span','',b).textContent=label
   b.setAttribute('aria-pressed',String(current.filter===id))
  }
  filterButton(null,'All Kids')
  for(const kid of artists()){
   const max=allowance(kid.id)
   filterButton(kid.id,kid.name+' '+myPins(kid.id).length+(Number.isFinite(max)?'/'+max:''),kid)
  }
 }
 function manage(){
  if(!current.parent)return
  modalPanel('Fridge settings')
  const session=current,settings=host.api.settings()
  const label=make('label','',mount);label.textContent='Spots per child '
  const mode=make('select','',label)
  for(const [value,text] of [['auto','Automatic (24 shared spots)'],['custom','Custom'],['unlimited','Unlimited']]){
   const opt=make('option','',mode);opt.value=value;opt.textContent=text
  }
  mode.value=settings.mode
  const fields=[]
  for(const kid of artists()){
   const row=make('label','limit-row',mount);badge(row,kid)
   make('span','',row).textContent=kid.name
   const amount=make('input','',row)
   amount.type='number';amount.min=1;amount.max=999;amount.step=1;amount.required=true
   amount.value=settings.limits?.[kid.id]||host.api.limit(kid.id,{mode:'auto'})
   fields.push({id:kid.id,amount,description:make('span','',row)})
  }
  mode.onchange=()=>{
   for(const {id,amount,description} of fields){
    amount.hidden=mode.value!=='custom'
    description.textContent=amount.hidden?(mode.value==='auto'?host.api.limit(id,{mode:'auto'}):'Unlimited'):''
   }
  }
  mode.onchange()
  const msg=make('p','',mount)
  msg.textContent='Lowering a limit keeps existing favorites. Take pictures down by tapping them.'
  const save=btn(actions,'ice-btn','Save','Save fridge settings',async()=>{
   if(mode.value==='custom'&&fields.some(f=>!f.amount.reportValidity()))return
   const prefs={mode:mode.value,limits:{}}
   for(const {id,amount} of fields)if(amount.checkValidity())prefs.limits[id]=Number(amount.value)
   save.disabled=true
   try{
    await host.api.preferences(prefs)
    if(current===session&&save.isConnected){dismiss();render();hint('Saved')}
   }catch{msg.textContent='Could not save. Check the connection and Family Fridge SQL.';save.disabled=false}
  })
 }
 function modalPanel(heading){
  dismiss();opened={panel:true};viewer.hidden=false
  header.inert=artistBar.inert=filters.inert=gallery.inert=rail.inert=tray.inert=true
  mount.classList.add('fridge-dialog')
  btn(viewerNav,'ice-btn','Cancel','Cancel',dismiss)
  make('h2','',mount).textContent=heading
 }
 function replacePicker(p){
  const own=myPins(current.profileId)
  modalPanel('Your fridge is full!')
  const message=make('p','',mount)
  message.textContent=own.length+' of '+allowance(current.profileId)+' spots used. Pick a picture to take down. It stays in your Gallery.'
  const choices=make('div','swap-grid',mount)
  const swap=btn(actions,'ice-btn','Replace','Confirm replacement',()=>{})
  swap.disabled=true
  for(const old of own){
   const fig=cards.get(old.id)
   const b=btn(choices,'','',fig.getAttribute('aria-label'),()=>{
    for(const el of choices.children)el.setAttribute('aria-pressed',String(el===b))
    swap.disabled=false
    swap.onclick=()=>{
     if(!owns()||!pinFor(old.id))return
     const original=fig.page.sourceId||old.id
     const synced=new Map(getData('family-app.fridge-shared.'+current.profileId,[]))
     const replace=synced.has(original)||fig.remote?original:old.replace||null
     current.pins=current.pins.filter(q=>q.id!==old.id)
     dismiss()
     put({...old,id:p.id,replace},true)
     hint('Favorite replaced')
    }
   })
   const img=make('img','',b);img.alt='';img.src=fig.page.dataUrl
  }
 }
 function remoteView(id){
  const fig=cards.get(id),kid=artist(artistFor(id))
  dismiss();opened={id};viewer.hidden=false
  header.inert=artistBar.inert=filters.inert=gallery.inert=rail.inert=tray.inert=true
  btn(viewerNav,'ice-btn','\u2190 Our Fridge','Back to Our Fridge',dismiss)
  make('strong','',viewerNav).textContent=kid.name
  const img=make('img','',mount);img.alt=kid.name;img.src=fig.page.dataUrl
  if(canMove(id))btn(actions,'ice-btn','Take down','Take down',()=>{
   if(confirm('Take this picture down? The original stays in the Gallery.')){dismiss();unpin(id)}
  })
 }
 function remoteChange(id,p){
  const fig=cards.get(id),session=current
  if(!fig?.remote||!canMove(id))return
  host.api.change(fig.page.profileId,fig.page.sourceId,p).catch(()=>{
   if(current===session){hint('Could not save. Refreshing the fridge.');refreshFamily()}
  })
 }
 function refreshFamily(){
  const session=current,revision=session.revision
  const request=session.request=(session.request||0)+1
  function display(items,note){
   if(current!==session||session.request!==request)return
   if(gesture||opened){
    clearTimeout(session.wait)
    session.wait=setTimeout(()=>display(items,note),220)
    return
   }
   if(revision!==session.revision){
    if(onDoor)refreshFamily()
    return
   }
   const mine=session.parent?[]:host.api.list(session.profileId)
   const pins=mine.filter(p=>cards.has(p.id)).map(p=>({...p}))
   for(const [id,fig] of cards)if(fig.remote)cards.delete(id)
   for(const item of items){
    if(!session.parent&&item.kid===session.profileId&&cards.has(item.id)){
     if(!pins.some(p=>p.id===item.id))pins.push({...item.placement,id:item.id,mag:item.mag})
     continue
    }
    const id='shared/'+item.kid+'/'+item.id
    const fig=document.createElement('figure')
    fig.remote=true
    fig.page={profileId:item.kid,sourceId:item.id,dataUrl:item.src}
    fig.setAttribute('aria-label',item.name+"'s drawing")
    fig.thumb=make('canvas','',fig);fig.thumb.width=480;fig.thumb.height=336
    cards.set(id,fig)
    const image=new Image()
    image.onload=()=>{
     if(cards.get(id)!==fig)return
     const c=fig.thumb.getContext('2d'),k=Math.min(464/image.naturalWidth,300/image.naturalHeight)
     const w=k*image.naturalWidth,h=k*image.naturalHeight
     c.fillStyle='white';c.fillRect(0,0,480,336);c.drawImage(image,(480-w)/2,(316-h)/2,w,h)
     for(const b of rail.querySelectorAll('[data-paper]'))if(b.dataset.paper===id)paint(b,fig.thumb)
    }
    image.src=item.src
    pins.push({...item.placement,id,mag:item.mag})
   }
   const order=new Map(items.map((item,index)=>[item.kid+'/'+item.id,index]))
   const rank=p=>order.get(artistFor(p.id)+'/'+(cards.get(p.id)?.page.sourceId||p.id))??items.length
   pins.sort((a,b)=>rank(a)-rank(b))
   session.pins=[]
   // Give older or colliding favorites an open spot on the next available row.
   for(let p of pins){
    if(![p.x,p.y,p.angle,p.size].every(Number.isFinite)||p.size<=0||p.size>2||
       p.x<0||p.x>1||p.y<0||p.y>7||(p.page||0)>Math.ceil(pins.length/28)-1||session.pins.some(q=>
       (q.page||0)===(p.page||0)&&Math.abs(q.x-p.x)<.07&&Math.abs(q.y-p.y)<.35)){
     p={...p,...available(p.id),mag:p.mag}
    }
    session.pins.push(p)
   }
   session.note=note
   if(onDoor&&note)hint(note)
   render()
  }
  host.api.read((items,note)=>{
   clearTimeout(session.wait)
   display(items,note)
  }).catch(()=>{if(current===session)hint('Family favorites unavailable')})
 }
 function familyView(){
  close()
  current={parent:true,pins:[],filter:null,revision:0}
  studio.classList.add('collection')
  switchView(true);refreshFamily()
 }
 function close(){
  clearTimeout(current?.wait)
  artistBar.hidden=familyBtn.hidden=true;artistBar.replaceChildren()
  rail.querySelectorAll('.extra-panel').forEach(el=>el.remove())
  cancel();dismiss()
  onDoor=false;selected=null;filters.hidden=gallery.hidden=false
  title.textContent='Gallery';title.setAttribute('aria-label','Gallery')
  studio.setAttribute('aria-label','Gallery')
  $('gallery-back-btn').setAttribute('aria-label','Back to Coloring')
  current=null;positions=[];dots.hidden=true;cards.clear();studio.classList.remove('collection','on-fridge')
  delete studio.dataset.collection
  for(const el of [toggle,rail,scroll,tray,viewer,prev,next,toast])el.hidden=true
  surface.querySelectorAll('.ice-paper').forEach(el=>el.remove());strip.replaceChildren()
  gallery.replaceChildren()
 }
 function switchView(door){
  familyBtn.hidden=!door||!current.parent
  artistBar.hidden=!door
  current.filter=null
  dismiss();onDoor=door;selected=null
  studio.classList.toggle('on-fridge',door);studio.dataset.collection=door?'fridge':'gallery'
  studio.setAttribute('aria-label',door?'Our Fridge':'Gallery')
  title.textContent=door?'Our Fridge':'Gallery';title.setAttribute('aria-label',title.textContent)
  $('gallery-back-btn').setAttribute('aria-label',current.parent?'Back to Grown-ups':door?'Back to Gallery':'Back to Coloring')
  toggle.hidden=door
  filters.hidden=gallery.hidden=door;rail.hidden=tray.hidden=scroll.hidden=!door
  if(door&&current.note)hint(current.note)
  if(door){rail.scrollTop=0;drawer(!current.parent&&!current.pins.length);tray.hidden=current.parent}
  render();measureLines();arrows()
  if(!door&&current?.syncWaiting)refreshPictures(current.profileId)
 }
 function dismiss(){
  if(opened){
   opened.stop?.()
   opened=null
   mount.replaceChildren();actions.replaceChildren();viewerNav.replaceChildren()
  }
  viewer.hidden=true
  mount.classList.remove('fridge-dialog')
  artistBar.inert=false
  header.inert=filters.inert=gallery.inert=rail.inert=tray.inert=false
  if(current?.syncWaiting&&!onDoor)refreshPictures(current.profileId)
 }
 async function refreshPictures(id){
  const state=current
  if(!owns(state)||state.profileId!==id||state.parent)return
  state.syncWaiting=true
  if(opened||onDoor||gesture||state.refreshing)return
  state.refreshing=true
  try{
   state.syncWaiting=false
   const pieces=await loadGallery(id)
   if(!owns(state))return
   if(opened||onDoor||gesture){state.syncWaiting=true;return}
   const offset=gallery.scrollLeft
   const ids=new Set(pieces.map(p=>p.id))
   for(const [key,card] of cards){
    if(!card.remote&&!ids.has(key)){card.remove();cards.delete(key)}
   }
   for(const piece of pieces){
    const old=cards.get(piece.id)
    if(old&&old.page._edit===piece._edit)continue
    old?.remove()
    register(piece)
   }
   for(const piece of pieces)gallery.append(cards.get(piece.id))
   filter(state.kind);gallery.scrollLeft=offset
   refreshFamily()
  }catch(error){if(owns(state))hint('Reopen the Gallery to refresh pictures.')}
  finally{state.refreshing=false}
 }
 function view(id){
  const fig=cards.get(id),pin=pinFor(id)
  if(fig?.remote)return remoteView(id)
  if(!fig||!owns())return
  dismiss()
  const session=current,piece=fig.page
  const img=make('img','',mount)
  img.alt=fig.getAttribute('aria-label');img.src=piece.dataUrl
  const modal=opened={id}
  const active=()=>owns(session)&&opened===modal
  viewer.hidden=false
  header.inert=artistBar.inert=filters.inert=gallery.inert=rail.inert=tray.inert=true
  const action=(text,label,fn)=>btn(actions,'ice-btn',text,label,fn)
  const edit=copy=>{if(active()){dismiss();host.edit(piece,copy)}}
  btn(viewerNav,'ice-btn','\u2190 Gallery','Back to Gallery',()=>{
   if(onDoor)switchView(false)
   else dismiss()
  })
  btn(viewerNav,'ice-btn edit','\u270f\ufe0f Edit','Edit drawing',()=>edit(false))
  if(onDoor)action('\u2190 Our Fridge','Back to Our Fridge',dismiss)
  action(pin?'\ud83e\uddf2 Take down':'\ud83e\uddf2 Fridge','Toggle fridge',()=>{
   if(!active())return
   dismiss()
   if(pin)unpin(id)
   else{switchView(true);placeNext(id)}
  })
  if(piece.drawing||(Array.isArray(piece.replay)&&piece.replay.length)){
   const label='\u25b6 Replay'
   const play=action(label,'Replay drawing',()=>{
    if(!active())return
    if(modal.stop){modal.stop();return}
    let cancelReplay,timer,index=0
    play.textContent='Stop'
    const stop=modal.stop=()=>{
     clearTimeout(timer);cancelReplay?.()
     img.src=piece.dataUrl;play.textContent=label;modal.stop=null
    }
    if(piece.drawing)cancelReplay=FreeDraw.replay(mount,piece.drawing,stop)
    else{
     const next=()=>{
      if(index===piece.replay.length)return stop()
      img.src=piece.replay[index++];timer=setTimeout(next,300)
     }
     next()
    }
   })
  }
  action('\ud83d\udcc4 Copy','Open a copy',()=>edit(true))
  if(onDoor)return // Originals can only be deleted from the child's personal Gallery.
  const del=action('\ud83d\uddd1 Delete','Delete drawing',async()=>{
   if(!active()||!confirm('Delete this drawing from the Gallery and fridge on all devices?'))return
   del.disabled=true
   try{
    await deleteArtworkFromGallery(session.profileId,id)
    if(!owns(session))return
    if(opened?.id===id)dismiss()
    unpin(id);cards.delete(id);fig.remove();filter(session.kind)
   }catch(err){
    if(active()){del.disabled=false;hint('Could not delete the picture. Please try again.')}
   }
  })
 }
 function slot(id,i){
  const col=i%4,row=Math.floor(i/4)
  return {id,x:row<5?[.145,.354,.646,.855][col]:.155+col*.23,y:row+.5,
   size:1,angle:tilt(id),mag:i%8}
 }
 function available(id){
  for(let i=0;;i++){
   const p={...slot(id,i%28),page:Math.floor(i/28)}
   if(!current.pins.some(q=>(q.page||0)===p.page&&Math.abs(p.x-q.x)<.14&&Math.abs(p.y-q.y)<.7))return p
  }
 }
 function placeNext(id){
  const p=available(id)
  if(!put(p))return
  const y=center(p.y)+surface.offsetHeight*p.page
  if(y<rail.scrollTop+rowH()/2||y>rail.scrollTop+rail.clientHeight-rowH()/2)rail.scrollTop=y-rail.clientHeight*.45
 }
 function paint(b,src){
  const cv=b.querySelector('canvas')||make('canvas','',b);cv.width=src.width;cv.height=src.height
  cv.getContext('2d').drawImage(src,0,0)
 }
 function paper(parent,id){
  const b=btn(parent,'ice-paper','','Artwork',null);b.dataset.paper=id
  b.setAttribute('aria-label',cards.get(id).getAttribute('aria-label'))
  paint(b,cards.get(id).thumb)
  b.onclick=e=>{if(e.detail===0||b.classList.contains('view-only'))tap(id,b)}
  return b
 }
 function rowH(){return surface.querySelector('.ice-doors').offsetHeight/5}
 function gapH(){return surface.querySelector('.ice-bar').offsetHeight}
 function center(y){return rowH()*y+(y>=5?gapH():0)}
 function position(b,p){
  b.style.left=p.x*100+'%';b.style.top=(p.y>=5?'calc(var(--seam) + '+(p.y*20)+' * var(--unit))':'calc('+(p.y*20)+' * var(--unit))')
  b.style.setProperty('--size',p.size);b.style.setProperty('--turn',p.angle+'deg')
 }
 function magnet(b,i){
  b.style.setProperty('--mag',colors[i]);b.textContent=i===3?'⭐':i===6?'💗':''
  b.classList.toggle('special',i===3||i===6)
 }
 function render(){
  // The hidden fridge needs no canvases while browsing the clothesline.
  if(!onDoor){
   for(const [id,fig] of cards)fig.classList.toggle('pinned',!!pinFor(id))
   return
  }
  artistFilters()
  const left=strip.scrollLeft,top=rail.scrollTop
  rail.querySelectorAll('.extra-panel').forEach(el=>el.remove())
  const panels=[surface]
  strip.replaceChildren();surface.querySelectorAll('.ice-paper').forEach(el=>el.remove())
  for(const [id,fig] of cards){
   const pinned=!!pinFor(id)
   fig.classList.toggle('pinned',pinned)
   if(!pinned&&!fig.remote)paper(strip,id)
  }
  controls.hidden=!pinFor(selected)
  strip.scrollLeft=left
  if(!strip.children.length)strip.textContent=cards.size?'All pictures displayed!':'Save a drawing to put it here!'
  updateStrip()
  let visible=0
  for(const pin of current.pins){
   const kid=artist(artistFor(pin.id))
   if(!cards.has(pin.id)||current.filter&&kid.id!==current.filter)continue
   const p=current.filter?{...slot(pin.id,visible%28),page:Math.floor(visible/28),mag:pin.mag}:pin
   visible++
   const page=Number.isInteger(p.page)&&p.page>0?Math.min(p.page,current.pins.length):0
   while(panels.length<=page){
    const panel=make('div','ice-panel extra-panel',rail)
    panel.innerHTML=surfaceTemplate();panels.push(panel)
   }
   const b=paper(panels[page],p.id);position(b,p)
   const marker=make('span','photo-magnet',b)
   marker.style.background=colors[p.mag];badge(marker,kid)
   make('span','signature',b).textContent=kid.name
   b.setAttribute('aria-label',kid.name+"'s drawing")
   if(!canMove(p.id)||current.filter)b.classList.add('view-only')
   if(p.id===selected)b.classList.add('selected')
  }
  rail.scrollTop=top
  surface.querySelector('.family-note')?.remove()
  if(!visible)make('div','family-note',surface).textContent='No favorites here yet'
  for(const [i,b] of [...magnets.children].entries())b.setAttribute('aria-pressed',String(pinFor(selected)?.mag===i))
 }
 function unpin(id){
  if(!canMove(id))return
  remoteChange(id,null)
  current.pins=current.pins.filter(p=>p.id!==id);selected=null;persist();render()
 }
 function put(p,replacing=false){
  if(!canMove(p.id))return false
  if(!replacing&&!pinFor(p.id)&&myPins(current.profileId).length>=allowance(current.profileId)){
   render();replacePicker(p);return false
  }
  current.filter=null
  remoteChange(p.id,p)
  current.pins=current.pins.filter(q=>q.id!==p.id);current.pins.push(p);selected=p.id
  persist();render()
  const b=rail.querySelector(".ice-paper.selected")
  if(b&&!reduced()){b.classList.add('land');setTimeout(()=>b.classList.remove('land'),550)}
  clickSound()
  return true
 }
 function clickSound(){
  if(!window.AudioContext||reduced())return
  try{
   const a=clickSound.ctx??=new AudioContext()
   if(a.state==='suspended')a.resume()
   const o=a.createOscillator(),g=a.createGain()
   o.frequency.setValueAtTime(900,a.currentTime);o.frequency.exponentialRampToValueAtTime(166,a.currentTime+.044)
   g.gain.setValueAtTime(.065,a.currentTime);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.055)
   o.connect(g).connect(a.destination);o.start();o.stop(a.currentTime+.06)
  }catch{}
 }
 function tap(id,node){
  if(node.parentElement===strip)return placeNext(id)
  if(!canMove(id)||current.filter)return view(id)
  if(onDoor&&expanded&&selected!==id&&!cards.get(id)?.remote){
   const pin=pinFor(id);current.pins=current.pins.filter(p=>p!==pin);current.pins.push(pin)
   selected=id;persist();render();return
  }
  view(id)
 }
 for(const [i,name] of names.entries()){
  const b=btn(magnets,'ice-pin','',name+' magnet',()=>{
   const p=pinFor(selected)
   if(p)put({...p,mag:i});else hint('Tap a drawing to choose its magnet')
  })
  magnet(b,i)
 }


 // Track a suspended sheet as a chain of damped bends. The gripped part
 // moves first. Lower strips follow the motion, then relax after a turn.
 const float=make('canvas','ice-float',studio)
 float.width=600;float.height=440;float.hidden=true
 const pointers=new Map()
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
 const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI
 function drawSheet(g,now){
  const c=float.getContext('2d'),src=cards.get(g.id).thumb
  const dt=clamp((now-g.time)/16.67,.3,2)
  g.time=now
  const u=reduced()?0:1
  const dx=clamp((g.x-g.prevX)/dt,-55,55),dy=clamp((g.y-g.prevY)/dt,-55,55)
  g.prevX=g.x;g.prevY=g.y
  const pickup=Math.min(1,(now-g.start)/160)
  const aim=clamp(-dx*.32,-15,15)*u
  g.spin+=(aim-g.spin)*.18*dt
  const size=sheetWidth()*g.p.size
  float.style.width=size*1.25+'px';float.style.height=size*440/480+'px'
  float.style.transform='translate3d('+g.x+'px,'+g.y+'px,0) translate(-50%,-50%) rotate('+(g.p.angle+g.spin)+'deg) scale('+(1+pickup*.045*u)+')'
  c.clearRect(0,0,600,440)
  const count=g.bends.length
  let y=46,prior=60
  for(let i=0;i<count;i++){
   const bend=g.bends[i],f=(i+1)/count
   const target=(i?g.bends[i-1].x:0)-dx*f*.28*u
   bend.v=(bend.v+(target-bend.x)*.26*dt)*Math.pow(.64,dt)
   bend.x=clamp(bend.x+bend.v*dt,-48,48)
   const curl=(Math.sin(now*.006-f*4)*3+dy*.3+14*pickup)*f*f*u
   const x=60+bend.x+curl*.45
   const h=336/count*(1-.009*curl)
   c.setTransform(1,0,(x-prior)/h,1,prior,y)
   c.drawImage(src,0,i*336/count,480,336/count,0,0,480,h+.8)
   c.fillStyle='rgba(77,51,25,'+Math.min(.20,Math.abs(x-prior)*.011+Math.abs(curl)*.003)+')'
   c.fillRect(0,0,480,h+.9)
   y+=h;prior=x
  }
  c.setTransform(1,0,0,1,0,0)
 }
 function sheetWidth(){return Math.min(innerWidth*.19,Math.max(innerWidth*.18468,rowH()*1.14))}
 function frame(now){
  const g=gesture
  if(!g?.lifted)return
  if(onDoor){
   const box=rail.getBoundingClientRect(),low=expanded?tray.getBoundingClientRect().top:box.bottom
   const delta=g.y<box.top+48?-clamp((box.top+48-g.y)*.19,0,14):g.y>low-48&&g.y<low?clamp((g.y-low+48)*.19,0,14):0
   if(delta)rail.scrollTop+=delta
  }
  drawSheet(g,now)
  moveFrame=requestAnimationFrame(frame)
 }
 function lift(){
  const g=gesture
  if(!g||g.lifted||g.scrolling)return
  g.lifted=true;g.node.classList.add('lifted');float.hidden=false
  g.start=g.time=performance.now();g.prevX=g.x;g.prevY=g.y;g.spin=0
  g.bends=Array.from({length:24},()=>({x:0,v:0}))
  studio.classList.add('holding')
  frame(g.start)
 }
 function cancel(){
  const g=gesture
  if(g){
   if(g.swipeFrame)cancelAnimationFrame(g.swipeFrame)
   clearTimeout(g.timer);g.node.classList.remove('lifted')
   if(g.autoOpened)drawer(false)
  }
  pointers.clear();gesture=null;if(moveFrame)cancelAnimationFrame(moveFrame)
  float.hidden=true;studio.classList.remove('holding');tray.classList.remove('taking')
 }
 function point(e){return {x:e.clientX,y:e.clientY}}
 function down(e){
  if(!current||opened||e.button>0)return
  if(gesture){
   if(pointers.size!==1||!gesture.id||gesture.scrolling||!onDoor)return
   pointers.set(e.pointerId,point(e));studio.setPointerCapture?.(e.pointerId)
   lift();const [a,b]=pointers.values()
   gesture.pinch={d:Math.max(8,dist(a,b)),r:angle(a,b),size:gesture.p.size,turn:gesture.p.angle}
   e.preventDefault();return
  }
  const card=e.target.closest('[data-paper]')
  if(card?.classList.contains('view-only'))return
  const scroller=strip.contains(e.target)?strip:gallery.contains(e.target)?gallery:card&&rail.contains(card)?rail:null
  if(!scroller)return
  const node=card||e.target.closest('figure')||scroller
  const id=card?.dataset.paper,from=scroller===strip?'tray':scroller===rail?'fridge':'gallery'
  const pos=point(e),p=id&&pinFor(id)
  pointers.set(e.pointerId,pos)
  gesture={id,node,from,p:id?(p?{...p}:slot(id,current.pins.length%28)):null,origin:pos,...pos,
   scroller,velocity:0,lastTime:e.timeStamp,lastPos:from==='fridge'?pos.y:pos.x}
  gesture.offset=from==='fridge'?rail.scrollTop:scroller.scrollLeft
  if(id)gesture.timer=setTimeout(lift,320)
  studio.setPointerCapture?.(e.pointerId);e.preventDefault()
 }
 // Touch hardware can send several positions before the next screen refresh.
 // Commit only the latest one, together with the corresponding rope transforms.
 function flushSwipe(g){
  g.swipeFrame=0
  if(gesture!==g)return
  if(g.from==='fridge')rail.scrollTop=g.pendingOffset
  else g.scroller.scrollLeft=g.pendingOffset
  if(g.scroller===gallery)arrows()
 }
 function move(e){
  const g=gesture
  if(!g||!pointers.has(e.pointerId))return
  const pt=point(e);pointers.set(e.pointerId,pt)
  if(g.pinch){
   const [a,b]=pointers.values()
   g.p.size=clamp(g.pinch.size*dist(a,b)/g.pinch.d,.52,1.95)
   g.p.angle=g.pinch.turn+angle(a,b)-g.pinch.r
   g.x=(a.x+b.x)/2;g.y=(a.y+b.y)/2;return
  }
  g.x=pt.x;g.y=pt.y
  const dx=g.x-g.origin.x,dy=g.y-g.origin.y
  if(!g.lifted&&(g.scrolling||dist(g.origin,pt)>8)){
   clearTimeout(g.timer)
   const vertical=g.from==='fridge'
   const along=vertical?Math.abs(dy)>Math.abs(dx):Math.abs(dx)>=Math.abs(dy)*.75
   const target=!g.scrolling&&g.from==='gallery'&&toggle.getBoundingClientRect()
   const overButton=target&&pt.x>=target.left-20&&pt.y<=target.bottom+24
   // Lock the first swipe direction until release. A held sheet always drags.
   if(g.scrolling||!g.id||(!overButton&&along&&(!vertical||e.pointerType!=='mouse'))){
    g.scrolling=true
    const pos=vertical?pt.y:pt.x,dt=Math.max(8,e.timeStamp-g.lastTime)
    g.velocity=.35*g.velocity+.65*(g.lastPos-pos)/dt
    g.lastTime=e.timeStamp;g.lastPos=pos
    g.pendingOffset=g.offset-(vertical?dy:dx)
    if(!g.swipeFrame)g.swipeFrame=requestAnimationFrame(()=>flushSwipe(g))
    return
   }
   lift()
  }
  if(!g.lifted)return
  if(!onDoor){
   const r=toggle.getBoundingClientRect()
   if(g.x>=r.left-20&&g.y<=r.bottom+24){
    switchView(true);drawer(false);g.justEntered=true
    if(pinFor(g.id))Array.from(surface.querySelectorAll('[data-paper]')).find(el=>el.dataset.paper===g.id)?.classList.add('lifted')
   }
  }else{
   g.justEntered=false
   if(!current.parent&&g.from==='fridge'&&!expanded&&g.y>innerHeight-34){drawer(true);g.autoOpened=true}
   tray.classList.toggle('taking',g.from==='fridge'&&expanded&&g.y>tray.getBoundingClientRect().top)
  }
 }
 function drop(g){
  const rect=rail.getBoundingClientRect()
  let y=g.y-rect.top+rail.scrollTop
  const page=surface.offsetHeight?Math.max(0,Math.floor(y/surface.offsetHeight)):0
  y-=page*surface.offsetHeight
  const row=rowH(),gap=gapH(),freezer=y>5*row+gap/2
  y=(y-(freezer?gap:0))/row
  let x=(g.x-rect.left)/rect.width
  const near=slot(g.id,clamp(Math.floor(y),0,6)*4+(x<.25?0:x<.5?1:x<.75?2:3))
  if(Math.abs(x-near.x)<.035)x=near.x
  if(Math.abs(y-near.y)<.16)y=near.y
  return bound({...g.p,x,y,page},freezer)
 }
 function bound(p,freezer=p.y>=5){
  const rect=rail.getBoundingClientRect(),row=rowH()
  let {x,y}=p
  const w=sheetWidth()*p.size,h=w*.7,r=p.angle*Math.PI/180
  const hw=(Math.abs(w*Math.cos(r))+Math.abs(h*Math.sin(r)))/2
  const hh=(Math.abs(h*Math.cos(r))+Math.abs(w*Math.sin(r)))/2
  const margin=Math.min(.236,hw/rect.width+.032)
  if(freezer)x=clamp(x,margin,1-margin)
  else x=x<.5?clamp(x,margin,.476-margin):clamp(x,.524+margin,1-margin)
  const dy=Math.min(.95,hh/row+.055)
  y=freezer?clamp(y,5+dy,7-dy):clamp(y,dy,5-dy)
  return {...p,x,y}
 }
 function finishSwipe(g,e){
  const el=g.scroller,vertical=g.from==='fridge'
  const speed=e.timeStamp-g.lastTime>100?0:clamp(g.velocity,-2.5,2.5)
  const end=vertical?el.scrollHeight-el.clientHeight:el.scrollWidth-el.clientWidth
  if(end<=0)return
  const pos=vertical?el.scrollTop:el.scrollLeft
  let goal=pos+speed*165
  if(el===gallery){
   // Settle on whole columns only after release, including short flicks.
   if(step>0){
    const travel=pos-g.offset
    if(Math.abs(travel)>Math.min(35,step*.22)&&Math.abs(goal-g.offset)<step*.55)
     goal=g.offset+Math.sign(travel)*step
    goal=Math.round(goal/step)*step
   }
  }
  el.scrollTo({[vertical?'top':'left']:clamp(goal,0,end),behavior:reduced()?'instant':'smooth'})
 }
 function up(e){
  const g=gesture
  if(!g||!pointers.has(e.pointerId))return
  pointers.delete(e.pointerId)
  if(pointers.size){
   const pt=pointers.values().next().value
   g.pinch=null;g.x=pt.x;g.y=pt.y;return
  }
  if(g.swipeFrame){cancelAnimationFrame(g.swipeFrame);flushSwipe(g)}
  const remove=tray.classList.contains('taking')
  cancel()
  if(g.scrolling)return finishSwipe(g,e)
  if(!g.id)return
  if(!g.lifted)return tap(g.id,g.node)
  if(!onDoor)return
  if(remove){unpin(g.id);hint('Back in the Gallery');return}
  if(g.justEntered||g.y<rail.getBoundingClientRect().top){
   if(!pinFor(g.id))placeNext(g.id);else render()
  }else if(expanded&&g.y>tray.getBoundingClientRect().top)render()
  else put(drop(g))
 }
 studio.addEventListener('pointerdown',down)
 studio.addEventListener('pointermove',move)
 studio.addEventListener('pointerup',up)
 studio.addEventListener('pointercancel',()=>{if(gesture){cancel();render()}})
 window.addEventListener('blur',()=>{if(gesture){cancel();render()}})
 studio.addEventListener('contextmenu',e=>{if(current&&e.target.closest('[data-paper]'))e.preventDefault()})
 studio.addEventListener('keydown',e=>{if(current&&e.key==='Escape'){if(!back())exit()}})
 function back(){
  if(opened){dismiss();return true}
  if(current?.parent){host.parentBack();return true}
  if(onDoor){switchView(false);return true}
  return false
 }
 close()
 return {open,close,back,filter,refreshPictures,openFamily:()=>familyView(true)}
}

