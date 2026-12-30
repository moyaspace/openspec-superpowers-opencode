import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const TEMPLATE_DIR = path.join(__dirname, '..', 'template');
const COMMANDS_DIR = path.join(TEMPLATE_DIR, '.opencode', 'commands');

// The lifecycle commands that must be base-branch agnostic.
const BASE_AWARE_COMMANDS = [
    'opsx-propose.md',
    'opsx-finish.md',
    'opsx-ff.md',
    'opsx-new.md',
    'opsx-continue.md',
    'opsx-apply.md',
];

const BASE_READ_COMMAND = 'git rev-parse --abbrev-ref HEAD';
// Matches `main` as a standalone word, but not `maintain`, `domain`, `main-branch`, etc.
const BARE_MAIN = /(?<![\w-])main(?![\w-])/;
// Operational git instruction that targets `main` (checked on backtick-stripped text).
const GIT_MAIN_OPERATION = /git\s+(?:checkout|switch|merge|rebase)\b[^\n]*(?<![\w-])main(?![\w-])/;

function readCommand(file) {
    const fullPath = path.join(COMMANDS_DIR, file);
    assert.ok(fs.existsSync(fullPath), `missing template command file: ${fullPath}`);
    return fs.readFileSync(fullPath, 'utf8');
}

// Drop inline-code spans so backticked mentions such as `main` do not count as bare tokens.
function stripInlineCode(text) {
    return text.replace(/`[^`]*`/g, '');
}

// Extract the slice between two markers, failing with the offending file name.
function sectionOf(file, content, startMarker, endMarker) {
    const start = content.indexOf(startMarker);
    assert.notEqual(
        start,
        -1,
        `${file}: expected section marker "${startMarker}" not found`,
    );
    const end = content.indexOf(endMarker, start + startMarker.length);
    assert.notEqual(
        end,
        -1,
        `${file}: expected section end marker "${endMarker}" not found after "${startMarker}"`,
    );
    return content.slice(start, end);
}

// Collect executable lines from fenced code blocks, dropping comments and blanks.
function fencedCommands(body) {
    const commands = [];
    let inFence = false;
    for (const rawLine of body.split('\n')) {
        const line = rawLine.trim();
        if (line.startsWith('```')) {
            inFence = !inFence;
            continue;
        }
        if (!inFence) {
            continue;
        }
        const command = line.replace(/\s+#.*$/, '').trim();
        if (!command || command.startsWith('#')) {
            continue;
        }
        commands.push(command);
    }
    return commands;
}

function assertBaseReadStep(file, content, startMarker, endMarker) {
    const body = sectionOf(file, content, startMarker, endMarker);
    assert.ok(
        body.includes(BASE_READ_COMMAND),
        `${file}: ${startMarker} must run \`${BASE_READ_COMMAND}\``,
    );
    assert.ok(
        body.includes('只读'),
        `${file}: ${startMarker} must be marked read-only (只读)`,
    );
    assert.ok(
        !body.includes('--base'),
        `${file}: ${startMarker} base-read step must not pass --base`,
    );
    const commands = fencedCommands(body);
    assert.deepEqual(
        commands,
        [BASE_READ_COMMAND],
        `${file}: ${startMarker} fenced commands must be exactly ["${BASE_READ_COMMAND}"], got ${JSON.stringify(commands)}`,
    );
}

function assertRegistryAddCarriesBase(file, content) {
    const line = content
        .split('\n')
        .find((candidate) => candidate.includes('registry add'));
    assert.ok(line, `${file}: missing "registry add" line`);
    assert.ok(
        line.includes('--base "<BASE_BRANCH>"'),
        `${file}: registry add must pass --base "<BASE_BRANCH>" (got: ${line.trim()})`,
    );
}

describe('managed template invariants', () => {
    for (const [file, marker] of [
        ['_AGENTS.md', '<!-- openspec-superpowers-opencode_instructions -->'],
        ['_gitignore', '# <!-- openspec-superpowers-opencode_gitignore -->'],
        ['_gitattributes', '# <!-- openspec-superpowers-opencode_gitattributes -->'],
        ['_editorconfig', '# <!-- openspec-superpowers-opencode_editorconfig -->'],
    ]) {
        it(`${file} contains exactly one managed marker pair`, () => {
            const content = fs.readFileSync(path.join(__dirname, '..', 'template', file), 'utf8');
            assert.equal(content.split(marker).length - 1, 2);
        });
    }
});

