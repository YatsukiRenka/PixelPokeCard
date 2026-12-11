'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const projectRoot = path.resolve(__dirname, '..');
const scripts = ['vendor/gsap.min.js', 'vendor/confetti.browser.min.js', 'js/prng.js', 'js/data.js', 'js/generator.js',
    'js/pixel-sprite.js', 'js/card-png.js', 'js/packs.js', 'js/storage.js', 'js/audio.js', 'js/holo-fx.js', 'js/app.js'];
const forbidden = new RegExp(String.fromCodePoint(0x5B9D, 0x53EF, 0x68A6) + '|' + String.fromCodePoint(0x7626, 0x5305) + '|' + String.fromCodePoint(0x80A5, 0x5305) + '|L' + 'v[.]?\\s*[0-9]+|[0-9]+\\s*' + String.fromCodePoint(0x7EA7) + '|' + String.fromCodePoint(0x7B49, 0x7EA7), 'i');
const plain = value => JSON.parse(JSON.stringify(value));

function loadCore() {
    const context = vm.createContext({ console, TextEncoder, crypto: webcrypto, setTimeout, clearTimeout });
    scripts.filter(file => file.startsWith('js/') && file !== 'js/app.js').forEach(file => {
        vm.runInContext(fs.readFileSync(path.join(projectRoot, file), 'utf8'), context, { filename: file });
    });
    return context.PixelPoke;
}

