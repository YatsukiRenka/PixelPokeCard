(function (root) {
    'use strict';

    const PixelPoke = root.PixelPoke = root.PixelPoke || {};
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const reducedMotion = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const GLOW = { C: ['#E2E8F0', '#FFFFFF'], U: ['#7DD3FC', '#38BDF8'], R: ['#2563EB', '#93C5FD', '#FFFFFF'],
        RR: ['#F59E0B', '#FDE047'], SR: ['#D97706', '#FACC15', '#FFFBEB'], UR: ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#22D3EE', '#8B5CF6'] };

    function getLight(result) {
        const pinnacle = result.isGodPack || result.hasDualEgg || result.isDualEasterEgg;
        const egg = result.hasAltColor || result.hasShiny || result.isAltColor || result.isShiny;
        let rarity = pinnacle ? 'UR' : result.highestRarity || result.rarity;
        if (egg && rarity === 'C') rarity = 'U';
        else if (egg && (rarity === 'U' || rarity === 'R')) rarity = 'RR';
        return { rarity, colors: GLOW[rarity] };
    }

    function attachTilt(element) {
        const keys = ['rx', 'ry', 'px', 'py', 'hyp'];
        const current = [0, 0, 50, 50, 0];
        const target = current.slice();
        const velocity = [0, 0, 0, 0, 0];
        let frame = 0;
        let lastTime = 0;
        function write() {
            keys.forEach((key, index) => element.style.setProperty('--' + key, current[index].toFixed(3) + (index < 2 ? 'deg' : index < 4 ? '%' : '')));
            element.style.setProperty('--star-x', Math.round((current[2] - 50) / 12.5) + 'px');
            element.style.setProperty('--star-y', Math.round((current[3] - 50) / 12.5) + 'px');
        }
        function reset() {
            target.splice(0, 5, 0, 0, 50, 50, 0);
            start();
        }
        function tick(time) {
            const delta = lastTime ? Math.min((time - lastTime) / 16.667, 2) : 1;
            lastTime = time;
            let moving = false;
            current.forEach((value, index) => {
                velocity[index] = (velocity[index] + (target[index] - value) * 0.075 * delta) * Math.pow(0.72, delta);
                current[index] += velocity[index] * delta;
                const limit = index < 2 ? [-12, 12] : index < 4 ? [0, 100] : [0, 1];
                current[index] = clamp(current[index], limit[0], limit[1]);
                if (Math.abs(target[index] - current[index]) + Math.abs(velocity[index]) > 0.008) moving = true;
                else current[index] = target[index];
            });
            write();
            frame = moving ? root.requestAnimationFrame(tick) : 0;
            if (!moving) lastTime = 0;
        }
        function start() {
            if (!frame) frame = root.requestAnimationFrame(tick);
        }
        function move(event) {
            if (reducedMotion() || event.pointerType === 'touch' || root.matchMedia('(hover: none)').matches || element.closest('.is-flipping')) return;
            const bounds = element.parentElement.getBoundingClientRect();
            const x = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
            const y = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);
            target.splice(0, 5, (0.5 - y) * 24, (x - 0.5) * 24, x * 100, y * 100, Math.min(1, Math.hypot(x - 0.5, y - 0.5) * 1.4142));
            start();
        }
        function stop() {
            root.cancelAnimationFrame(frame);
            frame = 0;
            lastTime = 0;
            current.splice(0, 5, 0, 0, 50, 50, 0);
            target.splice(0, 5, ...current);
            velocity.fill(0);
            write();
        }
        const media = root.matchMedia('(prefers-reduced-motion: reduce)');
        element.addEventListener('pointermove', move);
        element.addEventListener('pointerleave', reset);
        element.addEventListener('tilt-reset', stop);
        media.addEventListener('change', stop);
        return function () {
            stop();
            element.removeEventListener('pointermove', move);
            element.removeEventListener('pointerleave', reset);
            element.removeEventListener('tilt-reset', stop);
            media.removeEventListener('change', stop);
        };
    }

    function mount(container) {
        const cleanups = Array.from(container.querySelectorAll('.card-tilt-layer'), attachTilt);
        return () => cleanups.forEach(cleanup => cleanup());
    }

    function burst(result) {
        if (reducedMotion()) return;
        const pinnacle = result.isGodPack || result.hasDualEgg || result.isDualEasterEgg;
        const { rarity, colors } = getLight(result);
        if (rarity === 'C' && !result.hasAltColor && !result.hasShiny && !result.isAltColor && !result.isShiny) return;
        const counts = { C: 0, U: 0, R: 28, RR: 48, SR: 72, UR: 110 };
        const egg = result.hasAltColor || result.hasShiny || result.isAltColor || result.isShiny;
        const count = result.isGodPack ? 140 : pinnacle ? 110 : counts[rarity] || (egg ? 20 : 0);
        if (count === 0) return;
        [0.32, 0.68].forEach((x, index) => root.confetti({ particleCount: Math.ceil(count / 2), spread: 68, angle: index ? 120 : 60,
            startVelocity: 32, gravity: 1.15, ticks: 150, scalar: 0.9, origin: { x, y: 0.48 },
            shapes: ['square'], colors, disableForReducedMotion: true, zIndex: 55 }));
    }

    function bindTear(pack, arena, onComplete, enabled) {
        const cap = pack.querySelector('.pack-cap');
        const preview = pack.querySelector('.rarity-preview');
        const canvas = arena.querySelector('.slash-fx-canvas');
        const context = canvas.getContext('2d');
        let pointerId = null;
        let previous = null;
        let direction = 0;
        let progress = 0;
        let entryX = null;
        let completed = false;
        let frame = 0;
        let trails = [];
        let sparks = [];
        function resize() {
            const bounds = arena.getBoundingClientRect();
            const ratio = root.devicePixelRatio || 1;
            canvas.width = Math.ceil(bounds.width * ratio);
            canvas.height = Math.ceil(bounds.height * ratio);
            context.setTransform(ratio, 0, 0, ratio, 0, 0);
        }
        function paint(time) {
            const bounds = arena.getBoundingClientRect();
            context.clearRect(0, 0, bounds.width, bounds.height);
            trails = trails.filter(point => time - point.time < 240);
            for (let index = 1; index < trails.length; index++) {
                const from = trails[index - 1];
                const to = trails[index];
                const opacity = Math.max(0, 1 - (time - to.time) / 240);
                const steps = Math.max(1, Math.ceil(Math.abs(to.x - from.x) / 8));
                for (let step = 0; step <= steps; step++) {
                    const ratio = step / steps;
                    const x = from.x + (to.x - from.x) * ratio;
                    const y = from.y + (to.y - from.y) * ratio;
                    context.fillStyle = 'rgba(255,255,255,' + opacity + ')';
                    context.shadowColor = '#7DD3FC';
                    context.shadowBlur = 14;
                    context.fillRect(Math.round(x / 4) * 4, Math.round(y / 4) * 4 - 2, 8, 4);
                }
            }
            context.shadowBlur = 0;
            sparks = sparks.filter(spark => time - spark.time < 420);
            sparks.forEach(spark => {
                const age = (time - spark.time) / 420;
                context.fillStyle = 'rgba(250,204,21,' + (1 - age) + ')';
                context.fillRect(spark.x + spark.vx * age * 12, spark.y + spark.vy * age * 12, 4, 4);
            });
            frame = trails.length || sparks.length ? root.requestAnimationFrame(paint) : 0;
        }
        function addTrail(event) {
            const bounds = arena.getBoundingClientRect();
            const x = event.clientX - bounds.left;
            const y = event.clientY - bounds.top;
            trails.push({ x, y, time: performance.now() });
            for (let index = 0; index < 3; index++) sparks.push({ x, y, time: performance.now(), vx: Math.random() * 2 - 1, vy: Math.random() * 2 - 1 });
            if (!frame && !reducedMotion()) frame = root.requestAnimationFrame(paint);
        }
        function setProgress(value, side) {
            progress = clamp(value, 0, 1);
            pack.style.setProperty('--tear-progress', progress);
            pack.dataset.tearSide = side;
            pack.classList.toggle('is-tearing', progress > 0);
            cap.style.transformOrigin = side + ' bottom';
            cap.style.transform = 'scaleX(' + Math.max(0.25, 1 - progress * 0.75) + ') translateY(' + (-progress * 12) + 'px) rotate(' + (progress * (side === 'left' ? -10 : 10)) + 'deg)';
            preview.style.opacity = String(Math.min(0.9, progress * 0.9));
            preview.style.transform = 'scaleX(' + (0.2 + progress) + ')';
        }
        function reset() {
            if (completed) return;
            progress = 0;
            pack.style.setProperty('--tear-progress', 0);
            pack.classList.remove('is-tearing');
            cap.style.transform = '';
            preview.style.opacity = '';
            preview.style.transform = '';
            previous = null;
            direction = 0;
            entryX = null;
        }
        function complete() {
            if (completed || !enabled()) return;
            completed = true;
            onComplete();
        }
        function down(event) {
            if (!enabled() || completed || event.button !== 0 || event.target.closest('button')) return;
            pointerId = event.pointerId;
            previous = { x: event.clientX, y: event.clientY };
            const rect = pack.getBoundingClientRect();
            direction = event.clientX < rect.left + rect.width / 2 ? 1 : -1;
            arena.setPointerCapture(event.pointerId);
        }
        function move(event) {
            if (pointerId !== event.pointerId || !previous || completed) return;
            const rect = pack.getBoundingClientRect();
            const sealY = rect.top + 40;
            const inSeal = Math.abs(event.clientY - sealY) <= 48 && Math.abs(previous.y - sealY) <= 48;
            if (inSeal) {
                const dx = event.clientX - previous.x;
                if (entryX === null && dx) direction = Math.sign(dx);
                addTrail(event);
                const intersects = Math.max(previous.x, event.clientX) >= rect.left && Math.min(previous.x, event.clientX) <= rect.right;
                if (entryX === null && intersects) entryX = clamp(previous.x, rect.left, rect.right);
                const covered = entryX === null ? 0 : Math.max(0, (clamp(event.clientX, rect.left, rect.right) - entryX) * direction);
                const next = Math.max(progress, covered / rect.width);
                setProgress(next, direction > 0 ? 'right' : 'left');
                if (next >= 0.55) complete();
            }
            previous = { x: event.clientX, y: event.clientY };
        }
        function release(event) {
            if (pointerId !== event.pointerId) return;
            pointerId = null;
            if (arena.hasPointerCapture(event.pointerId)) arena.releasePointerCapture(event.pointerId);
            if (!completed) {
                root.gsap.to(pack, { '--tear-progress': 0, duration: reducedMotion() ? 0 : 0.24, ease: 'back.out(1.8)' });
                root.gsap.to(cap, { y: 0, rotation: 0, scaleX: 1, duration: reducedMotion() ? 0 : 0.24 });
                root.gsap.to(preview, { opacity: 0, scaleX: 0, duration: reducedMotion() ? 0 : 0.2, onComplete: reset });
            }
        }
        arena.addEventListener('pointerdown', down);
        arena.addEventListener('pointermove', move);
        arena.addEventListener('pointerup', release);
        arena.addEventListener('pointercancel', release);
        root.addEventListener('resize', resize);
        resize();
        return () => {
            arena.removeEventListener('pointerdown', down);
            arena.removeEventListener('pointermove', move);
            arena.removeEventListener('pointerup', release);
            arena.removeEventListener('pointercancel', release);
            root.removeEventListener('resize', resize);
            root.cancelAnimationFrame(frame);
            root.gsap.killTweensOf([pack, cap, preview]);
        };
    }

    function quickSlash(arena) {
        const pack = arena.querySelector('.booster-pack');
        const canvas = arena.querySelector('.slash-fx-canvas');
        const context = canvas.getContext('2d');
        const arenaRect = arena.getBoundingClientRect();
        const packRect = pack.getBoundingClientRect();
        const y = packRect.top - arenaRect.top + 40;
        const x0 = packRect.left - arenaRect.left - 160;
        const x1 = packRect.right - arenaRect.left + 160;
        const state = { x: x0 };
        function draw() {
            const bounds = arena.getBoundingClientRect();
            const ratio = root.devicePixelRatio || 1;
            context.setTransform(ratio, 0, 0, ratio, 0, 0);
            context.clearRect(0, 0, bounds.width, bounds.height);
            const progress = clamp((state.x - (packRect.left - arenaRect.left)) / packRect.width, 0, 1);
            pack.style.setProperty('--tear-progress', progress);
            pack.dataset.tearSide = 'right';
            pack.classList.add('is-tearing');
            pack.querySelector('.rarity-preview').style.opacity = String(progress * 0.9);
            context.fillStyle = '#FFFFFF';
            context.shadowColor = '#7DD3FC';
            context.shadowBlur = 14;
            for (let x = x0; x <= state.x; x += 8) context.fillRect(Math.round(x / 4) * 4, Math.round(y / 4) * 4 - 2, 8, 4);
            context.shadowBlur = 0;
        }
        if (reducedMotion()) { context.clearRect(0, 0, canvas.width, canvas.height); return Promise.resolve(); }
        PixelPoke.Audio.play('pack-rip');
        return new Promise(resolve => root.gsap.to(state, { x: x1, duration: 0.28, ease: 'none', onUpdate: draw, onComplete: () => { root.gsap.delayedCall(0.08, () => { context.clearRect(0, 0, canvas.width, canvas.height); resolve(); }); } }));
    }

    function tearPack(element, result) {
        const { rarity, colors } = getLight(result);
        const glow = element.querySelector('.rarity-preview');
        const cap = element.querySelector('.pack-cap');
        const arena = element.closest('.slash-arena');
        const side = element.dataset.tearSide || 'left';
        glow.style.background = 'linear-gradient(90deg, ' + colors.join(',') + ')';
        element.dataset.glow = rarity;
        element.classList.add('is-opening');
        const pillar = root.document.createElement('i');
        pillar.className = 'rarity-pillar rarity-' + rarity;
        element.appendChild(pillar);
        const stack = root.document.createElement('div');
        stack.className = 'choreography-stack' + (result.cards.length === 25 ? ' is-fat' : '');
        const visibleLayers = result.cards.length === 25 ? 6 : 4;
        for (let index = 0; index < visibleLayers; index++) stack.appendChild(root.document.createElement('i'));
        element.appendChild(stack);
        PixelPoke.Audio.play('pack-rip');
        if (reducedMotion()) {
            PixelPoke.Audio.play('pack-open');
            burst(result);
            return Promise.resolve();
        }
        const shake = rarity === 'UR' ? 'shake-prism' : ['RR', 'SR'].includes(rarity) ? 'shake-gold' : '';
        if (shake) {
            root.document.body.classList.add(shake);
            root.gsap.delayedCall(rarity === 'UR' ? 0.42 : 0.32, () => root.document.body.classList.remove(shake));
        }
        return new Promise(resolve => {
            root.gsap.timeline({ onComplete: resolve })
                .fromTo(pillar, { opacity: 0, scaleY: 0 }, { opacity: 1, scaleY: 1, duration: rarity === 'UR' ? 0.42 : 0.32, ease: 'power2.out', onStart: () => { PixelPoke.Audio.play('pack-open'); burst(result); } }, 0.04)
                .to(cap, { x: side === 'left' ? -190 : 190, y: -220, rotation: side === 'left' ? -42 : 42, opacity: 0, duration: 0.48, ease: 'power3.in' }, 0.08)
                .to(glow, { opacity: 0.12, scaleY: 4, duration: 0.32 }, 0.12)
                .to(stack, { y: -150, scale: 1, opacity: 1, duration: 0.34, ease: 'back.out(1.2)', onStart: () => PixelPoke.Audio.play('card-slide') }, 0.26)
                .to(element, { y: 140, opacity: 0, scale: 0.94, duration: 0.36, ease: 'power2.in' }, 0.34)
                .to(pillar, { opacity: 0, duration: 0.12 }, 0.52);
        });
    }

    function dealCards(elements) {
        PixelPoke.Audio.play('card-slide');
        if (reducedMotion() || elements.length === 0) return Promise.resolve();
        return new Promise(resolve => root.gsap.fromTo(elements, { y: 36, opacity: 0, scale: 0.94 },
            { y: 0, opacity: 1, scale: 1, stagger: elements.length > 5 ? 0.025 : 0.07, duration: 0.36, ease: 'power3.out', onComplete: resolve }));
    }

    function revealCard(element, card, fast = false) {
        PixelPoke.Audio.playRevealForCard(card);
        if (reducedMotion()) return Promise.resolve();
        const high = ['RR', 'SR', 'UR'].includes(card.rarity) || card.isDualEasterEgg;
        return new Promise(resolve => {
            const timeline = root.gsap.timeline({ onComplete: resolve });
            if (high) timeline.to(element, { y: -10, duration: 0.12, ease: 'power2.out' })
                .to(element, { y: 0, duration: 0.08, onStart: () => {
                    const flash = root.document.createElement('i');
                    flash.className = 'reveal-flash rarity-' + (card.isDualEasterEgg ? 'UR' : card.rarity);
                    element.appendChild(flash);
                    root.gsap.to(flash, { opacity: 0, duration: 0.22, onComplete: () => flash.remove() });
                    if (card.rarity === 'RR' || card.rarity === 'SR' || card.rarity === 'UR' || card.isDualEasterEgg) burst(card);
                } });
            timeline.fromTo(element, { rotateY: -85, scale: 0.96 },
                { rotateY: 0, scale: 1, duration: fast ? 0.16 : 0.28, ease: 'power2.out' });
        });
    }

    const api = { attachTilt, mount, bindTear, quickSlash, tearPack, dealCards, revealCard, burst, getLight, reducedMotion };
    PixelPoke.HoloFX = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
