import {freshAlbum,mixYears,closeGenres,studio,key,clean,matches,varied,available,affinity,gem,history as historyFeed} from './discovery.js?v=9';
import {albumReviews,savedReviews,reviewsHTML,extraAudienceHTML} from './reviews.js?v=7';
import {albumAudience,trustedRating} from './audience.js?v=7';
import {isArtistEntry,artistRecord,artistFavourites,albumEntries} from './artist-library.js?v=7';
import * as api from './api.js?v=7';
import {writePersonal,writePublic} from './storage.js?v=7';
import * as account from './account.js?v=7';
import {mountAccount} from './account-ui.js?v=7';
import {SearchUI} from './ui-search.js?v=7';
import {groupCredits} from './credits.js?v=7';
import {greekLive,artistSnapshots,popularity} from './search.js?v=7';
import {athensDay,hash,profile} from './discovery.js?v=9';
const $=(s,root=document)=>root.querySelector(s);
const main=$('#main');
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg>',spotify:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M6 9c4-1.5 8-1 12 1M7 12c3-1 7-.5 10 1M8 15c3-.5 5 0 7 1" fill="none" stroke="#171919" stroke-width="1.6" stroke-linecap="round"/></svg>'};
let library=readLibrary(),featured=[],epoch=0,activeGenre='all',searchMode='all',offset=0,searchTotal=0,currentSearch='',currentItems=[],currentAlbum=null,currentRelease=null,albumTracks=[],currentArtist=null,artistList=[],artistFilter='album',activeTab='tracks',discogs=null,lyricsSequence=0;
const itemMap=new Map();
const artistMap=new Map();let libraryFilter='all';
const noteDrafts=new Map();
function readLibrary(){try{const data=JSON.parse(account.personalStorage.getItem('toneary:library')||'{}');return data&&typeof data==='object'&&!Array.isArray(data)?data:{}}catch{return{}}}
function persist(){try{if(account.currentUser())account.sync.edit(library);else writePersonal(account.personalStorage,'toneary:library',JSON.stringify(library));updateCount();scheduleRecommendations();return true}catch{toast('Η αποθήκευση δεν ολοκληρώθηκε. Έλεγξε τον διαθέσιμο χώρο.');return false}}
function updateCount(){$('#library-count').textContent=Object.keys(library).length||''}
function toast(message){const t=$('#toast');t.textContent=message;t.classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('visible'),3500)}
function external(url,label,cls=''){const safe=api.safeURL(url);if(!safe)return'';const uri=api.spotifyAppURI(safe);if(uri){const compact=cls==='track-spotify';return`<span class="spotify-links ${compact?'compact':''}"><a class="${cls}" href="${escape(uri)}" aria-label="Άνοιγμα στην εφαρμογή Spotify" title="Άνοιγμα στην εφαρμογή Spotify">${compact?icons.spotify:icons.spotify+'Άνοιγμα στην εφαρμογή'}</a></span>`}return`<a class="${cls}" href="${escape(safe)}" target="_blank" rel="noopener noreferrer">${label}</a>`}
function duration(ms){if(!ms)return'—';const s=Math.round(ms/1000);return`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`}
function routeAlbum(id){return`#/album/${encodeURIComponent(id)}`}
function routeArtist(id){return`#/artist/${encodeURIComponent(id)}`}
function coverHTML(album,cls='',eager=false){const local=typeof album.cover==='string'&&/^\.\/assets\/covers\/[a-f\d-]+\.(jpg|png|webp)$/.test(album.cover);const url=local?album.cover:api.safeCover(album.cover);return url?`<img class="${cls}" src="${escape(url)}" alt="Εξώφυλλο: ${escape(album.title)}" loading="${eager?'eager':'lazy'}" decoding="async" data-cover data-album="${album.id}">`:`<div class="${cls} placeholder" role="img" aria-label="Χωρίς διαθέσιμο εξώφυλλο"></div>`}
function images(){document.querySelectorAll('img[data-cover]').forEach(img=>{if(img.dataset.bound)return;img.dataset.bound='1';let attempted=false;const fallback=async()=>{if(attempted||!img.isConnected)return;attempted=true;const album=itemMap.get(img.dataset.album)||featured.find(a=>a.id===img.dataset.album);try{if(album){let art=await api.catalogArtwork(album)||await api.artwork(album);if(art?.cover){const embedded=await api.embeddedCover(art.cover);if(embedded)art={...art,...embedded}}if(art?.cover){album.cover=art.cover;album.coverSource=art.coverSource;img.src=art.cover;img.addEventListener('error',blank,{once:true});return}}}catch{}blank()};const blank=()=>{if(!img.isConnected||img.dataset.blank)return;img.dataset.blank='1';img.hidden=true;const node=document.createElement('span');node.className='placeholder';node.setAttribute('role','img');node.setAttribute('aria-label','Χωρίς διαθέσιμο εξώφυλλο');img.parentNode.append(node)};img.addEventListener('error',fallback,{once:true});if(img.src.includes('coverartarchive.org'))setTimeout(()=>{if((!img.complete||!img.naturalWidth)&&img.getBoundingClientRect().top<innerHeight+400&&img.getBoundingClientRect().bottom>-400)fallback()},6000)})}
function card(album,feed=false){album={...album,rating:album.rating||api.savedRating(album.id)};itemMap.set(album.id,album);const saved=library[album.id]?.favorite;const score=trustedRating(album.rating)?`${Number(album.rating.value).toFixed(2)} / 5`:null;return`<article class="album-card"><a class="album-cover" href="${routeAlbum(album.id)}">${coverHTML(album)}</a><button class="icon-button save-card ${saved?'is-saved':''}" data-save="${escape(album.id)}" aria-label="${saved?'Αφαίρεση από':'Προσθήκη στα'} αγαπημένα: ${escape(album.title)}" aria-pressed="${!!saved}">${saved?'♥':'♡'}</button><h3><a href="${routeAlbum(album.id)}">${escape(album.title)}</a></h3><a class="artist-name" href="${routeArtist(album.artistId)}">${escape(album.artist)}</a><div class="card-bottom"><span>${escape(album.year||'')}${album.tags?.[0]?' · '+escape(album.tags[0]):''}</span>${score?`<span class="rating" title="MusicBrainz · ${album.rating['votes-count']} ψήφοι">★ ${score}<small class="rating-votes">Κοινό · ${album.rating['votes-count']} ${album.rating['votes-count']===1?'ψήφος':'ψήφοι'}${album.rating['votes-count']<10?' · λίγες ψήφοι':''}</small></span>`:''}</div><div class="record-actions">${laterButton(album)}<span class="my-score">${personalScore(album.id)}</span>${spotifyQuick(album)}</div>${feed?moreButton(album):""}</article>`}
function grid(items){return`<div class="album-grid">${items.map(a=>card(a)).join('')}</div>`}
function loading(text='Φέρνουμε τη μουσική…'){return`<div class="loading" role="status"><span class="spinner"></span>${escape(text)}</div>`}
function empty(title,text,action=''){return`<div class="empty"><h3>${escape(title)}</h3><p>${escape(text)}</p>${action}</div>`}
function errorView(error){return empty('Δεν φορτώθηκαν τα στοιχεία',navigator.onLine?error.message:'Είσαι εκτός σύνδεσης. Η δισκοθήκη και οι σελίδες που έχουν αποθηκευτεί παραμένουν διαθέσιμες.','<button class="button ghost" data-retry>Δοκιμή ξανά</button>')}

let renderedRoute='';
const searchViews=new Map();
let albumOrigins=new Map();
try{albumOrigins=new Map(JSON.parse(sessionStorage.getItem('toneary:album-origins')||'[]').filter(([to,from])=>typeof to==='string'&&to.startsWith('#/album/')&&typeof from==='string'&&from.startsWith('#/search/')).slice(-20))}catch{}
if('scrollRestoration'in history)history.scrollRestoration='manual';
function rememberSearchView(){if(!renderedRoute.startsWith('#/search/')||!$('#results')||$('#results .loading'))return;const progress=$('#rating-progress')?.textContent||'';if(progress&&!progress.includes('ελέγχθηκαν'))return;searchViews.delete(renderedRoute);searchViews.set(renderedRoute,{nodes:[...main.childNodes],scroll:window.scrollY,state:{items:searchUI.items.slice(),offset:searchUI.offset,total:searchUI.total,filters:{...searchUI.filters},query:searchUI.query,mode:searchUI.mode,snapshots:new Map(searchUI.snapshots)}});while(searchViews.size>4)searchViews.delete(searchViews.keys().next().value)}
function restoreSearchView(hash){const saved=searchViews.get(hash);if(!saved)return false;Object.assign(searchUI,saved.state);currentSearch=saved.state.query;searchMode=saved.state.mode;main.replaceChildren(...saved.nodes);updateFavoriteButtons();images();requestAnimationFrame(()=>{if(location.hash===hash)window.scrollTo({top:saved.scroll,behavior:'instant'})});return true}
document.addEventListener('click',event=>{const link=event.target.closest('a[href^="#/album/"]');if(!link||!renderedRoute.startsWith('#/search/'))return;rememberSearchView();albumOrigins.delete(link.getAttribute('href'));albumOrigins.set(link.getAttribute('href'),renderedRoute);while(albumOrigins.size>20)albumOrigins.delete(albumOrigins.keys().next().value);try{sessionStorage.setItem('toneary:album-origins',JSON.stringify([...albumOrigins]))}catch{}},true);

