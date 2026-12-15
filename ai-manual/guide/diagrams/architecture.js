diagrams.architecture = {
  "group": "整体认识",
  "title": "蓝图整体架构",
  "summary": "五个核心目录怎样协作？从项目文档出发，按需使用通用方法、专业配方和巡检。",
  "rows": [
    [
      {
        "id": "manual",
        "path": "ai-manual/"
      },
      {
        "id": "method",
        "path": "ai-blueprint/",
        "open": "blueprint"
      },
      {
        "id": "recipe",
        "path": "ai-cookbook/",
        "open": "cookbook"
      }
    ],
    [
      {
        "id": "docs",
        "path": "ai-docs/",
        "open": "documents"
      }
    ],
    [
      {
        "id": "check",
        "path": "ai-governance/",
        "open": "governance"
      }
    ]
  ],
  "edges": [
    {
      "from": "manual",
      "to": "docs",
      "label": "了解用法",
      "type": "optional"
    },
    {
      "from": "method",
      "to": "docs",
      "label": "指导建设"
    },
    {
      "from": "recipe",
      "to": "docs",
      "label": "选用方法",
      "type": "optional"
    },
    {
      "from": "docs",
      "to": "check",
      "label": "巡检与反馈",
      "type": "both"
    }
  ]
};
