# AI-Blueprint · AI 项目蓝图

[English](README.md) · [下载 v1.1.0](https://github.com/DevilsSmile/AI-Blueprint/releases/tag/v1.1.0) · [MIT 许可证](LICENSE)

**让下一次 AI 会话能接着上一次的工作继续。** 把重要决定、工作步骤和验证结果留在项目文件里，换一个人或换一个会话，都能查到依据。这里有中文离线手册、工作流全景图生成器，以及升级时核对本地修改的工具。

以虚构的周刊为例。一篇稿件要同时出纸样和网页样稿，只完成纸样能不能开始校对？校对退回后谁来处理？图中的方格表示工作，圆点说明交接条件，橙色虚线标出退回路径。

![周刊示例展示两种样稿如何汇合，校对退回后如何重新排版](docs/images/workflow.png)

## 先在本机体验

**不安装软件也能看手册。** 下载并解压源码，保留 `guide/` 目录，在浏览器中打开 `ai-manual/index.html`。从「使用示例」复制任务说法，或进入「运作流程图」查看一个步骤如何衔接下一个步骤。

**要亲手生成上图**，在源码根目录执行下面两条命令。已在 Node.js 24 验证，无需安装依赖或提供 API 密钥。

```sh
node examples/weekly-map.mjs
node tools/blueprint-package/cli.mjs list
```

打开第一条命令输出的 HTML 文件，点「后台排版」看子流程，再点「样稿齐全」查看交接条件。生成器读取[虚构样例](tools/workflow-map/templates/example.json)，只在新的系统临时目录生成一个离线文件，不执行实际编校任务。第二条命令列出可以打包的内容。

## 和 Codex 试一次跨会话接手

让能读取本地文件的 AI 打开这份源码，先发一条只读请求。

> 请阅读 tools/workflow-map/templates/example.json。稿件同时要求纸样和网页样稿，目前只出了纸样，可以开始校对吗？请列出依据和相关交接 ID，不修改文件。

可以核对它有没有指出缺少网页样稿，以及哪条规则要求收齐全部选定版本。再打开一个能读取同一份源码的新会话。

> 请根据 tools/workflow-map/templates/example.json 说明校对未通过时退回哪一步。把样例规定的流程和实际执行过的工作分开说明。

样例规定退回排版。生成全景图只展示这条规则，无法证明稿件已经校对。新会话通过读取同一份文件找到依据。

## 用在自己的项目里

从 [Release](https://github.com/DevilsSmile/AI-Blueprint/releases/tag/v1.1.0) 选择一个迁移包。两种包都包含离线手册、巡检方法和 SHA-256 交付清单。

| 文件 | 适用场景 |
| --- | --- |
| `AI-Blueprint-Common-v1.1.0.zip` | 公共包，从任意领域的一项实际工作开始 |
| `AI-Blueprint-Software-v1.1.0.zip` | 软件工程包，在公共能力上增加需求、设计、开发、评审、测试与修复方法 |

解压并保留包内目录原名，先把整个文件夹放进目标项目的**测试副本**。软件工程包可以在目标项目根目录执行以下只读检查。

```sh
node AI-Blueprint-Software/ai-governance/cli.mjs reception verify
node AI-Blueprint-Software/ai-governance/cli.mjs reception compare --root .
```

第一条核验交付文件，第二条展示差异。确认来源可信后，按包内 README 引导 AI 先列出拟调整范围，再决定是否采用。升级时工具会比较上次接收的基线、本地文件和新版本，先确认冲突及缺少的专业领域。详见[升级方法](ai-blueprint/project-upgrade.md)。

![离线手册展示公共能力和专业配方如何组合成迁移包](docs/images/manual.png)

## 按目标查源码

| 入口 | 用途 |
| --- | --- |
| [蓝图总纲](ai-blueprint/README.md) | 记录决策、分配职责、接续任务 |
| [软件工程配方](ai-cookbook/software-engineering/README.md) | 从需求到修复，按实际项目选择工作方法 |
| [文档治理](ai-governance/README.md) | 核对引用、选择巡检任务、按需记录使用情况。项目级检查需在当地配置 |
| [全景图工具](tools/workflow-map/README.md) | 查看 JSON 结构、校验规则和离线模板 |
| [打包工具](tools/blueprint-package/README.md) | 从源文件预览、构建和核验交付包 |

蓝图最初在一个较大的项目中演进，独立发行时保留了相关文件的开发历史。部分早期提交说明同时提到当时的其他工作，本仓库只提取了框架相关文件。

## 验证与反馈

在源码根目录使用 Node.js 24 运行核心测试。

```sh
node --test --test-isolation=none tools/blueprint-package/package.test.mjs tools/blueprint-package/reception.test.mjs tools/workflow-map/generate.test.mjs ai-governance/tests/document-usage.test.mjs ai-governance/tests/engines.test.mjs ai-governance/tests/framework.test.mjs
```

单独运行[离线手册浏览器测试](tools/blueprint-package/manual.test.mjs)需要 `@playwright/test` 和 Chromium 或 Chrome。反馈问题时，请附上版本、可复现的最小虚构样例、预期及实际结果，先移除私有项目数据。

由 [DevilsSmile](https://github.com/DevilsSmile) 维护。代码和文档采用 [MIT 许可证](LICENSE)。
