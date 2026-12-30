---
description: Implement tasks from an OpenSpec change in existing worktree (Experimental)
---

按照 schema 定义的 apply 阶段流程，在已存在的 worktree 中实现变更。

**Input**: 可选指定变更名称（如 `/opsx-apply add-auth`）。省略时从上下文推断，如果模糊则用 **question** 工具让用户选择。

**Apply 只负责实现**——worktree 由 `/opsx-ff` / `/opsx-new` 提前创建。

```
1. 选择变更 → 检测 worktree → 进入
2. Pre-flight → 检查 skill 文件、工具链
3. 逐任务实现 → task() 派 Agent + 审查
4. Verification → openspec status
5. 提交 → 在 worktree 中提交
```

合并、清理、retrospective、archive、PR 由 `/opsx-finish` 处理。

## 不阻断原则（MUST，优先于本命令其余步骤）

执行中的 change 不等待人工确认。遇到冲突、歧义、计划缺陷、或原本想请示的上限：**裁决、记录、继续**。规格是约束、计划是它的论证，两者都没回答的，由你的判断定。

- 每条裁决 MUST 按 `Ruling: <决定了什么> — <为什么> — <判断错误时的代价>` 记入 ledger，并在 Step 8 抄进 `tasks.md` 的 `## Decisions`。
- 判断错误只产生**人看得见、撤得掉**的返工；停在一个问题上等人，代价是整段时间。
- 「要不要继续」「阶段小结」这类请示 MUST NOT 发。

**只有以下情形 MUST 停下，且 MUST 在汇报里点名是哪一条：**

1. SKILL.md 枚举的停止条件 —— 以你实际读到的版本为准（6.0–6.1 顶部 `Continuous execution` 为 3 条、7.x 为 4 条），MUST NOT 写死条数或内容
   - 「plan 坏了」这类条件 MUST 按上游的精度理解：只有**每条前进路径都只能靠猜**才算停止条件；plan 有具体缺陷但能裁决的，裁决 + 记录 + 继续。6.x 把「plan 本身错了」写在 `BLOCKED` 的处置里（escalate）—— 那是对 `BLOCKED` 状态的处置，不等于「凡 plan 有缺陷就停下」
2. 本命令自身定义的 STOP：所需脚本缺失、需要修改 `openspec/schemas/` 或 `openspec/config.yaml`、`tests 0` 且退出码 0（假 RED）；
3. 用户明确要求停下或改变方向。

除以上三类，停下一律视为本阶段未完成。

---

### Step 1: 选择变更

如果提供了名称则直接用，否则：
- 从上下文推断
- 如果只有一个活跃变更则自动选中
- 如果模糊则运行：

  ```bash
  openspec-superpowers-opencode verify
  ```

  - **成功（exit 0）** → 执行 `openspec list --json` → 获取活动 changes → 使用 **question** 工具让用户选择
  - **失败（exit 1）** →
    - 向用户展示 verify 的输出结果（诊断报告和修复建议）
    - 用 `question` 工具询问用户：**修复** 或者 **停止**
    - 用户选择**修复**，根据 verify 输出的修复命令执行修复 → 修复成功后重新执行本步骤
    - 用户选择**停止**，中断流程

宣布：`"Using change: <name>"`

### Step 2: 确保 worktree 存在并进入

从 `<project-root>` 执行初始发现：

```bash
git worktree list
```

- **输出含 `.worktrees/<name>`** → 跳过创建
- **输出不含** → 从**项目根**执行 `openspec-superpowers-opencode ensure-worktree <name>`

**MUST NOT** 在 `git worktree list` 已列出目标时再调用 `ensure-worktree`。

确认目标 worktree 属于当前项目，且分支为 `feature/<name>`。AI Agent 的工作目录始终是 `<project-root>`，不会因进入 worktree 而改变；`cd` 仅用于让执行它的 shell 在该 worktree 中运行后续命令：

```bash
cd .worktrees/<name> || { echo "STOP: cd 失败"; exit 1; }
git rev-parse --show-toplevel
git branch --show-current
```

该 `cd` 只改变执行它的 shell 的工作目录；AI Agent 的工作目录仍固定为 `<project-root>`。传给子 Agent 的仓库文件路径 MUST 相对于 `<project-root>`，并带 `.worktrees/<name>/`，例如 `.worktrees/<name>/src/...`；不得写成 `src/...`。实际调用写入工具时按工具参数格式传路径：`apply_patch` 的每个 patch header 使用 `.worktrees/<name>/...`；`edit` 和 `write` 的 `filePath` 使用目标 worktree 内的绝对路径，该路径必须由已验证的 worktree 根目录与 worktree 内相对路径组成。不得用项目根目录、进程 cwd 或未验证的路径构造写入目标。后续独立 shell invocation 的 worktree 定位和 Git 调用遵守下方「Worktree 路径通用规则」。

### Worktree 路径通用规则（MUST，控制方、实现者、审查者及 v5 / v6+ 均适用）

