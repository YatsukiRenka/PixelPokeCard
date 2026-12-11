(function (root) {
    'use strict';

    if (root.location && (root.location.protocol === 'http:' || root.location.protocol === 'https:') && !root.document.querySelector('script[data-website-id="fd925e67-f824-446c-9373-5c223c97369e"]')) {
        const analytics = root.document.createElement('script');
        analytics.defer = true;
        analytics.src = 'https://cloud.umami.is/script.js';
        analytics.dataset.websiteId = 'fd925e67-f824-446c-9373-5c223c97369e';
        root.document.head.appendChild(analytics);
    }

    const P = root.PixelPoke;
    const { Data, Generator, Sprite, CardPNG, Packs, Storage, Audio, HoloFX } = P;
    const $ = selector => root.document.querySelector(selector);
    const $$ = selector => Array.from(root.document.querySelectorAll(selector));
    const STAT_LABELS = { hp: 'HP', atk: '攻击', def: '防御', spa: '特攻', spd: '特防', spe: '速度' };
    const RARITY_COLORS = { C: '#94A3B8', U: '#38BDF8', R: '#2563EB', RR: '#FACC15', SR: '#F97316', UR: '#A855F7' };
    const ICON_PIXELS = {
        pack: [[3,1,2,2],[7,1,2,2],[11,1,2,2],[3,3,10,2],[3,5,2,7],[11,5,2,7],[3,12,10,2],[3,14,2,1],[7,14,2,1],[11,14,2,1],[7,6,2,1],[6,7,4,2],[7,9,2,1]],
        divine: [[7,1,2,4],[7,11,2,4],[1,7,4,2],[11,7,4,2],[3,3,2,2],[11,3,2,2],[3,11,2,2],[11,11,2,2],[7,7,2,2]],
        trophy: [[4,2,8,6],[2,3,2,4],[12,3,2,4],[6,8,4,3],[4,11,8,2],[3,13,10,2]],
        dex: [[2,2,2,12],[4,2,10,2],[4,12,10,2],[12,4,2,8],[6,5,4,2],[6,7,1,2],[9,7,1,2],[6,9,4,1]],
        'sound-on': [[2,6,3,4],[5,4,3,8],[8,2,2,12],[11,4,2,8],[13,6,1,4]],
        'sound-off': [[2,6,3,4],[5,4,3,8],[10,5,2,2],[12,7,2,2],[10,9,2,2],[12,5,2,2],[10,7,2,2],[12,9,2,2]],
        'theme-dark': [[5,2,4,2],[3,4,3,2],[2,6,3,4],[3,10,3,2],[5,12,6,2],[6,10,6,2],[11,8,2,2],[12,1,2,1],[11,2,4,2],[12,4,2,1]],
        'theme-light': [[6,5,4,6],[5,6,6,4],[7,1,2,3],[7,12,2,3],[1,7,3,2],[12,7,3,2],[3,3,2,2],[11,3,2,2],[3,11,2,2],[11,11,2,2]],
        'star-solid': [[7,1,2,4],[5,5,6,2],[2,7,12,2],[4,9,8,2],[3,11,4,3],[9,11,4,3]],
        'star-outline': [[7,1,2,4],[5,5,2,2],[9,5,2,2],[2,7,4,2],[10,7,4,2],[4,9,2,2],[10,9,2,2],[5,11,2,2],[9,11,2,2],[6,13,4,2]],
        lock: [[6,1,4,2],[4,3,2,4],[10,3,2,4],[3,7,10,2],[3,9,4,4],[9,9,4,4],[7,12,2,1],[3,13,10,2]],
        info: [[4,2,8,2],[2,4,2,8],[12,4,2,8],[4,12,8,2],[7,5,2,2],[7,8,2,3]],
        flip: [[3,2,8,2],[2,4,2,3],[4,7,7,2],[10,5,2,2],[12,7,2,3],[5,12,8,2],[4,10,2,2],[2,12,2,2]],
        close: [[3,2,2,2],[5,4,2,2],[7,6,2,2],[9,8,2,2],[11,10,2,2],[3,12,2,2],[5,10,2,2],[7,8,2,2],[9,6,2,2],[11,4,2,2]],
        copy: [[2,1,9,2],[2,3,2,8],[4,5,10,2],[4,7,2,6],[12,7,2,6],[4,13,10,2]],
        download: [[7,1,2,7],[4,6,3,3],[9,6,3,3],[3,10,10,2],[2,12,12,2]],
        check: [[2,8,3,3],[5,10,2,2],[7,8,2,2],[9,6,2,2],[11,4,3,3]],
        'chevron-l': [[9,3,2,2],[7,5,2,2],[5,7,2,2],[7,9,2,2],[9,11,2,2]],
        'chevron-r': [[5,3,2,2],[7,5,2,2],[9,7,2,2],[7,9,2,2],[5,11,2,2]],
        'tier-pseudo': [[6,1,4,2],[3,3,10,2],[2,5,12,7],[4,12,8,2],[6,6,4,4,1]],
        'tier-legend': [[2,4,4,3,1],[10,4,4,3,1],[4,3,8,7],[6,10,4,3],[4,13,8,2],[7,5,2,3,1]],
        'tier-mythical': [[7,1,2,5,1],[5,5,6,2,1],[2,7,4,2],[10,7,4,2],[6,9,4,4,1]],
        gyro: [[7,1,2,3],[5,4,6,2],[3,6,2,5],[11,6,2,5],[5,11,6,2],[7,13,2,2],[7,7,2,3]],
        'medal-locked': [[6,1,4,2],[3,3,2,2],[11,3,2,2],[2,5,2,6],[12,5,2,6],[3,11,2,2],[11,11,2,2],[6,13,4,2]]
    };
    const SVG_NS = 'http://www.w3.org/2000/svg';
    function pixelIcon(name, size = 16) {
        const svg = root.document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('class', 'px-icon');
        svg.setAttribute('viewBox', '0 0 16 16');
        svg.setAttribute('width', String(size));
        svg.setAttribute('height', String(size));
        svg.setAttribute('shape-rendering', 'crispEdges');
        svg.setAttribute('aria-hidden', 'true');
        (ICON_PIXELS[name] || ICON_PIXELS.info).forEach(([x, y, width, height, highlight]) => {
            const rect = root.document.createElementNS(SVG_NS, 'rect');
            rect.setAttribute('x', String(x));
            rect.setAttribute('y', String(y));
            rect.setAttribute('width', String(width));
            rect.setAttribute('height', String(height));
            rect.setAttribute('fill', 'currentColor');
            if (highlight) rect.setAttribute('class', 'px-hi');
            svg.appendChild(rect);
        });
        return svg;
    }
    function pixelIconSlot(name, size = 16) {
        const slot = element('span', 'icon-slot');
        slot.appendChild(pixelIcon(name, size));
        return slot;
    }
    function renderIcons(container) {
        container.querySelectorAll('[data-icon]').forEach(slot => {
            slot.replaceChildren(pixelIcon(slot.dataset.icon, Number(slot.dataset.iconSize) || 16));
            slot.setAttribute('aria-hidden', 'true');
        });
    }

    function trackEvent(name, data) {
        if (root.umami && typeof root.umami.track === 'function') root.umami.track(name, data);
    }

    function trackBigHit(cards, godPack = false) {
        const hits = cards.filter(card => card.rarity === 'UR' || card.isDualEasterEgg || ['legendary', 'mythical'].includes(card.speciesTier));
        if (godPack && hits.length === 0) hits.push(cards[0]);
        hits.forEach(card => trackEvent('big_hit', { rarity: card.rarity, tier: card.speciesTier || 'normal', dual: Boolean(card.isDualEasterEgg) }));
    }
    const EMBLEMS = {
        slim: ['000000000000','000111111000','001111111100','011222222110','011222222110','011113311110','011113311110','011444444110','011444444110','001111111100','000111111000','000000000000'],
        fat: ['100001100001','110011110011','111111111111','011111111110','001111111100','000122221000','000122221000','001111111100','011211112110','112211112211','111100001111','000000000000'],
        theme_flame: ['000000100000','000001100000','000011110000','000111110100','001112111100','001122211100','011222221110','011222221110','011223322110','001223322100','000111111000','000000000000'],
        theme_ocean: ['000000000000','000111100000','001122110000','011222211100','112211122110','122100012211','111000001221','000111100111','001222211000','112211122111','122100012221','111000001111'],
        theme_forest: ['000000000110','000000111110','000011222110','000112221110','001122211100','011222111000','011221110000','011211100000','001111000000','001100000000','011000000000','000000000000'],
        theme_mystic: ['000111110000','001122100000','011221000000','012210000000','112210000100','122210001110','122210011211','112221001110','012222100100','011222211000','001111110000','000000000000'],
        theme_iron: ['000001100000','001111111100','011222222110','011221122110','011211112110','011211112110','001211112100','001221122100','000122221000','000011110000','000001100000','000000000000'],
        special_holo: ['000001100000','000012210000','000122221000','001222222100','012221122210','122211112221','012221122210','001222222100','000122221000','000012210000','000001100000','000000000000'],
        special_alt: ['000001100000','000012210000','000112221000','001112222100','011112222210','111112222221','011112222210','001112222100','000112221000','000012210000','000001100000','000000000000'],
        special_shiny: ['000001100000','000001100000','000012210000','000012210000','001112211100','112222222211','112222222211','001112211100','000012210000','000012210000','000001100000','000001100000'],
        special_fullart: ['111111111111','122222222221','120000000021','120000110021','120001221021','120012222121','120122222221','121222112221','122221001221','122210000121','122222222221','111111111111'],
        legend_gold_fat: ['100001100001','110011110011','111111111111','011111111110','001112211100','000122221000','111222222111','012222222210','001122221100','000112211000','000111111000','000000000000']
    };
    const bundleCache = new Map();
    const detailCleanups = new Map();
    const copyTimers = new WeakMap();
    let recentPulls = [];
    let telemetrySignature = '';
    let currentCard = Generator.generateFromSeed(0);
    let activeMode = 'packs';
    let selectedPack = 'slim';
    let packResult = null;
    let sealedPackResult = null;
    const pendingSealedPacks = new Map();
    let newCardIds = new Set();
    let revealedCount = 0;
    let revealBusy = false;
    let packBusy = false;
    let revealGeneration = 0;
    let revealAdvanceTimer = null;
    let summaryFilter = 'all';
    let tearCleanup = null;
    let focusCards = [];
    let focusIndex = 0;
    let modalReturnFocus = null;
    let drawerReturnFocus = null;
    let toastTimer = 0;
    let toastDeadline = 0;
    let toastRemaining = 4500;
    let statusTimer = 0;
    let theme = 'dark';
    let effectReturnFocus = null;

    function getTheme() {
        if (Storage && typeof Storage.getTheme === 'function') return Storage.getTheme() === 'light' ? 'light' : 'dark';
        try { return root.localStorage.getItem('pixelpoke-theme') === 'light' ? 'light' : 'dark'; }
        catch (error) { if (error.name !== 'SecurityError') throw error; return 'dark'; }
    }

    function setTheme(value) {
        theme = value === 'light' ? 'light' : 'dark';
        root.document.documentElement.dataset.theme = theme;
        const button = $('#theme-toggle');
        if (button) {
            const light = theme === 'light';
            button.querySelector('[data-icon]').replaceChildren(pixelIcon(light ? 'theme-light' : 'theme-dark'));
            button.querySelector('.desktop-label').textContent = light ? '浅色' : '深色';
            button.setAttribute('aria-label', light ? '切换到深色主题' : '切换到浅色主题');
            button.setAttribute('aria-pressed', String(light));
        }
        if (Storage && typeof Storage.setTheme === 'function') Storage.setTheme(theme);
        else {
            try { root.localStorage.setItem('pixelpoke-theme', theme); }
            catch (error) { if (error.name !== 'SecurityError') throw error; }
        }
    }

    function effectDetails(title, body, meta = {}) {
        return { title, body, meta };
    }

    function renderEffectContent(host, details) {
        host.replaceChildren();
        const title = element('strong', 'effect-title', details.title);
        const badges = element('div', 'effect-badges');
        const move = details.meta.move;
        if (move) {
            const category = element('span', 'move-category', move.category === '物理' ? '物' : move.category === '特殊' ? '特' : '变');
            category.dataset.category = move.category;
            category.setAttribute('aria-label', move.category);
            badges.append(typeBadge(move.type), category);
        } else {
            badges.appendChild(element('span', 'effect-badge' + (details.meta.hiddenAbility ? ' is-hidden-ability' : ''), details.meta.role));
        }
        host.append(title, badges);
        if (details.meta.stats) host.appendChild(element('p', 'effect-stats', details.meta.stats));
        host.appendChild(element('p', 'effect-body', details.body));
    }

    function hideEffectSheet() {
        $('#effect-sheet').hidden = true;
        $('#effect-scrim').hidden = true;
        root.document.body.classList.remove('effect-open');
        if (effectReturnFocus && effectReturnFocus.isConnected) effectReturnFocus.focus({ preventScroll: true });
        effectReturnFocus = null;
    }

    function showEffect(trigger, details) {
        if (root.innerWidth < 960 || root.matchMedia('(hover: none)').matches) {
            effectReturnFocus = trigger;
            $('#effect-sheet-title').textContent = details.title;
            renderEffectContent($('#effect-sheet-body'), details);
            $('#effect-sheet').hidden = false;
            $('#effect-scrim').hidden = false;
            root.document.body.classList.add('effect-open');
            $('#effect-sheet-close').focus({ preventScroll: true });
            return;
        }
        const tooltip = $('#effect-tooltip');
        renderEffectContent(tooltip, details);
        tooltip.hidden = false;
        const rect = trigger.getBoundingClientRect();
        const width = 288;
        const height = tooltip.offsetHeight;
        const left = Math.max(12, Math.min(root.innerWidth - width - 12, rect.left + rect.width / 2 - width / 2));
        const above = rect.top >= height + 20;
        tooltip.style.left = left + 'px';
        tooltip.style.top = Math.max(12, Math.min(root.innerHeight - height - 12, above ? rect.top - height - 8 : rect.bottom + 8)) + 'px';
    }

    function hideEffectTooltip() {
        const tooltip = $('#effect-tooltip');
        if (tooltip) tooltip.hidden = true;
    }

    function bindEffectTrigger(trigger, details) {
        trigger.type = 'button';
        const showDesktopEffect = () => {
            if (root.innerWidth >= 960 && !root.matchMedia('(hover: none)').matches) showEffect(trigger, details);
        };
        trigger.addEventListener('mouseenter', showDesktopEffect);
        trigger.addEventListener('mouseleave', hideEffectTooltip);
        trigger.addEventListener('focus', showDesktopEffect);
        trigger.addEventListener('blur', hideEffectTooltip);
        trigger.addEventListener('click', event => { event.stopPropagation(); showEffect(trigger, details); });
    }

    function element(tag, className, text) {
        const node = root.document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function actionButton(text, className, handler) {
        const button = element('button', className, text);
        button.type = 'button';
        button.addEventListener('click', handler);
        return button;
    }

    function getBundle(card) {
        if (!bundleCache.has(card.seed)) bundleCache.set(card.seed, Sprite.generateSpriteBundle(card));
        const bundle = bundleCache.get(card.seed);
        if (bundleCache.size > 64) bundleCache.delete(bundleCache.keys().next().value);
        return bundle;
    }

    function typeBadge(type, className = 'type-badge', suffix = '') {
        const info = Data.TYPE_MAP[type];
        const badge = element('span', className, info.name + suffix);
        badge.style.setProperty('--badge-bg', info.color);
        badge.style.setProperty('--badge-ink', info.textColor);
        return badge;
    }

    function typeBadges(card) {
        const badges = element('div', 'type-badges');
        badges.appendChild(typeBadge(card.primaryType));
        if (card.secondaryType) badges.appendChild(typeBadge(card.secondaryType));
        return badges;
    }

    function rarityBadge(card) {
        const badge = element('span', 'rarity-emblem', card.rarity);
        badge.style.setProperty('--rarity-bg', RARITY_COLORS[card.rarity]);
        badge.style.setProperty('--rarity-ink', card.rarity === 'RR' ? '#422006' : card.rarity === 'SR' ? '#431407' : ['C', 'U'].includes(card.rarity) ? '#121A2D' : '#FFFFFF');
        return badge;
    }

    function eggBadges(card) {
        const wrap = element('span', 'egg-badges');
        if (card.isDualEasterEgg) { const badge = element('span', 'egg-badge dual'); badge.append(pixelIcon('star-solid', 12), root.document.createTextNode('双耀')); wrap.appendChild(badge); }
        if (card.isAltColor) { const badge = element('span', 'egg-badge alt' + (card.isDualEasterEgg ? ' micro' : ''), card.isDualEasterEgg ? '异色' : '异色'); if (!card.isDualEasterEgg) badge.prepend(pixelIcon('star-solid', 12)); wrap.appendChild(badge); }
        if (card.isShiny) { const badge = element('span', 'egg-badge shiny' + (card.isDualEasterEgg ? ' micro' : ''), card.isDualEasterEgg ? '闪光' : '闪光'); if (!card.isDualEasterEgg) badge.prepend(pixelIcon('star-solid', 12)); wrap.appendChild(badge); }
        return wrap;
    }

    function tierCrest(card, compact = false, iconOnly = false) {
        const tier = ['pseudo', 'legendary', 'mythical'].includes(card.speciesTier) ? card.speciesTier : 'normal';
        if (tier === 'normal') return null;
        const labels = { pseudo: '准传说', legendary: '传说', mythical: '幻兽' };
        const crest = element('span', 'tier-crest tier-' + tier + (compact ? ' is-compact' : '') + (iconOnly ? ' is-icon-only' : ''), iconOnly ? '' : compact ? ({ pseudo: '准传', legendary: '传说', mythical: '幻兽' }[tier]) : labels[tier]);
        crest.setAttribute('aria-label', labels[tier]);
        crest.title = labels[tier];
        crest.prepend(pixelIcon('tier-' + (tier === 'legendary' ? 'legend' : tier), iconOnly ? 14 : 16));
        return crest;
    }

    function artDimensions(card) {
        const mobile = root.innerWidth < 960;
        if (card.rarity === 'SR') return mobile ? [352, 524] : root.innerWidth >= 1600 ? [432, 616] : [412, 592];
        return mobile ? [320, 192] : [384, 224];
    }

    function spiritScale(card, fullArt = false, mobile = root.innerWidth < 960) {
        const { width } = getBundle(card);
        if (fullArt) return width === 64 ? (mobile ? 2 : 3) : (mobile ? 4 : 5);
        return width === 64 ? (mobile ? 2 : 3) : 4;
    }

    function drawSprite(canvas, card, frame = 0, scale = spiritScale(card)) {
        const context = canvas.getContext('2d');
        const bundle = getBundle(card);
        const sprite = bundle.frames[frame];
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.imageSmoothingEnabled = false;
        Sprite.drawBufferToContext(context, sprite, Math.floor((canvas.width - bundle.width * scale) / 2), Math.floor((canvas.height - bundle.height * scale) / 2), scale);
    }

    function drawArt(canvas, card, frame = 0, fullArt = false) {
        const context = canvas.getContext('2d');
        const mobile = root.innerWidth < 960;
        context.clearRect(0, 0, canvas.width, canvas.height);
        const backdropScale = 2;
        const backdrop = Sprite.generateBackdrop(card, Math.floor(canvas.width / backdropScale), Math.floor(canvas.height / backdropScale));
        Sprite.drawBufferToContext(context, backdrop, 0, 0, backdropScale);
        if (!fullArt && !['RR', 'SR'].includes(card.rarity)) {
            const bundle = getBundle(card);
            const scale = spiritScale(card, false, mobile);
            const sprite = bundle.frames[frame];
            const x = Math.round((canvas.width - bundle.width * scale) / 2);
            const y = canvas.height - bundle.height * scale - (mobile ? 8 : 12);
            Sprite.drawBufferToContext(context, sprite, x, Math.max(0, y), scale);
        }
    }

    function spriteLayer(card, className, scale) {
        const canvas = element('canvas', className);
        const bundle = getBundle(card);
        canvas.width = bundle.width * scale;
        canvas.height = bundle.height * scale;
        canvas.style.width = canvas.width + 'px';
        canvas.style.height = canvas.height + 'px';
        canvas.dataset.seed = String(card.seed);
        canvas.dataset.spriteScale = String(scale);
        canvas.setAttribute('aria-hidden', 'true');
        drawSprite(canvas, card, 0, scale);
        return canvas;
    }

    function makeArt(card) {
        const canvas = element('canvas', 'sprite-art');
        [canvas.width, canvas.height] = artDimensions(card);
        canvas.dataset.seed = String(card.seed);
        canvas.dataset.fullart = String(card.rarity === 'SR');
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', card.name + '的像素立绘');
        drawArt(canvas, card, 0, card.rarity === 'SR');
        return canvas;
    }

    function miniSprite(card, size = 64) {
        const bundle = getBundle(card);
        const scale = Math.max(1, Math.floor(size / bundle.width));
        const canvas = element('canvas', 'mini-sprite');
        canvas.width = bundle.width * scale;
        canvas.height = bundle.height * scale;
        canvas.setAttribute('aria-hidden', 'true');
        const context = canvas.getContext('2d');
        context.imageSmoothingEnabled = false;
        Sprite.drawBufferToContext(context, bundle.frames[0], 0, 0, scale);
        return canvas;
    }

    function cardHeader(card, back) {
        const header = element('header', 'card-header');
        const top = element('div', 'head-line');
        const evolution = element('span', 'evolution-pill', card.evolutionStage);
        if (back) top.append(element('span', 'card-id', card.id));
        else top.append(evolution);
        const crest = tierCrest(card);
        if (crest) top.appendChild(crest);
        if (back) top.appendChild(evolution);
        else top.appendChild(element('span', 'card-gender', card.gender));
        const name = element('div', 'card-name-line');
        name.append(element('h3', 'card-name', card.name), typeBadges(card));
        header.append(top, name);
        return header;
    }

    function makeFront(card, content) {
        content.appendChild(cardHeader(card, false));
        const art = element('div', 'art-window');
        art.appendChild(makeArt(card));
        if (card.rarity === 'RR') art.appendChild(spriteLayer(card, 'sprite-popout', spiritScale(card)));
        if (card.rarity === 'SR') art.appendChild(spriteLayer(card, 'sr-spirit', spiritScale(card, true)));
        if (card.isShiny || card.isAltColor) {
            const sparkles = element('div', 'card-sparkles');
            sparkles.setAttribute('aria-hidden', 'true');
            if (card.isShiny) for (let index = 0; index < 4; index++) sparkles.appendChild(element('i', 'pixel-star'));
            if (card.isAltColor) sparkles.appendChild(element('i', 'alt-corner'));
            art.appendChild(sparkles);
        }
        content.appendChild(art);
        content.appendChild(element('div', 'info-strip card-panel', card.category + ' · ' + card.heightM + 'm · ' + card.weightKg + 'kg · ' + card.pokedexColor));
        const moves = element('div', 'moves-block');
        card.moves.forEach(move => {
            const row = element('button', 'move-row card-panel');
            row.type = 'button';
            const category = element('span', 'move-category', move.category === '物理' ? '物' : move.category === '特殊' ? '特' : '变');
            category.dataset.category = move.category;
            category.setAttribute('aria-label', move.category);
            const info = element('span', 'move-info');
            info.appendChild(pixelIcon('info', 12));
            row.append(typeBadge(move.type), element('span', 'move-name', move.name), category, element('span', 'move-power', move.power === null ? '·' : String(move.power)), info);
            const stats = '威力 ' + (move.power === null ? '·' : move.power) + ' · 命中 ' + (move.accuracy === null ? '必中' : move.accuracy + '%');
            bindEffectTrigger(row, effectDetails(move.name, move.effect || '暂无效果说明。', { move, stats }));
            moves.appendChild(row);
        });
        const footer = element('footer', 'card-footer card-panel');
        footer.appendChild(element('span', 'card-id', card.id));
        if (card.sourceName) footer.appendChild(element('span', 'footer-source-word', '「' + card.sourceName + '」'));
        else footer.appendChild(element('span', 'footer-source-word is-empty', ''));
        footer.append(eggBadges(card), rarityBadge(card));
        content.append(moves, footer);
    }

    function statColor(value) {
        if (value < 50) return '#DC2626';
        if (value < 80) return '#D97706';
        if (value < 110) return '#16A34A';
        if (value < 140) return '#0284C7';
        return '#7C3AED';
    }

    function makeStats(card) {
        const stats = element('section', 'stats-block card-panel');
        const head = element('div', 'stat-table-head');
        head.append(element('span', '', '能力'), element('span', '', '种族值'), element('span'), element('span', '', '能力值'));
        stats.appendChild(head);
        const rows = element('div', 'stat-rows');
        Object.keys(STAT_LABELS).forEach(key => {
            const row = element('div', 'stat-row');
            row.dataset.stat = key;
            const bar = element('span', 'stat-bar');
            const fill = element('i');
            fill.style.setProperty('--bar-width', Math.min(100, Math.round(card.baseStats[key] / 200 * 100 / 4) * 4) + '%');
            fill.style.setProperty('--bar-color', statColor(card.baseStats[key]));
            bar.appendChild(fill);
            const value = element('span', 'final-value');
            const arrowType = card.nature.up === key ? 'up' : card.nature.down === key ? 'down' : '';
            const arrow = element('span', 'nature-arrow ' + arrowType, arrowType === 'up' ? '↑' : arrowType === 'down' ? '↓' : '·');
            if (arrowType) arrow.setAttribute('aria-label', arrowType === 'up' ? '性格加成' : '性格削弱');
            else arrow.setAttribute('aria-hidden', 'true');
            value.append(root.document.createTextNode(String(card.finalStats[key])), arrow);
            row.append(element('span', 'stat-label', STAT_LABELS[key]), bar, element('span', 'base-value', String(card.baseStats[key])), value);
            rows.appendChild(row);
        });
        const summary = element('footer', 'stats-summary');
        summary.append(element('b', 'mono', '总和 ' + card.bst), element('span', '', '性格 · ' + card.nature.name), element('span', 'iv-verdict' + (card.isDualEasterEgg ? ' is-dual' : ''), card.ivVerdict));
        stats.append(rows, summary);
        return stats;
    }

    function makeMatchups(card) {
        const block = element('section', 'matchup-block card-panel');
        block.appendChild(element('h3', 'block-label', '属性克制'));
        const groups = [
            ['弱点', [...card.defense.quadWeak.map(type => [type, ' 4×']), ...card.defense.weak.map(type => [type, ' 2×'])]],
            ['抗性', [...card.defense.resist.map(type => [type, ' 0.5×']), ...card.defense.quadResist.map(type => [type, ' 0.25×'])]],
            ['免疫', card.defense.immune.map(type => [type, ' 0×'])]
        ];
        groups.forEach(([label, values]) => {
            const row = element('div', 'matchup-row');
            const pills = element('div', 'matchup-pills');
            values.forEach(([type, multiplier]) => pills.appendChild(typeBadge(type, 'matchup-pill', multiplier)));
            if (values.length === 0) pills.appendChild(element('span', 'matchup-pill none', '无'));
            row.append(element('span', 'matchup-label', label), pills);
            block.appendChild(row);
        });
        return block;
    }

    function makeBack(card, content) {
        content.appendChild(cardHeader(card, true));
        const abilities = element('section', 'abilities-block card-panel');
        abilities.appendChild(element('h3', 'block-label', '特性'));
        const primaryRow = element('div', 'ability-row');
        primaryRow.appendChild(abilityButton(card, 'primary', card.abilities.primary, '第一特性'));
        if (card.abilities.secondary) primaryRow.appendChild(abilityButton(card, 'secondary', card.abilities.secondary, '第二特性'));
        const hiddenRow = element('div', 'ability-row');
        if (card.abilities.hidden === null) hiddenRow.appendChild(element('span', 'hidden-ability-absent', '隐藏特性：无'));
        else hiddenRow.appendChild(abilityButton(card, 'hidden', card.abilities.hidden, '隐藏特性'));
        abilities.append(primaryRow, hiddenRow);
        content.append(abilities, makeStats(card), makeMatchups(card));
    }

    function abilityButton(card, key, name, role) {
        const button = element('button', 'ability-chip' + (key === 'hidden' ? ' is-hidden-ability' : ''), name);
        button.appendChild(pixelIcon('info', 12));
        bindEffectTrigger(button, effectDetails(name, card.abilities.descriptions[key] || Data.getAbilityDescription(name), { role, hiddenAbility: key === 'hidden' }));
        return button;
    }

    function makeCardFace(card, back = false) {
        const face = element('div', 'card-face ' + (back ? 'back-face' : 'front-face'));
        const tilt = element('article', 'card-tilt-layer');
        tilt.dataset.rarity = card.rarity;
        tilt.dataset.dual = String(card.isDualEasterEgg);
        tilt.dataset.cardId = card.id;
        tilt.setAttribute('aria-label', card.name + (back ? '背面数据' : '正面卡牌'));
        if (card.rarity === 'SR') {
            const canvas = element('canvas', 'card-fullart');
            [canvas.width, canvas.height] = artDimensions(card);
            canvas.setAttribute('aria-hidden', 'true');
            Sprite.drawBufferToContext(canvas.getContext('2d'), Sprite.generateBackdrop(card, Math.floor(canvas.width / 2), Math.floor(canvas.height / 2)), 0, 0, 2);
            tilt.appendChild(canvas);
        }
        const content = element('div', 'card-content');
        if (back) makeBack(card, content);
        else makeFront(card, content);
        tilt.append(content, element('div', 'card-holo-foil'));
        if (card.rarity === 'UR') for (let index = 0; index < 4; index++) tilt.appendChild(element('i', 'corner-star corner-star-' + index));
        tilt.appendChild(element('div', 'card-glare'));
        face.appendChild(tilt);
        return face;
    }

    function setCurrent(card) {
        currentCard = card;
        $$('.collection-row').forEach(row => row.classList.toggle('is-active', row.dataset.id === card.id));
    }

    function toggleFlip(stage) {
        if (root.innerWidth >= 960) return;
        const flipper = stage.querySelector('.card-flipper');
        const flipped = flipper.classList.toggle('is-flipped');
        flipper.classList.add('is-flipping');
        stage.querySelectorAll('.card-tilt-layer').forEach(layer => layer.dispatchEvent(new Event('tilt-reset')));
        const button = stage.querySelector('.flip-button');
        button.replaceChildren(pixelIcon('flip'), root.document.createTextNode(flipped ? ' 翻回正面' : ' 翻面查看数据'));
        button.setAttribute('aria-pressed', String(flipped));
        Audio.play('card-flip');
        root.setTimeout(() => flipper.classList.remove('is-flipping'), HoloFX.reducedMotion() ? 0 : 440);
    }

    function renderDetail(container, card) {
        hideEffectTooltip();
        if (detailCleanups.has(container)) detailCleanups.get(container)();
        container.replaceChildren();
        setCurrent(card);
        container.dataset.cardId = card.id;
        const stage = element('div', 'card-stage');
        const flipper = element('div', 'card-flipper');
        flipper.tabIndex = root.innerWidth < 960 ? 0 : -1;
        flipper.setAttribute('aria-label', '精灵卡牌，移动端点击翻面');
        flipper.append(makeCardFace(card), makeCardFace(card, true));
        flipper.addEventListener('click', event => { if (HoloFX.consumeTiltClick(flipper)) { event.stopPropagation(); return; } toggleFlip(stage); });
        flipper.addEventListener('keydown', event => {
            if (event.target !== flipper) return;
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleFlip(stage); }
        });
        const flip = actionButton('翻面查看数据', 'flip-button', () => toggleFlip(stage));
        flip.prepend(pixelIcon('flip'));
        flip.setAttribute('aria-pressed', 'false');
        stage.append(flipper, flip);
        const tools = element('div', 'card-utilities card-tools');
        const share = actionButton('复制分享链接', 'share-button', () => copyText(buildShareLink(card), share, '已复制链接'));
        const collect = actionButton('', 'collect-button', () => {
            Storage.toggleCollect(card);
            syncCollectionButtons();
            renderHeader();
            renderCollection();
            unlockAchievements();
            showStorageNotice();
        });
        collect.dataset.id = card.id;
        const download = actionButton('保存双面卡 PNG', 'save-card-button', () => exportImage(download, () => CardPNG.downloadCardPNG(card, getBundle(card)), 'card'));
        const gyro = actionButton('体感倾斜', 'gyro-toggle', async () => {
            if (HoloFX.gyro.isEnabled()) { HoloFX.gyro.stop(); syncGyroButtons(); return; }
            if (!root.DeviceOrientationEvent || HoloFX.reducedMotion()) { showStatus(HoloFX.reducedMotion() ? '系统已启用减少动态效果，体感倾斜已停用。' : '当前环境不支持陀螺仪，可在卡面上按住拖动欣赏折光。'); return; }
            let permission = 'granted';
            if (typeof root.DeviceOrientationEvent.requestPermission === 'function') {
                try { permission = await root.DeviceOrientationEvent.requestPermission(); }
                catch (error) { if (!['NotAllowedError', 'SecurityError'].includes(error.name)) throw error; permission = 'denied'; }
            }
            if (permission !== 'granted' || !HoloFX.gyro.start()) { showStatus('未获得陀螺仪权限，可直接在卡面上按住拖动欣赏折光。'); return; }
            showStatus('体感倾斜已开启。按住卡面拖动也可调整折光。');
            syncGyroButtons();
        });
        gyro.id = container.id === 'single-detail' ? 'gyro-toggle' : container.id + '-gyro-toggle';
        gyro.setAttribute('aria-pressed', String(HoloFX.gyro.isEnabled()));
        gyro.prepend(pixelIcon('gyro'));
        tools.append(share, collect, download, gyro);
        container.append(stage, tools);
        detailCleanups.set(container, HoloFX.mount(stage));
        syncCollectionButtons();
    }

    function syncCollectionButtons() {
        $$('.collect-button').forEach(button => {
            const collected = Storage.isCollected(button.dataset.id);
            button.replaceChildren(pixelIcon(collected ? 'star-solid' : 'star-outline'), root.document.createTextNode(collected ? ' 已收藏' : ' 收藏'));
            button.setAttribute('aria-pressed', String(collected));
        });
    }

    function syncGyroButtons() {
        const enabled = HoloFX.gyro.isEnabled();
        $$('.gyro-toggle').forEach(button => { button.setAttribute('aria-pressed', String(enabled)); button.classList.toggle('is-selected', enabled); });
    }

    function buildShareLink(card) {
        const url = new URL(root.location.href);
        url.search = '';
        url.hash = '';
        url.searchParams.set('id', card.id);
        return url.href;
    }

    async function copyText(text, button, success = '已复制') {
        if (button.dataset.label === undefined) button.dataset.label = button.textContent;
        let copied = false;
        if (root.navigator.clipboard && root.isSecureContext) {
            try { await root.navigator.clipboard.writeText(text); copied = true; }
            catch (error) { if (!['NotAllowedError', 'SecurityError'].includes(error.name)) throw error; }
        }
        if (!copied) {
            const textarea = $('#copy-text');
            const host = button.closest('[role="dialog"]') || $('#main');
            host.appendChild($('#copy-fallback'));
            $('#copy-fallback').hidden = false;
            textarea.value = text;
            textarea.focus();
            textarea.select();
            try { copied = root.document.execCommand('copy'); }
            catch (error) { if (error.name !== 'SecurityError') throw error; }
            if (copied) $('#copy-fallback').hidden = true;
            else textarea.scrollIntoView({ block: 'center' });
        }
        if (copied) {
            button.focus({ preventScroll: true });
            root.clearTimeout(copyTimers.get(button));
            button.textContent = success;
            copyTimers.set(button, root.setTimeout(() => { button.textContent = button.dataset.label; }, 2000));
        }
    }

    async function exportImage(button, save, kind) {
        const original = button.textContent;
        button.disabled = true;
        button.textContent = '导出中...';
        try { await save(); trackEvent('card_export', { kind }); }
        finally { button.disabled = false; button.textContent = original; }
    }

    function showStatus(message) {
        $('#app-status').textContent = message;
        $('#app-status').hidden = false;
        root.clearTimeout(statusTimer);
        statusTimer = root.setTimeout(() => { $('#app-status').hidden = true; }, 5000);
    }

    function showStorageNotice() {
        if (!Storage.isPersistent()) showStatus('浏览器存储受限，本次精灵收藏保存在当前页面；关闭页面后无法保留。');
    }

    function switchMode(mode, renderDefault = true) {
        hideEffectTooltip();
        if (root.confetti && typeof root.confetti.reset === 'function') root.confetti.reset();
        activeMode = mode;
        ['packs', 'single'].forEach(name => {
            const active = mode === name;
            $('#tab-' + name).setAttribute('aria-selected', String(active));
            $('#tab-' + name).tabIndex = active ? 0 : -1;
            $('#panel-' + name).hidden = !active;
        });
        if (renderDefault && mode === 'single' && !$('#single-detail').hasChildNodes()) renderDetail($('#single-detail'), currentCard);
    }

    function updateUrl(key, value) {
        const url = new URL(root.location.href);
        url.search = '';
        url.searchParams.set(key, value);
        root.history.replaceState(null, '', url.href);
    }

    function invalidId(message) {
        $('#id-error').textContent = message;
        $('#id-error').hidden = false;
        $('#id-input').setAttribute('aria-invalid', 'true');
        Audio.play('error');
    }

    function loadId(rawId, changeUrl = true) {
        if (root.confetti && typeof root.confetti.reset === 'function') root.confetti.reset();
        const result = Generator.generateFromId(rawId);
        if (!result.ok) { invalidId(result.error.message + '。请检查编号后重试。'); return false; }
        $('#id-error').hidden = true;
        $('#id-input').setAttribute('aria-invalid', 'false');
        $('#id-input').value = result.card.id;
        switchMode('single');
        renderDetail($('#single-detail'), result.card);
        if (changeUrl) updateUrl('id', result.card.id);
        return true;
    }

    function loadName(rawName, record = true) {
        if (root.confetti && typeof root.confetti.reset === 'function') root.confetti.reset();
        const name = rawName.trim().normalize('NFC');
        if (Array.from(name).length > 8) { invalidId('名字或词语最多 8 个字符，请缩短后再试。'); $('#name-input').setAttribute('aria-invalid', 'true'); return false; }
        const card = name ? Generator.generateFromName(name) : Generator.generateRandom();
        trackEvent('single_divine', { mode: name ? 'name' : 'random', length: Array.from(name).length });
        trackBigHit([card]);
        $('#id-error').hidden = true;
        $('#id-input').setAttribute('aria-invalid', 'false');
        $('#name-input').setAttribute('aria-invalid', 'false');
        switchMode('single');
        renderDetail($('#single-detail'), card);
        Audio.playRevealForCard(card);
        if (record) {
            Storage.recordSingleCard(card, name ? 'name' : 'random');
            unlockAchievements();
            renderHeader();
        }
        if (record) updateUrl(name ? 'name' : 'id', name || card.id);
        return true;
    }

    function clockText(milliseconds) {
        const seconds = Math.ceil(milliseconds / 1000);
        return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
    }

    function renderHeader() {
        const state = Storage.getState();
        const charge = Packs.computeChargedSlim({ slimCount: Math.min(20, state.charge.slimCount), lastChargeAt: state.charge.lastChargeAt }, Date.now());
        const full = state.charge.slimCount >= 20;
        $('#slim-charge-text').textContent = '标准包 ' + state.charge.slimCount + '/20 · ' + (full ? '已满' : clockText(charge.nextChargeInMs));
        $('#slim-charge-bar').style.width = (full ? 100 : (1 - charge.nextChargeInMs / 30000) * 100) + '%';
        const fat = $('#fat-charge-text');
        fat.replaceChildren(root.document.createTextNode('豪华'), element('span', 'desktop-label', '包进度'), root.document.createTextNode(' ' + state.fatMilestoneProgress + '/50'));
        if (state.inventory.fat > 0) {
            const pending = element('b', 'pending');
            pending.append(root.document.createTextNode('待开'), element('span', 'desktop-label', ' '), root.document.createTextNode('×' + state.inventory.fat));
            fat.appendChild(pending);
        }
        $('#fat-charge-bar').style.width = state.fatMilestoneProgress * 2 + '%';
        $('#collection-count').textContent = String(Storage.getCollection().length);
        $('#audio-toggle').querySelector('[data-icon]').replaceChildren(pixelIcon(Audio.isMuted() ? 'sound-off' : 'sound-on'));
        $('#audio-toggle').querySelector('.desktop-label').textContent = Audio.isMuted() ? '静音' : '音效开';
        $('#audio-toggle').setAttribute('aria-pressed', String(!Audio.isMuted()));
        $('#audio-toggle').setAttribute('aria-label', '音效开关，当前' + (Audio.isMuted() ? '静音' : '音效开'));
        renderTelemetry();
        if (!packBusy && !$('#pack-arena').hidden) updateTearAvailability();
    }

    function renderTelemetry() {
        const state = Storage.getState();
        const stats = Storage.getStats();
        const signature = [stats.totalPacks, stats.pity.sinceRR, stats.pity.sinceSR, stats.fatMilestoneProgress, state.inventory.fat, selectedPack, inventoryCount(selectedPack, state), recentPulls.map(card => card.id).join(',')].join(':');
        if (signature === telemetrySignature) return;
        telemetrySignature = signature;
        const rail = $('#pack-telemetry');
        rail.replaceChildren();
        const pity = element('section', 'telemetry-card px-notched');
        pity.append(element('h2', 'rail-heading', '保底进度'));
        pity.append(telemetryMeter('RR+ 保底', stats.pity.sinceRR, 5), telemetryMeter('SR+ 保底', stats.pity.sinceSR, 15), telemetryMeter('豪华包里程碑', stats.fatMilestoneProgress, 50, true));
        const meta = Packs.PACK_TYPES[selectedPack];
        const packCard = element('section', 'telemetry-card px-notched');
        packCard.append(element('h2', 'rail-heading', '当前补充包'), element('strong', 'rail-pack-name', meta.name), element('p', 'rail-pack-note', meta.cardCount + ' 张装 · ' + meta.badgeText));
        if (selectedPack === 'slim') packCard.append(element('p', 'rail-rate', 'RR+ 约 5 包内保障 · SR+ 约 15 包内保障'));
        else packCard.append(element('p', 'rail-rate', meta.description));
        const recent = element('section', 'telemetry-card recent-card px-notched');
        recent.append(element('h2', 'rail-heading', '最近抽卡'));
        if (recentPulls.length === 0) recent.appendChild(element('p', 'rail-empty', '暂未开包 · 首次开包后记录最近 3 张卡牌'));
        recentPulls.slice(0, 3).forEach(card => {
            const row = actionButton('', 'recent-pull', () => openFocus([card], 0));
            row.dataset.rarity = card.rarity;
            row.append(miniSprite(card, 48), element('strong', '', card.name), rarityBadge(card));
            const crest = tierCrest(card, true);
            if (crest) row.appendChild(crest);
            recent.appendChild(row);
        });
        rail.append(pity, packCard, recent);
    }

    function telemetryMeter(label, current, target, gold = false) {
        const row = element('div', 'telemetry-meter' + (gold ? ' is-gold' : ''));
        const track = element('span', 'px-recessed meter-track');
        const fill = element('i');
        fill.style.width = Math.min(100, current / target * 100) + '%';
        track.appendChild(fill);
        row.append(element('span', '', label), track, element('b', 'mono', current + '/' + target));
        return row;
    }

    function inventoryCount(packId, state = Storage.getState()) {
        return packId === 'slim' ? state.charge.slimCount : state.inventory[packId];
    }

    function renderSelector() {
        const selector = $('#pack-selector');
        selector.replaceChildren();
        const state = Storage.getState();
        const groups = [
            ['常驻补充包', Packs.PACK_ORDER.filter(id => id === 'slim' || id === 'fat')],
            ['主题补充包', Packs.PACK_ORDER.filter(id => Packs.PACK_TYPES[id].category === 'theme')],
            ['特选尊享包', Packs.PACK_ORDER.filter(id => Packs.PACK_TYPES[id].category === 'special')]
        ];
        groups.forEach(([title, ids]) => {
            const group = element('section', 'pack-group');
            group.appendChild(element('h2', 'pack-group-heading', title));
            ids.forEach(id => {
                const meta = Packs.PACK_TYPES[id];
                const count = inventoryCount(id, state);
                const locked = count === 0 && id !== 'slim' && id !== 'fat';
                const button = actionButton('', 'pack-option' + (locked ? ' is-locked' : ''), () => {
                    if (packBusy) return;
                    if (locked) { openDrawer('stats', 'achievements'); return; }
                    selectPack(id);
                });
                button.dataset.pack = id;
                button.disabled = packBusy;
                button.setAttribute('aria-label', meta.name + '，' + meta.cardCount + '张，' + (locked ? '成就获取' : '库存 ' + count));
                button.setAttribute('aria-pressed', String(selectedPack === id));
                const status = locked ? '成就获取' : id === 'slim' ? count + '/20 · 5张' : '×' + count + ' · ' + meta.cardCount + '张';
                button.append(miniPackIcon(id), element('strong', '', id === 'slim' ? '标准补充包' : meta.name));
                const small = element('small');
                if (locked) small.append(pixelIcon('lock', 12), root.document.createTextNode(' ' + status));
                else small.textContent = status;
                button.appendChild(small);
                group.appendChild(button);
            });
            selector.appendChild(group);
            group.querySelectorAll('.mini-wrapper').forEach(drawMiniPackIcon);
        });
    }

    function miniPackIcon(packId) {
        const wrapper = element('span', 'mini-wrapper');
        const canvas = element('canvas');
        canvas.width = 24;
        canvas.height = 32;
        canvas.setAttribute('aria-hidden', 'true');
        wrapper.appendChild(canvas);
        wrapper.dataset.pack = packId;
        return wrapper;
    }

    function drawMiniPackIcon(wrapper) {
        const packId = wrapper.dataset.pack;
        const context = wrapper.querySelector('canvas').getContext('2d');
        const style = root.getComputedStyle(wrapper);
        const colors = { '1': style.getPropertyValue('--pack-trim').trim(), '2': style.getPropertyValue('--pack-base').trim(), '3': '#0B101C', '4': '#F8FAFC' };
        context.imageSmoothingEnabled = false;
        context.fillStyle = colors['2'];
        context.fillRect(2, 2, 20, 28);
        context.fillStyle = colors['1'];
        context.fillRect(2, 2, 20, 2);
        EMBLEMS[packId].forEach((row, y) => Array.from(row).forEach((value, x) => {
            if (value === '0') return;
            context.fillStyle = colors[value] || colors['1'];
            context.fillRect(x + 6, y + 8, 1, 1);
        }));
    }

    function drawEmblem(canvas, packId) {
        const context = canvas.getContext('2d');
        const style = root.getComputedStyle(canvas.closest('[data-pack]'));
        const colors = { '1': style.getPropertyValue('--pack-trim').trim(), '2': style.getPropertyValue('--emblem-color').trim(), '3': '#0B101C', '4': '#F8FAFC' };
        context.imageSmoothingEnabled = false;
        EMBLEMS[packId].forEach((row, y) => Array.from(row).forEach((value, x) => {
            if (value === '0') return;
            context.fillStyle = colors[value];
            context.fillRect(x + 2, y + 2, 1, 1);
        }));
    }

    function selectPack(id) {
        hideEffectTooltip();
        if (packBusy) return;
        if (root.confetti && typeof root.confetti.reset === 'function') root.confetti.reset();
        root.clearTimeout(revealAdvanceTimer);
        revealAdvanceTimer = null;
        revealGeneration++;
        revealBusy = false;
        const detail = $('#summary-detail');
        if (detail && detailCleanups.has(detail)) {
            detailCleanups.get(detail)();
            detailCleanups.delete(detail);
        }
        selectedPack = id;
        $('#pack-arena').hidden = false;
        $('#pack-reveal').hidden = true;
        $('#pack-summary').hidden = true;
        renderSelector();
        renderArena();
    }

    function renderArena() {
        if (tearCleanup) tearCleanup();
        const meta = Packs.PACK_TYPES[selectedPack];
        const arena = $('#pack-arena');
        arena.replaceChildren();
        const slashArena = element('div', 'slash-arena');
        const slashCanvas = element('canvas', 'slash-fx-canvas');
        slashCanvas.setAttribute('aria-hidden', 'true');
        const center = element('div', 'pack-center');
        const wrapper = element('div', 'booster-pack' + (meta.cardCount === 25 ? ' is-fat' : ''));
        wrapper.dataset.pack = selectedPack;
        sealedPackResult = null;
        if (inventoryCount(selectedPack) > 0) {
            const { pity } = Storage.getStats();
            const pityKey = pity.sinceRR + ':' + pity.sinceSR;
            let pending = pendingSealedPacks.get(selectedPack);
            if (!pending || pending.pityKey !== pityKey) {
                pending = { pityKey, result: Packs.openPack(selectedPack, pity) };
                pendingSealedPacks.set(selectedPack, pending);
            }
            sealedPackResult = pending.result;
        }
        const light = HoloFX.getLight(sealedPackResult === null ? { rarity: 'C' } : sealedPackResult);
        wrapper.dataset.glow = light.rarity;
        wrapper.style.setProperty('--reveal-light', 'linear-gradient(90deg, ' + light.colors.join(',') + ')');
        wrapper.append(element('div', 'pack-ground'));
        const cap = element('div', 'pack-cap');
        cap.append(element('div', 'pack-cap-intact'), element('div', 'pack-cap-peel'));
        wrapper.appendChild(cap);
        const tear = element('div', 'tear-zone');
        tear.setAttribute('aria-hidden', 'true');
        const hint = element('span', 'tear-hint slash-hint', '在舞台任意位置横划或斜划撕开');
        const print = element('div', 'pack-print');
        print.append(element('strong', 'pack-brand', 'PixelMon Card'), element('span', 'pack-subbrand', '像素精灵卡牌'));
        const emblem = element('canvas', 'pack-emblem');
        emblem.width = 16;
        emblem.height = 16;
        emblem.setAttribute('aria-hidden', 'true');
        print.append(emblem, element('strong', 'pack-title', meta.name), element('span', 'pack-count', meta.cardCount + ' 张装'));
        const preview = element('div', 'rarity-preview');
        preview.style.background = 'linear-gradient(90deg, ' + light.colors.join(',') + ')';
        wrapper.append(tear, print, preview);
        const button = actionButton('快速划开', 'primary tear-button', () => openSelectedPack({ slashArena }));
        button.id = 'tear-button';
        const note = element('p', 'pack-note pack-caption');
        note.id = 'pack-note';
        const help = actionButton('查看解锁成就', 'pack-help', () => openDrawer('stats', 'achievements'));
        help.id = 'pack-help';
        center.append(wrapper, hint, button, note, help);
        slashArena.append(slashCanvas, center);
        arena.appendChild(slashArena);
        const dimensions = slashArena.getBoundingClientRect();
        slashCanvas.width = Math.ceil(dimensions.width * root.devicePixelRatio);
        slashCanvas.height = Math.ceil(dimensions.height * root.devicePixelRatio);
        drawEmblem(emblem, selectedPack);
        tearCleanup = HoloFX.bindTear(wrapper, slashArena, openSelectedPack, () => !packBusy && inventoryCount(selectedPack) > 0);
        if (root.gsap && !HoloFX.reducedMotion()) root.gsap.fromTo(wrapper, { y: -90, opacity: 0 }, { y: 0, opacity: 1, duration: 0.32, ease: 'back.out(1.4)' });
        updateTearAvailability();
    }

    function updateTearAvailability() {
        const button = $('#tear-button');
        if (!button) return;
        const state = Storage.getState();
        const count = inventoryCount(selectedPack, state);
        if (count > 0 && sealedPackResult === null && !packBusy) {
            renderArena();
            return;
        }
        const charge = Packs.computeChargedSlim({ slimCount: Math.min(20, state.charge.slimCount), lastChargeAt: state.charge.lastChargeAt }, Date.now());
        button.disabled = count === 0 || packBusy;
        button.textContent = count > 0 ? '快速划开' : selectedPack === 'slim' ? '标准包充能中 (' + clockText(charge.nextChargeInMs) + ')' : selectedPack === 'fat' ? '还差 ' + (50 - state.fatMilestoneProgress) + ' 抽免费获赠豪华补充包' : '库存已空 · 通过成就获取';
        const tear = $('#pack-arena .slash-arena');
        tear.dataset.disabled = String(count === 0);
        tear.setAttribute('aria-label', '在舞台任意位置横划或斜划撕开');
        $('#pack-note').textContent = selectedPack === 'slim' ? '5张装 · RR+ 保底 ' + state.pity.sinceRR + '/5 · SR+ 保底 ' + state.pity.sinceSR + '/15' : Packs.PACK_TYPES[selectedPack].cardCount === 25 ? '25张装 · 第24张 RR+ · 第25张 ' + (selectedPack === 'legend_gold_fat' ? 'UR' : 'RR / SR / UR') : '5张装 · ' + Packs.PACK_TYPES[selectedPack].badgeText;
        if (count === 0 && selectedPack === 'slim') $('#pack-note').textContent = '每 30 秒自动充能 1 包（上限 20 包）';
        const emptyRewardPack = count === 0 && selectedPack !== 'slim' && selectedPack !== 'fat';
        $('#pack-help').hidden = !emptyRewardPack;
        if (emptyRewardPack) $('#pack-note').textContent = '统计与成就 → 成就奖励';
    }

    async function openSelectedPack({ slashArena } = {}) {
        if (packBusy || inventoryCount(selectedPack) === 0) return;
        root.clearTimeout(revealAdvanceTimer);
        revealAdvanceTimer = null;
        packBusy = true;
        $('#panel-packs').setAttribute('aria-busy', 'true');
        try {
            $('#tear-button').disabled = true;
            $$('.pack-option').forEach(button => { button.disabled = true; });
            const packId = selectedPack;
            const result = sealedPackResult;
            if (slashArena) await HoloFX.quickSlash(slashArena);
            const before = Storage.getStats();
            const consumed = Storage.consumePack(packId, Date.now());
            if (!consumed.ok) throw new Error(consumed.reason);
            pendingSealedPacks.delete(packId);
            packResult = result;
            recentPulls = [...result.cards.slice().reverse(), ...recentPulls].slice(0, 3);
            telemetrySignature = '';
            newCardIds = new Set(result.cards.filter(card => !before.discoveredTypes.includes(card.primaryType) || (card.secondaryType && !before.discoveredTypes.includes(card.secondaryType)) || before.bestBstCard === null || card.bst > before.bestBstCard.bst).map(card => card.id));
            Storage.recordPackOpen(result, Date.now());
            trackEvent('pack_open', { pack: result.packId, count: result.cards.length, highest: result.highestRarity, godPack: result.isGodPack });
            trackBigHit(result.cards, result.isGodPack);
            const newAchievements = unlockAchievements(false);
            renderHeader();
            await HoloFX.tearPack($('#pack-arena .booster-pack'), result);
            if (tearCleanup) { tearCleanup(); tearCleanup = null; }
            $('#pack-arena').hidden = true;
            revealedCount = 0;
            revealBusy = false;
            renderReveal();
            if (newAchievements.length) showAchievementToast(newAchievements);
            showStorageNotice();
        } catch (err) {
            $('#pack-arena').hidden = false;
            $('#pack-reveal').hidden = true;
            $('#pack-summary').hidden = true;
            renderArena();
            showStatus('开包失败：' + err.message + '。请重试。');
        } finally {
            packBusy = false;
            $('#panel-packs').setAttribute('aria-busy', 'false');
            renderSelector();
            renderHeader();
        }
    }

    function resultHeading(title, caption, controls) {
        const heading = element('header', 'section-heading');
        const text = element('div');
        text.appendChild(element('h2', '', title));
        if (caption) text.appendChild(element('span', 'result-caption', caption));
        heading.append(text, controls);
        return heading;
    }

    function renderReveal() {
        hideEffectTooltip();
        root.clearTimeout(revealAdvanceTimer);
        revealAdvanceTimer = null;
        revealGeneration++;
        $('#pack-summary').hidden = true;
        const panel = $('#pack-reveal');
        panel.hidden = false;
        panel.replaceChildren();
        if (packResult.isGodPack) {
            const banner = element('div', 'god-banner', 'GOD PACK · 神包降临');
            banner.prepend(pixelIcon('trophy'));
            panel.appendChild(banner);
        }
        const count = packResult.cards.length;
        const tools = element('div', 'button-group');
        tools.appendChild(actionButton(count === 25 ? '一键全翻 (25张)' : '一键全翻', count === 25 ? 'primary' : '', () => revealAll(false)));
        if (count === 25) tools.appendChild(actionButton('跳过动画', '', () => revealAll(true)));
        panel.appendChild(resultHeading('第 ' + Math.min(revealedCount + 1, count) + ' / ' + count + ' 张', packResult.packMeta.name + ' · 剩余 ' + (count - revealedCount) + ' 张', tools));
        const stack = element('div', 'reveal-stack');
        const back = actionButton('', 'reveal-card-back' + (count === 25 ? ' is-fat' : ''));
        back.id = 'reveal-next';
        back.setAttribute('aria-label', '翻开下一张精灵卡');
        let swipeStartY = null;
        back.addEventListener('click', event => { if (event.detail > 0) revealNext(); });
        back.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); revealNext(); }
        });
        back.addEventListener('pointerdown', event => { swipeStartY = event.clientY; });
        back.addEventListener('pointerup', event => {
            if (swipeStartY !== null && event.clientY - swipeStartY <= -40) { event.preventDefault(); revealNext(); }
            swipeStartY = null;
        });
        back.append(element('span', 'brand-mark'), element('strong', '', 'PixelMon'), element('span', '', '点击翻开 · ' + (revealedCount + 1) + '/' + count));
        stack.appendChild(back);
        panel.append(stack, element('p', 'reveal-caption', '点击卡背或按 Enter / Space，揭晓下一位精灵伙伴。'));
        const slots = element('div', 'reveal-slots');
        const limit = count === 25 ? Math.min(5, revealedCount + 1) : count;
        for (let index = Math.max(0, revealedCount - 4); index < (count === 5 ? 5 : Math.max(limit, revealedCount + 1)); index++) {
            const slot = element('div', 'reveal-slot' + (index < revealedCount ? ' is-revealed' : ''), index < revealedCount ? packResult.cards[index].rarity : String(index + 1));
            slots.appendChild(slot);
        }
        panel.appendChild(slots);
        if (revealedCount === 0) HoloFX.dealCards([stack]);
    }

    async function revealNext() {
        if (revealBusy || revealedCount >= packResult.cards.length) return;
        revealBusy = true;
        const index = revealedCount;
        const generation = revealGeneration;
        const card = packResult.cards[index];
        const preview = element('div', 'reveal-front');
        const face = makeCardFace(card);
        preview.appendChild(face);
        $('#reveal-next').hidden = true;
        $('#pack-reveal .reveal-stack').appendChild(preview);
        await HoloFX.revealCard(preview, card, packResult.cards.length === 25);
        if (generation !== revealGeneration) return;
        if (card.rarity === 'UR' || card.isDualEasterEgg) HoloFX.burst(card);
        const crest = tierCrest(card);
        const oldCallout = $('#pack-reveal .tier-callout');
        if (oldCallout) oldCallout.remove();
        if (crest) {
            const callout = element('div', 'tier-callout px-notched');
            callout.append(tierCrest(card), element('strong', '', ({ pseudo: '准传说精灵现身', legendary: '传说精灵降临', mythical: '幻兽降临' })[card.speciesTier]), element('span', '', ({ pseudo: 'PSEUDO-LEGENDARY', legendary: 'LEGENDARY', mythical: 'MYTHICAL' })[card.speciesTier]));
            $('#pack-reveal').insertBefore(callout, $('#pack-reveal .reveal-stack'));
        }
        revealedCount++;
        const advance = () => {
            if (!revealBusy || generation !== revealGeneration) return;
            revealBusy = false;
            if (revealedCount === packResult.cards.length) renderSummary();
            else { renderReveal(); revealNext(); }
        };
        preview.tabIndex = 0;
        preview.setAttribute('role', 'button');
        preview.setAttribute('aria-label', revealedCount === packResult.cards.length ? '查看本包成果' : '继续翻下一张');
        preview.addEventListener('click', advance, { once: true });
        preview.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); advance(); } });
        preview.focus({ preventScroll: true });
        $('#pack-reveal .reveal-caption').textContent = card.name + ' · ' + card.rarity + ' · 点击继续';
        const slots = $('#pack-reveal .reveal-slots');
        const slot = slots.children[Math.min(index, 4)];
        if (slot) { slot.textContent = card.rarity; slot.classList.add('is-revealed'); }
        if (revealedCount === packResult.cards.length) revealAdvanceTimer = root.setTimeout(advance, HoloFX.reducedMotion() ? 0 : 650);
    }

    async function revealAll(skip) {
        if (packBusy) return;
        packBusy = true;
        $('#panel-packs').setAttribute('aria-busy', 'true');
        try {
            const remaining = packResult.cards.slice(revealedCount);
            revealedCount = packResult.cards.length;
            revealBusy = false;
            renderSummary();
            $$('#pack-summary button, .pack-option').forEach(button => { button.disabled = true; });
            if (!skip) await HoloFX.dealCards(Array.from($('#pack-summary .summary-grid').children));
            if (remaining.length) Audio.playRevealForCard(remaining[remaining.length - 1]);
            $$('#pack-summary button').forEach(button => { button.disabled = false; });
            const reopen = $('#reopen-pack');
            reopen.disabled = inventoryCount(selectedPack) === 0;
            reopen.textContent = reopen.disabled ? '本包已开完' : '再开一包';
        } catch (err) {
            $('#pack-arena').hidden = false;
            $('#pack-reveal').hidden = true;
            $('#pack-summary').hidden = true;
            renderArena();
            showStatus('翻牌失败：' + err.message + '。请重试。');
        } finally {
            packBusy = false;
            $('#panel-packs').setAttribute('aria-busy', 'false');
            renderSelector();
            renderHeader();
        }
    }

    function summaryCard(card, index) {
        const fat = packResult.cards.length === 25;
        const tile = actionButton('', 'summary-card', () => {
            if (fat) openFocus(packResult.cards, index);
            else focusSummaryCard(index);
        });
        tile.dataset.id = card.id;
        tile.dataset.index = String(index);
        tile.dataset.rarity = card.rarity;
        tile.dataset.glow = HoloFX.getLight(card).rarity;
        tile.style.setProperty('--mini-border', RARITY_COLORS[card.rarity]);
        tile.setAttribute('aria-label', card.name + '，' + card.rarity + (card.isDualEasterEgg ? '，双耀' : '') + '，点击检视');
        tile.setAttribute('aria-pressed', 'false');
        const top = element('div', 'mini-top');
        top.appendChild(rarityBadge(card));
        const crest = tierCrest(card, true, fat);
        if (crest) { if (fat) top.prepend(crest); else top.appendChild(crest); }
        if (card.isDualEasterEgg || card.isAltColor || card.isShiny) {
            const variant = card.isDualEasterEgg ? 'dual' : card.isAltColor ? 'alt' : 'shiny';
            const egg = element('span', 'mini-egg ' + variant, card.isDualEasterEgg ? '双耀' : card.isAltColor ? '异色' : '闪光');
            if (card.isDualEasterEgg) egg.prepend(pixelIcon('star-solid', 12));
            top.appendChild(egg);
        }
        if (newCardIds.has(card.id)) top.appendChild(element('span', 'new-badge', 'NEW'));
        const dots = element('div', 'mini-types');
        [card.primaryType, card.secondaryType].filter(Boolean).forEach(type => {
            const dot = typeBadge(type, 'type-dot');
            dot.textContent = '';
            dot.setAttribute('aria-hidden', 'true');
            dots.appendChild(dot);
        });
        tile.append(top, miniSprite(card), element('strong', '', card.name), dots);
        return tile;
    }

    function renderSummary() {
        hideEffectTooltip();
        root.clearTimeout(revealAdvanceTimer);
        revealAdvanceTimer = null;
        revealGeneration++;
        $('#pack-reveal').hidden = true;
        $('#pack-arena').hidden = true;
        const panel = $('#pack-summary');
        const previousDetail = panel.querySelector('.summary-detail');
        if (previousDetail && detailCleanups.has(previousDetail)) {
            detailCleanups.get(previousDetail)();
            detailCleanups.delete(previousDetail);
        }
        panel.hidden = false;
        panel.replaceChildren();
        summaryFilter = 'all';
        const fat = packResult.cards.length === 25;
        if (packResult.isGodPack) {
            const banner = element('div', 'god-banner', 'GOD PACK · 神包降临');
            banner.prepend(pixelIcon('trophy'));
            panel.appendChild(banner);
        }
        const tools = element('div', 'button-group');
        const reopen = actionButton('再开一包', 'primary', () => selectPack(selectedPack));
        reopen.id = 'reopen-pack';
        reopen.disabled = inventoryCount(selectedPack) === 0;
        if (reopen.disabled) reopen.textContent = '本包已开完';
        tools.append(reopen, actionButton(fat ? '返回开包台' : '更换卡包', '', () => selectPack(selectedPack)));
        const heading = resultHeading(packResult.packMeta.name + ' · ' + packResult.cards.length + '张成果', null, tools);
        const counts = ['UR', 'SR', 'RR', 'R'].map(rarity => rarity + ' ×' + packResult.cards.filter(card => card.rarity === rarity).length);
        counts.push('彩蛋 ×' + packResult.cards.filter(card => card.isAltColor || card.isShiny).length);
        counts.push('准传说 ×' + packResult.cards.filter(card => card.speciesTier === 'pseudo').length);
        counts.push('传说 ×' + packResult.cards.filter(card => card.speciesTier === 'legendary').length);
        counts.push('幻兽 ×' + packResult.cards.filter(card => card.speciesTier === 'mythical').length);
        heading.firstChild.appendChild(element('p', 'summary-counts', counts.join(' · ')));
        panel.appendChild(heading);
        if (fat) {
            const filters = element('div', 'filter-pills');
            [['all', '全部 25'], ['rare', '仅看 R+ 高罕'], ['egg', '仅看彩蛋']].forEach(([key, title]) => {
                const button = actionButton(title, '', () => { summaryFilter = key; renderSummaryGrid(); });
                button.dataset.filter = key;
                button.setAttribute('aria-pressed', String(key === summaryFilter));
                filters.appendChild(button);
            });
            panel.appendChild(filters);
        }
        panel.appendChild(element('div', 'summary-grid' + (fat ? ' fat-grid' : ' slim-grid')));
        if (!fat) {
            const detail = element('div', 'summary-detail detail-view');
            detail.id = 'summary-detail';
            panel.appendChild(detail);
        }
        renderSummaryGrid();
        if (!fat) focusSummaryCard(packResult.cards.length - 1);
    }

    function renderSummaryGrid() {
        const grid = $('#pack-summary .summary-grid');
        grid.replaceChildren();
        packResult.cards.forEach((card, index) => {
            if (summaryFilter === 'rare' && Data.RARITY_ORDER.indexOf(card.rarity) < 2) return;
            if (summaryFilter === 'egg' && !card.isAltColor && !card.isShiny) return;
            grid.appendChild(summaryCard(card, index));
        });
        if (!grid.hasChildNodes()) grid.appendChild(element('p', 'empty-state filter-empty', '本包暂无该筛选条件的卡牌，点击「全部 25」查看全部'));
        $$('#pack-summary [data-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === summaryFilter)));
    }

    function focusSummaryCard(index) {
        const card = packResult.cards[index];
        renderDetail($('#summary-detail'), card);
        $$('#pack-summary .summary-card').forEach(tile => tile.setAttribute('aria-pressed', String(tile.dataset.id === card.id)));
    }

    function unlockAchievements(notify = true) {
        const stats = Storage.getStats();
        const unlocked = Packs.evaluateAchievements(stats, stats.unlockedAchievements);
        if (unlocked.length) {
            Storage.grantAchievements(unlocked);
            $('#achievement-dot').hidden = false;
            if (notify) showAchievementToast(unlocked);
            renderSelector();
        }
        return unlocked;
    }

    function resumeToast() {
        root.clearTimeout(toastTimer);
        toastDeadline = Date.now() + toastRemaining;
        toastTimer = root.setTimeout(hideToast, toastRemaining);
    }

    function pauseToast() {
        root.clearTimeout(toastTimer);
        toastRemaining = Math.max(0, toastDeadline - Date.now());
    }

    function hideToast() {
        root.clearTimeout(toastTimer);
        $('#achievement-toast').hidden = true;
    }

    function showAchievementToast(achievements) {
        const first = achievements[0];
        $('#toast-title').textContent = '成就解锁：' + first.title + (achievements.length > 1 ? ' + 另解锁 ' + (achievements.length - 1) + ' 项' : '');
        $('#toast-reward').textContent = '已自动发放「' + Packs.PACK_TYPES[first.rewardPackId].name + ' ×' + first.rewardCount + '」至开包台';
        $('#achievement-toast').hidden = false;
        toastRemaining = 4500;
        resumeToast();
        Audio.play('achieve');
    }

    function metric(label, count) {
        const node = element('div', 'metric');
        node.append(element('small', '', label), element('b', '', String(count)));
        return node;
    }

    function progressRow(label, value, max, gold = false) {
        const row = element('div', 'progress-row' + (gold ? ' gold' : ''));
        const track = element('span', 'progress-track');
        const fill = element('i');
        fill.style.setProperty('--progress', Math.min(100, value / max * 100) + '%');
        track.appendChild(fill);
        row.append(element('span', '', label), track, element('span', '', value + '/' + max));
        return row;
    }

    function drawerSection(title, extra = '') {
        const section = element('section', 'drawer-section');
        const heading = element('h3', '', title);
        if (extra) heading.appendChild(element('span', '', extra));
        section.appendChild(heading);
        return section;
    }

    function achievementInfo(stats = Storage.getStats()) {
        return { unlockedCount: stats.unlockedAchievements.length, totalAchievements: Packs.ACHIEVEMENTS.length };
    }

    function renderStats() {
        const stats = Storage.getStats();
        const panel = $('#stats-content');
        panel.replaceChildren();
        const metrics = element('div', 'metric-grid');
        const special = stats.totalPacks - stats.packsByType.slim - stats.packsByType.fat - stats.packsByType.legend_gold_fat;
        metrics.append(metric('总抽卡', stats.totalCards), metric('标准补充包', stats.packsByType.slim), metric('豪华补充包', stats.packsByType.fat + stats.packsByType.legend_gold_fat), metric('主题 / 特选', special));
        const totals = drawerSection('开包与总计', stats.totalPacks + ' PACKS');
        totals.appendChild(metrics);
        const pity = drawerSection('保底与里程碑');
        pity.append(progressRow('小保底 RR+', stats.pity.sinceRR, 5), progressRow('大保底 SR+', stats.pity.sinceSR, 15), progressRow('豪华包进度', stats.fatMilestoneProgress, 50, true));
        const rarities = drawerSection('稀有度实际分布', stats.totalCards + ' CARDS');
        Data.RARITY_ORDER.forEach(rarity => {
            const count = stats.rarityCounts[rarity];
            const rate = stats.totalCards ? count / stats.totalCards * 100 : 0;
            const row = element('div', 'rarity-row');
            row.dataset.rarity = rarity;
            const track = element('span', 'progress-track');
            const fill = element('i');
            fill.style.setProperty('--progress', rate + '%');
            fill.style.setProperty('--rarity-color', RARITY_COLORS[rarity]);
            track.appendChild(fill);
            row.append(element('b', '', rarity), track, element('span', '', count + '张'), element('span', '', rate.toFixed(1) + '%'));
            rarities.appendChild(row);
        });
        const eggs = drawerSection('彩蛋与神包');
        const counters = element('div', 'metric-grid egg-metrics');
        counters.append(metric('异色', stats.altColorCount), metric('闪光', stats.shinyCount), metric('双耀', stats.dualEasterEggCount), metric('神包', stats.godPackCount));
        eggs.appendChild(counters);
        const tiers = element('div', 'metric-grid tier-metrics');
        tiers.append(metric('准传说', stats.pseudoCount || 0), metric('传说', stats.legendaryCount || 0), metric('幻兽', stats.mythicalCount || 0));
        eggs.appendChild(tiers);
        const discovery = drawerSection('18 属性发现墙', stats.discoveredTypes.length + ' / 18');
        const wall = element('div', 'discovery-wall');
        Data.TYPES.forEach(type => {
            const seen = stats.discoveredTypes.includes(type.id);
            const tile = typeBadge(type.id, 'type-tile' + (seen ? '' : ' is-unseen'));
            if (seen) tile.prepend(pixelIcon('check', 10));
            tile.dataset.type = type.id;
            tile.setAttribute('aria-label', type.name + '属性（' + (seen ? '已遇见' : '尚未遇见') + '）');
            wall.appendChild(tile);
        });
        discovery.appendChild(wall);
        const records = drawerSection('巅峰记录');
        if (stats.bestBstCard) {
            const recordGrid = element('div', 'record-grid');
            [[stats.bestBstCard, '最高种族值 BST', stats.bestBstCard.bst], [stats.bestStatCard, '单项最高能力 · ' + STAT_LABELS[stats.bestStatCard.statKey], stats.bestStatCard.statValue]].forEach(([record, label, value]) => {
                const button = actionButton('', 'record-card', () => {
                    const result = Generator.generateFromId(record.id);
                    if (!result.ok) throw new Error(result.error.message);
                    closeDrawer(false);
                    openFocus([result.card], 0);
                });
                button.append(element('small', '', label), element('strong', '', record.name + ' · ' + value + ' [' + record.rarity + ']'));
                recordGrid.appendChild(button);
            });
            records.appendChild(recordGrid);
        } else records.appendChild(element('p', 'record-empty', '暂未记录 · 开启首包即可记录你的最强精灵'));
        const details = element('details', 'pack-count-details');
        details.appendChild(element('summary', '', '查看全部卡包开启数'));
        const list = element('div', 'pack-count-list');
        Packs.PACK_ORDER.forEach(id => {
            const row = element('span', '', Packs.PACK_TYPES[id].name);
            row.appendChild(element('b', 'mono', String(stats.packsByType[id])));
            list.appendChild(row);
        });
        details.appendChild(list);
        panel.append(totals, pity, rarities, eggs, discovery, records, details);
        renderAchievements(stats);
    }

    function renderAchievements(stats = Storage.getStats()) {
        const panel = $('#achievements-content');
        panel.replaceChildren();
        const count = stats.unlockedAchievements.length;
        $('#achievements-tab').textContent = '成就奖励 (' + count + '/15)';
        panel.appendChild(element('p', 'achievement-summary', '已解锁 ' + count + ' / 15 项 · 解锁后奖励卡包自动入袋，请前往「开包台」开启'));
        const list = element('div', 'achievement-list');
        Packs.ACHIEVEMENTS.forEach(achievement => {
            const unlocked = stats.unlockedAchievements.includes(achievement.id);
            const progress = achievement.getProgress(stats);
            const row = element('article', 'achievement-row' + (unlocked ? ' is-unlocked' : ''));
            row.dataset.achievement = achievement.id;
            const medal = element('span', 'achievement-medal');
            medal.appendChild(pixelIcon(unlocked ? 'trophy' : 'medal-locked'));
            row.appendChild(medal);
            const content = element('div');
            content.append(element('strong', '', achievement.title), element('p', '', achievement.description));
            const progressLine = element('div', 'achievement-progress');
            const track = element('span', 'progress-track');
            const fill = element('i');
            fill.style.setProperty('--progress', Math.min(100, progress.current / progress.target * 100) + '%');
            track.appendChild(fill);
            progressLine.append(track, element('span', '', Math.min(progress.current, progress.target) + '/' + progress.target));
            content.appendChild(progressLine);
            const reward = element('div', 'achievement-reward', '赠：' + Packs.PACK_TYPES[achievement.rewardPackId].name + (achievement.rewardCount > 1 ? ' ×' + achievement.rewardCount : ''));
            const grant = element('b', unlocked ? 'is-granted' : '', unlocked ? '已发放' : '未解锁');
            if (unlocked) grant.prepend(pixelIcon('check', 12));
            reward.appendChild(grant);
            row.append(content, reward);
            list.appendChild(row);
        });
        panel.appendChild(list);
    }

    function renderCollection() {
        const entries = Storage.getCollection();
        const panel = $('#collection-content');
        panel.replaceChildren();
        $('#collection-title').textContent = '精灵图鉴 (' + entries.length + ')';
        const stats = Storage.getStats();
        const metrics = element('div', 'collection-summary');
        metrics.append(metric('已收藏', entries.length), metric('已发现属性', stats.discoveredTypes.length + '/18'), metric('总抽卡', stats.totalCards));
        panel.appendChild(metrics);
        if (entries.length === 0) {
            const empty = element('div', 'empty-state');
            empty.append(element('span', 'brand-mark'), element('strong', '', '还没有收藏的精灵'), element('p', '', '开包或占卜得到喜欢的卡后，点「收藏」即可收录进精灵图鉴'));
            panel.appendChild(empty);
            return;
        }
        entries.forEach(entry => {
            const card = Generator.generateFromSeed(entry.seed, { sourceName: entry.sourceName });
            const row = element('article', 'collection-row' + (currentCard.id === entry.id ? ' is-active' : ''));
            row.dataset.id = entry.id;
            row.dataset.rarity = card.rarity;
            const inspect = actionButton('', 'collection-inspect', () => {
                closeDrawer(false);
                openFocus(entries.map(item => Generator.generateFromSeed(item.seed, { sourceName: item.sourceName })), entries.indexOf(entry));
            });
            const text = element('div');
            const title = element('div');
            title.append(element('strong', '', card.name), root.document.createTextNode(' '), rarityBadge(card));
            text.append(title, element('small', '', card.id), eggBadges(card));
            inspect.append(miniSprite(card, 48, 48), text);
            const remove = actionButton('移除', 'collection-remove', () => {
                Storage.removeCollected(entry.id);
                renderCollection();
                syncCollectionButtons();
                renderHeader();
            });
            remove.setAttribute('aria-label', '移除 ' + card.name + '的收藏');
            row.append(inspect, remove);
            panel.appendChild(row);
        });
    }

    function selectStatsTab(tab) {
        const achievements = tab === 'achievements';
        $('#stats-tab').setAttribute('aria-selected', String(!achievements));
        $('#stats-tab').tabIndex = achievements ? -1 : 0;
        $('#achievements-tab').setAttribute('aria-selected', String(achievements));
        $('#achievements-tab').tabIndex = achievements ? 0 : -1;
        $('#stats-content').hidden = achievements;
        $('#achievements-content').hidden = !achievements;
        $('#stats-actions').hidden = achievements;
    }

    function openDrawer(kind, tab = 'stats') {
        hideToast();
        drawerReturnFocus = root.document.activeElement;
        $('#drawer-overlay').hidden = false;
        $('#stats-drawer').hidden = kind !== 'stats';
        $('#collection-drawer').hidden = kind !== 'collection';
        root.document.body.classList.add('modal-open');
        if (kind === 'stats') {
            renderStats();
            selectStatsTab(tab);
            $('#achievement-dot').hidden = true;
        } else renderCollection();
        $('#' + (kind === 'stats' ? 'stats-drawer' : 'collection-drawer') + ' [data-close-drawer]').focus();
    }

    function closeDrawer(restoreFocus = true) {
        $('#drawer-overlay').hidden = true;
        root.document.body.classList.toggle('modal-open', !$('#focus-overlay').hidden);
        if (restoreFocus && drawerReturnFocus && drawerReturnFocus.isConnected) drawerReturnFocus.focus({ preventScroll: true });
    }

    function openFocus(cards, index) {
        focusCards = cards;
        focusIndex = index;
        modalReturnFocus = root.document.activeElement;
        $('#focus-overlay').hidden = false;
        root.document.body.classList.add('modal-open');
        renderFocus();
        $('#focus-close').focus({ preventScroll: true });
    }

    function renderFocus() {
        renderDetail($('#focus-detail'), focusCards[focusIndex]);
        $('#focus-position').textContent = '第 ' + (focusIndex + 1) + ' / ' + focusCards.length + ' 张';
        $('#focus-prev').disabled = focusIndex === 0;
        $('#focus-next').disabled = focusIndex === focusCards.length - 1;
    }

    function closeFocus() {
        hideEffectTooltip();
        $('#focus-overlay').hidden = true;
        root.document.body.classList.toggle('modal-open', !$('#drawer-overlay').hidden);
        if (modalReturnFocus && modalReturnFocus.isConnected && modalReturnFocus.getClientRects().length) modalReturnFocus.focus({ preventScroll: true });
        else $('#collection-button').focus({ preventScroll: true });
    }

    function focusStep(direction) {
        const next = focusIndex + direction;
        if (next < 0 || next >= focusCards.length) return;
        focusIndex = next;
        renderFocus();
    }

    function trapFocus(event, container) {
        const focusable = Array.from(container.querySelectorAll('button:not(:disabled), input, textarea, [tabindex="0"], summary')).filter(node => node.getClientRects().length > 0);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && root.document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && root.document.activeElement === last) { event.preventDefault(); first.focus(); }
    }

    function bindTabs(container) {
        container.addEventListener('keydown', event => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            const tabs = Array.from(container.querySelectorAll('[role="tab"]'));
            const index = tabs.indexOf(root.document.activeElement);
            if (index < 0) return;
            event.preventDefault();
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
            tabs[next].click();
            tabs[next].focus();
        });
    }

    $('#tab-packs').addEventListener('click', () => switchMode('packs'));
    $('#tab-single').addEventListener('click', () => switchMode('single'));
    $('#name-form').addEventListener('submit', event => { event.preventDefault(); loadName($('#name-input').value); });
    $('#id-form').addEventListener('submit', event => { event.preventDefault(); loadId($('#id-input').value); });
    $$('[data-clear]').forEach(button => button.addEventListener('click', () => { const input = $('#' + button.dataset.clear); input.value = ''; input.focus(); }));
    $('#stats-button').addEventListener('click', () => openDrawer('stats'));
    $('#collection-button').addEventListener('click', () => openDrawer('collection'));
    $('#audio-toggle').addEventListener('click', () => { Audio.toggleMuted(); renderHeader(); Audio.play('click'); });
    $('#theme-toggle').addEventListener('click', () => { setTheme(theme === 'dark' ? 'light' : 'dark'); Audio.play('click'); });
    root.addEventListener('holo-gyro-change', syncGyroButtons);
    $('#effect-sheet-close').addEventListener('click', hideEffectSheet);
    $('#effect-scrim').addEventListener('click', hideEffectSheet);
    $('#slim-charge').addEventListener('click', () => { if (!packBusy) { switchMode('packs'); selectPack('slim'); } });
    $('#fat-charge').addEventListener('click', () => { if (!packBusy) { switchMode('packs'); selectPack('fat'); } });
    $('#stats-tab').addEventListener('click', () => selectStatsTab('stats'));
    $('#achievements-tab').addEventListener('click', () => selectStatsTab('achievements'));
    $$('[data-close-drawer]').forEach(button => button.addEventListener('click', () => closeDrawer()));
    $('#drawer-overlay').addEventListener('click', event => { if (event.target === $('#drawer-overlay')) closeDrawer(); });
    $('#focus-overlay').addEventListener('click', event => { if (event.target === $('#focus-overlay')) closeFocus(); });
    $('#focus-close').addEventListener('click', closeFocus);
    $('#focus-prev').addEventListener('click', () => focusStep(-1));
    $('#focus-next').addEventListener('click', () => focusStep(1));
    $('#toast-view').addEventListener('click', () => { hideToast(); openDrawer('stats', 'achievements'); });
    $('#toast-close').addEventListener('click', hideToast);
    $('#achievement-toast').addEventListener('pointerenter', pauseToast);
    $('#achievement-toast').addEventListener('pointerleave', resumeToast);
    $('#achievement-toast').addEventListener('focusin', pauseToast);
    $('#achievement-toast').addEventListener('focusout', event => { if (!$('#achievement-toast').contains(event.relatedTarget)) resumeToast(); });
    $('#copy-dismiss').addEventListener('click', () => { $('#copy-fallback').hidden = true; });
    $('#save-stats').addEventListener('click', () => exportImage($('#save-stats'), () => CardPNG.downloadStatsPNG(Storage.getStats(), achievementInfo()), 'stats'));
    $('#copy-report').addEventListener('click', () => copyText(Storage.buildTextReport(Storage.getStats()), $('#copy-report')));
    $$('.mode-tabs, .drawer-tabs').forEach(bindTabs);
    root.document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !$('#effect-sheet').hidden) { event.preventDefault(); hideEffectSheet(); return; }
        if (event.key === 'Escape' && !$('#effect-tooltip').hidden) { event.preventDefault(); hideEffectTooltip(); return; }
        if (!$('#focus-overlay').hidden) {
            if (event.key === 'Escape') closeFocus();
            if (event.key === 'ArrowLeft') focusStep(-1);
            if (event.key === 'ArrowRight') focusStep(1);
            if (event.key === 'Tab') trapFocus(event, $('#focus-modal'));
        } else if (!$('#drawer-overlay').hidden) {
            if (event.key === 'Escape') closeDrawer();
            if (event.key === 'Tab') trapFocus(event, $('#stats-drawer').hidden ? $('#collection-drawer') : $('#stats-drawer'));
        }
    });

    Storage.syncSlimCharge(Date.now());
    root.document.body.dataset.gyroSupported = String(typeof root.DeviceOrientationEvent !== 'undefined');
    renderIcons(root.document);
    theme = getTheme();
    setTheme(theme);
    renderHeader();
    renderSelector();
    renderArena();
    const params = new URLSearchParams(root.location.search);
    if (params.has('id')) { switchMode('single', false); $('#id-input').value = params.get('id'); loadId(params.get('id'), false); }
    else if (params.has('name')) { switchMode('single', false); $('#name-input').value = params.get('name'); loadName(params.get('name'), false); }
    let spriteFrame = 0;
    const clockInterval = root.setInterval(() => {
        Storage.syncSlimCharge(Date.now());
        renderHeader();
        if (!packBusy) $$('#pack-selector .pack-option').forEach(button => {
            if (button.dataset.pack === 'slim') button.querySelector('small').textContent = inventoryCount('slim') + '/20 · 5张';
        });
    }, 1000);
    const spriteInterval = root.setInterval(() => {
        if (root.document.hidden || HoloFX.reducedMotion()) return;
        spriteFrame = 1 - spriteFrame;
            $$('.sprite-art').filter(canvas => canvas.getClientRects().length > 0).forEach(canvas => {
            const seed = Number(canvas.dataset.seed);
            const card = Generator.generateFromSeed(seed);
            drawArt(canvas, card, spriteFrame, canvas.dataset.fullart === 'true');
        });
            $$('[data-sprite-scale]').filter(canvas => canvas.getClientRects().length > 0).forEach(canvas => {
                const card = Generator.generateFromSeed(Number(canvas.dataset.seed));
                drawSprite(canvas, card, spriteFrame, Number(canvas.dataset.spriteScale));
            });
    }, 650);
    const motionPreference = root.matchMedia('(prefers-reduced-motion: reduce)');
    function freezeSpriteFrame() {
        if (!motionPreference.matches) return;
        spriteFrame = 0;
        $$('.sprite-art').forEach(canvas => drawArt(canvas, Generator.generateFromSeed(Number(canvas.dataset.seed)), 0, canvas.dataset.fullart === 'true'));
        $$('[data-sprite-scale]').forEach(canvas => drawSprite(canvas, Generator.generateFromSeed(Number(canvas.dataset.seed)), 0, Number(canvas.dataset.spriteScale)));
    }
    motionPreference.addEventListener('change', freezeSpriteFrame);
    root.addEventListener('scroll', hideEffectTooltip, { capture: true, passive: true });
    root.addEventListener('resize', hideEffectTooltip);
    root.addEventListener('pagehide', () => {
        root.clearInterval(clockInterval);
        root.clearInterval(spriteInterval);
        root.clearTimeout(toastTimer);
        root.clearTimeout(statusTimer);
        root.clearTimeout(revealAdvanceTimer);
        revealAdvanceTimer = null;
        if (tearCleanup) tearCleanup();
        detailCleanups.forEach(cleanup => cleanup());
        motionPreference.removeEventListener('change', freezeSpriteFrame);
        root.removeEventListener('scroll', hideEffectTooltip, { capture: true });
        root.removeEventListener('resize', hideEffectTooltip);
        root.removeEventListener('holo-gyro-change', syncGyroButtons);
        root.confetti.reset();
    }, { once: true });
    P.App = Object.freeze({ getCurrentCard: () => currentCard, getPackResult: () => packResult, getMode: () => activeMode });
    root.document.documentElement.dataset.ready = 'true';
})(globalThis);
