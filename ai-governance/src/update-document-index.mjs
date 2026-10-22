import { locations, trackingScope, context } from './context.mjs';
import { createHash } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectDocumentPaths, ensureRoot, writeAtomic, readOptional, safePath, withPublishLock } from './document-sync-utils.mjs';

// 使用 Node 内置模块生成元数据；不判断业务确认状态，不连接 Git 提交流程。
const defaultRoot = fileURLToPath(new URL('../../', import.meta.url));

const globalNatures = {
  'README.md': '文档入口',
  'document-authority.md': '文档治理规范',
  'project-overview.md': '项目现状',
  'architecture.md': '当前架构与目标方向',
  'page-index.md': '页面与源码索引',
  'development-guide.md': '开发操作规范',
  'known-issues.md': '已知问题',
  'ai-development-playbook.md': '开发工作流程',
  'document-sync-guide.md': '文档同步规范与操作说明',
  'documentation-acceptance.md': '文档验收记录',
  'RN项目组织原则.md': '目标工程规范',
  'tamagui-usage-guidelines.md': 'UI 架构目标规范',
  'ui-design-guidelines.md': 'UI 设计规范',
  'legacy-codex-evaluation.md': '历史治理评估',
};

function parseArguments(args) {
  let root = defaultRoot;
  let check = false;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--check') {
      check = true;
    } else if (args[index] === '--root' && args[index + 1] && !args[index + 1].startsWith('--')) {
      root = path.resolve(args[++index]);
    } else if (args[index] === '--help') {
      console.log('用法：node ai-governance/cli.mjs index [--check] [--root <目录>]');
      console.log('默认更新脚本所在仓库；--check 只检查，不写入；--root 用于独立测试目录。');
      return null;
    } else {
      throw new Error(`未知参数或缺少参数值：${args[index]}`);
    }
  }
  return { root, check };
}

