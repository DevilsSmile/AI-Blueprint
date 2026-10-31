# 文档治理独立批次记录工具

<!-- document-metadata -->
```json
{
  "schemaVersion": 1,
  "nature": "规范与方法",
  "subtype": "工具协议",
  "layer": "项目工作流",
  "topics": [
    "文档治理",
    "处理信号",
    "审核记录"
  ],
  "responsibility": "维护治理批次请求、完整结构校验、独立写入及覆盖推导协议",
  "scope": "只记录明确完成的处理、审查及处置证据，不执行正文处置或同步发布",
  "upstream": [
    {
      "path": "ai-governance/docs/rules.md#82-批次协议与存放职责",
      "relation": "具体实现独立批次留证及核验协议"
    }
  ],
  "owner": {
    "role": "文档治理记录工具维护职责",
    "policy": "ai-governance/docs/rules.md#6-维护责任与授权"
  },
  "lifecycle": {
    "state": "维护中",
    "policy": "ai-governance/docs/rules.md#7-维护与退出"
  },
  "adoption": {
    "status": "已采用",
    "scope": "本工具调用及数据协议；不授权正文处置或历史改写",
    "evidence": [
      "ai-docs/05-records/documentation/document-governance-records-2026-10-22.md"
    ]
  }
}
```
<!-- /document-metadata -->

## 正文

当前工具实现由 ai-governance 统一入口调用，旧 scripts 路径仅转发同一引擎。实际存储位置读取项目配置／status，不按来源项目目录猜测；当前项目真实数据是否迁移由重构记录单独说明。

### 1. 职责、调用与授权

[document-governance-records.mjs](../src/document-governance-records.mjs)是独立证据写入器；统计仍使用原 [统一只读入口](statistics.md)，不新增扫描系统。用户明确要求“治理处理留证”（原表达“登记治理批次”继续有效）时，AI 在已有任务范围内整理实际证据、预览并写入；无实际事件则无需写入，不要求用户逐篇审批。范围或实际动作不明时只补必要输入。

