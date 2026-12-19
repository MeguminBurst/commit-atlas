// Put the HTML buttons and SVG endpoints in the same percentage coordinate
// system. Labels stay crisp when the diagram resizes. Six peers per page.
function diagram(center, edges, selected, names, fmt) {
  const north = [50, 11], ne = [81, 29], se = [81, 71], south = [50, 89],
    sw = [19, 71], nw = [19, 29]
  const layouts = [
    [], [north], [north, south], [north, se, sw],
    [nw, ne, se, sw], [north, ne, se, sw, nw], [north, ne, se, south, sw, nw]
  ]
  const coords = layouts[edges.length]
  const label = id => fmt.esc(names[id].split('/').pop())
  // Monorepos often have several package.json files on the same page.
  const visible = [center, ...edges.map(e => e.target)]
  function caption(id) {
    const others = visible.filter(i => i !== id && label(i) === label(id))
    if (!others.length) return `<bdi>${label(id)}</bdi>`
    const parents = names[id].split('/').slice(0,-1)
    let n = 1
    while (n < parents.length && others.some(i =>
      names[i].split('/').slice(-n-1,-1).join('/') === parents.slice(-n).join('/'))) n++
    const path = parents.slice(-n).join('/') || '根目录'
    return `<span class="node-caption"><bdi>${label(id)}</bdi><bdi>${fmt.esc(path)}</bdi></span>`
  }
  let lines = '', nodes = ''
  edges.forEach((e, i) => {
    const [x, y] = coords[i]
    const active = selected === e.target
    const stroke = active ? '#6354db' : '#b5bbe2'
    lines += `<path d="M500 300 L${x * 10} ${y * 6}" stroke="${stroke}"
      stroke-width="${active ? 3.4 : (1.2 + e.rate * 1.8)}" vector-effect="non-scaling-stroke"/>`
    nodes += `<button type="button" class="node leaf${active ? ' chosen' : ''}" data-act="peer" data-id="${e.target}"
        style="left:${x}%;top:${y}%" aria-pressed="${active}" title="${fmt.esc(names[e.target])} · 同改 ${e.shared} 次">
        ${fileIcon(names[e.target])}${caption(e.target)}
      </button>
      <span class="edge-value${active ? ' highlighted' : ''}"
        style="left:${(50 + x) / 2}%;top:${(50 + y) / 2}%">${fmt.pct(e.rate)}</span>`
  })
  return `<div class="diagram">
    <svg class="wires" aria-hidden="true" viewBox="0 0 1000 600" preserveAspectRatio="none" fill="none">
      <ellipse cx="500" cy="300" rx="360" ry="235" stroke="#dedff2" stroke-dasharray="4 6" vector-effect="non-scaling-stroke"/>
      <ellipse cx="500" cy="300" rx="210" ry="132" stroke="#e7e7f4" vector-effect="non-scaling-stroke"/>
      ${lines}
    </svg>
    ${nodes}
    <div class="node hub" title="${fmt.esc(names[center])}">${icon('target', 17)}${caption(center)}</div>
  </div>`
}
