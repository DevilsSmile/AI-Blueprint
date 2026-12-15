examples["software-engineering"] = [
  {
    "id": "requirements",
    "title": "需求分析",
    "path": "ai-cookbook/software-engineering/requirements.md",
    "description": "从实际使用场景梳理页面要解决的问题。",
    "result": "整理用户目标、关键规则和待确认事项。",
    "prompts": [
      "帮我梳理搜索需求。",
      "根据现有搜索页，整理无结果时的预期行为和验收条件，只做需求分析。"
    ]
  },
  {
    "id": "design",
    "title": "设计协作",
    "path": "ai-cookbook/software-engineering/design.md",
    "description": "在改版前对照现有操作和要保留的内容。",
    "result": "给出布局建议，标明对原操作的影响。",
    "prompts": [
      "看看搜索结果页的布局。",
      "保留现有筛选和排序，给出两种无结果状态的设计方案，先不要改代码。"
    ]
  },
  {
    "id": "development",
    "title": "功能开发",
    "path": "ai-cookbook/software-engineering/development.md",
    "description": "需求明确后，把改动和验证限定在目标行为。",
    "result": "核对现有实现与依赖。明确要求实施时才修改并按影响验证。",
    "prompts": [
      "搜索结果页的空状态需要改哪些地方？",
      "按已确认的需求实现无结果提示，保留筛选条件，验证重新搜索是否正常。"
    ]
  },
  {
    "id": "testing",
    "title": "功能测试",
    "path": "ai-cookbook/software-engineering/testing.md",
    "description": "明确测试对象、判据和环境。",
    "result": "区分实际执行结果、失败证据和未覆盖的范围。",
    "prompts": [
      "列出搜索页需要验证的关键场景。",
      "在本地 Web 环境验证无结果后重新搜索的行为，只报告问题和复现步骤，不修复。"
    ]
  },
  {
    "id": "review",
    "title": "代码审查",
    "path": "ai-cookbook/software-engineering/review.md",
    "description": "检查已有变更可能带来的错误和回归。",
    "result": "按影响说明问题、位置和复现条件。只审查时保留代码原状。",
    "prompts": [
      "审查这次搜索页的修改。",
      "重点检查搜索请求先后返回时是否会显示旧结果。列出证据和缺少的测试，先不改代码。"
    ]
  }
];
