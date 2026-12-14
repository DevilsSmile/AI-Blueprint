# 项目文档使用统计

<!-- document-metadata -->
```json
{
  "schemaVersion": 1,
  "nature": "规范与方法",
  "subtype": "文档使用记录工具协议",
  "layer": "项目工作流",
  "topics": [
    "文档使用统计",
    "周期结算",
    "并发写入"
  ],
  "responsibility": "维护按日会话用途去重、统一写入、统计与手动周期结算的方法",
  "scope": "当前项目范围内Markdown的可观察读取；不代表语义理解、审核通过或删除授权",
  "upstream": [
    {
      "path": "ai-governance/docs/rules.md",
      "relation": "为生命周期巡检提供使用信号，不替代内容与证据判断"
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
    "scope": "2026-11-20用户确认实施的默认统计、按需建档及手动结算；实际验证见文末",
    "evidence": [
      "AGENTS.md#文档治理与轻量会话刷新"
    ]
  }
}
```
<!-- /document-metadata -->

## 正文

### 1. 范围与数据口径

项目默认统计，不需要开始指令，也不为全部文档预建节点。首次有效登记时建立累计阶段；未登记前报告的 startedAt 为 null。记录以仓库相对路径定位，数据结构为 `documents[文档路径][上海日期][真实会话UUID] = 固定用途数组`。相同文档、同日、同会话、同用途只保留一条，重复登记不写盘；不同用途或不同日期分别保留。使用会话数跨天、跨用途去重，日去重记录数不是实际读取次数。

固定用途：`development`开发／实施，`requirements`需求整理，`cases`用例设计，`testing`测试执行，`design`设计，`coordination`任务接手／路由，`inspection`巡检，`indexing`关系／统计扫描。indexing保留既有统计字段和值，表示扫描用途，不对应已退出的生成索引命令。按本次读取的实际用途选择，不按会话名称机械分类。巡检过程中为判断正确性读取的文档计inspection；实际进入获准修复时才计development。

范围直接复用项目配置 `scope.include/exclude`，不是全盘任意文件。本项目涵盖根AGENTS／README、ai-docs、蓝图、通用手册、专业配方、项目技能及tests下README；旧文档目录和治理框架自身排除。文件不存在、越界、符号链接、非Markdown、超出读取字节预算或空文件不登记。移动／改名按新路径重新记录，旧路径在noLongerInScope提示，不按相同文件名或内容自动继承。

数据路径由现有项目配置的 `execution.paths.writeLock` 父目录派生为 `document-usage/state.json`；本项目实际为 `ai-governance/runtime/document-usage/state.json`。该目录已有Git排除，所有使用同一项目目录的会话共享记录，不随代码提交。独立克隆或其他工作目录不自动合并；迁移项目机器或清理runtime前须保留该文件，否则不能恢复使用历史。

### 2. 阅读与补记

优先在一次调用中读取并登记，默认返回从指定起点开始的160行，按需要请求下一段，不为填统计重读有效上下文：

```powershell
node ai-governance/cli.mjs usage read --path ai-docs/02-project/project-guide.md --purpose coordination --from 1 --to 100
```

会话身份优先用实际 `CODEX_THREAD_ID`；没有该环境变量时必须传入工具／会话上下文已知的真实 `--session <UUID>`，不得编造。部分阅读返回partial、from、to及totalLines，统计只表明取出过部分内容，不代表整篇读完。调用前保证输出预算足以返回所需片段；出现截断时按实际需要补读，不宣称已覆盖整篇。

已通过Get-Content、CodeGraph等实际读取的范围内文档，可补记，无须为统计重复输出正文：

```powershell
node ai-governance/cli.mjs usage record --path ai-docs/03-workflows/development/README.md --purpose development
```

record验证文件仍存在、可读且在范围内，其返回attestation明确这是会话补记，不能独立证明此前内容已读。仅文件名扫描、链接发现或阅读计划不登记。工具内部为关系或统计扫描而读取文件不会自动增加统计；需要记录真实扫描用途时显式选择indexing。现有inspect／graph的只读保证不变。