describe('opsx template commands are base-branch agnostic', () => {
    it('no command contains a bare `main` token', () => {
        // Sanity: the matcher must not flag longer identifiers.
        assert.equal(BARE_MAIN.test('maintain'), false, 'BARE_MAIN must not match "maintain"');
        assert.equal(BARE_MAIN.test('domain'), false, 'BARE_MAIN must not match "domain"');

        for (const file of BASE_AWARE_COMMANDS) {
            const stripped = stripInlineCode(readCommand(file));
            const matches = stripped.match(BARE_MAIN) || [];
            assert.equal(
                matches.length,
                0,
                `${file}: contains bare "main" token outside backticks; base handling must stay branch-agnostic`,
            );
        }
    });

    it('no command issues an operational git instruction targeting `main`', () => {
        for (const file of BASE_AWARE_COMMANDS) {
            const stripped = stripInlineCode(readCommand(file));
            const match = stripped.match(GIT_MAIN_OPERATION);
            assert.equal(
                match,
                null,
                `${file}: operational git instruction targets "main" (found: ${match && match[0].trim()})`,
            );
        }
    });

    it('opsx-propose.md reads the base read-only at 2d and registers it via --base', () => {
        const content = readCommand('opsx-propose.md');
        assertBaseReadStep('opsx-propose.md', content, '**2d. 读取基础分支', '### Step 3');
        assertRegistryAddCarriesBase('opsx-propose.md', content);
    });

    it('opsx-ff.md reads the base read-only at 2d and registers it via --base', () => {
        const content = readCommand('opsx-ff.md');
        assertBaseReadStep('opsx-ff.md', content, '**2d. 读取基础分支', '### Step 3');
        assertRegistryAddCarriesBase('opsx-ff.md', content);
    });

    it('opsx-new.md reads the base read-only at 3d and registers it via --base', () => {
        const content = readCommand('opsx-new.md');
        assertBaseReadStep('opsx-new.md', content, '**3d. 读取基础分支', '### Step 4');
        assertRegistryAddCarriesBase('opsx-new.md', content);
    });

    it('opsx-finish.md Step 6a reads the base from `openspec list --json` (baseBranch)', () => {
        const content = readCommand('opsx-finish.md');
        const step6a = sectionOf('opsx-finish.md', content, '**Step 6a:', '**Step 6b:');
        assert.ok(
            step6a.includes('openspec list --json'),
            'opsx-finish.md: Step 6a must read the base via `openspec list --json`',
        );
        assert.ok(
            step6a.includes('baseBranch'),
            'opsx-finish.md: Step 6a must consume the `baseBranch` field',
        );
        assert.equal(
            content.includes('通常是 main 或 master'),
            false,
            'opsx-finish.md: must not assume the base is "通常是 main 或 master"',
        );
        assert.equal(
            content.includes('oso-change-registry.json'),
            false,
            'opsx-finish.md: must not instruct reading oso-change-registry.json',
        );
    });

    it('opsx-finish.md keeps the portable Superpowers skill path and no machine-local paths', () => {
        const content = readCommand('opsx-finish.md');
        assert.ok(
            content.includes('{{SUPERPOWERS_BASE_PATH}}finishing-a-development-branch/SKILL.md'),
            'opsx-finish.md: must retain {{SUPERPOWERS_BASE_PATH}}finishing-a-development-branch/SKILL.md',
        );
        assert.equal(
            content.includes('C:\\Users'),
            false,
            'opsx-finish.md: must not contain a Windows machine-local path (C:\\Users)',
        );
        assert.equal(
            content.includes('/Users/'),
            false,
            'opsx-finish.md: must not contain a macOS machine-local path (/Users/)',
        );
    });

    it('opsx-new.md stays scaffold-only (no full-artifact generation)', () => {
        const content = readCommand('opsx-new.md');
        for (const forbidden of ['TodoWrite', '个 artifacts', 'Artifact Creation Guidelines']) {
            assert.equal(
                content.includes(forbidden),
                false,
                `opsx-new.md: scaffold-only command must not contain "${forbidden}"`,
            );
        }
    });

    it('template/.opencode/commands ships exactly 14 command files', () => {
        const files = fs.readdirSync(COMMANDS_DIR).filter((name) => name.endsWith('.md'));
        assert.equal(
            files.length,
            14,
            `expected 14 command markdown files in template/.opencode/commands, found ${files.length}: ${files.join(', ')}`,
        );
    });

    it('no command uses the Claude Code tool name AskUserQuestion', () => {
        const files = fs.readdirSync(COMMANDS_DIR).filter((name) => name.endsWith('.md'));
        const offenders = files.filter((name) => readCommand(name).includes('AskUserQuestion'));
        assert.deepEqual(
            offenders,
            [],
            'these template commands use the Claude Code tool name AskUserQuestion; '
                + 'OpenCode/OMO exposes the same capability as the question tool: '
                + offenders.join(', '),
        );
    });
});

describe('opsx-apply.md detects an existing worktree before creating one', () => {
    it('Step 2 starts with `git worktree list`, not `ensure-worktree`', () => {
        const content = readCommand('opsx-apply.md');
        const step2 = sectionOf('opsx-apply.md', content, '### Step 2:', '### Step 3:');
        assert.ok(
            step2.includes('git worktree list'),
            'opsx-apply.md: Step 2 must check `git worktree list` first',
        );
        const commands = fencedCommands(step2);
        assert.equal(
            commands[0],
            'git worktree list',
            `opsx-apply.md: Step 2 first fenced command must be "git worktree list", got ${JSON.stringify(commands)}`,
        );
        assert.equal(
            commands.includes('openspec-superpowers-opencode ensure-worktree <name>'),
            false,
            'opsx-apply.md: Step 2 must not list ensure-worktree as a standalone fenced first step',
        );
    });

    it('Step 2 forbids ensure-worktree when the target is already listed', () => {
        const content = readCommand('opsx-apply.md');
        const step2 = sectionOf('opsx-apply.md', content, '### Step 2:', '### Step 3:');
        assert.ok(
            /MUST NOT[^\n]*ensure-worktree/.test(step2)
                || /ensure-worktree[^\n]*MUST NOT/.test(step2),
            'opsx-apply.md: Step 2 must forbid calling ensure-worktree for an already-listed worktree',
        );
    });
});

