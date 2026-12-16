# AI-Blueprint

[简体中文](README.zh-CN.md) · [Download v1.1.0](https://github.com/DevilsSmile/AI-Blueprint/releases/tag/v1.1.0) · [MIT](LICENSE)

**Give the next AI session a project it can pick up.** AI-Blueprint helps you keep decisions, workflows and verification evidence in files that both people and coding agents can read. It includes a Chinese-language field guide, a workflow map generator and tools for comparing upgrades with local edits.

For example, suppose a contributor changes the rule for approving a proof. Where is that rule recorded? Who gets the proof if review fails? Which checks have actually run? The sample below makes those handoffs visible. A new session can read the same evidence without access to the original chat.

![A fictional weekly publication. Proofreading can return a draft to typesetting, which can produce print and web proofs in parallel.](docs/images/workflow.png)

## Try it offline

**Without installing anything**, download and extract the source archive. Open `ai-manual/index.html` in a browser with its `guide/` directory alongside it. Select **使用示例** for sample requests or **运作流程图** for interactive diagrams. The manual and workflow templates are in Simplified Chinese.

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

Choose **one** [release asset](https://github.com/DevilsSmile/AI-Blueprint/releases/tag/v1.1.0). Both include an offline manual, inspection guides and a SHA-256 manifest.

| Archive | Intended use |
| --- | --- |
| `AI-Blueprint-Common-v1.1.0.zip` | Start with a workflow from any field. |
| `AI-Blueprint-Software-v1.1.0.zip` | Adds software requirements, design, development, review, testing and bug fixes. |

Extract the archive and keep its folder name. Place that folder inside a **test copy** of your project. Read its README and review the proposed changes before adopting anything. For the software package, run the following from the target project root.

```sh
node AI-Blueprint-Software/ai-governance/cli.mjs reception verify
node AI-Blueprint-Software/ai-governance/cli.mjs reception compare --root .
```

These commands verify files and report differences without installing the package. On upgrades, the tool compares the previous baseline, local files and incoming version. Review conflicts and any missing domains before updating. See the [upgrade guide](ai-blueprint/project-upgrade.md).

![The offline manual shows how a transferable package is assembled from shared methods and selected workflows.](docs/images/manual.png)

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

The separate [manual browser suite](tools/blueprint-package/manual.test.mjs) requires `@playwright/test` and Chromium or Chrome. When reporting an issue, include the version, a minimal fictional example, what you expected and what happened. Remove private project data first.

Maintained by [DevilsSmile](https://github.com/DevilsSmile). Code and documentation are available under the [MIT License](LICENSE).
