#!/usr/bin/env node
import { run, errorText } from '../src/cli.js'

try {
  process.stdout.write(await run(process.argv.slice(2)))
} catch (error) {
  process.stderr.write('Commit Atlas · ' + errorText(error) + '\n')
  process.exitCode = 1
}
