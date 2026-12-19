import { parseArgs, stripVTControlCharacters } from 'node:util'
import { readFileSync } from 'node:fs'
import { writeFile, lstat } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
import { readRepository } from './git.js'
import { demoHistory } from './demo.js'
import { indexHistory, replay, summary } from './analysis.js'
import { renderReport } from './report.js'

const help = `Commit Atlas · Git 文件关联分析
  commit-atlas [仓库目录] [选项]

  --demo                 分析内置虚构项目，无需 Git
  --out, -o 文件         输出 .html 或 .json，默认在终端显示建议
  --format 格式          text、html 或 json，省略时从扩展名推断
  --review 文件          标记本次变更，仓库根目录相对路径，可重复
  --staged               读取暂存区路径，与 --review 合并
  --backtest             输出历史回测指标，HTML 报告默认含回测
  --limit 数量           沿第一父提交最多扫描 2000 条，范围 1..10000
  --max-files 数量       超过此文件数的提交不计入关联，默认 24，范围 2..64
  --min-support 数量     至少共同变更几次，默认 3，范围 1..10000
  --ignore 路径          排除指定文件或目录，可重复，不匹配通配符
  --force                允许覆盖已有普通文件
  --help, -h             查看本帮助
  --version, -v          输出版本

示例
  commit-atlas --demo -o atlas-demo.html
  commit-atlas . --staged --format json
  commit-atlas . --backtest --limit 500
  commit-atlas . --review src/editor.ts --ignore dist -o atlas.html
`

const clean = s => stripVTControlCharacters(s).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,
  c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))

function number(value, key, min, max) {
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) {
    throw new Error(`--${key} 必须是 ${min} 到 ${max} 的整数。`)
  }
  return Number(value)
}
function relativePath(value) {
  const path = (process.platform === 'win32' ? value.replaceAll('\\', '/') : value)
    .replace(/^(\.\/)+/, '').replace(/\/+$/, '')
  if (!path || path.startsWith('/') || /^[A-Za-z]:\//.test(path) || path.split('/').some(p => !p || p === '..' || p === '.')) {
    throw new Error(`请提供相对仓库根目录的路径：${value}`)
  }
  return path
}

export function optionsFor(args) {
  const { positionals, values: v } = parseArgs({ args, allowPositionals: true, options: {
    help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
    demo: { type: 'boolean' }, staged: { type: 'boolean' }, force: { type: 'boolean' },
    backtest: { type: 'boolean' },
    format: { type: 'string' }, out: { type: 'string', short: 'o' },
    limit: { type: 'string', default: '2000' }, 'max-files': { type: 'string', default: '24' },
    'min-support': { type: 'string', default: '3' },
    ignore: { type: 'string', multiple: true, default: [] },
    review: { type: 'string', multiple: true, default: [] }
  } })
  if (v.help || v.version) return v
  if (positionals.length > 1 || (v.demo && (positionals.length || v.staged))) {
    throw new Error('只接受一个仓库目录。--demo 不能与仓库目录或 --staged 同用。')
  }
  if (v.backtest && (v.review.length || v.staged)) {
    throw new Error('--backtest 评估整段历史，请单独运行 --staged 或 --review。')
  }
  const ext = extname(v.out || '').toLowerCase()
  const format = v.format ?? (ext === '.html' ? 'html' : ext === '.json' ? 'json' : 'text')
  if (!['html', 'json', 'text'].includes(format)) throw new Error('--format 仅支持 html、json、text。')
  if (v.out !== undefined && !v.out) throw new Error('--out 需要一个文件名。')
  return {
    dir: positionals[0] || '.', demo: v.demo, force: v.force, staged: v.staged, backtest: v.backtest, format, out: v.out,
    limit: number(v.limit, 'limit', 1, 10000), maxFiles: number(v['max-files'], 'max-files', 2, 64),
    minSupport: number(v['min-support'], 'min-support', 1, 10000),
    ignore: v.ignore.map(relativePath), review: v.review.map(relativePath)
  }
}

