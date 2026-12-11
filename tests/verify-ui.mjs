import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const screenshotDirectory = path.join(projectRoot, '.temp', 'screenshots', 'v3');
export const pageUrl = pathToFileURL(path.join(projectRoot, 'index.html')).href;
export const forbiddenText = new RegExp(String.fromCodePoint(0x5B9D, 0x53EF, 0x68A6) + '|' + String.fromCodePoint(0x7626, 0x5305) + '|' + String.fromCodePoint(0x80A5, 0x5305) + '|L' + 'v[.]?\\s*[0-9]+|[0-9]+\\s*' + String.fromCodePoint(0x7EA7) + '|' + String.fromCodePoint(0x7B49, 0x7EA7), 'i');
export const screenshotNames = [
    '01-1920-dark-pack.png', '02-1920-light-pack.png', '03-1280-dark-pack.png', '04-1280-light-pack.png',
    '05-1920-slash-in-progress.png', '06-1920-slim-pack-opened.png', '07-1920-luxury-pack-summary.png',
    '08-1920-card-c-normal-no-ha.png', '09-1920-card-rr-pseudo.png', '10-1920-card-sr-legendary-fullart.png',
    '11-1920-card-ur-mythical-dual-word.png', '12-1920-effect-tooltip.png', '13-1920-stats-achievements.png',
    '14-1920-collection-drawer.png', '15-375-mobile-pack-dark.png', '16-375-mobile-pack-light.png',
    '17-375-mobile-card-front.png', '18-375-mobile-card-back.png', '19-375-mobile-effect-popover.png',
    '20-exported-dual-card-png.png', '21-exported-stats-card-png.png',
    '05b-1920-pack-reveal.png', '13b-1920-achievements-tab.png',
    '22-sprite-species-check.png', '23-five-tier-pack-fx.png'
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
        downloadsPath: path.join(profile, 'downloads'), viewport: { width: 1920, height: 1080 },
        deviceScaleFactor: 1, locale: 'zh-CN', offline: true, ...options
    });
    return { context, playwrightVersion: playwright.version, executablePath };
}

export function installGuards(page) {
    const errors = [];
    const externalRequests = [];
    const drawnTexts = [];
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', message => { if (message.type() === 'error') { consoleErrors.push(message.text()); errors.push('console.error: ' + message.text()); } });
    page.on('pageerror', error => { pageErrors.push(error.message); errors.push('pageerror: ' + error.message); });
    page.on('request', request => { if (/^https?:/i.test(request.url())) externalRequests.push(request.url()); });
    return { errors, consoleErrors, pageErrors, externalRequests, drawnTexts };
}

