// Traverse newest -> oldest. Aliases express which *current* file an older
// incarnation belongs to. A tombstone blocks accidental resurrection by name.
export function createHistory({ maxFiles = 24, limit = 2000, ignore = [] } = {}) {
  const aliases = new Map()
  const rows = []
  const names = new Set()
  const stats = {
    scanned: 0, initial: 0, wide: 0, empty: 0, inactive: 0,
    merges: 0, renames: 0, accepted: 0, limited: false
  }
  let pairs = 0
  const resolve = path => aliases.has(path) ? aliases.get(path) : path
  const include = path => path !== null && !ignore.some(prefix =>
    path === prefix || path.startsWith(prefix + '/'))

  function push({ hash, time, parents, changes }) {
    if (stats.scanned >= limit) {
      stats.limited = true
      return
    }
    stats.scanned++
    if (parents > 1) stats.merges++
    if (!parents) {
      // This includes the artificial root visible at a shallow boundary.
      stats.initial++
      return
    }
    if (!changes.length) {
      stats.empty++
      return
    }
    const wide = changes.length > maxFiles
    const touched = new Set()
    const retire = []
    const restore = []
    for (const { status, path, from } of changes) {
      const id = resolve(path)
      if (status !== 'D' && !wide && include(id)) touched.add(id)
      if (status === 'D' || status === 'A' || status === 'C') retire.push(path)
      if (status === 'R') {
        stats.renames++
        retire.push(path)
        restore.push([from, id])
      }
    }
    // Resolve all destinations before rewriting any source, even on big moves.
    for (const key of retire) aliases.set(key, null)
    for (const [from, id] of restore) aliases.set(from, id)
    if (wide) {
      stats.wide++
      return
    }
    if (!touched.size) {
      stats.inactive++
      return
    }
    pairs += touched.size * (touched.size - 1) / 2
    for (const path of touched) names.add(path)
    if (pairs > 1_200_000 || names.size > 65_535) {
      throw new Error('历史规模超出离线报告预算。请调小 --limit 或 --max-files，或用 --ignore 排除大目录。')
    }
    const date = new Date(time * 1000)
    if (!Number.isFinite(date.getTime())) throw new Error('提交日期无法解析。')
    rows.push({ id: hash.slice(0, 12), day: date.toISOString().slice(0, 10), paths: [...touched] })
    stats.accepted++
  }

  function finish(meta) {
    const files = [...names].sort()
    const ids = new Map(files.map((name, i) => [name, i]))
    const commits = rows.slice().reverse().map(({ id, day, paths }) => ({
      id, day, files: paths.map(p => ids.get(p)).sort((a, b) => a - b)
    }))
    return { schema: 1, ...meta, maxFiles, limit, stats: { ...stats }, files, commits }
  }
  return { push, finish }
}
