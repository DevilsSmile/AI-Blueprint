# AI-Blueprint

[简体中文](README.zh-CN.md) · [Published releases](https://github.com/DevilsSmile/AI-Blueprint/releases) · [MIT](LICENSE)

**Give the next AI session a project it can pick up.** AI-Blueprint helps you keep decisions, workflows and verification evidence in files that both people and coding agents can read. It includes Chinese-language workflow diagrams, a workflow map generator and tools for comparing upgrades with local edits.

**v1.2 source preview.** Ask your agent to read the [Mermaid decision diagram](ai-blueprint/adoption-check.mmd) and explain when missing evidence calls for further investigation and when a workflow needs a change. The agent can follow the `unknown` and `missing` connections without a viewer.

For example, suppose a contributor changes the rule for approving a proof. Where is that rule recorded? Who gets the proof if review fails? Which checks have actually run? The sample below makes those handoffs visible. A new session can read the same evidence without access to the original chat.

![A fictional weekly publication. Proofreading can return a draft to typesetting, which can produce print and web proofs in parallel.](docs/images/workflow.png)

## Try it offline

Browse the [task index](ai-blueprint/README.md#按任务读源图) to find each workflow and its supporting text. For help, give your agent a concrete goal and ask what you can do with the available materials. Ask for an explanation only if you want to keep files unchanged.

**With Node.js** (tested on 24), run these commands from the source checkout. No package installation or API key is needed.

```sh
node examples/weekly-map.mjs
node tools/blueprint-package/cli.mjs list
```

Open the printed HTML path. Click **后台排版** to inspect typesetting, then **样稿齐全** to see when proofreading can start. The [fictional input](tools/workflow-map/templates/example.json) describes two possible outputs. If both are requested, both must be ready. The demo writes one HTML file in a fresh temporary directory and performs no publishing actions.

## Try a handoff with Codex

Open this checkout in a coding agent that can read local files. Start with a read-only request.

> Read tools/workflow-map/templates/example.json. Trace a submission that needs both a print and a web proof. If only the print proof exists, can proofreading begin? Cite the relevant source and handoff IDs. Do not edit files.

A useful answer identifies the missing web proof and cites the rule behind the decision. In a fresh session, try a different question.

> Using the same file at tools/workflow-map/templates/example.json, show where a rejected proof goes. Separate what the example specifies from what has actually run.

The example describes a return to typesetting. The diagram only visualizes that rule. An agent needs access to the project files in each session.

## Bring it to a project

Choose **one** package from [published releases](https://github.com/DevilsSmile/AI-Blueprint/releases). The planned v1.2 archives below include inspection guides, Mermaid workflows, guidance for answering usage questions and a SHA-256 manifest.

| Archive | Intended use |
| --- | --- |
| `AI-Blueprint-Common-v1.2.zip` | Start with a workflow from any field. |
| `AI-Blueprint-Software-v1.2.zip` | Adds software requirements, design, development, review, testing and bug fixes. |

Extract the archive. Find the folder containing `README.md`, `manifest.md` and `ai-governance/` together. Copy only that folder, under its original name, to the root of a **test copy** of your project.

- **Standalone package.** The commands below use the software edition. For the common edition, substitute `AI-Blueprint-Common-v1.2`.
- **AI-Works release.** Check the outer `README.md` and `release.json` first. If the release includes a blueprint, substitute `AI-Blueprint-Package`. Leave the outer folder, reference recipes and other tools in place. Skip reception if there is no blueprint package.

After confirming that you trust the source, run these read-only checks from the test project root.

```sh
node AI-Blueprint-Software-v1.2/ai-governance/cli.mjs reception verify
node AI-Blueprint-Software-v1.2/ai-governance/cli.mjs reception compare --root .
```

These commands verify files and report differences without installing the package. On upgrades, the tool compares the previous baseline, local files and incoming version. Review conflicts and any missing domains before updating. See the [upgrade guide](ai-blueprint/project-upgrade.md).

## Explore the source

| Start here | What you can inspect |
| --- | --- |
| [Blueprint](ai-blueprint/README.md) | How to record decisions, define responsibilities and resume work |
| [Software workflows](ai-cookbook/software-engineering/README.md) | Adaptable workflows from requirements to fixes |
| [Document checks](ai-governance/README.md) | References, inspection tasks and optional usage tracking. Project-specific checks require local configuration. |
| [Workflow maps](tools/workflow-map/README.md) | JSON schema, validation and offline rendering |
| [Package builder](tools/blueprint-package/README.md) | Preview, build and verify a delivery from source |

The project grew out of work in a larger repository. Its early commits preserve the development timeline before the standalone release. Some commit descriptions refer to broader changes. Only the framework files were extracted.

## Verify and contribute

Run the core tests with Node.js 24 from the source root.

```sh
node --test --test-isolation=none tools/blueprint-package/package.test.mjs tools/blueprint-package/reception.test.mjs tools/workflow-map/generate.test.mjs ai-governance/tests/document-usage.test.mjs ai-governance/tests/engines.test.mjs ai-governance/tests/framework.test.mjs
```

When reporting an issue, include the version, a minimal fictional example, what you expected and what happened. Remove private project data first.

Maintained by [DevilsSmile](https://github.com/DevilsSmile). Code and documentation are available under the [MIT License](LICENSE).
