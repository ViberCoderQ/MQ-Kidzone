'use strict'
// The swatch, roller, brush and bucket all sample the same repeating tile.
function createDesigns(){
 const groups={
  Patterns:['Polka Dots','Horizontal Stripes','Vertical Stripes','Diagonal Stripes','Checkerboard','Plaid','Zigzag','Diamonds','Waves','Houndstooth','Argyle','Honeycomb'],
  'Animal Prints':['Leopard','Zebra','Tiger','Cow','Giraffe','Snake Skin','Cheetah','Dalmatian','Fish Scales','Crocodile Skin'],
  Fabrics:['Denim','Knit','Flannel','Burlap','Mesh','Quilted','Paisley','Bandana','Tie-Dye','Lace'],
  Surfaces:['Mulch','Brick','Cobblestone','Wood Grain','Marble','Bamboo','Sand','Grass','Stone','Water Ripples','Cracked Earth','Stucco','Roof Shingles'],
  Artistic:['Camouflage','Mosaic','Stained Glass','Terrazzo','Geometric','Tile','Confetti','Swirls','Paint Splatter','Puzzle Pieces']
 }
 const palettes=[
  ['Ocean','#e2fbff','#0085d6','#183f99'],['Berry','#fff0f5','#f44383','#8825c5'],
  ['Sunset','#fff2a6','#ff922b','#e53240'],['Jungle','#e4f99b','#57b641','#056455'],
  ['Midnight','#17274d','#31d5eb','#fff092'],['Classic','#ffffff','#151b32','#737b96']
 ]
 const natural={
  Leopard:['#fac86b','#39202a','#d7752e'],Tiger:['#e7791d','#241712','#fff6dc'],Giraffe:['#ffedb5','#ae561e','#cc792f'],
  'Snake Skin':['#412812','#bc924e','#fff0a6'],Cheetah:['#ffbe56','#37231d','#823b24'],
  'Fish Scales':['#123363','#0585b9','#8cfde0'],'Crocodile Skin':['#162b21','#506630','#bbbf70'],
  Denim:['#315994','#76a1d0','#142f67'],Flannel:['#e23742','#252343','#ffd378'],Burlap:['#bb8c51','#ffdb9e','#865832'],
  Mulch:['#643622','#ac6037','#dc9862'],Brick:['#ffdeb1','#b6462b','#e26942'],Cobblestone:['#6f6876','#e4c4a1','#c5a683'],
  'Wood Grain':['#dc995a','#623015','#ffe6ac'],Marble:['#fcfbf8','#52617b','#bd924a'],
  Bamboo:['#426f2b','#94c44a','#f1e38a'],Sand:['#f6d18b','#b58546','#fff7c4'],Grass:['#558e27','#b5db53','#173f1b'],
  'Roof Shingles':['#606872','#191e27','#acb3ba'],
  Stucco:['#e5ceb0','#826348','#fff8e6'],
  'Water Ripples':['#159eb9','#074274','#b3f6ff'],
  Stone:['#505161','#a9afbc','#cdd2e0'],'Cracked Earth':['#754129','#e8b175','#d69761'],
  Camouflage:['#9caa67','#27513b','#62563a'],'Stained Glass':['#112342','#00cbd7','#ff4383'],
  Lace:['#bf8fcf','#fffaf9','#ffd8ed'],Bandana:['#c51641','#fff3da','#631531']
 }
 // Keep the original palette indices stable when adding natural surfaces.
 const additions=['Stucco','Roof Shingles']
 const names=Object.values(groups).flat().filter(name=>!additions.includes(name)).concat(additions)
 function schemes(name){
  const i=names.indexOf(name)
  const classic=['Zebra','Cow','Dalmatian','Houndstooth'].includes(name)
  const palette=classic?palettes[5]:palettes[i%5]
  return natural[name]?[['Original',...natural[name]],...palettes]:[palette,...palettes.filter(p=>p!==palette)]
 }
 const tiles=new Map(),tau=Math.PI*2
 // Bake the texture once per print. Recoloring only mixes three inks
 // and the lighting channel, never recomputing scales during a stroke.
 const hides=new Map()
 // Periodic noise keeps the fibers and mineral veins joined across tile edges.
 function surfaceMap(name,map){
  const {floor,sin,exp,abs,min,max,sqrt}=Math
  const wrap=x=>x-floor(x+.5),smooth=t=>t*t*(3-2*t)
  function hash(x,y){
   let z=Math.imul(x+137,374761393)+Math.imul(y+42,668265263)
   z=Math.imul(z^(z>>>13),1274126177)
   return ((z^(z>>>16))>>>0)/2147483648-1
  }
  function noise(u,v,n,m=n){
   const x=u*n,y=v*m,i=floor(x),j=floor(y)
   const l=(i%n+n)%n,r=(l+1)%n,t=(j%m+m)%m,b=(t+1)%m
   const a=smooth(x-i),f=smooth(y-j)
   return (hash(l,t)*(1-a)+hash(r,t)*a)*(1-f)+(hash(l,b)*(1-a)+hash(r,b)*a)*f
  }
  function cloud(x,y){
   let z=0
   for(let n=4,g=.57;n<=128;n*=2,g*=.53)z+=g*noise(x,y,n)
   return z
  }
  function plaster(u,v){
   const sweep=v+.068*sin(tau*u)+.018*noise(u,v,5)
   const ridge=noise(u,sweep,6,19)+.35*noise(u,v,31)
   const grit=noise(u,v,64)*.32+noise(u,v,133)*.19
   const pits=max(0,noise(u,v,48)-.38)*1.38
   return .12*ridge+min(.22,ridge*.36+grit)+grit*.46-pits
  }
  function ring(t,w){return exp(-(t*t)/(w*w))}
  for(let j=0,k=0;j<240;j++)for(let i=0;i<240;i++,k+=4){
   const u=(i+.5)/240,v=(j+.5)/240,grain=hash(i,j)
   let dark,accent,light
   if(name==='Roof Shingles'){
    // Six courses repeat with a half-tab stagger. Wrap the tab number so
    // split shingles on either side of the tile have the same mineral tint.
    const row=floor(j/40),xx=i+17+(row%2)*40,tab=floor(xx/80)%3
    const x=xx%80,y=j%40,edge=min(x,79-x)
    const tint=hash(tab,row),grit=noise(u,v,97),fleck=hash(i+7,j+89)
    const slot=edge<2&&y>3,lip=y===39||slot
    const shadow=exp(-y/5.2)
    dark=lip? .96:.12+.68*shadow+.12*max(0,-tint)+.11*grit
    accent=lip?0:.12+.1*tint+.09*grit+(y===38? .31:0)+(x===2? .13:0)
    light=lip?grain*3:grain*17+fleck*9+tint*8+noise(u,v,12,24)*6
   }else if(name==='Stucco'){
    // Skim the high spots flat and light the remaining pits from the upper left.
    const z=plaster(u,v)
    const slope=plaster(u+1/240,v+1/240)-plaster(u-1/240,v-1/240)
    dark=.09+max(0,-z)*.52+max(0,-slope)*.29
    accent=.13+max(0,z)*.36+max(0,slope)*.35
    light=grain*8+max(-36,min(34,slope*28))+noise(u,v,5)*5
   }else if(name==='Water Ripples'){
    // Intersect shallow wind waves with three elliptical raindrop wakes.
    // Wrapping the offsets keeps reflections continuous across tile edges.
    const x=u+.015*noise(u,v,5,7),y=v+.011*noise(u,v,4,6)
    const drift=noise(x,y,4,13),chop=noise(x,y,9,32)
    let slope=.35*drift+.18*chop+.12*sin(tau*(2*x+16*y+.34*drift))
    let cross=.18*noise(x,y,7,16)
    function wake(cx,cy,r,cycles){
     const dx=wrap(x-cx),dy=wrap(y-cy)*1.53
     const dist=sqrt(dx*dx+dy*dy)
     if(dist>=r)return
     const f=dist/r
     const wave=sin(tau*(f*cycles+.033*chop))*smooth(min(1,(1-f)*1.65))
     slope+=wave*(.48+.42*abs(dy/(dist+.002)))
     cross+=wave*dx/(dist+.002)*.53
    }
    wake(.32,.45,.465,4.65)
    wake(.85,.87,.36,3.6)
    wake(.78,.115,.22,2.65)
    const sheen=ring(slope-.58,.23)*ring(cross+.09,.46)
    const glint=ring(slope-.67,.105)*ring(cross+.06,.28)
    dark=.26-.18*noise(u,v,3,3)-.49*slope+.1*chop
    accent=.09+.23*slope+.43*sheen+.25*glint
    light=grain*2+chop*9+49*glint+12*sheen
   }else if(name==='Wood Grain'){
    const y=v+.03*noise(u,v,3,4)+.009*noise(u,v,5,11)
    const dx=wrap(u-.34),dy=wrap(y-.45),r=sqrt((dx*5.8)**2+(dy*13)**2)
    const bend=dy*1.9*ring(r,1.28)
    const z=y-bend+.003*noise(u,v,6,28)
    const fiber=noise(u,z,9,182),pore=noise(u,z,26,203)
    const growth=z*13+.57*noise(u,z,2,12)+fiber*.045
    const line=wrap(growth)
    const knot=ring(r,.86)
    const swirl=wrap(3.45*r+.17*noise(u,v,7,21)+.04*grain)
    dark=.17+.45*ring(line,.095)+.13*sin(growth*tau)+.12*noise(u,z,3,42)
    dark=dark*(1-knot)+knot*(.33+.65*ring(swirl,.14))+.47*ring(r,.29)
    dark+=max(0,pore-.48)*.46
    accent=.13+.23*noise(u,z,3,16)+.16*ring(line+.14,.13)
    light=grain*5+fiber*14+pore*9+noise(u,z,5,68)*11
   }else{
    const a=cloud(u,v),b=cloud(u+.38,v-.26)
    const x=u+.12*a,y=v+.13*b
    const clouding=cloud(x,y)
    const f=x+y+.24*clouding+.07*cloud(2*x,2*y)
    const vein=wrap(f+.1),split=wrap(f+.16+.13*a+.055*cloud(y,x))
    const branch=wrap(x-2*y+.27*a+.11*clouding)
    const depth=.58+.37*noise(x,y,4)
    dark=.044+.085*clouding+depth*(.32*ring(vein,.093)+.56*ring(vein,.013))
    dark+=.23*ring(split,.026)+.35*ring(split,.006)+.26*ring(branch,.012)*ring(vein,.21)
    accent=(.15+.58*ring(vein,.16))*ring(branch+.06,.009)+.31*ring(vein-.024,.006)
    light=grain*3+clouding*13+cloud(3*x,3*y)*6
   }
   dark=min(1,max(0,dark));accent=min(1-dark,max(0,accent))
   map[k]=255*(1-dark-accent);map[k+1]=255*dark;map[k+2]=255*accent;map[k+3]=128+light
  }
  hides.set(name,map);return map
 }

 // Draw tapered blades from back to front. Wrap the roots below the tile
 // so the same tufts continue across both seams without a visible row.
 function grassMap(map){
  let seed=8131
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const {sin,abs,max,min,floor,ceil}=Math
  const clamp=n=>max(0,min(1,n))
  for(let k=0;k<map.length;k+=4){
   map[k]=42;map[k+2]=213;map[k+3]=105+rand()*20
  }
  const blades=[]
  for(let n=0;n<455;n++){
   const x=rand()*240,y=rand()*240
   const sway=.28*sin(tau*(x+y)/120)+.15*sin(tau*y/80)
   const sun=.14*sin(tau*(x-2*y)/240)+.12*sin(tau*y/60)+rand()*.35
   const size=16+rand()*23
   for(let j=0;j<8;j++){
    const spread=rand()*2-1
    const length=size*(.5+rand()*.67)*(1-.24*abs(spread))
    blades.push({x:x+spread*4,y:y+rand()*4,length,lean:spread*.68+sway,
     bow:rand()*.32-.16,width:1.1+rand()*2.7,tint:sun+rand()*.56,edge:rand()>.5?1:-1})
   }
  }
  blades.sort((a,b)=>a.y-b.y)
  for(const offset of [-240,0,240])for(const blade of blades){
   const {x,y,length,lean,bow,width,tint,edge}=blade,base=y+offset
   for(let j=max(0,ceil(base-length));j<min(240,base);j++){
    const t=(base-j)/length
    const center=x+length*t*(lean*(.45+.55*t)+bow*(1-t))
    const radius=width*(1-t*t)*.52
    const light=clamp(t*.82+tint*.75-.46)
    const highlight=clamp(2*light-1),shade=clamp(1-2*light)
    for(let i=floor(center-radius);i<=ceil(center+radius);i++){
     const distance=i-center,alpha=clamp(radius+.5-abs(distance))*min(1,(1-t)*12)
     const k=(j*240+(i+240)%240)*4
     const fold=distance*edge/(radius+.25)
     const gleam=12*fold+16*max(0,1-abs(fold-.23)*5)+t*17-13
     map[k]=map[k]*(1-alpha)+255*(1-shade-highlight)*alpha
     map[k+1]=map[k+1]*(1-alpha)+255*highlight*alpha
     map[k+2]=map[k+2]*(1-alpha)+255*shade*alpha
     map[k+3]=map[k+3]*(1-alpha)+(128+gleam)*alpha
    }
   }
  }
  hides.set('Grass',map);return map
 }

 function hideMap(name){
  if(hides.has(name))return hides.get(name)
  const map=new Uint8ClampedArray(240*240*4)
  if(typeof animalInkMaps!=='undefined'&&animalInkMaps[name]){
   const bytes=atob(animalInkMaps[name])
   for(let i=0;i<map.length;i++)map[i]=bytes.charCodeAt(i)
   hides.set(name,map)
   return map
  }
  if(name==='Grass')return grassMap(map)
  if(name==='Wood Grain'||name==='Marble'||name==='Water Ripples'||additions.includes(name))return surfaceMap(name,map)
  const {sin,cos,abs,floor,sqrt,min,max,exp}=Math
  const clamp=x=>min(1,max(0,x)),wrap=x=>x-floor(x),center=x=>wrap(x+.5)-.5
  const wave=x=>sin(tau*x)
  const hash=(i,j)=>wrap(sin(i*12.9898+j*78.233)*43758.5453)
  const soft=(x,w)=>clamp(.5+x/w)
  const zebra=name==='Zebra',fish=name==='Fish Scales',snake=name==='Snake Skin'
  for(let j=0,k=0;j<240;j++)for(let i=0;i<240;i++,k+=4){
   const u=(i+.5)/240,v=(j+.5)/240
   const grain=hash(i,j)-.5
   let mid=0,high=0,light=0
   if(zebra||name==='Tiger'){
    const fur=.002*wave(61*u+4*v)+.0014*wave(97*u-3*v)+.0016*grain
    const x=u+.052*wave(v+u)+.019*wave(2*v-u)+.013*wave(2*v+2*u)+fur
    if(zebra){
     // Broad stripes split and rejoin around smaller tapered branches.
     const phase=6*x+v+.27*wave(u-v)+.12*wave(3*v+u)
     const width=.222+.068*wave(2*u-v)+.046*wave(3*u+2*v)
     const stripe=width-abs(center(phase))
     const fork=.068+.105*wave(u+2*v)-abs(center(phase+.36+.24*wave(v-u)))
     const gap=.105*wave(v+3*u)-abs(center(phase-.066+.17*wave(2*v+u)))
     mid=soft(min(max(stripe,fork),-gap+.018),.045)
     high=.085*(1-mid)*(.5+.5*wave(v-u))
    }else{
     const y=v+.039*wave(2*u)+.022*wave(3*u+v),line=7*x+.17*wave(2*u+v)
     let edge=-1
     for(let side=0;side<2;side++){
      const point=line+side*.5+.115*wave(3*v+u+side*.5)
      const n=wrap(floor(point+.5)/7)
      const depth=abs(center(y-side*.5))
      const taper=1-depth/(.26+.155*(.5+.5*wave(n*3+side*.5)))
      const z=center(point)
      const main=(.23+.055*wave(n*2))*(taper+.15*sin(3*taper))-abs(z)
      const split=.092*sin(taper*3.14)-abs(z-.34+.29*taper)
      edge=max(edge,main,taper>0?split:-1)
     }
     mid=soft(edge,.046)
     high=(1-mid)*(.45+.4*wave(u+.16))*exp(-63*center(y-.5-.06*wave(u))**2)
    }
    light=grain*19+5*wave(79*u+3*v)+5*wave(3*u-v)
   }else if(fish||snake){
    const cols=snake?8:5,rows=snake?10:8
    const x=cols*u+.115*wave(v)+.05*wave(u+v)
    const y=rows*v+.11*wave(u)+.035*wave(2*u+v)
    let row=floor(y),col=floor(x-row*.5+.5)
    let dx=center(x-row*.5)*2,dy=y-row
    const scallop=X=>snake?1-abs(X)**1.45:sqrt(max(0,1-X*X))
    if(dy>scallop(dx)){
     row++;col=floor(x-row*.5+.5);dx=center(x-row*.5)*2;dy--
    }
    const variation=hash((col+row*.5+cols)%cols,(row+rows)%rows)
    const rim=scallop(dx)-dy
    const seam=clamp(rim*10)
    const shine=exp(-((dx+.39)**2*25+(dy-.29)**2*5))
    if(fish){
     const radius=Math.hypot(dx,dy+.5)
     const rays=wave(6*Math.atan2(dx,dy+.65))
     high=clamp(.22+.34*dy+.35*variation+.12*rays+.16*wave(2*u-v)+.24*shine)
     mid=1-high
     light=grain*10+wave(radius*8)*6+shine*70+25*dy-17*dx
     light+=44*exp(-450*(rim-.13)**2)
    }else{
     const diamond=abs(center((col+row*.5)/4))+abs(center(row/5))
     mid=clamp((diamond-.25)*4.7+.17*variation)
     high=(1-mid)*.27+mid*.19
     mid*=.81
     const keel=exp(-abs(dx)*14)
     light=grain*22+shine*49+keel*34+dy*22-23*dx+variation*15-17
     light+=29*exp(-380*(rim-.15)**2)
    }
    mid*=seam;high*=seam;light=light*seam-(1-seam)*44
   }else{
    // Raised scutes with a central keel, irregular sides and smaller flank scales.
    const x=u+.007*wave(3*v+u)+.003*wave(7*v+2*u)+grain*.003
    const y=v+.009*wave(2*u-v)+.003*wave(9*u)+grain*.003
    const row=floor(y*6),small=wrap(row/3)===0
    const cols=small?7:4
    const dx=center(x*cols+.13*wave(row/6)+.5*(row%2))*2,dy=(wrap(y*6)-.5)*2
    const col=floor(x*cols+.13*wave(row/6)+.5*(row%2)+.5)
    const n=hash((col+cols)%cols,(row+6)%6)
    const edge=(abs(dx)**4+abs(dy)**4)**.25
    const raised=clamp((1.03-edge)*7)
    const keel=exp(-abs(dy-.18*dx*dx)*5)*(1-dx*dx)
    high=raised*clamp(.06+.32*n+.42*keel-.2*dy)
    mid=raised-high
    light=raised*(grain*30+5*wave(8*dx+3*dy)-18*dy-11*dx+keel*36-36*exp(-100*(dy-.18*dx*dx-.17)**2)*(1-dx*dx))
    light-=28*(1-raised)+34*exp(-70*(edge-.86)**2)*(dy+dx*.48)
   }
   map[k]=255*(1-mid-high);map[k+1]=mid*255;map[k+2]=high*255;map[k+3]=128+light
  }
  hides.set(name,map);return map
 }
 function hideTile(c,name,inks){
  const texture=hideMap(name),img=c.createImageData(240,240),dst=img.data
  const [a,b,d]=inks.map(color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)))
  for(let i=0;i<texture.length;i+=4){
   for(let j=0;j<3;j++)dst[i+j]=(texture[i]*a[j]+texture[i+1]*b[j]+texture[i+2]*d[j])/255+texture[i+3]-128
   dst[i+3]=255
  }
  c.putImageData(img,0,0)
 }

 function tile(name,inks){
  const key=name+inks.join('')
  if(tiles.has(key))return tiles.get(key)
  const el=document.createElement('canvas');el.width=el.height=240
  const c=el.getContext('2d'),[a,b,d]=inks
  c.scale(2,2);c.lineCap=c.lineJoin='round'
  let seed=739
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function rect(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
  function dot(x,y,r,col,h=r,angle=0){
   c.beginPath();c.ellipse(x,y,r,h,angle,0,tau);c.fillStyle=col;c.fill()
  }
  function path(s,col,width=0){
   const p=typeof s==='string'?new Path2D(s):s
   if(width){c.strokeStyle=col;c.lineWidth=width;c.stroke(p)}
   else{c.fillStyle=col;c.fill(p)}
  }
  function poly(points,col,width=0){
   const p=new Path2D()
   points.forEach(([x,y],i)=>i?p.lineTo(x,y):p.moveTo(x,y));p.closePath();path(p,col,width)
  }
  function at(x,y,angle,fn){c.save();c.translate(x,y);c.rotate(angle);fn();c.restore()}
  function scatter(n,r,fn){
   for(let i=0;i<n;i++){
    const x=120*rand(),y=120*rand(),turn=tau*rand(),size=.5+rand()*.5
    for(const u of [x,x-120,x+120])for(const v of [y,y-120,y+120]){
     if(u< -r||v< -r||u>120+r||v>120+r)continue
     at(u,v,turn,()=>fn(size,i))
    }
   }
  }
  function grid(step,fn){
   for(let j=0;j<120/step;j++)for(let i=0;i<120/step;i++)
    at((i+.5)*step,(j+.5)*step,0,()=>fn((i+j)%2,i,j))
  }
  // Clip jittered cells against periodic neighbors so borders meet at every seam.
  function cells(){
   const n=name==='Mosaic'?6:name==='Stone'?3:4,step=120/n,sites=[]
   const rough={Mosaic:.42,'Stained Glass':.9,'Cracked Earth':.93,Giraffe:.63,Stone:.8}[name]
   grid(step,(odd,i,j)=>sites.push([(i+.5+(rand()-.5)*rough)*step,(j+.5+(rand()-.5)*rough)*step,rand()]))
   const copies=[]
   for(const [x,y,v] of sites)for(const dx of [-120,0,120])for(const dy of [-120,0,120])copies.push([x+dx,y+dy,v])
   for(const [x,y,v] of copies){
    if(x< -step||x>120+step||y< -step||y>120+step)continue
    let pts=[[-120,-120],[240,-120],[240,240],[-120,240]]
    for(const [u,h] of copies){
     const dx=u-x,dy=h-y,dist=dx*dx+dy*dy
     if(!dist||dist>step*step*10)continue
     const f=p=>(p[0]-x)*dx+(p[1]-y)*dy-dist/2
     const cut=[]
     pts.forEach((p,i)=>{
      const q=pts[(i+1)%pts.length],m=f(p),k=f(q)
      if(m<=0)cut.push(p)
      if((m<=0)!==(k<=0))cut.push([p[0]+(q[0]-p[0])*m/(m-k),p[1]+(q[1]-p[1])*m/(m-k)])
     })
     pts=cut
    }
    poly(pts,v<.58?b:d)
    if(name==='Stained Glass'||name==='Mosaic')poly(pts.map(([u,h])=>[u,h*.55+y*.45]),'#ffffff36')
    poly(pts,a,name==='Cracked Earth'?1.6:name==='Giraffe'?4.3:3)
   }
  }
  rect(0,0,120,120,a)
  const spot='M-12 -3 Q-13 -12 -3 -9 Q6 -15 9 -6 Q16 1 8 6 Q7 13 -2 10 Q-13 11 -12 -3Z'
  const diamond='M0 -15 L15 0 0 15 -15 0Z'
  switch(name){
   case 'Polka Dots':grid(30,odd=>dot(0,0,8,odd?b:d));break
   case 'Horizontal Stripes':case 'Vertical Stripes':
    for(let i=0;i<6;i++)name[0]==='H'?rect(0,i*20,120,10,i%2?b:d):rect(i*20,0,10,120,i%2?b:d)
    break
   case 'Diagonal Stripes':case 'Denim':
    for(let i=-120;i<240;i+=name==='Denim'?5:30){
     path('M'+i+' 0l120 120',b,name==='Denim'?1.5:10)
     path('M'+(i+3)+' 0l120 120',d,name==='Denim'?1:3)
    }
    break
   case 'Checkerboard':grid(20,odd=>{if(odd)rect(-10,-10,20,20,b)});break
   case 'Plaid':case 'Flannel':
    for(let i=0;i<120;i+=60){
     rect(i,0,26,120,b+'a8');rect(0,i,120,26,b+'a8')
     for(const k of [34,40]){rect(i+k,0,2,120,d);rect(0,i+k,120,2,d)}
    }
    if(name==='Flannel')for(let i=-120;i<120;i+=4)path('M'+i+' 0l120 120','#ffffff45',1.5)
    break
   case 'Zigzag':case 'Waves':
    for(let y=-20;y<=140;y+=10){
     const p=new Path2D();p.moveTo(-40,y)
     for(let x=-40;x<=120;x+=40){
      if(name==='Zigzag'){p.lineTo(x+10,y-9);p.lineTo(x+30,y+9);p.lineTo(x+40,y)}
      else p.bezierCurveTo(x+10,y-12,x+30,y+12,x+40,y)
     }
     path(p,y%20?b:d,name==='Waves'?7:5)
    }
    break
   case 'Diamonds':case 'Argyle':
    grid(30,odd=>path(diamond,odd?b:d))
    if(name==='Argyle')for(let i=-120;i<240;i+=30){
     c.setLineDash([3,3]);path('M'+i+' 0l120 120m-120 0l120 -120','#ffffffdb',1.6)
    }
    break
   case 'Houndstooth':
    grid(30,()=>path('M-15 -15L-3 -9L4 -15L5 -5L15 -4L8 3L15 15L2 8L-5 15L-6 5L-15 4L-8 -3Z',b));break
   case 'Honeycomb':
    for(let j=0;j<=8;j++)for(let i=-1;i<=4;i++)at(i*30+j%2*15,j*15,0,()=>path('M0 -10L15 -5V5L0 10L-15 5V-5Z',j%2?b:d,2))
    break
   case 'Leopard':case 'Cheetah':case 'Dalmatian':
    grid(30,()=>at(rand()*6-3,rand()*6-3,rand()*tau,()=>{
     const k=name==='Leopard'?1:.4+rand()*.43
     c.scale(k,k);path(spot,b)
     if(name==='Leopard'){dot(0,0,7,d,6);dot(9,0,3,a)}
    }))
    if(name==='Cheetah')scatter(24,3,()=>dot(0,0,2,b))
    break
   case 'Cow':case 'Camouflage':
    scatter(name==='Cow'?12:36,32,(k,i)=>{c.scale(k*2.2,k*1.55);path(spot,name==='Cow'?b:[b,d,a][i%3])})
    break
   case 'Zebra':case 'Tiger':case 'Fish Scales':case 'Snake Skin':case 'Crocodile Skin':
    hideTile(c,name,inks);break
   case 'Giraffe':case 'Mosaic':case 'Stained Glass':case 'Stone':case 'Cracked Earth':cells();break
   case 'Mulch':scatter(175,14,(k,i)=>{c.scale(k,k);path('M-11 0L-5 -3L10 -2L7 2L-8 3Z',i%3?b:d);path('M-7 0L5 -1','#54291270',1)});break;case 'Cobblestone':case 'Brick':
    for(let j=0;j<6;j++)for(let i=-1;i<4;i++)at(i*30+15*(j%2),j*20,0,()=>{
     const col=(i+j)%3?b:d
     if(name==='Brick')rect(1,1,28,18,col)
     else path(name==='Cobblestone'?'M2 7Q3 -1 19 2Q30 1 28 13Q26 21 9 18Q0 18 2 7':'M2 6Q2 1 8 1H24Q29 1 29 7V14Q29 19 23 19H7Q1 19 2 14Z',col)
     path('M6 5H23','#ffffff60',2)
    });break
   case 'Knit':
    grid(15,odd=>{dot(-3.5,0,3,odd?b:d,8,-.38);dot(3.5,0,3,b,8,.38);path('M-5 -5L-2 4M5 -5L2 4','#fff7',1.2)})
    break
   case 'Mesh':case 'Quilted':
    for(let i=-120;i<=240;i+=30)path('M'+i+' 0l120 120m-120 0l120 -120',b,name==='Mesh'?4:1.5)
    if(name==='Quilted')grid(15,(odd,i,j)=>{if(!odd)dot(0,0,3,d)})
    break
   case 'Burlap':
    grid(10,odd=>{rect(-4,-5,8,10,d);rect(-5,-4,10,8,b);if(odd)rect(-3,-5,6,10,a)})
    break
   case 'Bandana':case 'Lace':case 'Paisley':
    grid(name==='Bandana'?60:40,odd=>{
     if(name==='Paisley'){
      c.rotate(odd?2.7:-.4);path('M0 -17C-4 -5 -19 -5 -12 10C-4 25 21 12 0 -17Z',b)
      dot(-3,5,7,a);dot(-3,5,4,d);dot(0,-6,2,d)
     }else{
      if(name==='Bandana'){c.scale(1.55,1.55);path(diamond,d);path(diamond,b,1.6)}
      for(let i=0;i<12;i++){dot(0,9,2.6,b,6);dot(0,17,1.4,b);c.rotate(tau/12)}
      dot(0,0,4,d)
     }
    });break
   case 'Tie-Dye':case 'Swirls':
    grid(name==='Tie-Dye'?60:40,()=>{
     if(name==='Tie-Dye'){
      for(let i=0;i<24;i++){path('M0 0Q-12 -18 24 -23Q-5 -14 0 0',i%2?b:d);c.rotate(tau/24)}
     }else path('M0 0C-4 -8 -12 4 0 9C17 14 21 -14 0 -16Q-14 -16 -16 2',b,4)
    });break
   case 'Wood Grain':case 'Marble':case 'Water Ripples':case 'Stucco':case 'Roof Shingles':hideTile(c,name,inks);break
   case 'Bamboo':
    grid(30,(odd,i,j)=>{rect(-13,-15,26,30,b);rect(-11,-15,5,30,d);if(odd){rect(-14,-3,28,6,a);rect(-14,-2,28,3,d)}});break
   case 'Sand':scatter(650,3,(k,i)=>dot(0,0,1.65*k,i%2?b:d));break
   case 'Grass':hideTile(c,name,inks);break
   case 'Terrazzo':case 'Confetti':case 'Paint Splatter':
    scatter(name==='Paint Splatter'?32:78,17,(k,i)=>{
     const col=i%2?b:d;c.scale(k,k)
     if(name==='Terrazzo')poly([[-9,-3],[0,-7],[7,0],[4,6],[-6,5]],col)
     else if(name==='Confetti')rect(-2,-7,4,14,col)
     else{path(spot,col);dot(14,3,2,col);dot(-11,11,1.5,col)}
    });break
   case 'Geometric':grid(30,odd=>{if(odd)c.rotate(Math.PI/2);path('M-15 -15H15L-15 15Z',b);path('M15 -15V15H-15L0 0Z',d)});break
   case 'Tile':grid(40,()=>{rect(-19,-19,38,38,b);path(diamond,a);for(let i=0;i<4;i++){dot(0,-8,4,d,8);c.rotate(Math.PI/2)}});break
   case 'Puzzle Pieces':
    grid(30,odd=>{if(odd)rect(-15,-15,30,30,b)})
    for(let x=0;x<120;x+=30)for(let y=0;y<120;y+=30)at(x,y,0,()=>{
     for(let i=0;i<2;i++){
      const col=((x+y)/30+i)%2?b:a
      dot(15,3,5,col);rect(12,-1,6,5,col)
      path('M0 0H12C1 13 29 13 18 0H30',d,1.4);c.rotate(Math.PI/2)
     }
    });break
   default:throw Error('Unknown design '+name)
  }
  if(tiles.size>=16)tiles.delete(tiles.keys().next().value)
  tiles.set(key,el);return el
 }
 const brushes=new Map()
 let lastSpec,lastPaint
 function paint(c,spec){
  if(typeof spec!=='object'||!spec)return spec
  if(spec===lastSpec)return lastPaint
  const key=JSON.stringify(spec)
  if(!brushes.has(key)){
   const pattern=c.createPattern(tile(spec.name,spec.inks),'repeat')
   const scale=spec.period/240
   pattern.setTransform(new DOMMatrix().translate(spec.x||0,spec.y||0).rotate(spec.angle).scale(scale,scale*(spec.aspect||1)))
   if(brushes.size>=18)brushes.delete(brushes.keys().next().value)
   brushes.set(key,pattern)
  }
  lastSpec=spec;lastPaint=brushes.get(key)
  return lastPaint
 }
 function sample(spec,roller=false,preview=false){
  const el=document.createElement('canvas'),c=el.getContext('2d')
  // The picker retains all 55 previews. Keep the same crop at a quarter of the pixels.
  el.width=roller?144:preview?192:216;el.height=roller?176:preview?144:112
  if(preview)c.scale(.5,.5)
  el.className=roller?'print-roller':'print-swatch';el.setAttribute('aria-hidden','true')
  const style=paint(c,{...spec,period:spec.period*(roller ? .92 : 1.42)})
  if(!roller){c.fillStyle=style;c.fillRect(0,0,preview?384:el.width,preview?288:el.height);return el}
  c.lineCap=c.lineJoin='round'
  function path(d,col,width=0){
   const p=new Path2D(d)
   if(width){c.lineWidth=width;c.strokeStyle=col;c.stroke(p)}
   else{c.fillStyle=col;c.fill(p)}
  }
  const wire='M115 44H135V87Q135 94 117 94H77Q69 94 69 110V125'
  path(wire,'#18264b',12);path(wire,'#94a5bc',8);path(wire,'#fff',3)
  const grip='M51 118Q46 106 62 106H78Q94 106 88 118L85 128L91 158Q93 173 76 173H62Q45 173 48 158L54 128Z'
  path(grip,'#15213f',7);path(grip,spec.inks[1]);path('M56 115L83 115','#ffce43',9)
  path('M63 131L58 158','#fff9',6);path('M79 131L84 158','#0004',6)
  const drum='M20 6H111Q125 6 125 40Q125 75 111 75H20Q6 75 6 40Q6 6 20 6Z'
  path(drum,'#10204c',7);path(drum,style)
  const shine=c.createLinearGradient(0,6,0,75)
  for(const [t,v] of [[0,'#0004'],[.18,'#fff8'],[.4,'#fff0'],[.77,'#0001'],[1,'#0008']])shine.addColorStop(t,v)
  path(drum,shine);path('M112 11Q127 42 112 70','#0004',5)
  path('M15 19H101','#fffa',3)
  return el
 }
 return {groups,schemes,paint,sample,hideMap}
}