- AI Agent 的工作目录固定为 `<project-root>`。传给子 Agent 的仓库文件目标、输入和输出路径（包括源码、测试、项目配置、change artifacts、brief、report、review package、`.gitignore` 与 Schema）MUST 相对于 `<project-root>` 并带 `.worktrees/<name>/`。plan 明确为 `.worktrees/<name>/openspec/changes/<name>/plan.md`，Schema 明确为 `.worktrees/<name>/openspec/schemas/superpowers-bridge-opencode/schema.yaml`；项目根 `.gitignore` 为 `.worktrees/<name>/.gitignore`，plan 若指向子目录 `.gitignore`，也必须在原 worktree 相对路径前加 `.worktrees/<name>/`。实际写入调用按工具参数格式构造：`apply_patch` 的所有 Add File、Update File、Delete File 与 Move to 路径均使用 `.worktrees/<name>/...`；`edit` 和 `write` 的 `filePath` 均使用由已验证 worktree 根目录构造的绝对路径。不得把 prompt 中的相对路径原样复制给要求绝对路径的工具，也不得把 `cd` 后的 shell-local 路径当作文件工具路径。Superpowers 安装资源仍使用 `{{SUPERPOWERS_BASE_PATH}}...` 的真实安装路径。
- 所有创建、编辑、删除、移动都 MUST 遵守已授权范围；涉及多个文件时逐一核对目标路径，移动操作同时核对源路径与目标路径。
- `cd .worktrees/<name>` 只改变执行它的 shell 的目录，不改变 AI Agent 的 `<project-root>` 工作目录，而且只在该次 shell invocation 内有效。每个后续独立 shell invocation 如需 worktree context，MUST 在同一次 invocation 中先执行 `cd .worktrees/<name> || { echo "STOP: cd 失败"; exit 1; }` 再执行命令；Git 调用也可从 `<project-root>` 使用 `git -C .worktrees/<name> ...`。此要求适用于 `openspec instructions apply`、`openspec status`、每一次 `git status` / `git diff` / `git add` / `git commit`、plan 中的测试命令、SDD 脚本，以及任何 shell 读取仓库文件的命令。不得假设前一次 shell 的 `cd` 会延续到下一次调用。shell-local 路径可写 `openspec/...`，但 MUST NOT 复制到子 Agent prompt。OpenCode permission policy 决定允许访问的路径；不得因此再次询问用户权限。
- 外部 Superpowers skills 与 SDD scripts 位于项目根目录之外，保留 `{{SUPERPOWERS_BASE_PATH}}...` 等现有安装路径；调用脚本时按现有要求用双引号包住安装路径。它们不是仓库文件路径，不得改写为 `.worktrees/<name>/...`。
- SDD 调用必须以运行时实际安装内容为准：先 Read `{{SUPERPOWERS_BASE_PATH}}../package.json` 的实际版本，再 Read 对应安装版本的 `subagent-driven-development/SKILL.md`、该 Skill 引用的脚本及每个脚本自己的 `Usage:`。临时缓存副本只能用于版本对照，MUST NOT 当作运行时安装。只调用已安装 Skill 实际引用且存在的脚本，只使用该脚本 Usage 实际支持的参数；不得调用不存在的脚本或 flag。

  每一次 SDD script invocation 都必须独立选中目标 worktree。若该已安装脚本的 Usage 支持 `-C DIR`，从 `<project-root>` 启动时可传 `-C .worktrees/<name>`，其中 DIR 相对于该 invocation 的 shell cwd；只有 Usage 明确支持的脚本才可传 `-C`。若该脚本不支持 `-C`，则必须在同一次 invocation 中先 `cd .worktrees/<name> || { echo "STOP: cd 失败"; exit 1; }`，再调用安装路径中的脚本。传给脚本的 plan 参数必须是目标 cwd 下的 `openspec/changes/<name>/plan.md`。v6.0.0 等没有 `sdd-workspace` 的版本按实际 Skill 流程执行，不得调用不存在的脚本。

  SDD 输出交接必须基于脚本的实际输出路径，MUST NOT 假设所有输出都在 `.superpowers/sdd`。若实际输出物理上位于目标 worktree，传给子 Agent 时写成 `.worktrees/<name>/` 加该输出相对于目标 worktree 的实际后缀。若 v6.0.0 等版本实际输出位于 Git dir，则从脚本返回的真实路径计算出相对于 `<project-root>` 的 Git-dir 路径，例如 `.git/worktrees/<actual-id>/sdd/...`；必须使用真实 worktree id，MUST NOT 猜测 id，也不得伪装成 `.worktrees/<name>/...`。OpenCode 对该 Git-dir 路径的读写权限是实施计划 Task 4 的独立运行时验证项。若实际输出位于 `<project-root>` 之外，保留其已授权的真实路径，不得发明 worktree-relative 假路径。不得移动或重建 SDD 输出，不得额外创建仅用于路径传递的文件，并保留已安装 Skill 要求的 report / brief / review package 流程。
- Skill 与外部输入保留各自真实路径。内联 prompt 与返回结果沿用现有 SDD / OmO 输入输出流程。上述规则不依赖具体工具；不得假设一次调用的路径或工作目录会自动应用于其他工具。

本命令后文的 `plan.md`、`tasks.md`、`design.md`、`specs/**` 都指当前 change：文件工具必须读取 `.worktrees/<name>/openspec/changes/<name>/` 下的对应文件；主规格读取 `.worktrees/<name>/openspec/specs/...`。后文省略 cwd 的 Git / shell 语法片段同样受逐 invocation 规则约束。脚本 Usage 支持 `-C` 且该次 shell 已进入目标 worktree 时，DIR 使用 `.`，不得再次传 `.worktrees/<name>`；不传 `-C` 时也必须在同次调用先进入 worktree。脚本内部需要的绝对 workspace 路径保持原值，只有交给文件工具或 child 的路径才按实际输出位置换算。

### Step 3: 读取 schema apply 指令

```bash
cd .worktrees/<name> || { echo "STOP: cd 失败"; exit 1; }
openspec instructions apply --change "<name>" --json
```

同时用文件工具读取 `.worktrees/<name>/openspec/schemas/superpowers-bridge-opencode/schema.yaml` 中的 `apply:` 阶段指令了解完整流程。

### Step 4: Pre-flight

**4a. 检测 Superpowers 版本，确认对应 skill 能力可 Read / 可访问：**

先读取运行时实际安装位置 `{{SUPERPOWERS_BASE_PATH}}../package.json` 的 `version` 字段，
取主版本号（如 `5`、`6`、`7`）：`5` 走 v5 分支，`6` 及以上（v6+，含 v7）走 v6+ 分支，
然后按版本检查对应文件。

**Superpowers v5：**
Read：
  {{SUPERPOWERS_BASE_PATH}}subagent-driven-development/implementer-prompt.md
  {{SUPERPOWERS_BASE_PATH}}subagent-driven-development/spec-reviewer-prompt.md
  {{SUPERPOWERS_BASE_PATH}}subagent-driven-development/code-quality-reviewer-prompt.md
  {{SUPERPOWERS_BASE_PATH}}test-driven-development/SKILL.md

**Superpowers v6+：**
Read：
  {{SUPERPOWERS_BASE_PATH}}subagent-driven-development/SKILL.md

并 Read SKILL.md 引用的实际安装脚本，读取其 `Usage:` 并确认可访问（此处不运行）。MUST NOT 写死脚本名单——不同版本的脚本集合不同（6.0.x 无 `sdd-workspace`），一律以 SKILL.md 实际引用为准。

SKILL.md 只列**对外入口**；入口脚本可能调用同目录下的内部脚本，后者不会出现在 SKILL.md 里（例：7.0.2 的 `sdd-workspace` 依赖同目录的 `sdd-repo`，而 SKILL.md 中 `sdd-repo` 零引用）。因此检查范围取「SKILL.md 引用的入口脚本 + 这些脚本内 `$here/` 形式的同目录引用」：MUST NOT 因某个脚本未被 SKILL.md 提到就认定它不该存在，也 MUST NOT 因 SKILL.md 没提它就跳过存在性检查。

