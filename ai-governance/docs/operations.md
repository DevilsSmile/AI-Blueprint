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
  "responsibility": "维护已实现 CLI 的输入、权限、输出和限制",
  "scope": "框架协议；具体完成状态另由真实建设记录维护",
  "upstream": [
    {
      "path": "ai-governance/docs/architecture.md",
      "relation": "展开框架操作或迁移协议"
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
      "ai-governance/reports/refactoring-2026-10-22.md"
    ]
  }
}
```
<!-- /document-metadata -->

## 正文

本文维护当前 CLI 协议；架构目标和未实现能力见[架构](architecture.md)及[迁移说明](migration.md)，不能把计划中的命令作为可用命令调用。

### 初始化

```powershell
node ai-governance/cli.mjs init --check
node ai-governance/cli.mjs init --input <初始化输入.json> --check
node ai-governance/cli.mjs init --input <同一输入.json>
```

默认根为 CLI 所在框架的父目录，`--root` 可指向另一真实目录，不要求 Git 或旧项目目录。输入路径按目标项目根解析，也可使用绝对路径；临时请求放系统临时目录。

输入可指定 name、scope、bindings、limits 及 execution；示例见[模板](../templates/initialization.json)。范围支持 `*`、`?` 和独占路径段的 `**`，不支持花括号、否定模式或绝对／上级路径。默认包含 `**/*.md`，排除根 dist、build、coverage；固定跳过 .git、node_modules、.codegraph、.expo 和链接。项目应进一步缩小实际范围。

bindings.entries、authority、blueprintRoots、skillRoots 都是项目根相对路径数组；没有绑定保持空，不根据名称认定权威。元数据声明沿用受支持的共同格式和性质／层级，蓝图根位置通过配置适配。模板不带项目 UUID、历史或已读状态。

预览只读且不创建目录；实际 init 只创建 `ai-governance/project/config.json`，随后向 stdout 输出初始关系网。初始化不是变更链 init，不登记正文身份，不发布、不留审查记录。预览生成的 UUID 只是候选，实际初始化或并发先成功的配置才是项目身份。

相同输入重复 init 保持现有项目身份；不带 input 时复用已有配置。不同配置拒绝覆盖，显式维护项目适配后再查。并发初始化采用独占创建；已有配置不同则报告冲突，不增加另一个配置文件。

### 查询

```powershell
node ai-governance/cli.mjs status
node ai-governance/cli.mjs graph
node ai-governance/cli.mjs graph --path docs/example.md
```

`--path` 可重复，限定本次正文范围，不递归加载目标全文。不指定路径时按配置发现。graph/status 只读输出，不生成新报告、批次或时间，关系视图保存须有相应授权。

默认排除 ai-governance，显式 path 也不能绕过；外部指向它的关系标 excluded-self，不检查目标存在性或正文。只有人类明确授权自治理才可使用 `graph --self-governance`；仍按配置限定正文，并排除 data/runtime/views 的普通正文发现。执行工具读取自身代码和配置不是自治理。

默认发现上限 10000 条目，正文 50 份／2 MiB，引用 5000 处，可在项目 limits 中调整。超限保持未覆盖；不能用上限代替 AI 任务的语义完成条件，也不测量实际模型额度。

### 输出及解释

- documents：实际路径、hash、字节、声明状态、未审语义状态及已声明上游可达性。
- relations：来源、位置、声明／解析依据、目标、存在性与已读取目标的锚点情况。
- referencesByTarget：范围内不同来源数、出现次数和自引，不等于全仓引用或实际阅读次数。
- cycles：引用及职责上游的已观察闭环，非穷尽；导航互引不直接判错。
- coverage：发现、读取及限额，显式切片与全范围分别表达；未读和缺绑定不算通过。
- fingerprint：配置、实际读取版本、发现清单和已检查目标存在性；不含当前时间，不是发布／清理指纹或已读证明。

declared-route-to-root 仅表示声明及已观察边的结构可达；不证明职责正确或已读全部上游。缺目标、缺声明、未知语法、超限分别表达。常用行内／引用式 Markdown、有效顶部声明受支持；裸路径、HTML 等不猜测。多文件不是事务快照，执行处置前重新核对。

退出 0 表示请求完成且配置范围内采集未超限；1 表示采集不完整；2 为参数、配置或执行错误。0 不表示内容合规，也不表示链接全部有效；实际缺陷从字段和 AI 核验判断。init 成功写配置但关系扫描不完整时可退出 1，重试沿用该配置。

### 执行上下文与统一分支

scope 定义观察范围；execution.tracking 定义身份登记、索引和终态核对范围，未指定时沿用观察范围。execution.paths 可显式绑定存储，未指定时采用框架原生 data/views/runtime 位置。输出及状态路径不能互相重叠，不能写入 .git 等控制目录；已登记的历史路径按历史解析，不因当前范围变化失效。

每次调用独立加载上下文，不同项目互不覆盖。项目配置改变使已加载的旧写入上下文在获得锁后拒绝继续；这不能约束编辑器或原有尚未升级的旧进程，切换前仍需明确暂停窗口。所有实际写入共用配置指定的发布锁，预览不建锁。

| 分支 | 用途及唯一协议 | 权限 |
| --- | --- | --- |
| changes | [变更、发布与同步](synchronization.md)；参数见 changes --help | 登记、发布分别获得对应授权 |
| retention | [会话引用及变更历史保留](synchronization.md#9-会话引用与确认清理) | 实际已读才 ack；prune 默认只读 |
| records | [治理批次留证](records.md) | 只记录实际事件，不执行正文处置 |
| dashboard | [汇总数据面板](dashboard.md)：update生成，view只定位 | 更新只保存本地统计，不授予其他维护权限 |
| inspect | [只读事实统计](statistics.md) | 输出不授权修复或刷新会话 |
| index | 生成已配置范围的当前快照；--check 只读 | 实际更新不登记历史或发送 |
| compact | [治理记录压实](retention.md) | 默认预览；确认清理及最新指纹后执行 |
| migrate | [单一存储切换](migration.md#5-迁移命令与凭据) | 默认预览；明确暂停、切换授权和消费者依据 |

参数路径均按目标项目根解析。CLI --self-governance 只在明确自治理授权范围内使用，不自行扩大 scope 或创建框架身份。格式、原始字段和实际语义分别核对；使用 --help 不执行维护。

已实现同步、会话引用、统一留证、保留、压实及迁移分支；没有后台调度。原脚本仅是兼容入口，所有入口读取同一配置并调用同一引擎，不通过 graph 自动恢复、登记、发布或处理会话。

## 检查

<a id="测试与限制"></a>

### 工具维护验证

验证对象为本文的初始化、查询和执行上下文，测试入口如下。按实际改动选择验证并报告被测版本、执行范围、结果和未覆盖项；所选用例通过只证明对应覆盖，不代替真实项目初始化、迁移或业务验收。

```powershell
node --test --experimental-test-isolation=none ai-governance/tests/framework.test.mjs
```
