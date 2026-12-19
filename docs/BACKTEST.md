# 证据不足时，应不应该补满三条建议？

**评审清单只展示有同改证据的文件。** 高频补齐保留在「历史回测」页，方便直接比较增加覆盖率需要付出的代价。

## 固定实验口径

每个仓库从下表所链接的提交开始，沿第一父提交向前扫描 500 次。原始变更超过 24 个文件、没有父提交、空提交、过滤后没有可见文件的记录不参与。合并只与第一父提交比较。文件身份按快照的 HEAD 还原。所有仓库均使用最少同改 3 次的默认值。

按主线顺序把前 ⌊0.8 × 有效提交数⌋ 条冻结为训练集。余下记录仅用于回放。对验证集中每一次包含 k 个文件的提交，若 k ≥ 2，依次展示其中一个文件，生成 k 个提问。前三条建议中只要包含任一其他实际同改文件，就算这个提问命中。未见过的文件和没有建议的提问仍计入分母。单文件提交单独统计提示频率。

- **同改**按 [关联评分](DESIGN.md) 选择至多三个邻居。
- **高频**按训练集的文件修改次数选前三，排除当前输入。
- **补齐**先取同改推荐，不足三条时按高频顺序去重补足。没有为某个仓库单独修改阈值。

先观察 Pinia 和 Click 的结果，再提出补齐实验。规则固定后增加 Ky 作为额外对照。前两个仓库属于探索样本。三个仓库都不代表所有项目。

## 结果

| 快照 | 训练 / 验证提交 | 多文件提问 | 同改命中 | 高频命中 | 补齐命中 |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Pinia · f2077c78](https://github.com/vuejs/pinia/commit/f2077c78fa8825cb8a6e2e433c25783aedb91395) | 387 / 97 | 260 | 106 (40.8%) | 128 (49.2%) | 141 (54.2%) |
| [Click · 656c391b](https://github.com/pallets/click/commit/656c391b60c93f2cb052967f7e9c66a8d678900d) | 347 / 87 | 382 | 182 (47.6%) | 198 (51.8%) | 267 (69.9%) |
| [Ky · 1feef4d0](https://github.com/sindresorhus/ky/commit/1feef4d0774c3704a5bf1e36f3c9f4e10367b72a) | 380 / 96 | 441 | 271 (61.5%) | 327 (74.1%) | 318 (72.1%) |

| 仓库 | 同改能给出建议 | 训练期未见的提问 | 同改 / 补齐的平均条数¹ | 单文件提交收到提示的次数，同改 → 补齐 |
| --- | ---: | ---: | ---: | ---: |
| Pinia | 148 / 260 | 47 | 1.52 / 3.00 | 11 / 29 → 29 / 29 |
| Click | 225 / 382 | 79 | 1.70 / 3.00 | 12 / 18 → 18 / 18 |
| Ky | 367 / 441 | 56 | 2.48 / 3.00 | 8 / 8 → 8 / 8 |

¹ 平均条数以全部多文件提问为分母，包含零条建议的情形。逐项整数见 [results.json](results.json)。

## 这组数据如何影响设计

**默认同改策略在全体提问上的命中率三次都低于高频基线。** Pinia 有 112 次提问没有给出同改建议。仅看同改能回答的 148 次，默认策略命中 106 次，高频命中 93 次。这个条件比较可以解释覆盖差异，但排除了困难样本，不能代替全体结果。Ky 即使只看能回答的 367 次，同改的 271 次也低于高频的 280 次。

**补齐提高了建议数量。** 在 Pinia 上，同改建议总量为 396 条，补齐后为 780 条，多命中 35 次提问。原本没有其他同改文件的 29 次提交也都会出现提示。额外建议可能有价值，也可能造成干扰。这个回放没有记录人是否采纳了建议。

**不能把这组结果写成线上收益。** 把文件都归并到 HEAD，等于提前知道哪些文件最终存活。发布类提交会同时改动多个文件，在按提问计数时占比更高。同一个提交拆出的提问也不是独立观测。后续验证可增加按提交等权的结果、剔除锁文件的敏感性分析，以及真实评审者的采纳率。

## 复现

本次在 Windows、Git 2.53.0.windows.2、Node 24.14.0 下运行。以下命令需要能够访问 GitHub，以及支持 `git clone --revision` 的 Git。选择一个新的空目录存放公开快照，命令不会检出或运行目标项目的代码。

```sh
git clone --no-checkout --no-tags --depth=601 --revision=f2077c78fa8825cb8a6e2e433c25783aedb91395 https://github.com/vuejs/pinia.git ../atlas-snapshots/pinia
git clone --no-checkout --no-tags --depth=601 --revision=656c391b60c93f2cb052967f7e9c66a8d678900d https://github.com/pallets/click.git ../atlas-snapshots/click
git clone --no-checkout --no-tags --depth=601 --revision=1feef4d0774c3704a5bf1e36f3c9f4e10367b72a https://github.com/sindresorhus/ky.git ../atlas-snapshots/ky
node scripts/reproduce.js ../atlas-snapshots
```

脚本核对完整 HEAD、扫描数、Git 警告和每一个回测计数。也可只查看一个仓库，或导出实测评审清单。

```sh
node bin/commit-atlas.js ../atlas-snapshots/pinia --limit 500 --backtest --format json
node bin/commit-atlas.js ../atlas-snapshots/pinia --limit 500 --review packages/pinia/src/store.ts -o pinia-review.html
```

快照链接指向各自上游仓库。上述计数由 Commit Atlas 本地计算。