function asText(s) {
  const lines = [
    `Commit Atlas · ${clean(s.name)}  ${s.demo ? '[模拟数据]' : s.head}`,
    `${s.stats.accepted} 次有效提交 / ${s.fileCount} 个文件 / ${s.pairCount} 组关联 / 跳过 ${s.stats.wide} 次大批量改动`
  ]
  if (s.shallow || s.stats.limited) lines.push('仅分析可见的部分历史。')
  if (s.warned) lines.push('Git 返回警告，部分重命名可能无法追踪。')
  if ('backtest' in s) {
    const r = s.backtest
    if (!r) lines.push('至少需要 10 次有效提交才能回测。')
    else {
      const stat = n => r.prompts ? `${n}/${r.prompts}（${(n * 100 / r.prompts).toFixed(1)}%）` : '无多文件提问'
      lines.push(`训练 ${r.train} 次 / 验证 ${r.test} 次 / 同改阈值 ${s.minSupport} 次`,
        '同改命中 ' + stat(r.hits), '高频基线 ' + stat(r.baselineHits),
        '高频补齐实验 ' + stat(r.filledHits), '同改建议覆盖 ' + stat(r.covered),
        `单文件提交 ${r.singles} 次，同改提示 ${r.singleHints} 次，补齐后提示 ${r.filledSingleHints} 次`)
    }
    return lines.join('\n') + '\n'
  }
  if (s.unknown.length) lines.push('无可用历史：' + s.unknown.map(clean).join('、'))
  if (s.selected.length) lines.push('以这些文件为起点：' + s.selected.map(clean).join('、'))
  for (const edge of s.recommendations.slice(0, 10)) {
    lines.push(`  ${clean(edge.target)}  ←  ${clean(edge.source)}  ${edge.shared}/${edge.sourceCount} 次同改 (${(edge.rate * 100).toFixed(1)}%)`)
  }
  if (!s.recommendations.length) lines.push('当前条件下没有可推荐的关联文件。')
  if (s.recommendations.length > 10) lines.push('仅列出前 10 项。使用 --format json 查看全部。')
  return lines.join('\n') + '\n'
}

async function writeOutput(path, body, force) {
  try {
    if (force) {
      const old = await lstat(path).catch(e => { if (e.code !== 'ENOENT') throw e })
      if (old && (!old.isFile() || old.nlink > 1)) throw new Error('拒绝覆盖链接或非普通文件。')
    }
    await writeFile(path, body, { encoding: 'utf8', flag: force ? 'w' : 'wx' })
  } catch (e) {
    if (e.code === 'EEXIST') throw new Error('输出文件已存在，请指定其他文件名或使用 --force。')
    throw e
  }
}

export async function run(args) {
  const o = optionsFor(args)
  if (o.help) return help
  if (o.version) return JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version + '\n'
  const { data, staged } = o.demo
    ? { data: demoHistory(o), staged: [] } : await readRepository(o.dir, o)
  const paths = [...new Set([...o.review, ...staged])].filter(path =>
    !o.ignore.some(prefix => path === prefix || path.startsWith(prefix + '/')))
  const explicit = Boolean(o.staged || o.review.length)
  const ids = new Map(data.files.map((p, i) => [p, i]))
  const unknown = paths.filter(p => !ids.has(p))
  const selected = paths.filter(p => ids.has(p)).map(p => ids.get(p))
  let body
  if (o.format === 'html') {
    body = renderReport(data, { selected, unknown, minSupport: o.minSupport, explicit, backtest: o.backtest })
  } else {
    const index = indexHistory(data, data.commits, o.minSupport)
    if (!o.backtest && !explicit && index.active.length) selected.push(index.active.find(i => index.degree[i]) ?? index.active[0])
    const result = summary(data, index, selected, unknown)
    if (o.backtest) {
      const metrics = replay(data, data.commits, o.minSupport)
      if (metrics) delete metrics.examples
      result.backtest = metrics
    }
    body = o.format === 'json' ? JSON.stringify(result, null, 2) + '\n' : asText(result)
  }
  if (!o.out) return body
  await writeOutput(o.out, body, o.force)
  return `已生成 ${clean(resolve(o.out))}（${data.stats.accepted} 次有效提交${data.demo ? '，模拟数据' : ''}）\n`
}

export const errorText = error => String(error.message).split('\n').map(clean).join('\n')