function back(){const origin=currentAlbum&&albumOrigins.get(location.hash);return currentAlbum?.artistId?`<div class="breadcrumbs">${origin?`<a class="back" href="${escape(origin)}" data-back-results>← Στα αποτελέσματα</a>`:''}<a class="back" href="${routeArtist(currentAlbum.artistId)}">← ${escape(currentAlbum.artist)}</a><a class="back muted" href="#/">Ανακάλυψη</a></div>`:'<a class="back" href="#/">← Ανακάλυψη</a>'}
function searchForm(value=''){return`<section class="search-zone" aria-label="Αναζήτηση μουσικής"><form class="search-form" id="search-form"><label class="search-field">${icons.search}<input id="search-input" name="q" type="search" autocomplete="off" aria-controls="live-results" aria-expanded="false" placeholder="Καλλιτέχνης, άλμπουμ ή τραγούδι…" aria-label="Αναζήτηση μουσικής" value="${escape(value)}" maxlength="180"></label><button class="button" type="submit">Αναζήτηση</button></form><div class="search-hints"><span>Δοκίμασε:</span>${['Διάφανα Κρίνα','Nirvana','Metallica','Χατζιδάκις'].map(x=>`<button data-search="${escape(x)}">${escape(x)}</button>`).join('<span> / </span>')}</div></section>`}
function genreChips(){return`<div class="chips" aria-label="Μουσικά είδη">${[['all','Για σένα'],['greek','Ελληνική σκηνή'],['rock','Rock'],['metal','Metal'],['alternative rock','Alternative'],['jazz','Jazz'],['electronic','Electronic'],['hip hop','Hip-hop'],['pop','Pop']].map(([v,l])=>`<button class="chip ${activeGenre===v?'active':''}" data-genre="${v}" aria-pressed="${activeGenre===v}">${l}</button>`).join('')}</div>`}
const dayNotes={
  "1b022e01-4da6-387b-8658-8678046e4cef": "Ξεκίνα με το In Bloom και άκου πώς οι ήσυχες στροφές δίνουν τη θέση τους στις παραμορφωμένες κιθάρες.",
  "3d00fb45-f8ab-3436-a8e1-b4bfc4d66913": "Από την ακουστική εισαγωγή του Battery μέχρι το Damage, Inc., οι Metallica αλλάζουν διαρκώς ρυθμό.",
  "b1392450-e666-3926-a536-22c65f834433": "Στο Paranoid Android, τρία διαφορετικά μουσικά τοπία χωρούν σε ένα τραγούδι.",
  "f50fbcb4-bfcd-3784-b4c9-44f4793e66b2": "Κοφτά riff και απότομες εναλλαγές φωνητικών. Δοκίμασε το Chop Suey! και μετά το Aerials.",
  "c7448c63-1b33-3b0d-be31-e95c18b5ae06": "Οι Τρύπες μπλέκουν τον νευρικό ρυθμό με την ποίηση του Αγγελάκα. Άκου πρώτα το μπάσο.",
  "494bf606-d2f7-36d0-8340-eadad8601d2b": "Άφησε τα πλήκτρα του Plainsong να σε βάλουν στον κόσμο των Cure.",
  "c32e4a4d-64cc-4bf9-91ec-73511ebf44c0": "Μια ορχηστρική βόλτα με τον Μάνο Χατζιδάκι. Πρόσεξε πώς περνά η μελωδία από όργανο σε όργανο.",
  "765ab0f2-15ab-3c66-bd6c-04c528a73b9d": "Οι Διάφανα Κρίνα χτίζουν αργά την ένταση γύρω από τη φωνή του Θάνου Ανεστόπουλου.",
  "41d31668-8ec9-4d99-8659-ec1ff4bff8d6": "Το Mezzanine στη σκηνή, με το μπάσο και τις φωνές να γεμίζουν τον χώρο.",
  "1a272023-10d3-38ee-bab3-317b55fcc21d": "Το Shine On You Crazy Diamond ανοίγει και κλείνει έναν δίσκο για την απουσία."
}
const validId=id=>/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)
function spotifyQuick(a,full=false){
 const direct=api.safeURL(a.spotify,['open.spotify.com'])||api.spotifyLink(a.relations||[],'album')
 const label=(direct?'Άνοιγμα':'Αναζήτηση')+' στο Spotify'
 return `<a class="quick-play" target="_blank" rel="noopener noreferrer" href="${escape(direct||api.spotifySearch(a.artist+' '+a.title))}" title="${label}" aria-label="${label} · ${escape(a.title)}">${icons.spotify}${full?label:''}</a>`
}
function laterButton(a){
 const on=!!library[a.id]?.listenLater
 return `<button class="queue-action" data-later="${escape(a.id)}" aria-pressed="${on}" aria-label="Να ακούσω · ${escape(a.title)}" title="Να ακούσω"><svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="${on?'currentColor':'none'}"><path d="M5 4Q5 3 6 3H18Q19 3 19 4V21L12 16L5 21Z"/></svg></button>`
}
function spotlight(a){
 if(!a)return ''
 const r=a.rating||api.savedRating(a.id)
 return `<section class="spotlight"><a class="album-cover" href="${routeAlbum(a.id)}">${coverHTML(a,'',true)}</a><div><span class="eyebrow">Δίσκος της ημέρας</span><h1><a href="${routeAlbum(a.id)}">${escape(a.title)}</a></h1><a href="${routeArtist(a.artistId)}">${escape(a.artist)}</a> · ${escape(a.year)} <span id="day-score">${trustedRating(r)?'★ '+Number(r.value).toFixed(2)+' / 5':''}</span><p>${escape(dayNotes[a.id]||a.tags.slice(0,3).join(' · '))}</p>${spotifyQuick(a,true)}${moreButton(a)}</div></section>`
}
function anniversaries(items,today){
 return items.filter(a=>a.date?.length===10&&a.date<today&&a.date.slice(4)===today.slice(4))
}
async function recentAlbums(artists,today){
 const start=new Date(today);start.setUTCDate(start.getUTCDate()-90)
 const from=start.toISOString().slice(0,10),out=[]
 for(let i=0;i<artists.length;i+=20){
  const ids=artists.slice(i,i+20).map(a=>'arid:'+a.id).join(' OR ')
  const data=await api.mb('release-group/',{query:'('+ids+') AND primarytype:album AND firstreleasedate:['+from+' TO '+today+']',limit:100})
  out.push(...(data['release-groups']||[]).map(api.normalizeAlbum).filter(a=>validId(a.id)&&a.date.length===10&&a.date>=from&&a.date<=today))
 }
 return [...new Map(out.map(a=>[a.id,a])).values()].sort((a,b)=>b.date.localeCompare(a.date))
}
async function weeklyAlbums(){
 const data=await api.request('https://api.listenbrainz.org/1/stats/sitewide/release-groups?range=week&count=100',{ttl:3600000})
 return (data.payload?.release_groups||[]).filter(r=>validId(r.release_group_mbid)&&validId(r.artist_mbids?.[0])&&r.release_group_name&&r.artist_name).map(r=>api.normalizeAlbum({id:r.release_group_mbid,title:r.release_group_name,'artist-credit':[{name:r.artist_name,artist:{name:r.artist_name,id:r.artist_mbids[0]}}]}))
}
function imageReady(url,timeout=2500){return new Promise(resolve=>{const img=new Image();let settled=false;const done=ok=>{if(settled)return;settled=true;clearTimeout(timer);img.onload=img.onerror=null;resolve(ok)};const timer=setTimeout(()=>done(false),timeout);img.onload=()=>done(img.naturalWidth>0);img.onerror=()=>done(false);img.src=url})}
let room
function live(r){return room===r&&r.root.isConnected&&r.user===(account.currentUser()?.id||'guest')}
function remember(r){
 if(!live(r))return
 try{localStorage.setItem(r.storage,JSON.stringify(r.state))}catch{if(!r.warned)toast('Δεν αποθηκεύτηκαν οι προτιμήσεις ανακάλυψης.');r.warned=true}
}
function tastes(r){
 const p=profile(library),artists=new Set(p.artists.map(a=>a.id)),tags=[]
 for(const a of Object.values(r.state.more)){artists.add(a.artistId);tags.push(...a.tags)}
 for(const a of p.artists)tags.push(...(r.byArtist.get(a.id)?.tags||[]).slice(0,3))
 return {artists,tags:[...new Set([...tags,...p.tags])].slice(0,14)}
}
function scoreFor(r,a){
 const {artists,tags}=r.taste
 return 2*affinity(a,tags,artists)+Math.min(5,Math.log2(1+(a.listeners||0))/2)+(a.tags?.length?2:0)-(r.state.less[a.artistId]?40:0)-(r.state.seen[key(a)]?25:0)+10*hash(r.today+':'+r.rotation+':'+a.id)/4294967296
}
function ranked(r,items){
 const scores=new Map(items.map(a=>[a.id,scoreFor(r,a)]))
 return varied([...items].sort((a,b)=>scores.get(b.id)-scores.get(a.id)))
}
function allowed(r,a,slot){
 if(slot!=='discovery'&&slot!=='highlight'&&r.reserved?.has(key(a)))return false
 const personal=!['weekly','anniversary','recent','releases','rising'].includes(slot)
 if(!validId(a.id)||!validId(a.artistId)||!a.title||!a.artist||!available(a,r.state,r.owned,personal))return false
 for(const [name,rows] of r.rows)if(name!==slot&&rows.some(b=>matches(a,b)))return false
 return true
}
async function verified(r,a){
 const url=a.cover?.startsWith('./assets/covers/')?a.cover:api.safeCover(a.cover)
 if(url&&await imageReady(url,3800))return a
 if(!live(r))return
 const art=await Promise.race([api.catalogArtwork(a).catch(()=>null),api.wait(3000).then(()=>null)])
 if(api.safeCover(art?.cover)&&await imageReady(art.cover,3000))return {...a,...art}
}
function moreButton(a){
 return `<button class="more-record" data-opinion="${escape(a.id)}" aria-label="Προτιμήσεις για ${escape(a.title)}" title="Προτιμήσεις">⋯</button>`
}
function section(r,id){return $('#'+id,r.root)}
function heading(r,id,title,caption,controls=''){
 section(r,id).innerHTML=`<div class="section-head"><div><h2>${escape(title)}</h2><small>${escape(caption)}</small></div>${controls}</div><div class="album-grid"></div>`
}
function watch(r,host){
 images()
 for(const card of host.querySelectorAll('.album-card:not([data-watched])')){card.dataset.watched='1';r.observer?.observe(card)}
}
async function fill(r,id,candidates,limit=10,keep=false){
 const host=section(r,id),ticket=Symbol()
 r.tokens[id]=ticket
 const current=()=>live(r)&&ticket===r.tokens[id]
 const rows=[],artists=new Set(),atomic=id==='discovery'
 const pool=[];for(const a of candidates){if(allowed(r,a,id))pool.push(a);if(pool.length===32)break}
 const gridNode=$('.album-grid',host)
 if(!keep){r.rows.delete(id);gridNode.replaceChildren();host.hidden=true}
 if(id==='releases'){host.hidden=false;gridNode.innerHTML='<p class="muted">Έλεγχος κυκλοφοριών…</p>'}
 for(let i=0;i<pool.length&&rows.length<limit&&current();i+=atomic?12:5){
  const batch=pool.slice(i,i+(atomic?12:5))
  const checked=await Promise.all(batch.map(a=>verified(r,a).catch(()=>null)))
  if(!current())return
  for(const a of checked){
   if(!a||!allowed(r,a,id)||rows.some(b=>matches(a,b))||rows.length>=limit)continue
   if(rows.length<5&&artists.has(clean(a.artist)))continue
   if(!atomic&&!rows.length){gridNode.replaceChildren();gridNode.scrollLeft=0;r.rows.set(id,rows)}
   rows.push(a);artists.add(clean(a.artist))
   if(!atomic)gridNode.insertAdjacentHTML('beforeend',card(a,true))
  }
  if(!atomic&&rows.length){host.hidden=false;watch(r,host)}
 }
 if(!current())return
 if(atomic&&rows.length){
   const ready=rows.filter(a=>allowed(r,a,id))
   if(ready.length){
    r.rows.set(id,ready);gridNode.innerHTML=ready.map(a=>card(a,true)).join('');gridNode.scrollLeft=0
    host.hidden=false;watch(r,host)
    r.state.daily={version:2,day:r.today,items:ready.map(({id,title,artist,artistId,year,date,type,tags,cover,secondary})=>({id,title,artist,artistId,year,date,type,tags,cover:cover?.startsWith('data:')?undefined:cover,secondary}))}
    remember(r)
   }
  }
 if(!rows.length&&keep)toast('Δεν βρέθηκαν άλλες προτάσεις αυτή τη στιγμή.')
 if(!rows.length&&!keep&&['hellenic','weekly','discovery','releases'].includes(id)){
  host.hidden=false
  gridNode.innerHTML='<p class="muted">Δεν βρέθηκαν διαθέσιμοι δίσκοι με εξώφυλλο.</p>'
 }
 return rows
}
async function pickDay(r){
 const host=section(r,'highlight'),state=r.state
 const list=ranked(r,r.pool.filter(a=>allowed(r,a,'highlight')&&a.tags?.length&&studio(a))).filter(a=>!state.days[key(a)]&&!featured.some(f=>matches(a,f)))
 const prev=r.pool.find(a=>state.days[key(a)]===r.today)
 const fallback=featured.filter(a=>!state.days[key(a)])
 const options=[prev,...list.slice(0,7),...fallback].filter(a=>a&&allowed(r,a,'highlight'))
 for(let i=0;i<options.length&&live(r);i+=4){
  const batch=await Promise.all(options.slice(i,i+4).map(a=>verified(r,a).catch(()=>null)))
  if(!live(r))return
  const a=batch.find(x=>x&&allowed(r,x,'highlight'));if(!a)continue
  r.rows.set('highlight',[a]);itemMap.set(a.id,a);state.days[key(a)]=r.today;remember(r)
  host.innerHTML=spotlight(a);watch(r,host)
  api.getAlbum(a.id).then(x=>{
   if(!live(r)||r.rows.get('highlight')?.[0]!==a)return
   const score=$('#day-score',host)
   if(trustedRating(x.rating))score.textContent='★ '+Number(x.rating.value).toFixed(2)+' / 5'
   const link=api.spotifyLink(x.relations,'album')
   if(link)$('.quick-play',host).outerHTML=spotifyQuick({...a,spotify:link},true)
  }).catch(()=>{})
  return
 }
 host.replaceChildren()
}
async function personalList(r,refresh=false){
 const host=section(r,'discovery'),button=$('[data-refresh-recommendations]',host)
 if(button.disabled)return
 button.disabled=true
 try{
  r.taste=tastes(r)
  if(refresh)r.rotation++
  const old=refresh?r.rows.get('discovery')||[]:[]
  const items=mixYears(ranked(r,r.pool.filter(a=>!a.editionOnly&&allowed(r,a,'discovery')&&!old.some(b=>matches(a,b)))),r.today)
  const saved=!refresh&&r.state.daily?.version===2&&r.state.daily.day===r.today?r.state.daily.items:[]
  const choices=[...saved,...items.filter(x=>!saved.some(a=>matches(a,x)))]
  r.reserved=new Set(choices.slice(0,12).map(key))
  const rows=await fill(r,'discovery',choices,12,!!old.length)
  if(refresh&&rows?.length)toast('Οι προτάσεις ανανεώθηκαν')
 }finally{r.reserved=null;button.disabled=false}
}
function tabs(name,labels){
 return '<div class="chips">'+labels.map((l,i)=>`<button class="chip ${i?'':'active'}" data-switch="${name}" data-mode="${i}" aria-pressed="${!i}">${l}</button>`).join('')+'</div>'
}
async function greekRecords(r,classic){
 const end=Number(r.today.slice(0,4))-1
 const range=classic?'1950-01-01 TO '+end+'-12-31':(end+1)+'-01-01 TO '+r.today
 const query='(tag:greek OR tag:"greek rock" OR tag:"greek pop" OR tag:entechno OR tag:laiko OR tag:"greek hip hop") AND primarytype:album AND firstreleasedate:['+range+']'
 const local=r.pool.filter(a=>(a.greek||a.tags?.some(t=>/^greek\b/i.test(t)))&&studio(a)&&Number(a.year)>end)
 if(!classic&&local.length>=4)return ranked(r,local).sort((a,b)=>b.date.localeCompare(a.date))
 const data=await api.mb('release-group/',{query,limit:100}).catch(()=>({}))
 let items=[...local,...(data['release-groups']||[]).map(api.normalizeAlbum)]
 if(items.length<24&&live(r)){
  const releases=await api.mb('release/',{query:'lang:ell AND status:official AND primarytype:album AND date:['+range+']',limit:100}).catch(()=>({}))
  for(const rec of releases.releases||[]){
   const group=rec['release-group']
   if(!group?.id||!rec['artist-credit']||group['secondary-types']?.length)continue
   const date=group['first-release-date']||rec.date
   if(!date||!classic&&Number(date.slice(0,4))<=end)continue
   items.push(api.normalizeAlbum({...group,'artist-credit':rec['artist-credit'],'first-release-date':date}))
  }
 }
 if(!classic)items.push(...r.pool.filter(a=>a.tags?.some(t=>/^greek\b/i.test(t))&&freshAlbum(a,r.today,365)))
 if(classic)items.push(...featured.filter(a=>a.greek))
 const selected=ranked(r,items.filter(a=>a.date&&a.date<=r.today&&studio(a)&&(classic?Number(a.year)<=end:Number(a.year)>end)))
 return classic?selected:selected.sort((a,b)=>b.date.localeCompare(a.date))
}
async function switchList(r,id,mode){
 const host=section(r,id)
 host.dataset.mode=String(mode)
 for(const b of host.querySelectorAll('[data-switch]')){
  const on=Number(b.dataset.mode)===mode;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))
 }
 r.tokens[id]=Symbol()
 $('small',host).textContent='Φόρτωση…'
 const check=()=>live(r)&&host.dataset.mode===String(mode)
 let items=[],caption
 if(id==='hellenic'){
  const result=await (r.greek[mode]??=greekRecords(r,mode).catch(()=>[]))
  items=result;caption=mode?'Παλαιότερες ελληνικές κυκλοφορίες':'Κυκλοφορίες '+r.today.slice(0,4)
 }else{
  items=await (r.chart??=weeklyAlbums().catch(()=>[]))
  const index=new Map(r.pool.map(a=>[a.id,a]))
  items=items.map(x=>index.get(x.id)||r.pool.find(a=>matches(a,x))||x)
  caption='ListenBrainz · Περισσότερες ακροάσεις'
  if(mode){
   const {artists,tags}=tastes(r)
   items=items.filter(a=>affinity(a,tags,artists)>0&&!r.state.less[a.artistId])
   caption='Εβδομαδιαία κατάταξη · Καλλιτέχνες και είδη που προτιμάς'
  }
 }
 if(!check())return
 $('small',host).textContent=caption
 await fill(r,id,varied(items),10)
}
async function catalogue(day){
 const data=await fetch('./data/rotation.json',{cache:'no-cache',signal:AbortSignal.timeout(6000)}).then(res=>res.json()).catch(()=>null)
 const items=Array.isArray(data?.items)?data.items:[]
 if(items.filter(a=>freshAlbum(a,day,30)).length<12){
  const from=new Date(Date.parse(day)-29*86400000).toISOString().slice(0,10)
  const q='primarytype:album AND firstreleasedate:['+from+' TO '+day+'] AND NOT secondarytype:*'
  const extra=await Promise.race([api.mb('release-group/',{query:q,limit:100}).catch(()=>null),api.wait(4000).then(()=>null)])
  for(const x of extra?.['release-groups']||[])items.push(api.normalizeAlbum(x))
 }
 return {items,prior:data?.prior}
}
function displayReleases(r){
 const host=section(r,'releases')
 const {tags,artists}=tastes(r)
 for(const b of host.querySelectorAll('[data-switch]')){
  const on=r[b.dataset.switch]===Number(b.dataset.mode)
  b.setAttribute('aria-pressed',String(on));b.classList.toggle('active',on)
 }
 const span=[30,90,180][r.period]
 const items=r.pool.filter(a=>!a.editionOnly&&freshAlbum(a,r.today,span)&&(!r.tailored||(!r.state.less[a.artistId]&&affinity(a,tags,artists)>0)))
 const weight=a=>Math.log2(1+(a.listeners||0))+Math.log2(1+(a.weekly||0))+(a.tags?.length?2:0)+(r.tailored?affinity(a,tags,artists):0)
 items.sort((a,b)=>weight(b)-weight(a)||b.date.localeCompare(a.date))
 $('small',host).textContent='Studio άλμπουμ · Τελευταίες '+span+' ημέρες'
 fill(r,'releases',varied(items,1),12)
}
async function related(r,rotate=false){
 const favorites=artistFavourites(library).filter(a=>validId(a.id))
 const seeds=[...new Map([...favorites,...profile(library).artists].filter(a=>validId(a.id)&&!r.state.less[a.id]).map(a=>[a.id,a])).values()]
 if(!seeds.length)return
 const token=r.seedToken=Symbol()
 const start=rotate?(r.seedIndex??0)+1:Math.floor(Date.parse(r.today)/86400000)
 for(let i=0;i<Math.min(5,seeds.length);i++){
  const n=(start+i)%seeds.length,seed=seeds[n]
  let focus=closeGenres([...(seed.tags||[]),...(r.byArtist.get(seed.id)?.tags||[])])
  if(!focus.length){
   const info=await api.getArtist(seed.id).catch(()=>null)
   focus=closeGenres((info?.genres||[]).map(g=>g.name))
  }
  if(!live(r)||r.seedToken!==token)return
  if(!focus.length)continue
  const old=rotate?r.rows.get('related')||[]:[]
  const similar=ranked(r,r.pool.filter(a=>a.artistId!==seed.id&&a.tags?.some(t=>focus.includes(clean(t)))&&!old.some(x=>matches(x,a))&&allowed(r,a,'related')))
  if(!similar.length)continue
  r.seedIndex=n
  heading(r,'related','Με αφετηρία · '+seed.name,focus.join(' · '),'<button class="button ghost small" data-next-seed>↻ '+(seeds.length>1?'Άλλος καλλιτέχνης':'Άλλες προτάσεις')+'</button>')
  const rows=await fill(r,'related',similar,8)
  if(rows?.length||!live(r)||r.seedToken!==token)return
 }
 if(rotate)toast('Δεν βρέθηκε άλλη αντιστοιχία αυτή τη στιγμή.')
}
async function extras(r){
 const artists=artistFavourites(library).filter(a=>validId(a.id))
 if(artists.length)recentAlbums(artists,r.today).then(items=>{
  if(!live(r))return
  heading(r,'recent','Νέα από αγαπημένους καλλιτέχνες','Τελευταίες 90 ημέρες')
  fill(r,'recent',varied(items.filter(a=>!a.secondary.some(t=>/compilation|live|remix|soundtrack/i.test(t))&&!/\b(live|remaster(?:ed)?|deluxe|soundtrack)\b/i.test(a.title))))
 }).catch(()=>{})
 related(r).catch(()=>{})
 const genre=r.taste.tags[0]||'alternative rock'
 const more=await r.supplement
 if(!live(r))return
 if(!r.supplementAdded)r.pool.push(...more.items)
 const candidates=ranked(r,r.pool.filter(a=>affinity(a,r.taste.tags.length?r.taste.tags:[genre],r.taste.artists)>0&&!r.state.less[a.artistId]))
 const sources=varied(candidates,1).slice(0,5)
 const potential=[]
 for(const source of sources){
  if(!live(r))return
  const albums=await api.artistAlbums(source.artistId).catch(()=>({items:[]}))
  for(const a of albums.items){
   if(a.rating?.value>=4&&a.rating['votes-count']>=5&&!a.secondary?.length&&a.type==='Album')
    potential.push({...a,artist:a.artist||source.artist,artistId:a.artistId||source.artistId})
  }
 }
 if(!live(r)||!potential.length)return
 const gems=(await popularity(potential.slice(0,80),'album')).filter(gem)
 if(!live(r)||!gems.length)return
 heading(r,'gems','Κρυμμένα διαμάντια','Τουλάχιστον 4/5 από 5 ψήφους · Κάτω από 8.000 ακροατές στο ListenBrainz')
 fill(r,'gems',ranked(r,gems),8)
}
async function home(){
 room?.observer?.disconnect()
 activeGenre='all'
 const today=athensDay(),user=account.currentUser()?.id||'guest',storage='toneary:discovery-v1:'+user
 let state={days:{},seen:{},more:{},less:{},skip:{},heard:{}}
 try{Object.assign(state,JSON.parse(localStorage.getItem(storage)))}catch{}
 historyFeed(today,state)
 main.innerHTML=`<div class="record-room">${searchForm()}<button class="text-button browse-link" id="browse-albums">Άλμπουμ ανά genre, χρονιά και βαθμολογία →</button>${genreChips()}<div id="highlight">${loading('Επιλέγουμε δίσκο ημέρας…')}</div>${['releases','discovery','related','recent','rising','gems','weekly','hellenic','anniversary'].map(id=>'<section id="'+id+'" hidden></section>').join('')}</div>`
 const r=room={owned:[],root:$('.record-room'),user,storage,state,today,rows:new Map(),tokens:{},greek:[],rotation:0,byArtist:new Map()}
 if('IntersectionObserver' in window)r.observer=new IntersectionObserver(entries=>{
  if(!live(r))return
  for(const e of entries)if(e.isIntersecting&&e.intersectionRatio>=.5){
   const a=itemMap.get($('[data-save]',e.target)?.dataset.save)
   if(a)state.seen[key(a)]=today
   r.observer.unobserve(e.target)
  }
  clearTimeout(r.timer);r.timer=setTimeout(()=>remember(r),300)
 },{threshold:.5})
 const [index,dynamic]=await Promise.all([api.request('./data/popular-albums.json').catch(()=>({items:[]})),catalogue(today)])
 if(!live(r))return
 r.pool=[...new Map([...index.items,...dynamic.items,...featured].filter(a=>validId(a.id)&&validId(a.artistId)).map(a=>[a.id,a])).values()]
 r.period=r.pool.filter(a=>freshAlbum(a,today,30)).length>=8?0:r.pool.filter(a=>freshAlbum(a,today,90)).length>=8?1:2
 r.tailored=0
 for(const a of r.pool)if(!r.byArtist.has(a.artistId))r.byArtist.set(a.artistId,a)
 r.owned=albumEntries(library).map(e=>e.album)
 r.taste=tastes(r)
 const genre=r.taste.tags[0]||'alternative rock'
 r.supplement=api.dailyGenre(genre).catch(()=>api.genreAlbums(genre)).catch(()=>({items:[]}))
 if(r.pool.length<30){
  const extra=await Promise.race([r.supplement,api.wait(3000).then(()=>null)])
  if(!live(r))return
  if(extra){r.pool.push(...extra.items);r.supplementAdded=true}
 }
 heading(r,'releases','New Releases','',tabs('period',['30 ημέρες','90 ημέρες','180 ημέρες'])+tabs('tailored',['Όλες','Στα γούστα σου']))
 heading(r,'discovery',r.taste.artists.size?'Για εσένα':'Η σημερινή επιλογή','Οι προτάσεις προσαρμόζονται στις επιλογές σου','<button class="button ghost small" data-refresh-recommendations>↻ Νέες προτάσεις</button>')
 heading(r,'weekly','Trending της εβδομάδας','ListenBrainz',tabs('weekly',['Παγκόσμια','Στα γούστα σου']))
 heading(r,'hellenic','Η ελληνική σκηνή','',tabs('hellenic',['Σήμερα','Διαχρονικά']))
 heading(r,'anniversary','Σαν σήμερα κυκλοφόρησε',today.slice(5).split('-').reverse().join('/'))
 await pickDay(r)
 if(!live(r))return
 personalList(r)
 displayReleases(r)
 const rising=dynamic.items.filter(a=>!a.editionOnly&&a.gain>0&&freshAlbum(a,today)).sort((a,b)=>b.gain-a.gain)
 if(rising.length){
  heading(r,'rising','Ανερχόμενα','Μεγαλύτερη αύξηση ακροατών στο ListenBrainz από '+dynamic.prior)
  fill(r,'rising',varied(rising,1),8)
 }
 fill(r,'anniversary',anniversaries(r.pool,today))
 switchList(r,'weekly',0)
 switchList(r,'hellenic',0)
 extras(r).catch(()=>{})
}
function opinion(r,id){
 const a=itemMap.get(id)
 if(!a||!live(r))return
 const k=key(a),s=r.state
 const menu=document.createElement('dialog')
 menu.className='opinion'
 const options=[['skip','Δεν με ενδιαφέρει','Εμφάνιση ξανά'],['heard','Το έχω ήδη ακούσει','Δεν το έχω ακούσει'],['less','Λιγότερα από αυτόν τον καλλιτέχνη','Κανονική συχνότητα καλλιτέχνη'],['more','Περισσότερα σαν αυτό','Αναίρεση προτίμησης']]
 menu.innerHTML='<h3>'+escape(a.title)+'</h3>'+options.map(([name,label,undo])=>'<button data-answer="'+name+'">'+(s[name][name==='less'?a.artistId:k]?undo:label)+'</button>').join('')+'<button>Κλείσιμο</button>'
 document.body.append(menu)
 menu.onclose=()=>menu.remove()
 menu.onclick=e=>{
  if(e.target!==menu&&!e.target.closest('button'))return
  const name=e.target.dataset.answer
  menu.close()
  if(!name||!live(r))return
  const ref=name==='less'?a.artistId:k,remove=!!s[name][ref]
  if(remove)delete s[name][ref]
  else if(name==='more'){
   s.more[k]={artistId:a.artistId,tags:(a.tags?.length?a.tags:r.byArtist.get(a.artistId)?.tags||[]).slice(0,4)}
   delete s.less[a.artistId];delete s.skip[k]
  }else{
   s[name][ref]=true
   if(name==='skip')delete s.more[k]
   if(name==='less')for(const [x,v] of Object.entries(s.more))if(v.artistId===a.artistId)delete s.more[x]
  }
  delete s.daily;remember(r);r.taste=tastes(r)
  if(!remove&&['skip','heard'].includes(name)){
   for(const [slot,rows] of r.rows){
    const i=rows.findIndex(x=>matches(x,a));if(i<0)continue
    rows.splice(i,1)
    if(slot==='highlight'){section(r,slot).replaceChildren();pickDay(r)}
    else{
     const host=section(r,slot)
     host.querySelector('[data-opinion="'+id+'"]')?.closest('.album-card')?.remove()
     if(!rows.length){if(slot==='discovery')personalList(r,true);else if(!['weekly','hellenic','releases'].includes(slot))host.hidden=true}
    }
   }
  }
  toast(remove?'Η προτίμηση αναιρέθηκε':'Η προτίμηση αποθηκεύτηκε σε αυτή τη συσκευή.')
 }
 menu.showModal()
}
function scheduleRecommendations(){if(room&&live(room)){room.owned=albumEntries(library).map(e=>e.album);room.taste=tastes(room)}}
const searchUI=new SearchUI({artistLiked:id=>!!(isArtistEntry(library[id])&&library[id].favorite),rememberArtist:a=>artistMap.set(a.id,a),main,searchForm,back,grid,images,escape,loading,empty,errorView,external,icons,duration,goSearch});
async function searchPage(query,mode='all',append=false){currentSearch=query;searchMode=mode;const token=++epoch;return searchUI.render(query,mode,append,()=>token===epoch)}

