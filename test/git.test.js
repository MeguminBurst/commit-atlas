import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { readRepository } from '../src/git.js'
import { run } from '../src/cli.js'
import { indexHistory } from '../src/analysis.js'

function repository(t) {
  const base = resolve(tmpdir())
  const dir = mkdtempSync(join(base, 'atlas-test-'))
  t.after(() => {
    assert.equal(dirname(dir), base)
    rmSync(dir, { recursive:true, force:true, maxRetries:3 })
  })
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null' }
  for (const key of Object.keys(env)) {
    if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|PREFIX|AUTHOR_.*|COMMITTER_.*)$/.test(key)) delete env[key]
  }
  const git = (...args) => execFileSync('git', ['-c','user.name=Fixture','-c','user.email=fixture@example.invalid',
    '-c','core.autocrlf=false','-c','commit.gpgSign=false','-c','core.hooksPath=.git/no-hooks', ...args],
    { cwd:dir, env, windowsHide:true, encoding:'utf8' }).trim()
  git('init','-q','-b','main','--template=')
  const write = (file, text) => {
    const path = join(dir,file)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path, text + '\n')
  }
  const commit = () => {
    git('add','-A')
    git('commit','-q','--allow-empty','-m','sample-private-subject')
  }
  return { dir, git, write, commit }
}

test('actual git: unicode, spaces, rename, staged rename, ignored paths and untracked files', async t => {
  const {dir,git,write,commit} = repository(t)
  write('src/旧 文.js','old')
  write('spec.js','baseline')
  commit()
  write('src/旧 文.js','private-source-body')
  write('spec.js','v2')
  write('dist/generated.js','compiled')
  commit()
  git('mv','src/旧 文.js','src/新 文.js')
  commit()
  commit()
  git('mv','src/新 文.js','src/later.js')
  write('extra-test.js','staged')
  git('add','extra-test.js')
  write('untracked.js','unstaged')
  const before = git('status','--porcelain=v1')
  const { data, staged } = await readRepository(join(dir,'src'),{staged:true,ignore:['dist']})
  assert.equal(git('status','--porcelain=v1'),before)
  assert.equal(data.stats.scanned,4)
  assert.equal(data.stats.empty,1)
  assert.equal(data.stats.initial,1)
  assert.equal(data.stats.renames,1)
  assert.deepEqual(data.files,['spec.js','src/新 文.js'])
  assert.deepEqual(staged.sort(),['extra-test.js','src/新 文.js'])
  assert.equal(indexHistory(data,data.commits,1).rank(1)[0].shared,1)
  const output = JSON.parse(await run([dir,'--staged','--ignore','dist/','--format','json','--min-support','1']))
  assert.deepEqual(output.selected,['src/新 文.js'])
  assert.deepEqual(output.unknown,['extra-test.js'])
  assert.deepEqual(output.recommendations.map(e=>e.target),['spec.js'])
  const report = await run([dir,'--staged','--format','html'])
  for (const value of ['fixture@example.invalid','sample-private-subject','private-source-body','untracked.js',dir]) {
    assert.ok(!report.includes(value))
  }
})
test('actual git: merged changes are counted once against the first parent', async t => {
  const {dir,git,write,commit} = repository(t)
  write('base','base'); commit()
  git('switch','-q','-c','feature')
  write('a','one'); commit()
  write('b','two'); commit()
  git('switch','-q','main')
  write('z','z'); commit()
  git('merge','-q','--no-ff','-m','merge','feature')
  const {data} = await readRepository(dir)
  assert.equal(data.stats.merges,1)
  assert.equal(data.stats.scanned,3)
  assert.equal(data.stats.accepted,2)
  assert.deepEqual(data.commits.map(r=>r.files.map(i=>data.files[i])),[['z'],['a','b']])
  assert.equal(data.head,git('rev-parse','HEAD').slice(0,12))
  const one = await readRepository(dir,{limit:1})
  assert.equal(one.data.stats.limited,true)
  assert.deepEqual(one.data.files,['a','b'])
})
test('actual git: empty repo errors, then root-only report and clean index do not invent suggestions', async t => {
  const {dir,write,commit} = repository(t)
  await assert.rejects(readRepository(dir),/Git 读取失败/)
  write('base','base'); commit()
  const empty = JSON.parse(await run([dir,'--staged','--format','json']))
  assert.equal(empty.fileCount,0)
  assert.deepEqual(empty.selected,[])
  write('a','a'); write('b','b'); commit()
  const clean = JSON.parse(await run([dir,'--staged','--min-support','1','--format','json']))
  assert.deepEqual(clean.selected,[])
  assert.deepEqual(clean.recommendations,[])
})
test('actual git: deletion, path re-use and a bulk rename with a later ordinary commit', async t => {
  const {dir,git,write,commit} = repository(t)
  write('initial','init'); commit()
  write('a','old generation'); write('legacy','legacy'); commit()
  git('rm','-q','a'); commit()
  write('a','next generation'); write('good','good'); commit()
  git('mv','a','new')
  write('noise1','1'); write('noise2','2'); commit()
  write('good','good2'); write('new','v3'); commit()
  const {data} = await readRepository(dir,{maxFiles:2})
  const h = indexHistory(data,data.commits,1)
  assert.equal(data.stats.wide,1)
  assert.deepEqual(data.files,['good','legacy','new'])
  assert.equal(h.rank(2).length,1)
  assert.equal(h.rank(2)[0].shared,2)
  assert.equal(h.rank(2)[0].target,0)
})
test('actual git: directories with leading dashes act as data', async t => {
  const {dir,write,commit} = repository(t)
  write('first','v0'); commit()
  write('--all/README.md','text'); write('folder with spaces/.file','docs'); commit()
  const {data} = await readRepository(dir)
  assert.deepEqual(data.files,['--all/README.md','folder with spaces/.file'])
})
