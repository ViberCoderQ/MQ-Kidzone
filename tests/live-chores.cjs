// Offline integration test. No live family account or network access.
const fs=require('node:fs'), assert=require('node:assert/strict'),vm=require('node:vm')
const {JSDOM}=require(require.resolve('jsdom',{paths:[__dirname, __dirname+'/../../Quest Review/qa']}))
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8')
const dom=new JSDOM(read('index.html'),{runScripts:'outside-only',url:'https://example.test/'})
const w=dom.window,d=w.document,ctx=dom.getInternalVMContext()
const tables={chore_log:[],coin_ledger:[],store_requests:[]}
let fail=false, holdPoll, homeVisits=0
const kid={id:'kid1',name:'Alex',avatarColor:'#0099aa'}
const chores=Array.from({length:10},(_,i)=>({id:'job'+i,kids:[kid.id],days:[],name:'Job '+i,picture:{type:'emoji',value:'X'},coins:3}))
chores.push({...chores[0],id:'other',kids:['kid2']},{...chores[0],id:'otherday',kidDays:{kid1:[(new Date().getDay()+1)%7]}})
Object.assign(w,{
 ParentAuth:{onChange(){},getFamilyId:()=> 'fake-family'},
 getActiveProfile:()=>kid,loadProfiles:()=>[kid],getSettings:()=>({chores}),
 getData:(key,def)=>def,setData(){},getCoinRules:()=>({sections:{chores:{}}}),
 Voice:{button:()=>d.createElement('button'),speak(){}},
 AppBridge:{enterHome(){homeVisits++},escapeHtml:s=>s,coinWords:n=>n+' coins',showScreen:id=>d.getElementById(id).classList.add('active'),showToast(){},renderParentKidList(){}},
 ResizeObserver:class{observe(){}},setInterval(){},
 supabaseClient:{from(name){
   const rows=tables[name];assert(rows)
   return {
    select:()=>({eq:()=>({order:async()=>{const data=structuredClone(rows);if(holdPoll)await holdPoll;return {data}}})}),
    async insert(row){if(fail)return {error:new Error('simulated offline')};rows.push(row);return {}},
    update:fields=>({eq:async(k,id)=>{Object.assign(rows.find(r=>r[k]===id),fields);return {}}}),
    delete:()=>({eq:async(k,id)=>{rows.splice(rows.findIndex(r=>r[k]===id),1);return {}}})
   }
 }}
})
w.SVGElement.prototype.getTotalLength=()=>700
const run=code=>vm.runInContext(code,ctx)
const settings=read('js/settings.js')
run(settings.slice(settings.indexOf('function choreDaysForKid'),settings.indexOf('\n}',settings.indexOf('function pictureHtml'))+2))
for(const name of ['coins','rewards-data','chore-board','kid-rewards'])run(read('js/'+name+'.js'))
const tick=()=>new Promise(resolve=>setImmediate(resolve))
const root=d.querySelector('#live-board')
const query=s=>d.querySelector(s)
const open=async()=>{run('KidRewards.openChores()');await tick()}
async function test(){
 const styles=d.createElement('style')
 styles.textContent=read('chore-board.css')+'\n'+read('store-intro.css')
 d.head.append(styles)
 const home=root.querySelector('.board-home'),shop=query('#store-intro-home-btn')
 assert.equal(home.parentElement,root)
 const a=w.getComputedStyle(home),b=w.getComputedStyle(shop)
 for(const prop of ['width','aspectRatio','top','left','backgroundImage'])assert.equal(a[prop],b[prop],prop)
 assert.match(read('store-intro.css'),/assets\/store-intro\/home-btn\.png/)
 home.click();assert.equal(homeVisits,1)
 // The board fills the safe rectangle. Its scenery extends by the inset
 // divided by the scene scale, without scaling the interactive area again.
 for(const [vw,vh,top,side,bottom] of [[390,844,47,0,34],[393,852,59,0,34],[844,390,0,47,21],[932,430,0,59,21]]){
  const width=vw-2*side,height=vh-top-bottom
  Object.defineProperties(root,{clientWidth:{configurable:true,value:width},clientHeight:{configurable:true,value:height}})
  await open()
  const scene=query('#board-scene').style,scale=Number(scene.getPropertyValue('--board-scale'))
  assert(Math.abs((parseFloat(scene.width)+2*side/scale)*scale-vw)<.01)
  assert(Math.abs((parseFloat(scene.height)+(top+bottom)/scale)*scale-vh)<.01)
  assert.equal(root.querySelectorAll('.chore-card').length,10)
 }
 for(const [width,height] of [[1024,768],[768,1024],[390,844],[844,390],[1440,900],[1920,1080]]){
  Object.defineProperties(root,{clientWidth:{configurable:true,value:width},clientHeight:{configurable:true,value:height}})
  await open()
  assert.equal(root.querySelectorAll('.chore-card').length,10)
  assert.equal(query('.board-next').hidden,false)
  assert.equal(query('.board-count').textContent,'0 of 10')
 }
 const submit=()=>query('#chore-list .done-btn').click()
 fail=true
 const log=w.console.error;w.console.error=()=>{}
 submit();await tick();w.console.error=log
 assert.equal(run('waitingChores("kid1").length'),0)
 // A poll reads an empty snapshot before the insert, then finishes after it.
 let release
 holdPoll=new Promise(resolve=>{release=resolve})
 const poll=run('refreshRewardsData()')
 fail=false;submit();submit()
 await tick()
 release();holdPoll=null;await poll
 assert.equal(run('waitingChores("kid1").length'),1)
 assert.equal(tables.chore_log.length,1)
 assert.equal(tables.chore_log[0].status,'waiting')
 assert.equal(tables.coin_ledger.length,0)
 run('KidRewards.renderParentQueues()')
 query('#parent-approvals .no').click();await tick()
 assert.equal(tables.chore_log.length,0)
 await open();submit();await tick()
 run('KidRewards.renderParentQueues()')
 query('#parent-approvals .yes').click();await tick()
 assert.equal(tables.chore_log[0].status,'approved')
 assert.equal(tables.coin_ledger.length,1)
 assert.equal(tables.coin_ledger[0].amount,3)
 await open()
 assert.equal(query('.board-count').textContent,'1 of 10')
 assert.equal(query('.board-coins').textContent,'3')
 assert.equal(query('#chore-list .approved .chore-state').textContent,'Done')
 const amount=await run('instantCompleteChore("kid1",getSettings().chores[1])')
 assert.equal(amount,3)
 await open()
 assert.equal(query('.board-count').textContent,'2 of 10')
 assert.equal(query('.board-coins').textContent,'6')
 await run('unapproveChore("kid1",choreEntryToday("kid1","job1").id)')
 await open()
 assert.equal(query('.board-count').textContent,'1 of 10')
 assert.equal(query('.board-coins').textContent,'3')
 chores.length=0
 await open()
 assert.equal(query('.board-count').textContent,'0 of 0')
 assert(!query('#chore-empty').classList.contains('hidden'))
 // Match the six prototype rectangles by content, not by order or stored ID.
 const fixtures=[
  ['Brush teeth',0x1faa5,2],['Make your bed',0x1f6cf,3],
  ['Pick up toys',0x1f9f8,3],['Clear your plate',0x1f37d,2],
  ['Put away clothes',0x1f455,3],['Water plants',0x1fab4,2]
 ]
 Object.defineProperties(root,{clientWidth:{configurable:true,value:1024},clientHeight:{configurable:true,value:768}})
 fixtures.forEach(([name,cp,coins],i)=>chores.push({id:'fixture'+i,name,coins,picture:{type:'emoji',value:String.fromCodePoint(cp)}}))
 await open()
 await run('markChoreDone("kid1",getSettings().chores[1])')
 for(const i of [2,4])await run('instantCompleteChore("kid1",getSettings().chores['+i+'])')
 await open()
 const cells=()=>Array.from(root.querySelectorAll('.board-cell'))
 assert.equal(cells().length,6)
 assert.equal(root.querySelectorAll('.custom-picture,.custom-name,.custom-price,.replace-status').length,0)
 cells().forEach((cell,i)=>{
  assert.equal(cell.style.backgroundPosition,[-40,-360][i%2]+'px '+[-176,-282,-388][Math.floor(i/2)]+'px')
  assert.equal(cell.style.left,(i%2)*320+'px')
  assert.equal(cell.style.top,Math.floor(i/2)*106+'px')
  assert.equal(cell.style.transform,'scale(1)')
 })
 assert.equal(query('.board-count').textContent,'2 of 6')
 chores.reverse();chores.pop()
 chores[0].picture={type:'image',src:'example.png'}
 chores[0].coins=10
 await open()
 assert.equal(cells()[4].style.left,'160px')
 assert.equal(cells()[0].style.backgroundPosition,'-360px -282px')
 assert.equal(query('.custom-name .chore-card-name').textContent,'Water plants')
 assert.equal(query('.custom-picture img').getAttribute('src'),'example.png')
 assert.equal(query('.custom-price .chore-card-coins').textContent,'10')
 query('.custom-picture .done-btn').click();await tick()
 assert(query('.custom-picture.replace-status .chore-state.waiting'))
 console.log('Prototype card rectangles, real statuses, customized price and image, reordered and centered cards passed')
 for(const el of root.querySelectorAll('use'))assert(query(el.getAttribute('href')))
 console.log('Chores: assignments, shared Home button, six viewport sizes, four iPhone safe areas, retry, double tap, parent rejection, approval, payment and refresh passed')
}
test().finally(()=>w.close())