function retainAlbum(album){itemMap.set(album.id,album);const old=library[album.id]||{};return{...old,album,added:old.added||Date.now()}}
function updateArtistButtons(){document.querySelectorAll('[data-save-artist]').forEach(b=>{const id=b.dataset.saveArtist,on=!!(isArtistEntry(library[id])&&library[id].favorite);b.classList.toggle('is-saved',on);b.classList.toggle('saved',on);b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',(on?'Αφαίρεση από':'Προσθήκη στους')+' αγαπημένους καλλιτέχνες');b.innerHTML=b.classList.contains('artist-save-small')?(on?'♥':'♡'):(on?'♥ Αγαπημένος καλλιτέχνης':'♡ Αγαπημένος καλλιτέχνης')})}
function toggleArtistFavorite(id){const a=artistMap.get(id)|| (currentArtist?.id===id?currentArtist:null)||library[id]?.album;if(!a)return;const old=library[id],on=!(isArtistEntry(old)&&old.favorite);if(on)library[id]={album:artistRecord(a),favorite:true,added:old?.added||Date.now()};else delete library[id];if(!persist())return;updateArtistButtons();if(location.hash.startsWith('#/library'))libraryPage(libraryFilter);toast(on?'Προστέθηκε στους αγαπημένους καλλιτέχνες':'Αφαιρέθηκε από τους αγαπημένους καλλιτέχνες')}
function personalScore(id){return library[id]?.rating?'Εγώ ★ '+Number(library[id].rating)+'/5':''}
function refreshActions(){
 document.querySelectorAll('.queue-action').forEach(b=>{
 const on=!!library[b.dataset.later]?.listenLater
 b.setAttribute('aria-pressed',String(on))
 b.querySelector('svg').setAttribute('fill',on?'currentColor':'none')
 b.nextElementSibling.textContent=personalScore(b.dataset.later)
 })
}
function updateFavoriteButtons(){refreshActions();updateArtistButtons();document.querySelectorAll('[data-save]').forEach(b=>{const id=b.dataset.save,on=!!library[id]?.favorite,album=itemMap.get(id)||library[id]?.album;b.classList.toggle('is-saved',on);b.classList.toggle('saved',on);b.setAttribute('aria-pressed',String(on));if(album)b.setAttribute('aria-label',(on?'Αφαίρεση από':'Προσθήκη στα')+' αγαπημένα: '+album.title);b.innerHTML=b.classList.contains('save-card')?(on?'♥':'♡'):(on?'♥ Στα αγαπημένα':'♡ Αγαπημένο')})}
function toggleFavorite(id){const old=library[id],album=old?.album||itemMap.get(id);if(!album)return;const entry=retainAlbum(album);entry.favorite=!entry.favorite;library[id]=entry;if(!entry.favorite&&!entry.listenLater&&!entry.rating&&!entry.note)delete library[id];if(!persist()){if(old)library[id]=old;else delete library[id];return}updateFavoriteButtons();if(location.hash.startsWith('#/library'))libraryPage(libraryFilter);toast(entry.favorite?'Προστέθηκε στα αγαπημένα':'Αφαιρέθηκε από τα αγαπημένα')}

async function albumPage(id){const token=++epoch;main.innerHTML=back()+loading('Φέρνουμε τον δίσκο…');discogs=null;activeTab='tracks';albumTracks=[];currentRelease=null;
  try{const album=await api.getAlbum(id);if(token!==epoch)return;const seed=featured.find(a=>a.id===id)||library[id]?.album;currentAlbum={...album,cover:seed?.cover||album.cover,coverSource:seed?.coverSource};itemMap.set(id,currentAlbum);const selected=api.pickRelease(album.releases);renderAlbum(true);
    const tasks=[albumReviews(album).then(data=>{if(token!==epoch)return;currentAlbum.reviews=data;const host=$('#album-reviews');if(host)host.innerHTML=reviewsHTML(data,escape,{rating:currentAlbum.rating,discogs})}).catch(()=>{if(token!==epoch)return;currentAlbum.reviews={id:album.id,reviews:[],unavailable:true};const host=$('#album-reviews');if(host)host.innerHTML=reviewsHTML(currentAlbum.reviews,escape,{rating:currentAlbum.rating,discogs})}),(async()=>{try{let chosen=selected;try{chosen=await api.digitalRelease(id)||selected}catch{}if(token!==epoch)return;if(chosen){const release=await api.getRelease(chosen.id);if(token!==epoch)return;currentRelease=release;albumTracks=api.releaseTracks(release);renderAlbum();const direct=api.spotifyLink(release.relations,'album');if(direct){currentAlbum.spotify=direct;renderAlbum()}try{const rating=await api.discogsRating([...(release.relations||[]),...album.relations]);if(token===epoch){discogs=rating;renderAlbum()}}catch{}}else renderAlbum()}catch(e){if(token===epoch){renderAlbum();$('#album-panel').insertAdjacentHTML('afterbegin',`<div class="notice">Η λίστα τραγουδιών δεν φορτώθηκε. <button class="text-button" data-retry>Δοκιμή ξανά</button></div>`)}}})()];await Promise.allSettled(tasks);
  }catch(e){if(token===epoch)main.innerHTML=back()+errorView(e)}
}
function renderAlbum(pending=false){if(!currentAlbum)return;const a=currentAlbum;const existingNote=$('#personal-note');if(existingNote?.dataset.dirty==='true')noteDrafts.set(a.id,existingNote.value);const own={...(library[a.id]||{})};if(noteDrafts.has(a.id))own.note=noteDrafts.get(a.id);const spotify=a.spotify||api.spotifyLink(a.relations,'album');const year=a.year||'Άγνωστο έτος';const r=a.rating;
  main.innerHTML=`${back()}<section class="detail-hero"><div class="album-cover">${coverHTML(a,'detail-cover',true)}</div><div><span class="eyebrow">${escape(a.type==='EP'?'EP':'ALBUM')} / ${escape(year)}</span><h1>${escape(a.title)}</h1><a class="artist-link" href="${routeArtist(a.artistId)}">${escape(a.artist)}</a><div class="detail-meta"><span>${escape(year)}</span>${albumTracks.length?`<span>${albumTracks.length} τραγούδια</span><span>${Math.round(albumTracks.reduce((s,t)=>s+t.length,0)/60000)} λεπτά</span>`:''}${currentRelease?.country?`<span>${escape(currentRelease.country)}</span>`:''}</div><div class="tags">${a.tags.map(t=>`<button class="tag text-button" data-genre-search="${escape(t)}">${escape(t)}</button>`).join('')}</div><div class="detail-actions">${external(spotify||api.spotifySearch(a.artist+' '+a.title),icons.spotify+(spotify?'Άνοιγμα στο Spotify':'Αναζήτηση στο Spotify'),'button spotify')}<button class="button ghost ${own.favorite?'saved':''}" data-save="${a.id}" aria-pressed="${!!own.favorite}">${own.favorite?'♥ Στα αγαπημένα':'♡ Αγαπημένο'}</button><button class="button ghost ${own.listenLater?'saved':''}" data-later="${a.id}" aria-pressed="${!!own.listenLater}">${own.listenLater?'✓ Στη λίστα':'＋ Να ακούσω'}</button></div></div></section><section class="album-reviews" id="album-reviews" aria-label="Κριτικές και βαθμολογίες">${reviewsHTML({id:a.id,...(a.reviews||savedReviews(a.id)||{})},escape,{rating:r,discogs,pending:!a.reviews&&!savedReviews(a.id)})}</section><div class="tabs" role="tablist" aria-label="Στοιχεία δίσκου">${[['tracks','Τραγούδια'],['credits','Συντελεστές'],['details','Πληροφορίες']].map(([v,l])=>`<button role="tab" aria-selected="${activeTab===v}" class="${activeTab===v?'active':''}" data-album-tab="${v}">${l}</button>`).join('')}</div><div class="detail-columns"><section id="album-panel">${pending?loading('Φορτώνουμε τραγούδια και συντελεστές…'):albumPanel()}</section><aside class="sidebar"><h3>Η δική σου άποψη</h3><span class="muted" style="font-size:11px">Η βαθμολογία σου</span><div class="personal-rating" aria-label="Προσωπική βαθμολογία">${[1,2,3,4,5].map(n=>`<button class="${own.rating>=n?'active':''}" data-rate="${n}" aria-label="${n} στα 5" aria-pressed="${own.rating===n}">★</button>`).join('')}</div><button class="text-button" data-clear-rating style="font-size:10px">${own.rating?'Καθαρισμός βαθμολογίας':''}</button><label for="personal-note" class="muted" style="display:block;font-size:11px;margin:15px 0 9px">Μια σκέψη για τον δίσκο</label><textarea id="personal-note" maxlength="5000" placeholder="Τι σου έμεινε από την ακρόαση;">${escape(own.note||'')}</textarea><button class="button ghost small" id="save-note">Αποθήκευση σημείωσης</button><p>${account.currentUser()?'Συγχρονίζεται με τον λογαριασμό σου.':'Συνδέσου για συγχρονισμό σε όλες τις συσκευές.'}</p><dl class="facts"><dt>Πρώτη κυκλοφορία</dt><dd>${escape(a.date||'Δεν είναι διαθέσιμη')}</dd><dt>Τύπος</dt><dd>${escape([a.type,...a.secondary].join(' · '))}</dd>${currentRelease?.['label-info']?.length?`<dt>Δισκογραφική εταιρεία</dt><dd>${escape([...new Set(currentRelease['label-info'].map(l=>l.label?.name).filter(Boolean))].join(', '))}</dd>`:''}</dl></aside></div>`;images();
}
function albumPanel(){const a=currentAlbum;if(activeTab==='tracks'){if(!albumTracks.length)return empty('Δεν υπάρχει διαθέσιμη λίστα τραγουδιών','Μπορείς να ανοίξεις τη σελίδα της κυκλοφορίας στην πηγή της.',external(`https://musicbrainz.org/release-group/${a.id}`,'Στο MusicBrainz ↗','button ghost'));return`<p class="muted" style="font-size:11px">Πάτησε σε ένα τραγούδι για στίχους και στοιχεία.</p><ol class="tracklist">${albumTracks.map((t,i)=>`<li class="track"><span class="track-number">${albumTracks.some(x=>x.disc>1)?t.disc+'.':''}${t.position||i+1}</span><button class="track-title" data-lyrics="${i}">${escape(t.title)}</button><span class="track-duration">${duration(t.length)}</span>${external(api.spotifySearch((t.artist||a.artist)+' '+t.title),icons.spotify,'track-spotify')}</li>`).join('')}</ol>`}
  if(activeTab==='credits'){const rows=api.releaseCredits(currentRelease);for(const credit of [...(discogs?.credits||[]),...(discogs?.trackCredits||[])])rows.push({name:credit.name,role:credit.role,track:credit.track||''});const groups=groupCredits(rows);return groups.length?`<div class="credit-groups">${groups.map(g=>`<section class="credit-group"><h3>${escape(g.title)}</h3><ul>${g.people.map(p=>`<li><div class="credit-person">${p.id?`<a href="${routeArtist(p.id)}">${escape(p.name)}</a>`:`<strong>${escape(p.name)}</strong>`}<span>${p.roles.map(escape).join(' · ')}</span></div>${p.tracks.length?`<details class="credit-tracks"><summary>Σε ${p.tracks.length} ${p.tracks.length===1?'τραγούδι':'τραγούδια'}</summary><p>${p.tracks.map(escape).join(' · ')}</p></details>`:''}</li>`).join('')}</ul></section>`).join('')}</div>`:empty('Δεν υπάρχουν ακόμη διαθέσιμοι συντελεστές','Ελέγχθηκαν τα στοιχεία της έκδοσης και των τραγουδιών.')}
  const rels=a.relations||[];return`<details class="extra-audience"><summary>Στοιχεία ακρόασης & charts</summary><div id="extra-audience">${a.audience?extraAudienceHTML(a.audience,escape):'<button class="button ghost small" data-load-audience>Εμφάνιση στοιχείων ακρόασης</button>'}</div></details><div class="review-item"><h3>MusicBrainz</h3><p>Μεταδεδομένα, μουσικά είδη και βαθμολογία κοινότητας.</p>${external(`https://musicbrainz.org/release-group/${a.id}`,'Η σελίδα του δίσκου ↗')}</div>${rels.filter(r=>r.url&&api.safeURL(r.url.resource)).map(r=>`<div class="review-item"><h3>${escape(r.type==='review'?'Κριτική':r.type)}</h3>${external(r.url.resource,escape(new URL(r.url.resource).hostname)+' ↗')}</div>`).join('')}<p class="notice">Οι κριτικές ανοίγουν στις αρχικές πηγές τους. Οι βαθμολογίες κοινού δεν είναι βαθμολογίες επαγγελματιών κριτικών. Στο Discogs η βαθμολογία αφορά συγκεκριμένη έκδοση.</p>`
}
async function showLyrics(index){const t=albumTracks[index];if(!t)return;const token=++lyricsSequence,panel=$('#album-panel');const header=`<div class="lyrics-heading"><div><span class="eyebrow">LYRICS & TRACK</span><h3>${escape(t.title)}</h3><p class="muted" style="font-size:12px">${escape(t.artist||currentAlbum.artist)} · ${duration(t.length)}</p></div><button class="text-button" data-back-tracks>← Τραγούδια</button></div>`;let credits=[];const creditsHTML=()=>credits.length?`<div class="song-credits">${credits.map(c=>`<span>${escape(c.role==='lyricist'?'Στίχοι':c.role==='composer'?'Μουσική':c.role)}: ${escape(c.name)}</span>`).join(' · ')}</div>`:'';panel.innerHTML=header+loading('Αναζητούμε στίχους…');let result=null,done=false;const draw=()=>{if(token===lyricsSequence&&panel.isConnected)panel.innerHTML=header+creditsHTML()+(done?lyricsHTML(result,t.title,t.artist||currentAlbum.artist):loading('Αναζητούμε στίχους…'))};api.songCredits(t.id).then(rows=>{credits=rows;draw()}).catch(()=>{});try{result=await api.getLyrics(t.title,t.artist||currentAlbum.artist,currentAlbum.title,t.length)}catch{}done=true;draw()}
function lyricsFallback(title,artist){const greek=/[\u0370-\u03ff]/.test(title+artist);const link=greek?'https://stixoi.info/search?q='+encodeURIComponent(artist+' '+title):'https://genius.com/search?q='+encodeURIComponent(artist+' '+title);return`<p class="notice">Δεν βρέθηκαν διαθέσιμοι στίχοι για αυτό το τραγούδι.</p><div class="lyrics-actions">${external(link,greek?'Βρες τους ελληνικούς στίχους ↗':'Βρες τους στίχους ↗','button ghost')}</div>`}
function lyricsHTML(result,title,artist){if(result?.instrumental)return'<div class="notice">Ορχηστρικό κομμάτι.</div>';const text=result?.plainLyrics||result?.syncedLyrics?.replace(/\[\d+:\d+(?:\.\d+)?\]/g,'');return text?`<pre class="lyrics">${escape(text)}</pre><details class="source-details"><summary>Πληροφορίες στίχων</summary><p>${external('https://lrclib.net','LRCLIB')} · Οι στίχοι ανήκουν στους αντίστοιχους δικαιούχους.</p></details>`:lyricsFallback(title,artist)}
async function artistPage(id){const token=++epoch;main.innerHTML=back()+loading('Φέρνουμε τον καλλιτέχνη…');artistFilter='album';try{const a=await api.getArtist(id);if(token!==epoch)return;currentArtist=a;artistMap.set(a.id,a);artistList=[];setTimeout(()=>artistSnapshots([a]).then(images=>{if(token!==epoch)return;const snapshot=images.get(a.id),host=$('#artist-image');if(snapshot&&host&&!host.querySelector('img'))host.innerHTML=`<img src="${escape(snapshot.image)}" alt="${escape(a.name)}" class="detail-cover">`}),0);main.innerHTML=`${back()}<section class="detail-hero artist-header"><div class="artist-avatar detail-cover" id="artist-image">${a.type==='Group'?'◎':'♪'}</div><div><span class="eyebrow">${a.type==='Group'?'BAND':'ARTIST'}</span><h1>${escape(a.name)}</h1><div class="detail-meta">${[a.area?.name,a['life-span']?.begin?a['life-span'].begin.slice(0,4)+(a['life-span'].end?' – '+a['life-span'].end.slice(0,4):' – σήμερα'):'',a.disambiguation].filter(Boolean).map(v=>`<span>${escape(v)}</span>`).join('')}</div><div class="tags">${(a.genres||[]).slice(0,6).map(t=>`<button class="tag text-button" data-genre-search="${escape(t.name)}">${escape(t.name)}</button>`).join('')}</div><div class="artist-actions">${external(api.spotifyLink(a.relations,'artist')||api.spotifySearch(a.name),icons.spotify+(api.spotifyLink(a.relations,'artist')?'Άνοιγμα στο Spotify':'Αναζήτηση στο Spotify'),'button spotify')}<button class="button ghost ${library[a.id]?.favorite?'saved':''}" data-save-artist="${a.id}" aria-pressed="${!!(isArtistEntry(library[a.id])&&library[a.id].favorite)}">${library[a.id]?.favorite?'♥':'♡'} Αγαπημένος καλλιτέχνης</button></div></div></section><section class="bio" id="artist-bio"></section><div class="section-head"><h2>Δισκογραφία</h2><div class="toolbar"><select id="artist-type" aria-label="Τύπος δίσκων"><option value="album">Studio albums</option><option value="all">Όλες οι κυκλοφορίες</option><option value="ep">EPs</option><option value="live">Live</option><option value="compilation">Συλλογές</option></select><select id="artist-sort" aria-label="Σειρά δίσκων"><option value="old">Παλαιότερα πρώτα</option><option value="new">Νεότερα πρώτα</option></select></div></div><section id="artist-albums">${loading('Φέρνουμε τη δισκογραφία…')}</section>`;
    api.biography(a.relations).then(bio=>{if(token!==epoch||!bio)return;$('#artist-bio').innerHTML=`<p id="artist-bio-copy" class="bio-copy">${escape(bio.text)}</p><button type="button" class="bio-toggle" data-toggle-bio aria-controls="artist-bio-copy" aria-expanded="false" hidden>Περισσότερα</button><details class="source-details"><summary>Πληροφορίες κειμένου</summary>${external(bio.url,'Πηγή βιογραφίας ↗')}</details>`;requestAnimationFrame(()=>{const copy=$('#artist-bio-copy'),toggle=$('[data-toggle-bio]');if(copy&&toggle)toggle.hidden=copy.scrollHeight<=copy.clientHeight+1});if(bio.image)$('#artist-image').outerHTML=`<div><img class="detail-cover" src="${escape(bio.image)}" alt="${escape(a.name)}" loading="lazy"><details class="source-details"><summary>Εικόνα</summary>${external(bio.url,'Πληροφορίες εικόνας ↗')}</details></div>`}).catch(()=>{});
    const result=await api.artistAlbums(id);if(token!==epoch)return;artistList=result.items;renderArtistAlbums();if(result.count>artistList.length)$('#artist-albums').insertAdjacentHTML('beforeend','<div class="load-more"><button class="button ghost" id="more-artist">Περισσότερες κυκλοφορίες</button></div>');
  }catch(e){if(token===epoch)main.innerHTML=back()+errorView(e)}}
function renderArtistAlbums(){const sort=$('#artist-sort')?.value||'old';const rows=artistList.filter(a=>artistFilter==='all'||artistFilter==='ep'&&a.type==='EP'||artistFilter==='live'&&a.secondary.includes('Live')||artistFilter==='compilation'&&a.secondary.includes('Compilation')||artistFilter==='album'&&a.type==='Album'&&!a.secondary.some(t=>['Live','Compilation','Remix','DJ-mix','Mixtape/Street'].includes(t))).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')*(sort==='new'?-1:1));$('#artist-albums').innerHTML=rows.length?grid(rows):empty('Δεν βρέθηκαν κυκλοφορίες σε αυτή την κατηγορία','Επίλεξε «Όλες οι κυκλοφορίες» για να δεις τον υπόλοιπο κατάλογο.');images()}
async function trackPage(id){const token=++epoch;main.innerHTML=back()+loading('Φέρνουμε το τραγούδι…');try{const t=await api.getRecording(id);if(token!==epoch)return;const artist=api.artistName(t),spotify=api.spotifyLink(t.relations,'track');main.innerHTML=`${back()}<section class="library-head"><span class="eyebrow">TRACK</span><h1>${escape(t.title)}</h1><p>${t['artist-credit']?.[0]?.artist?.id?`<a href="${routeArtist(t['artist-credit'][0].artist.id)}">${escape(artist)}</a>`:escape(artist)} · ${duration(t.length)}</p>${external(spotify||api.spotifySearch(artist+' '+t.title),icons.spotify+(spotify?'Άνοιγμα στο Spotify':'Αναζήτηση στο Spotify'),'button spotify')}</section><div class="tabs"><button class="active">Στίχοι</button></div><section id="track-credits"></section><section id="track-lyrics">${loading('Αναζητούμε στίχους…')}</section>`;api.songCredits(id).then(rows=>{const host=$('#track-credits');if(token===epoch&&host)host.innerHTML=rows.length?`<div class="song-credits">${rows.map(c=>`<span>${escape(c.role==='lyricist'?'Στίχοι':c.role==='composer'?'Μουσική':c.role)}: ${escape(c.name)}</span>`).join(' · ')}</div>`:''}).catch(()=>{});const lyrics=await api.getLyrics(t.title,artist,'',t.length);if(token===epoch)$('#track-lyrics').innerHTML=lyricsHTML(lyrics,t.title,artist)}catch(e){if(token===epoch){const host=$('#track-lyrics');if(host)host.innerHTML=errorView(e);else main.innerHTML=back()+errorView(e)}}}
function libraryPage(filter='all'){epoch++;libraryFilter=filter;const entries=albumEntries(library).sort((a,b)=>b.added-a.added),artists=artistFavourites(library);const rows=entries.filter(e=>filter==='all'||filter==='favorite'&&e.favorite||filter==='later'&&e.listenLater||filter==='rated'&&e.rating).map(e=>({...e.album,personal:e.rating}));const showArtists=filter==='all'||filter==='artists',showAlbums=filter!=='artists';main.innerHTML=`<section class="library-head"><span class="eyebrow">YOUR RECORD SHELF</span><h1>Η δισκοθήκη σου.</h1><p>Οι δίσκοι και οι καλλιτέχνες που αγαπάς.</p></section><div class="library-tools"><div class="chips">${[['all','Όλα'],['favorite','Αγαπημένα άλμπουμ'],['artists','Καλλιτέχνες'],['later','Να ακούσω'],['rated','Βαθμολογημένα']].map(([v,l])=>`<button class="chip ${filter===v?'active':''}" data-library-filter="${v}">${l}</button>`).join('')}</div><div><button class="text-button" id="export-library">Εξαγωγή</button><button class="text-button" id="import-library">Εισαγωγή</button><input id="import-file" type="file" accept="application/json,.json" hidden></div></div>${showAlbums&&rows.length?`<section><h2>Άλμπουμ</h2>${grid(rows)}</section>`:''}${showArtists&&artists.length?`<section class="saved-artists"><h2>Αγαπημένοι καλλιτέχνες</h2>${searchUI.body(artists,'artist')}</section>`:''}${!((showAlbums&&rows.length)||(showArtists&&artists.length))?empty(filter==='artists'?'Κράτησε τους αγαπημένους σου καλλιτέχνες':'Το επόμενο αγαπημένο σου περιμένει',filter==='artists'?'Πάτησε την καρδιά στη σελίδα ή στα αποτελέσματα ενός καλλιτέχνη.':'Πρόσθεσε δίσκους ή καλλιτέχνες στα αγαπημένα σου.','<a class="button" href="#/">Ανακάλυψε μουσική</a>'):''}<p class="notice">${account.currentUser()?'Η δισκοθήκη σου συγχρονίζεται σε όλες τις συσκευές σου.':'Συνδέσου για συγχρονισμό σε όλες τις συσκευές.'} Τα αγαπημένα συγκροτήματα και οι καλλιτέχνες επηρεάζουν τις προτάσεις σου.</p>`;images();const token=epoch;if(showArtists&&artists.length)searchUI.loadSnapshots(artists,()=>token===epoch)}
function exportLibrary(){const blob=new Blob([JSON.stringify({app:'toneary',version:2,exported:new Date().toISOString(),library},null,2)],{type:'application/json'});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='toneary-library-'+new Date().toISOString().slice(0,10)+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)}
async function importLibrary(file){if(!file)return;if(file.size>5e6){toast('Το αρχείο είναι πολύ μεγάλο.');return}try{const data=JSON.parse(await file.text());if(data.app!=='toneary'||![1,2].includes(data.version)||!data.library||typeof data.library!=='object'||Array.isArray(data.library))throw new Error();let count=0;const merged={...library};for(const[id,entry]of Object.entries(data.library)){if(!/^[a-f0-9-]{36}$/i.test(id)||!entry?.album||entry.album.id!==id||typeof entry.album.title!=='string')continue;const a=entry.album;if(a.kind==='artist'){merged[id]={album:artistRecord({id,name:a.title,artistType:a.artistType,tags:Array.isArray(a.tags)?a.tags:[]}),favorite:!!entry.favorite,added:Date.now()};count++;continue}merged[id]={album:{id,title:a.title.slice(0,500),artist:String(a.artist||'').slice(0,300),artistId:/^[a-f0-9-]{36}$/i.test(a.artistId)?a.artistId:'',year:String(a.year||'').slice(0,4),date:String(a.date||'').slice(0,10),type:String(a.type||'Album'),secondary:Array.isArray(a.secondary)?a.secondary.filter(v=>typeof v==='string'):[],tags:Array.isArray(a.tags)?a.tags.filter(v=>typeof v==='string'):[],cover:/^\.\/assets\/covers\/[a-f\d-]+\.(jpg|png|webp)$/.test(a.cover)?a.cover:api.safeCover(a.cover)},favorite:!!entry.favorite,listenLater:!!entry.listenLater,rating:Number.isInteger(entry.rating)&&entry.rating>=1&&entry.rating<=5?entry.rating:0,note:String(entry.note||'').slice(0,5000),added:Date.now()};count++}library=merged;if(persist()){libraryPage();toast(`Εισήχθησαν ${count} εγγραφές. Οι υπόλοιποι διατηρήθηκαν.`)}}catch{toast('Δεν είναι έγκυρο αρχείο εξαγωγής Toneary.')}}
async function route(){if(room){remember(room);room.observer?.disconnect();room=null}rememberSearchView();renderedRoute=location.hash||'#/';lyricsSequence++;currentAlbum=null;epoch++;const hash=location.hash.slice(2),parts=hash.split('/');document.querySelectorAll('[data-nav]').forEach(a=>a.classList.toggle('active',a.dataset.nav===(parts[0]==='library'?'library':'home')));window.scrollTo({top:0,behavior:'instant'});document.title='Toneary — Ο κόσμος των δίσκων σου';try{if(parts[0]==='album'&&parts[1])await albumPage(decodeURIComponent(parts[1]));else if(parts[0]==='artist'&&parts[1])await artistPage(decodeURIComponent(parts[1]));else if(parts[0]==='track'&&parts[1])await trackPage(decodeURIComponent(parts[1]));else if(parts[0]==='library')libraryPage();else if(parts[0]==='search'){const params=new URLSearchParams(parts.slice(1).join('/'));if(!restoreSearchView(location.hash))await searchPage(params.get('q')||'',params.get('type')||'all')}else await home();if(currentAlbum)document.title=currentAlbum.title+' — '+currentAlbum.artist+' | Toneary'}catch(e){main.innerHTML=errorView(e)}}
function goSearch(query,mode=searchMode,filters={}){location.hash='/search/'+new URLSearchParams({q:query,type:mode,...Object.fromEntries(Object.entries(filters).filter(([,v])=>v!==''&&v!==null&&v!==undefined))})}

document.addEventListener('submit',event=>{if(event.target.id==='search-form'){event.preventDefault();const q=$('#search-input').value.trim();if(q)goSearch(q,location.hash.startsWith('#/search/')?searchMode:'all',location.hash.startsWith('#/search/')&&searchMode==='album'?searchUI.filters:{})}});
document.addEventListener('click',async event=>{const b=event.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-toggle-bio')){const copy=$('#artist-bio-copy');if(!copy)return;const expanded=b.getAttribute('aria-expanded')!=='true';copy.classList.toggle('is-expanded',expanded);b.setAttribute('aria-expanded',String(expanded));b.textContent=expanded?'Λιγότερα':'Περισσότερα';return}
  if(b.hasAttribute('data-refresh-recommendations')){personalList(room,true);return}
  if(b.hasAttribute('data-load-audience')&&currentAlbum){const album=currentAlbum,host=$('#extra-audience');b.disabled=true;b.textContent='Φόρτωση…';try{const data=await albumAudience(album);if(currentAlbum?.id!==album.id)return;album.audience=data;if(host?.isConnected)host.innerHTML=extraAudienceHTML(data,escape)}catch{if(host?.isConnected)host.innerHTML='<p class="muted">Τα στοιχεία ακρόασης δεν είναι διαθέσιμα αυτή τη στιγμή.</p>'}return}
  if(b.dataset.saveArtist){toggleArtistFavorite(b.dataset.saveArtist);return}
  if(b.dataset.save){toggleFavorite(b.dataset.save);return}
  if(b.dataset.search){goSearch(b.dataset.search,'all');return}
  if(b.dataset.opinion){opinion(room,b.dataset.opinion);return}
  if(b.hasAttribute('data-next-seed')){related(room,true);return}
  if(['period','tailored'].includes(b.dataset.switch)){room[b.dataset.switch]=Number(b.dataset.mode);displayReleases(room);return}
  if(b.dataset.switch){switchList(room,b.dataset.switch,Number(b.dataset.mode));return}
  if(b.dataset.genre){
   const genre=b.dataset.genre
   if(!['all','greek'].includes(genre)){goSearch('','album',{genre,sort:'popular'});return}
   for(const chip of document.querySelectorAll('[data-genre]')){
    const on=chip.dataset.genre===genre
    chip.classList.toggle('active',on);chip.setAttribute('aria-pressed',String(on))
   }
   const host=$(genre==='greek'?'#hellenic':'#discovery')
   if(host){host.hidden=false;host.scrollIntoView({block:'start'})}
   return
  }
  if(b.dataset.genreSearch){goSearch('','album',{genre:b.dataset.genreSearch,sort:'popular'});return}
  if(b.id==='browse-albums'){goSearch('','album');return}
  if(b.dataset.searchMode){goSearch(currentSearch,b.dataset.searchMode,searchUI.filters||{});return}
  if(b.id==='more-results'){searchPage(currentSearch,searchMode,true);return}
  if(b.dataset.albumTab){lyricsSequence++;activeTab=b.dataset.albumTab;renderAlbum();return}
  if(b.dataset.lyrics!==undefined){showLyrics(Number(b.dataset.lyrics));return}
  if(b.hasAttribute('data-back-tracks')){lyricsSequence++;renderAlbum();return}
  if(b.dataset.later){
   const id=b.dataset.later,album=library[id]?.album||itemMap.get(id)||currentAlbum
   if(!album||album.id!==id)return
   const old=library[id],entry=retainAlbum(album)
   entry.listenLater=!entry.listenLater
   if(entry.listenLater||entry.favorite||entry.note||entry.rating)library[id]=entry
   else delete library[id]
   if(!persist()){if(old)library[id]=old;else delete library[id];return}
   if(currentAlbum)renderAlbum()
   else if(location.hash.startsWith('#/library'))libraryPage(libraryFilter)
   else refreshActions()
   toast(entry.listenLater?'Προστέθηκε στο «Να ακούσω»':'Αφαιρέθηκε από το «Να ακούσω»')
   return
  }
  if(b.dataset.rate&&currentAlbum){library[currentAlbum.id]={...retainAlbum(currentAlbum),rating:Number(b.dataset.rate)};persist();renderAlbum();return}
  if(b.hasAttribute('data-clear-rating')&&currentAlbum){if(library[currentAlbum.id]){library[currentAlbum.id].rating=0;persist();renderAlbum()}return}
  if(b.id==='save-note'&&currentAlbum){noteDrafts.delete(currentAlbum.id);$('#personal-note').dataset.dirty='false';library[currentAlbum.id]={...retainAlbum(currentAlbum),note:$('#personal-note').value};if(persist())toast('Η σημείωση αποθηκεύτηκε.');return}
  if(b.dataset.libraryFilter){libraryPage(b.dataset.libraryFilter);return}
  if(b.id==='export-library'){exportLibrary();return}
  if(b.id==='import-library'){$('#import-file').click();return}
  if(b.id==='more-artist'){b.disabled=true;const token=epoch;try{const result=await api.artistAlbums(currentArtist.id,artistList.length);if(token!==epoch)return;artistList.push(...result.items);renderArtistAlbums();if(artistList.length<result.count)$('#artist-albums').insertAdjacentHTML('beforeend','<div class="load-more"><button class="button ghost" id="more-artist">Περισσότερες κυκλοφορίες</button></div>')}catch(e){toast(e.message);b.disabled=false}return}
  if(b.hasAttribute('data-retry')){route();return}
});
let liveTimer,liveRequest,liveSequence=0;
function closeLive(){clearTimeout(liveTimer);liveRequest?.abort();liveSequence++;$('#live-results')?.remove();$('#search-input')?.setAttribute('aria-expanded','false')}
function liveGroups(host,q,groups){host.innerHTML=[['Καλλιτέχνες',groups.artists],['Άλμπουμ',groups.albums],['Τραγούδια',groups.tracks]].map(([label,items])=>items?.length?`<div class="live-group"><small>${label}</small>${items.map(x=>`<button data-live-query="${escape(x.query||x.name)}" data-live-type="${x.type}" ${x.id?`data-live-id="${escape(x.id)}"`:''}>${x.type==='artist'&&x.id?`<span class="live-avatar" data-live-portrait="${escape(x.id)}"></span>`:''}<strong>${escape(x.name)}</strong>${x.sub?`<span>${escape(x.sub)}</span>`:''}</button>`).join('')}</div>`:'').join('')||'<p>Δεν βρέθηκαν γρήγορα αποτελέσματα. Πάτησε Enter για πλήρη αναζήτηση.</p>';host.insertAdjacentHTML('beforeend',`<button class="live-all" data-live-query="${escape(q)}" data-live-type="all">Όλα τα αποτελέσματα για «${escape(q)}» →</button>`)}
document.addEventListener('input',event=>{if(event.target.id!=='search-input')return;closeLive();const input=event.target,q=input.value.trim();if(q.length<2)return;const sequence=liveSequence;liveTimer=setTimeout(async()=>{if(!input.isConnected||sequence!==liveSequence)return;const host=document.createElement('div');host.id='live-results';host.className='live-results';host.setAttribute('aria-label','Αποτελέσματα όσο πληκτρολογείς');host.innerHTML='<p class="muted" role="status">Αναζήτηση…</p>';input.closest('.search-form').after(host);input.setAttribute('aria-expanded','true');liveRequest=new AbortController();const current=()=>sequence===liveSequence&&host.isConnected;let portraits=new Map();const photos=()=>{if(!current())return;for(const[id,p]of portraits){const avatar=host.querySelector(`[data-live-portrait="${id}"]`);if(avatar)avatar.innerHTML=`<img src="${escape(p.image)}" alt="" width="32" height="32">`}};const draw=groups=>{if(current()){liveGroups(host,q,groups);photos()}};try{if(/[\u0370-\u03ff]/.test(q)){const groups=await greekLive(q,{signal:liveRequest.signal,onArtists:(groups,artists)=>{draw(groups);artistSnapshots(artists).then(data=>{portraits=data;photos()})}});draw(groups);return}const rows=await api.catalog(q,{signal:liveRequest.signal});if(!current())return;draw({artists:[...new Set(rows.map(x=>x.artist))].slice(0,3).map(a=>({name:a,query:a,type:'artist'})),albums:[...new Map(rows.map(x=>[x.artist+'|'+x.album,x])).values()].slice(0,3).map(a=>({name:a.album,sub:a.artist,query:a.artist+' '+a.album,type:'album'})),tracks:rows.slice(0,4).map(a=>({name:a.title,sub:a.artist,query:a.artist+' '+a.title,type:'track'}))})}catch(e){if(current())host.innerHTML='<p>Πάτησε Enter για πλήρη αναζήτηση.</p>'}},600)});
document.addEventListener('click',event=>{const choice=event.target.closest('[data-live-query]');if(choice){closeLive();if(choice.dataset.liveId)location.hash='/'+choice.dataset.liveType+'/'+choice.dataset.liveId;else goSearch(choice.dataset.liveQuery,choice.dataset.liveType)}else if(!event.target.closest('.search-zone'))closeLive()});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeLive();if(event.target.id==='search-input'&&event.key==='ArrowDown'&&$('#live-results button')){event.preventDefault();$('#live-results button').focus()}});
document.addEventListener('submit',event=>{if(event.target.id==='search-form')closeLive()});
window.addEventListener('hashchange',closeLive);
document.addEventListener('input',event=>{if(event.target.id==='personal-note'&&currentAlbum){event.target.dataset.dirty='true';noteDrafts.set(currentAlbum.id,event.target.value)}});
document.addEventListener('change',event=>{if(event.target.id==='search-sort'){goSearch(currentSearch,searchMode,{sort:event.target.value});return}if(event.target.id==='artist-type'){artistFilter=event.target.value;renderArtistAlbums()}if(event.target.id==='artist-sort')renderArtistAlbums();if(event.target.id==='import-file')importLibrary(event.target.files[0])});
$('#about').onclick=$('#sources').onclick=()=>$('#info-dialog').showModal();$('.dialog-close').onclick=()=>$('#info-dialog').close();$('#info-dialog').addEventListener('click',event=>{if(event.target===event.currentTarget){const rect=event.target.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)event.target.close()}});
let installPrompt;window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;$('#install').hidden=false});$('#install').onclick=async()=>{if(!installPrompt)return;await installPrompt.prompt();const choice=await installPrompt.userChoice;if(choice.outcome==='accepted')$('#install').hidden=true;installPrompt=null};window.addEventListener('appinstalled',()=>{$('#install').hidden=true;toast('Το Toneary εγκαταστάθηκε.')});
window.addEventListener('hashchange',route);window.addEventListener('offline',()=>toast('Εκτός σύνδεσης · οι αποθηκευμένες σελίδες παραμένουν διαθέσιμες.'));window.addEventListener('storage',event=>{if(event.key==='toneary:library'&&!account.currentUser()){library=readLibrary();updateCount();if(location.hash==='#/library')libraryPage()}});
updateCount();
try{const response=await fetch('./data/featured.json');if(!response.ok)throw new Error();featured=await response.json()}catch{toast('Δεν φορτώθηκαν οι αρχικές προτάσεις. Η αναζήτηση παραμένει διαθέσιμη.')}
let bootstrapping=true;
main.innerHTML=loading('Φορτώνουμε τη δισκοθήκη σου…');
await mountAccount({toast,onUser:()=>{if(!bootstrapping&&$('.record-room'))queueMicrotask(()=>{if($('.record-room'))home()});searchViews.clear();noteDrafts.clear();const note=$('#personal-note');if(note){note.dataset.dirty='false';note.value=''}},onLibrary:value=>{const changed=JSON.stringify(library)!==JSON.stringify(value);library=value;updateCount();updateFavoriteButtons();if(changed&&!bootstrapping)scheduleRecommendations();if(changed&&!bootstrapping){if(location.hash.startsWith('#/library'))libraryPage(libraryFilter);else if(currentAlbum)renderAlbum();}}});
document.addEventListener('submit',event=>{if(event.target.id==='album-filters'){event.preventDefault();searchUI.applyFilters(event.target)}});
await route();bootstrapping=false;

const coverSources=featured.filter(a=>a.coverSource);if(coverSources.length)$('#info-dialog').insertAdjacentHTML('beforeend',`<details><summary>Πηγές εξωφύλλων</summary><ul>${coverSources.map(a=>`<li>${external(a.coverSource,escape(a.artist+' — '+a.title))}</li>`).join('')}</ul><p>Μικρές εικόνες για αναγνώριση και σχολιασμό των δίσκων. Τα δικαιώματα παραμένουν στους δημιουργούς και στις δισκογραφικές εταιρείες.</p></details>`);
if('serviceWorker'in navigator){const hadController=!!navigator.serviceWorker.controller;let replacing=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!hadController||replacing)return;replacing=true;location.reload()});navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{})}
