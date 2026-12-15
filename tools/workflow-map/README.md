# 工作流全景图

<!-- document-metadata -->
```json
{
  "schemaVersion": 1,
  "nature": "规范与方法",
  "layer": "项目工作流",
  "topics": ["工作流地图", "离线阅读", "全景图模板"],
  "responsibility": "约定全景图数据、固定模板、生成与校验方式",
  "scope": "使用离线全景图的项目",
  "upstream": [{"path":"ai-blueprint/workflow-map.md","relation":"呈现调查所得的工作节点、交接和依据"}],
  "owner": {"role":"工作流地图工具维护职责","policy":"ai-governance/docs/rules.md#6-维护责任与授权"},
  "lifecycle": {"state":"维护中","policy":"ai-governance/docs/rules.md#7-维护与退出"},
  "adoption": {"status":"不适用","scope":"通用工具，具体项目的采用和验证另行记录","evidence":[]}
}
```
<!-- /document-metadata -->

## 正文

直接用浏览器打开本目录生成的 `index.html`。点方格看工作和例子，点圆点看交接条件及失败去向，点“展开”查看子流程。右上角可切换建设状态和主题。文件支持离线阅读，不执行图中的任务。

### 工作流全景图模板

制图时 AI 只维护 `data.json`。由[生成程序](generate.mjs)读取[数据结构](schema.json)和[固定版式](templates/panorama.html)，只在模板唯一的 JSON 数据块内写入数据。界面、布局计算、配色、交互和数据结构由工具维护者统一调整。不得为个别项目重写 HTML、绕过校验或在脚本里补项目步骤。

跨项目携带[调查方法](../../ai-blueprint/workflow-map.md)、本说明、生成程序、数据结构、固定版式和[虚构周刊样例](templates/example.json)。不带来源项目的 `data.json` 或 `index.html`。目标项目原有的这两个文件在工具升级时保留。旧成品没有配套数据时，先从原图和项目正文恢复数据、比对展示，确认旧资料去向后再切换。

### 生成与更新

1. 用户发起后，按调查方法确认入口、实际工作、分区、交接、例外和依据。首次按样例结构写入目标项目数据，去掉全部虚构内容。更新时沿用稳定 ID，核对变动和相邻关系。业务决定与验证证据仍由项目原文维护。
2. 从项目根目录执行以下命令。生成需要 Node.js，使用内置模块，无须安装依赖。缺少运行条件或配套文件时保留原图和已整理数据，说明缺口。

```sh
node tools/workflow-map/generate.mjs
node tools/workflow-map/generate.mjs --check
```

3. 第一条先校验再替换成品。第二条只读，核对成品是否与模板和数据一致。长文案提示需在窄屏复核。发现结构错误时修正数据，发现模板不匹配时恢复配套工具。校验通过只说明文件符合约定。
4. 离线查看成品并按下方检查。日常开发、提交、升级不自动重绘。不要将敏感信息、个人数据、密钥、完整日志或机器绝对路径写入图中。

### 数据怎么填

标识以小写英文字母开头，后续可用小写字母、数字、连字符和下划线。节点与连接共用唯一 ID 范围。未声明字段、缺失引用、无入口的节点和不能绘制的关系会阻止生成。

| 对象 | 填写规则 |
| --- | --- |
| 顶层 | `project` 项目名、`version` 资料时点或版本、`scope` 调查范围和限制、`sections`、`sources`、`nodes`、`edges` |
| 首页分区 | `sections` 按阅读顺序列流程节点 ID，第一条主线横跨整行。独立能力用 `{"name":"独立工作","items":["archive","lookup"]}` 分组，不虚构连线 |
| 依据 | `sources` 按 ID 保存 `where`，可加 `heading`、`line`、允许交付的 `text`。每个节点、交接都用非空 `refs` 引用。说明推断和未核实范围 |
| 方格 | `id`、`name`、`short`、`what`、`example`、`refs`。可加窄格用的 `compact`、限制 `note`、独立能力类别 `topic`、弱关联节点 `related`、交接入口 `links` |
| 子流程 | `columns` 按列列出子节点，或用 `items` 列出没有先后顺序的工作。禁止循环包含。分区可用 `sectionName`、`tag`、`actions`（交接 ID `edge` 与名称 `name`）和摘要列 `overview`。展开后仍按完整 `columns` 绘制 |
| 圆点 | `id`、`from`、`to`、`kind`、`short`、`ask`、`when`、`give`、`next`、`back`、`refs`。分别写清交接问题、条件、交付物、下一步和失败去向。仅在图中呈现的局部交接可用 `diagramOnly` 省略详情中的重复快捷入口 |
| 建设状态 | `levels` 依次记录通用方法、项目规则、实际使用，0 至 4 表示尚未核实、已梳理、已成文、已确认、已验证，未知可用 null。交接 `stage` 的 0 至 3 表示待建设、已成文、已采用、已验证，未知时省略。有状态必须填 `proof`，节点另可用 `proofRefs` 引用依据 |

`columns` 只表示工作顺序和分支。每对相邻步骤必须有一条实际交接，正常用 `normal`，有条件用 `if`。单线流程可有一条向前面步骤返回的 `back`。每图 2 至 7 列，允许一列含两个并列步骤，位于末列或汇合前一列。复杂分支拆为有独立结果的子流程，跨区交接用 `jump` 并通过 `links` 或 `actions` 提供入口。不得为通过校验虚构步骤。

## 检查

- 按[全景图检查](../../ai-blueprint/workflow-map.md#检查)对照实际任务，核实节点、交接、返回路径与依据。窄屏和宽屏分别核对文本、圆点及连线。检查详情、返回、建设状态与主题切换。
- 仅发行端维护工具时执行 `node --test --test-isolation=none tools/workflow-map/generate.test.mjs`。测试文件不随包交付。版式确需变更时，用原版和样例进行视觉及交互对照，通过后更新生成程序中的模板指纹。不要因项目字段缺失而调整指纹。

## 案例

### 从交稿到排版

[周刊样例](templates/example.json)先按收稿、编辑确认、排版和校对组织主线。展开排版后，`["register",["print","web"],"ready"]` 表示登记之后可以准备纸刊和网络版，最后交样。两条分支的进入条件、交样条件分别写在四条连接中。校对发现问题可退回排版，术语表等独立工作放在另一分区。
