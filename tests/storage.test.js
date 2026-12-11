'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Storage = require('../js/storage.js');
const AudioPlayer = require('../js/audio.js');
const projectRoot = path.resolve(__dirname, '..');
const COLLECTION_KEY = 'pixelmon_v1_collection';
const STATE_KEY = 'pixelmon_v1_state';
const RARITIES = ['C', 'U', 'R', 'RR', 'SR', 'UR'];
const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const TYPES = [
    'normal', 'fire', 'water', 'grass', 'electric', 'ice',
    'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug',
    'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'
];
const SOUND_NAMES = [
    'click', 'pack-rip', 'pack-open', 'card-flip', 'card-slide', 'rare-hit',
    'sr-hit', 'ur-hit', 'egg-sparkle', 'achieve', 'error'
];

class MemoryBackend {
    constructor() {
        this.values = new Map();
        this.probeWrites = 0;
        this.stateWrites = 0;
    }
    getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
    setItem(key, value) {
        if (key === 'pixelmon_v1_probe') this.probeWrites += 1;
        if (key === STATE_KEY) this.stateWrites += 1;
        this.values.set(key, String(value));
    }
    removeItem(key) { this.values.delete(key); }
}

function makeCard(seed = 1, overrides = {}) {
    const digits = seed.toString(16).toUpperCase().padStart(8, '0');
    return Object.assign({
        id: 'NO.' + digits.slice(0, 4) + '-' + digits.slice(4), seed: seed, sourceName: null,
        name: '星叶', category: '青林精灵', rarity: 'C', speciesTier: 'normal', speciesTierLabel: null,
        primaryType: 'grass', secondaryType: null,
        isAltColor: false, isShiny: false, isDualEasterEgg: false,
        bst: 400, archetype: 'orb',
        finalStats: { hp: 200, atk: 120, def: 130, spa: 150, spd: 140, spe: 110 },
        palette: {
            id: 'grass-moss', pokedexColorKey: 'green', pokedexColor: '绿',
            highlight: '#a8d878', base: '#70a850', shadow: '#486838', outline: '#203028',
            secondaryHighlight: '#e8e0a0', secondaryBase: '#c0b870', secondaryShadow: '#807850',
            accentHighlight: '#f8e8a0', accentBase: '#e0c060', eyeColor: '#302838'
        }
    }, overrides);
}

function pack(cards, overrides = {}) {
    return Object.assign({
        packId: cards.length === 25 ? 'fat' : 'slim', cards: cards, isGodPack: false,
        nextPity: { sinceRR: 1, sinceSR: 2 }
    }, overrides);
}

function noCharge(charge) {
    return Object.assign({}, charge, { nextChargeInMs: charge.slimCount >= 20 ? 0 : 30000 });
}

function audioHarness() {
    const voices = [];
    const plays = [];
    class MockAudio {
        constructor(src) {
            this.src = src;
            this.currentTime = 99;
            this.muted = false;
            voices.push(this);
        }
        play() {
            plays.push({ voice: this, src: this.src, volume: this.volume, currentTime: this.currentTime });
            return Promise.resolve();
        }
    }
    return { Audio: MockAudio, voices: voices, plays: plays };
}

test('Storage 默认状态：静音、10 个标准补充包、零统计与完整库存', function () {
    const before = Date.now();
    const store = Storage.createStore(new MemoryBackend());
    const state = store.getState();
    assert.equal(state.theme, 'dark');
    assert.equal(store.getTheme(), 'dark');
    assert.equal(state.muted, true);
    assert.equal(store.isMuted(), true);
    assert.equal(state.charge.slimCount, 10);
    assert.ok(state.charge.lastChargeAt >= before && state.charge.lastChargeAt <= Date.now());
    for (const key of ['totalCards', 'totalPacks', 'altColorCount', 'shinyCount', 'dualEasterEggCount', 'godPackCount',
        'pseudoCount', 'legendaryCount', 'mythicalCount', 'fatMilestoneProgress']) {
        assert.equal(state[key], 0, key);
    }
    assert.deepEqual(state.rarityCounts, { C: 0, U: 0, R: 0, RR: 0, SR: 0, UR: 0 });
    assert.deepEqual(state.pity, { sinceRR: 0, sinceSR: 0 });
    assert.equal(Object.keys(state.packsByType).length, 12);
    assert.equal(Object.keys(state.inventory).length, 11);
    assert.equal(Object.hasOwn(state.inventory, 'slim'), false);
    assert.ok(Object.values(state.inventory).every(function (count) { return count === 0; }));
    assert.ok(Object.values(state.packsByType).every(function (count) { return count === 0; }));
    assert.deepEqual(state.discoveredTypes, []);
    assert.deepEqual(state.unlockedAchievements, []);
    assert.equal(state.bestBstCard, null);
    assert.equal(state.bestStatCard, null);
    assert.deepEqual(store.getCollection(), []);
    assert.equal(store.getStats().collectionCount, 0);
    assert.equal(store.isPersistent(), true);
    assert.equal(store.getLastError(), null);
});

