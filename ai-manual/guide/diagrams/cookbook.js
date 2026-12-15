diagrams.cookbook = {
  "group": "目录协作",
  "title": "专业配方运作",
  "summary": "专业方法怎样变成项目自己的做法？没有合适配方时，也能从真实任务设计流程。",
  "rows": [
    [
      {
        "id": "need",
        "path": "ai-docs/02-project/",
        "title": "明确专业任务"
      }
    ],
    [
      {
        "id": "select",
        "path": "ai-cookbook/README.md",
        "title": "判断配方是否适用"
      }
    ],
    [
      {
        "id": "recipe",
        "path": "ai-cookbook/",
        "title": "选取配方",
        "note": "只取具备条件的部分，核对标准、工具和责任人。"
      },
      {
        "id": "design",
        "path": "ai-blueprint/workflow-design.md",
        "title": "从实践设计",
        "open": "workflow"
      }
    ],
    [
      {
        "id": "adapt",
        "path": "ai-blueprint/project-adoption.md",
        "title": "确认项目采用范围"
      }
    ],
    [
      {
        "id": "local",
        "path": "ai-docs/03-workflows/",
        "title": "写入当地工作流"
      }
    ],
    [
      {
        "id": "trial",
        "path": "ai-docs/04-modules/",
        "title": "用真实任务试用",
        "open": "daily"
      }
    ]
  ],
  "edges": [
    {
      "from": "need",
      "to": "select"
    },
    {
      "from": "select",
      "to": "recipe",
      "label": "有合适配方",
      "type": "optional"
    },
    {
      "from": "select",
      "to": "design",
      "label": "暂无配方",
      "type": "optional"
    },
    {
      "from": "recipe",
      "to": "adapt"
    },
    {
      "from": "design",
      "to": "adapt"
    },
    {
      "from": "adapt",
      "to": "local",
      "label": "获准后"
    },
    {
      "from": "local",
      "to": "trial"
    },
    {
      "from": "trial",
      "to": "adapt",
      "label": "发现差异",
      "type": "back"
    }
  ]
};
