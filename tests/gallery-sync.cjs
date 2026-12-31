// Two independent browser stores sharing a revision-checked mock of kid_saves.
// Run with node tests/gallery-sync.cjs. No live account or artwork is used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const cloud = new Map();
let offline = false, lostReply = false, afterRead, rejected, verification;
function table(name) {
  assert.equal(name, 'kid_saves');
  const where = {};
  let action, body, fields, range;
  const q = {
    eq(k,v) { where[k]=v; return q; },
    insert(row) { action='insert';body=row;return q; },
    update(row) { action='update';body=row;return q; },
    select(s) { fields=s;return q; },
    order() { return q; },
    range(a,b) {range=[a,b+1];return q;},
    maybeSingle() { return execute(true); },
    then(ok,fail) { return execute(false).then(ok,fail); }
  };
  async function execute(single) {
    if(rejected) { const result=rejected; rejected=null; return result; }
    if(offline)throw Error('offline');
    assert.equal((action==='insert'?body:where).kind,'artwork');
    const rows=action==='insert'?[]:[...cloud.values()].filter(r=>Object.entries(where).every(([k,v])=>r[k]===v));
    if(action==='insert'){
      const key=body.kid_id+'/'+body.record_key;
      if(cloud.has(key))return {error:{code:'23505'}};
      const row=structuredClone({...body,revision:1});
      cloud.set(key,row);
      rows.push(row);
    }
    if(action==='update'){
      assert(where.revision);
      for(const row of rows){row.payload=structuredClone(body.payload);row.revision++;}
    }
    if(action && lostReply){lostReply=false;throw Error('interrupted');}
    const data=rows.slice(...(range||[])).map(row=>Object.fromEntries(fields.split(',').map(k=>[k,JSON.parse(JSON.stringify(row[k]))])));
    if(single&&afterRead){const cb=afterRead;afterRead=null;await cb();}
    return {data:single?data[0]||null:data};
  }
  return q;
}
function device(){
  const records=new Map(),family={id:'family'},listeners={},timers=new Map();
  const db={transaction(){
    const tx={objectStore(name){
      return {
        get(k){const result=structuredClone(records.get(k));return {result,set onsuccess(fn){fn()}};},
        put(p){if(name==='artworks')records.set(p.id,structuredClone(p));},
        add(p){assert(!records.has(p.id));records.set(p.id,structuredClone(p));},
        index(){const list=k=>[...records.values()].filter(p=>p.profileId===k);
          return {getAllKeys:k=>({result:list(k).map(p=>p.id)}),getAll:k=>({result:structuredClone(list(k))})};}
      };
    }};
    return tx;
  }};
  const context={
    db,structuredClone,crypto:globalThis.crypto,console:{warn(){},error:console.error},localStorage:{length:0},
    ParentAuth:{getFamilyId:()=>family.id,verifySession:async()=>verification},loadProfiles:()=>[{id:'child'}],kidsReady:new Promise(()=>{}),
    navigator:{onLine:true},document:{addEventListener(){}},window:{addEventListener(k,fn){listeners[k]=fn},dispatchEvent(){}},
    CustomEvent:class {},supabaseClient:{from:table},
    setTimeout(fn,ms){if(ms<100)return setImmediate(fn);timers.set(fn,ms);return fn;},clearTimeout(fn){timers.delete(fn);}
  };
  const read=f=>fs.readFileSync(__dirname+'/../js/'+f+'.js','utf8');
  const api=vm.runInNewContext(read('gallery')+
    '\nopenGalleryDb=async()=>db;txDone=async()=>{};idbRequest=async req=>req.result;\n'+read('gallery-sync')+
    '\n;({sync:GallerySync.sync,save:saveDrawingProject,put:putArtwork,get:getArtwork,list:loadGallery,remove:deleteArtworkFromGallery})',context);
  return {...api,family,records,timers,listeners};
}
const kid='child',a=device(),b=device();
const legacy={id:'legacy',profileId:kid,dataUrl:'data:image/png;base64,AA==',mode:'draw',createdAt:'2026-12-01',coinsPaid:true,
 drawing:{w:800,h:600,ops:[{kind:'scene',name:'Fields'},{kind:'fill',design:{name:'Grass'}}]}};