export async function instrumentCanvas(page) {
    await page.addInitScript(() => {
        window.__drawnTexts = [];
        for (const method of ['fillText', 'strokeText']) {
            const original = CanvasRenderingContext2D.prototype[method];
            CanvasRenderingContext2D.prototype[method] = function (text, ...args) {
                window.__drawnTexts.push(String(text));
                return original.call(this, text, ...args);
            };
        }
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
    assert(!/[★◆✦✓—]/u.test(state.text), label + ': pixel icons and clean DOM copy');
    assert(!/[★◆✦]/u.test(state.drawn.join('\n')), label + ': pixel emblems in PNG exports');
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
        const common = 3081422486;
        const rr = 2577274412;
        const sr = 3072840618;
        const dual = 620313164;
        const hidden = 1697529952;
        const rrShiny = find(card => card.rarity === 'RR' && card.isShiny && !card.isAltColor);
        const rare = Object.fromEntries(Data.RARITY_ORDER.map(rarity => [rarity, find(card => card.rarity === rarity && !card.isAltColor && !card.isShiny)]));
        return { common, rr, sr, dual, hidden, rrShiny, rare, rareIds: Object.fromEntries(Object.entries(rare).map(([rarity, seed]) => [rarity, PRNG.encodeId(seed)])),
            ids: Object.fromEntries(Object.entries({ common, rr, sr, dual, hidden, rrShiny }).map(([key, seed]) => [key, PRNG.encodeId(seed)])) };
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
    await waitForSummaryReady(page);
    await assertCleanPage(page, guards, name);
    await page.evaluate(() => confetti.reset());
    const file = path.join(screenshotDirectory, name);
    await page.screenshot({ path: file, animations: 'disabled' });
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

async function openAndFlip(page, id, swipe = false, sequential = false, beforeFlipAll = null) {
    await page.click('#tab-packs');
    await page.locator('#pack-selector .pack-option[data-pack="' + id + '"]').click();
    if (swipe) await swipePack(page);
    else await page.click('#tear-button');
    await page.locator('#pack-reveal').waitFor({ state: 'visible' });
    if (beforeFlipAll) await beforeFlipAll();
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
    await waitForSummaryReady(page);
}

async function waitForSummaryReady(page) {
    await page.waitForFunction(() => Array.from(document.querySelectorAll('#pack-summary:not([hidden]) .summary-card')).every(node => {
        const style = getComputedStyle(node);
        const matrix = new DOMMatrixReadOnly(style.transform);
        return Number(style.opacity) === 1 && Math.abs(matrix.a - 1) < .000001 && Math.abs(matrix.d - 1) < .000001 && Math.abs(matrix.m42) < .1;
    }));
}

async function exportCanvas(page, fileName, kind) {
    const downloadEvent = page.waitForEvent('download');
    await page.click(kind === 'card' ? '#single-detail .save-card-button' : '#save-stats');
    const download = await downloadEvent;
    assert.equal(await download.failure(), null, kind + ': browser download succeeds');
    await download.saveAs(path.join(screenshotDirectory, fileName));
    const bytes = await fs.readFile(path.join(screenshotDirectory, fileName));
    assert.deepEqual(Array.from(bytes.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
    const expected = kind === 'card' ? [1824, 1296] : [1080, 720];
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], expected);
    assert(bytes.length > 20000, 'rendered PNG must contain real pixel data');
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
    await page.locator('#pack-selector .pack-option[data-pack="theme_flame"]').click();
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
    await page.locator('#pack-selector .pack-option[data-pack="fat"]').click();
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
        const select = id => document.querySelector('#pack-selector .pack-option[data-pack="' + id + '"]').click();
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
        document.querySelector('#pack-selector .pack-option[data-pack="theme_flame"]').click();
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
        document.querySelector('#pack-selector .pack-option[data-pack="theme_ocean"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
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
    await page.locator('#pack-selector .pack-option[data-pack="theme_flame"]').click();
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
    await checkReset(() => page.locator('#pack-selector .pack-option[data-pack="slim"]').click());
}

async function assertCardAnatomy(page, container = '#single-detail', mobile = false) {
    const result = await page.locator(container).evaluate(node => {
        const front = node.querySelector('.front-face .card-tilt-layer');
        const back = node.querySelector('.back-face .card-tilt-layer');
        const size = element => [element.offsetWidth, element.offsetHeight];
        const art = front.querySelector('.sprite-art');
        const fullArt = front.querySelector('.card-fullart');
        const spirit = front.querySelector('.sprite-popout, .sr-spirit');
        const artWindow = front.querySelector('.art-window');
        const spriteBounds = spirit?.getBoundingClientRect();
        const headerBounds = front.querySelector('.card-header').getBoundingClientRect();
        const stripBounds = front.querySelector('.info-strip').getBoundingClientRect();
        const textBlocks = Array.from(node.querySelectorAll('.move-row, .card-footer, .stat-row, .matchup-block, .info-strip, .abilities-block, .stats-block'));
        const textOverflow = textBlocks.filter(element => element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1).map(element => [element.className, element.scrollWidth, element.clientWidth, element.scrollHeight, element.clientHeight]);
        return { rarity: front.dataset.rarity, front: size(front), back: size(back), moves: front.querySelectorAll('.move-row').length,
            stats: back.querySelectorAll('.stat-row').length, art: [art.width, art.height, ...size(art)],
            fullArt: fullArt && [fullArt.width, fullArt.height, ...size(fullArt)],
            spirit: spirit && [spirit.width, spirit.height, ...size(spirit)],
            spiritCSS: spirit && [parseFloat(getComputedStyle(spirit).width), parseFloat(getComputedStyle(spirit).height)],
            spiritClear: !spirit || spriteBounds.top >= headerBounds.bottom && spriteBounds.bottom <= stripBounds.top,
            mobileOverlays: front.querySelectorAll('.mobile-spirit').length, artLayers: artWindow.querySelectorAll('canvas').length,
            frontCrests: front.querySelectorAll('.tier-crest').length, backCrests: back.querySelectorAll('.tier-crest').length,
            gyroVisible: getComputedStyle(node.querySelector('.gyro-toggle')).display !== 'none',
            hoverDesktop: matchMedia('(min-width: 960px) and (hover: hover)').matches,
            toolsColumns: getComputedStyle(node.querySelector('.card-utilities')).gridTemplateColumns.split(' ').length,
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
    const wide = page.viewportSize().width >= 1600;
    const width = mobile ? Math.min(392, page.viewportSize().width - 16) : wide ? 440 : 420;
    assert.deepEqual(result.front, [width, mobile ? 532 : wide ? 624 : 600]);
    assert.deepEqual(result.back, result.front);
    assert.equal(result.moves, 4);
    assert.equal(result.stats, 6);
    assert.deepEqual(result.textOverflow, [], 'card text overflow: ' + JSON.stringify(result.textOverflow));
    assert.equal(result.contentBottom, result.contentHeight, 'front vertical budget');
    assert.equal(result.corners, 8);
    assert.deepEqual([result.foil, result.panel], ['2', '3']);
    assert.equal(result.artRendering, 'pixelated');
    assert.equal(result.mobileOverlays, 0, 'no duplicate mobile sprite canvas');
    assert.equal(result.backCrests, result.frontCrests, 'one matching species crest on each face');
    assert(result.backCrests <= 1, 'card back has at most one species crest');
    assert.equal(result.spiritClear, true, 'sprite avoids title and info strip');
    if (result.spirit) assert.deepEqual(result.spiritCSS, result.spirit.slice(0, 2), 'sprite CSS and canvas buffer match exactly 1:1');
    if (result.hoverDesktop) { assert.equal(result.gyroVisible, false, 'hover desktop hides gyro'); assert.equal(result.toolsColumns, 3); }
    if (mobile) { assert.equal(result.gyroVisible, true, 'mobile keeps gyro'); assert.equal(result.toolsColumns, 2); }
    if (result.rarity === 'SR') {
        assert.deepEqual(result.fullArt, mobile ? [352, 524, 352, 524] : wide ? [432, 616, 432, 616] : [412, 592, 412, 592]);
        assert.deepEqual(result.spirit, mobile ? [128, 128, 128, 128] : [192, 192, 192, 192]);
        assert.equal(result.srCorners, 8);
    } else {
        assert.deepEqual(result.art, mobile ? [320, 192, 320, 192] : [384, 224, 384, 224]);
        if (result.rarity === 'RR') {
            assert.deepEqual(result.spirit.slice(0, 2), mobile ? [128, 128] : [192, 192]);
            assert.equal(Math.round(result.popout), 4);
        }
        if (mobile && ['C', 'U', 'R', 'UR'].includes(result.rarity)) {
            assert.equal(result.spirit, null, 'ordinary mobile card uses only sprite-art');
            assert.equal(result.artLayers, 1);
            assert.equal(await page.locator(container + ' .sprite-art').evaluate(canvas => {
                const card = PixelPoke.Generator.generateFromSeed(Number(canvas.dataset.seed));
                const bundle = PixelPoke.Sprite.generateSpriteBundle(card);
                if (bundle.width !== 64 || bundle.height !== 64) return false;
                const drawn = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
                const left = Math.round((canvas.width - 128) / 2);
                const top = canvas.height - 128 - 8;
                return bundle.frames.some(frame => {
                    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
                        const source = (y * 64 + x) * 4;
                        if (frame.data[source + 3] !== 255) continue;
                        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
                            const target = ((top + y * 2 + dy) * canvas.width + left + x * 2 + dx) * 4;
                            for (let channel = 0; channel < 4; channel++) if (drawn[target + channel] !== frame.data[source + channel]) return false;
                        }
                    }
                    return true;
                });
            }), true, 'ordinary mobile sprite uses crisp 2× source pixels');
        }
    }
    if (result.rarity === 'UR') { assert.notEqual(result.crown, 'none'); assert.equal(result.stars, 4); }
    if (!mobile) assert.equal(result.columns, width + 'px ' + width + 'px');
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
    for (let step = 1; step <= 20; step++) {
        await page.mouse.move(start + (end - start) * step / 20, pack.y + 40);
        await page.waitForTimeout(24);
    }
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
        return ['--surface-mat', '--surface-tray', '--surface-raised', '--surface-recessed'].flatMap(background => ['--ink-1', '--ink-2', '--ink-3'].map(ink => {
            const a = luminance(style.getPropertyValue(background));
            const b = luminance(style.getPropertyValue(ink));
            return [ink + '/' + background, (Math.max(a, b) + .05) / (Math.min(a, b) + .05)];
        }));
    });
    contrast.forEach(([label, ratio]) => assert(ratio >= 4.5, expected + ' contrast ' + label + ': ' + ratio));
    assert.equal(await page.locator('#theme-toggle .desktop-label').textContent(), expected === 'light' ? '浅色' : '深色');
    assert.equal(await page.locator('#theme-toggle').getAttribute('aria-label'), expected === 'light' ? '切换到深色主题' : '切换到浅色主题');
    const theme = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        return { ink: style.getPropertyValue('--ink-3').trim(), gold: style.getPropertyValue('--status-gold').trim(),
            fade: getComputedStyle(document.querySelector('#pack-telemetry')).backgroundImage.replace(/\s/g, '') };
    });
    if (expected === 'light') { assert.equal(theme.ink, '#475873'); assert.equal(theme.gold, '#9A4206'); }
    if (page.viewportSize().width >= 1600) assert(theme.fade.includes(expected === 'light' ? 'rgba(233,239,246,0.72)' : 'rgba(20,31,51,0.62)'), expected + ': telemetry fade follows theme');
}

async function assertLightHierarchy(page) {
    const result = await page.evaluate(() => {
        const calls = [];
        const original = window.confetti;
        const delayedCall = window.gsap.delayedCall;
        window.confetti = options => calls.push(options);
        window.gsap.delayedCall = (_delay, emit) => emit();
        try {
            const rows = ['C', 'U', 'R', 'RR', 'SR', 'UR'].map(rarity => {
                const before = calls.length;
                PixelPoke.HoloFX.burst({ rarity });
                return { rarity, light: PixelPoke.HoloFX.getLight({ rarity }), calls: calls.slice(before) };
            });
            const eggs = [{ rarity: 'C', isAltColor: true }, { rarity: 'U', isShiny: true }, { rarity: 'C', isDualEasterEgg: true }, { highestRarity: 'R', isGodPack: true }].map(card => PixelPoke.HoloFX.getLight(card).rarity);
            return { rows, eggs };
        } finally { window.confetti = original; window.gsap.delayedCall = delayedCall; }
    });
    const colors = { C: ['#CBD5E1', '#E2E8F0', '#FFFFFF'], U: ['#7DD3FC', '#38BDF8', '#E0F2FE'], R: ['#1D4ED8', '#3B82F6', '#93C5FD'], RR: ['#EAB308', '#FACC15', '#FDE047', '#FEF08A'], SR: ['#C2410C', '#EA580C', '#F97316', '#FB923C', '#FFEDD5'], UR: ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#22D3EE', '#A855F7'] };
    const counts = { C: 0, U: 0, R: 28, RR: 52, SR: 86, UR: 125 };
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
    assert(box.x >= 12 && box.x + box.width <= page.viewportSize().width - 12 && box.y >= 12 && box.y + box.height <= page.viewportSize().height - 12);
    await capture(page, guards, '12-1920-effect-tooltip.png', true);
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
    assert.equal(badges.categoryColor, { '物理': 'rgb(185, 56, 21)', '特殊': 'rgb(30, 64, 175)', '变化': 'rgb(100, 116, 139)' }[badges.category]);
    assert.equal(badges.categoryInk, 'rgb(255, 255, 255)');
}

async function assertHiddenAbilityBadge(page, host) {
    const badge = await page.locator(host + ' .effect-badge').evaluate(node => {
        const style = getComputedStyle(node);
        return [node.textContent, style.backgroundColor, style.color, style.borderColor];
    });
    assert.deepEqual(badge, ['隐藏特性', 'rgb(254, 240, 138)', 'rgb(89, 52, 0)', 'rgb(180, 83, 9)']);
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
    if (light) assert.equal(bounds.color, 'rgba(27, 38, 59, 0.22)');
}

async function selectWordCard(page, seed, word) {
    await page.evaluate(value => {
        window.__wordGenerator = PixelPoke.Generator.generateFromName;
        PixelPoke.Generator.generateFromName = name => PixelPoke.Generator.generateFromSeed(value, { sourceName: name.trim().normalize('NFC') });
    }, seed);
    try {
        await page.click('#tab-single');
        await page.fill('#name-input', word);
        await page.click('#name-form button[type="submit"]');
        await page.waitForFunction(value => PixelPoke.App.getCurrentCard().seed === value, seed);
        assert.equal(await page.locator('#single-detail .footer-source-word').textContent(), '「' + word + '」');
        if (await page.locator('#achievement-toast').isVisible()) {
            const toast = await page.locator('#achievement-toast').boundingBox();
            assert(toast.x >= 0 && toast.x + toast.width <= page.viewportSize().width, 'achievement notification fits viewport');
            await page.click('#toast-close');
        }
    } finally {
        await page.evaluate(() => { PixelPoke.Generator.generateFromName = window.__wordGenerator; delete window.__wordGenerator; });
    }
}

async function assertFooter(page, word, container = '#single-detail') {
    const footer = await page.locator(container + ' .front-face .card-footer').evaluate(node => {
        const rect = node.getBoundingClientRect();
        const items = Array.from(node.children).filter(item => item.textContent).map(item => {
            const box = item.getBoundingClientRect();
            return { text: item.textContent, left: box.left, right: box.right, top: box.top, bottom: box.bottom,
                overflow: item.scrollWidth > item.clientWidth + 1 || item.scrollHeight > item.clientHeight + 1 };
        });
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, items };
    });
    assert(footer.items.some(item => item.text === '「' + word + '」'), 'complete input word stamp');
    for (const item of footer.items) {
        assert.equal(item.overflow, false, item.text + ': footer text fits');
        assert(item.left >= footer.left && item.right <= footer.right + .5 && item.top >= footer.top && item.bottom <= footer.bottom + .5, item.text + ': footer bounds');
    }
    for (let a = 0; a < footer.items.length; a++) for (let b = a + 1; b < footer.items.length; b++) {
        const first = footer.items[a];
        const second = footer.items[b];
        const overlap = Math.min(first.right, second.right) - Math.max(first.left, second.left) > 1 && Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top) > 1;
        assert.equal(overlap, false, first.text + '/' + second.text + ': footer overlap');
    }
}