describe('opsx-apply.md delegates the v6+ branch to upstream SDD', () => {
    it('dispatches implementers with the OmO task() syntax', () => {
        const content = readCommand('opsx-apply.md');
        assert.ok(
            content.includes('task(category='),
            'opsx-apply.md: delegation must dispatch via task(category=...',
        );
        assert.ok(
            !content.includes('category="deep"'),
            'opsx-apply.md: category must come from the tier table, not be hardcoded',
        );
        for (const tier of ['`quick`', '`deep-low`', '`ultrabrain`', '实现者档位']) {
            assert.ok(content.includes(tier), `opsx-apply.md: tier table must mention ${tier}`);
        }
    });

    it('forbids copying the [CC] Subagent syntax', () => {
        const content = readCommand('opsx-apply.md');
        assert.ok(
            content.includes('Subagent (general-purpose)'),
            'opsx-apply.md: must name the forbidden Subagent (general-purpose) syntax',
        );
        assert.ok(
            content.includes('MUST NOT 照抄'),
            'opsx-apply.md: must forbid copying that syntax (MUST NOT 照抄)',
        );
    });

    it('runs the SDD scripts through `bash "<SUPERPOWERS_BASE_PATH>..."`', () => {
        const content = readCommand('opsx-apply.md');
        assert.ok(
            content.includes('bash "{{SUPERPOWERS_BASE_PATH}}'),
            'opsx-apply.md: script invocations must use bash "{{SUPERPOWERS_BASE_PATH}}...',
        );
        for (const script of ['task-brief', 'review-package', 'sdd-workspace']) {
            assert.ok(
                content.includes(`/scripts/${script}"`),
                `opsx-apply.md: must reference scripts/${script} as a quoted bash argument`,
            );
        }
    });

    it('keeps the Step 4.5 contract sections and the v6+ delegation bodies', () => {
        const content = readCommand('opsx-apply.md');
        const step45 = content.indexOf('### Step 4.5: v6+ 委托契约');
        const step5 = content.indexOf('### Step 5: 逐任务实现');
        assert.notEqual(step45, -1, 'opsx-apply.md: missing "### Step 4.5: v6+ 委托契约"');
        assert.notEqual(step5, -1, 'opsx-apply.md: missing "### Step 5: 逐任务实现"');
        assert.ok(
            step45 < step5,
            'opsx-apply.md: Step 4.5 must precede Step 5 so the mapping is read before dispatch',
        );
        for (const section of ['bash 调用写法', 'SDD → OmO 语法映射', 'tasks.md 勾选契约']) {
            assert.ok(
                content.includes(section),
                `opsx-apply.md: Step 4.5 must keep the "${section}" section`,
            );
        }

        const step5Body = sectionOf('opsx-apply.md', content, '### Step 5', '### Step 6');
        assert.ok(
            step5Body.includes('严格按')
                && (step5Body.includes('SKILL.md') || step5Body.includes('references/batching.md')),
            'opsx-apply.md: Step 5 v6+ branch must delegate to SKILL.md (严格按 … SKILL.md) '
                + 'instead of re-implementing the task loop',
        );

        const step6Body = sectionOf('opsx-apply.md', content, '### Step 6', '### Step 7');
        assert.ok(
            step6Body.includes('不另起一套审查流程') || step6Body.includes('SKILL.md §3'),
            'opsx-apply.md: Step 6 v6+ branch must delegate the review to SKILL.md §3 '
                + '(不另起一套审查流程)',
        );
    });

    it('defines the CC / OmO abbreviations where they are first used', () => {
        const content = readCommand('opsx-apply.md');
        assert.ok(
            !content.includes('[CC]'),
            'opsx-apply.md must not use the undefined [CC] abbreviation; '
                + 'write Claude Code（下称 CC） instead',
        );
        assert.ok(
            content.includes('Claude Code（下称 CC）') && content.includes('oh-my-openagent（下称 OmO）'),
            'opsx-apply.md must define Claude Code（下称 CC） and oh-my-openagent（下称 OmO） '
                + 'before the mapping table uses them',
        );
    });

    it('keeps the v5 branch (Read items and both review steps)', () => {
        const content = readCommand('opsx-apply.md');
        for (const marker of [
            '{{SUPERPOWERS_BASE_PATH}}subagent-driven-development/spec-reviewer-prompt.md',
            '{{SUPERPOWERS_BASE_PATH}}subagent-driven-development/code-quality-reviewer-prompt.md',
            '**Superpowers v5 流程：**',
            '**Superpowers v5（两步审查）：**',
            '**Spec 审查**',
            '**代码质量审查**',
        ]) {
            assert.ok(content.includes(marker), `opsx-apply.md: v5 branch marker missing: ${marker}`);
        }
    });
});

