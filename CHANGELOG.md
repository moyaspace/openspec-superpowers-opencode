# Changelog

本文件记录 `@moyaspace/openspec-superpowers-opencode`（`oso`）的对外变更，自 1.1.2 起维护（此前版本无 CHANGELOG）。
格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [SemVer](https://semver.org/lang/zh-CN/)。

## [1.2.1] - 2027-01-01

### Changed

- `/opsx-apply` 移除试用版新增的 `Canonical file list` 要求，修正 1.2.0 将文件工具路径一律规定为相对路径的冲突：`apply_patch` header 使用目标 worktree 的项目根相对路径，`edit` / `write` 使用由已验证 worktree 根目录构造的绝对路径；命令和 Schema 同步区分 prompt 路径与实际工具参数，并保留 SDD 输出的实际位置。

## [1.2.0] - 2026-12-20

### Added

- 新增 `/oso-artifact-update`：根据已确认的讨论结论，向已有 change 工件追加需求、计划或验收更新；读取实际 schema 与工件指令，校验后只提交本次涉及的工件，并提示用户另行运行 `/opsx-apply`。该命令不创建 change，也不自动启动后续工作流。
- `/opsx-finish` 的收尾菜单由 4 项扩展为 6 项，新增按任务定义或用户指定执行的自定义流程；提交、测试、回顾、归档、基础分支确认及适用的清理检查仍保留。
- `oso init` 成功完成后，以及 CLI 顶层英文和中文帮助中，显示项目 GitHub Star 邀请。
- CLI 顶层帮助与 `oso init` 成功指引列出从 `/opsx-propose` 开始的两种工作流，说明 `/opsx-ff` 和 `/opsx-new` 的用途，并展示可选的 `/opsx-verify` 步骤。
- 新 capability 的 delta spec 增加 `## Purpose` 规则：`/opsx-propose` 和 `/opsx-ff` 在 specs 生成后检查 Purpose；可依据已有 proposal 和 requirements 补写时局部补写，依据不足或 delta 缺失时报告 `needs manual review`，不编造完整规格，也不阻止后续流程。

### Changed

- 修复 `/opsx-apply` 的子任务路径时对时错问题：子任务构造 `apply_patch` 参数时会混用基础分支与目标 worktree 的绝对路径，错误在工具调用前已经形成。指向基础分支时，权限提示可能导致基础分支被误改；用户拒绝授权则子任务直接中断。子 Agent 不会自行纠错或重新派发，必须由人介入纠错并亲自重新派发任务，造成流程中断和重复等待。
- `/opsx-apply` 明确区分固定在项目根目录的 Agent 工作目录与目标 worktree：文件工具和子 Agent 的仓库路径统一使用带 `.worktrees/<name>/` 前缀的项目根相对路径，覆盖实现、审查、修复续跑和恢复，以及源码、测试、change 工件与 SDD 文件交接；每次独立 shell 调用都重新选择目标 worktree，不沿用上一次 `cd` 的状态。根因是子 Agent 获得的路径基准不明确，不是 `apply_patch` 删除 worktree 前缀或 worktree 编辑授权失效。
- SDD 脚本参数以实际安装版本的 `SKILL.md` 和 `Usage:` 为准，不调用该版本不存在的脚本或参数；仅在支持时使用 `-C`，从项目根调用时指向 `.worktrees/<name>`，已进入目标 worktree 时使用 `.`。SDD 输出保留实际生成位置：worktree 内按项目根相对路径交接，Git-dir 输出使用真实 Git 路径，项目根外输出保留已授权的真实路径，不移动、重建或伪造输出。
- `/opsx-apply` 与 Schema 对缺失 worktree 采用一致处理：从项目根创建并验证目标 worktree；目标已存在时不重复创建。
- 部署的 `AGENTS.md` 将 OpenSpec 工作流规则限定于用户主动发起的工作流：工作流外按用户请求处理，不因未创建 artifacts 或 worktree 而阻止；用户可手动编辑工件，明确要求时 AI 可在指定范围直接修改。工作流内仍保持 worktree 隔离、命令授权边界，以及 apply 后同一 change 的工件更新和再次 apply 流程。
- `/opsx-finish` 将本地合并的 rebase、临时测试台验证、落地、清理四个阶段改为独立文档标题，便于辨识执行边界。

### Fixed

- `/opsx-finish` 清理开发资源前检查已暂存、未暂存和未跟踪文件；有残留时逐项确认是提交并落地还是放弃，不自动 stash、提交或丢弃残留。显式选择丢弃变更也不能代替残留文件确认。
- `/opsx-finish` 在本地合并、PR 合入和自定义收尾的清理前，核实当前 feature 提交已进入已确认的基础分支；squash 合入还须核对实际落地记录。证据不足则停止并保留资源，不因普通删分支失败而改用强删。
- 修复 CLI 顶层帮助中 `oso verify` 说明列未与 `oso registry reset` 对齐的问题。

## [1.1.2] - 2026-11-15

### 升级前必读

- **Node.js 要求提高到 `>= 22.9.0`**（1.1.1 为 `>= 16`）。
- **老项目重跑 `oso init` 的默认行为已改变**：OSO 自有资产（`.opencode/commands/`、`.opencode/skills/`、`openspec/schemas/`）默认**覆盖**，并逐条打印「已更新：<path>」。依赖旧默认（保留）的项目请显式设置 `BROWN_OVERRIDE_COMMANDS=no` / `BROWN_OVERRIDE_SKILLS=no`。
- **包不再有任何安装期生命周期脚本**（`install` / `postinstall` / `preinstall` / `prepare` 均无）：安装完成后不会自动写 `openspec` 垫片，改由 `oso init` 自检并安装。npm >= 11.16 / 12 用户安装时不会看到 `allowScripts` 告警，也不需要 `--allow-scripts`。

### Added

- **Superpowers v7 支持**：v7 环境下 `oso init` 无 hash 警告；`/opsx-apply` 的 v6 及以上分支委托上游 `subagent-driven-development` 控制器（v7 下含 7 份 `references/`），v5 分支行为不变。
- **`oso verify` 增加 bash 可用性检查**：SDD 脚本需要 bash，缺失时给出 ⚠ 与安装提示（不判为失败）；`oso init` 也会打印该行。
- **子命令级 `--help`**：`oso <subcommand> --help` 打印说明后 `exit 0`，在产生任何副作用之前短路（例如 `oso install-shims --help` 不再真的去装垫片）。
- **多分支 base 支持**：`ensure-worktree` 把当前分支记入注册表的 `baseBranch`，`/opsx-propose`、`/opsx-finish`、`/opsx-ff`、`/opsx-new`、`/opsx-continue` 不再假设 `main`；`/opsx-finish` 优先从注册表读取基础分支，读不到时询问用户而非默认为 `main`。

### Changed

- **升级可见性**：`oso init` 覆盖已有文件时输出「已更新：<相对路径>」，内容未变则不输出；新建文件仍输出 `✓ <path>`。升级因此可审计。
- **`BROWN_OVERRIDE_COMMANDS` / `BROWN_OVERRIDE_SKILLS` / `BROWN_OVERRIDE_OPENSPEC` 三档开关保留**，仅「未设置」这一档的默认从「保留」改为「覆盖」（显式 `no` 仍然生效）。
- **帮助与报错里的命令示例统一为 `oso ...`**：长命令 `openspec-superpowers-opencode` 继续可用，解析路径不变。
- **垫片安装失败不再中止 `oso init`**：跳过该步、走完 8/8、仍以 exit 0 结束，结尾输出独立提示块，含失败原因、实际 binDir 与按平台/权限区分的可照抄命令（Unix 系统 npm 需 `sudo oso install-shims`，nvm/用户级 prefix 无需 sudo，Windows 需管理员权限或 `gsudo`）。
- **垫片写入改为原子替换**：先写同目录临时文件再 `rename` 覆盖，避免「unlink 成功、write 失败」导致用户的 `openspec` 命令消失；权限不足时不再静默跳过。
- **`/opsx-finish` 的测试命令按项目自带入口分派**：优先 `makefile test:` → CI 显式命令 → 项目文档，候选冲突或疑似子集时询问用户；失败先甄别环境类问题，语言默认命令仅作兜底。
- **包内实现迁移为 TypeScript + ESM**（`lib/` → `dist/`，入口仍为 `oso` / `openspec-superpowers-opencode`），构建产物不再入库，改由 `prepack` 在打包前现编。
- **模板 `AGENTS.md` 的「项目文档参考」改为「文档命名与位置约定」**：明确该节只回答「这类文档该叫什么、放在哪里」，**不代表当前存在也不代表缺失**，并显式禁止因路径不存在而创建目录或报告缺口。另在托管区块（marker）之外新增「文档参考」一节，供项目登记**实际存在**的文档及其作用——新建项目时只写入空标题与表头，`oso init` 不填写任何条目，升级时也不覆盖该节。
- **`/opsx-ff` 可从任意状态补完 artifacts**：再次执行时若 change 已存在则跳过创建、只补齐未完成的 artifacts，全部完成时不产生空提交；`/opsx-propose` 与 `/opsx-new` 在名字已被占用时主动中止并给出继续方式（`/opsx-continue` 逐个 / `/opsx-ff` 一次补齐）。
- **`verify` 流程的两处记录收紧**：`retrospective` 的 PRECHECK 改为必须命中 `✅ PASS` 或 `⚠️ PASS WITH WARNINGS`——`verify.md` 缺 `## Overall Decision` 时不再视为通过，需先跑 `/opsx-verify`。`verify.md` 新增「Test Evidence」一节，要求记录测试计数、`run at: <commit-sha>` 与命令；`run at` 之后若触及 `src/`、`test/`、`template/`、`scripts/`、`assets/`、`package.json`，必须重跑或显式声明无行为改动。
- **`/opsx-apply` 遇到小问题不再中断整轮执行**：以前模型碰到能自行判断的偏差就停下来问你；现在会先记一条裁决（写进 `tasks.md` 的 `## Decisions`）再继续，只在确实无法继续的四种情况下停。做完后翻 `## Decisions`，就能看到它替你做过的每个决定。
- **`tasks.md` 收尾会多出四节，用来留证据**：`## Decisions`（裁决）、`## Deferred`（不阻塞的小问题）、`## Unverified`（没真正执行的验收）、`## Verification`（跑过的命令、结果与**数值退出码**）。这些以前只存在于对话里，change 归档后就查不到；现在随 change 一起归档，事后能复核当时到底跑没跑。
- **每个 task 做完就单独提交一次**：以前 `tasks.md` 的勾选攒到最后一起提交，中途工作区一直是脏的，下一次派发时分不清哪些改动是谁的；现在每勾完一个 task 就提交一次，并且派发前要求工作区干净。
- **`/opsx-apply` 不会再「卡住不动」**：子任务完成时的通知里不带结果正文，以前控制方会一直干等，整轮 apply 就停在那里；现在要求主动取回结果。
- **`plan.md` 写出来的任务，就是 apply 实际派发的单位**：以前 plan 把一个任务拆成好几个「2–5 分钟的小步骤」，apply 却按小步骤逐个派发和审查，中间那些步骤没有代码改动可审，「逐任务审查」形同虚设。现在两边统一：一个 task = 一次派发 = 一次提交 = 一次审查。
- **只做验证、不产生代码的任务不再被派发**：plan 现在要为每个任务声明它覆盖哪些验收点；一个任务如果只包含「跑一下看看」，不会被派给实现者——那类任务没有代码产出，审不出任何东西。
- **`/opsx-propose` 不再顺手生成 `verify` / `retrospective`**：以前会把它们写成空壳文件，导致 `openspec status` 显示「全部完成」，其实实现和验收都还没做；现在只生成 apply 阶段真正需要的 artifact。
- **`design.md` 也纳入 apply 可修范围，但只许改「写错了」**：以前发现设计文档与代码矛盾时，实现者无权改，只能记一笔 `Deferred`，而 finish 流程里没有「处理 Deferred」这一步，错误就随 change 归档了。现在允许改事实性错误（版本号、命令写法等），但**不允许**改取舍、理由与范围边界；实现违背了设计决策时，正确做法是记下来，而不是把设计改成跟代码一致。
- **retrospective 的「经验转正」终于有地方可去**：§6 原先让人把经验搬进 `~/.claude/memory/`，而这个目录在 OpenCode 下不存在——6 个 cycle 攒下 21 条候选，一条都没转正。现在给出了映射：`memory` → `~/.config/opencode/AGENTS.md`，`CLAUDE.md` → 项目根 `AGENTS.md` 的非托管区，`schema` / `skill` / `one-off` 同名。**转不转正仍由你决定，AI 不会自己往这些文件里写。**
- **`oso init` 的每个提问都会显示 `(y/N)` 与已接受的答案**：以前只打裸问题，空回车等于「否」得靠猜。
- **生成到你项目里的 artifact 模板改为简体中文**：以前 `schema.yaml` 与模板是繁体、命令文件是简体，同义不同形，逐句对照很费劲。

### Removed

- `install` 生命周期脚本（`scripts/shims-installer.mjs`）——它是 npm 12 下静默失效、且迫使 `dist/` 入库的根源。
- `dist/` 的 git 跟踪（产物由 `npm run build` / `prepack` 现编，tarball 仍包含 `dist/`）。
- 文档中「需要 `--allow-scripts`」的表述。

### Fixed

- **老项目重跑 `oso init` 时 `openspec/` 产品资产被整体跳过**（BUG021）：已有 `openspec/config.yaml` 且 `openspec/schemas/` 为空的项目不再 7/8 报 `Schema not found` 并 exit 1；`openspec/changes/**` 与 `openspec/specs/**` 仍永久保护。
- **老项目升级时命令文件不更新**（BUG022）：`.opencode/commands/` 与 `.opencode/skills/` 已存在时不再默认保留，1.1.1 → 1.1.2 的命令层改动能送到存量用户；模板中不存在、manifest 未记录的用户自建命令不会被删除。
- **棕地 init 整文件覆盖受管根文件**（BUG001）：`.gitignore`、`AGENTS.md`、`.gitattributes`、`.editorconfig` 只替换 marker 区块，用户原有行零删除。
- **回答覆盖后受管区块未替换、模板占位符残留**（BUG002）：落盘文件不再包含 `{{SUPERPOWERS_BASE_PATH}}`，渲染故障会显式失败而不是静默成功。
- **`openspec/` 不存在时仍询问「覆盖」**（BUG003）：缺 `openspec/config.yaml` 且 `openspec/schemas/` 为空时不再询问，直接部署。
- **`npm 12` 跳过 install 脚本导致垫片静默失效**（BUG004）：`oso init` 自检 `openspec` 垫片并尝试自动修复。
- **二次 `oso init` 的 8/8 必然失败**（BUG005）：部署后验证会临时注册 change 并在结束时清理，注册表无残留。
- **从未用过 OSO 的棕地项目不部署 `.opencode/commands/`**（BUG006）。
- **无匹配 Superpowers 版本时静默回退到 v5 清单**（BUG012）：改为按 major 精确匹配，超出支持范围时明确报「不支持」，绝不跨 major 复用清单。
- **`skills.lock.v6.json` 只匹配 v6.1.1，v6.2+ 报假 hash 警告**（BUG013）：清单刷新到 Superpowers v6.4.2。
- **`ensure-worktree` 在 linked worktree 内不幂等，且会删除已 checkout 的分支**（BUG020）：重复执行不再报错，也不再无条件 `git branch -D`。
- **`ensure-worktree` 把普通目录误判为「worktree 已存在」**（BUG023）：空目录 / 非空目录 / 文件不再被当作已有 worktree；空目录清理后创建真 worktree，非空目录与文件非 0 退出且零删改。
- **worktree 移除后重跑时丢失已有提交**（BUG024）：会挂回已存在的 `feature/<name>` 分支并保留 commit SHA，不再 `git branch -D` 删除含提交的分支。
- **登记仍在但目录被手工删除时 `ensure-worktree` 空跑**（BUG025）：先 `git worktree prune` 再重建，不再误报「分支正被检出」。
- **worktree 处于错误分支或分支被其他 worktree 占用时静默通过**（BUG026）：错误分支非 0 退出并打印实际分支；分支被占用时中止并点名占用路径。
- **测试收尾的全局垫片恢复兜底形同虚设**（GAP008）：按三条证据（连续 ≥5 次 `npm test`、`installShims()` 测试隔离审计、恢复点 no-op 日志）移除 `scripts/run-tests.mjs` 的恢复兜底，改由测试隔离 + 全局 bin 守卫保证不污染。
- **OPSX 命令在 worktree 未就位时继续执行**（GAP010）：`/opsx-propose`、`/opsx-ff`、`/opsx-new` 在 worktree 就位后先做 `cd` 失败分支与两项只读校验（`git rev-parse --show-prefix` 为空、分支 == `feature/<name>`），复制重试上限 1 次。
- **verify PRECHECK 的提交基准写死 `origin/main`**（GAP011）：改为从 `openspec list --json` 读取 `baseBranch`，缺失时回退 `origin/main` 并在 `verify.md` §5 标注。
- **CLI 经符号链接路径调用时静默不执行**（BUG028）：`oso` / `openspec-superpowers-opencode` 的入口判断原先直接比较 `import.meta.url` 与 `process.argv[1]` 拼出的 URL，路径中存在符号链接时不等，进程以 0 退出且零输出。现已用解析后的真实路径兜底，覆盖 macOS tmpdir（`/var` → `/private/var`）、`npm link`、pnpm 与容器挂载等场景。
- **前置命令缺失时 `oso init` 抛出崩栈**（BUG029）：`spawnSync` 的 `ENOENT` 不再逃逸为未捕获异常，改为按退出码 127 走正常前置检查，输出可读的「缺少哪个命令」。
- **测试数量和计划里写的不一致时，必须查清而不能一句「能解释」带过**：以前差额可以一句话结案，写错的数字就永久留在归档的 `plan.md` 里。现在要求把差额对到具体用例名上；对不上就说明计划写错了，改计划并独立提交。
- **给实现者的任务说明改为每次派发前现生成**：以前一批任务的说明在开头一次生成、后面反复复用，`plan.md` 一改它们就过期，实现者按废弃的指令做事。
- **`verify.md` §5 的「提交范围」不再是没定义的占位符**：以前这一栏从未规定填什么，归档的 `verify.md` 里内容不可预测；现在与 PRECHECK 使用同一个区间。
- **pre-flight 的脚本检查不再漏掉内部脚本**：有些脚本不在上游文档里列出、却被入口脚本调用（如 7.0.2 的 `sdd-repo`），以前会漏检，缺失时只在运行时崩；现在 pre-flight 就报错。

### Internal

- elevated 套件（含 `lifecycle-e2e`：`npm pack` → 本地安装 → `oso init` → registry → reset）在 Unix 与 CI 上真实执行，不再恒为 `SKIPPED`（GAP005）；这是发布 tarball 可装可跑的唯一自动证据。
- 删除 V2 迁移遗留的一次性验收测试 `test/imp16-tarball-equivalence.test.js`，其独有断言迁入 CI 的 tarball 内容检查。
- CI 增加两条发布守卫：`dist/` 不得被 git 跟踪、构建后工作区必须干净。
- CI 固定 `@fission-ai/openspec@1.16.0`：该 CLI 的人类可读输出在 minor 版本间会变（1.4.0 把 `(schema: X)` 改成独立的 `Schema: X` 行），不钉版本会让 CI 随上游发版变红。
- `lifecycle-e2e` 不再依赖宿主预装 `opencode`、Superpowers 或 git identity：缺失时自备 stub / fixture，且在失败信息中一并输出 `status`、`signal`、`spawnError` 与输出尾部（GAP014）。
