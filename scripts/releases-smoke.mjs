import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
const server=spawn(process.execPath,['scripts/serve.mjs'])
const browser=await chromium.launch()
try{
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await wait(800)
 await page.goto('http://127.0.0.1:4173/toneary/')
 await page.locator('#releases .album-card').first().waitFor({timeout:75000}).catch(()=>{})
 const report=async()=>page.evaluate(()=>Object.fromEntries(['releases','discovery','weekly','hellenic'].map(id=>[id,Array.from(document.querySelectorAll('#'+id+' .album-card')).map(a=>a.querySelector('h3').innerText+' '+a.querySelector('.card-bottom').innerText.slice(0,4))])))
 console.log('LIVE_FEED',JSON.stringify(await report()),errors)
 assert.deepEqual(errors,[])
 assert.equal(await page.locator('[data-switch="period"]').count(),3)
 await page.locator('[data-switch="period"][data-mode="2"]').click()
 await page.waitForTimeout(16000)
 assert.equal(await page.locator('[data-switch="period"][data-mode="2"]').getAttribute('aria-pressed'),'true')
 console.log('AFTER_FILTER',JSON.stringify(await report()),'width',await page.evaluate(()=>document.documentElement.scrollWidth))
 assert.deepEqual(errors,[])
}finally{await browser.close();server.kill()}
