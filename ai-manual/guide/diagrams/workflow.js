diagrams.workflow = {
  "group": "工作专题",
  "title": "工作流设计",
  "summary": "用最小范围的真实任务试用流程。检查不通过时，回到有问题的步骤调整后再试。",
  "rows": [
    [
      {
        "id": "goal",
        "path": "ai-blueprint/collaboration.md",
        "title": "明确工作目标"
      }
    ],
    [
      {
        "id": "survey",
        "path": "ai-docs/03-workflows/",
        "title": "调查现有做法"
      }
    ],
    [
      {
        "id": "design",
        "path": "ai-blueprint/workflow-design.md",
        "title": "识别工作节点",
        "note": "明确各节点的输入、产出、责任和停止条件。"
      }
    ],
    [
      {
        "id": "handoff",
        "path": "ai-docs/03-connections/",
        "title": "设计交接关系"
      },
      {
        "id": "rules",
        "path": "ai-docs/03-standards/",
        "title": "确定检查条件"
      }
    ],
    [
      {
        "id": "minimum",
        "path": "ai-blueprint/project-adoption.md",
        "title": "建立最小可用流程"
      }
    ],
    [
      {
        "id": "trial",
        "path": "ai-docs/04-modules/",
        "title": "实际试用",
        "note": "以一份真实讲义试走编辑、核对和交付，确认原文缺失时能否退回。"
      }
    ],
    [
      {
        "id": "adopt",
        "path": "ai-blueprint/onboarding-and-evolution.md",
        "title": "确认采用范围",
        "note": "明确哪些做法已经采用、哪些场景尚未验证。"
      }
    ],
    [
      {
        "id": "map",
        "path": "tools/workflow-map/",
        "title": "绘制工作流全景图",
        "note": "当你希望看到整套工作怎样运转时，请 AI 根据实际采用的流程和项目资料制图。日常工作不自动重绘。"
      }
    ]
  ],
  "edges": [
    {
      "from": "goal",
      "to": "survey"
    },
    {
      "from": "survey",
      "to": "design"
    },
    {
      "from": "design",
      "to": "handoff"
    },
    {
      "from": "design",
      "to": "rules"
    },
    {
      "from": "handoff",
      "to": "minimum"
    },
    {
      "from": "rules",
      "to": "minimum"
    },
    {
      "from": "minimum",
      "to": "trial"
    },
    {
      "from": "trial",
      "to": "adopt",
      "label": "符合预期"
    },
    {
      "from": "trial",
      "to": "design",
      "label": "调整设计",
      "type": "back"
    },
    {
      "from": "adopt",
      "to": "map",
      "label": "需要时",
      "type": "optional"
    }
  ]
};