test('Collection 添加、切换、移除及精确快照；输入与返回值彼此隔离', function () {
    const store = Storage.createStore(new MemoryBackend());
    const card = makeCard(1, { sourceName: '小星', speciesTier: 'pseudo', speciesTierLabel: '准传说' });
    assert.deepEqual(store.toggleCollect(card), { collected: true, count: 1, evictedId: null });
    const entry = store.getCollection()[0];
    assert.deepEqual(Object.keys(entry).sort(), ['id', 'seed', 'sourceName', 'savedAt', 'snapshot'].sort());
    assert.equal(entry.id, card.id);
    assert.equal(entry.seed, card.seed);
    assert.equal(entry.sourceName, '小星');
    assert.ok(Number.isFinite(entry.savedAt));
    const keys = ['name', 'category', 'rarity', 'speciesTier', 'speciesTierLabel', 'primaryType', 'secondaryType', 'isAltColor',
        'isShiny', 'isDualEasterEgg', 'bst', 'archetype', 'palette'];
    assert.deepEqual(Object.keys(entry.snapshot).sort(), keys.sort());
    for (const key of keys) assert.deepEqual(entry.snapshot[key], card[key]);
    card.palette.base = '#ffffff';
    entry.snapshot.palette.base = '#eeeeee';
    assert.equal(store.getCollection()[0].snapshot.palette.base, '#70a850');
    assert.equal(store.isCollected(card.id), true);
    assert.equal(store.getStats().collectionCount, 1);
    assert.deepEqual(store.toggleCollect(card), { collected: false, count: 0, evictedId: null });
    assert.equal(store.removeCollected(card.id), false);
    store.toggleCollect(card);
    assert.equal(store.removeCollected(card.id), true);
    assert.equal(store.isCollected(card.id), false);
    assert.equal(store.getStats().collectionCount, 0);
    assert.equal(store.getStats().totalCards, 0);
});

test('Collection 最多 200 张，新卡排首位并 FIFO 淘汰最早收藏', function () {
    const store = Storage.createStore(new MemoryBackend());
    for (let i = 0; i < 200; i += 1) {
        assert.deepEqual(store.toggleCollect(makeCard(i)), { collected: true, count: i + 1, evictedId: null });
    }
    assert.deepEqual(store.toggleCollect(makeCard(200)), { collected: true, count: 200, evictedId: makeCard(0).id });
    const entries = store.getCollection();
    assert.equal(entries.length, 200);
    assert.equal(entries[0].id, makeCard(200).id);
    assert.equal(entries[199].id, makeCard(1).id);
    assert.equal(store.isCollected(makeCard(0).id), false);
    store.toggleCollect(makeCard(100));
    assert.equal(store.getStats().collectionCount, 199);
});

test('持久化使用两个规定键；后端只探测一次，重新创建可恢复统计与收藏', function () {
    const backend = new MemoryBackend();
    const store = Storage.createStore(backend);
    const card = makeCard(3);
    store.recordSingleCard(card, 'random');
    store.toggleCollect(card);
    store.setMuted(false);
    assert.equal(backend.probeWrites, 1);
    assert.deepEqual(Array.from(backend.values.keys()).sort(), [COLLECTION_KEY, STATE_KEY].sort());
    const restored = Storage.createStore(backend);
    assert.deepEqual(restored.getStats(), store.getStats());
    assert.deepEqual(restored.getCollection(), store.getCollection());
    assert.equal(restored.isPersistent(), true);
    assert.equal(restored.isMuted(), false);
});

test('旧统计与收藏缺少位阶字段时保留已有数据并安全升级，写回后可恢复', function () {
    const backend = new MemoryBackend();
    const prior = Storage.createStore(backend);
    prior.recordSingleCard(makeCard(1), 'name');
    prior.toggleCollect(makeCard(1));
    const oldState = JSON.parse(backend.values.get(STATE_KEY));
    for (const key of ['pseudoCount', 'legendaryCount', 'mythicalCount']) delete oldState[key];
    const oldCollection = JSON.parse(backend.values.get(COLLECTION_KEY));
    delete oldCollection[0].snapshot.speciesTier;
    delete oldCollection[0].snapshot.speciesTierLabel;
    backend.values.set(STATE_KEY, JSON.stringify(oldState));
    backend.values.set(COLLECTION_KEY, JSON.stringify(oldCollection));
    const store = Storage.createStore(backend);
    assert.equal(store.isPersistent(), true);
    assert.equal(store.getLastError(), null);
    assert.equal(store.getStats().totalCards, 1);
    for (const key of ['pseudoCount', 'legendaryCount', 'mythicalCount']) assert.equal(store.getStats()[key], 0);
    assert.equal(store.getCollection()[0].snapshot.speciesTier, 'normal');
    assert.equal(store.getCollection()[0].snapshot.speciesTierLabel, null);
    store.recordSingleCard(makeCard(1), 'name');
    assert.equal(store.getStats().totalCards, 1, '连续姓名去重在升级后仍有效');
    store.recordSingleCard(makeCard(2, { speciesTier: 'mythical', speciesTierLabel: '幻兽' }), 'random');
    store.toggleCollect(makeCard(3, { speciesTier: 'legendary', speciesTierLabel: '传说' }));
    const restored = Storage.createStore(backend);
    assert.deepEqual(restored.getStats(), store.getStats());
    assert.deepEqual(restored.getCollection(), store.getCollection());
    assert.equal(restored.getStats().mythicalCount, 1);
});

test('存档位阶计数与收藏标签严格校验，损坏时保留原 JSON', function () {
    const valid = Storage.createStore(null).getState();
    for (const key of ['pseudoCount', 'legendaryCount', 'mythicalCount']) {
        for (const value of [-1, null, '1', 0.5, Number.MAX_SAFE_INTEGER + 1]) {
            const backend = new MemoryBackend();
            const raw = JSON.stringify(Object.assign({}, valid, { [key]: value }));
            backend.values.set(STATE_KEY, raw);
            const store = Storage.createStore(backend);
            assert.equal(store.isPersistent(), false);
            assert.ok(store.getLastError().includes(STATE_KEY));
            assert.equal(backend.values.get(STATE_KEY), raw);
        }
    }
    for (const tierFields of [{ speciesTier: 'unknown', speciesTierLabel: null }, { speciesTier: 'pseudo', speciesTierLabel: '传说' },
        { speciesTier: 'mythical', speciesTierLabel: undefined }, { speciesTier: undefined, speciesTierLabel: '幻兽' }]) {
        const backend = new MemoryBackend();
        const store = Storage.createStore(backend);
        store.toggleCollect(makeCard());
        const entries = JSON.parse(backend.values.get(COLLECTION_KEY));
        Object.assign(entries[0].snapshot, tierFields);
        const raw = JSON.stringify(entries);
        backend.values.set(COLLECTION_KEY, raw);
        const restored = Storage.createStore(backend);
        assert.equal(restored.isPersistent(), false);
        assert.ok(restored.getLastError().includes(COLLECTION_KEY));
        assert.equal(backend.values.get(COLLECTION_KEY), raw);
    }
});

