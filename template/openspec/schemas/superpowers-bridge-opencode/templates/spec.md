<!--
Delta spec template for a change.

此模板示范 4 种 delta section，按实际需要取用：
- ADDED / MODIFIED / REMOVED / RENAMED
档名与位置：openspec/changes/<change-name>/specs/<capability>/spec.md
（`<capability>` 对齐 openspec/specs/<capability>/ 目录名）

格式硬规则（OpenSpec 会 validate）：
- Requirement 句子 MUST 含 `SHALL` 或 `MUST`
- 每个 Requirement MUST 至少有一个 `#### Scenario:`
- Scenario MUST 用 level-4 (`####`)，level-3 或 bullet 会 silent fail

Purpose 条件规则：
- **main spec** 是 `openspec/specs/<capability>/spec.md`；**delta spec** 是 `openspec/changes/<change>/specs/<capability>/spec.md`。
- 对照 proposal 的 `New Capabilities` 与 `Modified Capabilities`，并检查 main spec 是否存在，以判定 capability 是新建还是已有。
- 新 capability 的 delta 应在 `## ADDED Requirements` 前包含具体的 `## Purpose`，说明 capability 提供什么及其用途。建议根据 proposal 和 requirements 写 1–2 句、约 50 字符或更多，作为完整性参考，不是工作流门槛；不要求计算非空白字符数。缺少可用的 Purpose 属于 warning，不会阻塞流程；原生 archive 可能因此写入 `TBD` 占位内容。Purpose 中应避免留下表示尚未完成的占位内容，例如单独用 `TBD` 或 `TODO` 代替说明。
- 已有 capability 的 Purpose 由 main spec 负责。delta 应省略 `## Purpose`；delta 中的 Purpose 不会用于更新 main spec，但存在时只产生 warning，不会阻塞完成。
- 结构和占位内容检查只能发现缺失或未完成的内容，不能证明 Purpose 在语义上正确；这些规则不验证语义正确性，仍需结合上下文 review。
-->

## ADDED Requirements

<!-- 新增行为。列出本 change 要加到 capability 的新 Requirement。 -->

### Requirement: <!-- requirement name -->
<!-- requirement text — 须含 SHALL 或 MUST -->

#### Scenario: <!-- scenario name -->
- **WHEN** <!-- condition -->
- **THEN** <!-- expected outcome -->

---

## MODIFIED Requirements

<!--
修改既有 Requirement。**MUST 使用与 openspec/specs/<capability>/spec.md
完全相同的 normalized header**（trim 后 case-sensitive 比对），否则 archive
时的 delta apply 会因找不到对应 requirement 而失败。

**MUST 贴出修改后的完整内容**（不是只写 diff），因为 OpenSpec archive
是用全文替换的方式 apply MODIFIED。
-->

### Requirement: <!-- 与既有 spec 中相同的 header -->
<!-- 修改后的完整 requirement text — 含 SHALL 或 MUST -->

#### Scenario: <!-- scenario name（可新增、可修改） -->
- **WHEN** <!-- condition -->
- **THEN** <!-- expected outcome -->

---

## REMOVED Requirements

<!--
删除既有 Requirement。MUST 包含 Reason 与 Migration 说明，让 reviewer
理解为何废除以及既有引用方该怎么迁移。
-->

### Requirement: <!-- 要删除的 header，与既有 spec 完全相同 -->

**Reason**: <!-- 为何废除 -->

**Migration**: <!-- 既有呼叫方/依赖方应如何调整 -->

---

## RENAMED Requirements

<!--
重新命名 Requirement header。格式固定：FROM / TO 用 code-fence header。
若名称变更 + 内容变更，**同时**在 RENAMED 列出名字变更，并在 MODIFIED
用**新的** header 再写一份完整内容。

archive 时 apply 顺序：RENAMED → REMOVED → MODIFIED → ADDED
-->

- FROM: `### Requirement: <Old Name>`
- TO: `### Requirement: <New Name>`
