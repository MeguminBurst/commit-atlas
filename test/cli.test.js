import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { optionsFor, errorText, run } from '../src/cli.js'
import { renderReport } from '../src/report.js'
import { demoHistory } from '../src/demo.js'

const bin = fileURLToPath(new URL('../bin/commit-atlas.js',import.meta.url))
test('executable prints version and a usable help screen', () => {
  const v = execFileSync(process.execPath,[bin,'--version'],{encoding:'utf8',windowsHide:true})
  assert.match(v,/^0\.1\.0/)
  assert.match(execFileSync(process.execPath,[bin,'-h'],{encoding:'utf8',windowsHide:true}),/--max-files/)
})
test('reject ambiguous or unsafe arguments', () => {
  for (const args of [['--limit','-1'],['--max-files','65'],['--min-support','0'],['--limit','NaN'],
    ['--format','xml'],['--demo','.'],['--demo','--staged'],['--review','../foo'],['--review','/abs'],
    ['--review','./'],['--unknown'],['--backtest','--staged'],['a','b']]) {
    assert.throws(()=>optionsFor(args), Error, JSON.stringify(args))
  }
})
test('review and ignore normalize paths and accept multiple items', () => {
  const o = optionsFor(['--review=./a','--review=b','--ignore=folder/','--out','OUT.HTML'])
  assert.deepEqual(o.review,['a','b'])
  assert.deepEqual(o.ignore,['folder'])
  assert.equal(o.format,'html')
})
test('JSON reports unknown sources without a misleading fallback', async () => {
  const report = JSON.parse(await run(['--demo','--format','json','--review','no-such-file']))
  assert.deepEqual(report.selected,[])
  assert.deepEqual(report.unknown,['no-such-file'])
  assert.deepEqual(report.recommendations,[])
})
test('ignored review paths are omitted from embedded metadata', async () => {
  const output = await run(['--demo','--ignore','omitted','--review','omitted/secret.js','--format','html'])
  assert.ok(!output.includes('omitted/secret.js'))
})
test('backtest is reproducible from the CLI and excludes UI example indexes', async () => {
  const json = JSON.parse(await run(['--demo','--backtest','--format','json']))
  assert.equal(json.backtest.hits,173)
  assert.equal(json.backtest.prompts,231)
  assert.ok(!('examples' in json.backtest))
  assert.match(await run(['--demo','--backtest','--limit','5']),/至少需要/)
})
test('HTML contains a matching script digest and escapes raw text terminators', () => {
  const strange = '</script><b>UI_MARK</b><script> & " \u2028 $&'
  const data = { ...demoHistory(), name:strange }
  const report = renderReport(data,{unknown:[strange]})
  assert.equal(report.match(/<\/script>/gi).length,2)
  assert.equal(report.includes('<b>UI_MARK'),false)
  assert.equal(report.includes('@@'),false)
  const json = JSON.parse(report.match(/id="payload" type="application\/json">([\s\S]*?)<\/script>/)[1])
  assert.equal(json.data.name,strange)
  const script = report.match(/<script type="module">([\s\S]+?)<\/script>/)[1]
  const digest = createHash('sha256').update(script.replace(/\r\n?/g,'\n')).digest('base64')
  assert.ok(report.includes(`script-src 'sha256-${digest}'`))
  assert.ok(!/<script[^>]* src=|<link[^>]* href=|@import\b/i.test(report))
})
test('plain text output removes control characters', async () => {
  const path = 'escape\x1b[31m\u202e\r\nline'
  const text = await run(['--demo','--review',path])
  assert.doesNotMatch(text,/[\x1b\u202e\r]/)
  assert.doesNotMatch(errorText(new Error(path)),/[\x1b\u202e\r]/)
})
test('output never overwrites an existing file by default', async t => {
  const base = resolve(tmpdir())
  const dir = mkdtempSync(join(base,'atlas-report-'))
  t.after(()=>{assert.equal(dirname(dir),base);rmSync(dir,{recursive:true,force:true,maxRetries:3})})
  const file = join(dir,'report.html')
  writeFileSync(file,'keep')
  await assert.rejects(run(['--demo','-o',file]),/已存在/)
  assert.equal(readFileSync(file,'utf8'),'keep')
  await run(['--demo','-o',file,'--force'])
  assert.match(readFileSync(file,'utf8'),/^<!DOCTYPE html>/)
})
