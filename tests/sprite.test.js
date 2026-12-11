'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Sprite = require('../js/pixel-sprite.js');
const CardPNG = require('../js/card-png.js');
const TuxemonAtlas = require('../js/tuxemon-atlas.js');
const Generator = require('../js/generator.js');
const Data = require('../js/data.js');
const PRNG = require('../js/prng.js');

const ARCHETYPES = ['orb', 'biped', 'quadruped', 'winged', 'armored', 'serpent'];
const TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground',
    'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];
const RARITIES = ['C', 'U', 'R', 'RR', 'SR', 'UR'];
const TYPE_NAMES = ['一般', '火', '水', '草', '电', '冰', '格斗', '毒', '地面', '飞行', '超能力', '虫', '岩石', '幽灵', '龙', '恶', '钢', '妖精'];
const FORBIDDEN_TEXT = new RegExp('\u5b9d\u53ef\u68a6|L' + 'v\\.?\\s*\\d+|\\d+\\s*\u7ea7|\u7b49\u7ea7', 'i');
const NORMAL_PALETTE = {
    id: 'electric-gold', pokedexColorKey: 'yellow', pokedexColor: '黄',
    highlight: '#FFE9A0', base: '#E9BE46', shadow: '#B17E42', outline: '#59444E',
    secondaryHighlight: '#FFF7DA', secondaryBase: '#F2DBA1', secondaryShadow: '#C3A477',
    accentHighlight: '#CCF5ED', accentBase: '#76C9DC', eyeColor: '#34334C'
};
const ALT_PALETTE = {
    id: 'electric-mint', pokedexColorKey: 'green', pokedexColor: '绿',
    highlight: '#CCFFE5', base: '#76C9AE', shadow: '#588C93', outline: '#3B4A65',
    secondaryHighlight: '#FFE6F3', secondaryBase: '#EAA9CE', secondaryShadow: '#AC7EAC',
    accentHighlight: '#FFF2B1', accentBase: '#F1CC75', eyeColor: '#3A3853'
};

function makeCard(overrides) {
    const card = {
        seed: 0xA731DC29, id: 'NO.A7F3-9C2E', sourceName: null, name: '雷绒狐', category: '雷绒精灵',
        rarity: 'C', speciesTier: 'normal', speciesTierLabel: null, isAltColor: false, isShiny: false, isDualEasterEgg: false,
        primaryType: 'electric', primaryTypeName: '电', secondaryType: 'steel', secondaryTypeName: '钢',
        archetype: 'biped', evolutionStage: '基础·可进化', gender: '♀', heightM: 0.8, weightKg: 14.2,
        pokedexColorKey: 'yellow', pokedexColor: '黄', palette: NORMAL_PALETTE,
        abilities: { primary: '蓄雷绒毛', secondary: '金属护幕', hidden: '疾风共鸣' },
        spreadArchetype: 'specialSweeper',
        baseStats: { hp: 90, atk: 65, def: 78, spa: 118, spd: 85, spe: 124 }, bst: 560,
        ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, maxIvCount: 6, ivVerdict: '6V 完美',
        nature: { id: 'timid', name: '胆小', up: 'spe', down: 'atk' },
        finalStats: { hp: 321, atk: 149, def: 192, spa: 272, spd: 206, spe: 312 },
        moves: [
            { name: '雷弧绒刺', type: 'electric', typeName: '电', category: '特殊', power: 90 },
            { name: '银棱冲阵', type: 'steel', typeName: '钢', category: '物理', power: 80 },
            { name: '电纹脉动', type: 'electric', typeName: '电', category: '特殊', power: 65 },
            { name: '绒云守幕', type: 'normal', typeName: '一般', category: '变化', power: null }
        ],
        defense: { quadWeak: ['ground'], weak: ['fire', 'fighting'], resist: ['electric', 'grass', 'ice'],
            quadResist: ['flying', 'steel'], immune: ['poison'] }
    };
    return Object.assign(card, overrides);
}

function pixelStats(buffer) {
    let opaque = 0;
    let black = 0;
    let minX = buffer.width;
    let minY = buffer.height;
    let maxX = -1;
    let maxY = -1;
    const colors = new Set();
    for (let index = 0; index < buffer.data.length; index += 4) {
        if (!buffer.data[index + 3]) continue;
        opaque++;
        const x = index / 4 % buffer.width;
        const y = Math.floor(index / 4 / buffer.width);
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        if (buffer.data[index + 3] === 255 && buffer.data[index] + buffer.data[index + 1] + buffer.data[index + 2] === 0) black++;
        colors.add(Array.from(buffer.data.subarray(index, index + 4)).join(','));
    }
    return { coverage: opaque / (buffer.width * buffer.height), black, width: maxX - minX + 1, height: maxY - minY + 1, colors };
}

class RecordingContext {
    constructor(canvas) {
        this.canvas = canvas;
        this.imageSmoothingEnabled = true;
        this.font = '16px sans-serif';
        this.fillStyle = '#FFFFFF';
        this.textAlign = 'left';
        this.texts = [];
        this.rects = [];
    }
    measureText(value) {
        const size = Number(this.font.match(/(\d+)px/)[1]);
        const width = Array.from(String(value)).reduce((sum, character) => sum + (/[^\x00-\x7F]/.test(character) ? size : size * 0.6), 0);
        return { width };
    }
    fillText(value, x, y) {
        const width = this.measureText(value).width;
        const left = this.textAlign === 'right' ? x - width : this.textAlign === 'center' ? x - width / 2 : x;
        this.texts.push({ text: String(value), x, y, left, right: left + width, font: this.font, color: this.fillStyle });
    }
    fillRect(x, y, width, height) {
        this.rects.push({ x, y, width, height, color: this.fillStyle });
    }
}

function mockCanvas(width, height) {
    const canvas = { width, height };
    const context = new RecordingContext(canvas);
    canvas.getContext = kind => kind === '2d' ? context : null;
    return canvas;
}

