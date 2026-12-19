import test from 'node:test'
import assert from 'node:assert/strict'
import { parseLog, fields } from '../src/git.js'
import { createHistory } from '../src/history.js'

async function collect(iterator) {
  const all = []
  for await (const entry of iterator) all.push(entry)
  return all
}
const sha = 'a'.repeat(40)
const header = ['', sha, '1700000000', sha]
const encoded = parts => Buffer.from(parts.join('\0') + '\0')
const mod = path => ({ status: 'M', path })
const ren = (from, path) => ({ status: 'R', from, path })
function reduce(records, options) {
  const history = createHistory(options)
  records.forEach((changes, i) => history.push({ hash: String(100 + i), time: 10000 - i,
    parents: 1, changes }))
  return history.finish({})
}
const paths = d => d.commits.map(c => c.files.map(i => d.files[i]))

test('NUL parser accepts every possible single split, even within UTF-8', async () => {
  const bytes = encoded([...header, '\nR097', '\n旧\t文🌐', '新 文', 'M', 'M',
    ...header, '', sha, '0', '', '\nA', ' initial'])
  for (let i = 0; i <= bytes.length; i++) {
    const items = await collect(parseLog([bytes.subarray(0,i), bytes.subarray(i)]))
    assert.equal(items.length, 3)
    assert.deepEqual(items[0].changes, [ren('\n旧\t文🌐','新 文'), { ...mod('M'), from: undefined }])
    assert.equal(items[1].changes.length, 0)
    assert.equal(items[2].parents, 0)
    assert.equal(items[2].changes[0].path, ' initial')
  }
})
test('copy consumes two paths, and a merge reports both parents', async () => {
  const [commit] = await collect(parseLog([encoded(['', sha, '0', sha + ' ' + sha,
    '\nC100', 'src', 'dst', 'D', 'd'])]))
  assert.equal(commit.parents, 2)
  assert.deepEqual(commit.changes[0], {status:'C',from:'src',path:'dst'})
  assert.equal(commit.changes[1].path, 'd')
})
test('invalid UTF-8 and truncated stream fail instead of corrupting a path', async () => {
  await assert.rejects(collect(fields([Buffer.from([0xff,0])])), /UTF-8/)
  await assert.rejects(collect(fields([Buffer.from('A')])), /NUL/)
  await assert.rejects(collect(parseLog([encoded([...header,'R090','a'])])), /中途/)
  await assert.rejects(collect(parseLog([encoded([...header,'X','a'])])), /变更类型/)
  await assert.rejects(collect(parseLog([encoded(['','ZZ','1',''])])), /提交记录/)
})
test('rename chain follows current names even across excluded bulk moves', () => {
  const d = reduce([[ren('b','c')],[ren('a','b'),mod('z'),mod('x')],[mod('a'),mod('peer')]], {maxFiles:2})
  assert.deepEqual(paths(d), [['c','peer'],['c']])
  assert.equal(d.stats.renames, 2)
  assert.equal(d.stats.wide, 1)
})
test('delete and re-add cuts off an older incarnation of the same name', () => {
  const d = reduce([[mod('a'),mod('new')],[{ status:'A', path:'a' }],
    [{status:'D',path:'a'}],[mod('a'),mod('old')]])
  assert.deepEqual(paths(d), [['old'],['a'],['a','new']])
  assert.equal(d.stats.inactive, 1)
})
test('deletion behind a rename drops the entire earlier history', () => {
  const d = reduce([[{status:'D',path:'x'}],[ren('y','x')],[mod('y'),mod('z')]])
  assert.deepEqual(paths(d), [['z']])
})
test('simultaneous path moves use aliases from the same tree', () => {
  const d = reduce([[ren('a','b'),ren('b','c')],[mod('a'),mod('x')],[mod('b'),mod('y')]])
  assert.deepEqual(paths(d), [['c','y'],['b','x'],['b','c']])
})
test('copy is a new identity and does not inherit source history', () => {
  const d = reduce([[{status:'C',from:'a',path:'b'}],[mod('a'),mod('x')]])
  assert.deepEqual(paths(d), [['a','x'],['b']])
})
test('ignore is matched against final names and respects directory boundaries', () => {
  const d = reduce([[ren('src/a','dist/a')],[mod('src/a'),mod('distance/a')]], {ignore:['dist']})
  assert.deepEqual(d.files, ['distance/a'])
  assert.equal(d.stats.inactive, 1)
})
test('single extra record detects the limit and never enters the index', () => {
  const d = reduce([[mod('first')],[mod('next')]], {limit:1})
  assert.equal(d.stats.scanned, 1)
  assert.equal(d.stats.limited, true)
  assert.deepEqual(d.files, ['first'])
})
test('over-budget pair expansion is rejected before creating an adjacency map', () => {
  const row = Array.from({length:64}, (_, i) => mod('p' + i))
  assert.throws(() => reduce(Array(600).fill(row), {maxFiles:64}), /预算/)
})
