# 发布流程（RELEASING.md）

> 定位：**发布体系的单一事实来源**。凡「怎么发一个版本」的规则写在这里，与 [`testing.md`](testing.md)（测试体系）对称。
>
> 适用范围：本仓库（`@moyaspace/openspec-superpowers-opencode`）的所有版本发布。V1 线（`release/1.1`）与 V2 线（`main`）共用本流程，仅分支与版本号不同。
>
> 不写进本文件的内容：**某一次发布的实例数据**（版本号、CHANGELOG 条目、提交区间、验收结果）由当次 Sprint 任务的开工命令与 `openspec/changes/archive/` 提供。本文件只写「换个版本依然成立」的规则。
>
> 本文件**不进入 npm 包**（`package.json` 的 `files` 只列 `docs/QUICKSTART.md`），这是刻意的：发布流程属维护者文档，不占用户包体积。

---

## 0. 全景

```text
0 发布前核验 ──► 1 bump 版本号 ──► 2 CHANGELOG ──► 3 全量测试
                                                        │
                                                        ▼
      4a 打包 ──► 4b CI 三平台 ──► 4c 人工跨平台
                                      │
                                      ▼
      5 git tag ──► 6 推送分支（两远端） ──► 7 推送 tag（两远端）
                                                    │
                                                    ▼
      8 npm publish + dist-tag ──► 9 发布后验证 ──► 10 GitHub Release（release notes）
```

**五条不可颠倒的顺序**：

1. **tag 在验证之后**，不是之前（§5）
2. **CI 与人工跨平台在 publish 之前**，不是之后（§4b / §4c）
3. **tag 跟「发布提交」走**——发布提交是 bump 版本号与 `CHANGELOG` 定稿之后的最后一个提交；验证期若还有修复，修完再提交，tag 打在最终 HEAD 上（§5）
4. **release notes 在发布后验证之后**，不是之前——验证没通过就发公告，等于替一个还没确认可用的版本做宣传（§10）
5. **先推送已验证的发布分支和 tag，再发布 npm 包**，确保包开始可安装时，两个 Git 远端已有对应的发布提交和 tag（§6–§8）

---

## 1. bump 版本号

**唯一正确做法**：

```bash
npm version <ver> --no-git-tag-version
```

### 1.1. 如何决定 `<ver>`

`npm version` **不会检查改动并替你决定升哪一段**。发布者先按本次变更选择 `patch`、`minor` 或 `major`；npm 只根据选择和 `package.json` 当前版本计算新版本号，并同步 `package.json`、`package-lock.json`。本仓库保留显式提交和打 tag 的发布流程，因此命令必须带 `--no-git-tag-version`。

从当前 `1.1.2` 出发：

| 本次变更 | 选择 | 运行 | 结果 |
|---|---|---|---|
| 修复问题，用户原有用法不变 | `patch` | `npm version patch --no-git-tag-version` | `1.1.3` |
| 增加功能，旧用法仍可继续 | `minor` | `npm version minor --no-git-tag-version` | `1.2.0` |
| 改动会让旧用法失效或要求用户迁移 | `major` | `npm version major --no-git-tag-version` | `2.0.0` |

判断时先问：**用户升级后，原有命令、配置和受支持的运行环境能否继续照常工作？**能且只是修复问题，选 `patch`；能且增加了新能力，选 `minor`；不能，选 `major`。提高最低 Node.js 版本、删除已有命令、改变重要默认行为，都要按可能破坏兼容性处理。内部重构、测试或文档整理若不改变用户可见行为，不单独决定升版。

每一段都是整数，位数不固定；例如修复版可以从 `1.1.9` 增加到 `1.1.10`。发布号不要求连续，也不为填补历史空号而补发版本。

**为什么不用手改 `package.json`**：

| 能力 | `npm version` | 手改 |
|---|---|---|
| SemVer 校验（写错会被拒） | ✅ | ❌ |
| **工作区必须干净**（脏则拒绝执行） | ✅ | ❌ 只能靠人肉看 `git status` |
| 同步 `package-lock.json` 的 `version` 与**根 `packages[""]` 字段** | ✅ | ❌ 极易漏 |
| 校验 `engines` 与当前 Node 是否兼容 | ✅（可 `--force` 跳过） | ❌ |

