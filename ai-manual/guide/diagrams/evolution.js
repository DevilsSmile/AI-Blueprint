diagrams.evolution = {
  "group": "整体认识",
  "title": "蓝图形成与迁移",
  "summary": "从下往上看。项目实践中可复用的经验经过提炼，按范围打包，再由目标项目独立接收。",
  "rows": [
    [
      {
        "id": "receive",
        "path": "ai-blueprint/initialization.md",
        "title": "目标项目初始化与适配",
        "note": "目标项目从包根说明开始，核对已有资料，再决定怎样采用。",
        "open": "initialization"
      }
    ],
    [
      {
        "id": "package",
        "title": "标准迁移包",
        "note": "随包提供启动说明、交付清单和本批选定的内容。"
      }
    ],
    [
      {
        "id": "build",
        "title": "标准打包脚本",
        "note": "仅发行端使用。预览本批文件并核对授权后生成和验证交付包，工具自身不随包交付。"
      }
    ],
    [
      {
        "id": "recipe",
        "path": "ai-cookbook/",
        "title": "专业配方",
        "open": "cookbook"
      },
      {
        "id": "method",
        "path": "ai-blueprint/",
        "title": "公共能力",
        "note": "包括通用蓝图、使用手册和配套工具。",
        "open": "blueprint"
      },
      {
        "id": "check",
        "path": "ai-governance/",
        "title": "治理与巡检",
        "note": "通用巡检默认携带，专业方法随所选领域交付。项目专用任务留在当地。",
        "open": "governance"
      }
    ],
    [
      {
        "id": "practice",
        "path": "ai-docs/",
        "title": "具体项目实践",
        "note": "从实际问题和验证结果中提炼经验。项目资料和私人配置保留在原项目。",
        "open": "documents"
      }
    ]
  ],
  "edges": [
    {
      "from": "practice",
      "to": "recipe",
      "label": "提炼专业经验"
    },
    {
      "from": "practice",
      "to": "method",
      "label": "提炼跨领域经验"
    },
    {
      "from": "practice",
      "to": "check",
      "label": "提炼检查方法"
    },
    {
      "from": "recipe",
      "to": "build",
      "label": "按领域",
      "type": "optional"
    },
    {
      "from": "method",
      "to": "build",
      "label": "默认携带"
    },
    {
      "from": "check",
      "to": "build",
      "label": "分层选取"
    },
    {
      "from": "build",
      "to": "package",
      "label": "生成并核验"
    },
    {
      "from": "package",
      "to": "receive",
      "label": "接收"
    }
  ]
};