describe('opsx-ff.md converges from any state', () => {
    it('Step 4 gates creation behind `test -d`', () => {
        const content = readCommand('opsx-ff.md');
        const step4 = sectionOf('opsx-ff.md', content, '### Step 4', '#### Step 4a');
        assert.ok(
            step4.includes('test -d openspec/changes/<name>'),
            'opsx-ff.md: Step 4 must check `test -d openspec/changes/<name>`',
        );
        const commands = fencedCommands(step4);
        assert.equal(
            commands[0],
            'test -d openspec/changes/<name>',
            `opsx-ff.md: Step 4 first fenced command must be the existence check, got ${JSON.stringify(commands)}`,
        );
    });

    it('Step 4 does not run `openspec new change` unconditionally', () => {
        const content = readCommand('opsx-ff.md');
        const step4 = sectionOf('opsx-ff.md', content, '### Step 4', '#### Step 4a');
        const commands = fencedCommands(step4);
        assert.ok(
            commands.includes('openspec new change "<name>"'),
            'opsx-ff.md: Step 4 must still create the change when missing',
        );
        assert.notEqual(
            commands[0],
            'openspec new change "<name>"',
            'opsx-ff.md: creation must be behind the existence check',
        );
        assert.ok(step4.includes('不存在'), 'opsx-ff.md: Step 4 must branch on the missing case');
    });

    it('Step 4 forbids `openspec list` and archive checks', () => {
        const content = readCommand('opsx-ff.md');
        const step4 = sectionOf('opsx-ff.md', content, '### Step 4', '#### Step 4a');
        assert.equal(
            fencedCommands(step4).some((command) => command.includes('openspec list')),
            false,
            'opsx-ff.md: Step 4 must not run `openspec list` as an existence check',
        );
        assert.equal(
            step4.includes('test -d openspec/changes/archive'),
            false,
            'opsx-ff.md: Step 4 must not test archived changes',
        );
    });

    it('Step 6 guards the commit with `git diff --cached --quiet`', () => {
        const content = readCommand('opsx-ff.md');
        const step6 = sectionOf('opsx-ff.md', content, '### Step 6', '### Output');
        assert.ok(
            step6.includes('git diff --cached --quiet'),
            'opsx-ff.md: Step 6 must skip the commit when nothing is staged',
        );
        assert.equal(
            step6.includes('git add -A && git commit'),
            false,
            'opsx-ff.md: Step 6 must not chain `git add -A && git commit`',
        );
    });

    it('Step 5 tops up only unfinished artifacts and defines the skipped count', () => {
        const content = readCommand('opsx-ff.md');
        const step5 = sectionOf('opsx-ff.md', content, '### Step 5', '### Step 6');
        assert.ok(
            step5.includes('每轮处理后重新读取'),
            'opsx-ff.md: Step 5 must re-read status after each artifact',
        );
        assert.ok(
            step5.includes('只处理 `status` 为 `"ready"` 的 artifacts'),
            'opsx-ff.md: Step 5 must drive the loop from every artifact that is `ready`',
        );
        assert.equal(
            step5.includes('`design`'),
            false,
            'opsx-ff.md: Step 5 must not exclude `design` by name — only post-apply artifacts may be excluded',
        );
        assert.ok(
            step5.includes('`requires` 链包含 `applyRequires`'),
            'opsx-ff.md: Step 5 must exclude post-apply artifacts by their `requires` chain',
        );
        assert.ok(
            step5.includes('（`verify`、`retrospective`）'),
            'opsx-ff.md: Step 5 must exclude exactly `verify` and `retrospective`, not an open-ended list',
        );
        assert.ok(
            step5.includes('`dependencies` 递归展开'),
            'opsx-ff.md: Step 5 must name the data source for the `requires` chain',
        );
        assert.ok(
            step5.includes('不含 artifact 自身'),
            'opsx-ff.md: Step 5 must exclude the artifact itself from its own `requires` chain',
        );
        assert.ok(
            step5.includes('没有可处理的 artifact 时'),
            'opsx-ff.md: Step 5 must stop only when no artifact remains processable',
        );
        assert.ok(
            step5.includes('循环直到没有可处理的 artifact'),
            'opsx-ff.md: step 5e must terminate when nothing is processable, not when applyRequires is done',
        );
        assert.ok(
            step5.includes('不得生成'),
            'opsx-ff.md: Step 5 must forbid generating post-apply artifacts',
        );
        assert.ok(
            step5.includes('不得重建'),
            'opsx-ff.md: Step 5 must forbid rebuilding already-done artifacts',
        );
        const output = sectionOf('opsx-ff.md', content, '### Output', '### Artifact Creation Guidelines');
        assert.ok(
            output.includes('本次跳过'),
            'opsx-ff.md: Output must report the skipped count',
        );
        assert.ok(
            output.includes('为 `done` 的数量'),
            'opsx-ff.md: Output must define where the skipped count comes from',
        );
        const step6 = sectionOf('opsx-ff.md', content, '### Step 6', '### Output');
        assert.ok(
            step6.includes('若 `git commit` 失败'),
            'opsx-ff.md: Step 6 must stop and report when the commit itself fails',
        );
    });
});

describe('creating commands stop on an occupied name', () => {
    it('propose Step 4 and new Step 5 both check `test -d` first', () => {
        const propose = readCommand('opsx-propose.md');
        const proposeStep4 = sectionOf('opsx-propose.md', propose, '### Step 4', '#### Step 4a');
        assert.ok(
            proposeStep4.includes('test -d openspec/changes/<name>'),
            'opsx-propose.md: Step 4 must check `test -d openspec/changes/<name>`',
        );
        assert.ok(proposeStep4.includes('/opsx-continue'), 'opsx-propose.md: must offer /opsx-continue');
        assert.ok(proposeStep4.includes('/opsx-ff'), 'opsx-propose.md: must offer /opsx-ff');
        assert.equal(
            fencedCommands(proposeStep4).some((command) => command.includes('openspec list')),
            false,
            'opsx-propose.md: Step 4 must not run `openspec list` as an existence check',
        );

        const newCmd = readCommand('opsx-new.md');
        const newStep5 = sectionOf('opsx-new.md', newCmd, '### Step 5', '#### Step 5a');
        assert.ok(
            newStep5.includes('test -d openspec/changes/<name>'),
            'opsx-new.md: Step 5 must check `test -d openspec/changes/<name>`',
        );
        assert.ok(newStep5.includes('/opsx-continue'), 'opsx-new.md: must offer /opsx-continue');
        assert.ok(newStep5.includes('/opsx-ff'), 'opsx-new.md: must offer /opsx-ff');
        assert.ok(
            newStep5.includes('失败（exit 1）→ 停下报告'),
            'opsx-new.md: Step 5 must stop and report when creation fails',
        );
        assert.ok(
            newStep5.includes('不得覆盖已有 change'),
            'opsx-new.md: Step 5 must forbid overwriting the existing change',
        );
        assert.ok(
            proposeStep4.includes('不得重试'),
            'opsx-propose.md: Step 4 creation failure must forbid retry and manual mkdir',
        );
        assert.ok(
            newStep5.includes('不得重试'),
            'opsx-new.md: Step 5 creation failure must forbid retry and manual mkdir',
        );
        assert.ok(
            proposeStep4.includes('未创建、未覆盖任何 change'),
            'opsx-propose.md: Step 4 abort must describe the side effects accurately',
        );
        assert.ok(
            newStep5.includes('未创建、未覆盖任何 change'),
            'opsx-new.md: Step 5 abort must describe the side effects accurately',
        );
        assert.ok(
            proposeStep4.includes('cd <project-root>'),
            'opsx-propose.md: Step 4 abort must return to the project root',
        );
        assert.ok(
            newStep5.includes('cd <project-root>'),
            'opsx-new.md: Step 5 abort must return to the project root',
        );
        assert.equal(
            newStep5.includes('openspec list'),
            false,
            'opsx-new.md: Step 5 must not use `openspec list` as an existence check',
        );
    });
});

