// Test the editor's actual scanline algorithm with a real Grass tile and
// small deterministic pixel buffers, independent of browser canvas support.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const read=name=>fs.readFileSync(__dirname+'/../assets/free-draw/'+name+'.js','utf8')
const src=read('free')
const designs=new Function(read('designs').replace('return {groups,schemes,paint,sample,hideMap}','return {groups,schemes,hideTile}')+';return createDesigns()')()
class Path {
 constructor(){this.rects=[]}
 rect(...r){this.rects.push(r)}
}
const {bucketRegion,designArea,designId}=new Function('Path2D',src.slice(src.indexOf(' const designAreas='),src.indexOf(' // Classify only source artwork'))+';return {bucketRegion,designArea,designId}')(Path)
const area=designArea({})
const spec=name=>({name,inks:designs.schemes(name)[0].slice(1),angle:0,period:80})
const grass=designId(area,spec('Grass')),tiger=designId(area,spec('Tiger'))
assert.notEqual(grass,tiger)
assert.equal(designId(area,spec('Grass')),grass)
const img={data:new Uint8ClampedArray(240*240*4).fill(255)}
const ids=new Uint16Array(240*240)
const count=result=>result.path.rects.reduce((sum,[x,y,w,h])=>sum+w*h,0)
const fill=(start,next)=>bucketRegion(img,240,240,start,null,null,ids,next)
assert.equal(count(fill(0,grass)),57600)
designs.hideTile({createImageData:()=>img,putImageData(){}},'Grass',spec('Grass').inks)
assert.equal(count(fill(10000,tiger)),57600)
assert(ids.every(v=>v===tiger))
designs.hideTile({createImageData:()=>img,putImageData(){}},'Tiger',spec('Tiger').inks)
assert.equal(count(fill(40000,0)),57600)
assert(ids.every(v=>!v))
for(const name of Object.values(designs.groups).flat()){
 const id=designId(area,spec(name))
 ids.fill(id)
 for(let i=120;i<ids.length;i+=240)ids[i]=0
 assert.equal(count(fill(0,0)),120*240)
 assert.equal(ids[121],id)
 assert.equal(ids[120],0)
}
// Adjacent different designs remain separate even if their pixels match.
img.data.fill(255)
ids.fill(grass);ids.fill(tiger,240)
assert.equal(count(fill(0,0)),240)
assert.equal(ids[240],tiger)
// Ordinary fills keep exact-color matching and original outline barriers.
ids.fill(0)
for(let i=0;i<240;i++)img.data[4*(240*i+21)]=0
assert.equal(count(fill(0,0)),21*240)
const wall=new Uint8Array(ids.length)
ids.fill(grass)
for(let i=0;i<240;i++)wall[240*i+40]=1
assert.equal(count(bucketRegion(img,240,240,0,wall,null,ids,tiger)),40*240)
assert.equal(ids[40],grass)
console.log('Grass to Tiger to solid, all design IDs, separate patches, solid colors and outline protection passed.')

// A multicolored Magic mark can be replaced as one connected painted area.
// Only its coverage is needed. The original outline still divides the two sides.
const pixels=new Uint8ClampedArray(8*4)
const surface={save(){},restore(){},clearRect(){pixels.fill(0)},
 createImageData:()=>({data:new Uint8ClampedArray(32)}),getImageData:()=>({data:pixels})}
const editor=new Function('document','warps','mergedOp','apply',
 src.slice(src.indexOf(' const designAreas='),src.indexOf(' // Trace the connected interior'))+
 ';return {trackMark,designArea,updateDesignAreas}')(
 {createElement:()=>({getContext:()=>surface})},new Set(['Magnet','Swirl']),()=>false,
 ()=>{for(let x=1;x<=6;x++)pixels.set([x*30,255-x*30,80,255],x*4)})
editor.trackMark(surface,{kind:'pen',effect:'Rainbow'})
const magicIds=editor.updateDesignAreas(editor.designArea(surface),8,1,true)
const line=Uint8Array.of(0,0,0,0,1,0,0,0)
assert.equal(count(bucketRegion({data:pixels},8,1,1,null,line,magicIds)),3)
assert.equal(magicIds[0],0)
assert(magicIds[5])
assert.equal(magicIds[7],0)
console.log('Fill replaces Magic colors together and stops at original line art.')
