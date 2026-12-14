# 软件工程配方 · 关键取舍

<!-- document-metadata -->
```json
{
  "schemaVersion": 1,
  "nature": "过程与证据",
  "layer": "项目工作流",
  "topics": ["软件验证","测试投入"],
  "responsibility": "说明选择验证时机和自动化投入的依据",
  "scope": "软件工程配方的适用条件，具体命令与验证结果留在各项目",
  "upstream": [{"path":"ai-blueprint/decision-evolution.md#3-一条记录怎样写","relation":"按主题保留关键取舍、来源与演变依据"}],
  "owner": {"role":"软件工程配方维护职责","policy":"ai-governance/docs/rules.md#6-维护责任与授权"},
  "lifecycle": {"state":"维护中","policy":"ai-governance/docs/rules.md#7-维护与退出"},
  "adoption": {"status":"不适用","scope":"回查取舍，实际效力和验证范围见对应正文","evidence":[]}
}
```
<!-- /document-metadata -->

[软件工程配方](README.md) · 仅在评估方法适用性时回查。

## SE-001 何时固化自动化检查

**方法选择** · [场景与断言](testing.md#4-从依据形成可执行场景) · [反复出现的问题](review.md#7-产物写回与演进)

2026-12-14，设计者指出高速迭代时，过早固定尚未稳定的业务细节会反复产生测试维护工作。采纳 AI 建议中的反例验证和复用已有防护，保留按需求成熟度选择实施顺序的空间，未将严格 TDD 定为默认流程。依据见本次工作流对照讨论及配方变更 `37a4c47e`。

AI 的适用性判断是优先保护稳定的业务意图，具体交互仍在探索时先验证关键未知。若规则稳定且回归代价高，可以先写测试。是否节省了维护成本仍须用项目实践判断。