如果有任一 Read 失败、或有脚本缺失，STOP 并明确输出：缺哪个脚本、当前 Superpowers 主版本号、
以及「请升级 Superpowers 或改用 v5 分支」；不要静默降级。

**4b. 用文件工具读取 `.worktrees/<name>/openspec/changes/<name>/plan.md`，确认其中提到的工具链（mvn、docker、node 等）可用。**

**4c. 确认 .gitignore 已就绪：**

读取 `.worktrees/<name>/openspec/changes/<name>/plan.md`，如果计划中包含 `npm install` / `cargo build` / `pip install` 等
会产生构建产物的命令，则在执行前确认对应子目录已有 .gitignore 排除产物：

文件工具目标按 plan 指定的位置解析为 `.worktrees/<name>/.gitignore` 或 `.worktrees/<name>/<plan 指定的子目录>/.gitignore`；不得读取 `<project-root>` 基础工作区的同名文件。

| 项目类型 | 需排除的产物 |
|---------|-------------|
| Node/TypeScript | `node_modules/`, `dist/`, `*.tsbuildinfo` |
| Rust | `target/` |
| Python | `__pycache__/`, `*.pyc`, `.venv/`, `dist/` |
| Go | 二进制产物 |

**原则：先写 .gitignore，再跑 install/build。避免产物被误提交。**

### Step 4.5: v6+ 委托契约（四节，MUST / MUST NOT）

下面四节只对 **v6+ 分支**生效，是硬约束，不是参考资料。SKILL.md 里的命令与派发语法都按 **Claude Code（下称 CC）** 侧写，落到 **oh-my-openagent（下称 OmO）** 必须按本节改写；v5 分支不受本节影响。

**① bash 调用写法（MUST）**

SDD 的 `scripts/` 下脚本虽然有 `#!/usr/bin/env bash`，但安装到本机后不保证有可执行位（Windows 侧尤其没有），且 Windows 上直接执行脚本会失败（会话 shell 未必是 bash）；加上占位符替换后的绝对路径可能含空格，因此：

- MUST 一律写成 `bash <脚本路径> [参数...]`，不得直接执行脚本路径。
- 脚本路径 MUST 用双引号包裹。
- Windows（Git Bash / MSYS）同样 MUST 带 `bash ` 前缀；MUST NOT 省略前缀，MUST NOT 用 `sh` 或 `./` 替代。
- `scripts/...` 是相对 SDD 技能目录的路径，MUST NOT 当作仓库相对路径。

下表仅为已安装 Skill 实际引用相应脚本时的调用语法示例，不要求调用当前版本不存在或未被其 Skill 引用的脚本：

参数个数与顺序 MUST 以运行时实际安装脚本自身的 Usage 为准，不由本命令规定——不同 Superpowers 版本不同
（6.1.x 的 `sdd-workspace` 无参数，6.2.0 起必须 1 个 `PLAN_FILE`）。
必须先 Read 实际安装的脚本 Usage；MUST NOT 凭记忆猜测参数，也不得为了探测 Usage 而从错误 cwd 运行脚本。脚本实际执行时，每个 invocation 都按「Worktree 路径通用规则」在同一次 shell 中选中目标 worktree。

| 脚本 | 已安装 Skill 实际引用该脚本时的调用写法 |
|---|---|
| `sdd-workspace` | `bash "{{SUPERPOWERS_BASE_PATH}}subagent-driven-development/scripts/sdd-workspace"`；仅当实际 Skill 引用且脚本存在时调用；按实际 Usage 传参。Usage 支持 `-C` 时可从 `<project-root>` 传 `-C .worktrees/<name>`；否则同次 shell 先进入目标 worktree |
| `task-brief` | `bash "{{SUPERPOWERS_BASE_PATH}}subagent-driven-development/scripts/task-brief"`；仅当实际 Skill 引用且脚本存在时调用；按实际 Usage 传参；plan 参数传目标 cwd 下的 `openspec/changes/<name>/plan.md`。Usage 支持 `-C` 时可从 `<project-root>` 传 `-C .worktrees/<name>`；否则同次 shell 先进入目标 worktree |
| `review-package` | `bash "{{SUPERPOWERS_BASE_PATH}}subagent-driven-development/scripts/review-package"`；仅当实际 Skill 引用且脚本存在时调用；按实际 Usage 传参；plan 参数如 Usage 要求，使用目标 cwd 下的 `openspec/changes/<name>/plan.md`。Usage 支持 `-C` 时可从 `<project-root>` 传 `-C .worktrees/<name>`；否则同次 shell 先进入目标 worktree |

`bash --version` 失败 → STOP 并告知用户安装 Git for Windows（或等价 bash）后重试；MUST NOT 静默降级成手工拼 prompt。

**② SDD → OmO 语法映射（MUST）**

SKILL.md 用 **Claude Code（CC）** 的 Subagent 语义描述派发。在 **oh-my-openagent（OmO）** 中 MUST 按下表改写，MUST NOT 照抄 `Subagent (general-purpose)` 一类语法：

| SDD 写法 | OmO MUST 写法 | 说明 |
|---|---|---|
| `Subagent (general-purpose)` | 实现者：`task(category=<按下表选>, load_skills=[], description="<任务名>", prompt="<prompt>")` | `description` 必填；`category` MUST 显式指定，不得省略（省略会继承会话默认模型）；只用于**实现者** |
| Subagent 承担审查角色（task reviewer） | 审查者：`task(subagent_type="oracle", description="<审查名>", prompt="<prompt>")` | 与本仓库既有约定一致（v5 分支同样用 `oracle`）；MUST NOT 用 `category` 派审查者 |
| 按任务复杂度选 `model`（SKILL.md 的 Model Selection） | **不写** `model` 参数 | 档位由下方「实现者档位」表决定；MUST NOT 写 `model` 参数 |
| 异步派发（一律） | `run_in_background=true` | 结果用 `background_output(task_id="bg_...")` 收取，不要短超时轮询。不要为了少一步往返改成同步：同步会阻塞主会话，用户在等待期间无法插话 |
| 续跑同一个子 Agent（fix loop 前 3 轮、补充上下文） | `task(..., task_id="ses_...")` | 首次派发返回的 `ses_...` 会话 ID 要记下；续跑 MUST 带上它，不得另起新 Agent 重来 |
| `load_skills=["test-driven-development"]` 之类 | **MUST NOT 依赖**，一律 `load_skills=[]` | `load_skills` 只接受已注册的 skill ID；Superpowers 的 skill 是文件系统上的 `.md`，不是注册技能，传进去会被**静默忽略**（不报错、不生效） |

**实现者档位（MUST，只按 plan 里读得到的客观信号，不估计时长）**