本命令保存检查、处理与处置的证据；正文路径/hash及前驱关系由[文档版本登记](synchronization.md#用户选择登记文档变更)维护。留证不替代版本登记，也不作为合并发布或会话同步的前置条件；不能仅为生成一条留证而重新发起无关检查或虚构实际动作。

```powershell
node ai-governance/cli.mjs records --input <系统临时目录中的请求.json> --check
node ai-governance/cli.mjs records --input <同一请求.json>
```

`--input` 必须明确，可为绝对路径或仓库根相对 JSON 路径；临时请求优先放系统临时目录，禁止 `.tmp-*` 仓库路径。`--root` 可选，默认脚本所在仓库，用于隔离样本；不从终端工作目录猜仓库。`--check` 只读，不创建目录或写记录。参数重复、未知或缺值退出 2。成功预览、写入或同内容重试退出 0；已落盘但全局关系冲突退出 1，报告记录位置并保留；其他错误退出 2。

请求只保存真实已完成步骤的输入、判断及结果。记录计划／已获准／实际执行／验证完成是不同事实；写入器不执行其中描述的动作。声明授权及审核结论只是执行者证据，校验不证明人类授权真实成立、AI 确实理解正文或处置正确。语义和权限继续按原规则判断。

### 2. 公共请求、身份与时间

公共字段为 `schemaVersion: 1`、`recordProtocol: 1`、batchId、executor、signals、reviews、actions；三个数组至少一个非空。batchId 和每个事件 id 都是独立 UUID，小写标准格式；executor 为本批真实执行者标签，不等于获准跨会话接收者。每个数组事件可带 supersedes 去重 UUID 数组，用于追加更正／整合原事件，不能自指或跨事件类别。

recordProtocol 是本批完整协议标记；早期只有 schemaVersion 的核心字段记录仍作原证据保留，统计不升级其审查完成或信号状态。写入器遇到旧版、未知、损坏或无法完整检查的记录时停止，不覆盖、迁移或伪造历史；正文调查仍可独立继续。确认需要接入旧证据时另选明确恢复范围。

调用方不填写 processedAt、reviewedAt 或 recordedAt。写入器在收到实际完成声明后用当前 UTC ISO 毫秒时间补入对应集合；这是本次实际登记完成声明的时刻，不推算过去动作时间，不使用文件时间。它不证明过去已经审过，也不能回填文档创建时的审查时间。完整审查、部分阅读与特定信号核验分别记录，不能用最近处理时间取代最近完整审查。

同一批次 ID 的相同请求再次执行返回 already-recorded，保留首次时间和文件；字段内容或事件不同则拒绝覆盖。数组顺序保持请求含义，不按 hash 自动消除三个明确登记的逻辑事件。已保存后的同请求回执不声明当前正文仍相同，也不重新证明全局关系完整。

### 3. 快照与三类事件

快照是 `{path, status, hash}`，可带已有 documentId、recordId。path 为仓库根相对正文 Markdown，status 为 present、missing、unknown；present 需要完整 SHA-256，其他为 null。hash 只 CRLF 转 LF，保留其余差异。unknown 不是已验证缺失。提供身份时须来自现有同步链，recordId 还需对应身份；实际当前对象只接受单一有效头及匹配版本，不根据内容相同新建身份。历史 before 和说明保留原证据，不能靠当前状态倒推出过去内容。

| 集合 | 完整字段与约束 |
| --- | --- |
| signals | id、kind、targets、related、reason、evidence；kind 为创建／检查／编辑／吸收／合并／迁移／退出；targets 是实际处理结果，不能全凭 unknown；related 是声明影响，不代表已修改或完整承接；evidence 为非空文字定位数组 |
| reviews | id、task、targets、rules、coverage、outcome、evidence、signalIds、signalResults；task 为额外带稳定 id 的已存在快照，rules 为实际判据快照；outcome 为 no-issue／issues-found／needs-follow-up，evidence 非空 |
| actions | id、targets、reviewIds、decision、authorization、before、after、status、validation、recovery；分别保存审核依据、分层与理由、授权、前后快照、实际状态、验证和恢复条件；不调用正文维护操作 |

每个集合内部目标路径去重，跨集合可引用相同实际输入。一个 review 的 coverage 适用于它的全部 targets；覆盖不同应拆成独立 review，不把一个读全对象推广到同批其他对象。

coverage 为 `{kind, detail}`，kind 有三种：full-document 要求全部目标为实际存在并完整阅读的版本；partial 说明实际章节、未覆盖或受阻部分，允许规则未知；signal-verification 明确核验信号影响、迁移或删除处置，不计整篇正文审查。detail 必须说明实际范围。完整审查及信号核验的规则、任务必须有实际版本；部分记录不刷新整篇完成覆盖。

signalIds 是真正核验的原信号 ID，signalResults 逐个给出 `{signalId, result, reason}`；result 为 confirmed、rejected、needs-follow-up。confirmed／rejected 表示针对原信号的有依据裁定，不自动授权处置；没有 signalIds 时结果数组为空。未关联、部分或当前版本不覆盖的信号继续待核验／需跟进，不通过重读自动消费，也不制造同义新信号。

actions 的详细对象约定如下：

- decision：operation 为创建／保留／修订／吸收／迁移／归档／删除／暂缓；complexity 为 simple／complex；risk 为 low／medium／high；reason 说明依据。
- authorization：basis、scope 为非空文字，humanDecision 为明确必要人类决定的定位或 null。高风险实际步骤必须定位人类决定；planned 可以保留待决方案，不能写成已执行。
- status：planned／applied／verified／partial／failed。applied、verified 必须有 after；verified 需要 validation.status 为 passed 且有证据。失败与部分完成不因获准就变成成功。
- validation：status 为 not-run／passed／failed／partial，evidence 是实际验证定位数组。recovery：method 说明实际恢复条件，evidence 数组关联必要证据；字段填写不保证恢复已经实测。

所有字段均校验类型和允许值，未知字段拒绝；非空依据、关联和状态一致性按上述协议检查。正文保留价值、证据真实性、人类授权及恢复效果仍需 AI 在对应任务中核实，不由格式校验替代。

### 4. 追加、并行与失败恢复

每批仅创建 `execution.paths.governanceDirectory 下的 <batchId>.json`，不修改旧批次或公共总台账。写入前及临落盘前核对目标、相关已知对象、规则和任务的实际版本；未完成登记的现有身份不能强行声明已到新版本，可保留 path/hash 的明确限制。元数据关系复用原记录与共享校验，不重建同步基线。

只读核对每次最多 100 个明确正文，单文件最多 2 MiB、合计 8 MiB；请求最多 2 MiB，治理目录最多 1000 文件／8 MiB，单批最多 1000 事件、关系图最多 20000 事件。超限、坏记录、链接、身份分叉和悬空关系停止相关写入；不能把未检查部分算有效。

完整 JSON 先写到同卷自有临时文件，完成后原子创建目的路径，禁止覆盖。不同批次独立准备，实际写入由共享锁串行化；同批相同内容保留一个文件，不同内容报告冲突。工具会清理本次自有临时输出，这不涉及正文或同步历史淘汰。失败时先核对目的文件和完整请求；目的不存在可用原 UUID 请求重试，目的已存在则核对同内容回执，不通过换 ID 掩盖未知结果。

落盘后再核对全局关系；并行碰撞或后续异常可能使返回为 recorded-with-conflict，记录保留供调查，不宣称整个关系图已完成。跨文件观察不是事务，目标也可能在最后核对后被其他编辑器改变；后续统计会按实际版本标过期，实际处置前仍重新核对。

更正通过新事件 supersedes 指向同类原 ID，保持原文件。替代链循环或未收敛分叉不按时间选胜者；在已明确整合依据下，新事件同时替代全部分支可收敛，历史仍保留。相互矛盾的 active 审查／核验结果单独报告，不能取一个最近时间当通过。

### 5. 统计与后续巡检如何消费

统一统计复用相同完整校验。reviewCoverage 依目标实际版本、目标路径、规则及任务版本判断 covered／partial／signal-only／stale／unknown；只检查本次实际读入的依赖，未读为 unknown。即使有稳定身份和相同 hash，路径迁移后旧位置的审查也不自动覆盖新位置。

按任务保留匹配的整篇审查记录、时间和冲突；有问题也可以是一次完整审查，不能把完成当内容合格。partial 和 signal-only 不进入整篇完成集合，旧核心记录、被替代记录及记录覆盖不完整也不进入。规则结构匹配仍不是消费者语义已核对的证明。

信号保留原 ID、原快照和影响关系。后续 review 必须明确关联该信号，并核对其 targets／related 的当前版本、规则及任务；可针对处理后的新版本作裁定，不要求永远停在原 hash。所有相关对象核验充分且结果不矛盾时推导 verified；未知／部分为 needs-follow-up，未关联为 pending，冲突为 conflict，明确追加替代为 superseded。verified 只表示按记录声明和版本得到的核验状态，不删除信号或批准正文清理。

实际核验时间仅在执行者完成相应审查并显式登记时产生；统计扫描、收到同步消息、创建正文、处理信号或菜单展示均不自动产生审查记录，也不更新同步 sessions。实装和试用范围见[本批建设记录](../../ai-docs/05-records/documentation/document-governance-records-2026-10-22.md)。

### 6. 检查点及记录退出

记录压实完整协议见[治理记录保留与压实](retention.md)。检查点保留原事件内容、必要硬依赖和替代边界；来源目录中的独立文件可以退出，不等于事件或正文失效。

建立检查点后，写入或预览请求须通过 `--checkpoint <当前完整hash>` 提供已观察的检查点版本，API 对应 checkpointHash；从 inspect --facts 的 governance.checkpointHash 取得。旧请求不能不经重新准备就重放到保留窗口之外。相同且仍完整保留的批次返回原回执，不刷新时间；已部分退出的原请求不能重建旧事件，应按当前事实准备新批次。

实际追加与变更清理／压实共用发布锁；不同会话仍使用各自批次，短暂争用有界等待，不按文件时间抢锁。预览不创建锁或文件。项目配置变化使已加载的旧写入上下文失效，必须重新进入，不能迟到写入旧目录。
