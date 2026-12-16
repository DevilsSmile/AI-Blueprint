const catalog = {
  "ai-manual/": {
    "title": "使用手册",
    "what": "说明怎样交代任务、看结果和改流程。首次使用从包根 README 开始。",
    "example": "“有访谈录音和提纲，能先做什么？”"
  },
  "ai-blueprint/": {
    "title": "通用蓝图",
    "what": "指导 AI 理解目标、设计流程、整理和接续工作。项目专属要求写入项目文档，便于升级。",
    "example": "“从收集材料到发布讲义，流程怎么安排？”"
  },
  "ai-cookbook/": {
    "title": "专业配方",
    "what": "提供可选的专业方法，确认适用后再纳入项目。仅用公共包也能开展工作。",
    "example": "“这批配方里哪些适合我们？”"
  },
  "ai-docs/": {
    "title": "项目文档",
    "what": "记录项目规则、进度和下一步。下列为默认目录，可沿用原资料位置。",
    "example": "“上次做到哪一步？还缺什么？”"
  },
  "ai-governance/": {
    "title": "文档治理与巡检",
    "what": "初始化和升级时核对预设目录。日常巡检由你发起，默认只读。",
    "example": "“讲义发布流程和引用规范有冲突吗？只列问题和依据。”"
  },
  "tools/workflow-map/": {
    "title": "全景图工具",
    "what": "按需将项目实际流程、交接条件和返回路径绘成离线图。",
    "example": "“画出讲义从选题到发布的流程，标出引用核对失败后退回哪一步。”"
  },
  "ai-blueprint/README.md": {
    "title": "蓝图总纲",
    "what": "说明适用范围、各部分职责及蓝图身份和版本。",
    "example": "从项目入口确认已有成果，判断从头建设还是接续上次工作。",
    "section": "入口与协作"
  },
  "ai-blueprint/initialization.md": {
    "title": "初始化",
    "what": "区分首次接收、继续接收和升级，只补问影响交付的问题。",
    "example": "已有讲义发布流程时，只需确认在哪一步核对引用。",
    "section": "入口与协作"
  },
  "ai-blueprint/collaboration.md": {
    "title": "人机协作",
    "what": "明确目标和授权，区分 AI 可补足的细节与用户要做的决定。",
    "example": "“先看看有哪些问题”只授权调查，不能据此改稿。",
    "section": "入口与协作"
  },
  "ai-blueprint/user-guidance.md": {
    "title": "用户引导",
    "what": "按用户经验和当前任务，给一句可直接使用的请求。",
    "example": "首次接收后，提示编辑如何试用已接入的讲义检查。",
    "section": "入口与协作"
  },
  "ai-blueprint/workflow-design.md": {
    "title": "工作流设计",
    "what": "明确各步骤的输入、产出、责任、交接和退回条件。",
    "example": "发布前核对引用，缺原文就退回编辑，补齐后复核。",
    "section": "设计与建设"
  },
  "ai-blueprint/information-assets.md": {
    "title": "资料组织",
    "what": "确定资料放在哪、以哪份为准、何时更新或退出。",
    "example": "讲义和检查表引用同一份格式规范，避免改漏。",
    "section": "设计与建设"
  },
  "ai-blueprint/project-adoption.md": {
    "title": "项目建设",
    "what": "按实际工作分批建设，保留下次接手的依据。",
    "example": "先试一讲的引用核对，下次沿用确认过的标准。",
    "section": "设计与建设"
  },
  "ai-blueprint/package-reception.md": {
    "title": "迁移包接收",
    "what": "核对交付内容和正式去向。项目能独立工作后，按授权清理临时包。",
    "example": "中途收到新包，先查上次进度，两批分开放。",
    "section": "设计与建设"
  },
  "ai-blueprint/project-upgrade.md": {
    "title": "版本比较与升级",
    "what": "对照当前指纹，比较版本差异，保护项目改动并接续待办。",
    "example": "对照上次指纹、新包和当地修改，先解决影响使用的冲突。",
    "section": "设计与建设"
  },
  "ai-blueprint/workflow-map.md": {
    "title": "全景图绘制方法",
    "what": "从项目资料识别节点、交接条件和例外，交给工具制图。",
    "example": "缺少出处时，画一条退回编辑的线。",
    "related": "tools/workflow-map/",
    "section": "设计与建设"
  },
  "ai-blueprint/project-steward.md": {
    "title": "项目管家",
    "what": "把请求对应到项目可用的指令、工具和流程。展示菜单不执行。",
    "example": "先列可用巡检，选定后再按配置执行。",
    "related": "ai-governance/tasks/",
    "section": "日常使用"
  },
  "ai-blueprint/skill-adaptation.md": {
    "title": "Skill 适配",
    "what": "只检查指定的 Skill，说明失效原因和影响，确认后再修复。",
    "example": "“Skill 适配，只修讲义路径，保留复核顺序。”",
    "related": "ai-manual/advanced-usage.md",
    "section": "日常使用"
  },
  "ai-blueprint/session-management.md": {
    "title": "会话管理",
    "what": "向接手会话说明目标、进度、资料位置和权限。",
    "example": "交接第三讲时，注明只查引用、不改原文。",
    "section": "日常使用"
  },
  "ai-blueprint/git-management.md": {
    "title": "Git 管理",
    "what": "区分查看改动、本地提交和远端发布，保护他人的修改。",
    "example": "只提交讲义规范，保留同事的课程草稿。",
    "section": "日常使用"
  },
  "ai-blueprint/onboarding-and-evolution.md": {
    "title": "接手与演进",
    "what": "区分已成文、已采用和已验证的内容，方便接手。",
    "example": "引用规范已写好，下一步拿一篇讲义试用。",
    "section": "接手与决策"
  },
  "ai-blueprint/decision-evolution.md": {
    "title": "决策演变方法",
    "what": "区分用户决定与 AI 推断，记录变更原因。实践验证后由用户发起吸收检查。",
    "example": "因复核困难，第三讲起引用页码改为必填。",
    "related": "ai-blueprint/decisions/",
    "section": "接手与决策"
  },
  "ai-blueprint/decisions/": {
    "title": "蓝图关键决策",
    "what": "保留蓝图自身的关键取舍，供维护或追溯时查阅。项目决定另存。",
    "example": "为何统一预设目录？查建设与迁移决策。",
    "section": "接手与决策"
  },
  "ai-blueprint/decisions/README.md": {
    "title": "决策导航",
    "what": "按主题查找历史决定及其依据。",
    "example": "从“建设与迁移”找到目录同步的决策编号和正文。"
  },
  "ai-blueprint/decisions/architecture.md": {
    "title": "架构取舍",
    "what": "解释跨领域复用、专业分工和固定制图模板的设计理由。",
    "example": "不同领域的流程共用同一版式和数据结构。"
  },
  "ai-blueprint/decisions/collaboration.md": {
    "title": "协作取舍",
    "what": "说明 AI 如何理解表达、减少重复确认并保留判断依据。",
    "example": "方案已明确并获确认，后续会话沿用原范围。"
  },
  "ai-blueprint/decisions/project-adoption.md": {
    "title": "建设与迁移取舍",
    "what": "解释接收新版、巡检分层、目录同步和扩展保护的依据。",
    "example": "回查升级时保留自建目录的理由。"
  },
  "ai-manual/README.md": {
    "title": "手册首页",
    "what": "按任务找示例。当地用法查项目手册。",
    "example": "要改工作顺序，先看“定制工作方式”。"
  },
  "ai-manual/index.html": {
    "title": "离线产品手册",
    "what": "浏览流程和目录，按任务查指南、示例和常见问题。",
    "example": "在“巡检管理”中复制所需示例。"
  },
  "ai-manual/daily-use.md": {
    "title": "日常使用",
    "what": "说明任务和限制、纠正误解、换会话继续。",
    "example": "“整理第三讲引用，保留原话，单列缺出处的段落。”"
  },
  "ai-manual/advanced-usage.md": {
    "title": "定制工作方式",
    "what": "调整流程、引入专业方法或适配已有 Skill。",
    "example": "“发布前增加出处核对，先列出受影响的步骤。”"
  },
  "ai-manual/maintenance.md": {
    "title": "维护项目",
    "what": "排查文档冲突和流程偏差，整理已验证的决定。",
    "example": "“哪些决定适合写进规范？只给建议。”",
    "related": "ai-governance/tasks/general/"
  },
  "ai-manual/upgrade.md": {
    "title": "升级蓝图",
    "what": "放置新包、评估影响、保护项目改动并接续待办。",
    "example": "“升级后，引用检查还能找到原标准吗？”",
    "related": "ai-blueprint/project-upgrade.md"
  },
  "ai-manual/faq.md": {
    "title": "常见问题",
    "what": "排查能力受限的原因，了解如何恢复工作。",
    "example": "“缺哪些条件？不装工具能先做什么？”"
  },
  "ai-docs/README.md": {
    "title": "项目入口",
    "what": "指引新会话查找资料和判断冲突的依据。",
    "example": "从这里找到课程目标、发布流程和引用规范。"
  },
  "ai-docs/02-project/": {
    "title": "项目与决定",
    "what": "汇集项目定位、资料入口、重要决定和可用操作。",
    "example": "课程面向初学者，所有引用须可追溯。",
    "related": "ai-blueprint/decision-evolution.md"
  },
  "ai-docs/03-workflows/": {
    "title": "工作流程",
    "what": "说明常规工作的起点、步骤和检查时机。",
    "example": "收集资料、编辑讲义、核对出处、发布。",
    "related": "ai-blueprint/workflow-design.md"
  },
  "ai-docs/03-standards/": {
    "title": "执行规范",
    "what": "规定各步骤共用的质量和格式标准。",
    "example": "引用须注明作者、出处和页码或章节。",
    "related": "ai-blueprint/information-assets.md"
  },
  "ai-docs/03-connections/": {
    "title": "交接规则",
    "what": "明确交付物、接收标准和退回位置。",
    "example": "编辑提交讲义和原文清单，复核人退回缺页码的段落。",
    "related": "ai-blueprint/workflow-design.md"
  },
  "ai-docs/04-modules/": {
    "title": "具体工作对象",
    "what": "按对象保存要求、案例和结果。",
    "example": "第三讲单独记引用和复核结果，格式沿用通用规范。"
  },
  "ai-docs/04-todo/": {
    "title": "待办与未决问题",
    "what": "记录未完事项、影响及恢复条件。长期要求归入正式规范。",
    "example": "第三讲缺原始访谈，取得授权材料后继续核对。",
    "related": "ai-blueprint/project-adoption.md"
  },
  "ai-cookbook/README.md": {
    "title": "选择专业方法",
    "what": "按交付清单确认领域，选用适合项目的专业步骤。",
    "example": "没有课程配方，也能从现有讲义梳理流程。"
  },
  "ai-cookbook/software-engineering/": {
    "title": "软件工程",
    "what": "按需选择需求、设计、开发、检查和修复方法，核对项目技术条件。",
    "example": "先了解用户怎样找讲义，再设计和验证搜索功能。"
  },
  "ai-cookbook/software-engineering/README.md": {
    "title": "专业入口",
    "what": "按任务选配方，核实项目已采用的规则。",
    "example": "排查搜索问题时，从修复方法进入。"
  },
  "ai-cookbook/software-engineering/requirements.md": {
    "title": "需求分析",
    "what": "明确用户、目标、关键规则与验收依据。",
    "example": "确认搜索是否包括讲义正文和未发布草稿。"
  },
  "ai-cookbook/software-engineering/design.md": {
    "title": "体验与设计",
    "what": "根据场景安排信息、操作和反馈。",
    "example": "搜索无结果时如何提示和清除筛选？"
  },
  "ai-cookbook/software-engineering/development.md": {
    "title": "功能开发",
    "what": "选择实现方式，限定改动范围并验证影响。",
    "example": "调整搜索范围时核对分页和筛选逻辑。"
  },
  "ai-cookbook/software-engineering/testing.md": {
    "title": "测试方法",
    "what": "按需求和改动选测试场景，记录结果和未覆盖范围。",
    "example": "分别验证已发布和未发布讲义的可见范围。"
  },
  "ai-cookbook/software-engineering/review.md": {
    "title": "代码审查",
    "what": "审查改动中的缺陷、回归风险和防护缺口。",
    "example": "搜索结果是否泄露无权查看的草稿？"
  },
  "ai-cookbook/software-engineering/fixes.md": {
    "title": "问题修复",
    "what": "复现问题、定位原因、限定修复范围并复测。",
    "example": "修复第二页重复后，检查换关键词是否沿用旧页码。"
  },
  "ai-cookbook/software-engineering/decisions.md": {
    "title": "专业决策",
    "what": "保存影响后续工作的软件工程取舍。",
    "example": "为什么功能成熟度不同，验证方式也不同？"
  },
  "ai-governance/README.md": {
    "title": "治理入口",
    "what": "介绍文档维护方法、工具及启用条件。",
    "example": "走查可直接读文档，做统计再核对配置。"
  },
  "ai-governance/docs/": {
    "title": "维护方法",
    "what": "选择巡检范围，了解工具用法和结果含义。",
    "example": "根据检查标准判断一条记录是否在范围内。"
  },
  "ai-governance/docs/rules.md": {
    "title": "文档治理规则",
    "what": "规定维护责任、依据标注和更新退出条件。",
    "example": "清理旧发布清单前，保留不可替代的依据。"
  },
  "ai-governance/docs/inspection.md": {
    "title": "巡检方法",
    "what": "定位相关资料、核实事实、汇总证据和限制。",
    "example": "核对发布环节是否使用现行引用规范。"
  },
  "ai-governance/docs/operations.md": {
    "title": "工具操作",
    "what": "说明本地配置、关系查询和轻量检查的用法。",
    "example": "运行前核对文档根目录和排除范围。"
  },
  "ai-governance/docs/document-usage.md": {
    "title": "使用统计",
    "what": "记录实际阅读的资料、用途及统计范围。",
    "example": "没有记录，也可能是当时未启用统计。"
  },
  "ai-governance/tasks/": {
    "title": "巡检任务",
    "what": "按目标选择通用、专业或项目巡检。",
    "example": "查交稿规范选项目巡检，查预设目录选通用巡检。"
  },
  "ai-governance/tasks/README.md": {
    "title": "巡检清单",
    "what": "按用途和范围找任务。查看清单不执行。",
    "example": "“列出可用巡检和各自能发现的问题。”"
  },
  "ai-governance/tasks/general/": {
    "title": "通用巡检",
    "what": "跨领域检查目录、文档、决策和工作流。",
    "example": "仅用公共包也能检查工作流一致性。"
  },
  "ai-governance/tasks/general/directory-structure.md": {
    "title": "预设目录同步",
    "what": "核对预设目录的增减和职责，保留自建目录。",
    "example": "缺交接规则目录时，先说明影响再补齐。"
  },
  "ai-governance/tasks/general/document-content-compliance.md": {
    "title": "文档内容",
    "what": "按用途、依据和实际使用情况检查内容是否清楚一致。",
    "example": "找出发布指南与引用规范的矛盾。"
  },
  "ai-governance/tasks/general/document-lifecycle.md": {
    "title": "文档生命周期",
    "what": "判断资料是否仍有用、关键信息是否已转入正式正文。",
    "example": "旧稿是唯一授权凭据时，先保留证据。"
  },
  "ai-governance/tasks/general/workflow-map-consistency.md": {
    "title": "全景图一致性",
    "what": "对照当前模板、图中数据和实际流程。",
    "example": "交稿多了复核步骤，图里还缺哪些交接？"
  },
  "ai-governance/tasks/general/workflow-consistency.md": {
    "title": "工作流一致性",
    "what": "追踪步骤之间的依赖、交接和结果。",
    "example": "复核人是否收到上一步要求的引用清单？"
  },
  "ai-governance/tasks/general/decision-absorption.md": {
    "title": "决策吸收",
    "what": "由用户发起，根据实践和现行规范建议吸收、观察或保留。",
    "example": "“页码要求稳定了吗？先别改规范。”"
  },
  "ai-governance/tasks/professional-software-engineering/": {
    "title": "软件工程巡检",
    "what": "按项目语言、工具和环境选用软件工程专项检查。",
    "example": "对照项目需求和代码判断实现是否一致。"
  },
  "ai-governance/tasks/project/": {
    "title": "项目巡检",
    "what": "保存项目自定检查和对专业巡检的调整。",
    "example": "按出版社要求检查讲义出处格式。",
    "related": "ai-docs/03-standards/"
  },
  "ai-governance/cli.mjs": {
    "title": "治理工具入口",
    "what": "配置后可查文档关系、做轻量检查和使用统计。",
    "example": "先定位失效引用，再读正文判断影响。"
  },
  "ai-governance/project/": {
    "title": "项目配置",
    "what": "指定当地身份、资料范围和入口。迁移时保留项目设置。",
    "example": "纳入现用资料库，排除临时文件。"
  },
  "tools/workflow-map/README.md": {
    "title": "制图说明",
    "what": "说明如何整理数据、生成和检查全景图。",
    "example": "更新时先确认调查范围和变动的流程。"
  },
  "tools/workflow-map/schema.json": {
    "title": "数据结构",
    "what": "规定分区、节点、交接和依据的字段。",
    "example": "交接要写明起终点、继续条件和失败去向。"
  },
  "tools/workflow-map/templates/": {
    "title": "版式与样例",
    "what": "用统一模板和虚构的周刊样例说明填图方法。",
    "example": "参考周刊交稿分支，换成项目实际流程。"
  },
  "tools/workflow-map/data.json": {
    "title": "项目制图数据",
    "what": "AI 按项目实况填图，更新时保留节点标识和出处。",
    "example": "新增引用核对步骤和退回编辑的条件。"
  },
  "tools/workflow-map/generate.mjs": {
    "title": "生成程序",
    "what": "用 Node.js 校验数据和模板，生成离线 HTML。",
    "example": "连线指向不存在的节点时，先改数据再生成。"
  },
  "tools/workflow-map/index.html": {
    "title": "项目全景图",
    "what": "展示本项目的节点、交接和建设状态。迁移包不带来源项目成品。",
    "example": "查看引用未通过时退回哪一步。"
  },
  "ai-governance/tasks/professional-software-engineering/code-dead-cleanup.md": {
    "title": "无效代码",
    "what": "核对入口、间接调用和保留依据，区分无效与暂未使用。",
    "example": "先列出存疑的调用路径，再决定是否清理。"
  },
  "ai-governance/tasks/professional-software-engineering/code-over-abstraction.md": {
    "title": "过度封装",
    "what": "判断抽象层的职责和理解成本。",
    "example": "组件只转发参数时，先查是否承担适配或隔离作用。"
  },
  "ai-governance/tasks/professional-software-engineering/code-similar-functionality.md": {
    "title": "同类功能",
    "what": "比较相似实现的行为和使用场景。",
    "example": "两个搜索框的匹配规则不同，是否有意为之？"
  },
  "ai-governance/tasks/professional-software-engineering/requirements-implementation-consistency.md": {
    "title": "需求与实现一致性",
    "what": "对照需求和实现，标出缺失、冲突和待验证行为。",
    "example": "若只允许搜索已发布讲义，查询和展示都要遵守。"
  }
};
