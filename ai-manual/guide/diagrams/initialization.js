diagrams.initialization = {
  "group": "工作专题",
  "title": "项目初始化",
  "summary": "从独立的迁移包开始。恢复已有工作，确认实际接收范围，最后确保离开临时包仍能继续。",
  "rows": [
    [
      {
        "id": "package",
        "path": "ai-blueprint/package-reception.md",
        "title": "读取与核验迁移包"
      }
    ],
    [
      {
        "id": "survey",
        "path": "ai-docs/02-project/",
        "title": "调查项目现状"
      }
    ],
    [
      {
        "id": "guide",
        "path": "ai-blueprint/initialization.md",
        "title": "补齐必要问答"
      }
    ],
    [
      {
        "id": "design",
        "path": "ai-blueprint/workflow-design.md",
        "title": "工作流设计",
        "note": "复用适用的流程，补齐目标、交接和检查条件。",
        "open": "workflow"
      }
    ],
    [
      {
        "id": "structure",
        "path": "ai-governance/tasks/general/directory-structure.md",
        "title": "核对预设目录",
        "note": "保护用户扩展，列出实际需要补齐的内容。"
      },
      {
        "id": "methods",
        "path": "ai-blueprint/project-adoption.md",
        "title": "确认建设范围",
        "note": "说明正式落点、本次工作和临时包的清理范围。"
      }
    ],
    [
      {
        "id": "adopt",
        "path": "ai-docs/",
        "title": "按授权建设项目文档",
        "open": "documents"
      }
    ],
    [
      {
        "id": "verify",
        "path": "ai-blueprint/onboarding-and-evolution.md",
        "title": "核对独立接手",
        "note": "在正式入口验证能否恢复资料、继续一项任务，并保留当前接收指纹和未完事项。"
      }
    ],
    [
      {
        "id": "complete",
        "path": "ai-manual/",
        "title": "交付使用说明",
        "note": "满足退出条件后按授权清理临时包。报告可用能力、限制与试用结果，给出第一句示例。"
      }
    ]
  ],
  "edges": [
    {
      "from": "package",
      "to": "survey"
    },
    {
      "from": "survey",
      "to": "guide"
    },
    {
      "from": "guide",
      "to": "design"
    },
    {
      "from": "design",
      "to": "structure"
    },
    {
      "from": "design",
      "to": "methods"
    },
    {
      "from": "structure",
      "to": "adopt"
    },
    {
      "from": "methods",
      "to": "adopt"
    },
    {
      "from": "adopt",
      "to": "verify"
    },
    {
      "from": "verify",
      "to": "complete",
      "label": "符合条件"
    },
    {
      "from": "verify",
      "to": "adopt",
      "label": "缺少依据",
      "type": "back"
    }
  ]
};