test('深浅主题严格校验，并跨存储重建持久化；旧状态默认深色', function () {
    const backend = new MemoryBackend();
    const store = Storage.createStore(backend);
    assert.equal(store.getTheme(), 'dark');
    assert.equal(store.setTheme('light'), 'light');
    assert.equal(JSON.parse(backend.values.get(STATE_KEY)).theme, 'light');
    const restored = Storage.createStore(backend);
    assert.equal(restored.getTheme(), 'light');
    assert.equal(restored.setTheme('dark'), 'dark');
    assert.equal(Storage.createStore(backend).getTheme(), 'dark');
    const before = store.getState();
    for (const theme of ['', 'auto', null, undefined, 1]) assert.throws(() => store.setTheme(theme), RangeError);
    assert.deepEqual(store.getState(), before);

    const oldState = JSON.parse(backend.values.get(STATE_KEY));
    delete oldState.theme;
    backend.setItem(STATE_KEY, JSON.stringify(oldState));
    const migrated = Storage.createStore(backend);
    assert.equal(migrated.getTheme(), 'dark');
    assert.equal(migrated.isPersistent(), true);
});

test('状态与统计返回深拷贝，外部修改无法篡改库存或计数', function () {
    const store = Storage.createStore(new MemoryBackend());
    const state = store.getState();
    state.charge.slimCount = 1000;
    state.inventory.fat = 1000;
    const stats = store.getStats();
    stats.rarityCounts.UR = 1000;
    stats.discoveredTypes.push('fire');
    assert.equal(store.getState().charge.slimCount, 10);
    assert.equal(store.getState().inventory.fat, 0);
    assert.equal(store.getStats().rarityCounts.UR, 0);
    assert.deepEqual(store.getStats().discoveredTypes, []);
});

test('recordPackOpen 更新所有计数、18 属性、最高记录、包类型与保底', function () {
    const store = Storage.createStore(new MemoryBackend());
    const cards = Array.from({ length: 25 }, function (_, i) {
        return makeCard(i, {
            rarity: RARITIES[i % 6], primaryType: TYPES[i % 18], secondaryType: TYPES[(i + 1) % 18],
            isAltColor: i === 0 || i === 2, isShiny: i === 1 || i === 2, isDualEasterEgg: i === 2,
            bst: i === 10 ? 680 : 280 + i,
            finalStats: Object.assign({}, makeCard().finalStats, { spe: i === 4 ? 800 : 110 })
        });
    });
    const result = store.recordPackOpen(pack(cards, { isGodPack: true, nextPity: { sinceRR: 0, sinceSR: 4 } }), 1000);
    assert.equal(result.earnedFatPacks, 0);
    const stats = result.stats;
    assert.equal(stats.totalPacks, 1);
    assert.equal(stats.packsByType.fat, 1);
    assert.equal(stats.totalCards, 25);
    assert.deepEqual(stats.rarityCounts, { C: 5, U: 4, R: 4, RR: 4, SR: 4, UR: 4 });
    assert.equal(stats.altColorCount, 2);
    assert.equal(stats.shinyCount, 2);
    assert.equal(stats.dualEasterEggCount, 1);
    assert.equal(stats.godPackCount, 1);
    assert.deepEqual(stats.discoveredTypes.slice().sort(), TYPES.slice().sort());
    assert.deepEqual(stats.bestBstCard, { id: cards[10].id, name: cards[10].name, bst: 680, rarity: cards[10].rarity });
    assert.deepEqual(stats.bestStatCard, { id: cards[4].id, name: cards[4].name, statKey: 'spe', statValue: 800, rarity: cards[4].rarity });
    assert.deepEqual(stats.pity, { sinceRR: 0, sinceSR: 4 });
    store.recordPackOpen(pack(Array.from({ length: 5 }, function (_, i) { return makeCard(50 + i); })));
    assert.equal(store.getStats().totalPacks, 2);
    assert.equal(store.getStats().packsByType.slim, 1);
    assert.equal(store.getStats().totalCards, 30);
    assert.equal(store.getStats().discoveredTypes.length, 18);
    assert.equal(store.getStats().godPackCount, 1);
});

test('位阶计数共享开包与单卡路径，查询收藏不计数且连续姓名不重复', function () {
    const backend = new MemoryBackend();
    const store = Storage.createStore(backend);
    const pseudo = makeCard(1, { rarity: 'R', speciesTier: 'pseudo', speciesTierLabel: '准传说' });
    const legendary = makeCard(2, { rarity: 'UR', speciesTier: 'legendary', speciesTierLabel: '传说' });
    const mythical = makeCard(3, { rarity: 'SR', speciesTier: 'mythical', speciesTierLabel: '幻兽' });
    store.recordPackOpen(pack([pseudo, legendary, mythical, pseudo, makeCard(4)]));
    let stats = store.getStats();
    assert.deepEqual([stats.pseudoCount, stats.legendaryCount, stats.mythicalCount], [2, 1, 1]);
    const before = store.getStats();
    for (const card of [pseudo, legendary, mythical]) {
        for (const mode of ['url', 'id-lookup', 'collection']) store.recordSingleCard(card, mode);
        store.toggleCollect(card);
    }
    assert.deepEqual(Object.assign({}, store.getStats(), { collectionCount: 0 }), before);
    store.recordSingleCard(mythical, 'name');
    store.recordSingleCard(mythical, 'name');
    store.recordSingleCard(legendary, 'random');
    store.recordSingleCard(pseudo, 'random');
    const restored = Storage.createStore(backend);
    stats = restored.getStats();
    assert.deepEqual([stats.pseudoCount, stats.legendaryCount, stats.mythicalCount], [3, 2, 2]);
    assert.equal(stats.totalCards, 8);
    assert.equal(stats.totalPacks, 1);
    restored.resetAll();
    stats = restored.getStats();
    assert.deepEqual([stats.pseudoCount, stats.legendaryCount, stats.mythicalCount], [0, 0, 0]);
});