async function inspectIfPresent(filePath) {
  try {
    return await lstat(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function classify(relativePath) {
  const parts = relativePath.split('/');
  const filename = parts.at(-1);
  if (parts.length === 1) {
    return { group: '项目入口', module: '全局', nature: filename === 'AGENTS.md' ? '协作硬约束' : '项目入口与运行说明' };
  }
  if (parts[0] === 'tests') {
    const module = parts[1] === 'e2e' && parts.length > 3 ? parts[2] : '全局';
    return { group: '测试说明', module, nature: '测试资产说明' };
  }
  if (parts[0] === '.agents') {
    return { group: '项目技能', module: parts[2], nature: filename === 'SKILL.md' ? '技能执行说明' : '技能辅助资料' };
  }
  if (parts.length === 2) {
    return { group: '全局文档', module: '全局', nature: globalNatures[filename] ?? '待分类' };
  }
  if (parts[1] === 'modules') {
    if (parts.length === 3) return { group: '模块入口', module: '全局', nature: filename === 'README.md' ? '模块入口与初始化规范' : '待分类' };
    const module = parts[2];
    const natures = { 'README.md': '模块当前实现与依赖入口', 'requirements.md': '模块需求', 'acceptance-cases.md': '模块验收用例' };
    const nature = parts[3] === 'iterations' ? '阶段性迭代记录' : parts.length === 4 ? natures[filename] ?? '待分类' : '待分类';
    return { group: `模块：${module}`, module, nature };
  }
  if (parts[1] === 'code-review') {
    let nature = '待分类';
    if (filename === 'README.md') nature = '专题规范入口';
    if (filename === 'module-design.md') nature = '模块设计工作流程';
    if (filename.endsWith('decisions.md')) nature = '专题设计决策';
    if (filename === 'component-contracts.md') nature = '专题组件契约';
    if (filename === 'checklist.md') nature = '派生审查清单';
    return { group: '专题规范', module: '全局', nature };
  }
  const directoryNatures = {
    requirements: ['需求入口与过渡资料', filename === 'README.md' ? '需求入口与格式规范' : '需求资料'],
    plans: ['建设计划', filename === 'README.md' ? '阶段性计划入口' : '阶段性计划与交接记录'],
    todo: ['代办', filename === 'README.md' ? '代办入口与维护规范' : '执行性代办'],
    refactoring: ['重构工作区', filename === 'README.md' ? '阶段性重构入口' : '阶段性重构材料'],
    workflows: ['工程工作流', filename === 'README.md' ? '工作流入口' : '工程工作方法'],
    inspections: ['巡检任务', filename === 'README.md' ? '巡检清单' : '巡检任务配置'],
    'design-drafts': ['稿件资料', filename === 'README.md' ? '稿件索引' : '稿件说明'],
  };
  const classification = directoryNatures[parts[1]];
  return classification
    ? { group: classification[0], module: '全局', nature: classification[1] }
    : { group: '待分类', module: '待分类', nature: '待分类' };
}

export async function buildIndex(root) {

  const files = await collectDocumentPaths(root);
  const documents = [];
  for (const relativePath of files.sort()) {
    const content = (await readFile(path.join(root, relativePath), 'utf8')).replace(/\r\n/g, '\n');
    const title = content.replace(/^\uFEFF/, '').match(/^#\s+(.+?)(?:\s+#+)?\s*$/m)?.[1] ?? path.posix.basename(relativePath);
    documents.push({ name: title, path: relativePath, ...classify(relativePath), hash: createHash('sha256').update(content).digest('hex') });
  }
  return { schemaVersion: 1, hashAlgorithm: 'sha256', normalization: 'UTF-8 文本仅将 CRLF 转为 LF；保留其余内容', scanScope: trackingScope(root), documents };
}

function escapeMarkdown(value) {
  return value.replace(/[\\`*_[\]<>]/g, '\\$&');
}

export function renderMarkdown(index) {
  const directory = path.posix.dirname(locations().indexMarkdownPath);
  const guide = path.posix.relative(directory, locations().guidePath);
  const authorityPath = context()?.config.bindings.authority?.[0];
  const authority = authorityPath ? `[文档权威规则](${path.posix.relative(directory, authorityPath)})` : '项目明确绑定的权威规则（当前未绑定）';
  const lines = [
    '# 项目文档记录', '',
    '> 本文件由脚本生成，请勿手工编辑；需求、规范和验证结果的唯一正文仍在原文件中。', '',
    '## 使用方式', '',
    '- 更新：`node ai-governance/cli.mjs index`。',
    '- 只读检查：`node ai-governance/cli.mjs index --check`；索引有差异时退出码为 1。',
    '- 按需在一批文档更新完成后运行；不绑定 Git 提交、暂存或提交整理。',
    `- 逻辑变更登记、人工发布及会话刷新按 [文档同步规范](${guide}) 执行。`,
    '- 会话按“文档路径 → 已读完整 hash”与 JSON 索引比较，仅重读相关且内容变化的文档；不使用时间判断。',
    '- 索引是运行脚本时的工作区快照，包含未提交文档；不会自动监听、发送提示或同步会话。',
    '- 索引可能过期；缺失或过期时可按需重新生成，或直接核对相关原文，不作为开发阻塞条件。',
    `- 分类依据路径及明确映射；收录不代表需求已确认、目标已实现或验证已通过，权威性以 ${authority} 为准。`,
    '- hash 只统一 CRLF/LF；不忽略正文空白。不记录时间、Git SHA 或每次运行的动态字段。',
    '- 重命名在当前索引中按删除旧路径、新增新路径显示；保留窗口内映射与当前删除处置见变更日志。',
    '- JSON 与本文件是同一次生成的元数据输出；缺失元数据或文档名称、分类、hash 变化时才写入对应输出。', '',
    '## 收录范围', '',
    ...index.scanScope.map(scope => `- \`${scope}\`。`),
    '- 排除生成索引与变更日志自身；不跟随目录或文件符号链接。当前不收录非 Markdown 记录、源码或仓库外资料。', '',
    '## 文档目录', '',
    `共收录 **${index.documents.length}** 份文档。以下字段逐行展示，hash 保留完整值供精确比对。`, '',
  ];
  const groups = new Map();
  for (const document of index.documents) {
    if (!groups.has(document.group)) groups.set(document.group, []);
    groups.get(document.group).push(document);
  }
  const order = ['项目入口', '全局文档', '模块入口', ...[...groups.keys()].filter(group => group.startsWith('模块：')).sort(), '需求入口与过渡资料', '专题规范', '工程工作流', '巡检任务', '建设计划', '代办', '重构工作区', '稿件资料', '项目技能', '测试说明', '待分类'];
  for (const group of order) {
    const documents = groups.get(group);
    if (!documents) continue;
    lines.push(`### ${escapeMarkdown(group)}`, '');
    for (const document of documents) {
      const target = path.posix.relative(path.posix.dirname(locations().indexMarkdownPath), document.path).split('/').map(encodeURIComponent).join('/');
      lines.push(
        `#### ${escapeMarkdown(document.name)}`, '',
        `- 文档名称：${escapeMarkdown(document.name)}`,
        `- 文档路径：[${escapeMarkdown(document.path)}](${target})`,
        `- 所属模块：${escapeMarkdown(document.module)}`,
        `- 文档性质：${escapeMarkdown(document.nature)}`,
        `- 内容 hash：\`${document.hash}\``, '',
      );
    }
  }
  return `${lines.join('\n')}\n`;
}

function describeChanges(previous, current) {
  const oldDocuments = new Map(previous?.documents?.map(document => [document.path, document]) ?? []);
  const newDocuments = new Map(current.documents.map(document => [document.path, document]));
  const changes = [];
  for (const document of current.documents) {
    const old = oldDocuments.get(document.path);
    if (!old) changes.push(`新增：${document.path}`);
    else if (JSON.stringify(old) !== JSON.stringify(document)) changes.push(`变化：${document.path}`);
  }
  for (const relativePath of [...oldDocuments.keys()].sort()) {
    if (!newDocuments.has(relativePath)) changes.push(`删除：${relativePath}`);
  }
  return changes;
}

// 导出入口，便于在同一 Node 进程中使用独立目录验证，无需启动子进程。
async function mainUnlocked(args = process.argv.slice(2)) {
  const options = parseArguments(args);
  if (!options) return 0;
  const { root, check } = options;
  const { indexJsonPath: jsonPath, indexMarkdownPath: markdownPath } = locations(root);
  await ensureRoot(root);
  for (const relativePath of [jsonPath, markdownPath]) {
    const stats = await inspectIfPresent(await safePath(root, relativePath));
    if (stats && !stats.isFile()) throw new Error(`索引输出必须为普通文件：${relativePath}`);
  }
  const oldJson = await readOptional(root, jsonPath);
  const oldMarkdown = await readOptional(root, markdownPath);
  const previous = oldJson === null ? null : JSON.parse(oldJson);
  const index = await buildIndex(root);
  const nextJson = `${JSON.stringify(index, null, 2)}\n`;
  const nextMarkdown = renderMarkdown(index);
  const outputs = [[jsonPath, oldJson, nextJson], [markdownPath, oldMarkdown, nextMarkdown]];
  const changedOutputs = outputs.filter(([, before, after]) => before !== after);
  const changes = describeChanges(previous, index);
  if (changes.length > 0) console.log(changes.join('\n'));
  const unclassified = index.documents.filter(document => document.nature === '待分类');
  for (const document of unclassified) console.warn(`待分类：${document.path}`);
  if (changedOutputs.length === 0) {
    console.log(`文档索引无变化（${index.documents.length} 份），未写入文件。`);
    return 0;
  }
  if (check) {
    console.log(`文档索引需要更新：${changedOutputs.map(([relativePath]) => relativePath).join('、')}；未写入文件。`);
    return 1;
  }
  for (const [relativePath, , content] of changedOutputs) await writeAtomic(root, relativePath, content);
  console.log(`已生成文档索引（${index.documents.length} 份）：${changedOutputs.map(([relativePath]) => relativePath).join('、')}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(status => {
    process.exitCode = status;
  }).catch(error => {
    console.error(`文档索引生成失败：${error.message}`);
    process.exitCode = 1;
  });
}

export async function main(args = process.argv.slice(2)) { return args.includes('--check') || args.includes('--help') ? mainUnlocked(args) : withPublishLock(context().root, () => mainUnlocked(args)); }