| plan 的形态 | category |
|---|---|
| 计划里已含完整代码，实现等于照着抄 + 跑测试；或只碰 1–2 个文件且规格完整 | `quick` |
| 要改多个文件，且它们彼此牵连（改签名、加字段、接新模块），但做法计划里已写明 | `deep-low` |
| 计划没定方案，实现者必须自行决定方案、模块边界或数据结构；或实现者必须先理解大片代码库才能动手 | `ultrabrain` |

> 判据出自 Superpowers `subagent-driven-development/SKILL.md` 的 Model Selection：
> `Touches 1-2 files with a complete spec` / `Touches multiple files with integration concerns` /
> `Requires design judgment or broad codebase understanding`。
> 上游按模型能力分三档，本桥接按 OmO 的 category 映射，语义一一对应。

**派发后取结果（MUST）**：派发时 MUST 记下 `task()` 返回的 `bg_...` 任务 ID 与 `ses_...` 会话 ID。完成后 MUST 主动调用 `background_output(task_id="bg_...")` 取结果。

本桥接已知问题：子任务完成时虽会唤醒控制方回合，但**唤醒信号不含任务 ID 与结果正文**（只剩一行内部标记）。因此 MUST NOT 假设结果会自动送达，也 MUST NOT 依赖唤醒信号判断哪个任务完成——用自己记下的 `bg_...` 去取。

这条与插件版本无关：即使某些版本的唤醒信号带正文、或只在全部任务完成时汇总通知，按「自己记 ID、主动取」执行都能成立，因此 MUST NOT 因通知变好而改回被动等待。

等待期间若有本地工作（更新 ledger、打包下一个审查）就继续做，然后回来取结果；不要用短超时反复轮询，也不要无声地无限等。MUST NOT 并行派发多个实现者（会冲突）。

若有多个已派发且尚未取结果的任务，MUST 逐个取完，不能只取一个就继续。

> 「不要短超时轮询、不要无声无限等、不得并行派发多个实现者」出自 Superpowers `subagent-driven-development/SKILL.md` §Waiting on dispatched subagents：
> `never poll a wait interface with short timeouts, and never sit in one silent, open-ended wait either`
> `Never dispatch multiple implementation subagents in parallel (conflicts).`
> 该节另有「child results arrive on their own」一句，在 OmO 当前环境**不成立**（唤醒信号无正文），故不采纳。

Superpowers skill 的唯一正确传递方式：`Read` 该 `.md` 文件，把内容（或其要求）直接嵌进 `prompt`，或让子 Agent 自己去 `Read` 指定路径。

**③ tasks.md 勾选契约（MUST）**

**勾选依据是实际执行证据，不是 plan 的声明。**

- 实现者 report 中 `status = DONE` 的任务，控制方 MUST 用文件工具在 `.worktrees/<name>/openspec/changes/<name>/tasks.md` 勾选对应 checkbox（`- [ ]` → `- [x]`）。SDD 只维护自己的 ledger 与 todo，不会写 OpenSpec 的 tasks.md，这一条只能由本命令补上。
- plan task 与 checkbox **不是 1:1**：task 是派发与审查单位，checkbox 是验收点，数量与顺序都不保证对应。用 task 的 `**Covers:**` 声明快速定位；声明与实际不符时 MUST 以实际执行证据为准，并如实记录偏离，不得因声明对不上而中断流程。
- **纯验证项**（`openspec validate`、工作区干净、全量测试）不由任何 plan task 代勾；由本命令在实际执行到该验证时勾选（如 Step 7 / Step 8）。未执行不得勾选。
- 无法确定某 checkbox 是否已完成时 MUST NOT 勾选，并在本文件末尾写明原因 —— 宁可少勾（可见），不可错勾（不可见）；MUST NOT 留无声的空框（归档后无人能分辨那是「没做」还是「做了但按规则不勾」）。
- 非 `DONE` 状态的处置 MUST 与上游 `Handling Implementer Status` 对齐，MUST NOT 一刀切：
  - `DONE_WITH_CONCERNS`：先分类，MUST NOT 一刀切 ——
    - **正确性 / 范围**（会让 review 的结论或审查对象变化）→ 先处理（fix loop），MUST NOT 勾
    - **`observations`（记录性备注）** → 先记入 `## Decisions`，再按该 task 的审查是否 clean 决定：clean 则**可勾**（上游的完成判据是「review clean → ledger 记 complete」，状态字面不是判据），不 clean 则走 fix loop、不勾。判据：与本次交付的正确性、边界都无关，**不能用「需要改」来描述，只是「值得知道」**（上游举例是「这个文件在变大」——那只是举例，不代表要监控文件大小之类的指标）
  - `NEEDS_CONTEXT` / `BLOCKED`：补齐上下文或降级拆分后重新派发，MUST NOT 勾。
- MUST 逐条勾选，不得批量把所有 checkbox 一次勾完；审查回退的任务 MUST 改回未勾选。
- **勾选后 MUST 立即提交（MUST）**：勾完该 task 的 checkbox 后立刻提交，MUST NOT 攒到 Step 8：

  从 `<project-root>` 执行，每条 Git 命令均自行指定目标 worktree：

  ```bash
  git -C .worktrees/<name> add openspec/changes/<name>/tasks.md
  git -C .worktrees/<name> commit -m "tasks: mark <name> <ids> complete"
  ```

  MUST 用**路径式** `git add`，MUST NOT 用 `git add -A` —— 后者会把实现者未提交的残留一起卷进来，等于替它提交、跳过该 task 的审查。

  理由：git 历史是唯一能证明「哪条何时验过」的持久记录。攒到收尾一次性落盘，「逐条勾选」这条义务在 artifact 上不再可证；而提交之后的树是干净的，下一次派发与审查才有可判定的起点。
- 未真正执行的验收项（测试、构建、手工验证）MUST 记为「未验」，MUST NOT 写成通过。
- 只有当**凭现有信息无法判断**某个 checkbox 的完成状态时才询问用户；有事实依据的分歧 MUST 自行按证据处理，不把判断推回给用户。

**④ 冲突与缺口的裁决（MUST）**

pre-flight 扫描发现的冲突或缺口，若某条 MUST 可测、且补测试的成本低（不新增依赖、改动不超一个测试文件），MUST 本轮当场补掉，不得以「交给后续审查」结案。只有成本高或无法自动验证时，才留给最终审查分诊。

约束含「第一个 / 优先级 / 顺序」这类语义时，MUST 补一个能让优先级真正起作用的用例：让多个候选同时满足触发条件，验证选中的是被声明为优先的那个。候选数量由签名决定，不写死。

