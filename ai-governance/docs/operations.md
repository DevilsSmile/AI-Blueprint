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
  "adoption": {"status": "不适用", "scope": "独立发行源码。采用范围与执行证据由使用项目维护。", "evidence": []}
}
```
<!-- /document-metadata -->

## 正文

### 接收命令

从可信来源取得完整新包后，在目标根目录使用包内工具。将示例中的 `Delivery` 替换为含 `manifest.md` 的蓝图目录原名。按[交付结构](../../ai-blueprint/package-reception.md#2-交付结构与核验)从统一发行包接收时，使用复制到目标根目录的 `AI-Blueprint-Package`。不要将外层目录传给 `--package`。只需 Node.js 内置模块，不依赖 Git、治理配置或来源工程。工具只写单份基线，不安装、删除文件或代替授权。指纹检查不能证明来源可信。

```powershell
node Delivery/ai-governance/cli.mjs reception verify
node Delivery/ai-governance/cli.mjs reception compare --root .
node Delivery/ai-governance/cli.mjs reception compare --root . --conflicts
node Delivery/ai-governance/cli.mjs reception compare --root . --changed
node Delivery/ai-governance/cli.mjs reception compare --root . --path ai-blueprint/README.md
```

- 默认包是运行中工具所在的交付目录，可用 `--package` 指定同协议的独立包。每条命令均核验本批文件、清单、身份及指纹，比较前无需另跑 verify。退出码 0 表示命令完成，1 表示接收或同步受阻，2 表示输入、证据或工具出错。只读比较成功不等于允许替换。
- compare 默认仅摘要。优先查 `missingDomains`、`addedDomains`、`multipleDomains` 和待核配方。缺少已有领域须换完整包，跨领域要核实用户意图。旧项目根据当地记录用 `--existing-domain ID` 补充已收领域。确认独立自建的候选配方用 `--local-recipe 目录名` 说明，不能豁免已接收领域。这些选项可重复，后续检查沿用。
- `--changed` 列非同一项和移动候选，`--conflicts` 仅聚焦双方变化、缺失等高优先项，`--path` 给单条 A/B/C 指纹。前次缺基线的差异属未知。只比较发行路径，范围内当地独有文件仅列名。未扫描项目其他目录，吸收到当地正文的内容按建设映射另查。指纹不同也可能只是换行差异。按[升级规则](../../ai-blueprint/project-upgrade.md)判定实际处置和影响。

正式同步后，在已存在的 `ai-docs/02-project/` 核对并按授权保存。脚本没有通用文件写入功能。

```powershell
node Delivery/ai-governance/cli.mjs reception check --root .
node Delivery/ai-governance/cli.mjs reception save --root . --expect <check返回的expect>
```

- check 只读核验正式文件，蓝图不得混入旧条目。旧版随附手册仍参与差异检查，按[升级方法](../../ai-blueprint/project-upgrade.md)核实当地内容与授权，接收命令不会删除文件。旧手册有残留时先停止保存基线，按授权承接和移出旧文件后再检查。其他区域已有明确当地适配时，逐项传 `--adapted ai-governance/tasks/README.md` 等相对路径，并在 save 中沿用。仅允许存在且已核准的差异，不能跳过缺失文件。仍须核对未交付项、实际导航、用户扩展及项目能力。
- 必要验证通过后，save 重新核对同一包、基线与现场，按检查指纹更新 `ai-docs/02-project/blueprint-baseline.json`，同内容不重写。不要并发接收。中断后重新比较；发现损坏时保留现场，查明归属后再处置。清理前重新核对交付目录，不依据历史摘要删除。
- 缺 Node.js 时用系统已有工具核对实际字节和清单，仅保存 `{"schemaVersion":1,"version":"实际版本","domains":[],"files":{}}` 同结构的当前基线。填实领域 ID 数组及全部正式路径到 `sha256` 的映射，排除包根 README 和 manifest。缺 Git 不影响接收。仅能阅读文档时仍可继续分析和非破坏性建设，不能证明安全时暂停受影响的覆盖和清理。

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

#### 核对摘录规则的来源与落点

假设 `docs/task.md` 的「实施」一节摘取了 `docs/rules.md` 中「尺寸」一节的规则。在执行文档的[顶部声明](rules.md#33-执行正文的派生知识)中加入下面的字段，保留其他必填字段。

```json
{
  "knowledgeSources": [
    { "source": "docs/rules.md#尺寸", "target": "实施", "scope": "间距与例外" }
  ]
}
```

在已配置检查范围的项目中，显式选中这两篇文档。

```sh
node ai-governance/cli.mjs inspect --path docs/task.md --path docs/rules.md
```

在 `relations` 中查看 `kind=knowledge-source`。这里的 `source` 是执行文档，`target` 是原文文件。执行位置看 `consumerAnchorStatus`，原文章节看 `anchorStatus`。按原文文件和章节筛选这些关系，可以找到检查范围内已登记的引用者。这类关系计入入链统计，职责上游仍由 `upstream` 决定。

- 声明格式有误、执行位置无法定位、来源缺失或原文章节已确认不存在时，查看 `findings`。
- 原文存在但未读取，或标题语法无法判定时，查看 `uncheckedKnowledgeSources`。只检查执行文档不会递归读取原文，即使退出码为 0 也可能需要补查。
- 读取或解析达到限额时，查看 `coverage`。尚未解析的关系不会出现在待核对列表中。

两端标题不变时，间距从 4 改到 8 仍可能造成差异。按[双向核对方法](../tasks/general/document-content-compliance.md#派生知识的双向核对)复查数值、条件、例外和未登记的执行步骤。工具不会自动判定语义一致或修改正文。

工具输出 stdout，不创建报告、生成索引、缓存或审核事件。不跟随符号链接，不递归加载引用目标，不读取业务代码或历史事件库。运行数据不作为正文；多文件不是事务快照，执行处置前复核实际版本。

hash 仅归一 CRLF 为 LF，保留其余内容。引用包含可解析的真实声明关系，代码示例不计入；锚点仅对实际读入正文核对，未知语法保持 not-checked。引用次数不等于实际阅读次数，也不证明质量或可删除。

### 解释与限制

路径、hash、声明和关系只证明机械事实。引用不是语义裁决，无入链不证明闲置，声明可达不证明正式采用。读取上限、缺失、解析不支持等保持未知，不能填成零或通过。真实巡检仍按[公共方法](inspection.md)阅读、判断和报告。

graph 退出 0 表示限定采集完成，1 表示不完整；inspect 退出 1 表示有发现或覆盖不完整；错误参数或配置退出 2。退出码不代表正文已审或允许删除。

## 检查

验证正式配置读取、状态、只读查询与使用统计；覆盖输入变化、范围限制、文件／锚点缺失、声明异常、预算、符号链接、重复参数及配置变化保护。init、records、compact、index及旧历史参数须明确拒绝执行。测试与真实项目使用、独立接手分别报告。
