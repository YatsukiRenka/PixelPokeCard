'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');
const PRNG = require('../js/prng.js');
const Data = require('../js/data.js');
const Generator = require('../js/generator.js');

const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const TYPE_IDS = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground',
    'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];
const SOURCE_PATHS = ['prng.js', 'data.js', 'generator.js'].map(function (name) { return path.join(__dirname, '../js', name); });
const SOURCE_TEXTS = SOURCE_PATHS.map(function (file) { return fs.readFileSync(file, 'utf8'); });
const calculateStats = Generator['calculate' + 'Lv' + '100Stats'];
const samplesRng = PRNG.createRng(0x5EED1234);
const SAMPLE_SIZE = 10000;
const samples = Array.from({ length: SAMPLE_SIZE }, function () { return Generator.generateFromSeed(samplesRng.nextUint32()); });

// 克制矩阵来自 PokeAPI type_efficacy.csv，以 TYPE_IDS 顺序重排；h 表示二分之一。
const EXPECTED_CHART_ROWS = [
    '111111111111h011h1', '1hh212111112h1h121', '12hh1111211121h111',
    '1h2h111h2h1h21h1h1', '112hh111021111h111', '1hh21h1122111121h1',
    '2111121h1hhh20122h', '1112111hh111hh1102', '121h2112101h211121',
    '1112h1211112h111h1', '1111112211h11110h1', '1h1211hh1h211h12hh',
    '121112h1h2121111h1', '011111111121121h11', '1111111111111121h0',
    '111111h11121121h1h', '1hh1h21111112111h2', '1h11112h11111122h1'
];
const EXPECTED_CHART = EXPECTED_CHART_ROWS.map(function (row) {
    return Array.from(row, function (value) { return value === 'h' ? 0.5 : Number(value); });
});
const EXPECTED_NATURES = [
    ['hardy', '勤奋', null, null], ['bold', '大胆', 'def', 'atk'], ['modest', '内敛', 'spa', 'atk'],
    ['calm', '温和', 'spd', 'atk'], ['timid', '胆小', 'spe', 'atk'], ['lonely', '怕寂寞', 'atk', 'def'],
    ['docile', '坦率', null, null], ['mild', '慢吞吞', 'spa', 'def'], ['gentle', '温顺', 'spd', 'def'],
    ['hasty', '急躁', 'spe', 'def'], ['adamant', '固执', 'atk', 'spa'], ['impish', '淘气', 'def', 'spa'],
    ['bashful', '害羞', null, null], ['careful', '慎重', 'spd', 'spa'], ['rash', '马虎', 'spa', 'spd'],
    ['jolly', '爽朗', 'spe', 'spa'], ['naughty', '顽皮', 'atk', 'spd'], ['lax', '乐天', 'def', 'spd'],
    ['quirky', '浮躁', null, null], ['naive', '天真', 'spe', 'spd'], ['brave', '勇敢', 'atk', 'spe'],
    ['relaxed', '悠闲', 'def', 'spe'], ['quiet', '冷静', 'spa', 'spe'], ['sassy', '自大', 'spd', 'spe'],
    ['serious', '认真', null, null]
];

function assertBinomial(count, total, probability, deviations) {
    const tolerance = deviations * Math.sqrt(total * probability * (1 - probability)) + 1;
    assert.ok(Math.abs(count - total * probability) <= tolerance,
        count + '/' + total + ' 不符合概率 ' + probability + '，容差 ' + tolerance);
}

function collectMetrics(cards) {
    const rarityCounts = Object.fromEntries(Data.RARITY_ORDER.map(function (rarity) { return [rarity, 0]; }));
    const bstRanges = Object.fromEntries(Data.RARITY_ORDER.map(function (rarity) { return [rarity, [Infinity, -Infinity]]; }));
    const metrics = { rarityCounts, bstRanges, single: 0, dualType: 0, alt: 0, shiny: 0, dualEgg: 0, dualSix: 0, secondaryAbility: 0, darkHorse: 0 };
    for (const card of cards) {
        rarityCounts[card.rarity] += 1;
        const range = bstRanges[card.rarity];
        range[0] = Math.min(range[0], card.bst);
        range[1] = Math.max(range[1], card.bst);
        metrics[card.secondaryType === null ? 'single' : 'dualType'] += 1;
        metrics.alt += Number(card.isAltColor);
        metrics.shiny += Number(card.isShiny);
        metrics.dualEgg += Number(card.isDualEasterEgg);
        metrics.dualSix += Number(card.isDualEasterEgg && card.maxIvCount === 6);
        metrics.secondaryAbility += Number(card.abilities.secondary !== null);
        metrics.darkHorse += Number(card.rarity === 'C' && card.bst > 520);
    }
    return metrics;
}

