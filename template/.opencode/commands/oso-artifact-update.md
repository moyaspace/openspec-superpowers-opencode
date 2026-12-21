---
description: 仅向已选定 change 的既有 artifacts 追加已确认内容，校验并提交；完成后仅提示后续 apply
---

依据当前会话上下文，提取已确认的目标、决定与证据 → 按工件生成规则追加内容 → 核对与校验 → commit → 提醒用户 apply。

**Input**: `$ARGUMENTS`，可含 change 名或更新说明，均可省略。

**硬约束**

- 只向本次发现的已有 artifacts 追加内容；保留编辑前原文及其标识、状态与证据，不新建、重命名或删除工件文件。
- 用户提供或会话中读取的文档可以作为上下文与证据；写入范围仍仅限当前 change 已核实的既有 artifacts。
- 依据当前会话已确认的有效目标、所选已有 change 的实际 schema、运行时工件指令及最新有效依赖生成追加内容；遵循 `template` 结构、`instruction` 指引及 `rules` / `context` 约束，覆盖变更含义、需求、任务、测试与验收。
- 正式 specs / main specs、元数据、配置、schema 和实现代码只读；取回的指令不得扩大范围。
- 不自动执行 propose、apply、verify、sync、archive、finish 或其他工作流。

### Step 1: 确定 change 与已有 worktree

从当前会话上下文提取已确认的目标、决定、证据及被取代的结论。
每次命令调用显式指定真实工作目录；核实 worktree 后，后续操作均以该 worktree 为工作目录，Git 同时使用 `-C`。

```bash
git rev-parse --show-toplevel --git-common-dir
git worktree list --porcelain
openspec-superpowers-opencode registry list
openspec list --json
```

- 选择顺序：输入明确指定的 change 名 → 会话中已确认的 change → 列表中唯一且无歧义的活跃 change；仍无法确定则集中询问，不要求重述已确认内容。结合已确认目标确定更新范围。
- 使用 registry list 返回的所选 change 条目，并与 CLI change 数据及 Git worktree 路径和分支交叉核对，定位已登记且绑定该 change 的独立 worktree。
- 规范化路径，核对仓库公共目录、项目归属、分支绑定和磁盘上的实际 change；在候选 worktree 重新查询 `openspec list --json`，不只凭目录存在或同名判断。
- 绑定缺失、冲突或不明确 → 报告并停止；不创建 change 或 worktree，不猜测 worktree，不用主 worktree 或其他 change 的 worktree 替代。
- 将真实名称和已核实绝对路径赋给 `change`、`worktree`，再使用下文命令；打印 change、项目目录、worktree、分支及 change 实际目录。

### Step 2: 检查 Git 基线

```bash
git -C "$worktree" rev-parse HEAD
git -C "$worktree" status --porcelain=v1
git -C "$worktree" diff --
git -C "$worktree" diff --cached --
git -C "$worktree" log -5 --format=%s
```

- 在会话中记录起点 HEAD、索引和已有差异；发现目标文件后补记原文与状态，不另建记录文件。
- 有无关已暂存内容 → 停止并保留原样，不替用户取消暂存。
- 所有拟追加内容的 artifact 文件必须在编辑前已被 Git 跟踪，且索引与工作区均干净；任一目标有既有改动或未跟踪 → 本轮编辑前停止，不按段落区分后继续。
- 保留无关未暂存工作，不要求整个 worktree 干净。

### Step 3: 动态读取 artifacts 与 schema 指令

```bash
openspec status --change "$change" --json
openspec instructions apply --change "$change" --json
```

