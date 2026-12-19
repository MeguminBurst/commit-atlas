// Shared by the Node CLI and the standalone browser report. File IDs are
// lexicographically sorted, making tie-breaking stable across locales.
export function windowed(commits, days) {
  if (!days || !commits.length) return commits
  let latest = ''
  for (const row of commits) if (row.day > latest) latest = row.day
  const cutoff = new Date(Date.parse(latest) - (days - 1) * 86400000).toISOString().slice(0, 10)
  return commits.filter(row => row.day >= cutoff)
}

function compare(a, b) {
  return b.score - a.score || b.shared - a.shared || a.target - b.target || a.source - b.source
}

export function indexHistory(data, commits = data.commits, support = 3) {
  const counts = new Uint32Array(data.files.length)
  const peers = new Map()
  const postings = new Map()
  for (const row of commits) {
    const files = row.files
    for (const source of files) {
      counts[source]++
      if (files.length === 1) continue
      if (!peers.has(source)) {
        peers.set(source, new Map())
        postings.set(source, [])
      }
      postings.get(source).push(row)
      const adjacent = peers.get(source)
      for (const target of files) {
        if (target !== source) adjacent.set(target, (adjacent.get(target) || 0) + 1)
      }
    }
  }

  const degree = new Uint32Array(counts.length)
  let links = 0
  for (const [source, next] of peers) {
    for (const [target, freq] of next) {
      if (freq < support) next.delete(target)
    }
    degree[source] = next.size
    links += next.size
  }
  const active = data.files.map((_, id) => id).filter(i => counts[i])
    .sort((a, b) => counts[b] - counts[a] || a - b)

  function rank(source) {
    const results = []
    for (const [target, shared] of peers.get(source) || []) {
      const rate = shared / counts[source]
      const baseline = counts[target] / commits.length
      // Cosine similarity with a saturating evidence factor. Percentages
      // displayed in the product are observed frequencies, not this score.
      const score = (shared / Math.sqrt(counts[source] * counts[target])) * (shared / (shared + 2))
      results.push({ source, target, shared, rate, baseline, lift: rate / baseline, score })
    }
    return results.sort(compare)
  }
  function evidence(source, target, limit = 5) {
    const found = []
    const [short, other] = counts[source] < counts[target] ? [source, target] : [target, source]
    const list = postings.get(short) || []
    for (let i = list.length - 1; i >= 0 && found.length < limit; i--) {
      if (list[i].files.includes(other)) found.push(list[i])
    }
    return found
  }
  return { counts, active, degree, links: links / 2, rank, evidence, commits, support }
}

// A checklist is a union of peers. Keep each candidate's strongest single
// explanation and list all triggering sources. Never recommend a selected file.
export function review(index, sources) {
  const selected = new Set(sources)
  const best = new Map()
  for (const source of selected) {
    for (const edge of index.rank(source)) {
      if (selected.has(edge.target)) continue
      const prior = best.get(edge.target)
      if (!prior) best.set(edge.target, { ...edge, via: [source] })
      else {
        prior.via.push(source)
        if (compare(edge, prior) < 0) Object.assign(prior, edge)
      }
    }
  }
  return [...best.values()].sort(compare)
}

// One frozen chronological split. Every changed file is a separate prompt;
// cold starts stay in the denominator. No tuning on the withheld commits.
export function replay(data, commits = data.commits, support = 3) {
  if (commits.length < 10) return null
  const cut = Math.floor(commits.length * 0.8)
  const earlier = commits.slice(0, cut)
  const later = commits.slice(cut)
  const train = indexHistory(data, earlier, support)
  const cache = new Map()
  const result = {
    train: earlier.length, test: later.length, prompts: 0, hits: 0,
    baselineHits: 0, filledHits: 0, baselineOnCovered: 0,
    covered: 0, cold: 0, singles: 0, singleHints: 0, filledSingleHints: 0,
    suggested: 0, filledSuggested: 0, examples: []
  }
  for (const row of later) {
    for (const source of row.files) {
      if (!cache.has(source)) {
        const guess = train.rank(source).slice(0, 3).map(e => e.target)
        const popular = train.active.slice(0, 4).filter(id => id !== source).slice(0, 3)
        // An experiment only. Never claim that a popularity fallback is
        // supported by co-change evidence in the actual review checklist.
        const filled = [...new Set([...guess, ...popular])].slice(0, 3)
        cache.set(source, { guess, popular, filled })
      }
      const { guess, popular, filled } = cache.get(source)
      if (row.files.length === 1) {
        result.singles++
        if (guess.length) result.singleHints++
        if (filled.length) result.filledSingleHints++
        continue
      }
      result.prompts++
      result.suggested += guess.length
      result.filledSuggested += filled.length
      if (!train.counts[source]) result.cold++
      if (guess.length) result.covered++
      const hit = guess.some(id => row.files.includes(id))
      if (hit) result.hits++
      if (popular.some(id => row.files.includes(id))) {
        result.baselineHits++
        if (guess.length) result.baselineOnCovered++
      }
      if (filled.some(id => row.files.includes(id))) result.filledHits++
      if ((result.examples.length < 4 && !result.examples.some(x => x.id === row.id)) ||
          (!hit && !result.examples.some(x => !x.hit))) {
        result.examples.push({ id: row.id, source, guess, actual: row.files.filter(i => i !== source), hit })
      }
    }
  }
  return result
}

export function summary(data, index, sources, unknown = []) {
  const name = id => data.files[id]
  return {
    schema: 1, name: data.name, head: data.head, demo: data.demo,
    shallow: data.shallow, warned: data.warned, stats: data.stats, maxFiles: data.maxFiles,
    minSupport: index.support, fileCount: index.active.length, pairCount: index.links,
    selected: sources.map(name), unknown,
    recommendations: review(index, sources).map(edge => ({
      ...edge, source: name(edge.source), target: name(edge.target), via: edge.via.map(name),
      sourceCount: index.counts[edge.source], targetCount: index.counts[edge.target],
      evidence: index.evidence(edge.source, edge.target, 3).map(r => ({ id: r.id, day: r.day }))
    }))
  }
}
