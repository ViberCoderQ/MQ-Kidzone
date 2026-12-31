// Exercise the editor's real watercolor pixel and clipping code without a GPU.
const fs=require('node:fs'),assert=require('node:assert/strict')
const source=fs.readFileSync(__dirname+'/../assets/free-draw/free.js','utf8')
const layer={
 createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
 putImageData({data},x,y){
  for(let j=0;j<64;j++)for(let i=0;i<64;i++)
   alpha[(y+j)*512+x+i]=data[4*(j*64+i)+3]
 },
 clearRect(x,y,w,h){
  for(let j=y;j<y+h;j++)alpha.fill(0,j*512+x,j*512+x+w)
 }
}
const alpha=new Uint8Array(512*512)
class Path {
 constructor(){this.runs=[]}
 rect(x,y,w,h){assert.equal(h,1);this.runs.push([x,y,w])}
}
const {wetSegment,drawWash}=new Function('document','Path2D','rgb','mirrored',
 source.slice(source.indexOf(' const washSide='),source.indexOf(' function settleWash('))+
 'return {wetSegment,drawWash}')({createElement:()=>({getContext:()=>layer})},Path,()=>[54,128,220],(ctx,o,draw)=>draw())
function paint(points,dry,dirty){
 const tiles=new Map(),pixels=new Map()
 let draws=0
 points.forEach((p,i)=>wetSegment(tiles,15,points[i-1]||p,p))
 drawWash({
  globalCompositeOperation:'source-over',
  clip(mask){this.runs=mask.runs},
  drawImage(canvas,sx,sy,w,h,x,y){
   assert.equal(this.globalCompositeOperation,'multiply')
   draws++
   for(const [u,v,width] of this.runs)for(let i=u;i<u+width;i++){
    assert(i>=x&&i<x+w&&v>=y&&v<y+h)
    const a=alpha[(sy+v-y)*512+sx+i-x]
    assert(a>0&&a<255,'clip contains empty or opaque pigment')
    const key=i+','+v
    assert(!pixels.has(key),'double blend at seam')
    pixels.set(key,a)
   }
  }
 },{},tiles,dirty,dry)
 assert(!alpha.some(Boolean),'leftover pigment')
 return {pixels,draws}
}
for(const dry of [0,.5,1]){
 for(const n of [64,512]){
  const {pixels,draws}=paint([[n,n]],dry)
  assert.equal(draws,n===64?1:4)
  for(let j=-30;j<=30;j++)for(let i=-30;i<=30;i++){
   const d=Math.hypot(i+.5,j+.5),hit=pixels.has((n+i)+','+(n+j))
   if(d<10)assert(hit,'gap through center')
   if(d>=21)assert(!hit,'square corner outside brush')
  }
 }
 const pts=[[35,35],[90,90],[527,43]]
 const full=paint(pts,dry).pixels,tip=paint(pts,dry,[480,25,64,55]).pixels
 for(let i=480;i<540;i++)assert.equal(full.get(i+',44'),tip.get(i+',44'))
 assert.deepEqual(paint(pts,dry).pixels,full)
}
console.log('Watercolor wet/dry, round dabs, cross-cell seams, partial redraw and reuse passed')

