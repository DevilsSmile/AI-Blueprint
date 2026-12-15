diagrams.daily = {
  "group": "工作专题",
  "title": "日常工作",
  "summary": "以复核一篇讲义为例。由项目管家找到现行做法，按本次要求开展工作，再核对结果。",
  "rows": [
    [
      {
        "id": "request",
        "path": "ai-manual/daily-use.md",
        "title": "交代任务",
        "note": "“请检查第三讲的引用，先列问题，不要改原稿。”"
      }
    ],
    [
      {
        "id": "steward",
        "path": "ai-blueprint/project-steward.md",
        "title": "定位项目入口"
      }
    ],
    [
      {
        "id": "flow",
        "path": "ai-docs/03-workflows/",
        "title": "查执行步骤"
      },
      {
        "id": "rules",
        "path": "ai-docs/03-standards/",
        "title": "查判断标准"
      }
    ],
    [
      {
        "id": "action",
        "path": "ai-docs/04-modules/",
        "title": "核对讲义和原文",
        "note": "结合要求与可访问的材料，逐条核实出处。"
      }
    ],
    [
      {
        "id": "verify",
        "path": "ai-docs/03-connections/",
        "title": "检查交付条件",
        "note": "核对是否逐一列出问题、出处和未覆盖范围。"
      }
    ],
    [
      {
        "id": "deliver",
        "title": "交付检查结果",
        "note": "列出证据与限制。找不到原文的条目保持待核实，不擅自修改讲义。"
      },
      {
        "id": "follow",
        "path": "ai-docs/04-todo/",
        "title": "接续未决问题",
        "note": "需要后续跟进时，在授权范围内保留具体待办。"
      }
    ]
  ],
  "edges": [
    {
      "from": "request",
      "to": "steward"
    },
    {
      "from": "steward",
      "to": "flow"
    },
    {
      "from": "steward",
      "to": "rules"
    },
    {
      "from": "flow",
      "to": "action"
    },
    {
      "from": "rules",
      "to": "action"
    },
    {
      "from": "action",
      "to": "verify"
    },
    {
      "from": "verify",
      "to": "deliver",
      "label": "满足要求"
    },
    {
      "from": "verify",
      "to": "follow",
      "label": "缺少材料",
      "type": "optional"
    },
    {
      "from": "verify",
      "to": "action",
      "label": "补查遗漏",
      "type": "back"
    }
  ]
};