describe('opsx template commands validate worktree placement before copying', () => {
    for (const [file, startMarker, endMarker] of [
        ['opsx-propose.md', '### Step 3', '### Step 4'],
        ['opsx-ff.md', '### Step 3', '### Step 4'],
        ['opsx-new.md', '### Step 4', '### Step 5'],
    ]) {
        it(`${file} ${startMarker} carries the cd guard, read-only checks, and copy retry bound`, () => {
            const content = readCommand(file);
            const body = sectionOf(file, content, startMarker, endMarker);
            for (const needle of [
                'git rev-parse --show-prefix',
                'test -z',
                'git rev-parse --abbrev-ref HEAD',
                'feature/<name>',
                'cd .worktrees/<name> ||',
                '最多重试 1 次',
            ]) {
                assert.ok(
                    body.includes(needle),
                    `${file}: ${startMarker} must contain \`${needle}\``,
                );
            }
            assert.equal(
                body.includes('pwd -P'),
                false,
                `${file}: ${startMarker} must not use \`pwd -P\` (non-portable on Windows)`,
            );
            assert.ok(
                body.indexOf('git rev-parse --show-prefix') < body.indexOf('cp -r'),
                `${file}: ${startMarker} must validate placement before copying (\`cp -r\`)`,
            );
            assert.ok(
                body.includes('exit 1'),
                `${file}: ${startMarker} must stop with \`exit 1\``,
            );
        });
    }
});

const SCHEMA_RELATIVE = path.join(
    'openspec',
    'schemas',
    'superpowers-bridge-opencode',
    'schema.yaml',
);
const TEMPLATE_SCHEMA_PATH = path.join(TEMPLATE_DIR, SCHEMA_RELATIVE);
const TEMPLATE_VERIFY_TEMPLATE_PATH = path.join(
    TEMPLATE_DIR,
    'openspec',
    'schemas',
    'superpowers-bridge-opencode',
    'templates',
    'verify.md',
);

const VERIFY_SECTION_START = '  - id: verify';
const VERIFY_SECTION_END = '  - id: retrospective';

const RETRO_SECTION_START = '  - id: retrospective';
const RETRO_SECTION_END = '\napply:';

function readVerifySection(file) {
    assert.ok(fs.existsSync(file), `missing schema file: ${file}`);
    const content = fs.readFileSync(file, 'utf8');
    return sectionOf(file, content, VERIFY_SECTION_START, VERIFY_SECTION_END);
}

function readRetrospectiveSection(file) {
    assert.ok(fs.existsSync(file), `missing schema file: ${file}`);
    const content = fs.readFileSync(file, 'utf8');
    return sectionOf(file, content, RETRO_SECTION_START, RETRO_SECTION_END);
}

function assertVerifyBaseline(file) {
    const body = readVerifySection(file);
    for (const needle of [
        'openspec list --json',
        'baseBranch',
        'git log --oneline "$baseBranch"..HEAD | wc -l',
        'baseBranch: not recorded in the change registry',
    ]) {
        assert.ok(
            body.includes(needle),
            `${file}: verify PRECHECK must contain \`${needle}\``,
        );
    }
    assert.equal(
        body.includes('git merge-base HEAD origin/main'),
        false,
        `${file}: verify PRECHECK must not use \`git merge-base HEAD origin/main\` as its primary path`,
    );
    return body;
}

describe('verify artifact derives commit evidence from the change baseBranch', () => {
    it('template schema.yaml verify PRECHECK uses baseBranch and the annotated fallback', () => {
        assertVerifyBaseline(TEMPLATE_SCHEMA_PATH);
    });
});

describe('retrospective PRECHECK requires an explicit PASS decision', () => {
    // A verify.md without `## Overall Decision` must not be read as a pass.
    // The repository's own gitignored schema copy is deliberately NOT compared
    // here: it is a deployed environment artefact, not a correctness target.
    it('template schema.yaml requires ✅ PASS or ⚠️ PASS WITH WARNINGS', () => {
        const body = readRetrospectiveSection(TEMPLATE_SCHEMA_PATH);
        assert.ok(
            body.includes("grep -qE '^- \\[x\\] (✅ PASS|⚠️ PASS WITH WARNINGS)'"),
            'retrospective PRECHECK must require an explicit PASS / PASS WITH WARNINGS line',
        );
        assert.equal(
            body.includes("! grep -q '^- \\[x\\] ❌ FAIL'"),
            false,
            'retrospective PRECHECK must not treat a missing Overall Decision as a pass',
        );
    });
});

