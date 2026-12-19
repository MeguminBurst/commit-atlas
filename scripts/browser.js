// Optional browser regression tests. Production and unit tests use only Node.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises'
import { resolve, dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { demoHistory } from '../src/demo.js'
import { renderReport } from '../src/report.js'

const { chromium } = createRequire(import.meta.url)('playwright-core')
const launch = process.env.CHROME_PATH ? { executablePath:process.env.CHROME_PATH } : { channel:'chrome' }
const browser = await chromium.launch({ headless:true, ...launch })
const base = resolve(tmpdir())
const temp = await mkdtemp(join(base,'atlas-browser-'))
try {
  const context = await browser.newContext({ offline:true, acceptDownloads:true, viewport:{width:1366,height:860} })
  const page = await context.newPage()
  const errors = [], network = []
  page.setDefaultTimeout(4500)
  page.on('pageerror', e=>errors.push(e.message))
  page.on('console', msg=>{ if (msg.type()==='error') errors.push(msg.text()) })
  page.on('request', req=>{ if (/^(https?|wss?):/.test(req.url())) network.push(req.url()) })
  const open = async (file,data,initial={}) => {
    const path = join(temp,file)
    await writeFile(path,renderReport(data,initial))
    await page.goto(pathToFileURL(path).href)
    await page.locator('h1').waitFor()
  }
  const click = sel => page.locator(sel).first().click()
  const demo = demoHistory()
  await open('sample.html',demo)
  assert.equal(await page.textContent('.detail-rate strong'),'72.5%')
  for (const width of [1440,1024,800,390,320]) {
    await page.setViewportSize({width,height:860})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
    const ok = await page.evaluate(()=>{
      const nodes = [...document.querySelectorAll('.diagram .node,.edge-value')].map(n=>n.getBoundingClientRect())
      return nodes.every((a,i)=>nodes.slice(i+1).every(b=>
        a.left>=b.right || b.left>=a.right || a.top>=b.bottom || b.top>=a.bottom))
    })
    assert.ok(ok,'graph overlap at ' + width)
  }
  await page.setViewportSize({width:1366,height:840})
  await click('.graph-heading .btn')
  await click('[data-act=tab][data-id=review]')
  await page.locator('[data-check]').first().check()
  const promise = page.waitForEvent('download')
  await click('[data-act=download]')
  const download = await promise
  const markdown = await readFile(await download.path(),'utf8')
  assert.match(markdown,/\[x\].*useEditor\.ts.*58 \/ 80/)
  await click('[data-act=why]')
  await click('[data-act=all]')
  assert.equal(await page.locator('dialog .commit').count(),50)
  await click('[data-act=moreEvidence]')
  assert.equal(await page.locator('dialog .commit').count(),58)
  await click('dialog .commit')
  await page.keyboard.press('Escape')
  await click('[data-act=group][data-id="1"]')
  await click('[data-act=refocus]')
  await page.keyboard.press('/')
  await page.keyboard.type('cache.ts')
  await page.keyboard.press('Enter')
  assert.match(await page.textContent('.graph-heading'),/cache.ts/)
  await page.selectOption('#days','30')
  await page.selectOption('#support','20')
  await click('[data-act=about]')
  await page.keyboard.press('Escape')
  await click('[data-act=tab][data-id=chart]')
  assert.equal(await page.locator('.evaluation .result').count(),5)
  const odd = '</script><b>literal</b> "&'
  await open('quoted.html',{...demo,name:odd,files:['package.json','src/package.json','lib/package.json',odd],
    commits:Array.from({length:3},(_,i)=>({day:'2026-01-01',id:String(i),files:[0,1,2,3]}))})
  assert.ok((await page.textContent('#repo')).includes(odd))
  assert.equal(await page.locator('.node-caption').count(),3)
  assert.equal(await page.locator('#repo b').count(),0)
  await open('empty.html',{...demo,files:[],commits:[]})
  assert.match(await page.textContent('#view'),/没有可分析/)
  await click('[data-act=tab][data-id=review]')
  await click('[data-act=tab][data-id=chart]')
  assert.match(await page.textContent('#view'),/至少需要/)
  assert.deepEqual(errors,[])
  assert.deepEqual(network,[])
  console.log('Offline browser tests passed · ' + browser.version())
} finally {
  await browser.close()
  assert.equal(dirname(temp),base)
  await rm(temp,{recursive:true,force:true,maxRetries:3})
}
