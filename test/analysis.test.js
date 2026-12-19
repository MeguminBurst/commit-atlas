import test from 'node:test'
import assert from 'node:assert/strict'
import { indexHistory, review, replay, windowed, summary } from '../src/analysis.js'
import { demoHistory } from '../src/demo.js'

function sample(rows, size = 6) {
  return { files: Array.from({length:size}, (_,i) => 'f'+i),
    commits: rows.map((files,i) => ({id:String(i),day:'2026-01-01',files})) }
}
const data = sample([[0,1],[0,1],[0,1],[0],[0,2],[2],[3]])
test('directional rates, lift, support and symmetric score have distinct meanings', () => {
  const h = indexHistory(data)
  const ab = h.rank(0)[0]
  const ba = h.rank(1)[0]
  assert.equal(ab.shared, 3)
  assert.equal(ab.rate, 3/5)
  assert.equal(ba.rate, 1)
  assert.equal(ab.baseline, 3/7)
  assert.equal(ab.lift, (3/5)/(3/7))
  assert.equal(ab.score, 3/Math.sqrt(15) * (3/5))
  assert.equal(ab.score, ba.score)
  assert.equal(h.links, 1)
  assert.equal(h.degree[2], 0)
  assert.deepEqual(h.active, [0,1,2,3])
  assert.deepEqual(h.evidence(1,0,2).map(e=>e.id), ['2','1'])
})
test('exact ties sort by file ID and all choices with evidence remain visible', () => {
  const d = sample([[0,1,2],[0,2],[0,1]])
  assert.deepEqual(indexHistory(d,d.commits,2).rank(0).map(e => e.target), [1,2])
})
test('multi-selection deduplicates candidates and exposes the strongest source', () => {
  const d = sample([[0,1,2],[0,1],[0,1],[2],[2,3]])
  const h = indexHistory(d,d.commits,1)
  const list = review(h,[2,0,2])
  assert.deepEqual(list.map(r=>r.target),[1,3])
  assert.equal(list[0].source,0)
  assert.deepEqual(list[0].via,[2,0])
  assert.deepEqual(review(h,[]),[])
  assert.equal(summary(d,h,[2,0]).recommendations[0].evidence.length,3)
})
test('latest UTC day anchors the window even with out-of-order timestamps', () => {
  const rows = ['2024-02-29','2024-01-31','2024-01-30'].map(day => ({day}))
  assert.deepEqual(windowed(rows,30), rows.slice(0,2))
  assert.deepEqual(windowed(rows,1), rows.slice(0,1))
  assert.equal(windowed(rows,0),rows)
})
test('fixed split does not train on later prompts and counts cold starts', () => {
  const d = sample([...Array(8).fill([0,1]),[0,2],[0,2]])
  const r = replay(d,d.commits,1)
  assert.equal(r.train,8)
  assert.equal(r.prompts,4)
  assert.equal(r.hits,0)
  assert.equal(r.cold,2)
  assert.equal(r.covered,2)
  assert.equal(r.filledHits,2)
  assert.equal(r.baselineHits,2)
  assert.equal(r.baselineOnCovered,0)
  assert.equal(r.suggested,2)
  assert.equal(r.filledSuggested,6)
})
test('popular and hybrid exclude source, including at a one-file boundary', () => {
  const d = sample([...Array(8).fill([0]),[0],[0,1]])
  const r = replay(d)
  assert.equal(r.prompts,2)
  assert.equal(r.singles,1)
  assert.equal(r.filledSingleHints,0)
  assert.equal(r.filledHits,1)
})
test('single changes contribute to prompt burden, never to the multi-file hit rate', () => {
  const d = sample([...Array(8).fill([0,1]),[0],[3]])
  const r = replay(d)
  assert.equal(r.singleHints,1)
  assert.equal(r.filledSingleHints,2)
  assert.equal(r.prompts,0)
  assert.equal(r.singles,2)
  assert.equal(replay(sample([[1]])),null)
})
test('generated data and the public example stay reproducible', () => {
  const d = demoHistory()
  assert.deepEqual(d, demoHistory())
  assert.equal(d.demo,true)
  assert.equal(d.stats.accepted,468)
  const h = indexHistory(d)
  assert.equal(h.links,129)
  assert.equal(d.files[h.active[0]],'src/editor/Editor.tsx')
  assert.equal(h.rank(h.active[0])[0].shared,58)
  assert.equal(h.counts[h.active[0]],80)
  assert.equal(replay(d).hits,173)
})
test('seeded property test compares the index to brute-force counting', () => {
  let x = 73
  const random = () => ((x = (Math.imul(1664525,x) + 1013904223) >>> 0) / 2**32)
  for (let t=0; t<60; t++) {
    const d = sample(Array.from({length:40}, () => {
      const files = [0,1,2,3,4,5].filter(() => random() < .32)
      return files.length ? files : [1]
    }))
    const minimum = 1 + Math.floor(random()*6)
    const h = indexHistory(d, d.commits, minimum)
    for (let i=0; i<6; i++) {
      const adjacent = h.rank(i)
      assert.equal(adjacent.length,h.degree[i])
      for (let j=0; j<6; j++) {
        if (i === j) continue
        const count = d.commits.filter(r=> r.files.includes(i) && r.files.includes(j)).length
        const edge = adjacent.find(e=>e.target===j)
        assert.equal(edge?.shared, count >= minimum ? count : undefined)
        assert.equal(h.evidence(i,j,Infinity).length,count)
      }
    }
    const result = replay(d,d.commits,minimum)
    assert.ok(result.hits <= result.covered && result.hits <= result.filledHits)
    assert.ok(result.filledHits <= result.prompts)
    assert.ok(result.filledSuggested <= result.prompts*3)
  }
})