describe('verify artifact records test evidence bound to a commit', () => {
    it('verify instruction carries the freshness check and the diff command', () => {
        const body = readVerifySection(TEMPLATE_SCHEMA_PATH);
        for (const needle of [
            'Test evidence freshness',
            'run at: <commit-sha>',
            'git diff --name-only <recorded-sha>..HEAD -- src test template scripts assets package.json',
            'no behaviour change since <sha>: <paths>',
        ]) {
            assert.ok(
                body.includes(needle),
                `verify instruction must contain \`${needle}\``,
            );
        }
    });

    it('verify.md template carries the Test Evidence section', () => {
        assert.ok(fs.existsSync(TEMPLATE_VERIFY_TEMPLATE_PATH));
        const template = fs.readFileSync(TEMPLATE_VERIFY_TEMPLATE_PATH, 'utf8');
        for (const needle of [
            '## 8. Test Evidence',
            '**run at**:',
            'git diff --name-only <recorded-sha>..HEAD -- src test template scripts assets package.json',
        ]) {
            assert.ok(
                template.includes(needle),
                `verify.md template must contain \`${needle}\``,
            );
        }
    });
});
// apply 指令的描述必须与上游版本解耦：脚本参数、references 清单、章节名都随版本变化。
// 两份副本（命令文件 + schema.yaml）各断言一次，避免只守一边。
describe('apply instructions stay version-agnostic (command file + schema)', () => {
    const applySources = () => [
        ['opsx-apply.md', readCommand('opsx-apply.md')],
        ['schema.yaml', fs.readFileSync(TEMPLATE_SCHEMA_PATH, 'utf8')],
    ];

    it('defers script arguments to each script usage instead of hardcoding them', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('usage'),
                `${file}: apply instructions must defer script arguments to each script usage`,
            );
        }
        assert.ok(
            !readCommand('opsx-apply.md').includes('<plan.md 路径>'),
            'opsx-apply.md: hardcoded <plan.md 路径> argument must be gone',
        );
        assert.ok(
            !fs.readFileSync(TEMPLATE_SCHEMA_PATH, 'utf8').includes('<plan.md 路徑>'),
            'schema.yaml: hardcoded <plan.md 路徑> argument must be gone',
        );
    });

    it('degrades when references/ is absent and stops hard-referencing its files', () => {
        for (const [file, content] of applySources()) {
            assert.ok(content.includes('references/'), `${file}: must mention references/`);
            assert.ok(
                content.includes('不存在'),
                `${file}: must describe the no-references fallback`,
            );
            assert.ok(
                !content.includes('references/preflight.md'),
                `${file}: must not hard-reference references/preflight.md`,
            );
            assert.ok(
                !content.includes('references/resuming.md'),
                `${file}: must not hard-reference references/resuming.md`,
            );
        }
    });

    it('anchors the section-name boundary at 6.2.0', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('6.2.0'),
                `${file}: must state that Setup / The Task Loop / Final Review start at 6.2.0`,
            );
        }
    });

    it('stops with a diagnosis when a required script is missing', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('STOP') && content.includes('缺失'),
                `${file}: must STOP on a missing script and report which one`,
            );
        }
    });
});

