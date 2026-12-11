import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const screenshotDirectory = path.join(projectRoot, '.temp', 'screenshots');
export const pageUrl = pathToFileURL(path.join(projectRoot, 'index.html')).href;
export const forbiddenText = new RegExp(String.fromCodePoint(0x5B9D, 0x53EF, 0x68A6) + '|' + String.fromCodePoint(0x7626, 0x5305) + '|' + String.fromCodePoint(0x80A5, 0x5305) + '|L' + 'v[.]?\\s*[0-9]+|[0-9]+\\s*' + String.fromCodePoint(0x7EA7) + '|' + String.fromCodePoint(0x7B49, 0x7EA7), 'i');
export const screenshotNames = [
    '01-desktop-pack-hero-slim.png', '01b-desktop-light-theme.png', '02-desktop-pack-hero-luxury.png',
    '03-desktop-slash-in-progress.png', '04-desktop-slim-pack-opened.png', '05-desktop-luxury-pack-summary.png',
    '06-desktop-card-r-blue.png', '06b-desktop-light-cards.png', '07-desktop-card-rr-popout.png',
    '08-desktop-card-sr-fullart.png', '09-desktop-card-ur-crown-dual.png', '10-desktop-effect-tooltip.png',
    '11-mobile-pack-hero.png', '12-mobile-card-front.png', '13-mobile-card-back-flipped.png',
    '14-mobile-effect-popover.png', '15-desktop-stats-achievements.png', '16a-desktop-collection-drawer.png',
    '16b-desktop-collection-empty.png', '16c-desktop-invalid-id-error.png', '17-exported-dual-card.png', '18-exported-stats-card.png'
];

export function resolvePlaywright() {
    const roots = [projectRoot, path.join(os.homedir(), '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'node', 'node_modules'),
        path.join(os.homedir(), 'AppData', 'Roaming', 'npm', 'node_modules')];
    for (const root of roots) {
        try {
            const entry = require.resolve('playwright', { paths: [root] });
            const version = require(require.resolve('playwright/package.json', { paths: [root] })).version;
            return { ...require(entry), version, entry };
        } catch (error) {
            if (error.code !== 'MODULE_NOT_FOUND') throw error;
        }
    }
    throw new Error('本机无法解析 playwright。请先安装 Playwright，再运行 UI 验证。');
}

export async function openVerificationContext(label, options = {}) {
    const runtime = path.join(projectRoot, '.temp', 'runtime');
    await fs.mkdir(runtime, { recursive: true });
    process.env.TEMP = runtime;
    process.env.TMP = runtime;
    process.env.TMPDIR = runtime;
    const playwright = resolvePlaywright();
    const executableCandidates = [playwright.chromium.executablePath(),
        'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'];
    const executablePath = executableCandidates.find(candidate => existsSync(candidate));
    if (!executablePath) throw new Error('未找到可用 Chromium。请安装 Playwright Chromium、Chrome 或 Edge。');
    const profile = path.join(runtime, label + '-' + process.pid + '-' + Date.now());
    const context = await playwright.chromium.launchPersistentContext(profile, {
        headless: true, executablePath, artifactsDir: path.join(profile, 'artifacts'),
        downloadsPath: path.join(profile, 'downloads'), viewport: { width: 1280, height: 800 },
        deviceScaleFactor: 1, locale: 'zh-CN', offline: true, ...options
    });
    return { context, playwrightVersion: playwright.version, executablePath };
}

export function installGuards(page) {
    const errors = [];
    const externalRequests = [];
    const drawnTexts = [];
    page.on('console', message => { if (message.type() === 'error') errors.push('console.error: ' + message.text()); });
    page.on('pageerror', error => errors.push('pageerror: ' + error.message));
    page.on('request', request => { if (/^https?:/i.test(request.url())) externalRequests.push(request.url()); });
    return { errors, externalRequests, drawnTexts };
}

export async function instrumentCanvas(page) {
    await page.addInitScript(() => {
        window.__drawnTexts = [];
        const original = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
            window.__drawnTexts.push(String(text));
            return original.call(this, text, ...args);
        };
    });
}

export async function loadReady(page, suffix = '') {
    await page.goto(pageUrl + suffix, { waitUntil: 'load' });
    await page.waitForFunction(() => document.documentElement.dataset.ready === 'true');
}

export async function assertCleanPage(page, guards, label) {
    assert.deepEqual(guards.errors, [], label + ': console/page errors');
    assert.deepEqual(guards.externalRequests, [], label + ': external requests');
    const state = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth, text: document.body.textContent, drawn: window.__drawnTexts || [],
        badges: Array.from(document.querySelectorAll('.rarity-emblem')).filter(node => node.getClientRects().length).map(node => {
            const style = getComputedStyle(node);
            return { text: node.textContent, ink: style.color, background: style.backgroundColor };
        }) }));
    assert(state.scrollWidth <= state.width, label + ': document horizontal overflow ' + state.scrollWidth + '/' + state.width);
    assert(state.bodyWidth <= state.width, label + ': body horizontal overflow ' + state.bodyWidth + '/' + state.width);
    assert(!forbiddenText.test(state.text), label + ': forbidden DOM text');
    assert(!forbiddenText.test(state.drawn.join('\n')), label + ': forbidden Canvas text');
    const luminance = color => {
        const linear = color.match(/[\d.]+/g).slice(0, 3).map(Number).map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
        return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
    };
    state.badges.forEach(badge => {
        const ink = luminance(badge.ink);
        const background = luminance(badge.background);
        assert((Math.max(ink, background) + .05) / (Math.min(ink, background) + .05) >= 4.5, label + ': rarity badge contrast ' + badge.text);
    });
}

export async function findFixtures(page) {
    return page.evaluate(() => {
        const { Generator, PRNG, Data } = PixelPoke;
        const rng = PRNG.createRng(0x7092026);
        const find = predicate => Generator.findSeedMatching(predicate, { rng, maxAttempts: 1000000 });
        const common = find(card => card.rarity === 'C' && !card.isAltColor && !card.isShiny);
        const sr = find(card => card.rarity === 'SR' && !card.isAltColor && !card.isShiny);
        const dual = find(card => card.rarity === 'UR' && card.isDualEasterEgg);
        const rrShiny = find(card => card.rarity === 'RR' && card.isShiny && !card.isAltColor);
        const rare = Object.fromEntries(Data.RARITY_ORDER.map(rarity => [rarity, find(card => card.rarity === rarity && !card.isAltColor && !card.isShiny)]));
        return { common, sr, dual, rrShiny, rare, ids: Object.fromEntries([['common', common], ['sr', sr], ['dual', dual], ['rrShiny', rrShiny]].map(([key, seed]) => [key, PRNG.encodeId(seed)])) };
    });
}

async function selectId(page, id) {
    await page.click('#tab-single');
    await page.fill('#id-input', id);
    await page.click('#id-form button[type="submit"]');
    await page.waitForFunction(expected => document.querySelector('#single-detail').dataset.cardId === expected, id);
}

async function capture(page, guards, name, keepPointer = false) {
    if (!keepPointer) await page.mouse.move(4, 4);
    await page.waitForFunction(() => {
        const pack = document.querySelector('#pack-arena:not([hidden]) .booster-pack');
        if (!pack) return true;
        const style = getComputedStyle(pack);
        return Number(style.opacity) === 1 && Math.abs(new DOMMatrixReadOnly(style.transform).m42) < .1;
    });
    await assertCleanPage(page, guards, name);
    const file = path.join(screenshotDirectory, name);
    await page.screenshot({ path: file, animations: 'disabled', fullPage: name === '04-desktop-slim-pack-opened.png' });
    return file;
}

