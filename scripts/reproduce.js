import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { run } from '../src/cli.js'

const cases = JSON.parse(readFileSync(new URL('../docs/results.json',import.meta.url),'utf8'))
const root = process.argv[2]
if (!root) {
  console.error('Usage: node scripts/reproduce.js <snapshots-directory>   (see docs/BACKTEST.md)')
  process.exitCode = 2
} else {
  for (const {repo,head,...expected} of cases) {
    const dir = resolve(root,repo.split('/')[1])
    const actual = execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim()
    assert.equal(actual,head,repo + ': snapshot mismatch')
    const output = await run([dir,'--limit','500','--max-files','24','--min-support','3','--backtest','--format','json'])
    const result = JSON.parse(output)
    assert.equal(result.head,head.slice(0,12))
    assert.equal(result.stats.scanned,500)
    assert.equal(result.warned,false)
    assert.deepEqual(result.backtest,expected)
    console.log(`OK  ${repo}  ${result.head}  ${expected.hits} / ${expected.prompts}`)
  }
}
