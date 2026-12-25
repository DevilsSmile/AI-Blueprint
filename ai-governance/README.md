# 文档治理框架

<!-- document-metadata -->
```json
{
  "schemaVersion": 1,
  "nature": "索引与导航",
  "layer": "项目映射与认知入口",
  "topics": ["文档治理"],
  "responsibility": "定位文档维护规则、巡检任务、使用统计、轻量检查与项目适配",
  "scope": "框架入口；不定义业务事实或扩大执行权限",
  "upstream": [{"path": "ai-blueprint/information-assets.md", "relation": "本项目沿信息资产方法建设治理实现；其他项目重新绑定上游"}],
  "owner": {"role": "文档治理框架维护职责", "policy": "ai-governance/docs/rules.md#6-维护责任与授权"},
  "lifecycle": {"state": "维护中", "policy": "ai-governance/docs/rules.md#7-维护与退出"},
  "adoption": {"status": "不适用", "scope": "独立发行源码。采用范围与执行证据由使用项目维护。", "evidence": []}
}
```
<!-- /document-metadata -->

框架维护文档创建与生命周期规则、巡检任务、当前文档关系检查和文档使用统计。正文仍在项目自己的唯一维护位置；工具不替代实际内容审查。

## 当前能力

| 用途 | 入口 | 作用与边界 |
| --- | --- | --- |
| 文档创建、维护与退出 | [治理规则](docs/rules.md) | 判断文档职责、唯一正文、实际证据与退出条件 |
| 执行巡检 | [任务清单](tasks/README.md)、[公共方法](docs/inspection.md) | AI按所选配置阅读和判断；展示清单不执行任务 |
| 观察文档使用 | [使用统计](docs/document-usage.md) | usage登记读取、只读汇总；周期结算仅在明确指令下执行 |
| 检查当前文档结构 | [操作说明](docs/operations.md#只读统计与覆盖) | graph／inspect 核对声明、链接及[摘录规则的来源与落点](docs/operations.md#核对摘录规则的来源与落点)，具体含义需另行核对 |
| 接收蓝图 | [接收命令](docs/operations.md#接收命令) | 从可信交付包核验、比较、检查同步并按授权更新当前指纹，无需当地治理配置 |
| 接入工具 | [配置与接入](docs/operations.md#配置与接入) | 按目标项目事实准备正式配置，再用status校验；工具不创建配置 |

现行工具统一通过 `node ai-governance/cli.mjs` 进入，详细命令及限制见[操作说明](docs/operations.md)。项目使用本地 `ai-governance/project/config.json`绑定文档范围、项目身份和读取限额；统计数据的位置及保护规则见[使用统计协议](docs/document-usage.md#1-范围与数据口径)。

## 独立使用与移植

通用包默认提供治理工具、`tasks/general/` 和 `docs/` 的方法与配套协议，按实际成员生成 `tasks/README.md`。去除来源项目的采用声明和本地绑定，目标接收时从当地入口核对。按[巡检目录与命名](docs/inspection.md#71-巡检目录与命名)附带所选领域的专业方法，排除 `tasks/project/`。只读基础调查可直接使用原文，无须 CLI、Node、Git 或源项目配置。需要脚本时才按下列协议接入。

工具只依赖Node内置模块。src与CLI维护实现，docs维护协议，tasks维护巡检配置，project保存正式配置，runtime保存使用统计及短期锁。复制本文件、cli.mjs、src/、docs/、所需tasks/与tests/；排除来源的 `project/`、`runtime/` 和 `tasks/project/`。交付副本中将指向来源正式配置的链接改为目标待配置路径说明，按实际携带的任务更新导航，解除来源采用声明及当地绑定，核对剩余引用。工具随包提供，接收后按需启用。选择接入使用统计或轻量检查脚本时，按[配置协议](docs/operations.md#配置与接入)在授权范围准备正式配置，再运行status校验。默认不将ai-governance作为被审对象，明确自治理授权也不自动扩大配置范围。

[规则](docs/rules.md)、[巡检方法](docs/inspection.md)和[操作说明](docs/operations.md)分别承担唯一正文。

## 检查

运行 `node --test --test-isolation=none ai-governance/tests/framework.test.mjs ai-governance/tests/engines.test.mjs ai-governance/tests/document-usage.test.mjs`，分别验证配置读取与关系发现、轻量检查及错误边界、使用统计与并发结算。测试使用隔离样本，不能代替真实巡检、独立接手或跨项目实际采用的验证；具体任务状态仍由[巡检清单](tasks/README.md)及相应任务配置说明。
