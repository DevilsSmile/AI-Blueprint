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

在目标项目执行 `node ai-governance/cli.mjs init --check` 只读预览，明确授权后运行 init；可用 --input <JSON路径> 提供[模板](../templates/initialization.json)。只创建项目配置，不追溯过去的读取或审查。该步骤用于接入本工具；只由AI读取蓝图并生成项目正文时，不要求运行本命令。相同输入保持项目身份，不同配置拒绝覆盖。

scope.include/exclude 是当前正文发现及文档使用统计的共同范围；bindings.entries、authority、blueprintRoots、skillRoots 定位入口、权威和蓝图。未绑定保持未知。scope 支持 *、? 和独占段 **，排除 .git、node_modules、.codegraph、.expo 与符号链接。框架自身默认排除；--self-governance 只表达已取得的自治理授权，不扩大配置的 include 范围。

execution.paths 仅配置 writeLock，缺省使用 ai-governance/runtime/write.lock；路径按项目根解析，不得越界或指向控制目录。文档使用数据从锁的父目录派生，见[统计协议](document-usage.md)。修改配置会使已加载的旧写入上下文失效。所有工具调用必须读取正式项目配置；缺失或损坏时明确失败，不使用旧目录配置兜底，也不自动初始化。

### 查询与输出

- `node ai-governance/cli.mjs status`：读取实际配置、能力与锁路径。
- `node ai-governance/cli.mjs graph [--path <正文>]`：查询当前声明、链接、锚点及职责关系；没有 path 时按范围发现。
- `node ai-governance/cli.mjs inspect --path <正文>` 或 inspect --discover：复用 graph，附加结构检查发现和覆盖摘要。
- `node ai-governance/cli.mjs usage read|record|report|close`：统一阅读／真实补记、只读汇总及用户触发的周期结算；完整身份、口径与覆盖限制见[文档使用统计](document-usage.md)。

均可使用 --root <真实项目目录>，不需要第三方依赖。init、graph 和 inspect 可通过 --help 查看参数；inspect／graph 不自动写入使用统计。

### 只读统计与覆盖

inspect 的 --path 可重复；--candidate 只标记待核查路径，不代表已审。--discover 按配置动态发现。默认按项目 limits 约束正文份数、字节、引用及发现条目；可用 --max-files、--max-bytes、--max-references、--max-discovery-entries 定向调整。完整参数从 `node ai-governance/cli.mjs inspect --help` 进入。

inspect 报告 protocol 5：scope 给出实际读取、未覆盖、预算和发现情况；documents 给出当前状态、完整 SHA-256、字节和声明；relations、referencesByTarget、cycles 给出链接／声明关系、入链统计和循环；findings 给出文件、声明及引用异常。coverage 明确本轮覆盖及语义未审状态。原 --facts、--review-dependencies 与历史治理事件输出已退出，不以空历史数据冒称完成审查。

工具输出 stdout，不创建报告、生成索引、缓存或审核事件。不跟随符号链接，不递归加载引用目标，不读取业务代码或历史事件库。运行数据不作为正文；多文件不是事务快照，执行处置前复核实际版本。

hash 仅归一 CRLF 为 LF，保留其余内容。引用包含可解析的真实声明关系，代码示例不计入；锚点仅对实际读入正文核对，未知语法保持 not-checked。引用次数不等于实际阅读次数，也不证明质量或可删除。

### 解释与限制

路径、hash、声明和关系只证明机械事实。引用不是语义裁决，无入链不证明闲置，声明可达不证明正式采用。读取上限、缺失、解析不支持等保持未知，不能填成零或通过。真实巡检仍按[公共方法](inspection.md)阅读、判断和报告。

graph 退出 0 表示限定采集完成，1 表示不完整；inspect 退出 1 表示有发现或覆盖不完整；错误参数或配置退出 2。退出码不代表正文已审或允许删除。

## 检查

验证初始化、状态、只读查询与使用统计；覆盖输入变化、范围限制、文件／锚点缺失、声明异常、预算、符号链接、重复参数及配置变化保护。records、compact、index 及旧历史参数须明确拒绝执行。测试与真实项目使用、独立接手分别报告。