最后一行是真实的坑：本项目 `package-lock.json` 的根节点同时含 `version`、`bin`、`hasInstallScript`、`engines` 等字段。手改只动 `version` 时，`bin` 里指向已删除目录的死路径、已退役脚本留下的 `hasInstallScript: true` 都会静默留存，直到某次 `npm install` 才暴露成无关 diff。

**为什么必须带 `--no-git-tag-version`**：

通常执行 `npm version <ver>` 时，npm 会更新版本文件，然后在**本地 Git**中自动创建一次提交和一个 tag。这只发生在本地：它不会自动把提交或 tag 推送到 GitHub，也不会自动发布到 npm。

`--no-git-tag-version` 会关闭这两个自动操作，只留下文件修改。这样本项目就能把 `package.json`、`package-lock.json` 和 `CHANGELOG.md` 一起检查并提交为一条约定式发布提交，例如 `chore(release): ...`；全部验证通过后，再创建 release tag。之后如果还要更正 `CHANGELOG.md`，应追加独立提交，不要 amend 或改写 bump 提交。

**实例命令**：

```bash
# 确认当前值，避免在已 bump 过的树上重复执行
node -p "require('./package.json').version"
npm version <ver> --no-git-tag-version
```

---

## 2. 编写 CHANGELOG

- 文件：仓库根 `CHANGELOG.md`；格式用 [Keep a Changelog](https://keepachangelog.com/)，标题形如 `## [<ver>] - YYYY-MM-DD`。
- **标题里的日期填实际发布日，不填编写日**。CHANGELOG 在 bump 阶段写、发布在验证之后，两者常隔几天；bump 时先按当时日期写，**发布前**改成当天。改日期本身要产生一个提交，而该提交会让 §5 的 tag 不在 HEAD 上——因此**顺序是：改日期 → 提交 → 打 tag**，不要把日期修正留到 tag 之后（1.1.2 就把 `2026-11-04` 带进了发布版）。
- 素材三处：**上一个 tag 到 HEAD 的全部提交**、`openspec/changes/archive/` 里本次涉及的 `proposal.md`、以及当次 Sprint 任务列出的必写条目。
- **提交范围以 bump 当刻的 HEAD 为准**，不要写死提交区间：

  ```bash
  git log <上一个tag>^{commit}..HEAD --oneline
  ```

- **行为变更必须显式成节**，不能只混在 `Fixed` 里。典型需要单列的三类：
  - **运行时要求提高**（如 `engines.node` 从 `>=16` 改成 `>=22.9.0`）——升级用户会直接装不上
  - **默认值翻转**（如环境变量开关「未设置」时的默认行为从保留改为覆盖）——存量用户不设变量就会受影响
  - **机制退役**（如生命周期脚本删除、构建产物移出版本控制）——文档与使用姿势都要跟着变
- 开发过程产物不写：重建构建产物、修测试夹具、CI 自纠、内部重构中的中间提交。
- **纯内部清理**（用户不可感知的测试删除之类）不写进 CHANGELOG，只在 `Internal` 或干脆不写。

---

## 3. 全量测试

```bash
npm test
```

- 退出码必须为 `0`；主套件与 elevated 套件都全绿。
- 本项目 `npm test` = `typecheck` → `build` → 主套件 → elevated，任一环节失败即停，且**结束时无论成败都会把全局 `openspec` 垫片恢复为正式安装版本**（见 `scripts/run-tests.mjs`）。
- 若出现 `9009`（Windows `cmd` spawn 环境类失败，非断言失败），改用等价全量入口并**在验收记录里写明偏差**：

  ```bash
  node --test --test-concurrency=1 "test/*.test.js"
  ```

- 记录当次的 `tests` / `pass` / `fail` 三个数，验收时要用。

---

## 4. 打包与验证

### 4a. 打包

```bash
npm pack
```

- 本包有 `"prepack": "npm run build"`，所以 `npm pack` 会**自动现编一次** `dist/`；打完必须复核 `git status --porcelain` 仍为空（产物由源码生成，不应产生 diff）。用 `prepack` 而非 `prepare` 是为了让包在 npm >= 11.16 上安装时零 `allowScripts` 告警（见 `openspec/specs/package-lifecycle/spec.md`）。
- 打出 `moyaspace-openspec-superpowers-opencode-<ver>.tgz`，**这是后续所有平台验证的唯一安装源**：本地 Windows、Ubuntu、macOS、以及 CI 之外的验收，全部装同一个文件，不得各平台自行构建。
- 按 `.github/workflows/ci.yml` 的 `Verify tarball contents` 清单本地核对一遍（关键文件齐全、已删文件不在包内、`package/src/` 与 `package/tsconfig.json` 不得出现）。
- `.tgz` 已被 `.gitignore` 的 `*.tgz` 排除，**不要**提交它。

### 4b. CI 三平台

- CI 触发条件：`push` / `pull_request` 到 `main` 或 `release/**`，另支持 `workflow_dispatch`；矩阵为 `ubuntu-latest` / `windows-latest` / `macos-latest`，`fail-fast: false`。
- **CI 只在 GitHub 上跑**。内网 `origin` 不触发任何 CI，所以「只推 origin」拿不到任何 CI 证据。
- 跟踪与等待：

  ```bash
  gh run list --branch <branch> --limit 1
  gh run watch <run-id>
  ```

- **三个平台必须全部 success 才能继续**，任一失败先修再重跑。
- elevated 套件的日志形态（GAP005 修复后）：
  - **ubuntu / macos**：必须是 `ELEVATED: running N elevated test file(s) ...`（不带 `via gsudo`），且不是 `SKIPPED`——这是 Unix 上真实执行过的唯一证据
  - **windows**：`... via gsudo ...`；runner 无 gsudo 时打印 `SKIPPED` 并 `exit 0` 属允许行为

### 4c. 人工跨平台验证

CI 不装 `-g`、不跑真实 OpenCode、不执行 Unix shell 垫片，所以以下必须真机跑同一份 tgz：

| 平台 | 必验项 |
|---|---|
| **Windows** | `npm i -g ./<tgz>` → `oso --version` → `oso init` 端到端；`openspec list` 垫片拦截；**棕地升级**（已装旧版的项目重跑 init）；确认安装过程**无 `install scripts blocked` 警告** |
| **Ubuntu**（真机 / VM / 容器，**不得用 WSL 替代**） | `sudo npm i -g ./<tgz>` 的权限路径；系统 npm 下无法写系统 bin 目录时**必须明确提示 `sudo oso install-shims`，不得静默失效**；shell 垫片真实执行与 `openspec list` 合并输出；端到端；棕地升级 |
| **macOS** | 同 Ubuntu，另加 BSD 工具链差异（`sed` / `tar` / `grep`） |

- **最小可接受：Windows + Ubuntu 真机通过**。macOS 无环境时，必须以 CI 的 `macos-latest` 全绿 + **显式记录「未真机验证」** 作为已知缺口，**不得默认视为通过**。
- **棕地升级验证不可省略**：只验「全新环境」是 greenfield，正好绕开升级路径上的缺陷（BUG021 / BUG022 就是这么漏掉的）。

---

## 5. 打 git tag

**位置：必须在 §4b 与 §4c 全部通过之后。** tag 的语义是「这个提交已验证、就是 `<ver>`」，打在未验证的快照上等于造假。

```bash
git tag -a v<ver> -m "<ver>"
```

- **必须用 annotated tag（`-a`）**。本仓库从 `v1.0.6` 起全部是 annotated；更早的 `v1.0.1`–`v1.0.5` 是 lightweight，属历史遗留，不要沿用。
- **tag 必须打在「发布提交」上**——发布提交 = 版本号 bump 与 `CHANGELOG` 定稿之后的那个提交，也就是 `npm pack` / `npm publish` 所依据的树（正常就是 HEAD）。
- **「bump 提交」不等于「发布提交」**：bump 之后仍可能因为验证期的修复而追加提交（模板、文档、命令层都算）。tag 跟 HEAD 走，不跟 bump 走——tag 的语义是「这棵树已验证」，而不是「版本号在哪次改动里」。
- 若 §4 期间发现要修的问题：修完提交，让发布提交成为新的 HEAD，再打 tag。**不要**在旧提交上补打，也**不要**为此重写历史去把 bump 挪到最后。
- 确认 tag 指向正确：

  ```bash
  git describe --tags --exact-match HEAD            # 必须有输出：tag 就在 HEAD 上
  git show v<ver>:package.json | grep '"version"'   # 应为 "<ver>"
  ```

- **tag 是指向提交的引用，不是提交对象本身**：本地 tag 可删除重建；推送后的 tag 在远端权限允许时也可删除，但已获取该 tag 的本地仓库不会自动同步删除。因此已公开 tag 应按不可变处理，详见附 A。

**发布之后的提交：tag 不移动。**

tag 记录的是「**交付了什么**」，不是「分支走到哪了」。发布完成后再提交的文档、流程、测试注释等修正，照常提交并推送，tag 保持在原处——**不要**为「让 tag 回到 HEAD」而移动或重打 tag。

由此产生两个预期现象，都不构成问题：

- `git describe --tags --exact-match HEAD` **不再成立**（HEAD 已经在 tag 之后）。它只在发布当刻用于确认「tag 就在 HEAD 上」，之后不必再跑。
- 分支 HEAD 领先 tag 若干个提交。判断「发出去的到底是什么」时**看 tag 指向的树**，不看分支 HEAD：

  ```bash
  git show v<ver>:package.json | grep '"version"'   # 该 tag 的版本号
  git diff v<ver> HEAD --stat                       # 发布后又改了什么（应不含 dist/ template/ assets/）
  ```

**唯一例外**：若发布后发现了会让**包内容**不同于 tag 的问题（`src/` / `template/` / `assets/` / `docs/QUICKSTART.md` / `package.json`），那不是「发布后修正」，而是**发了坏版本**——按附 A 处理，别无他法（同版本号不可重发，只能发补丁版本）。

---

## 6. 提交并推送分支

```bash
git add package.json package-lock.json CHANGELOG.md
git status --porcelain                    # 只应有这三项
git commit -m "chore(release): bump to <ver> and add CHANGELOG"
```

推送**两个远端**，顺序与参数：

```bash
git push -u origin <branch>      # 首次推送该分支时 -u 建立 upstream
git push github <branch>
```

- **两个都推**：内网 `origin` 保有分支，GitHub 触发 CI。只推其一都会让某条验收无从取证。
- 推送后核对三处指向同一提交：

  ```bash
  git rev-parse HEAD
  git rev-parse origin/<branch>
  git rev-parse github/<branch>
  ```

- 若分支已有 upstream，`-u` 可省；但内网仓库是主仓，保留 upstream 有意义。

---

## 7. 推送 tag

```bash
git push origin v<ver>
git push github v<ver>
```

- **两个远端都要推**。本仓库既有惯例：`v1.0.1`–`v1.1.1` 的全部 tag 在 `origin` 与 `github` 上都存在。
- 校验（**必须带 `refs/tags/v<ver>*` 通配**）：

  ```bash
  git ls-remote --tags origin "refs/tags/v<ver>*"
  git ls-remote --tags github "refs/tags/v<ver>*"
  ```

  输出应包含两行——`refs/tags/v<ver>`（tag 对象本身）与 `refs/tags/v<ver>^{}`（tag 指向的提交）。**只出现一行说明是 lightweight tag，打错了。**

  > **不要写成 `git ls-remote --tags origin v<ver>`**：用具体名字当过滤模式时，git 按名字精确匹配，会把 `v<ver>^{}` 这一行滤掉，于是 annotated tag 看起来也只有一行——按上一条判据会误判成 lightweight 并白白重打一次 tag（1.1.2 发布时实际踩到）。

---

## 8. npm publish 与 dist-tag

只有发布分支和 annotated tag 都已推送并核验，才发布 npm 包：

```bash
npm publish
npm dist-tag add @moyaspace/openspec-superpowers-opencode@<ver> <tag>
npm view @moyaspace/openspec-superpowers-opencode dist-tags
```

- **dist-tag 名 MUST NOT 能被解析成 SemVer range**，否则 registry 直接拒绝。`v1`、`v1.x`、`v1.4`、`1`、`1.1` 都会被拒；应选择 `legacy`、`lts`、`stable`、`v1-lts`、`release-1` 等名称。
- **`npm dist-tag` 与 `git tag` 是两回事**：Git tag 定位源码快照，npm dist-tag 决定 `npm i pkg@<tag>` 安装哪个版本；两者不能互相替代。
- 未指定 `--tag` 时，`npm publish` 默认使用 npm 配置的 `tag`（通常为 `latest`）；成功发布后，registry 会把该 dist-tag 指向本次版本。因此普通稳定版发布通常不需要再手动执行 `npm dist-tag add`。若命令使用了 `--tag <tag>`，或 `npm config get tag` 显示的配置不是 `latest`，则发布不会按预期更新 `latest`；是否为维护线另设长期 dist-tag 由发布者决定。
- **发布后确认 `latest` 确实指向本次版本**，不要仅凭 `npm publish` 成功推断：

  ```bash
  npm view @moyaspace/openspec-superpowers-opencode@<ver> version
  npm view @moyaspace/openspec-superpowers-opencode dist-tags
  ```

  第一条应输出 `<ver>`，第二条中的 `latest` 也必须为 `<ver>`。若目标版本已发布但 `latest` 仍指向旧版，再执行 `npm dist-tag add @moyaspace/openspec-superpowers-opencode@<ver> latest`，随后重跑第二条确认；不要在核验前重复发布同一版本。
- **删除 dist-tag 只能走 CLI**（`npm dist-tag rm <pkg> <tag>`）；不要用试错方式探测名称，成功添加会立即修改 registry。
- **发布前最后一道自检**（版本号、分支、tag 三者一致）：

  ```bash
  node -p "require('./package.json').version"
  git rev-parse --abbrev-ref HEAD
  git describe --tags --exact-match HEAD
  ```

- 含凭据与发布动作的步骤**由仓库所有者执行**，不由 AI 代做。

---

## 9. 发布后验证

- **全新环境**：干净目录 `npm i -g @moyaspace/openspec-superpowers-opencode@<ver>` → `oso --version` → `oso init` 端到端可用。
- **棕地升级**：构造「已装上一个版本」的项目（旧命令文件 + `openspec/config.yaml` + `.opencode/install-manifest.json`），重跑 `oso init` → 变更的命令与模板逐字一致、部署后验证通过、exit 0。
- **版本写入正确**：`oso init` 落盘的版本是 `<ver>`，模板中不含 `@latest` 之类浮动引用。
- **dist-tag 正确**：按 §8 对比已发布的 `<ver>` 与 `npm view ... dist-tags`；`latest` 必须指向 `<ver>`，若另设了维护线 tag，该 tag 也指向预期版本。不一致时只修正 dist-tag 并复核，不重复发布同一版本。
- 发布后若发现缺陷：**不要试图用同一个版本号重发**（见附 A）。

---

## 10. GitHub Release（release notes）

**位置：§9 发布后验证通过之后**（见 §0 第 4 条顺序约束）。

**release notes 不进代码库。** 它属于「某个 tag」，不属于某个提交：写在 GitHub Release 页面，仓库里只有 `CHANGELOG.md`。本项目 `v1.0.5`–`v1.1.1` 六个 Release 全部如此，没有 `RELEASE_NOTES.md` 之类文件。

**正文先落成私有仓文件再发布**，便于评审与留存：

```text
local/docs/YYYY-MM-DD-release-notes-<ver>.md
```

`local/` 被主仓 `.gitignore` 排除、由私有仓单独跟踪，因此这份草稿不会进 npm 包，也不污染主仓历史。

**与 CHANGELOG 的分工**：

| | `CHANGELOG.md` | release notes |
|---|---|---|
| 覆盖 | 所有版本累积 | 只有这一版 |
| 读者 | 已装、要升级的人 | 路过的人、搜索引擎 |
| 颗粒度 | 每条一个事实 | 合并同类，突出 3–5 条 |
| 生命周期 | 永久 | 一版一份，发布后不改 |

**MUST NOT 直接把 CHANGELOG 贴上去，更 MUST NOT 贴 commit 列表**——`v1.1.1` 的正文后半段就是 commit 列表，读者看不出重点。

**正文结构**（三节足够）：

```markdown
# <ver>

## 升级前必读
不知道就会踩坑的事：运行时要求变化、默认值翻转、机制退役。

## 亮点
3–5 条，每条一句话说清「用户得到什么」。

## 完整变更
指向 CHANGELOG 的链接。
```

**创建**：

```bash
gh release create v<ver> --title "<ver>" --notes-file local/docs/YYYY-MM-DD-release-notes-<ver>.md
```

- **不要用 `--generate-notes`**：它按 PR / commit 自动生成，口径与 §2 已定稿的 CHANGELOG 不一致，还会把内部提交（`test(...)`、`docs(...)`、探针修正）当成亮点暴露。
- 发布后核对：`gh release view v<ver> --json body` 与私有仓那份文件逐字一致。

---

## 附 A. 失败与回滚

| 场景 | 做法 | 注意 |
|---|---|---|
| tag 打错（还在本地） | `git tag -d v<ver>` 后重打 | 成本≈0 |
| tag 已推送，但 npm 尚未发布 | 先确认没有外部消费者，再分别删除两个远端的 tag；修正并重新验证发布提交后重打、推送 tag | 远端 tag 在权限允许时可删除，但已 fetch 的本地副本不会自动删除；如果 tag 已被外部使用，保留旧 tag 并改用新版本号 |
| npm 已发布，之后发现 tag 或包内容有误 | 保留已公开的 tag 和版本，发布修复版本；必要时对错误版本执行 `npm deprecate` | 不移动或删除已公开 tag，不复用已发布版本号；同版本号不可重发 |
| 分支推错（推到了错误的远端/分支） | 先确认没有 CI 消费方，再删远端分支 | 已触发的 CI run 无法撤销记录 |
| npm 已 publish 但发现严重问题 | 尽快发布补丁版本并 deprecate 有问题的版本；紧急情况下按 npm unpublish 规则评估是否撤下 | 即使撤下 npm 包，也不移动或删除 Git tag，且同一个版本号不可复用 |
| dist-tag 指错 | `npm dist-tag add <pkg>@<旧版本> <tag>` 指回去 | dist-tag 可反复覆盖，无副作用。**改不了 `/@` 部分**——tag 名本身不合法时（如 `v1`）只能换名，见 §8 |
| 发布后发现只是文档错 | 发补丁版本修；**不要**为了改 README 而 unpublish | npm 页面渲染的是 tarball 内的 README |

tag 已推送但 npm 尚未发布时，只有确认没有外部消费者后才删除并重打。分别删除远端和本地引用：

```bash
git push origin :refs/tags/v<ver>
git push github :refs/tags/v<ver>
git tag -d v<ver>
```

修正发布提交并重新完成验证后，再创建 annotated tag 并推送。若 tag 已被外部使用，就保留旧 tag、改用新版本号；npm 已发布后也按上表保留公开 tag，不移动或删除。

**紧急路径**（凭据泄露 / 账号被接管）：轮换 npm token、检查 `npm owner ls`、对受影响版本 `npm deprecate` 并在 GitHub 发安全公告。凭据本身**绝不写进本文件或任何仓库文件**。

---

## 附 B. 常见陷阱

1. **手改 `package.json` 的 version** → SemVer 未校验、worktree 未校验、lockfile 根字段不同步。改完 `git diff` 看着很干净，问题留到下一次 `npm install` 才炸。
2. **提前打 tag** → tag 语义是「已验证」。提前打，等于用一个不可回收的标记担保一件还没发生的事。
3. **只推 `origin`** → 拿不到 CI 证据；只推 `github` → 内网主仓缺分支。两个都要推。
4. **把 tarball 内 README 忘掉** → npm 页面渲染的是包内 README，不是仓库 README。文档修正必须在 `npm pack` **之前**完成，否则发出去就是错的，只能靠发补丁版本修。
5. **认为 `npm dist-tag` 等于 `git tag`** → 前者决定安装解析，后者定位源码；缺任一个都会让「这次发布了什么」无法追溯。
6. **把实例数据写进本文件** → 版本号、提交区间、当次验收结论属于 Sprint 任务；写进来就会与文档一起漂移。
7. **改了发布流水线却不更新本文件** → 描述去年流程的 runbook 比没有更糟（它会误导）。每次改 `ci.yml` 的发布相关步骤、改 `package.json` 的 `scripts`/`files`/`bin`、改远端布局时，**同步改这里**。
8. **把 release notes 写进代码库，或直接把 CHANGELOG / commit 列表贴上去** → 前者让公告跟着 tag 一起漂移、还会被打进 npm 包；后者读者看不出重点（`v1.1.1` 的正文就是贴的 commit）。见 §10。

---

> 变更记录：本文件由 1.1.2 发布期补齐（此前发布流程只存在于 Sprint 任务与执行者记忆中，5 个历史 tag 均无成文依据）。
