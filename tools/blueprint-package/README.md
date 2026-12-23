# 蓝图迁移打包工具

<!-- document-metadata -->
```json
{
  "schemaVersion": 1,
  "nature": "规范与方法",
  "layer": "项目工作流",
  "topics": ["蓝图迁移", "发行范围", "交付校验"],
  "responsibility": "从原始蓝图预览、构建并核验标准交付包",
  "scope": "原始蓝图发行端",
  "upstream": [{"path":"ai-blueprint/package-reception.md#1-能力发现与选择","relation":"按公共能力和专业领域确定交付范围"}],
  "owner": {"role":"发行端工具维护者","policy":"ai-governance/docs/rules.md#6-维护责任与授权"},
  "lifecycle": {"state":"维护中","policy":"ai-governance/docs/rules.md#7-维护与退出"},
  "adoption": {"status": "不适用", "scope": "独立发行源码。采用范围与执行证据由使用项目维护。", "evidence": []}
}
```
<!-- /document-metadata -->

## 正文

“蓝图迁移”只在原始蓝图发行端使用。由 AI 说明选择和输出位置，[脚本](cli.mjs)按清单生成并校验文件。无需安装第三方依赖。在原始项目根目录运行 Node.js，直接读取当前工作区，包括尚未提交的内容。

以下命令直接生成独立蓝图迁移包。AI-Works 统一发行时复用本工具的组装与核验方法，将完整迁移包放入 `AI-Blueprint-Package/`，另在外层记录 `release.json`。两种方式都按[蓝图包内清单](../../ai-blueprint/package-reception.md#2-交付结构与核验)接收。单独交付配方参考资料时不生成迁移清单。

1. 执行 `node tools/blueprint-package/cli.mjs list`，说明[公共能力](config/common.json)和可选专业领域。用户只选领域，推荐单一专业领域，升级包必须包含项目全部已收领域。未说明时先等选择，已说明的直接沿用。不逐条询问指令，不执行来源项目工作流。
2. 按本批选择和独立输出目录运行 `plan`，只读展示版本、迁移身份、领域、实际文件范围、数量及输出位置，保留完整清单与 `snapshot`。输出目录用新目录或空目录，父目录须存在，建议放在项目外。目录名使用文字、数字、短横线或下划线，如 `AI-Blueprint-Package`。
3. 在已有明确授权内对同一路径、同一选择执行 `build`，传入预览指纹。未授权的范围先确认。脚本重算预览，只创建新文件，最后写入交付清单，再从磁盘读回核验。失败时说明原因并保留现场，不覆盖、拼接或自动删除旧批次。
4. 报告输出位置、版本、批次、领域、文件数和核验结果。将整个目录原名复制到目标项目根目录，按包根 README 的提示启动新会话。目标项目按[接收与继续建设](../../ai-blueprint/package-reception.md#3-目标项目接收与继续建设)处理基线、差异和临时包退出。打包不授权改动目标项目。

### 维护范围

蓝图、领域配方、治理说明与巡检目录可以随正文交付 UTF-8 `.mmd`。按[源图约定](../../ai-blueprint/workflow-design.md#33-用-mermaid-保存工作流)从 Markdown 引用。预览和读回核对独立源图中 `%% 正文`、节点第三栏的子图及连接末栏的正文路径。可用顿号列出多份正文，`#` 锚点会核对，`§` 后的章节说明仅供阅读。公共图只引用公共资料，专业图可另引本领域资料。巡检配图不单列为巡检任务。

上述检查只处理声明的文件依赖。另用支持连接 ID 的查看器核对显示，沿正常和异常分支对照正文。独立查看器、当地源图和运行数据不随包分发。

- 发行范围按[交付规则](../../ai-blueprint/package-reception.md#2-交付结构与核验)和[设计决定](../../ai-blueprint/decisions/project-adoption.md#d-017-标准迁移包的交付边界)维护。打包工具、本目录配置、项目资料、专用巡检和运行状态均留在来源项目。[全景图工具](../workflow-map/README.md)随公共包交付，不带当地数据和成品。
- 增加领域时，参照[软件工程](config/domains/software-engineering.json)增加 `config/domains/<id>.json`。文件名与 `id` 一致，填写名称和说明。`include` 列明 `ai-cookbook/<id>/` 和适用的 `ai-governance/tasks/professional-<id>/`，目录以斜杠结尾，递归收录。用 `required` 标出不可缺少的文件。领域不能依赖未选择的其他领域。
- [打包程序](package.mjs)核对允许范围，生成配方导航、巡检清单、启动说明及交付清单。源文件不改。SHA-256 用于核对交付内容，不能证明来源可信。包内[接收工具](../../ai-governance/docs/operations.md#接收命令)按正式文件指纹比较，只更新一份当前基线。

## 检查

核对通用源图、对话引导和两种交付范围。用旧版基线核实手册退出，确认当地修改不会被自动删除。历史发行包用对应版本的发行工具复核。

- 预览后内容变化时重新预览，核对差异与原授权。发现引用缺失或任务标识冲突时修正来源或配置。对现有包运行 `verify` 只读复核，核验失败的包不交付。
- 调整工具或领域后，运行 `node --test --test-isolation=none tools/blueprint-package/package.test.mjs tools/blueprint-package/reception.test.mjs`。在隔离目录检查纯公共包和含所选领域的包，核对菜单、身份、依赖、项目资料排除及配套工具能否独立运行。

发行端调整建设方法时，按影响选择以下场景走查。记录实际证据，区分文档推演、脚本验证和独立接手。

| 变更范围 | 回归场景与预期 |
| --- | --- |
| 问答与接续 | 用户只改一项答案或提前结束时，保留其他有效回答，只重核相关成果。引用旧选项编号不会触发新动作 |
| 项目组织 | 目标已有零散资料、旧预设和用户扩展目录时，先核实来源与去向，保护当地内容。只读调查不建目录 |
| 能力选择 | 比较仅公共包、多领域共用依赖和后续补选。检查可达性、重复计数及专业支撑缺失时的状态，排除来源项目数据 |
| 换版与基线 | 无 Git 也能从任意旧版直接换版。专业项目收到公共包须停止，补齐领域再更新当前基线 |
| 并行修改 | 两个不同旧版直升同一新版，各自检查中间条件。预览后当地又有修改或同版本文件变动时，重核差异，不能凭版本号覆盖 |
| 退出与恢复 | 接收中断后换包、清单指纹不符、目录混放或存在越界链接时保留现场。正常退出后，脱离临时包仍能查当前指纹、继续工作和处理差异 |

## 案例

“蓝图迁移，带上软件工程。”在 PowerShell 中选用尚未使用的目录，先执行预览，确认输出后再执行后两条命令。将 `<预览指纹>` 替换为预览返回的 `snapshot`。

```powershell
$target = Join-Path $env:TEMP 'AI-Blueprint-Package'
node tools/blueprint-package/cli.mjs plan --domain software-engineering --out $target
node tools/blueprint-package/cli.mjs build --domain software-engineering --out $target --snapshot <预览指纹>
node tools/blueprint-package/cli.mjs verify --out $target
```

仅公共包时把两处 `--domain software-engineering` 换成 `--common`。多个领域时重复传入 `--domain <id>`。
