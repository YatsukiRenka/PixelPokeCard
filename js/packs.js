(function (root) {
    'use strict';

    const namespace = root.PixelPoke = root.PixelPoke || {};
    const RARITY_RANK = { C: 0, U: 1, R: 2, RR: 3, SR: 4, UR: 5 };

    const PACK_TYPES = Object.freeze({
        slim: {
            id: 'slim', name: '标准补充包', shortName: '标准补充包', subtitle: '5张装',
            cardCount: 5, category: 'slim', accentColor: '#71C9F8', secondaryColor: '#284C86',
            badgeText: '时间充能', emblem: '星',
            description: '每 30 秒充能一包，5 包保底 RR+，15 包保底 SR+，有机会开启神包。'
        },
        fat: {
            id: 'fat', name: '豪华补充包', shortName: '豪华补充包', subtitle: '25张装',
            cardCount: 25, category: 'fat', accentColor: '#EEAD64', secondaryColor: '#80502D',
            badgeText: '50 张里程碑', emblem: '箱',
            description: '累计抽取每满 50 张卡赠送一包，高密度稀有槽位与双重压轴保底。'
        },
        theme_flame: {
            id: 'theme_flame', name: '炽焰主题包', shortName: '炽焰', subtitle: '火 · 龙 · 岩石',
            cardCount: 5, category: 'theme', accentColor: '#F58D63', secondaryColor: '#823E46',
            badgeText: '属性精选', emblem: '焰', themeTypes: ['fire', 'dragon', 'rock'],
            description: '每张精灵卡有 65% 概率属于火、龙或岩石属性，末槽保底 R+。'
        },
        theme_ocean: {
            id: 'theme_ocean', name: '沧海主题包', shortName: '沧海', subtitle: '水 · 冰 · 电',
            cardCount: 5, category: 'theme', accentColor: '#72D9EB', secondaryColor: '#31568E',
            badgeText: '属性精选', emblem: '浪', themeTypes: ['water', 'ice', 'electric'],
            description: '每张精灵卡有 65% 概率属于水、冰或电属性，末槽保底 R+。'
        },
        theme_forest: {
            id: 'theme_forest', name: '森语主题包', shortName: '森语', subtitle: '草 · 虫 · 毒 · 飞行',
            cardCount: 5, category: 'theme', accentColor: '#A4D77A', secondaryColor: '#386653',
            badgeText: '属性精选', emblem: '叶', themeTypes: ['grass', 'bug', 'poison', 'flying'],
            description: '每张精灵卡有 65% 概率属于草、虫、毒或飞行属性，末槽保底 R+。'
        },
        theme_mystic: {
            id: 'theme_mystic', name: '秘境主题包', shortName: '秘境', subtitle: '超能 · 幽灵 · 妖精 · 恶',
            cardCount: 5, category: 'theme', accentColor: '#CCA4EF', secondaryColor: '#684689',
            badgeText: '属性精选', emblem: '月', themeTypes: ['psychic', 'ghost', 'fairy', 'dark'],
            description: '每张精灵卡有 65% 概率属于超能、幽灵、妖精或恶属性，末槽保底 R+。'
        },
        theme_iron: {
            id: 'theme_iron', name: '钢壁主题包', shortName: '钢壁', subtitle: '钢 · 地面 · 格斗 · 一般',
            cardCount: 5, category: 'theme', accentColor: '#B5CDDA', secondaryColor: '#586D8C',
            badgeText: '属性精选', emblem: '盾', themeTypes: ['steel', 'ground', 'fighting', 'normal'],
            description: '每张精灵卡有 65% 概率属于钢、地面、格斗或一般属性，末槽保底 R+。'
        },
        special_holo: {
            id: 'special_holo', name: '闪耀精选包', shortName: '闪耀', subtitle: '双稀有槽 · 5 张',
            cardCount: 5, category: 'special', accentColor: '#91E2D5', secondaryColor: '#3B6985',
            badgeText: 'RR+ 保底', emblem: '晶',
            description: '第 4 槽保底 R+，第 5 槽保底 RR+，捕捉精灵卡的全息光芒。'
        },
        special_alt: {
            id: 'special_alt', name: '异彩特选包', shortName: '异彩', subtitle: '异色精选 · 5 张',
            cardCount: 5, category: 'special', accentColor: '#F0AACD', secondaryColor: '#865082',
            badgeText: '异色 18%', emblem: '彩',
            description: '每张精灵卡有 18% 概率呈现异色，第 5 槽保底 R+。'
        },
        special_shiny: {
            id: 'special_shiny', name: '星耀特选包', shortName: '星耀', subtitle: '闪光精选 · 5 张',
            cardCount: 5, category: 'special', accentColor: '#F5DA88', secondaryColor: '#8B6B43',
            badgeText: '闪光 12%', emblem: '芒',
            description: '每张精灵卡有 12% 概率闪光，第 5 槽保底 R+。'
        },
        special_fullart: {
            id: 'special_fullart', name: '全图尊享包', shortName: '全图', subtitle: '高罕精选 · 5 张',
            cardCount: 5, category: 'special', accentColor: '#BCACF2', secondaryColor: '#584F92',
            badgeText: 'SR+ 保底', emblem: '画',
            description: '第 4 槽保底 RR+，第 5 槽以 SR 75% 与 UR 25% 呈现全图压轴。'
        },
        legend_gold_fat: {
            id: 'legend_gold_fat', name: '传说金耀豪华包', shortName: '传说金耀包', subtitle: '25张装 · 必出UR',
            cardCount: 25, category: 'special', accentColor: '#F4CF76', secondaryColor: '#91603C',
            badgeText: 'UR 必出', emblem: '冠',
            description: '25 张高密度精灵卡，第 25 槽必出 UR，亦有机会开启神包。'
        }
    });
    const PACK_ORDER = Object.freeze(Object.keys(PACK_TYPES));
    const CHARGE_CONFIG = Object.freeze({
        INITIAL_SLIM: 10, MAX_SLIM: 20, INTERVAL_MS: 30000, FAT_MILESTONE_CARDS: 50
    });

    const SLIM_LOW = [['C', 82], ['U', 18]];
    const SLIM_FOUR = [['U', 65], ['R', 22], ['RR', 8], ['SR', 4], ['UR', 1]];
    const SLIM_FIVE = [['U', 38], ['R', 36], ['RR', 15], ['SR', 8], ['UR', 3]];
    const SOFT_PITY = [['RR', 76], ['SR', 18], ['UR', 6]];
    const HARD_PITY = [['SR', 78], ['UR', 22]];
    const R_PLUS = [['R', 58], ['RR', 26], ['SR', 12], ['UR', 4]];
    const RR_PLUS = [['RR', 64], ['SR', 26], ['UR', 10]];
    const SR_PLUS = [['SR', 75], ['UR', 25]];
    const GOD_RR = [['RR', 50], ['SR', 35], ['UR', 15]];
    const FAT_LOW = [['C', 68], ['U', 26], ['R', 6]];
    const FAT_MID_HIT = [['R', 70], ['RR', 20], ['SR', 8], ['UR', 2]];
    const FAT_MID_LOW = [['U', 55], ['R', 45]];
    const FAT_HIGH = [['R', 55], ['RR', 30], ['SR', 11], ['UR', 4]];
    const FAT_FOUR = [['RR', 72], ['SR', 22], ['UR', 6]];
    const FAT_FIVE = [['RR', 45], ['SR', 40], ['UR', 15]];
    const SLIM_SLOTS = [SLIM_LOW, SLIM_LOW, SLIM_LOW, SLIM_FOUR, SLIM_FIVE];
    const FAT_SLOTS = [
        ...Array(15).fill(FAT_LOW), ...Array(3).fill(FAT_MID_HIT),
        ...Array(2).fill(FAT_MID_LOW), ...Array(3).fill(FAT_HIGH), FAT_FOUR, FAT_FIVE
    ];

    function requireCount(value, name) {
        if (!Number.isSafeInteger(value) || value < 0) {
            throw new RangeError(name + ' 必须是非负安全整数');
        }
    }

    function computeChargedSlim(state, nowMs) {
        requireCount(state.slimCount, 'slimCount');
        if (!Number.isFinite(state.lastChargeAt) || state.lastChargeAt < 0 ||
            !Number.isFinite(nowMs) || nowMs < 0) {
            throw new RangeError('充能时间必须是非负有限毫秒数');
        }
        const { MAX_SLIM, INTERVAL_MS } = CHARGE_CONFIG;
        const anchor = Math.min(state.lastChargeAt, nowMs);
        const elapsed = nowMs - anchor;
        const gained = Math.floor(elapsed / INTERVAL_MS);
        const slimCount = Math.min(MAX_SLIM, state.slimCount + gained);
        // 满仓不积存充能；时钟回拨从当前时间重新计时。
        const lastChargeAt = slimCount === MAX_SLIM ? nowMs : anchor + gained * INTERVAL_MS;
        return {
            slimCount, lastChargeAt,
            nextChargeInMs: slimCount === MAX_SLIM ? 0 : INTERVAL_MS - (nowMs - lastChargeAt)
        };
    }

    function resolveRng(deps) {
        if (deps.rng) return deps.rng;
        const PRNG = deps.PRNG || namespace.PRNG;
        if (!PRNG || typeof PRNG.createRng !== 'function' || typeof PRNG.randomSeed !== 'function') {
            throw new TypeError('开包需要 PRNG 或注入 rng');
        }
        return PRNG.createRng(PRNG.randomSeed());
    }

    function nextRoll(rng) {
        const value = rng.nextFloat();
        if (!Number.isFinite(value) || value < 0 || value >= 1) {
            throw new RangeError('随机数必须位于 [0, 1) 内');
        }
        return value;
    }

    function pickRarity(weights, rng) {
        const roll = nextRoll(rng) * 100;
        let cumulative = 0;
        for (const [rarity, weight] of weights) {
            cumulative += weight;
            if (roll < cumulative) return rarity;
        }
        throw new Error('卡包配率未覆盖随机数');
    }

    function buildSlots(packId, isGodPack, pityTriggered) {
        const isFat = PACK_TYPES[packId].cardCount === 25;
        let slots = (isFat ? FAT_SLOTS : SLIM_SLOTS).slice();
        if (isGodPack) {
            slots = slots.map((weights, index) => {
                if (!isFat) return GOD_RR;
                if (index >= 21) return SR_PLUS;
                return index >= 13 ? GOD_RR : weights;
            });
        }
        if (PACK_TYPES[packId].category === 'theme' || packId === 'special_alt' || packId === 'special_shiny') {
            slots[4] = R_PLUS;
        }
        if (packId === 'special_holo') {
            slots[3] = R_PLUS;
            slots[4] = RR_PLUS;
        }
        if (packId === 'special_fullart') {
            slots[3] = RR_PLUS;
            slots[4] = SR_PLUS;
        }
        if (packId === 'legend_gold_fat') slots[24] = [['UR', 100]];
        // 神包仍兑现标准补充包保底，避免第 15 包失去 SR+ 保证。
        if (pityTriggered === 'hard_sr') slots[4] = HARD_PITY;
        if (pityTriggered === 'soft_rr') slots[4] = SOFT_PITY;
        return slots;
    }

    function compareCards(a, b) {
        return RARITY_RANK[a.rarity] - RARITY_RANK[b.rarity] ||
            Number(a.isDualEasterEgg) - Number(b.isDualEasterEgg) ||
            Number(a.isShiny) - Number(b.isShiny) ||
            Number(a.isAltColor) - Number(b.isAltColor) || a.bst - b.bst;
    }

    function openPack(packId, pityState, deps = {}) {
        if (!Object.prototype.hasOwnProperty.call(PACK_TYPES, packId)) {
            throw new RangeError('未知卡包：' + packId);
        }
        requireCount(pityState.sinceRR, 'sinceRR');
        requireCount(pityState.sinceSR, 'sinceSR');
        const Generator = deps.Generator || namespace.Generator;
        if (!Generator || typeof Generator.findSeedMatching !== 'function' ||
            typeof Generator.generateFromSeed !== 'function') {
            throw new TypeError('开包需要 Generator.findSeedMatching 与 Generator.generateFromSeed');
        }
        const rng = resolveRng(deps);
        const packMeta = PACK_TYPES[packId];
        const godRate = packId === 'slim' ? 0.005 : packMeta.cardCount === 25 ? 0.008 : 0;
        const isGodPack = godRate > 0 && nextRoll(rng) < godRate;
        let pityTriggered = 'none';
        if (packId === 'slim' && pityState.sinceSR >= 14) pityTriggered = 'hard_sr';
        else if (packId === 'slim' && pityState.sinceRR >= 4) pityTriggered = 'soft_rr';
        const slots = buildSlots(packId, isGodPack, pityTriggered);
        const excludeSeeds = new Set();
        const cards = slots.map((weights, index) => {
            const rarity = pickRarity(weights, rng);
            // 用互补约束保持最终命中率，而非在自然概率上额外叠加。
            const themeHit = packMeta.themeTypes ? nextRoll(rng) < 0.65 : null;
            const altHit = packId === 'special_alt' ? nextRoll(rng) < 0.18 : null;
            const shinyHit = packId === 'special_shiny' ? nextRoll(rng) < 0.12 : null;
            const mustHaveEgg = isGodPack && (packMeta.cardCount === 5 ? index === 4 : index >= 23);
            const predicate = traits => {
                const matchesTheme = packMeta.themeTypes &&
                    (packMeta.themeTypes.includes(traits.primaryType) || packMeta.themeTypes.includes(traits.secondaryType));
                return traits.rarity === rarity &&
                    (themeHit === null || matchesTheme === themeHit) &&
                    (altHit === null || traits.isAltColor === altHit) &&
                    (shinyHit === null || traits.isShiny === shinyHit) &&
                    (!mustHaveEgg || traits.isAltColor || traits.isShiny);
            };
            const seed = Generator.findSeedMatching(predicate, { rng, excludeSeeds });
            excludeSeeds.add(seed);
            return Generator.generateFromSeed(seed);
        });
        cards.sort(compareCards);
        const highestRarity = cards[cards.length - 1].rarity;
        // 只有标准补充包推进或重置对应保底计数器。
        let nextPity = { sinceRR: pityState.sinceRR, sinceSR: pityState.sinceSR };
        if (packId === 'slim') {
            nextPity = {
                sinceRR: RARITY_RANK[highestRarity] >= RARITY_RANK.RR ? 0 : pityState.sinceRR + 1,
                sinceSR: RARITY_RANK[highestRarity] >= RARITY_RANK.SR ? 0 : pityState.sinceSR + 1
            };
        }
        return {
            packId, packMeta, cards, isGodPack, highestRarity,
            hasAltColor: cards.some(card => card.isAltColor),
            hasShiny: cards.some(card => card.isShiny),
            hasDualEgg: cards.some(card => card.isDualEasterEgg),
            pityTriggered, nextPity
        };
    }

    function achievement(id, title, description, rewardPackId, rewardCount, target, getCurrent) {
        return Object.freeze({
            id, title, description, rewardPackId, rewardCount,
            getProgress(stats) { return { current: getCurrent(stats), target }; },
            isMet(stats) { return getCurrent(stats) >= target; }
        });
    }

    // 收集进度使用 UserStats.totalCards；属性集合由统计模块维护去重。
    const ACHIEVEMENTS = Object.freeze([
        achievement('first_pack', '开包初体验', '开启首个补充包。', 'slim', 2, 1, stats => stats.totalPacks),
        achievement('packs_5', '渐入佳境', '累计开启 5 包。', 'theme_flame', 1, 5, stats => stats.totalPacks),
        achievement('packs_50', '开包达人', '累计开启 50 包。', 'fat', 2, 50, stats => stats.totalPacks),
        achievement('collect_5', '精灵小队', '累计收集 5 张精灵卡。', 'theme_ocean', 1, 5, stats => stats.totalCards),
        achievement('collect_30', '精灵集结', '累计收集 30 张精灵卡。', 'theme_forest', 1, 30, stats => stats.totalCards),
        achievement('types_6', '属性探索者', '精灵图鉴点亮 6 种属性。', 'theme_iron', 1, 6, stats => stats.discoveredTypes.length),
        achievement('types_12', '属性研究员', '精灵图鉴点亮 12 种属性。', 'theme_mystic', 1, 12, stats => stats.discoveredTypes.length),
        achievement('types_18', '全属性图鉴', '精灵图鉴点亮全部 18 种属性。', 'legend_gold_fat', 1, 18, stats => stats.discoveredTypes.length),
        achievement('first_rr', '双稀有邂逅', '首次获得 RR 精灵卡。', 'special_holo', 1, 1, stats => stats.rarityCounts.RR),
        achievement('first_sr', '全图珍藏', '首次获得 SR 精灵卡。', 'special_fullart', 1, 1, stats => stats.rarityCounts.SR),
        achievement('first_ur', '金耀传说', '首次获得 UR 精灵卡。', 'legend_gold_fat', 1, 1, stats => stats.rarityCounts.UR),
        achievement('first_alt', '异彩相逢', '首次获得异色精灵卡。', 'special_alt', 1, 1, stats => stats.altColorCount),
        achievement('first_shiny', '星光初现', '首次获得闪光精灵卡。', 'special_shiny', 1, 1, stats => stats.shinyCount),
        achievement('dual_or_god', '奇迹之刻', '获得双耀精灵卡或开启神包。', 'legend_gold_fat', 1, 1, stats => stats.dualEasterEggCount + stats.godPackCount),
        achievement('bst_600', '天赋卓绝', '获得种族值总和至少 600 的精灵卡。', 'fat', 1, 600, stats => stats.bestBstCard === null ? 0 : stats.bestBstCard.bst)
    ]);

    function evaluateAchievements(stats, unlockedIds) {
        const unlocked = new Set(unlockedIds);
        return ACHIEVEMENTS.filter(item => !unlocked.has(item.id) && item.isMet(stats));
    }

    const Packs = { PACK_TYPES, PACK_ORDER, ACHIEVEMENTS, CHARGE_CONFIG, computeChargedSlim, openPack, evaluateAchievements };
    namespace.Packs = Packs;
    if (typeof module !== 'undefined' && module.exports) module.exports = Packs;
})(globalThis);
