// Store the starting region as horizontal runs, independent of the current zoom.
// A scene frame closes the sky and foreground, even when the scene is
// letterboxed after rotation. Blank paper still allows open-ended strokes.
function sceneFrame(op,w,h){
 if(op?.kind!=='scene'||op.name==='Blank')return null
 const width=op.sceneW||w,height=op.sceneH||h
 const x=Math.round((w-width)/2),y=Math.round((h-height)/2)
 return {left:Math.max(0,x),top:Math.max(0,y),
  right:Math.min(w,x+Math.round(width))-1,bottom:Math.min(h,y+Math.round(height))-1}
}
// Index connected strips of paper while the original artwork is available.
// A touch then needs only a row lookup, even after a textured bucket fill.
function indexPaper(w,h,wall,frame){
 const {left,top,right,bottom}=frame||{left:0,top:0,right:w-1,bottom:h-1}
 const rows=[]
 function root(span){
  while(span.parent){
   if(span.parent.parent)span.parent=span.parent.parent
   span=span.parent
  }
  return span
 }
 for(let y=top;y<=bottom;y++){
  const row=rows[y]=[],above=rows[y-1]||[],offset=y*w
  let cursor=0,x=left
  while(x<=right){
   while(x<=right&&wall[offset+x])x++
   if(x>right)break
   const start=x
   while(x<=right&&!wall[offset+x])x++
   const span={start,end:x}
   row.push(span)
   while(cursor<above.length&&above[cursor].end<=start)cursor++
   for(let i=cursor;i<above.length&&above[i].start<x;i++){
    const a=root(span),b=root(above[i])
    if(a!==b)a.parent=b
   }
  }
 }
 for(let y=top;y<=bottom;y++)for(const span of rows[y]){
  const group=root(span)
  if(!frame&&(y===top||y===bottom||span.start===left||span.end===right+1))group.open=true
  const mask=group.mask??={runs:[],x:0,y:0,k:1}
  mask.runs.push(span.start,y,span.end-span.start)
 }
 return ([x,y])=>{
  const span=rows[y]?.find(s=>s.start<=x&&x<s.end)
  if(!span)return false // starting on the printed ink
  const group=root(span)
  return group.open?null:group.mask
 }
}
const insidePaths=new WeakMap()
function insidePath(mask){
 if(!insidePaths.has(mask)){
  const {runs,x,y,k}=mask,p=new Path2D()
  for(let j=0;j<runs.length;){
   const first=j
   j+=3
   while(j<runs.length&&runs[j]===runs[first]&&runs[j+2]===runs[first+2]&&runs[j+1]===runs[j-2]+1)j+=3
   p.rect(x+runs[first]*k,y+runs[first+1]*k,runs[first+2]*k,(j-first)/3*k)
  }
  insidePaths.set(mask,p)
 }
 return insidePaths.get(mask)
}
// Index the mask once so checking a point never traverses the canvas path.
const insideRows=new WeakMap()
function maskRows(mask){
 let rows=insideRows.get(mask)
 if(!rows){
  rows=new Map()
  const r=mask.runs
  for(let i=0;i<r.length;i+=3){
   let spans=rows.get(r[i+1])
   if(!spans)rows.set(r[i+1],spans=[])
   spans.push(r[i],r[i]+r[i+2])
  }
  insideRows.set(mask,rows)
 }
 return rows
}
function insidePoint(mask,[x,y]){
 const rows=maskRows(mask)
 const spans=rows.get(Math.floor((y-mask.y)/mask.k))
 if(!spans)return false
 const px=(x-mask.x)/mask.k
 for(let i=0;i<spans.length;i+=2)if(px>=spans[i]&&px<spans[i+1])return true
 return false
}
// Live designs only need the part of the outline touched in this frame.
// Interior strokes can skip clipping entirely. Keep full paths for Replay,
// transformed masks and mirrors, where a stroke may cover several areas.
function brushClip(mask,pts,from,radius){
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
 for(let i=Math.max(0,from-1);i<pts.length;i++){
  const [x,y]=pts[i]
  left=Math.min(left,x);right=Math.max(right,x)
  top=Math.min(top,y);bottom=Math.max(bottom,y)
 }
 left=Math.floor(left-radius);right=Math.ceil(right+radius)
 top=Math.floor(top-radius);bottom=Math.ceil(bottom+radius)
 const rows=maskRows(mask)
 let covered=true
 for(let y=top;y<bottom;y++){
  const spans=rows.get(y)
  let full=false
  if(spans)for(let i=0;i<spans.length;i+=2){
   if(spans[i]<=left&&spans[i+1]>=right){full=true;break}
  }
  if(!full){covered=false;break}
 }
 if(covered)return null
 const path=new Path2D()
 for(let y=top;y<bottom;y++){
  const spans=rows.get(y)
  if(!spans)continue
  for(let i=0;i<spans.length;i+=2){
   const a=Math.max(left,spans[i]),b=Math.min(right,spans[i+1])
   if(b>a)path.rect(a,y,b-a,1)
  }
 }
 return path
}
function insideFlash(pad,mask){
 if(!mask)return
 const parent=pad.parentElement
 const previous=parent.querySelector('.inside-flash')
 if(previous&&previous.maskRef===mask)return
 if(previous){previous.width=previous.height=1;previous.remove()}
 const glow=document.createElement('canvas')
 const scale=Math.min(1,400/Math.max(pad.width,pad.height))
 glow.maskRef=mask;glow.width=Math.ceil(pad.width*scale);glow.height=Math.ceil(pad.height*scale);glow.className='inside-flash'
 const c=glow.getContext('2d')
 c.scale(glow.width/pad.width,glow.height/pad.height)
 c.fillStyle='#069bff';c.fill(insidePath(mask))
 const bounds=pad.getBoundingClientRect(),outer=parent.getBoundingClientRect()
 Object.assign(glow.style,{left:(bounds.left-outer.left)+'px',top:(bounds.top-outer.top)+'px',width:bounds.width+'px',height:bounds.height+'px'})
 parent.append(glow)
 glow.onanimationend=()=>{glow.width=glow.height=1;glow.remove()}
 setTimeout(glow.onanimationend,650)
}
function insideButton(button,on,toggle){
 button.classList.add('stay-inside')
 button.title='Stay Inside'
 button.setAttribute('aria-label','Stay Inside')
 const icon=document.createElement('span'),label=document.createElement('span')
 icon.setAttribute('aria-hidden','true');label.textContent='Stay Inside'
 button.replaceChildren(icon,label)
 function update(){
  icon.textContent=on?'\uD83D\uDD12':'\uD83D\uDD13'
  button.setAttribute('aria-pressed',String(on))
 }
 button.onclick=()=>{on=!on;update();toggle(on)}
 update()
}
const penEffects={Glitter:'Glitter Pens',Neon:'Neon Pens'}
const extraArt={
 'Spray Paint':['Spray',5,360],'Highlighters':['Highlight',377,686],
 'Chalk':['Chalk',694,944],'Watercolors':['Wash',960,1227],
 'Glitter Pens':['Glitter',1258,1460],'Neon Pens':['Neon',1512,1765],
 'Roller Brush':['Roller',1776,2172]
}
const magicArt={Rainbow:['Rainbow',68,445],Fire:['Fire',478,741],Sparkle:['Sparkle',787,1102],Ribbon:['Ribbon',1140,1380],Candy:['Candy',1432,1720],Hollow:['Hollow',1777,2065]}
const studioSteps={
 Vines:1.12,Snow:.64,Rain:1.56,Clouds:.92,Crystals:1.37,
 'Fairy Dust':.57,Portal:.56,Electricity:.72,'Northern Lights':.22,'Lava Lamp':1.2,
 Zipper:.38,Chain:.93,Pearls:1.03,'Paint Splatter':.56,'Puffy Paint':.6,
 Caterpillar:1.03,Train:.242,Dragon:.69,Balloon:.8,Rocket:.49
}
const softTools=new Set(['Clouds','Snow','Lava Lamp','Puffy Paint'])
const animatedPens=new Set(['Vines','Crystals','Fairy Dust','Portal','Paint Splatter','Puffy Paint','Balloon'])
// Cover the diagonal wingtip plus its round outline at every heading.
const dragonRadius=Math.hypot(3.29,2.64)+.085/2
const leadingPens=new Set(['Zipper','Caterpillar','Train','Dragon','Balloon','Rocket','Paint Splatter'])
const penInks={Vines:'#27ab43',Snow:'#50b6fa',Rain:'#097ef4',Clouds:'#76bcff',Crystals:'#954cff','Fairy Dust':'#fc45ae',Portal:'#722cff',Electricity:'#168aff','Northern Lights':'#17bda4','Lava Lamp':'#f52e80',Zipper:'#3756ca',Chain:'#818fa9',Pearls:'#d56ec6','Paint Splatter':'#f5317c','Puffy Paint':'#f17235',Caterpillar:'#5ebc26',Train:'#ed342a',Dragon:'#12aa62',Balloon:'#ec2354',Rocket:'#296adc'}
const penPaths=new Map()
function penPath(d){
 if(!penPaths.has(d))penPaths.set(d,new Path2D(d))
 return penPaths.get(d)
}
// Local coordinates point along the stroke. The pen rack reuses the same pieces.
// One seed per stroke keeps the details identical on resize and replay.
function penRandom(seed,index){
 let z=Math.imul((seed||173)^Math.imul(index+13,0x9e3779b1),0x85ebca6b)
 z=Math.imul(z^(z>>>16),0x7feb352d)
 return ((z^(z>>>15))>>>0)/4294967296
}
function rainCluster(t,o,x,y){
 const s=o.size,n=t.clusters++,rand=i=>penRandom(o.detailSeed,256*n+i)
 const count=4+(rand(0)>.42?1:0),angle=rand(1)*Math.PI*2
 // The previous few clusters cover the local footprint. Older locations
 // become available again when the stroke loops back over them.
 for(let i=0;i<count;i++){
  for(let k=0;k<12;k++){
   const j=4+4*(12*i+k),r=.27+.17*rand(j)
   const a=angle+i*1.571+(k?rand(j+1)*6.28:.21*rand(j+1))
   const d=i===4&&!k?0:k?.35+rand(j+2):.78+.21*rand(j+2)
   const u=x+Math.cos(a)*d*s,v=y+Math.sin(a)*d*s
   let clear=true
   for(let z=t.drops.length-1;z>=0;z--){
    const [px,py,pr,cluster]=t.drops[z]
    if(cluster<n-3)break
    if((u-px)**2+(v-py)**2<((pr+r+.09)*s)**2){clear=false;break}
   }
   if(clear){t.drops.push([u,v,r,n]);break}
  }
 }
}
// Break a discharge into uneven sections and hairline side forks.
function arcBranch(path,x,y,u,v,seed,index,roughness){
 const dx=u-x,dy=v-y
 path.moveTo(x,y)
 for(let i=1;i<6;i++){
  const a=(i+.47*penRandom(seed,index+2*i)-.23)/6
  const b=(penRandom(seed,index+2*i+1)-.5)*roughness
  path.lineTo(x+a*dx-b*dy,y+a*dy+b*dx)
 }
 path.lineTo(u,v)
}
function discharge(t,o,x,y,angle){
 const n=t.nodes.length,s=o.size,seed=o.detailSeed,rand=j=>penRandom(seed,n*64+j)
 const offset=(rand(0)-.5)*s*.91
 const u=x-Math.sin(angle)*offset,v=y+Math.cos(angle)*offset
 const [a,b]=t.charge
 arcBranch(t.bolt,a,b,u,v,seed,n*64,.34)
 t.charge=[u,v]
 if(rand(14)>.36)return
 const side=rand(15)>.5?1:-1,dir=angle+side*(.55+rand(16)*1.2)
 let l=u,m=v
 for(let j=0;j<3;j++){
  const turn=dir+rand(17+j)-.5,len=s*(.47+.48*rand(20+j))
  const h=l+Math.cos(turn)*len,k=m+Math.sin(turn)*len
  arcBranch(j===2?t.hairs:t.forks,l,m,h,k,seed,n*64+24+j*12,.52)
  if(j===1)arcBranch(t.hairs,l,m,l+Math.cos(turn+side)*len,m+Math.sin(turn+side)*len,seed,n+984,.6)
  l=h;m=k
 }
}
function splatterArt(c,ink,seed,progress){
 const variant=(seed||0)%5
 const [arms,reach,dropCount,stretch]=[[9,1.95,17,1],[6,2.35,12,.82],[13,1.5,26,1.07],[7,1.74,21,1.22],[11,2.03,14,.94]][variant]
 const rand=i=>penRandom(seed,i)
 const turn=rand(1)*Math.PI*2
 c.save();c.rotate(turn);c.scale(stretch,1/stretch)
 c.fillStyle=ink
 c.beginPath();c.ellipse(0,0,.76,.71,0,0,Math.PI*2);c.fill()
 for(let i=0;i<arms;i++){
  const j=i*5+4,a=(i+rand(j)*.53)*Math.PI*2/arms
  const length=.71+progress*(.21+rand(j+1)*(reach-.54))
  const w=.22+.21*rand(j+2),r=.045+.1*rand(j+3),bend=.3*(rand(j+4)-.5)
  c.save();c.rotate(a)
  const shape=new Path2D()
  shape.moveTo(.48,-w)
  shape.bezierCurveTo(.89,-w*.87,length-.32,bend+.05,length,bend-r)
  shape.bezierCurveTo(length+r*1.5,bend-r,length+r*1.5,bend+r,length,bend+r)
  shape.bezierCurveTo(length-.32,bend-.04,.85,w,.46,w)
  shape.closePath();c.fill(shape);c.restore()
 }
 for(let i=0;i<dropCount&&progress>0;i++){
  const j=91+i*3,a=rand(j)*Math.PI*2,d=.59+progress*(.44+rand(j+1)*1.71)
  const r=.035+.113*rand(j+2)**2
  c.beginPath();c.ellipse(Math.cos(a)*d,Math.sin(a)*d,r*1.45,r,a,0,Math.PI*2);c.fill()
 }
 c.restore()
}
function penArt(c,name,p,n,tip,progress,icon=false,seed=48){
 const [dark,shade,ink,light,pale,ice]=p
 const navy='#192343',gold='#ffca38',white='#ffffff',sky='#8beaff'
 const phase=n*2.399963,cs=Math.cos(phase),sn=Math.sin(phase)
 const tau=Math.PI*2
 function line(d,col,width){c.strokeStyle=col;c.lineWidth=width;c.stroke(penPath(d))}
 function shape(d,col,edge,w=.07){c.fillStyle=col;c.fill(penPath(d));if(edge)line(d,edge,w)}
 function oval(x,y,w,h,col,edge,width=.06){
  c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fillStyle=col;c.fill()
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
 }
 function local(x,y,a,k,fn){c.save();c.translate(x,y);c.rotate(a);c.scale(k,k);fn();c.restore()}
 function orb(x,y,r,col){
  const g=c.createRadialGradient(x-r*.36,y-r*.46,0,x,y,r)
  g.addColorStop(0,white);g.addColorStop(.28,pale);g.addColorStop(.69,col);g.addColorStop(1,dark)
  oval(x,y,r,r,g);oval(x-r*.33,y-r*.41,r*.18,r*.12,white)
 }
 function star(x,y,r,col){
  local(x,y,0,r,()=>shape('M0 -1 Q.1 -.1 .86 0 Q.1 .12 0 1 Q-.14 .09 -.86 0 Q-.09 -.1 0 -1',col))
 }
 function eye(x,y,k){
  oval(x,y,k,k,white,navy,.055);oval(x+.038,y,k*.59,k*.76,navy)
  oval(x+.075,y-k*.32,k*.22,k*.22,white)
 }
 c.lineJoin=c.lineCap='round'
 switch(name){
 case 'Vines':
  c.scale(1,n%2?1:-1)
  local(-.21,0,.18*sn,icon?1:.74+.21*progress,()=>{
   shape('M0 0 Q-.21 -.89 .6 -1.04 L1.25 -1.21 Q1.05 .04 0 0',ink,dark)
   shape('M0 0 Q-.21 -.89 .6 -1.04L1.25 -1.21Q.67 -.98 0 0',light)
   line('M0 0Q.41 -.69 1.12 -1.13M.28 -.41L.34 -.82M.47 -.63L.9 -.65M.09 -.16L.53 -.26',pale,.045)
   if(n%4===0)line('M0 0C-.91 -.24 -.08 -1.18 -.68 -1.17C-1.08 -1.13 -.88 -.69 -.63 -.86',shade,.068)
  })
  break
 case 'Clouds':case 'Snow':
  oval(0,.12,.94,.56,pale,shade)
  oval(-.45,0,.48,.48,ice);oval(.11,-.26,.63,.61,ice);oval(.58,.02,.38,.39,ice)
  oval(.04,-.56,.31,.16,white)
  if(name==='Snow'){
   for(let j=0;j<6;j++){line('M0 .07V-.55 M-.14 -.32L0 -.18L.14 -.32',shade,.06);c.rotate(tau/6)}
  }
  break
 case 'Rain':{
  function drop(){
   const gloss=c.createRadialGradient(-.21,-.21,.03,0,.03,.96)
   gloss.addColorStop(0,ice);gloss.addColorStop(.31,light);gloss.addColorStop(.63,ink);gloss.addColorStop(1,shade)
   shape('M0 -.98 C-.11 -.47 -.53 -.12 -.53 .27 C-.53 .98 .53 .98 .53 .27 C.53 -.12 .11 -.47 0 -.98Z',gloss,dark,.06)
   line('M.32 .31Q.26 .65 -.07 .62',pale,.103)
   oval(-.26,.08,.084,.155,white);oval(-.15,-.16,.05,.066,white)
  }
  if(icon){
   local(-.82,.16,.16,.88,drop);local(.51,-.66,.16,.95,drop);local(.36,.88,.16,.69,drop)
  }else drop()
  break
 }
 case 'Crystals':
  for(const j of [-1,1,0])local(0,.49,j*.58,(.25+.75*progress)*(j?.73:1.13),()=>{
   shape('M-.38 0L-.46 -1.13L0 -1.8L.46 -1.13L.38 0Z',ink,dark)
   shape('M0 -1.8L.46 -1.13L0 -.91L-.46 -1.13Z',ice)
   shape('M0 -.91L.46 -1.13L.38 0H0Z',shade)
   line('M-.27 -.98L-.21 -.22',pale,.08)
  })
  if(progress>.8)star(.49,-.82,.41,white)
  break
 case 'Fairy Dust':
  for(let j=0;j<3;j++){
   const x=Math.cos(phase+j*4)*.59,y=Math.sin(phase+j*4)*1.24+progress*.62-.31
   const r=j?.19:.46
   oval(x,y,r*1.42,r*1.42,ink+'37');star(x,y,r,j===1?gold:ink);star(x,y,r*.49,white)
  }
  break
 case 'Portal':
  if(icon){
   oval(0,0,1.1,1.1,dark,ink,.18)
   for(let i=0;i<4;i++){line('M0 0 Q1 .2 .42 -.91',i%2?ice:light,.16);c.rotate(tau/4)}
  }else star(0,.24*sn,.14+.09*cs,white)
  break
 case 'Electricity':{
  const bolt='M.4 -1.33L-.18 -.64L.11 -.59L-.52 .15L-.21 .14L-.75 1.29M-.15 -.61L-.69 -.73L-1 -.35M-.41 .13L.45 .36L.32 .6L1 .89'
  line(bolt,dark,.31);line(bolt,ink,.22);line(bolt,white,.084)
  break
 }
 case 'Northern Lights':{
  const h=1.6+.58*Math.sin(n*.31)+.5*Math.cos(n*.11)
  const g=c.createLinearGradient(0,-h,0,.32)
  g.addColorStop(0,'#8645ff00');g.addColorStop(.42,n%5?'#7940ee77':pale+'90')
  g.addColorStop(.85,ink+'dc');g.addColorStop(1,'#78ffde12')
  c.fillStyle=g;c.fillRect(-.13,-h,.3,h+.32)
  break
 }
 case 'Lava Lamp':
  orb(0,0,.79+.32*cs,ink);orb(.64,-.84,.24,light);break
 case 'Zipper':
  if(tip){
   shape('M-.51 -.47H.42L.73 0L.42 .47H-.51Z',pale,navy)
   line('M-.15 -.16H1.29Q1.6 0 1.29 .16H-.15Z',navy,.23)
   line('M-.15 -.16H1.29Q1.6 0 1.29 .16H-.15Z',light,.12)
  }else{
   c.scale(1,n%2?1:-1)
   shape('M-.15 -.59H.15V-.11L.23 .03L0 .2L-.22 .03L-.15 -.11Z','#dfe8f6',navy,.045)
  }
  break
 case 'Chain':{
  if(n%2)c.scale(1,.47)
  const link='M-.35 -.4H.35A.4 .4 0 0 1 .35 .4H-.35A.4 .4 0 0 1 -.35 -.4Z'
  line(link,navy,.36);line(link,ink,.26);line('M-.59 -.29Q-.49 -.4 -.26 -.4H.37',ice,.084)
  break
 }
 case 'Pearls':orb(0,0,.52,ink);break
 case 'Paint Splatter':
  if(tip)splatterArt(c,ink,seed,progress)
  else oval(.12*cs,.47*sn,.12,.13,ink)
  break
 case 'Puffy Paint':orb(0,0,.48+.38*progress,ink);break
 case 'Caterpillar':
  if(!tip){
   line('M0 .34L.13 .79H.32',navy,.16);orb(0,0,.66,n%2?light:ink)
  }else{
   line('M-.35 -.51L-.58 -1.25M.26 -.61L.55 -1.25',navy,.09)
   for(const x of [-.58,.55])oval(x,-1.25,.14,.14,gold,navy)
   oval(0,0,.9,.85,ink,dark);eye(-.22,-.19,.25);eye(.34,-.19,.25)
   line('M-.26 .22Q.08 .66 .47 .18',navy,.08)
  }
  break
 case 'Train':
  if(tip){
   shape('M-1 .36V-1H-.08V-.42H.94V.36Z',ink,navy)
   shape('M.42 -.42V-.99H.27V-1.23H.88V-.99H.73V-.42Z',navy)
   line('M-1.12 -1H.02',gold,.18);oval(.97,-.08,.15,.18,gold,navy)
  }else shape('M-1 -.74H1V.35H-1Z',n%2?light:ink,navy)
  for(const x of tip?[-.57]:[-.57,0,.57]){c.fillStyle=sky;c.fillRect(x-.18,-.59,.36,.47)}
  line('M-1 .36H1',navy,.15)
  for(const x of [-.62,.62]){oval(x,.53,.29,.29,navy);oval(x,.53,.15,.15,gold)}
  break
 case 'Dragon':
  if(tip){
   const wing='M-.47 .31 Q-1.29 .91 -.69 2.15 L-.34 3.15 Q-1.81 2.42 -3.29 2.64 Q-2.49 1.93 -3.15 1.49 Q-2.19 1.36 -2.34 .82 Q-1.38 1.06 -.47 .31Z'
   for(const side of [-1,1]){
    c.save();c.scale(1,side)
    shape(wing,shade)
    c.save();c.clip(penPath(wing))
    shape('M-.75 2.21L-3.08 2.54Q-2.43 2.02 -2.98 1.55Z',ink)
    shape('M-.75 2.21L-2.88 1.52Q-2.1 1.37 -2.25 .92Z',ink)
    line('M-.43 .43Q-1.29 .91 -.69 2.15L-.34 3.15M-.69 2.15L-3.19 2.61M-.69 2.15L-3.02 1.52M-.69 2.15L-2.3 .89',light,.09)
    line('M-.79 2.26L-2.16 2.48M-.82 2.11L-2.1 1.75',pale,.042)
    c.restore()
    line(wing,navy,.085)
    shape('M-.15 .56Q-.94 1.03 -1.69 1.42L-.81 .49L-1.23 .1Z',ink,dark)
    shape('M-.08 .52Q-1.07 .87 -1.82 1.39Q-1.06 .51 -.4 .29Z','#ffe2a1',navy)
    c.restore()
   }
   const fire=c.createLinearGradient(1.28,0,3.59,0)
   fire.addColorStop(0,'#fff5aa');fire.addColorStop(.4,'#ffab04');fire.addColorStop(1,'#f63102')
   shape('M1.36 0 Q1.9 -.22 2.41 -.69 L2.22 -.3 Q2.92 -.57 3.46 -.35 L2.9 -.16 L3.73 .15 Q3.04 .09 2.67 .28 L3.08 .58 Q2.47 .58 1.36 0',fire)
   shape('M1.37 0L2.44 -.26L2.25 -.07L3 .03L2.37 .16Z','#fff9ac')
   shape('M-.91 0 L-.59 -.84 L-.17 -.68 L.33 -.89 L.89 -.43 L1.41 -.39 L1.62 0 L1.41 .39 L.89 .43 L.33 .89 L-.17 .68 L-.59 .84Z',ink,navy,.105)
   shape('M-.85 0L-.18 -.41L.72 0L-.18 .41Z',light,dark,.045)
   shape('M-.57 0L-.19 -.2L.28 0L-.19 .2Z',shade)
   for(const side of [-1,1]){
    c.save();c.scale(1,side)
    shape('M-.04 .62Q.1 .29 .66 .39Q.36 .89 -.04 .62Z',gold,navy,.08)
    oval(.32,.54,.062,.163,navy);oval(.39,.48,.047,.047,white)
    line('M-.32 .36L.05 .24L.72 .34',pale,.075)
    shape('M.66 .39L.88 .64L.96 .39Z',white,navy,.036)
    oval(1.28,.18,.116,.076,dark)
    c.restore()
   }
  }else{
   for(const j of [-1,1]){
    c.save();c.scale(1,j)
    shape('M-.39 .23L-.72 .93L.23 .37Z',gold,dark,.055)
    c.restore()
   }
   shape('M-.63 0L-.38 -.61Q.39 -.69 .64 0Q.39 .69 -.38 .61Z',shade,dark)
   shape('M-.55 0L-.23 -.49L.42 -.31L.56 0L.42 .31L-.23 .49Z',ink)
   shape('M-.65 0L-.11 -.28L.4 0L-.11 .28Z',light,dark,.044)
   line('M-.48 0L-.11 -.19L.18 -.05',pale,.046)
  }
  break
 case 'Balloon':
  local(0,icon?0:-1.46*progress,0,.12+.88*progress,()=>{
   shape('M0 1.05L-.17 1.33H.17Z',ink,dark)
   oval(0,0,1.02,1.16,ink,dark)
   oval(-.36,-.5,.29,.39,light);oval(-.43,-.59,.13,.21,white)
  })
  break
 case 'Rocket':
  if(tip){
   shape('M-.62 -.35L-1.41 -1.05L.36 -.59L.36 .59L-1.41 1.05L-.62 .35Z',ink,navy)
   shape('M-.85 -.46Q.56 -1 1.69 0Q.56 1 -.85 .46Z',ice,navy)
   shape('M.91 -.45L1.69 0L.91 .45Z',ink)
   oval(.17,0,.38,.38,sky,navy,.09);oval(.09,-.11,.13,.11,white)
   shape('M-.85 -.31L-2.27 0L-.85 .31Z','#ff6b17');shape('M-.85 -.19L-1.72 0L-.85 .19Z',gold)
  }else oval(.19*cs,.23*sn,.43,.38,n%3?pale:light)
  break
 }
}

const magicGroups={
 Magic:['Neon','Sparkle','Glitter','Galaxy','Rainbow','Magnet','Shooting Star','Fairy Dust','Portal','Electricity','Northern Lights','Lava Lamp'],
 Nature:['Fire','Lightning','Frost','Water','Flower Power','Leaves','Grow','Lava','Vines','Snow','Rain','Clouds','Crystals'],
 Creative:['Ribbon','Hollow','Stitch','3D Tube','Swirl','Feathers','Spiderweb','Rope','Zipper','Chain','Pearls','Paint Splatter','Puffy Paint'],
 Fun:['Candy','Bubbles','Paw Prints','Jewels','Fireworks','Snake','String Lights','Caterpillar','Train','Dragon','Balloon','Rocket']
}
const motionSteps={...studioSteps,Snake:.63,Scales:.73,'String Lights':1.73,Spiderweb:.82,Lava:.76,Grow:1.05,'Shooting Star':.6,Rope:.53}
const magicSpacing={...motionSteps,Bubbles:1.35,Lightning:.75,Frost:1.34,'Flower Power':1.4,Galaxy:.52,Water:1.55,Feathers:2.1,Jewels:1.55,'Paw Prints':1.57,Stitch:1.22,Leaves:1.38,Fireworks:2.45,Magnet:.48,'3D Tube':1,Swirl:.72}
const warps=new Set(['Magnet','Swirl'])
const mixtures={
 'String Lights':[['Party','#ff214e','#19b5ff','#ffe520','#17d085'],['Holiday','#ff1532','#23c554','#fff389'],['Fairy','#ec34fc','#43dbff','#ff83aa'],['Warm','#ff9915','#ffce54','#ffec88']],
 'Shooting Star':[['Solar','#e77300','#ffc137','#fff048'],['Comet','#283fda','#14bfff','#b9ffff'],['Dream','#7312cf','#f334e1','#ffcf78'],['Mint','#037461','#28dab1','#fff29e']],
 Lava:[['Volcano','#c12010','#ff6600','#ffed47'],['Blue Flame','#23158b','#165cff','#48ffff'],['Plasma','#740498','#ff258d','#ffe39b'],['Acid','#376303','#9cde00','#fffa65']],
 Grow:[['Garden','#e43373','#9951f9','#78c838'],['Daisies','#fffade','#ffaf00','#3ab949'],['Blossom','#ff79bb','#ed216c','#85d438'],['Wild','#3675ee','#f4422b','#52b876']],
 Rope:[['Hemp','#653016','#bd7c3a','#ffe7a9'],['Nautical','#173778','#388ce5','#cefaff'],['Rose','#961845','#ff5284','#ffcbdf'],['Silver','#344760','#8f9cb6','#ffffff']],
 Spiderweb:[['Silk','#354369','#798cbc','#d7e1ff'],['Moonlight','#6744bd','#c682ec','#fbe3ff'],['Frost','#08759f','#19c5fd','#ddffff'],['Midnight','#171525','#484869','#948cad']],
 'Flower Power':[['Spring','#ed3284','#ffb424','#289945'],['Tropical','#ff5129','#fa259b','#077f69'],['Wildflower','#6743d8','#52bdf9','#699c23'],['Autumn','#d84616','#ffa222','#837928']],
 Galaxy:[['Nebula','#352186','#cc58ff','#40eaff'],['Aurora','#09338e','#05f1bc','#96faff'],['Sunset','#691589','#ff4181','#ffbe48'],['Stardust','#102151','#526bd2','#fff8bc']],
 Fireworks:[['Festival','#f82464','#ffd328','#00beff'],['Gold','#ff6c00','#ffbe11','#fff698'],['Fairy','#8a37fe','#ff4eb2','#20e8ed'],['Ocean','#004fff','#06ceff','#59fca7']],
 Rainbow:[['Spectrum','#ff234a','#ff9800','#ffe600','#28d747','#198cff','#9431ff'],['Ocean','#0046ca','#00bfff','#04e899','#81fff6'],['Sunset','#fa2447','#ff9841','#ff58a3','#963ad8'],['Pastel','#ff9fc2','#ffda86','#b3fab6','#83eaff','#c796ff'],['Forest','#155431','#72cc14','#ffe800','#00b78b'],['Berry','#7609ad','#fd27be','#fa1948','#ffafcf']],
 Fire:[['Campfire','#ff5500','#ffdb22'],['Ice','#145dff','#86faff'],['Dragon','#008535','#bcff37'],['Cosmic','#6f19c7','#ff91f8'],['Lava','#c40022','#ff8023'],['Rose','#fa128b','#ffdcc0']]
}
const atlases={}
const templates=new Map()
 // Each topper is drawn once in the same red tint mask as the original pens.
 // The silver collar begins at y=64 in the 80 x 181 template.
 function snakeHead(c,[dark,shade,ink,light,pale]){
  const outline='#17162a'
  function path(d,color,width){
   const p=new Path2D(d)
   if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke(p)}
   else{c.fillStyle=color;c.fill(p)}
  }
  function dot(x,y,w,h,color){
   c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=color;c.fill()
  }
  const tongue='M1.52 0 Q1.99 -.16 2.59 .04 L3.23 -.29 M2.59 .04 L3.14 .46'
  path(tongue,'#961431',.19);path(tongue,'#ff4163',.113)
  const face='M-1.37 -.63 C-.88 -.67 -1 -1.44 -.34 -1.47 Q.18 -1.51 .95 -.99 L1.66 -.64 C2.08 -.44 2.08 .44 1.66 .64 L.95 .99 Q.18 1.51 -.34 1.47 C-1 1.44 -.88 .67 -1.37 .63 Q-1.68 0 -1.37 -.63Z'
  path(face,ink);path(face,outline,.11)
  path('M-1.28 0 L-.43 -.57 L.26 -.43 L.72 0 L.26 .43 L-.43 .57Z',light)
  path('M-.97 0 L-.4 -.35 L.14 0 L-.4 .35Z',shade)
  path('M.59 0 Q1.55 -1.04 1.88 0 Q1.55 1.04 .59 0',light)
  for(const side of [-1,1]){
   c.save();c.scale(1,side)
   path('M-1.05 .68 Q-.39 1.47 .89 .6 L.1 .42Z',dark)
   path('M-.74 1.14 Q-.2 1.77 1.77 .47 Q.08 1.32 -.74 1.14',pale)
   path('M-.65 .54 Q-.15 .28 .57 .55',pale,.09)
   dot(.26,.87,.45,.39,outline)
   dot(.26,.87,.365,.32,'#ffda54')
   dot(.3,.87,.12,.301,outline)
   dot(.39,.76,.087,.087,'white')
   dot(1.54,.25,.125,.072,outline)
   c.restore()
  }
 }
 function penTop(c,name){
  c.save();c.translate(40,33);c.lineJoin=c.lineCap='round'
  function enamel(x,y,r){
   const g=c.createRadialGradient(x-r*.36,y-r*.47,0,x,y,r*1.09)
   for(const [t,v] of [[0,'#ffdddd'],[.21,'#ff6363'],[.48,'#f90808'],[.78,'#ce0000'],[.94,'#840000'],[1,'#ff3838']])g.addColorStop(t,v)
   return g
  }
  const paint=enamel(0,0,31)
  function shape(d,fill=paint,w=0){
   const a=new Path2D(d)
   if(w){c.lineWidth=w;c.strokeStyle=fill;c.stroke(a)}
   else{c.fillStyle=fill;c.fill(a)}
  }
  function pearl(x,y,r,h=r,angle=0){
   c.save();c.translate(x,y);c.rotate(angle);c.scale(1,h/r)
   c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fillStyle=enamel(0,0,r);c.fill()
   c.beginPath();c.ellipse(-r*.39,-r*.48,r*.29,r*.115,-.63,0,Math.PI*2)
   c.fillStyle='#ffffffd9';c.fill();c.restore()
  }
  function tube(d,w){
   shape(d,'#790000',w);shape(d,'#e40000',w*.82)
   c.save();c.translate(-w*.12,-w*.17)
   shape(d,'#ff7777',w*.35);shape(d,'#ffffffba',w*.105);c.restore()
  }
  shape('M-10 32 L-7 21 H7 L10 32Z',enamel(0,27,11))
  if(studioSteps[name]){
   const p=['#6c0000','#9f0000','#ee1212','#ff5858','#ffaaaa','#ffefef']
   const size=({Caterpillar:18,Balloon:20,'Paint Splatter':9,Dragon:9,Crystals:15,Rocket:14,Chain:29,Pearls:24,Zipper:16,Rain:17,'Fairy Dust':16,'Lava Lamp':19})[name]||20
   c.translate(name==='Dragon'?-2:0,name==='Crystals'?10:0);c.scale(size,size)
   if(name==='Rocket')c.rotate(-.78)
   if(name==='Northern Lights'){
    c.scale(.73,.73);c.translate(-1.37,1.26)
    for(let i=0;i<14;i++){penArt(c,name,p,i,false,1,true);c.translate(.21,.06*Math.sin(i*.5))}
   }else penArt(c,name,p,0,true,1,true)
   c.restore();return
  }
  switch(name){
   case 'Water':
    shape('M0 -32 C-5 -18 -24 -3 -23 10 C-21 39 22 39 23 10 C24 -3 6 -18 0 -32Z')
    shape('M-17 7 Q-16 0 -5 -12 Q-10 -2 -12 7 C-13 12 -18 12 -17 7Z','#fff')
    shape('M-9 23 Q10 30 18 9 Q17 29 -9 23Z','#ffdede')
    pearl(24,-12,5);pearl(-24,-19,3);break
   case 'Bubbles':pearl(12,-14,15);pearl(-12,8,22);pearl(17,17,12);pearl(-20,-22,6);break
   case 'Lightning':
    shape('M-4 -30 H22 L5 -6 H24 L-11 30 L-4 5 H-23Z')
    shape('M-2 -26 H13 L0 -22 L-15 1Z','white');break
   case 'Frost':
    for(let j=0;j<6;j++){tube('M0 0 V-28 M-8 -22 L0 -14 L8 -22',6);c.rotate(Math.PI/3)}
    pearl(0,0,9);break
   case 'Flower Power':
    for(let j=0;j<7;j++){pearl(0,-18,10,13);c.rotate(Math.PI*2/7)}
    pearl(0,0,12);shape('M-7 1 Q-6 10 5 6','#fff5');break
   case 'Galaxy':
    pearl(0,2,26)
    tube('M-26 1 C-58 37 61 -6 27 -14',6)
    shape('M27 -31 L29 -25 L35 -23 L29 -21 L27 -15 L25 -21 L19 -23 L25 -25Z','#30cbee');break
   case 'Paw Prints':
    for(const k of [-1,1]){pearl(10*k,-19,8,12,.19*k);pearl(27*k,-5,7,10,.39*k)}
    shape('M-24 19 C-24 10 -8 -4 0 -4 S24 10 24 19 C24 37 8 27 0 27 S-24 37 -24 19',enamel(0,14,24));break
   case 'Jewels':
    shape('M-34 -10 L-17 -28 H17 L34 -10 L0 31Z')
    shape('M-31 -10 H31 L0 26Z','#a00000')
    shape('M-15 -10 H15 L0 26Z',paint)
    shape('M-16 -10 L0 -27 L16 -10Z M-31 -10 L-17 -26 L-15 -10Z','#ffbaba')
    shape('M-25 -11 H27 M-15 -10 L0 26','white',1.6);break
   case 'Leaves':
    shape('M-10 30 Q-39 -12 27 -31 Q39 22 -10 30Z')
    shape('M-10 30 Q-1 -1 27 -31 Q-39 -12 -10 30Z','#ffffff33')
    shape('M-10 30 Q-4 7 20 -21 M-2 9 L-6 -8 M-2 9 L15 6 M7 -5 L18 -7','#ffffffc9',2.4);break
   case 'Feathers':
    shape('M-15 23 Q-29 12 -18 -5 L-13 4 L-14 -11 Q-6 -29 25 -31 L22 -8 L11 -2 L20 -2 L10 12 L-1 12 L6 16 Q-4 24 -15 23Z')
    tube('M-19 29 Q-2 1 19 -23',3);break
   case 'Swirl':tube('M2 26 C-38 28 -35 -25 -1 -25 S33 21 6 15 S-4 -9 4 -4',12);break
   case '3D Tube':tube('M0 25 C-57 0 51 2 3 -25',16);pearl(3,-24,8);break
   case 'Stitch':
    pearl(0,7,24)
    for(let j=-10;j<=10;j+=7)tube('M'+(j-9)+' -6 l18 27',4)
    shape('M-6 -3 L20 -29','#515467',5);shape('M-6 -4 L19 -29','white',2);break
   case 'Magnet':
    tube('M-20 -22 V4 C-20 30 20 30 20 4 V-22',17)
    for(const x of [-20,20]){
     shape('M'+(x-9)+' -30 h18 v16 h-18Z','#9596a2')
     shape('M'+(x-5)+' -28 v12','white',3)
    }
    break
   case 'Fireworks':
    for(let j=0;j<12;j++){
     tube('M0 -6 L0 -19',4);pearl(0,-26,j%2?3:5);c.rotate(Math.PI/6)
    }
    pearl(0,0,11);break
   case 'String Lights':
    pearl(0,-10,20,22);tube('M-9 15H9M-8 23H8',7);shape('M-8 -8L0 7L8 -8','white',3);break
   case 'Spiderweb':
    for(let j=0;j<8;j++){tube('M0 0V-29M0 -23Q6 -14 16 -16M0 -12Q3 -7 9 -9',3.7);c.rotate(Math.PI/4)}
    pearl(0,0,5);break
   case 'Rope':
    for(let j=-20;j<30;j+=11)tube('M-12 '+j+'l24 10',12)
    break
   case 'Grow':
    tube('M0 28V-10',6);shape('M0 18Q-29 18 -28 -7Q-4 -7 0 18M0 9Q27 9 28 -15Q3 -15 0 9')
    pearl(0,-19,11);break
   case 'Lava':
    shape('M-29 27L-11 -9H10L29 27Z','#53485a')
    tube('M-13 -9H14M-4 -9L-10 11M5 -9L9 1',7)
    pearl(0,-23,7);pearl(-18,-18,4);pearl(19,-22,4);break
   case 'Shooting Star':
    shape('M0 -31L9 -11L32 -9L15 7L20 30L0 18L-20 30L-15 7L-32 -9L-9 -11Z')
    shape('M0 -17L5 -5L18 -4L7 4L11 16L0 9L-11 16L-7 4L-18 -4L-5 -5Z','white');break
   case 'Snake':
    shape('M0 34 Q-18 20 0 5','#af0000',19)
    c.translate(0,10);c.rotate(-Math.PI/2);c.scale(12,12)
    snakeHead(c,['#620000','#a70000','#ed1212','#ff5252','#ffdbdb'])
    break
   case 'Scales':
    for(const [x,y] of [[0,15],[-15,0],[15,0],[0,-15]])pearl(x,y,17,15)
    break
  }
  c.restore()
 }