每条裁决 MUST 写明：决定、理由、判断错误时的代价。

> 裁决机制见本命令开头的「不阻断原则」。格式 `Ruling: <what you decided> — <why> — <what it costs if wrong>` 出自 Superpowers **7.x** 的 `subagent-driven-development/SKILL.md` §`Rulings, not stalls`；6.0–6.1 **无此节**（其 SKILL.md 顶部只有 `Continuous execution`：不打断 + 3 条停止条件），因此裁决与记录义务由本命令提供，MUST NOT 依赖该章节名存在。「可测 MUST 当场补」与「优先级语义补多候选用例」两条为本桥接补充，上游无对应原文。

### Step 5: 逐任务实现

先检测 Superpowers 版本，然后按对应版本流程执行。

**派发路径要求（MUST）**：初次派发、同一会话的修复续跑和中断后恢复，都 MUST 明确 AI Agent 工作目录固定为 `<project-root>`。给子 Agent 的仓库目标、输入和输出路径（如适用）均使用相对于 `<project-root>` 的 `.worktrees/<name>/...`；实际位于目标 worktree 内的 SDD workspace、brief、report 和 review package 文件交接时，使用 `.worktrees/<name>/` 加上其原本相对于目标 worktree 的后缀，不得强制 `.superpowers/sdd/` 或其他目录布局。子 prompt 不得使用 `src/...`、`openspec/...` 等 worktree 内部相对路径；文件工具参数不沿用 prompt 路径格式，按 Step 2「Worktree 路径通用规则」构造（`apply_patch` header 用 `.worktrees/<name>/...`，`edit` / `write` 用由已验证 worktree 根目录构造的绝对路径）。每个实现者、审查者及 fix/resume prompt 都 MUST 明确相关目标、输入、输出和路径基准。Shell 在 `cd` 进入 worktree 后可使用 `openspec/...` 等相对路径，但 MUST NOT 把这些 shell-local 路径复制到子 Agent prompt。SDD-required brief、report、review package 按已安装版本实际创建/返回流程处理；版本没有相应 workspace、ledger 脚本或文件交接机制时，遵循其实际 Skill 流程，不调用不存在的脚本、不假定不存在的文件或目录，也不得移动或重建输出。读取、搜索、写入范围遵守 OpenCode permission policy，不得因此再次询问用户权限。

每次首次实现、审查、fix 或 resume 派发前，控制方 MUST 在 prompt 中明确 `<project-root>`、目标 worktree、任务文件范围以及 SDD 输出的实际位置。prompt 中的仓库文件路径使用 `.worktrees/<name>/...`；SDD 输出按 Step 2 的实际位置交接：worktree 内输出使用 `.worktrees/<name>/` 加其 worktree 内相对路径，Git-dir 输出使用从真实返回路径推导的 `<project-root>` 相对路径，项目根外输出保留授权的实际路径。实际文件工具调用再按工具参数格式构造目标，MUST NOT 将 prompt 路径直接复制到参数格式不同的写入工具。每个 child prompt 同时传入逐 invocation 定位 worktree 的 shell 规则。

**派发门禁（MUST）**：每次 `task()` 派发（实现者与审查者都算）之前，从 `<project-root>` 执行 `git -C .worktrees/<name> status --porcelain`，输出 MUST 为空；后续每个独立 Git invocation 同样使用 `git -C .worktrees/<name>` 或在同次 shell 中先进入目标 worktree。

- **空** → 派发。
- **非空** → 先从 `<project-root>` 执行 `git -C .worktrees/<name> diff --stat` 判断归属，再处置：
  - 控制方 artifact（`tasks.md` 的勾选与四节、`plan.md` / `specs/**` / `design.md` 的事实修正）→ 提交后再派；
  - 实现者残留（它漏提交的代码）→ MUST NOT 替它提交，用同一 `task_id` 续跑让它补提交（替它提交等于跳过该 task 的审查）。
- 处置完再核一次，空才派。

理由：子 Agent 的第一步几乎总是 `git status`。看到不属于自己范围的改动时，它必须自行判断「这是谁的 / 我能不能碰 / 要不要在报告里提」—— 这三问都不该存在。脏树还会让审查者的 diff（`TASK_BASE_COMMIT..HEAD`）与现场（working tree）互相矛盾，产生由控制方自己制造的假 finding。

**派发前分诊（MUST）**：逐个检查 plan task 的 `**Covers:**`。

- **全部命中纯验证项** → **不派发**。该 task 的验收项由本命令在 Step 7 / Step 8 亲自执行并勾选；plan 里不该存在这种 task，若遇到说明 plan 生成有缺陷，照此处理并在 `## Decisions` 记录。
- **部分命中** → 代码部分派发，验证部分留给 Step 7。
- **不含纯验证项** → 正常派发。

判断错误时不要绕过：`review-package` 报 `empty commit range` 这类「范围为空」的错误，说明派出去的对象没有产生任何变更。MUST 回头核对这条 task 的 `**Covers:**` 是否全部属于纯验证项，重新判断该不该派发；MUST NOT 自行编造审查内容把审查走完。

**Superpowers v5 流程：**

Read：
  {{SUPERPOWERS_BASE_PATH}}subagent-driven-development/implementer-prompt.md
  {{SUPERPOWERS_BASE_PATH}}test-driven-development/SKILL.md

对 plan.md 中的每个 **task** 执行（task 是派发与审查的单位；step 是实现者内部的执行方法，不单独派发）：

> 若 plan 中存在「同一类小改动重复多次」的任务（同一行修复、常量变更、字段新增等），MUST NOT 逐个派发：
> 合并为一次派发、一次 diff 评审（Superpowers 7.0.1 起 `subagent-driven-development/references/batching.md` 有此规定；
> 更早版本按同一原则处理）。只有需要独立判断、独立测试或独立评审面的工作，才单独派发。
1. 使用 implementer-prompt.md 模板构造基础 prompt
2. 从 TDD SKILL.md 中提取 RED-GREEN-REFACTOR 流程、铁律作为 prompt 的前置指令
3. 通过 `task()` 派 Agent 实现（load_skills=[]，TDD 通过 prompt 嵌入传递）；prompt MUST 按「派发路径要求」明确 `<project-root>` 工作目录、`.worktrees/<name>/...` 任务目标与输入、report 输出位置（如适用）及适用路径规则。模板与 skill 文件仍使用各自实际路径：