async function assertShell(page, guards, label) {
    await assertCleanPage(page, guards, label);
    const shell = await page.evaluate(() => {
        const box = selector => { const rect = document.querySelector(selector).getBoundingClientRect(); return { width: rect.width, height: rect.height, bottom: rect.bottom }; };
        const selectors = '.topbar button, .topbar .desktop-label, .topbar .mobile-label, .collection-count-wrap, .pack-option strong, .pack-option small, .pack-group-heading, .tear-hint, .pack-note, .input-form input, .input-form > button';
        const smallCopy = Array.from(document.querySelectorAll(selectors)).filter(node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden' && parseFloat(getComputedStyle(node).fontSize) < 13).map(node => node.className || node.id);
        return { topbar: box('.topbar'), panel: box('#panel-packs'), arena: box('.slash-arena'), shelf: box('#pack-selector'),
            scrollHeight: document.documentElement.scrollHeight, mainOverflow: document.querySelector('.pack-main').scrollWidth - document.querySelector('.pack-main').clientWidth,
            background: getComputedStyle(document.body).backgroundImage, smallCopy };
    });
    const viewport = page.viewportSize();
    assert.equal(shell.topbar.width, viewport.width, label + ': full-width HUD');
    assert.equal(shell.panel.width, viewport.width, label + ': full-width workbench');
    assert.equal(shell.topbar.height, viewport.width < 960 ? 102 : 56, label + ': HUD height');
    assert(shell.scrollHeight <= viewport.height, label + ': sealed pack fits first screen');
    assert(shell.mainOverflow <= 1, label + ': center track horizontal overflow');
    assert.deepEqual(shell.smallCopy, [], label + ': primary chrome >=13px');
    assert(shell.background.startsWith('repeating-linear-gradient') && shell.background.includes('radial-gradient'), label + ': weave above spotlight');
    if (viewport.width === 1920) assert(shell.arena.width >= 1340, label + ': whole-stage arena');
    if (viewport.width < 960) assert.equal(shell.shelf.height, 44, label + ': single-row shelf');
    await assertPackGround(page, await page.locator('html').getAttribute('data-theme') === 'light');
}

async function assertContrastFixes(page) {
    const colors = await page.evaluate(() => {
        const selectors = ['.pending', '#tear-button:disabled', '#single-detail .nature-arrow.up', '#single-detail .nature-arrow.down'];
        return selectors.flatMap(selector => Array.from(document.querySelectorAll(selector)).filter(node => node.getClientRects().length).map(node => {
            const style = getComputedStyle(node);
            let background = style.backgroundColor;
            let parent = node.parentElement;
            while (background === 'rgba(0, 0, 0, 0)' && parent) { background = getComputedStyle(parent).backgroundColor; parent = parent.parentElement; }
            return { selector, ink: style.color, background };
        }));
    });
    const luminance = color => {
        const channels = color.match(/[\d.]+/g).slice(0, 3).map(Number).map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
        return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
    };
    for (const color of colors) {
        const ink = luminance(color.ink);
        const background = luminance(color.background);
        const ratio = (Math.max(ink, background) + .05) / (Math.min(ink, background) + .05);
        assert(ratio >= (color.selector === '.pending' ? 7 : 4.5), color.selector + ': contrast ' + ratio);
        if (color.selector === '.pending') assert.deepEqual([color.ink, color.background], ['rgb(89, 52, 0)', 'rgb(254, 240, 138)']);
        if (color.selector.endsWith('.up')) assert.equal(color.ink, 'rgb(185, 28, 28)');
        if (color.selector.endsWith('.down')) assert.equal(color.ink, 'rgb(29, 78, 216)');
    }
}

async function assertSquareSprites(page) {
    const invalid = await page.locator('.mini-sprite').evaluateAll(nodes => nodes.filter(node => node.getClientRects().length).flatMap(node => {
        const style = getComputedStyle(node);
        return node.width === node.height && node.offsetWidth === node.offsetHeight && style.imageRendering === 'pixelated' && [48, 64].includes(node.offsetWidth) ? [] : [[node.className, node.width, node.height, node.offsetWidth, node.offsetHeight]];
    }));
    assert.deepEqual(invalid, [], 'square pixel thumbnails');
}

async function assertMiniPackColors(page) {
    const packs = await page.locator('#pack-selector .mini-wrapper').evaluateAll(nodes => nodes.map(node => {
        const style = getComputedStyle(node);
        const context = node.querySelector('canvas').getContext('2d');
        const hex = color => color.trim().slice(1).match(/../g).map(channel => parseInt(channel, 16)).concat(255);
        return { id: node.dataset.pack, base: Array.from(context.getImageData(3, 5, 1, 1).data), trim: Array.from(context.getImageData(3, 2, 1, 1).data),
            expectedBase: hex(style.getPropertyValue('--pack-base')), expectedTrim: hex(style.getPropertyValue('--pack-trim')) };
    }));
    assert.equal(packs.length, 12);
    packs.forEach(pack => { assert.deepEqual(pack.base, pack.expectedBase, pack.id + ': foil base'); assert.deepEqual(pack.trim, pack.expectedTrim, pack.id + ': foil trim'); });
    const distinct = packs.filter(pack => ['slim', 'fat', 'theme_flame', 'theme_forest'].includes(pack.id)).map(pack => pack.base.join(',') + '/' + pack.trim.join(','));
    assert.equal(new Set(distinct).size, 4, 'sidebar packs retain distinct foil colors');
}

async function assertTelemetryGrouping(page) {
    const meters = await page.locator('.telemetry-card:first-child .telemetry-meter').evaluateAll(nodes => nodes.map(node => {
        const style = getComputedStyle(node);
        const label = node.firstElementChild.getBoundingClientRect();
        const track = node.querySelector('.meter-track').getBoundingClientRect();
        const reading = node.lastElementChild.getBoundingClientRect();
        return { labelEnd: label.right, trackStart: track.left, trackEnd: track.right, readingStart: reading.left,
            width: track.width, gap: style.gap, padding: style.paddingRight, border: style.borderRightWidth, fits: node.scrollWidth <= node.clientWidth };
    }));
    assert.equal(meters.length, 3);
    assert.equal(await page.locator('#pack-telemetry').evaluate(node => getComputedStyle(node).gap), '4px 24px');
    meters.forEach((meter, index) => {
        assert(meter.labelEnd <= meter.trackStart && meter.trackEnd <= meter.readingStart, 'telemetry reading pairs with its label');
        assert(meter.width >= 48 && meter.fits);
        assert.equal(meter.gap, '8px');
        if (index < 2) { assert.equal(meter.padding, '16px'); assert.equal(meter.border, '1px'); }
    });
}

async function assertPendingCharge(phone) {
    await phone.evaluate(() => {
        const state = JSON.parse(localStorage.getItem('pixelmon_v1_state'));
        state.inventory.fat = 9;
        state.fatMilestoneProgress = 49;
        localStorage.setItem('pixelmon_v1_state', JSON.stringify(state));
    });
    await loadReady(phone);
    const charge = await phone.locator('#fat-charge').evaluate(node => {
        const text = node.querySelector('#fat-charge-text');
        const progress = Array.from(text.childNodes).find(child => child.nodeType === Node.TEXT_NODE && child.textContent.includes('/50'));
        const original = progress.textContent;
        progress.textContent = ' 50/50';
        try {
            const range = document.createRange();
            range.selectNodeContents(text);
            const content = range.getBoundingClientRect();
            const bounds = node.getBoundingClientRect();
            return { scroll: node.scrollWidth, client: node.clientWidth, contentRight: content.right, right: bounds.right,
                pending: node.querySelector('.pending').innerText, labelHidden: getComputedStyle(text.querySelector('.desktop-label')).display === 'none' };
        } finally { progress.textContent = original; }
    });
    assert(charge.scroll <= charge.client && charge.contentRight <= charge.right, '375px: 豪华 50/50 待开×9 fits without clipping');
    assert.equal(charge.pending, '待开×9');
    assert.equal(charge.labelHidden, true);
    const notification = await phone.locator('#achievement-dot').evaluate(node => {
        const hidden = node.hidden;
        node.hidden = false;
        try {
            const dot = node.getBoundingClientRect();
            const button = node.parentElement.getBoundingClientRect();
            return { inside: dot.top >= button.top && dot.right <= button.right, top: getComputedStyle(node).top, right: getComputedStyle(node).right };
        } finally { node.hidden = hidden; }
    });
    assert.deepEqual(notification, { inside: true, top: '2px', right: '2px' });
}

async function assertAuditIcons(page) {
    const icons = await page.evaluate(() => {
        const selectors = [
            ['info', '#single-detail .move-info .px-icon', [5, 6]], ['moon', '#theme-toggle .px-icon', [8, 6]],
            ['lock', '.pack-option.is-locked .px-icon', [8, 10]], ['pack', '#tab-packs .px-icon', [5, 6]],
            ['dex', '#collection-button .px-icon', [8, 8]], ['gyro', '#single-detail .gyro-toggle .px-icon', [6, 8]]
        ];
        return selectors.map(([name, selector, hole]) => {
            const rects = Array.from(document.querySelector(selector).querySelectorAll('rect')).map(rect => ['x', 'y', 'width', 'height'].map(attr => Number(rect.getAttribute(attr))));
            const overlaps = rects.some(([x, y, w, h], index) => rects.slice(index + 1).some(([a, b, c, d]) => Math.min(x + w, a + c) > Math.max(x, a) && Math.min(y + h, b + d) > Math.max(y, b)));
            const hollow = !rects.some(([x, y, w, h]) => hole[0] >= x && hole[0] < x + w && hole[1] >= y && hole[1] < y + h);
            return { name, overlaps, hollow, integer: rects.flat().every(Number.isInteger) };
        });
    });
    icons.forEach(icon => { assert.equal(icon.overlaps, false, icon.name + ': non-overlapping perimeter'); assert.equal(icon.hollow, true, icon.name + ': transparent negative space'); assert.equal(icon.integer, true); });
    const highlights = await page.locator('#single-detail .tier-crest .px-hi').evaluateAll(nodes => nodes.map(node => [getComputedStyle(node).fill, getComputedStyle(node).opacity]));
    assert(highlights.length > 0);
    highlights.forEach(highlight => assert.deepEqual(highlight, ['rgb(255, 255, 255)', '0.92']));
}

async function assertLuxuryGrid(page) {
    const tiles = await page.locator('.fat-grid .summary-card').evaluateAll(nodes => nodes.map(node => {
        const top = node.querySelector('.mini-top').getBoundingClientRect();
        const sprite = node.querySelector('canvas').getBoundingClientRect();
        const crest = node.querySelector('.tier-crest');
        const icon = crest?.querySelector('.px-icon');
        return { clear: top.bottom <= sprite.top, sprite: [sprite.width, sprite.height],
            crest: crest && { size: [crest.offsetWidth, crest.offsetHeight], icon: [parseFloat(getComputedStyle(icon).width), parseFloat(getComputedStyle(icon).height)],
                text: crest.textContent, title: crest.title, label: crest.getAttribute('aria-label'), beforeRarity: crest.getBoundingClientRect().left < node.querySelector('.rarity-emblem').getBoundingClientRect().left } };
    }));
    assert.equal(tiles.length, 25);
    assert(tiles.some(tile => tile.crest), 'luxury fixture includes species crests');
    tiles.forEach(tile => {
        assert.equal(tile.clear, true, 'luxury badges never cover sprite');
        assert.deepEqual(tile.sprite, [64, 64]);
        if (!tile.crest) return;
        assert.deepEqual(tile.crest.size, [18, 18]);
        assert.deepEqual(tile.crest.icon, [14, 14]);
        assert.equal(tile.crest.text, '');
        assert(tile.crest.title && tile.crest.title === tile.crest.label && tile.crest.beforeRarity);
    });
    assert.equal(await page.locator('.summary-counts').evaluate(node => getComputedStyle(node).fontSize), '13px');
    const recentSizes = await page.locator('.recent-pull strong').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).fontSize));
    assert(recentSizes.length > 0);
    recentSizes.forEach(size => assert.equal(size, '13px'));
}

