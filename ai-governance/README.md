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

框架维护当前文档发现、索引、关系检查、治理证据、证据压实及按需文档使用统计。文档正文仍在项目自己的唯一维护位置；没有独立文档版本台账、登记发布步骤或 HTML 数据面板。

## 当前能力

- init：预览或建立项目配置，不创建历史身份；graph：查询当前声明、引用和职责关系。
- index：按索引范围更新固定 JSON／Markdown 快照；--check 只读。
- inspect：按明确路径或动态发现读取当前正文；--facts 附加实际治理证据，--review-dependencies 核对直接判据版本。
- records：校验当前路径、hash、规则与任务版本，追加真实信号、审查和处置证据。
- compact：按明确替代及依赖关系预览或受权压实治理证据，不删除项目正文。
- usage：默认按需记录文档的日／会话／用途，report只读查询，close仅在用户明确指令下结算周期；[方法与覆盖限制](docs/document-usage.md)。

完整参数见[操作说明](docs/operations.md)；[巡检清单](tasks/README.md)仅定位实际任务，展示不执行。

## 独立使用与移植

复制本文件、cli.mjs、src/、docs/、templates/、所需 tasks/ 和对应 tests/；不要复制来源项目 project/、data/、runtime/、views/、reports/。按目标事实准备模板，先运行 `node ai-governance/cli.mjs init --check`，获准后 init。首次不会复制项目身份或过去的审查状态。

默认不将 ai-governance 作为被审对象。正常读取配置及保存获准证据不属于自治理；显式审查框架仍须人类授权与 --self-governance。字段、数量、工具成功和索引存在均不证明正文正确、正式采用或 AI 已读。

[架构](docs/architecture.md)、[规则](docs/rules.md)、[巡检方法](docs/inspection.md)、[统计](docs/statistics.md)、[留证](docs/records.md)及[证据保留](docs/retention.md)分别承担唯一正文。当地采用以[项目适配](project/README.md)和真实证据为准。
