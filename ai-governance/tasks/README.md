# 项目巡检清单

本目录提供[通用巡检方法](../docs/inspection.md)和以下可选任务。使用项目按实际情况选择并配置。

## 通用巡检

- [决策吸收巡检](general/decision-absorption.md) · DEC-ABSORB-001
  - 按主题核对决定、实践和正式规范，提出吸收与保留建议。
  - 范围为用户发起的项目只读巡检，排除治理框架自身。
- [项目文档目录结构同步巡检](general/directory-structure.md) · DOC-STRUCTURE-001
  - 对照预设一级目录与项目实际结构，识别增减、冲突和资料承接范围。
  - 范围为项目文档根的预设一级目录及直接受影响的资料，排除用户扩展。
- [检查项目中文档内容是否符合规范](general/document-content-compliance.md) · DOC-CONTENT-001
  - 核对文档职责、依据和图文一致性，追溯摘录规则的出处并反查受影响的执行步骤。
  - 范围为当前项目按配置绑定范围；默认只读、排除框架自身。
- [文档保留价值与生命周期巡检](general/document-lifecycle.md) · DOC-LIFECYCLE-001
  - 引导AI核查各类文档资产及关联附件，判断持续用途、完成范围、正式承接与退出条件。
  - 范围为项目文档、阶段资料及直接关联附件；默认只读调查，按本配置覆盖文件格式。
- [工作流一致性巡检](general/workflow-consistency.md) · FLOW-CONSISTENCY-001
  - 追踪已采用工作流的实际入口、依赖、交接和结果。
  - 范围为用户发起的项目只读巡检，排除治理框架自身。
- [全景图一致性巡检](general/workflow-map-consistency.md) · FLOW-MAP-001
  - 检查项目工作流全景图与当前模板、数据和实际工作是否一致。
  - 范围为用户指定的流程或项目正式全景图与直接依据，不运行图中业务。

## 软件工程巡检

- [无效代码巡检与清理](professional-software-engineering/code-dead-cleanup.md) · CODE-DEAD-001
  - 提供无效代码巡检与清理的检查判据与结论分类。
  - 范围为软件工程项目，具体入口、例外与验证条件取自目标项目。
- [潜在过度封装巡检](professional-software-engineering/code-over-abstraction.md) · CODE-ABSTRACTION-001
  - 提供潜在过度封装巡检的检查判据与结论分类。
  - 范围为软件工程项目，具体入口、例外与验证条件取自目标项目。
- [跨文件同类功能巡检](professional-software-engineering/code-similar-functionality.md) · CODE-SIMILAR-001
  - 提供跨文件同类功能巡检的检查判据与结论分类。
  - 范围为软件工程项目，具体入口、例外与验证条件取自目标项目。
- [需求与实现一致性巡检](professional-software-engineering/requirements-implementation-consistency.md) · REQ-IMPL-001
  - 提供需求与实现一致性巡检的检查判据与结论分类。
  - 范围为软件工程项目，具体入口、例外与验证条件取自目标项目。
