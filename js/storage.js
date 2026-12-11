(function (root) {
    'use strict';

    const PixelPoke = root.PixelPoke = root.PixelPoke || {};
    const COLLECTION_KEY = 'pixelmon_v1_collection';
    const STATE_KEY = 'pixelmon_v1_state';
    const MAX_COLLECTION = 200;
    const RARITIES = ['C', 'U', 'R', 'RR', 'SR', 'UR'];
    const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
    const TIER_COUNTS = ['pseudoCount', 'legendaryCount', 'mythicalCount'];
    const TIER_LABELS = { normal: null, pseudo: '准传说', legendary: '传说', mythical: '幻兽' };
    const TYPES = [
        'normal', 'fire', 'water', 'grass', 'electric', 'ice',
        'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug',
        'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'
    ];
    const PACK_NAMES = {
        slim: '标准补充包', fat: '豪华补充包', theme_flame: '炽焰包',
        theme_ocean: '沧海包', theme_forest: '森语包', theme_mystic: '秘境包',
        theme_iron: '钢壁包', special_holo: '闪耀包', special_alt: '异彩包',
        special_shiny: '星耀包', special_fullart: '全图包', legend_gold_fat: '传说金耀豪华包'
    };

    function copy(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function zeroCounts(keys) {
        return Object.fromEntries(keys.map(function (key) { return [key, 0]; }));
    }

    function initialState() {
        return {
            totalCards: 0, totalPacks: 0, packsByType: zeroCounts(Object.keys(PACK_NAMES)),
            rarityCounts: zeroCounts(RARITIES),
            altColorCount: 0, shinyCount: 0, dualEasterEggCount: 0, godPackCount: 0,
            pseudoCount: 0, legendaryCount: 0, mythicalCount: 0,
            discoveredTypes: [], bestBstCard: null, bestStatCard: null,
            pity: { sinceRR: 0, sinceSR: 0 }, fatMilestoneProgress: 0,
            charge: { slimCount: 10, lastChargeAt: Date.now() },
            inventory: zeroCounts(Object.keys(PACK_NAMES).filter(function (id) { return id !== 'slim'; })),
            unlockedAchievements: [], muted: true, theme: 'dark'
        };
    }

    function isObject(value) {
        return value !== null && typeof value === 'object' && !Array.isArray(value);
    }

    function isCount(value) {
        return Number.isSafeInteger(value) && value >= 0;
    }

    function validCounts(value, keys) {
        return isObject(value) && keys.every(function (key) { return isCount(value[key]); });
    }

    function uniqueStrings(value) {
        return Array.isArray(value) && value.every(function (item) { return typeof item === 'string'; })
            && new Set(value).size === value.length;
    }

    function validBest(value, stat) {
        if (value === null) return true;
        if (!isObject(value) || typeof value.id !== 'string' || typeof value.name !== 'string'
            || !RARITIES.includes(value.rarity)) return false;
        return stat ? STAT_KEYS.includes(value.statKey) && isCount(value.statValue) : isCount(value.bst);
    }

    function validState(value) {
        const counts = ['totalCards', 'totalPacks', 'altColorCount', 'shinyCount', 'dualEasterEggCount', 'godPackCount'];
        const inventoryKeys = Object.keys(PACK_NAMES).filter(function (id) { return id !== 'slim'; });
        return isObject(value) && counts.every(function (key) { return isCount(value[key]); })
            && TIER_COUNTS.every(function (key) { return value[key] === undefined || isCount(value[key]); })
            && validCounts(value.packsByType, Object.keys(PACK_NAMES))
            && validCounts(value.rarityCounts, RARITIES) && validCounts(value.inventory, inventoryKeys)
            && validCounts(value.pity, ['sinceRR', 'sinceSR'])
            && isCount(value.fatMilestoneProgress) && value.fatMilestoneProgress < 50
            && isObject(value.charge) && isCount(value.charge.slimCount)
            && Number.isFinite(value.charge.lastChargeAt) && value.charge.lastChargeAt >= 0
            && uniqueStrings(value.discoveredTypes) && value.discoveredTypes.every(function (type) { return TYPES.includes(type); })
            && uniqueStrings(value.unlockedAchievements) && typeof value.muted === 'boolean'
            && (value.theme === undefined || value.theme === 'dark' || value.theme === 'light')
            && validBest(value.bestBstCard, false) && validBest(value.bestStatCard, true)
            && (value.lastNameCardId === undefined || value.lastNameCardId === null || typeof value.lastNameCardId === 'string');
    }

    function validEntry(entry) {
        if (!isObject(entry) || typeof entry.id !== 'string' || !isCount(entry.seed) || entry.seed > 0xffffffff
            || !(entry.sourceName === null || typeof entry.sourceName === 'string')
            || !Number.isFinite(entry.savedAt) || entry.savedAt < 0 || !isObject(entry.snapshot)) return false;
        const card = entry.snapshot;
        return typeof card.name === 'string' && typeof card.category === 'string'
            && RARITIES.includes(card.rarity) && TYPES.includes(card.primaryType)
            && (card.secondaryType === null || TYPES.includes(card.secondaryType))
            && typeof card.isAltColor === 'boolean' && typeof card.isShiny === 'boolean'
            && typeof card.isDualEasterEgg === 'boolean' && isCount(card.bst)
            && ((card.speciesTier === undefined && card.speciesTierLabel === undefined)
                || (Object.hasOwn(TIER_LABELS, card.speciesTier) && card.speciesTierLabel === TIER_LABELS[card.speciesTier]))
            && typeof card.archetype === 'string' && isObject(card.palette);
    }

    function validCollection(value) {
        return Array.isArray(value) && value.length <= MAX_COLLECTION && value.every(validEntry)
            && new Set(value.map(function (entry) { return entry.id; })).size === value.length;
    }

    function createStore(customBackend) {
        const memory = new Map();
        let backend;
        let persistent = false;
        let lastError = null;

        function storageFailed(error) {
            if (error.name !== 'SecurityError' && error.name !== 'QuotaExceededError') throw error;
            persistent = false;
            lastError = error.name + '：本地存储不可用，当前数据保存在内存中。';
        }

        try {
            backend = customBackend === undefined ? root.localStorage : customBackend;
        } catch (error) {
            storageFailed(error);
        }
        if (backend) {
            persistent = true;
            [COLLECTION_KEY, STATE_KEY].forEach(function (key) {
                try {
                    const value = backend.getItem(key);
                    if (value !== null) memory.set(key, value);
                } catch (error) {
                    storageFailed(error);
                }
            });
            if (persistent) {
                try {
                    backend.setItem('pixelmon_v1_probe', '1');
                    backend.removeItem('pixelmon_v1_probe');
                } catch (error) {
                    storageFailed(error);
                }
            }
        } else if (lastError === null) {
            lastError = '当前环境不支持本地存储，当前数据保存在内存中。';
        }

        function read(key, fallback, validate) {
            if (!memory.has(key)) return fallback;
            let value;
            try {
                value = JSON.parse(memory.get(key));
            } catch (error) {
                if (!(error instanceof SyntaxError)) throw error;
                persistent = false;
                lastError = key + '：保存数据无法解析，已切换内存存储；原数据未覆盖。';
                return fallback;
            }
            if (validate(value)) return value;
            persistent = false;
            lastError = key + '：保存数据格式无效，已切换内存存储；原数据未覆盖。';
            return fallback;
        }

        let collection = read(COLLECTION_KEY, [], validCollection);
        let state = read(STATE_KEY, initialState(), validState);
        TIER_COUNTS.forEach(function (key) { if (state[key] === undefined) state[key] = 0; });
        collection.forEach(function (entry) {
            if (entry.snapshot.speciesTier !== undefined) return;
            entry.snapshot.speciesTier = 'normal';
            entry.snapshot.speciesTierLabel = null;
        });
        if (state.theme === undefined) state.theme = 'dark';
        let lastNameCardId = state.lastNameCardId === undefined ? null : state.lastNameCardId;
        delete state.lastNameCardId;

        function write(key, value) {
            const serialized = JSON.stringify(value);
            memory.set(key, serialized);
            if (!persistent) return;
            try {
                backend.setItem(key, serialized);
            } catch (error) {
                storageFailed(error);
            }
        }

        function saveState() {
            write(STATE_KEY, Object.assign({}, state, { lastNameCardId: lastNameCardId }));
        }

        function getState() {
            return copy(state);
        }

        function getStats() {
            return Object.assign(getState(), { collectionCount: collection.length });
        }

        function removeCollected(id) {
            const index = collection.findIndex(function (entry) { return entry.id === id; });
            if (index === -1) return false;
            collection.splice(index, 1);
            write(COLLECTION_KEY, collection);
            return true;
        }

        function toggleCollect(card) {
            if (removeCollected(card.id)) return { collected: false, count: collection.length, evictedId: null };
            const snapshotKeys = ['name', 'category', 'rarity', 'speciesTier', 'speciesTierLabel', 'primaryType', 'secondaryType',
                'isAltColor', 'isShiny', 'isDualEasterEgg', 'bst', 'archetype', 'palette'];
            const snapshot = Object.fromEntries(snapshotKeys.map(function (key) { return [key, card[key]]; }));
            collection.unshift({ id: card.id, seed: card.seed, sourceName: card.sourceName,
                savedAt: Date.now(), snapshot: copy(snapshot) });
            const evicted = collection.length > MAX_COLLECTION ? collection.pop() : null;
            write(COLLECTION_KEY, collection);
            return { collected: true, count: collection.length, evictedId: evicted ? evicted.id : null };
        }

        function syncSlimCharge(nowMs, computeFn) {
            const compute = computeFn || (PixelPoke.Packs && PixelPoke.Packs.computeChargedSlim);
            if (typeof compute !== 'function') throw new TypeError('需要提供 computeChargedSlim。');
            const before = state.charge;
            const charged = compute({ slimCount: Math.min(before.slimCount, 20), lastChargeAt: before.lastChargeAt }, nowMs);
            if (before.slimCount < 20 && (charged.slimCount !== before.slimCount || charged.lastChargeAt !== before.lastChargeAt)) {
                state.charge = { slimCount: charged.slimCount, lastChargeAt: charged.lastChargeAt };
                saveState();
            }
            return Object.assign({}, charged, state.charge);
        }

        function consumePack(packId, nowMs, computeFn) {
            if (packId === 'slim') {
                syncSlimCharge(nowMs, computeFn);
                if (state.charge.slimCount === 0) return { ok: false, reason: '标准补充包不足' };
                const before = state.charge.slimCount;
                state.charge.slimCount -= 1;
                if (before === 20) state.charge.lastChargeAt = nowMs;
            } else {
                if (!Object.hasOwn(state.inventory, packId)) return { ok: false, reason: '未知卡包' };
                if (state.inventory[packId] === 0) return { ok: false, reason: '卡包库存不足' };
                state.inventory[packId] -= 1;
            }
            saveState();
            return { ok: true };
        }

        function recordCard(card) {
            state.totalCards += 1;
            state.rarityCounts[card.rarity] += 1;
            if (card.speciesTier === 'pseudo') state.pseudoCount += 1;
            if (card.speciesTier === 'legendary') state.legendaryCount += 1;
            if (card.speciesTier === 'mythical') state.mythicalCount += 1;
            if (card.isAltColor) state.altColorCount += 1;
            if (card.isShiny) state.shinyCount += 1;
            if (card.isDualEasterEgg) state.dualEasterEggCount += 1;
            [card.primaryType, card.secondaryType].forEach(function (type) {
                if (type !== null && !state.discoveredTypes.includes(type)) state.discoveredTypes.push(type);
            });
            if (state.bestBstCard === null || card.bst > state.bestBstCard.bst) {
                state.bestBstCard = { id: card.id, name: card.name, bst: card.bst, rarity: card.rarity };
            }
            STAT_KEYS.forEach(function (key) {
                if (state.bestStatCard !== null && card.finalStats[key] <= state.bestStatCard.statValue) return;
                state.bestStatCard = { id: card.id, name: card.name, statKey: key, statValue: card.finalStats[key], rarity: card.rarity };
            });
        }

        function advanceMilestone(count) {
            const progress = state.fatMilestoneProgress + count;
            const earnedFatPacks = Math.floor(progress / 50);
            state.fatMilestoneProgress = progress % 50;
            state.inventory.fat += earnedFatPacks;
            return earnedFatPacks;
        }

        function recordPackOpen(packResult, nowMs) {
            state.totalPacks += 1;
            state.packsByType[packResult.packId] += 1;
            packResult.cards.forEach(recordCard);
            if (packResult.isGodPack) state.godPackCount += 1;
            state.pity = { sinceRR: packResult.nextPity.sinceRR, sinceSR: packResult.nextPity.sinceSR };
            lastNameCardId = null;
            const earnedFatPacks = advanceMilestone(packResult.cards.length);
            saveState();
            return { stats: getStats(), earnedFatPacks: earnedFatPacks };
        }

        function recordSingleCard(card, mode) {
            if ((mode !== 'random' && mode !== 'name') || (mode === 'name' && lastNameCardId === card.id)) {
                return { stats: getStats(), earnedFatPacks: 0 };
            }
            recordCard(card);
            lastNameCardId = mode === 'name' ? card.id : null;
            const earnedFatPacks = advanceMilestone(1);
            saveState();
            return { stats: getStats(), earnedFatPacks: earnedFatPacks };
        }

        function grantAchievements(newlyUnlocked) {
            newlyUnlocked.forEach(function (achievement) {
                if (state.unlockedAchievements.includes(achievement.id)) return;
                state.unlockedAchievements.push(achievement.id);
                if (achievement.rewardPackId === 'slim') state.charge.slimCount += achievement.rewardCount;
                else state.inventory[achievement.rewardPackId] += achievement.rewardCount;
            });
            saveState();
            return getState();
        }

        function setMuted(muted) {
            state.muted = Boolean(muted);
            saveState();
            return state.muted;
        }

        function setTheme(theme) {
            if (theme !== 'dark' && theme !== 'light') throw new RangeError("Theme must be 'dark' or 'light'");
            state.theme = theme;
            saveState();
            return state.theme;
        }

        function resetAll() {
            collection = [];
            state = initialState();
            lastNameCardId = null;
            write(COLLECTION_KEY, collection);
            saveState();
            return getState();
        }

        return {
            getCollection: function () { return copy(collection); },
            isCollected: function (id) { return collection.some(function (entry) { return entry.id === id; }); },
            toggleCollect: toggleCollect, removeCollected: removeCollected, getState: getState, getStats: getStats,
            syncSlimCharge: syncSlimCharge, consumePack: consumePack, recordPackOpen: recordPackOpen,
            recordSingleCard: recordSingleCard, grantAchievements: grantAchievements,
            setMuted: setMuted, isMuted: function () { return state.muted; },
            getTheme: function () { return state.theme; }, setTheme: setTheme,
            isPersistent: function () { return persistent; }, getLastError: function () { return lastError; },
            buildTextReport: buildTextReport, resetAll: resetAll
        };
    }

    function buildTextReport(stats, collectionCount = stats.collectionCount, unlockedCount = stats.unlockedAchievements.length, totalAchievements = 15) {
        const highCount = stats.rarityCounts.RR + stats.rarityCounts.SR + stats.rarityCounts.UR;
        const highRate = stats.totalCards === 0 ? '0.0' : (highCount / stats.totalCards * 100).toFixed(1);
        const packs = Object.keys(PACK_NAMES).filter(function (id) { return stats.packsByType[id] > 0; })
            .map(function (id) { return PACK_NAMES[id] + ' ' + stats.packsByType[id]; }).join(' / ');
        const lines = [
            '像素精灵卡牌 · 欧气战报',
            '开包 ' + stats.totalPacks + ' 包 · 抽卡 ' + stats.totalCards + ' 张 · 收藏 ' + collectionCount + ' 只精灵',
            RARITIES.map(function (rarity) { return rarity + ' ' + stats.rarityCounts[rarity]; }).join(' / '),
            'RR+ 出货率 ' + highRate + '% · 神包 ' + stats.godPackCount,
            '异色 ' + stats.altColorCount + ' · 闪光 ' + stats.shinyCount + ' · 双耀 ' + stats.dualEasterEggCount,
            '准传说 ' + stats.pseudoCount + ' / 传说 ' + stats.legendaryCount + ' / 幻兽 ' + stats.mythicalCount,
            '属性图鉴 ' + stats.discoveredTypes.length + '/18 · 成就 ' + unlockedCount + '/' + totalAchievements
        ];
        if (packs) lines.push('卡包：' + packs);
        if (stats.bestBstCard) lines.push('最高种族值：' + stats.bestBstCard.name + ' ' + stats.bestBstCard.bst + '（' + stats.bestBstCard.rarity + '）');
        if (stats.bestStatCard) {
            const statNames = { hp: '体力', atk: '攻击', def: '防御', spa: '特攻', spd: '特防', spe: '速度' };
            lines.push('最高能力：' + stats.bestStatCard.name + ' ' + statNames[stats.bestStatCard.statKey] + ' ' + stats.bestStatCard.statValue);
        }
        return lines.join('\n');
    }

    const Storage = Object.assign({ createStore: createStore }, createStore());
    PixelPoke.Storage = Storage;
    if (typeof module !== 'undefined' && module.exports) module.exports = Storage;
})(globalThis);