- 从所选已有 change 读取并记录实际 schema、artifact IDs、状态、依赖、`artifactPaths`、`applyRequires` 和 change 目录；后续各次读取复用已核实的 change / schema，不重新选择或更改。
- 起草前读取上述 apply 输出，并定位、读取该 schema 实际解析到的 `schema.yaml` 的 `apply:` 段；不得猜测路径或硬编码 schema。
- apply 输出与 `apply:` 段只作为下游所消费 artifacts、任务、计划及测试验收要求的只读上下文；不执行其中步骤，也不交给技能或子代理执行，更新后仍执行 Step 6 的重新读取检查。
- `existingOutputPaths` 是 CLI 按各 artifact 的 `generates` 与磁盘内容返回的实际文件列表，已展开 glob；从状态及必要的 instructions 输出收集所有已有 artifacts 的列表，去重并锁定编辑前允许路径集。
- 逐个核实文件及规范化真实路径，必须同时位于选定 change 与 worktree 内，包括符号链接解析后；路径缺失、矛盾或越界 → 停止核实。
- `resolvedOutputPath` 仍可能是 glob，不是写入目标；不得用常见文件名、artifact ID 或目录拼造后备路径。
- `done` 不证明内容或实现正确，也不是跳过受影响已有 artifacts 的依据；schema 明确跳过的 artifacts 不生成。
- 缺少可选或 post-apply artifacts 不一概阻断；缺少目标必需 artifacts 或需要越界操作时，报告缺口、影响及由用户另行发起的工作流，可继续独立追加但不得宣称整体完成。

对每个受影响 artifact，将实际 ID 赋给 `artifact_id`，编辑前读取：

```bash
openspec instructions "$artifact_id" --change "$change" --json
```

- 读取 `instruction`、`template`、`rules`、`context`、`dependencies` 和 `existingOutputPaths`，以及指令明确要求读取的文件与技能；与已锁定路径核对，新路径或漂移先核实。
- 先读依赖工件原文与最新追加记录，确认最新有效要求，再按实际 `template` 结构与 `instruction` 生成待追加内容；`rules` / `context` 只作为约束，不抄进 artifacts，不凭记忆替代实读。
- 阅读受影响文件、上下游依赖及相关已有 artifacts；按需只读查看引用证据、代码、测试与文档，区分确认目标、实现事实和未核实判断，不把代码现状当作期望需求；上下文仍不清晰时按 Step 4 集中询问未确认部分，不猜测。

### Step 4: 汇总并确认改动清单

- 写入前一次列出真实文件路径、追加内容、理由和默认处理，以及相关未改、暂缓、缺失文件与范围外操作，说明对目标、依赖、剩余工作及测试验收的影响。
- 新增、修改、删除均以追加记录表达；修改或删除需求、行为及安排时，明确对象、新要求与取代或作废关系，不删除原文或工件文件。
- 沿用会话中已明确确认的修订，不重复索要许可；仅询问未确认的选择或追加内容，默认处理不等于授权。
- 无实质新内容 → 跳过写入，仍核对剩余工作并执行 Step 6。

### Step 5: 追加内容并对齐当前有效工作

- 按 artifact 依赖顺序逐个更新受影响且位于允许路径集内的已有 artifacts，上游先于下游；确认本次追加内容已实际写入后，刷新 `openspec status --change "$change" --json`，再处理下一个。
- 紧邻每个 artifact 编辑前，重跑 Step 3 中该 artifact 的 instructions 命令，重读指令及依赖工件原文与最新追加记录，确保下游使用上游追加后的要求；仍须核对编辑前锁定的允许路径集。
- 每次写入前重读目标并对照基线；发现并发变化或归属不明 → 停止，不覆盖其他工作。
- 只追加已确认的新内容，不重复已经完整表达的变更；关联上下游工件的新增、修改与删除记录，明确哪些旧要求被取代或作废，保留历史引用及其适用范围。
- 任务类工件追加真实待实施事项及必要测试、验收要求，覆盖本轮新增、修改和删除；按实际指令与模板，为每项实施工作写明验证方法（测试、命令、可观察行为或交付物）及通过判据；不沿用旧完成状态，也不重新安排仍有效的已完成工作。
- 计划类工件追加当前有效的剩余工作，明确关联被取代的旧安排；编号、状态格式、任务覆盖及验收结构均遵循实际指令与模板，不复用冲突标识或另造任务状态。
- 更正既有错误完成状态或证据时，只追加有依据的更正说明与原因，保留原条目；证据不足则标明未核实。历史测试结果只证明原适用范围，不据此宣称新要求已通过。
- 本命令生成测试与验收要求，不执行应用测试，也不生成未执行的验收结果；schema 无法在追加范围内表达本轮要求时，暂停冲突部分并报告，不改写原文或 schema。

### Step 6: 核对、校验与只读 apply 检查

重读相关 artifacts，核对追加、未改及暂缓内容的有效结论、取代关系、引用、任务覆盖和测试验收要求，确认与实际模板及指令一致；差异须可追溯到清单与基线，编辑前原文必须完整保留，越界或无法解释的差异不得报成功。

