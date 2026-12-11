(function (root) {
    'use strict';

    const EXPORT_WIDTH = 1824;
    const EXPORT_HEIGHT = 1296;
    const CARD_WIDTH = 840;
    const CARD_HEIGHT = 1200;
    const STATS_WIDTH = 1080;
    const STATS_HEIGHT = 720;
    const FONT = '"Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", sans-serif';
    const MONO = 'Consolas, "Cascadia Mono", monospace';
    const TYPE_INFO = {
        normal: ['一般', '#5C5E54', '#FFFFFF'], fire: ['火', '#C23B1A', '#FFFFFF'],
        water: ['水', '#1D63B8', '#FFFFFF'], grass: ['草', '#2D7A32', '#FFFFFF'],
        electric: ['电', '#F2C94C', '#141B24'], ice: ['冰', '#7DD3DB', '#141B24'],
        fighting: ['格斗', '#9E2A2B', '#FFFFFF'], poison: ['毒', '#7E349D', '#FFFFFF'],
        ground: ['地面', '#C9A255', '#141B24'], flying: ['飞行', '#5264B8', '#FFFFFF'],
        psychic: ['超能力', '#C22762', '#FFFFFF'], bug: ['虫', '#5B7316', '#FFFFFF'],
        rock: ['岩石', '#7A6332', '#FFFFFF'], ghost: ['幽灵', '#523B7A', '#FFFFFF'],
        dragon: ['龙', '#4338CA', '#FFFFFF'], dark: ['恶', '#3B312B', '#FFFFFF'],
        steel: ['钢', '#4D5E6B', '#FFFFFF'], fairy: ['妖精', '#E892B3', '#141B24']
    };
    const RARITY_ORDER = ['C', 'U', 'R', 'RR', 'SR', 'UR'];
    const RARITY_BAR_COLORS = { C: '#94A3B8', U: '#38BDF8', R: '#2563EB', RR: '#FACC15', SR: '#F97316',
        UR: ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#22D3EE', '#A855F7'] };
    const TIER_BADGES = {
        pseudo: { background: '#233044', border: '#CBD5E1', ink: '#F1F5F9', core: '#FDE047',
            pixels: ['0000011111100000', '0001111111111000', '0011111111111100', '0111111111111110',
                '0111111111111110', '1111111221111111', '1111112222111111', '1111122222211111',
                '1111122222211111', '1111112222111111', '1111111221111111', '0111111111111110',
                '0111111111111110', '0011111111111100', '0001111111111000', '0000011111100000'] },
        legendary: { background: '#5C111E', border: '#FACC15', ink: '#FEF08A', core: '#FACC15',
            pixels: ['1000000110000001', '1100001221000011', '1110001221000111', '1111001221001111',
                '0111101221011110', '0011112222111100', '0001112222111000', '0000112222110000',
                '0000012222100000', '0000001221000000', '0000011221100000', '0000111221110000',
                '0001111221111000', '0011101221011100', '0111001221001110', '0000001111000000'] },
        mythical: { background: '#3B125E', border: '#E879F9', ink: '#FAE8FF', core: '#7DD3FC',
            pixels: ['0000000110000000', '0000001221000000', '0000001221000000', '0000001221000000',
                '0000011221100000', '0000111221110000', '0111112222111110', '1122222222222211',
                '1122222222222211', '0111112222111110', '0000111221110000', '0000011221100000',
                '0000001221000000', '0000001221000000', '0000001221000000', '0000000110000000'] }
    };
    const FRAMES = {
        C: { outer: '#94A3B8', frame: '#CBD5E1', inner: '#E2E8F0', paper: '#F8FAFC', texture: '#EEF2F6',
            panel: '#FFFFFF', border: '#CBD5E1', ink: '#141B24', muted: '#475569', badge: '#94A3B8', badgeBorder: '#CBD5E1', badgeInk: '#121A2D' },
        U: { outer: '#38BDF8', frame: '#7DD3FC', inner: '#E0F2FE', paper: '#EFF5F8', texture: '#E3EDF2',
            panel: '#FFFFFF', border: '#8DAEC0', ink: '#141B24', muted: '#3F5566', badge: '#38BDF8', badgeBorder: '#7DD3FC', badgeInk: '#121A2D' },
        R: { outer: '#1E3A8A', frame: '#2563EB', inner: '#DBEAFE', paper: '#EDF4FF', texture: '#E1E8F2',
            panel: 'rgba(255,255,255,0.94)', border: '#64748B', ink: '#141B24', muted: '#475569', badge: '#2563EB', badgeBorder: '#1E3A8A', badgeInk: '#FFFFFF' },
        RR: { outer: '#EAB308', frame: '#FACC15', inner: '#FEF08A', paper: '#121A2D', texture: '#1B2640',
            panel: '#1B2640', border: '#EAB308', ink: '#F8FAFC', muted: '#CBD5E1', badge: '#FACC15', badgeBorder: '#EAB308', badgeInk: '#422006', dark: true },
        SR: { outer: '#EA580C', frame: '#F97316', inner: '#FB923C', paper: '#0B101C', texture: '#21294A',
            panel: 'rgba(10, 15, 28, 0.86)', border: '#F97316', ink: '#F8FAFC', muted: '#CBD5E1', badge: '#F97316', badgeBorder: '#EA580C', badgeInk: '#431407', dark: true },
        UR: { outer: '#714604', frame: '#CA8A04', inner: '#FDE047', paper: '#F2CE5B', texture: '#E5BC3E',
            panel: 'rgba(255,250,232,0.95)', border: '#B47B08', ink: '#271804', muted: '#6B4509', badge: '#18181B', badgeBorder: '#A855F7', badgeInk: '#FFFFFF' }
    };
    const STAT_LABELS = { hp: 'HP', atk: '攻击', def: '防御', spa: '特攻', spd: '特防', spe: '速度' };
    const PACK_NAMES = {
        slim: '标准补充包', fat: '豪华补充包', theme_flame: '炽焰主题包', theme_ocean: '沧海主题包',
        theme_forest: '森语主题包', theme_mystic: '秘境主题包', theme_iron: '钢壁主题包',
        special_holo: '闪耀精选包', special_alt: '异彩特选包', special_shiny: '星耀特选包',
        special_fullart: '全图尊享包', legend_gold_fat: '传说金耀豪华包'
    };

    function mulberry32(seed) {
        let state = seed >>> 0;
        return function () {
            state = (state + 0x6D2B79F5) >>> 0;
            let value = Math.imul(state ^ (state >>> 15), state | 1);
            value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
    }

    function spriteAPI() {
        if (root.PixelPoke && root.PixelPoke.Sprite) return root.PixelPoke.Sprite;
        if (typeof module !== 'undefined' && module.exports) return require('./pixel-sprite.js');
        throw new Error('PixelPoke.Sprite must be loaded before exporting cards');
    }

    function createCanvas(width, height, options) {
        let canvas;
        if (options && options.createCanvas) canvas = options.createCanvas(width, height);
        else if (root.document) canvas = root.document.createElement('canvas');
        else throw new Error('Canvas export requires a browser or options.createCanvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context is unavailable');
        ctx.imageSmoothingEnabled = false;
        ctx.textBaseline = 'middle';
        return { canvas, ctx };
    }

    function rect(ctx, x, y, w, h, color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
    }

    function stepRect(ctx, x, y, w, h, color, cut) {
        cut = cut === undefined ? 4 : cut;
        rect(ctx, x + cut, y, w - cut * 2, h, color);
        rect(ctx, x, y + cut, w, h - cut * 2, color);
    }

    function text(ctx, value, x, y, width, size, color, options) {
        options = options || {};
        const weight = options.weight || 600;
        const family = options.mono ? MONO : FONT;
        const minSize = options.minSize || Math.min(size, 16);
        let content = String(value);
        let fontSize = size;
        ctx.font = weight + ' ' + fontSize + 'px ' + family;
        while (ctx.measureText(content).width > width && fontSize > minSize) {
            fontSize--;
            ctx.font = weight + ' ' + fontSize + 'px ' + family;
        }
        if (ctx.measureText(content).width > width) {
            const characters = Array.from(content);
            while (characters.length && ctx.measureText(characters.join('') + '…').width > width) characters.pop();
            content = characters.join('') + '…';
        }
        ctx.fillStyle = color;
        ctx.textAlign = options.align || 'left';
        ctx.fillText(content, x, y);
    }

    function badge(ctx, label, x, y, w, h, background, border, ink, size) {
        stepRect(ctx, x, y, w, h, border, 2);
        rect(ctx, x + 2, y + 2, w - 4, h - 4, background);
        rect(ctx, x + 4, y + 2, w - 8, 2, 'rgba(255,255,255,0.25)');
        text(ctx, label, x + w / 2, y + h / 2, w - 12, size || 22, ink, { align: 'center', weight: 700 });
    }

    function typeBadge(ctx, type, x, y, w, h, label, size) {
        const info = TYPE_INFO[type];
        badge(ctx, label || info[0], x, y, w, h, info[1], 'rgba(20,27,36,0.45)', info[2], size || 22);
    }

    function panel(ctx, x, y, w, h, style) {
        stepRect(ctx, x, y, w, h, style.border, 2);
        rect(ctx, x + 2, y + 2, w - 4, h - 4, style.panel);
    }

    function cross(ctx, x, y, radius, color) {
        rect(ctx, x - radius, y - 2, radius * 2 + 4, 4, color);
        rect(ctx, x - 2, y - radius, 4, radius * 2 + 4, color);
        rect(ctx, x, y, 2, 2, '#FFFBE8');
    }

    function corner(ctx, x, y, directionX, directionY, color, length) {
        rect(ctx, directionX < 0 ? x - length : x, y, length, 4, color);
        rect(ctx, x, directionY < 0 ? y - length : y, 4, length, color);
    }

    function drawFrame(ctx, card, bundle, x, y) {
        const style = FRAMES[card.rarity];
        if (card.rarity === 'SR') {
            stepRect(ctx, x, y, CARD_WIDTH, CARD_HEIGHT, style.outer, 8);
            stepRect(ctx, x + 4, y + 4, CARD_WIDTH - 8, CARD_HEIGHT - 8, style.frame, 8);
            spriteAPI().drawBufferToContext(ctx, bundle.fullArtBackdrop, x + 8, y + 8, 4);
        } else {
            stepRect(ctx, x, y, CARD_WIDTH, CARD_HEIGHT, style.outer, 8);
            stepRect(ctx, x + 4, y + 4, CARD_WIDTH - 8, CARD_HEIGHT - 8, style.frame, 8);
            stepRect(ctx, x + 8, y + 8, CARD_WIDTH - 16, CARD_HEIGHT - 16, style.inner, 8);
            stepRect(ctx, x + 12, y + 12, CARD_WIDTH - 24, CARD_HEIGHT - 24, style.paper, 8);
            if (card.rarity === 'C') {
                for (let row = 24; row < 1176; row += 8) rect(ctx, x + 24, y + row, 792, 1, '#EEF2F6');
                for (let column = 24; column < 816; column += 8) rect(ctx, x + column, y + 24, 1, 1152, '#EEF2F6');
            } else if (card.rarity === 'U') {
                stepRect(ctx, x + 12, y + 12, 816, 1176, '#DCE8EE', 8);
                stepRect(ctx, x + 20, y + 20, 800, 1160, style.paper, 8);
            } else if (card.rarity === 'R') {
                for (let row = 24; row < 1176; row += 8) {
                    for (let column = 24; column < 816; column += 8) {
                        const alternate = ((row / 8 + column / 8) % 2) === 0;
                        rect(ctx, x + column, y + row, 8, 8, alternate ? '#E1E8F2' : style.paper);
                        if (alternate) rect(ctx, x + column + 4, y + row, 4, 1, '#F8FAFC');
                    }
                }
            } else if (card.rarity === 'UR') {
                for (let row = 24; row < 1176; row += 16) {
                    for (let column = 24; column < 816; column += 16) {
                        const alternate = ((row + column) / 16) % 2 === 0;
                        rect(ctx, x + column, y + row, 16, 16, alternate ? '#FBE38A' : '#E5BC3E');
                        rect(ctx, x + column, y + row, 16, 2, '#F2CE5B');
                    }
                }
            } else if (card.rarity === 'RR') {
                for (let row = 24; row < 1176; row += 16) {
                    for (let column = 24; column < 816; column += 16) rect(ctx, x + column, y + row, 8, 8, style.texture);
                }
                stepRect(ctx, x + 12, y + 12, 816, 1176, '#EAB308', 8);
                stepRect(ctx, x + 20, y + 20, 800, 1160, '#121A2D', 8);
                rect(ctx, x + 12, y + 12, 816, 4, '#FACC15');
                rect(ctx, x + 12, y + 1184, 816, 4, '#EAB308');
                rect(ctx, x + 12, y + 12, 4, 1176, '#FACC15');
                rect(ctx, x + 824, y + 12, 4, 1176, '#EAB308');
            }
            if (card.rarity === 'UR') {
                rect(ctx, x + 4, y + 8, 4, 1184, '#714604');
                rect(ctx, x + 8, y + 4, 824, 4, '#714604');
                rect(ctx, x + 832, y + 8, 4, 1184, '#714604');
                rect(ctx, x + 8, y + 1192, 824, 4, '#714604');
                rect(ctx, x + 8, y + 8, 824, 8, '#FEF08A');
                rect(ctx, x + 8, y + 8, 8, 1184, '#FEF08A');
                rect(ctx, x + 16, y + 1184, 816, 8, '#CA8A04');
                rect(ctx, x + 824, y + 16, 8, 1176, '#CA8A04');
                drawCrownCrest(ctx, x + 392, y + 4);
                RARITY_BAR_COLORS.UR.forEach((color, index) => {
                    rect(ctx, x + 300 + index * 40, y + 20, 24, 4, color);
                    rect(ctx, x + 300 + index * 40, y + 1176, 24, 4, color);
                    rect(ctx, x + 4 + index * 136, y + 4, 136, 4, color);
                    rect(ctx, x + 4 + index * 136, y + 1192, 136, 4, color);
                });
            }
            if (card.rarity !== 'C') {
                [[x + 20, y + 20, 1, 1], [x + 820, y + 20, -1, 1],
                    [x + 20, y + 1180, 1, -1], [x + 820, y + 1180, -1, -1]].forEach(point => {
                    const color = card.rarity === 'UR' || card.rarity === 'RR' ? '#FDE047' : '#F8FAFC';
                    if (card.rarity === 'R') {
                        rect(ctx, point[0] - 2, point[1] - 8, 4, 16, '#94A3B8');
                        rect(ctx, point[0] - 6, point[1] - 4, 12, 8, '#94A3B8');
                        rect(ctx, point[0] - 2, point[1] - 4, 4, 4, '#FFFFFF');
                    } else if (card.rarity !== 'UR') corner(ctx, ...point, color, card.rarity === 'U' ? 20 : 28);
                    if (card.rarity === 'UR') {
                        const crownX = point[0] - 12;
                        const crownY = point[1] - 12;
                        rect(ctx, crownX, crownY + 8, 24, 16, '#CA8A04');
                        rect(ctx, crownX + 4, crownY + 12, 16, 8, '#FEF08A');
                        rect(ctx, crownX, crownY + 4, 4, 12, '#FDE047');
                        rect(ctx, crownX + 8, crownY, 8, 16, '#FDE047');
                        rect(ctx, crownX + 20, crownY + 4, 4, 12, '#FDE047');
                        cross(ctx, point[0] + point[2] * 8, point[1] + point[3] * 8, 4, '#FDE047');
                    }
                });
            }
        }
        return style;
    }

    function drawCrownCrest(ctx, x, y) {
        rect(ctx, x, y + 16, 56, 16, '#714604');
        rect(ctx, x + 4, y + 20, 48, 8, '#CA8A04');
        rect(ctx, x + 4, y + 8, 8, 16, '#EF4444');
        rect(ctx, x + 24, y, 8, 24, '#FACC15');
        rect(ctx, x + 44, y + 8, 8, 16, '#22D3EE');
        rect(ctx, x + 12, y + 12, 12, 8, '#F97316');
        rect(ctx, x + 32, y + 12, 12, 8, '#22C55E');
        rect(ctx, x + 8, y + 24, 40, 4, '#E5BC3E');
        rect(ctx, x + 24, y + 24, 8, 4, '#A855F7');
        [[-16, 4, '#EF4444'], [-8, 0, '#F97316'], [60, 0, '#22C55E'], [68, 4, '#22D3EE']].forEach(star => {
            rect(ctx, x + star[0], y + star[1], 4, 4, star[2]);
            rect(ctx, x + star[0] + 4, y + star[1] - 4, 4, 4, '#FEF08A');
        });
    }

    function drawHeader(ctx, card, x, y, width, style, back) {
        if (card.rarity === 'SR' || card.rarity === 'UR') panel(ctx, x, y, width, 104, style);
        const inset = (card.rarity === 'SR' || card.rarity === 'UR') ? 16 : 0;
        if (back) {
            text(ctx, card.id, x + inset, y + 22, 380, 24, style.muted, { mono: true });
            badge(ctx, card.evolutionStage, x + width - 284, y + 8, 260, 36, style.panel, style.border, style.ink, 21);
        } else {
            badge(ctx, card.evolutionStage, x + inset, y + 8, 260, 36, style.panel, style.border, style.ink, 21);
            text(ctx, card.gender, x + width - 16 - inset, y + 22, 96, 24, style.ink, { align: 'right' });
        }
        if (card.speciesTierLabel) drawTierBadge(ctx, card, x + inset + (back ? 280 : 272), y + 8);
        const types = [card.primaryType];
        if (card.secondaryType) types.push(card.secondaryType);
        const typeWidth = 120;
        const typeStart = x + width - types.length * (typeWidth + 8) + 8 - inset;
        text(ctx, card.name, x + inset, y + 76, typeStart - x - inset - 20, back ? 40 : 44, style.ink, { weight: 700 });
        types.forEach((type, index) => typeBadge(ctx, type, typeStart + index * 128, y + 52, typeWidth, 44));
    }

    function drawTierBadge(ctx, card, x, y) {
        const style = TIER_BADGES[card.speciesTier];
        badge(ctx, '', x, y, 156, 36, style.background, style.border, style.ink);
        if (card.speciesTier === 'pseudo') {
            rect(ctx, x + 4, y + 2, 148, 2, '#F8FAFC');
            rect(ctx, x + 2, y + 4, 2, 28, '#F8FAFC');
        } else {
            const shadow = card.speciesTier === 'legendary' ? '#B45309' : '#38BDF8';
            rect(ctx, x + 4, y + 34, 148, 2, shadow);
            rect(ctx, x + 154, y + 4, 2, 28, shadow);
        }
        style.pixels.forEach((row, py) => {
            Array.from(row).forEach((pixel, px) => {
                if (pixel !== '0') rect(ctx, x + 8 + px * 2, y + 2 + py * 2, 2, 2, pixel === '2' ? style.core : style.border);
            });
        });
        text(ctx, card.speciesTierLabel, x + 96, y + 18, 104, 22, style.ink, { align: 'center', weight: 700 });
    }

    function eggBadge(ctx, label, diamond, x, y, background, border, ink, size = 22) {
        badge(ctx, '', x, y, 128, 40, background, border, ink, size);
        const pixels = diamond
            ? ['00011000', '00111100', '01111110', '11111111', '11111111', '01111110', '00111100', '00011000']
            : ['00011000', '00011000', '01111110', '11111111', '00111100', '01111110', '01100110', '01000010'];
        pixels.forEach((row, py) => Array.from(row).forEach((value, px) => {
            if (value === '1') rect(ctx, x + 16 + px * 2, y + 12 + py * 2, 2, 2, ink);
        }));
        text(ctx, label, x + 80, y + 20, 80, size, ink, { align: 'center', weight: 700 });
    }

    function drawEggs(ctx, card, x, y) {
        if (card.isDualEasterEgg) {
            const rr = card.rarity === 'RR';
            const accent = rr ? '#FDE047' : '#38BDF8';
            eggBadge(ctx, '双耀', false, x, y, rr ? '#121A2D' : '#18181B', accent, '#FEF08A', 21);
            if (rr) {
                rect(ctx, x + 42, y, 40, 2, '#CA8A04');
                rect(ctx, x + 82, y, 38, 2, '#FDE047');
                badge(ctx, '异色', x + 136, y, 72, 40, '#1B2640', '#CA8A04', '#FEF08A', 18);
                badge(ctx, '闪光', x + 216, y, 72, 40, '#1B2640', '#FDE047', '#FEF08A', 18);
            } else {
                rect(ctx, x + 40, y, 42, 2, '#FDE047');
                rect(ctx, x + 82, y, 38, 2, '#F472B6');
                badge(ctx, '异色', x + 136, y, 72, 40, '#701A75', '#F0ABFC', '#FFFFFF', 18);
                badge(ctx, '闪光', x + 216, y, 72, 40, '#0369A1', '#7DD3FC', '#FFFFFF', 18);
            }
        } else if (card.isAltColor && card.rarity === 'RR') eggBadge(ctx, '异色', true, x, y, '#121A2D', '#CA8A04', '#FEF08A');
        else if (card.isShiny && card.rarity === 'RR') eggBadge(ctx, '闪光', false, x, y, '#121A2D', '#FDE047', '#FEF08A');
        else if (card.isAltColor) eggBadge(ctx, '异色', true, x, y, '#701A75', '#F0ABFC', '#FFFFFF');
        else if (card.isShiny) eggBadge(ctx, '闪光', false, x, y, '#0369A1', '#7DD3FC', '#FFFFFF');
    }

    function drawArt(ctx, card, bundle, x, y, style) {
        const Sprite = spriteAPI();
        const scale = card.rarity === 'SR'
            ? Math.floor(Math.min(776 / bundle.width, 456 / bundle.height))
            : bundle.width === 64 ? card.rarity === 'RR' ? 8 : 5 : 8;
        const spriteWidth = bundle.width * scale;
        const spriteHeight = bundle.height * scale;
        if (card.rarity === 'SR') {
            Sprite.drawBufferToContext(ctx, bundle.frames[0], x + Math.floor((776 - spriteWidth) / 2),
                y + Math.floor((456 - spriteHeight) / 2), scale);
            [[x + 4, y + 4, 1, 1], [x + 772, y + 4, -1, 1],
                [x + 4, y + 452, 1, -1], [x + 772, y + 452, -1, -1]].forEach(point => corner(ctx, ...point, '#FB923C', 16));
        } else {
            const border = card.rarity === 'RR' ? '#EAB308' : card.rarity === 'U' ? '#38BDF8' : style.border;
            stepRect(ctx, x, y, 776, 456, border, 8);
            rect(ctx, x + 4, y + 4, 768, 448, card.rarity === 'RR' ? '#121A2D' : style.paper);
            Sprite.drawBufferToContext(ctx, bundle.backdrop, x + 4, y + 4, 4);
            if (card.rarity === 'RR') {
                stepRect(ctx, x + 8, y + 8, 760, 440, '#EAB308', 4);
                rect(ctx, x + 8, y + 8, 760, 4, '#FACC15');
                rect(ctx, x + 8, y + 436, 760, 4, '#EAB308');
                rect(ctx, x + 8, y + 8, 4, 440, '#FACC15');
                rect(ctx, x + 764, y + 8, 4, 440, '#EAB308');
                const frame = bundle.frames[0];
                const firstOpaque = frame.data.findIndex((value, index) => index % 4 === 3 && value > 0);
                if (firstOpaque < 0) throw new Error('RR card sprite has no visible pixels');
                const firstOpaqueY = Math.floor(firstOpaque / 4 / frame.width);
                Sprite.drawBufferToContext(ctx, frame, x + Math.floor((776 - spriteWidth) / 2), y - firstOpaqueY * scale - 1, scale);
            } else {
                Sprite.drawBufferToContext(ctx, bundle.frames[0], x + Math.floor((776 - spriteWidth) / 2),
                    y + Math.floor((456 - spriteHeight) / 2), scale);
            }
        }
        if (card.isAltColor && card.rarity !== 'RR') {
            rect(ctx, x + 16, y + 24, 24, 8, '#E879F9');
            rect(ctx, x + 24, y + 16, 8, 24, '#E879F9');
        }
        if (card.isDualEasterEgg && card.rarity !== 'RR') {
            ['#38BDF8', '#F472B6', '#FDE047'].forEach((color, index) => {
                rect(ctx, x + 8 + index * 252, y + 8, 252, 4, color);
                rect(ctx, x + 8 + index * 252, y + 444, 252, 4, color);
            });
            rect(ctx, x + 8, y + 8, 4, 440, '#38BDF8');
            rect(ctx, x + 764, y + 8, 4, 440, '#FDE047');
        }
        if ((card.isShiny || card.isDualEasterEgg) && card.rarity !== 'RR') {
            const random = mulberry32(card.seed ^ 0xA7715EED);
            const colors = card.isDualEasterEgg ? ['#FDE047', '#38BDF8', '#F472B6'] : ['#FEF08A', '#FFFFFF'];
            for (let index = 0; index < 5; index++) {
                const px = x + 40 + Math.floor(random() * 180) * 4;
                const py = y + 40 + Math.floor(random() * 96) * 4;
                cross(ctx, px, py, index % 2 ? 8 : 4, colors[index % colors.length]);
            }
        }
    }

    function drawFront(ctx, card, bundle, cardX, cardY) {
        const style = drawFrame(ctx, card, bundle, cardX, cardY);
        const x = cardX + 32;
        const y = cardY + 32;
        const fullArt = card.rarity === 'SR';
        const inset = fullArt || card.rarity === 'UR' ? 16 : 0;
        const width = 776 - inset * 2;
        drawHeader(ctx, card, x + inset, y + 16, width, style, false);
        drawArt(ctx, card, bundle, x, y + 128, style);
        const infoStyle = card.rarity === 'UR' ? { panel: '#3B2506', border: '#B47B08', ink: '#FEF08A' } : style;
        const hud = fullArt ? { panel: 'rgba(10, 15, 28, 0.86)', border: '#F97316', ink: '#F8FAFC', muted: '#FFEDD5', dark: true } : infoStyle;
        const moveStyle = fullArt ? hud : style;
        panel(ctx, x + inset, y + 640, width, 48, hud);
        const info = card.category + ' · ' + card.heightM + 'm · ' + card.weightKg + 'kg · ' + card.pokedexColor;
        text(ctx, info, x + 388, y + 664, width - 32, 23, card.rarity === 'UR' ? '#FEF08A' : fullArt ? '#F8FAFC' : style.muted,
            { align: 'center', minSize: 17 });
        card.moves.forEach((move, index) => {
            const rowY = y + 704 + index * 80;
            panel(ctx, x + inset, rowY, width, 72, moveStyle);
            typeBadge(ctx, move.type, x + inset + 16, rowY + 16, 104, 40);
            text(ctx, move.name, x + inset + 136, rowY + 36, width - 360, 28, moveStyle.ink, { weight: 700, minSize: 18 });
            const categories = { '物理': ['物', '#B93815', '#7C2D12'], '特殊': ['特', '#1E40AF', '#1E3A8A'], '变化': ['变', '#475569', '#334155'] };
            const category = categories[move.category];
            badge(ctx, category[0], x + width - 264 + inset, rowY + 16, 72, 40, category[1], category[2], '#FFFFFF', 24);
            text(ctx, move.power === null ? '—' : move.power, x + width - 24 + inset, rowY + 36, 100, 28, moveStyle.ink, { mono: true, align: 'right' });
        });
        if (card.rarity === 'SR' || card.rarity === 'UR') panel(ctx, x + inset, y + 1032, width, 64, fullArt
            ? { panel: 'rgba(10, 15, 28, 0.86)', border: '#F97316' } : style);
        const eggWidth = card.isDualEasterEgg ? 288 : card.isAltColor || card.isShiny ? 128 : 0;
        const eggX = x + width - 104 - eggWidth + inset;
        text(ctx, card.id, x + 4 + inset, y + 1064, Math.max(0, eggX - x - inset - 20), 18, style.muted, { mono: true, minSize: 18 });
        if (card.sourceName && card.sourceName.trim()) {
            const stampLeft = Math.ceil((x + 4 + inset + ctx.measureText(card.id).width + 16) / 4) * 4;
            const stampWidth = eggX - 16 - stampLeft;
            const characters = Array.from(card.sourceName);
            ctx.font = '600 16px ' + FONT;
            const clipped = ctx.measureText('「' + card.sourceName + '」').width > stampWidth;
            const suffix = clipped ? '…」' : '」';
            while (characters.length && ctx.measureText('「' + characters.join('') + suffix).width > stampWidth) characters.pop();
            const stamp = '「' + characters.join('') + suffix;
            text(ctx, stamp, stampLeft + stampWidth / 2, y + 1064, stampWidth, 20, style.muted, { align: 'center', minSize: 16 });
        }
        drawEggs(ctx, card, eggX, y + 1044);
        badge(ctx, card.rarity, x + 688 - inset, y + 1044, 72, 40, style.badge, style.badgeBorder, style.badgeInk, 25);
        if (card.rarity === 'UR') RARITY_BAR_COLORS.UR.forEach((color, index) => {
            rect(ctx, x + 688 - inset + index * 12, y + 1044, 12, 2, color);
            rect(ctx, x + 688 - inset + index * 12, y + 1082, 12, 2, color);
        });
    }

    function barColor(value, rarity) {
        if (value < 50) return '#DC2626';
        if (value < 80) return '#D97706';
        if (value < 110) return '#16A34A';
        if (value < 140) return '#0284C7';
        return rarity === 'RR' ? '#EAB308' : '#7C3AED';
    }

    function segmentedBar(ctx, x, y, width, height, fraction, fill, track) {
        const segments = Math.floor(width / 8);
        const lit = Math.round(Math.min(1, Math.max(0, fraction)) * segments);
        for (let index = 0; index < segments; index++) rect(ctx, x + index * 8, y, 4, height, index < lit ? fill : track);
    }

    function drawStatsTable(ctx, card, x, y, width, style) {
        panel(ctx, x, y, width, 392, style);
        text(ctx, '能力', x + 16, y + 24, 72, 22, style.muted);
        text(ctx, '种族值', x + 100, y + 24, 400, 22, style.muted);
        text(ctx, '能力值', x + width - 16, y + 24, 120, 22, style.muted, { align: 'right' });
        Object.keys(STAT_LABELS).forEach((key, index) => {
            const rowY = y + 52 + index * 44;
            text(ctx, STAT_LABELS[key], x + 16, rowY + 18, 72, 24, style.ink, { mono: key === 'hp' });
            segmentedBar(ctx, x + 100, rowY + 10, width - 336, 16, card.baseStats[key] / 200, barColor(card.baseStats[key], card.rarity), style.dark ? '#35405C' : '#DCE3EE');
            text(ctx, card.baseStats[key], x + width - 164, rowY + 18, 64, 26, style.ink, { align: 'right', mono: true });
            text(ctx, card.finalStats[key], x + width - 56, rowY + 18, 96, 26, style.ink, { align: 'right', mono: true });
            if (card.nature.up === key) text(ctx, '↑', x + width - 32, rowY + 18, 24, 25, style.dark ? '#F87171' : '#DC2626', { align: 'center' });
            if (card.nature.down === key) text(ctx, '↓', x + width - 32, rowY + 18, 24, 25, style.dark ? '#60A5FA' : '#2563EB', { align: 'center' });
        });
        rect(ctx, x + 16, y + 320, width - 32, 2, style.border);
        text(ctx, '总和 ' + card.bst, x + 16, y + 354, 176, 25, style.ink, { mono: true, minSize: 20 });
        text(ctx, '性格：' + card.nature.name, x + 200, y + 354, 190, 23, style.ink);
        const indigoGold = card.rarity === 'RR';
        const border = indigoGold ? '#FDE047' : card.isDualEasterEgg ? '#38BDF8' : card.isAltColor ? '#701A75' : card.isShiny ? '#0369A1' : style.border;
        badge(ctx, card.ivVerdict, x + width - 248, y + 334, 232, 40, indigoGold ? '#121A2D' : card.isDualEasterEgg ? '#18181B' : style.panel,
            border, indigoGold || card.isDualEasterEgg ? '#FEF08A' : style.ink, 22);
        if (card.isDualEasterEgg) {
            rect(ctx, x + width - 168, y + 334, 72, 2, indigoGold ? '#CA8A04' : '#FDE047');
            rect(ctx, x + width - 96, y + 334, 76, 2, indigoGold ? '#FDE047' : '#F472B6');
        }
    }

    function matchupEntries(defense) {
        return [
            ['弱点', defense.quadWeak.map(type => [type, '4']).concat(defense.weak.map(type => [type, '2']))],
            ['抗性', defense.resist.map(type => [type, '0.5']).concat(defense.quadResist.map(type => [type, '0.25']))],
            ['免疫', defense.immune.map(type => [type, '0'])]
        ];
    }

    function drawMatchups(ctx, card, x, y, width, style) {
        panel(ctx, x, y, width, 288, style);
        text(ctx, '属性克制', x + 16, y + 24, 624, 24, style.ink, { weight: 700 });
        const groups = matchupEntries(card.defense);
        let cursorY = y + 52;
        groups.forEach(group => {
            text(ctx, group[0], x + 16, cursorY + 16, 72, 22, style.muted);
            let cursorX = x + 96;
            if (!group[1].length) {
                badge(ctx, '无', cursorX, cursorY, 60, 32, style.panel, style.border, style.muted, 20);
            }
            group[1].forEach(entry => {
                const label = TYPE_INFO[entry[0]][0] + ' ' + entry[1] + '×';
                ctx.font = '700 20px ' + FONT;
                const badgeWidth = Math.ceil((ctx.measureText(label).width + 20) / 4) * 4;
                if (cursorX + badgeWidth > x + width - 16) { cursorX = x + 96; cursorY += 40; }
                typeBadge(ctx, entry[0], cursorX, cursorY, badgeWidth, 32, label, 20);
                cursorX += badgeWidth + 8;
            });
            cursorY += 44;
        });
    }

    function drawBack(ctx, card, bundle, cardX, cardY) {
        const style = drawFrame(ctx, card, bundle, cardX, cardY);
        const x = cardX + 32;
        const y = cardY + 32;
        const inset = card.rarity === 'UR' || card.rarity === 'SR' ? 16 : 0;
        const width = 776 - inset * 2;
        drawHeader(ctx, card, x + inset, y + 16, width, style, true);
        panel(ctx, x + inset, y + 136, width, 152, style);
        text(ctx, '特性', x + inset + 16, y + 160, width - 32, 22, style.muted);
        const abilities = card.abilities.secondary ? card.abilities.primary + ' · ' + card.abilities.secondary : card.abilities.primary;
        text(ctx, abilities, x + inset + 16, y + 204, width - 32, 26, style.ink, { minSize: 18 });
        if (card.abilities.hidden === null) {
            text(ctx, '隐藏特性：无', x + inset + 16, y + 254, width - 32, 23, style.muted);
        } else {
            badge(ctx, '梦特', x + inset + 16, y + 236, 80, 36, style.badge, style.badgeBorder, style.badgeInk, 22);
            text(ctx, card.abilities.hidden, x + inset + 112, y + 254, width - 128, 25, style.ink);
        }
        drawStatsTable(ctx, card, x + inset, y + 304, width, style);
        drawMatchups(ctx, card, x + inset, y + 728, width, style);
    }

    function renderCompositeCanvas(card, spriteBundle, options) {
        const bundle = spriteBundle || spriteAPI().generateSpriteBundle(card);
        const { canvas, ctx } = createCanvas(EXPORT_WIDTH, EXPORT_HEIGHT, options);
        rect(ctx, 0, 0, EXPORT_WIDTH, EXPORT_HEIGHT, '#E9EEF5');
        for (let y = 8; y < EXPORT_HEIGHT; y += 16) {
            for (let x = 8; x < EXPORT_WIDTH; x += 16) rect(ctx, x, y, 2, 2, '#DCE3EE');
        }
        drawFront(ctx, card, bundle, 48, 48);
        drawBack(ctx, card, bundle, 936, 48);
        return canvas;
    }

    function renderPackCounts(ctx, stats, x, y, style) {
        panel(ctx, x, y, 352, 200, style);
        text(ctx, '各包开启数', x + 16, y + 22, 320, 20, style.ink);
        Object.keys(PACK_NAMES).forEach((id, index) => {
            const columnX = x + 16 + Math.floor(index / 6) * 168;
            const rowY = y + 54 + (index % 6) * 24;
            text(ctx, PACK_NAMES[id], columnX, rowY, 116, 15, style.muted, { minSize: 13 });
            text(ctx, stats.packsByType[id] || 0, columnX + 144, rowY, 28, 16, style.ink, { mono: true, align: 'right', minSize: 12 });
        });
    }

    function renderRarityChart(ctx, stats, x, y, style) {
        panel(ctx, x, y, 648, 200, style);
        text(ctx, '稀有度分布', x + 16, y + 22, 616, 20, style.ink);
        const maximum = Math.max(1, ...RARITY_ORDER.map(rarity => stats.rarityCounts[rarity]));
        RARITY_ORDER.forEach((rarity, index) => {
            const count = stats.rarityCounts[rarity];
            const center = x + 64 + index * 104;
            const percentage = stats.totalCards ? (count / stats.totalCards * 100).toFixed(1) + '%' : '0.0%';
            const height = Math.round(count / maximum * 92 / 4) * 4;
            rect(ctx, center - 28, y + 52, 56, 96, '#EEF2F6');
            const colors = rarity === 'UR' ? RARITY_BAR_COLORS.UR : [RARITY_BAR_COLORS[rarity]];
            colors.forEach((color, segment) => rect(ctx, center - 28 + segment * 56 / colors.length, y + 148 - height, 56 / colors.length, height, color));
            for (let stripeY = y + 148 - height; stripeY < y + 148; stripeY += 8) rect(ctx, center - 28, stripeY, 56, 2, 'rgba(255,255,255,0.2)');
            text(ctx, percentage, center, y + 42, 96, 16, style.muted, { align: 'center', mono: true });
            text(ctx, rarity, center, y + 166, 96, 20, style.ink, { align: 'center', mono: true, weight: 700 });
            text(ctx, count, center, y + 187, 96, 16, style.muted, { align: 'center', mono: true });
        });
    }

    function renderDiscovery(ctx, stats, x, y, style) {
        panel(ctx, x, y, 656, 152, style);
        const discovered = new Set(stats.discoveredTypes);
        text(ctx, '属性图鉴 ' + discovered.size + ' / 18', x + 16, y + 22, 624, 20, style.ink);
        Object.keys(TYPE_INFO).forEach((type, index) => {
            const px = x + 16 + index % 9 * 68;
            const py = y + 48 + Math.floor(index / 9) * 44;
            if (discovered.has(type)) typeBadge(ctx, type, px, py, 60, 36, TYPE_INFO[type][0], 16);
            else {
                badge(ctx, TYPE_INFO[type][0], px, py, 60, 36, '#E7ECF2', '#CBD5E1', '#475569', 16);
                rect(ctx, px + 48, py + 30, 4, 2, '#475569');
            }
        });
    }

    function renderRecords(ctx, stats, x, y, style) {
        panel(ctx, x, y, 344, 152, style);
        text(ctx, '精灵高光记录', x + 16, y + 22, 312, 20, style.ink);
        const bestBst = stats.bestBstCard;
        const bestStat = stats.bestStatCard;
        text(ctx, '最高 BST', x + 16, y + 56, 128, 17, style.muted);
        text(ctx, bestBst ? bestBst.bst : '—', x + 328, y + 56, 168, 26, style.ink, { align: 'right', mono: true });
        text(ctx, bestBst ? bestBst.name : '尚无记录', x + 16, y + 82, 312, 17, style.muted);
        text(ctx, bestStat ? '最高 ' + STAT_LABELS[bestStat.statKey] : '单项最高', x + 16, y + 110, 128, 17, style.muted);
        text(ctx, bestStat ? String(bestStat.statValue) : '—', x + 328, y + 110, 168, 26, style.ink, { align: 'right', mono: true });
        text(ctx, bestStat ? bestStat.name : '尚无记录', x + 16, y + 134, 312, 17, style.muted);
    }

    function renderStatsCanvas(stats, achievementInfo, options) {
        const { canvas, ctx } = createCanvas(STATS_WIDTH, STATS_HEIGHT, options);
        const style = FRAMES.C;
        rect(ctx, 0, 0, STATS_WIDTH, STATS_HEIGHT, '#E9EEF5');
        for (let y = 8; y < STATS_HEIGHT; y += 16) {
            for (let x = 8; x < STATS_WIDTH; x += 16) rect(ctx, x, y, 2, 2, '#DCE3EE');
        }
        rect(ctx, 32, 32, 8, 56, '#C82333');
        text(ctx, '精灵欧气战绩', 56, 50, 472, 32, '#141B24', { weight: 700 });
        text(ctx, '像素精灵卡牌 · PixelMon Card', 56, 82, 472, 17, '#475569');
        text(ctx, '总抽卡 ' + stats.totalCards, 1048, 48, 480, 30, '#141B24', { align: 'right', mono: true });
        text(ctx, '总开包 ' + stats.totalPacks, 1048, 82, 480, 20, '#475569', { align: 'right', mono: true });
        renderPackCounts(ctx, stats, 32, 112, style);
        renderRarityChart(ctx, stats, 400, 112, style);
        [['异色', stats.altColorCount, '#701A75'], ['闪光', stats.shinyCount, '#0369A1'],
            ['双耀', stats.dualEasterEggCount, '#18181B'], ['神包', stats.godPackCount, '#714604']].forEach((counter, index) => {
            const x = 32 + index * 260;
            panel(ctx, x, 328, 236, 64, style);
            text(ctx, counter[0], x + 16, 360, 88, 22, counter[2], { weight: 700 });
            text(ctx, counter[1], x + 220, 360, 120, 30, '#141B24', { align: 'right', mono: true });
        });
        renderDiscovery(ctx, stats, 32, 408, style);
        renderRecords(ctx, stats, 704, 408, style);
        panel(ctx, 32, 576, 1016, 112, style);
        text(ctx, '成就进度', 48, 602, 600, 22, '#141B24');
        text(ctx, achievementInfo.unlockedCount + ' / ' + achievementInfo.totalAchievements, 1032, 602, 320, 24, '#475569', { align: 'right', mono: true });
        const progress = achievementInfo.totalAchievements ? achievementInfo.unlockedCount / achievementInfo.totalAchievements : 0;
        segmentedBar(ctx, 48, 628, 984, 20, progress, '#1D4ED8', '#DCE3EE');
        text(ctx, '已解锁 ' + (progress * 100).toFixed(1) + '%', 48, 668, 984, 16, '#475569');
        text(ctx, '准传说 ' + stats.pseudoCount + ' / 传说 ' + stats.legendaryCount + ' / 幻兽 ' + stats.mythicalCount,
            1032, 668, 760, 18, '#475569', { align: 'right' });
        text(ctx, 'PixelMon Card', 540, 704, 1016, 13, '#475569', { align: 'center', mono: true });
        return canvas;
    }

    function buildDownloadFilename(card) {
        const name = card.name.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_');
        return 'PixelPokeCard_' + card.id.replace(/^NO\./, 'NO-') + '_' + name + '.png';
    }

    function clickDownload(url, filename) {
        const anchor = root.document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.style.display = 'none';
        root.document.body.appendChild(anchor);
        try { anchor.click(); } finally { anchor.remove(); }
    }

    async function downloadCanvas(canvas, filename) {
        if (!root.document || !root.document.body) throw new Error('PNG download requires a browser document');
        if (typeof canvas.toBlob !== 'function' || !root.URL || typeof root.URL.createObjectURL !== 'function') {
            clickDownload(canvas.toDataURL('image/png'), filename);
            return;
        }
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!blob) {
            clickDownload(canvas.toDataURL('image/png'), filename);
            return;
        }
        const url = root.URL.createObjectURL(blob);
        try { clickDownload(url, filename); } finally { root.setTimeout(() => root.URL.revokeObjectURL(url), 1000); }
    }

    function downloadCardPNG(card, spriteBundle) {
        return downloadCanvas(renderCompositeCanvas(card, spriteBundle), buildDownloadFilename(card));
    }

    function downloadStatsPNG(stats, achievementInfo) {
        return downloadCanvas(renderStatsCanvas(stats, achievementInfo), 'PixelPokeCard_精灵欧气战绩.png');
    }

    const api = { EXPORT_WIDTH, EXPORT_HEIGHT, CARD_WIDTH, CARD_HEIGHT, STATS_WIDTH, STATS_HEIGHT,
        renderCompositeCanvas, renderStatsCanvas, buildDownloadFilename, downloadCardPNG, downloadStatsPNG };
    root.PixelPoke = root.PixelPoke || {};
    root.PixelPoke.CardPNG = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