async function assertResizeSlash(page, guards) {
    await page.click('#tab-single');
    const before = await page.locator('.slash-fx-canvas').evaluate(canvas => [canvas.width, canvas.height]);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(100);
    assert.deepEqual(await page.locator('.slash-fx-canvas').evaluate(canvas => [canvas.width, canvas.height]), before, 'hidden resize preserves canvas buffer');
    await page.click('#tab-packs');
    const arena = await page.locator('.slash-arena').boundingBox();
    await page.mouse.move(arena.x + 24, arena.y + arena.height - 32);
    await page.mouse.down();
    try {
        assert.equal(await page.locator('.slash-fx-canvas').evaluate(canvas => {
            const bounds = canvas.getBoundingClientRect();
            return canvas.width > 0 && canvas.height > 0 && canvas.width === Math.ceil(bounds.width * devicePixelRatio) && canvas.height === Math.ceil(bounds.height * devicePixelRatio);
        }), true, 'pointerdown restores visible slash dimensions');
    } finally { await page.mouse.up(); }
    await page.click('#tab-single');
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(100);
    await page.click('#tab-packs');
    const quick = await page.evaluate(async () => {
        await PixelPoke.HoloFX.quickSlash(document.querySelector('.slash-arena'));
        const canvas = document.querySelector('.slash-fx-canvas');
        const bounds = canvas.getBoundingClientRect();
        return [canvas.width, canvas.height, Math.ceil(bounds.width * devicePixelRatio), Math.ceil(bounds.height * devicePixelRatio)];
    });
    assert.deepEqual(quick.slice(0, 2), quick.slice(2), 'quick slash restores canvas after hidden resize');
    await page.locator('#pack-selector .pack-option[data-pack="slim"]').click();
    await assertCleanPage(page, guards, 'hidden resize slash recovery');
}

