# AI-Blueprint · AI 项目蓝图

[English](README.md) · [已发布版本](https://github.com/DevilsSmile/AI-Blueprint/releases) · [MIT 许可证](LICENSE)

**让下一次 AI 会话能接着上一次的工作继续。** 把重要决定、工作步骤和验证结果留在项目文件里，换一个人或换一个会话，都能查到依据。这里有可直接阅读的工作流源图、工作流全景图生成器，以及升级时核对本地修改的工具。

以虚构的周刊为例。一篇稿件要同时出纸样和网页样稿，只完成纸样能不能开始校对？校对退回后谁来处理？图中的方格表示工作，圆点说明交接条件，橙色虚线标出退回路径。

![周刊示例展示两种样稿如何汇合，校对退回后如何重新排版](docs/images/workflow.png)

## 先在本机体验

**v1.2 源码预览**新增按 Mermaid 源图查交接的方法。试着问 AI「请读 [适配判断源图](ai-blueprint/adoption-check.mmd)，为什么没找到记录时不能直接决定补建？」核对它能否区分 `unknown` 和 `missing`，并说清何时可以沿用现有资料。直接阅读不依赖查看器。

**第一次使用？** 给 AI 一份材料，说明希望得到什么，也可以先问「按当前条件，我能从哪里开始？只介绍用法。」从[蓝图总纲](ai-blueprint/README.md#按任务读源图)可以直接查阅源图与方法。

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

从 [Releases](https://github.com/DevilsSmile/AI-Blueprint/releases) 选择一个迁移包，以实际发布的附件为准。下表列出 v1.2 的预定文件名。两种包都包含巡检方法、蓝图源图与按需引导方法和 SHA-256 交付清单。

| 文件 | 适用场景 |
| --- | --- |
| `AI-Blueprint-Common-v1.2.zip` | 公共包，从任意领域的一项实际工作开始 |
| `AI-Blueprint-Software-v1.2.zip` | 软件工程包，在公共能力上增加需求、设计、开发、评审、测试与修复方法 |

解压后，找到同时含 `README.md`、`manifest.md` 和 `ai-governance/` 的蓝图目录。保留原名，只把这个目录复制到目标项目的**测试副本**根目录。

- **独立迁移包**使用包内原目录名。下面的命令以软件工程版为例，公共版将目录名换成 `AI-Blueprint-Common-v1.2`。
- **AI-Works 统一发行包**先读外层 `README.md` 和 `release.json`。若含蓝图，命令中的目录名换成 `AI-Blueprint-Package`。外层、配方参考包和其他工具均留在原处。没有蓝图子包时跳过接收。

确认来源可信后，在测试副本根目录运行以下只读检查。

```sh
node AI-Blueprint-Software-v1.2/ai-governance/cli.mjs reception verify
node AI-Blueprint-Software-v1.2/ai-governance/cli.mjs reception compare --root .
```

第一条核验交付文件，第二条展示差异。确认来源可信后，按包内 README 引导 AI 先列出拟调整范围，再决定是否采用。升级时工具会比较上次接收的基线、本地文件和新版本，先确认冲突及缺少的专业领域。详见[升级方法](ai-blueprint/project-upgrade.md)。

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

反馈问题时，请附上版本、可复现的最小虚构样例、预期及实际结果，先移除私有项目数据。

由 [DevilsSmile](https://github.com/DevilsSmile) 维护。代码和文档采用 [MIT 许可证](LICENSE)。
