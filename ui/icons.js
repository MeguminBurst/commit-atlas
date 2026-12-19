const paths = {
  repo: 'M5 20V5c0-1.1.9-2 2-2h12v14H7a2 2 0 0 0 0 4h12v-4M9 6v5l2-1.5 2 1.5V6',
  map: 'M12 7v4m-7 5v-5h14v5M9 3h6v4H9zM2 16h6v5H2zm14 0h6v5h-6z',
  review: 'M9 5H6a2 2 0 0 0-2 2v13h16V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM9 14l2 2 4-5',
  chart: 'M3 3v18h18M7 16v-4m6 4V5m6 11V9',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 17v-6h-1m1-4h.01',
  time: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  file: 'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4',
  branch: 'M6 3v12m12-6c0 8-10 4-12 7M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  calendar: 'M3 5h18v16H3zM3 10h18M7 3v4m10-4v4',
  tune: 'M3 7h3m4 0h11M3 17h10m4 0h4M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m7 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  down: 'm6 9 6 6 6-6', left: 'm15 18-6-6 6-6', right: 'm9 6 6 6-6 6',
  sort: 'M7 4v16m-4-4 4 4 4-4M13 5h8m-8 5h6m-6 5h4',
  search: 'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0m-2 6 5 5',
  plus: 'M5 12h14M12 5v14', close: 'm6 6 12 12M6 18 18 6', check: 'm4 12 5 5L20 6',
  code: 'm8 7-5 5 5 5m8-10 5 5-5 5M14 4l-4 16',
  test: 'M8 3h8m-6 0v7l-6 9 1 2h14l1-2-6-9V3m-6 11h8',
  css: 'm10 3-4 18M18 3l-4 18M4 8h17M3 16h17',
  target: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  commit: 'M1 12h6m10 0h6M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  copy: 'M9 8h11v13H9zM5 16H3V3h11v2',
  tag: 'M3 4h9l9 9-8 8-10-10zM8 8h.01',
  link: 'M10 13a4.5 4.5 0 0 0 7 .5l3-3a4.6 4.6 0 0 0-6.5-6.5l-1.7 1.8M14 11a4.5 4.5 0 0 0-7-.5l-3 3A4.6 4.6 0 0 0 10.5 20l1.7-1.8',
  shield: 'M12 2 4 5v6c0 5 4 9 8 11 4-2 8-6 8-11V5zM8 12l3 3 5-6'
}
function icon(name, size = 17) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
}
function fileIcon(path) {
  let glyph
  let type
  if (/\.(test|spec)\.|(^|\/)tests?\//.test(path)) {
    type = 'test'
    glyph = icon('test', 16)
  } else if (/\.tsx?$/.test(path)) {
    type = path.endsWith('tsx') ? 'tsx' : 'ts'
    glyph = type.toUpperCase()
  } else if (/\.(css|scss|less)$/.test(path)) {
    type = 'css'
    glyph = icon('css', 15)
  } else if (/\.(js|jsx|mjs|cjs|json)$/.test(path)) {
    type = 'js'
    glyph = path.endsWith('json') ? '{ }' : 'JS'
  } else if (/\.(md|txt|rst)$/.test(path)) {
    type = 'doc'
    glyph = icon('file', 15)
  } else {
    type = 'other'
    glyph = icon('code', 16)
  }
  return `<span aria-hidden="true" class="ft ${type}">${glyph}</span>`
}
