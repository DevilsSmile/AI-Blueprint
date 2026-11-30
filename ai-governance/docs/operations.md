# 文档治理工具与配置接入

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
  "scope": "现行工具协议；采用范围沿AGENTS，内容判断由对应任务负责",
  "upstream": [
    {
      "path": "ai-governance/docs/rules.md#10-统一统计与现有工具",
      "relation": "承接统一事实采集及只读查询的工具协议"
    }
  ],
  "owner": {
    "role": "文档治理框架维护职责",
    "policy": "ai-governance/docs/rules.md#6-维护责任与授权"
  },
  "lifecycle": {
    "state": "维护中",
    "policy": "ai-governance/docs/rules.md#7-维护与退出"
  },
  "adoption": {
    "status": "已采用",
    "scope": "当前CLI输入输出和配置协议；采用范围沿项目AGENTS，不扩大发布、发送或清理权限",
    "evidence": [
      "AGENTS.md#文档治理与轻量会话刷新",
      "AGENTS.md#项目事实文档入口"
    ]
  }
}
```
<!-- /document-metadata -->

## 正文

### 配置与接入

仅迁移蓝图正文或由AI按方法开展巡检时，不要求接入本工具。选用文档使用统计或轻量检查脚本时，在授权范围内准备目标项目的 `ai-governance/project/config.json`，再运行 `node ai-governance/cli.mjs status` 校验。CLI只读取和校验配置，不创建、修复或覆盖配置；init命令及独立初始化模板已退出。

正式配置使用严格JSON，以下字段完整提供，未知字段拒绝：

| 字段 | 类型与要求 |
| --- | --- |
| schemaVersion、frameworkVersion | 当前均为整数1 |
| projectId | 小写标准UUID；每个新项目单独生成一次，已有项目沿用原值，不复制来源项目ID |
| name | 目标项目名称，非空字符串 |
| scope.include、scope.exclude | 路径模式数组；include至少一项，exclude可为空，按目标实际文档目录填写 |
| bindings.entries、authority、blueprintRoots、skillRoots | 四个数组均须存在；值为目标仓库相对路径，无对应绑定时用空数组 |
| limits.maxEntries、maxFiles、maxBytes、maxReferences | 正整数，分别限制发现条目、正文文件、总字节和引用数量；当前项目为10000、50、2097152、5000，目标按需要确定 |
| execution（可选） | 若提供，仅含paths，paths仅含writeLock；默认锁为ai-governance/runtime/write.lock |

路径使用仓库相对路径及 /，不得越界。scope支持 *、? 和独占段 **，排除.git、node_modules、.codegraph、.expo与符号链接；框架自身默认排除。--self-governance只表达已取得的自治理授权，不扩大include范围。

已有配置先核对再修改，不能为重新接入工具重建projectId或覆盖未知改动。读取统计已有明细／周期时，项目身份必须匹配。文档使用数据从writeLock父目录派生，位置及保留规则见[统计协议](document-usage.md)；修改锁位置会改变统计数据定位，不能当作普通配置格式调整。

graph、inspect、status和usage运行时读取正式配置，缺失或损坏时明确失败，不使用旧目录兜底、不自动初始化。修改配置使已加载的旧写入上下文失效。准备文件、校验成功和实际业务／巡检验证分别说明；status成功不证明工具已经执行内容审查。

### 查询与输出

- `node ai-governance/cli.mjs status`：读取实际配置、能力与锁路径。
- `node ai-governance/cli.mjs graph [--path <正文>]`：查询当前声明、链接、锚点及职责关系；没有 path 时按范围发现。
- `node ai-governance/cli.mjs inspect --path <正文>` 或 inspect --discover：复用 graph，附加结构检查发现和覆盖摘要。
- `node ai-governance/cli.mjs usage read|record|report|close`：统一阅读／真实补记、只读汇总及用户触发的周期结算；完整身份、口径与覆盖限制见[文档使用统计](document-usage.md)。

均可使用 --root <真实项目目录>，不需要第三方依赖。统一命令清单通过 `node ai-governance/cli.mjs --help` 查看；inspect和usage的参数通过各自的--help查看。inspect／graph不自动写入使用统计。

### 只读统计与覆盖

inspect 的 --path 可重复；--candidate 只标记待核查路径，不代表已审。--discover 按配置动态发现。默认按项目 limits 约束正文份数、字节、引用及发现条目；可用 --max-files、--max-bytes、--max-references、--max-discovery-entries 定向调整。完整参数从 `node ai-governance/cli.mjs inspect --help` 进入。

inspect 报告 protocol 5：scope 给出实际读取、未覆盖、预算和发现情况；documents 给出当前状态、完整 SHA-256、字节和声明；relations、referencesByTarget、cycles 给出链接／声明关系、入链统计和循环；findings 给出文件、声明及引用异常。coverage 明确本轮覆盖及语义未审状态。原 --facts、--review-dependencies 与历史治理事件输出已退出，不以空历史数据冒称完成审查。

工具输出 stdout，不创建报告、生成索引、缓存或审核事件。不跟随符号链接，不递归加载引用目标，不读取业务代码或历史事件库。运行数据不作为正文；多文件不是事务快照，执行处置前复核实际版本。

hash 仅归一 CRLF 为 LF，保留其余内容。引用包含可解析的真实声明关系，代码示例不计入；锚点仅对实际读入正文核对，未知语法保持 not-checked。引用次数不等于实际阅读次数，也不证明质量或可删除。

### 解释与限制

路径、hash、声明和关系只证明机械事实。引用不是语义裁决，无入链不证明闲置，声明可达不证明正式采用。读取上限、缺失、解析不支持等保持未知，不能填成零或通过。真实巡检仍按[公共方法](inspection.md)阅读、判断和报告。

graph 退出 0 表示限定采集完成，1 表示不完整；inspect 退出 1 表示有发现或覆盖不完整；错误参数或配置退出 2。退出码不代表正文已审或允许删除。

## 检查

验证正式配置读取、状态、只读查询与使用统计；覆盖输入变化、范围限制、文件／锚点缺失、声明异常、预算、符号链接、重复参数及配置变化保护。init、records、compact、index及旧历史参数须明确拒绝执行。测试与真实项目使用、独立接手分别报告。