```typescript
task(
  category="<按 Step 4.5 ② 的档位表选>",
  load_skills=[],
  description="实现 <任务名>",
  prompt="<TDD 前置指令 + 模板填充后的内容 + AI Agent 工作目录 <project-root>；.worktrees/<name>/... 任务目标、实际输入与路径、report 输出位置（如适用）及适用路径规则>",
  run_in_background=true
)
```

**Superpowers v6+ 流程（委托给 SDD，不再自编排）：**

严格按 `{{SUPERPOWERS_BASE_PATH}}subagent-driven-development/SKILL.md` 执行。Step 5 与 Step 6 是同一个 SDD 循环的两半，一起交给它，不得拆成两套自作流程：

下列章节名自 Superpowers 6.2.0 起存在；6.0–6.1 无同名章节，按你实际读到的 SKILL.md 中对应职责的章节执行。

- **Setup**：按实际读到版本的 SKILL.md 的 Setup 段执行。仅当该版本的 SKILL.md 实际提供并引用 `sdd-workspace` 时，才在同一次 shell 调用先进入目标 worktree，再用 `bash "{{SUPERPOWERS_BASE_PATH}}subagent-driven-development/scripts/sdd-workspace" <参数按实际 Usage>` 取得 workspace（Usage 支持时也可从项目根传 `-C .worktrees/<name>`）；仅当该版本实际定义 workspace ledger 时，才按其实际 ledger 位置读取并续跑，文件工具路径按实际输出位置转换。版本没有这些机制时，使用其自身的 Setup、ledger 或状态交接流程，不调用不存在的脚本、不假定不存在的文件或目录。
- **Pre-flight**：SKILL.md 中负责 pre-flight 的章节（6.2+ 在 `Setup` 前后；6.0–6.1 为 `Pre-Flight Plan Review`），含其中的冲突扫描。
- **逐任务**：SKILL.md 的 The Task Loop（6.0–6.1 为 `The Process` + `Handling Implementer Status` + `Handling Reviewer ⚠️ Items`）。
- **收尾**：SKILL.md 的 Final Review（6.0–6.1 无该章节，收尾按 `The Process` 末段 + `../requesting-code-review/code-reviewer.md`）。

MUST 读完 SKILL.md 指引的每一个文件：
- 若 SKILL.md 指向 `references/` 下的文件（Superpowers 7.0.1 起为 7 份），逐个读完；
- 若无 `references/` 目录（6.x），读 SKILL.md 全篇 + 它点名的 prompt 模板文件。
MUST NOT 因目录不存在而跳过，也 MUST NOT 凭记忆替代实读。

MUST NOT 用旧的自编排流程替代 SKILL.md。细节一律以 SKILL.md / `implementer-prompt.md` / `task-reviewer-prompt.md` / `references/` 为准；本节只补四处 SKILL.md 没写明的 OmO 落地口径 —— 脚本的 bash 调用形态（Step 4.5 ①）、`TASK_BASE_COMMIT` 的记录口径（Step 6）、brief 的生成时机（本步）与 worktree 路径通用规则（Step 2）。以下内容不在本节重述：

- implementer / task reviewer 的 prompt 怎么填（含 TDD 指令怎么进入 prompt —— 不再手工从 `test-driven-development/SKILL.md` 摘录 RED-GREEN-REFACTOR 前置指令）；
- fix loop 的轮次上限、BLOCKED / NEEDS_CONTEXT / DONE_WITH_CONCERNS 的处置、断点续跑规则。

**如已安装 Skill 提供文件 brief，brief MUST 在派发前即时生成（MUST）**

仅当已安装版本的 SKILL.md 实际提供并引用 `task-brief`，且使用文件 brief 交接时，该脚本从 `plan.md` 抽出的 brief 才是实现者的需求来源：每个 task 派发前 MUST 用当前 `plan.md` 重新运行该脚本，MUST NOT 复用 workspace 中的旧 brief（fix loop 重派、中断续跑同样要重跑）；路径与参数以脚本打印的 usage 为准，不写死目录。版本没有该脚本或文件 brief 机制时，按其 Skill 的实际输入与交接流程执行，不调用不存在的脚本、不假定不存在的文件或目录。

- 若已安装 Skill 提供文件 brief，MUST NOT 在 pre-flight 之后一次性批量生成多个 task 的 brief：brief 的年龄会从批量生成时刻起算，而 `plan.md` 在 pre-flight、fix loop、收尾的事实错误修正、中断续跑中都会被改。
- 已派发且尚未返回时 `plan.md` 被改：MUST 等该 task 返回（MUST NOT 并行派发实现者）；若已安装 Skill 使用 `task-brief` 文件交接，则返回后重跑该脚本，并从 `<project-root>` 用 `git -C .worktrees/<name> status --porcelain` + `git -C .worktrees/<name> log <TASK_BASE_COMMIT>..HEAD -- openspec/changes/<name>/plan.md` 判断期间是否真的变过；变了则按新 brief 复核一次，差异按 fix loop 处理。MUST NOT 假设可以向**运行中的**子 Agent 注入消息 —— `task(task_id=...)` 只能续跑已结束的会话。

派发语法 MUST 按 Step 4.5 的「② SDD → OmO 语法映射」改写：`task(category=<按档位表选>, load_skills=[])`，不写 `model` 参数，一律异步派发加 `run_in_background=true`，续跑带 `task_id="ses_..."`。

**派发 prompt MUST 声明 artifact 归属（MUST）**：每次派发实现者，prompt 里 MUST 含一句等价的声明 ——

> `<project-root>` 下 `.worktrees/<name>/openspec/changes/<name>/` 中的 `tasks.md`、`plan.md`、`specs/**`、`design.md` 由 apply 控制方维护，**不在你的写入范围**。你需要留证据时，按 SDD 已安装版本的 report 创建/返回流程提供报告；report 按实际位置交接：worktree 内用 `.worktrees/<name>/...`，Git dir 内用从真实路径推导的项目根相对路径，项目根外保留授权真实路径，由控制方转抄。

这条对 v5 与 v6+ 两条路径都适用。即使 plan 的某个 step 写了「写入 tasks.md」，也按本声明覆盖，并在 `## Decisions` 记一条（plan 写的，但 artifact 归控制方）。

### Step 6: 审查每个任务的产出

根据 Superpowers 版本执行对应审查流程。

单任务审查、最终审查与修复均遵守 Step 5 的「派发路径要求」，适用于 v5 与 v6+，包括同一会话续跑；每个审查、fix 和 resume prompt 都 MUST 明确写出相对于固定 `<project-root>` 的 `.worktrees/<name>/...` 目标及输入、输出路径（如适用）。SDD 脚本内部 workspace 路径保持其原值；实际位于目标 worktree 内的文件传给子 Agent 前才转换为 `.worktrees/<name>/` 加上其原本相对于目标 worktree 的后缀，不移动或重建输出。