// apply 收尾必须留下可复核的证据:未勾要有原因、退出码必须是数值、证据落盘到 tasks.md 第四节、
// brief 在派发前即时生成(不做批次缓存)、数量不一致必须按用例名对号。见 GAP043 / E1' / E6 / E7 / GAP060 / GAP061。
describe('apply leaves auditable evidence (command file + schema + tasks template)', () => {
    const applySources = () => [
        ['opsx-apply.md', readCommand('opsx-apply.md')],
        ['schema.yaml', fs.readFileSync(TEMPLATE_SCHEMA_PATH, 'utf8')],
    ];
    const readTasksTemplate = () =>
        fs.readFileSync(
            path.join(
                TEMPLATE_DIR,
                'openspec',
                'schemas',
                'superpowers-bridge-opencode',
                'templates',
                'tasks.md',
            ),
            'utf8',
        );

    it('requires a numeric exit code and names the pwsh trap', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('LASTEXITCODE'),
                `${file}: must name $LASTEXITCODE so pwsh records a numeric exit code`,
            );
            assert.ok(content.includes('exit=0'), `${file}: must show a numeric exit-code example`);
        }
    });

    it('requires the fourth tasks.md section and forbids silent empty checkboxes', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('## Verification'),
                `${file}: must require the ## Verification section`,
            );
            assert.ok(content.includes('空框'), `${file}: must forbid silent empty checkboxes`);
            assert.ok(!content.includes('末尾三节'), `${file}: three-section wording must be gone`);
        }
    });

    it('ships the four sections in the tasks template', () => {
        const content = readTasksTemplate();
        for (const section of ['## Decisions', '## Deferred', '## Unverified', '## Verification']) {
            assert.ok(content.includes(section), `tasks.md template: must ship ${section}`);
        }
    });

    it('cuts the brief at dispatch time instead of caching one batch up front', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('brief MUST 在派发前即时生成'),
                `${file}: must cut the brief right before each dispatch`,
            );
            assert.ok(
                content.includes('MUST NOT 复用'),
                `${file}: must forbid reusing the brief already sitting in the workspace`,
            );
            assert.ok(
                content.includes('一次性批量生成'),
                `${file}: must forbid generating every brief up front in one batch`,
            );
        }
    });

    it('decides a count mismatch by matching the gap against test names', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('差额能落到具体用例上') && content.includes('差额落不到任何用例上'),
                `${file}: must split the gap into "maps onto test names" vs "maps onto nothing"`,
            );
            assert.ok(
                content.includes('对得上就是数法不同'),
                `${file}: must state the criterion as matching the gap against test names`,
            );
            assert.ok(
                content.includes('不必因判不出边界'),
                `${file}: must say the point is to decide without stopping to ask (不阻断原则)`,
            );
        }
    });

    it('shows a structural commit-message template and forbids backticks in -m', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('<旧值> -> <新值>'),
                `${file}: plan/spec fix commits must show a placeholder-based message shape`,
            );
            assert.ok(
                content.includes('MUST NOT 只写「修正错误」'),
                `${file}: must require a traceable basis, not a content-free "fixed"`,
            );
            assert.ok(
                content.includes('MUST NOT 用 markdown 反引号'),
                `${file}: must forbid backticks in a double-quoted -m message`,
            );
        }
    });

    it('checks internal scripts the SKILL.md never names', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('对外入口') && content.includes('内部脚本'),
                `${file}: must distinguish entry scripts from internal helpers`,
            );
            assert.ok(
                content.includes('$here/'),
                `${file}: must widen the check to same-directory references made by entry scripts`,
            );
            assert.ok(
                content.includes('MUST NOT 因 SKILL.md 没提它就跳过存在性检查'),
                `${file}: must not let "SKILL.md does not name it" excuse skipping the check`,
            );
        }
    });

    it('commits each task\'s ticks immediately instead of batching them into the final commit', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('勾选后 MUST 立即提交'),
                `${file}: must commit the ticks right after ticking a task`,
            );
            assert.ok(
                content.includes('MUST NOT 攒到'),
                `${file}: must forbid batching the ticks until the end`,
            );
            assert.ok(
                content.includes('MUST NOT 用 `git add -A`'),
                `${file}: ticking commit must be path-scoped so implementer leftovers are not swept in`,
            );
        }
    });

    it('gates every dispatch on a clean working tree', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('派发门禁（MUST）'),
                `${file}: must gate dispatch on a clean tree`,
            );
            assert.ok(
                content.includes('MUST NOT 替它提交'),
                `${file}: must not commit an implementer's leftovers on its behalf`,
            );
            assert.ok(
                content.includes('假 finding'),
                `${file}: must say why a dirty tree corrupts the review`,
            );
        }
    });

    it('pins the verify commit range to the same range PRECHECK counted', () => {
        const template = fs.readFileSync(
            path.join(TEMPLATE_DIR, 'openspec', 'schemas', 'superpowers-bridge-opencode', 'templates', 'verify.md'),
            'utf8',
        );
        assert.ok(
            template.includes('`<CHANGE_BASE_COMMIT>..<HEAD_COMMIT>`'),
            'verify.md: §5 must name the commit range with the shared placeholders',
        );
        assert.ok(
            !template.includes('若知道') && !template.includes('<from-sha>'),
            'verify.md: the undefined `<from-sha>` placeholder and its "if known" escape must be gone',
        );
        const schema = fs.readFileSync(TEMPLATE_SCHEMA_PATH, 'utf8');
        assert.ok(
            schema.includes('git rev-parse <baseBranch>') && schema.includes('git rev-parse HEAD'),
            'schema.yaml: §5 must say how to derive the two ends of the range',
        );
        assert.ok(
            schema.includes('the same range PRECHECK'),
            'schema.yaml: §5 range must be tied back to the PRECHECK count',
        );
    });

    it('keeps change artifacts out of subagent scope on all three sides', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('不在你的写入范围'),
                `${file}: dispatch prompt must exclude change artifacts from the implementer`,
            );
            assert.ok(
                content.includes('不属于本 task 的交付物'),
                `${file}: reviewer prompt must scope change artifacts out of the task`,
            );
        }
        assert.ok(
            fs.readFileSync(TEMPLATE_SCHEMA_PATH, 'utf8').includes('change artifact 的写入不在 task 范围内'),
            'schema.yaml: plan instruction must forbid artifact writes inside task steps',
        );
    });

    it('authorizes design.md fixes but forbids rewriting design to appease a bad implementation', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('`plan.md` / `specs/**` / `design.md` 的事实修正'),
                `${file}: design.md must be a controller artifact in the dispatch gate`,
            );
            assert.ok(
                content.includes('`specs/**`、`design.md` 由 apply'),
                `${file}: the dispatch declaration must exclude design.md from the implementer`,
            );
            assert.ok(
                content.includes('若本次 apply 修改了 `plan.md`、`specs/**` 或 `design.md`：'),
                `${file}: design.md must be in the authorized-fix set`,
            );
            assert.ok(
                content.includes('MUST NOT 改写 design 去迁就实现'),
                `${file}: must forbid rewriting design to match the implementation`,
            );
            assert.ok(
                content.includes('实现未遵循 `D_x`'),
                `${file}: a violated design decision must be recorded as a deviation, not rewritten away`,
            );
            assert.ok(
                content.includes('判错代价'),
                `${file}: every design.md fix must carry a Ruling with its cost-if-wrong`,
            );
        }
    });

    it('maps retro promote destinations to this harness instead of Claude Code paths only', () => {
        const retroTemplate = fs.readFileSync(
            path.join(TEMPLATE_DIR, 'openspec', 'schemas', 'superpowers-bridge-opencode', 'templates', 'retrospective.md'),
            'utf8',
        );
        assert.ok(
            retroTemplate.includes('~/.config/opencode/AGENTS.md'),
            'retrospective.md: §6 must name the OpenCode destination for the memory target',
        );
        assert.ok(
            retroTemplate.includes('目的地按你的 harness 映射'),
            'retrospective.md: §6 must carry the harness mapping table',
        );
        assert.ok(
            retroTemplate.includes('本环境无对应载体'),
            'retrospective.md: §6 must forbid pretending to promote into a destination this harness lacks',
        );
        assert.ok(
            retroTemplate.includes('托管区块'),
            'retrospective.md: §6 must warn that the managed AGENTS.md block is regenerated by oso init',
        );
        const schema = fs.readFileSync(TEMPLATE_SCHEMA_PATH, 'utf8');
        assert.ok(
            schema.includes('目的地按 harness 映射'),
            'schema.yaml: §6 instruction must point at the harness mapping',
        );
        assert.ok(
            schema.includes('~/.config/opencode/AGENTS.md'),
            'schema.yaml: §6 instruction must name the OpenCode memory destination',
        );
    });

    it('carries the no-stall principle instead of leaning on a 7.x-only section', () => {
        for (const [file, content] of applySources()) {
            assert.ok(content.includes('不阻断原则'), `${file}: must state the no-stall principle`);
            assert.ok(
                content.includes('Rulings, not stalls') && content.includes('无此节'),
                `${file}: must scope Rulings, not stalls to 7.x and say 6.x lacks it`,
            );
            assert.ok(
                content.includes('只能靠猜'),
                `${file}: must gate the broken-plan stop on 7.x's "every path is a guess" precision`,
            );
        }
    });

    it('splits DONE_WITH_CONCERNS by concern type instead of banning every non-DONE status', () => {
        for (const [file, content] of applySources()) {
            assert.ok(
                content.includes('observations'),
                `${file}: must keep the upstream observations-vs-correctness split`,
            );
            assert.ok(
                content.includes('Handling Implementer Status'),
                `${file}: must name the upstream section the ruling aligns with`,
            );
        }
    });
});

