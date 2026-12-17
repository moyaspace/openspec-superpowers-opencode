/**
 * 精简版部署后验证（GAP002）。
 *
 * 检查 1：模板 `template/.opencode/commands/**` 的每个 `.md` 在目标 `.opencode/commands/` 存在。
 * 检查 2：`dist/cli/index.js` 存在且可被动态 import。
 * 任一失败 → init 打印缺失项并返回 success:false（不回滚）。
 *
 * 检查 1 的两条用例里，一条走完整 init（检查 2），另一条直接验证护栏函数：
 * 计划器对「目标缺失的命令」一律补写，init 会自愈，因此删文件后重跑 init 不会失败
 * （main 的 runPostVerify 测试出于同样原因直接验证护栏）。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { initProject, verifyDeploymentPostInit } from '../dist/setup/index.js';
import { createContext } from '../dist/setup/context.js';
import { createConsoleReporter, progressFromReporter } from '../dist/setup/console-reporter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const templateDir = path.join(repoRoot, 'template');

const ACTIVE_SHIM = {
    isWin: false,
    findOpenspec: () => '/fake/bin/openspec',
    findShimFile: () => '/fake/bin/openspec',
    findOpenspecOrig: () => '/fake/bin/openspec-orig',
};

function tempDir(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oso-post-verify-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    return root;
}

function runner() {
    let createdChange;
    return {
        run(program, args = []) {
            if (program === 'git') {
                return { code: 0, signal: null, stdout: '', stderr: '' };
            }
            if (program === 'openspec' && args[0] === 'templates') {
                return { code: 0, signal: null, stdout: JSON.stringify(Array.from({ length: 8 }, () => ({ source: 'project' }))), stderr: '' };
            }
            if (program === 'openspec' && args[0] === 'new') {
                createdChange = args[2];
                return { code: 0, signal: null, stdout: '', stderr: '' };
            }
            if (program === 'openspec' && args[0] === 'list') {
                return { code: 0, signal: null, stdout: JSON.stringify({ changes: [{ name: createdChange }] }), stderr: '' };
            }
            if (program === 'openspec' && args[0] === 'status') {
                return { code: 0, signal: null, stdout: JSON.stringify({ artifacts: Array.from({ length: 8 }, () => ({})) }), stderr: '' };
            }
            return { code: 0, signal: null, stdout: '1.0.0', stderr: '' };
        },
    };
}

function superpowersFixture(t) {
    const parent = tempDir(t);
    const skills = path.join(parent, 'superpowers', 'skills');
    fs.mkdirSync(skills, { recursive: true });
    fs.writeFileSync(path.join(path.dirname(skills), 'package.json'), JSON.stringify({ version: '6.1.1' }));
    return skills;
}

/** 建一个 mock 工具根：把真实 dist/ 整树复制进 <root>/dist/，便于「删掉入口」而不动真产物。 */
function toolRootFixture(t) {
    const root = tempDir(t);
    fs.cpSync(path.join(repoRoot, 'dist'), path.join(root, 'dist'), { recursive: true });
    return root;
}

function initOptions(t, extra = {}) {
    return {
        targetDir: path.join(tempDir(t), 'project'),
        templateDir,
        superpowersPath: superpowersFixture(t),
        runner: runner(),
        lang: 'en',
        shimDeps: ACTIVE_SHIM,
        ...extra,
    };
}

test('部署后验证：正常情况下 init 通过，且模板命令全部落盘', async (t) => {
    const options = initOptions(t);
    const events = [];
    const result = await initProject({ ...options, progress: event => events.push(event) });

    assert.equal(result.success, true, '命令齐全且入口可加载时 init 必须成功');
    assert.ok(
        events.some(event => event.type === 'info' && event.text?.includes('https://github.com/moyaspace/openspec-superpowers-opencode')),
        '成功初始化时必须输出 GitHub 仓库邀请',
    );
    const templateCommands = fs.readdirSync(path.join(templateDir, '.opencode', 'commands'))
        .filter(name => name.endsWith('.md'));
    assert.ok(templateCommands.length > 0, '模板必须有命令文件');
    for (const name of templateCommands) {
        assert.equal(
            fs.existsSync(path.join(options.targetDir, '.opencode', 'commands', name)),
            true,
            `${name} 必须已部署`,
        );
    }
});