test('最高单项能力遍历全部六项，同值保留先前记录', function () {
    const store = Storage.createStore(new MemoryBackend());
    STAT_KEYS.forEach(function (key, i) {
        const values = Object.fromEntries(STAT_KEYS.map(function (stat) { return [stat, 100]; }));
        values[key] = 500 + i;
        const card = makeCard(i + 1, { finalStats: values, bst: 600 + i, rarity: 'UR' });
        store.recordSingleCard(card, 'random');
        assert.deepEqual(store.getStats().bestStatCard, { id: card.id, name: card.name, statKey: key, statValue: 500 + i, rarity: 'UR' });
    });
    const before = store.getStats();
    store.recordSingleCard(makeCard(100, { bst: 605, finalStats: { hp: 505, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 } }), 'random');
    assert.deepEqual(store.getStats().bestBstCard, before.bestBstCard);
    assert.deepEqual(store.getStats().bestStatCard, before.bestStatCard);
});

test('50 张里程碑：25→50 发豪华补充包，50→75 不重复发，75→100 再发', function () {
    const store = Storage.createStore(new MemoryBackend());
    const fat = pack(Array.from({ length: 25 }, function (_, i) { return makeCard(i); }));
    assert.equal(store.recordPackOpen(fat).earnedFatPacks, 0);
    assert.equal(store.getState().fatMilestoneProgress, 25);
    assert.equal(store.recordPackOpen(fat).earnedFatPacks, 1);
    assert.equal(store.getState().totalCards, 50);
    assert.equal(store.getState().fatMilestoneProgress, 0);
    assert.equal(store.getState().inventory.fat, 1);
    assert.deepEqual(store.consumePack('fat'), { ok: true });
    assert.equal(store.recordPackOpen(fat).earnedFatPacks, 0);
    assert.equal(store.getState().totalCards, 75);
    assert.equal(store.getState().fatMilestoneProgress, 25);
    assert.equal(store.getState().inventory.fat, 0);
    assert.equal(store.recordPackOpen(fat).earnedFatPacks, 1);
    assert.equal(store.getState().totalCards, 100);
    assert.equal(store.getState().fatMilestoneProgress, 0);
    assert.equal(store.getState().inventory.fat, 1);
});

test('单卡与开包共享里程碑，49→74 留下 24 张进度', function () {
    const store = Storage.createStore(new MemoryBackend());
    for (let i = 0; i < 49; i += 1) store.recordSingleCard(makeCard(i), 'random');
    const result = store.recordPackOpen(pack(Array.from({ length: 25 }, function (_, i) { return makeCard(i); })));
    assert.equal(result.earnedFatPacks, 1);
    assert.equal(result.stats.totalCards, 74);
    assert.equal(result.stats.fatMilestoneProgress, 24);
    assert.equal(result.stats.inventory.fat, 1);
    for (let i = 0; i < 25; i += 1) assert.equal(store.recordSingleCard(makeCard(), 'random').earnedFatPacks, 0);
    assert.equal(store.recordSingleCard(makeCard(), 'random').earnedFatPacks, 1);
    assert.equal(store.getState().inventory.fat, 2);
    assert.equal(store.getState().fatMilestoneProgress, 0);
});

test('URL、编号查询、收藏回看不污染任何统计或姓名去重状态', function () {
    const store = Storage.createStore(new MemoryBackend());
    const first = makeCard(1);
    store.recordSingleCard(first, 'name');
    const before = store.getStats();
    for (const mode of ['url', 'id-lookup', 'collection']) {
        const result = store.recordSingleCard(makeCard(2, { rarity: 'UR', bst: 680 }), mode);
        assert.deepEqual(result.stats, before);
        assert.equal(result.earnedFatPacks, 0);
    }
    store.recordSingleCard(first, 'name');
    assert.deepEqual(store.getStats(), before);
});

test('姓名仅去重连续相同卡；随机与开包结束连续段', function () {
    const store = Storage.createStore(new MemoryBackend());
    const a = makeCard(1);
    const b = makeCard(2);
    store.recordSingleCard(a, 'name');
    store.recordSingleCard(a, 'name');
    assert.equal(store.getStats().totalCards, 1);
    store.recordSingleCard(b, 'name');
    store.recordSingleCard(a, 'name');
    assert.equal(store.getStats().totalCards, 3);
    store.recordSingleCard(a, 'random');
    store.recordSingleCard(a, 'random');
    store.recordSingleCard(a, 'name');
    assert.equal(store.getStats().totalCards, 6);
    assert.equal(store.getStats().totalPacks, 0);
    store.recordPackOpen(pack(Array.from({ length: 5 }, function () { return b; })));
    store.recordSingleCard(a, 'name');
    assert.equal(store.getStats().totalCards, 12);
});

test('连续姓名去重随状态恢复，刷新不重复累计', function () {
    const backend = new MemoryBackend();
    const store = Storage.createStore(backend);
    store.recordSingleCard(makeCard(), 'name');
    const restored = Storage.createStore(backend);
    restored.recordSingleCard(makeCard(), 'name');
    assert.equal(restored.getStats().totalCards, 1);
    assert.equal(Object.hasOwn(restored.getState(), 'lastNameCardId'), false);
});

