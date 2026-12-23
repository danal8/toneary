import {matchesGenre,genreKey} from './genres.js?v=7';
import {isArtistEntry} from './artist-library.js?v=7';
import * as api from './api.js?v=7';
import {popularity} from './search.js?v=7';
export function athensDay(date=new Date()){const p=new Intl.DateTimeFormat('en',{timeZone:'Europe/Athens',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);return['year','month','day'].map(k=>p.find(v=>v.type===k).value).join('-')}
export function hash(text){let n=2166136261;for(const c of text)n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0}
export function profile(library){const entries=Object.values(library).filter(e=>e.favorite||(!isArtistEntry(e)&&e.rating>=4)),tags=new Map(),artists=new Map();for(const e of entries){const explicit=isArtistEntry(e);for(const t of e.album?.tags||[])tags.set(t,(tags.get(t)||0)+(explicit?6:e.favorite?3:1));const id=e.album?.artistId;if(id){const old=artists.get(id);artists.set(id,{id,name:e.album.artist,explicit:explicit||!!old?.explicit})}}return{entries,tags:[...tags].sort((a,b)=>b[1]-a[1]).map(([t])=>t),artists:[...artists.values()].sort((a,b)=>Number(b.explicit)-Number(a.explicit))}}
export function chooseDaily(pool,library,day=athensDay(),count=12,rotation=0,exclude=[]){const p=profile(library);const seed=day+'|'+rotation+'|'+p.entries.map(e=>e.album.id).sort().join('|');const artists=new Map(p.artists.map(a=>[a.id,a]));const seen=new Set(),artistCount=new Map(),previous=new Set(exclude);return pool.filter(a=>!library[a.id]&&!seen.has(a.id)&&seen.add(a.id)).map(a=>{const overlap=(a.tags||[]).filter(t=>p.tags.some(x=>genreKey(x)===genreKey(t)));const same=artists.get(a.artistId);return{...a,recommendation:same?'Επειδή σου αρέσει '+a.artist:overlap.length?'Με βάση το '+overlap[0]:'Η επιλογή της ημέρας',dailyScore:(same?.explicit?14:same?7:0)+overlap.reduce((sum,t)=>sum+(['rock','pop','metal','electronic','folk','jazz'].includes(genreKey(t))?1:4),0)+(hash(seed+a.id)%1000)/200-(previous.has(a.id)?1000:0)}}).sort((a,b)=>b.dailyScore-a.dailyScore).filter(a=>{const n=artistCount.get(a.artistId)||0;if(n>=2)return false;artistCount.set(a.artistId,n+1);return true}).slice(0,count)}
export async function dailyPool(library,featured,{rotation=0,exclude=[]}={}){
 const p=profile(library),day=athensDay(),n=hash(day+'|'+rotation),broad=new Set(['rock','pop','metal','electronic','folk','jazz']);
 const genres=p.tags.length?[...p.tags].sort((a,b)=>Number(broad.has(genreKey(a)))-Number(broad.has(genreKey(b)))).slice(0,6):['alternative rock','jazz','electronic','soul','metal','indie rock'];
 const genre=genres[n%genres.length],pool=[...featured],jobs=[api.dailyGenre(genre).then(r=>pool.push(...r.items)),api.request('./data/popular-albums.json').then(index=>pool.push(...(index.items||[]).filter(a=>matchesGenre(a,genre)).slice(0,180)))];
 if(p.artists.length){const explicit=p.artists.filter(a=>a.explicit),seeds=explicit.length?explicit:p.artists;const a=seeds[n%seeds.length];jobs.push(Promise.race([api.artistAlbums(a.id).then(r=>pool.push(...r.items.map(x=>({...x,artist:x.artist||a.name,artistId:x.artistId||a.id})))),new Promise(resolve=>setTimeout(resolve,4000))]))}
 await Promise.allSettled(jobs);const popular=await popularity(pool,'album');const known=popular.filter(a=>featured.some(f=>f.id===a.id)||p.artists.some(x=>x.explicit&&x.id===a.artistId)||(a.listeners||0)>=250);return chooseDaily(known.length?known:featured,library,day,24,rotation,exclude)
}

// Identity across editions and providers. Never use a title alone.
export const clean=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/ς/g,'σ').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export function key(a){
 const title=String(a.title||'').replace(/\s*(?:\(|\[| - | – | — )[^()[\]]*(?:deluxe|remaster|expanded|anniversary|special edition|bonus track)[^()[\]]*[\])]?\s*$/i,'')
 return clean(a.artist)+'|'+(clean(title)||a.id)
}
export function matches(a,b){
 return a.id===b.id||key(a)===key(b)||(a.artistId&&a.artistId===b.artistId&&key(a).split('|')[1]===key(b).split('|')[1])
}
export function varied(rows,limit=2){
 const first=[],rest=[],counts=new Map(),seen=new Set(),ids=new Set()
 for(const a of rows){
  const k=key(a),artist=clean(a.artist),n=counts.get(artist)||0
  if(!artist||!a.title||seen.has(k)||ids.has(a.id)||n>=limit)continue
  seen.add(k);ids.add(a.id);counts.set(artist,n+1)
  ;(n?rest:first).push(a)
 }
 return first.concat(rest)
}
export function age(day,date){return (Date.parse(day)-Date.parse(date))/86400000}
export function available(a,state,collection,personal=true){
 const k=key(a)
 return !state.skip[k]&&(!personal||(!collection.some(b=>matches(a,b))&&!state.heard[k]))
}
export function affinity(a,tags,artists){
 const genres=new Set((a.tags||[]).map(clean))
 return (artists.has(a.artistId)?5:0)+tags.reduce((s,t,i)=>s+(genres.has(clean(t))?Math.max(1,4-i/3):0),0)
}
export function gem(a){
 return a.type==='Album'&&!a.secondary?.length&&Number(a.rating?.value)>=4&&Number(a.rating?.['votes-count'])>=5&&a.listeners>0&&a.listeners<8000
}
export function history(day,state){
 for(const [k,d] of Object.entries(state.days))if(age(day,d)>=90)delete state.days[k]
 for(const [k,d] of Object.entries(state.seen))if(age(day,d)>=30)delete state.seen[k]
 return state
}