// 任务粒度与派发单位:plan 的 task 必须自带测试周期、以 commit 收尾,且不得用时间/行数界定;
// 同一类小改动必须合并派发(上游 batching.md)。见 backlog BUG030。
describe('plan task unit stays commit-aligned (command file + schema)', () => {
    const schemaText = () => fs.readFileSync(TEMPLATE_SCHEMA_PATH, 'utf8');

    it('keeps the upstream Task Right-Sizing criterion in the plan instruction', () => {
        const content = schemaText();
        assert.ok(
            content.includes('Task Right-Sizing'),
            'schema.yaml: plan instruction must carry the upstream Task Right-Sizing criterion',
        );
        assert.ok(
            content.includes('worth a fresh reviewer') || content.includes('worth\n       a fresh reviewer'),
            'schema.yaml: Task Right-Sizing text must be quoted, not paraphrased',
        );
    });

    it('drops the invented time and micro-step granularity rule', () => {
        const content = schemaText();
        assert.ok(
            !content.includes('2-5 minute'),
            'schema.yaml: the 2-5 minute rule must be gone (upstream removed it in v6.4.2)',
        );
        assert.ok(
            !content.includes('micro-steps'),
            'schema.yaml: tasks must not be described as micro-steps',
        );
    });

    it('dispatches and reviews per task, not per micro-task', () => {
        const command = readCommand('opsx-apply.md');
        assert.ok(
            command.includes('batching.md'),
            'opsx-apply.md: must reference the upstream batching rule for same-shape small work',
        );
        assert.ok(
            !command.includes('每个微任务'),
            'opsx-apply.md: must dispatch per task, not per micro-task',
        );
        assert.ok(
            !schemaText().includes('每個微任務'),
            'schema.yaml: must dispatch per task, not per micro-task',
        );
    });
});

// 勾选契约(GAP020): plan 的 task 用 Covers 声明覆盖的 tasks.md checkbox, apply 据此定位;
// 勾选依据是实际执行证据,声明只用于加速。只锁结构,不锁处置措辞,避免把规则写死。
describe('tasks.md tick contract is evidence-driven and Covers-indexed (command file + schema)', () => {
    const tickSources = () => [
        ['opsx-apply.md', readCommand('opsx-apply.md')],
        ['schema.yaml', fs.readFileSync(TEMPLATE_SCHEMA_PATH, 'utf8')],
    ];

    it('declares a Covers field in the plan template', () => {
        const planTemplate = fs.readFileSync(
            path.join(path.dirname(TEMPLATE_SCHEMA_PATH), 'templates', 'plan.md'),
            'utf8',
        );
        assert.ok(
            planTemplate.includes('**Covers:**'),
            'plan.md template: each task must declare **Covers:**',
        );
    });

    it('asks the plan phase to emit Covers and keep pure-verification items out', () => {
        const content = fs.readFileSync(TEMPLATE_SCHEMA_PATH, 'utf8');
        assert.ok(content.includes('Covers:'), 'schema.yaml: plan instruction must require Covers');
        assert.ok(
            /純驗證型條目|纯验证型条目/.test(content),
            'schema.yaml: pure-verification items must be excluded from Covers',
        );
    });

    it('makes actual execution evidence the tick criterion', () => {
        for (const [file, content] of tickSources()) {
            assert.ok(content.includes('Covers:'), `${file}: tick contract must mention Covers`);
            assert.ok(
                /以實際執行證據為準|以实际执行证据为准/.test(content),
                `${file}: tick contract must make execution evidence authoritative`,
            );
            assert.ok(
                content.includes('不是 1:1'),
                `${file}: tick contract must state plan tasks and checkboxes are not 1:1`,
            );
        }
    });

    it('keeps unresolved items visible instead of blocking the run', () => {
        for (const [file, content] of tickSources()) {
            assert.ok(
                /寧可少勾|宁可少勾/.test(content),
                `${file}: unresolved checkboxes must stay unticked and be reported`,
            );
            assert.ok(
                /憑現有資訊無法判斷|凭现有信息无法判断/.test(content),
                `${file}: must only ask the user when facts are unavailable`,
            );
        }
    });
});
