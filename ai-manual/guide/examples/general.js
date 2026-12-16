const examples = {};
examples["general"] = [
  {
    "id": "project",
    "title": "项目认知",
    "path": "ai-blueprint/onboarding-and-evolution.md",
    "description": "换个会话，看看 AI 能从正式资料恢复哪些项目背景。",
    "result": "列出项目目标、当前进度和依据，区分已确认事项与缺失信息。",
    "prompts": [
      "介绍一下当前项目。",
      "根据项目资料，告诉我这门课面向谁、上次确认了什么、下一步能做什么。先不要改文件。"
    ]
  },
  {
    "id": "discover",
    "title": "能力发现",
    "path": "ai-blueprint/project-steward.md",
    "description": "不知道有哪些工具可用时，从当前项目的入口开始。",
    "result": "列出已接入的能力及条件，缺少访问权限的部分单独说明。",
    "prompts": [
      "这个项目有哪些可用指令？",
      "我想核对课程讲义中的引文。请给我一句现在能用的请求，只介绍用法。"
    ]
  },
  {
    "id": "workflow",
    "title": "工作流建设",
    "path": "ai-blueprint/workflow-design.md",
    "description": "从已有工作方式出发，提出一个要补充或调整的环节。",
    "result": "先核对现有步骤和交接条件，给出建议及影响。确认修改范围后再写入。",
    "prompts": [
      "增加流程节点。",
      "交稿前增加出处复核。找不到原文就退回编辑补充，保留原来的交稿方式。先给我看方案。"
    ]
  },
  {
    "id": "map",
    "command": "绘制工作流全景图",
    "title": "工作流可视化",
    "path": "ai-blueprint/workflow-map.md",
    "description": "看清一项工作从哪里开始、交给谁，以及遇到问题时如何返回。",
    "result": "先梳理节点和交接。生成离线图需要本地制图工具、Node.js 和输出授权。",
    "prompts": [
      "执行全景图一致性巡检，先只看图与实际流程有哪些差异。",
      "根据已有资料画出讲义从选题到交稿的工作流全景图，标记缺少依据的交接，先说明输出位置。"
    ]
  },
  {
    "id": "decision",
    "title": "项目决策",
    "path": "ai-blueprint/decision-evolution.md",
    "description": "找回重要决定的依据，或留下会影响后续工作的取舍。",
    "result": "追溯时列出可核实的理由。记录时区分用户的裁决和 AI 的推断。",
    "prompts": [
      "当初为什么决定保留引文原话？",
      "记录刚才确认的决定和原因，区分采访原话与编辑推断。讨论中没定下来的部分先别写成规则。"
    ]
  },
  {
    "id": "docs",
    "title": "文档治理",
    "path": "ai-governance/docs/inspection.md",
    "description": "资料相互矛盾时，先定位冲突及各自的依据。",
    "result": "给出证据、影响范围及建议。仅检查时保留原文。",
    "prompts": [
      "帮我找出这两份说明中互相矛盾的地方。",
      "只对照讲义规范和交稿清单，列出引用格式的冲突和适用范围，不要改文件。"
    ]
  },
  {
    "id": "inspect",
    "title": "巡检管理",
    "path": "ai-governance/tasks/general/",
    "description": "查看、增加或调整可重复使用的检查任务。",
    "result": "查看只列清单。新增或调整时先确认对象、依据和范围，保存配置不会启动巡检。",
    "prompts": [
      "查看巡检清单。",
      "新增巡检任务，检查已发布讲义的引文是否都有出处。",
      "调整刚才的巡检任务，只看本月发布的讲义，排除草稿。"
    ]
  },
  {
    "id": "session",
    "title": "会话管理",
    "path": "ai-blueprint/session-management.md",
    "description": "准备换会话时，留下下一次能接着用的工作线索。",
    "result": "得到交接摘要。创建会话或发送消息取决于宿主支持和你的授权。",
    "prompts": [
      "帮我整理一份交接摘要。",
      "把选题、确认过的要求、未决问题和资料路径整理给下一次会话，只在这里展示。"
    ]
  },
  {
    "id": "git",
    "title": "Git 管理",
    "path": "ai-blueprint/git-management.md",
    "description": "项目已使用 Git 时，先看本次工作涉及哪些修改。",
    "result": "列出建议分组和无法确认归属的内容。查看范围不会提交或推送。",
    "prompts": [
      "帮我看看这次修改了什么。",
      "只整理这次讲义修订的提交范围，保留其他人的改动。先给我看，不要提交。"
    ]
  },
  {
    "id": "skill",
    "title": "Skill 适配",
    "path": "ai-blueprint/skill-adaptation.md",
    "description": "项目变化后，指定原来能用、现在被阻断的 Skill。",
    "result": "只检查指定对象及相关依赖，先给方案。原有顺序和分支保留，确认后再改。",
    "command": "Skill 适配",
    "prompts": [
      "Skill 适配，检查刚才失败的那个 Skill。只核对资料路径，保留原来的复核顺序。"
    ]
  },
  {
    "id": "upgrade",
    "title": "蓝图升级",
    "path": "ai-blueprint/project-upgrade.md",
    "description": "新版已放入独立的临时目录时，先核对影响。",
    "result": "核对领域和当前指纹，比较新版与当地内容。依据不足时指出缺口，未授权前不切换或清理。",
    "command": "蓝图构建",
    "prompts": [
      "请阅读新包中的 README.md，先对照上次版本和本地改动，列出影响，不要覆盖文件。"
    ]
  }
];