const nextStepExpectations = {
    en: {
        title: 'Next steps:',
        createText: 'create a new change with all planning artifacts in one step',
        convergeText: 'converge an existing or interrupted change',
        stepwiseText: 'create and refine artifacts step by step',
        withVerify: 'Full workflow (with verification):',
        withoutVerify: 'Short workflow (without a separate verification step):',
        shim: 'openspec shim active',
        star: '⭐ If oso is useful to you, consider giving it a star on GitHub!',
    },
    'zh-CN': {
        title: '下一步：',
        createText: '创建新变更，并一次生成全部规划工件',
        convergeText: '收敛已有或中断的变更',
        stepwiseText: '逐步创建和完善工件',
        withVerify: '完整工作流（包含验证）：',
        withoutVerify: '简化工作流（不单独运行验证）：',
        shim: 'openspec 垫片已生效',
        star: '⭐ 如果 oso 对你有帮助，欢迎在 GitHub 上给项目点个 Star！',
    },
    'zh-TW': {
        title: '下一步：',
        createText: '建立新變更，並一次產生所有規劃工件',
        convergeText: '收斂既有或中斷的變更',
        stepwiseText: '逐步建立及完善工件',
        withVerify: '完整工作流程（包含驗證）：',
        withoutVerify: '簡化工作流程（不另外執行驗證）：',
        shim: 'openspec 垫片已生效',
        star: '⭐ 如果 oso 對你有幫助，歡迎在 GitHub 上為專案點個 Star！',
    },
};

for (const [lang, expected] of Object.entries(nextStepExpectations)) {
    test(`init 成功指引：${lang} 输出本地化入口、两种工作流和末尾 Star 区块`, async (t) => {
        const events = [];
        const result = await initProject({
            ...initOptions(t, { lang }),
            progress: event => events.push(event),
        });
        assert.equal(result.success, true, `${lang}: 成功 init 必须保留成功语义`);
        const lines = events.filter(event => event.type === 'info').map(event => event.text);
        const titleIndex = lines.indexOf(expected.title);
        assert.ok(titleIndex >= 0, `${lang}: 必须输出本地化的下一步标题`);
        const guidance = lines.slice(titleIndex).join('\n');
        const entryLines = lines.slice(titleIndex).filter(line => /\/opsx-/.test(line));
        assert.deepEqual(entryLines.slice(0, 3).map(line => line.match(/\/opsx-[a-z]+/)[0]),
            ['/opsx-propose', '/opsx-ff', '/opsx-new'], `${lang}: 创建入口必须依次为 propose、ff、new`);
        assert.ok(entryLines[0].includes(expected.createText), `${lang}: propose 必须说明一次生成新变更的全部规划工件`);
        assert.ok(entryLines[1].includes(expected.convergeText), `${lang}: ff 必须说明收敛已有或中断的变更`);
        assert.ok(entryLines[2].includes(expected.stepwiseText), `${lang}: 必须说明逐步创建和完善工件`);
        assert.deepEqual(entryLines[2].match(/\/opsx-[a-z]+/g), ['/opsx-new', '/opsx-continue'], `${lang}: 逐步工件流程必须包含 new 和 continue`);
        const withVerify = lines.find(line => line.includes(expected.withVerify));
        const withoutVerify = lines.find(line => line.includes(expected.withoutVerify));
        assert.ok(withVerify, `${lang}: 必须输出包含验证的本地化工作流`);
        assert.ok(withoutVerify, `${lang}: 必须输出不单独运行验证的本地化工作流`);
        assert.deepEqual(withVerify.match(/\/opsx-[a-z]+/g),
            ['/opsx-propose', '/opsx-apply', '/opsx-verify', '/opsx-finish'], `${lang}: 完整工作流必须在 apply 后验证并以 finish 结束`);
        assert.deepEqual(withoutVerify.match(/\/opsx-[a-z]+/g),
            ['/opsx-propose', '/opsx-apply', '/opsx-finish'], `${lang}: 简化工作流必须省略 verify 并以 finish 结束`);
        assert.ok(guidance.includes('/opsx-onboard'), `${lang}: 必须保留引导式入门`);
        assert.ok(guidance.includes('docs/QUICKSTART.md'), `${lang}: 必须保留快速开始指南`);

        const superpowersIndex = events.findIndex(event => event.type === 'pass' && event.item === 'Superpowers installed');
        assert.ok(superpowersIndex >= 0, `${lang}: 必须报告 Superpowers 安装状态`);
        assert.deepEqual(events.slice(superpowersIndex + 1, superpowersIndex + 3),
            [{ type: 'pass', item: expected.shim }, { type: 'blank' }], `${lang}: shim 状态必须紧随 Superpowers，之后保留分隔空白`);
        assert.equal(events[superpowersIndex + 3].type, 'step', `${lang}: 前提条件分隔后必须进入下一步`);

        assert.equal(events.at(-3).type, 'blank', `${lang}: Star 区块前必须有分隔空白`);
        assert.equal(lines.at(-1), ' https://github.com/moyaspace/openspec-superpowers-opencode', `${lang}: URL 事件文本提供一个空格，交由 reporter 补齐缩进`);
        assert.deepEqual(events.at(-2), { type: 'raw', text: expected.star }, `${lang}: Star 邀请必须本地化并以 ⭐ 开始`);
        assert.equal(events.at(-1).text, lines.at(-1), `${lang}: URL 后不得再输出其他事件`);

        const output = [];
        const log = t.mock.method(console, 'log', line => output.push(line));
        const progress = progressFromReporter(createConsoleReporter({ noColor: true }));
        for (const event of events) progress(event);
        log.mock.restore();
        assert.equal(output.at(-3), '', `${lang}: reporter 必须保留 Star 区块前的空行`);
        assert.equal(output.at(-2), expected.star, `${lang}: reporter 必须在最后区块输出以 ⭐ 开始的本地化邀请`);
        assert.equal(output.at(-1), '   https://github.com/moyaspace/openspec-superpowers-opencode', `${lang}: 实际输出中的 URL 必须与 Star 邀请对齐`);
        const installedLine = output.findIndex(line => line.includes('Superpowers installed'));
        assert.ok(output[installedLine + 1].includes(expected.shim), `${lang}: 实际输出中前提条件与 shim 状态必须相邻`);
        assert.equal(output[installedLine + 2], '', `${lang}: 实际输出必须保留前提条件后的分隔空行`);
    });
}

