import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { basename, resolve } from 'node:path'
import { createHistory } from './history.js'

const exec = promisify(execFile)
const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0',
  GIT_NO_LAZY_FETCH: '1', GIT_PAGER: 'cat', LC_ALL: 'C' }
// The positional directory, not the calling shell's worktree, selects the repo.
for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_PREFIX']) {
  delete env[key]
}
const base = ['--no-pager', '-c', 'log.showSignature=false', '-c', 'diff.renameLimit=200',
  '-c', 'core.fsmonitor=false', '-c', 'color.ui=false']
const diff = ['--no-ext-diff', '--no-textconv', '--find-renames=50%', '--name-status', '-z']
const opts = cwd => ({ cwd, env, windowsHide: true })

function gitError(error) {
  if (error.code === 'ENOENT') return new Error('找不到 Git 或指定目录。请检查 git --version 和仓库路径。')
  const reason = (error.stderr || error.message || '未知错误').trim().slice(0, 700)
  return new Error(`Git 读取失败，请检查仓库、访问权限及 HEAD 是否有提交。\n${reason}`)
}
async function readLine(cwd, ...args) {
  try {
    const { stdout } = await exec('git', [...base, ...args], opts(cwd))
    return stdout.replace(/\r?\n$/, '')
  } catch (error) {
    throw gitError(error)
  }
}

// Decode only complete NUL fields. Newlines, tabs, leading spaces and split
// multi-byte characters are all valid inside Git paths.
export async function* fields(chunks) {
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  let tail = Buffer.alloc(0)
  let bytes = 0
  for await (const chunk of chunks) {
    bytes += chunk.length
    if (bytes > 96 * 1024 * 1024) throw new Error('Git 元数据超过 96 MiB，请减小 --limit。')
    const buf = tail.length ? Buffer.concat([tail, chunk]) : chunk
    let start = 0
    let end
    while ((end = buf.indexOf(0, start)) !== -1) {
      let token
      try {
        token = decoder.decode(buf.subarray(start, end))
      } catch {
        throw new Error('检测到非 UTF-8 的 Git 路径。为避免合并不同文件，已停止分析。')
      }
      yield token
      start = end + 1
    }
    tail = buf.subarray(start)
    if (tail.length > 1024 * 1024) throw new Error('Git 元数据字段异常过长。')
  }
  if (tail.length) throw new Error('Git 输出不完整，末尾缺少 NUL 分隔符。')
}

async function next(it) {
  const field = await it.next()
  if (field.done) throw new Error('Git 输出在记录中途结束。')
  return field.value
}

async function change(token, it) {
  if (!/^\r?\n?(?:[ADMT]|[RC]\d{1,3})$/.test(token)) {
    throw new Error('无法识别 Git 变更类型。请检查暂存区是否有未解决的冲突。')
  }
  const status = token.trim()[0]
  const from = /[RC]/.test(status) ? await next(it) : undefined
  const path = await next(it)
  if (!path || from === '') throw new Error('Git 返回了空路径。')
  return { status, path, from }
}

export async function* parseLog(chunks) {
  const it = fields(chunks)
  let record
  for await (const token of it) {
    if (token === '') {
      if (record) yield record
      const hash = await next(it)
      const timestamp = await next(it)
      const parents = await next(it)
      if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(hash) || !/^-?\d+$/.test(timestamp)) {
        throw new Error('无法识别 Git 提交记录。')
      }
      record = { hash, time: Number(timestamp), parents: parents ? parents.split(' ').length : 0, changes: [] }
    } else {
      if (!record) throw new Error('Git 记录缺少提交头。')
      record.changes.push(await change(token, it))
    }
  }
  if (record) yield record
}

async function streamGit(root, args, consume) {
  const child = spawn('git', [...base, ...args], { ...opts(root), stdio: ['ignore', 'pipe', 'pipe'] })
  let stderr = ''
  child.stderr.on('data', buf => {
    if (stderr.length < 1500) stderr += buf.toString()
  })
  const done = new Promise(resolve => {
    child.on('error', error => resolve({ error }))
    child.on('close', code => resolve({ code }))
  })
  try {
    await consume(child.stdout)
  } catch (e) {
    child.kill()
    await done
    throw e
  }
  const { code, error } = await done
  if (error || code !== 0) throw gitError(error || { stderr })
  return stderr.trim().length > 0
}

export async function readRepository(dir, options = {}) {
  const root = await readLine(resolve(dir), 'rev-parse', '--show-toplevel')
  const head = await readLine(root, 'rev-parse', '--verify', 'HEAD^{commit}')
  const shallow = await readLine(root, 'rev-parse', '--is-shallow-repository') === 'true'
  const history = createHistory(options)
  // Pin both log and index comparisons to the same snapshot.
  const warned = await streamGit(root, ['log', '--first-parent', '--diff-merges=first-parent',
    '--root', '--no-notes', '--no-decorate', '--no-show-signature', ...diff,
    '--format=%x00%H%x00%ct%x00%P', `--max-count=${(options.limit ?? 2000) + 1}`, head, '--'],
  async chunks => {
    for await (const record of parseLog(chunks)) history.push(record)
  })
  const staged = []
  if (options.staged) {
    await streamGit(root, ['diff', '--cached', ...diff, head, '--'], async chunks => {
      const it = fields(chunks)
      for await (const token of it) {
        const { status, path, from } = await change(token, it)
        // A staged rename still lives at its old name in HEAD.
        staged.push(status === 'R' ? from : path)
      }
    })
  }
  const data = history.finish({
    name: basename(root) || 'repository', head: head.slice(0, 12), demo: false, shallow, warned
  })
  return { data, staged }
}