function extraIcon(name,color,preview=false){
 const custom=!!magicSpacing[name]
 const [,left,right]=custom?['',785,1105]:magicArt[name]||extraArt[name],scale=preview?4:1,w=preview?right-left:Math.round((right-left)/4),h=preview?308:181
 const icon=document.createElement('canvas')
 icon.width=w;icon.height=h;icon.className='tray-detail'
 icon.style.setProperty('--swatch',color)
 icon.setAttribute('aria-hidden','true')
 const atlas=custom||magicArt[name]?'magic':'extra'
 if(!atlases[atlas])atlases[atlas]=new Promise(resolve=>{
  const image=new Image()
  image.onload=()=>resolve(image)
  image.src=atlas==='magic'?'tray-magic.png':'tray-extra.png'
 })
 atlases[atlas].then(image=>{
  const ctx=icon.getContext('2d')
  let out=templates.get(name)
  if(preview||!out){
   if(custom){
    ctx.save();ctx.scale(scale,scale);penTop(ctx,name);ctx.restore()
    ctx.drawImage(image,785,256,320,468,0,64*scale,w,117*scale)
   }else ctx.drawImage(image,left,0,right-left,724,0,0,w,181*scale)
   try{out=ctx.getImageData(0,0,w,h)}catch{return}
   if(!preview)templates.set(name,out)
  }
  // Only tray pens need reusable tint masks. Picker buttons cache their own canvas.
  if(!preview){
   const tinted=ctx.createImageData(w,h)
   tinted.data.set(out.data);out=tinted
  }
  const a=out.data
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))
  for(let i=0;i<a.length;i+=4){
   if(!a[i+3]||(name==='Rainbow'&&color==='#ff234a'))continue
   const base=Math.min(a[i+1],a[i+2]),amount=(a[i]-base)/255
   if(amount<.07)continue
   for(let k=0;k<3;k++)a[i+k]=base+amount*rgb[k]
  }
  ctx.putImageData(out,0,0)
  icon.classList.add('ready')
 })
 return icon
}
// Neon uses a continuous path with an opaque center and a soft outer halo.
const neonTips=new Map()
function neonTip(color){
 if(neonTips.has(color))return neonTips.get(color)
 const channels=[1,3,5].map(j=>parseInt(color.slice(j,j+2),16))
 const lo=Math.min(...channels),hi=Math.max(...channels)
 const vivid=hi-lo<12?(hi>170?[115,195,255]:[107,100,210]):channels.map(v=>Math.round(20+235*(v-lo)/(hi-lo)))
 const blend=(a,b,f)=>'rgb('+a.map((v,j)=>Math.round(v*(1-f)+b[j]*f)).join(',')+')'
 const hue=blend(channels,vivid,.68)
 const edge=blend(vivid,[27,10,79],.52)
 const core=blend(vivid,[255,255,255],.87)
 const tip={hue,edge,core}
 if(neonTips.size>=48)neonTips.delete(neonTips.keys().next().value)
 neonTips.set(color,tip)
 return tip
}
function extraStroke(c,o,i){
 const [x,y]=o.pts[i],[a,b]=o.pts[i-1]||[x-.1,y],s=o.size
 let seed=(i+1)*9137
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 function line(width,alpha=1,color=o.color,cap='round'){
  c.globalAlpha=alpha;c.strokeStyle=color;c.lineWidth=width*s;c.lineCap=cap
  c.beginPath();c.moveTo(a,b);c.lineTo(x,y);c.stroke()
 }
 const length=Math.hypot(x-a,y-b)
 function dust(spread,count,grain,color){
  c.fillStyle=color;c.beginPath()
  for(let k=0;k<count;k++){
   const t=random(),angle=random()*6.283,r=random()*spread*s
   const u=a+t*(x-a)+r*Math.cos(angle),v=b+t*(y-b)+r*Math.sin(angle),radius=Math.max(.5,random()*grain*s)
   c.moveTo(u+radius,v);c.arc(u,v,radius,0,Math.PI*2)
  }
  c.fill()
 }
 const n=Math.min(100,Math.ceil(length/s*14))
 switch(penEffects[o.effect]||o.medium){
  case 'Spray Paint':c.globalAlpha=.67;dust(1.45,12+n*2,.085,o.color);break
  // Keep the segment renderer for drawings saved before continuous ink.
  case 'Highlighters':line(1.45,.35,o.color,i?'butt':'square');break
  case 'Chalk':line(.92,.32);c.globalAlpha=.6;dust(.64,8+n,.095,o.color);break
  case 'Watercolors':
   for(const w of [2.3,2,1.7,1.4,1.1])line(w,.085,o.color,i?'butt':'round')
   break
  case 'Glitter Pens':
   line(.76);c.globalAlpha=.9;dust(.34,2+n,.075,'white')
   if(i%6===0){lineStar()}
   break
  case 'Roller Brush':line(2.8,1,o.color,'square');break
 }
 function lineStar(){
  c.fillStyle='#fffbd1';c.beginPath()
  for(let j=0;j<8;j++){
   const angle=j*Math.PI/4,r=s*(j%2?.12:.54)
   c.lineTo(x+r*Math.cos(angle),y+r*Math.sin(angle))
  }
  c.closePath();c.fill()
 }
}
function createFreeDraw(){
 const $=id=>document.getElementById(id),root=$('freedraw'),pad=$('draw-paper'),area=$('draw-area'),panel=$('draw-panel'),tray=$('draw-colors')
 const button=id=>root.querySelector('[data-act="'+id+'"]')
 const colors=['#e60d51','#f32410','#fb5914','#ff8663','#ffb984','#ffca00','#fff200','#cefa04','#89dd08','#23b827','#008746','#00c5a8','#00eef4','#11bdfa','#075efd','#2527be','#6424cf','#a934e8','#db83ff','#fc37c7','#ff7daf','#8b401d','#311d16','#111111','#727b8f','#cdced3','#ffffff','#ffe2c5','#f4bc93','#d69365','#ab633e','#7f4324','#532c1b','#fff6a4','#ffaec6','#a5f4c0','#8cf5fe','#bdcaff','#debcff','#94162f','#b74b0a','#8e760a','#224d30','#044868','#061a68','#571057','#ddaf35','#536477']
 let session, originalOps, initialOps, saving=false
 let data,doc,ctx,tool='pen',instrument='Crayons',ink=colors[14],size=18,rubber=36,effect='',mirror='Off',stamp='',shape='',caption='',redo=[],gesture,selection,timer,playing=0
 const mergeTools=new Set([...softTools,'Lava','Water','Fire','Frost','Neon','Hollow','3D Tube','Candy','Galaxy'])
 const media=['Crayons','Markers','Colored Pencils','Brushes','Colored Pens',...Object.keys(extraArt).filter(name=>!Object.values(penEffects).includes(name))]
 // Clear and Replace are undoable during editing, but earlier pages are
 // never needed to render the current sheet or save the current picture.
 function pageOps(ops){
  let i=ops.length-1
  while(i>=0&&ops[i].kind!=='scene'&&ops[i].kind!=='clear')i--
  if(i<0)return ops
  const first=ops[i].kind==='clear'?i+1:i
  return first?ops.slice(first):ops
 }
 function pageOnly(d){
  if(!d)return d
  const ops=pageOps(d.ops)
  return ops===d.ops?d:{...d,ops}
 }
 function nextItemId(){
  let id=doc.ops.length+1
  for(const op of doc.ops)if(op.kind==='item'&&op.id>=id)id=op.id+1
  return id
 }

 function note(text){
  const n=$('draw-note');clearTimeout(timer);n.hidden=false;n.textContent=text
  timer=setTimeout(()=>n.hidden=true,2100)
 }
 function make(label,fn,host=panel,cls=''){
  const b=document.createElement('button');b.textContent=label;b.className=cls;b.onclick=fn;host.append(b);return b
 }
 let shelfObserver
 function close(){shelfObserver?.disconnect();shelfObserver=null;panel.hidden=true;panel.classList.remove('size-panel','thickness-panel');button('size').setAttribute('aria-expanded','false');panel.replaceChildren()}
 function menu(title,bottom=false){
  close();panel.classList.toggle('bottom',bottom);panel.hidden=false
  const h=document.createElement('h3');h.textContent=title;panel.append(h)
  make('✕',()=>{close();if(selection)finishSelection(true)},panel,'dismiss').setAttribute('aria-label','Close')
 }
 function options(){
  const box=document.createElement('div');box.className='options';panel.append(box);return box
 }
 function list(title,items,fn,bottom=false){
  menu(title,bottom);const box=options()
  items.forEach(item=>make(item,()=>{close();fn(item)},box))
 }
 function rgb(hex){return [1,3,5].map(n=>parseInt(hex.slice(n,n+2),16))}
 function hex(values){return '#'+Array.from(values).slice(0,3).map(v=>Math.round(v).toString(16).padStart(2,'0')).join('')}
 function hsv(h,s,v){
  const f=n=>{const k=(n+h/60)%6;return v*(1-s*Math.max(0,Math.min(k,4-k,1)))*255}
  return hex([f(5),f(3),f(1)])
 }
 function active(){
  root.style.setProperty('--ink',ink)
  for(const b of root.querySelectorAll('.draw-header button')){
   const id=b.dataset.act
   b.setAttribute('aria-pressed',String(id===tool||id==='stickers'&&tool==='moveItem'||id==='effects'&&mirror!=='Off'||id==='colors'&&tool==='match'))
  }
  button('undo').disabled=!doc?.ops.length;button('redo').disabled=!redo.length
  const filling=tool==='fill'
  button('size').hidden=filling&&!selected
  button('fill').hidden=!design
  button('fill').setAttribute('aria-pressed',String(filling))
  if(!design&&filling!==(tray.dataset.type==='Fill'))paintTray()
  updateSize()
 }
 function choose(next,tip){
  close();selection=null;tool=next;active();if(tip)note(tip)
 }
 function color(c){
  setPan(false);ink=c
  if(design)design={...design,inks:[design.inks[0],c,design.inks[2]]}
  if(tool==='text')lettering.color=c
  data.recent=[c,...data.recent.filter(x=>x!==c)].slice(0,12)
  data.ink=c
  if(tool==='match'||tool==='erase'||tool==='lasso'||tool==='moveItem')tool='pen'
  close();paintTray();active()
 }
// Sample each source only once. All tray buttons use small, reusable bitmaps.
 const palettes=new Map(),sources=new Map()
 function toolSource(type){
  if(sources.has(type))return sources.get(type)
  const brush=type===3
  const source=new Image()
  const ready=new Promise(resolve=>{
   source.onload=()=>{
    const [x,y,w,h]=brush?[190,805,61,136]:[255,813,64,112]
    const scratch=document.createElement('canvas')
    scratch.width=w;scratch.height=h
    const t=scratch.getContext('2d',{willReadFrequently:true})
    t.translate(-x,-y)
    t.clip(new Path2D($(brush?'brush-body':'wax-tip').querySelector('path').getAttribute('d')))
    t.drawImage(source,x,y,w,h,x,y,w,h)
    const paint=new Path2D($('wet-paint').querySelector('path').getAttribute('d'))
    try{
     const original=t.getImageData(0,0,w,h)
     const mask=new Uint8Array(w*h)
     for(let i=0;i<mask.length;i++)mask[i]=!brush||t.isPointInPath(paint,i%w,Math.floor(i/w))
     resolve({original,mask})
    }catch{resolve(null)}
   }
   source.onerror=()=>resolve(null)
   source.src=$(brush?'tray-brush':'tray-crayon').getAttribute('data-src')
  })
  sources.set(type,ready)
  return ready
 }
 function illustratedTool(b,type,c){
  const pic=document.createElement('canvas')
  pic.className='tray-detail'
  pic.width=type===3?61:64;pic.height=type===3?136:112
  pic.setAttribute('aria-hidden','true')
  pic.style.setProperty('--swatch',c)
  b.append(pic)
  toolSource(type).then(src=>{
   if(!src)return
   const {original,mask}=src,[r,g,blue]=rgb(c)
   const t=pic.getContext('2d'),out=t.createImageData(pic.width,pic.height)
   out.data.set(original.data)
   const a=out.data
   for(let i=0,j=0;i<a.length;i+=4,j++){
    if(!a[i+3]||!mask[j])continue
    const shine=a[i+1],tone=(a[i]-shine)/255
    a[i]=shine+tone*r;a[i+1]=shine+tone*g;a[i+2]=shine+tone*blue
   }
   t.putImageData(out,0,0)
   pic.classList.add('ready')
  })
 }
 function toolPicture(b,name,c,preview=false){
   if(name==='Fill'){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 100 123')
    svg.setAttribute('aria-hidden','true')
    svg.style.color=c
    const use=document.createElementNS(svg.namespaceURI,'use')
    use.setAttribute('href','#pail')
    svg.append(use);b.append(svg)
    return
   }
   const type=media.indexOf(name)
   if(type===0||type===3){
    illustratedTool(b,type,c)
    b.classList.add('painted-tool')
    return
   }

   if(magicSpacing[name]||magicArt[name]||penEffects[name]){b.classList.add('painted-tool');b.append(extraIcon(penEffects[name]||name,c,preview));return}
   if(extraArt[name]){b.classList.add('painted-tool');b.append(extraIcon(name,c,preview));return}
   if(name==='Colored Pens'){
    b.innerHTML=`<svg viewBox="0 0 40 80" preserveAspectRatio="xMidYMax meet" fill="${c}" stroke="#152342" stroke-width="1.2">
     <circle cx="20" cy="4" r="3"/>
     <path fill="#b2c4dc" d="M17 6H23L30 29H10Z"/>
     <path fill="white" stroke="none" d="M18 7H20L18 28H13Z"/>
     <path d="M8 81V33Q8 26 13 25H27Q32 26 32 33V81Z"/>
     <path fill="#0003" stroke="none" d="M24 26Q29 30 27 81H32V32Q31 26 24 26"/>
     <path stroke="#0005" d="M9 34H31M9 39H31M9 44H31M9 49H31"/>
     <rect x="7" y="53" width="26" height="6" rx="2" fill="#d9e6fc"/>
     <path stroke="white" opacity=".7" stroke-width="3" stroke-linecap="round" d="M14 30V50M14 56V80"/>
    </svg>`.replace(/>\s+</g,"><")
    return
   }
   const body=[
    null,
    '<path d="M12 37V15L27 5V37Z"/><rect x="5" y="30" width="30" height="58" rx="5"/><path d="M6 44H34V74H6Z" fill="white"/>',
    '<path d="M6 81V37L20 3L34 37V81Z"/><path fill="#ffe0b2" d="M6 37L15 15H25L34 37L26 33L20 38L14 33Z"/>',
    null
   ][type]
   b.innerHTML='<svg viewBox="0 0 40 80" preserveAspectRatio="none" fill="'+c+'" stroke="#0004" stroke-width="1.5">'+body+'<path d="M13 37L18 18M12 50V79" stroke="#fff9" stroke-width="3" stroke-linecap="round"/></svg>'
 }
 const toolCards=new Map()
 function updateSize(){
  if(selected){
   const b=button('size')
   b.textContent='Size'
   b.setAttribute('aria-label','Item size')
   return
  }
  const b=button('size'),value=tool==='erase'?rubber:tool==='stickers'?stickerSize:size
  b.innerHTML='<i></i><span>'+value+'</span>'
  b.style.setProperty('--diameter',(5+value*.36)+'px')
  b.setAttribute('aria-label',(tool==='erase'?'Eraser size ':tool==='stickers'?'Sticker size ':'Stroke size ')+value)
 }
 function sizePicker(){
  if(panel.classList.contains('size-panel')&&!panel.classList.contains('thickness-panel'))return close()
  if(selected){
   menu('Item size',true);panel.classList.add('size-panel')
   const slider=document.createElement('input'),unit=Math.min(doc.w,doc.h)/100
   slider.type='range';slider.min=3;slider.max=Math.max(150,Math.ceil(selected.size/unit));slider.value=selected.size/unit
   slider.setAttribute('aria-label','Item size');panel.append(slider)
   const original=selected
   slider.oninput=()=>{if(!under)prepareDrag();selected=resizeItem(original,slider.value*unit);previewItem()}
   slider.onchange=()=>{if(selected)revise({})}
   return
  }
  const erase=tool==='erase',title=erase?'Eraser size':tool==='stickers'?'Sticker size':'Stroke size'
  menu(title,true)
  panel.classList.add('size-panel')
  button('size').setAttribute('aria-expanded','true')
  const row=document.createElement('div'),preview=document.createElement('i'),slider=document.createElement('input')
  slider.type='range';slider.min=1;slider.max=60;slider.step=1;slider.value=erase?rubber:tool==='stickers'?stickerSize:size
  slider.setAttribute('aria-label',title)
  row.append(preview,slider);panel.append(row)
  slider.oninput=()=>{
   const n=Number(slider.value)
   if(erase)rubber=n;else if(tool==='stickers')stickerSize=n;else size=n
   preview.style.width=n+'px'
   preview.style.background=erase?'white':ink
   panel.querySelector('h3').textContent=title+' '+n
   updateSize()
  }
  slider.oninput()
 }
 const mixIndex=Object.fromEntries(Object.keys(mixtures).map(k=>[k,0]))
 const collapsed=new Set()
 let strength=2
 const designs=createDesigns()
 let design=null
 function selectDesign(name){
  const inks=designs.schemes(name)[0].slice(1)
  design={name,inks,period:['Wood Grain','Marble','Grass','Water Ripples','Stucco','Roof Shingles'].includes(name)?160:80,angle:0}
  effect='';instrument='Crayons'
  choose(tool==='fill'?'fill':'pen','Paint with '+name+' or tap Fill')
  paintTray()
 }
 function designPicker(){
  const host=document.createElement('div')
  host.className='magic-book design-book';panel.append(host)
  for(const [group,names] of Object.entries(designs.groups)){
   const section=document.createElement('details'),summary=document.createElement('summary')
   const grid=document.createElement('div')
   grid.className='tool-grid magic-grid'
   summary.textContent=group
   section.append(summary,grid);host.append(section)
   const id='design-'+group
   section.open=!collapsed.has(id)
   section.ontoggle=()=>section.open?collapsed.delete(id):collapsed.add(id)
   for(const name of names){
    let card=toolCards.get(id+name)
    if(!card){
     card=make('',()=>selectDesign(name),grid)
     const colors=designs.schemes(name)[0].slice(1)
     card.append(designs.sample({name,inks:colors,period:122,angle:0},false,true))
     const label=document.createElement('span');label.textContent=name;card.append(label)
     toolCards.set(id+name,card)
    }
    grid.append(card);card.setAttribute('aria-pressed',String(name===design?.name))
   }
  }
  panel.scrollTop=0
 }
 function designSettings(){
  menu(design.name,true)
  const spec={...design,inks:design.inks.slice()}
  const box=options();box.classList.add('design-settings')
  const sample=document.createElement('div');box.append(sample)
  function refresh(){sample.replaceChildren(designs.sample(spec))}
  const row=document.createElement('div');box.append(row)
  spec.inks.forEach((color,i)=>{
   const input=document.createElement('input')
   input.type='color';input.value=color;input.setAttribute('aria-label','Pattern color '+(i+1))
   input.oninput=()=>{spec.inks[i]=input.value;refresh()};row.append(input)
  })
  for(const [key,title,min,max,step] of [['period','Pattern Size',25,180,5],['angle','Rotate',0,360,15]]){
   const label=document.createElement('label'),text=document.createElement('span'),slider=document.createElement('input')
   slider.type='range';slider.min=min;slider.max=max;slider.step=step;slider.value=spec[key]
   slider.setAttribute('aria-label',title)
   slider.oninput=()=>{
    spec[key]=Number(slider.value)
    text.textContent=title+' '+(key==='angle'?spec[key]+String.fromCharCode(176):Math.round(spec[key]*1.25)+'%')
    refresh()
   }
   label.append(text,slider);box.append(label);slider.oninput()
  }
  make('Apply',()=>{design=spec;choose(tool==='fill'?'fill':'pen');paintTray()},box,'primary')
 }
 function designTray(){
  const toggle=button('tools'),name=design.name
  toggle.classList.remove('magic-active')
  const fill=button('fill')
  fill.replaceChildren()
  toolPicture(fill,'Fill',design.inks[1])
  fill.append('Fill')
  toggle.dataset.current='design'
  toggle.setAttribute('aria-label','Designs, '+name)
  toggle.replaceChildren(designs.sample(design,true),name+' '+String.fromCharCode(8963))
  const pos=tray.dataset.type===name?tray.scrollLeft:0
  tray.dataset.type=name;tray.classList.remove('mixed-colors','warp-tray')
  tray.replaceChildren()
  const customize=make('Edit',designSettings,tray,'edit-print')
  customize.title='Custom colors, pattern size and rotation'
  customize.setAttribute('aria-label',customize.title)
  const choices=designs.schemes(name)
  if(!choices.some(p=>p.slice(1).join()===design.inks.join()))choices.unshift(['Custom',...design.inks])
  for(const [label,...inks] of choices){
   const b=make('',()=>{
    design={...design,inks}
    choose(tool==='fill'?'fill':'pen')
    for(const v of tray.children){
     if(v===customize)continue
     v.classList.toggle('current',v===b);v.setAttribute('aria-pressed',String(v===b))
    }
    fill.firstElementChild.style.color=inks[1]
    toggle.replaceChildren(designs.sample(design,true),name+' '+String.fromCharCode(8963))
   },tray,'roller-choice')
   const selected=inks.join()===design.inks.join()
   b.append(designs.sample({...design,inks},true))
   b.setAttribute('aria-label',name+' '+label);b.title=label
   b.classList.toggle('current',selected);b.setAttribute('aria-pressed',String(selected))
  }
  tray.scrollLeft=pos
 }
 // Store a small pattern recipe, never the rendered tile or painted bitmap.
 function printSpec(item){
  // The sheet center stays fixed relative to existing marks when a device rotates.
  doc.printUnit??=Math.max(.55,doc.w/1250)
  const period=design.period*doc.printUnit
  if(!item)return {...design,period,x:doc.w/2,y:doc.h/2}
  const k=item.art.w/item.size
  return {...design,period:period*k,aspect:item.art.h/(item.size*itemRatio(item)*k)}
 }
 function toolPicker(tabName=design?'Designs':effect?'Magic Tools':'Drawing Tools'){
  menu('Choose a Tool',true)
  const tabs=options()
  tabs.classList.add('utensil-tabs')
  for(const label of ['Drawing Tools','Magic Tools','Designs']){
   const tab=make(label,()=>toolPicker(label),tabs,label===tabName?'primary':'')
   tab.setAttribute('aria-pressed',String(label===tabName))
  }
  const more=make('More tools',()=>{
   const book=panel.querySelector('.magic-book')
   const bottom=book.scrollTop+book.clientHeight>=book.scrollHeight-3
   book.scrollTo({top:bottom?0:book.scrollTop+book.clientHeight*.87,behavior:'smooth'})
  },panel,'tool-more')
  function scrollLabel(){
   const book=panel.querySelector('.magic-book')
   if(!book||!more.isConnected)return
   more.hidden=book.scrollHeight<=book.clientHeight+3
   more.textContent=book.scrollTop+book.clientHeight>=book.scrollHeight-3?'Back to top':tabName==='Designs'?'More designs':'More tools'
  }
  function watchShelf(){
   const book=panel.querySelector('.magic-book')
   book.onscroll=scrollLabel
   book.addEventListener('toggle',scrollLabel,true)
   if(typeof ResizeObserver==='function'){
    shelfObserver=new ResizeObserver(scrollLabel);shelfObserver.observe(book)
   }
   scrollLabel()
  }
  if(tabName==='Designs'){designPicker();watchShelf();return}
  const magic=tabName==='Magic Tools'
  const host=document.createElement('div')
  host.className=magic?'magic-book':'magic-book drawing-book'
  if(magic){
   const bar=document.createElement('div')
   bar.className='merge-bar'
   const toggle=make('',()=>{data.mergePaint=data.mergePaint===false;refresh()},bar,'merge-toggle')
   const hint=document.createElement('span')
   hint.textContent=Array.from(mergeTools).join(', ')
   toggle.title=hint.textContent;tabs.append(bar)
   function refresh(){
    const on=data.mergePaint!==false
    toggle.textContent=on?'Merge On':'Merge Off'
    toggle.setAttribute('aria-pressed',String(on))
   }
   refresh()
  }
  panel.append(host)
  for(const [group,choices] of Object.entries(magic?magicGroups:{Drawing:['Fill',...media.slice(0,5)],'More Tools':media.slice(5)})){
   const grid=document.createElement('div')
   grid.className='tool-grid'
   {
    const section=document.createElement('details'),title=document.createElement('summary')
    title.textContent=group
    section.open=!collapsed.has(group)
    section.ontoggle=()=>section.open?collapsed.delete(group):collapsed.add(group)
    section.append(title,grid);host.append(section)
    grid.classList.add('magic-grid')
   }
   choices.forEach((name,index)=>{
   let card=toolCards.get(name)
   if(!card){
    if(name==='Fill'){
     card=make('',()=>{
      design=null
      if(effect)instrument='Crayons'
      effect=''
      choose('fill','Tap a closed area')
     },grid)
     toolPicture(card,name,ink)
    }else{
    card=make('',()=>{design=null;instrument=name;effect=magic?name:'';choose('pen');paintTray();if(name==='Portal')note('Draw a loop and lift your finger to open a portal');if(warps.has(name))note('Drag over a picture to '+(name==='Magnet'?'pull the colors':'twist the colors'))},grid)
    toolPicture(card,name,mixtures[name]?.[0][1]||penInks[name]||({Snake:'#24ab53',Water:'#008bef',Lightning:'#ffb200',Frost:'#24b9ea',Magnet:'#ec1339',Leaves:'#33b83e',Bubbles:'#14cfe5',Jewels:'#a534eb','Paw Prints':'#bc6431'})[name]||(magic?['#ee2781','#058ef5','#34bddd','#0971ea','#9a41db','#26af57'][index]:colors[[1,14,5,11,16,19,7,13,17,9][media.indexOf(name)]]),true)
    }
    card.firstElementChild.setAttribute('aria-hidden','true')
    const label=document.createElement('span')
    label.textContent=name
    card.append(label)
    toolCards.set(name,card)
   }
   if(name==='Fill')card.firstElementChild.style.color=ink
   card.setAttribute('aria-pressed',String(!design&&name===(tool==='fill'?'Fill':instrument)))
   grid.append(card)
  })
  }
  panel.scrollTop=0;watchShelf()
 }
 function paintTray(){
  tray.classList.toggle('design-tray',!!design)
  button('tools').classList.toggle('design-active',!!design)
  if(design)return designTray()
  const device=tool==='fill'?'Fill':instrument
  const type=tool==='fill'?'Fill':effect||media.indexOf(instrument)
  tray.classList.toggle('warp-tray',warps.has(effect))
  const blends=mixtures[effect],blend=blends?.[mixIndex[effect]]
  const swatch=blend?blend[1]:ink
  let palette=palettes.get(type)
  if(!palette){palette=new Map();palettes.set(type,palette)}
  const pos=tray.scrollLeft
  if(tray.dataset.type!==String(type)){
   tray.dataset.type=String(type)
   tray.replaceChildren(...palette.values())
  }
  const toggle=button('tools')
  if(toggle.dataset.current!==device+swatch){
   toggle.dataset.current=device+swatch
   toggle.replaceChildren()
   toolPicture(toggle,device,swatch)
   toggle.append((device==='Fill'?'Fill':effect||extraArt[instrument]?.[0]||['Crayons','Markers','Pencils','Brushes','Pens'][type])+' '+String.fromCharCode(8963))
   toggle.setAttribute('aria-label',(effect?'Magic Tools, ':'Drawing Tools, ')+device)
  }
  toggle.classList.toggle('magic-active',!!effect)
  tray.classList.toggle('mixed-colors',!!blends)
  if(warps.has(effect)){
   if(!palette.size)['Gentle','Medium','Strong'].forEach((label,i)=>{
    const b=make(label,()=>{strength=i+1;choose('pen');paintTray()},tray)
    palette.set(i+1,b)
   })
   for(const [level,b] of palette)b.setAttribute('aria-pressed',String(strength===level))
   tray.scrollLeft=0
   return
  }
  if(blends){
   const name=effect
   blends.forEach(([label,...inks],index)=>{
    let b=palette.get(label)
    if(!b){
     b=make('',()=>{mixIndex[name]=index;choose('pen');paintTray()},tray)
     b.title=label; b.setAttribute('aria-label',name+' '+label)
     toolPicture(b,name,inks[0])
     b.style.setProperty('--blend','linear-gradient(90deg,'+inks.join(',')+')')
     palette.set(label,b)
    }
    b.classList.toggle('current',index===mixIndex[name])
   })
   if(pos!==undefined&&tray.dataset.blend!==name)tray.scrollLeft=0
   tray.dataset.blend=name
   return
  }
  delete tray.dataset.blend
  const previous=tray.querySelector('.current')
  if(previous){previous.classList.remove('current');previous.removeAttribute('aria-current')}
  for(const [code,node] of palette){
   if(!colors.includes(code)&&code!==ink){node.remove();palette.delete(code)}
  }
  for(const c of colors.includes(ink)?colors:[ink,...colors]){
   if(palette.has(c))continue
   const b=make('',()=>color(c),tray)
   palette.set(c,b)
   if(!colors.includes(c))tray.prepend(b)
   b.setAttribute('aria-label',device+' '+c)
   toolPicture(b,device,c)
  }
  palette.get(ink).classList.add('current')
  palette.get(ink).setAttribute('aria-current','true')
  tray.scrollLeft=pos
  const sel=tray.querySelector('.current')
  if(sel&&(sel.offsetLeft<tray.scrollLeft||sel.offsetLeft+sel.offsetWidth>tray.scrollLeft+tray.clientWidth))tray.scrollLeft=sel.offsetLeft-tray.clientWidth/2
 }
 tray.onwheel=e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();tray.scrollLeft+=e.deltaY}}
 function colorMenu(tab='Color Wheel'){
  menu('Colors')
  const nav=options()
  for(const name of ['Color Wheel','Color Match','Recent Colors','Favorites']){
   make(name,()=>name==='Color Match'?choose('match','Tap a color on the drawing'):colorMenu(name),nav,name===tab?'primary':'')
  }
  if(tab!=='Color Wheel'){
   const values=tab==='Favorites'?data.favorites:data.recent,box=options()
   if(!values.length)box.textContent=tab==='Favorites'?'Tap ☆ on the wheel to save a favorite.':'Choose a color to see it here.'
   values.forEach(c=>{const b=make('',()=>color(c),box,'chip');b.style.background=c;b.setAttribute('aria-label',c)})
   return
  }
  const disc=document.createElement('div'),dot=document.createElement('i')
  disc.className='hue-disc';disc.append(dot);panel.append(disc)
  const value=document.createElement('input');value.type='range';value.min=0;value.max=100;value.setAttribute('aria-label','Brightness');panel.append(value)
  const row=options(),sample=document.createElement('input');sample.type='color';sample.setAttribute('aria-label','Custom color');sample.value=ink;row.append(sample)
  const star=make('',()=>{
   const c=sample.value
   data.favorites=data.favorites.includes(c)?data.favorites.filter(x=>x!==c):[c,...data.favorites]
   refresh()
  },row)
  make('Use Color',()=>color(sample.value),row,'primary')
  let hue,sat
  function refresh(){
   star.textContent=data.favorites.includes(sample.value)?'★ Saved':'☆ Favorite'
   dot.style.left=(50+49*sat*Math.sin(hue*Math.PI/180))+'%'
   dot.style.top=(50-49*sat*Math.cos(hue*Math.PI/180))+'%'
   dot.style.background=sample.value
   disc.style.boxShadow='inset 0 0 0 500px rgba(0,0,0,'+(1-value.value/100)+')'
  }
  sample.oninput=()=>{
   const [r,g,b]=rgb(sample.value),max=Math.max(r,g,b),d=max-Math.min(r,g,b)
   hue=d?(360+60*(max===r?(g-b)/d:max===g?2+(b-r)/d:4+(r-g)/d))%360:0
   sat=max?d/max:0;value.value=Math.round(max/2.55);refresh()
  }
  sample.oninput()
  value.oninput=()=>{sample.value=hsv(hue,sat,value.value/100);refresh()}
  function pick(e){
   const rect=disc.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width-.5,y=(e.clientY-rect.top)/rect.height-.5
   hue=(Math.atan2(x,-y)*180/Math.PI+360)%360;sat=Math.min(1,Math.hypot(x,y)*2)
   if(+value.value===0)value.value=100
   value.oninput()
  }
  disc.onpointerdown=e=>{disc.setPointerCapture(e.pointerId);pick(e)}
  disc.onpointermove=e=>{if(disc.hasPointerCapture(e.pointerId))pick(e)}
 }
 function blank(c){
  sceneInk.delete(c)
  designAreas.delete(c)
  c.fillStyle='white';c.fillRect(0,0,c.canvas.width,c.canvas.height)
 }
 // Keep pattern identity separate from the displayed colors. The map is
 // transient: undo, resize and replay rebuild it from the same drawing steps.
 const designAreas=new WeakMap()
 function designArea(c){
  if(!designAreas.has(c))designAreas.set(c,{keys:new Map(),pending:[]})
  return designAreas.get(c)
 }
 function designId(area,spec){
  if(!spec||typeof spec!=='object')return 0
  const key=JSON.stringify([spec.name,spec.inks,spec.period,spec.angle,spec.x,spec.y,spec.aspect])
  if(!area.keys.has(key))area.keys.set(key,area.keys.size+1)
  return area.keys.get(key)
 }
 function isMagicPaint(op){
  return op.kind==='pen'&&op.effect&&!op.design&&!warps.has(op.effect)
 }
 function trackMark(c,op){
  if(op.kind==='fill'||op.kind==='scene'||op.kind==='clear')return
  const area=op.design||isMagicPaint(op)?designArea(c):designAreas.get(c)
  if(area)area.pending.push(op)
 }
 // Brush movement only queues a reference. Rasterize pending strokes once,
 // on the next bucket tap, using the same stroke widths, clips and mirrors.
 function updateDesignAreas(area,w,h,replaceMagic){
  for(const op of area.pending)if(op.design)designId(area,op.design)
  const magic=replaceMagic&&area.pending.some(isMagicPaint)?designId(area,{name:'@magic'}):0
  area.ids??=new Uint8Array(w*h)
  if(area.keys.size>255&&area.ids.BYTES_PER_ELEMENT===1)area.ids=new Uint16Array(area.ids)
  const ids=area.ids
  if(!area.pending.length)return ids
  const tile=document.createElement('canvas')
  tile.width=w;tile.height=h
  try{
   const t=tile.getContext('2d',{willReadFrequently:true})
   // Keep the temporary pixel copies small on tablets.
   const rows=Math.min(h,96),image=t.createImageData(w,rows),bytes=image.data
   function loadIds(){
    for(let y=0;y<h;y+=rows){
     const end=Math.min(ids.length,(y+rows)*w)
     for(let i=y*w,j=0;i<end;i++,j+=4){
      bytes[j]=ids[i]&255;bytes[j+1]=ids[i]>>8;bytes[j+3]=255
     }
     t.putImageData(image,0,y)
    }
   }
   function readIds(coverage){
    for(let y=0;y<h;y+=rows){
     const out=t.getImageData(0,y,w,Math.min(rows,h-y)).data
     for(let i=y*w,j=0;j<out.length;i++,j+=4){
      if(coverage){
       if(out[j+3])ids[i]=magic
      }else ids[i]=out[j+3]===255&&!out[j+2]?out[j]|(out[j+1]<<8):0
     }
    }
   }
   // Reuse the same temporary surface. Only the coverage of Magic paint
   // matters to Fill, never the individual stripes, glints or droplets.
   let coverage=null
   for(let i=0;i<area.pending.length;i++){
    const op=area.pending[i],next=!!magic&&!!isMagicPaint(op)
    if(next!==coverage){
     if(coverage!==null)readIds(coverage)
     coverage=next
     if(coverage)t.clearRect(0,0,w,h)
     else loadIds()
    }
    if(coverage){
     if(mergedOp(op)){
      while(samePaint(op,area.pending[i+1]))i++
      mergePaint(t,area.pending,i)
     }else apply(t,op)
     continue
    }
    t.save()
    if(op.kind==='pen'&&op.design){
     const id=designId(area,op.design)
     if(op.inside)t.clip(insidePath(op.inside))
     printStroke(t,op,0,op.pts.length,'rgb('+(id&255)+','+(id>>8)+',0)')
    }else{
     // Normal paint covers a design without becoming part of it.
     if(op.kind!=='select')t.globalCompositeOperation='destination-out'
     apply(t,op)
    }
    t.restore()
   }
   readIds(coverage)
   area.pending.length=0
   return ids
  }finally{tile.width=tile.height=1}
 }
 // Trace the connected interior separately from its antialiased border.
 // Border pixels never seed more spans, even on a one-pixel divider.
 function bucketRegion(img,w,h,start,wall,outline,ids,replacement=0){
  const bytes=img.data,pixels=new Uint32Array(bytes.buffer,bytes.byteOffset,w*h)
  const old=pixels[start],r=bytes[4*start],g=bytes[4*start+1],b=bytes[4*start+2]
  const mask=new Uint8Array(w*h),stack=[start],path=new Path2D(),edges=[]
  let x0=w,y0=h,x1=0,y1=0
  const target=ids?.[start]||0
  function match(i){
   return !mask[i]&&!wall?.[i]&&!outline?.[i]&&
    (target?ids[i]===target:!ids?.[i]&&pixels[i]===old)
  }
  function mark(i,amount){
   const weight=Math.min(255,Math.round(amount*255))
   if(weight<=1||mask[i]>=weight)return
   if(!mask[i]){
    edges.push(i)
    const x=i%w,y=Math.floor(i/w)
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
   }
   mask[i]=weight
  }
  function border(i,step,room){
   if(room<1||mask[i]===1||target||ids?.[i])return
   // Book outlines are on a separate multiply layer. Paint just underneath.
   if(wall?.[i]){
    if(pixels[i]===old)mark(i,1)
    return
   }
   if(pixels[i]===old||bytes[4*i+3]!==255||bytes[4*start+3]!==255)return
   // Follow a short ramp toward the ink. Stop at its first crest, never
   // continue down the other side or interpolate between unrelated inks.
   const j=i*4,dr=bytes[j]-r,dg=bytes[j+1]-g,db=bytes[j+2]-b
   let last=i,norm=dr*dr+dg*dg+db*db
   for(let k=1;k<Math.min(room,5);k++){
    const at=i+step*k,p=4*at
    if(mask[at]===1||wall?.[at]||bytes[p+3]!==255)break
    const R=bytes[p]-r,G=bytes[p+1]-g,B=bytes[p+2]-b
    const mag=R*R+G*G+B*B
    if(mag<=norm)break
    const a=4*last,t=((bytes[a]-r)*R+(bytes[a+1]-g)*G+(bytes[a+2]-b)*B)/mag
    if(t<=0||norm-t*t*mag>100)break
    norm=mag;last=at
   }
   if(last===i||norm<144)return
   const p=4*last,R=bytes[p]-r,G=bytes[p+1]-g,B=bytes[p+2]-b
   for(let at=i;at!==last;at+=step){
    const q=4*at
    const coverage=((bytes[q]-r)*R+(bytes[q+1]-g)*G+(bytes[q+2]-b)*B)/norm
    if(coverage>0&&coverage<1)mark(at,1-coverage)
   }
  }
  while(stack.length){
   const seed=stack.pop()
   if(!match(seed))continue
   const row=Math.floor(seed/w),first=row*w,last=first+w-1
   let left=seed,right=seed
   while(left>first&&match(left-1))left--
   while(right<last&&match(right+1))right++
   mask.fill(1,left,right+1)
   if(ids)ids.fill(replacement,left,right+1)
   path.rect(left-first,row,right-left+1,1)
   border(left-1,-1,left-first);border(right+1,1,last-right)
   for(const offset of [-w,w]){
    if(left+offset<0||right+offset>=pixels.length)continue
    let open=false
    for(let j=left+offset;j<=right+offset;j++){
     const ok=match(j)
     if(ok&&!open)stack.push(j)
     if(!ok&&mask[j]!==1)border(j,offset,offset<0?row:h-1-row)
     open=ok
    }
   }
  }
  return {path,mask,edges,x0,y0,x1,y1}
 }
 // Classify only source artwork. Kids can still replace their own black fills.
 const sceneInk=new WeakMap(),stickerInk=new WeakMap(),sceneRegions=new WeakMap()
 function inkMask(data){
  const mask=new Uint8Array(data.length/4)
  for(let i=0;i<mask.length;i++){
   const j=4*i
   if(data[j+3]>64&&Math.max(data[j],data[j+1],data[j+2])<176)mask[i]=1
  }
  return mask
 }
 function stickerOutline(o){
  if(o.art.kind!=='stickers')return
  if(!stickerInk.has(o.art)){
   const tile=sprite({...o,fills:[]})
   if(!tile.width||!tile.height||o.art.flora&&!background(o.art.flora).naturalWidth)return
   stickerInk.set(o.art,inkMask(tile.getContext('2d').getImageData(0,0,tile.width,tile.height).data))
  }
  return stickerInk.get(o.art)
 }
 let bucketTile
 function flood(c,x,y,col,outline=sceneInk.get(c),replaceMagic=false){
  const {width:w,height:h}=c.canvas,start=y*w+x,wall=bookLayers.get(c)?.wall
  if(wall?.[start]||outline?.[start])return
  const solid=typeof col==='string'?rgb(col):null
  const area=solid?designAreas.get(c):designArea(c)
  const replacement=designId(area,col)
  const ids=area&&updateDesignAreas(area,w,h,replaceMagic)
  const img=c.getImageData(0,0,w,h),bytes=img.data,seed=4*start
  if(solid&&!ids?.[start]&&bytes[seed+3]===255&&solid.every((v,k)=>v===bytes[seed+k]))return
  const replacing=ids?.[start]
  const {path,mask,edges,x0,y0,x1,y1}=bucketRegion(img,w,h,start,wall,outline,ids,replacement)
  if(solid&&replacing&&!ids.some(Boolean))designAreas.delete(c)
  const paint=designs.paint(c,col)
  if(edges.length){
   const width=x1-x0+1,height=y1-y0+1
   let sample
   if(!solid){
    bucketTile??=document.createElement('canvas')
    bucketTile.width=width;bucketTile.height=height
    const t=bucketTile.getContext('2d',{willReadFrequently:true})
    t.translate(-x0,-y0);t.fillStyle=paint;t.fillRect(x0,y0,width,height)
    sample=t.getImageData(0,0,width,height).data
    // The pixel copy is independent. Don't retain a second full sheet between fills.
    bucketTile.width=bucketTile.height=1
   }
   // Replace only the old background contribution in each mixed pixel.
   for(const i of edges){
    const amount=mask[i]/255,at=4*((Math.floor(i/w)-y0)*width+i%w-x0)
    for(let k=0;k<3;k++)bytes[4*i+k]+=amount*((solid?solid[k]:sample[at+k])-bytes[seed+k])
   }
   c.putImageData(img,0,0,x0,y0,width,height)
  }
  c.fillStyle=paint;c.fill(path)
 }
 const sheets={trees:'stickers-trees.png',flowers:'stickers-flowers.png',weather:'stickers-weather.png'}
 const groups={
  trees:['Trees & Bushes',['Leafy tree','Bare tree','Tall fir','Small fir','Palm tree','Apple tree','Green bush','Flowering bush','Berry bush']],
  flowers:['Flowers & Plants',['Sunflower','Tulip','Daisy','Lavender','Rose','Hibiscus','Grass','Fern','Cactus']],
  animals:['Woodland Animals',['Rabbit','Squirrel','Chipmunk','Beaver','Groundhog','Porcupine','Bear','Deer','Moose']],
  marine:['Marine Animals',['Jumping Dolphin','Sea Turtle','Humpback Whale','Octopus','Clownfish','Seahorse','Crab','Reef Shark','Sea Star']],
  bugs:['Bugs',['Butterfly','Bumblebee','Ladybug','Dragonfly','Caterpillar','Grasshopper','Ant','Snail','Rhinoceros Beetle']],
  birds:['Birds',['Owl','Parrot','Toucan','Hummingbird','Penguin','Flamingo','Cardinal','Peacock','Bald Eagle']],
  safari:['Safari Animals',['Lion','Elephant','Giraffe','Zebra','Hippo','Rhino','Monkey','Cheetah','Meerkat']],
  farm:['Farm Animals',['Cow','Horse','Pig','Sheep','Goat','Hen','Duck','Donkey','Chick']],
  houses:['Houses',['Cottage','Farmhouse','Modern House','Victorian','Log Cabin','Beach House','Adobe House','A-Frame','Castle']],
  weather:['Sky & Weather',['Sun','Cloud','Storm cloud','Lightning','Raindrop','Raindrops','Snowflake','Snowflakes','Tornado']],
  more:['More',['🌈','🌟','🦋','🐱','🦖','🍓','🌻','🦄','🚀','⚽','💖','🐳']]
 }
 let lastGroup='trees',stickerSize=18,stampSheet=null
 const stickers=new Map()
 for(const key of [...Object.keys(sheets),'animals','marine','farm','safari','birds','bugs','houses'])groups[key][1].forEach((name,i)=>stickers.set(name,{key,i}))
 // Closed, layered paths keep every coloring region independent of the scene below.
 // Each house is built from closed white shapes. Draw foreground features last
 // so the scene and any wall seams cannot show through a door or window.
 function houseSticker(i,path){
  const box=(x,y,w,h)=>path('M'+x+' '+y+'h'+w+'v'+h+'h-'+w)
  const arch=(x,y,w,h)=>path('M'+x+' '+(y+h)+'V'+(y+w/2)+'a'+w/2+' '+w/2+' 0 0 1 '+w+' 0V'+(y+h))
  const round=(x,y,r)=>path('M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+2*r+' 0a'+r+' '+r+' 0 1 0 -'+2*r+' 0')
  function door(x,y,w,base,curved=false){
   if(curved)arch(x,y,w,base-y)
   else box(x,y,w,base-y)
   round(x+w-4.5,base-10,.75)
  }
  function windowAt(x,y,w,h){
   box(x,y,w,h)
   box(x,y,w/2,h)
  }
  function chimney(x,y){
   box(x,y+5,11,24)
   box(x-2,y,15,6)
  }
  switch(i){
   case 0: // Cottage with a sweeping roof and round attic window
    chimney(67,14)
    path('M13 50L50 16L87 50V89H13')
    path('M4 53Q28 39 42 14Q50 3 58 14Q72 39 96 53L82 53Q65 43 50 24Q35 43 18 53')
    round(50,42,7)
    windowAt(20,60,15,16);windowAt(65,60,15,16)
    door(41,56,18,89,true)
    path('M39 89H61L66 95H34')
    break
   case 1: // Farmhouse with gambrel roof and sheltered porch
    box(12,46,76,44)
    path('M5 45L17 20L50 7L83 20L95 45')
    path('M23 45V27L33 21L43 27V45')
    path('M57 45V27L67 21L77 27V45')
    box(10,86,80,7)
    windowAt(22,61,14,16);windowAt(64,61,14,16)
    door(42,60,16,86)
    box(12,54,6,32);box(82,54,6,32)
    path('M5 56L13 45H87L95 56')
    break
   case 2: // Modern home with cantilevered upper level and garage
    box(10,48,80,40)
    box(26,19,64,29)
    box(21,13,74,7)
    box(34,26,47,16)
    box(34,26,15,16);box(66,26,15,16)
    box(5,48,90,7)
    box(17,62,35,26);box(17,62,35,9)
    door(60,61,14,88)
    box(79,61,6,19)
    break
   case 3: // Victorian with a turret and bay window
    path('M10 90V41L38 13L66 41V90')
    path('M4 42L38 6L72 42H61L38 18L15 42')
    arch(31,29,14,17)
    box(10,51,51,6)
    door(37,62,16,90,true)
    box(16,64,13,16)
    path('M61 84V36H89V84')
    path('M54 37Q70 21 75 5Q80 21 96 37')
    arch(68,43,14,15)
    path('M61 63H89L95 71H55')
    path('M57 71H93V85L87 90H63L57 85')
    box(68,71,14,19)
    break
   case 4: // Log cabin
    chimney(18,13)
    path('M12 48L50 17L88 48')
    path('M4 43L50 9L96 43L91 48L50 21L9 48')
    round(50,36,6)
    for(let y=48;y<88;y+=10)path('M11 '+y+'H89a5 5 0 0 1 0 10H11a5 5 0 0 1 0 -10')
    windowAt(15,58,18,20);windowAt(67,58,18,20)
    door(40,58,20,88)
    break
   case 5: // Raised beach house with a central stair
    for(const x of [14,78])box(x,67,8,25)
    box(13,35,74,34)
    path('M4 36L27 13H73L96 36')
    round(50,25,6)
    windowAt(19,42,15,16);windowAt(66,42,15,16)
    door(42,41,16,69)
    box(7,68,86,6)
    path('M39 74H61L71 94H29')
    path('M36 80H64L67.5 87H32.5')
    break
   case 6: // Southwestern adobe with stepped parapets
    path('M9 49V39Q9 35 13 35H35V18H89V49')
    box(31,12,62,7)
    windowAt(43,26,16,15);windowAt(66,26,16,15)
    path('M5 87V49Q5 45 9 45H91Q95 45 95 49V87')
    arch(13,55,16,21);arch(71,55,16,21)
    arch(35,49,30,38);door(41,56,18,87,true)
    break
   case 7: // A-frame chalet
    chimney(67,24)
    path('M10 88L50 12L90 88')
    path('M3 88L46 8Q50 1 54 8L97 88H86L50 24L14 88')
    path('M38 57L50 34L62 57')
    box(29,57,42,6)
    door(42,68,16,88)
    path('M22 83L34 66V83')
    path('M78 83L66 66V83')
    break
   case 8: // Castle
    path('M22 91V37H42V44H47V37H53V44H58V37H78V91')
    for(const x of [10,68]){
     box(x,36,22,55)
     path('M'+(x-5)+' 37l16 -29l16 29')
     arch(x+5,46,12,18)
     box(x-3,83,28,8)
    }
    round(50,55,6)
    door(40,66,20,91,true)
    break
  }
 }
 function outlineSticker(c,label,x,y,side){
  const {key,i}=stickers.get(label)
  const scale=side*(label==='Small fir'?.63:1)/100
  c.save();c.translate(x,y);c.scale(scale,scale);c.translate(-50,-50)
  c.lineWidth=Math.max(2.25,1.55/scale);c.lineJoin='round'
  c.fillStyle='#fff';c.strokeStyle='#101018'
  function path(d){const p=new Path2D(d+' Z');c.fill(p);c.stroke(p)}
  function at(x,y,s,fn,angle=0){
   c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);c.lineWidth/=s;fn();c.restore()
  }
  function oval(x,y,w,h=w){
   c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.closePath();c.fill();c.stroke()
  }
  function around(n,fn){for(let j=0;j<n;j++)at(0,0,1,fn,j*Math.PI*2/n)}
  function bloom(n){
   around(n,()=>path('M0 0 C-7 -4 -13 -15 -6 -24 Q0 -30 6 -24 C13 -15 7 -4 0 0'))
   oval(0,0,10)
  }
  function leaves(){
   path('M50 89 Q21 90 12 60 Q41 58 50 89')
   path('M50 82 Q58 54 87 54 Q82 80 50 82')
   path('M46 94 L46 34 L54 34 L54 94')
  }
  function cloud(){path('M-32 15 C-52 14 -50 -10 -33 -11 Q-28 -30 -11 -24 C-1 -43 26 -34 26 -14 C48 -17 55 13 33 15')}
  function drop(){
   path('M0 -43 C-8 -25 -30 -4 -30 11 C-30 51 30 51 30 11 C30 -4 8 -25 0 -43')
   oval(-13,10,6,10)
  }
  function snow(){
   around(6,()=>path('M-4 -5 L-4 -21 L-14 -30 L-9 -35 L-4 -30 L-4 -43 L0 -47 L4 -43 L4 -30 L9 -35 L14 -30 L4 -21 L4 -5'))
   path('M0 -13 L12 -7 L12 7 L0 13 L-12 7 L-12 -7')
  }
  if(key==='houses'){
   c.lineWidth=Math.max(1.9,1.55/scale)
   houseSticker(i,path)
  }else if(key==='trees'){
   if(i===0||i===5){
    path('M35 94 Q45 85 43 65 L23 43 L44 54 L50 27 L56 53 L79 39 L57 67 Q55 83 66 94')
    path('M22 62 C0 67 0 38 14 36 Q9 15 32 17 C40 0 66 1 70 18 Q93 16 87 36 C106 47 86 72 69 61 Q48 77 22 62')
    path('M28 41 Q14 29 31 22 C36 3 65 2 70 22 Q87 31 72 42 Q60 49 50 40 Q39 49 28 41')
    if(i===5)for(const [a,b] of [[20,47],[42,27],[65,30],[55,56],[80,49]])oval(a,b,6)
   }else if(i===1){
    path('M32 94 Q43 82 41 61 L22 49 L6 46 L7 40 L20 42 L13 25 L19 22 L30 44 L43 51 L41 34 L24 16 L29 12 L41 23 L45 6 L51 7 L49 31 L55 41 L63 26 L65 10 L71 11 L70 23 L84 15 L87 21 L70 33 L60 52 L76 45 L87 32 L93 36 L81 51 L59 63 Q57 84 69 94')
    oval(50,75,4,7)
   }else if(i===2||i===3){
    path('M42 95 L43 66 L57 66 L58 95')
    for(const [a,b,w] of [[34,80,42],[19,60,34],[4,39,24]])path('M50 '+a+' Q'+(50+w*.48)+' '+(b-11)+' '+(50+w)+' '+b+' Q66 '+(b+5)+' 50 '+(b-2)+' Q34 '+(b+5)+' '+(50-w)+' '+b+' Q'+(50-w*.48)+' '+(b-11)+' 50 '+a)
   }else if(i===4){
    path('M28 94 Q46 66 44 32 L55 32 Q60 67 47 94')
    for(const angle of [-1.94,-1.14,-.32,.72,1.43,2.05])at(50,34,.78,()=>path('M0 0 Q-13 -30 10 -42 Q3 -28 10 -19 Q6 -5 0 0'),angle)
    oval(43,37,7);oval(56,39,7)
   }else{
    path('M16 74 Q-1 63 12 48 Q9 30 29 30 Q43 10 59 26 Q80 15 84 39 Q103 46 89 62 Q88 79 62 77 Q40 88 16 74')
    path('M15 74 Q4 54 27 54 Q36 38 53 53 Q75 38 85 64 Q82 82 57 77 Q34 86 15 74')
    if(i===7)for(const [a,b] of [[27,42],[61,37],[49,66]])at(a,b,.42,()=>bloom(5))
    if(i===8)for(const [a,b] of [[28,41],[66,38],[46,62]]){oval(a-5,b,5);oval(a+5,b,5);oval(a,b+8,5)}
   }
  }else if(key==='flowers'){
   if(i<6&&i!==3)leaves()
   if([0,2,5].includes(i))at(50,34,1.1,()=>bloom(i===0?12:i===2?8:5))
   if(i===1){
    path('M23 12 Q38 16 50 33 Q62 16 77 12 Q80 60 50 58 Q20 60 23 12')
    path('M32 30 L50 5 L68 30 L50 51')
    path('M23 12 Q48 22 60 56 Q20 66 23 12')
    path('M77 12 Q48 25 40 56 Q80 66 77 12')
   }
   if(i===3)for(const a of [-.43,.43,0])at(50,92,1,()=>{
    path('M-3 0 L-3 -55 L3 -55 L3 0')
    oval(0,-76,7,10)
    for(const b of [-65,-51]){oval(-6,b,6,9);oval(6,b,6,9)}
   },a)
   if(i===4){
    path('M50 59 Q12 53 20 28 Q17 11 38 13 Q50 1 65 13 Q85 10 82 30 Q86 55 50 59')
    oval(50,27,21,14);oval(50,25,10,6)
    path('M20 25 Q44 27 63 55 Q22 66 20 25')
    path('M82 21 Q54 26 34 55 Q80 66 82 21')
   }
   if(i===6)for(const a of [-1,1,-.55,.55,0])at(50,87,Math.abs(a)===1?.62:1,()=>path('M-6 0 Q-8 -43 7 -78 Q1 -46 7 0'),a)
   if(i===7){
    path('M47 95 L47 19 L53 19 L53 95')
    oval(50,17,8,13)
    for(const b of [34,51,68,85])for(const a of [-1,1])at(50,b,b===34?.72:1,()=>path('M0 0 Q-11 -25 0 -39 Q12 -19 0 0'),a*1.08)
   }
   if(i===8){
    path('M45 64 Q12 68 12 45 L12 31 C12 20 28 20 28 31 L28 44 Q28 50 45 48')
    path('M55 77 Q87 82 87 57 L87 43 C87 32 71 32 71 43 L71 54 Q71 62 55 60')
    path('M37 94 L37 22 C37 1 63 1 63 22 L63 94')
   }
  }else{
   if(i===0)at(50,50,1,()=>{around(10,()=>path('M-8 -24 Q-4 -32 0 -46 Q12 -34 8 -24'));oval(0,0,28)})
   if(i===1||i===2)at(50,57,1,()=>{cloud();at(1,i===2?13:7,i===2?.8:.54,cloud)})
   if(i===3){path('M47 5 L79 5 L56 40 L79 40 L23 95 L40 54 L20 54');path('M47 5 L79 5 L56 40 L29 40')}
   if(i===4)at(50,52,1,drop)
   if(i===5)for(const [a,b] of [[30,26],[70,26],[17,72],[50,72],[83,72]])at(a,b,.46,drop)
   if(i===6)at(50,50,1,snow)
   if(i===7)for(const [a,b] of [[50,27],[26,71],[74,71]])at(a,b,.48,()=>{around(6,()=>path('M-7 -12 L-7 -32 L0 -44 L7 -32 L7 -12'));oval(0,0,16)})
   if(i===8){
    path('M31 49 Q46 71 34 94 Q72 74 70 47')
    for(const [a,b,s] of [[49,61,.44],[53,49,.61],[45,36,.78],[50,22,1]])at(a,b,s,()=>oval(0,0,44,15),-.1)
    oval(50,21,27,6)
   }
  }
  c.restore()
 }
 function placeSticker(c,label,x,y,side){
  const {key,i}=stickers.get(label),img=background(key),cell=img.naturalWidth/3
  if(!cell)return
  const small=key==='trees'&&i===3
  const sx=i%3*cell,sy=Math.floor(i/3)*cell
  c.drawImage(img,sx,sy+(small?130:0),cell,cell-(small?150:0),x-side/2,y-side*(small?.32:.5),side,side*(small?.64:1))
 }
 const floraSources={animalsSimple:'stickers-animalsSimple.png',animalsDetailed:'stickers-animalsDetailed.png',woodland:'stickers-woodland.png',botanical:'stickers-botanical.png',
  marineSimple:'stickers-marineSimple.png',marineDetailed:'stickers-marineDetailed.png',
  bugsSimple:'stickers-bugsSimple.png',bugsDetailed:'stickers-bugsDetailed.png',
  birdsSimple:'stickers-birdsSimple.png',birdsDetailed:'stickers-birdsDetailed.png',
  safariSimple:'stickers-safariSimple.png',safariDetailed:'stickers-safariDetailed.png',
  farmSimple:'stickers-farmSimple.png',farmDetailed:'stickers-farmDetailed.png'}
 const floraBoxes={
  bugsSimple:[[36,61,418,398],[457,68,795,394],[854,91,1206,383],[26,468,418,805],[425,486,801,774],[836,467,1231,775],[35,899,401,1210],[439,890,793,1206],[846,849,1211,1230]],
  bugsDetailed:[[11,58,401,359],[452,43,811,380],[860,112,1228,370],[6,464,412,798],[427,475,807,756],[841,465,1243,777],[22,895,411,1210],[434,912,817,1182],[865,836,1223,1233]],
  birdsSimple:[[77,39,366,399],[452,43,799,394],[848,59,1217,391],[42,465,398,797],[467,453,773,803],[900,429,1168,819],[33,862,376,1221],[421,857,803,1230],[823,857,1241,1221]],
  birdsDetailed:[[89,17,338,399],[437,15,802,401],[884,44,1232,388],[41,438,391,812],[496,437,756,819],[906,425,1161,818],[32,859,369,1238],[427,859,824,1240],[838,853,1249,1210]],
  safariSimple:[[50,28,400,416],[430,53,816,414],[898,5,1199,419],[28,438,410,826],[436,450,793,822],[820,464,1249,821],[49,865,388,1246],[420,863,831,1244],[915,850,1196,1244]],
  safariDetailed:[[18,6,380,411],[409,10,889,410],[895,0,1202,419],[4,419,408,811],[409,430,780,809],[798,448,1254,797],[11,831,368,1241],[382,825,826,1240],[857,818,1145,1243]],
  farmSimple:[[19,15,413,406],[439,7,821,406],[851,69,1228,402],[18,437,387,817],[444,423,792,822],[876,436,1230,823],[37,857,372,1246],[435,829,811,1247],[883,859,1178,1241]],
  farmDetailed:[[7,7,421,399],[428,0,833,401],[852,72,1248,396],[13,428,411,815],[449,421,817,818],[872,426,1214,818],[16,848,394,1247],[422,819,818,1249],[914,872,1209,1247]],
  marineSimple:[[19,33,415,407],[422,80,812,379],[842,46,1240,395],[18,451,396,814],[425,476,828,790],[913,426,1170,835],[15,890,402,1229],[420,902,833,1201],[854,875,1238,1222]],
  marineDetailed:[[2,8,418,408],[419,90,834,379],[840,10,1253,398],[6,437,416,823],[420,475,827,760],[924,418,1161,830],[2,875,411,1227],[412,906,835,1169],[849,858,1243,1220]],
  animalsSimple:[[82,7,318,411],[461,53,800,409],[843,128,1232,393],[37,474,400,814],[490,451,733,808],[838,477,1234,803],[26,902,402,1239],[464,849,772,1244],[822,841,1223,1247]],
  animalsDetailed:[[87,7,330,395],[456,54,791,386],[837,118,1242,368],[27,468,420,803],[507,425,734,806],[832,454,1243,787],[8,885,384,1238],[443,838,778,1243],[831,833,1250,1248]],
  woodland:[[3,8,432,419],[445,7,847,416],[877,2,1234,424],[71,529,324,826],[378,431,803,843],[808,438,1251,841],[5,895,401,1245],[402,864,814,1252],[818,873,1249,1244]],
  botanical:[[42,0,405,423],[479,10,769,423],[852,1,1186,423],[70,428,357,841],[402,431,781,841],[831,435,1213,841],[12,866,397,1246],[429,861,814,1248],[878,847,1189,1250]]
 }
 const masksPrepared=true
 const floraTiles=new Map()
 function floraMask(data,w,h,sheet,index){
  // Expand the detailed porcupine ink by one pixel to close gaps between quills.
  if(sheet==='animalsDetailed'&&index===5){
   const ink=new Uint8Array(w*h),neighbors=[-w-1,-w,-w+1,-1,0,1,w-1,w,w+1]
   for(let i=w+1;i<ink.length-w-1;i++)if(data[4*i]<=205)
    for(const offset of neighbors)ink[i+offset]=1
   for(let i=w+1;i<ink.length-w-1;i++)if(ink[i])data[i*4]=0
  }
  // Remove only edge-connected paper. Enclosed white areas stay opaque.
  const n=w*h,q=new Int32Array(n),seen=new Uint8Array(n)
  let tail=0
  function visit(i){
   if(!seen[i]&&data[4*i]>205){seen[i]=1;q[tail++]=i}
  }
  for(let x=0;x<w;x++){visit(x);visit(n-w+x)}
  for(let y=0;y<n;y+=w){visit(y);visit(y+w-1)}
  for(let head=0;head<tail;head++){
   const i=q[head]
   if(i%w)visit(i-1)
   if(i%w<w-1)visit(i+1)
   if(i>=w)visit(i-w)
   if(i<n-w)visit(i+w)
  }
  for(let i=0;i<n;i++){
   const j=i*4,gray=data[j]
   data[j]=data[j+1]=data[j+2]=gray>205?255:0
   data[j+3]=seen[i]?0:255
  }
 }
 function floraTile(sheet,index){
  const id=sheet+index
  if(floraTiles.has(id))return floraTiles.get(id)
  const [l,t,r,b]=floraBoxes[sheet][index],w=r-l,h=b-t
  const tile=document.createElement('canvas')
  tile.width=w;tile.height=h
  const c=tile.getContext('2d',{willReadFrequently:true})
  c.drawImage(background(sheet),l,t,w,h,0,0,w,h)
  if(/^(marine|farm|safari|birds|bugs)/.test(sheet)){
   // Normalize the sprite once so paper grain cannot split a bucket fill.
   // Keep the transparent space between fins and tentacles clear.
   const pixels=c.getImageData(0,0,w,h),rgba=pixels.data
   for(let j=0;j<rgba.length;j+=4){
    rgba[j+3]=rgba[j+3]<160?0:255
    rgba[j]=rgba[j+1]=rgba[j+2]=rgba[j]>160?255:0
   }
   c.putImageData(pixels,0,0)
  }
  if(masksPrepared){floraTiles.set(id,tile);return tile}
  const pixels=c.getImageData(0,0,w,h)
  floraMask(pixels.data,w,h,sheet,index);c.putImageData(pixels,0,0)
  floraTiles.set(id,tile)
  return tile
 }
 function drawFlora(c,name,sheet,x,y,side){
  const tile=floraTile(sheet,stickers.get(name).i)
  const k=side*(name==='Small fir'?.60:.92)/Math.max(tile.width,tile.height)
  const w=tile.width*k,h=tile.height*k
  c.drawImage(tile,x-w/2,y-h/2,w,h)
 }

 const floraFor={animals:'animalsDetailed',marine:'marineDetailed',farm:'farmDetailed',bugs:'bugsDetailed',birds:'birdsDetailed',safari:'safariDetailed',trees:'woodland',flowers:'botanical'}
 const simpleSheets={animals:'animalsSimple',marine:'marineSimple',farm:'farmSimple',bugs:'bugsSimple',birds:'birdsSimple',safari:'safariSimple'}
 const animalIcons={bugs:'🐞',birds:'🐦',safari:'🦁',marine:'🐬',farm:'🐮'}
 const bugSizes=[.52,.4,.4,.5,.46,.5,.36,.46,.46]
 const birdSizes=[.55,.55,.55,.36,.6,.8,.42,.85,.9]
 const safariSizes=[.8,1,1,.85,.85,.95,.55,.75,.42]
 const farmSizes=[.95,.95,.68,.7,.7,.53,.5,.85,.38]
 function stickerPicker(key){
  lastGroup=key
  menu('Stickers')
  const move=make('Move',()=>choose('moveItem','Tap a sticker, shape or text'),panel,'primary')
  move.id='move-item'
  move.setAttribute('aria-pressed',String(tool==='moveItem'))
  const style=data.stickerStyle==='Detailed'?'Detailed':'Simple'
  const sheet=style==='Detailed'?floraFor[key]:simpleSheets[key]||null
  if(floraFor[key]){
   const toggle=options()
   toggle.classList.add('sticker-style')
   toggle.setAttribute('role','group')
   toggle.setAttribute('aria-label','Sticker detail')
   for(const label of ['Simple','Detailed']){
    const option=make(label,()=>{
     if(style===label)return
     data.stickerStyle=label
     stickerPicker(key)
     panel.querySelector('.sticker-style [aria-pressed=true]').focus({preventScroll:true})
    },toggle)
    option.setAttribute('aria-pressed',String(label===style))
   }
  }
  const tabs=options()
  tabs.classList.add('sticker-tabs')
  for(const [id,[title]] of Object.entries(groups)){
   const tab=make(title,()=>stickerPicker(id),tabs,id===key?'primary':'')
   if(animalIcons[id]){
    tab.setAttribute('aria-label',title)
    tab.prepend(animalIcons[id]+' ')
    if(session.voice)tab.append(session.voice(title))
   }
  }
  const grid=options()
  grid.classList.add('sticker-grid')

  groups[key][1].forEach(name=>{
   const b=make(name,()=>{stamp=name;stampSheet=sheet;choose('stickers','Tap to place')},grid)
   if(!stickers.has(name))return
   const pic=document.createElement('canvas')
   pic.width=pic.height=144;pic.setAttribute('aria-hidden','true')
   b.prepend(pic)
   if(animalIcons[key]&&session.voice){
    b.setAttribute('aria-label',name)
    b.append(session.voice(name))
   }
   if(!sheet){outlineSticker(pic.getContext('2d'),name,72,72,144);return}
   const image=background(sheet)
   const paint=()=>{drawFlora(pic.getContext('2d'),name,sheet,72,72,144);b.disabled=false}
   if(image.naturalWidth)paint()
   else{b.disabled=true;image.addEventListener('load',paint,{once:true})}
  })
  panel.scrollTop=0
 }
 const backgrounds={
  Forest:'scene-Forest.png',Fields:'scene-Fields.png',Mountains:'scene-Mountains.png',
  Beach:'scene-Beach.png',Space:'scene-Space.png',
  Underwater:'scene-Underwater.png',
  Castle:'scene-Castle.png',
  Desert:'scene-Desert.png',
  City:'scene-City.png',
  Dinosaurs:'scene-Dinosaurs.png',
  Winter:'scene-Winter.png'
 }
 const sceneThumbs={
  Forest:'scene-thumb-Forest.png',
  Fields:'scene-thumb-Fields.png',
  Mountains:'scene-thumb-Mountains.png',
  Beach:'scene-thumb-Beach.png',
  Space:'scene-thumb-Space.png',
  Underwater:'scene-thumb-Underwater.png',
  Castle:'scene-thumb-Castle.png',
  Desert:'scene-thumb-Desert.png',
  City:'scene-thumb-City.png',
  Dinosaurs:'scene-thumb-Dinosaurs.png',
  Winter:'scene-thumb-Winter.png'
 }
 const images=new Map()
 function background(name){
  if(images.has(name))return images.get(name)
  const img=new Image()
  images.set(name,img)
  img.src=backgrounds[name]||sheets[name]||floraSources[name]
  return img
 }
 function scenePicker(){
  menu('Choose a Scene')
  if(session.recover&&!doc.ops.length&&!redo.length){
   const label='Recover old drawing'
   const recover=make('\u{1F5BC} '+label,()=>{
    const owner=session
    try{
     const drawing=owner.recover()
     start({...owner,choices:data,drawing,recover:null})
    }catch(error){
     console.warn('[Free Draw] recovery failed',error)
     start({...owner,drawing:null})
     note('Could not open the old drawing. It is still on this device.')
    }
   },panel,'primary')
   recover.setAttribute('aria-label',label)
   if(session.voice)recover.append(session.voice(label))
  }
  const box=options()
  box.classList.add('scene-grid')
  for(const name of [...Object.keys(backgrounds),'Blank']){
   const set=()=>{close();commit({kind:'scene',name,illustrated:true});choose('pen')}
   const select=()=>{
    if(!card.isConnected||!panel.contains(card))return
    if(!pageOps(doc.ops).length)return set()
    menu('Replace the page?');make('Cancel',close);make('Replace',set,panel,'primary')
   }
   const card=make(name,()=>{
    if(name==='Blank')return select()
    // Decode only the chosen full-size scene. Keep the page intact if it fails.
    const full=background(name)
    if(full.naturalWidth)return select()
    card.disabled=true
    const finish=()=>{
     full.removeEventListener('load',finish)
     full.removeEventListener('error',finish)
     card.disabled=false
     if(full.naturalWidth)return select()
     images.delete(name)
     if(panel.contains(card))note('Could not load this scene. Tap to retry.')
    }
    if(full.complete)return finish()
    full.addEventListener('load',finish)
    full.addEventListener('error',finish)
   },box)
   if(name==='Blank')card.prepend(document.createElement('span'))
   else{
    const img=new Image()
    img.alt=''
    img.src=sceneThumbs[name]
    card.prepend(img)
   }
  }
 }
 let cachedScene=null
 function scene(c,name,op){
  blank(c)
  if(name==='Blank')return
  if(op.illustrated&&backgrounds[name]){
   const img=background(name)
   if(!img.naturalWidth)return
   const w=op.sceneW||c.canvas.width,h=op.sceneH||c.canvas.height
   const x=Math.round((c.canvas.width-w)/2),y=Math.round((c.canvas.height-h)/2)
   const sceneKey=[name,c.canvas.width,c.canvas.height,x,y,w,h].join('/')
   if(cachedScene?.key===sceneKey){sceneInk.set(c,cachedScene.outline);c.drawImage(cachedScene.canvas,0,0);return}
   c.drawImage(img,x,y,Math.round(w),Math.round(h))
   // Flatten near-white paper grain so the bucket can fill large open regions.
   const page=c.getImageData(0,0,c.canvas.width,c.canvas.height),pixels=new Uint32Array(page.data.buffer)
   for(let i=0;i<pixels.length;i++)if((pixels[i]&255)>220)pixels[i]=0xffffffff
   c.putImageData(page,0,0)
   const canvas=document.createElement('canvas')
   canvas.width=c.canvas.width;canvas.height=c.canvas.height
   canvas.getContext('2d').putImageData(page,0,0)
   const outline=inkMask(page.data)
   // Match the white paper used by the original color-tolerance scan.
   const wall=new Uint8Array(pixels.length)
   for(let i=0;i<wall.length;i++)wall[i]=pixels[i]===0xffffffff?0:1
   const frame=sceneFrame(op,page.width,page.height)
   sceneRegions.set(outline,{wall,frame,lookup:indexPaper(page.width,page.height,wall,frame)})
   cachedScene={key:sceneKey,canvas,outline}
   sceneInk.set(c,cachedScene.outline)
   return
  }
  c.save();c.scale(c.canvas.width/900,c.canvas.height/540)
  c.strokeStyle='#1b2843';c.fillStyle='white';c.lineWidth=4;c.lineJoin='round'
  function path(d){const p=new Path2D(d);c.fill(p);c.stroke(p)}
  function circle(x,y,r){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();c.stroke()}
  if(name==='Space'){
   circle(160,142,85);circle(719,379,127);circle(660,349,32);circle(770,424,43)
   path('M334 288Q375 92 573 60Q591 215 422 339Z M334 288L285 320L321 222L367 200 M422 339L403 394L493 331L493 273')
   circle(464,184,36)
   for(let i=0;i<12;i++){const x=35+(i*153)%830,y=34+(i*219)%470;path('M'+x+' '+y+'l8 16 18 3 -14 13 4 18 -16 -9 -16 9 4 -18 -14 -13 18 -3Z')}
  }else{
   circle(710,93,54)
   path('M86 116C17 107 69 42 112 67C130 5 209 14 213 67C269 43 304 107 244 116Z')
   if(name==='Mountains'){
    path('M0 310L250 107L364 218L530 35L900 310Z')
    path('M445 129L530 35L650 124L577 111L537 140L511 110Z')
   }
   path(name==='Beach'?'M0 240H900V540H0Z':'M0 302Q240 220 440 321Q650 234 900 290V540H0Z')
   path(name==='Beach'?'M0 330Q325 272 530 370T900 411V540H0Z':'M0 400Q350 267 900 392V540H0Z')
   if(name==='Forest'||name==='Mountains'){
    for(const x of [84,215,778,867]){
     const y=x===215||x===778?187:117
     path('M'+x+' '+y+'l-60 92 26 0 -52 80 74 0 0 58 24 0 0 -58 74 0 -52 -80 26 0Z')
    }
    path('M440 321Q700 358 354 540H612Q735 370 440 321Z')
   }
   if(name==='Fields')for(let i=0;i<5;i++){
    const x=85+180*i,y=372+54*(i%2)
    path('M'+x+' '+y+'v170')
    for(let n=0;n<6;n++)circle(x+34*Math.cos(n*Math.PI/3),y+34*Math.sin(n*Math.PI/3),18)
    circle(x,y,19)
   }
   if(name==='Beach')path('M126 422Q192 335 174 181L193 178Q222 308 175 422Z M180 179Q39 148 36 236Q55 167 180 179Q50 111 102 69Q173 96 180 179Q264 67 351 153Q251 139 180 179Q307 165 314 259Q245 192 180 179Z')
  }
  c.restore()
  sceneInk.set(c,inkMask(c.getImageData(0,0,c.canvas.width,c.canvas.height).data))
 }
 function outline(c,pts){
  c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath()
 }
 function extract(c,op){
  const tmp=document.createElement('canvas');tmp.width=c.canvas.width;tmp.height=c.canvas.height
  const t=tmp.getContext('2d');outline(t,op.pts);t.clip();t.drawImage(c.canvas,0,0)
  return tmp
 }
 function mirrored(c,op,fn){
  if(op.mirror==='Off'){c.save();fn();c.restore();return}
  const m=op.mirror,n=m==='Kaleidoscope'?8:m==='Four-way'?4:m==='Off'?1:2
  for(let i=0;i<n;i++){
   c.save()
   const w=c.canvas.width/2,h=c.canvas.height/2
   c.translate(w,h)
   if(n===8){c.rotate(Math.floor(i/2)*Math.PI/2);c.scale(i%2?-1:1,1)}
   else c.scale((m!=='Top / bottom'&&i%2)?-1:1,((m==='Top / bottom'&&i)||i>1)?-1:1)
   c.translate(-w,-h);fn();c.restore()
  }
 }
 // The two faces meet at narrow folds. Build closed satin bands instead of
 // drawing individual line segments, so the sheen bends with the material.
 function ribbonPalette(color){
  const ink=rgb(color)
  const mix=(target,t)=>hex(ink.map((v,i)=>v+(target[i]-v)*t))
  return [mix([25,6,49],.58),mix([27,5,51],.32),color,
   mix([255,255,255],.2),mix([255,255,255],.5),mix([255,255,255],.83)]
 }
 function ribbonBow(c,o){
  const colors=ribbonPalette(o.color)
  c.translate(...o.pts[0]);c.scale(o.size,o.size)
  c.lineJoin='round';c.lineWidth=.065;c.strokeStyle=colors[0]
  function piece(d,k,edge=true){
   const p=new Path2D(d);c.fillStyle=colors[k];c.fill(p);if(edge)c.stroke(p)
  }
  for(const sign of [-1,1]){
   c.save();c.scale(sign,1)
   piece('M0 0 Q.35 .7 1.33 1.04 L.75 1.13 L.68 1.58 Q.1 1.11 0 0Z',1)
   piece('M.16 .19 Q.47 .77 1.06 1.01 Q.49 .91 .16 .19Z',3,false)
   piece('M.05 0 C1.42 -1.55 1.64 -.93 1.53 .31 Q1.44 .97 .05 .17Z',2)
   piece('M.2 -.07 Q1.42 -1.33 1.34 -.56 Q1.17 -.91 .2 -.07Z',5,false)
   piece('M.19 .1 Q1.61 -.18 1.4 .36 Q1.22 .66 .19 .1Z',1)
   c.restore()
  }
  piece('M-.25 -.21 Q0 -.34 .25 -.21 L.28 .24 Q0 .37 -.28 .24Z',3)
  piece('M-.17 -.15 Q0 -.25 .13 -.14 L-.15 -.04Z',5,false)
 }
 function ribbonStrip(nodes,back,start,end,s){
  const sections=nodes.map(([x,y,d],i)=>{
   const prev=nodes[Math.max(0,i-1)],next=nodes[Math.min(nodes.length-1,i+1)]
   const angle=Math.atan2(next[1]-prev[1],next[0]-prev[0])
   const phase=(d/s+2.7)*Math.PI/6
   const width=s*(.075+.69*Math.abs(Math.sin(phase)))
   const drift=.29*s*Math.cos(phase)
   return t=>{
    const offset=drift+t*width,tip=(i===0&&start?1:i===nodes.length-1&&end?-1:0)
    const notch=tip*Math.min(s*.42,(nodes[nodes.length-1][2]-nodes[0][2])*.28)*(1-Math.abs(t))
    return [x-Math.sin(angle)*offset+Math.cos(angle)*notch,y+Math.cos(angle)*offset+Math.sin(angle)*notch]
   }
  })
  function band(lo,hi,shade){
   const p=new Path2D()
   function edge(points){
    for(let i=1;i<points.length-1;i++){
     const [x,y]=points[i],b=points[i+1]
     p.quadraticCurveTo(x,y,(x+b[0])/2,(y+b[1])/2)
    }
    p.lineTo(...points[points.length-1])
   }
   const first=sections[0],last=sections[sections.length-1]
   p.moveTo(...first(lo));edge(sections.map(f=>f(lo)))
   if(lo<0&&hi>0)p.lineTo(...last(0))
   p.lineTo(...last(hi));edge(sections.map(f=>f(hi)).reverse())
   if(lo<0&&hi>0)p.lineTo(...first(0))
   p.closePath()
   return [p,shade]
  }
  return [band(-1,1,0),band(-.93,.94,back?1:2),band(-.82,.51,back?2:3),
   band(-.7,-.36,back?3:4),band(-.64,-.54,back?4:5),band(.76,.84,back?2:4)]
 }
 function ribbonTrail(o){
  const [x,y]=o.pts[0]
  return {colors:ribbonPalette(o.color),pieces:[],nodes:[[x,y,0]],length:0,next:o.size*.22,fold:o.size*3.3,back:false,tip:null}
 }
 function extendRibbon(r,o,i){
  const [x,y]=o.pts[i],[a,b]=o.pts[i-1],s=o.size,len=Math.hypot(x-a,y-b)
  if(!len)return
  const total=r.length+len
  const sample=d=>[a+(x-a)*(d-r.length)/len,b+(y-b)*(d-r.length)/len,d]
  while(r.next<=total){
   const node=sample(r.next)
   r.nodes.push(node)
   if(r.next===r.fold){
    r.pieces.push(ribbonStrip(r.nodes,r.back,!r.pieces.length,false,s))
    r.nodes=[node];r.back=!r.back;r.fold+=s*6
   }
   r.next=Math.min(r.next+s*.22,r.fold)
  }
  r.length=total
  const tail=r.nodes.slice()
  if(total-tail[tail.length-1][2]>.001)tail.push([x,y,total])
  r.tip=tail.length>1?ribbonStrip(tail,r.back,!r.pieces.length,true,s):null
 }
 function drawRibbon(c,o,r){
  mirrored(c,o,()=>{
   if(r.length<o.size*.32){ribbonBow(c,o);return}
   function paint(piece){
    for(const [path,shade] of piece){c.fillStyle=r.colors[shade];c.fill(path)}
   }
   for(const piece of r.pieces)paint(piece)
   if(r.tip)paint(r.tip)
  })
 }


 // Keep the sugar stripes evenly spaced regardless of pointer event rate.
 function extendCandy(t,a,b,s){
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)
  if(!len)return
  const u=dx/len,v=dy/len,path=t.bands
  t.distance+=len
  for(;t.next<=len;t.next+=1.65*s){
   const x=a[0]+u*t.next,y=a[1]+v*t.next
   const at=(i,j)=>[x+s*(u*i-v*j),y+s*(v*i+u*j)]
   // Curl the edges around the tube and keep both tips within its round cap.
   function band(l,r){
    path.moveTo(...at(l-.19,-.62))
    path.quadraticCurveTo(...at(l+.27,-.12),...at(l+.19,.62))
    path.lineTo(...at(r+.19,.62))
    path.quadraticCurveTo(...at(r+.27,-.12),...at(r-.19,-.62))
    path.closePath()
   }
   band(-.22,.22)
   t.thin.moveTo(...at(-.56,-.43))
   t.thin.quadraticCurveTo(...at(-.26,-.1),...at(-.36,.52))
  }
  t.next-=len
 }
 function candySweet(c,p){
  c.rotate(-.32)
  function shape(d,color){
   c.fillStyle=color;c.fill(new Path2D(d))
  }
  for(const side of [-1,1]){
   c.save();c.scale(side,1)
   shape('M.54 0 L1.87 -.85 L1.78 -.36 L2.06 0 L1.78 .36 L1.87 .85 Z',p[0])
   shape('M.72 0 L1.75 -.7 L1.66 -.34 L1.93 0 L1.66 .34 L1.75 .7 Z',p[3])
   shape('M.76 0 L1.68 -.32 L1.91 0 L1.66 .32 Z',p[1])
   shape('M.96 -.12 L1.65 -.54 L1.59 -.34 Z',p[5])
   c.restore()
  }
  const ball=new Path2D('M-1 0 A1 1 0 1 0 1 0 A1 1 0 1 0 -1 0 Z')
  c.fillStyle=p[2];c.fill(ball)
  c.save();c.clip(ball)
  shape('M-1 -.85 Q-.05 -.7 -.52 1 L-.05 1 Q.33 -.84 -1 -1.2 Z M-.22 -1 Q1 -.55 .29 1 L.82 1 Q1.42 -.55 .19 -1 Z','#fff9eb')
  shape('M-1 -.1 Q-.3 1.36 1 -.27 L1 1 H-1 Z','#38034544')
  shape('M-.76 -.31 Q-.54 -.94 .08 -.78 Q-.38 -.56 -.55 -.25 Q-.75 -.1 -.76 -.31','#ffffffdf')
  c.restore();c.strokeStyle=p[0];c.lineWidth=.08;c.stroke(ball)
 }
 function drawCandy(c,o,line,t){
  const s=o.size,p=t.palette
  mirrored(c,o,()=>{
   c.save()
   if(t.distance<s*.24){
    c.translate(...o.pts[0]);c.scale(s,s);candySweet(c,p)
   }else{
    c.lineCap=c.lineJoin='round'
    function coat(width,color,path=line){
     c.strokeStyle=color;c.lineWidth=s*width;c.stroke(path)
    }
    coat(1.56,p[0]);coat(1.45,p[1]);coat(1.27,p[2])
    c.fillStyle='#fff9ef';c.fill(t.bands);coat(.085,'#fffaf4',t.thin)
    coat(.94,'#ffffff20');coat(.61,'#ffffff23')
    c.translate(-.13*s,-.2*s)
    coat(.19,'#ffffff52');coat(.078,'#ffffffac')
   }
   c.restore()
  })
 }
 // New trails share distance-based samples. Keep only geometry in the live
 // preview; a saved stroke is reconstructed from its points and palette.
 let starPath
 function getstarPath(){return starPath??=new Path2D('M0 -1 L.27 -.34 .96 -.31 .43 .13 .59 .82 0 .48 -.59 .82 -.43 .13 -.96 -.31 -.27 -.34Z')}
 let leafPath
 function getleafPath(){return leafPath??=new Path2D('M0 0 Q.12 -.76 .94 -.57 Q.87 .08 0 0Z')}
 let twistPath
 function gettwistPath(){return twistPath??=new Path2D('M-.56 -.37 Q-.36 -.72 .07 -.43 L.56 .37 Q.36 .72 -.07 .43 Z')}
 let threadPath
 function getthreadPath(){return threadPath??=new Path2D('M-.38 -.35 Q-.23 -.58 .04 -.17 L.32 .32')}
 function extraTrail(o){
  const [x,y]=o.pts[0]
  const step=motionSteps[o.effect]*o.size
  const trail={step,next:o.effect==='Snake'?step*.16:step,travel:0,
   nodes:[[x,y,0]],tip:[x,y,0],net:new Path2D(),links:new Map(o.links||[])}
  if(o.effect==='Rain'){
   trail.drops=[];trail.clusters=0;rainCluster(trail,o,x,y)
  }
  if(o.effect==='Electricity'){
   trail.charge=[x,y];trail.bolt=new Path2D();trail.forks=new Path2D();trail.hairs=new Path2D()
  }
  return trail
 }
 const webSources=new WeakMap()
 function linkWeb(t,o,x,y,n){
  const s=o.size
  let match=t.links.get(n)
  if(!match&&webSources.has(o)){
   let best=(5.6*s)**2
   const min=(.6*s)**2
   const consider=([a,b])=>{
    const dx=a-x,dy=b-y,range=dx*dx+dy*dy
    if(range>min&&range<best){best=range;match=[dx/s,dy/s]}
   }
   for(let j=n-7;j>=Math.max(0,n-120);j--)consider(t.nodes[j])
   for(const point of webSources.get(o))consider(point)
   if(match){t.links.set(n,match);o.links.push([n,match])}
  }
  if(match){
   const [dx,dy]=match
   t.net.moveTo(x,y)
   if(o.effect==='Electricity'){
    arcBranch(t.net,x,y,x+dx*s,y+dy*s,o.detailSeed,n*13,.29)
   }else{
    t.net.quadraticCurveTo(x+dx*s/2,y+(dy/2+.32)*s,x+dx*s,y+dy*s)
    if(t.freshNet){
     t.freshNet.moveTo(x,y)
     t.freshNet.quadraticCurveTo(x+dx*s/2,y+(dy/2+.32)*s,x+dx*s,y+dy*s)
    }
   }
  }
 }
 function extendExtra(t,o,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)
  if(!len)return
  const angle=Math.atan2(dy,dx)
  // Use a short chord to keep the nose steady on tiny changes in direction.
  const anchor=(o.snake||leadingPens.has(o.effect))&&t.nodes[t.nodes.length-2]
  t.tip=[...b,anchor&&Math.hypot(b[0]-anchor[0],b[1]-anchor[1])>.2*o.size?
   Math.atan2(b[1]-anchor[1],b[0]-anchor[0]):angle]
  if(!t.started){t.nodes[0][2]=angle;t.started=true}
  for(;t.next<=len;t.next+=t.step){
   const x=a[0]+dx*t.next/len,y=a[1]+dy*t.next/len
   if(o.effect==='Rain')rainCluster(t,o,x,y)
   if(o.effect==='Electricity')discharge(t,o,x,y,angle)
   if(o.effect==='Spiderweb'||o.effect==='Electricity')linkWeb(t,o,x,y,t.nodes.length)
   if(o.effect==='Snake'){
    const distance=(t.travel+t.next)/o.size
    t.nodes.push([x,y,angle,distance])
    t.step=.63*o.size*Math.min(1,.16+distance*.18)
   }else t.nodes.push([x,y,angle])
  }
  t.travel+=len
  t.next-=len
 }
 // Both rock fragments fit inside the stroke radius even on tight turns.
 let lavaRocks
 // Render each scale in the same mirror order for live drawing and replay.
 function snakeRange(c,o,t,from,to,head){
  const s=o.size,colors=t.palette??=ribbonPalette(o.color)
  for(let i=from;i<to;i++){
   const [x,y,angle,along=0]=t.nodes[i],left=t.travel/s-along
   if(left<.68)break
   const width=s*Math.min(1,.16+.18*along,.49+.18*left)
   mirrored(c,o,()=>{
    c.translate(x,y);c.rotate(angle);c.scale(width,width)
    c.beginPath();c.ellipse(0,0,.83,.96,0,0,Math.PI*2)
    c.fillStyle=colors[1];c.fill()
    magicMark(c,'Scales',colors,null,0)
   })
  }
  if(head)mirrored(c,o,()=>{
   const [x,y,angle]=t.tip
   c.translate(x,y);c.rotate(angle);c.scale(s,s)
   c.lineCap=c.lineJoin='round'
   snakeHead(c,colors)
  })
 }
 function closedPortal(t,s){
  const [x,y]=t.nodes[0]
  return t.travel>5*s&&Math.hypot(t.tip[0]-x,t.tip[1]-y)<1.6*s
 }
 function touchesRegions(regions,x,y,pad){
  if(!regions)return true
  for(const [l,t,w,h] of regions){
   if(x>=l-pad&&x<=l+w+pad&&y>=t-pad&&y<=t+h+pad)return true
  }
  return false
 }
 function drawStudioPen(c,o,line,t,regions,progress){
  const name=o.effect,s=o.size,p=t.palette??=ribbonPalette(o.color)
  const [dark,shade,ink,light,pale,ice]=p
  const [x,y,angle]=t.tip,step=studioSteps[name],pad=4*s
  function stroke(path,color,width){
   c.strokeStyle=color;c.lineWidth=width*s;c.stroke(path)
  }
  function stamp(a,b,theta,n,tip,k=1){
   c.save();c.translate(a,b);c.rotate(theta);c.scale(k*s,k*s)
   penArt(c,name,p,n,tip,progress,false,o.detailSeed);c.restore()
  }
  mirrored(c,o,()=>{
   c.lineCap=c.lineJoin='round'
   switch(name){
    case 'Vines':stroke(line,dark,.23);stroke(line,ink,.117);break
    case 'Rain':
     for(const [a,b,r,n] of t.drops){
      if(!touchesRegions(regions,a,b,s))continue
      stamp(a,b,.14+.05*Math.sin(n),n,false,r)
     }
     return
    case 'Pearls':stroke(line,pale,.1);break
    case 'Zipper':stroke(line,dark,1.52);stroke(line,ink,1.37);stroke(line,shade,.53);break
    case 'Balloon':stroke(line,dark,.09);break
    case 'Paint Splatter':stroke(line,ink,.21);break
    case 'Train':{
     // Ten track samples per car. Anchor the spacing to the moving engine
     // and interpolate between samples so the carriages follow each bend.
     stroke(line,'#22304b',.19)
     const distance=t.travel/(s*step)
     function track(at){
      const i=Math.floor(Math.max(0,at)),q=t.nodes[i]||t.tip,r=t.nodes[i+1]||t.tip
      const f=Math.max(0,at-i)
      return [q[0]+(r[0]-q[0])*f,q[1]+(r[1]-q[1])*f]
     }
     for(let j=Math.floor(distance/10);j>0;j--){
      const at=distance-j*10,[a,b]=track(at),[l,u]=track(at-3),[r,v]=track(at+3)
      stamp(a,b,Math.atan2(v-u,r-l),j,false)
     }
     stamp(x,y,angle,0,true)
     return
    }
    case 'Electricity':{
     const end=new Path2D()
     end.moveTo(...t.charge);end.lineTo(x,y)
     for(const branch of [t.net,t.forks]){
      stroke(branch,ink+'36',.32);stroke(branch,ink,.112);stroke(branch,ice,.049)
     }
     stroke(t.hairs,ink,.055);stroke(t.hairs,ice,.022)
     for(const bolt of [t.bolt,end]){
      stroke(bolt,ink+'16',1.06);stroke(bolt,ink+'37',.64)
      stroke(bolt,ink+'96',.35);stroke(bolt,ink,.195);stroke(bolt,'#ffffff',.095)
     }
     const flash=c.createRadialGradient(x,y,0,x,y,s*.87)
     flash.addColorStop(0,'white');flash.addColorStop(.17,ice);flash.addColorStop(.47,ink+'86');flash.addColorStop(1,ink+'00')
     c.fillStyle=flash;c.fillRect(x-s,y-s,2*s,2*s)
     return
    }
    case 'Northern Lights':stroke(line,ink,.22);stroke(line,'#9effe1',.07);break
    case 'Portal':
     if(progress>0&&closedPortal(t,s)){
      let l=x,r=x,u=y,b=y
      for(const [a,v] of t.nodes){l=Math.min(l,a);r=Math.max(r,a);u=Math.min(u,v);b=Math.max(b,v)}
      const radius=Math.max(s,Math.hypot(r-l,b-u)*.54)
      c.save();c.clip(line)
      c.translate((r+l)/2,(u+b)/2);c.rotate(progress*3.6);c.scale(radius,radius)
      c.globalAlpha=progress
      const g=c.createRadialGradient(0,0,0,0,0,1)
      g.addColorStop(0,'#0c0826');g.addColorStop(.45,dark);g.addColorStop(1,ink)
      c.fillStyle=g;c.fillRect(-1,-1,2,2)
      const arm=penPath('M0 0 C.16 -.12 .38 .17 .27 .39 Q.04 .85 -.83 .57 Q.07 .68 .13 .26 Q.19 -.02 0 0')
      for(let i=0;i<6;i++){
       c.fillStyle=i%2?light+'bc':pale+'88';c.fill(arm);c.rotate(Math.PI/3)
      }
      c.restore()
     }
     stroke(line,ink+'55',.92);stroke(line,ink,.52);stroke(line,ice,.14)
     break
    case 'Lava Lamp':stroke(line,ink,.64);break
    case 'Puffy Paint':
     stroke(line,dark,1+progress*.72);stroke(line,ink,.86+progress*.64)
     c.translate(0,-.19*s);stroke(line,pale,.21+.16*progress);return
   }
   if(name!=='Balloon')for(let n=0;n<t.nodes.length;n++){
    const [a,b,theta]=t.nodes[n]
    if(!touchesRegions(regions,a,b,pad))continue
    const left=t.travel/s-n*step
    if(name==='Dragon'&&left<.7||name==='Caterpillar'&&left<.92)continue
    const upright=name==='Clouds'||name==='Snow'||name==='Rain'||name==='Crystals'||name==='Northern Lights'
    stamp(a,b,upright?0:theta,n,false,name==='Dragon'?Math.min(1,.54+n*.12):1)
   }
   if(leadingPens.has(name))stamp(x,y,name==='Balloon'?0:angle,0,true)
  })
 }
 // Spiderweb strands are additive. Keep the complete paths for the final
 // blend, but while moving only mirror what was added since the last frame.
 function flushWeb(job,final=false){
  if(job!==liveTrail)return
  job.queued=false
  const o=job.web,t=job.extra
  if(final){
   if(o.pts.length>1){
    ctx.drawImage(base,0,0)
    drawExtra(ctx,o,job.line,t,null,1)
   }
   return
  }
  if(t.nodes.length===1)return
  if(!job.freshLine){
   // Remove the single-tap web once when it becomes a dragged thread.
   ctx.drawImage(base,0,0)
   drawExtra(ctx,o,job.line,t,null,0)
  }else{
   drawExtra(ctx,o,job.freshLine,{nodes:t.nodes,net:t.freshNet},null,0)
  }
  job.freshLine=new Path2D()
  job.freshLine.moveTo(...o.pts[o.pts.length-1])
  t.freshNet=new Path2D()
 }
 // The union of the reflected rectangles is the same in each mirror's
 // coordinates, including when a strand crosses the center of the page.
 function studioRegions(o,box){
  if(o.effect==='Train'||o.mirror==='Kaleidoscope')return null
  const [x,y,w,h]=box,r=base.width-x-w,b=base.height-y-h
  const regions=[box]
  if(o.mirror==='Four-way'||o.mirror==='Left / right')regions.push([r,y,w,h])
  if(o.mirror==='Four-way'||o.mirror==='Top / bottom')regions.push([x,b,w,h])
  if(o.mirror==='Four-way')regions.push([r,b,w,h])
  return regions
 }
 // Keep all input samples, but refresh only once per animation frame.
 function flushStudio(job){
  if(job!==liveTrail||!job.box)return
  const box=job.box,o=job.studio
  job.box=null
  ctx.save()
  const regions=job.extra?studioRegions(o,box):o.mirror==='Off'?[box]:null
  if(regions){
   ctx.beginPath()
   for(const region of regions)ctx.rect(...region)
   ctx.clip()
  }
  ctx.drawImage(base,0,0)
  if(job.extra)drawExtra(ctx,o,job.line,job.extra,regions,0)
  else drawTrail(ctx,o,job,regions?box:null,true)
  ctx.restore()
 }
 function queueStudio(job,o,i){
  job.studio=o
  const [x,y]=o.pts[i],[a,b]=o.pts[i-1]||[x,y]
  const pad=Math.ceil(o.size*(o.continuous?1:o.wash?1.4:o.chisel?1:o.effect==='Electricity'?6.5:o.effect==='Dragon'?dragonRadius:4))+3
  // The newest curve replaces the straight preview from the previous midpoint.
  const [px,py]=o.chisel&&i>1?o.pts[i-2]:[a,b]
  const pending=job.box
  const l=Math.floor(Math.min(x,a,px)-pad),u=Math.floor(Math.min(y,b,py)-pad)
  const r=Math.ceil(Math.max(x,a,px)+pad),d=Math.ceil(Math.max(y,b,py)+pad)
  if(pending){
   const X=Math.min(l,pending[0]),Y=Math.min(u,pending[1])
   job.box=[X,Y,Math.max(r,pending[0]+pending[2])-X,Math.max(d,pending[1]+pending[3])-Y]
   return
  }
  job.box=[l,u,r-l,d-u]
  if(i&&window.requestAnimationFrame)requestAnimationFrame(()=>flushStudio(job))
  else flushStudio(job)
 }
 function drawExtra(c,o,line,t,regions,progress){
  if(studioSteps[o.effect])return drawStudioPen(c,o,line,t,regions,progress)
  if(o.effect==='Snake')return snakeRange(c,o,t,0,t.nodes.length,true)
  const name=o.effect,s=o.size,colors=o.blend||ribbonPalette(o.color)
  const [a,b,d]=colors
  const tau=2*Math.PI
  function stroke(path,color,width){c.strokeStyle=color;c.lineWidth=width;c.stroke(path)}
  function fill(path,color){c.fillStyle=color;c.fill(path)}
  function oval(x,y,w,h,color){
   c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fillStyle=color;c.fill()
  }
  function place(x,y,angle,scale,fn){
   c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);fn();c.restore()
  }
  mirrored(c,o,()=>{
   c.lineCap=c.lineJoin='round'
   if(name==='Spiderweb'){
    stroke(t.net,a+'b5',Math.max(1,.057*s));stroke(line,a,.135*s);stroke(line,d,.055*s)
    if(t.nodes.length===1)place(...t.nodes[0],s,()=>{
     const web=new Path2D()
     for(let i=0;i<8;i++){
      const r=tau*i/8,q=r+tau/8
      web.moveTo(0,0);web.lineTo(1.55*Math.cos(r),1.55*Math.sin(r))
      for(const k of [.47,.92,1.37]){
       web.moveTo(k*Math.cos(r),k*Math.sin(r))
       web.quadraticCurveTo(.71*k*Math.cos(r+tau/16),.71*k*Math.sin(r+tau/16),k*Math.cos(q),k*Math.sin(q))
      }
     }
     stroke(web,a,.065)
    })
    return
   }
   if(name==='Rope'){
    stroke(line,a,1.03*s);stroke(line,b,.88*s)
   }else if(name==='Scales'){
    stroke(line,b,1.72*s)
   }else if(name==='Shooting Star'){
    stroke(line,a+'42',.77*s);stroke(line,b,.29*s);stroke(line,d,.095*s)
   }else if(name==='Grow'){
    stroke(line,'#1a6735',.24*s);stroke(line,d,.14*s)
   }else if(name==='Lava'){
    lavaRocks??=[
     new Path2D('M-.30 .58L-.35 .40L-.13 .22L.02 .31L.21 .20L.34 .44L.23 .61L-.06 .69Z'),
     new Path2D('M-.28 .61L-.32 .42L-.08 .29L.11 .35L.26 .25L.32 .51L.08 .68Z')
    ]
    stroke(line,'#291927',1.48*s);stroke(line,a,1.25*s)
    stroke(line,b,.84*s);stroke(line,d,.36*s)
    stroke(line,'#fffade',.10*s)
   }else stroke(line,'#154239',.13*s)
   const pad=4*s
   for(let n=0;n<t.nodes.length;n++){
    const [x,y,angle]=t.nodes[n]
    if(!touchesRegions(regions,x,y,pad))continue
    const p=Math.min(1,Math.max(0,(progress-.42*n/t.nodes.length)/.58))
    const phase=n*2.39996
    place(x,y,name==='Rope'||name==='Grow'||name==='Scales'?angle:0,s,()=>{
     if(name==='Scales'){
      magicMark(c,name,colors,null,n)
     }else if(name==='Rope'){
      fill(gettwistPath(),b);stroke(gettwistPath(),a,.079)
      stroke(getthreadPath(),d,.09);c.translate(.12,0);stroke(getthreadPath(),'#fff8',.036)
     }else if(name==='String Lights'){
      const hue=colors[n%colors.length]
      c.rotate(.19*Math.sin(phase));c.translate(0,.7)
      if(p){oval(0,0,1.07*p,1.07*p,hue+'28');oval(0,0,.74*p,.74*p,hue+'49')}
      c.fillStyle='#142f44';c.fillRect(-.21,-.74,.42,.4)
      c.fillStyle='#ebbf58';c.fillRect(-.22,-.48,.44,.11)
      oval(0,.03,.43,.55,hue);oval(0,.03,.36,.46,'#ffffff'+(p>.45?'66':'19'))
      oval(-.13,-.11,.088,.17,'white');oval(.02,.08,.15*p,.24*p,'#fff7ac')
     }else if(name==='Grow'){
      if(!p)return
      c.scale(p,n%2?p:-p)
      fill(getleafPath(),'#218340');c.translate(0,-.04);fill(getleafPath(),d)
      stroke(new Path2D('M0 0L.77 -.49'),'#156a30',.048)
      if(n%3===0){
       c.translate(.81,-.55);c.rotate(phase)
       for(let j=0;j<6;j++){
        oval(0,-.39,.21,.36,n%2?b:a);oval(-.035,-.49,.065,.14,'#fff8');c.rotate(tau/6)
       }
       oval(0,0,.26,.26,'#ffab0e');oval(-.04,-.05,.19,.18,'#fff074')
      }
     }else if(name==='Shooting Star'){
      c.translate(0,.55*Math.sin(phase));c.rotate(phase)
      const r=n%3 ? .13 : .31;c.scale(r,r);fill(getstarPath(),colors[n%3])
     }else if(name==='Lava'){
      c.rotate(angle)
      c.scale(1,n%2?-1:1)
      const rock=lavaRocks[n%5<2?0:1]
      fill(rock,'#392233')
      c.rotate(Math.PI)
      fill(lavaRocks[n%3?1:0],'#261a29')
      oval(0,.015,.25,.075,'#fffde5')
     }
    })
   }
   if(name==='Scales'){
    place(...t.tip,s,()=>{
     const [dark,shade,ink,light,pale,ice]=colors
     const head=new Path2D('M-1.04 0 C-1.04 -.82 -.65 -1.36 .1 -1.36 C.85 -1.36 1.56 -.71 1.56 0 C1.56 .71 .85 1.36 .1 1.36 C-.65 1.36 -1.04 .82 -1.04 0Z')
     const tongue=new Path2D('M1.36 0 Q1.86 -.12 2.27 .04 L2.78 -.23 M2.27 .04 L2.71 .36')
     stroke(tongue,'#951236',.21);stroke(tongue,'#ff4769',.12)
     fill(head,ink);stroke(head,'#201831',.12)
     oval(-.3,0,.59,.48,light)
     oval(-.55,-.14,.22,.11,pale)
     oval(.97,0,.51,.68,pale)
     for(const side of [-1,1]){
      oval(1.19,.24*side,.1,.072,dark)
      oval(.23,.84*side,.51,.46,'#211735')
      oval(.23,.84*side,.432,.389,'white')
      oval(.36,.84*side,.275,.32,'#191531')
      oval(.45,.84*side-.13,.103,.105,'white')
      oval(.26,.84*side+.11,.046,.046,ice)
      oval(-.58,.73*side,.15,.095,shade)
     }
    })
   }
   if(name==='Shooting Star'){
    const [x,y,angle]=t.tip
    place(x,y,angle+.31,s*1.28,()=>{
     oval(0,0,1.28,1.28,b+'45');fill(getstarPath(),d);stroke(getstarPath(),a,.11)
     c.scale(.63,.63);fill(getstarPath(),'#fffdee')
    })
   }
  })
 }
 function flameRim(data,w,h,x0,y0,size){
  // Extend only upward-facing edges. Work top-down so flames never seed more flames.
  for(let x=0;x<w;x++){
   const a=(x+x0)/Math.max(6,size)
   for(let y=1;y<h;y++){
    const k=4*(y*w+x)+3
    if(!data[k]||data[k-4*w])continue
    const wave=.5+.5*Math.sin(5*a+1.4*Math.sin(2.2*a))
    const height=Math.round(size*(.12+wave*wave*(.73+.44*Math.sin(8*a))))
    for(let j=1;j<=height&&j<=y;j++){
     const at=k-4*w*j
     if(data[at])break
     data[at]=255
    }
   }
  }
 }
 // Anchor the surface texture to the paper so it stays put as the pool grows.
 function shadeSurface(data,w,h,x0,y0,depth,peak,o,unit){
  const name=o.effect,p=ribbonPalette(o.color).map(rgb),blend=o.blend?.map(rgb)
  const white=[255,255,255],clamp=t=>Math.max(0,Math.min(1,t))
  const scale=Math.max(6,unit)
  function paint(i,a,b,t,light=0,alpha=1){
   t=clamp(t);light=clamp(light)
   for(let j=0;j<3;j++){
    const v=a[j]+(b[j]-a[j])*t
    data[i*4+j]=v+(255-v)*light
   }
   data[i*4+3]*=alpha
  }
  for(let i=0;i<depth.length;i++){
   const z=depth[i]
   if(!z)continue
   const u=i%w,v=Math.floor(i/w),x=u+x0,y=v+y0
   const f=clamp((z-.45)/Math.max(1,peak[i]-z))
   const dx=((u+1<w?depth[i+1]:z)-(u?depth[i-1]:z))*.5
   const dy=((v+1<h?depth[i+w]:z)-(v?depth[i-w]:z))*.5
   const sun=clamp(.6*dx+.8*dy),shine=sun*Math.max(0,1-Math.abs(f-.37)*6)
   switch(name){
    case 'Snow':
     paint(i,p[3],white,.24+.68*Math.sqrt(f),.32*sun+.23*shine)
     break
    case 'Clouds':
     paint(i,p[2],white,.27+.57*f+.24*sun+.06*Math.sin(x/scale*3)*Math.cos(y/scale*3),.22*shine)
     break
    case 'Lava Lamp':
     paint(i,p[0],p[2],Math.min(1,1.45*f)+.22*sun,.39*f+.55*shine)
     break
    case 'Puffy Paint':
     paint(i,p[1],p[2],Math.min(1,3*f),.19*sun+.77*shine)
     break
    case 'Hollow':
     paint(i,p[2],p[2],0,0,clamp(scale*.19+1-z))
     break
    case 'Neon':
     paint(i,p[2],white,Math.pow(f,2)*.95,0,clamp(f*2.7+.05))
     break
    case '3D Tube':
     paint(i,p[0],p[2],Math.sqrt(f)+sun*.36,.25*f+.76*shine)
     break
    case 'Candy':{
     const stripe=((x+y*.69)/scale)%1
     paint(i,stripe<.44?p[0]:p[4],stripe<.44?p[2]:white,Math.sqrt(f)+sun*.2,shine*.88)
     break
    }
    case 'Fire':{
     const X=x/scale,Y=y/scale
     const flicker=Math.sin(6*X+Math.sin(4*Y))+.48*Math.sin(15*X+2*Y)
     const heat=clamp(f+f*(1-f)*(.8*flicker-.55*dy))
     paint(i,blend[0],blend[1],heat*1.55,(heat-.64)*2.65)
     break
    }
    case 'Frost':{
     const X=x/scale,Y=y/scale
     const vein=Math.abs(Math.sin(X*3+Math.sin(Y*4))+.72*Math.sin(5*Y-X))
     const edge=clamp(1-f*3)
     paint(i,p[2],p[5],.21+.44*f+.2*sun,vein<.055?.9:edge*(.62+.34*Math.cos(22*X+13*Y)))
     break
    }
    case 'Galaxy':{
     const cloud=.5+.25*Math.sin(x*.041+Math.sin(y*.072))+.25*Math.cos(y*.052+x*.031)
     const sx=Math.floor(x/17),sy=Math.floor(y/17)
     let seed=Math.imul(sx,1597334677)^Math.imul(sy,3812015801)
     seed=Math.imul(seed^(seed>>>16),2246822519)
     const a=Math.abs(x%17-2-(seed&12)),b=Math.abs(y%17-2-((seed>>>6)&12))
     const star=(seed&1)&&((!a&&!b)||(!(seed&32)&&a*b===0&&a+b<=2))
     paint(i,blend[0],cloud>.78?blend[2]:blend[1],cloud*f,star?1:0,clamp(.5+2*f))
     break
    }
   }
  }
 }
 // Shade the union of compatible strokes. Distance from the exposed
 // boundary controls color, so a buried stroke edge can never leave a seam.
 let paintScratch
 function shadeMerged(data,w,h,x0,y0,blend,limit,o,unit){
  // Preserve the original flat reflections on saved Water pools.
  if(o?.effect==='Water'&&!o.glassy){
   const ink=rgb(o.color)
   for(let i=0;i<w*h;i++){
    if(!data[i*4+3])continue
    const x=x0+i%w,y=y0+Math.floor(i/w)
    const wave=Math.sin(x*.13+Math.cos(y*.17))*Math.sin(y*.43+.4*Math.sin(x*.06))
    const glint=Math.max(0,wave-.76)*2.25
    for(let k=0;k<3;k++)data[i*4+k]=ink[k]+(255-ink[k])*glint
   }
   return
  }
  const count=w*h
  const needed=o?.glassy?count:count*2
  if(!paintScratch||paintScratch.length<needed)paintScratch=new Float32Array(needed)
  if(o?.glassy)limit=32
  const depth=paintScratch.subarray(0,count),peak=paintScratch.subarray(count,count*2)
  for(let i=0;i<count;i++)depth[i]=data[i*4+3]?limit:0
  // Two chamfer passes, then spread the local thickness back toward the rim.
  // A decreasing peak keeps wide pools from swallowing narrow tributaries.
  function sweep(field,step,maximize){
   const sign=maximize?-1:1,dy=w*step,diag=sign*Math.SQRT2
   for(let y=step>0?0:h-1;y>=0&&y<h;y+=step){
    for(let x=step>0?0:w-1;x>=0&&x<w;x+=step){
     const i=y*w+x
     if(!depth[i])continue
     let v=field[i]
     const left=x-step>=0&&x-step<w,right=x+step>=0&&x+step<w
     if(left){
      const a=field[i-step]+sign
      if(maximize?a>v:a<v)v=a
     }
     if(y-step>=0&&y-step<h){
      const j=i-dy,b=field[j]+sign
      if(maximize?b>v:b<v)v=b
      if(left){
       const a=field[j-step]+diag
       if(maximize?a>v:a<v)v=a
      }
      if(right){
       const a=field[j+step]+diag
       if(maximize?a>v:a<v)v=a
      }
     }
     field[i]=v
    }
   }
  }
  sweep(depth,1,false);sweep(depth,-1,false)
  if(o?.glassy){
   const ink=rgb(o.color)
   for(let i=0;i<count;i++){
    const z=depth[i]
    if(!z)continue
    const col=i%w,row=Math.floor(i/w),x=x0+col,y=y0+row
    const dx=(col+1<w?depth[i+1]:z)-(col?depth[i-1]:z)
    const dy=(row+1<h?depth[i+w]:z)-(row?depth[i-w]:z)
    const sun=Math.max(0,Math.min(1,.3*dx+.4*dy))
    const wave=Math.max(0,Math.sin(x*.13+Math.cos(y*.17))*Math.sin(y*.43+.4*Math.sin(x*.06))-.76)*2.25
    const u=x*.064+Math.sin(y*.079)*.69,v=y*.103+Math.sin(x*.058)*.77
    const swell=.5+.24*Math.cos(u*.57-v*.4)+.13*Math.cos(u+v)+.12*Math.sin(v*2+.6*Math.cos(u))
    const rim=Math.exp(-((z-5)**2)/5),glow=Math.exp(-((z-10)**2)/45)
    const shine=Math.min(1,.86*rim*sun+.19*glow+.09*swell+.5*wave)
    const tint=(.94-.56*Math.exp(-z*.24)+.12*swell)*(1-shine)
    for(let k=0;k<3;k++)data[i*4+k]=ink[k]*tint+255*shine
   }
   return
  }
  for(let i=0;i<count;i++)peak[i]=2*depth[i]
  sweep(peak,1,true);sweep(peak,-1,true)
  if(o&&o.effect!=='Lava')return shadeSurface(data,w,h,x0,y0,depth,peak,o,unit)
  const palette=['#291927',...blend,'#fffade'].map(rgb)
  for(let i=0;i<count;i++){
   if(!depth[i])continue
   const radius=Math.max(1,peak[i]-depth[i])
   const f=(depth[i]-.45)/radius
   let band=f>.83?4:f>.57?3:f>.31?2:1
   if(f<.28){
    const cell=Math.max(3,Math.round(radius*.45))
    const x=Math.floor((x0+i%w)/cell),y=Math.floor((y0+Math.floor(i/w))/cell)
    const rock=(Math.imul(x,73856093)^Math.imul(y,19349663))&255
    if(f<.065+rock*.0008)band=0
   }
   const color=palette[band]
   data[4*i]=color[0];data[4*i+1]=color[1];data[4*i+2]=color[2]
  }
 }
 const mergedOp=o=>o?.kind==='pen'&&!o.design&&(o.glassy||o.merge===true||o.effect==='Lava'&&o.merge!==false)
 const samePaint=(a,b)=>mergedOp(a)&&mergedOp(b)&&a.effect===b.effect&&
  (!!a.glassy===!!b.glassy)&&(!a.glassy||(a.merge&&b.merge))&&
  (a.effect!=='Fire'||!!a.inside===!!b.inside)&&String(a.blend||a.color)===String(b.blend||b.color)
 let paintMask,paintTile,paintLast,paintLimit=0,paintBase,paintUnit
 function mergePaint(c,ops,end,live=false){
  const o=ops[end],{width:w,height:h}=c.canvas
  paintMask??=document.createElement('canvas')
  paintTile??=document.createElement('canvas')
  let start=end
  const cached=live&&paintLast&&paintLast===ops[end-1]&&samePaint(paintLast,o)&&paintMask.width===w&&paintMask.height===h
  const append=cached&&Math.min(96,Math.ceil(3*o.size))<=paintLimit
  if(!cached){
   while(start&&samePaint(ops[start-1],o))start--
   if(live){
    paintBase??=document.createElement('canvas')
    paintBase.width=w;paintBase.height=h
    const bg=paintBase.getContext('2d')
    if(start<end)rebuild(bg,{...(c===ctx?doc:{}),w,h,ops:ops.slice(0,start)})
    else bg.drawImage(c.canvas,0,0)
   }
  }
  if(!append){
   while(start&&samePaint(ops[start-1],o))start--
   paintUnit=ops[start].size
   paintMask.width=w;paintMask.height=h;paintLimit=0
  }
  paintLast=null
  const g=paintMask.getContext('2d',{willReadFrequently:true})
  let l=w,r=0,t=h,b=0
  for(let j=start;j<=end;j++){
   const op=ops[j],s=op.size,path=new Path2D()
   paintLimit=Math.max(paintLimit,Math.min(96,Math.ceil(3*s)))
   const [x,y]=op.pts[0]
   path.moveTo(x+.01,y)
   for(let i=0;i<op.pts.length;i++){
    const p=op.pts[i]
    if(i&&op.inside&&!insidePoint(op.inside,p)&&!insidePoint(op.inside,op.pts[i-1]))path.moveTo(...p)
    else path.lineTo(...p)
    l=Math.min(l,p[0]-s);r=Math.max(r,p[0]+s)
    t=Math.min(t,p[1]-s);b=Math.max(b,p[1]+s)
   }
   if(op.mirror!=='Off'){l=t=0;r=w;b=h}
   g.save()
   if(op.inside)g.clip(insidePath(op.inside))
   g.lineCap=g.lineJoin='round';g.lineWidth=1.48*s
   if(softTools.has(op.effect)&&op.effect!=='Puffy Paint'){
    const points=makeTrail(op).extra.nodes
    const lamp=op.effect==='Lava Lamp',cloud=op.effect==='Clouds'
    g.lineWidth=s*(lamp?.55:1.06)
    mirrored(g,op,()=>{
     g.stroke(path);g.beginPath()
     for(let i=0;i<points.length;i++){
      const [a,b]=points[i],r=s*(lamp?.83+.49*Math.cos(i*2.4):cloud?1+.23*Math.sin(i*2.4):.81+.11*Math.cos(i*2.4))
      const y=b-(cloud?.23*s:0)
      g.moveTo(a+r,y);g.arc(a,y,r,0,Math.PI*2)
     }
     g.fill()
    })
    l-=s;r+=s;t-=s;b+=s
   }else{
    if(op.effect==='Puffy Paint')g.lineWidth=1.72*s
    mirrored(g,op,()=>g.stroke(path))
   }
   g.restore()
  }
  paintLast=live?o:null
  // Read a halo for both distance passes, but only publish affected pixels.
  const plume=o.effect==='Fire'?Math.ceil(paintUnit*1.4):0
  // Glassy Water needs only the capped edge distance plus one pixel for lighting.
  const halo=!append?0:o.glassy?33:o.effect==='Water'?0:3*paintLimit+3+plume
  const reach=halo+2+plume,margin=reach+halo
  const x=Math.max(0,Math.floor(l)-margin),y=Math.max(0,Math.floor(t)-margin)
  const W=Math.min(w,Math.ceil(r)+margin)-x,H=Math.min(h,Math.ceil(b)+margin)-y
  if(W<=0||H<=0)return
  const pixels=g.getImageData(x,y,W,H)
  if(o.effect==='Fire'&&!o.inside)flameRim(pixels.data,W,H,x,y,paintUnit)
  shadeMerged(pixels.data,W,H,x,y,o.blend,paintLimit,o,paintUnit)
  if(paintTile.width<W)paintTile.width=W
  if(paintTile.height<H)paintTile.height=H
  paintTile.getContext('2d').putImageData(pixels,0,0)
  const X=Math.max(x,Math.floor(l)-reach),Y=Math.max(y,Math.floor(t)-reach)
  const sw=Math.min(x+W,Math.ceil(r)+reach)-X,sh=Math.min(y+H,Math.ceil(b)+reach)-Y
  if(sw>0&&sh>0&&live&&(start!==end||cached))c.drawImage(paintBase,X,Y,sw,sh,X,Y,sw,sh)
  if(sw>0&&sh>0)c.drawImage(paintTile,X-x,Y-y,sw,sh,X,Y,sw,sh)
 }
 function finishExtra(o,trail,snapshot){
  if(o.effect==='Lava'){
   ctx.save()
   if(o.inside)ctx.clip(insidePath(o.inside))
   ctx.drawImage(snapshot,0,0)
   drawExtra(ctx,o,trail.line,trail.extra,null,1)
   ctx.restore()
   return
  }
  if(!animatedPens.has(o.effect)&&!['Grow','String Lights'].includes(o.effect))return
  if(o.effect==='Portal'&&!closedPortal(trail.extra,o.size))return
  const {extra,line}=trail
  const reduced=!window.requestAnimationFrame||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  let start
  function frame(now){
   if(settling!==frame)return
   start??=now
   const t=now===Infinity?1:Math.min(1,(now-start)/850)
   ctx.save()
   if(o.inside)ctx.clip(insidePath(o.inside))
   ctx.drawImage(snapshot,0,0)
   drawExtra(ctx,o,line,extra,null,t)
   ctx.restore()
   if(t<1)requestAnimationFrame(frame)
   else settling=null
  }
  settling=frame
  if(reduced)frame(Infinity)
  else requestAnimationFrame(frame)
 }

 // Repeating the same translucent cap at each pointer sample leaves dark
 // circles. Draw each layer once along the whole path, with fixed paper grain.
 const continuousMedia=new Set(['Crayons','Colored Pencils','Markers','Brushes','Chalk'])
 const inkPatterns=new Map()
 // Shared paper coordinates keep the grain still through live redraws, undo
 // and replay. Wrap each skip across the tile, including its tapered ends.
 let crayonPaper
 function crayonTexture(){
  const body=new Uint8ClampedArray(256*256),edge=new Uint8ClampedArray(body.length)
  let seed=7113
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let i=0;i<body.length;i++){
   body[i]=rand()<.022?20:226+rand()*40
   edge[i]=rand()<.47?0:100+rand()*155
  }
  // Short paper flecks mingle with longer, broken diagonal wax marks.
  for(let j=0;j<1140;j++){
   const long=j<220,x=rand()*256,y=rand()*256
   const length=long?9+rand()*27:1+rand()*4
   const angle=-.72+(rand()-.5)*(long ? .43 : 1.4)
   const dx=Math.cos(angle),dy=Math.sin(angle)
   const radius=.65+rand()*1.12,bend=(rand()-.5)*length*.13
   for(let k=0;k<=length;k++){
    const t=k/length,bulge=4*t*(1-t),off=bend*bulge
    const u=x+k*dx-off*dy,v=y+k*dy+off*dx
    const r=radius*(.38+.62*bulge)*(.7+rand()*.6)
    if(long&&rand()<.13)continue
    for(let b=Math.floor(v-r);b<=v+r+1;b++)for(let a=Math.floor(u-r);a<=u+r+1;a++){
     const d=Math.sqrt((a-u)**2+(b-v)**2)
     if(d>=r+.45)continue
     const i=(b&255)*256+(a&255)
     body[i]=Math.min(body[i],255*Math.max(0,d-r+.55))
     edge[i]=Math.min(edge[i],body[i])
    }
   }
  }
  return {body,edge}
 }
 function pigmentPattern(c,o,part=''){
  const chalk=o.medium==='Chalk',brush=o.medium==='Brushes',wax=o.medium==='Crayons',key=o.medium+o.color+part
  if(inkPatterns.has(key))return inkPatterns.get(key)
  const paper=document.createElement('canvas')
  const n=brush||wax?256:96
  paper.width=paper.height=n
  const g=paper.getContext('2d'),img=g.createImageData(n,n)
  const [red,green,blue]=rgb(o.color)
  if(part)crayonPaper??=crayonTexture()
  else if(brush||wax)washPaper??=paperTexture()
  let seed=421
  for(let i=0;i<img.data.length;i+=4){
   if(brush){
    // Keep the pigment anchored to the paper so it doesn't flicker as
    // the stroke grows. Small shifts in coverage let underpainting show.
    const grain=washPaper[i>>2]
    img.data[i]=red;img.data[i+1]=green;img.data[i+2]=blue
    img.data[i+3]=200+grain*46
    continue
   }
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   const grain=seed/4294967296
   img.data[i]=red;img.data[i+1]=green;img.data[i+2]=blue
   if(part)img.data[i+3]=crayonPaper[part][i>>2]
   else if(wax){
    // Wax catches on the raised paper and skips a few recessed fibers.
    // Use the same texture on every pass so the grain stays still.
    const tooth=washPaper[i>>2]
    const deposit=grain+.32*tooth
    img.data[i+3]=deposit<.065?25:105+148*deposit+32*tooth
   }else img.data[i+3]=chalk?(grain<.32?0:grain*206):(grain<.12?0:65+grain*190)
  }
  g.putImageData(img,0,0)
  const pattern=c.createPattern(paper,'repeat')
  if(!pattern)return o.color
  if(inkPatterns.size>=8)inkPatterns.delete(inkPatterns.keys().next().value)
  inkPatterns.set(key,pattern)
  return pattern
 }
 function drawContinuous(c,o,line,tip){
  if(tip){
   line=new Path2D(line)
   line.lineTo(...tip)
  }
  mirrored(c,o,()=>{
   c.lineCap=c.lineJoin='round'
   function layer(width,opacity,ink=o.color){
    c.strokeStyle=ink;c.lineWidth=width*o.size;c.globalAlpha=opacity
    c.stroke(line)
   }
   if(o.medium==='Markers')return layer(1.2,.8)
   if(o.medium==='Brushes'){
    // Feather the perimeter around one centerline instead of offset bristles.
    const paint=pigmentPattern(c,o)
    layer(1.08,.18,paint)
    layer(1.02,.43,paint)
    layer(.97,.76,paint)
    return layer(.91,.78,paint)
   }
   if(o.medium==='Chalk'){
    layer(.92,.32)
    return layer(1.28,.72,pigmentPattern(c,o))
   }
   if(o.medium==='Crayons'){
    if(o.waxGrain){
     const fringe=Math.min(.16,3/o.size)
     layer(1+fringe,.87,pigmentPattern(c,o,'edge'))
     return layer(1-fringe*.55,1,pigmentPattern(c,o,'body'))
    }
    const wax=pigmentPattern(c,o)
    layer(1.06,.28,wax)
    layer(1,.72,wax)
    return layer(.94,.78,wax)
   }
   layer(.42*.64,.55)
   layer(.42,.85,pigmentPattern(c,o))
  })
 }
 function usesTrail(o){
  if(o.continuous||o.chisel||o.wash)return true
  if(o.effect==='Scales')return o.kind==='pen'&&!!o.snake
  return o.kind==='pen'&&(motionSteps[o.effect]||['3D Tube','Stitch','Water'].includes(o.effect)||o.effect==='Hollow'||o.effect==='Candy'||o.effect==='Ribbon'||o.effect==='Fire'||o.effect==='Neon'||(!o.effect&&o.medium==='Neon Pens'))
 }
 // Space flame tips by distance along the stroke. Geometry depends only on the
 // point list and size, so different input rates and replay speeds share a look.
 function fireTrail(o){
  const [outer,inner]=o.blend||['#ff5500','#ffdb22']
  const tint=(a,b,t)=>hex(rgb(a).map((v,i)=>v+(rgb(b)[i]-v)*t))
  const fire={rim:new Path2D(),body:new Path2D(),gold:new Path2D(),hot:new Path2D(),
   outer,inner,edge:tint(outer,'#490422',.29),core:tint(inner,'#ffffff',.8),next:0,index:0}
  flame(fire,...o.pts[0],o.size,0,0)
  return fire
 }
 function flame(f,x,y,s,dx,dy){
  const n=f.index++
  let seed=Math.imul(n+17,2654435761)>>>0
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const side=(n%2?1:-1)
  const h=s*(n===0?2.25:1.05+random()*1.12+(n%4===0?.38:0))
  const w=s*(n===0?.76:.49+random()*.21)
  const lean=s*(side*(.17+random()*.46+Math.abs(dy)*.87)-dx*.34)
  const bend=side*s*(.34+random()*.42)
  function tongue(path,x,y,w,h,lean,bend){
   path.moveTo(x-w,y)
   path.bezierCurveTo(x-w*1.1,y-h*.39,x+lean*.54-w-bend,y-h*.54,x+lean,y-h)
   path.bezierCurveTo(x+lean-bend*.74,y-h*.62,x+w*1.22+lean*.55,y-h*.48,x+w,y)
   path.bezierCurveTo(x+w*.88,y+w*.79,x-w*.88,y+w*.79,x-w,y)
   path.closePath()
  }
  tongue(f.rim,x,y,w,h,lean,bend)
  tongue(f.body,x,y,w*.89,h*.92,lean*.9,bend*.88)
  tongue(f.gold,x,y,w*.61,h*.61,lean*.48,bend*.6)
  tongue(f.hot,x,y,w*.32,h*.32,lean*.17,bend*.21)
  if(n===0||n%3===1){
   const sx=x+lean+s*(random()-.5)*.46,sy=y-h-s*(.18+random()*.29)
   tongue(f.body,sx,sy,s*.105,s*.31,side*s*.09,0)
   tongue(f.gold,sx,sy,s*.061,s*.17,side*s*.05,0)
  }
  if(!n){
   for(const sign of [-1,1]){
    const sx=x+sign*s*.48
    tongue(f.body,sx,y,s*.34,s*1.28,sign*s*.39,-sign*s*.4)
    tongue(f.gold,sx,y,s*.19,s*.72,sign*s*.16,-sign*s*.2)
   }
  }
  f.next=s*(.56+random()*.36)
 }
 // Transform the centerline into nib coordinates. The inverse transform below
 // keeps it under the pointer while giving the ink a fixed, angled broad tip.
 const nibWidth=.42,nibSlant=.32
 function nibX(x,y){return (x+nibSlant*y)/nibWidth}
 function drawHighlighter(c,o,line,[x,y]){
  const path=new Path2D(line)
  path.lineTo(nibX(x,y),y)
  mirrored(c,o,()=>{
   c.transform(nibWidth,0,-nibSlant,1,0,0)
   c.lineCap=c.lineJoin='round'
   c.lineWidth=1.45*o.size
   c.strokeStyle=o.color
   c.globalAlpha=.38
   if(c.globalCompositeOperation==='source-over')c.globalCompositeOperation='multiply'
   c.stroke(path)
  })
 }
 // Store only touched tiles for this stroke. The nearest point on the stroke
 // controls wetness, so extra pointer samples never darken a stationary brush.
 const washSide=64
 let washPaper,washLayer
 function wetSegment(tiles,size,[a,b],[x,y]){
  const r=Math.max(1.5,size*1.4),dx=x-a,dy=y-b,len=dx*dx+dy*dy
  const l=Math.floor(Math.min(x,a)-r),t=Math.floor(Math.min(y,b)-r)
  const right=Math.ceil(Math.max(x,a)+r),bottom=Math.ceil(Math.max(y,b)+r)
  for(let v=Math.floor(t/washSide)*washSide;v<bottom;v+=washSide){
   for(let u=Math.floor(l/washSide)*washSide;u<right;u+=washSide){
    const key=u+','+v
    let tile=tiles.get(key)
    const endX=Math.min(right,u+washSide),endY=Math.min(bottom,v+washSide)
    for(let j=Math.max(v,t);j<endY;j++){
     for(let i=Math.max(u,l);i<endX;i++){
      const px=i+.5-a,py=j+.5-b
      const f=len?Math.max(0,Math.min(1,(px*dx+py*dy)/len)):0
      const X=px-f*dx,Y=py-f*dy,d=X*X+Y*Y
      if(d>=r*r)continue
      if(!tile){
       tile={u,v,wet:new Uint16Array(washSide*washSide)}
       tiles.set(key,tile)
      }
      const k=(j-v)*washSide+i-u
      const strength=255-Math.floor(d*255/(r*r))
      if(strength>(tile.wet[k]>>8))tile.wet[k]=(strength<<8)|(128+Math.round(127*Y/r))
     }
    }
   }
  }
 }
 // Fixed paper grain and broad damp patches stay in place across redraws.
 function paperTexture(){
  let seed=4733
  const noise=new Float32Array(256*256)
  for(let i=0;i<noise.length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   noise[i]=seed/2147483648-1
  }
  function sample(x,y,n){
   const a=x-x%n,b=y-y%n,A=(a+n)&255,B=(b+n)&255
   const f=x%n/n,g=y%n/n
   return (1-g)*((1-f)*noise[b*256+a]+f*noise[b*256+A])+g*((1-f)*noise[B*256+a]+f*noise[B*256+A])
  }
  return noise.map((value,i)=>{
   const x=i&255,y=i>>8
   return .16*value+.21*sample(x,y,4)+.38*sample(x,y,16)+.48*sample(x,y,32)
  })
 }
 function washAlpha(value,grain,dry){
  const down=((value&255)-128)/127
  const wet=(value>>8)/255+.17*grain+.045*down
  const edge=wet-.36+.13*dry
  if(edge<=0)return 0
  const fade=Math.min(1,edge/.24)
  const pool=Math.max(0,1-Math.abs(edge-.19)*4.5)
  const pigment=.31+.16*grain+.055*down+.09*wet+pool*pool*(.06+.12*dry+.085*down)
  return 255*fade*fade*(3-2*fade)*pigment
 }
 // Use the grid for wetness only. Combine neighboring cells and limit
 // multiply to actual pigment, even if the browser mishandles transparency.
 const washSpan=washSide*8
 let washPixels
 function drawWash(c,o,tiles,dirty,dry=1){
  washPaper??=paperTexture()
  if(!washLayer){
   washLayer=document.createElement('canvas')
   washLayer.width=washLayer.height=washSpan
  }
  const g=washLayer.getContext('2d',{willReadFrequently:true})
  washPixels??=g.createImageData(washSide,washSide)
  const bytes=washPixels.data,[red,green,blue]=rgb(o.color)
  const groups=new Map()
  for(const tile of tiles.values()){
   const {u,v}=tile
   if(dirty&&(u>=dirty[0]+dirty[2]||v>=dirty[1]+dirty[3]||u+washSide<=dirty[0]||v+washSide<=dirty[1]))continue
   const x=Math.floor(u/washSpan)*washSpan,y=Math.floor(v/washSpan)*washSpan
   const key=x+','+y
   if(!groups.has(key))groups.set(key,{x,y,cells:[]})
   groups.get(key).cells.push(tile)
  }
  for(const {x,y,cells} of groups.values()){
   const mask=new Path2D()
   let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
   for(const {u,v,wet} of cells){
    bytes.fill(0)
    for(let row=0;row<washSide;row++){
     let start=-1
     const paperRow=((v+row)&255)*256
     for(let col=0;col<=washSide;col++){
      const i=row*washSide+col,at=i*4
      if(col<washSide&&wet[i]){
       bytes[at+3]=washAlpha(wet[i],washPaper[paperRow+((u+col)&255)],dry)
       if(bytes[at+3]){
        bytes[at]=red;bytes[at+1]=green;bytes[at+2]=blue
        if(start<0)start=col
        continue
       }
      }
      if(start>=0){
       mask.rect(u+start,v+row,col-start,1)
       left=Math.min(left,u+start);right=Math.max(right,u+col)
       top=Math.min(top,v+row);bottom=Math.max(bottom,v+row+1)
       start=-1
      }
     }
    }
    g.putImageData(washPixels,u-x,v-y)
   }
   if(left===Infinity)continue
   mirrored(c,o,()=>{
    c.clip(mask)
    if(c.globalCompositeOperation==='source-over')c.globalCompositeOperation='multiply'
    const w=right-left,h=bottom-top
    c.drawImage(washLayer,left-x,top-y,w,h,left,top,w,h)
   })
   g.clearRect(left-x,top-y,right-left,bottom-top)
  }
 }
 function settleWash(o,tiles,snapshot){
  const animate=tiles.size<=48&&window.requestAnimationFrame&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  let start,last=-Infinity
  function frame(now){
   if(settling!==frame)return
   if(now-last<33)return requestAnimationFrame(frame)
   last=now
   start??=now
   const t=now===Infinity?1:Math.min(1,(now-start)/420)
   ctx.save()
   if(o.inside)ctx.clip(insidePath(o.inside))
   ctx.drawImage(snapshot,0,0)
   drawWash(ctx,o,tiles,null,t*(2-t))
   ctx.restore()
   if(t<1)requestAnimationFrame(frame)
   else settling=null
  }
  settling=frame
  if(animate)requestAnimationFrame(frame)
  else frame(Infinity)
 }
 function extendTrail(trail,o,i){
  if(o.wash)return wetSegment(trail.tiles,o.size,o.pts[i-1],o.pts[i])
  if(trail.ribbon)return extendRibbon(trail.ribbon,o,i)
  const {line,fire}=trail,p=o.pts[i],last=o.pts[i-1]
  if(o.chisel){
   const [x,y]=last,[u,v]=p
   line.quadraticCurveTo(nibX(x,y),y,nibX((x+u)/2,(y+v)/2),(y+v)/2)
   trail.tip=p
   return
  }
  if(o.effect==='Snake'){
   if(!o.inside||insidePoint(o.inside,p)||insidePoint(o.inside,last))extendExtra(trail.extra,o,last,p)
   return
  }
  if(o.inside&&!insidePoint(o.inside,p)&&!insidePoint(o.inside,last)){
   if(o.effect==='Electricity')trail.extra.charge=p
   if(o.continuous&&trail.tip){line.lineTo(...trail.tip);trail.tip=null}
   trail.freshLine?.moveTo(...p)
   line.moveTo(...p);return
  }
  if(o.continuous&&(o.medium==='Brushes'||o.medium==='Crayons')){
   // Round short turns without cutting across long, fast movements.
   const dx=p[0]-last[0],dy=p[1]-last[1]
   const fraction=Math.min(.5,o.size*.32/(Math.hypot(dx,dy)||1))
   const x=dx*fraction,y=dy*fraction
   line.quadraticCurveTo(...last,last[0]+x,last[1]+y)
   line.lineTo(p[0]-x,p[1]-y)
   trail.tip=p
   return
  }
  line.lineTo(...p)
  trail.freshLine?.lineTo(...p)
  if(trail.extra)return extendExtra(trail.extra,o,last,p)
  if(trail.water)return trail.water.extend(last,p)
  if(trail.candy)return extendCandy(trail.candy,last,p,o.size)
  if(!fire)return
  const dx=p[0]-last[0],dy=p[1]-last[1],length=Math.hypot(dx,dy)
  if(!length)return
  let at=fire.next
  while(at<=length){
   flame(fire,last[0]+dx*at/length,last[1]+dy*at/length,o.size,dx/length,dy/length)
   at+=fire.next
  }
  fire.next=at-length
 }
 function makeTrail(o,n=o.pts.length){
  if(o.wash){
   const trail={tiles:new Map()}
   wetSegment(trail.tiles,o.size,o.pts[0],o.pts[0])
   for(let i=1;i<n;i++)extendTrail(trail,o,i)
   return trail
  }
  const line=new Path2D(),[x,y]=o.pts[0]
  if(o.chisel){
   line.moveTo(nibX(x,y)-.01,y)
   const trail={line,tip:o.pts[0]}
   for(let i=1;i<n;i++)extendTrail(trail,o,i)
   return trail
  }
  line.moveTo(x-.01,y);line.lineTo(x,y)
  const trail={line,extra:motionSteps[o.effect]?extraTrail(o):null,water:o.effect==='Water'?waterTrail(o):null,candy:o.effect==='Candy'?{distance:0,next:.71*o.size,palette:ribbonPalette(o.color),bands:new Path2D(),thin:new Path2D()}:null,ribbon:o.effect==='Ribbon'?ribbonTrail(o):null,fire:o.effect==='Fire'?fireTrail(o):null}
  for(let i=1;i<n;i++)extendTrail(trail,o,i)
  return trail
 }
 // Cut the center out of this stroke alone, preserving the picture below.
 let hollowLayer
 function drawHollow(c,o,line,dirty){
  const {width,height}=c.canvas
  hollowLayer??=document.createElement('canvas')
  if(hollowLayer.width!==width)hollowLayer.width=width
  if(hollowLayer.height!==height)hollowLayer.height=height
  const g=hollowLayer.getContext('2d'),s=Math.max(4,o.size*1.7)
  const box=dirty||[0,0,width,height]
  g.save()
  if(dirty){g.beginPath();g.rect(...box);g.clip()}
  g.clearRect(...box)
  g.lineJoin=g.lineCap='round'
  const p=ribbonPalette(o.color)
  function ring(scale,color){
   g.lineWidth=s*scale;g.strokeStyle=color
   mirrored(g,o,()=>g.stroke(line))
  }
  g.globalCompositeOperation='source-over'
  ring(1,p[0]);ring(.93,p[2]);ring(.84,p[4]);ring(.78,p[2]);ring(.65,p[1])
  g.globalCompositeOperation='destination-out'
  ring(.59,'#000')
  g.restore()
  c.drawImage(hollowLayer,...box,...box)
 }
 // Keep one seed per stroke. Distances scale with the brush on resize.
 function waterTrail(o){
  let seed=o.waterSeed??27421
  function random(){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   return seed/4294967296
  }
  const drops=[]
  let next=o.size*(.55+random()*1.55)
  function add(x,y){
   drops.push({x,y,length:.68+random()*1.72,width:.12+random()*.13,
    bend:(random()-.5)*.27,delay:random()*340,duration:470+random()*480})
  }
  return {drops,extend(a,b){
   const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)
   if(!len)return
   while(next<=len){
    add(a[0]+dx*next/len,a[1]+dy*next/len)
    next+=o.size*(3.25+random()*5.75)
   }
   next-=len
  },finish(){
   if(!drops.length)add(...o.pts[o.pts.length-1])
   return drops
  }}
 }
 // Orient gravity in paper coordinates even for reflected and rotated copies.
 function waterSites(c,o,water){
  const sites=[],drops=water.finish()
  mirrored(c,o,()=>{
   const m=c.getTransform()
   for(const d of drops){
    const {x,y}=m.transformPoint(d)
    sites.push({...d,x,y})
   }
  })
  return sites
 }
 function waterRuns(c,sites,s,p,elapsed){
  c.save();c.resetTransform()
  for(const d of sites){
   const t=Math.min(1,(elapsed-d.delay)/d.duration)
   if(t<=0)continue
   const flow=t*t*(3-2*t),h=.43+flow*d.length,w=d.width*(.6+.4*flow)
   const x=d.bend*flow,r=w*1.25
   c.save();c.translate(d.x,d.y);c.scale(s,s)
   // Taper both sides from the stream into a rounded, weighted bead.
   const body=new Path2D()
   body.moveTo(-w*1.9,.32)
   body.bezierCurveTo(-w*.6,.5,x-w*.52,h-r,x-r,h)
   body.bezierCurveTo(x-r,h+r*1.4,x+r,h+r*1.4,x+r,h)
   body.bezierCurveTo(x+w*.52,h-r,w*.6,.5,w*1.9,.32)
   c.fillStyle=p[2];c.fill(body)
   c.strokeStyle=p[3];c.lineWidth=.045;c.stroke(body)
   const gleam=new Path2D()
   gleam.moveTo(-w*.58,.44)
   gleam.quadraticCurveTo(x-w*.24,(h+.44)/2,x-w*.62,h-.04)
   c.lineCap='round';c.strokeStyle='#ffffffa8';c.lineWidth=.046;c.stroke(gleam)
   c.beginPath();c.ellipse(x-r*.39,h+r*.16,r*.25,r*.37,-.44,0,Math.PI*2)
   c.fillStyle='#ffffffe0';c.fill()
   c.beginPath();c.arc(x,h,r*.8,.22,1.55);c.strokeStyle=p[5];c.stroke()
   c.restore()
  }
  c.restore()
 }
 let settling=null
 function settleEffect(){
  if(settling)settling(Infinity)
 }
 function animateWater(o,water,snapshot){
  const sites=waterSites(ctx,o,water),p=ribbonPalette(o.color),s=o.size
  const end=Math.max(...sites.map(d=>d.delay+d.duration))
  if(!snapshot||!window.requestAnimationFrame||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
   ctx.save();if(o.inside)ctx.clip(insidePath(o.inside))
   waterRuns(ctx,sites,s,p,Infinity);ctx.restore();return
  }
  // Reuse the stroke backup as a clean wet layer. Only repaint drip regions.
  snapshot.getContext('2d').drawImage(pad,0,0)
  const regions=new Path2D()
  for(const d of sites)regions.rect(Math.floor(d.x-s)-2,Math.floor(d.y)-2,Math.ceil(2*s)+5,Math.ceil(3.4*s)+5)
  let start
  function frame(now){
   if(settling!==frame)return
   start??=now
   const elapsed=now===Infinity?Infinity:now-start
   ctx.save();ctx.clip(regions)
   ctx.drawImage(snapshot,0,0)
   if(o.inside)ctx.clip(insidePath(o.inside))
   waterRuns(ctx,sites,s,p,elapsed);ctx.restore()
   if(elapsed<end)requestAnimationFrame(frame)
   else settling=null
  }
  settling=frame;requestAnimationFrame(frame)
 }

 function drawTrail(c,o,{line,fire,ribbon,candy,water,extra,tip,tiles},dirty,wet=false){
  if(o.continuous)return drawContinuous(c,o,line,tip)
  if(o.wash)return drawWash(c,o,tiles,dirty,wet?0:1)
  if(o.chisel)return drawHighlighter(c,o,line,tip)
  if(extra)return drawExtra(c,o,line,extra,dirty?[dirty]:null,wet?0:1)
  if(['3D Tube','Stitch','Water'].includes(o.effect)){
   const p=ribbonPalette(o.color)
   mirrored(c,o,()=>magicLine(c,o.effect,p,line,o.size))
   if(water&&!wet)waterRuns(c,waterSites(c,o,water),o.size,p,Infinity)
   return
  }
  if(o.effect==='Hollow')return drawHollow(c,o,line,dirty)
  if(candy)return drawCandy(c,o,line,candy)
  if(ribbon)return drawRibbon(c,o,ribbon)
  if(!fire)return drawNeon(c,o,line)
  mirrored(c,o,()=>{
   c.lineJoin='round';c.lineCap='round'
   function layer(path,color,width,alpha=1){
    c.globalAlpha=alpha;c.strokeStyle=c.fillStyle=color;c.lineWidth=width*o.size
    if(path)c.fill(path)
    c.stroke(line)
   }
   layer(null,fire.outer,2,.09)
   layer(null,fire.outer,1.52,.2)
   layer(fire.rim,fire.edge,1.1)
   layer(fire.body,fire.outer,.98)
   layer(fire.gold,fire.inner,.66)
   layer(fire.hot,fire.core,.32)
  })
 }

 function drawNeon(c,o,path){
  const {hue,edge,core}=neonTip(o.color)
  mirrored(c,o,()=>{
   c.lineCap='round';c.lineJoin='round'
   function trace(width,alpha,color){
    c.globalAlpha=alpha;c.strokeStyle=color;c.lineWidth=o.size*width;c.stroke(path)
   }
   trace(2.9,.045,hue);trace(2.35,.08,hue);trace(1.86,.14,hue)
   trace(1.44,.23,hue);trace(1.08,.4,hue)
   trace(.83,1,edge);trace(.73,1,hue);trace(.53,1,o.color);trace(.31,1,core)
  })
 }
 let liveTrail=null
 // Bound live work to the tip. Composite the merged texture on release.
 function previewPaint(o,i,colors){
  const [x,y]=o.pts[i],s=o.size,[a,b,d]=colors
  const tail=new Path2D()
  tail.moveTo(x+.01,y);tail.lineTo(x,y)
  for(let j=i;j>0&&j>i-24;j--){
   if(o.inside&&!insidePoint(o.inside,o.pts[j])&&!insidePoint(o.inside,o.pts[j-1]))break
   tail.lineTo(...o.pts[j-1])
  }
  mirrored(ctx,o,()=>{
   ctx.lineCap=ctx.lineJoin='round'
   if(o.effect==='Puffy Paint'){ctx.strokeStyle=o.color;ctx.lineWidth=.94*s;ctx.stroke(tail);return}
   if(o.effect==='Water'){ctx.strokeStyle=o.color;ctx.lineWidth=1.48*s;ctx.stroke(tail);return}
   ctx.strokeStyle=a;ctx.lineWidth=1.46*s;ctx.stroke(tail)
   ctx.strokeStyle=b;ctx.lineWidth=.84*s;ctx.stroke(tail)
   ctx.strokeStyle=d||'#fffade';ctx.lineWidth=.36*s;ctx.stroke(tail)
  })
 }
 // Once a scale is three brush widths behind the nose its width is final.
 // Keep those scales in the stroke snapshot and revisit only the moving neck.
 function flushSnake(job){
  if(job!==liveTrail||!job.queued)return
  job.queued=false
  const t=job.extra,o=job.snake,s=o.size,g=base.getContext('2d')
  const first=job.fixed
  let l=base.width,r=0,top=base.height,bottom=0
  function include(x,y,radius){
   l=Math.min(l,x-radius);r=Math.max(r,x+radius)
   top=Math.min(top,y-radius);bottom=Math.max(bottom,y+radius)
  }
  if(job.oldTip)include(job.oldTip[0],job.oldTip[1],3.5*s)
  for(let j=first;j<t.nodes.length;j++){
   const [x,y,,along=0]=t.nodes[j]
   include(x,y,1.4*s)
   if(t.travel/s-along>=3)job.fixed=j+1
  }
  if(job.fixed>first)snakeRange(g,o,t,first,job.fixed,false)
  if(o.mirror!=='Off')ctx.drawImage(base,0,0)
  else{
   const x=Math.max(0,Math.floor(l)-2),y=Math.max(0,Math.floor(top)-2)
   const w=Math.min(base.width,Math.ceil(r)+2)-x,h=Math.min(base.height,Math.ceil(bottom)+2)-y
   if(w>0&&h>0)ctx.drawImage(base,x,y,w,h,x,y,w,h)
  }
  snakeRange(ctx,o,t,job.fixed,t.nodes.length,true)
  job.oldTip=t.tip
 }
 function previewTrail(o){
  let dirty
  const i=o.pts.length-1
  if(liveTrail.preview)return previewPaint(o,i,liveTrail.preview)
  if(i)extendTrail(liveTrail,o,i)
  if(o.effect==='Spiderweb'){
   const job=liveTrail
   job.web=o
   if(!i)return drawExtra(ctx,o,job.line,job.extra,null,0)
   if(job.queued)return
   job.queued=true
   if(window.requestAnimationFrame)requestAnimationFrame(()=>flushWeb(job))
   else flushWeb(job)
   return
  }
  if(o.continuous||o.chisel||o.wash||studioSteps[o.effect])return queueStudio(liveTrail,o,i)
  if(liveTrail.snake){
   const job=liveTrail
   if(job.queued)return
   job.queued=true
   if(i&&window.requestAnimationFrame)requestAnimationFrame(()=>flushSnake(job))
   else flushSnake(job)
   return
  }
  if(o.effect==='Lava')return previewPaint(o,i,o.blend)
  if(liveTrail.extra&&o.mirror!=='Off')return queueStudio(liveTrail,o,i)
  ctx.save()
  if(o.mirror==='Off'){
   // Only refresh the area touched by this movement.
   const [x,y]=o.pts[i],[a,b]=o.pts[i-1]||[x,y],r=Math.ceil(o.size*(liveTrail.extra?3.5:liveTrail.fire?3.6:(liveTrail.ribbon||liveTrail.candy)?2.6:1.5))+3
   dirty=[Math.floor(Math.min(x,a))-r,Math.floor(Math.min(y,b))-r,Math.ceil(Math.abs(x-a))+2*r+1,Math.ceil(Math.abs(y-b))+2*r+1]
   ctx.beginPath();ctx.rect(...dirty);ctx.clip()
  }
  ctx.drawImage(base,0,0)
  drawTrail(ctx,o,liveTrail,dirty,true)
  ctx.restore()
 }
 // Cache the illustrated glints; pointer moves only place small transparent tiles.
 const glints=new Map(),sparkleProgress=new WeakMap()
 function glint(color){
  if(glints.has(color))return glints.get(color)
  const tile=document.createElement('canvas')
  tile.width=tile.height=192
  const t=tile.getContext('2d'),channels=rgb(color)
  const mix=(target,f)=>hex(channels.map((v,i)=>v+(target[i]-v)*f))
  const edge=mix([41,18,102],.37),light=mix([255,255,255],.7)
  const halo=t.createRadialGradient(96,96,0,96,96,96)
  halo.addColorStop(0,color+'cc');halo.addColorStop(.34,color+'70')
  halo.addColorStop(.68,color+'22');halo.addColorStop(1,color+'00')
  t.fillStyle=halo;t.fillRect(0,0,192,192)
  t.translate(96,96)
  function star(width,height,paint){
   const p=new Path2D()
   p.moveTo(0,-height)
   p.bezierCurveTo(width*.13,-height*.23,width*.2,-height*.1,width,0)
   p.bezierCurveTo(width*.2,height*.1,width*.13,height*.23,0,height)
   p.bezierCurveTo(-width*.13,height*.23,-width*.2,height*.1,-width,0)
   p.bezierCurveTo(-width*.2,-height*.1,-width*.13,-height*.23,0,-height)
   p.closePath();t.fillStyle=paint;t.fill(p)
  }
  t.save();t.rotate(Math.PI/4);star(41,41,light);star(31,31,color);t.restore()
  star(72,91,edge);star(64,81,color);star(42,60,light);star(28,44,'#ffffff')
  if(glints.size>=32)glints.delete(glints.keys().next().value)
  glints.set(color,tile)
  return tile
 }
 function sparkleSegment(c,o,i){
  const [x,y]=o.pts[i],[a,b]=o.pts[i-1]||[x,y]
  const size=o.size,dist=Math.hypot(x-a,y-b)
  let state=sparkleProgress.get(o)
  if(!i||!state){
   state={next:0,index:0}
   sparkleProgress.set(o,state)
  }
  if(o.inside&&i&&!insidePoint(o.inside,o.pts[i])&&!insidePoint(o.inside,o.pts[i-1])){
   state.next=0;return
  }
  // Use distance, not event count, to space the stars. Advance only once
  // per cluster so every mirror and the gallery replay see the same pattern.
  while(state.next<=dist){
   const n=state.index++,f=dist?state.next/dist:0
   const u=a+(x-a)*f,v=b+(y-b)*f
   const angle=n*2.39996323-.7,dx=Math.cos(angle),dy=Math.sin(angle)
   const radius=size*[1.13,.53,.78,.47,1,.61][n%6]
   const main=glint(o.color),accent=glint('#ffbd23')
   mirrored(c,o,()=>{
    function stamp(tile,px,py,r){
     c.drawImage(tile,px-r,py-r,2*r,2*r)
    }
    stamp(main,u,v,radius)
    stamp(accent,u+dx*size*1.14,v+dy*size*1.14,size*(n%2?.22:.36))
    stamp(main,u-dy*size*.94,v+dx*size*.94,size*.26)
    c.fillStyle=o.color
    c.beginPath();c.arc(u-dx*size*.81,v-dy*size*.81,size*.082,0,Math.PI*2);c.fill()
   })
   state.next+=size*(.98+.18*Math.cos(n*2.17))
  }
  state.next-=dist
 }


 function segment(c,o,i){
  if(!o.inside)return paintSegment(c,o,i)
  c.save();c.clip(insidePath(o.inside))
  paintSegment(c,o,i);c.restore()
 }
 // Stamp coordinates are in brush widths. The picker uses the same artwork.
 function magicLine(c,name,p,path,s){
  c.lineCap=c.lineJoin='round'
  function stroke(w,color){
   c.lineWidth=w*s;c.strokeStyle=color;c.stroke(path)
  }
  if(name==='Lightning'){
   stroke(.65,p[2]+'35');stroke(.36,p[2]+'88');stroke(.19,p[2]);stroke(.074,'white')
  }else if(name==='Stitch'){
   c.setLineDash([.62*s,.45*s])
   stroke(.25,p[0]);stroke(.18,p[2]);stroke(.055,p[4])
  }else if(name==='Water'){
   stroke(1.03,p[2])
   c.translate(-.045*s,-.1*s);stroke(.56,p[5]+'52')
   c.translate(-.08*s,-.13*s);stroke(.14,'#ffffff68')
   c.setLineDash([1.26*s,.42*s,.19*s,.74*s,.58*s,.34*s])
   stroke(.077,'#ffffffed')
  }else if(name==='Flower Power'||name==='Frost'){
   stroke(.14,p[0]);stroke(.086,p[2])
  }else{
   stroke(1.16,p[0]);stroke(1.08,p[1]);stroke(.9,p[2])
   c.translate(-.07*s,-.11*s);stroke(.58,p[3])
   c.translate(-.06*s,-.09*s);stroke(.27,p[4]);stroke(.098,p[5])
  }
 }
 function magicMark(c,name,p,blend,n,icon=false){
  const [dark,shade,ink,light,pale,ice]=p
  const tau=Math.PI*2,phase=n*2.39996323
  const oval=(x,y,w,h,color,angle=0)=>{
   c.beginPath();c.ellipse(x,y,w,h,angle,0,tau);c.fillStyle=color;c.fill()
  }
  function path(d,color,width){
   const a=new Path2D(d)
   if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke(a)}
   else{c.fillStyle=color;c.fill(a)}
  }
  function gem(x,y,r){
   c.save();c.translate(x,y);c.scale(r,r)
   path('M0 -1 Q.05 -.08 .64 0 Q.05 .08 0 1 Q-.05 .08 -.64 0 Q-.05 -.08 0 -1','white')
   c.restore()
  }
  function leaf(color){
   path('M-.86 0 Q-.3 -1.06 .98 0 Q-.22 .97 -.86 0',color)
   path('M-.86 0 Q-.3 -1.06 .98 0 Q0 -.15 -.86 0','#ffffff47')
   path('M-1 .07 Q-.1 -.13 .8 0 M-.45 -.04 L-.15 -.31 M-.12 -.05 L.14 .21 M.13 -.05 L.38 -.2','#14322b88',.045)
  }
  c.lineCap=c.lineJoin='round'
  switch(name){
   case 'Bubbles':{
    if(!icon)c.translate(0,.46*Math.sin(phase))
    const r=icon?1.05:.38+.51*(.5+.5*Math.cos(phase))
    c.scale(r,r)
    oval(0,0,1,1,ink+'38')
    c.beginPath();c.arc(0,0,.94,0,tau);c.strokeStyle=ink;c.lineWidth=.1;c.stroke()
    path('M-.9 -.23 Q-.7 -.96 .22 -.91 Q-.62 -.69 -.9 -.23','#fff')
    path('M-.75 .44 Q0 1.39 .79 .34 Q0 .95 -.75 .44','#ff92da')
    path('M.28 .76 Q.87 .52 .78 -.28 Q.55 .43 .28 .76','#50efff')
    oval(-.46,-.48,.21,.105,'white',-.7);oval(-.66,-.13,.07,.07,'white')
    gem(.69,-.56,.29);break
   }
   case 'Frost':
    c.rotate(phase)
    for(let j=0;j<6;j++){
     const d='M0 0 V-1.09 M-.25 -.84 L0 -.57 L.25 -.84 M-.17 -.49 L0 -.31 L.17 -.49'
     path(d,ink,.145);path(d,ice,.059);c.rotate(tau/6)
    }
    gem(0,0,.43);break
   case 'Flower Power':
    c.rotate(phase)
    if(n%2){leaf(blend[2]);break}
    c.save();c.translate(.48,.46);c.rotate(.75);c.scale(.8,.8);leaf(blend[2]);c.restore()
    for(let j=0;j<7;j++){
     oval(0,-.51,.27,.45,blend[(n/2)%2]);oval(-.08,-.67,.092,.17,'#ffffff66')
     c.rotate(tau/7)
    }
    oval(0,0,.35,.35,'#af5711');oval(0,-.04,.31,.31,'#ffcd19');oval(-.09,-.15,.115,.07,'#fff7b0');break
   case 'Galaxy':
    c.rotate(phase)
    for(let j=0;j<6;j++)oval(0,0,1.38-j*.11,.98-j*.105,blend[0]+'52')
    for(let j=0;j<22;j++){
     const a=j*2.4,r=Math.sqrt(j/22)
     oval(Math.sin(a)*r,Math.cos(a)*r*.78,.25,.19,blend[1+j%2]+'38')
     oval(Math.sin(a)*r,Math.cos(a)*r*.78,.024,.024,'white')
    }
    if(!(n%8)){
     oval(0,0,.45,.45,blend[2]);oval(.09,.06,.37,.38,blend[1])
     c.beginPath();c.ellipse(0,0,.8,.135,-.39,0,tau);c.strokeStyle='#ffefa9';c.lineWidth=.069;c.stroke()
    }
    gem(-.54,-.45,.23);break
   case 'Water':
    c.translate(0,icon?0:n%2?.83:-.83)
    c.rotate(n%2?2.6:-.53)
    if(!icon)c.scale(.46,.46)
    path('M0 -1 Q1.28 .8 0 .9 Q-1.28 .8 0 -1',ink+'c9')
    path('M-.31 .39 Q-.4 .1 -.14 -.23','white',.1);break
   case 'Feathers':
    c.rotate((n%2?.34:-.34)+.9)
    path('M-.93 .06 Q-.89 -.88 .02 -.55 L-.04 -.34 L.17 -.51 Q.85 -.35 1.25 0 Q.63 .54 .39 .43 L.21 .24 L.26 .47 Q-.68 .79 -.93 .06',ink)
    path('M-.93 .06 Q-.44 .04 1.25 0 Q.63 .54 .39 .43 L.21 .24 L.26 .47 Q-.68 .79 -.93 .06',shade)
    for(let j=0;j<11;j++){
     const x=-.83+j*.148,h=.43*(1-x*x)
     c.beginPath();c.moveTo(x+.28,-h);c.lineTo(x,0);c.lineTo(x+.28,h)
     c.lineWidth=.055;c.strokeStyle=j%3?pale:ice;c.stroke()
    }
    path('M-1.31 .14 Q-.32 -.04 1.14 0',ice,.075);break
   case 'Jewels':
    c.rotate(phase)
    path('M-1 -.32 L-.54 -.83 H.54 L1 -.32 L0 .93 Z',dark)
    path('M-.94 -.32 L-.51 -.76 H.51 L.94 -.32 Z',pale)
    path('M-.94 -.29 H.94 L0 .8 Z',ink)
    path('M-.46 -.29 H.46 L0 .8 Z',light)
    path('M-.46 -.29 L0 -.76 L.46 -.29 Z',ice)
    path('M0 .8 L.46 -.29 H.94 Z',shade)
    gem(.52,-.64,.46);break
   case 'Paw Prints':
    if(!icon){c.translate(0,n%2?.46:-.46);c.rotate(Math.PI/2+(n%2?.13:-.13));c.scale(.74,.74)}
    path('M-.64 .53 C-.64 .27 -.21 -.16 0 -.16 S.64 .27 .64 .53 C.64 .99 .21 .65 0 .65 S-.64 .99 -.64 .53',ink)
    for(const k of [-1,1]){
     oval(.28*k,-.62,.22,.34,ink,.16*k);oval(.77*k,-.19,.2,.3,ink,.47*k)
    }
    break
   case 'Leaves':c.rotate(Math.sin(phase)*1.34);leaf(n%3?ink:light);break
   case 'Fireworks':
    c.rotate(phase)
    for(let j=0;j<22;j++){
     const h=1.15+.48*Math.sin(j*4)
     c.beginPath();c.moveTo(0,-.12);c.lineTo(.12,-h)
     c.strokeStyle=blend[j%3];c.lineWidth=.068;c.stroke()
     oval(.14,-h-.17,.055,.093,blend[(j+1)%3])
     if(j%4===0)gem(.1,-h,.19)
     c.rotate(tau/22)
    }
    oval(0,0,.24,.24,'#ffce00');gem(0,0,.36);break
   case 'Scales':
    for(const k of [-1,1,0]){
     c.save();c.translate(k?0:.27,k*.59)
     oval(0,0,.63,.49,dark);oval(-.04,0,.57,.425,k?light:ink)
     path('M.18 -.32 Q.59 -.02 .2 .3',pale,.1);oval(.23,-.19,.11,.06,ice,.8)
     c.restore()
    }
    break
   case 'Swirl':
    for(let j=0;j<3;j++){
     path('M0 0 C.5 .7 1.74 -.56 .08 -1.16 Q1.04 -.52 0 0',['#6727ce','#ff4a96','#1bbad7'][j])
     c.rotate(tau/3)
    }
    break
   case 'Magnet':
    c.rotate(.57);path('M-.67 -.87 V0 A.67 .67 0 0 0 .67 0 V-.87','#ed2046',.57)
    c.lineCap='butt';path('M-.67 -1.14 V-.57 M.67 -1.14 V-.57','#5479b9',.57);break
  }
 }
 // Snapshot just the affected patch. Each concentric band samples the same
 // original pixels so a twist never feeds back into itself within one dab.
 let warpTile
 function warp(c,name,x,y,size,strength,angle,n){
  // Read pixels in canvas coordinates even when the brush is reflected.
  const m=c.getTransform(),point=m.transformPoint({x,y})
  const vx=Math.cos(angle),vy=Math.sin(angle)
  angle=Math.atan2(m.b*vx+m.d*vy,m.a*vx+m.c*vy)
  const direction=Math.sign(m.a*m.d-m.b*m.c)
  x=Math.round(point.x);y=Math.round(point.y)
  const r=Math.max(7,Math.ceil(size*1.85)),d=2*r
  if(x+r<0||y+r<0||x-r>=c.canvas.width||y-r>=c.canvas.height)return
  warpTile??=document.createElement('canvas')
  if(warpTile.width!==d)warpTile.width=warpTile.height=d
  const src=warpTile.getContext('2d')
  src.clearRect(0,0,d,d)
  src.drawImage(c.canvas,Math.round(x)-r,Math.round(y)-r,d,d,0,0,d,d)
  c.save();c.resetTransform();c.translate(x,y)
  for(let j=10;j>0;j--){
   const t=(11-j)/10,amount=t*t*strength
   c.save();c.beginPath();c.arc(0,0,r*j/10,0,Math.PI*2);c.clip()
   if(name==='Swirl')c.rotate(direction*.32*amount)
   else{
    if(n)c.translate(Math.cos(angle)*r*.105*amount,Math.sin(angle)*r*.105*amount)
    const z=1+.14*amount;c.scale(z,z)
   }
   c.drawImage(warpTile,-r,-r);c.restore()
  }
  c.restore()
 }
 // A new launch is one saved mark. Old drawings keep their stamped fireworks.
 function launchSpark(c,o,x,y,n,s){
  const phase=n*2.4,shade=o.blend[n%3]
  mirrored(c,o,()=>{
   c.translate(x,y);c.scale(s,s)
   function dot(x,y,r,color){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()
   }
   dot(0,0,.23,shade+'38');dot(0,0,.097,shade);dot(0,0,.04,'#fffbd0')
   const a=.34*Math.cos(phase),b=.36*Math.sin(phase)
   dot(a,b,.061,o.blend[(n+1)%3])
   if(n%4===0){
    c.translate(a,b);c.rotate(phase)
    c.fillStyle=shade
    c.fill(new Path2D('M0 -.24 L.045 -.05 L.17 0 L.045 .05 L0 .24 L-.045 .05 L-.17 0 L-.045 -.05Z'))
   }
  })
 }
 function fireworkBurst(c,o,t){
  const [x,y]=o.pts[o.pts.length-1],s=Math.max(3,o.size),colors=o.blend
  // The original stamp reached about 1.85 brush widths from its center.
  const radius=6.48*(1-Math.pow(1-t,3)),fall=.52*t*t
  c.save()
  if(o.inside)c.clip(insidePath(o.inside))
  mirrored(c,o,()=>{
   c.translate(x,y);c.scale(s,s);c.lineCap='round'
   function dot(x,y,r,color){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()
   }
   const flash=1-t
   dot(0,0,.96+flash*1.6,colors[1]+'42')
   for(let i=0;i<48;i++){
    const a=i*Math.PI/24+.048*Math.sin(i*7),d=radius*(i%2 ? .55 : .91)*(1+.09*Math.sin(i*11))
    const dx=d*Math.cos(a),dy=d*Math.sin(a),color=colors[i%3]
    const ray=new Path2D(),start=.05+.16*t
    ray.moveTo(dx*start,dy*start)
    ray.quadraticCurveTo(dx*.54,dy*.54,dx*.89,dy*.89+fall*.79)
    c.strokeStyle=color+'44';c.lineWidth=.22;c.stroke(ray)
    c.strokeStyle=color;c.lineWidth=i%2 ? .065 : .095;c.stroke(ray)
    dot(dx,dy+fall,.23,color+'48');dot(dx,dy+fall,.13,color)
    dot(dx,dy+fall,.058,'#fffed6')
    if(i%3===0)dot(dx*.68,dy*.68+fall*.46,.085,'#fff')
    if(i%4===0){
     c.save();c.translate(dx,dy+fall);c.rotate(a*.5)
     c.fillStyle=color
     c.fill(new Path2D('M0 -.43 L.08 -.08 L.31 0 L.08 .08 L0 .43 L-.08 .08 L-.31 0 L-.08 -.08Z'))
     dot(0,0,.09,'white');c.restore()
    }
   }
   dot(0,0,.55+flash,colors[1]);dot(0,0,.32+flash,'#fffce0')
  })
  c.restore()
 }
 function explode(o){
  if(!window.requestAnimationFrame||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
   fireworkBurst(ctx,o,1);return
  }
  const [x,y]=o.pts[o.pts.length-1],r=Math.ceil(Math.max(o.size,3)*7.6)+2
  const box=o.mirror==='Off'?[Math.floor(x-r),Math.floor(y-r),2*r,2*r]:[0,0,pad.width,pad.height]
  const snapshot=document.createElement('canvas')
  snapshot.width=box[2];snapshot.height=box[3]
  snapshot.getContext('2d').drawImage(pad,-box[0],-box[1])
  let start
  function frame(now){
   if(settling!==frame)return
   start??=now
   const t=now===Infinity?1:Math.min(1,(now-start)/720)
   ctx.drawImage(snapshot,box[0],box[1])
   fireworkBurst(ctx,o,t)
   if(t<1)requestAnimationFrame(frame)
   else settling=null
  }
  settling=frame;requestAnimationFrame(frame)
 }

 const magicProgress=new WeakMap()
 function magicSegment(c,o,i){
  const name=o.effect,[x,y]=o.pts[i],[a,b]=o.pts[i-1]||[x,y]
  const s=Math.max(3,o.size),dx=x-a,dy=y-b,len=Math.hypot(dx,dy),angle=Math.atan2(dy,dx)
  let state=magicProgress.get(o)
  if(!i||!state){
   state={next:0,index:0,p:ribbonPalette(name==='Flower Power'?o.blend[2]:o.color)}
   magicProgress.set(o,state)
  }
  if(o.inside&&i&&!insidePoint(o.inside,[x,y])&&!insidePoint(o.inside,[a,b])){
   state.next=0;state.last=null;return
  }
  if(name==='Flower Power'||name==='Frost'){
   const line=new Path2D();line.moveTo(a,b);line.lineTo(x,y)
   mirrored(c,o,()=>magicLine(c,name,state.p,line,s))
  }
  const step=s*(o.launch ? .18 : magicSpacing[name])
  while(state.next<=len){
   const f=len?state.next/len:0,u=a+f*dx,v=b+f*dy,n=state.index++
   state.next+=step
   if(o.launch){launchSpark(c,o,u,v,n,s);continue}
   if(warps.has(name)){
    mirrored(c,o,()=>warp(c,name,u,v,s,o.strength||2,angle,n))
    continue
   }
   if(name==='Fireworks'&&n){
    const fuse=new Path2D()
    fuse.moveTo(...state.last);fuse.lineTo(u,v)
    mirrored(c,o,()=>{c.strokeStyle=o.blend[n%3];c.lineWidth=.085*s;c.setLineDash([.12*s,.25*s]);c.stroke(fuse)})
   }
   if(name==='Fireworks')state.last=[u,v]
   if(name==='Lightning'){
    const j=.29*s*Math.sin(n*2.31),px=u-Math.sin(angle)*j,py=v+Math.cos(angle)*j
    const bolt=new Path2D()
    bolt.moveTo(...(state.last||[u-.4*s,v-.91*s]))
    if(!state.last){bolt.lineTo(u-.62*s,v-.13*s);bolt.lineTo(u+.18*s,v-.46*s)}
    bolt.lineTo(px,py);state.last=[px,py]
    if(n%4===0){
     const k=n%8?1:-1
     bolt.lineTo(px+s*.55,py+s*.54*k);bolt.lineTo(px+s*.42,py+s*.67*k);bolt.lineTo(px+s,py+s*k)
    }
    mirrored(c,o,()=>magicLine(c,name,state.p,bolt,s))
    continue
   }
   mirrored(c,o,()=>{
    c.translate(u,v);c.rotate(angle);c.scale(s,s)
    magicMark(c,name,state.p,o.blend,n)
   })
  }
  state.next-=len
 }

 // One path per animation frame during input, one path per stroke on restore.
 // Leave the pattern in paper coordinates even as the individual paths change.
 function printStroke(c,o,from,to,ink=designs.paint(c,o.design)){
  const pts=o.pts
  if(from>=to)return
  const [x,y]=pts[Math.max(0,from-1)]
  const path=new Path2D()
  path.moveTo(from?x:x-.01,y)
  for(let i=from;i<to;i++)path.lineTo(...pts[i])
  mirrored(c,o,()=>{
   c.strokeStyle=ink;c.lineCap=c.lineJoin='round';c.lineWidth=o.size
   c.stroke(path)
  })
 }
 let activePrint=null
 function flushPrint(job){
  if(!job||activePrint!==job)return
  job.queued=false
  const end=job.op.pts.length
  if(job.next===end)return
  const clip=job.local&&brushClip(job.op.inside,job.op.pts,job.next,job.op.size/2+2)
  if(clip){ctx.save();ctx.clip(clip)}
  printStroke(ctx,job.op,job.next,end)
  if(clip)ctx.restore()
  job.next=end
 }
 function queuePrint(){
  const job=activePrint
  if(job.queued)return
  job.queued=true
  if(window.requestAnimationFrame)requestAnimationFrame(()=>flushPrint(job))
  else flushPrint(job)
 }
 function paintSegment(c,o,i){
  if(o.kind==='pen'&&magicSpacing[o.effect])return magicSegment(c,o,i)
  if(o.kind==='pen'&&o.effect==='Sparkle')return sparkleSegment(c,o,i)
  if(o.inside&&i&&!insidePoint(o.inside,o.pts[i])&&!insidePoint(o.inside,o.pts[i-1]))return
  const [x,y]=o.pts[i],[a,b]=o.pts[i-1]||[x-.1,y],s=o.size
  mirrored(c,o,()=>{
   const stroke=(color,width,dx=0,dy=0)=>{
    c.strokeStyle=color;c.lineWidth=width;c.lineCap='round'
    c.beginPath();c.moveTo(a+dx,b+dy);c.lineTo(x+dx,y+dy);c.stroke()
   }
   if(o.kind==='erase')return stroke('white',s*1.6)
   if(o.design)return stroke(designs.paint(c,o.design),s)
   if(o.effect==='Rainbow'&&o.blend){
    const phase=i/7,j=Math.floor(phase),t=phase-j,n=o.blend.length
    const from=rgb(o.blend[j%n]),to=rgb(o.blend[(j+1)%n])
    return stroke(hex(from.map((v,k)=>v+(to[k]-v)*t)),s)
   }
   if(o.effect==='Rainbow')return stroke('hsl('+i*7+',92%,52%)',s)


   if(penEffects[o.effect]||extraArt[o.medium])return extraStroke(c,o,i)
   if(o.medium==='Colored Pens')return stroke(o.color,Math.max(1,s*.25))
   if(o.medium==='Markers'){c.globalAlpha=.8;stroke(o.color,s*1.2);return}
   if(o.medium==='Brushes'){
    c.globalAlpha=.65;stroke(o.color,s)
    if(o.batched){
     c.globalAlpha=.4;c.lineWidth=s*.12;c.beginPath()
     for(let j=-3;j<=3;j++){
      const dx=j*s*.14,dy=j*s*.16
      c.moveTo(a+dx,b+dy);c.lineTo(x+dx,y+dy)
     }
     c.stroke();return
    }
    c.globalAlpha=.35;for(let j=-3;j<=3;j++)stroke(o.color,s*.12,j*s*.14,j*s*.16)
    return
   }
   const width=o.medium==='Crayons'?s:s*.42
   c.globalAlpha=.55;stroke(o.color,width*.64)
   let seed=1+i*9127
   const rand=()=>((seed=seed*16807%2147483647)/2147483647)-.5
   if(o.batched){
    c.globalAlpha=.68;c.lineWidth=Math.max(1,width*.095);c.beginPath()
    for(let j=0;j<13;j++){
     const dx=rand()*width,dy=rand()*width
     c.moveTo(a+dx,b+dy);c.lineTo(x+dx,y+dy)
    }
    c.stroke();return
   }
   c.globalAlpha=.58
   for(let j=0;j<13;j++)stroke(o.color,Math.max(1,width*.095),rand()*width,rand()*width)
  })
 }
 function apply(c,o,cachedPart){
  c.save()
  const [x,y]=o.pts?.[0]||[0,0], [u,v]=o.pts?.[o.pts.length-1]||[0,0]
  c.lineWidth=o.size||1;c.strokeStyle=c.fillStyle=designs.paint(c,o.color||'#192955')
  switch(o.kind){
   case 'raster':{
    const img=raster(o)
    if(img.naturalWidth)c.drawImage(img,(c.canvas.width-o.w)/2,(c.canvas.height-o.h)/2,o.w,o.h)
    break
   }
   case 'item':drawItem(c,o);break
   case 'clear':blank(c);break
   case 'scene':scene(c,o.name,o);break
   case 'fill':flood(c,Math.max(0,Math.min(c.canvas.width-1,Math.round(x))),Math.max(0,Math.min(c.canvas.height-1,Math.round(y))),o.design||o.color,sceneInk.get(c),o.replaceMagic);break
   case 'pen':case 'erase':
    if(o.inside)c.clip(insidePath(o.inside))
    if(o.design)printStroke(c,o,0,o.pts.length)
    else if(usesTrail(o))drawTrail(c,o,makeTrail(o))
    else for(let i=0;i<o.pts.length;i++)paintSegment(c,o,i)
    if(o.launch&&o!==gesture)fireworkBurst(c,o,1)
    break
   case 'stickers':
    if(o.flora){drawFlora(c,o.label,o.flora,x,y,o.fontSize);break}
    if(stickers.has(o.label)){(o.outline?outlineSticker:placeSticker)(c,o.label,x,y,o.fontSize);break}
   case 'text':
    if(o.face){drawLetters(c,o,x,y);break}
    c.font='bold '+(o.fontSize||o.size*2+34)+'px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(o.label,x,y);break
   case 'shapes':{
    const w=u-x,h=v-y
    c.beginPath();c.lineJoin='round'
    if(o.label==='Circle')c.ellipse(x+w/2,y+h/2,Math.abs(w/2),Math.abs(h/2),0,0,Math.PI*2)
    else if(o.vertices&&o.label!=='Line')outline(c,o.vertices)
    else if(o.label==='Box'||o.label==='Square')c.rect(x,y,w,h)
    else if(o.label==='Pentagon')outline(c,pentagon(x,y,u,v))
    else if(o.label==='Triangle')outline(c,[[x+w/2,y],[x,v],[u,v]])
    else{c.moveTo(x,y);c.lineTo(u,v)}
    if(o.w&&o.label!=='Line'){c.fillStyle=designs.paint(c,o.interior||'white');c.fill()}
    c.stroke();break
   }
   case 'select':{
    const part=cachedPart||extract(c,o)
    if(!o.copy){outline(c,o.pts);c.fillStyle='white';c.fill()}
    if(!o.remove){
     c.translate(o.cx+o.dx,o.cy+o.dy);c.rotate(o.angle);c.scale(o.scale*(o.flip?-1:1),o.scale)
     c.drawImage(part,-o.cx,-o.cy)
    }
    break
   }
  }
  c.restore()
 }
 // Keep the ink above the paint canvas so erase, lasso and clear leave it intact.
 const bookLayers=new WeakMap(),paperBounds=new WeakMap()
 const lines=document.createElement('canvas')
 lines.className='book-lines';lines.hidden=true;lines.setAttribute('aria-hidden','true');pad.after(lines)
 function bounds(img){
  if(paperBounds.has(img))return paperBounds.get(img)
  const tile=document.createElement('canvas'),k=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight))
  const w=tile.width=Math.round(img.naturalWidth*k),h=tile.height=Math.round(img.naturalHeight*k)
  const c=tile.getContext('2d');blank(c);c.drawImage(img,0,0,w,h)
  const pixels=c.getImageData(0,0,w,h).data
  let l=w,t=h,r=0,b=0
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   if(pixels[4*(y*w+x)]>190)continue
   l=Math.min(x,l);r=Math.max(x,r);t=Math.min(y,t);b=Math.max(y,b)
  }
  const rect=r>l&&b>t?[l/k,t/k,(r-l+1)/k,(b-t+1)/k]:[0,0,img.naturalWidth,img.naturalHeight]
  paperBounds.set(img,rect);return rect
 }
 function bookLayer(c,d,img){
  const key=[d.book.id,d.w,d.h,d.bookW,d.bookH].join('/')
  if(bookLayers.get(c)?.key===key)return
  const sheet=c===ctx?lines:document.createElement('canvas')
  sheet.width=d.w;sheet.height=d.h;sheet.className='book-lines'
  const g=sheet.getContext('2d',{willReadFrequently:true})
  blank(g)
  const rect=bounds(img),scale=.95*Math.min((d.bookW||d.w)/rect[2],(d.bookH||d.h)/rect[3])
  const w=rect[2]*scale,h=rect[3]*scale
  g.drawImage(img,...rect,(d.w-w)/2,(d.h-h)/2,w,h)
  const pixels=g.getImageData(0,0,d.w,d.h).data,wall=new Uint8Array(d.w*d.h)
  for(let i=0;i<wall.length;i++)wall[i]=pixels[4*i]<175?1:0
  const layer={key,wall,img,lookup:c===ctx?indexPaper(d.w,d.h,wall):null}
  bookLayers.set(c,layer)
  if(c===ctx){lines.hidden=false;lines.style.transform=pad.style.transform}
  else if(c.canvas.parentElement?.classList.contains('playing'))c.canvas.after(sheet)
 }
 function assisted(){return doc.book?data.bookInside!==false:!!data.stayInside}
 // A previously saved flat PNG can be the bottom layer of a new document.
 let imported=null
 function raster(op){
  if(!imported || imported.src!==op.src){
   imported=new Image()
   imported.src=op.src
  }
  return imported
 }
 const restores=new WeakMap()
 let staging=null
 function rebuild(c,d){
  const ops=layers(d.ops),pendingImages=new Set()
  restores.delete(c)
  const template=d.book&&(bookLayers.get(c)?.img||session?.image?.(d.book.id))
  if(template&&!template.naturalWidth&&!template.dataset.failed)pendingImages.add(template)
  for(const op of ops){
   if(op.kind==='raster'){
    const img=raster(op)
    if(!img.naturalWidth&&!img.dataset.failed)pendingImages.add(img)
   }
   const sheet=op.art?.flora||op.flora||(!op.outline&&op.kind==='stickers'&&stickers.get(op.label)?.key)
   const name=sheet||(op.illustrated&&backgrounds[op.name]&&op.name)
   if(name){
    const image=background(name)
    if(!image.naturalWidth&&!image.dataset.failed)pendingImages.add(image)
   }
  }
  if(pendingImages.size){
   restores.set(c,pendingImages)
   function ready(event){
    if(restores.get(c)!==pendingImages)return
    if(event.type==='error')event.target.dataset.failed='true'
    pendingImages.delete(event.target)
    if(!pendingImages.size){
     if(c===ctx&&doc!==d)return
     if(c===ctx)boundaryPage=null
     rebuild(c,d)
    }
   }
   for(const image of pendingImages){
    image.addEventListener('load',ready,{once:true})
    image.addEventListener('error',ready,{once:true})
   }
   return
  }
  if(template?.naturalWidth)bookLayer(c,d,template)
  else if(template){if(c===ctx)note('Could not load this page');return}
  // Fill reads the visible canvas directly and also runs on restored layers.
  // Composite restored layers offscreen so intermediate marks never flash.
  let target=c
  if(c===ctx&&ops.length){
   if(!staging)staging=document.createElement('canvas')
   if(staging.width!==d.w)staging.width=d.w
   if(staging.height!==d.h)staging.height=d.h
   target=staging.getContext('2d',{willReadFrequently:true})
  }
  if(template)bookLayers.set(target,bookLayers.get(c))
  else bookLayers.delete(target)
  blank(target)
  for(let i=0;i<ops.length;i++){
   const op=ops[i]
   if(mergedOp(op)){
    trackMark(target,op)
    while(samePaint(op,ops[i+1]))trackMark(target,ops[++i])
    mergePaint(target,ops,i)
    continue
   }
   if(op.illustrated&&!op.sceneW){op.sceneW=d.w;op.sceneH=d.h}
   apply(target,op)
   trackMark(target,op)
  }
  if(target!==c){
   designAreas.delete(c)
   if(designAreas.has(target)){
    designAreas.set(c,designAreas.get(target))
    designAreas.delete(target)
   }
   if(sceneInk.has(target))sceneInk.set(c,sceneInk.get(target))
   else sceneInk.delete(c)
   c.drawImage(staging,0,0)
  }
 }
 let boundaryPage=null
 function render(){boundaryPage=null;if(doc&&ctx)rebuild(ctx,doc)}
 // Build from original line art only. Never sample the painted sheet, even
 // after bucket fills, background changes or Magic Tools strokes.
 function drawingBoundaries(){
  const book=bookLayers.get(ctx),outline=sceneInk.get(ctx)
  const scene=outline&&sceneRegions.get(outline)
  const wall=book?.wall||scene?.wall||outline
  const frame=scene?.frame||(outline?sceneFrame(pageOps(doc.ops)[0],doc.w,doc.h):null)
  const stickers=layers(doc.ops).filter(o=>o.kind==='item'&&o.art.kind==='stickers')
  if(!stickers.length){
   if(!wall)return {}
   return {lookup:book?.lookup||scene?.lookup||indexPaper(doc.w,doc.h,wall,frame)}
  }
  // Draw uncolored stickers at their current scale, position and rotation.
  // Opaque sticker interiors cover any scene lines underneath them.
  const tile=document.createElement('canvas')
  tile.width=doc.w;tile.height=doc.h
  try{
   const c=tile.getContext('2d',{willReadFrequently:true})
   for(const item of stickers)drawItem(c,{...item,fills:[]})
   const pixels=c.getImageData(0,0,doc.w,doc.h).data
   const combined=inkMask(pixels)
   if(wall)for(let i=0;i<combined.length;i++)if(pixels[i*4+3]<=64)combined[i]=wall[i]
   return {lookup:indexPaper(doc.w,doc.h,combined,frame)}
  }finally{tile.width=tile.height=1}
 }
 function lockStroke(op,p){
  boundaryPage??=drawingBoundaries()
  if(!boundaryPage.lookup)return
  const mask=boundaryPage.lookup(p)
  if(mask===false)return false
  if(mask){
   op.inside=mask
   if(mask!==boundaryPage.last)insideFlash(pad,mask)
  }
  boundaryPage.last=mask
 }
 function changed(){
  button('undo').disabled=!doc.ops.length
  button('redo').disabled=!redo.length
 }
 function commit(op,paint=true){
  if(op.kind==='scene'||op.kind==='clear'||op.kind==='item'||op.kind==='select')boundaryPage=null
  if(paint){restores.delete(ctx);apply(ctx,op)}
  trackMark(ctx,op)
  // Expand the artwork bounds only when a mark uses the extra paper.
  if(op.kind==='scene'||op.kind==='clear'||op.kind==='select'||op.kind==='item'){
   doc.contentW=doc.w;doc.contentH=doc.h
  }else if(op.pts){
   const margin=op.wash?op.size*1.4:op.launch?Math.max(op.size,3)*7.6:op.effect==='Dragon'?op.size*dragonRadius:motionSteps[op.effect]?op.size*3:op.waterSeed!=null?op.size*3.4:op.fontSize?op.fontSize/2:op.size||0
   for(const [x,y] of op.pts){
    doc.contentW=Math.min(doc.w,Math.max(doc.contentW||doc.w,Math.abs(2*x-doc.w)+2*margin))
    doc.contentH=Math.min(doc.h,Math.max(doc.contentH||doc.h,Math.abs(2*y-doc.h)+2*margin))
   }
  }
  doc.ops.push(op);redo=[];changed()
 }
 function fitPaper(){
  if(!doc||root.hidden||!area.clientWidth||!area.clientHeight)return
  const width=area.clientWidth,height=area.clientHeight
  const density=Math.min(2,1600/Math.max(width,height))
  const w=Math.max(1,Math.round(width*density)),h=Math.max(1,Math.round(height*density))
  if(doc.w===w&&doc.h===h)return
  settleEffect();releaseStroke();deselect();resetView()
  // Keep a centered content rectangle independent of the current paper.
  // Repeated orientation changes must not progressively shrink the strokes.
  const oldW=doc.w,oldH=doc.h
  const cw=doc.contentW||oldW,ch=doc.contentH||oldH
  const scale=Math.min(w/cw,h/ch)
  const mapX=x=>(x-oldW/2)*scale+w/2,mapY=y=>(y-oldH/2)*scale+h/2
  if(doc.printUnit)doc.printUnit*=scale
  const resizedMasks=new Map()
  for(const op of [...doc.ops,...redo,selection,gesture]){
   if(op?.design){
    const p=op.design
    op.design={...p,period:p.period*scale,x:mapX(p.x||0),y:mapY(p.y||0)}
   }
   if(op?.inside){
    const m=op.inside
    if(!resizedMasks.has(m))resizedMasks.set(m,{runs:m.runs,x:mapX(m.x),y:mapY(m.y),k:m.k*scale})
    op.inside=resizedMasks.get(m)
   }
   if(op?.kind==='raster'){op.w*=scale;op.h*=scale}
   if(op?.illustrated){
    op.sceneW=(op.sceneW||oldW)*scale;op.sceneH=(op.sceneH||oldH)*scale
   }
   if(!op||!op.pts)continue
   op.pts=op.pts.map(([x,y])=>[mapX(x),mapY(y)])
   if(op.kind==='text'||op.kind==='stickers')op.fontSize=(op.fontSize||op.size*2+34)*scale
   if(op.size)op.size*=scale
   if(op.kind==='select'){
    op.cx=mapX(op.cx);op.cy=mapY(op.cy);op.dx*=scale;op.dy*=scale
   }
  }
  if(doc.book&&doc.ops.length+redo.length){
   doc.bookW=(doc.bookW||oldW)*scale;doc.bookH=(doc.bookH||oldH)*scale
  }else if(doc.book){delete doc.bookW;delete doc.bookH}
  doc.contentW=doc.ops.length||redo.length?cw*scale:w
  doc.contentH=doc.ops.length||redo.length?ch*scale:h
  doc.w=pad.width=w;doc.h=pad.height=h
  render()
  if(base)rememberPage()
  if(selection)preview()
  else if(gesture?.pts&&gesture.kind!=='lasso'){apply(ctx,gesture);if(['pen','erase'].includes(gesture.kind))startStroke(gesture)}
 }
 new ResizeObserver(fitPaper).observe(area)
 window.addEventListener('resize',fitPaper)
 const lockButton=document.createElement('button')
 lockButton.id='draw-inside'
 button('size').after(lockButton)
 function start(options){
  session=options
  root.hidden=false
  root.inert=false
  const item=options.item
  data={favorites:[],recent:[],...options.choices}
  originalOps=new Set(options.fromGallery?options.drawing?.ops:[])
  instrument='Crayons';size=18;rubber=36;stamp=shape=''
  imported=null
  const book=item?{id:item.id,name:item.name}:null
  root.classList.toggle('book-tools',!!book)
  button('library').hidden=!book
  for(const id of ['shapes','text','scenes','lasso'])button(id).hidden=!!book
  const backLabel=book?'Back to pages':'Back to Coloring'
  button('back').setAttribute('aria-label',backLabel);button('back').title=backLabel
  pad.setAttribute('aria-label',book?'Coloring Book - '+book.name:'Free Draw canvas')
  const current=pageOnly(options.drawing)
  initialOps=current?.ops.slice()||[]
  doc=current||{w:900,h:600,ops:[],book}
  lettering={face:'Bubble',style:'Outline'};caption=''
  insideButton(lockButton,assisted(),on=>{
   close();data[book?'bookInside':'stayInside']=on
   note(on?'Stay Inside on':'Stay Inside off')
  });close();playing++;gesture=selection=null;redo=[]
  design=null;tool='pen';if(effect)instrument='Crayons';effect='';mirror='Off';ink=data.ink||colors[14]

  pad.width=doc.w;pad.height=doc.h;ctx=pad.getContext('2d',{willReadFrequently:true})
  const initial=doc.w+'/'+doc.h
  fitPaper();if(initial===doc.w+'/'+doc.h)render()
  paintTray();active()
 }
 let base=null,part=null
 function rememberPage(){
  base=document.createElement('canvas')
  base.width=pad.width;base.height=pad.height
  base.getContext('2d').drawImage(pad,0,0)
  part=null
 }
 function restorePage(){
  if(base)ctx.drawImage(base,0,0)
  else render()
 }
 function preview(){
  restorePage()
  const o=selection
  if(!o)return
  if(!part)part=extract(ctx,o)
  apply(ctx,o,part)
  ctx.save();ctx.translate(o.cx+o.dx,o.cy+o.dy);ctx.rotate(o.angle);ctx.scale(o.scale*(o.flip?-1:1),o.scale)
  ctx.translate(-o.cx,-o.cy);outline(ctx,o.pts);ctx.lineWidth=3/o.scale;ctx.setLineDash([9,6]);ctx.strokeStyle='#075aff';ctx.stroke();ctx.restore()
 }
 function finishSelection(cancel=false){
  if(!selection)return
  const o=selection;selection=null;close();restorePage();base=part=null
  if(!cancel&&(o.remove||o.copy||o.dx||o.dy||o.angle||o.flip||o.scale!==1))commit(o)
  tool='pen';active()
 }
 function selectArea(pts){
  if(pts.length<3){restorePage();base=null;return}
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
  const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2
  selection={kind:'select',pts,cx,cy,dx:0,dy:0,scale:1,angle:0,flip:false,copy:false}
  preview()
  menu('Drag to move',cy<doc.h/2)
  const box=options(),o=selection
 
  function add(label,fn){make(label,()=>{fn();preview()},box)}
  function lift(copy){
   o.copy=copy
   if(copy){o.dx=doc.w*.06*(cx>doc.w/2?-1:1);o.dy=doc.h*.06*(cy>doc.h/2?-1:1)}
   done.textContent='Paste'
   note('Drag to position, then tap Paste')
  }
  add('Copy',()=>lift(true));add('Cut',()=>lift(false))
  add('Smaller',()=>o.scale=Math.max(.15,o.scale/1.2))
  add('Larger',()=>o.scale=Math.min(5,o.scale*1.2))
  add('Rotate',()=>o.angle+=Math.PI/4);add('Flip',()=>o.flip=!o.flip)
  make('Delete',()=>{o.remove=true;o.copy=false;finishSelection()},box)
  const done=make('Done',()=>finishSelection(),box,'primary')
 }
 // Each item revision is a single undoable operation. Its artwork and fill
 // coordinates live in local space, independent of zoom and paper orientation.
 const sprites=new Map(),touches=new Map()
 let selected=null,drag=null,under=null,above=null,initial=null
 function layers(ops){
  const list=[]
  for(const op of pageOps(ops)){
   if(op.kind!=='item'){list.push(op);continue}
   const i=list.findIndex(v=>v.id===op.id)
   if(i<0){if(!op.remove)list.push(op);continue}
   list.splice(i,1)
   if(op.remove)continue
   let j=i
   if(op.order){
    j+=op.order<0?-1:0
    while(j>=0&&j<list.length&&!['scene','clear','select','item'].includes(list[j].kind))j+=op.order
    j=list[j]?.kind==='item'?j+(op.order>0?1:0):i
   }
   list.splice(j,0,op)
  }
  return list
 }
 function items(){
  const list=layers(doc.ops)
  let i=list.length-1
  while(i>=0&&!['scene','clear','select'].includes(list[i].kind))i--
  return list.slice(i+1).filter(o=>o.kind==='item')
 }
 function sprite(o){
  if(o.art.flora&&!background(o.art.flora).naturalWidth)return document.createElement('canvas')
  const key=JSON.stringify([o.art,o.fills])
  if(sprites.has(key)){const tile=sprites.get(key);sprites.delete(key);sprites.set(key,tile);return tile}
  const tile=document.createElement('canvas')
  tile.width=o.art.w;tile.height=o.art.h
  const t=tile.getContext('2d',{willReadFrequently:true})
  // A cached sprite only has pixels. Rebuild prior pattern fills to recover
  // their regions when the child replaces a design on a sticker.
  const previous=o.fills.length&&!o.fills.slice(0,-1).some(fill=>typeof fill[2]==='object')&&
   sprites.get(JSON.stringify([o.art,o.fills.slice(0,-1)]))
  if(o.art.kind==='text'&&o.art.face&&o.art.style==='Outline'){
   // Repaint the glyph itself so its antialiased edge blends into the outline.
   drawLetters(t,o.art,...o.art.pts[0],o.fills)
  }else if(previous){
   t.drawImage(previous,0,0)
   flood(t,...o.fills[o.fills.length-1],stickerOutline(o))
  }else{
   apply(t,o.art)
   for(const [x,y,color] of o.fills)flood(t,x,y,color,stickerOutline(o))
  }
  designAreas.delete(t)
  if(sprites.size>=20)sprites.delete(sprites.keys().next().value)
  sprites.set(key,tile)
  return tile
 }
 function itemRatio(o){return o.heightRatio??(o.art.h/o.art.w)}
 function drawItem(c,o){
  const w=o.size,h=w*itemRatio(o)
  if(o.art.vertices){
   c.save();c.translate(...o.pts[0]);c.rotate(o.angle)
   c.scale(w/o.art.w,h/o.art.h);c.translate(-o.art.w/2,-o.art.h/2)
   apply(c,o.art);c.restore();return
  }
  const img=sprite(o)
  c.save();c.translate(...o.pts[0]);c.rotate(o.angle)
  c.drawImage(img,-w/2,-h/2,w,h);c.restore()
 }
 const textFonts={
  School:'bold | Arial, sans-serif',
  Bubble:'900 | "Arial Rounded MT Bold","Arial Black",system-ui,sans-serif',
  Block:'900 | Impact,"Arial Black",monospace',
  Comic:'bold | "Comic Sans MS",ChalkboardSE,"Trebuchet MS",sans-serif',
  Handwriting:'| "Segoe Print","Bradley Hand","Comic Sans MS",cursive',
  Fancy:'italic bold | Georgia,serif'
 }
 const wordBank={
  Animals:['Bear','Rabbit','Deer','Bird','Cat','Dog'],
  Nature:['Tree','Flower','Sun','Rain','Moon','Cloud'],
  Family:['Mom','Dad','Baby','Me','Family','Home'],
  Feelings:['Happy','Sad','Excited','Silly','Sleepy','Brave'],
  Colors:['Red','Blue','Green','Yellow','Purple','Orange'],
  'Sight Words':['I','See','The','My','Love','Can'],
  Fun:['Wow!','Boom!','Yay!','Happy Birthday!','Hello!','Star']
 }
 const pictures=[
  [128059,128048,129420,128038,128049,128054],[127795,127800,9728,127783,127769,9729],
  [128105,128104,128118,128100,128106,127968],[128522,128546,129321,128540,128564,129409],
  [128308,128309,128994,128993,128995,128992],[128587,128064,128214,128588,10084,128170],
  [128562,128165,127881,127874,128075,11088]
 ]
 let lettering={face:'Bubble',style:'Outline'}
 function readText(value){
  if(!value.trim())return
  if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return note('Speech is unavailable on this device')
  speechSynthesis.cancel()
  const voice=new SpeechSynthesisUtterance(value)
  voice.lang='en-US';voice.rate=.82
  voice.onerror=e=>{if(!['canceled','interrupted'].includes(e.error))note('Speech is unavailable on this device')}
  speechSynthesis.speak(voice)
 }
 function textLayout(c,o,px){
  c.font=textFonts[o.face].replace('|',px+'px')
  const letters=Array.from(o.label),gap=px*(o.face==='Bubble' ? .145 : .105)
  const widths=letters.map(ch=>c.measureText?.(ch).width||px*.7)
  return {letters,widths,gap,width:widths.reduce((a,b)=>a+b,0)+gap*(letters.length-1)}
 }
 function drawLetters(c,o,x,y,fills=[]){
  const px=o.fontSize,{letters,widths,gap,width}=textLayout(c,o,px)
  c.textAlign='center';c.textBaseline='middle';c.lineJoin=c.lineCap='round'
  const trace=o.style==='Trace',bubble=o.face==='Bubble'
  c.fillStyle=trace?'#e2e7ed':o.style==='Solid'?o.color:'#fff'
  c.strokeStyle=trace?'#8996a7':o.style==='Solid'?o.color:'#162442'
  c.lineWidth=px*(trace ? .026 : (bubble ? .13 : .083))
  if(trace)c.setLineDash([px*.012,px*.068])
  // Existing fills store local tap coordinates. Resolve the last color per
  // letter at render time, including separate parts like the dot of an i.
  const inks=[]
  let left=x-width/2
  for(const [tapX,,color] of fills){
   let edge=left-gap/2
   for(let i=0;i<letters.length;i++){
    edge+=widths[i]+gap
    if(tapX<edge||i===letters.length-1){inks[i]=color;break}
   }
  }
  letters.forEach((ch,i)=>{
   if(o.style==='Outline')c.fillStyle=designs.paint(c,inks[i]||'#fff')
   const at=left+widths[i]/2
   if(trace)c.fillText(ch,at,y)
   if(o.style!=='Solid'||bubble)c.strokeText(ch,at,y)
   if(!trace){
    if(bubble&&o.style==='Outline'){
     c.strokeStyle=c.fillStyle;c.lineWidth=px*.044;c.strokeText(ch,at,y)
     c.strokeStyle='#162442';c.lineWidth=px*.13
    }
    c.fillText(ch,at,y)
   }
   left+=widths[i]+gap
  })
 }
 function textArt(o){
  ctx.save();const px=100,layout=textLayout(ctx,o,px);ctx.restore()
  const scale=Math.min(2,2048/(layout.width+48))
  const w=Math.ceil((layout.width+48)*scale),h=Math.ceil(165*scale)
  return {...o,kind:'text',w,h,fontSize:px*scale,pts:[[w/2,h/2]]}
 }
 function textPanel(edit=null){
  menu(edit?'Edit Text':'Text')
  const box=document.createElement('div');box.className='text-studio';panel.append(box)
  const old=edit?.art
  let face=old?.face||lettering.face,style=old?.style||(old?'Solid':lettering.style)
  let shade=old?.color||ink,category='Animals',mode='Type',caseMode=''
  function row(cls,host=box){
   const el=document.createElement('div');el.className=cls;host.append(el);return el
  }
  const tabs=row('text-row'),line=row('text-row'),input=document.createElement('input')
  input.type='text';input.value=old?.label||'';input.placeholder='Type your words';input.maxLength=60
  input.setAttribute('aria-label','Words to place');input.autocapitalize='off';line.append(input)
  const speaker=String.fromCodePoint(128266)
  function listen(host,get,what){
   const b=make(speaker,()=>readText(get()),host);b.setAttribute('aria-label','Hear '+what);return b
  }
  listen(line,()=>input.value,'text')
  make(String.fromCodePoint(9003),()=>typeKey(null),line).setAttribute('aria-label','Backspace')
  const shelf=row('text-shelf'),example=document.createElement('canvas')
  example.width=1040;example.height=132;box.append(example)
  const cases=row('text-row'),styles=row('text-row'),fonts=row('text-fonts'),bottom=row('text-row text-bottom')
  function picker(host,values,current,select){
   for(const value of values){
    const b=make(value,()=>{select(value);preview()},host)
    b.dataset.choice=value
    if(host===fonts)b.style.font=textFonts[value].replace('|','16px')
   }
   host.refresh=()=>{for(const b of host.children)if(b.dataset.choice)b.setAttribute('aria-pressed',String(current()===b.dataset.choice))}
  }
  const convert=s=>caseMode==='ABC'?s.toUpperCase():caseMode==='abc'?s.toLowerCase():caseMode==='Abc'?s.slice(0,1).toUpperCase()+s.slice(1).toLowerCase():s
  function append(ch){
   if(input.value.length+ch.length<=60)input.value=convert(input.value+ch)
   preview()
  }
  let shifted=false,numbers=false
  function typeKey(value){
   let a=input.selectionStart,b=input.selectionEnd
   if(value===null&&a===b&&a)a-=Array.from(input.value.slice(0,a)).pop().length
   const insert=value??''
   if(input.value.length-(b-a)+insert.length>input.maxLength)return
   input.setRangeText(insert,a,b,'end')
   if(caseMode==='Abc'){
    const pos=input.selectionStart
    input.value=convert(input.value);input.setSelectionRange(pos,pos)
   }
   if((shifted&&insert.trim())||caseMode==='Abc'){shifted=false;showShelf()}
   input.focus({preventScroll:true})
   preview()
  }
  function keyboard(){
   const board=row('typing-board',shelf)
   board.setAttribute('role','group');board.setAttribute('aria-label','On-screen keyboard')
   function key(host,label,fn,aria){
    const b=make(label,fn,host)
    if(aria){b.setAttribute('aria-label',aria);b.classList.add('special-key')}
    b.onmousedown=e=>e.preventDefault()
    return b
   }
   const upper=shifted||caseMode==='ABC'||(caseMode==='Abc'&&!input.value)
   const rows=numbers?['1234567890','-/:;()&@#',"+=%*'"]:['qwertyuiop','asdfghjkl','zxcvbnm']
   rows.forEach((letters,i)=>{
    const line=row('typing-line',board)
    if(i===2&&!numbers){
     const shift=key(line,String.fromCodePoint(8679),()=>{
      caseMode='';shifted=!upper;showShelf();preview()
     },'Shift')
     shift.setAttribute('aria-pressed',String(upper))
    }
    for(const ch of letters){
     const letter=upper?ch.toUpperCase():ch
     key(line,letter,()=>typeKey(letter))
    }
    if(i===2)key(line,String.fromCodePoint(9003),()=>typeKey(null),'Delete character')
   })
   const last=row('typing-line',board)
   key(last,numbers?'ABC':'123',()=>{numbers=!numbers;showShelf()},numbers?'Show letters':'Show numbers')
   key(last,',',()=>typeKey(','))
   key(last,'Space',()=>typeKey(' ')).className='space-key'
   for(const mark of ['.','?','!'])key(last,mark,()=>typeKey(mark))
  }

  function showShelf(){
   shelf.replaceChildren()
   input.inputMode=mode==='Type'?'none':'text'
   if(mode==='Type')keyboard()
   else if(mode==='Letters'){
    const keys=row('text-keys',shelf)
    for(const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'){
     const letter=caseMode==='abc'?ch.toLowerCase():ch
     make(letter,()=>{append(letter);readText(letter)},keys)
    }
    make('Space',()=>append(' '),keys)
   }else if(mode==='Words'){
    const cats=row('text-row text-cats',shelf),words=row('text-words',shelf)
    picker(cats,Object.keys(wordBank),()=>category,v=>{category=v;showShelf()});cats.refresh()
    const icons=pictures[Object.keys(wordBank).indexOf(category)]
    wordBank[category].forEach((word,i)=>{
     const cell=row('word-card',words)
     const b=make(convert(word),()=>{input.value=convert(word);preview()},cell)
     b.dataset.picture=String.fromCodePoint(icons[i])
     listen(cell,()=>word,word)
    })
   }
  }
  picker(tabs,['Type','Letters','Words'],()=>mode,v=>{mode=v;showShelf();if(v==='Type')input.focus()})
  if(!edit&&items().some(o=>o.art.kind==='text'))make('Edit on page',()=>choose('editText','Tap the words to edit'),tabs)
  picker(cases,['ABC','abc','Abc'],()=>caseMode,v=>{caseMode=v;shifted=numbers=false;input.value=convert(input.value);showShelf()})
  picker(styles,['Solid','Outline','Trace'],()=>style,v=>style=v)
  const colorInput=document.createElement('input');colorInput.type='color';colorInput.value=shade
  colorInput.setAttribute('aria-label','Solid text color')
  colorInput.oninput=()=>{shade=colorInput.value;style='Solid';preview()};styles.append(colorInput)
  picker(fonts,Object.keys(textFonts),()=>face,v=>face=v)
  const warning=document.createElement('small');bottom.append(warning)
  function changedArt(){
   return old&&(old.label!==input.value.trim()||old.face!==face||old.style!==style||old.color!==shade)
  }
  function preview(){
   for(const host of [tabs,cases,styles,fonts])host.refresh()
   warning.textContent=changedArt()&&edit.fills.length?'Editing resets letter fills. Undo restores them.':''
   const art=textArt({label:input.value.trim()||'Aa',face,style,color:shade})
   const c=example.getContext('2d'),k=Math.min(1000/art.w,132/art.h)
   c.clearRect(0,0,1040,132);c.save();c.translate(520,66);c.scale(k,k);drawLetters(c,art,0,0);c.restore()
  }
  const place=make(edit?'Apply':'Place',()=>{
   const label=input.value.trim()
   if(!label){input.focus();return}
   if(edit){
    close()
    if(!changedArt())return
    const art=textArt({face,style,label,color:shade})
    const stretch=itemRatio(edit)*old.w/old.h
    const heightRatio=art.h/art.w*stretch
    const width=Math.min(edit.size*itemRatio(edit)/heightRatio,doc.w*.94,doc.h*.94/heightRatio)
    revise({label,art,size:width,heightRatio,fills:[]})
   }else{
    if(style==='Solid'&&shade!==ink)color(shade)
    caption=label;lettering={face,style,color:shade};choose('text','Tap to place text')
   }
  },bottom,'primary')
  input.oninput=()=>{caseMode='';shifted=false;showShelf();preview()}
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)place.click()}
  showShelf();preview();panel.scrollTop=0
 }

 function newItem(op){
  const [x,y]=op.pts[0],[u,v]=op.pts[op.pts.length-1]
  let width=op.fontSize||op.size*2+34,height=width,cx=x,cy=y
  if(op.kind==='shapes'){
   cx=(x+u)/2;cy=(y+v)/2
   width=Math.abs(u-x)+op.size+4;height=Math.abs(v-y)+op.size+4
  }else if(op.kind==='text'){
   const art=textArt({label:op.label,...lettering})
   width=Math.min(doc.w*.9,width*art.w/art.fontSize,doc.h*.85*art.w/art.h)
   height=width*art.h/art.w
   cx=Math.max(width/2,Math.min(doc.w-width/2,x));cy=Math.max(height/2,Math.min(doc.h-height/2,y))
   const item={kind:'item',id:nextItemId(),label:art.label,art,pts:[[cx,cy]],angle:0,size:width,fills:[]}
   commit(item);selectItem(item);return
  }else if(op.label==='Small fir')width=height=width*.66
  const k=640/Math.max(width,height),w=Math.ceil(width*k),h=Math.ceil(height*k)
  const art={...op,w,h,size:op.size*k,fontSize:(op.fontSize||op.size*2+34)*k,
   pts:[op.pts[0],op.pts[op.pts.length-1]].map(([a,b])=>[(a-cx)*k+w/2,(b-cy)*k+h/2])}
  const item={kind:'item',id:nextItemId(),label:op.label,outline:op.outline,art,pts:[[cx,cy]],angle:0,size:width,fills:[]}
  commit(item);selectItem(item)
 }
 function local(o,[x,y]){
  const [a,b]=o.pts[0],k=o.art.w/o.size,cos=Math.cos(o.angle),sin=Math.sin(o.angle)
  return [Math.floor(((x-a)*cos+(y-b)*sin)*k+o.art.w/2),Math.floor(((y-b)*cos-(x-a)*sin)*o.art.h/(o.size*itemRatio(o))+o.art.h/2)]
 }
 function hit(p,fill=false,kind){
  for(const o of items().reverse()){
   if(kind&&o.art.kind!==kind)continue
   const [x,y]=local(o,p)
   if(x<0||y<0||x>=o.art.w||y>=o.art.h)continue
   const rgba=sprite(o).getContext('2d').getImageData(x,y,1,1).data
   if(rgba[3]>64||(!fill&&['shapes','text'].includes(o.art.kind)))return {o,x,y}
  }
 }
 const frame=document.createElement('div'),bar=document.createElement('div')
 frame.id='item-frame';bar.id='item-actions'
 area.append(frame);tray.before(bar);frame.hidden=bar.hidden=true
 const quarterTurn=Math.PI/2
 function snapRotation(raw){
  const step=Math.round(raw/quarterTurn)
  const target=step*quarterTurn
  const offset=Math.abs(raw-target)*180/Math.PI
  const degrees=((step%4)+4)%4*90
  const now=performance.now()
  // Widen the release threshold briefly so hand jitter won't undo alignment.
  if(offset<=5&&drag.lock!==degrees){drag.lock=degrees;drag.since=now}
  if(drag.lock===degrees&&offset<=(now-drag.since<1000?12:5)){
   frame.dataset.angle=degrees+'\u00b0'
   frame.style.setProperty('--counter-turn',-target+'rad')
   return target
  }
  drag.lock=null
  delete frame.dataset.angle
  return raw
 }
 function deselect(){
  delete frame.dataset.angle
  selected=drag=initial=under=above=null;touches.clear()
  frame.hidden=bar.hidden=true;root.classList.remove('editing-item');updateSize()
 }
 // Vertices stay in the shape's own coordinate system, independent of rotation.
 const cornerNames=['nw','ne','se','sw','fifth']
 function pentagon(x,y,u,v){
  const l=Math.min(x,u),t=Math.min(y,v),w=Math.abs(u-x),h=Math.abs(v-y)
  return [[.5,0],[1,.381966],[.809017,1],[.190983,1],[0,.381966]].map(([a,b])=>[l+w*a,t+h*b])
 }
 function vertices(art){
  if(art.vertices)return art.vertices
  const [[x,y],[u,v]]=art.pts
  if(art.label==='Pentagon')return pentagon(x,y,u,v)
  if(art.label==='Circle')return []
  if(art.label==='Line')return [[x,y],[u,v]]
  if(art.label==='Triangle')return [[(x+u)/2,y],[x,v],[u,v]]
  const l=Math.min(x,u),r=Math.max(x,u),t=Math.min(y,v),b=Math.max(y,v)
  return [[l,t],[r,t],[r,b],[l,b]]
 }
 function shapeColors(o){
  const art=o.art,pts=vertices(art)
  let color=art.color,interior=art.interior||'#fff'
  function ellipseEdge(x,y){
   const [[a,b],[u,v]]=art.pts
   const rx=Math.abs(u-a)/2,ry=Math.abs(v-b)/2
   const dx=x-(a+u)/2,dy=y-(b+v)/2
   const t=Math.atan2(dy*rx,dx*ry)
   return Math.hypot(dx-rx*Math.cos(t),dy-ry*Math.sin(t))<=art.size/2
  }
  for(const [x,y,ink] of o.fills){
   // A fill on the stroke and a fill inside the polygon are different edits.
   const edge=art.label==='Circle'?ellipseEdge(x,y):art.label==='Line'||pts.some(([a,b],i)=>{
    const [u,v]=pts[(i+1)%pts.length],dx=u-a,dy=v-b
    const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)))
    return Math.hypot(x-a-t*dx,y-b-t*dy)<=art.size/2
   })
   if(edge)color=ink
   else interior=ink
  }
  return {color,interior}
 }
 function shapeWeight(o){return o.art.size*o.size/o.art.w}
 // Move the centerline in page units, then rebuild with one uniform scale
 // for both axes. Only the Thickness slider supplies a new stroke weight.
 function reshape(o,{weight=shapeWeight(o),width,height,scale,vertex,dx,dy,edgeX=0,edgeY=0}){
  const {art,angle}=o,cos=Math.cos(angle),sin=Math.sin(angle)
  const sx=o.size/art.w,sy=o.size*itemRatio(o)/art.h
  const page=([x,y])=>[(x-art.w/2)*sx,(y-art.h/2)*sy]
  const points=vertices(art).map(page)
  let ends=art.pts.map(page),cx=0,cy=0
  if(vertex!=null){
   points[vertex][0]+=dx*cos+dy*sin
   points[vertex][1]+=dy*cos-dx*sin
   const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
   cx=(Math.min(...xs)+Math.max(...xs))/2
   cy=(Math.min(...ys)+Math.max(...ys))/2
   ends=[points[0],points[points.length-1]]
  }
  const bounds=points.length?points:ends
  const spanX=2*Math.max(...bounds.map(p=>Math.abs(p[0]-cx)))
  const spanY=2*Math.max(...bounds.map(p=>Math.abs(p[1]-cy)))
  const margin=weight+4
  // Edge handles change only the dragged axis. A pinch or Size slider
  // scales both axes together, including lines with zero horizontal span.
  const factor=(span,delta)=>span&&delta?Math.max(1,span+delta)/span:1
  const uniform=scale??(width==null?1:spanX?factor(spanX,width-o.size):width/o.size)
  const fx=height==null?uniform:factor(spanX,width-o.size)
  const fy=height==null?uniform:factor(spanY,height-o.size*itemRatio(o))
  const shiftX=edgeX*spanX*(fx-1)/2,shiftY=edgeY*spanY*(fy-1)/2
  const k=640/(Math.max(spanX*fx,spanY*fy)+margin)
  const w=Math.ceil((spanX*fx+margin)*k),h=Math.ceil((spanY*fy+margin)*k)
  const localPoint=([x,y])=>[w/2+(x-cx)*fx*k,h/2+(y-cy)*fy*k]
  const colors=shapeColors(o)
  for(const key of ['color','interior']){
   const spec=colors[key]
   if(spec&&typeof spec==='object')colors[key]={...spec,period:spec.period*sx*k,aspect:(spec.aspect||1)*sy/sx}
  }
  const [x,y]=o.pts[0]
  return {...o,size:w/k,heightRatio:h/w,fills:[],pts:[[x+(cx+shiftX)*cos-(cy+shiftY)*sin,y+(cx+shiftX)*sin+(cy+shiftY)*cos]],
   art:{...art,...colors,w,h,size:weight*k,pts:ends.map(localPoint),vertices:points.map(localPoint)}}
 }
 function resizeItem(o,width){
  return o.art.kind==='shapes'?reshape(o,{width}):{...o,size:width}
 }
 function thicknessPicker(){
  if(panel.classList.contains('thickness-panel'))return close()
  if(selected?.art.kind!=='shapes')return
  menu('Thickness',true)
  panel.classList.add('size-panel','thickness-panel')
  const unit=Math.max(.55,doc.w/1250)
  const row=document.createElement('div'),sample=document.createElement('span')
  const slider=document.createElement('input')
  slider.type='range';slider.min=1;slider.step=1
  const value=Math.max(1,Math.round(shapeWeight(selected)/unit))
  slider.max=Math.max(60,value);slider.value=value
  slider.setAttribute('aria-label','Outline thickness')
  row.append(sample,slider);panel.append(row)
  if(session.voice)panel.append(session.voice('Outline thickness'))
  function show(){
   panel.querySelector('h3').textContent='Thickness '+slider.value
   sample.style.height=Math.max(2,slider.value*.6)+'px'
  }
  show()
  let original=selected
  slider.oninput=()=>{
   if(selected?.id!==original.id)return
   if(!under)prepareDrag()
   selected=reshape(original,{weight:Number(slider.value)*unit})
   show();previewItem()
  }
  slider.onchange=()=>{
   if(selected?.id!==original.id||selected===original)return
   revise({});original=selected
  }
 }
 function positionHandles(o){
  const isShape=o.art.kind==='shapes',points=isShape?vertices(o.art):[]
  frame.classList.toggle('shape-frame',isShape)
  for(const [i,key] of cornerNames.entries()){
   const handle=frame.querySelector('.'+key),p=points[i]
   handle.hidden=isShape?!p:key==='fifth'
   handle.style.left=p?p[0]/o.art.w*100+'%':''
   handle.style.top=p?p[1]/o.art.h*100+'%':''
   handle.setAttribute('aria-label',isShape?'Move point '+(i+1):'Resize item')
  }
  for(const key of ['n','s','e','w'])frame.querySelector('.'+key).hidden=!isShape
 }

 function positionFrame(){
  if(selected)positionHandles(selected)
  if(!selected)return
  const [x,y]=selected.pts[0],w=selected.size,h=w*itemRatio(selected)
  Object.assign(frame.style,{left:(panX+x/doc.w*area.clientWidth*zoom)+'px',top:(panY+y/doc.h*area.clientHeight*zoom)+'px',width:w/doc.w*100*zoom+'%',height:h/doc.h*100*zoom+'%',transform:'translate(-50%,-50%) rotate('+selected.angle+'rad)'})
 }
 function selectItem(o){
  setPan(false);deselect();selected={...o,order:0}
  bar.classList.toggle('text-actions',o.art.kind==='text')
  bar.classList.toggle('shape-actions',o.art.kind==='shapes')
  root.classList.add('editing-item');frame.hidden=bar.hidden=false
  $('draw-note').hidden=true;updateSize();positionFrame()
 }
 function revise(change){
  const next={...selected,...change}
  commit(next,false);render()
  if(next.remove)deselect();else selectItem(next)
 }
 function done(){deselect();choose('pen')}
 const thickness=make('Thickness',thicknessPicker,bar,'shape-only')
 thickness.setAttribute('aria-label','Outline thickness')
 thickness.setAttribute('aria-controls','draw-panel')
 bar.addEventListener('click',e=>{
  if(!thickness.contains(e.target)&&panel.classList.contains('thickness-panel'))close()
 },true)
 for(const [name,fn] of [
  ['Copy',()=>{const [x,y]=selected.pts[0],offset=Math.min(doc.w,doc.h)*.08
   revise({id:nextItemId(),pts:[[x+(x>doc.w/2?-offset:offset),y+(y>doc.h/2?-offset:offset)]]})}],
  ['Back',()=>revise({order:-1})],['Front',()=>revise({order:1})],
  ['Rotate',()=>revise({angle:selected.angle+Math.PI/4})],
  ['Delete',()=>{revise({remove:true});done()}],['Done',done]
 ])make(name,fn,bar)
 const editWords=make('Edit',()=>textPanel(selected),bar,'text-only')
 const hearWords=make(String.fromCodePoint(128266),()=>readText(selected.label),bar,'text-only')
 hearWords.setAttribute('aria-label','Hear text')
 bar.prepend(editWords,hearWords)
 function prepareDrag(){
  const list=layers(doc.ops),i=list.findIndex(o=>o.id===selected.id)
  function buffer(ops,white){
   const el=document.createElement('canvas');el.width=doc.w;el.height=doc.h
   const t=el.getContext('2d');if(white)blank(t)
   if(bookLayers.has(ctx))bookLayers.set(t,bookLayers.get(ctx))
   for(const op of ops)apply(t,op)
   return el
  }
  under=buffer(list.slice(0,i),true)
  above=i+1<list.length?buffer(list.slice(i+1),false):null
 }
 function previewItem(){
  ctx.drawImage(under,0,0);drawItem(ctx,selected)
  if(above)ctx.drawImage(above,0,0)
  positionFrame()
 }
 const angleOf=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0])
 const distance=(a,b)=>Math.hypot(b[1]-a[1],b[0]-a[0])
 const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2]
 function resetDrag(mode){
  const [a,b]=touches.values()
  drag={a,b,mode,o:selected}
 }
 function startDrag(e,mode,corner){
  if(touches.size>=2)return
  if(!touches.size){close();initial=selected;prepareDrag()}
  touches.set(e.pointerId,point(e));pad.setPointerCapture(e.pointerId);resetDrag(mode);drag.corner=corner
 }
 function dragItem(e){
  touches.set(e.pointerId,point(e))
  const [a,b]=touches.values(),{o,mode}=drag,center=o.pts[0]
  let pos=center,angle=o.angle,w=o.size
  if(b){
   const p=mid(drag.a,drag.b),q=mid(a,b)
   pos=[center[0]+q[0]-p[0],center[1]+q[1]-p[1]]
   w*=distance(a,b)/Math.max(1,distance(drag.a,drag.b))
   angle+=angleOf(a,b)-angleOf(drag.a,drag.b)
  }else if(mode==='resize'&&o.art.kind==='shapes'&&cornerNames.includes(drag.corner)){
   selected=reshape(o,{vertex:cornerNames.indexOf(drag.corner),dx:a[0]-drag.a[0],dy:a[1]-drag.a[1]})
   previewItem();return
  }else if(mode==='resize'&&['shapes','text'].includes(o.art.kind)){
   // Project the drag onto the rotated shape axes, keeping the opposite corner fixed.
   const sx=drag.corner.includes('e')?1:drag.corner.includes('w')?-1:0,sy=drag.corner.includes('s')?1:drag.corner.includes('n')?-1:0
   const cos=Math.cos(angle),sin=Math.sin(angle),dx=a[0]-drag.a[0],dy=a[1]-drag.a[1]
   const h=w*itemRatio(o),limit=2*Math.max(doc.w,doc.h)
   const clamp=v=>Math.max(14,Math.min(limit,v))
   const width=sx?clamp(w+sx*(dx*cos+dy*sin)):w,height=sy?clamp(h+sy*(dy*cos-dx*sin)):h
   if(o.art.kind==='shapes')selected=reshape(o,{width,height,edgeX:sx,edgeY:sy})
   else{
    const x=sx*(width-w)/2,y=sy*(height-h)/2
    selected={...o,size:width,heightRatio:height/width,pts:[[center[0]+x*cos-y*sin,center[1]+x*sin+y*cos]]}
   }
   previewItem();return
  }else if(mode==='resize')w*=distance(center,a)/Math.max(1,distance(center,drag.a))
  else if(mode==='rotate')angle+=angleOf(center,a)-angleOf(center,drag.a)
  else pos=[center[0]+a[0]-drag.a[0],center[1]+a[1]-drag.a[1]]
  if(b||mode==='rotate')angle=snapRotation(angle)
  const ratio=itemRatio(o)
  const size=Math.max(14/Math.max(1,ratio),Math.min(w,2*Math.max(doc.w,doc.h)/Math.max(1,ratio)))
  const next=!b?o:o.art.kind==='shapes'?reshape(o,{scale:size/o.size}):{...o,size}
  selected={...next,angle,
   pts:[[Math.max(0,Math.min(doc.w,pos[0])),Math.max(0,Math.min(doc.h,pos[1]))]]}
  previewItem()
 }
 function endDrag(e){
  if(!touches.delete(e.pointerId))return
  if(touches.size)return resetDrag('move')
  // A drag only ever changes this item's own position/size/angle, never
  // stacking order or identity -- previewItem() already painted the correct
  // final frame on every pointermove. Reuse those pixels instead of a full
  // render(), whose cost grows with everything else already on the page.
  if(initial!==selected){
   commit(selected,false)
   if(under)previewItem();else render()
   selectItem(selected)
  }else{drag=initial=under=above=null}
 }
 for(const corner of [...cornerNames,'turn','n','e','s','w']){
  const h=make(corner==='turn'?'\u21bb':'',()=>{},frame,corner)
  h.setAttribute('aria-label',corner==='turn'?'Rotate item':'Resize item')
  if(corner.length===1)h.setAttribute('aria-label','Resize '+({n:'top',s:'bottom',w:'left',e:'right'})[corner])
  h.onpointerdown=e=>{e.preventDefault();startDrag(e,corner==='turn'?'rotate':'resize',corner)}
 }
 // View-only magnification. Drawing coordinates always come from the transformed paper.
 let zoom=1,panX=0,panY=0,panMode=false,pinch=null,panning=null,pendingTap=null
 const fingers=new Map(),zoomBar=document.createElement('div')
 zoomBar.id='paper-zoom';zoomBar.hidden=true;area.append(zoomBar)
 const minus=make('\u2212',()=>zoomBy(1/1.5),zoomBar)
 minus.setAttribute('aria-label','Zoom out')
 const panButton=make('Pan',()=>setPan(!panMode),zoomBar)
 const resetButton=make('Reset',resetView,zoomBar)
 resetButton.setAttribute('aria-label','Reset zoom to 100%')
 function setPan(on){
  panMode=on;panButton.setAttribute('aria-pressed',String(on))
  pad.style.cursor=on?'grab':''
 }
 function view(z,x,y){
  zoom=Math.max(1,Math.min(8,z))
  if(zoom<1.001)zoom=1
  panX=Math.max(area.clientWidth*(1-zoom),Math.min(0,x))
  panY=Math.max(area.clientHeight*(1-zoom),Math.min(0,y))
  pad.style.transform=zoom===1?'':'translate('+panX+'px,'+panY+'px) scale('+zoom+')'
  lines.style.transform=pad.style.transform
  zoomBar.hidden=zoom===1
  resetButton.textContent=Math.round(zoom*100)+'%  |  Reset'
  zoomBar.style.top=zoom>1&&panY>-40&&panX<=area.clientWidth*(1-zoom)+40?'auto':'6px'
  zoomBar.style.bottom=zoomBar.style.top==='auto'?'6px':'auto'
  if(zoom===1)setPan(false)
  positionFrame()
 }
 function resetView(){
  fingers.clear();pinch=panning=pendingTap=null
  view(1,0,0)
 }
 function zoomBy(factor,x=area.clientWidth/2,y=area.clientHeight/2){
  const z=Math.max(1,Math.min(8,zoom*factor))
  view(z,x-(x-panX)*z/zoom,y-(y-panY)*z/zoom)
 }
 function screenPoint(e){
  const r=area.getBoundingClientRect()
  return [e.clientX-r.left,e.clientY-r.top]
 }
 pad.onwheel=e=>{
  if(gesture||touches.size||!e.deltaY)return
  e.preventDefault()
  zoomBy(Math.exp(Math.max(-.5,Math.min(.5,-e.deltaY*(e.deltaMode ? .08 : .003)))),...screenPoint(e))
 }
 function beginView(e){
  const p=screenPoint(e)
  if(e.pointerType==='touch'&&!selection){
   fingers.set(e.pointerId,p);pad.setPointerCapture(e.pointerId)
   if(fingers.size===2){
    pendingTap=panning=null
    if(gesture){releaseStroke();gesture=base=part=null;render()}
    const [a,b]=fingers.values()
    pinch={center:mid(a,b),gap:Math.max(1,distance(a,b)),zoom,panX,panY}
    return true
   }
   if(pinch)return true
  }
  if(panMode||e.button===1||(zoom>1&&e.shiftKey)){
   pad.setPointerCapture(e.pointerId)
   panning={id:e.pointerId,p,x:panX,y:panY};return true
  }
  if(e.pointerType==='touch'&&!selection&&['fill','stickers','text','match'].includes(tool)){
   pendingTap=e.pointerId;return true
  }
  return false
 }
 function moveView(e){
  if(!pinch&&!panning)return false
  if(!fingers.has(e.pointerId)&&panning?.id!==e.pointerId)return false
  const p=screenPoint(e)
  if(fingers.has(e.pointerId))fingers.set(e.pointerId,p)
  if(pinch){
   if(fingers.size>=2){
    const [a,b]=fingers.values(),m=mid(a,b)
    const z=Math.max(1,Math.min(8,pinch.zoom*distance(a,b)/pinch.gap))
    view(z,m[0]-(pinch.center[0]-pinch.panX)*z/pinch.zoom,m[1]-(pinch.center[1]-pinch.panY)*z/pinch.zoom)
   }
   return true
  }
  if(panning?.id===e.pointerId){
   view(zoom,panning.x+p[0]-panning.p[0],panning.y+p[1]-panning.p[1]);return true
  }
  return false
 }
 function finishView(e,allowTap){
  fingers.delete(e.pointerId)
  if(!fingers.size)pinch=null
  if(panning?.id===e.pointerId)panning=null
  if(pendingTap===e.pointerId){
   pendingTap=null
   if(allowTap)beginMark(e,true)
  }
 }
 pad.onpointerup=e=>{
  finishView(e,true)
  if(gesture?.launch&&e.isPrimary!==false)pad.onpointermove(e)
  endDrag(e)
 }
 pad.onpointercancel=e=>{finishView(e,false);endDrag(e)}


 let liveRect=null,liveClip=false
 function releaseStroke(){
  flushPrint(activePrint);activePrint=null
  if(liveClip)ctx.restore()
  liveClip=false;liveRect=null;liveTrail=null
 }
 function startStroke(o){
  if(o.design)activePrint={op:o,next:o.pts.length,queued:false,
   local:o.mirror==='Off'&&o.inside?.k===1&&o.inside.x===0&&o.inside.y===0}
  if(mergedOp(o)&&o.effect!=='Hollow'){
   const p=o.blend||ribbonPalette(o.color)
   liveTrail={preview:o.blend||[p[0],p[2],p[4]]}
  }
  else if(usesTrail(o))liveTrail=makeTrail(o)
  if(o.effect==='Snake'&&liveTrail){liveTrail.snake=o;liveTrail.fixed=0}
  liveRect=pad.getBoundingClientRect()
  if(o.inside&&!activePrint?.local){ctx.save();ctx.clip(insidePath(o.inside));liveClip=true}
 }
 function point(e){
  const r=liveRect||pad.getBoundingClientRect()
  return [Math.min(doc.w-1,Math.max(0,Math.floor((e.clientX-r.left)*doc.w/r.width))),Math.min(doc.h-1,Math.max(0,Math.floor((e.clientY-r.top)*doc.h/r.height)))]
 }
 pad.onpointerdown=e=>{
  settleEffect()
  if(restores.has(ctx)){note('Opening drawing...');return}
  if(selected&&!panel.hidden){close();return}
  if(selected&&panel.hidden){
   if(touches.size)return startDrag(e,'move')
   const [x,y]=local(selected,point(e))
   if(x>=0&&y>=0&&x<=selected.art.w&&y<=selected.art.h)return startDrag(e,'move')
   done();return
  }
  if(!panel.hidden&&!selection){close();return}
  if(beginView(e))return
  if(e.isPrimary===false||gesture)return
  beginMark(e,false)
 }
 function beginMark(e,tap){
  const p=point(e)
  if(tool==='editText'){
   const target=items().reverse().find(o=>{
    if(o.art.kind!=='text')return false
    const [x,y]=local(o,p)
    return x>=0&&y>=0&&x<o.art.w&&y<o.art.h
   })
   if(target){selectItem(target);textPanel(target)}
   else note('Tap the words to edit')
   return
  }
  if(tool==='moveItem'||tool==='editShape'){
   const found=hit(p,false,tool==='editShape'?'shapes':null)
   if(found){selectItem(found.o);startDrag(e,'move')}
   return
  }
  if(tool==='fill'){
   const found=hit(p,true)
   if(found){
    const {o,x,y}=found
    if(stickerOutline(o)?.[y*o.art.w+x])return
    const next={...o,order:0,fills:[...o.fills,[x,y,design?printSpec(o):ink]]}
    if(o.art.vertices){next.art={...o.art,...shapeColors(next)};next.fills=[]}
    commit(next,false);render();return
   }
   if(sceneInk.get(ctx)?.[p[1]*doc.w+p[0]])return
  }
  if(tool==='match'){
   const matched=hex(ctx.getImageData(...p,1,1).data)
   color(matched);note('Matched '+matched);return
  }
  if(!tap)pad.setPointerCapture(e.pointerId)
  if(selection){gesture={kind:'move',start:p,dx:selection.dx,dy:selection.dy};return}
  const width=(tool==='erase'?rubber:size)*Math.max(.55,doc.w/1250)
  const op={kind:tool,color:ink,medium:instrument,size:width,mirror,effect,pts:[p],label:tool==='text'?caption:tool==='stickers'?stamp:shape}
  if(tool==='pen'&&!effect&&!design&&continuousMedia.has(instrument))op.continuous=true
  if(op.continuous&&instrument==='Crayons')op.waxGrain=true
  if(tool==='pen'&&!effect&&!design&&instrument==='Highlighters')op.chisel=true
  if(tool==='pen'&&!effect&&!design&&instrument==='Watercolors')op.wash=true
  if(tool==='pen'&&!design&&mergeTools.has(effect))op.merge=data.mergePaint!==false
  if(tool==='pen'&&effect==='Snake')op.snake=true
  if(tool==='pen'&&(effect==='Spiderweb'||effect==='Electricity')){
   const near=[]
   for(const prior of pageOps(doc.ops).slice(-32)){
    if(prior.kind!=='pen'||prior.effect!==effect)continue
    for(const q of prior.pts)if(!near.length||distance(q,near[near.length-1])>width*.55)near.push(q)
   }
   op.links=[];webSources.set(op,near.slice(-320))
  }
  if(tool==='pen'&&effect==='Fireworks')op.launch=true
  if(design&&(tool==='pen'||tool==='fill')){op.design=printSpec();op.medium='Designs'}
  if(tool==='pen'&&['Rain','Paint Splatter','Electricity'].includes(effect))op.detailSeed=Math.floor(Math.random()*4294967296)
  if(tool==='pen'&&effect==='Water'&&!design)op.glassy=true
  if(tool==='pen'&&warps.has(effect))op.strength=strength
  if(tool==='pen'&&mixtures[effect])op.blend=mixtures[effect][mixIndex[effect]].slice(1)
  if(tool==='pen'&&assisted()){
   if(lockStroke(op,p)===false)return
  }
  if(tool==='stickers'&&stickers.has(stamp)){
   op.outline=true
   const {key,i}=stickers.get(stamp)
   if(stampSheet)op.flora=stampSheet
   const factor=key==='bugs'?bugSizes[i]:key==='birds'?birdSizes[i]:key==='safari'?safariSizes[i]:key==='farm'?farmSizes[i]:key==='houses'?1.25:key==='marine'?([0,2,7].includes(i)?.95:.65):key==='animals'?(i<6?.55:.95):key==='trees'?(i<6?1:.62):key==='weather'&&[1,2,5,7,8].includes(i)?.7:.46
   op.fontSize=Math.min(doc.w,doc.h)*factor*(.07+stickerSize*.016)
  }
  if(tool==='stickers'||tool==='text')return newItem(op)
  if(tool==='fill'){op.replaceMagic=true;commit(op);return}
  if(tool==='shapes'||tool==='lasso'||mergedOp(op)||usesTrail(op))rememberPage()
  gesture=op
  if(tool==='pen'||tool==='erase'){
   op.batched=true
   if(tool==='pen'&&effect==='Neon')op.neonTube=true
   startStroke(op)
   if(activePrint){activePrint.next=0;queuePrint()}
   else if(liveTrail)previewTrail(op)
   else paintSegment(ctx,op,0)
  }
 }
 pad.onpointermove=e=>{
  if(moveView(e))return
  if(touches.has(e.pointerId))return dragItem(e)
  if(!gesture||e.isPrimary===false)return
  const p=point(e),o=gesture
  if(o.kind==='shapes'&&o.label==='Square'){
   const [x,y]=o.pts[0],dx=p[0]-x,dy=p[1]-y
   const side=Math.min(Math.max(Math.abs(dx),Math.abs(dy)),dx<0?x:doc.w-x,dy<0?y:doc.h-y)
   p[0]=x+(dx<0?-side:side);p[1]=y+(dy<0?-side:side)
  }
  if(o.kind==='move'){
   selection.dx=o.dx+p[0]-o.start[0];selection.dy=o.dy+p[1]-o.start[1];preview();return
  }
  const last=o.pts[o.pts.length-1]
  if(p[0]===last[0]&&p[1]===last[1])return
  o.pts.push(p)
  if(o.kind==='lasso'){
   ctx.save();ctx.beginPath();ctx.setLineDash([7,5]);ctx.strokeStyle='#095cff';ctx.lineWidth=3;ctx.moveTo(...last);ctx.lineTo(...p);ctx.stroke();ctx.restore()
  }else if(o.kind==='shapes'){restorePage();apply(ctx,o)}
  else if(activePrint)queuePrint()
  else if(liveTrail)previewTrail(o)
  else paintSegment(ctx,o,o.pts.length-1)
 }
 pad.onlostpointercapture=e=>{
  finishView(e,false)
  if(touches.has(e.pointerId))return endDrag(e)
  if(!gesture||e.isPrimary===false)return
  if(liveTrail?.studio)flushStudio(liveTrail)
  if(liveTrail?.web)flushWeb(liveTrail,true)
  if(liveTrail?.snake)flushSnake(liveTrail)
  const more=liveTrail?.extra&&liveTrail
  const water=liveTrail?.water
  const wash=liveTrail?.tiles
  releaseStroke()
  const op=gesture;gesture=null
  if(mergedOp(op)){
   ctx.drawImage(base,0,0)
   mergePaint(ctx,doc.ops.concat(op),doc.ops.length,true)
  }else if(more){webSources.delete(op);finishExtra(op,more,base)}
  if(water)animateWater(op,water,base)
  if(wash)settleWash(op,wash,base)
  if((op.continuous||op.effect==='Spiderweb')&&base)base.width=base.height=1
  if(op.launch)explode(op)
  if(op.kind==='move')return
  if(op.kind==='shapes'){restorePage();base=null;newItem(op);return}
  if(op.kind==='lasso')selectArea(op.pts)
  else{base=null;commit(op,false)}
 }
 // Release backing stores before encoding, even if the browser delays collection.
 function releaseBuffers(){
  for(const canvas of [cachedScene?.canvas,staging,paintMask,paintTile,paintBase,hollowLayer,warpTile,bucketTile,washLayer]){
   if(canvas)canvas.width=canvas.height=1
  }
  paintLast=paintScratch=boundaryPage=cachedScene=staging=null
  paintMask=paintTile=paintBase=hollowLayer=warpTile=bucketTile=washLayer=washPixels=null
 }
 function savePreview(page){
  if(!page.book)return pad
  const preview=document.createElement('canvas')
  preview.width=pad.width;preview.height=pad.height
  const g=preview.getContext('2d')
  if(!g)throw new Error('Preview unavailable')
  g.drawImage(pad,0,0)
  g.globalCompositeOperation='multiply'
  g.drawImage(lines,0,0)
  return preview
 }
 function saveProblem(error,page){
  const reason=error?.name||'Error'
  const messages={
   QuotaExceededError:'This device needs more space for the Gallery.',
   TimeoutError:'The device took too long to confirm the save.',
   InvalidStateError:'The Gallery connection closed.',
   UnknownError:'The device could not write to the Gallery.',
   AbortError:'The Gallery save was interrupted.',
   TransactionInactiveError:'The Gallery stopped before saving.',
   DataCloneError:'The device could not store the drawing steps.',
   SecurityError:'The browser blocked saving this picture.',
   'Invalid gallery owner':'The original picture is no longer available for this profile.',
   'Profile changed':'The active profile changed. Return to the original profile to save.',
   'Preview unavailable':'The device could not make a preview.'
  }
  menu('Your picture is still open')
  const message=document.createElement('p')
  message.textContent=(messages[error?.message]||messages[reason]||'The Gallery could not save this picture ('+reason+').')+
   ' Download a copy before leaving or you will lose your changes.'
  panel.append(message)
  const box=options()
  make('Try again',()=>{close();saveDrawing()},box,'primary')
  make('Download picture',()=>{
   let image
   try{
    image=savePreview(page)
    const url=image.toDataURL('image/png')
    if(!url.startsWith('data:image/png'))throw new Error()
    const link=document.createElement('a')
    link.download='Kid-Zone-'+Date.now()+'.png';link.href=url
    document.body.append(link);link.click();link.remove()
   }catch{message.textContent='Please take a screenshot before leaving this drawing.'}
   finally{if(image&&image!==pad)image.width=image.height=1}
  },box)
  make('Keep drawing',close,box)
 }
 async function saveDrawing(){
  if(!session||saving)return
  if(restores.has(ctx)){note('Opening drawing...');return}
  const page=pageOnly(doc)
  if(!page.ops.length){note('Draw something first!');return}
  // Restoring or copying a picture does not itself earn coloring credit.
  const edits=page.ops.filter(o=>!originalOps.has(o)&&
    !['raster','scene','clear'].includes(o.kind)&&!o.remove&&!o.order).length
  const owner=session
  saving=true;root.inert=true
  clearTimeout(timer)
  const status=$('draw-note')
  status.textContent='Saving picture…';status.hidden=false
  button('save').setAttribute('aria-busy','true')
  try{
   const choices=data
   // The visible canvas already has the scene. Release scratch buffers before
   // encoding its preview and cloning the editable project into device storage.
   releaseBuffers()
   const preview=savePreview(page)
   try{await owner.save(preview,page,edits,choices)}
   finally{if(preview!==pad)preview.width=preview.height=1}
  }catch(error){
   console.error('[Free Draw] save failed',error)
   if(session===owner){saveProblem(error,page)}
   return
  }finally{
   saving=false;root.inert=false
   status.hidden=true
   button('save').removeAttribute('aria-busy')
  }
  if(session===owner){stop();owner.finish(true)}
 }
 const actions={
  back:(library=false)=>{
   if(!session||saving)return
   const owner=session
   const leave=()=>{
    if(session!==owner||saving)return
    owner.preferences?.(data)
    stop();owner.finish(false,library===true)
   }
   if(!pendingEdits())return leave()
   const hasPicture=pageOnly(doc).ops.length>0
   menu(hasPicture?'Save your picture before leaving?':'Leave this empty page?')
   const box=options()
   function choice(icon,label,fn,style){
    const b=make(icon+' '+label,fn,box,style)
    b.setAttribute('aria-label',label)
    if(owner.voice)b.append(owner.voice(label))
   }
   if(hasPicture)choice('\u{1F4BE}','Save',()=>{close();saveDrawing()},'primary')
   choice('\u{1F3A8}','Keep drawing',close)
   choice('\u{1F6AA}','Leave without saving',leave)
  },
  library:()=>actions.back(true),
  colors:()=>colorMenu(),
  tools:toolPicker,
  size:sizePicker,
  fill:()=>choose(tool==='fill'?'pen':'fill',tool==='fill'?'Draw':'Tap a closed area'),
  erase:()=>choose(tool==='erase'?'pen':'erase'),
  lasso:()=>choose(tool==='lasso'?'pen':'lasso','Trace around an object'),
  stickers:()=>stickerPicker(lastGroup),
  shapes:()=>{
   menu('Shapes')
   const grid=options();grid.classList.add('shape-pictures')
   for(const [name,color,path] of [
    ['Circle','#fa3b73','M32 8a24 24 0 1 1 0 48a24 24 0 1 1 0-48Z'],
    ['Line','#1687ff','M11 53L53 11'],
    ['Triangle','#ffac09','M32 7L59 55H5Z'],
    ['Square','#26bb70','M9 9H55V55H9Z'],
    ['Pentagon','#984bed','M32 5L60 25L49 57H15L4 25Z']
   ]){
    const b=make('',()=>{shape=name;choose('shapes','Drag to draw')},grid)
    b.title=name;b.setAttribute('aria-label',name)
    b.setAttribute('aria-pressed',String(tool==='shapes'&&shape===name))
    const line=name==='Line'
    b.innerHTML='<svg aria-hidden="true" viewBox="0 0 64 64" stroke-linejoin="round" stroke-linecap="round"><path d="'+path+'" fill="'+color+'" stroke="#153265" stroke-width="'+(line?11:4)+'"/><path d="'+path+'" fill="none" stroke="'+(line?color:'#ffffff77')+'" stroke-width="'+(line?6:1.5)+'"/></svg>'
   }
   if(items().some(o=>o.art.kind==='shapes'))make('Edit Shape',()=>choose('editShape','Tap a shape to edit'),panel,'primary')
  },
  text:()=>textPanel(selected?.art.kind==='text'?selected:null),
  scenes:scenePicker,
  effects:()=>{
   menu('Mirror Drawing')
   const mirrors=options()
   mirrors.classList.add('shape-pictures','mirror-pictures')
   const vertical='M40 4V76',horizontal='M4 40H76'
   const colors=['#f32978','#087fff','#12af85','#9346ee']
   for(const [name,axes,copies] of [
    ['Left / right',vertical,['','scale(-1 1)']],
    ['Top / bottom',horizontal,['','scale(1 -1)']],
    ['Four-way',vertical+horizontal,['','scale(-1 1)','scale(1 -1)','scale(-1 -1)']],
    ['Kaleidoscope','',Array.from({length:8},(_,i)=>'rotate('+90*Math.floor(i/2)+') scale('+(i%2?-1:1)+' 1)')],
    ['Off','',['scale(1.6)']]
   ]){
    const b=make('',()=>{mirror=name;choose('pen','Mirror: '+name)},mirrors)
    b.title=name;b.setAttribute('aria-label',name);b.setAttribute('aria-pressed',String(mirror===name))
    const center=name==='Off'?'71 71':name==='Left / right'?'40 59':name==='Top / bottom'?'59 40':'40 40'
    const radial=name==='Kaleidoscope'
    const petal=radial?'M-3 -5 Q-25 -23 -10 -35 Q2 -26 -3 -5Z':'M-5 -5 C-6 -24 -13 -36 -33 -33 C-36 -13 -24 -6 -5 -5Z'
    const glint=radial?'M-11 -29 Q-14 -24 -10 -19':'M-28 -27 Q-17 -27 -14 -19'
    const petals=copies.map((turn,i)=>'<g transform="'+turn+'"><path d="'+petal+'" fill="'+colors[i%4]+'" stroke="#142953" stroke-width="2.3"/><path d="'+glint+'" stroke="white" stroke-width="3" stroke-linecap="round" fill="none"/></g>').join('')
    const badge=name==='Off'?'<circle cx="58" cy="58" r="17" fill="#ee3044" stroke="white" stroke-width="3"/><path d="M50 50L66 66M50 66L66 50" stroke="white" stroke-linecap="round" stroke-width="5"/>':radial?'<circle cx="40" cy="40" r="7" fill="#ffcb14" stroke="#142953" stroke-width="2"/>':''
    b.innerHTML='<svg viewBox="0 0 80 80" aria-hidden="true">'+(axes?'<path d="'+axes+'" stroke="#304f88" stroke-width="3" stroke-dasharray="5 4"/>':'')+'<g transform="translate('+center+')">'+petals+'</g>'+badge+'</svg>'
   }
  },
  undo:()=>{if(doc.ops.length){redo.push(doc.ops.pop());render();changed()}},
  redo:()=>{if(redo.length){const op=redo.pop();doc.ops.push(op);render();changed()}},
  clear:()=>{menu('Clear this drawing?');make('Cancel',close);make('Clear',()=>{close();commit({kind:'clear'})},panel,'primary')},
  save:saveDrawing
 }
 for(const [id,fn] of Object.entries(actions)){
  button(id).title=button(id).getAttribute('aria-label')
  button(id).onclick=()=>{if(gesture)return;settleEffect();setPan(false);if(selected&&id!=='size'&&!(id==='text'&&selected.art.kind==='text'))deselect();if(selection)finishSelection(true);if(id!=='size')close();fn()}
 }
 function pendingEdits(){
  return doc.ops.length!==initialOps.length || doc.ops.some((op,i)=>op!==initialOps[i])
 }
 function stop(){
  if(!session)return
  settleEffect();releaseStroke()
  if(ctx){restores.delete(ctx);bookLayers.delete(ctx);designAreas.delete(ctx)}
  lines.hidden=true
  lines.width=lines.height=1;deselect();resetView()
  redo=[];releaseBuffers()
  playing++;close();gesture=selection=base=part=null
  $('draw-note').hidden=true
  root.hidden=true;session=doc=data=originalOps=initialOps=imported=null
  pad.width=pad.height=1
 }
 // Animate only the selected gallery card. Use the visible parent document
 // for the animation clock while the editor itself is hidden.
 function replay(canvas,d,finish,image){
  let overlay
  const c=canvas.getContext('2d'),clock=canvas.ownerDocument.defaultView
  const id=++playing
  let index=0,step=0,last=0,trailBase,replayTrail
  function tick(t){
   if(id!==playing)return
   if(index>=d.ops.length){finish();return}
   try{
     if(t-last>=32){
      const op=d.ops[index]
      if(op.kind==='pen'&&op.design){
       const next=Math.min(step+4,op.pts.length)
       c.save();if(op.inside)c.clip(insidePath(op.inside))
       printStroke(c,op,step,next);c.restore()
       step=next
       if(step>=op.pts.length){trackMark(c,op);index++;step=0}
      }else if(mergedOp(op)){
       mergePaint(c,d.ops,index,true);trackMark(c,op);index++
      }else if(usesTrail(op)){
       if(!step){
        trailBase=document.createElement('canvas')
        trailBase.width=d.w;trailBase.height=d.h
        trailBase.getContext('2d').drawImage(canvas,0,0)
       }
       const previous=step
       const incremental=op.wash||op.continuous||op.effect==='Spiderweb'
       step=Math.min(step+(incremental?Math.max(4,Math.ceil(op.pts.length/48)):4),op.pts.length)
       if(incremental){
        if(!previous)replayTrail=makeTrail(op,1)
        for(let i=Math.max(1,previous);i<step;i++)extendTrail(replayTrail,op,i)
       }
       c.drawImage(trailBase,0,0);c.save()
       if(op.inside)c.clip(insidePath(op.inside))
       drawTrail(c,op,replayTrail||makeTrail(op,step));c.restore()
       if(step>=op.pts.length){trackMark(c,op);index++;step=0;trailBase=replayTrail=null}
      }else if(op.kind==='pen'||op.kind==='erase'){
       for(let n=0;n<4&&step<op.pts.length;n++)segment(c,op,step++)
       if(step>=op.pts.length){
        if(op.launch)fireworkBurst(c,op,1)
        trackMark(c,op)
        index++;step=0
       }
      }else{if(op.kind==='item')rebuild(c,{...d,ops:d.ops.slice(0,index+1)});else{apply(c,op);trackMark(c,op)}index++}
      last=t
     }
    clock.requestAnimationFrame(tick)
   }catch(error){console.warn('[Replay]',error);finish()}
  }
  const assets=new Set()
  for(const op of d.ops){
   if(op.kind==='raster')assets.add(raster(op))
   const key=op.art?.flora||op.flora||(op.illustrated&&backgrounds[op.name]&&op.name)
   if(key)assets.add(background(key))
  }
  Promise.all([...assets].map(img=>img.decode())).then(()=>{
   if(id!==playing)return
   if(image){bookLayer(c,d,image);overlay=canvas.nextElementSibling}
   blank(c);clock.requestAnimationFrame(tick)
  }).catch(()=>{if(id===playing)finish()})
  return ()=>{if(id===playing)playing++;restores.delete(c);bookLayers.delete(c);overlay?.remove();imported=null}
 }
 return {start,stop,replay}
}
window.drawingEditor=createFreeDraw()
