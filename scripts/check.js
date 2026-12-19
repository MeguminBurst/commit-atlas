import { readdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const cwd = fileURLToPath(new URL('..', import.meta.url))
let checked = 0
for (const dir of ['src', 'ui', 'bin', 'scripts', 'test']) {
  for (const file of readdirSync(new URL('../' + dir, import.meta.url))) {
    if (!file.endsWith('.js')) continue
    execFileSync(process.execPath, ['--check', dir + '/' + file], { cwd, windowsHide: true })
    checked++
  }
}
for (const file of ['package.json','docs/results.json']) {
  JSON.parse(readFileSync(new URL('../'+file,import.meta.url),'utf8'))
}
console.log(`Checked ${checked} JavaScript files and two JSON documents.`)
