'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Packs = require('../js/packs.js');

const TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground',
    'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];
const RARITIES = ['C', 'U', 'R', 'RR', 'SR', 'UR'];
const BASE_WEIGHTS = [44, 28, 16, 7, 3.5, 1.5];
const BST_RANGES = [[280, 520], [330, 545], [390, 580], [440, 610], [450, 640], [470, 680]];
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const EMPTY_PITY = Object.freeze({ sinceRR: 0, sinceSR: 0 });

function hash(seed, salt) {
    let value = (seed ^ salt) >>> 0;
    value = Math.imul(value ^ (value >>> 16), 0x7FEB352D);
    value = Math.imul(value ^ (value >>> 15), 0x846CA68B);
    return (value ^ (value >>> 16)) >>> 0;
}

function createRng(seed) {
    let state = seed >>> 0;
    function nextUint32() {
        state = (state + 0x6D2B79F5) >>> 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
        return (value ^ (value >>> 14)) >>> 0;
    }
    return { nextUint32, nextFloat: () => nextUint32() / 0x100000000 };
}

function checksum8(seed) {
    const h1 = Math.imul((seed ^ 0xA5A5A5A5) >>> 0, 0x45D9F3B) >>> 0;
    const h2 = Math.imul((h1 ^ (h1 >>> 16)) >>> 0, 0x45D9F3B) >>> 0;
    return (h2 ^ (h2 >>> 16)) & 0xFF;
}

function encodeId(seed) {
    let bits = (BigInt(seed) << 8n) | BigInt(checksum8(seed));
    let text = '';
    for (let index = 0; index < 8; index += 1) {
        text = ALPHABET[Number(bits & 31n)] + text;
        bits >>= 5n;
    }
    return 'NO.' + text.slice(0, 4) + '-' + text.slice(4);
}