async function seedInventory(page, packIds) {
    await page.evaluate(ids => {
        const state = JSON.parse(localStorage.getItem('pixelmon_v1_state'));
        ids.forEach(id => { state.inventory[id] += 1; });
        localStorage.setItem('pixelmon_v1_state', JSON.stringify(state));
    }, packIds);
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.ready === 'true');
}

async function openAndFlip(page, id, swipe = false, sequential = false) {
    await page.click('#tab-packs');
    await page.locator('#pack-selector [data-pack="' + id + '"]').click();
    if (swipe) await swipePack(page);
    else await page.click('#tear-button');
    await page.locator('#pack-reveal').waitFor({ state: 'visible' });
    if (sequential) {
        const back = await page.locator('#reveal-next').boundingBox();
        await page.mouse.move(back.x + back.width / 2, back.y + 140);
        await page.mouse.down();
        await page.mouse.move(back.x + back.width / 2, back.y + 90, { steps: 6 });
        await page.mouse.up();
        await page.waitForFunction(() => document.querySelector('.reveal-front')?.getAttribute('role') === 'button');
        const first = await page.locator('.reveal-front .card-tilt-layer').getAttribute('data-card-id');
        await page.locator('.reveal-front').click();
        await page.waitForFunction(previous => {
            const card = document.querySelector('.reveal-front');
            return card?.getAttribute('role') === 'button' && card.querySelector('.card-tilt-layer').dataset.cardId !== previous;
        }, first);
    }
    await page.getByRole('button', { name: id === 'fat' || id === 'legend_gold_fat' ? '一键全翻 (25张)' : '一键全翻', exact: true }).click();
    await page.locator('#pack-summary').waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.querySelector('#panel-packs').getAttribute('aria-busy') === 'false');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('#pack-summary .summary-card')).every(node => !node.style.opacity || Number(node.style.opacity) > 0.99));
}

async function exportCanvas(page, fileName, kind, seed) {
    const dataUrl = await page.evaluate(({ kind, seed }) => {
        const { CardPNG, Generator, Storage, Packs } = PixelPoke;
        if (kind === 'card') return CardPNG.renderCompositeCanvas(Generator.generateFromSeed(seed)).toDataURL('image/png');
        const stats = Storage.getStats();
        return CardPNG.renderStatsCanvas(stats, { unlockedCount: stats.unlockedAchievements.length, totalAchievements: Packs.ACHIEVEMENTS.length }).toDataURL('image/png');
    }, { kind, seed });
    const bytes = Buffer.from(dataUrl.split(',')[1], 'base64');
    assert.deepEqual(Array.from(bytes.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
    const expected = kind === 'card' ? [1824, 1296] : [1080, 720];
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], expected);
    assert(bytes.length > 20000, 'rendered PNG must contain real pixel data');
    await fs.writeFile(path.join(screenshotDirectory, fileName), bytes);
}

async function assertCopyDoubleClick(page, selector, label) {
    await page.evaluate(() => {
        window.__copyVerification = { exec: document.execCommand, write: navigator.clipboard?.writeText };
        document.execCommand = () => true;
        if (navigator.clipboard) navigator.clipboard.writeText = () => Promise.resolve();
    });
    try {
        await page.click(selector);
        await page.click(selector);
        await page.waitForFunction(({ selector, label }) => document.querySelector(selector).textContent === label, { selector, label });
        await page.waitForTimeout(150);
        assert.equal(await page.locator(selector).textContent(), label, 'rapid copies restore original label');
    } finally {
        await page.evaluate(() => {
            document.execCommand = window.__copyVerification.exec;
            if (navigator.clipboard) navigator.clipboard.writeText = window.__copyVerification.write;
            delete window.__copyVerification;
        });
    }
}

async function assertPackRegressions(page, guards) {
    await loadReady(page);
    await page.evaluate(() => {
        PixelPoke.Storage.resetAll();
        const state = PixelPoke.Storage.getState();
        state.unlockedAchievements = PixelPoke.Packs.ACHIEVEMENTS.map(item => item.id);
        state.inventory.theme_flame = 1;
        state.inventory.fat = 1;
        localStorage.setItem('pixelmon_v1_state', JSON.stringify(state));
    });
    await loadReady(page);
    await page.evaluate(() => {
        window.__tearPack = PixelPoke.HoloFX.tearPack;
        PixelPoke.HoloFX.tearPack = () => Promise.reject(new Error('verification tear failure'));
    });
    await page.click('#tear-button');
    await page.waitForFunction(() => document.querySelector('#app-status').textContent.includes('verification tear failure'));
    assert.equal(await page.locator('#panel-packs').getAttribute('aria-busy'), 'false');
    assert.equal(await page.locator('#tear-button').isEnabled(), true);
    assert.equal(await page.locator('#pack-selector button:disabled').count(), 0);
    await page.evaluate(() => { PixelPoke.HoloFX.tearPack = window.__tearPack; });
    await openAndFlip(page, 'slim', true);
    await page.click('#reopen-pack');
    await page.locator('#pack-arena').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#pack-reveal').isVisible(), false);
    await page.click('#tear-button');
    await page.locator('#pack-reveal').waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.querySelector('#panel-packs').getAttribute('aria-busy') === 'false');
    await page.evaluate(() => {
        window.__dealCards = PixelPoke.HoloFX.dealCards;
        PixelPoke.HoloFX.dealCards = () => Promise.reject(new Error('verification deal failure'));
    });
    await page.getByRole('button', { name: '一键全翻', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('#app-status').textContent.includes('verification deal failure'));
    assert.equal(await page.locator('#panel-packs').getAttribute('aria-busy'), 'false');
    assert.equal(await page.locator('#pack-arena').isVisible(), true);
    assert.equal(await page.locator('#tear-button').isEnabled(), true);
    assert.equal(await page.locator('#pack-selector button:disabled').count(), 0);
    await page.evaluate(() => { PixelPoke.HoloFX.dealCards = window.__dealCards; });
    await openAndFlip(page, 'slim', true);
    await openAndFlip(page, 'theme_flame');
    assert.equal(await page.locator('#reopen-pack').isDisabled(), true);
    assert.equal(await page.locator('#reopen-pack').textContent(), '本包已开完');
    assert.equal(await page.locator('.summary-card .mini-egg').count(), await page.evaluate(() => PixelPoke.App.getPackResult().cards.filter(card => card.isAltColor || card.isShiny).length));
    await page.getByRole('button', { name: '更换卡包', exact: true }).click();
    assert.equal(await page.locator('#tear-button').textContent(), '库存已空 · 通过成就获取');
    assert.equal(await page.locator('#tear-button').isDisabled(), true);
    assert.equal(await page.locator('.tear-hint').isVisible(), false);
    assert.match(await page.locator('#pack-note').textContent(), /统计与成就.*成就奖励/);
    await page.click('#pack-help');
    assert.equal(await page.locator('#achievements-tab').getAttribute('aria-selected'), 'true');
    await page.keyboard.press('Escape');
    await page.locator('#pack-selector [data-pack="theme_flame"]').click();
    assert.equal(await page.locator('#achievements-tab').getAttribute('aria-selected'), 'true');
    await page.keyboard.press('Escape');

    await page.evaluate(() => {
        PixelPoke.Storage.resetAll();
        const state = PixelPoke.Storage.getState();
        state.unlockedAchievements = PixelPoke.Packs.ACHIEVEMENTS.map(item => item.id);
        state.inventory.fat = 1;
        localStorage.setItem('pixelmon_v1_state', JSON.stringify(state));
    });
    await loadReady(page);
    await page.evaluate(() => {
        window.__reviewTimers = { set: window.setTimeout.bind(window), clear: window.clearTimeout.bind(window), callbacks: [], canceled: [] };
        window.setTimeout = (callback, delay, ...args) => {
            const timer = window.__reviewTimers.set(callback, delay === 650 ? 60000 : delay, ...args);
            if (delay === 650) window.__reviewTimers.callbacks.push({ timer, callback, args });
            return timer;
        };
        window.clearTimeout = timer => {
            window.__reviewTimers.canceled.push(timer);
            window.__reviewTimers.clear(timer);
        };
        PixelPoke.HoloFX.tearPack = () => Promise.resolve();
        PixelPoke.HoloFX.revealCard = () => Promise.resolve();
        PixelPoke.HoloFX.dealCards = () => Promise.resolve();
    });
    const revealLast = async () => {
        await page.click('#slim-charge');
        await page.click('#tear-button');
        await page.locator('#pack-reveal').waitFor({ state: 'visible' });
        await page.click('#reveal-next');
        for (let index = 0; index < 5; index++) {
            await page.waitForFunction(() => document.querySelector('.reveal-front')?.getAttribute('role') === 'button');
            if (index < 4) await page.locator('.reveal-front').click();
        }
        await page.evaluate(() => { window.__staleAdvance = window.__reviewTimers.callbacks.at(-1); });
    };
    await revealLast();
    await page.locator('#pack-selector [data-pack="fat"]').click();
    assert.equal(await page.evaluate(() => window.__reviewTimers.canceled.includes(window.__staleAdvance.timer)), true);
    await page.click('#tear-button');
    await page.locator('#pack-reveal').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#pack-summary').isVisible(), false);
    await page.click('#reveal-next');
    await page.waitForFunction(() => document.querySelector('.reveal-front')?.getAttribute('role') === 'button');
    const before = await page.locator('#pack-reveal').textContent();
    await page.evaluate(() => window.__staleAdvance.callback(...window.__staleAdvance.args));
    assert.equal(await page.locator('#pack-reveal').textContent(), before, 'stale final-card callback cannot advance new pack');
    assert.equal(await page.evaluate(() => PixelPoke.App.getPackResult().packId), 'fat');
    await page.getByRole('button', { name: '一键全翻 (25张)', exact: true }).click();
    assert.equal(await page.locator('#reopen-pack').isDisabled(), true);
    await page.getByRole('button', { name: '返回开包台', exact: true }).click();
    assert.match(await page.locator('#tear-button').textContent(), /还差 [0-9]+ 抽免费获赠豪华补充包/);
    assert.equal(await page.locator('.tear-hint').isVisible(), false);
    await revealLast();
    await page.getByRole('button', { name: '一键全翻', exact: true }).click();
    assert.equal(await page.evaluate(() => window.__reviewTimers.canceled.includes(window.__staleAdvance.timer)), true);
    assert.equal(await page.locator('#pack-summary').isVisible(), true);
    await revealLast();
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    assert.equal(await page.evaluate(() => window.__reviewTimers.canceled.includes(window.__staleAdvance.timer)), true);
    await page.evaluate(() => {
        const now = Date.now();
        const count = PixelPoke.Storage.getState().charge.slimCount;
        for (let index = 0; index < count; index++) PixelPoke.Storage.consumePack('slim', now);
    });
    await page.click('#slim-charge');
    assert.equal(await page.locator('#tear-button').isDisabled(), true);
    assert.match(await page.locator('#tear-button').textContent(), /^标准包充能中 [(][0-9]{2}:[0-9]{2}[)]$/);
    assert.equal(await page.locator('.tear-hint').isVisible(), false);
    await assertCleanPage(page, guards, 'pack recovery and stale reveal callbacks');
}