test('成就批内与跨批去重，准确发放主题包、豪华包和可超上限标准包', function () {
    const backend = new MemoryBackend();
    const store = Storage.createStore(backend);
    const reward = { id: 'first', rewardPackId: 'theme_flame', rewardCount: 2 };
    store.grantAchievements([reward, reward,
        { id: 'collector', rewardPackId: 'fat', rewardCount: 3 },
        { id: 'bonus', rewardPackId: 'slim', rewardCount: 15 }]);
    store.grantAchievements([reward, { id: 'first', rewardPackId: 'slim', rewardCount: 999 }]);
    const state = store.getState();
    assert.deepEqual(state.unlockedAchievements, ['first', 'collector', 'bonus']);
    assert.equal(state.inventory.theme_flame, 2);
    assert.equal(state.inventory.fat, 3);
    assert.equal(state.charge.slimCount, 25);
    assert.deepEqual(Storage.createStore(backend).getState(), state);
    assert.deepEqual(store.grantAchievements([]), state);
});

test('syncSlimCharge 调用注入算法，持久化充能而不存派生倒计时', function () {
    const backend = new MemoryBackend();
    const store = Storage.createStore(backend);
    const before = store.getState().charge;
    const now = before.lastChargeAt + 60000;
    let calls = 0;
    const charged = store.syncSlimCharge(now, function (charge, nowMs) {
        calls += 1;
        assert.deepEqual(charge, before);
        assert.equal(nowMs, now);
        return { slimCount: 12, lastChargeAt: now, nextChargeInMs: 30000 };
    });
    assert.equal(calls, 1);
    assert.deepEqual(charged, { slimCount: 12, lastChargeAt: now, nextChargeInMs: 30000 });
    assert.deepEqual(store.getState().charge, { slimCount: 12, lastChargeAt: now });
    assert.deepEqual(Storage.createStore(backend).getState().charge, store.getState().charge);
});

test('充能未到间隔、已满及超额库存不重复写盘，实际充能仅写一次', function () {
    const context = vm.createContext({});
    vm.runInContext(fs.readFileSync(path.join(projectRoot, 'js/packs.js'), 'utf8'), context);
    const compute = context.PixelPoke.Packs.computeChargedSlim;
    const backend = new MemoryBackend();
    const store = Storage.createStore(backend);
    const before = store.getState().charge;
    const writes = backend.stateWrites;
    for (const elapsed of [1, 1000, 29999]) store.syncSlimCharge(before.lastChargeAt + elapsed, compute);
    assert.deepEqual(store.getState().charge, before);
    assert.equal(backend.stateWrites, writes);
    store.syncSlimCharge(before.lastChargeAt + 30000, compute);
    assert.equal(backend.stateWrites, writes + 1);
    assert.deepEqual(store.getState().charge, { slimCount: 11, lastChargeAt: before.lastChargeAt + 30000 });
    assert.deepEqual(Storage.createStore(backend).getState().charge, store.getState().charge);
    for (const count of [20, 25]) {
        const cappedBackend = new MemoryBackend();
        const cappedStore = Storage.createStore(cappedBackend);
        cappedStore.grantAchievements([{ id: 'cap', rewardPackId: 'slim', rewardCount: count - 10 }]);
        const cappedCharge = cappedStore.getState().charge;
        const cappedWrites = cappedBackend.stateWrites;
        for (const elapsed of [1000, 30000, 60000]) {
            const charged = cappedStore.syncSlimCharge(cappedCharge.lastChargeAt + elapsed, compute);
            assert.equal(charged.slimCount, count);
            assert.equal(charged.nextChargeInMs, 0);
        }
        assert.deepEqual(cappedStore.getState().charge, cappedCharge);
        assert.equal(cappedBackend.stateWrites, cappedWrites);
    }
});

test('消耗标准补充包先充能；空余额不为负，20→19 从消耗时刻重新计时', function () {
    const store = Storage.createStore(new MemoryBackend());
    const now = store.getState().charge.lastChargeAt;
    for (let i = 0; i < 10; i += 1) assert.deepEqual(store.consumePack('slim', now, noCharge), { ok: true });
    assert.deepEqual(store.consumePack('slim', now, noCharge), { ok: false, reason: '标准补充包不足' });
    assert.equal(store.getState().charge.slimCount, 0);
    assert.deepEqual(store.consumePack('slim', now + 30000, function () {
        return { slimCount: 1, lastChargeAt: now + 30000, nextChargeInMs: 30000 };
    }), { ok: true });
    store.grantAchievements([{ id: 'cap', rewardPackId: 'slim', rewardCount: 20 }]);
    assert.deepEqual(store.consumePack('slim', now + 90000, noCharge), { ok: true });
    assert.deepEqual(store.getState().charge, { slimCount: 19, lastChargeAt: now + 90000 });
});

test('赠送标准补充包超过 20 时，充能算法即使截断到 20 也不会吞奖励', function () {
    const store = Storage.createStore(new MemoryBackend());
    const now = store.getState().charge.lastChargeAt + 90000;
    store.grantAchievements([{ id: 'bonus', rewardPackId: 'slim', rewardCount: 15 }]);
    function capped(charge, timestamp) {
        return { slimCount: Math.min(20, charge.slimCount), lastChargeAt: timestamp, nextChargeInMs: 0 };
    }
    assert.equal(store.syncSlimCharge(now, capped).slimCount, 25);
    for (let i = 0; i < 5; i += 1) {
        assert.deepEqual(store.consumePack('slim', now + i, capped), { ok: true });
        assert.equal(store.getState().charge.slimCount, 24 - i);
    }
    store.consumePack('slim', now + 10, capped);
    assert.deepEqual(store.getState().charge, { slimCount: 19, lastChargeAt: now + 10 });
});