function decodeId(id) {
    assert.match(id, /^NO\.[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    let bits = 0n;
    for (const character of id.slice(3).replace('-', '')) {
        bits = (bits << 5n) | BigInt(ALPHABET.indexOf(character));
    }
    const seed = Number(bits >> 8n);
    assert.equal(Number(bits & 255n), checksum8(seed));
    return seed;
}

function peekSeedTraits(seed) {
    assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xFFFFFFFF);
    const roll = hash(seed, 0x2A91B8CF) / 0x100000000 * 100;
    let rank = 0;
    let threshold = BASE_WEIGHTS[0];
    while (roll >= threshold) threshold += BASE_WEIGHTS[++rank];
    const isAltColor = hash(seed, 0x618B5CA7) / 0x100000000 < 0.06;
    const isShiny = hash(seed, 0xB41986D3) / 0x100000000 < 0.04;
    const primaryIndex = hash(seed, 0xF1382D9B) % TYPES.length;
    const secondaryIndex = (primaryIndex + 1 + hash(seed, 0xC5167EB1) % 17) % TYPES.length;
    return {
        seed, rarity: RARITIES[rank], isAltColor, isShiny,
        isDualEasterEgg: isAltColor && isShiny, primaryType: TYPES[primaryIndex],
        secondaryType: hash(seed, 0x73DA491F) / 0x100000000 < 0.55 ? TYPES[secondaryIndex] : null
    };
}

function makeCard(seed) {
    const traits = peekSeedTraits(seed);
    const [min, max] = BST_RANGES[RARITIES.indexOf(traits.rarity)];
    const bst = min + hash(seed, 0x5D79A6E3) % (max - min + 1);
    const keys = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
    const baseStats = Object.fromEntries(keys.map((key, index) => [key, Math.floor(bst / 6) + (index < bst % 6 ? 1 : 0)]));
    const maxIvCount = traits.isDualEasterEgg ? 5 : traits.isShiny ? 3 : traits.isAltColor ? 2 : 0;
    const ivs = Object.fromEntries(keys.map((key, index) => [key, index < maxIvCount ? 31 : 20]));
    const nature = traits.isDualEasterEgg
        ? { id: 'adamant', name: '固执', up: 'atk', down: 'spa' }
        : { id: 'hardy', name: '勤奋', up: null, down: null };
    const finalStats = Object.fromEntries(keys.map(key => {
        const raw = baseStats[key] * 2 + ivs[key] + (key === 'hp' ? 110 : 5);
        return [key, key === nature.up ? Math.floor(raw * 11 / 10) : key === nature.down ? Math.floor(raw * 9 / 10) : raw];
    }));
    const palette = {
        id: traits.isAltColor ? 'rose' : 'sky', pokedexColorKey: traits.isAltColor ? 'pink' : 'blue',
        pokedexColor: traits.isAltColor ? '粉' : '蓝', highlight: '#B9D9F1', base: '#6894C0',
        shadow: '#3C5984', outline: '#233650', secondaryHighlight: '#E4C8EF', secondaryBase: '#A487BC',
        secondaryShadow: '#654B84', accentHighlight: '#F4E0AD', accentBase: '#D8B66E', eyeColor: '#F5EDE0'
    };
    return Object.freeze({
        ...traits, id: encodeId(seed), sourceName: null, name: '星团', category: '星团精灵',
        primaryTypeName: traits.primaryType, secondaryTypeName: traits.secondaryType,
        archetype: 'orb', evolutionStage: '无进化', gender: '无性别', heightM: 0.8, weightKg: 8,
        pokedexColorKey: palette.pokedexColorKey, pokedexColor: palette.pokedexColor, palette,
        abilities: { primary: '星纹护体', secondary: null, hidden: '暮光共鸣' },
        spreadArchetype: 'balanced', baseStats, bst, ivs, maxIvCount,
        ivVerdict: traits.isDualEasterEgg ? '双耀 5V 极品' : maxIvCount ? maxIvCount + 'V' : '普通',
        nature, finalStats,
        moves: ['星纹跃击', '暮光脉冲', '微尘环流', '镜芒守势'].map((name, index) => ({
            name, type: traits.primaryType, typeName: traits.primaryType,
            category: index === 3 ? '变化' : '特殊', power: index === 3 ? null : 60 + index * 10
        })),
        defense: { quadWeak: [], weak: [], resist: [], quadResist: [], immune: [] }
    });
}

// 选择槽位的随机数可脚本化；筛选仍通过同一个 rng 抽取真实 uint32 候选。
function harness(seed, selectionRolls, candidateSeeds) {
    const source = createRng(seed);
    const calls = [];
    const generated = [];
    let rollIndex = 0;
    let candidateIndex = 0;
    const rng = {
        nextUint32() {
            if (candidateSeeds) {
                assert.ok(candidateIndex < candidateSeeds.length, '候选种子脚本耗尽');
                return candidateSeeds[candidateIndex++];
            }
            return source.nextUint32();
        },
        nextFloat() {
            if (selectionRolls) {
                assert.ok(rollIndex < selectionRolls.length, '槽位随机数脚本耗尽');
                return selectionRolls[rollIndex++];
            }
            return source.nextFloat();
        }
    };
    const Generator = {
        peekSeedTraits,
        findSeedMatching(predicate, options = {}) {
            const { rng: candidateRng = rng, excludeSeeds = new Set(), maxAttempts = 100000 } = options;
            const excluded = new Set(excludeSeeds);
            for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
                const candidate = candidateRng.nextUint32();
                if (!excludeSeeds.has(candidate) && predicate(peekSeedTraits(candidate))) {
                    calls.push({ seed: candidate, excluded, excludeSeeds, rng: candidateRng });
                    return candidate;
                }
            }
            throw new Error('找不到满足约束的种子');
        },
        generateFromSeed(cardSeed) {
            const card = makeCard(cardSeed);
            generated.push(card);
            return card;
        }
    };
    return { Generator, rng, calls, generated };
}

function slotRolls(packId, overrides = {}, godRoll = 0.5) {
    const meta = Packs.PACK_TYPES[packId];
    const rolls = [];
    if (packId === 'slim' || meta.cardCount === 25) rolls.push(godRoll);
    for (let index = 0; index < meta.cardCount; index += 1) {
        rolls.push(overrides[index] === undefined ? 0 : overrides[index]);
        if (meta.category === 'theme' || packId === 'special_alt' || packId === 'special_shiny') rolls.push(0.5);
    }
    return rolls;
}

function tuple(card) {
    return [RARITIES.indexOf(card.rarity), Number(card.isDualEasterEgg), Number(card.isShiny), Number(card.isAltColor), card.bst];
}

