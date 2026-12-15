diagrams.documents = {
  "group": "目录协作",
  "title": "项目文档组织",
  "summary": "项目要求存放在哪里？用讲义发布为例，看六个预设目录如何把项目目标、执行方法和实际资料串起来。",
  "rows": [
    [
      {
        "id": "project",
        "path": "ai-docs/02-project/"
      }
    ],
    [
      {
        "id": "flow",
        "path": "ai-docs/03-workflows/",
        "title": "工作流程",
        "note": "编辑、核对、发布分别由谁完成？",
        "open": "workflow"
      },
      {
        "id": "standard",
        "path": "ai-docs/03-standards/",
        "title": "执行规范",
        "note": "约定所有讲义通用的引用格式。"
      }
    ],
    [
      {
        "id": "handoff",
        "path": "ai-docs/03-connections/",
        "title": "交接规则",
        "note": "复核时要有原文和引用清单。若缺少必要信息，退回编辑补充。"
      }
    ],
    [
      {
        "id": "module",
        "path": "ai-docs/04-modules/",
        "title": "具体工作对象",
        "note": "针对第三讲，按约定核对实际引用，记录检查结果。",
        "open": "daily"
      }
    ],
    [
      {
        "id": "todo",
        "path": "ai-docs/04-todo/",
        "title": "待办与未决问题",
        "note": "找不到原文时记下待补材料。收到后重新核对，正式结果仍留在第三讲。"
      }
    ]
  ],
  "edges": [
    {
      "from": "project",
      "to": "flow",
      "label": "约定步骤"
    },
    {
      "from": "project",
      "to": "standard",
      "label": "确定标准"
    },
    {
      "from": "flow",
      "to": "handoff"
    },
    {
      "from": "standard",
      "to": "handoff"
    },
    {
      "from": "handoff",
      "to": "module",
      "label": "具体执行"
    },
    {
      "from": "module",
      "to": "todo",
      "label": "仍有缺口",
      "type": "optional"
    },
    {
      "from": "todo",
      "to": "module",
      "label": "条件恢复",
      "type": "back"
    }
  ]
};