async function captureTierReveal(page, guards) {
    const target = await page.evaluate(() => {
        const cards = PixelPoke.App.getPackResult().cards;
        const index = cards.findIndex((card, position) => position < cards.length - 1 && card.speciesTier !== 'normal');
        return { index, ids: cards.map(card => card.id) };
    });
    assert(target.index >= 0, 'luxury fixture contains a species tier before the final card');
    for (let index = 0; index <= target.index; index++) {
        await page.locator(index === 0 ? '#reveal-next' : '.reveal-front').click();
        await page.waitForFunction(id => document.querySelector('.reveal-front[role="button"] .card-tilt-layer')?.dataset.cardId === id, target.ids[index]);
    }
    assert.equal(await page.locator('.tier-callout').isVisible(), true);
    assert.equal(await page.locator('.result-caption').evaluate(node => node.previousElementSibling.tagName), 'H2', 'caption follows heading');
    assert.equal(await page.locator('.eyebrow').count(), 0);
    if (await page.locator('#achievement-toast').isVisible()) await page.click('#toast-close');
    await page.locator('.pack-main').evaluate(node => { node.scrollTop = 0; });
    await capture(page, guards, '05b-1920-pack-reveal.png');
}

async function assertStatsPolish(page) {
    assert.equal(await page.locator('.tier-metrics').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length), 3);
    const discovered = await page.locator('.type-tile:not(.is-unseen)').count();
    assert(discovered > 0);
    assert.equal(await page.locator('.type-tile:not(.is-unseen) .px-icon').count(), discovered);
    const rainbow = await page.locator('.rarity-row[data-rarity="UR"] .progress-track i').evaluate(node => getComputedStyle(node).backgroundImage);
    ['239, 68, 68', '249, 115, 22', '250, 204, 21', '34, 197, 94', '34, 211, 238', '168, 85, 247'].forEach(color => assert(rainbow.includes(color)));
}

async function assertSlashFeedback(page, guards) {
    await page.waitForTimeout(360);
    const pack = await page.locator('.booster-pack').boundingBox();
    const start = pack.x - 180;
    await page.mouse.move(start, pack.y + 220);
    await page.mouse.down();
    try {
        await page.mouse.move(pack.x - 40, pack.y + 260);
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
        const trail = await page.locator('.slash-fx-canvas').evaluate((canvas, points) => {
            const rect = canvas.getBoundingClientRect();
            const context = canvas.getContext('2d');
            return points.every(point => context.getImageData(Math.round(point.x - rect.left), Math.round(point.y - rect.top), 1, 1).data[3] > 0);
        }, Array.from({ length: 20 }, (_, index) => ({ x: start + 140 * index / 19, y: pack.y + 220 + 40 * index / 19 })));
        assert.equal(trail, true, 'fast outside-pack pointer jump has gapless blade feedback');
        assert.equal(await page.locator('.booster-pack').evaluate(node => Number(node.style.getPropertyValue('--tear-progress'))), 0, 'blade outside tear band does not tear');
    } finally { await page.mouse.up(); }
    await page.waitForTimeout(300);
    await page.mouse.move(start, pack.y - 140);
    await page.mouse.down();
    try {
        const progress = [];
        for (let step = 1; step <= 10; step++) {
            await page.mouse.move(start + (180 + pack.width * .28) * step / 10, pack.y - 140 + 180 * step / 10);
            progress.push(await page.locator('.booster-pack').evaluate(node => Number(node.style.getPropertyValue('--tear-progress'))));
        }
        assert(progress.at(-1) > .1 && progress.at(-1) < .36, 'diagonal entry creates partial tear');
        assert(progress.every((value, index) => index === 0 || value >= progress[index - 1]), 'tear progress is monotonic');
        const peel = await page.locator('.booster-pack').evaluate(node => {
            const cap = node.querySelector('.pack-cap');
            const matrix = new DOMMatrixReadOnly(getComputedStyle(cap).transform);
            return { scale: Math.hypot(matrix.a, matrix.b), clip: getComputedStyle(node.querySelector('.pack-cap-intact')).clipPath,
                side: node.dataset.tearSide, opacity: getComputedStyle(node.querySelector('.pack-cap-peel')).opacity };
        });
        assert(Math.abs(peel.scale - 1) < .001, 'pack cap is never squashed');
        assert.notEqual(peel.clip, 'none');
        assert.equal(peel.side, 'right');
        assert(Number(peel.opacity) > 0);
        await capture(page, guards, '05-1920-slash-in-progress.png', true);
    } finally { await page.mouse.up(); }
    await page.waitForFunction(() => Number(document.querySelector('.booster-pack').style.getPropertyValue('--tear-progress')) === 0);
    assert.equal(await page.locator('#pack-reveal').isVisible(), false, 'incomplete slash springs back');
}

async function wholeStageSlash(page, mode) {
    await page.waitForTimeout(360);
    const pack = await page.locator('.booster-pack').boundingBox();
    const arena = await page.locator('.slash-arena').boundingBox();
    const reverse = mode === 'diagonal-rtl';
    const startX = reverse ? pack.x + pack.width + 180 : pack.x - 180;
    const startY = pack.y + (reverse ? -130 : 40);
    const endX = reverse ? pack.x + pack.width * .38 : pack.x + pack.width * (mode === 'fast-flick' ? .4 : .58);
    const endY = pack.y + (reverse ? 100 : 40);
    assert(startX > arena.x && startX < arena.x + arena.width, mode + ': starts 180px outside pack, inside arena');
    const before = await page.evaluate(() => PixelPoke.Storage.getStats().totalPacks);
    await page.evaluate(() => {
        window.__slashInput = [];
        const record = event => window.__slashInput.push({ x: event.clientX, time: event.timeStamp });
        const arena = document.querySelector('.slash-arena');
        arena.addEventListener('pointerdown', record, { once: true });
        arena.addEventListener('pointermove', record);
    });
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    try {
        if (mode === 'fast-flick') await page.mouse.move(endX, endY);
        else for (let step = 1; step <= 20; step++) {
            await page.mouse.move(startX + (endX - startX) * step / 20, startY + (endY - startY) * step / 20);
            await page.waitForTimeout(24);
        }
    } finally { await page.mouse.up(); }
    if (mode === 'fast-flick') {
        const input = await page.evaluate(() => window.__slashInput.slice(-2));
        assert(Math.abs(input[1].x - input[0].x) / Math.max(1, input[1].time - input[0].time) >= 1.15, 'real fast flick >=1.15px/ms');
        assert((endX - pack.x) / pack.width < .55, 'fast flick opens before steady tear threshold');
    }
    await page.locator('#pack-reveal').waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(() => PixelPoke.Storage.getStats().totalPacks), before + 1, mode + ': opens exactly once');
}

async function flipAll(page) {
    await page.locator('#pack-reveal .button-group button').first().click();
    await page.locator('#pack-summary').waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.querySelector('#panel-packs').getAttribute('aria-busy') === 'false');
    if (await page.locator('#achievement-toast').isVisible()) await page.click('#toast-close');
}

async function assertFreshReopen(page) {
    const before = await page.evaluate(() => {
        window.__reopenRolls = [];
        window.__reopenOriginal = PixelPoke.Packs.openPack;
        PixelPoke.Packs.openPack = (...args) => { const result = window.__reopenOriginal(...args); window.__reopenRolls.push(result); return result; };
        return PixelPoke.Storage.getStats().totalPacks;
    });
    try {
        await page.click('#reopen-pack');
        await page.waitForTimeout(450);
        assert.equal(await page.locator('#pack-arena').isVisible(), true);
        assert.equal(await page.locator('#pack-reveal').isVisible(), false);
        assert.equal(await page.locator('#pack-summary').isVisible(), false);
        assert.equal(await page.locator('.booster-pack.is-opening, .booster-pack.is-tearing').count(), 0);
        assert.equal(await page.evaluate(() => PixelPoke.Storage.getStats().totalPacks), before, 'reopen never auto-consumes pack');
        assert.equal(await page.evaluate(() => window.__reopenRolls.length), 1, 'reopen prepares one fresh sealed result');
        assert.equal(await page.evaluate(() => window.__reopenRolls[0] !== PixelPoke.App.getPackResult()), true, 'fresh result differs from previous open pack');
    } finally {
        await page.evaluate(() => { PixelPoke.Packs.openPack = window.__reopenOriginal; delete window.__reopenOriginal; });
    }
}

