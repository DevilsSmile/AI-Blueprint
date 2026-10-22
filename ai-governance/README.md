# 文档治理框架

<!-- document-metadata -->
```json
{
  "schemaVersion": 1,
  "nature": "索引与导航",
  "layer": "项目映射与认知入口",
  "topics": ["文档治理"],
  "responsibility": "定位可移植治理框架、当前能力、项目适配和重构状态",
  "scope": "框架入口；不定义业务事实或扩大执行权限",
  "upstream": [{"path": "ai-blueprint/information-assets.md", "relation": "本项目沿信息资产方法建设治理实现；其他项目重新绑定上游"}],
  "owner": {"role": "文档治理框架维护职责", "policy": "ai-governance/docs/architecture.md"},
  "lifecycle": {"state": "维护中", "policy": "ai-governance/docs/architecture.md"},
  "adoption": {"status": "已采用", "scope": "已实现的统一治理入口与协议；真实存储切换和验证状态见项目适配及重构记录", "evidence": ["ai-governance/reports/refactoring-2026-10-22.md"]}
}
```
<!-- /document-metadata -->

本目录是文档治理框架的新归属。框架提供方法、工具和任务执行基础；项目通过配置绑定范围、入口、权威和蓝图。被治理的需求、业务、设计及工程文档继续保留各自唯一正文，不移入本目录。

默认不检查 `ai-governance/`，即使外部文档引用它也不沿链纳入。只有人类明确授权自治理，才使用相应范围及 `--self-governance`。正常读取配置、保存已授权结果、再生成视图、清理本次临时输出不属于自治理；授权过的历史清理仍须遵守原确认协议。

## 当前能力

- `init`：预览或创建项目配置，同时输出限定覆盖的初始关系网；不建立变更基线、不补造历史。
- `graph`：复用共享发现器和 Markdown 解析，读取当前工作区并输出声明、引用、入链计数、闭环及声明上游可达性。默认只输出，不保存快照或审核时间。
- `status`：读取项目配置并说明当前入口和限制。
- `dashboard update`／`dashboard view`：[数值面板](docs/dashboard.md)按需采集或只打开已有HTML；目录和整体指标不展示逐份文档，首次基线与最近90次有效采集本地保留。
- changes／retention／records／inspect／index：同一引擎下的登记、发布、会话基线、留证、事实和索引；参数与数据位置由项目配置唯一指定。
- compact：按明确替代关系、保留期和跨类型依赖预览或受权压实，使用固定位置检查点，不逐次保存快照。
- migrate：只读预览及受权单一存储切换，保留原事件与未发布状态，失败可按凭据恢复。

完整方法与参数见[操作说明](docs/operations.md)，目标职责和保留机制见[架构](docs/architecture.md)，分批切换与恢复条件见[迁移说明](docs/migration.md)。当前项目采用及范围见[项目适配](project/README.md)，本批证据及未完成部分见[重构记录](reports/refactoring-2026-10-22.md)。

## 独立使用与移植

只复制本文件、`cli.mjs`、`src/`、`docs/`、`templates/`、`tasks/` 和需要的 `tests/`（包含其 fixtures）；不要复制宿主 scripts 兼容适配器。不要复制来源项目的 `project/`、`data/`、`runtime/`、`views/` 或 `reports/`。本目录不存在的类别不要创建空目录。

在目标项目根目录运行：

```powershell
node ai-governance/cli.mjs init --check
node ai-governance/cli.mjs init
node ai-governance/cli.mjs graph
```

需要明确范围和依据时，以[初始化输入样例](templates/initialization.json)为起点，先修改为目标项目实际信息，再通过 `init --input <JSON路径> --check` 预览。不能照抄来源项目业务、身份、已读状态或历史验证。

初始化即可得到覆盖明确的机械关系网；声明的合理性、实际吸收和保留价值由 AI 按任务核验。没有声明、没有权威绑定或没有历史分别保持未知，不能因为初始化成功认定全部文档已治理。

## 任务与完整规则

[巡检清单](tasks/README.md)仅定位3项只读配置；[巡检方法](docs/inspection.md)维护共同流程，[治理规则](docs/rules.md)维护创建声明与生命周期，[同步协议](docs/synchronization.md)维护发布、提示与实际已读，[留证协议](docs/records.md)和[保留协议](docs/retention.md)各维护自身执行条件。分支消费同一事实基础，不另建历史库。

复制后的来源元数据仅解释框架来历，不代表目标项目采用；初始化绑定目标项目的有效入口和上游，缺失保持未知，不要求目标项目复制来源目录。
