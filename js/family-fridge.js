// Family Fridge stores a flattened preview plus placement, never the editable document.
const FamilyFridge = (() => {
  const table = 'family_fridge';
  const key = id => 'family-app.fridge-shared.' + id;
  const pending = new Map();
  const list = id => {
    const pins = getData('family-app.fridge.' + id, []);
    if (!Array.isArray(pins)) throw Error('Invalid fridge data');
    return pins;
  };
  const member = (family, id) => family && family === ParentAuth.getFamilyId() &&
    loadProfiles().some(k => k.id === id);
  function preview(url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onerror = () => reject(Error('Image unavailable'));
      image.onload = () => {
        try {
          const cv = document.createElement('canvas');
          const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
          cv.width = Math.max(1, Math.round(image.naturalWidth * scale));
          cv.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const ctx = cv.getContext('2d');
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.drawImage(image, 0, 0, cv.width, cv.height);
          resolve(cv.toDataURL('image/jpeg', .88));
        } catch (e) { reject(e); }
      };
      image.src = url;
    });
  }

  const settingsKey = () => 'family-app.fridge-settings.' + ParentAuth.getFamilyId();
  const settings = () => getData(settingsKey(), {mode:'auto',limits:{}});
  function limit(id, prefs=settings()) {
    if (prefs.mode === 'unlimited') return Infinity;
    const custom = prefs.limits?.[id];
    if (prefs.mode === 'custom' && Number.isInteger(custom) && custom>0) return custom;
    return Math.max(1,Math.floor(24/Math.max(1,loadProfiles().length)));
  }
  async function preferences(save) {
    const family=ParentAuth.getFamilyId();
    if (!family) throw Error('No family');
    const table=supabaseClient.from('families');
    const q=save ? table.update({fridge_settings:save}).eq('id',family).select('fridge_settings')
                 : table.select('fridge_settings').eq('id',family);
    const {data,error}=await q.single();
    if(error || family!==ParentAuth.getFamilyId() || !data?.fridge_settings) throw Error('Settings unavailable');
    setData(settingsKey(),data.fridge_settings);
    return data.fridge_settings;
  }
  const geometry = ({x,y,size,angle,page=0}) => ({x,y,size,angle,page});
  function writePins(id,pins) {
    if(!setData('family-app.fridge.'+id,pins))throw Error('Device storage full');
  }
  async function change(kid,art,pin) {
    const family=ParentAuth.getFamilyId();
    if(!member(family,kid))throw Error('Family changed');
    if(pending.has(kid)) await pending.get(kid).task;
    if(!member(family,kid))throw Error('Family changed');
    const old=list(kid), here=old.some(p=>p.id===art);
    const q=supabaseClient.from(table);
    const mutation=pin?q.update({placement:geometry(pin),magnet:pin.mag}):q.delete();
    const {error}=await mutation.eq('kid_id',kid).eq('artwork_id',art);
    if(error && (!here || new Map(getData(key(kid),[])).has(art)))throw error;
    if(!member(family,kid))throw Error('Family changed');
    if(here)writePins(kid,pin?old.map(p=>p.id===art?{...p,...geometry(pin),mag:pin.mag}:p):old.filter(p=>p.id!==art));
    if(!pin){
      const last=new Map(getData(key(kid),[]));
      last.delete(art);setData(key(kid),[...last]);
    }
  }

  async function publish(family,id) {
    if (!member(family,id)) return;
    const last = new Map(getData(key(id), []));
    const pins = list(id);
    const remember=()=>{if(!setData(key(id),[...last]))throw Error('Device storage full')};
    // A swap changes the existing row atomically. Never delete its old picture first.
    for(const art of last.keys()){
      if(pins.some(p=>p.id===art || p.replace===art))continue;
      if(!member(family,id))return;
      const {error}=await supabaseClient.from(table).delete().eq('kid_id',id).eq('artwork_id',art);
      if(error)throw error;
      last.delete(art);remember();
    }
    for(const pin of pins){
      const piece=await getArtwork(pin.id);
      if(!piece || piece.profileId!==id)continue;
      const version=[piece.updatedAt||piece.createdAt,piece.dataUrl.length].join('/');
      const layout=JSON.stringify([geometry(pin),pin.mag]);
      const prior=last.get(pin.id);
      if(prior?.version===version && prior.layout===layout)continue;
      const patch={};
      if(prior?.version!==version)patch.preview=await preview(piece.dataUrl);
      if(!prior || prior.layout!==layout)Object.assign(patch,{magnet:pin.mag,placement:geometry(pin)});
      if(!member(family,id))return;
      const old=prior?pin.id:pin.replace;
      if(old){
        if(!prior)patch.artwork_id=pin.id;
        const {data,error}=await supabaseClient.from(table).update(patch)
          .eq('kid_id',id).eq('artwork_id',old).select('artwork_id');
        if(error)throw error;
        if(!data.length){
          // A parent took the photo down. Never silently recreate it on an edit.
          if(prior){
            writePins(id,list(id).filter(p=>p.id!==pin.id));
            last.delete(pin.id);remember();continue;
          }
          throw Error('The old picture changed');
        }
        last.delete(old);
      }else{
        const {error}=await supabaseClient.from(table).upsert({...patch,kid_id:id,artwork_id:pin.id},
          {onConflict:'kid_id,artwork_id'});
        if(error)throw error;
      }
      last.set(pin.id,{version,layout});remember();
      if(pin.replace)writePins(id,list(id).map(p=>{
        if(p.id!==pin.id)return p;
        const clean={...p};delete clean.replace;return clean;
      }));
    }
  }
  function sync(id) {
    const family = ParentAuth.getFamilyId();
    if (!member(family,id)) return Promise.resolve(true);
    const prior = pending.get(id);
    if (prior) { prior.again = true; return prior.task; }
    const job = {};
    job.task = (async () => {
      let ok;
      do {
        job.again = false;
        try { await publish(family,id); ok = true; }
        catch { ok = false; }
      } while (job.again);
      pending.delete(id);
      return ok;
    })();
    pending.set(id, job);
    return job.task;
  }

  async function read(show) {
    const family=ParentAuth.getFamilyId(),kids=[...loadProfiles()];
    const names=new Map(kids.map(k=>[k.id,k.name]));
    const valid=()=>family===ParentAuth.getFamilyId() && kids.every(k=>member(family,k.id));
    if(!family)return show([], 'Sign in to a family account to share favorites.');
    await galleryReady;
    const local=new Map(), snapshots=new Map();
    for(const kid of kids){
      const pins=list(kid.id);
      snapshots.set(kid.id,JSON.stringify(pins));
      for(const pin of pins){
        const piece=await getArtwork(pin.id);
        if(piece?.profileId===kid.id)local.set(kid.id+'/'+pin.id,{
          kid:kid.id,name:kid.name,src:piece.dataUrl,mag:pin.mag,id:pin.id,placement:geometry(pin)
        });
      }
    }
    if(!valid())return;
    show([...local.values()],'Checking other devices...');
    try{
      const status=await Promise.all([preferences().then(()=>true,()=>false),...kids.map(k=>sync(k.id))]);
      const cloud=new Map();
      for(let start=0;kids.length;start+=24){
        if(!valid())return;
        const {data,error}=await supabaseClient.from(table)
          .select('kid_id,artwork_id,preview,magnet,placement').in('kid_id',[...names.keys()])
          .order('pinned_at',{ascending:false}).order('kid_id').order('artwork_id').range(start,start+23);
        if(error)throw error;
        for(const row of data){
          if(!names.has(row.kid_id)||!row.preview.startsWith('data:image/jpeg;base64,'))continue;
          const address=row.kid_id+'/'+row.artwork_id;
          cloud.set(address,{kid:row.kid_id,name:names.get(row.kid_id),id:row.artwork_id,
            src:local.get(address)?.src||row.preview,mag:row.magnet,placement:row.placement});
        }
        if(data.length<24)break;
      }
      if(!valid())return;
      for(const [index,kid] of kids.entries()){
        const id=kid.id,pins=list(id),last=new Map(getData(key(id),[]));
        if(!status[index+1]){
          for(const art of last.keys())if(!pins.some(p=>p.id===art))cloud.delete(id+'/'+art);
          for(const [addr,item] of local)if(item.kid===id)cloud.set(addr,item);
          continue;
        }
        if(JSON.stringify(pins)!==snapshots.get(id))continue;
        const kept=[];
        for(const pin of pins){
          const item=cloud.get(id+'/'+pin.id);
          if(!item && last.has(pin.id)){last.delete(pin.id);continue;}
          if(item?.placement){
            Object.assign(pin,geometry(item.placement),{mag:item.mag});
            const entry=last.get(pin.id);
            if(entry?.version)entry.layout=JSON.stringify([geometry(pin),pin.mag]);
          }
          kept.push(pin);
        }
        writePins(id,kept);setData(key(id),[...last]);
      }
      show([...cloud.values()],status.every(Boolean)?'':'Some changes are waiting to sync.');
    }catch{
      if(valid())show([...local.values()],'Showing this device only. Family sync unavailable.');
    }
  }
  function retry() {
    for (const kid of loadProfiles()) if (list(kid.id).length || getData(key(kid.id),[]).length) sync(kid.id);
  }
  window.addEventListener('online', retry);
  Promise.all([kidsReady, galleryReady]).then(retry);
  return {sync,read,change,preferences,settings,limit,list};
})();
