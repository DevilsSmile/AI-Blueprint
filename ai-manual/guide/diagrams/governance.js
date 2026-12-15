diagrams.governance = {
  "group": "目录协作",
  "title": "文档治理与巡检",
  "summary": "按检查目标选择适用的方法。项目已有专用配置时从当地入口进入，日常巡检默认只读。",
  "rows": [
    [
      {
        "id": "choose",
        "path": "ai-governance/tasks/README.md",
        "title": "选择巡检任务"
      }
    ],
    [
      {
        "id": "general",
        "path": "ai-governance/tasks/general/",
        "title": "通用巡检",
        "note": "例如检查项目是否具备预设目录。"
      },
      {
        "id": "domain",
        "title": "专业巡检",
        "note": "随专业领域提供。例如软件项目可以对照需求检查代码实现。"
      },
      {
        "id": "local",
        "path": "ai-governance/tasks/project/",
        "title": "项目巡检",
        "note": "按当地要求补充执行条件，或独立检查讲义引用格式。"
      }
    ],
    [
      {
        "id": "inspect",
        "path": "ai-governance/docs/inspection.md",
        "title": "核对现行依据"
      }
    ],
    [
      {
        "id": "report",
        "title": "报告偏差与证据",
        "note": "说明检查范围、发现、依据和未覆盖部分。检查不会自动修改内容。"
      }
    ],
    [
      {
        "id": "adjust",
        "path": "ai-docs/",
        "title": "调整项目资料",
        "open": "documents"
      },
      {
        "id": "pending",
        "path": "ai-docs/04-todo/",
        "title": "保留待办"
      }
    ]
  ],
  "edges": [
    {
      "from": "choose",
      "to": "general",
      "label": "跨领域",
      "type": "optional"
    },
    {
      "from": "choose",
      "to": "domain",
      "label": "按专业",
      "type": "optional"
    },
    {
      "from": "choose",
      "to": "local",
      "label": "当地约定",
      "type": "optional"
    },
    {
      "from": "general",
      "to": "inspect"
    },
    {
      "from": "domain",
      "to": "inspect"
    },
    {
      "from": "local",
      "to": "inspect"
    },
    {
      "from": "inspect",
      "to": "report"
    },
    {
      "from": "report",
      "to": "adjust",
      "label": "已授权处理",
      "type": "optional"
    },
    {
      "from": "report",
      "to": "pending",
      "label": "需要接续",
      "type": "optional"
    }
  ]
};
