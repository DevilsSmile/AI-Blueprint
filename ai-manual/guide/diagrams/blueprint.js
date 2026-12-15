diagrams.blueprint = {
  "group": "目录协作",
  "title": "通用蓝图运作",
  "summary": "如何将用户目标落实为可重复的工作方式？从已有资料起步，再用实践结果判断哪里值得调整。",
  "rows": [
    [
      {
        "id": "goal",
        "path": "ai-blueprint/collaboration.md",
        "title": "明确用户目标"
      }
    ],
    [
      {
        "id": "start",
        "path": "ai-blueprint/initialization.md",
        "title": "初始化与引导",
        "open": "initialization"
      }
    ],
    [
      {
        "id": "design",
        "path": "ai-blueprint/workflow-design.md",
        "open": "workflow"
      }
    ],
    [
      {
        "id": "assets",
        "path": "ai-blueprint/information-assets.md"
      },
      {
        "id": "adopt",
        "path": "ai-blueprint/project-adoption.md",
        "title": "项目适配与建设"
      }
    ],
    [
      {
        "id": "steward",
        "path": "ai-blueprint/project-steward.md"
      }
    ],
    [
      {
        "id": "work",
        "path": "ai-docs/03-workflows/",
        "title": "执行实际任务",
        "open": "daily"
      }
    ],
    [
      {
        "id": "learn",
        "path": "ai-blueprint/onboarding-and-evolution.md",
        "title": "实践反馈与演进",
        "note": "从真实试用中收集偏差。确认需要改变工作方式后，再回到流程设计。",
        "open": "decision"
      }
    ]
  ],
  "edges": [
    {
      "from": "goal",
      "to": "start"
    },
    {
      "from": "start",
      "to": "design"
    },
    {
      "from": "design",
      "to": "assets",
      "label": "整理依据"
    },
    {
      "from": "design",
      "to": "adopt",
      "label": "落实步骤"
    },
    {
      "from": "assets",
      "to": "steward"
    },
    {
      "from": "adopt",
      "to": "steward"
    },
    {
      "from": "steward",
      "to": "work"
    },
    {
      "from": "work",
      "to": "learn"
    },
    {
      "from": "learn",
      "to": "design",
      "label": "调整流程",
      "type": "back"
    }
  ]
};