function assertTextBounds(canvas, cardFaces) {
    const context = canvas.getContext('2d');
    context.texts.forEach(item => {
        assert.equal(FORBIDDEN_TEXT.test(item.text), false, item.text);
        assert.ok(item.left >= 0 && item.right <= canvas.width, 'text outside canvas: ' + item.text);
        assert.ok(item.y >= 0 && item.y <= canvas.height, 'vertical overflow: ' + item.text);
        if (cardFaces && item.y < 1088) {
            const bounds = item.x < 912 ? [80, 856] : [968, 1744];
            assert.ok(item.left >= bounds[0] && item.right <= bounds[1], 'text outside card content: ' + item.text);
        }
    });
}

test('classic scripts attach namespaces and require no data or PRNG modules', () => {
    const context = vm.createContext({ Uint8ClampedArray, Uint8Array });
    ['pixel-sprite.js', 'card-png.js'].forEach(filename => {
        const source = fs.readFileSync(path.join(__dirname, '../js', filename), 'utf8');
        assert.equal(FORBIDDEN_TEXT.test(source), false);
        assert.doesNotMatch(source, /^\s*(import|export)\s/m);
        vm.runInContext(source, context, { filename });
    });
    assert.equal(typeof context.PixelPoke.Sprite.generateSpriteBundle, 'function');
    assert.equal(typeof context.PixelPoke.CardPNG.renderCompositeCanvas, 'function');
    const card = makeCard({ palette: undefined });
    const fallbackBundle = context.PixelPoke.Sprite.generateSpriteBundle(card);
    assert.deepEqual([fallbackBundle.width, fallbackBundle.height], [64, 64]);
    assert.equal(fallbackBundle.frames[0].data.length, 16384);
    assert.equal(globalThis.PixelPoke.Sprite, Sprite);
    assert.equal(globalThis.PixelPoke.CardPNG, CardPNG);
});

test('Tuxemon atlas keeps every front sheet and supplies all typed visual tiers', t => {
    assert.equal(TuxemonAtlas.length, 412);
    assert.equal(new Set(TuxemonAtlas.map(sprite => sprite.id)).size, TuxemonAtlas.length);
    const tiers = ['basic', 'evolved', 'pseudo', 'legendary', 'mythical'];
    TuxemonAtlas.forEach(sprite => {
        assert.deepEqual([sprite.w, sprite.h], [64, 64], sprite.id);
        assert.ok(sprite.types.length > 0, sprite.id);
        assert.ok(tiers.includes(sprite.tierGroup), sprite.id);
        assert.ok(sprite.palette.length >= 2 && sprite.palette.length <= 256, sprite.id);
        assert.ok(sprite.rle.length > 0, sprite.id);
    });
    const pools = [];
    TYPES.forEach((type, typeIndex) => {
        tiers.forEach((tier, tierIndex) => {
            const exact = TuxemonAtlas.filter(sprite => sprite.types.includes(type) && sprite.tierGroup === tier);
            const compatible = exact.length >= 8 ? exact : TuxemonAtlas.filter(sprite => sprite.types.includes(type)
                && (tierIndex < 2 ? ['basic', 'evolved'].includes(sprite.tierGroup)
                    : ['pseudo', 'legendary', 'mythical'].includes(sprite.tierGroup)));
            assert.ok(compatible.length >= 8, type + ' / ' + tier + ' bucket needs varied candidates');
            const card = makeCard({ primaryType: type, primaryTypeName: TYPE_NAMES[typeIndex],
                speciesTier: tierIndex < 2 ? 'normal' : tier,
                evolutionStage: tier === 'basic' ? '基础·可进化' : '最终进化',
                seed: (0xF0A51237 + typeIndex * 65537 + tierIndex * 7919) >>> 0 });
            const bundle = Sprite.generateSpriteBundle(card, {
                backdropWidth: 1, backdropHeight: 1, fullArtBackdrop: { width: 1, height: 1, data: new Uint8ClampedArray(4) }
            });
            const chosen = TuxemonAtlas.find(sprite => sprite.id === bundle.spriteId);
            assert.ok(compatible.some(sprite => sprite.id === chosen.id), type + ' / ' + tier + ' selection');
            pools.push(compatible.length);
            bundle.frames.forEach(frame => {
                assert.deepEqual([frame.width, frame.height, frame.data.length], [64, 64, 16384]);
                assert.ok(frame.data instanceof Uint8ClampedArray);
                assert.ok(pixelStats(frame).coverage > 0.01, type + ' / ' + tier + ' sprite must contain visible pixels');
                assert.equal(pixelStats(frame).black, 0);
            });
            assert.notDeepEqual(bundle.frames[0].data, bundle.frames[1].data, type + ' / ' + tier + ' idle animation');
        });
    });
    t.diagnostic('18 types × 5 tier groups; compatible pools ' + Math.min(...pools) + '–' + Math.max(...pools) + ' sprites');
});

