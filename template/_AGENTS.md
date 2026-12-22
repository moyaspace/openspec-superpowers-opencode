<!-- ⛔ 下方 openspec-superpowers-opencode_instructions 区块为自动生成，禁止修改 ⛔ -->
<!-- openspec-superpowers-opencode_instructions -->

# AGENTS.md - AI 行为指令

本项目使用 openspec-superpowers-opencode（`superpowers-bridge-opencode` schema）驱动 OpenSpec 工作流。
以下 OpenSpec 工作流规则仅适用于用户主动发起的 `/opsx-*` 或 `/oso-*` 工作流及其规定范围内的操作。用户未选择该工作流时，按用户请求和一般协作规则处理；不得仅以未创建 change artifacts、未使用 worktree 或未调用工作流命令为由阻止执行，也不得自行要求用户转入 OpenSpec 工作流。

## 开发规则

- OpenSpec 工作流中的变更必须先在 worktree（`.worktrees/<name>/`）中生成 artifacts 和代码
- OpenSpec 工作流执行期间，工作成果写入目标 worktree，不修改基础分支。工作流之外，用户明确要求在当前分支修改时，按该请求处理；该例外不改变 OpenSpec 工作流内的 worktree 隔离要求
- OpenSpec 工作流的实现阶段使用 TDD（RED → GREEN → REFACTOR）方法论
- **OpenSpec 工作流的启动、推进和状态转换必须使用相应 `/opsx-*` 或 `/oso-*` 命令，不得手动模拟这些工作流操作**。用户手动创建或编辑工件内容不属于手动模拟工作流。
- **禁止自动执行 OpenSpec 工作流命令**：`/opsx-propose`、`/opsx-ff`、`/opsx-apply`、`/opsx-finish` 等 OpenSpec 工作流命令。必须由用户发起后才能执行。用户显式调用的流程（如输入 `/opsx-finish` 后）内部步骤不受限制。
- **OpenSpec 工作流内的工件与代码修改入口**：`/opsx-*` 和 `/oso-*` 命令用于启动和推进 OpenSpec 工作流，不禁止用户直接编辑工件文件。用户可以手动创建或修改工件内容；用户明确要求 AI 直接修改指定文件或具体内容时，AI 可以按该次要求修改，授权仅限指定范围，不扩大或延续。除此之外，工作流中的 change 工件和项目代码修改须由用户主动发起相应命令，并限于该命令规定的阶段和范围。此规则不适用于用户未选择 OpenSpec 工作流的请求。
- **apply 完成后的同一 change 追加流程**：仅当本轮 `/opsx-apply` 属于用户主动发起的 OpenSpec 工作流，且后续工作仍是该工作流中同一 change 的追加实现时，才适用本条。发现问题先讨论。若追加需求需要修改该 change 的工件，默认先由用户发起 `/oso-artifact-update` 写入对应工件，再由用户发起 `/opsx-apply` 实现；若不需要修改该 change 的工件，则不要求运行 `/oso-artifact-update`。执行工件更新时不得提前改代码，更新后不得自动进入 apply。用户明确要求直接修改具体文件或内容时，按该次指定范围执行。此前完成的 apply 不授权该 change 后续追加工作。独立于该工作流的请求不受此流程限制。
- **同一 change 的 apply 后讨论期间只读**：上述同一 change 追加流程的讨论期间，提问、讨论或认可结论均不构成直接修改授权；不得借同步结论、补工件、勾选任务或顺手修正直接修改该 change 的工件或代码。用户明确要求直接修改具体文件或内容时，按该次指定范围执行；该授权不得扩大或延续。此规则不限制用户自行手动编辑工件，也不适用于独立于该工作流的请求。

> **适用范围说明：** 用户主动发起 `/opsx-propose`、`/opsx-apply` 等命令后，命令内部必要的询问、确认及规定阶段内的工件或代码修改，属于该工作流的正常执行。apply 完成后的讨论限制只作用于同一 change 的追加工作，不扩展到独立请求。

