// Offline family sync test with independent local and cloud collections.
const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const local=new Map(), cloud=new Map(), art=new Map();
let offline=false, online, family='home', uploads=0;
const profiles=[{id:'a',name:'Alex'},{id:'b',name:'Sam'}];
const api={
  async upsert(row){
    if(offline) return {error:'offline'};
    uploads++;
    cloud.set(row.kid_id+'/'+row.artwork_id,row);
    return {};
  },
  delete(){return {eq:(k,kid)=>({eq:async(k,id)=>{
    if(offline)return {error:'offline'};
    cloud.delete(kid+'/'+id);return {};
  }})}},
  update(patch){return {eq:(k,kid)=>({eq:(k,id)=>({select:async()=>{
    const old=cloud.get(kid+'/'+id);
    if(!old)return {data:[]};
    cloud.delete(kid+'/'+id);uploads++;
    const row={...old,...patch};cloud.set(kid+'/'+row.artwork_id,row);return {data:[row]};
  }})})}},
  select(){return this},in(){return this},order(){return this},
  async range(a,b){return offline?{error:'offline'}:{data:[...cloud.values()].slice(a,b+1)}}
};
const ctx={
  ParentAuth:{getFamilyId:()=>family},loadProfiles:()=>profiles,
  kidsReady:new Promise(()=>{}),galleryReady:Promise.resolve(),
  window:{addEventListener:(name,f)=>online=f},
  getData:(k,d)=>local.get(k)??d,setData:(k,v)=>{local.set(k,v);return true},
  getArtwork:async id=>art.get(id),
  supabaseClient:{from(t){if(t==='families')return {select(){return this},eq(){return this},async single(){return {data:{fridge_settings:{mode:'auto'}}}}};assert.equal(t,'family_fridge');return api}},
  Image:class{set src(v){this.naturalWidth=900;this.naturalHeight=600;this.onload()}},
  document:{createElement:()=>({getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,AA=='})}
};
const fridge=vm.runInNewContext(fs.readFileSync(__dirname+'/../js/family-fridge.js','utf8')+';FamilyFridge',ctx);
(async()=>{
  art.set('fav',{profileId:'a',dataUrl:'saved',drawing:{private:true}});
  art.set('private',{profileId:'a',dataUrl:'unshared'});
  local.set('family-app.fridge.a',[{id:'fav',mag:2,x:.25,y:.5,angle:2,size:1}]);
  cloud.set('b/other',{kid_id:'b',artwork_id:'other',magnet:3,preview:'data:image/jpeg;base64,AQ=='});
  cloud.set('c/hidden',{kid_id:'c',artwork_id:'hidden',magnet:0,preview:'data:image/jpeg;base64,AQ=='});
  let seen,note;
  const show=(items,status)=>{seen=Array.from(items,i=>i.name);note=status};
  await fridge.read(show);
  assert.deepEqual(seen.sort(),['Alex','Sam']);assert.equal(note,'');
  assert.equal(uploads,1);assert(!cloud.has('a/private'));
  assert.deepEqual(Object.keys(cloud.get('a/fav')).sort(),['artwork_id','kid_id','magnet','placement','preview']);
  await fridge.sync('a');assert.equal(uploads,1);
  art.get('fav').updatedAt='new';await fridge.sync('a');assert.equal(uploads,2);
  offline=true;await fridge.read(show);assert.deepEqual(seen,['Alex']);assert(note);
  local.set('family-app.fridge.a',[]);assert.equal(await fridge.sync('a'),false);
  offline=false;online();await fridge.sync('a');
  assert(!cloud.has('a/fav'));assert(cloud.has('b/other'));
  await fridge.read(show);assert.deepEqual(seen,['Sam']);
  profiles.push({id:'d',name:'Kim'});
  assert.equal(fridge.limit('a'),8);
  assert.equal(fridge.limit('a',{mode:'custom',limits:{a:4}}),4);
  assert.equal(fridge.limit('d',{mode:'custom',limits:{a:4}}),8);
  assert.equal(fridge.limit('a',{mode:'unlimited'}),Infinity);
  const pin={id:'fav',x:.5,y:.4,size:1,angle:0,mag:3};
  local.set('family-app.fridge.a',[pin]);await fridge.sync('a');
  local.set('family-app.fridge.a',[{...pin,id:'private',replace:'fav'}]);
  assert(await fridge.sync('a'));
  assert(!cloud.has('a/fav') && cloud.has('a/private'));
  assert(!fridge.list('a')[0].replace);
  cloud.delete('a/private');await fridge.read(show);
  assert.equal(fridge.list('a').length,0);
  assert(art.has('fav')&&art.has('private'));
  family=null;await fridge.read(show);assert.deepEqual(seen,[]);
  console.log('Family Fridge passed sharing, privacy, edits, offline removal, retry and sign-out.');
})().catch(e=>{console.error(e);process.exitCode=1});
