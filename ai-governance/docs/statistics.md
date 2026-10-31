# 项目文档统一只读统计工具

<!-- document-metadata -->
```json
{
  "schemaVersion": 1,
  "nature": "规范与方法",
  "subtype": "工具协议",
  "layer": "项目工作流",
  "topics": [
    "文档治理",
    "只读统计"
  ],
  "responsibility": "维护共享文档事实视图的调用、来源、统计口径、限制和恢复方式",
  "scope": "inspect-document-sync 的 facts 视图；不代替同步协议或语义审核",
  "upstream": [
    {
      "path": "ai-governance/docs/rules.md#10-统一统计与现有工具",
      "relation": "实现统一事实采集及只读查询的工具协议"
    }
  ],
  "owner": {
    "role": "文档统计工具维护职责",
    "policy": "ai-governance/docs/rules.md#6-维护责任与授权"
  },
  "lifecycle": {
    "state": "维护中",
    "policy": "ai-governance/docs/rules.md#7-维护与退出"
  },
  "adoption": {
    "status": "已采用",
    "scope": "本批只读统计调用及协议；不表示自动审核与处置已完成",
    "evidence": [
      "ai-docs/05-records/documentation/document-statistics-foundation-2026-10-22.md"
    ]
  }
}
```
<!-- /document-metadata -->

## 正文

当前工具实现由 ai-governance 统一入口调用，旧 scripts 路径仅转发同一引擎。实际存储位置读取项目配置／status，不按来源项目目录猜测；当前项目真实数据是否迁移由重构记录单独说明。

### 1. 用途与执行入口

用户明确要求“文档统计”时，先沿用当前任务的路径或语义范围；必要时用目录和入口定位候选，不要求用户逐篇提供路径。范围完全不明时只补范围。此工具为内容、同步和未来生命周期治理提供同一份机械事实，不执行语义审核；菜单选择不授权登记、发布、消息、已读确认、真实清理或 Git。

统一 CLI 的 inspect 分支调用 [inspect-document-sync.mjs](../src/inspect-document-sync.mjs)，[document-facts.mjs](../src/document-facts.mjs)只供内部复用，没有另一套 CLI。默认根目录为脚本所在仓库；不需要安装依赖。

```powershell
node ai-governance/cli.mjs inspect --facts --path <本批正文路径>
node ai-governance/cli.mjs inspect --facts --path <本批正文路径> --path <相关上游路径>
node ai-governance/cli.mjs inspect --facts --discover --max-files 50
```

`--path` 可重复，`--candidate` 沿用原候选标记。`--facts` 单独不能执行，必须有明确路径／候选或 `--discover`；没有该选项时保留原同步报告，不读取治理批次。工具参数以本协议及 `--help` 为准，管家不复制参数。

本轮重构将共享文件操作、发现和 Markdown 解析归入 [ai-governance](../README.md)。上述旧入口继续提供登记／会话／治理证据视图；[新关系查询](operations.md)支持可移植初始化和项目适配，只读输出结构事实，不新建第二套历史。本文所称唯一 CLI 仅指本统计协议，所有分支共用项目上下文，真实迁移状态见项目适配。

### 2. 范围、预算及只读保证

`--discover --facts` 按项目 scope 复用共享发现器，并核对索引及登记链已知旧路径。观察范围不自动扩展 execution.tracking、索引或登记身份。只给显式路径时不枚举全部正文。

不跟随符号链接，不读 `review-log.json`、生成索引／日志正文或 captures／pending 内伪装正文；治理记录 JSON 作为独立证据读取，不作为正文索引或自动生成物再追踪。不存在的目录是已枚举的空集合，不代表从来没有发生过处理或审查。

- 正文默认最多 50 路径、合计 2 MiB；可用 `--max-files`、`--max-bytes` 调整。
- 元数据沿用最多 1000 文件、合计 8 MiB；登记图最多 20000 条。正文与元数据共享原读取器，各自预算独立；统计不重复读取正文。
- 事实模式发现目录默认最多处理 10000 个条目，`--max-discovery-entries` 可调整；目录内容本身由文件系统一次枚举。无 facts 的原发现模式不改变原行为。
- 默认最多提取 5000 处引用，`--max-references` 可调整。超过时标明 referencesLimited，计数只代表已提取部分。发现明细沿用最多 200 条及完整类别计数。

输出只到 stdout，不创建报告、缓存、锁或治理批次。需要保存时由调用方按明确请求写入指定位置；不得重定向覆盖输入、唯一正文或同步状态。当前没有磁盘缓存，重复调用会重新核对输入。

### 3. 输出来源与解释

原 schemaVersion 1 报告及同步字段保留；`facts.schemaVersion` 为 1，接入检查点和项目上下文后 `facts.protocol` 为 3，第二批的 protocol 1 保留当时身份。来源由 `facts.sources` 指明，实际读取范围、预算、未读项和目录错误仍在 `scope`，统计覆盖在 `facts.coverage`。退出码继续为 0＝限定范围无发现，1＝有发现或未完整检查，2＝参数／输入错误；缺少同步元数据可使退出为 1，但不阻止已完成的正文事实采集。