test('all 412 explicit sprite IDs render their exact atlas pixels regardless of selection traits', () => {
    const zlib = require('node:zlib');
    const options = { backdropWidth: 1, backdropHeight: 1,
        fullArtBackdrop: { width: 1, height: 1, data: new Uint8ClampedArray(4) } };
    for (const sprite of TuxemonAtlas) {
        const card = makeCard({ spriteId: sprite.id, primaryType: 'electric', speciesTier: 'mythical' });
        const bundle = Sprite.generateSpriteBundle(card, options);
        assert.equal(bundle.spriteId, sprite.id);
        const runs = zlib.inflateRawSync(Buffer.from(sprite.rle, 'base64'));
        const pixels = [];
        for (let index = 0; index < runs.length; index += 2) {
            for (let count = 0; count < runs[index]; count++) pixels.push(runs[index + 1]);
        }
        assert.equal(pixels.length, 4096, sprite.id);
        const opaque = pixels.map(function (color, index) { return color ? index : -1; }).filter(index => index >= 0);
        const left = Math.min(...opaque.map(index => index % 64));
        const right = Math.max(...opaque.map(index => index % 64));
        const top = Math.min(...opaque.map(index => Math.floor(index / 64)));
        const bottom = Math.max(...opaque.map(index => Math.floor(index / 64)));
        const sourceWidth = right - left + 1;
        const sourceHeight = bottom - top + 1;
        const scale = Math.min(2, 56 / sourceWidth, 56 / sourceHeight);
        const width = Math.round(sourceWidth * scale);
        const height = Math.round(sourceHeight * scale);
        const offsetX = Math.floor((64 - width) / 2);
        const offsetY = 61 - height;
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const sourceX = left + Math.min(sourceWidth - 1, Math.floor((x + 0.5) * sourceWidth / width));
                const sourceY = top + Math.min(sourceHeight - 1, Math.floor((y + 0.5) * sourceHeight / height));
                const color = sprite.palette[pixels[sourceY * 64 + sourceX]];
                const expected = color ? [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16)).concat(255) : [0, 0, 0, 0];
                for (let frame = 0; frame < 2; frame++) {
                    const index = ((offsetY + y - frame) * 64 + offsetX + x) * 4;
                    assert.deepEqual(Array.from(bundle.frames[frame].data.subarray(index, index + 4)), expected, sprite.id);
                }
            }
        }
        bundle.frames.forEach(function (frame) {
            assert.deepEqual([frame.width, frame.height, frame.data.length], [64, 64, 16384]);
            assert.equal(pixelStats(frame).black, 0, sprite.id);
        });
        assert.notDeepEqual(bundle.frames[0].data, bundle.frames[1].data, sprite.id);
    }
});

test('1440 generated cards cover 18 types and four species tiers with exact compatible rendered identities', t => {
    const counts = new Map();
    const rng = PRNG.createRng(0xB10C64);
    const atlasById = new Map(TuxemonAtlas.map(sprite => [sprite.id, sprite]));
    const options = { backdropWidth: 1, backdropHeight: 1,
        fullArtBackdrop: { width: 1, height: 1, data: new Uint8ClampedArray(4) } };
    let rendered = 0;
    for (let attempt = 0; attempt < 500000 && rendered < 1440; attempt++) {
        const seed = rng.nextUint32();
        const traits = Generator.peekSeedTraits(seed);
        const key = traits.primaryType + ':' + traits.speciesTier;
        if ((counts.get(key) || 0) === 20) continue;
        const card = Generator.generateFromSeed(seed);
        const bundle = Sprite.generateSpriteBundle(card, options);
        const sprite = atlasById.get(bundle.spriteId);
        assert.equal(bundle.spriteId, card.spriteId);
        assert.equal(sprite.shape, card.spriteShape);
        assert.equal(card.creatureClass, Data.classifyCreature(sprite));
        assert.equal(card.archetype, Data.creatureArchetype(sprite));
        const creature = Data.CREATURE_CLASSES[card.creatureClass];
        const tier = card.speciesTier === 'normal' ? card.evolutionStage === '基础·可进化' ? 'basic' : 'evolved' : card.speciesTier;
        assert.ok(creature.endings[tier].some(ending => card.name.endsWith(ending)), sprite.id + ': ' + card.name);
        assert.ok(card.category.includes(creature.category));
        assert.ok(!card.category.includes(card.name));
        const fallback = Sprite.generateSpriteBundle({ ...card, spriteId: undefined }, options);
        assert.equal(fallback.spriteId, card.spriteId, 'generator preserves legacy sprite stream: ' + seed);
        assert.deepEqual(fallback.frames, bundle.frames);
        counts.set(key, (counts.get(key) || 0) + 1);
        rendered++;
    }
    assert.equal(counts.size, 72);
    assert.equal(rendered, 1440);
    assert.ok([...counts.values()].every(count => count === 20));
    t.diagnostic('18 types × 4 species tiers × 20 cards; 0 mismatched names, categories, archetypes or sprite IDs');
});

test('every atlas sprite remains reachable from an actual generated seed', t => {
    const remaining = new Set(TuxemonAtlas.map(sprite => sprite.id));
    const rng = PRNG.createRng(0xA71412);
    let attempts = 0;
    while (remaining.size && attempts < 100000) {
        const card = Generator.generateFromSeed(rng.nextUint32());
        remaining.delete(card.spriteId);
        attempts++;
    }
    assert.deepEqual([...remaining], []);
    t.diagnostic('412 / 412 sprite IDs reached in ' + attempts + ' generated cards');
});

test('sprites reproduce seeds and preserve supplied palette ownership', () => {
    const card = makeCard();
    const snapshot = JSON.stringify(card);
    const first = Sprite.generateSpriteBundle(card);
    const second = Sprite.generateSpriteBundle(card);
    assert.deepEqual(first, second);
    assert.equal(JSON.stringify(card), snapshot);
    const stats = pixelStats(first.frames[0]);
    assert.equal(first.width, 64);
    assert.equal(first.spriteId, Sprite.generateSpriteBundle(card).spriteId);
    assert.ok(stats.colors.has('24,26,40,255'), 'recolored charcoal-indigo outline');
    assert.notDeepEqual(first.frames[0].data, Sprite.generateSpriteBundle(makeCard({ seed: 9147 })).frames[0].data);
});

test('normal, alternate, shiny and dual states retain personality with distinct colors and animated stars', () => {
    const normal = Sprite.generateSpriteBundle(makeCard());
    const alt = Sprite.generateSpriteBundle(makeCard({ isAltColor: true, palette: ALT_PALETTE, pokedexColor: '绿' }));
    let changed = 0;
    normal.frames[0].data.forEach((value, index) => { if (index % 4 < 3 && value !== alt.frames[0].data[index]) changed++; });
    assert.ok(changed > 500, 'alternate body color must visibly change');
    assert.notDeepEqual(normal.frames[0].data, alt.frames[0].data, 'seeded HSL shift changes sprite colors');
    assert.ok(pixelStats(normal.frames[0]).colors.has('24,26,40,255'), 'neutral outline survives alternate shift');
    const shiny = Sprite.generateSpriteBundle(makeCard({ isShiny: true }));
    const dual = Sprite.generateSpriteBundle(makeCard({ isAltColor: true, isShiny: true, isDualEasterEgg: true, palette: ALT_PALETTE }));
    assert.ok(pixelStats(shiny.frames[1]).colors.has('254,240,138,255'));
    ['253,224,71,255', '56,189,248,255', '244,114,182,255'].forEach(color => assert.ok(pixelStats(dual.frames[1]).colors.has(color), color));
    [normal, alt, shiny, dual].forEach(bundle => assert.notDeepEqual(bundle.frames[0].data, bundle.frames[1].data));
    const fallbackNormal = Sprite.generateSpriteBundle(makeCard({ palette: undefined }));
    const fallbackAlt = Sprite.generateSpriteBundle(makeCard({ palette: undefined, isAltColor: true }));
    assert.notEqual(fallbackNormal.palette.base, fallbackAlt.palette.base);
});

