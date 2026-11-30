# 文档治理统一入口与初始化

<!-- document-metadata -->
```json
{
  "schemaVersion": 1,
  "nature": "规范与方法",
  "layer": "项目工作流",
  "topics": [
    "文档治理"
  ],
  "responsibility": "维护已实现 CLI 的输入、权限、输出、只读统计口径和限制",
  "scope": "框架协议；具体完成状态另由真实建设记录维护",
  "upstream": [
    {
      "path": "ai-governance/docs/architecture.md",
      "relation": "展开框架操作或迁移协议"
    },
    {
      "path": "ai-governance/docs/rules.md#10-统一统计与现有工具",
      "relation": "承接统一事实采集及只读查询的工具协议"
    }
  ],
  "owner": {
    "role": "文档治理框架维护职责",
    "policy": "ai-governance/docs/architecture.md#1-职责与权威"
  },
  "lifecycle": {
    "state": "维护中",
    "policy": "ai-governance/docs/architecture.md#5-生成保留与退出"
  },
  "adoption": {
    "status": "已采用",
    "scope": "本轮明确实施的协议和分批条件；不扩大发布、发送及清理权限",
    "evidence": [
      "ai-governance/project/README.md",
      "AGENTS.md#项目事实文档入口"
    ]
  }
}
```
<!-- /document-metadata -->

## 正文

### 初始化与配置

在目标项目执行 `node ai-governance/cli.mjs init --check` 只读预览，明确授权后运行 init；可用 --input <JSON路径> 提供[模板](../templates/initialization.json)。只创建项目配置，不追溯过去的文档变化或审查。相同输入保持项目身份，不同配置拒绝覆盖。

scope 是当前文档发现范围；execution.indexScope 是索引范围，未指定 execution 时沿用 scope。execution.paths 仅绑定 indexJsonPath、indexMarkdownPath、governanceDirectory 与 writeLock；路径按项目根解析，不得越界、互相覆盖或写入控制目录。没有独立文档身份、capture、pending 或发布状态。

bindings.entries、authority、blueprintRoots、skillRoots 定位有效入口；未绑定保持未知。scope 支持 *、? 和独占段 **，排除 .git、node_modules、.codegraph、.expo 与符号链接。框架自身默认排除，--self-governance 仅表达已取得的明确自治理授权。

### 查询与输出

- `node ai-governance/cli.mjs status`：读取实际配置、能力与路径。
- `node ai-governance/cli.mjs graph [--path <正文>]`：读取当前正文声明、引用、锚点及职责上游；没有 path 时动态发现。
- `node ai-governance/cli.mjs inspect --path <正文>` 或 inspect --discover：只读当前正文事实；--facts 明确读取 JSON 治理证据，--review-dependencies 额外核对直接规则／任务版本。
- `node ai-governance/cli.mjs index [--check]`：固定位置的当前快照，不记录历史；实际更新属于写入。
- `node ai-governance/cli.mjs records --input <请求.json> [--check]`：只保存真实证据，完整协议见[留证说明](records.md)。
- `node ai-governance/cli.mjs compact`：只读预览；确认清理后仍须最新指纹及[保留协议](retention.md)的引用核对依据。
- `node ai-governance/cli.mjs usage read|record|report|close`：统一阅读／真实补记、只读统计及用户触发的周期结算；完整口径、身份、默认范围与覆盖限制见[文档使用统计](document-usage.md)。与inspect的只读事实查询分开，不自动记录索引扫描。

均可使用 --root <真实项目目录>，不需要安装第三方依赖。配置变化使已加载的旧写入上下文失效；索引和证据实际写入共用写入锁，预览不建锁，锁不约束编辑器。

### 解释与限制

查询路径、hash、声明和关系只证明机械事实。引用不是语义裁决，无入链不证明闲置，声明可达不证明正式采用。读取上限、缺失、解析不支持及坏记录保持未知，不能填成零或通过。时间只用于实际证据与保留期，不判断文档版本。

graph 退出 0 表示限定采集完成，1 表示不完整；inspect 退出 1 表示有发现或覆盖不完整。错误参数或配置退出 2。index --check 发现快照差异退出 1；任何退出码都不代表正文已审或允许删除。

旧版本 ID 可以存在于历史治理快照中，但不再查询已退出的文档台账，也不参与跨路径匹配。当前审查覆盖按路径、状态、内容 hash 及实际读入的判据版本核验；移动后必须明确重新核对。

### 只读统计与覆盖

只读统计通过上述 inspect 入口读取当前正文、声明、引用及按请求读取的治理证据；--path 可重复，--discover 按配置动态发现。--facts 才附加治理 JSON 记录，--review-dependencies 明确核对直接规则和任务版本。仅允许读取 Markdown 的巡检不能通过工具间接读取 JSON；未获扩展授权时读取必要正文并报告证据缺口。完整参数从 `node ai-governance/cli.mjs inspect --help` 进入。

默认按项目 limits 约束正文份数、字节、引用及发现条目；可用 --max-files、--max-bytes、--max-references、--max-discovery-entries 定向调整。--discover 不会扩大正文权限；框架默认排除，运行数据及生成索引不作为正文。

inspect 输出 stdout，不创建报告、缓存、审查时间或审核事件。不跟随符号链接，不递归加载引用目标，不读取业务代码或代码审查台账。多文件不是事务快照；执行处置前复核实际版本。

报告 protocol 4：scope 给出实际读取、未覆盖、预算和发现情况；documents 给出当前状态、完整 SHA-256、字节及声明；facts（仅显式请求时）给出 relations、referencesByTarget、cycles、governance、reviewEvidence、processingSignals。

hash 仅归一 CRLF 为 LF，保留其余内容。引用包含可解析的真实声明关系，代码示例不计入；锚点仅对实际读入正文核对，未知语法保留 not-checked。引用次数不等于实际阅读次数，也不证明质量或可删除。

治理证据按路径和 hash 关联，规则／任务版本未读则覆盖未知，部分阅读不能成为整篇已审；规则或内容变化使旧覆盖失效。没有记录只表示未观察到证据，不代表从未审查。

异常 JSON、重复事件、悬空的治理事件引用及替代分叉保持不完整；当前正文仍可单独采集。机械扫描不会刷新审查时间或自动消费处理信号。

## 检查

验证初始化、只读查询、索引更新、留证与证据压实；覆盖无 Git／无台账的独立项目、未读判据、内容变化、路径移动、损坏证据、预算及符号链接。测试与真实项目使用、独立接手分别报告。

只读统计另核对声明、引用、只读行为、信号核验及判据覆盖。文档数量可从当前索引查询。
