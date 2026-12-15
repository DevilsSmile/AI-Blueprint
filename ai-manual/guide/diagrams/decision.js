diagrams.decision = {
  "group": "工作专题",
  "title": "决策演化",
  "summary": "只记录影响后续工作的关键决定。验证结果和用户裁决决定是否纳入正式规范，未决定的内容先留在待办。",
  "rows": [
    [
      {
        "id": "problem",
        "path": "ai-blueprint/collaboration.md",
        "title": "发现问题，明确取舍"
      }
    ],
    [
      {
        "id": "record",
        "path": "ai-blueprint/decision-evolution.md",
        "title": "记录已确认决定"
      },
      {
        "id": "todo",
        "path": "ai-docs/04-todo/",
        "title": "保留未决问题"
      }
    ],
    [
      {
        "id": "practice",
        "path": "ai-docs/04-modules/",
        "title": "执行一段时间",
        "note": "结合真实结果和反例判断决定是否仍然适用。"
      }
    ],
    [
      {
        "id": "check",
        "path": "ai-governance/tasks/general/decision-absorption.md",
        "title": "决策吸收巡检",
        "note": "用户主动发起，AI 对照实践和现有规范提出建议。"
      }
    ],
    [
      {
        "id": "standard",
        "path": "ai-docs/03-standards/",
        "title": "纳入正式规范",
        "note": "按授权更新规范和受影响的入口。"
      }
    ],
    [
      {
        "id": "exit",
        "path": "ai-docs/02-project/",
        "title": "清理已承接记录",
        "note": "获准后清理失去用途的记录。有必要时保留关键转折、失败原因和历史依据。"
      }
    ]
  ],
  "edges": [
    {
      "from": "problem",
      "to": "record",
      "label": "已决定"
    },
    {
      "from": "problem",
      "to": "todo",
      "label": "未决定",
      "type": "optional"
    },
    {
      "from": "record",
      "to": "practice"
    },
    {
      "from": "practice",
      "to": "check",
      "label": "用户发起",
      "type": "optional"
    },
    {
      "from": "check",
      "to": "standard",
      "label": "确认吸收"
    },
    {
      "from": "standard",
      "to": "exit",
      "label": "复核后"
    },
    {
      "from": "check",
      "to": "practice",
      "label": "继续观察",
      "type": "back"
    }
  ]
};