test('backdrops provide deterministic themed scenery at desktop and mobile integer sizes', () => {
    assert.deepEqual([Sprite.ART_WIDTH, Sprite.ART_HEIGHT, Sprite.FULLART_WIDTH, Sprite.FULLART_HEIGHT], [192, 112, 206, 296]);
    const fingerprints = new Set();
    TYPES.forEach(type => {
        const card = makeCard({ primaryType: type });
        [[192, 112], [206, 296], [160, 96], [176, 262]].forEach(size => {
            const backdrop = Sprite.generateBackdrop(card, ...size);
            assert.equal(backdrop.width, size[0]);
            assert.equal(backdrop.height, size[1]);
            assert.equal(backdrop.data.length, size[0] * size[1] * 4);
            const stats = pixelStats(backdrop);
            assert.equal(stats.coverage, 1);
            assert.ok(stats.colors.size >= 20, type + ' requires varied environment pixels');
            assert.deepEqual(backdrop.data, Sprite.generateBackdrop(card, ...size).data);
        });
        fingerprints.add(Buffer.from(Sprite.generateBackdrop(card, 192, 112).data).toString('base64'));
    });
    assert.equal(fingerprints.size, 18);
    assert.throws(() => Sprite.generateBackdrop(makeCard(), 0, 96), RangeError);
    const card = makeCard();
    const fullArtBackdrop = Sprite.generateBackdrop(card, 176, 262);
    const mobile = Sprite.generateSpriteBundle(card, { fullArtBackdrop, backdropWidth: 160, backdropHeight: 96 });
    assert.deepEqual([mobile.backdrop.width, mobile.backdrop.height], [160, 96]);
    assert.equal(mobile.fullArtBackdrop, fullArtBackdrop);
});

test('pixel buffer rasterizer keeps transparent pixels and exact integer rectangles in mock contexts', () => {
    const canvas = mockCanvas(200, 200);
    const ctx = canvas.getContext('2d');
    const buffer = { width: 2, height: 2, data: new Uint8ClampedArray([
        150, 100, 80, 255, 150, 100, 80, 255, 0, 0, 0, 0, 40, 60, 80, 52
    ]) };
    Sprite.drawBufferToContext(ctx, buffer, 8, 12, 4);
    assert.equal(ctx.imageSmoothingEnabled, false);
    assert.equal(ctx.rects.length, 2);
    assert.deepEqual(ctx.rects[0], { x: 8, y: 12, width: 8, height: 4, color: 'rgba(150,100,80,1)' });
    assert.equal(ctx.rects[1].x, 12);
    assert.equal(ctx.rects[1].y, 16);
    assert.throws(() => Sprite.drawBufferToContext(ctx, buffer, 0, 0, 1.5), RangeError);
});

