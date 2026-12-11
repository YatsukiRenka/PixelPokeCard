(function (root) {
    'use strict';

    const SPRITE_SIZE = 64;
    const PROCEDURAL_SIZE = 40;
    const ART_WIDTH = 192;
    const ART_HEIGHT = 112;
    const FULLART_WIDTH = 206;
    const FULLART_HEIGHT = 296;
    const TYPE_COLORS = {
        normal: ['#B99C82', '#FFF0CD', '#E6B5C2'], fire: ['#EA7845', '#FFE6A5', '#FFD05B'],
        water: ['#4B9FC5', '#D1F5EF', '#6EE2DF'], grass: ['#75AB66', '#E5EEAC', '#E8A0B2'],
        electric: ['#E9BE46', '#FFF0B0', '#76C9DC'], ice: ['#83C9D6', '#F3F5E2', '#B9A7EC'],
        fighting: ['#BF775B', '#F7D9A1', '#D94D65'], poison: ['#AD77BF', '#E3C6EE', '#AADD75'],
        ground: ['#C59B63', '#F5DFB1', '#ECA37D'], flying: ['#889BCB', '#F0EAD6', '#E8B68E'],
        psychic: ['#D47BA6', '#FFE2D6', '#9EE4DF'], bug: ['#97AE57', '#EDF0AF', '#EAA45C'],
        rock: ['#A89577', '#E8DBC0', '#A3D5D4'], ghost: ['#9385BA', '#DDD5F4', '#8FE5D4'],
        dragon: ['#798BC1', '#DDDCAE', '#E8AD66'], dark: ['#766C8E', '#CAC1CB', '#D4A370'],
        steel: ['#8EA8B8', '#EBE9D8', '#78D9DF'], fairy: ['#E3A1BA', '#FFF0D8', '#AED8ED']
    };
    const SCENES = {
        normal: ['#91BAD5', '#DDECD6', '#809B8E', '#73976B', '#B5C585', 'meadow'],
        fire: ['#6D627F', '#F8C18A', '#956C77', '#9B6D50', '#C59361', 'volcano'],
        water: ['#79B9DC', '#D9F0E9', '#688FA9', '#448B9E', '#84C8C5', 'ocean'],
        grass: ['#91BDB0', '#E1EBC4', '#568C79', '#4C795B', '#A4BA73', 'forest'],
        electric: ['#718DAF', '#F0DE9D', '#777F9C', '#7B9564', '#C7BA6F', 'storm'],
        ice: ['#8DAECB', '#E4F3F2', '#8CAAB8', '#A4CAD4', '#D8E9E6', 'snow'],
        fighting: ['#B5A1A2', '#F0D8B3', '#9C807D', '#A58B65', '#D1BB87', 'ruins'],
        poison: ['#8B86AC', '#C6D4BC', '#6B7A83', '#526B60', '#93AC7C', 'forest'],
        ground: ['#B8C7CE', '#F7E6BD', '#B3A080', '#C69E62', '#E1C58B', 'dunes'],
        flying: ['#85B7D8', '#E8F1E9', '#92B0BF', '#829C88', '#C4D3A5', 'clouds'],
        psychic: ['#696895', '#DAB5CC', '#77739A', '#7B7898', '#B8A4BD', 'night'],
        bug: ['#91B9A4', '#E4EDBD', '#6F9B75', '#6B8B50', '#B6C680', 'forest'],
        rock: ['#A2B9C8', '#E1D7BC', '#938F92', '#9C8C70', '#C7B894', 'ruins'],
        ghost: ['#424A76', '#9F97BD', '#5C6087', '#565E76', '#8F9BA2', 'night'],
        dragon: ['#7794BC', '#DFD3CA', '#707F9F', '#788475', '#B2B58B', 'ruins'],
        dark: ['#343C63', '#8C89AA', '#454C71', '#4B5868', '#7A8D8E', 'night'],
        steel: ['#8BA5B8', '#DEE0D6', '#85909B', '#7D8C91', '#B8C2B0', 'ruins'],
        fairy: ['#B4A1CB', '#F6DDD7', '#A494B4', '#8DA28C', '#D1CCAA', 'meadow']
    };
    const TUXEMON_ATLAS = (root.PixelPoke && root.PixelPoke.TuxemonAtlas)
        || (typeof module !== 'undefined' && module.exports ? require('./tuxemon-atlas.js') : null);

    function mulberry32(seed) {
        let state = seed >>> 0;
        return function () {
            state = (state + 0x6D2B79F5) >>> 0;
            let value = Math.imul(state ^ (state >>> 15), state | 1);
            value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
    }

    const colorCache = new Map();
    function rgb(hex) {
        if (!colorCache.has(hex)) {
            const value = parseInt(hex.slice(1), 16);
            colorCache.set(hex, [value >>> 16, (value >>> 8) & 255, value & 255]);
        }
        return colorCache.get(hex);
    }

    function mix(a, b, amount) {
        const first = rgb(a);
        const second = rgb(b);
        return '#' + first.map((value, index) => Math.round(value + (second[index] - value) * amount)
            .toString(16).padStart(2, '0')).join('');
    }

    function paletteFor(card) {
        if (card.palette) return card.palette;
        const colors = TYPE_COLORS[card.primaryType];
        const base = card.isAltColor ? mix(colors[2], '#B58BE4', 0.3) : colors[0];
        const secondary = card.isAltColor ? colors[0] : colors[1];
        const accent = card.isAltColor ? '#89E2CB' : colors[2];
        return {
            base, highlight: mix(base, '#FFF4D4', 0.42), shadow: mix(base, '#3D3459', 0.38),
            outline: mix(base, '#27283F', 0.78),
            secondaryBase: secondary, secondaryHighlight: mix(secondary, '#FFF9EB', 0.5),
            secondaryShadow: mix(secondary, '#6B5676', 0.3),
            accentBase: accent, accentHighlight: mix(accent, '#FFFBE8', 0.5), eyeColor: '#34334C'
        };
    }

    function makeBuffer(width, height) {
        return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    }

    function painter(buffer, offsetY) {
        const { width, height, data } = buffer;
        const shift = offsetY || 0;
        function pixel(x, y, color, alpha) {
            x = Math.round(x);
            y = Math.round(y) + shift;
            if (x < 0 || x >= width || y < 0 || y >= height) return;
            const index = (y * width + x) * 4;
            const channels = rgb(color);
            data[index] = channels[0];
            data[index + 1] = channels[1];
            data[index + 2] = channels[2];
            data[index + 3] = alpha === undefined ? 255 : alpha;
        }
        function rect(x, y, w, h, color) {
            for (let row = y; row < y + h; row++) {
                for (let column = x; column < x + w; column++) pixel(column, row, color);
            }
        }
        function shade(colors, x, y) {
            if (typeof colors === 'string') return colors;
            const light = x * 0.65 + y * 0.9;
            return light < -0.45 ? colors[0] : light > 0.55 ? colors[2] : colors[1];
        }
        function ellipse(cx, cy, rx, ry, colors, alpha) {
            for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
                for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
                    const nx = (x - cx) / rx;
                    const ny = (y - cy) / ry;
                    if (nx * nx + ny * ny <= 1) pixel(x, y, shade(colors, nx, ny), alpha);
                }
            }
        }
        function polygon(points, colors) {
            const minX = Math.min(...points.map(point => point[0]));
            const maxX = Math.max(...points.map(point => point[0]));
            const minY = Math.min(...points.map(point => point[1]));
            const maxY = Math.max(...points.map(point => point[1]));
            for (let y = minY; y <= maxY; y++) {
                const crossings = [];
                points.forEach((point, index) => {
                    const next = points[(index + 1) % points.length];
                    if ((point[1] > y + 0.5) !== (next[1] > y + 0.5)) {
                        crossings.push(point[0] + (y + 0.5 - point[1]) * (next[0] - point[0]) / (next[1] - point[1]));
                    }
                });
                crossings.sort((a, b) => a - b);
                for (let index = 0; index < crossings.length; index += 2) {
                    for (let x = Math.ceil(crossings[index] - 0.5); x < crossings[index + 1]; x++) {
                        pixel(x, y, shade(colors, (x - minX) / Math.max(1, maxX - minX) * 2 - 1,
                            (y - minY) / Math.max(1, maxY - minY) * 2 - 1));
                    }
                }
            }
        }
        function line(x1, y1, x2, y2, color, thickness) {
            const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
            const size = thickness || 1;
            for (let index = 0; index <= steps; index++) {
                rect(Math.round(x1 + (x2 - x1) * index / steps), Math.round(y1 + (y2 - y1) * index / steps), size, size, color);
            }
        }
        function ring(cx, cy, rx, ry, color) {
            for (let y = -ry; y <= ry; y++) {
                for (let x = -rx; x <= rx; x++) {
                    const outer = x * x / (rx * rx) + y * y / (ry * ry);
                    const inner = x * x / ((rx - 1) * (rx - 1)) + y * y / ((ry - 1) * (ry - 1));
                    if (outer <= 1 && inner >= 1) pixel(cx + x, cy + y, color);
                }
            }
        }
        function star(x, y, color, radius) {
            const arm = radius || 2;
            line(x - arm, y, x + arm, y, color);
            line(x, y - arm, x, y + arm, color);
            pixel(x, y, '#FFFDF2');
        }
        return { pixel, rect, ellipse, polygon, line, ring, star };
    }

    function drawBody(p, card, palette, variation, frame) {
        const body = [palette.highlight, palette.base, palette.shadow];
        const belly = [palette.secondaryHighlight, palette.secondaryBase, palette.secondaryShadow];
        const accent = [palette.accentHighlight, palette.accentBase, palette.shadow];
        const plump = variation % 2;
        const ear = (variation >>> 1) % 3;
        let face;
        if (card.primaryType === 'dark') {
            p.polygon([[12, 17], [27, 17], [33, 33], [24, 30], [18, 35], [7, 31]], [palette.shadow, palette.shadow, palette.outline]);
        }
        switch (card.archetype) {
        case 'orb':
            p.line(29, 27, 34, 25 + frame, palette.shadow, 3);
            p.line(34, 25 + frame, 34 - plump, 21, palette.base, 3);
            p.ellipse(13, 33, 4, 2, body);
            p.ellipse(27, 33, 4, 2, body);
            p.polygon([[10, 16], [10 + ear, 5], [17, 12]], body);
            p.polygon([[23, 12], [29 - ear, 5], [30, 16]], body);
            p.polygon([[12, 12], [12 + ear, 8], [15, 13]], belly);
            p.ellipse(20, 22, 11 + plump, 11, body);
            p.ellipse(10, 25, 3, 4, body);
            p.ellipse(30, 25, 3, 4, body);
            p.ellipse(19, 26, 7, 5, belly);
            p.rect(14, 30, 2, 1, palette.secondaryHighlight);
            face = { x: 20, y: 19, gap: 4 };
            break;
        case 'biped':
            p.line(25, 29, 34, 27 + plump, palette.shadow, 3);
            p.line(34, 27 + plump, 34 - frame, 21, palette.base, 3);
            p.ellipse(14 - plump, 34, 4, 2, body);
            p.ellipse(25 + plump, 34, 4, 2, body);
            p.ellipse(20, 26, 7 + plump, 8, body);
            p.ellipse(19, 27, 4, 5, belly);
            p.ellipse(10, 26, 3, 5, body);
            p.ellipse(29, 25 - frame, 3, 5, body);
            p.polygon([[11, 13], [10 + ear, 3], [17, 10]], body);
            p.polygon([[22, 9], [27 - ear, 4], [28, 14]], body);
            p.ellipse(19, 15, 9, 8, body);
            p.ellipse(20, 20, 5, 3, belly);
            face = { x: 19, y: 15, gap: 4 };
            break;
        case 'quadruped':
            p.ellipse(18, 31, 3, 4, [palette.shadow, palette.shadow, palette.outline]);
            p.ellipse(28, 31, 3, 4, [palette.shadow, palette.shadow, palette.outline]);
            p.line(30, 24, 35, 19, palette.shadow, 3);
            p.line(35, 19, 34 - frame, 12 + ear, palette.base, 3);
            p.ellipse(22, 25, 11, 7 + plump, body);
            p.ellipse(21, 27, 8, 4, belly);
            p.ellipse(11, 31, 3, 4, body);
            p.ellipse(25, 32, 3, 3, body);
            p.polygon([[5, 15], [6 + ear, 4], [12, 11]], body);
            p.polygon([[13, 11], [19 - ear, 6], [19, 18]], body);
            p.ellipse(12, 17, 8, 8, body);
            p.ellipse(10, 22, 6, 3, belly);
            face = { x: 12, y: 17, gap: 3 };
            break;
        case 'winged': {
            const flap = frame * 3;
            p.polygon([[17, 21], [8, 8 + flap], [3, 12 + flap], [6, 23], [14, 29]], body);
            p.polygon([[23, 21], [31, 8 + flap], [36, 12 + flap], [33, 23], [26, 29]], body);
            p.line(6, 15 + flap, 13, 24, palette.secondaryBase, 2);
            p.line(33, 15 + flap, 27, 24, palette.secondaryBase, 2);
            p.line(8, 21, 12, 27, palette.shadow);
            p.line(31, 21, 28, 27, palette.shadow);
            p.polygon([[16, 28], [13, 34], [20, 32], [25, 34], [24, 27]], body);
            p.ellipse(20, 24, 7 + plump, 9, body);
            p.ellipse(19, 25, 4, 6, belly);
            p.polygon([[15, 10], [17 + ear, 3], [20, 8], [23, 4], [25, 12]], accent);
            p.ellipse(20, 14, 7, 7, body);
            p.rect(15, 33, 3, 2, palette.accentBase);
            p.rect(23, 33, 3, 2, palette.accentBase);
            face = { x: 20, y: 14, gap: 3 };
            break;
        }
        case 'armored':
            p.ellipse(11, 33, 5, 2, body);
            p.ellipse(28, 33, 5, 2, body);
            p.polygon([[10, 18], [17, 14], [28, 17], [32, 24], [27, 33], [13, 33], [8, 26]], body);
            p.ellipse(7, 25, 3, 5, body);
            p.ellipse(32, 25 - frame, 3, 5, body);
            p.polygon([[14, 20], [24, 19], [28, 25], [24, 31], [15, 30], [12, 25]], belly);
            p.line(20, 21, 20, 29, palette.secondaryShadow);
            p.line(15, 25, 25, 25, palette.secondaryShadow);
            p.polygon([[12, 11], [12 + ear, 4], [18, 10]], accent);
            p.polygon([[22, 10], [27 - ear, 4], [27, 13]], accent);
            p.ellipse(19, 13, 8, 6 + plump, body);
            p.rect(14, 17, 11, 2, palette.secondaryBase);
            face = { x: 19, y: 13, gap: 4 };
            break;
        case 'serpent':
            p.line(29, 31, 35, 27, palette.shadow, 3);
            p.line(35, 27, 34 - frame, 22, palette.base, 2);
            p.ellipse(20, 29, 12, 6, body);
            p.ellipse(20, 28, 7, 3, belly);
            p.ellipse(11, 24, 5, 6, body);
            p.ellipse(16, 21, 7, 4, body);
            p.ellipse(24, 19, 5, 6, body);
            p.ellipse(23, 20, 2, 5, belly);
            p.polygon([[17, 12], [14, 5 + ear], [22, 8]], accent);
            p.polygon([[29, 11], [34, 6 + ear], [32, 17]], accent);
            p.ellipse(24, 12, 8, 7 + plump, body);
            p.ellipse(25, 16, 5, 3, belly);
            p.line(10, 30, 13, 32, palette.highlight);
            face = { x: 24, y: 12, gap: 3 };
            break;
        default:
            throw new RangeError('Unknown spirit archetype: ' + card.archetype);
        }
        return face;
    }

    function drawMotif(p, type, face, palette, frame) {
        const x = face.x;
        const y = Math.max(8, face.y - 7);
        const accent = [palette.accentHighlight, palette.accentBase, palette.shadow];
        switch (type) {
        case 'normal':
            p.polygon([[x - 5, y + 2], [x - 3, y - 3], [x, y], [x + 2, y - 2], [x + 5, y + 3]],
                [palette.secondaryHighlight, palette.secondaryBase, palette.secondaryShadow]);
            p.line(x - 6, face.y + 6, x + 5, face.y + 7, palette.secondaryHighlight, 2);
            break;
        case 'fire':
            p.polygon([[x - 5, y + 4], [x - 4, y - 1], [x - 1, y + 1], [x + frame, y - 5], [x + 3, y - 1], [x + 5, y + 4]], ['#FFF1A8', '#F9A04D', '#D75B42']);
            p.polygon([[x - 2, y + 3], [x + 1, y - 1], [x + 2, y + 4]], '#FFE9A0');
            p.pixel(34, 17 - frame * 2, '#FFE09A');
            break;
        case 'water':
            p.polygon([[x - 5, y + 3], [x - 2, y - 3], [x + 1, y - 4 + frame], [x, y], [x + 5, y + 3]], ['#D7FCF5', '#69C9E1', '#3D88BF']);
            p.ring(34, 12 - frame, 2, 2, '#ABF0F0');
            p.pixel(33, 11 - frame, '#F4FFFF');
            p.ring(5, 21 + frame, 2, 2, '#85D7EE');
            break;
        case 'grass':
            p.polygon([[x, y + 4], [x - 7, y], [x - 6, y - 3], [x - 1, y - 2]], ['#D9F2A5', '#87BF64', '#4B8559']);
            p.polygon([[x, y + 3], [x + 1, y - 3], [x + 7, y - 2 + frame], [x + 5, y + 2]], ['#E1F0AC', '#77AC65', '#487B56']);
            p.line(x - 4, y - 1, x, y + 2, '#E6F4B2');
            p.ellipse(x + 3, y + 2, 2, 2, palette.accentBase);
            p.pixel(x + 3, y + 1, '#FFF4CA');
            break;
        case 'electric':
            p.polygon([[x + 3, y - 4], [x - 2, y + 1], [x + 1, y + 1], [x - 2, y + 6], [x + 6, y], [x + 2, y]], ['#FFF5B3', '#F6D058', '#C88F37']);
            p.star(5 + frame, 18 - frame, '#FFE58D', 2);
            p.pixel(34, 24 + frame, '#FFF6BD');
            break;
        case 'ice':
            p.polygon([[x - 6, y + 4], [x - 5, y - 3], [x - 1, y + 3]], ['#F0FFFF', '#A2E3ED', '#649FC7']);
            p.polygon([[x - 1, y + 4], [x + 2, y - 5], [x + 5, y + 4]], ['#F0FFFF', '#ADE7F1', '#7EA5CE']);
            p.star(34, 20 + frame, '#E4FDFF', 2);
            break;
        case 'fighting':
            p.rect(x - 7, y + 3, 14, 2, '#D85F65');
            p.line(x - 7, y + 3, x + 4, y + 3, '#FFB39C');
            p.line(x + 7, y + 4, x + 11, y + 7 - frame, '#BF4E61', 2);
            p.rect(7, 27, 4, 3, palette.accentBase);
            p.rect(29, 27 - frame, 4, 3, palette.accentBase);
            break;
        case 'poison':
            p.ellipse(x - 3, y + 2, 3, 3, accent);
            p.ellipse(x + 3, y, 2, 2, accent);
            p.ring(34, 17 - frame * 2, 2, 2, '#BCDD8B');
            p.pixel(34, 16 - frame * 2, '#EEFFD0');
            break;
        case 'ground':
            p.polygon([[x - 6, y + 3], [x - 3, y - 1], [x + 3, y - 1], [x + 6, y + 3]], ['#F8DF9F', '#D5AA68', '#96714F']);
            p.polygon([[x - 7, face.y + 5], [x - 9, face.y], [x - 4, face.y + 4]], '#F8E8BC');
            p.polygon([[x + 4, face.y + 5], [x + 8, face.y], [x + 7, face.y + 6]], '#E8D3A5');
            break;
        case 'flying':
            p.polygon([[x - 6, y + 3], [x - 9, y - 3 + frame], [x - 3, y + 1]], '#F5EAD4');
            p.polygon([[x + 3, y + 3], [x + 9, y - 3 + frame], [x + 6, y + 5]], '#C8D9ED');
            p.line(5, 23 + frame, 10, 27, palette.secondaryHighlight, 2);
            p.line(30, 27, 35, 22 + frame, palette.secondaryHighlight, 2);
            break;
        case 'psychic':
            p.ring(x, Math.max(4, y - 1), 6, 2, '#FFE9B2');
            p.ellipse(5, 24 - frame * 2, 2, 2, accent);
            p.ellipse(34, 22 + frame, 2, 2, accent);
            p.pixel(x, y + 4, '#F7D0F0');
            break;
        case 'bug':
            p.line(x - 4, y + 3, x - 7, Math.max(3, y - 3), palette.outline);
            p.line(x + 4, y + 3, x + 7 + frame, Math.max(3, y - 3), palette.outline);
            p.ellipse(x - 7, Math.max(3, y - 3), 2, 2, accent);
            p.ellipse(x + 7 + frame, Math.max(3, y - 3), 2, 2, accent);
            break;
        case 'rock':
            p.polygon([[7, 25], [5, 16], [9, 13], [13, 24]], ['#E4DBC4', '#ACAC9B', '#6E7F85']);
            p.polygon([[29, 26], [30, 16], [34, 19], [34, 26]], ['#DEEBDB', '#96B8BC', '#687E98']);
            p.polygon([[x - 2, y + 3], [x, y - 3], [x + 4, y + 3]], accent);
            break;
        case 'ghost':
            p.line(29, 29, 35, 26 - frame, '#A8DEDA', 2);
            p.line(35, 26 - frame, 32, 22 - frame, '#DDF7E9', 2);
            p.polygon([[x - 3, y + 4], [x - 4, y], [x + frame, y - 4], [x + 3, y + 4]], ['#F0EDFF', '#CAC3E7', '#9991C2']);
            p.pixel(5, 15 + frame * 2, '#DDEEEA');
            break;
        case 'dragon':
            p.polygon([[x - 7, y + 4], [x - 7, y - 4], [x - 2, y + 3]], ['#FFEDD1', '#D7B780', '#A48068']);
            p.polygon([[x + 2, y + 3], [x + 7, y - 4], [x + 6, y + 5]], ['#FFEDD1', '#D7B780', '#A48068']);
            for (let index = 0; index < 3; index++) p.polygon([[24 + index * 3, 25], [25 + index * 3, 22], [27 + index * 3, 26]], accent);
            break;
        case 'dark':
            p.polygon([[x + 3, y - 3], [x - 2, y - 2], [x - 5, y + 1], [x - 4, y + 4], [x, y + 6], [x + 4, y + 4], [x - 1, y + 3], [x - 2, y], [x, y - 1]], '#E4CE9B');
            p.pixel(33, 18 - frame, palette.accentHighlight);
            break;
        case 'steel':
            p.rect(x - 6, y + 3, 12, 2, '#CDDDE1');
            p.rect(x - 6, y + 5, 12, 1, '#5E7A93');
            p.pixel(x - 5, y + 3, '#F4FAEE');
            p.pixel(x + 4, y + 3, '#F4FAEE');
            p.rect(10, 28, 2, 2, '#E3F3F0');
            p.rect(28, 28 - frame, 2, 2, '#BED3D6');
            break;
        case 'fairy':
            p.polygon([[x, y + 3], [x - 6, y - 1], [x - 7, y + 3], [x - 3, y + 5]], ['#FFE4EC', '#E9A6C4', '#B67EA6']);
            p.polygon([[x, y + 3], [x + 6, y - 1], [x + 7, y + 3], [x + 3, y + 5]], ['#FFE9F2', '#E6B6D2', '#AD8ABC']);
            p.ellipse(x, y + 3, 1, 2, '#FFF0BF');
            p.line(x - 3, y + 5, x - 5 - frame, y + 9, '#E8AFCC');
            p.star(34, 18 - frame, '#FFF0B4', 2);
            break;
        default:
            throw new RangeError('Unknown spirit type: ' + type);
        }
    }

    function drawFace(p, face, card, palette, variation) {
        const eyeStyle = (variation >>> 3) % 4;
        const eyeY = face.y - 2;
        [-1, 1].forEach(side => {
            const x = face.x + side * face.gap - 1;
            p.rect(x, eyeY, 3, 4, '#FFF9E9');
            p.rect(x + (side < 0 ? 1 : 0), eyeY + 1, 2, 3, palette.eyeColor);
            if (eyeStyle === 1) p.line(x - 1, eyeY, x + 2, eyeY - 1, palette.outline);
            if (eyeStyle === 2) p.rect(x, eyeY + 3, 3, 1, palette.shadow);
            if (eyeStyle === 3) p.rect(x, eyeY + 3, 3, 1, palette.secondaryBase);
            p.pixel(x + (side < 0 ? 1 : 0), eyeY + 1, '#FFFFFF');
            p.pixel(x + 1, eyeY + 3, '#A5D9E4');
        });
        p.pixel(face.x - face.gap - 2, face.y + 3, palette.accentBase);
        p.pixel(face.x + face.gap + 2, face.y + 3, palette.accentBase);
        if (card.archetype === 'winged') {
            p.polygon([[face.x - 2, face.y + 3], [face.x + 3, face.y + 3], [face.x, face.y + 6]], ['#FFF1BB', '#EBC06D', '#B88459']);
            return;
        }
        p.pixel(face.x, face.y + 3, palette.outline);
        p.line(face.x - 2, face.y + 5, face.x - 1, face.y + 6, palette.outline);
        p.line(face.x - 1, face.y + 6, face.x + 1, face.y + 6, palette.outline);
        p.pixel(face.x + 2, face.y + 5, palette.outline);
        if (card.primaryType === 'poison' || card.primaryType === 'bug') {
            p.pixel(face.x - 2, face.y + 6, '#FFF6DE');
            p.pixel(face.x + 2, face.y + 6, '#FFF6DE');
        }
        if (card.archetype === 'armored') p.pixel(face.x, face.y - 4, palette.accentHighlight);
    }

    function outline(buffer, color) {
        const { width, height, data } = buffer;
        const mask = new Uint8Array(width * height);
        for (let index = 0; index < mask.length; index++) mask[index] = data[index * 4 + 3];
        const p = painter(buffer);
        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                const index = y * width + x;
                if (!mask[index] && (mask[index - 1] || mask[index + 1] || mask[index - width] || mask[index + width])) p.pixel(x, y, color);
            }
        }
    }

    function generateFrame(card, palette, variation, frame) {
        const body = makeBuffer(PROCEDURAL_SIZE, PROCEDURAL_SIZE);
        const p = painter(body, -frame);
        const face = drawBody(p, card, palette, variation, frame);
        drawMotif(p, card.primaryType, face, palette, frame);
        if (card.secondaryType) {
            const accent = TYPE_COLORS[card.secondaryType][2];
            p.polygon([[19, 26], [21, 24], [23, 26], [21, 28]], [mix(accent, '#FFF5E0', 0.5), accent, palette.shadow]);
        }
        outline(body, palette.outline);
        drawFace(p, face, card, palette, variation);
        if (card.isAltColor) p.polygon([[4, 5], [6, 3], [8, 5], [6, 7]], card.rarity === 'RR' ? '#FDE047' : '#E879F9');
        if (card.isShiny || card.isDualEasterEgg) {
            const colors = card.rarity === 'RR' ? ['#FDE047', '#FEF08A']
                : card.isDualEasterEgg ? ['#FDE047', '#38BDF8', '#F472B6'] : ['#FEF08A', '#FFFFFF'];
            [[5, 11], [33, 6], [35, 31], [6, 31], [28, 3]].forEach((point, index) => {
                p.star(point[0], point[1] + ((index + frame) % 2), colors[(index + frame) % colors.length], (index + frame) % 2 + 1);
            });
        }
        const result = makeBuffer(PROCEDURAL_SIZE, PROCEDURAL_SIZE);
        painter(result).ellipse(20, 36, card.archetype === 'quadruped' ? 13 : 10, 2, palette.outline, 52);
        for (let index = 0; index < body.data.length; index += 4) {
            if (body.data[index + 3]) result.data.set(body.data.subarray(index, index + 4), index);
        }
        return result;
    }

    function generateBackdrop(card, width, height) {
        width = width === undefined ? ART_WIDTH : width;
        height = height === undefined ? ART_HEIGHT : height;
        if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
            throw new RangeError('Backdrop dimensions must be positive integers');
        }
        const buffer = makeBuffer(width, height);
        const p = painter(buffer);
        const random = mulberry32((card.seed ^ 0xA53C9E71) >>> 0);
        const scene = SCENES[card.primaryType];
        const full = height > width;
        const horizon = Math.round(height * (full ? 0.39 : 0.66));
        for (let y = 0; y < height; y++) {
            const band = Math.min(7, Math.floor(y / Math.max(1, horizon) * 7)) / 7;
            p.rect(0, y, width, 1, mix(scene[0], scene[1], band));
        }
        const night = scene[5] === 'night';
        p.ellipse(Math.round(width * 0.77), Math.round(horizon * 0.3), 8, 8, night ? '#F6E9C6' : '#FFF0C6');
        if (night) {
            for (let index = 0; index < 24; index++) p.star(Math.floor(random() * width), 3 + Math.floor(random() * horizon * 0.66), '#D8DBEF', index % 4 ? 1 : 2);
        } else {
            for (let index = 0; index < 6; index++) {
                const x = Math.floor(random() * width);
                const y = 6 + Math.floor(random() * horizon * 0.4);
                p.rect(x, y, 14, 3, mix(scene[1], '#FFFFFF', 0.35));
                p.rect(x + 4, y - 2, 8, 2, mix(scene[1], '#FFFFFF', 0.35));
            }
        }
        [0, 1].forEach(layer => {
            const points = [[0, horizon + 2]];
            for (let x = 0; x <= width + 12; x += 12) points.push([x, Math.round(horizon * (0.6 + layer * 0.16) - random() * horizon * 0.25)]);
            points.push([width, height], [0, height]);
            p.polygon(points, layer ? mix(scene[2], scene[3], 0.3) : scene[2]);
        });
        p.rect(0, horizon, width, height - horizon, scene[3]);
        p.rect(0, horizon, width, 2, scene[4]);
        if (scene[5] === 'ocean') {
            for (let y = horizon + 6; y < height; y += full ? 12 : 7) {
                for (let x = y % 17; x < width; x += 24) {
                    p.rect(x, y, 12, 1, scene[4]);
                    p.rect(x + 3, y + 1, 12, 1, '#B7E6DC');
                }
            }
        } else {
            p.polygon([[Math.round(width * 0.6), horizon + 2], [Math.round(width * 0.68), horizon + 2],
                [Math.round(width * 0.83), height], [Math.round(width * 0.38), height]], mix(scene[4], scene[3], 0.25));
        }
        for (let index = 0; index < (full ? 20 : 10); index++) {
            const x = Math.floor(random() * width);
            const y = horizon + 5 + Math.floor(random() * Math.max(1, height - horizon - 8));
            p.rect(x, y, 3 + index % 4, 1, mix(scene[4], scene[3], 0.4));
            if (scene[5] === 'forest' || scene[5] === 'meadow') {
                p.line(x, y, x - 1, y - 3, scene[4]);
                p.line(x, y, x + 2, y - 2, scene[4]);
                if (index % 3 === 0) p.pixel(x - 1, y - 4, '#F3D5B0');
            }
        }
        const sceneryCount = full ? 9 : 6;
        for (let index = 0; index < sceneryCount; index++) {
            const x = Math.floor(index * width / sceneryCount + random() * 9);
            const y = horizon + 2 + Math.floor(random() * 8);
            if (scene[5] === 'forest' || scene[5] === 'meadow') {
                p.rect(x - 1, y - 12, 3, 14, mix(scene[3], '#524958', 0.35));
                p.polygon([[x - 9, y - 4], [x, y - 30], [x + 9, y - 4]], mix(scene[2], scene[3], 0.25));
                p.polygon([[x - 7, y - 12], [x, y - 31], [x + 4, y - 12]], scene[4]);
            }
            if (scene[5] === 'ruins' || scene[5] === 'night') {
                p.rect(x, y - 13, 6, 14, scene[2]);
                p.rect(x - 1, y - 15, 8, 3, scene[4]);
                p.rect(x + 1, y - 10, 1, 10, scene[4]);
            }
            if (scene[5] === 'snow') p.polygon([[x - 8, y], [x + 1, y - 15], [x + 8, y]], ['#F0F8EF', '#C1DDE0', '#9CBACB']);
            if (scene[5] === 'volcano') {
                p.polygon([[x - 10, y], [x, y - 18], [x + 12, y]], scene[2]);
                p.line(x, y - 14, x + 4, y - 4, '#F4BB77', 2);
            }
            if (scene[5] === 'dunes') p.ellipse(x, y, 10, 3, scene[4]);
            if (scene[5] === 'clouds' || scene[5] === 'storm') p.rect(x - 5, y - 22, 16, 3, mix(scene[1], scene[2], 0.2));
        }
        for (let y = 3; y < height; y += 4) {
            for (let x = (y * 7 + (card.seed & 7)) % 13; x < width; x += 17) {
                const index = (y * width + x) * 4;
                const data = buffer.data;
                data[index] = Math.min(255, data[index] + 3);
                data[index + 1] = Math.min(255, data[index + 1] + 3);
                data[index + 2] = Math.min(255, data[index + 2] + 2);
            }
        }
        return buffer;
    }

    const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31,
        35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
    const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
        3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    const DISTANCE_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129,
        193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    const DISTANCE_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6,
        6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];

    function createHuffmanTable(lengths) {
        const maximum = Math.max(...lengths);
        const counts = new Uint16Array(maximum + 1);
        lengths.forEach(length => { if (length) counts[length]++; });
        const nextCode = new Uint16Array(maximum + 1);
        let code = 0;
        for (let length = 1; length <= maximum; length++) {
            code = (code + (counts[length - 1] || 0)) << 1;
            nextCode[length] = code;
        }
        const symbols = Array.from({ length: maximum + 1 }, () => Object.create(null));
        lengths.forEach((length, symbol) => {
            if (!length) return;
            let remaining = nextCode[length]++;
            let reversed = 0;
            for (let bit = 0; bit < length; bit++) {
                reversed = (reversed << 1) | (remaining & 1);
                remaining >>>= 1;
            }
            symbols[length][reversed] = symbol;
        });
        return { maximum, symbols };
    }

    const FIXED_LITERAL_LENGTHS = Array.from({ length: 288 }, (_, symbol) =>
        symbol <= 143 ? 8 : symbol <= 255 ? 9 : symbol <= 279 ? 7 : 8);
    const FIXED_LITERAL_TABLE = createHuffmanTable(FIXED_LITERAL_LENGTHS);
    const FIXED_DISTANCE_TABLE = createHuffmanTable(Array(32).fill(5));

    function inflateDeflate(input) {
        let bitOffset = 0;
        let output = [];
        function readBits(count) {
            let value = 0;
            for (let bit = 0; bit < count; bit++) {
                value |= ((input[bitOffset >>> 3] >>> (bitOffset & 7)) & 1) << bit;
                bitOffset++;
            }
            return value;
        }
        function readSymbol(table) {
            let code = 0;
            for (let length = 1; length <= table.maximum; length++) {
                code |= readBits(1) << (length - 1);
                const symbol = table.symbols[length][code];
                if (symbol !== undefined) return symbol;
            }
            throw new Error('Invalid Tuxemon atlas Huffman code');
        }
        function dynamicTables() {
            const literalCount = readBits(5) + 257;
            const distanceCount = readBits(5) + 1;
            const codeCount = readBits(4) + 4;
            const order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
            const codeLengths = Array(19).fill(0);
            for (let index = 0; index < codeCount; index++) codeLengths[order[index]] = readBits(3);
            const codeTable = createHuffmanTable(codeLengths);
            const lengths = [];
            while (lengths.length < literalCount + distanceCount) {
                const symbol = readSymbol(codeTable);
                if (symbol <= 15) lengths.push(symbol);
                else if (symbol === 16) {
                    const count = readBits(2) + 3;
                    lengths.push(...Array(count).fill(lengths[lengths.length - 1]));
                } else if (symbol === 17) lengths.push(...Array(readBits(3) + 3).fill(0));
                else lengths.push(...Array(readBits(7) + 11).fill(0));
            }
            return [createHuffmanTable(lengths.slice(0, literalCount)),
                createHuffmanTable(lengths.slice(literalCount))];
        }

        let lastBlock = false;
        while (!lastBlock) {
            lastBlock = Boolean(readBits(1));
            const blockType = readBits(2);
            if (blockType === 0) {
                bitOffset = (bitOffset + 7) & ~7;
                const length = readBits(16);
                if ((length ^ readBits(16)) !== 0xFFFF) throw new Error('Invalid Tuxemon atlas stored block');
                for (let index = 0; index < length; index++) output.push(readBits(8));
                continue;
            }
            if (blockType === 3) throw new Error('Unsupported Tuxemon atlas deflate block');
            const [literalTable, distanceTable] = blockType === 1
                ? [FIXED_LITERAL_TABLE, FIXED_DISTANCE_TABLE] : dynamicTables();
            while (true) {
                const symbol = readSymbol(literalTable);
                if (symbol < 256) output.push(symbol);
                else if (symbol === 256) break;
                else {
                    const lengthIndex = symbol - 257;
                    const length = LENGTH_BASE[lengthIndex] + readBits(LENGTH_EXTRA[lengthIndex]);
                    const distanceCode = readSymbol(distanceTable);
                    const distance = DISTANCE_BASE[distanceCode] + readBits(DISTANCE_EXTRA[distanceCode]);
                    for (let index = 0; index < length; index++) output.push(output[output.length - distance]);
                }
            }
        }
        return Uint8Array.from(output);
    }

    const TUXEMON_BUCKETS = Object.create(null);
    const TUXEMON_BY_ID = new Map(TUXEMON_ATLAS ? TUXEMON_ATLAS.map(sprite => [sprite.id, sprite]) : []);
    if (TUXEMON_ATLAS) {
        TUXEMON_ATLAS.forEach(function (sprite) {
            sprite.types.forEach(function (type) {
                if (!TUXEMON_BUCKETS[type]) TUXEMON_BUCKETS[type] = Object.create(null);
                const bucket = TUXEMON_BUCKETS[type][sprite.tierGroup] || (TUXEMON_BUCKETS[type][sprite.tierGroup] = []);
                bucket.push(sprite);
            });
        });
    }

    function atlasCandidates(card) {
        const groups = TUXEMON_BUCKETS[card.primaryType];
        if (!groups) throw new RangeError('Unknown Tuxemon sprite type: ' + card.primaryType);
        const tier = card.speciesTier === 'normal'
            ? card.evolutionStage === '基础·可进化' ? 'basic' : 'evolved' : card.speciesTier;
        const exact = groups[tier] || [];
        if (exact.length >= 8) return exact;
        const compatible = tier === 'basic' || tier === 'evolved'
            ? ['basic', 'evolved'] : ['pseudo', 'legendary', 'mythical'];
        return compatible.flatMap(group => groups[group] || []);
    }

    function decodeBase64(value) {
        if (typeof root.atob === 'function') {
            const decoded = root.atob(value);
            return Uint8Array.from(decoded, character => character.charCodeAt(0));
        }
        if (typeof Buffer !== 'undefined') return Uint8Array.from(Buffer.from(value, 'base64'));
        throw new Error('Base64 decoder is unavailable for the Tuxemon atlas');
    }

    function hslShiftColor(color, shift) {
        const [red, green, blue] = rgb(color).map(value => value / 255);
        const maximum = Math.max(red, green, blue);
        const minimum = Math.min(red, green, blue);
        const lightness = (maximum + minimum) / 2;
        if (lightness <= 0.12 || lightness >= 0.95) return color;
        const difference = maximum - minimum;
        let hue = 0;
        let saturation = 0;
        if (difference) {
            saturation = difference / (1 - Math.abs(2 * lightness - 1));
            if (maximum === red) hue = ((green - blue) / difference) % 6;
            else if (maximum === green) hue = (blue - red) / difference + 2;
            else hue = (red - green) / difference + 4;
            hue = (hue * 60 + shift + 360) % 360;
        }
        if (saturation < 0.14) return color;
        saturation = Math.min(1, saturation * 1.05);
        const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
        const section = hue / 60;
        const second = chroma * (1 - Math.abs(section % 2 - 1));
        let shifted;
        if (section < 1) shifted = [chroma, second, 0];
        else if (section < 2) shifted = [second, chroma, 0];
        else if (section < 3) shifted = [0, chroma, second];
        else if (section < 4) shifted = [0, second, chroma];
        else if (section < 5) shifted = [second, 0, chroma];
        else shifted = [chroma, 0, second];
        const offset = lightness - chroma / 2;
        return '#' + shifted.map(value => Math.round((value + offset) * 255).toString(16).padStart(2, '0')).join('');
    }

    function drawSparkle(buffer, x, y, color, radius) {
        const p = painter(buffer);
        p.line(x - radius, y, x + radius, y, color);
        p.line(x, y - radius, x, y + radius, color);
        p.pixel(x, y, '#FFFDF2');
    }

    function makeTuxemonFrames(card, sprite) {
        const runs = inflateDeflate(decodeBase64(sprite.rle));
        const source = new Uint8Array(SPRITE_SIZE * SPRITE_SIZE);
        let cursor = 0;
        let minX = SPRITE_SIZE;
        let maxX = -1;
        let minY = SPRITE_SIZE;
        let maxY = -1;
        for (let index = 0; index < runs.length; index += 2) {
            const count = runs[index];
            const color = runs[index + 1];
            for (let pixel = cursor; pixel < cursor + count; pixel++) {
                source[pixel] = color;
                if (color) {
                    const x = pixel % SPRITE_SIZE;
                    const y = Math.floor(pixel / SPRITE_SIZE);
                    minX = Math.min(minX, x);
                    maxX = Math.max(maxX, x);
                    minY = Math.min(minY, y);
                    maxY = Math.max(maxY, y);
                }
            }
            cursor += count;
        }
        if (cursor !== source.length || maxX < minX) throw new Error('Invalid Tuxemon atlas frame: ' + sprite.id);

        const sourceWidth = maxX - minX + 1;
        const sourceHeight = maxY - minY + 1;
        const scale = Math.min(2, 56 / sourceWidth, 56 / sourceHeight);
        const spriteWidth = Math.max(1, Math.round(sourceWidth * scale));
        const spriteHeight = Math.max(1, Math.round(sourceHeight * scale));
        const random = mulberry32((card.seed ^ 0xA17C39D5) >>> 0);
        const alternate = card.isAltColor;
        const hueShift = 120 + Math.floor(random() * 101);
        const colors = sprite.palette.map(color => color && alternate ? hslShiftColor(color, hueShift) : color);
        const horizontal = Math.floor((SPRITE_SIZE - spriteWidth) / 2);
        const vertical = 60 - spriteHeight + 1;
        const bounds = { left: horizontal, right: horizontal + spriteWidth - 1,
            top: vertical, bottom: vertical + spriteHeight - 1 };
        const frames = [makeBuffer(SPRITE_SIZE, SPRITE_SIZE), makeBuffer(SPRITE_SIZE, SPRITE_SIZE)];
        const shadowCenter = Math.round((bounds.left + bounds.right) / 2);
        const shadowRadius = Math.max(2, Math.min(18, Math.round((bounds.right - bounds.left + 1) * 0.38)));
        for (let x = Math.max(0, shadowCenter - shadowRadius); x <= Math.min(63, shadowCenter + shadowRadius); x++) {
            const distance = Math.abs(x - shadowCenter) / shadowRadius;
            const offset = (62 * SPRITE_SIZE + x) * 4;
            frames.forEach(frame => {
                frame.data[offset] = 48;
                frame.data[offset + 1] = 52;
                frame.data[offset + 2] = 76;
                frame.data[offset + 3] = Math.round((1 - distance) * 34);
            });
        }
        for (let y = 0; y < spriteHeight; y++) {
            const sourceY = minY + Math.min(sourceHeight - 1, Math.floor((y + 0.5) * sourceHeight / spriteHeight));
            for (let x = 0; x < spriteWidth; x++) {
                const sourceX = minX + Math.min(sourceWidth - 1, Math.floor((x + 0.5) * sourceWidth / spriteWidth));
                const index = source[sourceY * SPRITE_SIZE + sourceX];
                if (!index) continue;
                const color = rgb(colors[index]);
                const targetX = x + horizontal;
                const targetY = y + vertical;
                [targetY, targetY - 1].forEach((frameY, frameIndex) => {
                    const offset = (frameY * SPRITE_SIZE + targetX) * 4;
                    frames[frameIndex].data[offset] = color[0];
                    frames[frameIndex].data[offset + 1] = color[1];
                    frames[frameIndex].data[offset + 2] = color[2];
                    frames[frameIndex].data[offset + 3] = 255;
                });
            }
        }
        if (card.isShiny || card.isDualEasterEgg) {
            const colors = card.isDualEasterEgg ? ['#FDE047', '#38BDF8', '#F472B6'] : ['#FEF08A', '#FFFFFF'];
            for (let index = 0; index < (card.isDualEasterEgg ? 3 : 2); index++) {
                const span = Math.max(1, bounds.right - bounds.left - 4);
                const x = Math.max(1, Math.min(62, bounds.left + 2 + Math.floor(random() * span)));
                const y = Math.max(1, Math.min(58, bounds.top + 2 + Math.floor(random() * Math.max(1, bounds.bottom - bounds.top - 3)) - 1));
                drawSparkle(frames[1], x, y, colors[index], index === 0 ? 1 : 2);
            }
        }
        return frames;
    }

    function centerProceduralFrame(source) {
        const buffer = makeBuffer(SPRITE_SIZE, SPRITE_SIZE);
        const offsetX = Math.floor((SPRITE_SIZE - source.width) / 2);
        const offsetY = 22;
        for (let y = 0; y < source.height; y++) {
            for (let x = 0; x < source.width; x++) {
                const sourceOffset = (y * source.width + x) * 4;
                const targetOffset = ((y + offsetY) * SPRITE_SIZE + x + offsetX) * 4;
                buffer.data.set(source.data.subarray(sourceOffset, sourceOffset + 4), targetOffset);
            }
        }
        return buffer;
    }

    function generateSpriteBundle(card, options) {
        options = options || {};
        const palette = paletteFor(card);
        const random = mulberry32((card.seed ^ 0x51F15EED) >>> 0);
        const variation = Math.floor(random() * 65536);
        const backdropWidth = options.backdropWidth === undefined ? ART_WIDTH : options.backdropWidth;
        const backdropHeight = options.backdropHeight === undefined ? ART_HEIGHT : options.backdropHeight;
        const backdrop = generateBackdrop(card, backdropWidth, backdropHeight);
        const fullArtBackdrop = options.fullArtBackdrop || generateBackdrop(card, FULLART_WIDTH, FULLART_HEIGHT);
        let sprite = TUXEMON_BY_ID.get(card.spriteId);
        if (!sprite && TUXEMON_ATLAS) {
            const candidates = atlasCandidates(card);
            sprite = candidates[Math.floor(random() * candidates.length)];
        }
        const frames = sprite ? makeTuxemonFrames(card, sprite) : [
            centerProceduralFrame(generateFrame(card, palette, variation, 0)),
            centerProceduralFrame(generateFrame(card, palette, variation, 1))
        ];
        return {
            width: SPRITE_SIZE, height: SPRITE_SIZE, frameDuration: 650, palette,
            spriteId: sprite ? sprite.id : null, frames,
            backdrop: backdrop, fullArtBackdrop: fullArtBackdrop
        };
    }

    function drawBufferToContext(ctx, buffer, dx, dy, scale) {
        scale = scale === undefined ? 1 : scale;
        dx = dx === undefined ? 0 : dx;
        dy = dy === undefined ? 0 : dy;
        if (!Number.isInteger(scale) || scale < 1 || !Number.isInteger(dx) || !Number.isInteger(dy)) {
            throw new RangeError('Pixel drawing requires integer coordinates and a positive integer scale');
        }
        ctx.imageSmoothingEnabled = false;
        const { width, height, data } = buffer;
        for (let y = 0; y < height; y++) {
            let x = 0;
            while (x < width) {
                const index = (y * width + x) * 4;
                if (data[index + 3] === 0) { x++; continue; }
                let end = x + 1;
                while (end < width && data[(y * width + end) * 4] === data[index] &&
                    data[(y * width + end) * 4 + 1] === data[index + 1] &&
                    data[(y * width + end) * 4 + 2] === data[index + 2] &&
                    data[(y * width + end) * 4 + 3] === data[index + 3]) end++;
                ctx.fillStyle = 'rgba(' + data[index] + ',' + data[index + 1] + ',' + data[index + 2] + ',' + data[index + 3] / 255 + ')';
                ctx.fillRect(dx + x * scale, dy + y * scale, (end - x) * scale, scale);
                x = end;
            }
        }
    }

    const api = { SPRITE_SIZE, ART_WIDTH, ART_HEIGHT, FULLART_WIDTH, FULLART_HEIGHT,
        generateSpriteBundle, generateBackdrop, drawBufferToContext };
    root.PixelPoke = root.PixelPoke || {};
    root.PixelPoke.Sprite = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
