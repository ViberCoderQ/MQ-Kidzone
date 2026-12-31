const assert=require('node:assert/strict'),fs=require('node:fs')
const {PNG}=require(require.resolve('playwright-core/package.json',{paths:[__dirname,__dirname+'/../../kid-zone-app-dev']}).replace('package.json','lib/utilsBundle.js'))
const source=fs.readFileSync(__dirname+'/../assets/free-draw/free.js','utf8')
class Rects{
 constructor(){this.boxes=[]}
 rect(...box){this.boxes.push(box)}
}
const {indexPaper,insidePoint,brushClip}=new Function('Path2D',source.slice(0,source.indexOf('function insideFlash'))+';return {indexPaper,insidePoint,brushClip}')(Rects)
const {width:w,height:h,data}=PNG.sync.read(fs.readFileSync(__dirname+'/../assets/free-draw/scene-Fields.png'))
const wall=new Uint8Array(w*h)
for(let i=0;i<wall.length;i++)wall[i]=Number(data[4*i]<=220)
const lookup=indexPaper(w,h,wall,{left:0,top:0,right:w-1,bottom:h-1})
// Independent four-neighbor flood for comparison with the row index.
const seen=new Uint8Array(w*h)
const queue=new Int32Array(w*h)
let groups=0,points=0
for(let i=0;i<wall.length;i++){
 const p=[i%w,Math.floor(i/w)]
 if(wall[i]){assert.equal(lookup(p),false);continue}
 if(seen[i])continue
 const mask=lookup(p)
 assert(mask)
 let n=0
 function visit(j){
  if(!seen[j]&&!wall[j]){seen[j]=1;queue[n++]=j}
 }
 visit(i)
 for(let k=0;k<n;k++){
  const j=queue[k],x=j%w,y=Math.floor(j/w)
  assert.equal(lookup([x,y]),mask)
  if(x)visit(j-1)
  if(x<w-1)visit(j+1)
  if(y)visit(j-w)
  if(y<h-1)visit(j+w)
 }
 let total=0
 for(let j=2;j<mask.runs.length;j+=3)total+=mask.runs[j]
 assert.equal(total,n)
 groups++;points+=n
}
for(let y=0;y<h;y+=43)for(let x=0;x<w;x+=47){
 const mask=lookup([x,y])
 if(!mask)continue
 const clip=brushClip(mask,[[x,y],[x+6,y+5]],0,6)
 for(let j=y-6;j<y+11;j++)for(let i=x-6;i<x+12;i++){
  const included=!clip||clip.boxes.some(([a,b,c,d])=>i>=a&&i<a+c&&j>=b&&j<b+d)
  assert.equal(included,insidePoint(mask,[i,j]))
 }
}
const grid=new Uint8Array(100)
for(let i=2;i<=7;i++)grid[20+i]=grid[70+i]=grid[i*10+2]=grid[i*10+7]=1
const sticker=indexPaper(10,10,grid,null)
assert.equal(sticker([0,0]),null)
assert.equal(sticker([2,3]),false)
assert(insidePoint(sticker([3,3]),[6,6]))
console.log('Fields connected regions:',groups,'paper pixels:',points,'brush edges and closed sticker outline passed')
const marineBoxes=new Function(source.slice(source.indexOf(' const floraBoxes='),source.indexOf(' const masksPrepared'))+';return floraBoxes')()
for(const sheet of ['marineSimple','marineDetailed','farmSimple','farmDetailed']){
 const img=PNG.sync.read(fs.readFileSync(__dirname+'/../assets/free-draw/stickers-'+sheet+'.png'))
 for(const [idx,[l,t,r,b]] of marineBoxes[sheet].entries()){
  const w=r-l+2,h=b-t+2,ink=new Uint8Array(w*h),white=[]
  for(let y=t;y<b;y++)for(let x=l;x<r;x++){
   const j=4*(y*img.width+x),i=(y-t+1)*w+x-l+1
   if(img.data[j+3]<160)continue
   if(img.data[j]<=160)ink[i]=1
   else white.push(i)
  }
  const region=indexPaper(w,h,ink,null)
  let open=0
  for(const i of white)if(!region([i%w,Math.floor(i/w)]))open++
  assert(white.length>20000, sheet+' missing colorable area '+idx)
  // Allow isolated antialiasing pixels along the outside of the silhouette.
  assert(open<5,sheet+' open outline '+idx)
 }
}
console.log('All 36 marine and farm sticker regions checked against the original PNG sheets.')
