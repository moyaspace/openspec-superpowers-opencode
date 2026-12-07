# openspec-superpowers-opencode

OpenSpec 项目模板，用于将 Superpowers 方法论桥接到 OpenCode。

## 本质

- **这是一个基础设施/工作流仓库，没有应用代码。** 操作对象是 `openspec/changes/` 中的变更 artifacts（提案、规格、任务）。
- 核心价值：将 Superpowers skills（brainstorming、writing-plans、using-git-worktrees 等）通过 OpenSpec 的 OPSX 命令接入 OpenCode。

## 关键命令

所有操作通过 OpenSpec CLI（v1.3.1）驱动，两条路径等价：

| 操作 | 长命令 | 快捷键 |
|------|--------|--------|
| 创建变更并生成所有 artifacts | `openspec new change <name>` → 逐个生成 | `/opsx-ff <name>` |
| 开始/继续实现 | `openspec instructions apply ...` → 编码 | `/opsx-apply` |
| 验证实现 vs 规格 | `openspec status --json` → 检查清单 | `/opsx-verify` |
| 归档变更 | `openspec list --json` → 确认 → 归档 | `/opsx-archive` |

**核心流程：** `/opsx-ff <name>` → `/opsx-apply` → `/opsx-verify` → `/opsx-archive`

## OpenSpec CLI 速查

```powershell
openspec new change "<name>"          # 创建变更目录
openspec status --change "<name>"     # 查看 artifact 状态
openspec status --change "<name>" --json  # JSON 格式（解析 artifact 依赖）
openspec instructions <artifact-id> --change "<name>"  # 获取 artifact 模板+指令
openspec instructions apply --change "<name>" --json   # 获取上下文文件和任务
openspec list --json                  # 列出所有变更
openspec schema validate <schema>     # 校验 schema
openspec schemas                      # 列出可用 schema
```

## Schema 说明

- `openspec/config.yaml` 当前使用 **`superpowers-bridge-opencode`**（自定义 schema）。
- 回退到内置 schema：改 `config.yaml` 中的 `schema: spec-driven` 即可。
- 切换 schema 不需要删除 schema 目录，改配置即可随时切换。

## Superpowers Skill 载入规则

本 schema 使用自定义 workflow，通过 `Read` 替代 `skill()` 来载入 Superpowers skills。

### Superpowers 路径

Superpowers 通过 `opencode.json` 的 `plugin` 数组或 `npm install -g superpowers@git+https://github.com/obra/superpowers.git` 安装后，skills 目录路径因平台而异：

| 平台 | 路径格式 |
|------|---------|
| Windows | `C:\Users\<用户名>\.cache\opencode\packages\superpowers@git+https_\github.com\obra\superpowers.git\node_modules\superpowers\skills\` |
| Linux | `~/.cache/opencode/packages/superpowers@git+https:/github.com/obra/superpowers.git/node_modules/superpowers/skills/` |

setup 脚本通过 `find ~/.cache/opencode/packages/superpowers@* -type d -path "*/node_modules/superpowers/skills"` 自动检测，无需手动指定。

### skill() 不可用时

如果 `skill()` 工具不可用或报错，改用手动 `Read` 对应 skill 文件：
- `Read <Superpowers 路径>/<技能名称>/SKILL.md`
- 按 Read 到的内容执行

### 子 Agent 调度

本 schema 的 apply 阶段使用 `task()` 调度子 Agent：
- 实现任务 → `task(category="deep", load_skills=["test-driven-development"], ...)`
- 代码搜索 → `task(subagent_type="explore", ...)`
- 查文档 → `task(subagent_type="librarian", ...)`
- 架构决策 → `task(subagent_type="oracle", ...)`
- Code review → `task(subagent_type="oracle", ...)`

## 项目结构

```
openspec/
├── config.yaml          # OpenSpec 配置（schema 选择）
├── schemas/
│   └── superpowers-bridge-opencode/  # 自定义 schema（schema.yaml + templates/）
├── changes/
│   └── archive/         # 已归档变更
└── specs/               # 主规格文件（可空，由变更流程填充）

