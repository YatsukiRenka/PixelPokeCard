(function (root) {
    'use strict';

    const PixelPoke = root.PixelPoke = root.PixelPoke || {};
    const SOUNDS = Object.freeze(Object.fromEntries([
        'click', 'pack-rip', 'pack-open', 'card-flip', 'card-slide', 'rare-hit',
        'sr-hit', 'ur-hit', 'egg-sparkle', 'achieve', 'error'
    ].map(function (name) { return [name, 'assets/audio/' + name + '.mp3']; })));
    const POOL_SIZE = 3;

    function isMediaError(error) {
        return ['NotAllowedError', 'NotSupportedError', 'AbortError', 'SecurityError',
            'NetworkError', 'InvalidStateError', 'IndexSizeError'].includes(error.name);
    }

    function createPlayer(options = {}) {
        const storage = options.storage === undefined ? PixelPoke.Storage : options.storage;
        const pools = new Map();
        let muted = storage ? storage.isMuted() : true;

        function setMuted(value) {
            muted = Boolean(value);
            pools.forEach(function (pool) {
                pool.voices.forEach(function (voice) { voice.muted = muted; });
            });
            if (storage) storage.setMuted(muted);
            return muted;
        }

        function play(soundName, volume = 1) {
            const AudioConstructor = options.Audio === undefined ? root.Audio : options.Audio;
            if (muted || typeof AudioConstructor !== 'function' || !Object.hasOwn(SOUNDS, soundName)
                || !Number.isFinite(volume)) return false;
            try {
                if (!pools.has(soundName)) {
                    const voices = Array.from({ length: POOL_SIZE }, function () {
                        const voice = new AudioConstructor(SOUNDS[soundName]);
                        voice.preload = 'auto';
                        return voice;
                    });
                    pools.set(soundName, { voices: voices, cursor: 0 });
                }
                const pool = pools.get(soundName);
                const voice = pool.voices[pool.cursor];
                pool.cursor = (pool.cursor + 1) % POOL_SIZE;
                voice.muted = false;
                voice.volume = Math.max(0, Math.min(1, volume));
                voice.currentTime = 0;
                const playback = voice.play();
                // 媒体播放被浏览器拒绝时，交互仍继续。
                if (playback && typeof playback.catch === 'function') playback.catch(function () { return false; });
                return true;
            } catch (error) {
                if (!isMediaError(error)) throw error;
                return false;
            }
        }

        function playRevealForCard(card) {
            let sound = 'card-flip';
            if (card.rarity === 'UR') sound = 'ur-hit';
            else if (card.rarity === 'SR') sound = 'sr-hit';
            else if (card.rarity === 'R' || card.rarity === 'RR') sound = 'rare-hit';
            const played = play(sound);
            if (card.isAltColor || card.isShiny || card.isDualEasterEgg) play('egg-sparkle');
            return played;
        }

        return {
            play: play, playRevealForCard: playRevealForCard, setMuted: setMuted,
            toggleMuted: function () { return setMuted(!muted); },
            isMuted: function () { return muted; }
        };
    }

    const AudioPlayer = Object.assign({ SOUNDS: SOUNDS, createPlayer: createPlayer }, createPlayer());
    PixelPoke.Audio = AudioPlayer;
    if (typeof module !== 'undefined' && module.exports) module.exports = AudioPlayer;
})(globalThis);
