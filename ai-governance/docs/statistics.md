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
  "scope": "当前正文和治理证据的事实视图；不维护版本台账或执行语义审核",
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

### 1. 用途与入口

统一统计读取当前正文、声明、引用及按请求读取的治理证据，不保存文档演进历史，不检查登记发布状态。`node ai-governance/cli.mjs inspect --path <正文>` 可重复 path；或以 --discover 按配置动态发现。

--facts 才附加治理 JSON 记录，--review-dependencies 明确核对直接规则和任务版本。仅允许读取 Markdown 的巡检不能通过工具间接读取 JSON；未获扩展授权时读取必要正文并报告证据缺口。完整参数从 inspect --help 进入。

### 2. 范围与只读保证

默认按项目 limits 约束正文份数、字节、引用及发现条目；可用 --max-files、--max-bytes、--max-references、--max-discovery-entries 定向调整。--discover 不会扩大正文权限；框架默认排除，运行数据及生成索引不作为正文。

工具输出 stdout，不创建报告、缓存、审查时间或审核事件。不跟随符号链接，不递归加载引用目标，不读取业务代码或代码审查台账。多文件不是事务快照；执行处置前复核实际版本。

### 3. 输出与覆盖

报告 protocol 4：scope 给出实际读取、未覆盖、预算和发现情况；documents 给出当前状态、完整 SHA-256、字节及声明；facts（仅显式请求时）给出 relations、referencesByTarget、cycles、governance、reviewEvidence、processingSignals。

hash 仅归一 CRLF 为 LF，保留其余内容。引用包含可解析的真实声明关系，代码示例不计入；锚点仅对实际读入正文核对，未知语法保留 not-checked。引用次数不等于实际阅读次数，也不证明质量或可删除。

治理证据按路径和 hash 关联，规则／任务版本未读则覆盖未知，部分阅读不能成为整篇已审；规则或内容变化使旧覆盖失效。旧 documentId／recordId 只作为保留的历史附注，不查文档变更链，不自动继承迁移前的覆盖。

异常 JSON、重复事件、悬空的治理事件引用及替代分叉保持不完整；当前正文仍可单独采集。没有记录只表示未观察到证据，不代表从未审查。机械扫描不会刷新审查时间或自动消费处理信号。

## 检查

分别核对当前文档发现、声明、引用、版本变化、预算、只读行为、证据损坏、信号核验及判据覆盖。文档数量可从当前索引查询，不再提供独立 HTML 面板。