function assertPack(result, fixture) {
    assert.equal(result.cards.length, Packs.PACK_TYPES[result.packId].cardCount);
    assert.equal(new Set(result.cards.map(card => card.seed)).size, result.cards.length);
    assert.deepEqual(new Set(result.cards), new Set(fixture.generated));
    for (const card of result.cards) {
        assert.deepEqual(card, makeCard(decodeId(card.id)));
        assert.deepEqual(fixture.Generator.peekSeedTraits(card.seed), Object.fromEntries(
            Object.keys(peekSeedTraits(card.seed)).map(key => [key, card[key]])
        ));
    }
    for (let index = 1; index < result.cards.length; index += 1) {
        const previous = tuple(result.cards[index - 1]);
        const current = tuple(result.cards[index]);
        const firstDifference = previous.findIndex((value, position) => value !== current[position]);
        assert.ok(firstDifference === -1 || previous[firstDifference] < current[firstDifference], '揭卡顺序必须递增');
    }
    assert.equal(result.highestRarity, result.cards[result.cards.length - 1].rarity);
    assert.equal(result.hasAltColor, result.cards.some(card => card.isAltColor));
    assert.equal(result.hasShiny, result.cards.some(card => card.isShiny));
    assert.equal(result.hasDualEgg, result.cards.some(card => card.isDualEasterEgg));
    fixture.calls.forEach((call, index) => {
        assert.equal(call.excluded.size, index);
        assert.equal(call.rng, fixture.rng);
        assert.equal(call.excludeSeeds, fixture.calls[0].excludeSeeds);
        assert.ok(!call.excluded.has(call.seed));
    });
}

function assertSlotDistribution(packId, slotIndex, expected, pity = EMPTY_PITY, godRoll = 0.5) {
    const counts = Object.fromEntries(RARITIES.map(rarity => [rarity, 0]));
    for (let index = 0; index < 100; index += 1) {
        const fixture = harness(1000 + index, slotRolls(packId, { [slotIndex]: (index + 0.5) / 100 }, godRoll));
        Packs.openPack(packId, pity, fixture);
        counts[fixture.generated[slotIndex].rarity] += 1;
    }
    assert.deepEqual(counts, { C: 0, U: 0, R: 0, RR: 0, SR: 0, UR: 0, ...expected });
}

function emptyStats() {
    return {
        totalCards: 0, totalPacks: 0, packsByType: {},
        rarityCounts: { C: 0, U: 0, R: 0, RR: 0, SR: 0, UR: 0 },
        altColorCount: 0, shinyCount: 0, dualEasterEggCount: 0, godPackCount: 0,
        discoveredTypes: [], bestBstCard: null, bestStatCard: null
    };
}

