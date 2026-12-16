# 全景图一致性巡检

<!-- document-metadata -->
```json
{
  "schemaVersion": 1,
  "nature": "规范与方法",
  "layer": "工作对象与任务安排",
  "topics": ["健康巡检", "全景图一致性巡检"],
  "responsibility": "检查项目工作流全景图与当前模板、数据和实际工作是否一致",
  "scope": "用户指定的流程或项目正式全景图与直接依据，不运行图中业务",
  "upstream": [{"path":"ai-blueprint/workflow-map.md#5-交付和更新","relation":"按正式图和数据的维护边界核查变化"}],
  "owner": {"role":"巡检配置维护者","policy":"ai-governance/docs/rules.md#6-维护责任与授权"},
  "lifecycle": {"state":"维护中","policy":"ai-governance/docs/rules.md#7-维护与退出"},
  "adoption": {"status":"不适用","scope":"通用只读方法，按目标项目实际入口核实","evidence":[]}
}
```
<!-- /document-metadata -->

## 正文

`FLOW-MAP-001` 仅由用户发起，遵循[巡检方法](../../docs/inspection.md)。默认只读，不运行图中业务，不触发[工作流一致性巡检](workflow-consistency.md)。

1. 从当地正式入口定位图、数据和依据，默认在 `tools/workflow-map/`。无图时建议首次绘制。旧图缺数据时保留成品，说明可从何处恢复，勿直接覆盖。
2. 有可信配套工具、数据和 Node.js 时运行 `node tools/workflow-map/generate.mjs --check`。区分模板变化、数据协议不兼容、成品不同步和工具不可用。缺条件仍可只读核对原文，标明未验证项。
3. 先看项目入口和工作流清单中新增、撤销、改名的流程，再从图中来源、节点及相邻交接反查正文和实际证据。核对职责、条件、人工参与、未打通环节与能力状态。指定局部范围时只查相关链路。成品生成一致不能证明项目事实仍然有效。

## 检查

报告范围、差异位置与依据、未知项和建议。区分无需处理、仅重新生成、恢复数据后重绘、局部更新和首次绘制。用户同时明确要求调整时，检查后另按[绘制工作流全景图](../../../ai-blueprint/workflow-map.md#5-交付和更新)执行已获准部分。
