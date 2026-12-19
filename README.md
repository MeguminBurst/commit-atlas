# Commit Atlas

**改了一个文件，评审时还应该看哪里？** 从本地 Git 历史找出一起变化的文件，把建议、依据和可勾选清单打包进一个离线 HTML。

Offline Git co-change explorer and review checklist. No runtime dependencies.
[English quick start](docs/ENGLISH.md) · [设计与边界](docs/DESIGN.md) · [三个公开仓库的回测](docs/BACKTEST.md)

![Commit Atlas，用虚构的笔记应用展示文件关系、同改记录和统计口径](docs/preview.png)

## 先跑起来

需要 Node.js 22 或更高版本。分析仓库时还需要支持 `--diff-merges=first-parent` 的 Git。开发验证环境见 [回测记录](docs/BACKTEST.md)。在项目根目录执行，无需安装依赖。

```sh
node bin/commit-atlas.js --demo --out example.html
```

双击打开 `example.html`。点一个外围节点看同改记录，再点「以此为中心」查看相反方向的占比。把计划改动的文件「加入评审」，在「评审清单」中勾选、导出 Markdown。报告是快照，重新打开不会保留页面上的选择。

## 在本地仓库使用

以下 `../my-project` 是目标仓库目录。`--review` 后的路径相对于该仓库根目录。CLI 工作目录和被分析仓库可以不同。

```sh
# 打印单个文件的关联建议
node bin/commit-atlas.js ../my-project --review src/editor.ts

# 针对暂存区生成评审报告
node bin/commit-atlas.js ../my-project --staged -o review.html

# 同时考虑多个文件，用 JSON 交给其他脚本
node bin/commit-atlas.js ../my-project --review src/a.ts --review src/b.ts -o checks.json

# 回放最近 500 次主线提交，比较三种策略
node bin/commit-atlas.js ../my-project --limit 500 --backtest

# 降低小仓库的同改次数门槛，忽略指定目录
node bin/commit-atlas.js ../my-project --min-support 2 --ignore dist -o map.html
```

如需把命令安装到另一个项目，先在这里运行 `npm pack`，再在目标目录运行 `npm install --no-save --ignore-scripts /path/to/commit-atlas-0.1.0.tgz`。随后可用 `npm exec --offline -- commit-atlas --help`。源码模式不依赖 npm 发布。

| 参数 | 行为 |
| --- | --- |
| `[仓库目录]` | 默认当前目录。分析 HEAD 可达的第一父提交链，支持普通工作树的子目录 |
| `--demo` | 使用内置模拟历史，不读取实际仓库 |
| `--review 路径` | 可重复，合并建议并排除已在本次改动中的文件 |
| `--staged` | 读取暂存区与 HEAD 的路径差异。尚未暂存的改动不参与。已暂存的改名按 HEAD 中的旧名查询 |
| `--limit N` | 从 HEAD 向前扫描，默认 2000，范围 1 到 10000 |
| `--max-files N` | 单次原始变更记录多于 N 时整次跳过，默认 24，范围 2 到 64 |
| `--min-support N` | 至少同改 N 次才出现在建议里，默认 3，范围 1 到 10000 |
| `--ignore 路径` | 忽略指定文件或目录及其子项。可重复，按当前路径精确匹配，区分大小写，无通配符 |
| `--backtest` | 回放时间切分结果。单独使用，可配合 `--format json`。所有 HTML 报告均有回测页 |
| `-o, --out 文件` | 写入文件。`.html` 和 `.json` 自动选择格式，省略时写到标准输出 |
| `--format text\|html\|json` | 显式指定格式，优先于扩展名。文本最多列十条，JSON 列出所有建议 |
| `--force` | 允许覆盖已有普通输出文件。请使用专门的报告路径 |
| `-h, --help` / `-v, --version` | 帮助和版本 |

未指定改动文件时，终端和 JSON 以修改次数最多且有关联的文件为起点，无关联则选择最常改的文件。HTML 打开地图，评审清单初始为空。显式指定的文件没有历史时保留空结果，避免用无关文件替代。无关联时命令正常返回，读取或参数错误时返回退出码 1。

## 如何判断建议是否有用

在模拟项目里，`Editor.tsx` 改了 80 次，其中 58 次也改了 `useEditor.ts`。所以从前者看后者，同改占比是 72.5%。反过来分母变为 68 次。列表按兼顾频率与证据量的评分排序，点击「分析口径」查看公式和样本过滤过程。

同改可能源于测试配套、版本发布、格式化或团队提交习惯。**报告无法证明运行时依赖，也无法确认某条建议能防止缺陷。** 公开仓库回放中，默认策略的全样本前三项命中率在三个快照上都低于高频基线。把高频文件补进空位能提高覆盖率，也会增加提示量。[查看分母、反例和复现方式](docs/BACKTEST.md)。

## 数据范围

- 工具通过 Git 读取提交标识、父提交、提交时间、变更状态与路径。Git 在检测改名时可能读取本地对象内容。报告不保存源文件正文、作者、邮箱或提交说明。
- HTML 内含仓库目录名、文件路径、提交短标识、UTC 日期和共同修改关系，也可能包含指定的评审路径。筛选只改变显示。分享前请确认这些元数据可公开。
- 使用自己信任的本地仓库。无需启动服务器。HTML 不加载远程脚本、字体或图片。命令本身不执行提交、检出、推送或自动修复。

## 开发与验证

```sh
npm run check
npm test
npm run demo
npm run bench
```

`npm run demo` 会重建当前目录下的 `atlas-demo.html`。核心测试使用内置 `node:test` 和临时 Git 仓库。可选的浏览器测试和 CI 说明见 [贡献指南](CONTRIBUTING.md)。[MIT 许可](LICENSE)。