async function edit(device,source,name){
 const doc=structuredClone(source.drawing);
 doc.ops.push({kind:'pen',design:{name},pts:[[1,2],[3,4]]});
 return device.save(kid,source.id,{width:800,height:600,toDataURL:()=>legacy.dataUrl},doc,{profileId:kid,choices:{},draft:null},
   source);
}
(async()=>{
 a.records.set(legacy.id,structuredClone(legacy));
 a.records.set('other',{...legacy,id:'other',profileId:'other'});
 a.listeners.online();
 assert.equal(a.timers.size,1);
 assert.equal((await a.sync(kid,false)).failed,false);
 assert.equal(cloud.size,1);
 assert.equal((await b.sync(kid)).failed,false);
 const old=await b.get('legacy');
 assert.equal(old.drawing.ops[1].design.name,'Grass');
 assert(old.coinsPaid);
 const saved=await edit(b,old,'Tiger');
 assert(saved._pending);
 offline=true;
 assert((await b.sync(kid)).failed);
 assert((await b.get('legacy'))._pending);
 offline=false;
 await b.sync(kid);
 await a.sync(kid);
 const updated=await a.get('legacy');
 assert.equal(updated.drawing.ops[2].design.name,'Tiger');
 assert.equal(updated._rev,2);
 await edit(a,updated,'Dots');
 await edit(b,await b.get('legacy'),'Stripes');
 await a.sync(kid);await b.sync(kid);await b.sync(kid);await a.sync(kid);
 assert.equal((await a.list(kid)).length,2);
 assert.deepEqual([...await a.list(kid)].map(p=>p.drawing.ops.at(-1).design.name).sort(),['Dots','Stripes']);
 const stale=await b.get('legacy');
 await edit(a,await a.get('legacy'),'Cloud');
 await a.sync(kid);await b.sync(kid);
 const copy=await edit(b,stale,'Late');
 assert.notEqual(copy.id,'legacy');
 assert.equal((await b.get('legacy')).drawing.ops.at(-1).design.name,'Cloud');
 lostReply=true;
 assert((await b.sync(kid,false,copy.id)).failed);
 await b.sync(kid,false,copy.id);
 assert.equal(cloud.size,3);
 await a.sync(kid);
 await a.remove(kid,'legacy');await a.sync(kid);await b.sync(kid);
 assert.equal(await b.get('legacy'),null);
 assert.equal((await b.list(kid)).length,2);
 assert.equal((await a.sync('other')).failed,true);
 const mask={runs:[0,0,300],x:0,y:0,k:1};
 const lines=Array.from({length:100},()=>({kind:'pen',pts:[[3,4]],inside:mask}));
 await a.put({...legacy,id:'book',mode:'fill',templateId:'tiger',drawing:{book:{id:'tiger'},ops:lines}});
 await a.sync(kid);
 assert.equal(cloud.get('child/book').payload.regions.length,1);
 await b.sync(kid);
 const book=await b.get('book');
 assert.equal(book.drawing.book.id,'tiger');
 assert.equal(book.drawing.ops[0].inside,book.drawing.ops[99].inside);
 assert.equal(book.drawing.ops[99].inside.runs[2],300);
 // A local edit made while a download is in flight must survive the response.
 await edit(a,await a.get('book'),'First');await a.sync(kid);
 afterRead=async()=>{await edit(b,book,'During download')};
 await b.sync(kid);
 assert.equal((await b.get('book')).drawing.ops.at(-1).design.name,'During download');
 await b.sync(kid);
 assert.equal((await b.get('book')).drawing.ops.at(-1).design.name,'First');
 assert((await b.list(kid)).some(p=>p.drawing.ops.at(-1).design?.name==='During download'));
 const c=device();
 afterRead=()=>{c.family.id=null};
 assert((await c.sync(kid)).failed);
 assert.equal(c.records.size,0);
 const d=device();
 d.records.set('pending',{...legacy,id:'pending',_pending:true});
 verification='denied';
 rejected={status:403,error:{code:'42501'}};
 assert.equal((await d.sync(kid,false)).reason,'denied');
 assert((await d.get('pending'))._pending);
 assert(!cloud.has('child/pending'));
 verification='retry';
 rejected={status:401,error:{message:'Unauthorized'}};
 assert.equal((await d.sync(kid)).failed,false);
 assert(!(await d.get('pending'))._pending);
 assert(cloud.has('child/pending'));
 console.log('Two-device migration, edit, offline retry, concurrent edits, lost reply, delete and family isolation passed.');
})().catch(err=>{console.error(err);process.exitCode=1});
