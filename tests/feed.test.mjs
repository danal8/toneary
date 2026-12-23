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