import {writeFile,readFile} from 'node:fs/promises'
import {setTimeout as wait} from 'node:timers/promises'
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Athens'}).format(new Date())
const date=n=>new Date(Date.parse(day)-n*86400000).toISOString().slice(0,10)
const lb='https://api.listenbrainz.org/1/'
const start=Date.now()

let recovered=0
async function get(url,options={}){
 if(Date.now()-start>175000)return null
 try{
  const res=await fetch(url,{...options,headers:{'User-Agent':'Toneary/2.0 (https://github.com/danal8/toneary)',...(options.headers||{})},signal:AbortSignal.timeout(10500)})
  if(!res.ok)throw Error('HTTP '+res.status)
  return await res.json()
 }catch(e){console.warn(new URL(url).pathname,e.message);return null}
}
const old=await get('https://danal8.github.io/toneary/data/rotation.json?day='+day)||await get('https://danal8.github.io/toneary/data/rotation.json')
const base=JSON.parse(await readFile('data/popular-albums.json','utf8'))
const byId=new Map(),weekly=new Map(),ids=new Map()
const valid=id=>/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)
const add=a=>{
 if(!valid(a.id)||!valid(a.artistId)||!a.title||!a.artist||a.type!=='Album'||!a.date||a.date>day)return
 const prev=byId.get(a.id)
 byId.set(a.id,{...prev,...a,cover:'https://coverartarchive.org/release-group/'+a.id+'/front-500',tags:a.tags?.length?a.tags:prev?.tags||[],listeners:a.listeners??prev?.listeners??null})
}
for(const a of old?.items||[])if(a.date>=date(365*5)||a.lastChart>=date(60))add(a)
async function releases(){
 const spans=[[0,364,'ell'],[0,6],[7,14],[15,29],[30,59],[60,89],[90,134],[135,179],[0,29,'rock'],[0,89,'metal'],[0,179,'alternative rock'],[0,179,'indie rock'],[0,179,'greek'],[180,730],[731,1825]]
 for(const [lo,hi,tag,second] of spans){
  if(Date.now()-start>145000)break
  const q='primarytype:album AND status:official AND firstreleasedate:['+date(hi)+' TO '+date(lo)+'] AND NOT secondarytype:*'+(tag?' AND tag:"'+tag+'"':'')
  const greek=tag==='ell'
  const result=await get('https://musicbrainz.org/ws/2/'+(greek?'release':'release-group')+'/?'+new URLSearchParams({query:greek?'(lang:ell OR lang:gre) AND primarytype:album AND status:official AND date:['+date(hi)+' TO '+day+']':q,fmt:'json',limit:100}))
  if(!result&&!second)spans.push([lo,hi,tag,true])
  if(second&&result)recovered++
  for(const rec of result?.releases||[]){
   const group=rec['release-group'],c=rec['artist-credit']?.[0]
   if(!group||group['secondary-types']?.length||!rec.date||rec['cover-art-archive']?.front===false)continue
   const first=group['first-release-date']||rec.date
   add({id:group.id,title:group.title||rec.title,artist:c?.name||c?.artist?.name,artistId:c?.artist?.id,date:first,year:first.slice(0,4),type:group['primary-type']||'Album',secondary:[],tags:['greek'],greek:true,editionOnly:!group['first-release-date']})
  }
  for(const x of result?.['release-groups']||[]){
   if(x['secondary-types']?.length)continue
   const c=x['artist-credit']?.[0]
   add({id:x.id,title:x.title,artist:c?.name||c?.artist?.name,artistId:c?.artist?.id,date:x['first-release-date'],year:x['first-release-date']?.slice(0,4),type:x['primary-type'],secondary:[],tags:(x.tags||[]).map(t=>t.name).slice(0,10),studio:true})
  }
  await wait(result?1500:3500)
 }
}
async function charts(){
 for(const range of ['week','month','year','all_time']){
  const data=await get(lb+'stats/sitewide/release-groups?range='+range+'&count=1000')
  for(const x of data?.payload?.release_groups||[]){
   if(!valid(x.release_group_mbid))continue
   ids.set(x.release_group_mbid,x)
   if(range==='week')weekly.set(x.release_group_mbid,x.listen_count)
  }
 }
 const list=[...ids.keys()]
 for(let i=0;i<list.length;i+=50){
  const chunk=list.slice(i,i+50)
  const meta=await get(lb+'metadata/release_group/?'+new URLSearchParams({release_group_mbids:chunk.join(','),inc:'artist tag release'}))
  for(const id of chunk){
   const m=meta?.[id],r=m?.release_group||m?.release,x=ids.get(id)
   if(!r)continue
   add({id,title:r.name||x.release_group_name,artist:m.artist?.name||x.artist_name,artistId:m.artist?.artists?.[0]?.artist_mbid||x.artist_mbids?.[0],date:r.date,year:r.date?.slice(0,4),type:r.type,secondary:r.secondary_types||[],lastChart:day,tags:(m.tag?.release_group||[]).filter(t=>t.count>0).sort((a,b)=>b.count-a.count).map(t=>t.tag).slice(0,12)})
  }
  if(Date.now()-start>175000)break
  await wait(350)
 }
}
await Promise.all([releases(),charts()])
const items=[...byId.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,12000)
const fresh=items.filter(a=>a.date>=date(179)&&a.date.length===10)
const series=old?.series||{}
for(const d of Object.keys(series))if(d<date(8))delete series[d]
const prior=Object.keys(series).filter(d=>d<day).sort().at(-1)
const counts={}
for(let i=0;i<fresh.length;i+=100){
 const data=await get(lb+'popularity/release-group',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({release_group_mbids:fresh.slice(i,i+100).map(a=>a.id)})})
 if(Array.isArray(data))for(const x of data)if(Number.isFinite(x.total_user_count))counts[x.release_group_mbid]=x.total_user_count
}
if(Object.keys(counts).length)series[day]=counts
for(const a of items){
 a.weekly=weekly.get(a.id)||0
 a.listeners=counts[a.id]??a.listeners
 a.gain=prior&&counts[a.id]!=null?Math.max(0,counts[a.id]-series[prior][a.id])||0:0
}
const total=new Set([...base.items,...items].map(a=>a.id)).size
console.log('TONEARY_CATALOG',JSON.stringify({day,total,greek:items.filter(a=>a.greek).length,recovered,previous:old?.items?.length,added:total-base.items.length,charts:ids.size,days30:fresh.filter(a=>a.date>=date(29)).length,days90:fresh.filter(a=>a.date>=date(89)).length,days180:fresh.length,listeners:Object.keys(counts).length,sample:fresh.filter(a=>a.tags?.length).slice(0,3).map(a=>[a.title,a.date])}))
if(!items.length&&!old?.items?.length)throw Error('Both providers unavailable, retain the previous deployment')
if(!items.length&&old?.items?.length)await writeFile('data/rotation.json',JSON.stringify(old))
else await writeFile('data/rotation.json',JSON.stringify({day,prior,series,items}))
