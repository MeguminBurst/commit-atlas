# 参与开发

从源码根目录执行 `npm run check` 和 `npm test`。需要 Node 22+ 和 Git。核心命令、单元测试和基准测试均使用 Node 内置模块。默认入口在同一个 Node 进程加载 `test/*.test.js`。Windows 上直接使用 `node --test` 时，测试协调进程曾偶发无法退出，单文件也可用 `node test/git.test.js` 直接运行。测试只对自行创建的临时仓库做提交。

| 想修改 | 从哪里读起 | 对应检查 |
| --- | --- | --- |
| Git 读取与改名 | `src/git.js`、`src/history.js` | `test/git.test.js`、`test/history.test.js` |
| 排序、清单、回测 | `src/analysis.js` | `test/analysis.test.js`、`docs/BACKTEST.md` |
| 命令行和 HTML 嵌入 | `src/cli.js`、`src/report.js` | `test/cli.test.js` |
| 地图和交互 | `ui/graph.js`、`ui/app.js`、`ui/styles.css` | `scripts/browser.js` |
| 演示数据 | `src/demo.js` | `npm run demo` |

## 浏览器测试

这个可选步骤需要 Playwright Core 和本机 Chrome。以下命令只安装测试工具，不下载浏览器。

```sh
npm install --no-save --package-lock=false --ignore-scripts playwright-core@1.56.1
npm run test:browser
```

也可以用环境变量 `CHROME_PATH` 指向 Chrome 或 Edge 的可执行文件。测试在独立的无头浏览器环境中以离线模式打开报告，检查 320 到 1440 像素宽度、节点重叠、重复文件名、导出、搜索、对话框、特殊字符、无数据状态和回测。

## 如何提供可复现的问题

使用模拟文件名和最少的 Git 操作序列。附上 Node / Git 版本、操作系统、命令、预期和实际结果。避免附上未脱敏的仓库路径、提交记录或整个内部报告。不要把 `node_modules`、自己的 HTML 报告或外部仓库放进源码。

改动统计逻辑时，建议先构造可以手算的反例，保留原有快照的比较结果，并说明分母或筛选范围的变化。`npm run bench` 使用合成记录计时，不包含 Git 读盘或浏览器绘制。

仓库自带 [GitHub Actions 工作流](.github/workflows/test.yml)，用 [checkout](https://github.com/actions/checkout) 和 [setup-node](https://github.com/actions/setup-node) 在 Windows 与 Ubuntu 上分别执行 Node 22 和 24 的核心检查。远端结果以实际工作流记录为准。
