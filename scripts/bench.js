import { performance } from 'node:perf_hooks'
import { indexHistory, replay } from '../src/analysis.js'
import { renderReport } from '../src/report.js'
import { createHistory } from '../src/history.js'

// Measures aggregation, querying, replay and serialization. Excludes Git I/O.
function measure(size) {
  let seed = 0xC0FFEE
  const rnd = n => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) % n
  const a = performance.now()
  const history = createHistory({ limit: size })
  for (let i = 0; i < size; i++) {
    const folder = rnd(101)
    const changes = new Set()
    while (changes.size < 7) {
      const module = rnd(10) ? folder : rnd(101)
      changes.add(`pkg/${module}/file-${rnd(23)}.ts`)
    }
    history.push({ hash: i.toString(16).padStart(12,'0'), parents: 1, time: 1750000000 - i * 3600,
      changes: [...changes].map(path=>({status:'M',path})) })
  }
  const data = history.finish({name:'benchmark',demo:true,head:'synthetic'})
  const b = performance.now()
  const index = indexHistory(data)
  const c = performance.now()
  for (const id of index.active) index.rank(id)
  const d = performance.now()
  replay(data)
  const e = performance.now()
  const bytes = Buffer.byteLength(renderReport(data))
  const f = performance.now()
  return { commits:size, files:data.files.length, pairs:index.links, reduceMs: Math.round(b-a),
    indexMs: Math.round(c-b), rankAllMs: Math.round(d-c), replayMs: Math.round(e-d),
    htmlMs: Math.round(f-e), htmlKiB: Math.round(bytes/1024) }
}
console.log('Node ' + process.version + ' / ' + process.platform + ' / ' + process.arch + ' · synthetic, 7 files per commit')
console.table([measure(2000),measure(10000)])