test('12 种卡包与 15 项成就元数据完整，奖励有效且文案合规', () => {
    assert.deepEqual(Packs.PACK_ORDER, ['slim', 'fat', 'theme_flame', 'theme_ocean', 'theme_forest',
        'theme_mystic', 'theme_iron', 'special_holo', 'special_alt', 'special_shiny', 'special_fullart', 'legend_gold_fat']);
    const officialPackNames = { slim: '标准补充包', fat: '豪华补充包', legend_gold_fat: '传说金耀豪华包' };
    const slangPackNames = new RegExp(String.fromCharCode(0x7626, 0x5305) + '|' + String.fromCharCode(0x80a5, 0x5305));
    for (const [id, meta] of Object.entries(Packs.PACK_TYPES)) {
        assert.equal(meta.id, id);
        if (officialPackNames[id]) assert.equal(meta.name, officialPackNames[id]);
        assert.doesNotMatch(JSON.stringify(meta), slangPackNames, id);
        for (const field of ['name', 'shortName', 'subtitle', 'accentColor', 'secondaryColor', 'badgeText', 'emblem', 'description']) {
            assert.ok(typeof meta[field] === 'string' && meta[field].length > 0);
        }
        assert.match(meta.accentColor, /^#[0-9a-f]{6}$/i);
        assert.match(meta.secondaryColor, /^#[0-9a-f]{6}$/i);
        assert.ok(['slim', 'fat', 'theme', 'special'].includes(meta.category));
        assert.equal(meta.cardCount, ['fat', 'legend_gold_fat'].includes(id) ? 25 : 5);
    }
    assert.equal(Packs.ACHIEVEMENTS.length, 15);
    assert.equal(new Set(Packs.ACHIEVEMENTS.map(item => item.id)).size, 15);
    for (const item of Packs.ACHIEVEMENTS) {
        assert.ok(Packs.PACK_TYPES[item.rewardPackId]);
        assert.ok(Number.isInteger(item.rewardCount) && item.rewardCount > 0);
        assert.ok(item.title && item.description);
        assert.equal(typeof item.isMet, 'function');
        assert.equal(typeof item.getProgress, 'function');
    }
    assert.deepEqual(new Set(Packs.ACHIEVEMENTS.map(item => item.rewardPackId)), new Set(Packs.PACK_ORDER));
    assert.doesNotMatch(JSON.stringify([Packs.PACK_TYPES, Packs.ACHIEVEMENTS]), /\u5b9d\u53ef\u68a6|L[vV]\.|\u7b49\u7ea7|\d+\s*\u7ea7/);
});

test('经典浏览器脚本与 CommonJS 导出同一契约，支持全局与注入依赖', () => {
    const source = fs.readFileSync(path.join(__dirname, '../js/packs.js'), 'utf8');
    const fixture = harness(124, slotRolls('slim'));
    const sentinel = {};
    const context = { PixelPoke: { sentinel, Generator: fixture.Generator, PRNG: { randomSeed: () => 124, createRng: () => fixture.rng } } };
    vm.runInNewContext(source, context);
    assert.equal(context.PixelPoke.sentinel, sentinel);
    assert.equal(context.PixelPoke.Packs.openPack('slim', EMPTY_PITY).cards.length, 5);
    const commonJs = { module: { exports: {} } };
    vm.runInNewContext(source, commonJs);
    assert.equal(commonJs.module.exports, commonJs.PixelPoke.Packs);
    assert.equal(globalThis.PixelPoke.Packs, Packs);
    const injected = harness(125, slotRolls('slim'));
    assert.equal(Packs.openPack('slim', EMPTY_PITY, {
        Generator: injected.Generator, PRNG: { randomSeed: () => 125, createRng: () => injected.rng }
    }).cards.length, 5);
});

test('标准补充包 5 张真实种子唯一，全部普通槽位配率精确', () => {
    const fixture = harness(42);
    assertPack(Packs.openPack('slim', EMPTY_PITY, fixture), fixture);
    for (const index of [0, 1, 2]) assertSlotDistribution('slim', index, { C: 82, U: 18 });
    assertSlotDistribution('slim', 3, { U: 65, R: 22, RR: 8, SR: 4, UR: 1 });
    assertSlotDistribution('slim', 4, { U: 38, R: 36, RR: 15, SR: 8, UR: 3 });
});

test('标准补充包第 5 包小保底、第 15 包大保底，命中任意槽位正确重置', () => {
    let pity = EMPTY_PITY;
    for (let index = 1; index <= 15; index += 1) {
        const fixture = harness(index, slotRolls('slim'));
        const before = { ...pity };
        const result = Packs.openPack('slim', pity, fixture);
        assert.deepEqual(pity, before);
        assert.equal(result.pityTriggered, index === 15 ? 'hard_sr' : index % 5 === 0 ? 'soft_rr' : 'none');
        assert.equal(result.nextPity.sinceRR, index % 5);
        assert.equal(result.nextPity.sinceSR, index === 15 ? 0 : index);
        pity = result.nextPity;
    }
    const naturalHit = harness(21, slotRolls('slim', { 3: 0.999 }));
    assert.deepEqual(Packs.openPack('slim', { sinceRR: 4, sinceSR: 8 }, naturalHit).nextPity, EMPTY_PITY);
    assertSlotDistribution('slim', 4, { RR: 76, SR: 18, UR: 6 }, { sinceRR: 4, sinceSR: 4 });
    assertSlotDistribution('slim', 4, { SR: 78, UR: 22 }, { sinceRR: 4, sinceSR: 14 });
});

test('标准补充包神包边界 0.5%，全员 RR+ 且必有彩蛋，同时兑现大保底', () => {
    for (const [roll, expected] of [[0, true], [0.004999, true], [0.005, false]]) {
        const fixture = harness(115, slotRolls('slim', {}, roll));
        const result = Packs.openPack('slim', EMPTY_PITY, fixture);
        assert.equal(result.isGodPack, expected);
        assertPack(result, fixture);
        if (!expected) continue;
        assert.ok(result.cards.every(card => RARITIES.indexOf(card.rarity) >= 3));
        assert.ok(result.hasAltColor || result.hasShiny);
    }
    assertSlotDistribution('slim', 0, { RR: 50, SR: 35, UR: 15 }, EMPTY_PITY, 0);
    const fixture = harness(117, slotRolls('slim', {}, 0));
    const result = Packs.openPack('slim', { sinceRR: 4, sinceSR: 14 }, fixture);
    assert.equal(result.pityTriggered, 'hard_sr');
    assert.ok(['SR', 'UR'].includes(fixture.generated[4].rarity));
    assert.deepEqual(result.nextPity, EMPTY_PITY);
});

test('豪华补充包 25 张及 6 组槽位配率精确，保持标准包保底状态', () => {
    const fixture = harness(52, slotRolls('fat'));
    const pity = Object.freeze({ sinceRR: 4, sinceSR: 14 });
    const result = Packs.openPack('fat', pity, fixture);
    assertPack(result, fixture);
    assert.equal(result.pityTriggered, 'none');
    assert.deepEqual(result.nextPity, pity);
    assert.notEqual(result.nextPity, pity);
    assert.ok(fixture.generated.slice(15, 20).filter(card => RARITIES.indexOf(card.rarity) >= 2).length >= 3);
    assert.ok(RARITIES.indexOf(fixture.generated[23].rarity) >= 3);
    assert.ok(RARITIES.indexOf(fixture.generated[24].rarity) >= 3);
    assertSlotDistribution('fat', 0, { C: 68, U: 26, R: 6 });
    assertSlotDistribution('fat', 15, { R: 70, RR: 20, SR: 8, UR: 2 });
    assertSlotDistribution('fat', 18, { U: 55, R: 45 });
    assertSlotDistribution('fat', 20, { R: 55, RR: 30, SR: 11, UR: 4 });
    assertSlotDistribution('fat', 23, { RR: 72, SR: 22, UR: 6 });
    assertSlotDistribution('fat', 24, { RR: 45, SR: 40, UR: 15 });
});

test('豪华补充包神包边界 0.8%，至少 12 张 RR+、4 张 SR+、2 张彩蛋', () => {
    for (const packId of ['fat', 'legend_gold_fat']) {
        for (const [roll, expected] of [[0, true], [0.007999, true], [0.008, false]]) {
            const fixture = harness(212, slotRolls(packId, {}, roll));
            const result = Packs.openPack(packId, { sinceRR: 3, sinceSR: 12 }, fixture);
            assert.equal(result.isGodPack, expected);
            assertPack(result, fixture);
            assert.deepEqual(result.nextPity, { sinceRR: 3, sinceSR: 12 });
            if (!expected) continue;
            assert.ok(result.cards.filter(card => RARITIES.indexOf(card.rarity) >= 3).length >= 12);
            assert.ok(result.cards.filter(card => RARITIES.indexOf(card.rarity) >= 4).length >= 4);
            assert.ok(result.cards.filter(card => card.isAltColor || card.isShiny).length >= 2);
        }
    }
});

test('5 种主题包最终命中率约 65%，主副属性均参与筛选，末槽 R+', () => {
    for (const packId of Packs.PACK_ORDER.filter(id => id.startsWith('theme_'))) {
        const fixture = harness(300);
        const theme = Packs.PACK_TYPES[packId].themeTypes;
        let hits = 0;
        let secondaryOnly = 0;
        for (let index = 0; index < 400; index += 1) {
            const start = fixture.generated.length;
            const result = Packs.openPack(packId, EMPTY_PITY, fixture);
            for (const card of result.cards) {
                if (theme.includes(card.primaryType) || theme.includes(card.secondaryType)) hits += 1;
                if (!theme.includes(card.primaryType) && theme.includes(card.secondaryType)) secondaryOnly += 1;
                assert.deepEqual(card, makeCard(card.seed));
            }
            assert.ok(RARITIES.indexOf(fixture.generated[start + 4].rarity) >= 2);
        }
        assert.ok(Math.abs(hits / 2000 - 0.65) < 0.035, packId + ' 命中率 ' + hits / 2000);
        assert.ok(secondaryOnly > 100);
        assertSlotDistribution(packId, 4, { R: 58, RR: 26, SR: 12, UR: 4 });
    }
});

test('4 种特选包兑现稀有槽位，异色与闪光最终命中率为 18% 与 12%', () => {
    assertSlotDistribution('special_holo', 3, { R: 58, RR: 26, SR: 12, UR: 4 });
    assertSlotDistribution('special_holo', 4, { RR: 64, SR: 26, UR: 10 });
    assertSlotDistribution('special_fullart', 3, { RR: 64, SR: 26, UR: 10 });
    assertSlotDistribution('special_fullart', 4, { SR: 75, UR: 25 });
    for (const [packId, field, expected, otherField, otherRate] of [
        ['special_alt', 'isAltColor', 0.18, 'isShiny', 0.04],
        ['special_shiny', 'isShiny', 0.12, 'isAltColor', 0.06]
    ]) {
        const fixture = harness(400);
        let hits = 0;
        let otherHits = 0;
        for (let index = 0; index < 1000; index += 1) {
            const result = Packs.openPack(packId, EMPTY_PITY, fixture);
            hits += result.cards.filter(card => card[field]).length;
            otherHits += result.cards.filter(card => card[otherField]).length;
        }
        assert.ok(Math.abs(hits / 5000 - expected) < 0.025, packId + ' 命中率 ' + hits / 5000);
        assert.ok(Math.abs(otherHits / 5000 - otherRate) < 0.015);
        assertSlotDistribution(packId, 4, { R: 58, RR: 26, SR: 12, UR: 4 });
    }
    const fixture = harness(402, slotRolls('special_fullart'));
    const result = Packs.openPack('special_fullart', { sinceRR: 4, sinceSR: 14 }, fixture);
    assertPack(result, fixture);
    assert.ok(['SR', 'UR'].includes(fixture.generated[4].rarity));
    assert.deepEqual(result.nextPity, { sinceRR: 4, sinceSR: 14 });
});

test('传说金耀豪华包正常与神包均为 25 张，第 25 槽必出 UR', () => {
    for (const godRoll of [0, 0.5]) {
        const fixture = harness(500, slotRolls('legend_gold_fat', { 24: 0.999 }, godRoll));
        const result = Packs.openPack('legend_gold_fat', EMPTY_PITY, fixture);
        assertPack(result, fixture);
        assert.equal(fixture.generated[24].rarity, 'UR');
        assert.equal(result.highestRarity, 'UR');
        assert.ok(fixture.generated.slice(15, 20).filter(card => RARITIES.indexOf(card.rarity) >= 2).length >= 3);
    }
});

test('所有包种子可复现且不修改生成卡，排除重复候选并完整执行揭卡排序', () => {
    for (const packId of Packs.PACK_ORDER) {
        const fixture = harness(600);
        const result = Packs.openPack(packId, Object.freeze({ sinceRR: 3, sinceSR: 7 }), fixture);
        assertPack(result, fixture);
    }
    const candidates = [];
    for (const rarity of ['C', 'C', 'C', 'U', 'U']) {
        let seed = candidates.length ? candidates[candidates.length - 1] + 1 : 0;
        while (peekSeedTraits(seed).rarity !== rarity) seed += 1;
        candidates.push(seed);
    }
    const fixture = harness(601, slotRolls('slim'), [candidates[0], candidates[0], ...candidates.slice(1)]);
    assertPack(Packs.openPack('slim', EMPTY_PITY, fixture), fixture);
    const desired = [
        card => card.isDualEasterEgg,
        card => !card.isAltColor && !card.isShiny && card.bst >= 550,
        card => card.isAltColor && !card.isShiny,
        card => !card.isAltColor && !card.isShiny && card.bst < 500,
        card => card.isShiny && !card.isAltColor
    ];
    const sortingSeeds = desired.map(predicate => {
        let seed = 0;
        while (peekSeedTraits(seed).rarity !== 'RR' || !predicate(makeCard(seed))) seed += 1;
        return seed;
    });
    const sorting = harness(602, slotRolls('slim', {}, 0), sortingSeeds);
    const sorted = Packs.openPack('slim', EMPTY_PITY, sorting);
    assertPack(sorted, sorting);
    assert.equal(sorted.cards[4].isDualEasterEgg, true);
    assert.equal(sorted.cards[2].isAltColor, true);
    assert.equal(sorted.cards[3].isShiny, true);
    assert.ok(sorted.cards[0].bst < sorted.cards[1].bst);
});

test('真实生成器开完 12 种包，位阶与可选隐藏特性完整保留且编号重现一致', () => {
    const Generator = require('../js/generator.js');
    const PRNG = require('../js/prng.js');
    const tiers = new Set();
    const hiddenStates = new Set();
    for (const packId of Packs.PACK_ORDER) {
        const options = () => ({ rng: PRNG.createRng(0x23127), Generator });
        const result = Packs.openPack(packId, EMPTY_PITY, options());
        assert.deepEqual(Packs.openPack(packId, EMPTY_PITY, options()), result);
        for (const card of result.cards) {
            const traits = Generator.peekSeedTraits(card.seed);
            assert.equal(card.speciesTier, traits.speciesTier);
            assert.equal(card.speciesTierLabel, traits.speciesTierLabel);
            assert.deepEqual(Generator.generateFromId(card.id), { ok: true, card });
            tiers.add(card.speciesTier);
            hiddenStates.add(card.abilities.hidden !== null);
            if (card.abilities.hidden === null) assert.equal(card.abilities.descriptions.hidden, null);
        }
    }
    assert.deepEqual([...tiers].sort(), ['legendary', 'mythical', 'normal', 'pseudo']);
    assert.deepEqual([...hiddenStates].sort(), [false, true]);
});

test('时间充能涵盖 0 秒、29 秒、30 秒、离线追赶、满仓与回拨，输入不变', () => {
    assert.deepEqual(Packs.CHARGE_CONFIG, { INITIAL_SLIM: 10, MAX_SLIM: 20, INTERVAL_MS: 30000, FAT_MILESTONE_CARDS: 50 });
    const state = Object.freeze({ slimCount: 10, lastChargeAt: 1000000 });
    for (const [elapsed, count, chargedAt, next] of [
        [0, 10, 0, 30000], [29000, 10, 0, 1000], [30000, 11, 30000, 30000],
        [65000, 12, 60000, 25000], [300000, 20, 300000, 0], [3600000, 20, 3600000, 0]
    ]) {
        assert.deepEqual(Packs.computeChargedSlim(state, state.lastChargeAt + elapsed), {
            slimCount: count, lastChargeAt: state.lastChargeAt + chargedAt, nextChargeInMs: next
        });
    }
    assert.deepEqual(Packs.computeChargedSlim({ slimCount: 0, lastChargeAt: 0 }, 300000), {
        slimCount: 10, lastChargeAt: 300000, nextChargeInMs: 30000
    });
    assert.deepEqual(Packs.computeChargedSlim({ slimCount: 21, lastChargeAt: 0 }, 1000), {
        slimCount: 20, lastChargeAt: 1000, nextChargeInMs: 0
    });
    const full = Packs.computeChargedSlim({ slimCount: 20, lastChargeAt: 0 }, 29000);
    assert.deepEqual(full, { slimCount: 20, lastChargeAt: 29000, nextChargeInMs: 0 });
    assert.deepEqual(Packs.computeChargedSlim({ ...full, slimCount: 19 }, 30000), {
        slimCount: 19, lastChargeAt: 29000, nextChargeInMs: 29000
    });
    const skewed = Packs.computeChargedSlim(state, 900000);
    assert.deepEqual(skewed, { slimCount: 10, lastChargeAt: 900000, nextChargeInMs: 30000 });
    assert.equal(Packs.computeChargedSlim(skewed, 930000).slimCount, 11);
});

test('15 项成就阈值前后正确，只返回未解锁奖励，纯计算不修改统计', () => {
    const scenarios = {
        first_pack: (stats, value) => { stats.totalPacks = value; },
        packs_5: (stats, value) => { stats.totalPacks = value; },
        packs_50: (stats, value) => { stats.totalPacks = value; },
        collect_5: (stats, value) => { stats.totalCards = value; },
        collect_30: (stats, value) => { stats.totalCards = value; },
        types_6: (stats, value) => { stats.discoveredTypes = TYPES.slice(0, value); },
        types_12: (stats, value) => { stats.discoveredTypes = TYPES.slice(0, value); },
        types_18: (stats, value) => { stats.discoveredTypes = TYPES.slice(0, value); },
        first_rr: (stats, value) => { stats.rarityCounts.RR = value; },
        first_sr: (stats, value) => { stats.rarityCounts.SR = value; },
        first_ur: (stats, value) => { stats.rarityCounts.UR = value; },
        first_alt: (stats, value) => { stats.altColorCount = value; },
        first_shiny: (stats, value) => { stats.shinyCount = value; },
        dual_or_god: (stats, value) => { stats.dualEasterEggCount = value; },
        bst_600: (stats, value) => { stats.bestBstCard = { id: 'record', name: '星团', bst: value, rarity: 'UR' }; }
    };
    assert.deepEqual(Packs.evaluateAchievements(emptyStats(), []), []);
    for (const item of Packs.ACHIEVEMENTS) {
        const stats = emptyStats();
        const target = item.getProgress(stats).target;
        scenarios[item.id](stats, target - 1);
        assert.equal(item.isMet(stats), false, item.id);
        scenarios[item.id](stats, target);
        assert.deepEqual(item.getProgress(stats), { current: target, target });
        assert.equal(item.isMet(stats), true);
        const snapshot = structuredClone(stats);
        const unlocked = Object.freeze(Packs.ACHIEVEMENTS.filter(other => other.id !== item.id).map(other => other.id));
        assert.deepEqual(Packs.evaluateAchievements(stats, unlocked), [item]);
        assert.deepEqual(Packs.evaluateAchievements(stats, [...unlocked, item.id]), []);
        assert.deepEqual(stats, snapshot);
    }
    const godStats = { ...emptyStats(), godPackCount: 1 };
    assert.ok(Packs.evaluateAchievements(godStats, []).some(item => item.id === 'dual_or_god'));
    const complete = {
        ...emptyStats(), totalCards: 1000, totalPacks: 100, discoveredTypes: TYPES.slice(),
        rarityCounts: { C: 100, U: 100, R: 100, RR: 100, SR: 100, UR: 100 },
        altColorCount: 1, shinyCount: 1, dualEasterEggCount: 1, godPackCount: 1,
        bestBstCard: { id: 'record', name: '星团', bst: 680, rarity: 'UR' }
    };
    assert.equal(Packs.evaluateAchievements(complete, []).length, 15);
});

test('非法包、计数、时间与随机数显式报错，生成器异常原样传播', () => {
    for (const packId of ['missing', '__proto__', 'toString']) {
        assert.throws(() => Packs.openPack(packId, EMPTY_PITY), RangeError);
    }
    for (const value of [-1, 0.5, NaN, Infinity]) {
        assert.throws(() => Packs.openPack('slim', { sinceRR: value, sinceSR: 0 }), RangeError);
        assert.throws(() => Packs.computeChargedSlim({ slimCount: value, lastChargeAt: 0 }, 0), RangeError);
        assert.throws(() => Packs.computeChargedSlim({ slimCount: 0, lastChargeAt: 0 }, value < 0 || !Number.isFinite(value) ? value : -1), RangeError);
    }
    for (const lastChargeAt of [-1, NaN, Infinity]) {
        assert.throws(() => Packs.computeChargedSlim({ slimCount: 0, lastChargeAt }, 0), RangeError);
    }
    const isolated = vm.createContext({});
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/packs.js'), 'utf8'), isolated);
    assert.throws(() => isolated.PixelPoke.Packs.openPack('slim', EMPTY_PITY, {}), /Generator/);
    assert.throws(() => isolated.PixelPoke.Packs.openPack('slim', EMPTY_PITY, { Generator: harness(700).Generator }), /PRNG/);
    const fixture = harness(701);
    for (const value of [-0.1, 1, NaN, Infinity]) {
        assert.throws(() => Packs.openPack('slim', EMPTY_PITY, { Generator: fixture.Generator, rng: { nextFloat: () => value } }), RangeError);
    }
    const failure = new Error('筛选预算耗尽');
    assert.throws(() => Packs.openPack('slim', EMPTY_PITY, {
        rng: { nextFloat: () => 0.5 }, Generator: { findSeedMatching() { throw failure; }, generateFromSeed: makeCard }
    }), error => error === failure);
});
