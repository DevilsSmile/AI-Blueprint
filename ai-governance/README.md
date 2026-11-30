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
  "adoption": {"status": "已采用", "scope": "已实现的统一治理入口与协议；真实存储切换和验证状态见项目适配及重构记录", "evidence": ["ai-governance/project/README.md"]}
}
```
<!-- /document-metadata -->

框架维护文档创建与生命周期规则、巡检任务、当前文档关系检查和文档使用统计。正文仍在项目自己的唯一维护位置；工具不替代实际内容审查。

## 当前能力

- init：预览或建立当地配置；status：查看范围、能力与锁路径。
- graph：查询当前声明、引用、锚点和职责关系。
- inspect：复用 graph 输出结构异常及实际覆盖，保持只读。
- usage：按日／会话／用途登记实际读取，report只读汇总，close仅在明确指令下结算周期。

完整参数见[操作说明](docs/operations.md)，统计口径见[使用协议](docs/document-usage.md)。[巡检清单](tasks/README.md)定位实际任务，展示不执行。2026-11-30用户确认取消治理事件、历史审查覆盖、证据压实和生成索引；records、compact、index及历史证据参数已退出。

## 独立使用与移植

复制本文件、cli.mjs、src/、docs/、templates/、所需tasks/与tests/；不要复制来源项目project/和runtime/。按目标事实先预览 init --check，获准后初始化。默认不将ai-governance作为被审对象，明确自治理授权也不自动扩大配置范围。

[架构](docs/architecture.md)、[规则](docs/rules.md)、[巡检方法](docs/inspection.md)和[操作说明](docs/operations.md)分别承担唯一正文。本地采用与验证限制见[项目适配](project/README.md)。
