(function (root) {
    'use strict';

    const PixelPoke = root.PixelPoke = root.PixelPoke || {};
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const reducedMotion = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tiltTargets = new Map();
    const dragClicks = new WeakMap();
    const GLOW = { C: ['#CBD5E1', '#E2E8F0', '#FFFFFF'], U: ['#7DD3FC', '#38BDF8', '#E0F2FE'], R: ['#1D4ED8', '#3B82F6', '#93C5FD'],
        RR: ['#EAB308', '#FACC15', '#FDE047', '#FEF08A'], SR: ['#C2410C', '#EA580C', '#F97316', '#FB923C', '#FFEDD5'],
        UR: ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#22D3EE', '#A855F7'] };

    function getLight(result) {
        const pinnacle = result.isGodPack || result.hasDualEgg || result.isDualEasterEgg;
        const egg = result.hasAltColor || result.hasShiny || result.isAltColor || result.isShiny;
        let rarity = pinnacle ? 'UR' : result.highestRarity || result.rarity;
        if (egg && rarity === 'C') rarity = 'U';
        else if (egg && (rarity === 'U' || rarity === 'R')) rarity = 'RR';
        else if (egg && rarity === 'RR') rarity = 'SR';
        return { rarity, colors: GLOW[rarity] };
    }

    function attachTilt(element) {
        const keys = ['rx', 'ry', 'px', 'py', 'hyp'];
        const current = [0, 0, 50, 50, 0];
        const target = current.slice();
        const velocity = [0, 0, 0, 0, 0];
        let frame = 0;
        let lastTime = 0;
        let touchPointer = null;
        let touchStart = null;
        let touchDragged = false;
        const flipper = element.closest('.card-flipper');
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
            if (reducedMotion() || element.closest('.is-flipping')) return;
            if (event.pointerType === 'touch') {
                if (touchPointer !== event.pointerId) return;
                const dx = event.clientX - touchStart.x;
                const dy = event.clientY - touchStart.y;
                if (!touchDragged && Math.hypot(dx, dy) <= 8) return;
                touchDragged = true;
                event.preventDefault();
            } else if (root.matchMedia('(hover: none)').matches) return;
            const bounds = element.parentElement.getBoundingClientRect();
            const x = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
            const y = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);
            target.splice(0, 5, (0.5 - y) * 24, (x - 0.5) * 24, x * 100, y * 100, Math.min(1, Math.hypot(x - 0.5, y - 0.5) * 1.4142));
            start();
        }
        function pointerDown(event) {
            if (event.pointerType !== 'touch' || reducedMotion() || element.closest('.is-flipping') || event.target.closest('button, a, input, textarea, .move-row, .ability-chip')) return;
            touchPointer = event.pointerId;
            touchStart = { x: event.clientX, y: event.clientY };
            touchDragged = false;
            element.setPointerCapture(event.pointerId);
        }
        function pointerEnd(event) {
            if (touchPointer !== event.pointerId) return;
            const dragged = touchDragged;
            touchPointer = null;
            touchStart = null;
            touchDragged = false;
            if (dragged && flipper) dragClicks.set(flipper, performance.now() + 350);
            reset();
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
        element.addEventListener('pointerdown', pointerDown);
        element.addEventListener('pointermove', move);
        element.addEventListener('pointerup', pointerEnd);
        element.addEventListener('pointercancel', pointerEnd);
        element.addEventListener('pointerleave', reset);
        element.addEventListener('tilt-reset', stop);
        media.addEventListener('change', stop);
        tiltTargets.set(element, values => {
            if (touchPointer !== null || reducedMotion()) return;
            target.splice(0, 5, values.rx, values.ry, values.px, values.py, values.hyp);
            start();
        });
        return function () {
            stop();
            tiltTargets.delete(element);
            element.removeEventListener('pointerdown', pointerDown);
            element.removeEventListener('pointermove', move);
            element.removeEventListener('pointerup', pointerEnd);
            element.removeEventListener('pointercancel', pointerEnd);
            element.removeEventListener('pointerleave', reset);
            element.removeEventListener('tilt-reset', stop);
            media.removeEventListener('change', stop);
        };
    }

    function consumeTiltClick(flipper) {
        const until = dragClicks.get(flipper);
        if (!until) return false;
        dragClicks.delete(flipper);
        return performance.now() <= until;
    }

    const gyro = (() => {
        let enabled = false;
        let listening = false;
        let baseline = null;
        function change() { root.dispatchEvent(new Event('holo-gyro-change')); }
        function onOrientation(event) {
            if (!enabled || event.beta === null || event.gamma === null) return;
            if (baseline === null) { baseline = { beta: event.beta, gamma: event.gamma }; return; }
            const beta = clamp((event.beta - baseline.beta) / 25, -1, 1);
            const gamma = clamp((event.gamma - baseline.gamma) / 25, -1, 1);
            const values = { rx: -beta * 12, ry: gamma * 12, px: 50 + gamma * 50, py: 50 + beta * 50, hyp: Math.min(1, Math.hypot(beta, gamma)) };
            tiltTargets.forEach(setTarget => setTarget(values));
        }
        function listen() {
            if (!enabled || listening || root.document.hidden) return;
            baseline = null;
            root.addEventListener('deviceorientation', onOrientation);
            listening = true;
        }
        function pause() {
            if (listening) root.removeEventListener('deviceorientation', onOrientation);
            listening = false;
            baseline = null;
        }
        function start() {
            if (typeof root.DeviceOrientationEvent === 'undefined' || reducedMotion()) return false;
            enabled = true;
            listen();
            change();
            return listening;
        }
        function stop() {
            enabled = false;
            pause();
            tiltTargets.forEach(setTarget => setTarget({ rx: 0, ry: 0, px: 50, py: 50, hyp: 0 }));
            change();
        }
        root.document.addEventListener('visibilitychange', () => { if (root.document.hidden) pause(); else listen(); });
        root.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', event => { if (event.matches) stop(); });
        return { start, stop, isEnabled: () => enabled };
    })();

    function mount(container) {
        const cleanups = Array.from(container.querySelectorAll('.card-tilt-layer'), attachTilt);
        return () => cleanups.forEach(cleanup => cleanup());
    }

    function burst(result) {
        if (reducedMotion()) return;
        const pinnacle = result.isGodPack || result.hasDualEgg || result.isDualEasterEgg;
        const { rarity, colors } = getLight(result);
        const counts = { C: 0, U: 0, R: 28, RR: 52, SR: 86, UR: 125 };
        const count = result.isGodPack ? 150 : pinnacle ? 140 : counts[rarity];
        if (count === 0) return;
        const waves = rarity === 'UR' ? 3 : rarity === 'SR' ? 2 : 1;
        function emit(wave) {
            if (reducedMotion()) return;
            const particles = Math.floor(count / waves) + (wave < count % waves ? 1 : 0);
            [0.32, 0.68].forEach((x, index) => root.confetti({ particleCount: Math.floor(particles / 2) + (index === 0 ? particles % 2 : 0),
                spread: rarity === 'UR' ? 96 : rarity === 'SR' ? 82 : 68, angle: index ? 120 : 60,
                startVelocity: rarity === 'UR' ? 42 : rarity === 'SR' ? 38 : 32, gravity: 1.15, ticks: 150, scalar: 0.9, origin: { x, y: 0.48 },
                shapes: ['square'], colors, disableForReducedMotion: true, zIndex: 55 }));
        }
        emit(0);
        for (let wave = 1; wave < waves; wave++) root.gsap.delayedCall(wave * 0.14, () => emit(wave));
    }

    function addBladeSegment(points, from, to) {
        const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 4));
        for (let step = 1; step <= steps; step++) {
            const ratio = step / steps;
            points.push({ x: Math.round((from.x + (to.x - from.x) * ratio) / 2) * 2,
                y: Math.round((from.y + (to.y - from.y) * ratio) / 2) * 2,
                time: from.time + (to.time - from.time) * ratio });
        }
    }

    function paintBlade(context, points, time, colors) {
        const light = root.document.documentElement.dataset.theme === 'light';
        const passes = light ? [14, 12, 6] : [12, 6];
        passes.forEach(size => points.forEach(point => {
            const opacity = Math.max(0, 1 - (time - point.time) / 220);
            context.globalAlpha = opacity * (size === 14 ? 0.7 : size === 12 ? 0.45 : 1);
            context.fillStyle = size === 14 ? '#1B263B' : size === 12 ? colors[0] : colors[colors.length - 1];
            context.fillRect(point.x - size / 2, point.y - size / 2, size, size);
        }));
        context.globalAlpha = 1;
    }

    function tearSegment(from, to, rect) {
        const dx = to.x - from.x;
        if (dx === 0) return null;
        let enter = Math.max(0, Math.min((rect.left - from.x) / dx, (rect.right - from.x) / dx));
        let exit = Math.min(1, Math.max((rect.left - from.x) / dx, (rect.right - from.x) / dx));
        const sealTop = rect.top - 56;
        const sealBottom = rect.top + 116;
        const dy = to.y - from.y;
        if (dy === 0 && (from.y < sealTop || from.y > sealBottom)) return null;
        if (dy !== 0) {
            enter = Math.max(enter, Math.min((sealTop - from.y) / dy, (sealBottom - from.y) / dy));
            exit = Math.min(exit, Math.max((sealTop - from.y) / dy, (sealBottom - from.y) / dy));
        }
        return enter <= exit ? { entry: from.x + dx * enter, exit: from.x + dx * exit } : null;
    }

    function ensureCanvasSize(canvas, bounds) {
        if (bounds.width === 0 || bounds.height === 0) return;
        const ratio = root.devicePixelRatio || 1;
        const width = Math.ceil(bounds.width * ratio);
        const height = Math.ceil(bounds.height * ratio);
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
            canvas.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0);
        }
    }

    function bindTear(pack, arena, onComplete, enabled) {
        const cap = pack.querySelector('.pack-cap');
        const preview = pack.querySelector('.rarity-preview');
        const canvas = arena.querySelector('.slash-fx-canvas');
        const context = canvas.getContext('2d');
        const colors = GLOW[pack.dataset.glow];
        let pointerId = null;
        let previous = null;
        let direction = 0;
        let progress = 0;
        let entryX = null;
        let completed = false;
        let frame = 0;
        let trails = [];
        let sparks = [];
        let velocityPoints = [];
        let arenaBounds;
        function resize() {
            const bounds = arena.getBoundingClientRect();
            if (bounds.width === 0 || bounds.height === 0) return;
            arenaBounds = bounds;
            ensureCanvasSize(canvas, bounds);
        }
        function paint(time) {
            context.clearRect(0, 0, arenaBounds.width, arenaBounds.height);
            trails = trails.filter(point => time - point.time < 220);
            paintBlade(context, trails, time, colors);
            sparks = sparks.filter(spark => time - spark.time < 420);
            sparks.forEach(spark => {
                const age = (time - spark.time) / 420;
                context.globalAlpha = 1 - age;
                context.fillStyle = spark.color;
                context.fillRect(spark.x + spark.vx * age * 12, spark.y + spark.vy * age * 12, 4, 4);
            });
            context.globalAlpha = 1;
            frame = trails.length || sparks.length ? root.requestAnimationFrame(paint) : 0;
        }
        function addTrail(event) {
            const x = event.x - arenaBounds.left;
            const y = event.y - arenaBounds.top;
            addBladeSegment(trails, { x: previous.x - arenaBounds.left, y: previous.y - arenaBounds.top, time: previous.time }, { x, y, time: event.time });
            for (let index = 0; index < 3; index++) sparks.push({ x, y, color: colors[index % colors.length], time: event.time, vx: Math.random() * 2 - 1, vy: Math.random() * 2 - 1 });
            if (!frame && !reducedMotion()) frame = root.requestAnimationFrame(paint);
        }
        function setProgress(value, side) {
            progress = clamp(value, 0, 1);
            pack.style.setProperty('--tear-progress', progress);
            pack.dataset.tearSide = side;
            pack.classList.toggle('is-tearing', progress > 0);
            cap.style.transformOrigin = side + ' bottom';
            preview.style.opacity = String(Math.min(0.9, progress * 0.9));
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
            velocityPoints = [];
        }
        function complete() {
            if (completed || !enabled()) return;
            completed = true;
            onComplete();
        }
        function down(event) {
            ensureCanvasSize(canvas, arena.getBoundingClientRect());
            if (!enabled() || completed || pointerId !== null || event.button !== 0 || event.target.closest('button')) return;
            root.gsap.killTweensOf([pack, preview]);
            reset();
            pointerId = event.pointerId;
            arenaBounds = arena.getBoundingClientRect();
            previous = { x: event.clientX, y: event.clientY, time: performance.now() };
            velocityPoints = [previous];
            arena.setPointerCapture(event.pointerId);
        }
        function move(event) {
            if (pointerId !== event.pointerId || !previous || completed) return;
            const rect = pack.getBoundingClientRect();
            const current = { x: event.clientX, y: event.clientY, time: performance.now() };
            addTrail(current);
            velocityPoints.push(current);
            while (velocityPoints.length > 2 && velocityPoints[1].time < current.time - 80) velocityPoints.shift();
            const oldest = velocityPoints[0];
            const speed = Math.abs(current.x - oldest.x) / Math.max(1, current.time - oldest.time);
            const segment = tearSegment(previous, current, rect);
            if (segment) {
                if (entryX === null) { direction = Math.sign(current.x - previous.x); entryX = segment.entry; }
                const covered = Math.max(0, (segment.exit - entryX) * direction);
                const next = Math.max(progress, covered / rect.width);
                setProgress(next, direction > 0 ? 'right' : 'left');
                if (next >= 0.55 || (next >= 0.36 && speed >= 1.15)) complete();
            }
            previous = current;
        }
        function release(event) {
            if (pointerId !== event.pointerId) return;
            pointerId = null;
            if (arena.hasPointerCapture(event.pointerId)) arena.releasePointerCapture(event.pointerId);
            if (!completed) {
                root.gsap.to(pack, { '--tear-progress': 0, duration: reducedMotion() ? 0 : 0.24, ease: 'back.out(1.8)', onComplete: reset });
                root.gsap.to(preview, { opacity: 0, duration: reducedMotion() ? 0 : 0.2 });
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
        const colors = GLOW[pack.dataset.glow];
        const canvas = arena.querySelector('.slash-fx-canvas');
        const context = canvas.getContext('2d');
        const arenaRect = arena.getBoundingClientRect();
        ensureCanvasSize(canvas, arenaRect);
        const packRect = pack.getBoundingClientRect();
        const y = packRect.top - arenaRect.top + 40;
        const x0 = packRect.left - arenaRect.left - 160;
        const x1 = packRect.right - arenaRect.left + 160;
        const state = { x: x0 };
        let previous = { x: x0, y, time: performance.now() };
        let trails = [];
        function draw() {
            const bounds = arena.getBoundingClientRect();
            const ratio = root.devicePixelRatio || 1;
            context.setTransform(ratio, 0, 0, ratio, 0, 0);
            context.clearRect(0, 0, bounds.width, bounds.height);
            const progress = clamp((state.x - (packRect.left - arenaRect.left)) / packRect.width, 0, 1);
            pack.style.setProperty('--tear-progress', progress);
            pack.dataset.tearSide = 'right';
            pack.classList.add('is-tearing');
            pack.querySelector('.pack-cap').style.transformOrigin = 'right bottom';
            pack.querySelector('.rarity-preview').style.opacity = String(progress * 0.9);
            const current = { x: state.x, y: y + (state.x - x0) * 0.06, time: performance.now() };
            addBladeSegment(trails, previous, current);
            trails = trails.filter(point => current.time - point.time < 220);
            paintBlade(context, trails, current.time, colors);
            for (let index = 0; index < 3; index++) {
                context.fillStyle = colors[index % colors.length];
                context.fillRect(Math.round(current.x / 4) * 4 - index * 12, Math.round(current.y / 4) * 4 - 12 + index * 8, 4, 4);
            }
            previous = current;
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
        const shake = rarity === 'UR' ? 'shake-prism' : rarity === 'SR' ? 'shake-orange' : rarity === 'RR' ? 'shake-gold' : '';
        if (shake) {
            root.document.body.classList.add(shake);
            root.gsap.delayedCall(rarity === 'UR' ? 0.44 : rarity === 'SR' ? 0.36 : 0.28, () => root.document.body.classList.remove(shake));
        }
        const ring = rarity === 'UR' ? root.document.createElement('i') : null;
        if (ring) { ring.className = 'rarity-prism-ring'; arena.appendChild(ring); }
        return new Promise(resolve => {
            const timeline = root.gsap.timeline({ onComplete: () => { if (ring) ring.remove(); resolve(); } });
            if (ring) timeline.fromTo(ring, { opacity: 0, scale: 0.8 }, { opacity: 0.28, scale: 1.12, duration: 0.44, ease: 'power2.out' }, 0)
                .to(ring, { opacity: 0, duration: 0.2 }, 0.44);
            timeline.fromTo(pillar, { opacity: 0, scaleY: 0 }, { opacity: rarity === 'C' ? 0.72 : 1, scaleY: 1, duration: rarity === 'UR' ? 0.42 : 0.32, ease: 'power2.out', onStart: () => { PixelPoke.Audio.play('pack-open'); burst(result); } }, 0.04)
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
        const { rarity } = getLight(card);
        const high = ['RR', 'SR', 'UR'].includes(rarity);
        function flash() {
            if (reducedMotion() || !['R', 'RR', 'SR', 'UR'].includes(rarity)) return;
            const light = root.document.createElement('i');
            light.className = 'reveal-flash rarity-' + rarity;
            element.appendChild(light);
            root.gsap.to(light, { opacity: 0, duration: rarity === 'UR' ? 0.32 : rarity === 'SR' ? 0.28 : 0.22, onComplete: () => light.remove() });
            burst(card);
        }
        return new Promise(resolve => {
            const timeline = root.gsap.timeline({ onComplete: resolve });
            if (high) timeline.to(element, { y: -10, duration: 0.12, ease: 'power2.out' })
                .to(element, { y: 0, duration: 0.08, onStart: flash });
            timeline.fromTo(element, { rotateY: -85, scale: 0.96 },
                { rotateY: 0, scale: 1, duration: fast ? 0.16 : 0.28, ease: 'power2.out', onStart: high ? undefined : flash });
        });
    }

    const api = { attachTilt, mount, consumeTiltClick, gyro, bindTear, quickSlash, tearPack, dealCards, revealCard, burst, getLight, reducedMotion };
    PixelPoke.HoloFX = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