async function assertTouchTilt(phone, context) {
    await phone.evaluate(() => scrollTo(0, 0));
    const card = phone.locator('#single-detail .front-face .card-tilt-layer');
    const bounds = await card.boundingBox();
    const session = await context.newCDPSession(phone);
    let pressed = false;
    try {
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bounds.x + 120, y: bounds.y + 150, id: 1 }] });
        pressed = true;
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: bounds.x + bounds.width - 32, y: bounds.y + 90, id: 1 }] });
        await phone.waitForFunction(() => {
            const style = document.querySelector('#single-detail .front-face .card-tilt-layer').style;
            return Math.abs(parseFloat(style.getPropertyValue('--rx'))) > .5 && Math.abs(parseFloat(style.getPropertyValue('--ry'))) > .5;
        });
        assert.equal(await phone.locator('.card-flipper').evaluate(node => node.classList.contains('is-flipped')), false, 'press-drag tilts without flipping');
    } finally {
        try { if (pressed) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
        finally { await session.detach(); }
    }
    assert.equal(await phone.locator('.card-flipper').evaluate(node => node.classList.contains('is-flipped')), false, 'touch release does not flip');
}

async function assertGyro(phone) {
    assert.equal(await phone.locator('#gyro-toggle').isVisible(), true, 'mobile gyro remains visible');
    assert.equal(await phone.evaluate(() => typeof DeviceOrientationEvent !== 'undefined'), true, 'Chromium exposes sensor event API');
    await phone.click('#gyro-toggle');
    assert.equal(await phone.locator('#gyro-toggle').getAttribute('aria-pressed'), 'true');
    assert.equal(await phone.evaluate(() => PixelPoke.HoloFX.gyro.isEnabled()), true);
    await phone.evaluate(() => {
        dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 0, gamma: 0 }));
        dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 18, gamma: 16 }));
    });
    await phone.waitForFunction(() => Math.abs(parseFloat(document.querySelector('#single-detail .front-face .card-tilt-layer').style.getPropertyValue('--ry'))) > 2);
    await phone.click('#gyro-toggle');
    assert.equal(await phone.locator('#gyro-toggle').getAttribute('aria-pressed'), 'false');
    assert.equal(await phone.evaluate(() => PixelPoke.HoloFX.gyro.isEnabled()), false);
    await phone.evaluate(() => PixelPoke.HoloFX.gyro.start());
    await phone.emulateMedia({ reducedMotion: 'reduce' });
    await phone.waitForFunction(() => !PixelPoke.HoloFX.gyro.isEnabled());
    assert.equal(await phone.evaluate(() => PixelPoke.HoloFX.gyro.isEnabled()), false, 'reduced motion stops gyro');
    assert.equal(await phone.locator('#gyro-toggle').getAttribute('aria-pressed'), 'false');
    await phone.emulateMedia({ reducedMotion: 'no-preference' });
}