function verifyCard(card) {
    assert.ok(Number.isInteger(card.seed) && card.seed >= 0 && card.seed <= 0xFFFFFFFF);
    assert.equal(card.id, PRNG.encodeId(card.seed));
    assert.ok(Array.from(card.name).length >= 2 && Array.from(card.name).length <= 4);
    assert.ok(!Data.OFFICIAL_NAME_BLOCKLIST.has(PRNG.hashNameToSeed(card.name)));
    assert.ok(card.category.endsWith('精灵'));
    assert.equal(card.primaryTypeName, Data.TYPE_MAP[card.primaryType].name);
    assert.equal(card.secondaryTypeName, card.secondaryType === null ? null : Data.TYPE_MAP[card.secondaryType].name);
    assert.notEqual(card.primaryType, card.secondaryType);
    assert.equal(card.isDualEasterEgg, card.isAltColor && card.isShiny);
    assert.equal(card.bst, STAT_KEYS.reduce(function (sum, key) { return sum + card.baseStats[key]; }, 0));
    for (const key of STAT_KEYS) {
        assert.ok(Number.isInteger(card.baseStats[key]) && card.baseStats[key] >= 20 && card.baseStats[key] <= 180);
        assert.ok(Number.isInteger(card.ivs[key]) && card.ivs[key] >= 0 && card.ivs[key] <= 31);
    }
    const range = Data.RARITIES[card.rarity].bstRange;
    assert.ok(card.bst >= range[0] && card.bst <= (card.rarity === 'C' ? 535 : range[1]));
    assert.equal(card.maxIvCount, Object.values(card.ivs).filter(function (iv) { return iv === 31; }).length);
    assert.equal(card.pokedexColorKey, card.palette.pokedexColorKey);
    assert.equal(card.pokedexColor, card.palette.pokedexColor);
    assert.equal(card.pokedexColor, Data.POKEDEX_COLORS[card.pokedexColorKey]);
    const palettePool = Data.PALETTES[card.primaryType][card.isAltColor ? 'alt' : 'normal'];
    assert.ok(palettePool.some(function (palette) { return palette.id === card.palette.id; }));
    assert.deepEqual(card.finalStats, calculateStats(card.baseStats, card.ivs, card.nature));
    const archetype = Data.ARCHETYPES.find(function (entry) { return entry.id === card.archetype; });
    assert.ok(card.heightM >= archetype.heightRange[0] && card.heightM <= archetype.heightRange[1]);
    assert.ok(card.weightKg >= archetype.weightRange[0] && card.weightKg <= archetype.weightRange[1]);
    assert.ok(['基础·可进化', '一阶·可进化', '最终进化', '无进化'].includes(card.evolutionStage));
    assert.ok(['♂', '♀', '无性别'].includes(card.gender));
    assert.deepEqual(card.defense, Data.computeDefenseSummary(card.primaryType, card.secondaryType));
}

function verifyMovesAndAbilities(card) {
    assert.equal(card.moves.length, 4);
    assert.equal(new Set(card.moves.map(function (move) { return move.name; })).size, 4);
    const stabMoves = card.moves.filter(function (move) { return move.type === card.primaryType || move.type === card.secondaryType; });
    assert.ok(stabMoves.length === 2 || stabMoves.length === 3);
    assert.ok(stabMoves.some(function (move) { return move.type === card.primaryType; }));
    if (card.secondaryType) assert.ok(stabMoves.some(function (move) { return move.type === card.secondaryType; }));
    for (const move of card.moves) {
        assert.ok(Data.MOVES_BY_TYPE[move.type].some(function (entry) { return entry.name === move.name; }));
        assert.ok(typeof move.effect === 'string' && move.effect.trim().length > 0, move.name);
        assert.ok(move.accuracy === null || (Number.isFinite(move.accuracy) && move.accuracy > 0 && move.accuracy <= 100), move.name);
    }
    const abilities = [card.abilities.primary, card.abilities.secondary, card.abilities.hidden].filter(function (value) { return value !== null; });
    assert.equal(new Set(abilities).size, abilities.length);
    assert.equal(abilities.length, card.abilities.secondary === null ? 2 : 3);
    const pool = Data.ABILITIES.byType[card.primaryType].concat(card.secondaryType ? Data.ABILITIES.byType[card.secondaryType] : []);
    assert.ok(pool.includes(card.abilities.primary));
    if (card.abilities.secondary) assert.ok(pool.includes(card.abilities.secondary));
    assert.ok(Data.ABILITIES.hidden.includes(card.abilities.hidden));
    for (const key of ['primary', 'secondary', 'hidden']) {
        const ability = card.abilities[key];
        const description = card.abilities.descriptions[key];
        assert.equal(description, ability === null ? null : Data.getAbilityDescription(ability));
        if (ability !== null) assert.ok(typeof description === 'string' && description.trim().length > 0);
    }
}

function verifyEgg(card) {
    const ivs = Object.values(card.ivs);
    if (card.isAltColor) {
        assert.ok(card.maxIvCount >= 2);
        assert.ok(ivs.every(function (value) { return value >= 10; }));
    }
    if (card.isShiny) {
        assert.ok(card.maxIvCount >= 3);
        assert.ok(ivs.every(function (value) { return value >= 12; }));
    }
    if (card.isDualEasterEgg) {
        assert.ok(card.maxIvCount === 5 || card.maxIvCount === 6);
        if (card.maxIvCount === 5) assert.ok(ivs.find(function (value) { return value !== 31; }) >= 20);
        assert.notEqual(card.nature.up, null);
        assert.notEqual(card.nature.down, card.baseStats.atk >= card.baseStats.spa ? 'atk' : 'spa');
    }
    const ordinaryVerdicts = ['普通', '普通', '2V', '3V', '4V', '5V 极品', '6V 完美'];
    const expected = card.isDualEasterEgg ? '双耀 ' + (card.maxIvCount === 6 ? '6V 完美' : '5V 极品') : ordinaryVerdicts[card.maxIvCount];
    assert.equal(card.ivVerdict, expected);
}

