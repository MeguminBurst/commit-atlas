// Register all node:test suites in this process. Git subprocesses stay inside
// the fixtures, without a second layer of per-file test worker processes.
import { readdirSync } from 'node:fs'

const directory = new URL('../test/', import.meta.url)
const files = readdirSync(directory).filter(name => name.endsWith('.test.js')).sort()
if (!files.length) throw new Error('No test files found.')
for (const file of files) await import(new URL(file, directory))
