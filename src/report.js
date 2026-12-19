import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const asset = path => readFileSync(new URL(path, import.meta.url), 'utf8')

export function renderReport(data, initial = {}) {
  // The pure analysis module is shared byte-for-byte with the CLI.
  const script = [
    asset('analysis.js'), asset('../ui/icons.js'), asset('../ui/graph.js'), asset('../ui/app.js'),
    "const report = JSON.parse(document.getElementById('payload').textContent);",
    'mount(report.data, report.initial, { windowed, indexHistory, replay, review });'
  ].join('\n').replace(/\r\n?/g, '\n')
  const digest = createHash('sha256').update(script).digest('base64')
  const payload = JSON.stringify({ data, initial }).replaceAll('<', '\\u003c')
  // User-provided strings are confined to a non-executable JSON block.
  return asset('../ui/template.html')
    .replace('@@HASH@@', () => digest)
    .replace('@@CSS@@', () => asset('../ui/styles.css'))
    .replace('@@APP@@', () => script)
    .replace('@@DATA@@', () => payload)
}