test('非标准补充包只扣已有库存；未知卡包与空库存返回明确原因', function () {
    const store = Storage.createStore(new MemoryBackend());
    assert.deepEqual(store.consumePack('fat'), { ok: false, reason: '卡包库存不足' });
    assert.deepEqual(store.consumePack('unknown'), { ok: false, reason: '未知卡包' });
    store.grantAchievements([{ id: 'reward', rewardPackId: 'special_alt', rewardCount: 2 }]);
    const charge = store.getState().charge;
    assert.deepEqual(store.consumePack('special_alt'), { ok: true });
    assert.equal(store.getState().inventory.special_alt, 1);
    assert.deepEqual(store.getState().charge, charge);
});

test('充能可使用全局 Packs 算法，缺少算法时明确报错', function () {
    const source = fs.readFileSync(path.join(projectRoot, 'js/storage.js'), 'utf8');
    const context = vm.createContext({ PixelPoke: { Packs: { computeChargedSlim: noCharge } } });
    vm.runInContext(source, context);
    assert.equal(context.PixelPoke.Storage.syncSlimCharge(100).slimCount, 10);
    const missing = Storage.createStore(new MemoryBackend());
    assert.throws(function () { missing.syncSlimCharge(100); }, /computeChargedSlim/);
});

test('SecurityError 读取后端时降级，后续收藏、统计和静音仍正常', function () {
    const backend = new MemoryBackend();
    backend.getItem = function () { throw new DOMException('blocked', 'SecurityError'); };
    const store = Storage.createStore(backend);
    assert.equal(store.isPersistent(), false);
    assert.match(store.getLastError(), /SecurityError/);
    assert.doesNotThrow(function () {
        store.toggleCollect(makeCard());
        store.recordSingleCard(makeCard(), 'random');
        store.setMuted(false);
    });
    assert.equal(store.getStats().collectionCount, 1);
    assert.equal(store.getStats().totalCards, 1);
    assert.equal(store.isMuted(), false);
});

test('file 场景 localStorage getter 抛 SecurityError 仍可挂载并操作', function () {
    const context = vm.createContext({});
    vm.runInContext("Object.defineProperty(globalThis, 'localStorage', { get() { const error = new Error('file origin'); error.name = 'SecurityError'; throw error; } });", context);
    vm.runInContext(fs.readFileSync(path.join(projectRoot, 'js/storage.js'), 'utf8'), context);
    const store = context.PixelPoke.Storage;
    assert.equal(store.isPersistent(), false);
    assert.match(store.getLastError(), /SecurityError/);
    store.recordSingleCard(makeCard(), 'random');
    assert.equal(store.getStats().totalCards, 1);
});

test('QuotaExceededError 探测时保留此前可读取的状态和收藏', function () {
    const backend = new MemoryBackend();
    const prior = Storage.createStore(backend);
    prior.toggleCollect(makeCard());
    prior.recordSingleCard(makeCard(), 'random');
    backend.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };
    const store = Storage.createStore(backend);
    assert.equal(store.isPersistent(), false);
    assert.match(store.getLastError(), /QuotaExceededError/);
    assert.deepEqual(store.getStats(), prior.getStats());
    assert.deepEqual(store.getCollection(), prior.getCollection());
    store.recordSingleCard(makeCard(2), 'random');
    assert.equal(store.getStats().totalCards, 2);
});

test('运行中写入额度不足或安全限制，内存保留全部当前数据', function () {
    for (const name of ['SecurityError', 'QuotaExceededError']) {
        const backend = new MemoryBackend();
        const store = Storage.createStore(backend);
        store.recordSingleCard(makeCard(), 'random');
        backend.setItem = function () { throw new DOMException('blocked', name); };
        assert.doesNotThrow(function () {
            store.toggleCollect(makeCard(1));
            store.recordSingleCard(makeCard(2), 'random');
            store.toggleCollect(makeCard(2));
        });
        assert.equal(store.getStats().totalCards, 2);
        assert.equal(store.getStats().collectionCount, 2);
        assert.equal(store.isPersistent(), false);
        assert.ok(store.getLastError().includes(name));
        assert.equal(JSON.parse(backend.values.get(STATE_KEY)).totalCards, 1);
    }
});

test('损坏 JSON 或无效保存结构明确报错并保留后端原数据', function () {
    for (const raw of ['{invalid', 'null', '{"totalCards":-1}']) {
        const backend = new MemoryBackend();
        backend.values.set(STATE_KEY, raw);
        const store = Storage.createStore(backend);
        assert.equal(store.isPersistent(), false);
        assert.ok(store.getLastError().includes(STATE_KEY));
        assert.equal(store.getStats().totalCards, 0);
        store.recordSingleCard(makeCard(), 'random');
        assert.equal(store.getStats().totalCards, 1);
        assert.equal(backend.values.get(STATE_KEY), raw);
    }
    const backend = new MemoryBackend();
    backend.values.set(COLLECTION_KEY, '[{}]');
    const store = Storage.createStore(backend);
    assert.deepEqual(store.getCollection(), []);
    assert.ok(store.getLastError().includes(COLLECTION_KEY));
    assert.equal(backend.values.get(COLLECTION_KEY), '[{}]');
});

test('无后端使用内存；非存储权限或额度异常不被吞掉', function () {
    const store = Storage.createStore(null);
    assert.equal(store.isPersistent(), false);
    assert.equal(typeof store.getLastError(), 'string');
    store.recordSingleCard(makeCard(), 'random');
    assert.equal(store.getStats().totalCards, 1);
    const backend = new MemoryBackend();
    const failure = new Error('unexpected backend failure');
    backend.getItem = function () { throw failure; };
    assert.throws(function () { Storage.createStore(backend); }, function (error) { return error === failure; });
});

