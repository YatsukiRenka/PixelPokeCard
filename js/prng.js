(function (root) {
    'use strict';

    const namespace = root.PixelPoke = root.PixelPoke || {};
    const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    const UINT32_SIZE = 0x100000000;

    function requireSeed(seed) {
        if (!Number.isInteger(seed) || seed < 0 || seed >= UINT32_SIZE) {
            throw new RangeError('精灵种子必须是 32 位无符号整数');
        }
        return seed >>> 0;
    }

    function mix32(value) {
        let hash = value >>> 0;
        hash = Math.imul(hash ^ (hash >>> 16), 0x85EBCA6B);
        hash = Math.imul(hash ^ (hash >>> 13), 0xC2B2AE35);
        return (hash ^ (hash >>> 16)) >>> 0;
    }

    function createRng(seed) {
        const initialSeed = requireSeed(seed);
        let state = initialSeed;

        function nextUint32() {
            state = (state + 0x6D2B79F5) >>> 0;
            let value = Math.imul(state ^ (state >>> 15), state | 1);
            value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
            return (value ^ (value >>> 14)) >>> 0;
        }

        function nextFloat() {
            return nextUint32() / UINT32_SIZE;
        }

        // 两端均包含；拒绝采样避免取模偏差。
        function nextInt(min, max) {
            const span = max - min + 1;
            if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) ||
                span < 1 || span > UINT32_SIZE) {
                throw new RangeError('随机整数区间必须有效且跨度不超过 2^32');
            }
            const limit = UINT32_SIZE - (UINT32_SIZE % span);
            let value = nextUint32();
            while (value >= limit) value = nextUint32();
            return min + (value % span);
        }

        function chance(probability) {
            if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
                throw new RangeError('精灵抽样概率必须位于 [0, 1]');
            }
            return nextFloat() < probability;
        }

        function pick(items) {
            if (!Array.isArray(items) || items.length === 0) {
                throw new RangeError('精灵抽样池不能为空');
            }
            return items[nextInt(0, items.length - 1)];
        }

        // entries: [{ value, weight }]，返回被选中的 value。
        function weightedPick(entries) {
            if (!Array.isArray(entries) || entries.length === 0) {
                throw new RangeError('精灵权重池不能为空');
            }
            let total = 0;
            for (const entry of entries) {
                if (!Number.isFinite(entry.weight) || entry.weight < 0) {
                    throw new RangeError('精灵抽样权重必须是非负有限数');
                }
                total += entry.weight;
            }
            if (!Number.isFinite(total) || total <= 0) {
                throw new RangeError('精灵抽样总权重必须大于零且有限');
            }
            const target = nextFloat() * total;
            let cumulative = 0;
            for (const entry of entries) {
                cumulative += entry.weight;
                if (target < cumulative) return entry.value;
            }
            throw new Error('精灵权重抽样失败');
        }

        function shuffle(items) {
            const result = items.slice();
            for (let index = result.length - 1; index > 0; index -= 1) {
                const other = nextInt(0, index);
                [result[index], result[other]] = [result[other], result[index]];
            }
            return result;
        }

        function fork(saltUint32) {
            return createRng(mix32(initialSeed ^ requireSeed(saltUint32)));
        }

        return { nextUint32, nextFloat, next: nextFloat, nextInt, chance, pick, weightedPick, shuffle, fork };
    }

    function checksum8(seed) {
        const value = requireSeed(seed);
        const h1 = Math.imul((value ^ 0xA5A5A5A5) >>> 0, 0x45D9F3B) >>> 0;
        const h2 = Math.imul((h1 ^ (h1 >>> 16)) >>> 0, 0x45D9F3B) >>> 0;
        return ((h2 ^ (h2 >>> 16)) & 0xFF) >>> 0;
    }

    function encodeId(seed) {
        // 40 位打包值仍小于 Number 的精确整数上限。
        let packed = requireSeed(seed) * 256 + checksum8(seed);
        let body = '';
        for (let index = 0; index < 8; index += 1) {
            body = ALPHABET[packed % 32] + body;
            packed = Math.floor(packed / 32);
        }
        return 'NO.' + body.slice(0, 4) + '-' + body.slice(4);
    }

    function decodeId(rawInput) {
        if (typeof rawInput !== 'string') {
            return { valid: false, errorCode: 'FORMAT', message: '精灵编号格式不正确' };
        }
        const input = rawInput.trim().toUpperCase();
        if (input.length === 0) {
            return { valid: false, errorCode: 'EMPTY', message: '请输入精灵编号' };
        }
        const match = /^(?:NO\.)?([0123456789ABCDEFGHJKMNPQRSTVWXYZ]{4})-([0123456789ABCDEFGHJKMNPQRSTVWXYZ]{4})$|^([0123456789ABCDEFGHJKMNPQRSTVWXYZ]{8})$/.exec(input);
        if (!match) {
            return { valid: false, errorCode: 'FORMAT', message: '精灵编号应为 NO.XXXX-XXXX' };
        }
        const body = match[3] || match[1] + match[2];
        let packed = 0;
        for (const character of body) packed = packed * 32 + ALPHABET.indexOf(character);
        const seed = Math.floor(packed / 256);
        if (packed % 256 !== checksum8(seed)) {
            return { valid: false, errorCode: 'CHECKSUM', message: '精灵编号校验失败，请检查输入' };
        }
        return { valid: true, seed, canonicalId: encodeId(seed) };
    }

    function hashNameToSeed(rawName) {
        if (typeof rawName !== 'string') throw new TypeError('精灵姓名必须是文字');
        const name = rawName.trim().normalize('NFC');
        if (name.length === 0) throw new RangeError('精灵姓名不能为空');
        if (Array.from(name).length > 32) throw new RangeError('精灵姓名最多 32 个字符');
        let hash = 0x811C9DC5;
        for (const byte of new TextEncoder().encode(name)) {
            hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
        }
        return mix32(hash);
    }

    function randomSeed() {
        if (root.crypto && typeof root.crypto.getRandomValues === 'function') {
            return root.crypto.getRandomValues(new Uint32Array(1))[0];
        }
        return Math.floor(Math.random() * UINT32_SIZE);
    }

    const api = { ALPHABET, createRng, randomSeed, checksum8, encodeId, decodeId, hashNameToSeed };
    namespace.PRNG = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
