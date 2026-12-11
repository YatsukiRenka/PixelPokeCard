'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const projectRoot = path.resolve(__dirname, '..');
const scripts = ['vendor/gsap.min.js', 'vendor/confetti.browser.min.js', 'js/prng.js', 'js/data.js', 'js/tuxemon-atlas.js',
    'js/generator.js', 'js/pixel-sprite.js', 'js/card-png.js', 'js/packs.js', 'js/storage.js', 'js/audio.js', 'js/holo-fx.js', 'js/app.js'];
const forbidden = new RegExp(String.fromCodePoint(0x5B9D, 0x53EF, 0x68A6) + '|' + String.fromCodePoint(0x7626, 0x5305) + '|' + String.fromCodePoint(0x80A5, 0x5305) + '|L' + 'v[.]?\\s*[0-9]+|[0-9]+\\s*' + String.fromCodePoint(0x7EA7) + '|' + String.fromCodePoint(0x7B49, 0x7EA7), 'i');
const plain = value => JSON.parse(JSON.stringify(value));

function loadCore() {
    const context = vm.createContext({ console, TextEncoder, crypto: webcrypto, setTimeout, clearTimeout,
        Event, addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
        document: { hidden: false, addEventListener() {} },
        matchMedia: () => ({ matches: false, addEventListener() {} }),
        atob: value => Buffer.from(value, 'base64').toString('binary') });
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
    assert(scripts.indexOf('js/tuxemon-atlas.js') < scripts.indexOf('js/generator.js'), 'atlas loads before species generation');
    assert(scripts.indexOf('js/tuxemon-atlas.js') < scripts.indexOf('js/pixel-sprite.js'), 'atlas loads before sprite renderer');
    tags.forEach(match => assert(/\bdefer\b/.test(match[1])));
    const sourceFiles = ['index.html', 'css/style.css', ...fs.readdirSync(path.join(projectRoot, 'js')).filter(file => file.endsWith('.js')).map(file => 'js/' + file)];
    for (const file of sourceFiles) {
        const source = fs.readFileSync(path.join(projectRoot, file), 'utf8');
        const readableSource = source.replace(/"rle":"[^"]*"/g, '"rle":""');
        let sourceWithoutSvgNamespace = readableSource.replace('http://www.w3.org/2000/svg', '');
        if (file === 'js/app.js') {
            assert.match(source, /root[.]location[.]protocol === 'http:' \|\| root[.]location[.]protocol === 'https:'/);
            assert.equal((source.match(/https:\/\/cloud[.]umami[.]is\/script[.]js/g) || []).length, 1);
            sourceWithoutSvgNamespace = sourceWithoutSvgNamespace.replace('https://cloud.umami.is/script.js', '');
        }
        assert(!forbidden.test(readableSource), file + ': forbidden wording');
        assert(!/https?:\/\//i.test(sourceWithoutSvgNamespace), file + ': external URL');
        assert(!/type\s*=\s*["']module["']/i.test(source), file + ': module script');
        assert(!/\b(?:fetch|XMLHttpRequest)\s*\(/.test(source), file + ': runtime network dependency');
    }
    scripts.forEach(file => assert(fs.statSync(path.join(projectRoot, file)).size > 0));
});

test('Umami 仅在 http/https 注入一次，file 页面零分析脚本，事件名完整', () => {
    const source = fs.readFileSync(path.join(projectRoot, 'js/app.js'), 'utf8');
    const loader = source.slice(0, source.indexOf('    const P = root.PixelPoke;')) + '\n})(globalThis);';
    for (const protocol of ['file:', 'http:', 'https:', 'about:']) {
        const appended = [];
        const document = { querySelector: () => appended[0], createElement: () => ({ dataset: {} }), head: { appendChild: node => appended.push(node) } };
        const context = vm.createContext({ location: { protocol }, document });
        vm.runInContext(loader, context);
        vm.runInContext(loader, context);
        const online = protocol === 'http:' || protocol === 'https:';
        assert.equal(appended.length, online ? 1 : 0, protocol + ': online-only analytics');
        if (online) {
            assert.equal(appended[0].src, 'https://cloud.umami.is/script.js');
            assert.equal(appended[0].dataset.websiteId, 'fd925e67-f824-446c-9373-5c223c97369e');
            assert.equal(appended[0].defer, true);
        }
    }
    assert.deepEqual(Array.from(source.matchAll(/trackEvent\('([^']+)'/g), match => match[1]).sort(), ['big_hit', 'card_export', 'pack_open', 'single_divine']);
});

test('HoloFX 导出触摸点击抑制和完整陀螺仪控制，无模糊光刃与宽泛过渡', () => {
    const { HoloFX } = loadCore();
    assert.equal(typeof HoloFX.consumeTiltClick, 'function');
    assert.equal(HoloFX.consumeTiltClick({}), false);
    ['start', 'stop', 'isEnabled'].forEach(name => assert.equal(typeof HoloFX.gyro[name], 'function'));
    assert.equal(HoloFX.gyro.start(), false, 'unsupported sensors do not enable gyro');
    HoloFX.gyro.stop();
    assert.equal(HoloFX.gyro.isEnabled(), false);
    assert(!/shadowBlur/.test(fs.readFileSync(path.join(projectRoot, 'js/holo-fx.js'), 'utf8')));
    assert(!/transition\s*:\s*all\b/i.test(fs.readFileSync(path.join(projectRoot, 'css/style.css'), 'utf8')));
});

// 验收场景：白、蓝、金黄、炽橙、七彩；单蛋升档；双耀与神包封顶；生成与绘制共享物种身份。
test('HoloFX 五档光色、单蛋升档与双耀神包七彩遵循同一契约', () => {
    const { HoloFX } = loadCore();
    const colors = {
        C: ['#CBD5E1', '#E2E8F0', '#FFFFFF'], U: ['#7DD3FC', '#38BDF8', '#E0F2FE'],
        R: ['#1D4ED8', '#3B82F6', '#93C5FD'], RR: ['#EAB308', '#FACC15', '#FDE047', '#FEF08A'],
        SR: ['#C2410C', '#EA580C', '#F97316', '#FB923C', '#FFEDD5'],
        UR: ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#22D3EE', '#A855F7']
    };
    for (const rarity of Object.keys(colors)) {
        assert.deepEqual(plain(HoloFX.getLight({ rarity })), { rarity, colors: colors[rarity] });
    }
    const bumped = { C: 'U', U: 'RR', R: 'RR', RR: 'SR', SR: 'SR', UR: 'UR' };
    for (const flag of ['hasAltColor', 'hasShiny', 'isAltColor', 'isShiny']) {
        for (const [rarity, target] of Object.entries(bumped)) {
            assert.deepEqual(plain(HoloFX.getLight({ rarity, [flag]: true })), { rarity: target, colors: colors[target] }, flag + ': ' + rarity);
        }
    }
    for (const flag of ['hasDualEgg', 'isDualEasterEgg', 'isGodPack']) {
        for (const rarity of Object.keys(colors)) {
            assert.deepEqual(plain(HoloFX.getLight({ highestRarity: rarity, [flag]: true })), { rarity: 'UR', colors: colors.UR }, flag + ': ' + rarity);
        }
    }
    assert.deepEqual(plain(HoloFX.getLight({ rarity: 'C', highestRarity: 'RR' })), { rarity: 'RR', colors: colors.RR });
});

test('Generator 中文名与类别绑定的 spriteId 被 Sprite 原样绘制并经编号复现', () => {
    const P = loadCore();
    const atlas = new Map(P.TuxemonAtlas.map(sprite => [sprite.id, sprite]));
    for (const seed of [0, 1, 42, 123456789, 0xFFFFFFFF, 2577274412, 3072840618, 620313164]) {
        const card = P.Generator.generateFromSeed(seed);
        const bundle = P.Sprite.generateSpriteBundle(card);
        const sprite = atlas.get(card.spriteId);
        assert(sprite, 'generated sprite exists: ' + seed);
        assert.equal(bundle.spriteId, card.spriteId);
        assert.equal(P.Generator.generateFromId(card.id).card.spriteId, card.spriteId);
        assert.equal(card.creatureClass, P.Data.classifyCreature(sprite));
        assert.equal(card.archetype, P.Data.creatureArchetype(sprite));
        assert.equal(card.spriteShape, sprite.shape);
        assert(sprite.types.includes(card.primaryType));
        const creature = P.Data.CREATURE_CLASSES[card.creatureClass];
        const tier = card.speciesTier === 'normal' ? card.evolutionStage === '基础·可进化' ? 'basic' : 'evolved' : card.speciesTier;
        assert(creature.endings[tier].some(ending => card.name.endsWith(ending)), sprite.id + ': ' + card.name);
        assert(card.category.includes(creature.category), sprite.id + ': ' + card.category);
    }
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
        assert.deepEqual([sprite.width, sprite.height, sprite.frames.length, sprite.frameDuration], [64, 64, 2, 650]);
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

test('幻兽双耀 PNG 保留完整 8 字来源落款与物种位阶', () => {
    const P = loadCore();
    const sourceName = '星海梦境守护之者';
    const card = P.Generator.generateFromSeed(620313164, { sourceName });
    assert.equal(card.isDualEasterEgg, true);
    assert.equal(card.speciesTier, 'mythical');
    const factory = nativeCanvas();
    const drawn = [];
    const canvas = P.CardPNG.renderCompositeCanvas(card, null, { createCanvas(width, height) {
        const result = factory(width, height);
        const context = result.getContext('2d');
        const fillText = context.fillText.bind(context);
        context.fillText = (value, ...args) => { drawn.push(String(value)); return fillText(value, ...args); };
        return result;
    } });
    validatePNG(canvas, 1824, 1296);
    assert(drawn.includes('「' + sourceName + '」'));
    assert(drawn.includes(card.id));
    assert(drawn.includes('幻兽'));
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
        assert.deepEqual(result.art, [64, 64]);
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