**Superpowers v5（两步审查）：**

任务完成后，依次执行两项审查：

**Spec 审查**：
Read：
  {{SUPERPOWERS_BASE_PATH}}subagent-driven-development/spec-reviewer-prompt.md

用 spec-reviewer-prompt.md 模板构造审查 prompt，派 `task(subagent_type="oracle", ...)` 审查；按「派发路径要求」提供 `<project-root>` 工作目录、`.worktrees/<name>/...` 审查目标与输入、report 输出位置（如适用）和适用路径规则。

**代码质量审查**：
Read：
  {{SUPERPOWERS_BASE_PATH}}subagent-driven-development/code-quality-reviewer-prompt.md

用 code-quality-reviewer-prompt.md 模板构造审查 prompt，派 `task(subagent_type="oracle", ...)` 审查；按「派发路径要求」提供 `<project-root>` 工作目录、`.worktrees/<name>/...` 审查目标与输入、report 输出位置（如适用）和适用路径规则。

全部通过 → 标记 tasks.md checkbox 为完成。

**Superpowers v6+（审查同样交给 SDD）：**

实现与审查都在 SDD 的同一个循环里完成，本命令不另起一套审查流程；审查者按 SKILL.md §3 派发：

- 单任务审查 → 按 SKILL.md 的 Review the task 环节执行。仅当该版本的 SKILL.md 实际提供并引用 `review-package` 时，才按实际安装脚本的 Usage 生成 package；每次调用独立进入目标 worktree，或仅当 Usage 支持时传 `-C .worktrees/<name>`（DIR 相对该次 shell cwd）。否则遵循该版本实际的审查输入与交接流程。再用 `task-reviewer-prompt.md` 填 prompt、按 `task(subagent_type="oracle", ...)` 派审查者（`TASK_BASE_COMMIT` MUST 在上一个 task 的勾选提交**之后**取，不是 `HEAD~1`，也不是派发前随手取的 `HEAD` —— 这样 `TASK_BASE_COMMIT..HEAD` 只含该 task 的代码改动，不含控制方的 artifact 改动）。
- 修复 → SKILL.md 的 fix loop 环节（7.x 另有 `references/fix-loop.md`，存在则一并读）；每次修复派发与中断续跑都遵守「派发路径要求」。
- 全分支审查 → SKILL.md 的 Final Review（7.x 另有 `references/final-review.md`）；按「派发路径要求」提供实际审查输入与路径。

除 SDD 流程之外，OSO 只追加四条额外约束（MUST）：

1. 实现者 report 中 `status = DONE` 的任务，控制方 MUST 在 worktree 中的 `openspec/changes/<name>/tasks.md` 勾选对应 checkbox（见 Step 4.5 ③）；这是 shell cwd 位于 worktree 时的 shell-local 路径。该文件路径写入子 Agent prompt 或 `apply_patch` header 时 MUST 写作 `.worktrees/<name>/openspec/changes/<name>/tasks.md`；`edit` / `write` 等要求绝对路径的文件工具按 Step 2 规则由已验证 worktree 根目录构造 `filePath`。其它状态不勾。
2. MUST NOT 修改 `openspec/schemas/` 下任何文件与 `openspec/config.yaml`。发现确需修改时，STOP 并向 OSO 维护者（oso 仓库 / npm 包作者）报告：说明哪个文件、哪一段、为什么模板本身需要改。执行阶段不得改动这些文件。
3. 审查者报告只采信结构化区块（Spec Compliance / Issues / Assessment 等）；正文前的过程叙述一律忽略，不据此下结论。缺必需 section 时才用同一 `task_id` 要求重发；仅有过程叙述不触发重发。
4. **审查者 prompt MUST 带范围声明（MUST）**：每次派审查者，prompt 里 MUST 含一句等价声明 ——「本 task 的 review 范围是 `TASK_BASE_COMMIT..HEAD` 的代码改动；`.worktrees/<name>/openspec/changes/<name>/tasks.md` 等 change artifact 由控制方在 Commit 阶段填写，**不属于本 task 的交付物**。若你发现 artifact 状态与 brief 不一致，请报为 ⚠️ 交控制方裁决，**不要判为 task 缺陷**」。MUST NOT 写成「不要检查这一项」—— 那是预先压制发现；要给的是归属与处置路径（上游的 `⚠️ Cannot verify from diff` 通道正好可承接）。

### Step 7: Verification

所有任务完成后，在 worktree 中运行验证：

```bash
cd .worktrees/<name> || { echo "STOP: cd 失败"; exit 1; }
openspec status --change "<name>" --json
```

只看 apply 阶段该交付的部分：`tasks` 与 `plan` 必须为 `done`（也可直接读 `applyRequires` 字段）。

`verify` 与 `retrospective` 属于后续阶段，此时**必然未完成**，`isComplete` 因此必然为 `false` —— 这是正常的。
MUST NOT 因为 `isComplete: false` 就在本阶段补写这两个 artifact，也不要尝试「补完」。

此外，控制方 MUST 在 worktree 内**独立执行** plan 中约定的测试命令；每条测试命令的独立 shell invocation 必须在同一次调用中先执行 `cd .worktrees/<name> || { echo "STOP: cd 失败"; exit 1; }`，再运行测试。若 plan 要求子目录，则在同次 shell 已进入 worktree 后再进入该子目录。记录命令、退出码与汇总行中的**测试数量**。数量与 plan 声明不一致时，MUST 先自查原因（用例被跳过、plan 计数口径不同等）：能解释则继续并记入 `## Unverified`，查不出原因才停下报告。`tests 0` 且退出码 0 属假 RED，MUST 停下。实现者报告里的「测试通过」只作线索，不作证据。

**数量不一致 MUST 先对号，不许一句话带过（MUST）**

实测数与 plan 声明数不一致时，MUST 先把差额逐条对到用例名上，按下述两类之一处置，MUST NOT 以「预测值来自另一次测量」或「另一版 Node 的计数」结案：

- **差额能落到具体用例上 → 记录并继续**：差异来自**计数方式**不同（计数单位：1 个测试文件 vs 1 个 `test()` 条目；`skipped` 统计；参数展开），且能列出被计 / 未被计的分别是哪些用例。此时 `plan.md` 不动，写进 `## Unverified`。
- **差额落不到任何用例上 → 判 plan 数错，改 plan**：差额既非 `skipped`、也非文件未被发现，即 plan 宣告的那个数在实际文件里根本不存在。这属 Commit 段允许的**事实错误**：改 `plan.md`（旧值 → 新值 + 原因）并独立提交。