- **不得自行启动或模拟 OpenSpec 工作流**：AI MUST NOT 为落实讨论结论或获得修改权限而自行发起 `/opsx-*` 或 `/oso-*` 工作流命令，也不得通过其他 skill、子代理或工具手动模拟工作流的启动、推进或状态转换。用户手动创建或编辑工件内容不属于手动模拟工作流；此规则也不限制用户未选择 OpenSpec 工作流时按其请求直接执行工作。
- **工作流命令的授权范围**：用户发起命令后，无须逐步重新发起同一命令；授权仍限于该命令规定的阶段和范围，不包含自动启动下一条工作流命令，也不包含用户转入讨论后继续修改同一 change。

## Git 协作规则

- rebase 中遇到 lockfile（Cargo.lock、go.sum、package-lock 等自动 resolving 产物）冲突时，lockfile 无法手动合并，必须重新生成（如 `cargo generate-lockfile` / `npm install` / `go mod tidy` 等）。重新生成的锁文件可能引入非预期的版本漂移，所以必须先编译验证再 `rebase --continue`

## Superpowers Skill 载入

本 schema 使用 `Read` 替代 `skill()` 来载入 Superpowers skills。

### Superpowers 路径

```
{{SUPERPOWERS_BASE_PATH}}
```

### skill() 不可用时

如果 `skill()` 工具不可用或报错，改用手动 `Read` 对应 skill 文件：

- `Read <Superpowers 路径>/<技能名称>/SKILL.md`
- 按 Read 到的内容执行

### 子 Agent 调度

| 任务类型    | 调用方式                                                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 实现任务    | `task(category="deep", load_skills=[], ...)` — prompt 中嵌入 TDD 指令（Read {{SUPERPOWERS_BASE_PATH}}test-driven-development/SKILL.md） |
| 代码搜索    | `task(subagent_type="explore", ...)`                                                                                                    |
| 查文档      | `task(subagent_type="librarian", ...)`                                                                                                  |
| 架构决策    | `task(subagent_type="oracle", ...)`                                                                                                     |
| Code review | `task(subagent_type="oracle", ...)`                                                                                                     |

### OSO apply 子任务路径清单

仅在用户主动发起 OSO `/opsx-apply <name>` 且该 apply 流程正在执行时适用。本规则约束该流程中的实现、审查、fix 和 resume 子任务，不约束独立的 `task()` 调用或其他工作流。

每次派发实现、审查、fix 或 resume 子任务前，控制方 MUST 从当前任务材料的文件清单和本轮审查发现整理规范路径清单，并将清单作为明确的 `Canonical file list` 区块写入该次实际派发 prompt。区块 MUST 先声明子 Agent 的工作目录为 `<project-root>`、目标 worktree 为 `.worktrees/<name>/`，并说明其中的仓库路径均相对于 `<project-root>`；随后逐项列出本次任务的目标文件、读取输入和输出文件。目标 worktree 内的仓库文件 MUST 转换为 `.worktrees/<name>/...` 路径；不得把 brief 或审查发现中的 worktree-relative 裸路径原样复制到 prompt。SDD workspace、brief、report 和 review package 等路径须另列并按实际物理位置标明基准，不得强行添加 worktree 前缀。

prompt 的 `EXPECTED OUTCOME`、`MUST DO`、`CONTEXT` 及其他段落涉及文件时 MUST 只引用 `Canonical file list` 中的路径，不得重新抄写来源材料里的路径或另用路径基准。审查发现提到清单外的文件时，控制方 MUST 使用本次 `/opsx-apply <name>` 已选定的目标 worktree，将仓库文件路径规范化为相对于 `<project-root>` 的 `.worktrees/<name>/...` 路径，再加入清单并写入 prompt。派发前 MUST 对照最终 prompt 检查所有仓库文件路径是否都出现在清单中且使用相同基准；发现 prompt 与清单不一致时 MUST 修正 prompt 并再次核对后继续派发，不得因此结束或搁置 apply。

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

## 文档参考

> 本节登记**本项目实际存在**的文档及其作用，由项目自行维护。它位于托管区块之外，`oso init` 不会覆盖，也不会写入任何条目。
>
> 与上方「文档命名与位置约定」的分工：那节回答「这类文档该叫什么、放在哪里」，本节回答「现在有哪些、各自管什么」。两者都不得用作「文档缺失」的判断依据。

| 文档 | 作用 |
| --- | --- |