test('six rarity composites export both complete faces at 1824×1296 with all four moves', () => {
    RARITIES.forEach((rarity, index) => {
        const card = makeCard({ rarity, archetype: ARCHETYPES[index],
            isAltColor: index === 1 || index === 5, isShiny: index === 3 || index === 5,
            isDualEasterEgg: index === 5, palette: index === 1 || index === 5 ? ALT_PALETTE : NORMAL_PALETTE,
            ivVerdict: index === 5 ? '双耀 6V 完美' : '6V 完美' });
        const bundle = Sprite.generateSpriteBundle(card);
        const canvas = CardPNG.renderCompositeCanvas(card, bundle, { createCanvas: mockCanvas });
        const ctx = canvas.getContext('2d');
        const drawn = ctx.texts.map(item => item.text);
        const all = drawn.join('\n');
        assert.deepEqual([CardPNG.EXPORT_WIDTH, CardPNG.EXPORT_HEIGHT, CardPNG.CARD_WIDTH, CardPNG.CARD_HEIGHT], [1824, 1296, 840, 1200]);
        assert.equal(canvas.width, 1824);
        assert.equal(canvas.height, 1296);
        assert.equal(ctx.imageSmoothingEnabled, false);
        [card.name, card.id, card.gender, card.evolutionStage, card.category, card.pokedexColor,
            card.abilities.primary, card.abilities.secondary, card.abilities.hidden, card.nature.name,
            String(card.bst), card.ivVerdict, '梦特', '弱点', '抗性', '免疫'].forEach(field => assert.ok(all.includes(field), rarity + ': ' + field));
        card.moves.forEach(move => assert.ok(drawn.includes(move.name), move.name));
        Object.keys(card.baseStats).forEach(key => {
            assert.ok(drawn.includes(String(card.baseStats[key])));
            assert.ok(drawn.includes(String(card.finalStats[key])));
        });
        assert.ok(drawn.includes('↑') && drawn.includes('↓'));
        assert.ok(drawn.includes('—'));
        assert.ok(drawn.includes(rarity));
        if (card.isDualEasterEgg) ['双耀', '异色', '闪光'].forEach(label => assert.ok(drawn.includes(label)));
        assert.ok(!/[★◆✦]/u.test(all), 'exported badges use pixel emblems');
        if (card.isAltColor || card.isShiny) {
            const label = ctx.texts.find(item => item.text === (card.isDualEasterEgg ? '双耀' : card.isAltColor ? '异色' : '闪光'));
            const pixels = ctx.rects.filter(item => item.width === 2 && item.height === 2 && item.x >= label.x - 64 && item.x < label.x - 48 && item.y >= label.y - 8 && item.y < label.y + 8);
            assert.ok(pixels.length >= 24, 'badge contains an 8×8 pixel emblem');
            pixels.forEach(item => assert.ok(Number.isInteger(item.x / 2) && Number.isInteger(item.y / 2)));
        }
        assertTextBounds(canvas, true);
        const moveRows = ctx.texts.filter(item => card.moves.some(move => move.name === item.text));
        assert.ok(moveRows.every(item => item.x === moveRows[0].x));
        assert.deepEqual(moveRows.map(item => item.y), [820, 900, 980, 1060]);
        if (rarity === 'RR') {
            for (const color of ['#121A2D', '#EAB308', '#FACC15', '#FEF08A']) assert.ok(ctx.rects.some(item => item.color === color), color);
            for (const color of ['#C084FC', '#F472B6', '#A855F7', '#22D3EE']) assert.ok(!ctx.rects.some(item => item.color === color), color);
            const firstPixel = Math.floor(bundle.frames[0].data.findIndex((value, index) => index % 4 === 3 && value === 255) / 4);
            const pixelX = firstPixel % bundle.frames[0].width;
            const pixelY = Math.floor(firstPixel / bundle.frames[0].width);
            const scale = 8;
            const artLeft = 80;
            const spriteLeft = artLeft + Math.floor((776 - bundle.width * scale) / 2);
            const popout = ctx.rects.find(item => item.x === spriteLeft + pixelX * scale && item.y === 207 && item.height === scale);
            assert.ok(popout, 'RR spirit starts one pixel above art window');
        }
        if (rarity === 'SR') {
            assert.ok(ctx.rects.some(item => item.color === 'rgba(10, 15, 28, 0.86)'));
            const firstPixel = Math.floor(bundle.frames[0].data.findIndex((value, index) => index % 4 === 3 && value === 255) / 4);
            const pixelX = firstPixel % bundle.frames[0].width;
            const pixelY = Math.floor(firstPixel / bundle.frames[0].width);
            const scale = Math.floor(Math.min(776 / bundle.width, 456 / bundle.height));
            const spriteX = 80 + Math.floor((776 - bundle.width * scale) / 2);
            const spriteY = 208 + Math.floor((456 - bundle.height * scale) / 2);
            assert.ok(ctx.rects.some(item => item.x === spriteX + pixelX * scale
                && item.y === spriteY + pixelY * scale && item.height === scale), 'SR sprite is centered at an integer scale');
        }
        if (rarity === 'UR') {
            ['#714604', '#FEF08A', '#CA8A04', '#FDE047', '#E5BC3E', '#FBE38A', '#EF4444', '#F97316', '#FACC15', '#22C55E', '#22D3EE', '#A855F7']
                .forEach(color => assert.ok(ctx.rects.some(item => item.color === color), color));
            assert.ok(ctx.rects.some(item => item.x === 464 && item.y === 52 && item.width === 8 && item.height === 24), 'UR crown crest is centered at top border');
            [[98, 98, 740, 100], [986, 98, 740, 100], [98, 1114, 740, 60]].forEach(([x, y, width, height]) => {
                assert.ok(ctx.rects.some(item => item.x === x && item.y === y && item.width === width && item.height === height
                    && item.color === 'rgba(255,250,232,0.95)'), 'UR parchment backing');
            });
        }
    });
    const rrDual = makeCard({ rarity: 'RR', isAltColor: true, isShiny: true, isDualEasterEgg: true, palette: ALT_PALETTE });
    const rrDualContext = CardPNG.renderCompositeCanvas(rrDual, undefined, { createCanvas: mockCanvas }).getContext('2d');
    for (const color of ['#C084FC', '#F472B6', '#E879F9', '#A855F7']) {
        assert.ok(!rrDualContext.rects.some(item => item.color === color), color);
    }
    assert.ok(rrDualContext.rects.some(item => item.color === '#FDE047'));
});

test('C, UR and SR back-card panels share aligned bounds within the frame', () => {
    ['C', 'UR', 'SR'].forEach(rarity => {
        const card = makeCard({ rarity });
        const ctx = CardPNG.renderCompositeCanvas(card, undefined, { createCanvas: mockCanvas }).getContext('2d');
        const inset = rarity === 'C' ? 0 : 16;
        const left = 968 + inset;
        const right = 1744 - inset;
        const panelColor = rarity === 'C' ? '#FFFFFF' : rarity === 'UR' ? 'rgba(255,250,232,0.95)' : 'rgba(10, 15, 28, 0.86)';
        const panels = [[218, 148], [386, 388], [810, 284]].map(([y, height]) => {
            const fills = ctx.rects.filter(item => item.x > 936 && item.y === y && item.height === height && item.color === panelColor);
            assert.equal(fills.length, 1, rarity + ': each back panel has one fill');
            return fills[0];
        });
        panels.forEach(item => {
            assert.deepEqual([item.x - 2, item.x + item.width + 2], [left, right], rarity + ': aligned panel edges');
            assert(item.x >= 936 + 16 && item.x + item.width <= 1776 - 16, rarity + ': panels stay inside frame');
        });
        if (rarity !== 'C') {
            assert(ctx.rects.some(item => item.y === 98 && item.x === left + 2 && item.width === right - left - 4 && item.height === 100), rarity + ': header aligns with panels');
        }
        ctx.texts.filter(item => item.x >= 936).forEach(item => {
            assert(item.left >= left && item.right <= right, rarity + ': back text inside panels: ' + item.text);
        });
    });
});

test('UR moves use warm light parchment and dark espresso ink', () => {
    const card = makeCard({ rarity: 'UR' });
    const ctx = CardPNG.renderCompositeCanvas(card, undefined, { createCanvas: mockCanvas }).getContext('2d');
    card.moves.forEach((move, index) => {
        const rowY = 784 + index * 80;
        const fill = ctx.rects.find(item => item.x === 98 && item.y === rowY + 2 && item.width === 740 && item.height === 68);
        assert(fill, 'move row panel must be drawn');
        assert.equal(fill.color, 'rgba(255,250,232,0.95)');
        const name = ctx.texts.find(item => item.text === move.name && item.y === rowY + 36);
        const power = ctx.texts.find(item => item.text === String(move.power === null ? '—' : move.power) && item.x > 700 && item.y === rowY + 36);
        assert.equal(name.color, '#271804');
        assert.equal(power.color, '#271804');
    });
});