test('部署后验证：删除 dist/cli/index.js 后 init 必须失败并指名入口', async (t) => {
    const toolRoot = toolRootFixture(t);
    const options = initOptions(t, { toolRoot });
    const events = [];
    options.progress = event => events.push(event);

    const okInit = await initProject(initOptions(t, { toolRoot }));
    assert.equal(okInit.success, true, 'CLI 入口存在时 init 必须成功');

    fs.rmSync(path.join(toolRoot, 'dist', 'cli', 'index.js'));
    const result = await initProject(options);

    assert.equal(result.success, false, 'CLI 入口缺失时 init 必须失败');
    assert.ok(
        events.some(event => event.type === 'fail' && (event.item || '').includes('dist/cli/index.js')),
        '失败时必须以 fail 事件指名 dist/cli/index.js',
    );
    assert.equal(
        events.some(event => event.type === 'info' && event.text?.includes('https://github.com/moyaspace/openspec-superpowers-opencode')),
        false,
        '初始化失败时不得输出 GitHub 仓库邀请',
    );
});

test('部署后验证：目标缺少某个模板命令时护栏报出该文件名', async (t) => {
    const toolRoot = toolRootFixture(t);
    const options = initOptions(t, { toolRoot });
    assert.equal((await initProject(options)).success, true);

    const deleted = 'opsx-ff.md';
    fs.rmSync(path.join(options.targetDir, '.opencode', 'commands', deleted));

    const context = createContext({ targetDir: options.targetDir, templateDir, mode: 'init' });
    const missing = await verifyDeploymentPostInit(toolRoot, context);

    assert.equal(missing.length, 1, `只应报告被删除的那一个文件，实际：${missing.join(', ')}`);
    assert.match(missing[0], new RegExp(deleted), '错误信息必须含被删除的文件名');
});