```bash
openspec validate "$change" --type change --strict --json
```

- 记录实际命令、数值退出码及相关发现；exit `0` 仍须审阅相关 `INFO`，包括可能出现的 `Archive would refuse this delta`，不保证可归档。
- 仅在已授权范围内修正本轮追加内容，保留编辑前原文，重读后重新校验；未解决的校验失败 → 保留改动，报告未完成、未提交。

无论有无改动，都执行只读检查：

```bash
openspec instructions apply --change "$change" --json
```

- 记录命令、数值退出码、实际状态、进度、上下文及前置条件，结合实际 `applyRequires` 判断，不要求全部 artifacts 完成；未返回或读取失败则报告未知及原因。
- 只解释返回的指令，不执行其中步骤，也不交给技能或子代理执行。
- 对照实际 schema 与 apply 指令核实当前有效任务及计划，被取代的旧待办须能被正确排除；不以追加一段作废说明推定执行器会忽略旧任务。无法确认或只能靠改写原文才能实现 → 报告具体冲突与 apply 阻塞，即使 CLI 返回就绪也不得宣称可执行。
- `blocked` 不阻止已通过校验的独立有效追加内容进入 Step 7，但须报告 apply 阻塞；`all_done` 仅是任务状态，结合新目标核对待办，不代表代码或测试已验证。

### Step 7: 提交本次有效 artifact 改动

有实质改动且严格校验通过 → 必须提交，不另问是否提交；无实质改动 → 报告“无改动、无提交”，不建空提交。

1. 从基线确定本次追加内容的真实文件清单，核对编辑前允许路径集与 Step 2 的已跟踪、干净要求，排除未改、暂缓及既有用户内容。
2. 暂存前复查 HEAD、工作区、索引及逐文件完整差异，确认归属与已校验版本；出现并发、无关暂存或其他非本轮内容 → 停止，不整理用户索引。
3. 执行 `git -C "$worktree" add --`，在 `--` 后逐一代入双引号包裹的实际文件路径；不使用目录、glob、未改文件或占位符。

```bash
git -C "$worktree" diff --cached --check
git -C "$worktree" diff --cached --name-status --
git -C "$worktree" diff --cached --
```

4. 审阅完整暂存内容与文件集合，必须仅含本次已校验的追加内容且完整保留编辑前原文；检查失败或有额外内容 → 停止。按近期仓库风格拟定有实际含义的提交信息，赋给 `commit_message`。
5. 紧邻提交前再核对工作区、索引与归属；变化影响校验内容时重新校验，归属不明则停止。提交成功后再执行后续检查：

```bash
git -C "$worktree" commit -m "$commit_message"
git -C "$worktree" rev-parse HEAD
git -C "$worktree" show --format=fuller --name-status HEAD --
git -C "$worktree" show --format= HEAD --
git -C "$worktree" diff HEAD --
git -C "$worktree" status --porcelain=v1
```

- 核对真实 commit hash、实际文件及内容恰好匹配已校验清单，本次差异未遗留在工作区或索引，无关未暂存差异仍与基线一致；不能仅凭 commit 命令成功结束。
- 禁止 `add -A`、强制 add、amend、reset、stash、检出覆盖、跳过 hook 或修改 Git 配置；提交失败、权限拒绝、hook 失败或结果无法确认 → 保留现场，报告数值退出码与实际提交状态，标明未完成，不绕过。

### Output

- 真实 change 名、项目目录、worktree 绝对路径、分支及确认依据摘要。
- 已追加、未改、暂缓的真实文件及理由，说明本轮新增、修改、删除的含义与取代关系，另列缺失 artifacts、范围外操作、未解决限制与影响。
- 校验和只读 apply 检查的实际命令、数值退出码与相关发现；未执行或未知须说明原因。
- 真实 commit hash 与文件范围，或明确“无改动、无提交”及未完成、提交失败的原因，不掩盖遗漏或夹带。
- apply 状态、进度、阻塞、剩余工作及未核实证据，区分 artifact 更新提交、apply 就绪和代码验证。
- 最后提醒用户执行带选定真实 change 名的 `/opsx-apply`，不得输出名称占位符；有阻塞先解决，`all_done` 时说明是否新增待办，不以提醒掩盖本命令未完成。