export function studio(a){
 return a.type==='Album'&&!(a.secondary||[]).length&&!/\b(live (at|in|from|on)|remaster\w*|deluxe|anthology|remix\w*|soundtrack|anniversary|expanded edition|greatest hits|reissue|compilation|best of|box set|unplugged)\b|[(\[]live[)\]]|^live$| - live$|ζωνταν[αή]/iu.test(a.title)
}
export function freshAlbum(a,day,limit=180){
 if(!/^\d{4}-\d\d-\d\d$/.test(a.date)||!studio(a))return false
 const d=age(day,a.date)
 return d>=0&&d<limit&&new Date(a.date).toISOString().slice(0,10)===a.date
}
export function mixYears(sorted,day){
 const bins=[[],[],[]],out=[],artists=new Set()
 const cutoff=String(Number(day.slice(0,4))-5)+day.slice(4)
 for(const a of sorted){
  if(!a.date||a.date>day||!studio(a))continue
  bins[freshAlbum(a,day)?0:a.date>=cutoff?1:2].push(a)
 }
 // 5 recent, 4 from the rest of the last five years, 3 older.
 const plan=[0,1,2,0,1,0,2,1,0,2,1,0]
 for(let i=0;i<36;i++){
  const order=[...new Set([plan[i%12],0,1,2])]
  let item
  for(const j of order){
   const b=bins[j],n=b.findIndex(x=>!artists.has(clean(x.artist)))
   if(n>=0){item=b.splice(n,1)[0];break}
  }
  if(!item)break
  out.push(item);artists.add(clean(item.artist))
 }
 return out
}
export function closeGenres(tags){
 const unique=[...new Set(tags.map(clean).filter(Boolean))]
 const specific=unique.filter(t=>!['rock','pop','electronic','metal','alternative','indie','english','british','american','uk','usa','seen live'].includes(t))
 return (specific.length?specific:unique).slice(0,5)
}