async function captureFixProofs(context) {
    const page = await context.newPage();
    const guards = installGuards(page);
    try {
        await instrumentCanvas(page);
        await page.setViewportSize({ width: 1920, height: 1440 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await loadReady(page);
        const fixtures = await page.evaluate(() => {
            const { Generator, Sprite, PRNG } = PixelPoke;
            const rng = PRNG.createRng(0xA1B2026);
            const classes = new Set();
            const cards = [];
            for (let attempt = 0; attempt < 1000 && cards.length < 6; attempt++) {
                const card = Generator.generateFromSeed(rng.nextUint32());
                if (card.isAltColor || card.isShiny || classes.has(card.creatureClass)) continue;
                classes.add(card.creatureClass);
                cards.push({ id: card.id, spriteId: card.spriteId, renderedId: Sprite.generateSpriteBundle(card).spriteId });
            }
            window.__speciesProof = [];
            window.__cloneRendered = source => {
                const clone = source.cloneNode(true);
                const canvases = clone.querySelectorAll('canvas');
                source.querySelectorAll('canvas').forEach((canvas, index) => canvases[index].getContext('2d').drawImage(canvas, 0, 0));
                clone.style.transform = 'none';
                return clone;
            };
            window.__proofBoard = (title, columns) => {
                Array.from(document.body.children).forEach(node => { node.hidden = true; });
                const board = document.createElement('main');
                board.style.cssText = 'position:fixed;inset:0;z-index:10000;padding:32px;background:var(--surface-mat);color:var(--ink-1);overflow:hidden';
                const heading = document.createElement('h1');
                heading.textContent = title;
                heading.style.cssText = 'margin:0 0 24px;text-align:center;font-size:28px;line-height:40px';
                const grid = document.createElement('div');
                grid.style.cssText = 'display:grid;grid-template-columns:' + columns + ';gap:24px 32px;justify-content:center';
                board.append(heading, grid);
                document.body.appendChild(board);
                return grid;
            };
            return cards;
        });
        assert.equal(fixtures.length, 6, 'six freshly generated creature classes');
        fixtures.forEach(card => assert.equal(card.renderedId, card.spriteId, card.id + ': generated/rendered identity'));
        for (const fixture of fixtures) {
            await selectId(page, fixture.id);
            await assertCardAnatomy(page);
            await page.evaluate(() => {
                const card = PixelPoke.App.getCurrentCard();
                const figure = document.createElement('figure');
                figure.style.cssText = 'margin:0;width:440px';
                const face = window.__cloneRendered(document.querySelector('#single-detail .front-face'));
                face.style.cssText = 'width:440px;height:624px';
                const caption = document.createElement('figcaption');
                caption.textContent = card.spriteId + ' · ' + card.category;
                caption.style.cssText = 'margin-top:8px;text-align:center;font-size:14px;line-height:20px;color:var(--ink-2)';
                figure.append(face, caption);
                window.__speciesProof.push(figure);
            });
        }
        await page.evaluate(() => window.__proofBoard('物种立绘与中文名称 / 类别', 'repeat(3,440px)').append(...window.__speciesProof));
        await capture(page, guards, '22-sprite-species-check.png');

        await page.setViewportSize({ width: 1920, height: 1080 });
        await page.evaluate(() => document.querySelector('#tab-packs').click());
        const tiers = await page.evaluate(async () => {
            const source = document.querySelector('.booster-pack');
            const grid = window.__proofBoard('开包光效：白 / 蓝 / 金黄 / 炽橙 / 七彩', 'repeat(5,344px)');
            const rows = [];
            for (const [rarity, label] of [['C', '白'], ['R', '蓝'], ['RR', '金黄'], ['SR', '炽橙'], ['UR', '七彩']]) {
                const figure = document.createElement('figure');
                figure.style.cssText = 'margin:0;width:344px';
                const caption = document.createElement('figcaption');
                caption.textContent = rarity + ' ' + label;
                caption.style.cssText = 'text-align:center;font-size:24px;font-weight:800;line-height:40px';
                const arena = document.createElement('div');
                arena.className = 'slash-arena';
                arena.style.cssText = 'min-height:0;height:840px;overflow:visible;display:flex;align-items:flex-end;padding-bottom:48px';
                const center = document.createElement('div');
                center.className = 'pack-center';
                center.style.cssText = 'min-height:0;padding:0';
                const pack = window.__cloneRendered(source);
                pack.style.animation = 'none';
                const light = PixelPoke.HoloFX.getLight({ rarity });
                pack.style.setProperty('--reveal-light', 'linear-gradient(90deg,' + light.colors.join(',') + ')');
                pack.style.setProperty('--tear-progress', '.85');
                pack.dataset.tearSide = 'left';
                center.appendChild(pack);
                arena.appendChild(center);
                figure.append(caption, arena);
                grid.appendChild(figure);
                await PixelPoke.HoloFX.tearPack(pack, { highestRarity: rarity, cards: [] });
                const pillar = pack.querySelector('.rarity-pillar');
                pillar.style.opacity = rarity === 'C' ? '.72' : '1';
                pillar.style.animation = 'none';
                pillar.style.backgroundSize = '100% 100%, 100% 100%';
                const preview = pack.querySelector('.rarity-preview');
                preview.style.opacity = '.9';
                preview.style.animation = 'none';
                preview.style.setProperty('background-size', '100% 100%', 'important');
                pack.querySelector('.pack-cap').style.transform = 'translateY(-32px) rotate(-8deg)';
                rows.push({ rarity: pack.dataset.glow, opening: pack.classList.contains('is-opening'),
                    seam: getComputedStyle(pack).getPropertyValue('--seam-light').trim(),
                    background: getComputedStyle(pillar).backgroundImage, height: pillar.offsetHeight });
            }
            return rows;
        });
        assert.deepEqual(tiers.map(row => row.rarity), ['C', 'R', 'RR', 'SR', 'UR']);
        assert(tiers.every(row => row.opening), 'production tearPack creates all opening states');
        assert.deepEqual(tiers.map(row => row.height), [110, 155, 210, 265, 330]);
        assert.equal(tiers[2].seam, '#FACC15');
        assert.equal(tiers[3].seam, '#F97316');
        assert(tiers[2].background.includes('rgb(250, 204, 21)'), 'RR pillar uses pure gold-yellow');
        assert(tiers[3].background.includes('rgb(249, 115, 22)'), 'SR pillar uses blazing orange');
        ['239, 68, 68', '249, 115, 22', '250, 204, 21', '34, 197, 94', '34, 211, 238', '168, 85, 247']
            .forEach(color => assert(tiers[4].background.includes(color), 'UR pillar rainbow: ' + color));
        await capture(page, guards, '23-five-tier-pack-fx.png');
    } finally { await page.close(); }
}

export async function runVerification() {
    const startedAt = Date.now();
    const stylesheet = await fs.readFile(path.join(projectRoot, 'css/style.css'), 'utf8');
    const effects = await fs.readFile(path.join(projectRoot, 'js/holo-fx.js'), 'utf8');
    assert(!/transition\s*:\s*all\b/i.test(stylesheet), 'zero transition: all');
    assert(!/shadowBlur/.test(effects), 'zero blurred blade rendering');
    await fs.mkdir(screenshotDirectory, { recursive: true });
    const desktop = await openVerificationContext('verify-desktop');
    const context = desktop.context;
    let mobileContext;
    try {
        const page = context.pages()[0] || await context.newPage();
        page.setDefaultTimeout(10000);
        const guards = installGuards(page);
        await instrumentCanvas(page);
        for (const viewport of [{ width: 1920, height: 1080 }, { width: 1440, height: 900 }, { width: 1280, height: 800 }]) {
            await page.setViewportSize(viewport);
            await loadReady(page);
            assert.equal(await page.evaluate(() => PixelPoke.Storage.isMuted()), true);
            assert.equal(await page.locator('#audio-toggle').getAttribute('aria-pressed'), 'false');
            await assertTheme(page, 'dark');
            await assertMiniPackColors(page);
            await assertShell(page, guards, viewport.width + ' dark');
            if (viewport.width === 1280) await assertTelemetryGrouping(page);
            if (viewport.width !== 1440) await capture(page, guards, viewport.width === 1920 ? screenshotNames[0] : screenshotNames[2]);
            if (viewport.width === 1920) {
                await page.locator('#pack-selector .pack-option[data-pack="fat"]').click();
                assert.equal(await page.locator('#tear-button').isDisabled(), true);
                await assertContrastFixes(page);
                await page.locator('#pack-selector .pack-option[data-pack="slim"]').click();
                await seedInventory(page, ['fat']);
            }
            await page.click('#theme-toggle');
            await assertTheme(page, 'light');
            await assertMiniPackColors(page);
            await assertShell(page, guards, viewport.width + ' light');
            if (viewport.width === 1280) await assertTelemetryGrouping(page);
            await assertContrastFixes(page);
            if (viewport.width !== 1440) await capture(page, guards, viewport.width === 1920 ? screenshotNames[1] : screenshotNames[3]);
            await page.click('#theme-toggle');
        }
        await page.setViewportSize({ width: 1920, height: 1080 });
        await loadReady(page);
        await page.evaluate(() => { window.__events = []; window.umami = { track: (name, data) => window.__events.push({ name, data }) }; });
        await assertLightHierarchy(page);
        const fixtures = await findFixtures(page);
        await assertResizeSlash(page, guards);
        await assertSlashFeedback(page, guards);
        await wholeStageSlash(page, 'fast-flick');
        await flipAll(page);
        assert.equal(await page.locator('.slim-grid .summary-card').count(), 5);
        await assertCardAnatomy(page, '#summary-detail');
        await assertSquareSprites(page);
        await capture(page, guards, screenshotNames[5]);
        for (const width of [1280, 1360, 1440, 1599, 1600, 1800]) {
            await page.setViewportSize({ width, height: 1000 });
            await page.locator('.slim-grid .summary-card').first().click();
            await assertCardAnatomy(page, '#summary-detail');
            await assertCleanPage(page, guards, width + ' summary detail');
            const track = await page.locator('.pack-main').evaluate(node => [node.clientWidth, node.scrollWidth]);
            assert(track[1] <= track[0], width + ': dual-face summary fits center track');
        }
        await page.setViewportSize({ width: 1920, height: 1080 });
        await assertFreshReopen(page);
        await wholeStageSlash(page, 'steady-ltr');
        await flipAll(page);
        await assertFreshReopen(page);
        await wholeStageSlash(page, 'diagonal-rtl');
        await flipAll(page);
        await page.evaluate(() => {
            window.__luxuryOpenPack = PixelPoke.Packs.openPack;
            PixelPoke.Packs.openPack = (id, pity) => id === 'fat'
                ? window.__luxuryOpenPack(id, pity, { rng: PixelPoke.PRNG.createRng(0x15) })
                : window.__luxuryOpenPack(id, pity);
        });
        try { await openAndFlip(page, 'fat', false, false, () => captureTierReveal(page, guards)); }
        finally { await page.evaluate(() => { PixelPoke.Packs.openPack = window.__luxuryOpenPack; delete window.__luxuryOpenPack; }); }
        assert.equal(await page.locator('.fat-grid .summary-card').count(), 25);
        assert.equal(await page.locator('.fat-grid').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length), 5);
        if (await page.locator('#achievement-toast').isVisible()) await page.click('#toast-close');
        await assertSquareSprites(page);
        await assertLuxuryGrid(page);
        await capture(page, guards, screenshotNames[6]);
        await page.click('[data-filter="rare"]');
        assert((await page.locator('.fat-grid .summary-card').count()) >= 2);
        await page.click('[data-filter="egg"]');
        assert.equal(await page.locator('.fat-grid .summary-card').count(), await page.evaluate(() => PixelPoke.App.getPackResult().cards.filter(card => card.isAltColor || card.isShiny).length));
        await page.click('[data-filter="all"]');
        await page.locator('.fat-grid .summary-card').nth(12).click();
        await assertCardAnatomy(page, '#focus-detail');
        await page.keyboard.press('ArrowRight');
        assert.match(await page.locator('#focus-position').textContent(), /14 \/ 25/);
        await page.keyboard.press('Escape');
        for (const [key, rarity, tier, name] of [['common', 'C', 'normal', screenshotNames[7]], ['rr', 'RR', 'pseudo', screenshotNames[8]], ['sr', 'SR', 'legendary', screenshotNames[9]]]) {
            await selectId(page, fixtures.ids[key]);
            assert.deepEqual(await page.evaluate(() => { const card = PixelPoke.App.getCurrentCard(); return [card.rarity, card.speciesTier]; }), [rarity, tier]);
            await assertCardAnatomy(page);
            if (tier !== 'normal') assert.equal(await page.locator('#single-detail .back-face .tier-crest').count(), 1, tier + ': exactly one back crest');
            if (key === 'rr') await assertAuditIcons(page);
            if (key === 'common') {
                assert.equal(await page.locator('#single-detail .hidden-ability-absent').textContent(), '隐藏特性：无');
                assert.equal(await page.locator('#single-detail .is-hidden-ability').count(), 0);
                assert.equal(await page.locator('#single-detail .tier-crest').count(), 0);
                await page.click('#theme-toggle');
                await assertContrastFixes(page);
                await page.click('#theme-toggle');
            }
            await capture(page, guards, name);
        }
        await selectWordCard(page, fixtures.dual, '星海梦境守护者');
        assert.deepEqual(await page.evaluate(() => { const card = PixelPoke.App.getCurrentCard(); return [card.rarity, card.speciesTier, card.isDualEasterEgg]; }), ['UR', 'mythical', true]);
        await assertCardAnatomy(page);
        assert.equal(await page.locator('#single-detail .back-face .tier-crest').count(), 1, 'mythical: exactly one back crest');
        await assertFooter(page, '星海梦境守护者');
        await capture(page, guards, screenshotNames[10]);
        const eightWord = '星海梦境守护之者';
        assert.equal(Array.from(eightWord).length, 8);
        for (const width of [1360, 1440, 1599, 1600, 1920]) {
            await page.setViewportSize({ width, height: 1080 });
            await selectWordCard(page, fixtures.dual, eightWord);
            await assertCardAnatomy(page);
            await assertFooter(page, eightWord);
            await assertCleanPage(page, guards, width + ' dual word card');
        }
        await page.setViewportSize({ width: 1920, height: 1080 });
        await selectId(page, fixtures.ids.hidden);
        await assertDesktopEffects(page, guards);
        await selectWordCard(page, fixtures.dual, eightWord);
        await page.click('#single-detail .collect-button');
        await exportCanvas(page, screenshotNames[19], 'card');
        const exportedTexts = await page.evaluate(() => window.__drawnTexts);
        assert(exportedTexts.includes('「' + eightWord + '」'), 'PNG contains complete eight-character source stamp');
        assert(exportedTexts.includes('幻兽'), 'PNG contains species tier');
        await selectId(page, fixtures.ids.sr);
        await page.click('#single-detail .collect-button');
        await assertCopyDoubleClick(page, '#single-detail .share-button', '复制分享链接');
        await page.click('#stats-button');
        assert.equal(await page.locator('.discovery-wall .type-tile').count(), 18);
        assert.equal(await page.locator('.rarity-row').count(), 6);
        await assertStatsPolish(page);
        await capture(page, guards, screenshotNames[12]);
        await exportCanvas(page, screenshotNames[20], 'stats');
        await page.click('#achievements-tab');
        assert.equal(await page.locator('.achievement-row').count(), 15);
        await capture(page, guards, '13b-1920-achievements-tab.png');
        await page.locator('.achievement-row').last().scrollIntoViewIfNeeded();
        assert.equal(await page.locator('.achievement-row').last().isVisible(), true);
        await page.keyboard.press('Escape');
        await page.click('#collection-button');
        assert.equal(await page.locator('.collection-row').count(), 2);
        await assertSquareSprites(page);
        await capture(page, guards, screenshotNames[13]);
        await page.keyboard.press('Escape');
        await page.fill('#id-input', 'INVALID-123');
        await page.click('#id-form button[type="submit"]');
        assert.equal(await page.locator('#id-error').isVisible(), true);
        assert.deepEqual(await page.evaluate(() => [...new Set(window.__events.map(event => event.name))].sort()), ['big_hit', 'card_export', 'pack_open', 'single_divine']);
        await assertCleanPage(page, guards, 'desktop final');
        await assertConfettiNavigation(page, fixtures.dual);
        await assertSealedPackRegressions(page, guards);
        await assertPackRegressions(page, guards);

        const mobile = await openVerificationContext('verify-mobile', { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
        mobileContext = mobile.context;
        const phone = mobileContext.pages()[0] || await mobileContext.newPage();
        phone.setDefaultTimeout(10000);
        const mobileGuards = installGuards(phone);
        await instrumentCanvas(phone);
        await loadReady(phone);
        await assertPendingCharge(phone);
        await assertTheme(phone, 'dark');
        await assertShell(phone, mobileGuards, '375 dark');
        assert.equal(await phone.locator('#audio-toggle').getAttribute('aria-pressed'), 'false');
        await capture(phone, mobileGuards, screenshotNames[14]);
        await phone.click('#theme-toggle');
        await assertTheme(phone, 'light');
        await assertShell(phone, mobileGuards, '375 light');
        await capture(phone, mobileGuards, screenshotNames[15]);
        await phone.click('#theme-toggle');
        await selectWordCard(phone, fixtures.dual, eightWord);
        await assertCardAnatomy(phone, '#single-detail', true);
        await assertFooter(phone, eightWord);
        const tools = await phone.locator('#single-detail .card-tools').evaluate(node => ({ columns: getComputedStyle(node).gridTemplateColumns.split(' ').length, gap: getComputedStyle(node).gap,
            buttons: Array.from(node.children).map(button => ({ height: button.offsetHeight, whiteSpace: getComputedStyle(button).whiteSpace, fits: button.scrollWidth <= button.clientWidth })) }));
        assert.equal(tools.columns, 2);
        assert.equal(tools.gap, '8px');
        assert.equal(tools.buttons.length, 4);
        tools.buttons.forEach(button => { assert(button.height >= 44); assert.equal(button.whiteSpace, 'nowrap'); assert.equal(button.fits, true); });
        await assertTouchTilt(phone, mobileContext);
        await assertGyro(phone);
        await phone.evaluate(() => scrollTo(0, 0));
        await phone.waitForTimeout(300);
        await capture(phone, mobileGuards, screenshotNames[16]);
        await phone.click('#single-detail .flip-button');
        await phone.waitForTimeout(450);
        assert.equal(await phone.locator('#single-detail .card-flipper').evaluate(node => node.classList.contains('is-flipped')), true);
        await phone.evaluate(() => scrollTo(0, 0));
        await capture(phone, mobileGuards, screenshotNames[17]);
        await phone.locator('#single-detail .back-face .ability-chip').first().tap();
        assert.equal(await phone.locator('#effect-sheet').isVisible(), true);
        assert.equal(await phone.locator('#single-detail .card-flipper').evaluate(node => node.classList.contains('is-flipped')), true);
        await phone.click('#effect-sheet-close');
        await phone.click('#single-detail .flip-button');
        await phone.waitForTimeout(450);
        await phone.locator('#single-detail .front-face .move-row').first().tap();
        assert.equal(await phone.locator('#effect-sheet').isVisible(), true);
        assert.equal(await phone.locator('#single-detail .card-flipper').evaluate(node => node.classList.contains('is-flipped')), false, 'move tap opens popover without flipping');
        assert.equal(await phone.locator('#effect-sheet .effect-body').textContent(), await phone.evaluate(() => PixelPoke.App.getCurrentCard().moves[0].effect));
        await capture(phone, mobileGuards, screenshotNames[18]);
        await phone.click('#effect-sheet-close');
        for (const id of [fixtures.ids.common, fixtures.rareIds.U, fixtures.rareIds.R, fixtures.ids.rr, fixtures.ids.sr, fixtures.rareIds.UR]) {
            await selectId(phone, id);
            await assertCardAnatomy(phone, '#single-detail', true);
        }
        await phone.emulateMedia({ reducedMotion: 'reduce' });
        await openAndFlip(phone, 'slim', false, true);
        await assertCleanPage(phone, mobileGuards, 'mobile reduced motion open');
        await seedInventory(phone, ['fat', 'legend_gold_fat']);
        await openAndFlip(phone, 'fat');
        await assertLuxuryGrid(phone);
        assert.equal(await phone.locator('.fat-grid').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length), 3);
        await phone.locator('.fat-grid .summary-card').last().click();
        await assertCardAnatomy(phone, '#focus-detail', true);
        await phone.click('#focus-close');
        await openAndFlip(phone, 'legend_gold_fat');
        assert.equal(await phone.evaluate(() => PixelPoke.App.getPackResult().highestRarity), 'UR');
        await assertCleanPage(phone, mobileGuards, 'mobile final');
        await captureFixProofs(context);

        const files = [];
        for (const name of screenshotNames) {
            const file = path.join(screenshotDirectory, name);
            const stat = await fs.stat(file);
            assert(stat.size > 1000, name + ': non-empty image');
            assert(stat.mtimeMs >= startedAt, name + ': refreshed in this run');
            files.push({ path: file, bytes: stat.size });
        }
        console.log('Playwright ' + desktop.playwrightVersion + ' · ' + desktop.executablePath);
        console.log('PASS: file:// offline; 1920×1080 / 1440×900 / 1280×800 / 375×812; dark/light; 1360–1800 dual-card breakpoints');
        console.log('PASS: outside-180px whole-stage slash / diagonal right-to-left / fast flick; spring-back; fresh sealed reopen; pack recovery/cache; touch tilt without flip; move popover; gyro start/stop');
        console.log('PASS: all 15 audit fixes; single 2× mobile sprites; 1:1 RR/SR layers; pending ×9; 12 pack palettes; hidden resize recovery; single back crests; icon-only luxury tiles; pixel icons; theme/telemetry/stats polish; desktop/mobile gyro');
        console.log('console.error=0; pageerror=0; externalRequests=0; horizontalOverflow=0; forbidden DOM/Canvas text=0; default audio=muted');
        console.log('PASS: sprite-bound Chinese names/categories; white / blue / gold-yellow / blazing orange / six-stop rainbow; real pack/pillar proof states');
        console.log('PNG exports: 1824×1296 / 1080×720; fresh screenshots: ' + files.length + '/' + screenshotNames.length);
        files.forEach(file => console.log(file.path + ' (' + file.bytes + ' bytes)'));
        return files;
    } finally {
        await Promise.all([mobileContext, context].filter(Boolean).map(context => context.close()));
    }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await runVerification();