默认统计依赖各会话使用上述入口或真实补记，不是文件系统监控。直接读取、自动注入AGENTS／提示词、其他工具和未刷新规则的既有会话可能漏记；汇总保留coverage说明。不读取应用私有会话数据库、不回溯补造历史访问、不自动发送会话刷新消息。

### 3. 查询与不活跃候选

```powershell
node ai-governance/cli.mjs usage report
node ai-governance/cli.mjs usage report --include-maintenance
node ai-governance/cli.mjs usage report --period "第一轮观察"
```

report只遍历范围内文件名并读取统计JSON，不读取正文、不初始化文档节点、不写入统计数据。默认忽略inspection／indexing计算正常任务活跃度，同时保留allSessionCount、allDailyRecords供识别只有扫描的文档；include-maintenance可将它们纳入。

当前范围的全部文档减去当前累计阶段内有相应用途记录的文档，得到inactiveCandidates。已结算周期不参与本轮取反。documents按使用会话数升序列出使用天数、最近使用日期、日去重记录数及用途分布；超出当前范围／已删除的旧记录另列noLongerInScope。新加入文档可能观察时间不足，不能仅凭零记录判断淘汰。发现限额或错误时discovery.complete为false，退出码1；已列结果只是部分范围，不能称全项目完整统计。

### 4. 用户触发周期结算

用户明确要求“整理文档统计周期”或明确同义请求时，执行者使用用户指定名称；未给名称时可用当次时间生成可辨识名称，并报告实际名称。不因日期、任务完成或归档自动运行：

```powershell
node ai-governance/cli.mjs usage close --name "第一轮观察"
```

在同一锁内按工具当前时间结算，保存起止时间、统计范围、候选及汇总，清除当前逐日明细，开启新累计阶段。周期只保留指标、用途汇总，不重复保存逐日会话ID明细；各周期的会话数不能直接相加当作跨周期独立会话数。空阶段不结算，同名周期拒绝重复执行；响应不明时先report --period核实，不改名盲目重试。

当前明细和所有周期汇总保存在同一JSON中，通过一次原子替换同时完成归档和切换。写入失败保留旧数据，不会先清空再保存；异常中断最多遗留待排查的锁／发布临时文件。独立新阶段即使在同日、同一会话读取也重新计数。记录所属日期与阶段以锁内登记时刻为准；读取在结算前、登记在结算后时进入新阶段，不能由调用者补填旧时间。

### 5. 并发与异常

使用登记与周期结算共用项目配置指定的写入锁，顺序为取得锁、读取最新状态、合并去重、安全保存、释放锁。等待最长10秒，超时明确失败，不能跳过锁写回旧快照；异常退出遗留锁时，先核实没有其他统计写入或结算进程再处理，不按锁龄自动抢占。项目配置变化、数据损坏、身份不符或结算范围发现不完整时拒绝写入，保留原文件供核对。

会话不直接编辑统计JSON。统计失败须报告本次未登记；正常任务可继续，但不能据此宣称统计覆盖完整。现行路径按项目配置绑定，不能自行选择临时替代数据文件。周期汇总增长由用户结算次数与文档数量决定；本文不授权删除已结算周期。

统计仅为巡检线索。故障恢复规则、低频业务资料及独有历史证据仍须按职责、有效性、替代来源与保留规则判断，不自动淘汰或归档正文。

## 检查

开发自检包括真实多进程更新与并发结算、按日去重和跨日独立会话数、巡检用途隔离、按需建档、当前范围取反、同日新阶段、坏数据及发现失败保护、失败读取和部分阅读。测试位于 `ai-governance/tests/document-usage.test.mjs`，运行 `node --test ai-governance/tests/document-usage.test.mjs`。测试使用系统临时目录并清理，不污染真实统计。

以上为脚本行为验证，不代表所有既有会话已经使用新入口或统计无遗漏；独立新会话使用效果待实际观察。