.opencode/
├── commands/            # OPSX 快捷键定义（/opsx-*）
├── skills/              # OPSX skill 定义（openspec-*-change）
└── package.json         # @opencode-ai/plugin v1.14.48
```

## docs/DEPLOYMENT.md

- **仓库内唯一的完整技术文档**（中文，667 行）。
- 记录了 `superpowers-bridge-opencode` schema 的完整安装/配置/升级流程。
- 涉及将 Superpowers skills（通过 `Read` 替代 `skill()`）适配到 OpenCode。
- Windows 下路径格式：`C:\Users\<username>\.cache\opencode\...`
- 处理任何与 bridge 安装/升级/迁移相关的问题时，先读此文件。

## 注意事项

- **没有应用代码要构建或测试。** 不要运行 `npm install`、`npm test` 等。
- **setup 脚本自动适配平台。** 脚本内写死路径（`setup.ps1` 用 `\`，`setup.sh` 用 `/`），但 Superpowers 路径通过 `find` 自动检测。
- OPSX command 定义在 `.opencode/commands/` 中（用户可触发），OPSX skill 定义在 `.opencode/skills/` 中（可通过 `skill()` 加载）。
- 用户可通过 `.opencode/package.json` 中 `@opencode-ai/plugin` 的版本感知 OPSX 兼容性。

---

<!-- ⛔ 下方 openspec-superpowers-opencode_instructions 区块为自动生成，禁止修改 ⛔ -->
<!-- openspec-superpowers-opencode_instructions -->

# AGENTS.md - AI 行为指令

本项目使用 openspec-superpowers-opencode（`superpowers-bridge-opencode` schema）驱动开发流程，
所有功能变更遵循 artifact 生命周期管理。

## 开发规则

- 变更必须先在 worktree（`.worktrees/<name>/`）中生成 artifacts 和代码
- `基础` 分支仅包含已合并的完成工作，始终保持干净
- 实现阶段使用 TDD（RED → GREEN → REFACTOR）方法论
- **所有 OpenSpec 工作流操作必须使用 `/opsx-*` 系列命令（如 `/opsx-propose`、`/opsx-apply`、`/opsx-ff` 等），不得手动模拟**
- **禁止自动执行 OpenSpec 工作流命令**：`/opsx-propose`、`/opsx-ff`、`/opsx-apply`、`/opsx-finish` 等 OpenSpec 工作流命令。必须由用户发起后才能执行。用户显式调用的流程（如输入 `/opsx-finish` 后）内部步骤不受限制。
- **工件与代码的修改入口**：change 工件和项目代码的新建、修改、删除，MUST 通过用户主动发起的 `/opsx-*` 或 `/oso-*` 相关命令执行。唯一例外是用户明确要求直接修改具体文件或具体内容；例外授权仅限该次指定范围，不得扩大或延续。
- **apply 完成后的问题处理流程**：本轮 `/opsx-apply` 执行完成后，如果发现问题，应先讨论。除上述明确授权例外外，讨论中确认的内容，必须先由用户主动发起 `/oso-artifact-update`，追加到对应 change 工件中；工件更新完成后，再由用户主动发起 `/opsx-apply`，实现追加的内容。执行 `/oso-artifact-update` 时不得提前实施代码改动，更新完成后也不得自动进入 apply。此前已完成的 apply 命令不构成后续修改的持续授权。
- **apply 完成后的问题讨论期间只读**：在上述问题讨论期间，提问、讨论方案、认可结论均不构成文件修改授权。MUST NOT 以同步讨论结论、补充工件、勾选任务、顺手修正等理由直接修改工件或代码。讨论结束后，仍须按上述流程，由用户分别主动发起工件更新和再次实现；明确要求直接修改具体文件或具体内容的例外除外。

> **适用范围说明：** 上述 apply 完成后的问题处理与讨论规则，不改变用户主动发起的 `/opsx-propose`、`/opsx-apply` 等命令在其规定阶段和范围内的正常执行；命令内部必要的询问、确认及规定的工件或代码修改，不属于这里所指的“apply 完成后的问题讨论”。

- **禁止绕过修改入口**：AI MUST NOT 为落实讨论结论或获得修改权限而自行发起上述命令，也不得通过其他 skill、子代理或工具绕过本规则。
- **命令授权的范围**：原文“内部步骤不受限制”仅表示用户发起命令后，无须逐步重新发起该命令；不代表可以超出命令规定的阶段和范围，不代表可以自动启动下一条工作流命令，也不代表可以在用户转入讨论后继续修改文件。

## Git 协作规则

- rebase 中遇到 lockfile（Cargo.lock、go.sum、package-lock 等自动 resolving 产物）冲突时，lockfile 无法手动合并，必须重新生成（如 `cargo generate-lockfile` / `npm install` / `go mod tidy` 等）。重新生成的锁文件可能引入非预期的版本漂移，所以必须先编译验证再 `rebase --continue`

## Superpowers Skill 载入

本 schema 使用 `Read` 替代 `skill()` 来载入 Superpowers skills。

### Superpowers 路径

```
C:\Users\rloessplateau\.cache\opencode\packages\superpowers@git+https_\github.com\obra\superpowers.git\node_modules\superpowers\skills\
```

### skill() 不可用时

如果 `skill()` 工具不可用或报错，改用手动 `Read` 对应 skill 文件：

- `Read <Superpowers 路径>/<技能名称>/SKILL.md`
- 按 Read 到的内容执行

### 子 Agent 调度

| 任务类型    | 调用方式                                                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 实现任务    | `task(category="deep", load_skills=[], ...)` — prompt 中嵌入 TDD 指令（Read C:\Users\rloessplateau\.cache\opencode\packages\superpowers@git+https_\github.com\obra\superpowers.git\node_modules\superpowers\skills\test-driven-development/SKILL.md） |
| 代码搜索    | `task(subagent_type="explore", ...)`                                                                                                    |
| 查文档      | `task(subagent_type="librarian", ...)`                                                                                                  |
| 架构决策    | `task(subagent_type="oracle", ...)`                                                                                                     |
| Code review | `task(subagent_type="oracle", ...)`                                                                                                     |

### ⚠️ 关键限制：`load_skills` 不支持 Superpowers 技能

`task()` 的 `load_skills` 参数**只接受已注册 skill ID**（`skill()` 工具可找到的技能）。
Superpowers 技能（TDD、brainstorming 等）是文件系统上的 `.md` 文件，**不是注册技能**。
传入 `load_skills=["test-driven-development"]` 会**静默忽略**，不报错。

**唯一正确的传递方式**：Read 文件后，内容直接嵌入 `prompt` 字段。见上方"子 Agent 调度"表。

## 文档命名与位置约定

> **本节是命名与位置约定（convention），不是任务清单，也不是缺口清单。**
>
> 下列路径只回答一个问题：「**如果要写这类文档，应该叫什么名字、放在哪里**」。它们**不代表当前存在，也不代表缺失**。
>
> - **MUST NOT** 因为某个路径不存在，就创建对应的目录或文件。
> - **MUST NOT** 把本节当作「项目文档不完整」的证据，据此向用户报告缺口或提议补齐。
> - **MUST NOT** 主动询问用户是否需要创建这些文档。
> - 确需新建文档时，按本节命名与定位；本节未覆盖的类型，**SHOULD** 先问用户。
>
> 标注 `*` 的是多数项目会用到的高价值入口——**存在时**优先阅读。

### 项目概览

- `README.md` — 项目定位、安装、快速开始 *
- `docs/QUICKSTART.md` — 用户快速上手指南
- `docs/features.md` — 功能清单与版本差异说明

### 架构与设计

- `docs/architecture/` — 总体架构（二进制拆分、模块关系、运行时路径）*
- `docs/decisions/` — 决策记录（ADR 架构决策 / DDR 设计决策 / IDR 实现决策）
- `docs/designs/` — 功能设计方案与对比

### 开发与测试

- `docs/development.md` — 开发环境、构建命令、代码风格 *
- `docs/how-it-works.md` — 工作原理（高层面）
- `docs/testing.md` — 测试规范与运行方式 *（命令速查、分层矩阵、「改 X 跑 Y」映射、编写约定；测试问题先查此文档）
- `docs/cli-commands.md` — 命令行参考
- `test-runs/` — 本地测试运行记录（不纳入主仓库 Git 跟踪）

### 需求与实施

- `docs/requirements.md` — 产品需求与版本路线 *
- `docs/tasks.md` — 实施任务列表及当前进度 *

### 经验积累

- `docs/learnings/` — 踩坑记录、需要重复执行的应对方式
- `docs/known-issues.md` — 已知问题与根因

### 工作草稿

- `local/` — 私有设计与实施资料（被主仓库 `.gitignore` 排除；如需版本历史，由该目录内的独立私有 Git 仓库跟踪）
  - `inbox/` — 待分析的原始材料、未分类草稿
  - `notes/` — 个人笔记、非正式记录

<!-- openspec-superpowers-opencode_instructions -->
<!-- ⛔ 上方 openspec-superpowers-opencode_instructions 区块为自动生成，禁止修改 ⛔ -->
