diagrams.upgrade = {
  "group": "工作专题",
  "title": "蓝图升级",
  "summary": "先保留可恢复的原版，再处理新版与当地变化。重大冲突解决后才切换，普通差异可以分批接续。",
  "rows": [
    [
      {
        "id": "old",
        "title": "上次实收原版",
        "note": "取回上次收到、尚未在当地适配的内容。只有指纹无法还原原文。"
      },
      {
        "id": "new",
        "title": "本次新包",
        "note": "独立放置新版，核对交付范围、身份和版本。"
      },
      {
        "id": "local",
        "path": "ai-docs/",
        "title": "当地资料与决定",
        "open": "documents"
      }
    ],
    [
      {
        "id": "diff",
        "path": "ai-blueprint/project-adoption.md",
        "title": "三方比对",
        "note": "分别比较来源变化和当地变化。本批没有携带的领域，不能据此认定应删除。"
      }
    ],
    [
      {
        "id": "check",
        "path": "ai-governance/tasks/general/directory-structure.md",
        "title": "核对目录与关键冲突",
        "note": "保护项目扩展。先解决会丢失有效内容、破坏调用或无法恢复的冲突，依据不足时保留现场。"
      }
    ],
    [
      {
        "id": "switch",
        "path": "ai-manual/upgrade.md",
        "title": "按授权切换正式入口",
        "note": "整套更新通用蓝图和手册，保留当地专业做法及专用巡检。"
      }
    ],
    [
      {
        "id": "baseline",
        "path": "ai-docs/02-project/",
        "title": "保留实收基线"
      },
      {
        "id": "todo",
        "path": "ai-docs/04-todo/",
        "title": "承接剩余差异"
      }
    ],
    [
      {
        "id": "ready",
        "path": "ai-blueprint/onboarding-and-evolution.md",
        "title": "独立接手与清理",
        "note": "确认不再依赖临时目录，核对包外原版与待办后，按授权删除本次临时包。"
      }
    ]
  ],
  "edges": [
    {
      "from": "old",
      "to": "diff"
    },
    {
      "from": "new",
      "to": "diff"
    },
    {
      "from": "local",
      "to": "diff"
    },
    {
      "from": "diff",
      "to": "check"
    },
    {
      "from": "check",
      "to": "switch",
      "label": "可以切换"
    },
    {
      "from": "switch",
      "to": "baseline"
    },
    {
      "from": "switch",
      "to": "todo",
      "label": "有剩余项",
      "type": "optional"
    },
    {
      "from": "baseline",
      "to": "ready"
    },
    {
      "from": "todo",
      "to": "ready"
    },
    {
      "from": "check",
      "to": "diff",
      "label": "依据不足",
      "type": "back"
    }
  ]
};
