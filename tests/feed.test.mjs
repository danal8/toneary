import test from 'node:test'
import assert from 'node:assert/strict'
import {key,matches,varied,history,available,gem,affinity} from '../discovery.js'
const a={title:'ARIRANG',artist:'BTS',id:'a',artistId:'1'}
const b={...a,title:'Arirang (Deluxe Edition)',id:'b'}
test('editions merge across IDs, distinct artists stay separate',()=>{
 assert.ok(matches(a,b));assert.ok(!matches(a,{...b,artist:'Other',artistId:'2'}))
 assert.equal(key({...a,title:'Στιγμές'}),key({...a,title:'ΣΤΙΓΜΕΣ'}))
 assert.equal(varied([a,b]).length,1)
})
test('opening cards vary by artist',()=>{
 const next={...a,id:'c',title:'Other'},different={...b,artist:'Else',artistId:'3'}
 assert.deepEqual(varied([a,next,different]),[a,different,next])
})
test('daily cooldown and recent impressions expire independently',()=>{
 const state={days:{a:'2026-09-24',b:'2026-09-25'},seen:{a:'2026-11-23',b:'2026-11-24'}}
 history('2026-12-23',state)
 assert.deepEqual(Object.keys(state.days),['b']);assert.deepEqual(Object.keys(state.seen),['b'])
})
test('personal exclusions include alternate editions',()=>{
 const s={skip:{},heard:{}}
 assert.equal(available(a,s,[b]),false)
 s.heard[key(a)]=true;assert.equal(available(b,s,[]),false)
 s.skip[key(a)]=true;assert.equal(available(b,s,[],false),false)
})
test('no gems with missing popularity or weak vote evidence',()=>{
 const item={type:'Album',listeners:3500,rating:{value:4,'votes-count':5}}
 assert.ok(gem(item));assert.ok(!gem({...item,listeners:null}))
 assert.ok(!gem({...item,rating:{value:5,'votes-count':1}}))
 assert.ok(!gem({...item,listeners:8000}))
 assert.ok(affinity({...a,tags:['rock']},['Rock'],new Set())>0)
})
import {studio,freshAlbum,mixYears,closeGenres} from '../discovery.js'
test('release windows only include full, valid original studio dates',()=>{
 const release={type:'Album',title:'Example',date:'2026-11-24'}
 const day='2026-12-23'
 assert.ok(freshAlbum(release,day,30))
 for(const date of ['2026-11-23','2026-12-24','2026-12','2026-11-31'])assert.ok(!freshAlbum({...release,date},day,30))
 for(const title of ['Live at Home','X (Remastered)','Deluxe Edition','Greatest Hits'])assert.ok(!studio({...release,title}))
 assert.ok(!studio({...release,secondary:['Compilation']}))
 assert.ok(!studio({...release,type:'EP'}))
})
test('personal list covers three periods with fallback',()=>{
 const rows=['1995-01-02','2024-01-02','2026-12-01'].flatMap((date,j)=>Array.from({length:14},(_,i)=>({date,title:'X',type:'Album',artist:'Artist '+j+' '+i})))
 const mix=mixYears(rows,'2026-12-23').slice(0,12)
 assert.deepEqual(['2026','2024','1995'].map(y=>mix.filter(a=>a.date.startsWith(y)).length),[5,4,3])
 assert.equal(mixYears(rows.slice(0,14),'2026-12-23').length,14)
 assert.deepEqual(closeGenres(['rock','art rock','post-rock']),['art rock','post rock'])
})
