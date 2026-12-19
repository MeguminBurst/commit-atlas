import { createHash } from 'node:crypto'
import { createHistory } from './history.js'

// Entirely synthetic. The same history reducer is used in both modes.
export function demoHistory(options = {}) {
  const history = createHistory(options)
  let state = 87543
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296)
  const pick = items => items[Math.floor(random() * items.length)]
  const editor = 'src/editor/Editor.tsx'
  const previous = 'src/editor/Draft.tsx'
  const feature = [
    [editor, 'src/editor/useEditor.ts', 'test/Editor.test.tsx', 'src/editor/Toolbar.tsx',
      'src/editor/editor.css', 'src/format/markdown.ts', 'src/editor/commands.ts', 'src/editor/selection.ts'],
    ['src/sync/queue.ts', 'src/sync/transport.ts', 'test/sync.test.ts',
      'src/sync/conflicts.ts', 'src/storage/cache.ts', 'src/sync/status.ts'],
    ['src/search/index.ts', 'src/search/tokenize.ts', 'test/search.test.ts',
      'src/search/SearchBox.tsx', 'src/search/highlight.ts', 'src/search/rank.ts'],
    ['src/notes/NoteList.tsx', 'src/notes/NoteItem.tsx', 'src/notes/sidebar.css',
      'src/notes/tags.ts', 'test/notes.test.ts', 'src/notes/sort.ts'],
    ['src/storage/store.ts', 'src/storage/schema.ts', 'test/storage.test.ts',
      'src/storage/migrate.ts', 'src/storage/cache.ts', 'src/storage/backup.ts'],
    ['src/theme/tokens.css', 'src/theme/theme.ts', 'src/theme/dark.css',
      'src/theme/ThemePicker.tsx', 'src/theme/light.css'],
    ['src/format/markdown.ts', 'src/format/links.ts', 'test/format.test.ts',
      'src/format/export.ts', 'src/format/parser.ts'],
    ['src/settings/Panel.tsx', 'src/settings/defaults.ts', 'src/settings/hotkeys.ts',
      'src/settings/keymap.ts', 'test/settings.test.ts']
  ]
  const extra = ['README.md', 'docs/shortcuts.md', 'src/App.tsx', 'src/types.ts',
    'src/i18n/en.json', 'src/i18n/zh.json', 'src/router.ts', 'package.json']
  const all = [...new Set([...feature.flat(), ...extra])]
  const id = i => createHash('sha256').update('paper-notes/demo/v1/' + i).digest('hex')
  const count = 480
  for (let i = count; i >= 0; i--) {
    const group = feature[pick([0, 0, 0, 1, 1, 2, 3, 4, 4, 5, 6, 7])]
    const files = new Set()
    if (random() < 0.22) files.add(pick(all))
    else {
      group.forEach((file, j) => {
        const prob = [0.84, 0.65, 0.54, 0.39, 0.31, 0.29, 0.23, 0.15][j]
        if (random() < prob) files.add(file)
      })
      if (random() < 0.24) files.add(pick(extra))
      if (random() < 0.16) files.add(pick(pick(feature)))
      if (i > 380 && random() < 0.3) files.add(pick(feature[2]))
    }
    if (!files.size) files.add(pick(all))
    const paths = i % 41 === 0 ? all : [...files]
    let changes = paths.map(p => ({ status: i ? 'M' : 'A', path: i < 211 && p === editor ? previous : p }))
    if (i === 211) changes = [{ status: 'R', path: editor, from: previous }]
    if (i === 127) changes = []
    history.push({
      hash: id(i), time: Date.UTC(2025, 7, 1) / 1000 + i * 32200,
      parents: i ? (i % 13 ? 1 : 2) : 0, changes
    })
  }
  return history.finish({ name: 'paper-notes', head: id(count).slice(0, 12), demo: true,
    shallow: false, warned: false })
}