test('resetAll 清空收藏、统计、奖励、保底、主题、声音偏好及姓名去重记录', function () {
    const backend = new MemoryBackend();
    const store = Storage.createStore(backend);
    store.recordSingleCard(makeCard(), 'name');
    store.toggleCollect(makeCard());
    store.grantAchievements([{ id: 'reward', rewardPackId: 'fat', rewardCount: 3 }]);
    store.setMuted(false);
    store.setTheme('light');
    store.resetAll();
    const stats = store.getStats();
    assert.equal(store.getTheme(), 'dark');
    assert.equal(stats.totalCards, 0);
    assert.equal(stats.collectionCount, 0);
    assert.equal(stats.inventory.fat, 0);
    assert.equal(stats.charge.slimCount, 10);
    assert.deepEqual(stats.unlockedAchievements, []);
    assert.deepEqual(stats.pity, { sinceRR: 0, sinceSR: 0 });
    assert.equal(store.isMuted(), true);
    const restored = Storage.createStore(backend);
    assert.deepEqual(restored.getStats(), stats);
    restored.recordSingleCard(makeCard(), 'name');
    assert.equal(restored.getStats().totalCards, 1);
});

test('buildTextReport 生成完整简洁中文战报，空状态与出货率均正确', function () {
    const store = Storage.createStore(new MemoryBackend());
    const empty = store.buildTextReport(store.getStats(), 0, 0, 15);
    assert.match(empty, /像素精灵卡牌/);
    assert.ok(empty.includes('RR+ 出货率 0.0%'));
    assert.ok(empty.includes('成就 0/15'));
    assert.ok(empty.includes('准传说 0 / 传说 0 / 幻兽 0'));
    assert.doesNotMatch(empty, /NaN|undefined|Infinity/);
    store.recordPackOpen(pack([makeCard(1, { rarity: 'UR' }), makeCard(2), makeCard(3), makeCard(4), makeCard(5)]));
    const report = Storage.buildTextReport(store.getStats(), 3, 2, 15);
    for (const text of ['开包 1 包', '抽卡 5 张', '收藏 3 只精灵', 'UR 1', '20.0%', '成就 2/15', '标准补充包 1', '最高种族值', '最高能力']) {
        assert.ok(report.includes(text), text);
    }
    const namedStats = store.getStats();
    Object.assign(namedStats, { pseudoCount: 4, legendaryCount: 2, mythicalCount: 1 });
    namedStats.packsByType.fat = 1;
    namedStats.packsByType.legend_gold_fat = 1;
    const namedReport = Storage.buildTextReport(namedStats);
    assert.ok(namedReport.includes('准传说 4 / 传说 2 / 幻兽 1'));
    for (const packName of ['标准补充包 1', '豪华补充包 1', '传说金耀豪华包 1']) assert.ok(namedReport.includes(packName), packName);
    const prohibited = /\u5b9d\u53ef\u68a6|L[vV](?:\.|\s*\d+)|\u7b49\u7ea7|\d+\s*\u7ea7/i;
    assert.doesNotMatch(empty, prohibited);
    assert.doesNotMatch(report, prohibited);
    for (const file of ['js/storage.js', 'js/audio.js', 'tests/storage.test.js']) {
        assert.doesNotMatch(fs.readFileSync(path.join(projectRoot, file), 'utf8'), prohibited, file);
    }
});

test('Audio 默认静音，不创建实例、不播放；解除静音后播放本地文件', function () {
    const harness = audioHarness();
    const player = AudioPlayer.createPlayer({ storage: null, Audio: harness.Audio });
    assert.equal(player.isMuted(), true);
    assert.equal(player.play('click'), false);
    assert.equal(harness.voices.length, 0);
    assert.equal(harness.plays.length, 0);
    assert.equal(player.toggleMuted(), false);
    assert.equal(player.play('click'), true);
    assert.equal(harness.plays[0].src, 'assets/audio/click.mp3');
    assert.equal(harness.plays[0].currentTime, 0);
    assert.equal(player.toggleMuted(), true);
    assert.equal(player.play('click'), false);
    assert.equal(harness.plays.length, 1);
    assert.ok(harness.voices.every(function (voice) { return voice.muted; }));
});

test('Audio 与可选 Storage 钩子同步声音偏好', function () {
    const backend = new MemoryBackend();
    const store = Storage.createStore(backend);
    const harness = audioHarness();
    const player = AudioPlayer.createPlayer({ storage: store, Audio: harness.Audio });
    assert.equal(player.isMuted(), true);
    player.setMuted(false);
    assert.equal(store.isMuted(), false);
    const restored = AudioPlayer.createPlayer({ storage: Storage.createStore(backend), Audio: harness.Audio });
    assert.equal(restored.isMuted(), false);
    assert.equal(restored.play('achieve'), true);
    restored.setMuted(true);
    assert.equal(JSON.parse(backend.values.get(STATE_KEY)).muted, true);
});

test('Audio 11 个键严格映射本地非空 MP3，解除静音逐个播放正确路径', function () {
    assert.deepEqual(Object.keys(AudioPlayer.SOUNDS), SOUND_NAMES);
    const files = fs.readdirSync(path.join(projectRoot, 'assets/audio')).filter(function (name) { return name.endsWith('.mp3'); }).sort();
    assert.deepEqual(files, SOUND_NAMES.map(function (name) { return name + '.mp3'; }).sort());
    const harness = audioHarness();
    const player = AudioPlayer.createPlayer({ storage: null, Audio: harness.Audio });
    player.setMuted(false);
    for (const name of SOUND_NAMES) {
        const relative = 'assets/audio/' + name + '.mp3';
        assert.equal(AudioPlayer.SOUNDS[name], relative);
        const info = fs.statSync(path.join(projectRoot, relative));
        assert.equal(info.isFile(), true);
        assert.ok(info.size > 0);
        assert.equal(player.play(name), true);
        assert.equal(harness.plays.at(-1).src, relative);
    }
    assert.equal(harness.plays.length, 11);
});