test('SR Dual art retains four blazing orange brackets, Alt Color diamond and sparkle crosses', () => {
    const card = makeCard({ rarity: 'SR', isAltColor: true, isShiny: true, isDualEasterEgg: true, palette: ALT_PALETTE });
    const ctx = CardPNG.renderCompositeCanvas(card, undefined, { createCanvas: mockCanvas }).getContext('2d');
    const hasRect = (x, y, width, height, color) => ctx.rects.some(item => item.x === x && item.y === y && item.width === width && item.height === height && item.color === color);
    [[84, 212, 1, 1], [852, 212, -1, 1], [84, 660, 1, -1], [852, 660, -1, -1]].forEach(([x, y, dx, dy]) => {
        assert(hasRect(dx < 0 ? x - 16 : x, y, 16, 4, '#FB923C'), 'blazing orange horizontal bracket');
        assert(hasRect(x, dy < 0 ? y - 16 : y, 4, 16, '#FB923C'), 'blazing orange vertical bracket');
    });
    assert(hasRect(96, 232, 24, 8, '#E879F9'), 'Alt Color diamond horizontal');
    assert(hasRect(104, 224, 8, 24, '#E879F9'), 'Alt Color diamond vertical');
    const crosses = ctx.rects.filter(item => item.x >= 80 && item.x + item.width <= 856 && item.y > 228 && item.y + item.height <= 664
        && ['#FDE047', '#38BDF8', '#F472B6'].includes(item.color) && item.height === 4 && [12, 20].includes(item.width));
    assert.equal(crosses.length, 5, 'five sparkle crosses in art window');
    crosses.forEach(item => {
        const radius = (item.width - 4) / 2;
        assert(hasRect(item.x + radius - 2, item.y + 2 - radius, 4, item.width, item.color), 'sparkle has matching vertical arm');
    });
    assert.deepEqual(new Set(crosses.map(item => item.color)), new Set(['#FDE047', '#38BDF8', '#F472B6']));
});

test('UR Dual prism frame never extends below the 456px art window', () => {
    const card = makeCard({ rarity: 'UR', isAltColor: true, isShiny: true, isDualEasterEgg: true, palette: ALT_PALETTE });
    const ctx = CardPNG.renderCompositeCanvas(card, undefined, { createCanvas: mockCanvas }).getContext('2d');
    const artBottom = 208 + 456;
    const colors = ['#38BDF8', '#F472B6', '#FDE047'];
    const segments = ctx.rects.filter(item => item.x >= 80 && item.x < 856 && item.y >= 208 && item.y < 712
        && colors.includes(item.color) && (item.width === 252 && item.height === 4 || item.width === 4 && item.height > 400));
    assert.equal(segments.length, 8, 'six horizontal segments and two sides');
    assert.deepEqual(new Set(segments.map(item => item.color)), new Set(colors));
    segments.forEach(item => assert(item.y + item.height <= artBottom, 'prism frame stays within artBottom'));
});

test('empty matchup groups and single abilities render clearly without stray separators', () => {
    const card = makeCard({ secondaryType: null, secondaryTypeName: null,
        abilities: { primary: '绒毛护体', secondary: null, hidden: '晨露共鸣' },
        defense: { quadWeak: [], weak: [], resist: [], quadResist: [], immune: [] } });
    const ctx = CardPNG.renderCompositeCanvas(card, undefined, { createCanvas: mockCanvas }).getContext('2d');
    assert.equal(ctx.texts.filter(item => item.text === '无').length, 3);
    assert.ok(ctx.texts.some(item => item.text === '绒毛护体'));
    assert.ok(!ctx.texts.some(item => /绒毛护体.*·/.test(item.text)));
    ctx.texts.filter(item => item.text === '无').forEach(item => {
        const x = item.x - 30;
        const y = item.y - 16;
        const fill = ctx.rects.findLast(rect => x + 2 >= rect.x && x + 2 < rect.x + rect.width && y + 2 >= rect.y && y + 2 < rect.y + rect.height);
        assert.equal(fill.color, '#FFFFFF', 'empty matchup pill corner must be filled');
    });
});

test('双面 PNG 三种位阶徽章清晰且无特性时不画梦特标，内容区保持对齐', () => {
    const tiers = { normal: [null, null, null], pseudo: ['准传说', '#233044', '#FDE047'],
        legendary: ['传说', '#5C111E', '#FACC15'], mythical: ['幻兽', '#3B125E', '#7DD3FC'] };
    for (const rarity of RARITIES) {
        for (const [speciesTier, [speciesTierLabel, background, core]] of Object.entries(tiers)) {
            const card = makeCard({ rarity, speciesTier, speciesTierLabel, name: '苍穹圣凰',
                primaryType: 'psychic', secondaryType: 'fighting',
                abilities: { primary: '精神力', secondary: null, hidden: null } });
            const canvas = CardPNG.renderCompositeCanvas(card, undefined, { createCanvas: mockCanvas });
            const ctx = canvas.getContext('2d');
            assert.deepEqual([canvas.width, canvas.height], [1824, 1296]);
            assertTextBounds(canvas, true);
            assert.equal(ctx.imageSmoothingEnabled, false);
            assert.ok(ctx.texts.some(item => item.text === '隐藏特性：无'));
            assert.ok(!ctx.texts.some(item => /梦特|null|undefined/.test(item.text)));
            const none = ctx.texts.find(item => item.text === '隐藏特性：无');
            assert.equal(none.color, rarity === 'UR' ? '#6B4509' : ['RR', 'SR'].includes(rarity) ? '#CBD5E1' : rarity === 'U' ? '#3F5566' : '#475569');
            if (speciesTierLabel) {
                assert.equal(ctx.texts.filter(item => item.text === speciesTierLabel).length, 2);
                assert.ok(ctx.rects.filter(item => item.color === background).length >= 2);
                const pixels = ctx.rects.filter(item => item.color === core && item.width === 2 && item.height === 2);
                assert.ok(pixels.length > 16);
                assert.ok(pixels.every(item => item.x % 2 === 0 && item.y % 2 === 0));
            } else assert.ok(!ctx.texts.some(item => ['准传说', '传说', '幻兽'].includes(item.text)));
            const present = CardPNG.renderCompositeCanvas({ ...card, abilities: makeCard().abilities }, undefined, { createCanvas: mockCanvas }).getContext('2d');
            assert.ok(present.texts.some(item => item.text === '梦特'));
            assert.deepEqual(ctx.rects.filter(item => item.x >= 968 && item.y >= 384), present.rects.filter(item => item.x >= 968 && item.y >= 384));
            const header = ctx.texts.filter(item => item.text && item.y >= 104 && item.y <= 136);
            header.forEach((first, index) => header.slice(index + 1).forEach(second => {
                assert.ok(first.right <= second.left || second.right <= first.left, first.text + ' overlaps ' + second.text);
            }));
        }
    }
});

