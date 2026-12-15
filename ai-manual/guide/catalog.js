const catalog = {
  "ai-manual/": {
    "title": "使用手册",
    "what": "用日常语言说明怎样交代任务、看懂结果和调整工作方式。第一次收到迁移包，先按包根 README 的提示启动。",
    "example": "“我只有一份访谈录音和一份提纲，能先请你帮我做什么？”"
  },
  "ai-blueprint/": {
    "title": "通用蓝图",
    "what": "指导 AI 了解目标、设计流程、组织资料和接续工作。针对本项目的要求优先写进项目文档，方便以后升级通用方法。",
    "example": "“帮我梳理从收集材料到发布讲义的流程，先给我看建议。”"
  },
  "ai-cookbook/": {
    "title": "专业配方",
    "what": "提供可选的领域方法。AI 要先核对这些方法是否适用，再将确认采用的部分落实到项目里。只有公共包也能从真实任务开始。",
    "example": "“这次收到了哪些专业方法？哪些对我们有用？”"
  },
  "ai-docs/": {
    "title": "项目文档",
    "what": "保存你们已经确认的规则、正在做的事和下一步。以下是默认结构，已有文档库也可以沿用原来的位置。",
    "example": "“我们上次做到了哪一步？下一步还缺什么？”"
  },
  "ai-governance/": {
    "title": "文档治理与巡检",
    "what": "提供维护资料和检查偏差的方法。初始化和升级会核对预设目录，日常巡检由你发起，默认只读。",
    "example": "“检查讲义发布流程和引用规范有没有冲突，只列问题和依据。”"
  },
  "tools/workflow-map/": {
    "title": "全景图工具",
    "what": "按用户要求，把项目实际工作、交接条件和返回路径画成一张离线图。这里的手册讲框架，项目全景图展示你们具体怎样工作。",
    "example": "“把讲义从选题到发布的实际流程画出来，标出引用核对失败后回到哪一步。”"
  },
  "ai-blueprint/README.md": {
    "title": "蓝图总纲",
    "what": "说明框架适用于哪些工作、各部分的职责，以及如何辨认蓝图身份和版本。",
    "example": "先看项目已有的入口和采用情况，再判断是首次建设还是继续上次工作。",
    "section": "入口与协作"
  },
  "ai-blueprint/initialization.md": {
    "title": "初始化",
    "what": "判断首次使用、继续接收或版本升级。AI 从已有资料开始，只补问影响这次交付的问题。",
    "example": "一份讲义已有发布流程，AI 只需了解你希望在哪一步加上引用核对。",
    "section": "入口与协作"
  },
  "ai-blueprint/collaboration.md": {
    "title": "人机协作",
    "what": "区分用户目标、AI 可以补足的细节和需要人决定的取舍，明确这次能做什么。",
    "example": "“先看看有哪些问题”只授权调查，AI 不会因此替你重写讲义。",
    "section": "入口与协作"
  },
  "ai-blueprint/user-guidance.md": {
    "title": "用户引导",
    "what": "帮助 AI 根据使用者的经验介绍功能，给出下一句可以直接使用的提示。",
    "example": "首次接收后，给编辑一个与讲义有关的例句，并说明哪些工具尚未接入。",
    "section": "入口与协作"
  },
  "ai-blueprint/workflow-design.md": {
    "title": "工作流设计",
    "what": "把一件事拆成有输入、产出、责任和交接条件的步骤，说明失败后回到哪里。",
    "example": "发布前先核对引用，找不到原文时退回编辑，补齐后再核对。",
    "section": "设计与建设"
  },
  "ai-blueprint/information-assets.md": {
    "title": "资料组织",
    "what": "确定每类资料的存放位置、哪份正文为准、什么时候更新或退出。",
    "example": "引用格式只在规范里写一次。讲义和检查表引用它，避免以后改漏。",
    "section": "设计与建设"
  },
  "ai-blueprint/project-adoption.md": {
    "title": "项目建设",
    "what": "从手头的工作选择建设范围，分批交付并保留下一次接手需要的依据。",
    "example": "先用一讲跑通引用核对，下次直接从已确认的标准继续。",
    "section": "设计与建设"
  },
  "ai-blueprint/package-reception.md": {
    "title": "迁移包接收",
    "what": "核对交付内容和正式去向，确认项目能独立工作后按授权清理临时包。",
    "example": "接收中途换了一个新包，先核实上次已完成的部分，避免两批文件混在一起。",
    "section": "设计与建设"
  },
  "ai-blueprint/project-upgrade.md": {
    "title": "版本比较与升级",
    "what": "保存可取回的原版，核对版本差异，保护项目已有调整并接续未完事项。",
    "example": "升级前对照上次原版、本次新包和当地改动，先解决会影响现有工作的冲突。",
    "section": "设计与建设"
  },
  "ai-blueprint/workflow-map.md": {
    "title": "全景图绘制方法",
    "what": "指导 AI 从实际资料中识别节点、交接、条件和例外，再交给制图工具呈现。",
    "example": "把“退回补充出处”画成回到编辑的路径，避免画成发布后的普通步骤。",
    "related": "tools/workflow-map/",
    "section": "设计与建设"
  },
  "ai-blueprint/project-steward.md": {
    "title": "项目管家",
    "what": "把用户说的任务对应到当地可用的指令、工具和工作流。展示菜单不会启动工作。",
    "example": "问“我能做哪些巡检”时先给清单，选定任务后再按配置执行。",
    "related": "ai-governance/tasks/",
    "section": "日常使用"
  },
  "ai-blueprint/skill-adaptation.md": {
    "title": "Skill 适配",
    "what": "项目变化让原有 Skill 失效时，只检查指定对象，先说明影响，确认后再修复。",
    "example": "“Skill 适配，帮我修正刚才找不到的讲义路径，保留原来的复核顺序。”",
    "related": "ai-manual/advanced-usage.md",
    "section": "日常使用"
  },
  "ai-blueprint/session-management.md": {
    "title": "会话管理",
    "what": "约定怎样向另一会话交代目标、进度、资料位置和允许的动作。",
    "example": "把第三讲交给新会话复核时，说明只检查引用，保留编辑的原文。",
    "section": "日常使用"
  },
  "ai-blueprint/git-management.md": {
    "title": "Git 管理",
    "what": "在使用 Git 的项目中，区分查看变化、本地提交和远端发布，并保护其他人的修改。",
    "example": "只提交本次调整的讲义规范，保留同事尚未完成的课程草稿。",
    "section": "日常使用"
  },
  "ai-blueprint/onboarding-and-evolution.md": {
    "title": "接手与演进",
    "what": "区分方法已成文、项目已采用和实际验证过的范围，帮助新会话接手。",
    "example": "引用规范已经写好，但还没有用真实讲义试过。下一步先试用一篇。",
    "section": "接手与决策"
  },
  "ai-blueprint/decision-evolution.md": {
    "title": "决策演变方法",
    "what": "区分用户的决定与 AI 的推断，记录改变结论的原因。经实践验证后，可由用户发起吸收检查。",
    "example": "原先允许省略页码，后来因复核困难改为必填。记录改变的原因和生效范围。",
    "related": "ai-blueprint/decisions/",
    "section": "接手与决策"
  },
  "ai-blueprint/decisions/": {
    "title": "蓝图关键决策",
    "what": "保存通用蓝图自身的重要取舍。修改框架或解释历史差异时再查，项目自己的决定另行保存。",
    "example": "想知道预设目录为何统一，直接查看建设与迁移决策。",
    "section": "接手与决策"
  },
  "ai-blueprint/decisions/README.md": {
    "title": "决策导航",
    "what": "按主题定位值得保留的历史决定及其依据。",
    "example": "从“建设与迁移”找到目录同步的决策编号和正文。"
  },
  "ai-blueprint/decisions/architecture.md": {
    "title": "架构取舍",
    "what": "解释蓝图为何跨领域复用、专业方法如何分离、全景图为何采用固定模板。",
    "example": "换一个领域，工作内容可以不同，制图的视觉和数据结构保持一致。"
  },
  "ai-blueprint/decisions/collaboration.md": {
    "title": "协作取舍",
    "what": "解释 AI 应该如何减少重复确认、理解用户表达和保留关键判断依据。",
    "example": "用户已整体确认明确方案时，后续会话可以沿用原有范围。"
  },
  "ai-blueprint/decisions/project-adoption.md": {
    "title": "建设与迁移取舍",
    "what": "解释如何接收新版、分层管理巡检、同步默认目录和保护项目扩展。",
    "example": "上次升级保留了自建目录，回查这里可以理解当时依据。"
  },
  "ai-manual/README.md": {
    "title": "手册首页",
    "what": "按你手里的任务找到合适的示例。已经接入的项目可以再查自己的使用手册。",
    "example": "想改工作顺序时，先看“定制工作方式”。"
  },
  "ai-manual/index.html": {
    "title": "离线产品手册",
    "what": "沿流程和目录了解蓝图，按任务阅读指南、复制示例或查找常见问题。",
    "example": "在使用示例中找到巡检管理，复制适合自己的说法。"
  },
  "ai-manual/daily-use.md": {
    "title": "日常使用",
    "what": "介绍如何说明输入、预期结果和限制，纠正误解，换一个会话继续工作。",
    "example": "“整理第三讲引用，保留原话，把缺少出处的地方单独列出来。”"
  },
  "ai-manual/advanced-usage.md": {
    "title": "定制工作方式",
    "what": "用自然语言调整流程、引入专业方法、创建或修改巡检。",
    "example": "“给发布流程增加一次出处核对，先列出影响哪些步骤。”"
  },
  "ai-manual/maintenance.md": {
    "title": "维护项目",
    "what": "介绍如何查找互相矛盾的资料、发现流程偏差和整理成熟的决定。",
    "example": "“看看哪些决定已经适合写进规范，只给建议。”",
    "related": "ai-governance/tasks/general/"
  },
  "ai-manual/upgrade.md": {
    "title": "升级蓝图",
    "what": "说明如何放置新包、保护当地做法、确认升级影响和继续未完成的事项。",
    "example": "“升级后，再确认引用检查还能正常找到原来的标准。”",
    "related": "ai-blueprint/project-upgrade.md"
  },
  "ai-manual/faq.md": {
    "title": "常见问题",
    "what": "帮助判断某项能力为什么用不了，以及怎样说明不希望改动的范围。",
    "example": "“先告诉我现在缺什么条件，有哪些事不需要安装工具就能做？”"
  },
  "ai-docs/README.md": {
    "title": "项目入口",
    "what": "告诉新会话应该先读什么、现有资料在哪里、遇到冲突时按什么依据判断。",
    "example": "新会话从这里找到课程目标、发布流程和引用规范。"
  },
  "ai-docs/02-project/": {
    "title": "项目与决定",
    "what": "保存项目定位、知识入口、重要决定和本项目实际可用的操作方法。",
    "example": "课程面向初学者，所有引用需要可追溯，这是整个项目的约定。",
    "related": "ai-blueprint/decision-evolution.md"
  },
  "ai-docs/03-workflows/": {
    "title": "工作流程",
    "what": "写清反复开展的工作怎样开始、分几步完成、在哪里检查。",
    "example": "收集资料、编辑讲义、核对出处、发布，形成可重复使用的流程。",
    "related": "ai-blueprint/workflow-design.md"
  },
  "ai-docs/03-standards/": {
    "title": "执行规范",
    "what": "给出各步骤共用的质量和格式标准。",
    "example": "引用须包含作者、原始出处和可定位的页码或章节。",
    "related": "ai-blueprint/information-assets.md"
  },
  "ai-docs/03-connections/": {
    "title": "交接规则",
    "what": "说明前一步交什么、下一步怎样判断可以继续，以及不通过时交回哪里。",
    "example": "编辑交出讲义和原文清单。核对人发现缺页码时，退回对应段落。",
    "related": "ai-blueprint/workflow-design.md"
  },
  "ai-docs/04-modules/": {
    "title": "具体工作对象",
    "what": "围绕长期维护的具体对象保存要求、适用案例和相关结果。",
    "example": "第三讲有自己的引用清单和复核结果，通用格式仍从规范查阅。"
  },
  "ai-docs/04-todo/": {
    "title": "待办与未决问题",
    "what": "保存还要继续的事项、影响和恢复条件。已经生效的长期要求归入正式规范。",
    "example": "第三讲缺少一份原始访谈，拿到授权材料后继续核对。",
    "related": "ai-blueprint/project-adoption.md"
  },
  "ai-cookbook/README.md": {
    "title": "选择专业方法",
    "what": "说明如何判断配方是否适用，将专业经验转为项目能执行的步骤。收到的领域以本次交付清单为准。",
    "example": "没有课程配方时，仍能用通用蓝图和原有讲义整理工作流程。"
  },
  "ai-cookbook/software-engineering/": {
    "title": "软件工程",
    "what": "为软件项目提供需求、设计、开发、检查与修复方法。选择其中适用的步骤，再核实当地技术条件。",
    "example": "针对课程管理系统的搜索功能，先确认用户如何查找讲义，再选择实现和验证方法。"
  },
  "ai-cookbook/software-engineering/README.md": {
    "title": "专业入口",
    "what": "按具体任务选择专业工作流，区分通用配方和项目已经采用的规则。",
    "example": "只排查一个搜索问题时，先从修复方法进入。"
  },
  "ai-cookbook/software-engineering/requirements.md": {
    "title": "需求分析",
    "what": "明确用户、目标、关键规则与验收依据。",
    "example": "确定搜索是否包含讲义正文和未发布的草稿。"
  },
  "ai-cookbook/software-engineering/design.md": {
    "title": "体验与设计",
    "what": "根据使用场景安排信息、操作和反馈。",
    "example": "明确没有搜索结果时怎样提示，以及如何清除筛选条件。"
  },
  "ai-cookbook/software-engineering/development.md": {
    "title": "功能开发",
    "what": "选择合适的实现方式，控制改动范围，并检查受影响的行为。",
    "example": "调整搜索范围时一并核对分页和筛选逻辑。"
  },
  "ai-cookbook/software-engineering/testing.md": {
    "title": "测试方法",
    "what": "根据需求和实际变化选择验证场景，记录结果及未覆盖的边界。",
    "example": "用已发布和未发布的讲义分别验证可见范围。"
  },
  "ai-cookbook/software-engineering/review.md": {
    "title": "代码审查",
    "what": "从实际变化中识别缺陷、回归风险与缺少的保护措施。",
    "example": "核对搜索结果是否包含了当前用户无权查看的草稿。"
  },
  "ai-cookbook/software-engineering/fixes.md": {
    "title": "问题修复",
    "what": "复现问题、追查原因、限制补丁范围，再验证原问题和直接影响。",
    "example": "修复第二页结果重复后，再检查切换关键词会不会沿用旧页码。"
  },
  "ai-cookbook/software-engineering/decisions.md": {
    "title": "专业决策",
    "what": "保存软件工程方法中影响后续判断的重要取舍。",
    "example": "理解为什么不同成熟度的功能会选择不同的验证方式。"
  },
  "ai-governance/README.md": {
    "title": "治理入口",
    "what": "了解文档维护方法、可选工具和项目需要准备的条件。",
    "example": "只做文档走查时可直接读方法。需要统计时再核对当地配置。"
  },
  "ai-governance/docs/": {
    "title": "维护方法",
    "what": "说明怎样判断资料职责、选择巡检范围、运行工具并理解结果。",
    "example": "先定位任务的检查标准，再判断某条记录是否属于本次范围。"
  },
  "ai-governance/docs/rules.md": {
    "title": "文档治理规则",
    "what": "定义资料由谁维护、如何标明依据、什么时候更新和退出。",
    "example": "检查旧的发布清单是否仍有用途，保留不能替代的历史依据。"
  },
  "ai-governance/docs/inspection.md": {
    "title": "巡检方法",
    "what": "说明怎样发现相关资料、核实事实、汇总证据与说明限制。",
    "example": "检查引用规范时，一并核对实际发布步骤如何使用它。"
  },
  "ai-governance/docs/operations.md": {
    "title": "工具操作",
    "what": "说明本地配置、关系查询和轻量检查的运行方式。",
    "example": "在运行工具前先核对文档根目录与排除范围。"
  },
  "ai-governance/docs/document-usage.md": {
    "title": "使用统计",
    "what": "记录实际阅读的资料和用途，并说明统计覆盖的边界。",
    "example": "一份文档没有统计记录，也可能只是当时没有启用统计。"
  },
  "ai-governance/tasks/": {
    "title": "巡检任务",
    "what": "从通用方法、专业方法和项目适配中找到适合本次目标的检查。",
    "example": "检查课程交稿规范时先查项目任务，核对预设目录则看通用巡检。"
  },
  "ai-governance/tasks/README.md": {
    "title": "巡检清单",
    "what": "按用途与适用范围定位实际任务。查看清单不会执行检查。",
    "example": "“列出当前可用的巡检，说明每项能发现什么。”"
  },
  "ai-governance/tasks/general/": {
    "title": "通用巡检",
    "what": "跨领域复用，检查目录、文档、决策和工作流是否能支持实际工作。",
    "example": "只接收公共包的项目也可以检查工作流是否前后一致。"
  },
  "ai-governance/tasks/general/directory-structure.md": {
    "title": "预设目录同步",
    "what": "对照当前蓝图检查预设目录的增减和职责，保护自建扩展。",
    "example": "升级时发现缺少交接规则目录，先说明影响再安排补齐。"
  },
  "ai-governance/tasks/general/document-content-compliance.md": {
    "title": "文档内容",
    "what": "对照资料的职责、依据和实际消费者，检查内容是否清楚、一致。",
    "example": "找出发布指南与引用规范中的矛盾要求。"
  },
  "ai-governance/tasks/general/document-lifecycle.md": {
    "title": "文档生命周期",
    "what": "查看资料是否仍有实际用途、关键内容是否已由其他正文承接。",
    "example": "旧稿仍是唯一的授权凭据时，需要先保留证据。"
  },
  "ai-governance/tasks/general/workflow-consistency.md": {
    "title": "工作流一致性",
    "what": "追踪步骤之间的依赖、交接和执行结果。",
    "example": "检查前一步要求的引用清单，是否真的交到了复核人手中。"
  },
  "ai-governance/tasks/general/decision-absorption.md": {
    "title": "决策吸收",
    "what": "用户发起后，对照实际效果和现行规范提出吸收、继续观察或保留的建议。",
    "example": "“看看页码要求是否已经稳定，先别修改规范。”"
  },
  "ai-governance/tasks/professional-software-engineering/": {
    "title": "软件工程巡检",
    "what": "软件工程包提供的专业检查方法。按项目语言、工具和验证条件选择使用。",
    "example": "检查需求与实现是否一致时，仍要查当地真实需求和代码。"
  },
  "ai-governance/tasks/project/": {
    "title": "项目巡检",
    "what": "项目按需建立，保存自己的检查方法和对专业任务的特殊约定。",
    "example": "讲义的出处格式与出版社有关，项目在这里维护专用检查。",
    "related": "ai-docs/03-standards/"
  },
  "ai-governance/cli.mjs": {
    "title": "治理工具入口",
    "what": "接入本地配置后，可查询资料之间的关系、运行轻量检查和统计使用情况。",
    "example": "通过工具定位失效的引用，再阅读正文确认是否影响当前工作。"
  },
  "ai-governance/project/": {
    "title": "项目配置",
    "what": "启用治理工具时，在当地指定身份、资料范围和入口。迁移时保留项目自身的设置。",
    "example": "把已经在用的资料库纳入检查范围，排除临时生成文件。"
  },
  "tools/workflow-map/README.md": {
    "title": "制图说明",
    "what": "介绍如何从实际工作整理数据、生成和检查图表。",
    "example": "用户要求更新全景图时，先确认调查范围和发生变化的流程。"
  },
  "tools/workflow-map/schema.json": {
    "title": "数据结构",
    "what": "定义分区、节点、交接和依据应包含的字段。",
    "example": "交接除了起点和终点，还要说明继续条件和失败后的去向。"
  },
  "tools/workflow-map/templates/": {
    "title": "版式与样例",
    "what": "提供统一的视觉模板和虚构的周刊样例，方便跨领域理解填图方法。",
    "example": "借助周刊的交稿流程理解分支，制图时换成项目真实内容。"
  },
  "tools/workflow-map/data.json": {
    "title": "项目制图数据",
    "what": "首次制图时由 AI 根据项目实际情况填写。更新时保留稳定的节点标识和出处。",
    "example": "加入引用核对步骤和退回编辑的条件。"
  },
  "tools/workflow-map/generate.mjs": {
    "title": "生成程序",
    "what": "用 Node.js 检查数据和模板，生成可在浏览器里独立打开的 HTML。",
    "example": "发现连线指向不存在的节点时，先修正数据再生成。"
  },
  "tools/workflow-map/index.html": {
    "title": "项目全景图",
    "what": "项目生成的离线成品。用户可查看工作节点、交接和建设状态，迁移包不携带来源项目成品。",
    "example": "打开发布流程，查看引用核对未通过时返回哪一步。"
  },
  "ai-governance/tasks/professional-software-engineering/code-dead-cleanup.md": {
    "title": "无效代码",
    "what": "核对使用入口、间接引用和保留依据，区分无效代码和暂时未使用的能力。",
    "example": "先列出可疑对象和仍需核实的调用路径，再决定是否清理。"
  },
  "ai-governance/tasks/professional-software-engineering/code-over-abstraction.md": {
    "title": "过度封装",
    "what": "检查抽象层是否承担实际职责，指出增加理解成本的环节。",
    "example": "一个组件只负责转发几个参数，先检查它是否还有适配和隔离作用。"
  },
  "ai-governance/tasks/professional-software-engineering/code-similar-functionality.md": {
    "title": "同类功能",
    "what": "查找实现相近的功能，核对行为差异和各自服务的场景。",
    "example": "两个相似的搜索框可能使用不同的匹配规则，先确认差异是否有意保留。"
  },
  "ai-governance/tasks/professional-software-engineering/requirements-implementation-consistency.md": {
    "title": "需求与实现一致性",
    "what": "对照需求和实际实现，标出缺失、冲突或仍待验证的行为。",
    "example": "需求限定只能搜索已发布的讲义，检查查询和结果展示是否都遵循这一要求。"
  }
};