test('Audio 每音效复用三个实例，连续翻牌可重叠，音量限定 0..1', function () {
    const harness = audioHarness();
    const player = AudioPlayer.createPlayer({ storage: null, Audio: harness.Audio });
    player.setMuted(false);
    for (const volume of [0.4, 2, -1, 0]) player.play('card-flip', volume);
    assert.equal(harness.voices.length, 3);
    assert.equal(new Set(harness.plays.slice(0, 3).map(function (play) { return play.voice; })).size, 3);
    assert.equal(harness.plays[0].voice, harness.plays[3].voice);
    assert.deepEqual(harness.plays.map(function (play) { return play.volume; }), [0.4, 1, 0, 0]);
    assert.ok(harness.voices.every(function (voice) { return voice.preload === 'auto'; }));
    assert.equal(player.play('missing'), false);
    assert.equal(player.play('toString'), false);
    assert.equal(player.play('click', NaN), false);
});

test('Audio reveal 按稀有度选择音效，任一彩蛋只叠加一次星光', function () {
    const harness = audioHarness();
    const player = AudioPlayer.createPlayer({ storage: null, Audio: harness.Audio });
    player.setMuted(false);
    const expected = { C: 'card-flip', U: 'card-flip', R: 'rare-hit', RR: 'rare-hit', SR: 'sr-hit', UR: 'ur-hit' };
    for (const rarity of RARITIES) {
        player.playRevealForCard(makeCard(1, { rarity: rarity }));
        assert.equal(harness.plays.at(-1).src, AudioPlayer.SOUNDS[expected[rarity]]);
    }
    for (const flags of [{ isAltColor: true }, { isShiny: true }, { isDualEasterEgg: true },
        { isAltColor: true, isShiny: true, isDualEasterEgg: true }]) {
        const before = harness.plays.length;
        player.playRevealForCard(makeCard(1, Object.assign({ rarity: 'UR' }, flags)));
        assert.deepEqual(harness.plays.slice(before).map(function (play) { return play.src; }),
            ['assets/audio/ur-hit.mp3', 'assets/audio/egg-sparkle.mp3']);
    }
});

test('Audio 在无 Audio 构造器的 Node 环境安全返回', function () {
    const player = AudioPlayer.createPlayer({ storage: null, Audio: null });
    player.setMuted(false);
    assert.equal(player.play('click'), false);
    assert.equal(player.playRevealForCard(makeCard(1, { isShiny: true })), false);
});

test('Audio 自动播放或音频缺失的 Promise 拒绝不会成为未处理拒绝', async function () {
    for (const error of [new DOMException('autoplay', 'NotAllowedError'),
        new DOMException('missing audio', 'NotSupportedError'), new Error('playback rejected')]) {
        class RejectedAudio { play() { return Promise.reject(error); } }
        const player = AudioPlayer.createPlayer({ storage: null, Audio: RejectedAudio });
        player.setMuted(false);
        assert.doesNotThrow(function () { player.play('click'); });
    }
    await new Promise(function (resolve) { setImmediate(resolve); });
});

test('Audio 同步媒体限制安全返回，编程错误仍显式抛出', function () {
    class BlockedAudio { play() { throw new DOMException('blocked', 'NotAllowedError'); } }
    const blocked = AudioPlayer.createPlayer({ storage: null, Audio: BlockedAudio });
    blocked.setMuted(false);
    assert.equal(blocked.play('click'), false);
    class BrokenAudio { play() { throw new TypeError('broken mock'); } }
    const broken = AudioPlayer.createPlayer({ storage: null, Audio: BrokenAudio });
    broken.setMuted(false);
    assert.throws(function () { broken.play('click'); }, /broken mock/);
});

test('两个模块均支持经典浏览器脚本与 CommonJS，默认单例挂载正确', function () {
    assert.equal(globalThis.PixelPoke.Storage, Storage);
    assert.equal(globalThis.PixelPoke.Audio, AudioPlayer);
    assert.equal(Storage.getTheme(), 'dark');
    assert.equal(Storage.setTheme('light'), 'light');
    assert.equal(Storage.getTheme(), 'light');
    assert.equal(Storage.setTheme('dark'), 'dark');
    assert.throws(function () { Storage.setTheme('system'); }, RangeError);
    const harness = audioHarness();
    const context = vm.createContext({ Audio: harness.Audio });
    for (const file of ['js/storage.js', 'js/audio.js']) {
        vm.runInContext(fs.readFileSync(path.join(projectRoot, file), 'utf8'), context);
    }
    assert.equal(typeof context.PixelPoke.Storage.createStore, 'function');
    assert.equal(context.PixelPoke.Storage.getTheme(), 'dark');
    assert.equal(context.PixelPoke.Storage.setTheme('light'), 'light');
    assert.equal(context.PixelPoke.Storage.getTheme(), 'light');
    assert.equal(context.PixelPoke.Storage.setTheme('dark'), 'dark');
    assert.equal(context.PixelPoke.Storage.isMuted(), true);
    assert.equal(context.PixelPoke.Audio.isMuted(), true);
    context.PixelPoke.Audio.play('click');
    assert.equal(harness.plays.length, 0);
    context.PixelPoke.Audio.setMuted(false);
    assert.equal(context.PixelPoke.Storage.isMuted(), false);
    context.PixelPoke.Audio.play('pack-rip');
    assert.equal(harness.plays[0].src, 'assets/audio/pack-rip.mp3');
});