test('关键词落款只出现在正面页脚，长词在双耀 UR 编号与徽章之间完整避让', () => {
    for (const rarity of RARITIES) {
        for (const sourceName of [null, '', '   ', '小星', '这是一个用于检验收藏落款不会挤占编号和彩蛋徽章空间的三十二字关键词']) {
            const card = makeCard({ rarity, sourceName, isAltColor: true, isShiny: true, isDualEasterEgg: true });
            const canvas = CardPNG.renderCompositeCanvas(card, undefined, { createCanvas: mockCanvas });
            const ctx = canvas.getContext('2d');
            const stamps = ctx.texts.filter(item => item.text.startsWith('「'));
            if (!sourceName || !sourceName.trim()) {
                assert.equal(stamps.length, 0);
                continue;
            }
            assert.equal(stamps.length, 1);
            const stamp = stamps[0];
            const id = ctx.texts.find(item => item.text === card.id && item.x < 912);
            const egg = ctx.texts.find(item => item.text === '双耀');
            assert.equal(stamp.y, id.y);
            assert.ok(id.right + 16 <= stamp.left);
            assert.ok(stamp.right + 16 <= egg.x - 80);
            assert.ok(stamp.text.endsWith('」'));
            assert.equal(stamp.color, id.color);
            if (sourceName === '小星') assert.equal(stamp.text, '「小星」');
            else assert.ok(stamp.text.includes('…'));
            assertTextBounds(canvas, true);
        }
    }
});

test('long CJK fields and dense legal matchup lists fit card content without text overlap', () => {
    const card = makeCard({ rarity: 'SR', name: '星绒月辉', category: '星绒月辉守望精灵',
        primaryType: 'psychic', primaryTypeName: '超能力', secondaryType: 'fighting', secondaryTypeName: '格斗',
        abilities: { primary: '星辉流转守望之心', secondary: '月影绒幕万象共鸣', hidden: '晨星月辉绒云共振' },
        defense: { quadWeak: [], weak: ['fire'], resist: ['normal', 'grass', 'ice', 'flying', 'psychic', 'bug', 'rock', 'dragon', 'steel'], quadResist: ['fairy'], immune: ['poison'] } });
    const canvas = CardPNG.renderCompositeCanvas(card, undefined, { createCanvas: mockCanvas });
    assertTextBounds(canvas, true);
    const backTexts = canvas.getContext('2d').texts.filter(item => item.x >= 848);
    backTexts.forEach((first, index) => {
        backTexts.slice(index + 1).forEach(second => {
            if (first.y !== second.y) return;
            assert.ok(first.right <= second.left || second.right <= first.left, first.text + ' overlaps ' + second.text);
        });
    });
});

function makeStats() {
    return {
        totalCards: 500, totalPacks: 68, packsByType: { slim: 47, fat: 7, theme_flame: 2, theme_ocean: 1,
            theme_forest: 2, theme_mystic: 1, theme_iron: 1, special_holo: 1, special_alt: 1,
            special_shiny: 1, special_fullart: 2, legend_gold_fat: 2 },
        rarityCounts: { C: 220, U: 140, R: 80, RR: 35, SR: 18, UR: 7 },
        altColorCount: 30, shinyCount: 20, dualEasterEggCount: 2, godPackCount: 1,
        pseudoCount: 12, legendaryCount: 5, mythicalCount: 3,
        discoveredTypes: TYPES.slice(0, 12),
        bestBstCard: { id: 'NO.A7F3-9C2E', name: '星绒狐', bst: 650, rarity: 'UR' },
        bestStatCard: { id: 'NO.A7F3-9C2E', name: '雷绒狐', statKey: 'spe', statValue: 411, rarity: 'SR' },
        unlockedAchievements: ['first_pack']
    };
}

