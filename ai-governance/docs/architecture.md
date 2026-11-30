# 文档治理框架架构与生命周期

<!-- document-metadata -->
```json
{
  "schemaVersion": 1,
  "nature": "规范与方法",
  "layer": "项目工作流",
  "topics": ["文档治理", "可移植框架"],
  "responsibility": "确定框架与项目适配边界、轻量检查、使用统计、默认排除及数据保留契约",
  "scope": "已确认的重构设计；实现状态不由设计推定",
  "upstream": [{"path": "ai-blueprint/information-assets.md", "relation": "沿资产职责、唯一正文和生命周期设计框架"}],
  "owner": {"role": "文档治理框架维护职责", "policy": "ai-governance/docs/architecture.md#1-职责与权威"},
  "lifecycle": {"state": "维护中", "policy": "ai-governance/docs/architecture.md#5-生成保留与退出"},
  "adoption": {"status": "已采用", "scope": "用户确认的重构契约；具体实现以实际验证为准", "evidence": ["ai-governance/project/README.md"]}
}
```
<!-- /document-metadata -->

## 正文

### 1. 职责与权威

框架提供文档发现、轻量声明／关系检查与文档使用统计；[巡检清单](../tasks/README.md)及[公共方法](inspection.md)维护AI的实际调查和判断。工具不代替业务需求、工程规范或内容审查。[治理规则](rules.md)负责文档创建、维护与退出，[操作说明](operations.md)负责现行工具协议。

### 2. 可移植边界

只使用 Node 内置模块，不依赖 Git、Codex 或业务技术栈。新项目初始化只建立当地配置，不携带来源项目身份或使用数据。初始化与模板保留；调用统一通过CLI和正式项目配置，旧脚本入口及旧配置兜底已退出。本次不迁移目录。

### 3. 权限与执行

默认排除整个 ai-governance，外部引用不扩大被审范围；明确自治理授权后按限定问题执行。正常读取配置不属于自治理。只读任务不授权维护、删除、写入或消息。使用统计写入共用配置指定的锁，配置变化使旧上下文失效。

### 4. 当前事实与证据

当前文档由实际路径、状态与内容 hash 定位。graph 采集声明、链接和可核验锚点；inspect 直接复用该结果，报告异常与覆盖。工具不维护历史审查覆盖、处理信号或事件关联；实际判断和未决事项进入对应唯一正文，巡检接续信息按公共方法保留在当前任务中。

### 5. 生成保留与退出

不生成独立文档索引，不维护治理事件库或压实检查点。文档使用统计的当前明细与周期汇总按[统计协议](document-usage.md)保留，仅用户明确触发时结算；功能精简不能清空统计历史。普通正文与附件退出沿治理规则第7节执行。

### 6. 数据与发行

src 和 CLI 维护实现，docs 维护协议，tasks 维护巡检配置，templates 仅放无项目身份的输入，project 保存当地配置，runtime 保存文档使用数据及短期锁。移植不复制来源项目的 project 或 runtime 数据，不自动执行巡检、结算、消息或调度。
