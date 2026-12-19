# Commit Atlas

Find the files that often change alongside the ones you are reviewing. Start from staged changes or explicit repository-relative paths. Open the generated HTML locally to inspect supporting commits, compare directional rates and export a Markdown checklist. The interactive UI and CLI messages are in Simplified Chinese.

## Quick start

Run from the source root with Node 22+ and a recent Git. The synthetic demo does not require Git. No runtime dependencies, hosted service or API key.

```sh
node bin/commit-atlas.js --demo -o example.html
node bin/commit-atlas.js ../my-repo --staged -o review.html
node bin/commit-atlas.js ../my-repo --review src/editor.ts --format json
node bin/commit-atlas.js ../my-repo --backtest --limit 500
npm test
```

- **关联地图** explores links. Click a peer for evidence. Switch the center with **以此为中心**.
- **加入评审** marks an input file. **评审清单** lists related files outside your selection. **导出 Markdown** saves your checked items. State is in memory only.
- **历史回测** compares three strategies on a frozen first-parent split. The fallback experiment does not change the evidence-only checklist.

A commit counts once against its first parent. By default the CLI scans up to 2,000 commits, skips changes above 24 files and requires at least 3 shared commits. Use `--limit`, `--max-files`, `--min-support` and repeatable `--ignore` to adjust the scope. Rename tracking depends on Git's similarity detection.

Co-change is a review cue. It does not establish a code dependency. On three public snapshots, evidence-only suggestions trailed a simple popularity baseline on overall hit rate. See [raw counts](results.json) and [evaluation notes](BACKTEST.md).

Generated reports include file paths, UTC dates, short revision IDs and any explicit review paths. Only share them with the intended audience. The repository contains no private project data. Licensed under [MIT](../LICENSE).