| 字段 | 事实及限制 |
| --- | --- |
| documents[].actual | 当前读取的路径状态、SHA-256 和字节数；仅 CRLF 转 LF 后计算 hash，保留 BOM、其余空白等差异 |
| documents[].declaration | 顶部独占标记 JSON 的原声明及结构检查；valid、not-declared、invalid、unsupported、not-read 分开，valid 不证明内容合理或采用成立 |
| documents[].tracking | 直接复用 index、published、registered 与原生支持范围；hash 相同不代替记录 ID，登记缺口不自动恢复 |
| relations | 来源、行号、关系类型、原始目标、解析后路径及目标存在／锚点状态；元数据关系按仓库根解析，其余链接按来源目录或根相对链接解析 |
| referencesByTarget | 不同来源文档数、引用出现次数及自引次数；包括可解析的真实声明关系，不能当作全仓反向引用或实际阅读次数 |
| cycles | 已观察到的普通引用闭环与上游职责闭环分列；最多各保留 30 条 DFS 闭环证据，非穷尽枚举，导航环不直接判错 |
| governance | 明确批次中的 signals、reviews、actions、来源和结构错误；不生成新信号、审查时间或处置结论 |
| reviewEvidence、processingSignals | 优先按双方明确的 documentId 关联，无可靠 ID 时按路径关联并标明限制；完整协议另给 versionCoverage、按任务的 taskCoverage 和信号 verification，旧核心记录不升级。linkedReviews 仅是关联，rulesRechecked 保留为 false，不冒充规则语义重新审核 |

声明按治理规范检查必要字段、枚举、唯一位置与受支持版本；示例区块不作为本文件声明，已有技能前置格式不伪造另一份声明。旧资料没有元数据不是正文错误。解析时可识别开头 BOM，hash 仍保留该内容。

引用解析覆盖常用行内 Markdown（含一层括号）、引用式／简写链接及有效声明中的真实定位。代码围栏、行内代码示例、未使用的链接定义不计；裸路径、HTML、复杂嵌套等不猜测，不承诺完整 CommonMark。图片、外部地址、无法解析和越界关系分别表达。存在性仅做安全路径及文件状态检查；不沿引用递归读取正文。只有目标也在实际读入范围时才检查其 ATX 标题／显式 a 锚点；Setext、复杂标题未完整支持时，缺失判断降为 not-checked。

### 4. 治理记录接入边界

读取 `execution.paths.governanceDirectory 下的 <batchId>.json`，公共字段和职责沿用[治理规则](rules.md#82-批次协议与存放职责)。recordProtocol 1 使用与[记录工具](records.md)相同的完整字段、状态、关联、去重及替代链校验；旧核心结构仍按第二批约定作为参考读取，不自动回填 status 或升级完成。重复事件、损坏、不支持的批次、循环或未收敛分叉使 coverage 不完整，不能把未读部分当空。

完整记录可按实际读入的目标、路径、规则和任务版本推导覆盖；未读依赖为 unknown，路径迁移后的旧审查不直接复用。taskCoverage 将最新登记的整篇时间与当前匹配的整篇时间分开，无完整记录时为 null，结果冲突不以最近时间裁定；signal-only／partial 不刷新整篇覆盖。信号的原目标及声明影响都需核验，真正关联且版本覆盖充分才给出 verified，读取信号不生成新事件。

这些判断仍是记录声明加版本关系，不证明 AI 理解、授权、消费者语义或处置正确。缺少治理记录时只说明枚举无记录，不推断从未审查。记录中的 reviewedAt 是实际执行者登记的时间，机器本轮读取不刷新它。写入能力与只读查询完全分开，统计不会调用记录工具写入。

### 5. 指纹、异常与复用

`inputFingerprint` 覆盖实际读取的正文／元数据状态和内容 hash、请求范围、候选、预算、发现范围、事实协议版本，以及事实模式已枚举目录清单和引用目标存在性。`facts.versioning.contentFingerprint` 仅定位已观察正文版本，不代替完整输入指纹。不同 scope 的指纹不能互作全局基线；未读取规则和消费者不在覆盖内，不用此指纹复用语义结论。

内容、目录、记录或存在性变化后重新运行，只消费仍适用的结果；更新解析协议时递增 factsProtocol。多文件读取不是事务快照，处置前仍核对实际输入。读取上限、目录错误、坏 JSON、未知版本、未读锚点均保留具体状态，能采集的其他事实继续完成；无效根目录或参数直接报错。不自动 resolve、重建基线、补造历史或重试写入。

本工具不能证明正文过期、需求确认、功能实现、AI 实际阅读或可删除；此类判断继续由对应任务按风险和授权执行。真实验证及未完成部分见[本批记录](../../ai-docs/05-records/documentation/document-statistics-foundation-2026-10-22.md)。

### 6. 项目上下文与检查点

本协议使用 `node ai-governance/cli.mjs inspect --facts`，原生登记范围由 execution.tracking 指定，观察范围由 scope 指定；两者不同不自动扩展登记。旧项目当前范围属于项目适配，其他项目无需创建同名目录。初始化及轻量关系视图见[公共操作说明](operations.md)。

factsProtocol 3 的 sources 使用配置中的真实位置，governance.checkpointHash 给出已读检查点指纹；未建立时为 null。事件来自独立批次和保留检查点的统一视图，不重复计数已接管但尚未回收的旧载体。坏检查点、缺失依赖、变化的待回收文件会保持未知或冲突，不用原文件假装完整。机器扫描不刷新审核时间或会话基线。

默认被审范围排除 ai-governance，外部引用不沿链检查其正文；工具正常读取项目配置、检查点和必要元数据不属于自治理。明确授权自治理才使用 --self-governance，并继续尊重项目范围。

### 7. 面向使用者的汇总视图

需要目录数量、基线新增／原有及时间活动趋势时，通过[治理数据面板](dashboard.md)聚合本工具事实。面板只显示整体及目录数值，不列逐份文档；update明确采集，view只打开现有结果，不因浏览产生处理信号、审核时间或已读。指标及有界保留只在面板协议维护。