function nativeCanvas() {
    const locations = [projectRoot, path.join(os.homedir(), '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'node', 'node_modules')];
    for (const location of locations) {
        try { return require(require.resolve('@napi-rs/canvas', { paths: [location] })).createCanvas; }
        catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error; }
    }
    throw new Error('集成测试需要本机 @napi-rs/canvas，以验证真实 PNG。');
}

function validatePNG(canvas, width, height) {
    assert.deepEqual([canvas.width, canvas.height], [width, height]);
    const bytes = Buffer.from(canvas.toDataURL('image/png').split(',')[1], 'base64');
    assert.deepEqual(Array.from(bytes.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [width, height]);
    assert(bytes.length > 20000, 'PNG must contain actual rendered content');
}

// 验收场景：离线脚本顺序；12 种卡包种子复现；像素动画与真实 PNG；
// 库存、成就、里程碑与统计；实际页面开包、收藏、编号查询、静音及无网络请求。
test('静态入口按契约加载经典本地脚本，全部运行源码无禁词、外链或模块标签', () => {
    const html = fs.readFileSync(path.join(projectRoot, 'index.html'), 'utf8');
    const tags = Array.from(html.matchAll(/<script\b([^>]*)><\/script>/g));
    assert.deepEqual(tags.map(match => /src="([^"]+)"/.exec(match[1])[1]), scripts);
    tags.forEach(match => assert(/\bdefer\b/.test(match[1])));
    const sourceFiles = ['index.html', 'css/style.css', ...fs.readdirSync(path.join(projectRoot, 'js')).filter(file => file.endsWith('.js')).map(file => 'js/' + file)];
    for (const file of sourceFiles) {
        const source = fs.readFileSync(path.join(projectRoot, file), 'utf8');
        assert(!forbidden.test(source), file + ': forbidden wording');
        assert(!/https?:\/\//i.test(source), file + ': external URL');
        assert(!/type\s*=\s*["']module["']/i.test(source), file + ': module script');
        assert(!/\b(?:fetch|XMLHttpRequest)\s*\(/.test(source), file + ': runtime network dependency');
    }
    scripts.forEach(file => assert(fs.statSync(path.join(projectRoot, file)).size > 0));
});

test('12 种卡包联合生成，每张有效种子经编号完整复现且不改原卡', () => {
    const P = loadCore();
    const rng = P.PRNG.createRng(0x23127);
    for (const id of P.Packs.PACK_ORDER) {
        const result = P.Packs.openPack(id, { sinceRR: 4, sinceSR: 14 }, { rng });
        assert.equal(result.cards.length, P.Packs.PACK_TYPES[id].cardCount);
        assert.equal(new Set(result.cards.map(card => card.seed)).size, result.cards.length);
        const snapshot = JSON.stringify(result);
        for (const card of result.cards) {
            assert(Number.isInteger(card.seed) && card.seed >= 0 && card.seed <= 0xFFFFFFFF);
            const reproduced = P.Generator.generateFromId(card.id);
            assert.equal(reproduced.ok, true);
            assert.deepEqual(plain(reproduced.card), plain(card));
            assert.equal(card.moves.length, 4);
            assert.equal(Object.keys(card.finalStats).length, 6);
            assert(!forbidden.test(JSON.stringify(card)));
        }
        assert.equal(JSON.stringify(result), snapshot);
    }
});

test('开包到像素立绘、真实双面 PNG、持久化、成就奖励与真实战绩 PNG 完整链路', () => {
    const P = loadCore();
    const values = new Map();
    const backend = { getItem: key => values.has(key) ? values.get(key) : null,
        setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) };
    const store = P.Storage.createStore(backend);
    const rng = P.PRNG.createRng(0x2712026);
    const canvasFactory = nativeCanvas();
    const drawnTexts = [];
    const createCanvas = (width, height) => {
        const canvas = canvasFactory(width, height);
        const context = canvas.getContext('2d');
        const fillText = context.fillText.bind(context);
        context.fillText = (text, ...args) => { drawnTexts.push(String(text)); return fillText(text, ...args); };
        return canvas;
    };
    assert.equal(store.isMuted(), true);
    for (let index = 0; index < 10; index++) {
        assert.equal(store.consumePack('slim', Date.now()).ok, true);
        const result = P.Packs.openPack('slim', store.getState().pity, { rng });
        store.recordPackOpen(result, Date.now());
        const achievements = P.Packs.evaluateAchievements(store.getStats(), store.getState().unlockedAchievements);
        store.grantAchievements(achievements);
        const card = result.cards[result.cards.length - 1];
        const reproduced = P.Generator.generateFromId(card.id).card;
        const sprite = P.Sprite.generateSpriteBundle(reproduced);
        assert.deepEqual([sprite.width, sprite.height, sprite.frames.length, sprite.frameDuration], [40, 40, 2, 650]);
        assert.deepEqual([sprite.backdrop.width, sprite.backdrop.height], [192, 112]);
        assert.deepEqual([sprite.fullArtBackdrop.width, sprite.fullArtBackdrop.height], [206, 296]);
        assert.notDeepEqual(Array.from(sprite.frames[0].data), Array.from(sprite.frames[1].data));
        if (index === 0) {
            validatePNG(P.CardPNG.renderCompositeCanvas(reproduced, sprite, { createCanvas }), 1824, 1296);
            assert.equal(store.toggleCollect(card).collected, true);
            assert.equal(store.isCollected(card.id), true);
        }
    }
    const stats = store.getStats();
    assert.equal(stats.totalCards, 50);
    assert.equal(stats.totalPacks, 10);
    assert.equal(stats.fatMilestoneProgress, 0);
    assert(stats.inventory.fat >= 1);
    assert(stats.unlockedAchievements.includes('first_pack'));
    assert(stats.unlockedAchievements.includes('packs_5'));
    assert.equal(P.Packs.evaluateAchievements(stats, stats.unlockedAchievements).length, 0);
    assert.equal(store.consumePack('fat', Date.now()).ok, true);
    const fat = P.Packs.openPack('fat', store.getState().pity, { rng });
    store.recordPackOpen(fat, Date.now());
    assert.equal(store.getStats().totalCards, 75);
    assert.equal(store.getStats().fatMilestoneProgress, 25);
    assert.deepEqual(plain(P.Storage.createStore(backend).getState()), plain(store.getState()));
    const entry = store.getCollection()[0];
    assert.equal(P.Generator.generateFromSeed(entry.seed).id, entry.id);
    const finalStats = store.getStats();
    validatePNG(P.CardPNG.renderStatsCanvas(finalStats, { unlockedCount: finalStats.unlockedAchievements.length, totalAchievements: P.Packs.ACHIEVEMENTS.length }, { createCanvas }), 1080, 720);
    assert(drawnTexts.some(text => text.includes('精灵')));
    assert(!forbidden.test(drawnTexts.join('\n')));
    assert(!forbidden.test(store.buildTextReport(finalStats)));
});

test('UR 双面 PNG 的四行招式名称与威力在实际面板上保持至少 4.5:1 对比度', () => {
    const P = loadCore();
    const seed = P.Generator.findSeedMatching(card => card.rarity === 'UR', { rng: P.PRNG.createRng(0x7092026), maxAttempts: 100000 });
    const card = P.Generator.generateFromSeed(seed);
    const canvasFactory = nativeCanvas();
    const calls = [];
    const canvas = P.CardPNG.renderCompositeCanvas(card, null, { createCanvas(width, height) {
        const result = canvasFactory(width, height);
        const context = result.getContext('2d');
        const fillText = context.fillText.bind(context);
        context.fillText = (value, x, y) => {
            calls.push({ text: String(value), x, y, color: context.fillStyle });
            return fillText(value, x, y);
        };
        return result;
    } });
    const luminance = rgb => {
        const linear = rgb.slice(0, 3).map(channel => channel / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
        return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
    };
    card.moves.forEach((move, index) => {
        const y = 820 + index * 80;
        const texts = [calls.find(call => call.text === move.name && call.y === y),
            calls.find(call => call.text === String(move.power === null ? '—' : move.power) && call.y === y && call.x > 700)];
        texts.forEach(call => {
            assert(call, 'move name and power must be rendered');
            assert.equal(call.color.toUpperCase(), '#271804', 'UR move ink matches warm parchment web card');
            const foreground = luminance(call.color.slice(1).match(/../g).map(value => parseInt(value, 16)));
            const pixel = Array.from(canvas.getContext('2d').getImageData(100, y, 1, 1).data);
            assert(pixel[0] >= 240 && pixel[1] >= 230 && pixel[2] >= 210, 'UR move background is warm light parchment');
            const background = luminance(pixel);
            const contrast = (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05);
            assert(contrast >= 4.5, call.text + ': PNG contrast ' + contrast);
        });
    });
});

test('空统计可渲染，查询与收藏回看不污染统计，错误编号明确失败', () => {
    const P = loadCore();
    const store = P.Storage.createStore(null);
    const before = plain(store.getStats());
    const card = P.Generator.generateFromSeed(42);
    ['id', 'url', 'collection'].forEach(mode => store.recordSingleCard(card, mode));
    assert.deepEqual(plain(store.getStats()), before);
    assert.equal(P.Generator.generateFromId('INVALID-123').ok, false);
    assert.equal(P.Generator.generateFromId('').ok, false);
    validatePNG(P.CardPNG.renderStatsCanvas(store.getStats(), { unlockedCount: 0, totalAchievements: 15 }, { createCanvas: nativeCanvas() }), 1080, 720);
});

test('真实 file 页面顺序运行全部模块，开包、复现、收藏、PNG 与统计无错', { timeout: 60000 }, async () => {
    const { openVerificationContext, loadReady, installGuards, instrumentCanvas, assertCleanPage } = await import('./verify-ui.mjs');
    const { context } = await openVerificationContext('integration', { reducedMotion: 'reduce' });
    try {
        const page = context.pages()[0] || await context.newPage();
        const guards = installGuards(page);
        await instrumentCanvas(page);
        await loadReady(page);
        assert.deepEqual(await page.evaluate(() => Array.from(document.scripts).map(script => script.getAttribute('src'))), scripts);
        assert.equal(await page.evaluate(() => PixelPoke.Storage.isMuted()), true);
        await page.click('#tear-button');
        await page.getByRole('button', { name: '一键全翻', exact: true }).click();
        await page.waitForFunction(() => document.querySelector('#panel-packs').getAttribute('aria-busy') === 'false');
        const result = await page.evaluate(() => {
            const P = PixelPoke;
            const pack = P.App.getPackResult();
            const card = pack.cards[4];
            const sprite = P.Sprite.generateSpriteBundle(card);
            const png = P.CardPNG.renderCompositeCanvas(card, sprite);
            const stats = P.Storage.getStats();
            const report = P.CardPNG.renderStatsCanvas(stats, { unlockedCount: stats.unlockedAchievements.length, totalAchievements: P.Packs.ACHIEVEMENTS.length });
            return { id: card.id, cards: pack.cards.length, reproduced: pack.cards.every(item => JSON.stringify(item) === JSON.stringify(P.Generator.generateFromId(item.id).card)),
                art: [sprite.width, sprite.height], png: [png.width, png.height, png.toDataURL().length],
                statsPNG: [report.width, report.height, report.toDataURL().length], stats };
        });
        assert.equal(result.cards, 5);
        assert.equal(result.reproduced, true);
        assert.deepEqual(result.art, [40, 40]);
        assert.deepEqual(result.png.slice(0, 2), [1824, 1296]);
        assert(result.png[2] > 20000);
        assert.deepEqual(result.statsPNG.slice(0, 2), [1080, 720]);
        assert(result.statsPNG[2] > 20000);
        assert.equal(result.stats.totalCards, 5);
        assert(result.stats.unlockedAchievements.includes('first_pack'));
        await page.click('#summary-detail .collect-button');
        assert.equal(await page.locator('#collection-count').textContent(), '1');
        await page.click('#tab-single');
        await page.fill('#id-input', result.id);
        await page.click('#id-form button[type="submit"]');
        assert.equal(await page.locator('#single-detail').getAttribute('data-card-id'), result.id);
        assert.equal(await page.evaluate(() => PixelPoke.Storage.getStats().totalCards), 5);
        await page.fill('#id-input', 'NOX0000-005F');
        await page.click('#id-form button[type="submit"]');
        assert.equal(await page.locator('#id-error').isVisible(), true);
        await assertCleanPage(page, guards, 'integration');
    } finally { await context.close(); }
});