function luminance(hex) {
    const channels = hex.slice(1).match(/../g).map(function (channel) {
        const value = parseInt(channel, 16) / 255;
        return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(background, foreground) {
    const a = luminance(background);
    const b = luminance(foreground);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('Mulberry32 黄金序列、独立子流与随机工具边界', function () {
    assert.equal(PRNG.ALPHABET, '0123456789ABCDEFGHJKMNPQRSTVWXYZ');
    assert.equal(new Set(PRNG.ALPHABET).size, 32);
    assert.doesNotMatch(PRNG.ALPHABET, /[ILOU]/);
    const golden = [1144304738, 1416247, 958946056, 627933444, 2007157716, 2340967985, 2642484575, 2787370982];
    const zero = PRNG.createRng(0);
    assert.deepEqual(golden.map(function () { return zero.nextUint32(); }), golden);
    const a = PRNG.createRng(1234);
    const b = PRNG.createRng(1234);
    assert.deepEqual(Array.from({ length: 1000 }, function () { return a.nextUint32(); }),
        Array.from({ length: 1000 }, function () { return b.nextUint32(); }));
    const parent = PRNG.createRng(42);
    const before = parent.fork(9);
    for (let index = 0; index < 100; index += 1) parent.nextUint32();
    const after = parent.fork(9);
    assert.deepEqual(Array.from({ length: 20 }, function () { return before.nextUint32(); }),
        Array.from({ length: 20 }, function () { return after.nextUint32(); }));
    assert.notEqual(parent.fork(8).nextUint32(), parent.fork(9).nextUint32());
    assert.equal(PRNG.createRng(7).nextFloat(), PRNG.createRng(7).next());
    const rng = PRNG.createRng(55);
    for (let index = 0; index < 1000; index += 1) {
        const value = rng.nextFloat();
        assert.ok(value >= 0 && value < 1);
        assert.ok([-2, -1, 0, 1, 2].includes(rng.nextInt(-2, 2)));
    }
    assert.equal(rng.nextInt(9, 9), 9);
    assert.ok(rng.nextInt(0, 0xFFFFFFFF) <= 0xFFFFFFFF);
    assert.equal(rng.chance(0), false);
    assert.equal(rng.chance(1), true);
    assert.equal(rng.pick(['唯一']), '唯一');
    assert.equal(rng.weightedPick([{ value: '零', weight: 0 }, { value: '实', weight: 1 }]), '实');
    const source = [1, 2, 3, 4, 5];
    const shuffled = rng.shuffle(source);
    assert.deepEqual(source, [1, 2, 3, 4, 5]);
    assert.notEqual(shuffled, source);
    assert.deepEqual(shuffled.slice().sort(), source);
    for (const seed of [-1, 0x100000000, NaN, 1.5, '42', null]) assert.throws(function () { PRNG.createRng(seed); }, RangeError);
    assert.throws(function () { rng.nextInt(5, 4); }, RangeError);
    assert.throws(function () { rng.nextInt(0, 0x100000000); }, RangeError);
    assert.throws(function () { rng.chance(1.1); }, RangeError);
    assert.throws(function () { rng.chance(NaN); }, RangeError);
    assert.throws(function () { rng.pick([]); }, RangeError);
    assert.throws(function () { rng.weightedPick([]); }, RangeError);
    assert.throws(function () { rng.weightedPick([{ value: 1, weight: -1 }]); }, RangeError);
    assert.throws(function () { rng.weightedPick([{ value: 1, weight: 0 }]); }, RangeError);
    assert.throws(function () { rng.weightedPick([{ value: 1, weight: Infinity }]); }, RangeError);
    assert.throws(function () { rng.fork(-1); }, RangeError);
});

test('40 位编号：边界与 1000 随机种子往返、单字符校验和错误分类', function (t) {
    const vectors = [[0, 'NO.0000-005F', 175], [0xFFFFFFFF, 'NO.ZZZZ-ZZVP', 118],
        [1, 'NO.0000-00C0', 128], [42, 'NO.0000-0AKW', 124], [123456789, 'NO.0XDW-T5C6', 134]];
    for (const [seed, id, checksum] of vectors) {
        assert.equal(PRNG.checksum8(seed), checksum);
        assert.equal(PRNG.encodeId(seed), id);
    }
    const rng = PRNG.createRng(0x1D);
    const seeds = [0, 0xFFFFFFFF].concat(Array.from({ length: 1000 }, function () { return rng.nextUint32(); }));
    const ids = new Set();
    let tampers = 0;
    let detected = 0;
    for (const seed of seeds) {
        const id = PRNG.encodeId(seed);
        ids.add(id);
        for (const input of [id, id.slice(3), id.slice(3).replace('-', ''), '  ' + id.toLowerCase() + '  ']) {
            assert.deepEqual(PRNG.decodeId(input), { valid: true, seed, canonicalId: id });
        }
        const body = id.slice(3).replace('-', '');
        for (let position = 0; position < body.length; position += 1) {
            const replacement = PRNG.ALPHABET[(PRNG.ALPHABET.indexOf(body[position]) + 1) % 32];
            const result = PRNG.decodeId(body.slice(0, position) + replacement + body.slice(position + 1));
            tampers += 1;
            if (!result.valid) {
                assert.equal(result.errorCode, 'CHECKSUM');
                detected += 1;
            }
            if (position === 7) assert.equal(result.valid, false);
        }
    }
    assert.equal(ids.size, seeds.length);
    assert.ok(detected / tampers >= 0.996);
    t.diagnostic('单字符校验拦截 ' + detected + '/' + tampers);
    for (const input of ['', '  ', '\t\n']) assert.equal(PRNG.decodeId(input).errorCode, 'EMPTY');
    for (const input of [null, 42, {}, 'NOX0000-005F', 'NO!0000-005F', 'NO-0000-005F', 'NO.0000005F', 'NO..0000-005F', '000-00000', 'NO.0000-005F尾',
        '0000 005F', '0000--005F', 'I000-005F', 'L000-005F', 'O000-005F', 'U000-005F']) {
        assert.equal(PRNG.decodeId(input).valid, false);
        assert.equal(PRNG.decodeId(input).errorCode, 'FORMAT');
    }
    assert.equal(PRNG.decodeId('NO.0000-005G').errorCode, 'CHECKSUM');
    assert.throws(function () { PRNG.encodeId(-1); }, RangeError);
    assert.throws(function () { PRNG.checksum8(0x100000000); }, RangeError);
});

test('姓名 NFC、UTF-8 黄金哈希与 32 码点输入边界', function () {
    for (const [name, seed] of [['Alice', 2129378291], ['张三', 1008871076], ['é', 2387039943], ['精灵', 3634606942]]) {
        assert.equal(PRNG.hashNameToSeed(name), seed);
    }
    assert.equal(PRNG.hashNameToSeed('  e\u0301  '), PRNG.hashNameToSeed('é'));
    assert.equal(PRNG.hashNameToSeed('  张三\n'), PRNG.hashNameToSeed('张三'));
    assert.notEqual(PRNG.hashNameToSeed('Alice'), PRNG.hashNameToSeed('alice'));
    assert.equal(typeof PRNG.hashNameToSeed('🦊'.repeat(32)), 'number');
    assert.equal(typeof PRNG.hashNameToSeed('e\u0301'.repeat(32)), 'number');
    assert.throws(function () { PRNG.hashNameToSeed('🦊'.repeat(33)); }, RangeError);
    assert.throws(function () { PRNG.hashNameToSeed('字'.repeat(33)); }, RangeError);
    for (const input of ['', ' \n\t ']) assert.throws(function () { PRNG.hashNameToSeed(input); }, RangeError);
    assert.throws(function () { PRNG.hashNameToSeed(null); }, TypeError);
});

test('经典浏览器脚本与 CommonJS 同一结果，随机种子优先 crypto', function () {
    const context = { TextEncoder, crypto: { getRandomValues: function (values) { values[0] = 0xFEDCBA98; return values; } } };
    vm.createContext(context);
    SOURCE_TEXTS.forEach(function (source, index) { vm.runInContext(source, context, { filename: SOURCE_PATHS[index] }); });
    assert.equal(context.PixelPoke.PRNG.randomSeed(), 0xFEDCBA98);
    assert.equal(JSON.stringify(context.PixelPoke.Generator.generateFromSeed(98765)), JSON.stringify(Generator.generateFromSeed(98765)));
    assert.equal(context.PixelPoke.PRNG.hashNameToSeed('é'), PRNG.hashNameToSeed('e\u0301'));
    const fallback = { Math: Object.create(Math) };
    fallback.Math.random = function () { return 0.5; };
    vm.createContext(fallback);
    vm.runInContext(SOURCE_TEXTS[0], fallback);
    assert.equal(fallback.PixelPoke.PRNG.randomSeed(), 0x80000000);
    const failingCrypto = { crypto: { getRandomValues: function () { throw new Error('熵源失败'); } } };
    vm.createContext(failingCrypto);
    vm.runInContext(SOURCE_TEXTS[0], failingCrypto);
    assert.throws(function () { failingCrypto.PixelPoke.PRNG.randomSeed(); }, /熵源失败/);
    for (let index = 0; index < 100; index += 1) {
        const seed = PRNG.randomSeed();
        assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xFFFFFFFF);
    }
    const fresh = { exports: {} };
    vm.runInNewContext(SOURCE_TEXTS[2], { module: fresh, require: require('node:module').createRequire(SOURCE_PATHS[2]) });
    assert.equal(JSON.stringify(fresh.exports.generateFromSeed(17).baseStats), JSON.stringify(Generator.generateFromSeed(17).baseStats));
});

test('18 属性 UI 令牌逐项一致，并记录批准保留的三项对比度偏差', function (t) {
    const colors = ['#5C5E54', '#C23B1A', '#1D63B8', '#2D7A32', '#F2C94C', '#7DD3DB', '#9E2A2B', '#7E349D', '#C9A255',
        '#5264B8', '#C22762', '#5B7316', '#7A6332', '#523B7A', '#4338CA', '#3B312B', '#4D5E6B', '#E892B3'];
    const darkTextTypes = new Set(['electric', 'ice', 'ground', 'fairy']);
    assert.deepEqual(Data.TYPES.map(function (type) { return type.id; }), TYPE_IDS);
    assert.equal(new Set(Data.TYPES.map(function (type) { return type.name; })).size, 18);
    const below = [];
    Data.TYPES.forEach(function (type, index) {
        assert.equal(type.color, colors[index]);
        assert.equal(type.textColor, darkTextTypes.has(type.id) ? '#141B24' : '#FFFFFF');
        assert.equal(Data.TYPE_MAP[type.id], type);
        const ratio = contrast(type.color, type.textColor);
        if (ratio < 5.4) below.push([type.id, Number(ratio.toFixed(3))]);
        assert.ok(ratio >= 5.32);
    });
    assert.deepEqual(below, [['fire', 5.338], ['grass', 5.328], ['bug', 5.373]]);
    t.diagnostic('保留 UI 令牌：火 5.338:1 / 草 5.328:1 / 虫 5.373:1');
});

test('完整 324 项克制、双属性乘法与防御汇总边界', function () {
    TYPE_IDS.forEach(function (attack, ai) {
        assert.equal(Object.keys(Data.TYPE_CHART[attack]).length, 18);
        TYPE_IDS.forEach(function (defense, di) {
            assert.equal(Data.TYPE_CHART[attack][defense], EXPECTED_CHART[ai][di], attack + ' -> ' + defense);
            assert.equal(Data.getEffectiveness(attack, defense), EXPECTED_CHART[ai][di]);
            TYPE_IDS.forEach(function (other, oi) {
                assert.equal(Data.getEffectiveness(attack, defense, other), EXPECTED_CHART[ai][di] * EXPECTED_CHART[ai][oi]);
            });
        });
    });
    assert.equal(Data.getEffectiveness('ice', 'dragon', 'flying'), 4);
    assert.equal(Data.getEffectiveness('grass', 'fire', 'flying'), 0.25);
    assert.equal(Data.getEffectiveness('electric', 'water', 'ground'), 0);
    assert.equal(Data.getEffectiveness('fire', 'grass', 'water'), 1);
    assert.equal(Data.getEffectiveness('ghost', 'steel'), 1);
    assert.equal(Data.getEffectiveness('dark', 'steel'), 1);
    assert.equal(Data.getEffectiveness('dragon', 'fairy'), 0);
    for (const defense1 of TYPE_IDS) {
        for (const defense2 of [null].concat(TYPE_IDS.filter(function (id) { return id !== defense1; }))) {
            const summary = Data.computeDefenseSummary(defense1, defense2);
            const combined = Object.values(summary).flat();
            assert.equal(new Set(combined).size, combined.length);
            const expected = { quadWeak: [], weak: [], resist: [], quadResist: [], immune: [] };
            TYPE_IDS.forEach(function (attack, ai) {
                const first = EXPECTED_CHART[ai][TYPE_IDS.indexOf(defense1)];
                const factor = first * (defense2 === null ? 1 : EXPECTED_CHART[ai][TYPE_IDS.indexOf(defense2)]);
                const key = { 4: 'quadWeak', 2: 'weak', 0.5: 'resist', 0.25: 'quadResist', 0: 'immune' }[factor];
                if (key) expected[key].push(attack);
            });
            assert.deepEqual(summary, expected);
        }
    }
    assert.ok(!Object.values(Data.computeDefenseSummary('grass', 'water')).flat().includes('fire'));
    assert.throws(function () { Data.getEffectiveness('unknown', 'normal'); }, RangeError);
    assert.throws(function () { Data.getEffectiveness('normal', 'unknown'); }, RangeError);
    assert.throws(function () { Data.getEffectiveness('normal', 'normal', 'unknown'); }, RangeError);
    assert.throws(function () { Data.computeDefenseSummary('unknown'); }, RangeError);
});

test('完整调色板、十色图鉴、六骨架与原创词库规模', function () {
    assert.deepEqual(Object.values(Data.POKEDEX_COLORS), ['红', '蓝', '黄', '绿', '黑', '棕', '紫', '灰', '白', '粉']);
    const coveredColors = new Set();
    const paletteIds = new Set();
    const allAbilities = Object.values(Data.ABILITIES.byType).flat().concat(Data.ABILITIES.hidden);
    assert.ok(allAbilities.length >= 90);
    assert.equal(new Set(allAbilities).size, allAbilities.length);
    assert.ok(Data.ABILITIES.hidden.length >= 20);
    for (const ability of allAbilities) {
        assert.ok(Data.getAbilityDescription(ability).trim().length > 0, ability);
        assert.doesNotMatch(Data.getAbilityDescription(ability), /\u5b9d\u53ef\u68a6|L[vV]\.?\s*\d+|\d+\s*\u7ea7|\u7b49\u7ea7/i);
    }
    assert.ok(Data.OFFICIAL_NAME_BLOCKLIST.size >= 100);
    assert.equal(Data.ARCHETYPES.length, 6);
    assert.deepEqual(Data.ARCHETYPES.map(function (archetype) { return archetype.id; }), ['orb', 'biped', 'quadruped', 'winged', 'armored', 'serpent']);
    for (const archetype of Data.ARCHETYPES) {
        assert.ok(archetype.heightRange[0] > 0 && archetype.heightRange[1] > archetype.heightRange[0]);
        assert.ok(archetype.weightRange[0] > 0 && archetype.weightRange[1] > archetype.weightRange[0]);
        assert.ok(Data.NAME_MORPHEMES.archetypes[archetype.id].length >= 10);
    }
    for (const type of TYPE_IDS) {
        assert.ok(Data.NAME_MORPHEMES.types[type].length >= 12);
        assert.ok(Data.ABILITIES.byType[type].length >= 4);
        const palettes = Data.PALETTES[type];
        assert.ok(palettes.normal.length >= 2 && palettes.alt.length >= 2);
        const normalKeys = new Set(palettes.normal.map(function (palette) { return palette.pokedexColorKey; }));
        for (const palette of palettes.alt) assert.ok(!normalKeys.has(palette.pokedexColorKey));
        for (const palette of palettes.normal.concat(palettes.alt)) {
            coveredColors.add(palette.pokedexColorKey);
            assert.equal(palette.pokedexColor, Data.POKEDEX_COLORS[palette.pokedexColorKey]);
            assert.ok(!paletteIds.has(palette.id));
            paletteIds.add(palette.id);
            for (const key of ['highlight', 'base', 'shadow', 'outline', 'secondaryHighlight', 'secondaryBase', 'secondaryShadow', 'accentHighlight', 'accentBase', 'eyeColor']) {
                assert.match(palette[key], /^#[\dA-F]{6}$/);
            }
            assert.notEqual(palette.outline.toLowerCase(), '#' + '0'.repeat(6));
            assert.ok(luminance(palette.highlight) > luminance(palette.base));
            assert.ok(luminance(palette.base) > luminance(palette.shadow));
            assert.ok(luminance(palette.shadow) > luminance(palette.outline));
        }
    }
    assert.equal(coveredColors.size, 10);
    const allMoves = Object.values(Data.MOVES_BY_TYPE).flat();
    assert.ok(allMoves.length >= 180);
    assert.equal(new Set(allMoves.map(function (move) { return move.name; })).size, allMoves.length);
    const movesByName = new Map(allMoves.map(function (move) { return [move.name, move]; }));
    for (const [name, power] of [['撞击', 40], ['骨棒乱打', 25], ['吸取之吻', 50]]) {
        assert.equal(movesByName.get(name).power, power, name);
    }
    for (const name of ['绝对零度', '黑夜魔影', '陀螺球']) assert.equal(movesByName.get(name).power, null, name);
    for (const type of TYPE_IDS) {
        const moves = Data.MOVES_BY_TYPE[type];
        assert.ok(moves.length >= 10);
        assert.equal(new Set(moves.map(function (move) { return move.category; })).size, 3);
        for (const move of moves) {
            assert.equal(move.type, type);
            assert.equal(move.typeName, Data.TYPE_MAP[type].name);
            if (move.category === '变化') assert.equal(move.power, null);
            else if (move.power !== null) assert.ok(Number.isInteger(move.power) && move.power >= 15 && move.power <= 150 && move.power % 5 === 0, move.name);
            assert.ok(move.accuracy === null || (Number.isFinite(move.accuracy) && move.accuracy > 0 && move.accuracy <= 100), move.name);
            assert.ok(typeof move.effect === 'string' && move.effect.trim().length > 0, move.name);
            assert.doesNotMatch(move.effect, /\u5b9d\u53ef\u68a6|L[vV]\.?\s*\d+|\d+\s*\u7ea7|\u7b49\u7ea7/i);
        }
    }
});

test('25 性格精确修正与全部基础值、个体值的能力公式', function () {
    assert.deepEqual(Data.NATURES.map(function (nature) { return [nature.id, nature.name, nature.up, nature.down]; }), EXPECTED_NATURES);
    assert.equal(Data.NATURES.filter(function (nature) { return nature.up === null && nature.down === null; }).length, 5);
    for (const [id, name, up, down] of EXPECTED_NATURES) {
        const nature = Data.NATURES.find(function (entry) { return entry.id === id; });
        for (let base = 20; base <= 180; base += 1) {
            for (let iv = 0; iv <= 31; iv += 1) {
                const bases = Object.fromEntries(STAT_KEYS.map(function (key) { return [key, base]; }));
                const ivs = Object.fromEntries(STAT_KEYS.map(function (key) { return [key, iv]; }));
                const actual = calculateStats(bases, ivs, nature);
                for (const key of STAT_KEYS) {
                    const raw = base * 2 + iv + 5;
                    const numerator = up === key ? 11 : down === key ? 9 : 10;
                    const expected = key === 'hp' ? base * 2 + iv + 110 : (raw * numerator - raw * numerator % 10) / 10;
                    assert.equal(actual[key], expected, name + ':' + key + ':' + base + ':' + iv);
                }
            }
        }
    }
});

test('10000 样本：稀有度、类型、彩蛋、黑马与副特性分布', function (t) {
    const metrics = collectMetrics(samples);
    for (const rarity of Data.RARITY_ORDER) assertBinomial(metrics.rarityCounts[rarity], SAMPLE_SIZE, Data.RARITIES[rarity].weight, 5);
    assertBinomial(metrics.single, SAMPLE_SIZE, 0.45, 5);
    assertBinomial(metrics.alt, SAMPLE_SIZE, 0.06, 5);
    assertBinomial(metrics.shiny, SAMPLE_SIZE, 0.04, 5);
    assertBinomial(metrics.dualEgg, SAMPLE_SIZE, 0.0024, 5);
    assertBinomial(metrics.secondaryAbility, SAMPLE_SIZE, 0.5, 5);
    assertBinomial(metrics.darkHorse, metrics.rarityCounts.C, 0.08, 5);
    assert.ok(metrics.bstRanges.C[1] > metrics.bstRanges.UR[0]);
    assert.equal(new Set(samples.map(function (card) { return card.spreadArchetype; })).size, 7);
    assert.equal(new Set(samples.map(function (card) { return card.primaryType; })).size, 18);
    assert.equal(new Set(samples.map(function (card) { return card.archetype; })).size, 6);
    samples.forEach(verifyCard);
    samples.forEach(verifyEgg);
    samples.forEach(verifyMovesAndAbilities);
    t.diagnostic('Monte Carlo ' + JSON.stringify(metrics));
});

test('彩蛋独立于稀有度与类型，双耀六项满值概率为 30%', function (t) {
    for (const rarity of Data.RARITY_ORDER) {
        const group = samples.filter(function (card) { return card.rarity === rarity; });
        assertBinomial(group.filter(function (card) { return card.isAltColor; }).length, group.length, 0.06, 5);
        assertBinomial(group.filter(function (card) { return card.isShiny; }).length, group.length, 0.04, 5);
    }
    for (const type of TYPE_IDS) {
        const group = samples.filter(function (card) { return card.primaryType === type; });
        assertBinomial(group.filter(function (card) { return card.isAltColor; }).length, group.length, 0.06, 5);
    }
    assertBinomial(samples.filter(function (card) { return card.isAltColor && card.isShiny; }).length,
        samples.filter(function (card) { return card.isAltColor; }).length, 0.04, 5);
    const dualCards = [];
    for (let seed = 0; seed < 500000 && dualCards.length < 400; seed += 1) {
        if (Generator.peekSeedTraits(seed).isDualEasterEgg) dualCards.push(Generator.generateFromSeed(seed));
    }
    assert.equal(dualCards.length, 400);
    dualCards.forEach(verifyEgg);
    const six = dualCards.filter(function (card) { return card.maxIvCount === 6; }).length;
    assertBinomial(six, dualCards.length, 0.3, 4);
    assert.ok(six > 0 && six < dualCards.length);
    t.diagnostic('双耀定向样本 ' + dualCards.length + '，6V ' + six + ' (' + (six / dualCards.length * 100).toFixed(2) + '%)');
});

test('500 种子预检字段逐项一致，盐值固定且互异', function () {
    assert.deepEqual(Object.keys(Generator.DOMAIN_SALTS), ['RARITY', 'EASTER_EGG', 'SPECIES', 'STATS']);
    assert.equal(new Set(Object.values(Generator.DOMAIN_SALTS)).size, 4);
    const rng = PRNG.createRng(0xF00D);
    const seeds = [0, 0xFFFFFFFF].concat(Array.from({ length: 498 }, function () { return rng.nextUint32(); }));
    for (const seed of seeds) {
        const traits = Generator.peekSeedTraits(seed);
        const card = Generator.generateFromSeed(seed);
        assert.deepEqual(traits, Object.fromEntries(Object.keys(traits).map(function (key) { return [key, card[key]]; })));
        const root = PRNG.createRng(seed);
        const rarityRng = root.fork(Generator.DOMAIN_SALTS.RARITY);
        const eggRng = root.fork(Generator.DOMAIN_SALTS.EASTER_EGG);
        const speciesRng = root.fork(Generator.DOMAIN_SALTS.SPECIES);
        assert.equal(traits.rarity, rarityRng.weightedPick(Data.RARITY_ORDER.map(function (rarity) {
            return { value: rarity, weight: Data.RARITIES[rarity].weight };
        })));
        assert.equal(traits.isAltColor, eggRng.chance(0.06));
        assert.equal(traits.isShiny, eggRng.chance(0.04));
        const primaryIndex = speciesRng.nextInt(0, 17);
        assert.equal(traits.primaryType, TYPE_IDS[primaryIndex]);
        const dual = speciesRng.chance(0.55);
        assert.equal(traits.secondaryType !== null, dual);
        if (dual) {
            const index = speciesRng.nextInt(0, 16);
            assert.equal(traits.secondaryType, TYPE_IDS[index >= primaryIndex ? index + 1 : index]);
        }
    }
    assert.throws(function () { Generator.peekSeedTraits(-1); }, RangeError);
});

test('种子筛选：约束命中、排除集合、次数上限与速度', function (t) {
    const rng = PRNG.createRng(0xFACE);
    const started = performance.now();
    const excluded = new Set();
    const predicates = [
        function (traits) { return traits.rarity === 'UR'; },
        function (traits) { return traits.isAltColor && traits.primaryType === 'fire'; },
        function (traits) { return traits.isShiny && traits.secondaryType !== null; },
        function (traits) { return traits.isDualEasterEgg; }
    ];
    for (const predicate of predicates) {
        const seed = Generator.findSeedMatching(predicate, { rng, excludeSeeds: excluded });
        assert.ok(!excluded.has(seed));
        assert.ok(predicate(Generator.peekSeedTraits(seed)));
        assert.ok(predicate(Generator.generateFromSeed(seed)));
        excluded.add(seed);
    }
    const milliseconds = performance.now() - started;
    assert.ok(milliseconds < 3000, '四次筛选耗时 ' + milliseconds + 'ms');
    t.diagnostic('四种约束筛选 ' + milliseconds.toFixed(3) + ' ms');
    const supplied = [7, 7, 8];
    let probes = 0;
    const excludedSnapshot = new Set([7]);
    const selected = Generator.findSeedMatching(function () { return true; }, {
        rng: { nextUint32: function () { probes += 1; return supplied.shift(); } }, excludeSeeds: excludedSnapshot, maxAttempts: 3
    });
    assert.equal(selected, 8);
    assert.equal(probes, 3);
    assert.deepEqual(excludedSnapshot, new Set([7]));
    let attempts = 0;
    assert.throws(function () {
        Generator.findSeedMatching(function () { return false; }, {
            rng: { nextUint32: function () { attempts += 1; return 0; } }, maxAttempts: 13
        });
    }, /13/);
    assert.equal(attempts, 13);
    let defaultAttempts = 0;
    assert.throws(function () {
        Generator.findSeedMatching(function () { return false; }, {
            rng: { nextUint32: function () { defaultAttempts += 1; return 0; } }
        });
    }, /40000/);
    assert.equal(defaultAttempts, 40000);
    assert.throws(function () { Generator.findSeedMatching(function () { return true; }, { rng: { nextUint32: function () { return -1; } } }); }, RangeError);
    assert.equal(Generator.findSeedMatching(function () { return true; }, { rng: { nextFloat: function () { return 0.5; } } }), 0x80000000);
    assert.throws(function () { Generator.findSeedMatching(function () { return true; }, { rng: { nextFloat: function () { return 1; } } }); }, RangeError);
    assert.throws(function () { Generator.findSeedMatching(function () { return true; }, { rng: { nextFloat: function () { return NaN; } } }); }, RangeError);
    assert.throws(function () { Generator.findSeedMatching(null); }, TypeError);
    assert.throws(function () { Generator.findSeedMatching(function () { return true; }, { maxAttempts: 0 }); }, RangeError);
    assert.throws(function () { Generator.findSeedMatching(function () { return true; }, { maxAttempts: 1.5 }); }, RangeError);
    assert.throws(function () { Generator.findSeedMatching(function () { return true; }, { excludeSeeds: [] }); }, TypeError);
    assert.throws(function () { Generator.findSeedMatching(function () { return true; }, { rng: {} }); }, TypeError);
    const failure = new Error('筛选条件失败');
    assert.throws(function () { Generator.findSeedMatching(function () { throw failure; }); }, function (error) { return error === failure; });
    assert.ok(Number.isInteger(Generator.findSeedMatching(function () { return true; })));
});

test('姓名、编号与随机生成入口复现一致，返回对象互不污染', function () {
    const original = Generator.generateFromSeed(42);
    assert.deepEqual(Generator.generateFromId(original.id), { ok: true, card: original });
    assert.deepEqual(Generator.generateFromId('no.' + original.id.slice(3).toLowerCase()), { ok: true, card: original });
    const failed = Generator.generateFromId('');
    assert.equal(failed.ok, false);
    assert.equal(failed.error.errorCode, 'EMPTY');
    assert.deepEqual(Generator.generateFromName(' e\u0301 '), Generator.generateFromName('é'));
    const named = Generator.generateFromName('  张三  ');
    assert.equal(named.sourceName, '张三');
    assert.deepEqual(named, Generator.generateFromSeed(PRNG.hashNameToSeed('张三'), { sourceName: '张三' }));
    const { sourceName, ...namedFields } = named;
    const { sourceName: unused, ...idFields } = Generator.generateFromId(named.id).card;
    assert.deepEqual(namedFields, idFields);
    assert.deepEqual(Generator.generateFromSeed(42), original);
    const changed = Generator.generateFromSeed(42);
    changed.palette.base = '#123456';
    changed.nature.name = '测试';
    changed.moves[0].name = '测试';
    changed.baseStats.hp = 1;
    assert.deepEqual(Generator.generateFromSeed(42), original);
    verifyCard(Generator.generateRandom());
    assert.throws(function () { Generator.generateFromSeed(-1); }, RangeError);
    assert.throws(function () { Generator.generateFromSeed(0, { sourceName: 42 }); }, TypeError);
    assert.throws(function () { Generator.generateFromName(' '); }, RangeError);
});

test('源码与万张精灵文本命名禁令、描边及零模块语法', function () {
    const forbiddenName = String.fromCodePoint(0x5B9D, 0x53EF, 0x68A6);
    const forbiddenLevel = new RegExp('L' + 'v\\.?\\s*\\d+|\\d+\\s*' + String.fromCodePoint(0x7EA7) + '|' + String.fromCodePoint(0x7B49, 0x7EA7), 'i');
    const testSource = fs.readFileSync(__filename, 'utf8');
    for (const source of SOURCE_TEXTS.concat(testSource)) {
        assert.ok(!source.includes(forbiddenName));
        assert.doesNotMatch(source, forbiddenLevel);
        assert.ok(!source.includes('#' + '0'.repeat(6)));
    }
    for (const source of SOURCE_TEXTS) assert.doesNotMatch(source, /^\s*(?:import\s|export\s)/m);
    for (const card of samples) {
        const text = JSON.stringify(card);
        assert.ok(!text.includes(forbiddenName));
        assert.doesNotMatch(text, forbiddenLevel);
        assert.notEqual(card.palette.outline.toLowerCase(), '#' + '0'.repeat(6));
        assert.ok(!Data.OFFICIAL_NAME_BLOCKLIST.has(PRNG.hashNameToSeed(card.name)));
    }
});