test('1080×720 stats report draws all counters, rarity percentages, discoveries, records and achievements', () => {
    const canvas = CardPNG.renderStatsCanvas(makeStats(), { unlockedCount: 9, totalAchievements: 15 }, { createCanvas: mockCanvas });
    assert.equal(canvas.width, 1080);
    assert.equal(canvas.height, 720);
    const ctx = canvas.getContext('2d');
    assert.equal(ctx.imageSmoothingEnabled, false);
    const all = ctx.texts.map(item => item.text).join('\n');
    assert.ok(all.includes('准传说 12 / 传说 5 / 幻兽 3'));
    ['精灵欧气战绩', '总抽卡 500', '总开包 68', '异色', '闪光', '双耀', '神包',
        '最高 BST', '650', '星绒狐', '最高 速度', '411', '雷绒狐', '成就进度', '9 / 15', '60.0%', '44.0%', '28.0%', '1.4%', '传说金耀豪华包'].forEach(field => assert.ok(all.includes(field), field));
    const bannedNames = new RegExp([String.fromCodePoint(0x5b9d, 0x53ef, 0x68a6),
        String.fromCodePoint(0x7626, 0x5305), String.fromCodePoint(0x80a5, 0x5305)].join('|'));
    const levelText = new RegExp('L' + 'v\\.?\\s*\\d+|\\d+\\s*' + String.fromCodePoint(0x7ea7)
        + '|' + String.fromCodePoint(0x7b49, 0x7ea7), 'i');
    assert.doesNotMatch(all, bannedNames);
    assert.doesNotMatch(all, levelText);
    const bestBst = ctx.texts.find(item => item.text === '650' && item.y === 464);
    const bestStat = ctx.texts.find(item => item.text === '411' && item.y === 518);
    assert.equal(bestStat.right, bestBst.right);
    assert.equal(bestStat.font, bestBst.font);
    TYPE_NAMES.forEach(label => assert.ok(all.includes(label), label));
    RARITIES.forEach(rarity => assert.ok(ctx.texts.some(item => item.text === rarity)));
    ['#94A3B8', '#38BDF8', '#2563EB', '#FACC15', '#F97316'].forEach((color, index) => {
        assert.ok(ctx.rects.some(item => item.x === 436 + index * 104 && item.width === 56 && item.color === color), RARITIES[index] + ': light-hierarchy bar');
    });
    ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#22D3EE', '#A855F7'].forEach((color, index) => {
        assert.ok(ctx.rects.some(item => item.x === 956 + index * 56 / 6 && item.width === 56 / 6 && item.height > 0 && item.color === color), 'UR rainbow segment ' + index);
    });
    const fillAt = (x, y) => ctx.rects.findLast(item => x >= item.x && x < item.x + item.width && y >= item.y && y < item.y + item.height).color;
    [[32, 112, 352, 200, '#CBD5E1', '#FFFFFF'], [48, 456, 60, 36, 'rgba(20,27,36,0.45)', '#5C5E54']].forEach(([x, y, w, h, border, background]) => {
        [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]].forEach(([dx, dy]) => assert.equal(fillAt(x + dx, y + dy), background));
        [[2, 0], [w - 3, 0], [0, 2], [w - 1, 2], [0, h - 3], [w - 1, h - 3], [2, h - 1], [w - 3, h - 1]].forEach(([dx, dy]) => assert.equal(fillAt(x + dx, y + dy), border));
    });
    assertTextBounds(canvas);
});

test('empty user stats report has finite zero percentages and explicit empty records', () => {
    const stats = makeStats();
    Object.assign(stats, { totalCards: 0, totalPacks: 0, packsByType: {}, rarityCounts: { C: 0, U: 0, R: 0, RR: 0, SR: 0, UR: 0 },
        pseudoCount: 0, legendaryCount: 0, mythicalCount: 0,
        discoveredTypes: [], bestBstCard: null, bestStatCard: null, altColorCount: 0, shinyCount: 0, dualEasterEggCount: 0, godPackCount: 0 });
    const canvas = CardPNG.renderStatsCanvas(stats, { unlockedCount: 0, totalAchievements: 15 }, { createCanvas: mockCanvas });
    const all = canvas.getContext('2d').texts.map(item => item.text).join('\n');
    assert.ok(all.includes('0.0%') && all.includes('尚无记录'));
    assert.ok(all.includes('准传说 0 / 传说 0 / 幻兽 0'));
    assert.ok(canvas.getContext('2d').texts.some(item => item.text === '单项最高' && item.y === 518));
    assert.ok(canvas.getContext('2d').texts.some(item => item.text === '—' && item.y === 518 && item.right === 1032 && item.font.includes('Consolas')));
    TYPE_NAMES.forEach(label => assert.ok(canvas.getContext('2d').texts.some(item => item.text === label), 'undiscovered type name: ' + label));
    assert.doesNotMatch(all, /NaN|undefined|Infinity/);
    assertTextBounds(canvas);
});

test('PNG filenames preserve seed and spirit name while removing invalid filename characters', () => {
    assert.equal(CardPNG.buildDownloadFilename(makeCard()), 'PixelPokeCard_NO-A7F3-9C2E_雷绒狐.png');
    assert.equal(CardPNG.buildDownloadFilename(makeCard({ name: '雷/绒:狐?' })), 'PixelPokeCard_NO-A7F3-9C2E_雷_绒_狐_.png');
});

test('download helpers support Blob URLs, null-Blob data URLs and browsers without toBlob', async () => {
    const source = fs.readFileSync(path.join(__dirname, '../js/card-png.js'), 'utf8');
    for (const mode of ['blob', 'null', 'data']) {
        const clicks = [];
        const removed = [];
        const revoked = [];
        const pngCanvas = mockCanvas(0, 0);
        pngCanvas.toDataURL = mime => { assert.equal(mime, 'image/png'); return 'data:image/png;base64,fixture'; };
        if (mode !== 'data') pngCanvas.toBlob = (callback, mime) => { assert.equal(mime, 'image/png'); callback(mode === 'null' ? null : { type: mime }); };
        const context = vm.createContext({
            document: { body: { appendChild() {} }, createElement(tag) {
                if (tag === 'canvas') return pngCanvas;
                return { style: {}, click() { clicks.push({ href: this.href, download: this.download }); }, remove() { removed.push(true); } };
            } },
            URL: { createObjectURL() { return 'blob:offline-fixture'; }, revokeObjectURL(url) { revoked.push(url); } },
            setTimeout(callback) { callback(); }, PixelPoke: { Sprite }
        });
        vm.runInContext(source, context);
        await context.PixelPoke.CardPNG.downloadCardPNG(makeCard());
        await context.PixelPoke.CardPNG.downloadStatsPNG(makeStats(), { unlockedCount: 1, totalAchievements: 15 });
        assert.equal(clicks.length, 2);
        assert.equal(removed.length, 2);
        assert.equal(clicks[0].download, 'PixelPokeCard_NO-A7F3-9C2E_雷绒狐.png');
        assert.equal(clicks[1].download, 'PixelPokeCard_精灵欧气战绩.png');
        assert.ok(clicks.every(item => item.href.startsWith(mode === 'blob' ? 'blob:' : 'data:image/png')));
        assert.equal(revoked.length, mode === 'blob' ? 2 : 0);
    }
});
