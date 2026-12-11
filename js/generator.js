(function (root) {
    'use strict';

    const namespace = root.PixelPoke = root.PixelPoke || {};
    const PRNG = namespace.PRNG || (typeof module !== 'undefined' && module.exports ? require('./prng.js') : null);
    const Data = namespace.Data || (typeof module !== 'undefined' && module.exports ? require('./data.js') : null);
    const TuxemonAtlas = namespace.TuxemonAtlas || (typeof module !== 'undefined' && module.exports ? require('./tuxemon-atlas.js') : null);
    if (!PRNG || !Data || !TuxemonAtlas) throw new Error('精灵生成器需要先加载 PRNG、Data 与 TuxemonAtlas');

    const DOMAIN_SALTS = Object.freeze({
        RARITY: 0x52415245, EASTER_EGG: 0x45474753, SPECIES: 0x53504543, STATS: 0x53544154, SPECIES_TIER: 0x54494552
    });
    const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
    const RARITY_WEIGHTS = Data.RARITY_ORDER.map(function (rarity) {
        return { value: rarity, weight: Data.RARITIES[rarity].weight };
    });
    const SPREADS = {
        physicalSweeper: [0.95, 1.55, 0.75, 0.5, 0.8, 1.45],
        specialSweeper: [0.95, 0.5, 0.75, 1.55, 0.85, 1.4],
        physicalWall: [1.35, 0.95, 1.75, 0.6, 0.95, 0.4],
        specialWall: [1.35, 0.6, 0.95, 0.95, 1.75, 0.4],
        trickRoom: [1.25, 1.45, 1.2, 0.75, 1.2, 0.15],
        balanced: [1, 1, 1, 1, 1, 1],
        mixedAttacker: [0.95, 1.35, 0.75, 1.35, 0.75, 1.15]
    };
    const EVOLUTION_STAGES = ['基础·可进化', '一阶·可进化', '最终进化', '无进化'];
    const GENDERS = [
        { value: '♂', weight: 0.45 }, { value: '♀', weight: 0.45 }, { value: '无性别', weight: 0.1 }
    ];
    const SPRITE_BUCKETS = Object.create(null);
    TuxemonAtlas.forEach(function (sprite) {
        sprite.types.forEach(function (type) {
            const groups = SPRITE_BUCKETS[type] || (SPRITE_BUCKETS[type] = Object.create(null));
            (groups[sprite.tierGroup] || (groups[sprite.tierGroup] = [])).push(sprite);
        });
    });

    function visualTier(traits, evolutionStage) {
        return traits.speciesTier === 'normal' ? evolutionStage === '基础·可进化' ? 'basic' : 'evolved' : traits.speciesTier;
    }

    function selectSprite(traits, evolutionStage) {
        const groups = SPRITE_BUCKETS[traits.primaryType];
        const tier = visualTier(traits, evolutionStage);
        const exact = groups[tier] || [];
        const compatible = tier === 'basic' || tier === 'evolved' ? ['basic', 'evolved'] : ['pseudo', 'legendary', 'mythical'];
        const candidates = exact.length >= 8 ? exact : compatible.flatMap(function (group) { return groups[group] || []; });
        const rng = PRNG.createRng((traits.seed ^ 0x51F15EED) >>> 0);
        rng.nextFloat(); // 对齐绘图随机流的 variation 抽取。
        return candidates[Math.floor(rng.nextFloat() * candidates.length)];
    }

    function readTraits(seed) {
        const rootRng = PRNG.createRng(seed);
        const rarityRng = rootRng.fork(DOMAIN_SALTS.RARITY);
        const eggRng = rootRng.fork(DOMAIN_SALTS.EASTER_EGG);
        const speciesRng = rootRng.fork(DOMAIN_SALTS.SPECIES);
        const rarity = rarityRng.weightedPick(RARITY_WEIGHTS);
        const speciesTier = rootRng.fork(DOMAIN_SALTS.SPECIES_TIER).weightedPick(Data.SPECIES_TIER_WEIGHTS[rarity]);
        const isAltColor = eggRng.chance(0.06);
        const isShiny = eggRng.chance(0.04);
        const primaryIndex = speciesRng.nextInt(0, Data.TYPES.length - 1);
        const primaryType = Data.TYPES[primaryIndex].id;
        let secondaryType = null;
        if (speciesRng.chance(0.55)) {
            const otherIndex = speciesRng.nextInt(0, Data.TYPES.length - 2);
            secondaryType = Data.TYPES[otherIndex >= primaryIndex ? otherIndex + 1 : otherIndex].id;
        }
        return {
            traits: { seed, rarity, isAltColor, isShiny, isDualEasterEgg: isAltColor && isShiny, primaryType, secondaryType,
                speciesTier, speciesTierLabel: Data.SPECIES_TIERS[speciesTier].label },
            speciesRng, statsRng: rootRng.fork(DOMAIN_SALTS.STATS)
        };
    }

    function peekSeedTraits(seed) {
        return readTraits(seed).traits;
    }

    function findSeedMatching(predicate, options) {
        if (typeof predicate !== 'function') throw new TypeError('精灵种子筛选条件必须是函数');
        const opts = options === undefined ? {} : options;
        const maxAttempts = opts.maxAttempts === undefined ? 40000 : opts.maxAttempts;
        if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1) {
            throw new RangeError('精灵种子筛选次数必须是正整数');
        }
        if (opts.excludeSeeds !== undefined && !(opts.excludeSeeds instanceof Set)) {
            throw new TypeError('精灵排除种子必须使用 Set');
        }
        if (opts.rng !== undefined && (!opts.rng ||
            (typeof opts.rng.nextUint32 !== 'function' && typeof opts.rng.nextFloat !== 'function'))) {
            throw new TypeError('精灵种子随机源需要 nextUint32 或 nextFloat');
        }
        const rng = opts.rng;
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
            let seed;
            if (!rng) seed = PRNG.randomSeed();
            else if (typeof rng.nextUint32 === 'function') {
                seed = rng.nextUint32();
                if (!Number.isInteger(seed) || seed < 0 || seed > 0xFFFFFFFF) {
                    throw new RangeError('精灵随机种子必须是 32 位无符号整数');
                }
            } else {
                const value = rng.nextFloat();
                if (!Number.isFinite(value) || value < 0 || value >= 1) {
                    throw new RangeError('精灵随机数必须位于 [0, 1)');
                }
                seed = Math.floor(value * 0x100000000);
            }
            const traits = peekSeedTraits(seed);
            if (opts.excludeSeeds && opts.excludeSeeds.has(seed)) continue;
            if (predicate(traits)) return seed;
        }
        throw new Error('在 ' + maxAttempts + ' 次尝试内未找到匹配的精灵种子');
    }

    function allocateStats(bst, spread, rng) {
        const weights = SPREADS[spread].map(function (weight) { return weight * (0.9 + rng.nextFloat() * 0.2); });
        const weightSum = weights.reduce(function (sum, weight) { return sum + weight; }, 0);
        const ideals = weights.map(function (weight) { return bst * weight / weightSum; });
        const values = ideals.map(function (ideal) { return Math.max(20, Math.min(180, Math.floor(ideal))); });
        let difference = bst - values.reduce(function (sum, value) { return sum + value; }, 0);
        // 每次补偿理想值偏差最大的可用维度，保留体型特征与精确总和。
        while (difference !== 0) {
            const direction = difference > 0 ? 1 : -1;
            let selected = -1;
            let largestGap = -Infinity;
            for (let index = 0; index < values.length; index += 1) {
                if ((direction > 0 && values[index] === 180) || (direction < 0 && values[index] === 20)) continue;
                const gap = (ideals[index] - values[index]) * direction;
                if (gap <= largestGap) continue;
                largestGap = gap;
                selected = index;
            }
            if (selected < 0) throw new Error('精灵种族值无法满足总和约束');
            values[selected] += direction;
            difference -= direction;
        }
        return Object.fromEntries(STAT_KEYS.map(function (key, index) { return [key, values[index]]; }));
    }

    function createIvs(traits, rng) {
        const dual = traits.isDualEasterEgg;
        const minimum = dual ? 20 : traits.isShiny ? 12 : traits.isAltColor ? 10 : 0;
        const guaranteed = dual ? (rng.chance(0.3) ? 6 : 5) : traits.isShiny ? 3 : traits.isAltColor ? 2 : 0;
        const ivs = Object.fromEntries(STAT_KEYS.map(function (key) {
            return [key, rng.nextInt(minimum, dual ? 30 : 31)];
        }));
        const order = rng.shuffle(STAT_KEYS);
        for (let index = 0; index < guaranteed; index += 1) ivs[order[index]] = 31;
        return ivs;
    }

    function calculateStats(baseStats, ivs, nature) {
        return Object.fromEntries(STAT_KEYS.map(function (key) {
            const raw = Math.floor(2 * baseStats[key] + ivs[key]) + (key === 'hp' ? 110 : 5);
            if (key === 'hp') return [key, raw];
            const multiplier = nature.up === key ? 11 : nature.down === key ? 9 : 10;
            return [key, Math.floor(raw * multiplier / 10)];
        }));
    }

    function getIvVerdict(count, dual) {
        if (dual) return count === 6 ? '双耀 6V 完美' : '双耀 5V 极品';
        return ['普通', '普通', '2V', '3V', '4V', '5V 极品', '6V 完美'][count];
    }

    function createBaseStats(traits, rng) {
        if (traits.speciesTier === 'mythical' && rng.chance(0.5)) {
            const values = [];
            for (let index = 0; index < 3; index += 1) {
                const offset = rng.nextInt(-10, 10);
                values.push(100 + offset, 100 - offset);
            }
            const shuffled = rng.shuffle(values);
            return { bst: 600, spreadArchetype: 'balanced',
                baseStats: Object.fromEntries(STAT_KEYS.map(function (key, index) { return [key, shuffled[index]]; })) };
        }
        let bst;
        if (traits.speciesTier === 'pseudo') bst = Data.SPECIES_TIERS.pseudo.bst;
        else if (traits.speciesTier === 'legendary') bst = rng.nextInt(...Data.SPECIES_TIERS.legendary.bstRange);
        else if (traits.speciesTier === 'mythical') bst = rng.nextInt(...Data.SPECIES_TIERS.mythical.bstRange);
        else {
            const range = Data.RARITIES[traits.rarity].bstRange;
            bst = traits.rarity === 'C' && rng.chance(0.08) ? rng.nextInt(521, 535) : rng.nextInt(range[0], range[1]);
        }
        const spreadArchetype = rng.pick(Object.keys(SPREADS));
        return { bst, spreadArchetype, baseStats: allocateStats(bst, spreadArchetype, rng) };
    }

    function createName(traits, evolutionStage, creature, rng) {
        const poolId = traits.speciesTier === 'normal' ? (evolutionStage === '基础·可进化' ? 'basic' : 'evolved')
            : traits.speciesTier === 'pseudo' ? 'pseudo' : 'mythic';
        const pool = Data.NAME_POOLS[poolId];
        const rarePrefixes = traits.speciesTier === 'mythical' ? Data.MYTHICAL_CATEGORY_PREFIXES : Data.LEGENDARY_CATEGORY_PREFIXES;
        const prefixes = pool.prefixesByType ? pool.prefixesByType[traits.primaryType] : [rarePrefixes[traits.primaryType], Data.TYPE_CATEGORY_PREFIXES[traits.primaryType]];
        const replacements = { 小龙: '星尘', 龙牙: '星火', 青鳞: '青光', 钢翼: '钢辉', 赤鳞: '赤辉', 蘑菇: '紫雾' };
        const chosen = rng.pick(prefixes);
        const prefix = replacements[chosen] || chosen;
        const nouns = creature.endings[visualTier(traits, evolutionStage)];
        const start = rng.nextInt(0, nouns.length - 1);
        for (let offset = 0; offset < nouns.length + prefixes.length; offset += 1) {
            const ending = nouns[(start + offset) % nouns.length];
            const candidatePrefix = offset < nouns.length ? prefix : prefixes[(offset - nouns.length) % prefixes.length];
            const safePrefix = replacements[candidatePrefix] || candidatePrefix;
            const name = safePrefix + ending;
            if (!Data.OFFICIAL_NAME_BLOCKLIST.has(PRNG.hashNameToSeed(name))) return name;
        }
        throw new Error('精灵命名词库没有可用组合');
    }

    function createCategory(traits, creature, name) {
        const prefix = Data.TYPE_CATEGORY_PREFIXES[traits.primaryType];
        const category = prefix + creature.category + '精灵';
        return category.includes(name) ? creature.category + '守护精灵' : category;
    }

    function createAbilities(primaryType, secondaryType, speciesTier, rng) {
        const pool = Data.ABILITIES.byType[primaryType].concat(secondaryType ? Data.ABILITIES.byType[secondaryType] : []);
        const candidates = rng.shuffle(pool);
        const rareSpecies = speciesTier === 'legendary' || speciesTier === 'mythical';
        return {
            primary: candidates[0], secondary: rng.chance(rareSpecies ? 0.2 : 0.5) ? candidates[1] : null,
            hidden: rng.chance(rareSpecies ? 0.25 : 0.4) ? rng.pick(Data.ABILITIES.hidden) : null
        };
    }

    function describeAbilities(abilities) {
        return {
            primary: Data.getAbilityDescription(abilities.primary),
            secondary: abilities.secondary === null ? null : Data.getAbilityDescription(abilities.secondary),
            hidden: abilities.hidden === null ? null : Data.getAbilityDescription(abilities.hidden)
        };
    }

    function createMoves(primaryType, secondaryType, rng) {
        const stabCount = rng.nextInt(2, 3);
        let stab = rng.shuffle(Data.MOVES_BY_TYPE[primaryType]).slice(0, secondaryType ? stabCount - 1 : stabCount);
        if (secondaryType) stab.push(rng.pick(Data.MOVES_BY_TYPE[secondaryType]));
        const coverageTypes = Data.TYPES.filter(function (type) { return type.id !== primaryType && type.id !== secondaryType; });
        const coverage = rng.shuffle(coverageTypes.flatMap(function (type) { return Data.MOVES_BY_TYPE[type.id]; }));
        return rng.shuffle(stab.concat(coverage.slice(0, 4 - stabCount))).map(function (move) { return { ...move }; });
    }

    function generateFromSeed(seed, options) {
        const opts = options === undefined ? {} : options;
        if (opts.sourceName !== undefined && opts.sourceName !== null && typeof opts.sourceName !== 'string') {
            throw new TypeError('精灵来源姓名必须是文字或 null');
        }
        const { traits, speciesRng, statsRng } = readTraits(seed);
        const { primaryType, secondaryType, speciesTier } = traits;
        const tier = Data.SPECIES_TIERS[speciesTier];
        speciesRng.pick(Data.ARCHETYPES); // 保留演化阶段之前的随机流位置。
        const palette = { ...speciesRng.pick(Data.PALETTES[primaryType][traits.isAltColor ? 'alt' : 'normal']) };
        const evolutionStage = speciesTier === 'normal' ? speciesRng.pick(EVOLUTION_STAGES) : tier.evolutionStage;
        const sprite = selectSprite(traits, evolutionStage);
        const creatureClass = Data.classifyCreature(sprite);
        const creature = Data.CREATURE_CLASSES[creatureClass];
        const archetype = Data.creatureArchetype(sprite);
        const name = createName(traits, evolutionStage, creature, speciesRng);
        const gender = speciesTier === 'mythical' ? '无性别' : speciesTier === 'legendary'
            ? (speciesRng.chance(tier.genderlessChance) ? '无性别' : speciesRng.pick(['♂', '♀'])) : speciesRng.weightedPick(GENDERS);
        const dimensions = creature;
        const stage = sprite.stage === 'basic' ? 0 : sprite.stage === 'stage1' ? 1 : 2;
        const dimension = (stage + speciesRng.nextFloat()) / 3;
        const heightM = Math.round((dimensions.heightRange[0] + dimension * (dimensions.heightRange[1] - dimensions.heightRange[0])) * 10) / 10;
        const massPosition = Math.min(1, dimension * dimension * (0.85 + speciesRng.nextFloat() * 0.3));
        const weightKg = Math.round((dimensions.weightRange[0] + massPosition * (dimensions.weightRange[1] - dimensions.weightRange[0])) * 10) / 10;
        const { bst, spreadArchetype, baseStats } = createBaseStats(traits, statsRng);
        const ivs = createIvs(traits, statsRng);
        const maxIvCount = STAT_KEYS.filter(function (key) { return ivs[key] === 31; }).length;
        const higherOffense = baseStats.atk >= baseStats.spa ? 'atk' : 'spa';
        const naturePool = traits.isDualEasterEgg ? Data.NATURES.filter(function (nature) {
            return nature.up !== null && nature.down !== higherOffense;
        }) : Data.NATURES;
        const nature = { ...statsRng.pick(naturePool) };
        const abilities = createAbilities(primaryType, secondaryType, speciesTier, speciesRng);
        return {
            ...traits, id: PRNG.encodeId(seed), sourceName: opts.sourceName === undefined ? null : opts.sourceName,
            name, category: createCategory(traits, creature, name), primaryTypeName: Data.TYPE_MAP[primaryType].name,
            secondaryTypeName: secondaryType ? Data.TYPE_MAP[secondaryType].name : null,
            archetype, spriteId: sprite.id, spriteShape: sprite.shape, creatureClass, evolutionStage, gender,
            heightM, weightKg, pokedexColorKey: palette.pokedexColorKey, pokedexColor: palette.pokedexColor, palette,
            abilities: { ...abilities, descriptions: describeAbilities(abilities) }, spreadArchetype, baseStats, bst, ivs,
            maxIvCount, ivVerdict: getIvVerdict(maxIvCount, traits.isDualEasterEgg), nature,
            finalStats: calculateStats(baseStats, ivs, nature), moves: createMoves(primaryType, secondaryType, speciesRng),
            defense: Data.computeDefenseSummary(primaryType, secondaryType)
        };
    }

    function generateRandom() {
        return generateFromSeed(PRNG.randomSeed());
    }

    function generateFromName(rawName) {
        const seed = PRNG.hashNameToSeed(rawName);
        return generateFromSeed(seed, { sourceName: rawName.trim().normalize('NFC') });
    }

    function generateFromId(rawId) {
        const result = PRNG.decodeId(rawId);
        return result.valid ? { ok: true, card: generateFromSeed(result.seed) } : { ok: false, error: result };
    }

    const api = {
        DOMAIN_SALTS, ['calculate' + 'Lv' + '100Stats']: calculateStats,
        peekSeedTraits, findSeedMatching, generateFromSeed, generateRandom, generateFromName, generateFromId
    };
    namespace.Generator = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);