async function assertSealedPackRegressions(page, guards) {
    await page.addInitScript(() => {
        const setInterval = window.setInterval.bind(window);
        window.__packClockTicks = [];
        window.setInterval = (callback, delay, ...args) => {
            if (delay === 1000) window.__packClockTicks.push(() => callback(...args));
            return setInterval(callback, delay, ...args);
        };
    });
    await loadReady(page);
    await page.evaluate(() => {
        PixelPoke.Storage.resetAll();
        const state = PixelPoke.Storage.getState();
        state.charge.slimCount = 0;
        state.charge.lastChargeAt = Date.now();
        state.inventory.theme_flame = 2;
        state.inventory.theme_ocean = 2;
        state.unlockedAchievements = PixelPoke.Packs.ACHIEVEMENTS.map(item => item.id);
        localStorage.setItem('pixelmon_v1_state', JSON.stringify(state));
    });
    await loadReady(page);
    await page.evaluate(() => {
        const { Packs, Storage, HoloFX } = PixelPoke;
        window.__sealedReview = { openPack: Packs.openPack, consumePack: Storage.consumePack, rolls: [], consumes: [], slashCalls: 0 };
        Packs.openPack = (packId, pity) => {
            const result = window.__sealedReview.openPack(packId, pity);
            window.__sealedReview.rolls.push({ packId, pityKey: pity.sinceRR + ':' + pity.sinceSR, result });
            return result;
        };
        HoloFX.quickSlash = () => Promise.resolve();
        HoloFX.tearPack = () => Promise.resolve();
        HoloFX.dealCards = () => Promise.resolve();
        document.querySelector('#slim-charge').click();
        document.querySelector('#fat-charge').click();
        document.querySelector('#slim-charge').click();
    });
    assert.equal(await page.evaluate(() => window.__sealedReview.rolls.length), 0, 'empty packs never roll cards');
    await page.evaluate(() => {
        PixelPoke.Storage.syncSlimCharge(Date.now() + 31000);
        window.__packClockTicks.forEach(tick => tick());
    });
    assert.equal(await page.locator('#tear-button').isEnabled(), true, 'new charge seals a pack before enabling tear');
    assert.deepEqual(await page.evaluate(() => window.__sealedReview.rolls.map(item => item.packId)), ['slim']);
    const flameRolls = () => page.evaluate(() => window.__sealedReview.rolls.filter(item => item.packId === 'theme_flame').length);
    await page.evaluate(() => {
        const select = id => document.querySelector('#pack-selector [data-pack="' + id + '"]').click();
        select('theme_flame');
        select('theme_ocean');
        select('theme_flame');
        document.querySelector('#fat-charge').click();
        select('theme_flame');
    });
    assert.equal(await flameRolls(), 1, 'switching packs reuses pending sealed result');
    assert.equal(await page.evaluate(() => window.__sealedReview.rolls.filter(item => item.packId === 'theme_ocean').length), 1);
    await page.evaluate(() => {
        const result = window.__sealedReview.openPack('slim', PixelPoke.Storage.getStats().pity);
        PixelPoke.Storage.recordPackOpen({ ...result, nextPity: { sinceRR: 1, sinceSR: 2 } }, Date.now());
        document.querySelector('#pack-selector [data-pack="theme_flame"]').click();
    });
    assert.equal(await flameRolls(), 2, 'changed pity invalidates pending result once');
    await page.evaluate(() => {
        PixelPoke.Storage.consumePack = () => ({ ok: false, reason: 'verification consume failure' });
    });
    await page.click('#tear-button');
    await page.waitForFunction(() => document.querySelector('#app-status').textContent.includes('verification consume failure'));
    assert.equal(await flameRolls(), 2, 'failed consume preserves sealed result');
    assert.equal(await page.locator('#panel-packs').getAttribute('aria-busy'), 'false');
    await page.evaluate(() => {
        PixelPoke.HoloFX.quickSlash = () => Promise.reject(new Error('verification slash failure'));
    });
    await page.click('#tear-button');
    await page.waitForFunction(() => document.querySelector('#app-status').textContent.includes('verification slash failure'));
    assert.equal(await flameRolls(), 2, 'failed quick slash preserves sealed result');
    assert.equal(await page.locator('#tear-button').isEnabled(), true);
    assert.equal(await page.locator('#pack-selector button:disabled').count(), 0);
    const before = await page.evaluate(() => {
        const { Storage, HoloFX } = PixelPoke;
        Storage.consumePack = (packId, now) => {
            window.__sealedReview.consumes.push(packId);
            return window.__sealedReview.consumePack(packId, now);
        };
        HoloFX.quickSlash = () => {
            window.__sealedReview.slashCalls++;
            return new Promise(resolve => { window.__sealedReview.finishSlash = resolve; });
        };
        return Storage.getStats();
    });
    await page.click('#tear-button');
    assert.equal(await page.locator('#panel-packs').getAttribute('aria-busy'), 'true', 'busy lock precedes quick slash');
    assert.equal(await page.locator('#pack-selector button:enabled').count(), 0);
    await page.evaluate(() => {
        document.querySelector('#pack-selector [data-pack="theme_ocean"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        document.querySelector('#slim-charge').click();
        document.querySelector('#fat-charge').click();
        window.__packClockTicks.forEach(tick => tick());
        document.querySelector('#tear-button').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await page.waitForTimeout(380);
    assert.equal(await page.locator('.booster-pack').getAttribute('data-pack'), 'theme_flame', 'selection stays locked throughout slash');
    assert.equal(await page.locator('#tear-button').isDisabled(), true, 'charge tick cannot re-enable tear during slash');
    assert.deepEqual(await page.evaluate(() => [window.__sealedReview.slashCalls, window.__sealedReview.consumes.length]), [1, 0]);
    await page.evaluate(() => {
        document.querySelector('#effect-tooltip').hidden = false;
        window.__sealedReview.finishSlash();
    });
    await page.locator('#pack-reveal').waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.querySelector('#panel-packs').getAttribute('aria-busy') === 'false');
    assert.equal(await page.locator('#effect-tooltip').evaluate(node => node.hidden), true, 'reveal transition hides tooltip');
    const after = await page.evaluate(() => ({ stats: PixelPoke.Storage.getStats(), consumes: window.__sealedReview.consumes,
        sameResult: PixelPoke.App.getPackResult() === window.__sealedReview.rolls.filter(item => item.packId === 'theme_flame').at(-1).result }));
    assert.deepEqual(after.consumes, ['theme_flame']);
    assert.equal(after.sameResult, true, 'revealed cards match cached preview exactly');
    assert.equal(after.stats.inventory.theme_flame, before.inventory.theme_flame - 1);
    assert.equal(after.stats.inventory.theme_ocean, before.inventory.theme_ocean);
    assert.equal(after.stats.charge.slimCount, before.charge.slimCount);
    assert.equal(after.stats.totalPacks, before.totalPacks + 1);
    assert.equal(await page.locator('#pack-selector button:disabled').count(), 0);
    await page.evaluate(() => {
        document.querySelector('#effect-tooltip').hidden = false;
        document.querySelector('#pack-reveal .button-group button').click();
    });
    await page.waitForFunction(() => document.querySelector('#panel-packs').getAttribute('aria-busy') === 'false');
    assert.equal(await page.locator('#effect-tooltip').evaluate(node => node.hidden), true, 'summary transition hides tooltip');
    await page.locator('#pack-selector [data-pack="theme_flame"]').click();
    assert.equal(await flameRolls(), 3, 'successful consume removes pending result even with unchanged pity');
    const afterPagehide = await page.evaluate(() => {
        window.dispatchEvent(new Event('pagehide'));
        const tooltip = document.querySelector('#effect-tooltip');
        tooltip.hidden = false;
        window.dispatchEvent(new Event('scroll'));
        const scrollHidden = tooltip.hidden;
        window.dispatchEvent(new Event('resize'));
        const resizeHidden = tooltip.hidden;
        tooltip.hidden = true;
        return [scrollHidden, resizeHidden];
    });
    assert.deepEqual(afterPagehide, [false, false], 'pagehide removes tooltip scroll and resize listeners');
    await assertCleanPage(page, guards, 'quick slash lock and sealed result cache');
}

async function assertConfettiNavigation(page, seed) {
    await loadReady(page);
    await page.evaluate(() => {
        const reset = confetti.reset;
        window.__confettiResets = 0;
        confetti.reset = () => { window.__confettiResets++; reset(); };
    });
    const checkReset = async action => {
        const before = await page.evaluate(value => { PixelPoke.HoloFX.burst(PixelPoke.Generator.generateFromSeed(value)); return window.__confettiResets; }, seed);
        await action();
        assert((await page.evaluate(() => window.__confettiResets)) > before, 'navigation clears confetti');
    };
    await checkReset(() => page.click('#tab-single'));
    await page.fill('#id-input', 'INVALID-123');
    await checkReset(() => page.click('#id-form button[type="submit"]'));
    await page.fill('#name-input', '星'.repeat(33));
    await checkReset(() => page.click('#name-form button[type="submit"]'));
    await page.click('#tab-packs');
    await checkReset(() => page.locator('#pack-selector [data-pack="slim"]').click());
}

async function assertCardAnatomy(page, container = '#single-detail', mobile = false) {
    const result = await page.locator(container).evaluate(node => {
        const front = node.querySelector('.front-face .card-tilt-layer');
        const back = node.querySelector('.back-face .card-tilt-layer');
        const size = element => [element.offsetWidth, element.offsetHeight];
        const art = front.querySelector('.sprite-art');
        const fullArt = front.querySelector('.card-fullart');
        const spirit = front.querySelector('.sprite-popout, .sr-spirit, .mobile-spirit');
        const artWindow = front.querySelector('.art-window');
        const textBlocks = Array.from(node.querySelectorAll('.move-row, .card-footer, .stat-row, .matchup-block, .info-strip, .abilities-block, .stats-block'));
        const textOverflow = textBlocks.filter(element => element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1).map(element => [element.className, element.scrollWidth, element.clientWidth, element.scrollHeight, element.clientHeight]);
        return { rarity: front.dataset.rarity, front: size(front), back: size(back), moves: front.querySelectorAll('.move-row').length,
            stats: back.querySelectorAll('.stat-row').length, art: [art.width, art.height, ...size(art)],
            fullArt: fullArt && [fullArt.width, fullArt.height, ...size(fullArt)],
            spirit: spirit && [spirit.width, spirit.height, ...size(spirit)],
            popout: spirit?.classList.contains('sprite-popout') ? artWindow.getBoundingClientRect().top - spirit.getBoundingClientRect().top : null,
            columns: getComputedStyle(node.querySelector('.card-flipper')).gridTemplateColumns,
            backVisibility: getComputedStyle(back.parentElement).backfaceVisibility,
            artRendering: getComputedStyle(art).imageRendering, textOverflow,
            contentBottom: front.querySelector('.card-footer').offsetTop + front.querySelector('.card-footer').offsetHeight,
            contentHeight: front.querySelector('.card-content').offsetHeight,
            foil: getComputedStyle(front.querySelector('.card-holo-foil')).zIndex,
            panel: getComputedStyle(front.querySelector('.card-panel')).zIndex,
            corners: (getComputedStyle(front, '::before').backgroundImage.match(/linear-gradient/g) || []).length,
            srCorners: (getComputedStyle(artWindow, '::after').backgroundImage.match(/linear-gradient/g) || []).length,
            crown: getComputedStyle(front, '::after').clipPath,
            stars: front.querySelectorAll('.corner-star').length };
    });
    const width = mobile ? Math.min(392, page.viewportSize().width - 16) : 420;
    assert.deepEqual(result.front, [width, mobile ? 532 : 600]);
    assert.deepEqual(result.back, result.front);
    assert.equal(result.moves, 4);
    assert.equal(result.stats, 6);
    assert.deepEqual(result.textOverflow, [], 'card text overflow: ' + JSON.stringify(result.textOverflow));
    assert.equal(result.contentBottom, result.contentHeight, 'front vertical budget');
    assert.equal(result.corners, 8);
    assert.deepEqual([result.foil, result.panel], ['2', '3']);
    assert.equal(result.artRendering, 'pixelated');
    if (result.rarity === 'SR') {
        assert.deepEqual(result.fullArt, mobile ? [176, 262, 352, 524] : [206, 296, 412, 592]);
        assert.deepEqual(result.spirit, mobile ? [160, 160, 160, 160] : [200, 200, 200, 200]);
        assert.equal(result.srCorners, 8);
    } else {
        assert.deepEqual(result.art, mobile ? [160, 96, 320, 192] : [192, 112, 384, 224]);
        if (result.rarity === 'RR') {
            assert.deepEqual(result.spirit, mobile ? [120, 120, 120, 120] : [160, 160, 160, 160]);
            assert.equal(Math.round(result.popout), 16);
        }
    }
    if (result.rarity === 'UR') { assert.notEqual(result.crown, 'none'); assert.equal(result.stars, 4); }
    if (!mobile) assert.equal(result.columns, '420px 420px');
    else assert.equal(result.backVisibility, 'hidden');
}

async function swipePack(page, direction = 1, fraction = 1, screenshot = null, guards = null) {
    await page.locator('.booster-pack').waitFor({ state: 'visible' });
    await page.waitForTimeout(360);
    const pack = await page.locator('.booster-pack').boundingBox();
    const arena = await page.locator('.slash-arena').boundingBox();
    const start = direction > 0 ? Math.max(arena.x + 4, pack.x - 160) : Math.min(arena.x + arena.width - 4, pack.x + pack.width + 160);
    const end = direction > 0 ? pack.x + pack.width * fraction : pack.x + pack.width * (1 - fraction);
    assert(direction > 0 ? start < pack.x : start > pack.x + pack.width, 'gesture must start outside pack');
    await page.mouse.move(start, pack.y + 40);
    await page.mouse.down();
    await page.mouse.move(end, pack.y + 40, { steps: 20 });
    if (fraction < .55) {
        const progress = await page.locator('.booster-pack').evaluate(node => Number(node.style.getPropertyValue('--tear-progress')));
        assert(progress > 0 && progress < .55, 'partial cut accumulates across pointer events');
        const pixels = await page.locator('.slash-fx-canvas').evaluate(canvas => Array.from(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data).some((value, index) => index % 4 === 3 && value > 0));
        assert.equal(pixels, true, 'real pixel blade trail');
        if (screenshot) await capture(page, guards, screenshot, true);
    }
    await page.mouse.up();
    if (fraction < .55) {
        await page.waitForFunction(() => Number(document.querySelector('.booster-pack').style.getPropertyValue('--tear-progress')) === 0);
        assert.equal(await page.locator('#pack-reveal').isVisible(), false, 'short swipe returns to sealed state');
    }
}

async function assertTheme(page, expected) {
    assert.equal(await page.locator('html').getAttribute('data-theme'), expected);
    const contrast = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        const luminance = hex => {
            const rgb = hex.trim().slice(1).match(/../g).map(value => parseInt(value, 16) / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
            return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
        };
        return ['--bg-table', '--bg-stage', '--bg-surface', '--bg-elevated'].flatMap(background => ['--ink-primary', '--ink-muted'].map(ink => {
            const a = luminance(style.getPropertyValue(background));
            const b = luminance(style.getPropertyValue(ink));
            return [ink + '/' + background, (Math.max(a, b) + .05) / (Math.min(a, b) + .05)];
        }));
    });
    contrast.forEach(([label, ratio]) => assert(ratio >= 4.5, expected + ' contrast ' + label + ': ' + ratio));
}

async function assertLightHierarchy(page) {
    const result = await page.evaluate(() => {
        const calls = [];
        const original = window.confetti;
        window.confetti = options => calls.push(options);
        try {
            const rows = ['C', 'U', 'R', 'RR', 'SR', 'UR'].map(rarity => {
                const before = calls.length;
                PixelPoke.HoloFX.burst({ rarity });
                return { rarity, light: PixelPoke.HoloFX.getLight({ rarity }), calls: calls.slice(before) };
            });
            const eggs = [{ rarity: 'C', isAltColor: true }, { rarity: 'U', isShiny: true }, { rarity: 'C', isDualEasterEgg: true }, { highestRarity: 'R', isGodPack: true }].map(card => PixelPoke.HoloFX.getLight(card).rarity);
            return { rows, eggs };
        } finally { window.confetti = original; }
    });
    const colors = { C: ['#E2E8F0', '#FFFFFF'], U: ['#7DD3FC', '#38BDF8'], R: ['#2563EB', '#93C5FD', '#FFFFFF'], RR: ['#F59E0B', '#FDE047'], SR: ['#D97706', '#FACC15', '#FFFBEB'], UR: ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#22D3EE', '#8B5CF6'] };
    const counts = { C: 0, U: 0, R: 28, RR: 48, SR: 72, UR: 110 };
    result.rows.forEach(row => {
        assert.deepEqual(row.light.colors, colors[row.rarity]);
        assert.equal(row.calls.reduce((sum, call) => sum + call.particleCount, 0), counts[row.rarity]);
        row.calls.forEach(call => assert.deepEqual(call.colors, colors[row.rarity]));
    });
    assert.deepEqual(result.eggs, ['U', 'RR', 'UR', 'UR']);
}

async function assertDesktopEffects(page, guards) {
    const move = await page.evaluate(() => PixelPoke.App.getCurrentCard().moves[0]);
    const trigger = page.locator('#single-detail .front-face .move-row').first();
    await trigger.hover();
    assert.equal(await page.locator('#effect-tooltip').isVisible(), true);
    assert.equal(await page.locator('#effect-tooltip .effect-body').textContent(), move.effect);
    await assertMoveBadges(page, '#effect-tooltip');
    assert((await page.locator('#effect-tooltip .effect-stats').textContent()).includes('命中 ' + (move.accuracy === null ? '必中' : move.accuracy + '%')));
    const box = await page.locator('#effect-tooltip').boundingBox();
    assert.equal(box.width, 288);
    assert(box.x >= 12 && box.x + box.width <= 1268 && box.y >= 12 && box.y + box.height <= 788);
    await capture(page, guards, '10-desktop-effect-tooltip.png', true);
    await page.mouse.move(4, 4);
    assert.equal(await page.locator('#effect-tooltip').isVisible(), false);
    const ability = page.locator('#single-detail .back-face .ability-chip').first();
    await ability.focus();
    assert.equal(await page.locator('#effect-tooltip .effect-body').textContent(), await page.evaluate(() => PixelPoke.App.getCurrentCard().abilities.descriptions.primary));
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#effect-tooltip').isVisible(), false);
    await trigger.focus();
    assert.equal(await page.locator('#effect-tooltip').isVisible(), true);
    await page.locator('#id-input').focus();
    assert.equal(await page.locator('#effect-tooltip').isVisible(), false);
    await page.locator('#single-detail .is-hidden-ability').focus();
    await assertHiddenAbilityBadge(page, '#effect-tooltip');
    await page.locator('#id-input').focus();
    const show = async () => {
        await page.evaluate(() => document.querySelector('#single-detail .move-row').dispatchEvent(new MouseEvent('mouseenter')));
        assert.equal(await page.locator('#effect-tooltip').isVisible(), true);
    };
    const hidden = async reason => assert.equal(await page.locator('#effect-tooltip').evaluate(node => node.hidden), true, reason);
    for (const event of ['scroll', 'resize', 'nested-scroll']) {
        await show();
        await page.evaluate(event => {
            if (event === 'nested-scroll') document.querySelector('#single-detail').dispatchEvent(new Event('scroll'));
            else window.dispatchEvent(new Event(event));
        }, event);
        await hidden(event + ' hides tooltip');
    }
    await show();
    await page.evaluate(() => document.querySelector('#tab-packs').click());
    await hidden('mode transition hides tooltip');
    await page.evaluate(() => document.querySelector('#tab-single').click());
    await show();
    await page.evaluate(() => document.querySelector('#id-form').requestSubmit());
    await hidden('detail rerender hides tooltip');
    await show();
    await page.evaluate(() => document.querySelector('#slim-charge').click());
    await hidden('pack selection hides tooltip');
    await page.evaluate(() => document.querySelector('#tab-single').click());
}

async function assertMoveBadges(page, host) {
    const badges = await page.locator(host).evaluate(node => {
        const move = PixelPoke.App.getCurrentCard().moves[0];
        const type = node.querySelector('.type-badge');
        const category = node.querySelector('.move-category');
        const style = getComputedStyle(category);
        return { type: type.textContent, typeColor: type.style.getPropertyValue('--badge-bg'), typeInk: type.style.getPropertyValue('--badge-ink'),
            typeHeight: type.getBoundingClientRect().height, category: category.dataset.category, categoryColor: style.backgroundColor,
            categoryInk: style.color, categoryHeight: category.getBoundingClientRect().height, expected: PixelPoke.Data.TYPE_MAP[move.type] };
    });
    assert.equal(badges.type, badges.expected.name);
    assert.equal(badges.typeColor, badges.expected.color);
    assert.equal(badges.typeInk, badges.expected.textColor);
    assert.equal(badges.typeHeight, 20);
    assert.equal(badges.categoryHeight, 20);
    assert.equal(badges.categoryColor, { '物理': 'rgb(185, 56, 21)', '特殊': 'rgb(30, 64, 175)', '变化': 'rgb(71, 85, 105)' }[badges.category]);
    assert.equal(badges.categoryInk, 'rgb(255, 255, 255)');
}

async function assertHiddenAbilityBadge(page, host) {
    const badge = await page.locator(host + ' .effect-badge').evaluate(node => {
        const style = getComputedStyle(node);
        return [node.textContent, style.backgroundColor, style.color, style.borderColor];
    });
    assert.deepEqual(badge, ['隐藏特性 · 梦特', 'rgb(254, 240, 138)', 'rgb(89, 52, 0)', 'rgb(202, 138, 4)']);
}

async function assertPackGround(page, light = false) {
    const bounds = await page.evaluate(() => {
        const pack = document.querySelector('.booster-pack').getBoundingClientRect();
        const ground = document.querySelector('.pack-ground').getBoundingClientRect();
        const button = document.querySelector('#tear-button').getBoundingClientRect();
        return { packBottom: pack.bottom, groundTop: ground.top, groundBottom: ground.bottom, buttonTop: button.top,
            color: getComputedStyle(document.querySelector('.pack-ground')).backgroundColor };
    });
    assert(bounds.groundTop >= bounds.packBottom - .5 && bounds.groundTop <= bounds.packBottom + 4, 'shadow starts at pack bottom: ' + JSON.stringify(bounds));
    assert(bounds.groundBottom <= bounds.buttonTop, 'shadow stays above quick slash button: ' + JSON.stringify(bounds));
    if (light) assert.equal(bounds.color, 'rgba(15, 23, 42, 0.14)');
}

export async function runVerification() {
    const startedAt = Date.now();
    await fs.mkdir(screenshotDirectory, { recursive: true });
    const desktop = await openVerificationContext('verify-desktop');
    const context = desktop.context;
    let mobileContext;
    try {
        const page = context.pages()[0] || await context.newPage();
        page.setDefaultTimeout(10000);
        const guards = installGuards(page);
        await instrumentCanvas(page);
        await loadReady(page);
        assert.equal(await page.evaluate(() => PixelPoke.Storage.isMuted()), true);
        assert.equal(await page.locator('#audio-toggle').getAttribute('aria-pressed'), 'false');
        await assertTheme(page, 'dark');
        await assertLightHierarchy(page);
        assert.deepEqual(await page.locator('.booster-pack').evaluate(node => [node.offsetWidth, node.offsetHeight]), [260, 376]);
        assert.equal(await page.locator('.tear-handle, [role="slider"]').count(), 0);
        assert((await page.locator('#pack-arena').boundingBox()).y + 504 <= 800);
        await capture(page, guards, '01-desktop-pack-hero-slim.png');
        await page.click('#theme-toggle');
        await assertTheme(page, 'light');
        await page.reload();
        await page.waitForFunction(() => document.documentElement.dataset.ready === 'true');
        await assertTheme(page, 'light');
        await assertPackGround(page, true);
        await capture(page, guards, '01b-desktop-light-theme.png');
        await page.click('#theme-toggle');
        await assertTheme(page, 'dark');
        const fixtures = await findFixtures(page);
        await page.locator('#pack-selector [data-pack="fat"]').click();
        assert.deepEqual(await page.locator('.booster-pack').evaluate(node => [node.offsetWidth, node.offsetHeight]), [284, 396]);
        assert.equal(await page.locator('#tear-button').isDisabled(), true);
        assert.match(await page.locator('#tear-button').textContent(), /还差 [0-9]+ 抽免费获赠豪华补充包/);
        await capture(page, guards, '02-desktop-pack-hero-luxury.png');
        await page.locator('#pack-selector [data-pack="slim"]').click();
        await swipePack(page, 1, .4, '03-desktop-slash-in-progress.png', guards);
        await swipePack(page, -1, .54);
        await swipePack(page, -1, .56);
        await page.locator('#pack-reveal').waitFor({ state: 'visible' });
        await page.locator('#reveal-next').focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.querySelector('.reveal-front')?.getAttribute('role') === 'button');
        await page.getByRole('button', { name: '一键全翻', exact: true }).click();
        await page.waitForFunction(() => document.querySelector('#panel-packs').getAttribute('aria-busy') === 'false');
        assert.equal(await page.locator('#pack-summary .summary-card').count(), 5);
        await assertCardAnatomy(page, '#summary-detail');
        if (await page.locator('#achievement-toast').isVisible()) await page.click('#toast-close');
        await page.evaluate(() => scrollTo(0, 0));
        await capture(page, guards, '04-desktop-slim-pack-opened.png');
        const opened = await page.evaluate(() => PixelPoke.Storage.getStats().totalPacks);
        await page.click('#reopen-pack');
        await page.waitForTimeout(450);
        assert.equal(await page.locator('#pack-arena').isVisible(), true);
        assert.equal(await page.locator('#pack-reveal').isVisible(), false);
        assert.equal(await page.locator('.booster-pack.is-opening').count(), 0);
        assert.equal(await page.evaluate(() => PixelPoke.Storage.getStats().totalPacks), opened);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        for (let index = 0; index < 9; index++) await openAndFlip(page, 'slim');
        assert.equal(await page.evaluate(() => PixelPoke.Storage.getStats().totalCards), 50);
        assert((await page.evaluate(() => PixelPoke.Storage.getState().inventory.fat)) >= 1);
        await openAndFlip(page, 'fat');
        assert.equal(await page.locator('.fat-grid .summary-card').count(), 25);
        assert.equal(await page.locator('.fat-grid').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length), 5);
        if (await page.locator('#achievement-toast').isVisible()) await page.click('#toast-close');
        await page.evaluate(() => scrollTo(0, 0));
        await capture(page, guards, '05-desktop-luxury-pack-summary.png');
        await page.click('[data-filter="rare"]');
        assert((await page.locator('.fat-grid .summary-card').count()) >= 5);
        await page.click('[data-filter="egg"]');
        assert.equal(await page.locator('.fat-grid .summary-card').count(), await page.evaluate(() => PixelPoke.App.getPackResult().cards.filter(card => card.isAltColor || card.isShiny).length));
        await page.click('[data-filter="all"]');
        await page.locator('.fat-grid .summary-card').nth(12).click();
        await assertCardAnatomy(page, '#focus-detail');
        assert.match(await page.locator('#focus-position').textContent(), /13 \/ 25/);
        await page.keyboard.press('ArrowRight');
        assert.match(await page.locator('#focus-position').textContent(), /14 \/ 25/);
        await page.keyboard.press('Escape');
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        for (const rarity of ['C', 'U', 'R', 'RR', 'SR', 'UR']) {
            const id = await page.evaluate(seed => PixelPoke.PRNG.encodeId(seed), fixtures.rare[rarity]);
            await selectId(page, id);
            await page.evaluate(() => scrollTo(0, 0));
            await assertCardAnatomy(page);
            if (rarity === 'R') {
                await capture(page, guards, '06-desktop-card-r-blue.png');
                await page.click('#theme-toggle');
                await assertTheme(page, 'light');
                await capture(page, guards, '06b-desktop-light-cards.png');
                await page.locator('#single-detail .move-row').first().focus();
                assert.equal(await page.locator('#effect-tooltip').isVisible(), true);
                await page.keyboard.press('Escape');
                await page.click('#theme-toggle');
            }
            if (rarity === 'RR') await capture(page, guards, '07-desktop-card-rr-popout.png');
            if (rarity === 'SR') await capture(page, guards, '08-desktop-card-sr-fullart.png');
        }
        await selectId(page, fixtures.ids.dual);
        await page.evaluate(() => scrollTo(0, 0));
        assert.equal(await page.evaluate(() => PixelPoke.App.getCurrentCard().maxIvCount >= 5), true);
        await assertCardAnatomy(page);
        await capture(page, guards, '09-desktop-card-ur-crown-dual.png');
        await assertDesktopEffects(page, guards);
        await page.click('#single-detail .collect-button');
        await selectId(page, fixtures.ids.sr);
        await page.click('#single-detail .collect-button');
        const sr = page.locator('#single-detail .front-face .card-tilt-layer');
        const bounds = await sr.boundingBox();
        await page.mouse.move(bounds.x + bounds.width * .9, bounds.y + 140);
        await page.waitForTimeout(350);
        const tilt = await sr.evaluate(node => [parseFloat(node.style.getPropertyValue('--rx')), parseFloat(node.style.getPropertyValue('--ry')), parseFloat(node.style.getPropertyValue('--hyp'))]);
        assert(Math.abs(tilt[0]) <= 12 && Math.abs(tilt[1]) <= 12 && tilt[2] > 0);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const neutral = await sr.evaluate(node => [getComputedStyle(node).getPropertyValue('--rx').trim(), getComputedStyle(node).getPropertyValue('--ry').trim()]);
        assert.deepEqual(neutral, ['0deg', '0deg']);
        await page.mouse.move(4, 4);
        await page.click('#stats-button');
        assert.equal(await page.locator('.discovery-wall .type-tile').count(), 18);
        assert.equal(await page.locator('.rarity-row').count(), 6);
        assert.equal(await page.locator('.progress-row').count(), 3);
        assert.equal(await page.locator('.record-card').count(), 2);
        await capture(page, guards, '15-desktop-stats-achievements.png');
        await page.click('#achievements-tab');
        assert.equal(await page.locator('.achievement-row').count(), 15);
        assert((await page.locator('.achievement-row.is-unlocked').count()) >= 2);
        await page.locator('.achievement-row').last().scrollIntoViewIfNeeded();
        assert.equal(await page.locator('.achievement-row').last().isVisible(), true);
        await page.keyboard.press('Escape');
        await page.click('#collection-button');
        assert.equal(await page.locator('.collection-row').count(), 2);
        await capture(page, guards, '16a-desktop-collection-drawer.png');
        await page.locator('.collection-inspect').first().click();
        await assertCardAnatomy(page, '#focus-detail');
        await page.locator('#focus-detail .move-row').first().evaluate(node => node.dispatchEvent(new MouseEvent('mouseenter')));
        assert.equal(await page.locator('#effect-tooltip').isVisible(), true);
        await page.evaluate(() => document.querySelector('#focus-close').click());
        assert.equal(await page.locator('#effect-tooltip').evaluate(node => node.hidden), true, 'closing focus hides tooltip');
        await page.keyboard.press('Escape');
        await page.click('#collection-button');
        await page.locator('.collection-remove').first().click();
        await page.locator('.collection-remove').first().click();
        assert.match(await page.locator('#collection-content').textContent(), /还没有收藏的精灵/);
        await capture(page, guards, '16b-desktop-collection-empty.png');
        await page.keyboard.press('Escape');
        await page.fill('#id-input', 'INVALID-123');
        await page.click('#id-form button[type="submit"]');
        assert.equal(await page.locator('#id-error').isVisible(), true);
        assert.equal(await page.locator('#id-input').getAttribute('aria-invalid'), 'true');
        await page.evaluate(() => scrollTo(0, 0));
        await capture(page, guards, '16c-desktop-invalid-id-error.png');
        const beforeLookup = await page.evaluate(() => PixelPoke.Storage.getStats().totalCards);
        for (const suffix of ['?id=INVALID-123', '?id=', '?id=NO!0000-005F', '?id=NO.0000-005G', '?name=' + encodeURIComponent('星'.repeat(33))]) {
            await loadReady(page, suffix);
            assert.equal(await page.locator('#id-error').isVisible(), true);
            assert.equal(await page.locator('#single-detail .card-flipper').count(), 0);
        }
        await loadReady(page, '?id=' + encodeURIComponent(fixtures.ids.dual));
        assert.equal(await page.evaluate(() => PixelPoke.Storage.getStats().totalCards), beforeLookup);
        await loadReady(page, '?name=' + encodeURIComponent('星河旅人'));
        assert.equal(await page.evaluate(() => PixelPoke.Storage.getStats().totalCards), beforeLookup);
        await page.fill('#name-input', '星河旅人');
        await page.click('#name-form button[type="submit"]');
        await page.click('#name-form button[type="submit"]');
        assert.equal(await page.evaluate(() => PixelPoke.Storage.getStats().totalCards), beforeLookup + 1);
        await assertCopyDoubleClick(page, '#single-detail .share-button', '复制分享链接');
        await page.evaluate(() => {
            window.__copyOriginal = { exec: document.execCommand, write: navigator.clipboard?.writeText };
            document.execCommand = () => false;
            if (navigator.clipboard) navigator.clipboard.writeText = () => Promise.reject(new DOMException('verification permission denied', 'NotAllowedError'));
        });
        await page.click('#single-detail .share-button');
        await page.locator('#copy-fallback').waitFor({ state: 'visible' });
        assert((await page.locator('#copy-text').inputValue()).includes('?id='));
        await page.evaluate(() => { document.execCommand = window.__copyOriginal.exec; if (navigator.clipboard) navigator.clipboard.writeText = window.__copyOriginal.write; });
        await page.click('#copy-dismiss');
        const cardDownloadEvent = page.waitForEvent('download');
        await page.click('#single-detail .save-card-button');
        const cardDownload = await cardDownloadEvent;
        assert.equal(await cardDownload.failure(), null);
        const bytes = await fs.readFile(await cardDownload.path());
        assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1824, 1296]);
        await page.click('#stats-button');
        const statsDownloadEvent = page.waitForEvent('download');
        await page.click('#save-stats');
        const statsDownload = await statsDownloadEvent;
        assert.equal(await statsDownload.failure(), null);
        const statsBytes = await fs.readFile(await statsDownload.path());
        assert.deepEqual([statsBytes.readUInt32BE(16), statsBytes.readUInt32BE(20)], [1080, 720]);
        await assertCopyDoubleClick(page, '#copy-report', '复制欧气战报');
        await page.keyboard.press('Escape');
        await page.click('#audio-toggle');
        assert.equal(await page.evaluate(() => PixelPoke.Storage.isMuted()), false);
        await page.click('#audio-toggle');
        assert.equal(await page.evaluate(() => PixelPoke.Storage.isMuted()), true);
        await exportCanvas(page, '17-exported-dual-card.png', 'card', fixtures.dual);
        await exportCanvas(page, '18-exported-stats-card.png', 'stats');
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await assertConfettiNavigation(page, fixtures.dual);
        await assertSealedPackRegressions(page, guards);
        await assertPackRegressions(page, guards);
        await assertCleanPage(page, guards, 'desktop final');
        const mobile = await openVerificationContext('verify-mobile', { viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
        mobileContext = mobile.context;
        const phone = mobileContext.pages()[0] || await mobileContext.newPage();
        phone.setDefaultTimeout(10000);
        const mobileGuards = installGuards(phone);
        await instrumentCanvas(phone);
        await loadReady(phone);
        assert.equal(await phone.evaluate(() => PixelPoke.Storage.isMuted()), true);
        const chrome = await phone.locator('.mode-tabs').boundingBox();
        assert(chrome.y + chrome.height <= 112, 'mobile chrome <=112px');
        assert.equal((await phone.locator('.pack-selector').boundingBox()).height, 48);
        assert.deepEqual(await phone.locator('.booster-pack').evaluate(node => [node.offsetWidth, node.offsetHeight]), [232, 336]);
        await assertPackGround(phone);
        await capture(phone, mobileGuards, '11-mobile-pack-hero.png');
        await loadReady(phone, '?id=' + encodeURIComponent(fixtures.ids.dual));
        await assertCardAnatomy(phone, '#single-detail', true);
        const flipBox = await phone.locator('#single-detail .flip-button').boundingBox();
        assert(flipBox.y + flipBox.height <= 812, 'mobile flip button must fit first screen');
        await capture(phone, mobileGuards, '12-mobile-card-front.png');
        await phone.locator('#single-detail .front-face .move-row').first().tap();
        assert.equal(await phone.locator('#effect-sheet').isVisible(), true);
        assert.equal(await phone.locator('#single-detail .card-flipper').evaluate(node => node.classList.contains('is-flipped')), false);
        assert.equal(await phone.locator('#effect-sheet .effect-body').textContent(), await phone.evaluate(() => PixelPoke.App.getCurrentCard().moves[0].effect));
        await assertMoveBadges(phone, '#effect-sheet');
        await capture(phone, mobileGuards, '14-mobile-effect-popover.png');
        await phone.click('#effect-sheet-close');
        assert.equal(await phone.locator('#effect-sheet').isVisible(), false);
        await phone.click('#single-detail .flip-button');
        await phone.waitForTimeout(450);
        assert.equal(await phone.locator('#single-detail .flip-button').textContent(), '↺ 翻回正面');
        await capture(phone, mobileGuards, '13-mobile-card-back-flipped.png');
        await phone.locator('#single-detail .back-face .ability-chip').first().tap();
        assert.equal(await phone.locator('#single-detail .card-flipper').evaluate(node => node.classList.contains('is-flipped')), true);
        assert.equal(await phone.locator('#effect-sheet .effect-body').textContent(), await phone.evaluate(() => PixelPoke.App.getCurrentCard().abilities.descriptions.primary));
        await phone.keyboard.press('Escape');
        assert.equal(await phone.locator('#effect-sheet').isVisible(), false);
        await phone.locator('#single-detail .back-face .is-hidden-ability').tap();
        await assertHiddenAbilityBadge(phone, '#effect-sheet');
        await phone.click('#effect-sheet-close');
        await phone.locator('#single-detail .back-face .ability-chip').first().tap();
        await phone.click('#effect-scrim', { position: { x: 4, y: 4 } });
        assert.equal(await phone.locator('#effect-sheet').isVisible(), false);
        for (const seed of [fixtures.rare.RR, fixtures.sr]) {
            const id = await phone.evaluate(value => PixelPoke.PRNG.encodeId(value), seed);
            await selectId(phone, id);
            await assertCardAnatomy(phone, '#single-detail', true);
        }
        await phone.emulateMedia({ reducedMotion: 'reduce' });
        await openAndFlip(phone, 'slim', false, true);
        await assertCleanPage(phone, mobileGuards, 'mobile reduced motion open');
        await seedInventory(phone, ['fat']);
        await openAndFlip(phone, 'fat');
        assert.equal(await phone.locator('.fat-grid').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length), 3);
        await phone.locator('.fat-grid .summary-card').last().click();
        await assertCardAnatomy(phone, '#focus-detail', true);
        await phone.click('#focus-detail .flip-button');
        assert.equal(await phone.locator('#focus-detail .flip-button').textContent(), '↺ 翻回正面');
        await phone.click('#focus-close');
        await phone.click('#stats-button');
        assert.equal(await phone.locator('.discovery-wall').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length), 3);
        await assertCleanPage(phone, mobileGuards, 'mobile stats');
        await phone.keyboard.press('Escape');
        await seedInventory(phone, ['theme_flame', 'theme_ocean', 'theme_forest', 'theme_mystic', 'theme_iron', 'special_holo', 'special_alt', 'special_shiny', 'special_fullart', 'legend_gold_fat']);
        await phone.click('#tab-packs');
        for (const id of ['theme_flame', 'theme_ocean', 'theme_forest', 'theme_mystic', 'theme_iron', 'special_holo', 'special_alt', 'special_shiny', 'special_fullart', 'legend_gold_fat']) {
            await phone.locator('#pack-selector [data-pack="' + id + '"]').click();
            assert.equal(await phone.locator('.booster-pack').getAttribute('data-pack'), id);
            const pixels = await phone.locator('.pack-emblem').evaluate(canvas => Array.from(canvas.getContext('2d').getImageData(0, 0, 16, 16).data).filter((value, index) => index % 4 === 3 && value > 0).length);
            assert(pixels > 20, id + ': real pixel emblem');
        }
        await openAndFlip(phone, 'legend_gold_fat');
        assert.equal(await phone.evaluate(() => PixelPoke.App.getPackResult().highestRarity), 'UR');
        await assertCleanPage(phone, mobileGuards, 'mobile final');
        const files = [];
        for (const name of screenshotNames) {
            const file = path.join(screenshotDirectory, name);
            const stat = await fs.stat(file);
            assert(stat.size > 1000, name + ': non-empty image');
            assert(stat.mtimeMs >= startedAt, name + ': refreshed in this run');
            files.push({ path: file, bytes: stat.size });
        }
        console.log('Playwright ' + desktop.playwrightVersion + ' · ' + desktop.executablePath);
        console.log('PASS: file:// offline; desktop 1280×800; mobile 375×812; dark/light; bidirectional slash; quick slash lock; sealed result cache; sealed reopen; tooltip dismissal; semantic badges; pack ground; tooltips/popover; reduced motion; all UI flows');
        console.log('console.error=0; pageerror=0; external requests=0; horizontal overflow=0; forbidden DOM/Canvas text=0; default audio=muted');
        console.log('PNG exports: 1824×1296 / 1080×720; fresh screenshots: ' + files.length + '/' + screenshotNames.length);
        files.forEach(file => console.log(file.path + ' (' + file.bytes + ' bytes)'));
        return files;
    } finally {
        if (mobileContext) await mobileContext.close();
        await context.close();
    }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await runVerification();