判据是机械的：**把差额逐条对到用例名上——对得上就是数法不同，对不上就是 plan 数错了。** 两个目的——其一，错误数字不留在归档的 `plan.md` 里；其二，让控制方**自己就能判**，不必因判不出边界而停下来问人（见「不阻断原则」）。

退出码 MUST 以数值写出（如 `exit=0`），MUST NOT 写布尔、MUST NOT 省略：

- bash / zsh：`cmd; echo "exit=$?"`
- pwsh / PowerShell：`cmd; echo "exit=$LASTEXITCODE"`（`$?` 是布尔值，不是退出码，MUST NOT 当证据用）

取不到数值退出码 → 该项 MUST 记入 `## Unverified`，MUST NOT 写成通过。

> 「测试通过即证明在测已有行为」出自 Superpowers `test-driven-development/SKILL.md` §Verify RED - Watch It Fail：
> `Test passes? You're testing existing behavior. Fix test.` / `Test errors? Fix error, re-run until it fails correctly.`
> 「`tests 0` 且退出码 0 属假 RED」与「独立复跑、数量核对」为本桥接补充，上游无对应原文。

### Step 8: 落盘裁决并提交

提交前 MUST 把 `.worktrees/<name>/openspec/changes/<name>/tasks.md` 末尾四节补齐（`## Decisions` / `## Deferred` / `## Unverified` / `## Verification`），一节一条、写明理由；无内容时留 `—`。该路径写入子 Agent prompt 或 `apply_patch` header 时使用 `.worktrees/<name>/...` 形式；`edit` / `write` 等要求绝对路径的文件工具按 Step 2 规则由已验证 worktree 根目录构造 `filePath`。使用 shell 读取该文件时须在同次调用内先进入 worktree，才可使用 `openspec/changes/<name>/tasks.md`。这些内容随 change 归档，SDD workspace 删除后仍可追溯。

四节分工（MUST，不得混装）：

- `## Decisions`：`Ruling:`、过程性偏离（结论仍成立）、未勾选的原因
- `## Deferred`：不阻塞合并的 Minor，写明 file:line 与未修原因
- `## Unverified`：**未真正执行**的验收项
- `## Verification`：**执行过的命令与结果** —— 命令原文、汇总行、数值退出码、测试数量。证据 MUST NOT 只留在对话里

四节只对 apply 阶段新写的 change 生效；历史 change 不追溯、不要求补齐。

若本次 apply 修改了 `plan.md`、`specs/**` 或 `design.md`：

- 只允许两类改动：**事实错误**（版本号、命令写法等）与**范围措辞**（验收场景的表述边界）。MUST NOT 改验收断言、需求范围或行为约定；确需改这类内容 → STOP 并上报用户。
- **`design.md` 另加两条（MUST）**：
  - **MUST NOT 改写 design 去迁就实现**：允许改的只有「写错了」（与实现不符的事实陈述），不允许改「想错了」（取舍、理由、范围边界）。若实现违背了 design 的决策，正确处置是记 `## Deferred`（不阻塞）或 STOP 上报，并在 `## Decisions` 标注「实现未遵循 `D_x`」—— 而不是把 design 改成与实现一致。
  - 每次修改 MUST 按 `Ruling: 决定 — 理由 — 判错代价` 三段式记入 `## Decisions`；`判错代价` MUST 写出真实后果（如「若实现本身有缺陷，design 已被改成掩盖它，归档后无人能追溯」），MUST NOT 只写「无」或「可撤」。
- MUST **独立提交**：先提交这些文件，再提交其余（**只剩四节**）；`tasks.md` 的勾选已随各 task 逐条提交（见 Step 4.5 ③），此处不重复提交。
- 该提交的 message MUST 写明：改了哪个 artifact、旧值 → 新值、为什么。三要素一行写完：

  ```bash
  cd .worktrees/<name> || { echo "STOP: cd 失败"; exit 1; }
  git commit -m "plan: correct <artifact> <旧值> -> <新值> — <依据>"
  ```

  `<旧值>` / `<新值>` 填实际值（版本号、命令写法、计数）；`<依据>` 填判定来源（哪个文件、哪条命令的输出），MUST NOT 只写「修正错误」这类无信息量的表述。
- message 里 MUST NOT 用 markdown 反引号包命令或代码：双引号下 pwsh 把反引号当转义符（反引号 + `n` 变成换行、反引号 + `t` 变成制表符）、bash 把它当命令替换，message 会在到达 git 之前静默变形。需要引用命令时写裸文本，或整条 message 用单引号包裹。
- 默认不需要复审。若改动触及验收断言或需求范围（正常情况下应已被上一条拦下），MUST 先按已安装 Skill 的实际审查输入流程做一次 scoped re-review；仅当该版本实际提供并引用 `review-package` 时才调用该脚本，再用 `task-reviewer-prompt.md` → `task(subagent_type="oracle", ...)`，结论记入 `## Decisions` 后再提交。

**改了 `plan.md` / `specs/**` 之后的 brief 处置**

对使用文件 brief 的版本，brief 是派发时刻的产物，不是批次的缓存 —— 生成时机与派发期间改 plan 的处置写在 Step 5 的「brief MUST 在派发前即时生成」。收尾这一步改完 plan 之后不需要额外动作：下一次任何派发（含 fix loop 续跑）都会按已安装 Skill 的机制从当前 `plan.md` 更新 brief；没有文件 brief 机制的版本遵循其 Skill 的输入流程。

提交其余的变更：

```bash
cd .worktrees/<name> || { echo "STOP: cd 失败"; exit 1; }
git add -A && git commit -m "<name>: <描述>"
```

### 完成

```
✓ 变更 <name> 已实现并提交。
  Worktree 路径: .worktrees/<name>/
  分支: feature/<name>

下一步: 运行 /opsx-finish 进行合并、清理和归档。
```

---

**幂等性**：如果某些步骤已完成（如已实现部分任务、已提交），则跳过。
通过检查 `.worktrees/<name>/` 是否存在、从 `<project-root>` 执行 `git -C .worktrees/<name> status`、用文件工具读取 `.worktrees/<name>/openspec/changes/<name>/tasks.md` 的 checkbox 状态等来判断。

**用户中断**：任何时候用户可中断。再次运行 `/opsx-apply` 时从上一次中断处继续；继续前核对 `<project-root>` 工作目录以及 `.worktrees/<name>/...` 输入材料、report 输出位置（如适用）和授权范围，并按「派发路径要求」传递给子 Agent。
