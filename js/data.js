(function (root) {
    'use strict';

    const namespace = root.PixelPoke = root.PixelPoke || {};
    const TYPES = [
        ['normal', '一般', '#5C5E54', '#FFFFFF'],
        ['fire', '火', '#C23B1A', '#FFFFFF'],
        ['water', '水', '#1D63B8', '#FFFFFF'],
        ['grass', '草', '#2D7A32', '#FFFFFF'],
        ['electric', '电', '#F2C94C', '#141B24'],
        ['ice', '冰', '#7DD3DB', '#141B24'],
        ['fighting', '格斗', '#9E2A2B', '#FFFFFF'],
        ['poison', '毒', '#7E349D', '#FFFFFF'],
        ['ground', '地面', '#C9A255', '#141B24'],
        ['flying', '飞行', '#5264B8', '#FFFFFF'],
        ['psychic', '超能力', '#C22762', '#FFFFFF'],
        ['bug', '虫', '#5B7316', '#FFFFFF'],
        ['rock', '岩石', '#7A6332', '#FFFFFF'],
        ['ghost', '幽灵', '#523B7A', '#FFFFFF'],
        ['dragon', '龙', '#4338CA', '#FFFFFF'],
        ['dark', '恶', '#3B312B', '#FFFFFF'],
        ['steel', '钢', '#4D5E6B', '#FFFFFF'],
        ['fairy', '妖精', '#E892B3', '#141B24']
    ].map(function (row) {
        return { id: row[0], name: row[1], color: row[2], textColor: row[3] };
    });
    const TYPE_MAP = Object.fromEntries(TYPES.map(function (type) { return [type.id, type]; }));
    const POKEDEX_COLORS = {
        red: '红', blue: '蓝', yellow: '黄', green: '绿', black: '黑',
        brown: '棕', purple: '紫', gray: '灰', white: '白', pink: '粉'
    };

    // 攻击方为行、防御方为列；未列出的配对均为一倍。
    // 一手规则数据：smogon/pokemon-showdown/data/typechart.ts。
    const TYPE_MATCHUPS = {
        normal: { half: ['rock', 'steel'], zero: ['ghost'] },
        fire: { double: ['grass', 'ice', 'bug', 'steel'], half: ['fire', 'water', 'rock', 'dragon'] },
        water: { double: ['fire', 'ground', 'rock'], half: ['water', 'grass', 'dragon'] },
        grass: { double: ['water', 'ground', 'rock'], half: ['fire', 'grass', 'poison', 'flying', 'bug', 'dragon', 'steel'] },
        electric: { double: ['water', 'flying'], half: ['grass', 'electric', 'dragon'], zero: ['ground'] },
        ice: { double: ['grass', 'ground', 'flying', 'dragon'], half: ['fire', 'water', 'ice', 'steel'] },
        fighting: { double: ['normal', 'ice', 'rock', 'dark', 'steel'], half: ['poison', 'flying', 'psychic', 'bug', 'fairy'], zero: ['ghost'] },
        poison: { double: ['grass', 'fairy'], half: ['poison', 'ground', 'rock', 'ghost'], zero: ['steel'] },
        ground: { double: ['fire', 'electric', 'poison', 'rock', 'steel'], half: ['grass', 'bug'], zero: ['flying'] },
        flying: { double: ['grass', 'fighting', 'bug'], half: ['electric', 'rock', 'steel'] },
        psychic: { double: ['fighting', 'poison'], half: ['psychic', 'steel'], zero: ['dark'] },
        bug: { double: ['grass', 'psychic', 'dark'], half: ['fire', 'fighting', 'poison', 'flying', 'ghost', 'steel', 'fairy'] },
        rock: { double: ['fire', 'ice', 'flying', 'bug'], half: ['fighting', 'ground', 'steel'] },
        ghost: { double: ['psychic', 'ghost'], half: ['dark'], zero: ['normal'] },
        dragon: { double: ['dragon'], half: ['steel'], zero: ['fairy'] },
        dark: { double: ['psychic', 'ghost'], half: ['fighting', 'dark', 'fairy'] },
        steel: { double: ['ice', 'rock', 'fairy'], half: ['fire', 'water', 'electric', 'steel'] },
        fairy: { double: ['fighting', 'dragon', 'dark'], half: ['fire', 'poison', 'steel'] }
    };
    const TYPE_CHART = Object.fromEntries(TYPES.map(function (attack) {
        const row = Object.fromEntries(TYPES.map(function (defense) { return [defense.id, 1]; }));
        const matchups = TYPE_MATCHUPS[attack.id];
        for (const [key, multiplier] of [['double', 2], ['half', 0.5], ['zero', 0]]) {
            for (const defense of matchups[key] || []) row[defense] = multiplier;
        }
        return [attack.id, row];
    }));

    function requireType(typeId) {
        if (!Object.hasOwn(TYPE_MAP, typeId)) throw new RangeError('未知精灵属性：' + typeId);
    }

    function getEffectiveness(attack, defense1, defense2) {
        requireType(attack);
        requireType(defense1);
        if (defense2 === undefined || defense2 === null) return TYPE_CHART[attack][defense1];
        requireType(defense2);
        return TYPE_CHART[attack][defense1] * TYPE_CHART[attack][defense2];
    }

    function computeDefenseSummary(defense1, defense2) {
        requireType(defense1);
        if (defense2 !== undefined && defense2 !== null) requireType(defense2);
        const summary = { quadWeak: [], weak: [], resist: [], quadResist: [], immune: [] };
        const groups = { 4: 'quadWeak', 2: 'weak', 0.5: 'resist', 0.25: 'quadResist', 0: 'immune' };
        for (const type of TYPES) {
            const group = groups[getEffectiveness(type.id, defense1, defense2)];
            if (group) summary[group].push(type.id);
        }
        return summary;
    }

    const SWATCHES = {
        red: ['#FFC2AA', '#D95145', '#983345', '#452535'],
        blue: ['#B7E7FA', '#438BC8', '#2C538E', '#202C50'],
        yellow: ['#FFF1AA', '#E5BF48', '#AA7D34', '#4A3527'],
        green: ['#D4F1B4', '#69AE62', '#3D7250', '#233D35'],
        black: ['#7F8B9D', '#354354', '#263142', '#18212D'],
        brown: ['#E8C49F', '#A97953', '#71503E', '#382C2C'],
        purple: ['#DEC5F5', '#9B6FC3', '#644888', '#342747'],
        gray: ['#DFE7EB', '#98A5AF', '#637482', '#303D4A'],
        white: ['#FFFDF3', '#E8E5D9', '#B6C1C5', '#465363'],
        pink: ['#FFE0EA', '#E993B2', '#B75D8C', '#552E4D']
    };
    const PALETTE_COLOR_KEYS = {
        normal: [['brown', 'gray'], ['pink', 'blue']],
        fire: [['red', 'yellow'], ['blue', 'purple']],
        water: [['blue', 'gray'], ['red', 'pink']],
        grass: [['green', 'brown'], ['purple', 'pink']],
        electric: [['yellow', 'gray'], ['blue', 'pink']],
        ice: [['blue', 'white'], ['red', 'purple']],
        fighting: [['red', 'brown'], ['blue', 'green']],
        poison: [['purple', 'green'], ['yellow', 'pink']],
        ground: [['brown', 'gray'], ['blue', 'purple']],
        flying: [['blue', 'white'], ['red', 'yellow']],
        psychic: [['pink', 'purple'], ['blue', 'green']],
        bug: [['green', 'yellow'], ['purple', 'red']],
        rock: [['brown', 'gray'], ['blue', 'pink']],
        ghost: [['purple', 'black'], ['white', 'yellow']],
        dragon: [['blue', 'purple'], ['red', 'green']],
        dark: [['black', 'brown'], ['pink', 'white']],
        steel: [['gray', 'blue'], ['red', 'yellow']],
        fairy: [['pink', 'white'], ['purple', 'green']]
    };

    function makePalette(typeId, variant, colorKey, index) {
        const main = SWATCHES[colorKey];
        const colorKeys = Object.keys(SWATCHES);
        const secondary = SWATCHES[colorKeys[(colorKeys.indexOf(colorKey) + 3 + index) % colorKeys.length]];
        const accent = SWATCHES[colorKeys[(colorKeys.indexOf(colorKey) + 6 + index) % colorKeys.length]];
        return {
            id: typeId + '-' + variant + '-' + colorKey,
            pokedexColorKey: colorKey, pokedexColor: POKEDEX_COLORS[colorKey],
            highlight: main[0], base: main[1], shadow: main[2], outline: main[3],
            secondaryHighlight: secondary[0], secondaryBase: secondary[1], secondaryShadow: secondary[2],
            accentHighlight: accent[0], accentBase: accent[1], eyeColor: '#242B40'
        };
    }
    const PALETTES = Object.fromEntries(TYPES.map(function (type) {
        const colors = PALETTE_COLOR_KEYS[type.id];
        return [type.id, {
            normal: colors[0].map(function (key, index) { return makePalette(type.id, 'normal', key, index); }),
            alt: colors[1].map(function (key, index) { return makePalette(type.id, 'alt', key, index); })
        }];
    }));

    const ARCHETYPES = [
        { id: 'orb', name: '圆团', heightRange: [0.2, 1.2], weightRange: [0.8, 38],
            nouns: ['团狸', '绒球', '泡团', '珠兽', '团雀', '球螺', '铃兽', '团貂', '云团', '球獭', '珠螈', '团鼠'] },
        { id: 'biped', name: '双足', heightRange: [0.4, 2.3], weightRange: [4, 155],
            nouns: ['岩猿', '耳兔', '爪猕', '冠蜥', '尾猴', '角猿', '绒猿', '颈鹭', '拳獾', '掌貂', '趾兽', '须狸'] },
        { id: 'quadruped', name: '四足', heightRange: [0.3, 2.1], weightRange: [2, 280],
            nouns: ['尾狐', '角鹿', '蹄獾', '绒狼', '须獭', '鬃驹', '耳貂', '背狸', '角犀', '鬃豹', '纹麂', '掌猫'] },
        { id: 'winged', name: '羽翼', heightRange: [0.2, 2.4], weightRange: [0.5, 85],
            nouns: ['翎雀', '翼蛾', '冠鸮', '羽隼', '尾鸢', '翼蝠', '长鹭', '翅蝉', '羽鸽', '绒鹊', '翼蜓', '翎雉'] },
        { id: 'armored', name: '甲壳', heightRange: [0.3, 2.5], weightRange: [6, 420],
            nouns: ['盾龟', '甲獾', '壳蟹', '铠犀', '环蜥', '棘猬', '壳螺', '甲虾', '盾牛', '盔螈', '甲鼬', '棱鳄'] },
        { id: 'serpent', name: '游蛇', heightRange: [0.5, 4.8], weightRange: [1.5, 210],
            nouns: ['环蛇', '鳞鳗', '须蟒', '尾蚺', '游螈', '角虺', '带鳅', '绸蛇', '鬃蛟', '冠鳗', '环蠕', '绒蚓'] }
    ];
    const RARITY_ORDER = ['C', 'U', 'R', 'RR', 'SR', 'UR'];
    const RARITIES = {
        C: { id: 'C', name: '普通', weight: 0.44, bstRange: [280, 520] },
        U: { id: 'U', name: '非凡', weight: 0.28, bstRange: [330, 545] },
        R: { id: 'R', name: '稀有', weight: 0.16, bstRange: [390, 580] },
        RR: { id: 'RR', name: '双重稀有', weight: 0.07, bstRange: [440, 610] },
        SR: { id: 'SR', name: '全图稀有', weight: 0.035, bstRange: [450, 640] },
        UR: { id: 'UR', name: '极致稀有', weight: 0.015, bstRange: [470, 680] }
    };

    // 中文名称取 PokeAPI nature_names.csv 的 zh-hans 词条。
    const NATURES = [
        ['hardy', '勤奋', null, null], ['bold', '大胆', 'def', 'atk'],
        ['modest', '内敛', 'spa', 'atk'], ['calm', '温和', 'spd', 'atk'],
        ['timid', '胆小', 'spe', 'atk'], ['lonely', '怕寂寞', 'atk', 'def'],
        ['docile', '坦率', null, null], ['mild', '慢吞吞', 'spa', 'def'],
        ['gentle', '温顺', 'spd', 'def'], ['hasty', '急躁', 'spe', 'def'],
        ['adamant', '固执', 'atk', 'spa'], ['impish', '淘气', 'def', 'spa'],
        ['bashful', '害羞', null, null], ['careful', '慎重', 'spd', 'spa'],
        ['rash', '马虎', 'spa', 'spd'], ['jolly', '爽朗', 'spe', 'spa'],
        ['naughty', '顽皮', 'atk', 'spd'], ['lax', '乐天', 'def', 'spd'],
        ['quirky', '浮躁', null, null], ['naive', '天真', 'spe', 'spd'],
        ['brave', '勇敢', 'atk', 'spe'], ['relaxed', '悠闲', 'def', 'spe'],
        ['quiet', '冷静', 'spa', 'spe'], ['sassy', '自大', 'spd', 'spe'],
        ['serious', '认真', null, null]
    ].map(function (row) { return { id: row[0], name: row[1], up: row[2], down: row[3] }; });

    const NAME_MORPHEMES = {
        types: {
            normal: ['绒', '团', '棉', '茸', '暖', '眠', '蓬', '悠', '斑', '柔', '圆', '晨'],
            fire: ['烬', '炽', '焰', '熔', '灼', '燎', '烁', '焙', '炭', '赤', '燧', '炬'],
            water: ['汐', '沧', '澜', '涟', '沫', '泠', '淙', '湛', '潺', '漪', '泉', '湾'],
            grass: ['苔', '蕨', '葵', '蓁', '荫', '藤', '芽', '茵', '蓬叶', '苒', '簇', '芒'],
            electric: ['霆', '闪', '弧', '赫', '耀', '熠', '烨', '霓', '烁电', '骤', '鸣电', '铄'],
            ice: ['霜', '凛', '雹', '澈', '凝', '皑', '朔', '淞', '冽', '霭', '雪绒', '寒晶'],
            fighting: ['劲', '搏', '擂', '锻', '勇', '骁', '跃', '坚', '烈掌', '竞', '踏', '健'],
            poison: ['瘴', '蚀', '靛', '荼', '晦', '沁', '鸩', '渗', '斑雾', '沤', '黛', '蛰'],
            ground: ['砾', '垠', '坤', '壤', '垚', '埴', '砂', '丘', '垒', '埂', '尘', '坎'],
            flying: ['翎', '飒', '岚', '翔', '翩', '翮', '穹', '飘', '扶风', '霁', '绮羽', '凌'],
            psychic: ['念', '幻', '曜', '瞳', '谧', '弦', '寰', '冥思', '凝眸', '晷', '遥', '星识'],
            bug: ['蛰', '蜕', '茧', '簧', '织', '翡', '绢', '绒节', '穗', '萤', '螯', '纹翅'],
            rock: ['峦', '砺', '岫', '硅', '嵘', '磐', '嶙', '碣', '晶砾', '硌', '嵯', '岩玑'],
            ghost: ['幽', '魇', '寂', '暝', '影', '幔', '朦', '缈', '烛影', '宵', '怅', '雾魄'],
            dragon: ['苍', '虬', '鳞', '璇', '遒', '昂', '霄', '沧角', '曜脊', '琅', '珑', '岚鳞'],
            dark: ['黯', '暮', '玄', '隐', '诡', '夜', '墨', '晦月', '暗绒', '匿', '蔽', '乌'],
            steel: ['铬', '钴', '锆', '铆', '镔', '铎', '锃', '锷', '银榫', '钒', '钨', '镕'],
            fairy: ['绮', '糖', '绯', '锦', '璎', '缎', '葩', '蕾', '蜜绒', '彩铃', '甜', '绫']
        },
        archetypes: Object.fromEntries(ARCHETYPES.map(function (archetype) { return [archetype.id, archetype.nouns]; }))
    };

    // 仅用于阻止原创精灵名与现有角色名碰撞，不参与展示。
    const OFFICIAL_NAME_BLOCKLIST = new Set((
        'eo2gaj,igzh7s,1x9p030,pf2ag4,beybf6,1f08zrz,184mobd,eebyfh,1fa56,137l2a7,1rgnh12,heegzu,11266qt,100s3yf,o0dpbe,8mdz5b,1m1bxpo,zr93nj,h4rs4u,171obxe,bsxyiu,sifmov,1cn0bdr,ypyoxa,zm3rth,s3okoy,1vx2z7t,b674lx,rgmjgz,1w02toe,r80y6l,mtas8q,1faa5a1,1n6ujhf,1kg4cfs,nc149o,1yco7t4,121unm,w9wj00,1cfoieq,9xxgmm,11tlldm,ir68dr,87ut9,1lfzt38,1v37k53,10ooeoq,1a4l92h,gz58jf,cj7jna,1i26q9h,anceu9,9kleu7,nzzd98,cjrjc2,pyyrbf,pzopu,106h66f,48u5w8,lrdny5,' +
        '18upi1q,15hctql,1yoo8ut,1mfbpca,1enfrgt,aimw3l,1v3zd8i,nslhgi,104hk79,1y11xby,120tpho,5bbm3z,titjnv,1wsoee6,14368ji,8k7uvi,rfotkn,1epym0u,mj4coo,4fwoo7,48jy4i,fij1lu,6vpdog,19yh3wy,1yeflbm,1pdxhy3,1ejghem,ehq4zw,1ab1zxg,yb8abd,1262l2j,jv2cz8,3utin2,1rw3vzr,1lg50zx,5m8ir7,hrz0zc,2b4ms,1fr0lf2,aeb0ok,jdizaz,17wgaoy,v6l7zk,r9qnv7,1y1us57,1dp1jkv,1v43bn1,5vw2ms,1cv945m,13c47qs,1tkcxpe,7xkraa,1k7edov,fv1kdx,1tcjwhd,czks7s,9oyw9g,7lh9fe,frs7pr,nlbumb,' +
        '643pxn,xec5i6,95fgga,1pj5u1d,njhtoc,1nlaka5,npd81v,6mcvt5,1jpm79h,2oendk,bjczec,lldes6,8sxwpw,390pbx,1a9f0hd,1frmgn3,1xjs8bi,1b2eg2i,acfchc,lndhqt,7h9940,1ad0f1e,1cfvvqr,uh24jy,7b4t1z,131u060,5n00gj,jvttc7,1rrcebf,wik0m3,31rt2y,1w378tu,bjakyq,1dyvptw,16vhufw,14htu6x,ngjl84,12v0dx3,1v1ega2,lhyt70,1q4rug1,1mofgmd,h7g6hs,1ksxtwn,1nerrht,1rputuq,1p73kz5,fva3w4,na01s6,b9tjd9,auqkzq,p9jkes,173k4j2,2qe0dx,1dpi8bh,ruxzf3,19dw8jg,1oo21va,1sxux68,1jnkxjl,' +
        '16ik6pv,55zpz1,sdhy43,1axf3uj,gb955e,5rw3re,ncu3ys,1at2vv8,44mx65,1qfomb6,iewdg7,1rt0xhm,1ccfk2c,w9yt8j,1tfsqeu,c5ghy3,t1e93c,1p0m00z,ky14v4,q02726,fgdx17,bs1v7b,g5m4zv,bzqbzr,wn5hk9,ybme87,uguzgy,14o4ua7,1smzs0b,5j967g,1i0a1y0,1voa7q8,23c48k,1mneg23,rij84p'
    ).split(',').map(function (value) { return parseInt(value, 36); }));

    const ABILITIES = {
        byType: {
            normal: ['逃跑', '免疫', '厚脂肪', '迷人之躯'],
            fire: ['猛火', '引火', '火焰之躯', '白色烟雾'],
            water: ['激流', '储水', '湿气', '水幕'],
            grass: ['茂盛', '叶绿素', '叶子防守', '孢子'],
            electric: ['静电', '避雷针', '电气引擎', '蓄电'],
            ice: ['雪隐', '冰冻之躯', '拨雪', '毛皮大衣'],
            fighting: ['毅力', '不屈之心', '正义之心', '轻装'],
            poison: ['毒刺', '毒手', '腐蚀', '毒疗'],
            ground: ['沙隐', '遁地', '挖沙', '砂之力'],
            flying: ['锐利目光', '健壮胸肌', '飘浮', '无关天气'],
            psychic: ['同步', '预知梦', '精神力', '心灵感应'],
            bug: ['复眼', '虫之预感', '有色眼镜', '蜕皮'],
            rock: ['碎裂铠甲', '坚硬脑袋', '硬爪', '破格'],
            ghost: ['诅咒之躯', '穿透', '木乃伊', '游魂'],
            dragon: ['斗争心', '粗糙皮肤', '神奇鳞片', '压迫感'],
            dark: ['恶臭', '紧张感', '软弱', '不眠'],
            steel: ['轻金属', '重金属', '磁力', '防尘'],
            fairy: ['妖精皮肤', '甜幕', '芳香幕', '粉彩护幕']
        },
        hidden: ['威吓', '适应力', '技术高手', '魔法镜', '唱反调', '多鳞', '画皮', '恶作剧之心',
            '变幻自如', '加速', '再生力', '结实', '魔法防守', '大力士', '降雨', '日照', '扬沙', '降雪',
            '无防守', '强行', '顺手牵羊', '精神制造者', '电气制造者', '青草制造者', '薄雾制造者']
    };
    const ABILITY_DESCRIPTIONS = Object.freeze({
        '逃跑': '面对野生对手时总能顺利逃走',
        '免疫': '不会陷入中毒状态，也不受毒属性招式影响',
        '厚脂肪': '火属性和冰属性招式造成的伤害减半',
        '迷人之躯': '接触攻击者有概率陷入着迷状态',
        '猛火': '体力较低时，火属性招式威力提升五成',
        '引火': '受到火属性招式后，自己的火招威力提升',
        '火焰之躯': '接触攻击者有概率陷入灼伤状态',
        '白色烟雾': '能力不会被对手的招式或特性降低',
        '激流': '体力较低时，水属性招式威力提升五成',
        '储水': '受到水属性招式时不受伤害并恢复体力',
        '湿气': '场上所有精灵都无法使用自爆类招式',
        '水幕': '不会陷入灼伤状态',
        '茂盛': '体力较低时，草属性招式威力提升五成',
        '叶绿素': '晴天时自己的速度提升一倍',
        '叶子防守': '晴天时不会陷入异常状态',
        '孢子': '接触攻击者有概率陷入睡眠、麻痹或中毒',
        '静电': '接触攻击者有概率陷入麻痹状态',
        '避雷针': '吸引电属性招式并提升自己的特殊攻击',
        '电气引擎': '受到电属性招式时免疫伤害并提升速度',
        '蓄电': '受到电属性招式时免疫伤害并恢复体力',
        '雪隐': '冰雹或雪天中提升闪避率',
        '冰冻之躯': '雪天中每回合恢复少量体力',
        '拨雪': '雪天时自己的速度提升一倍',
        '毛皮大衣': '受到的物理招式伤害减半',
        '毅力': '陷入异常状态时，攻击能力提升五成',
        '不屈之心': '每次畏缩后，自己的速度提升一级',
        '正义之心': '受到恶属性招式后，攻击能力提升一级',
        '轻装': '失去携带道具后，自己的速度提升一倍',
        '毒刺': '接触攻击者有概率陷入中毒状态',
        '毒手': '使用接触招式时有概率使目标中毒',
        '腐蚀': '毒属性招式也能使钢属性目标陷入中毒',
        '毒疗': '中毒时不受伤害，反而逐回合恢复体力',
        '沙隐': '沙暴中提升闪避率',
        '遁地': '沙暴中受到的伤害降低五成',
        '挖沙': '沙暴中自己的速度提升一倍',
        '砂之力': '沙暴中岩石、地面、钢属性招式威力提升',
        '锐利目光': '命中率不会被对手降低',
        '健壮胸肌': '防御能力不会被对手的招式降低',
        '飘浮': '不会受到地面属性招式的攻击',
        '无关天气': '场上不会受到天气效果影响',
        '同步': '陷入中毒、麻痹或灼伤时，将状态传给施加者',
        '预知梦': '出场时察觉对手威力最高的招式',
        '精神力': '不会畏缩，也不会被对手威吓降低攻击',
        '心灵感应': '不会受到同伴招式造成的伤害',
        '复眼': '招式命中率提升三成',
        '虫之预感': '体力较低时，虫属性招式威力提升五成',
        '有色眼镜': '效果不佳的招式威力提升一倍',
        '蜕皮': '每回合有三成概率治愈自己的异常状态',
        '碎裂铠甲': '受到物理招式后防御降低一级，速度提升一级',
        '坚硬脑袋': '使用反作用力招式时不会受到反伤',
        '硬爪': '接触类招式威力提升三成',
        '破格': '使用招式时可以无视对手特性的效果',
        '诅咒之躯': '受到攻击时有三成概率让对手招式失效',
        '穿透': '招式可以穿过替身、防护墙和光墙',
        '木乃伊': '接触攻击者的特性会变成木乃伊',
        '游魂': '受到接触招式时与攻击者交换特性',
        '斗争心': '同性别对手前威力提升，异性别时降低',
        '粗糙皮肤': '接触攻击者会损失最大体力的八分之一',
        '神奇鳞片': '陷入异常状态时防御能力提升五成',
        '压迫感': '对手使用招式时额外消耗一点招式点数',
        '恶臭': '攻击时有概率使目标畏缩',
        '紧张感': '对手无法使用树果',
        '软弱': '体力降至一半以下时攻击和特攻减半',
        '不眠': '不会陷入睡眠状态',
        '顺手牵羊': '接触攻击者时夺走对方携带的道具',
        '轻金属': '自己的体重减半',
        '重金属': '自己的体重变为原来的两倍',
        '磁力': '钢属性对手无法逃离或替换',
        '防尘': '不会受到天气和粉尘招式造成的伤害',
        '妖精皮肤': '一般属性招式变为妖精属性且威力提升两成',
        '甜幕': '自己和同伴不会陷入睡眠状态',
        '芳香幕': '自己和同伴不会陷入着迷或挑衅状态',
        '粉彩护幕': '出场时治愈同伴中毒，且不会再陷入中毒',
        '威吓': '出场时降低对手的攻击能力一级',
        '适应力': '本属性招式的属性一致加成由五成提升至一倍',
        '技术高手': '威力不超过六十的招式威力提升五成',
        '魔法镜': '将对手使自己陷入异常的变化招式反弹',
        '唱反调': '能力升降效果会反转',
        '多鳞': '体力全满时，受到的招式伤害减半',
        '画皮': '首次受到攻击时只破坏替身外壳',
        '恶作剧之心': '变化招式获得更高的行动优先度',
        '变幻自如': '每次出场后首次使用招式前变成对应属性',
        '加速': '每回合结束时自己的速度提升一级',
        '再生力': '替换下场时恢复最大体力的三分之一',
        '结实': '满体力时受到致命攻击也会保留一点体力',
        '魔法防守': '不会受到招式以外的间接伤害',
        '大力士': '自己的攻击能力提升一倍',
        '降雨': '出场时天气变为下雨',
        '日照': '出场时天气变为晴天',
        '扬沙': '出场时天气变为沙暴',
        '降雪': '出场时天气变为下雪',
        '无防守': '自己和对手使用的招式都不会落空',
        '强行': '招式的追加效果消失，但威力提升三成',
        '精神制造者': '出场时展开精神场地',
        '电气制造者': '出场时展开电气场地',
        '青草制造者': '出场时展开青草场地',
        '薄雾制造者': '出场时展开薄雾场地'
    });

    function getAbilityDescription(abilityName) {
        if (typeof abilityName !== 'string') throw new TypeError('特性名称必须是文字');
        if (!Object.hasOwn(ABILITY_DESCRIPTIONS, abilityName)) throw new RangeError('未知特性：' + abilityName);
        return ABILITY_DESCRIPTIONS[abilityName];
    }

    function makeMove(typeId, typeName, row) {
        return { name: row[0], type: typeId, typeName, category: row[1], power: row[2], accuracy: row[3], effect: row[4] };
    }

    const MOVE_DEFINITIONS = {
        normal: [
            ['撞击', '物理', 40, 100, '用身体撞击目标，造成一般属性伤害'],
            ['电光一闪', '物理', 40, 100, '以极快速度先制攻击目标，抢得先机'],
            ['泰山压顶', '物理', 85, 100, '用身体压住目标，可能使其麻痹'],
            ['舍身冲撞', '物理', 120, 100, '舍身撞击目标，自己也会受到反作用力'],
            ['破坏光线', '特殊', 150, 90, '发射强力光线，下一回合无法行动'],
            ['巨声', '特殊', 90, 100, '用震耳欲聋的声音攻击目标'],
            ['剑舞', '变化', null, null, '激烈跳舞提高气势，大幅提升自己的攻击'],
            ['自我再生', '变化', null, null, '细胞再生，恢复自己一半的最大体力'],
            ['替身', '变化', null, null, '消耗最大体力四分之一制造替身'],
            ['守住', '变化', null, null, '本回合几乎不会受到攻击，连续使用容易失败']
        ],
        fire: [
            ['火花', '特殊', 40, 100, '向目标发射小火花，可能使其灼伤'],
            ['火焰牙', '物理', 65, 95, '用火焰牙齿攻击，可能灼伤或使目标畏缩'],
            ['闪焰冲锋', '物理', 120, 100, '用火焰包裹身体冲撞，自己受到反作用力'],
            ['喷射火焰', '特殊', 90, 100, '向目标喷出灼热火焰，可能使其灼伤'],
            ['大字爆炎', '特殊', 110, 85, '用大字形火焰烧尽目标，可能使其灼伤'],
            ['过热', '特殊', 130, 90, '全力攻击后，自己的特殊攻击大幅降低'],
            ['鬼火', '变化', null, 85, '放出鬼火，使目标陷入灼伤状态'],
            ['大晴天', '变化', null, null, '让天气转为晴天，火招增强而水招减弱'],
            ['蓄能焰袭', '物理', 50, 100, '用火焰攻击目标，同时提升自己的速度'],
            ['热风', '特殊', 95, 90, '将灼热气息吹向全场，可能使目标灼伤']
        ],
        water: [
            ['水枪', '特殊', 40, 100, '向目标猛烈喷水，造成水属性伤害'],
            ['水流喷射', '物理', 40, 100, '以水流包裹身体先制攻击目标'],
            ['攀瀑', '物理', 80, 100, '以瀑布般的气势冲撞，可能使目标畏缩'],
            ['冲浪', '特殊', 90, 100, '用巨浪攻击附近目标，波涛席卷战场'],
            ['水炮', '特殊', 110, 80, '向目标发射高压水柱，造成强力伤害'],
            ['热水', '特殊', 80, 100, '向目标泼出滚烫热水，可能使其灼伤'],
            ['求雨', '变化', null, null, '召来下雨天气，强化水招并削弱火招'],
            ['水流环', '变化', null, null, '用水流环绕身体，每回合恢复少量体力'],
            ['溶化', '变化', null, null, '让身体变得柔软，大幅提升自己的防御'],
            ['波动冲', '物理', 120, 100, '让水流覆盖全身后冲撞目标，自己受到反作用力']
        ],
        grass: [
            ['藤鞭', '物理', 45, 100, '用细长藤蔓抽打目标，造成草属性伤害'],
            ['飞叶快刀', '物理', 55, 95, '发射锋利叶片，容易击中要害'],
            ['终极吸取', '特殊', 75, 100, '吸取目标体力，恢复造成伤害的一半'],
            ['能量球', '特殊', 90, 100, '发射凝聚自然能量的球体，可能降低特防'],
            ['日光束', '特殊', 120, 100, '吸收光能后发射强光，晴天可立即发动'],
            ['飞叶风暴', '特殊', 130, 90, '用锋利叶片席卷目标，自己的特攻大幅降低'],
            ['寄生种子', '变化', null, 90, '在目标身上种下种子，逐回合吸取体力'],
            ['催眠粉', '变化', null, 75, '撒出催眠粉，使目标陷入睡眠状态'],
            ['光合作用', '变化', null, null, '借助阳光恢复自己的体力，天气会影响恢复量'],
            ['魔法叶', '特殊', 60, null, '发射不会落空的神奇叶片攻击目标']
        ],
        electric: [
            ['电击', '特殊', 40, 100, '用电流攻击目标，可能使其麻痹'],
            ['雷电拳', '物理', 75, 100, '用充满电力的拳头攻击，可能使目标麻痹'],
            ['疯狂伏特', '物理', 90, 100, '用电流撞击目标，自己受到反作用力'],
            ['十万伏特', '特殊', 90, 100, '向目标放出强大电流，可能使其麻痹'],
            ['打雷', '特殊', 110, 70, '从天空降下猛烈雷击，可能使目标麻痹'],
            ['伏特替换', '特殊', 70, 100, '攻击后立刻替换下场，保持战术节奏'],
            ['电磁波', '变化', null, 90, '向目标放出电磁波，使其陷入麻痹'],
            ['充电', '变化', null, null, '强化特防，并使下一次电招威力翻倍'],
            ['电气场地', '变化', null, null, '展开电气场地，强化地面目标的电属性招式'],
            ['放电', '特殊', 80, 100, '释放电流攻击附近目标，可能使其麻痹']
        ],
        ice: [
            ['冰砾', '物理', 40, 100, '用冰块先制攻击目标，造成冰属性伤害'],
            ['冰冻拳', '物理', 75, 100, '用冰覆盖拳头攻击，可能使目标冰冻'],
            ['冰柱坠击', '物理', 85, 90, '让巨大冰柱坠落攻击，可能使目标畏缩'],
            ['冰冻光束', '特殊', 90, 100, '发射冰冻光线，可能使目标冰冻'],
            ['暴风雪', '特殊', 110, 70, '用猛烈暴风雪攻击附近目标，可能使其冰冻'],
            ['冷冻干燥', '特殊', 70, 100, '用极寒光线攻击，水属性目标也会弱点受击'],
            ['冰雹', '变化', null, null, '让天气转为下雪，提升冰属性精灵的防御'],
            ['极光幕', '变化', null, null, '制造光幕，降低受到的物理和特殊招式伤害'],
            ['绝对零度', '特殊', null, 30, '命中后令目标立刻失去战斗能力'],
            ['冰冻之风', '特殊', 55, 95, '吹出寒冷气流，降低目标的速度']
        ],
        fighting: [
            ['音速拳', '物理', 40, 100, '用快到看不见的拳头先制攻击目标'],
            ['吸收拳', '物理', 75, 100, '用拳头吸取目标体力，恢复造成伤害的一半'],
            ['近身战', '物理', 120, 100, '贴近目标猛攻，自己的防御和特防降低'],
            ['波导弹', '特殊', 80, null, '发射必定命中的波导弹攻击目标'],
            ['真气弹', '特殊', 120, 70, '释放凝聚气力的弹丸，可能降低目标特防'],
            ['真空波', '特殊', 40, 100, '释放真空波先制攻击，迅速抢攻'],
            ['健美', '变化', null, null, '锻炼身体，提高自己的攻击和防御'],
            ['见切', '变化', null, null, '完全看穿攻击，本回合几乎不会受伤'],
            ['飞膝踢', '物理', 130, 90, '跳起用膝盖攻击，落空时自己受到伤害'],
            ['圣剑', '物理', 90, 100, '用长剑斩击目标，攻击时无视其能力变化']
        ],
        poison: [
            ['毒击', '物理', 80, 100, '用带毒的触手或身体攻击，可能使目标中毒'],
            ['十字毒刃', '物理', 70, 100, '用毒刃交叉斩击，容易击中要害并使目标中毒'],
            ['垃圾射击', '物理', 120, 80, '投掷污物攻击目标，可能使其陷入中毒'],
            ['污泥炸弹', '特殊', 90, 100, '投掷污泥攻击目标，可能使其陷入中毒'],
            ['污泥波', '特殊', 95, 100, '用污泥波攻击附近目标，可能使其中毒'],
            ['酸液炸弹', '特殊', 40, 100, '喷出酸液攻击，可能大幅降低目标特防'],
            ['剧毒', '变化', null, 90, '使目标陷入剧毒状态，伤害逐回合增加'],
            ['毒菱', '变化', null, null, '在对手场地撒下毒菱，替换上场时会中毒'],
            ['盘蜷', '变化', null, null, '盘起身体，提高攻击、防御和命中率'],
            ['清除之烟', '特殊', 50, null, '用烟雾攻击并清除目标的能力变化']
        ],
        ground: [
            ['地震', '物理', 100, 100, '震动地面攻击附近目标，挖洞中的目标伤害加倍'],
            ['十万马力', '物理', 95, 95, '凭借强大力量冲撞目标，造成地面属性伤害'],
            ['挖洞', '物理', 80, 100, '第一回合钻入地下，第二回合攻击目标'],
            ['大地之力', '特殊', 90, 100, '从大地释放力量攻击，可能降低目标特防'],
            ['泥巴射击', '特殊', 55, 95, '向目标发射泥块，降低目标的速度'],
            ['热沙大地', '特殊', 70, 100, '用灼热沙土攻击，可能使目标灼伤'],
            ['撒菱', '变化', null, null, '在对手场地撒下尖锐石子，替换上场时会受伤'],
            ['沙暴', '变化', null, null, '召来沙暴天气，逐回合伤害部分目标'],
            ['流沙深渊', '物理', 35, 85, '将目标困在流沙中，数回合持续造成伤害'],
            ['骨棒乱打', '物理', 25, 90, '用骨棒连续攻击目标二至五次']
        ],
        flying: [
            ['燕返', '物理', 60, null, '以敏捷身法攻击，招式不会落空'],
            ['勇鸟猛攻', '物理', 120, 100, '以猛烈俯冲攻击，自己受到反作用力'],
            ['杂技', '物理', 55, 100, '轻巧攻击目标，未携带道具时威力翻倍'],
            ['空气斩', '特殊', 75, 95, '用锐利气流切开目标，容易使其畏缩'],
            ['暴风', '特殊', 110, 70, '用猛烈风暴攻击，雨天命中率提升'],
            ['空气利刃', '特殊', 60, 95, '用锋利气流攻击附近目标，容易击中要害'],
            ['顺风', '变化', null, null, '刮起顺风，数回合内同伴速度提升一倍'],
            ['羽栖', '变化', null, null, '降落休息，恢复自己一半的最大体力'],
            ['羽毛舞', '变化', null, 100, '散落羽毛降低目标的攻击能力两级'],
            ['飞翔', '物理', 90, 95, '第一回合飞上天空，第二回合俯冲攻击']
        ],
        psychic: [
            ['意念头锤', '物理', 80, 90, '用念力强化头部攻击，可能使目标畏缩'],
            ['精神利刃', '物理', 70, 100, '用精神利刃斩击，容易击中要害'],
            ['精神强念', '特殊', 90, 100, '用强大念力攻击，可能降低目标特防'],
            ['精神冲击', '特殊', 80, 100, '用精神力量攻击，伤害按目标防御计算'],
            ['预知未来', '特殊', 120, 100, '预知未来，在数回合后降下精神攻击'],
            ['冥想', '变化', null, null, '静心凝神，提高自己的特攻和特防'],
            ['戏法空间', '变化', null, null, '制造异空间，数回合内速度较低者先行动'],
            ['瞬间移动', '变化', null, null, '迅速移动到安全位置，脱离当前战斗'],
            ['光墙', '变化', null, null, '制造光墙，降低受到的特殊招式伤害'],
            ['反射壁', '变化', null, null, '制造反射壁，降低受到的物理招式伤害']
        ],
        bug: [
            ['十字剪', '物理', 80, 100, '用镰刀或爪子交叉斩击目标'],
            ['急速折返', '物理', 70, 100, '攻击后立刻替换下场，保持战术节奏'],
            ['超级角击', '物理', 120, 85, '用坚硬巨角突刺目标，造成强力伤害'],
            ['虫鸣', '特殊', 90, 100, '用震动声波攻击，可能降低目标特防'],
            ['信号光束', '特殊', 75, 100, '发射神秘光线，可能使目标混乱'],
            ['银色旋风', '特殊', 60, 100, '卷起银色旋风攻击，可能提升全能力'],
            ['蝶舞', '变化', null, null, '轻盈起舞，提高自己的特攻、特防和速度'],
            ['黏黏网', '变化', null, null, '在对手场地布下黏网，替换上场时速度降低'],
            ['萤火', '变化', null, null, '点亮身体，大幅提升自己的特殊攻击'],
            ['吸血', '物理', 80, 100, '吸取目标体力，恢复造成伤害的一半']
        ],
        rock: [
            ['落石', '物理', 50, 90, '投掷岩石攻击目标，可能使其畏缩'],
            ['岩崩', '物理', 75, 90, '让岩石从上方落下，可能使目标畏缩'],
            ['尖石攻击', '物理', 100, 80, '发射尖锐岩石，容易击中要害'],
            ['力量宝石', '特殊', 80, 100, '发射闪耀宝石般的光芒攻击目标'],
            ['原始之力', '特殊', 60, 100, '用原始力量攻击，可能提升全能力'],
            ['流星光束', '特殊', 120, 90, '第一回合聚集光芒，第二回合发射流星'],
            ['隐形岩', '变化', null, null, '在对手场地布下岩石，替换上场时会受伤'],
            ['岩石打磨', '变化', null, null, '打磨身体提高自己的速度两级'],
            ['广域防守', '变化', null, null, '保护自己和同伴，抵挡范围招式'],
            ['岩石封锁', '物理', 60, 95, '用岩石封锁目标，降低目标的速度一级']
        ],
        ghost: [
            ['暗影偷袭', '物理', 40, 100, '藏入影子中先制攻击，出其不意'],
            ['暗影爪', '物理', 70, 100, '用影子般的利爪攻击，容易击中要害'],
            ['灵骚', '物理', 110, 90, '利用目标携带的道具发动灵体攻击'],
            ['暗影球', '特殊', 80, 100, '投掷黑色能量球，可能降低目标特防'],
            ['祸不单行', '特殊', 65, 100, '攻击异常状态目标时威力翻倍'],
            ['黑夜魔影', '特殊', null, 100, '造成固定伤害，不受攻击能力影响'],
            ['同命', '变化', null, null, '若自己被击倒，攻击者也会一同倒下'],
            ['奇异之光', '变化', null, 100, '将奇异光线射向目标，使其混乱'],
            ['怨恨', '变化', null, 100, '减少目标最后使用招式的招式点数'],
            ['暗影潜袭', '物理', 90, 100, '第一回合消失，第二回合从阴影中攻击']
        ],
        dragon: [
            ['龙爪', '物理', 80, 100, '用锐利爪子撕裂目标，造成龙属性伤害'],
            ['逆鳞', '物理', 120, 100, '连续狂乱攻击数回合，结束后自己陷入混乱'],
            ['龙尾', '物理', 60, 90, '用尾巴横扫目标并将其强制替换'],
            ['龙之波动', '特殊', 85, 100, '向目标发射强力冲击波，震撼对手'],
            ['流星群', '特殊', 130, 90, '召来流星猛烈攻击，自己的特攻大幅降低'],
            ['龙息', '特殊', 60, 100, '吐出强烈气息，可能使目标麻痹'],
            ['龙之舞', '变化', null, null, '跳起神秘舞蹈，提高自己的攻击和速度'],
            ['广域破坏', '物理', 60, 100, '用龙之气息攻击附近目标，降低其攻击'],
            ['鳞射', '物理', 25, 90, '发射鳞片连续攻击目标二至五次'],
            ['亚空裂斩', '特殊', 100, 95, '撕裂空间攻击目标，容易击中要害']
        ],
        dark: [
            ['咬碎', '物理', 80, 100, '用尖锐牙齿撕咬目标，可能降低防御'],
            ['拍落', '物理', 65, 100, '拍落目标携带的道具并提升招式威力'],
            ['突袭', '物理', 70, 100, '读取目标的攻击意图，成功时先制攻击'],
            ['恶之波动', '特殊', 80, 100, '释放邪恶波动，可能使目标畏缩'],
            ['大声咆哮', '特殊', 55, 95, '发出可怕咆哮，降低目标的特殊攻击'],
            ['暗黑爆破', '特殊', 85, 95, '制造黑暗爆炸攻击目标，可能降低其命中率'],
            ['诡计', '变化', null, null, '谋划诡计，大幅提升自己的特殊攻击'],
            ['挑衅', '变化', null, 100, '激怒目标，使其只能使用攻击招式'],
            ['临别礼物', '变化', null, 100, '牺牲自己大幅降低目标的攻击和特攻'],
            ['欺诈', '物理', 95, 100, '借用目标的攻击能力进行反击']
        ],
        steel: [
            ['子弹拳', '物理', 40, 100, '用钢铁般的拳头先制攻击目标'],
            ['铁头', '物理', 80, 100, '用坚硬头部攻击，可能使目标畏缩'],
            ['彗星拳', '物理', 90, 90, '用彗星般的拳头攻击，可能提升攻击'],
            ['加农光炮', '特殊', 80, 100, '发射钢铁光束，可能降低目标特防'],
            ['铁蹄光线', '特殊', 140, 95, '发射钢铁光线，自己损失一半最大体力'],
            ['镜光射击', '特殊', 65, 85, '发射锐利光束攻击，可能降低目标命中率'],
            ['铁壁', '变化', null, null, '将身体变得坚硬，大幅提升自己的防御'],
            ['金属音', '变化', null, 85, '发出刺耳金属声，大幅降低目标特防'],
            ['身体轻量化', '变化', null, null, '削减身体重量，大幅提升自己的速度'],
            ['陀螺球', '物理', null, 100, '自身速度越低，招式威力越高']
        ],
        fairy: [
            ['嬉闹', '物理', 90, 90, '与目标嬉闹攻击，可能降低目标的攻击'],
            ['灵魂冲击', '物理', 75, 100, '用精神力量攻击，可能降低目标的攻击'],
            ['月亮之力', '特殊', 95, 100, '借月光攻击，可能降低目标的特殊攻击'],
            ['魔法闪耀', '特殊', 80, 100, '用强烈闪光攻击附近的对手'],
            ['吸取之吻', '特殊', 50, 100, '用亲吻吸取目标体力，恢复伤害的四分之三'],
            ['薄雾炸裂', '特殊', 100, 100, '释放雾气爆炸攻击附近目标，自己也会倒下'],
            ['撒娇', '变化', null, 100, '用可爱动作撒娇，大幅降低目标的攻击'],
            ['月光', '变化', null, null, '借助月光恢复体力，天气会影响恢复量'],
            ['薄雾场地', '变化', null, null, '展开薄雾场地，保护地面目标免受异常状态'],
            ['魅惑之声', '特殊', 40, null, '发出魅惑叫声，招式不会落空']
        ]
    };
    const MOVES_BY_TYPE = Object.fromEntries(TYPES.map(function (type) {
        return [type.id, MOVE_DEFINITIONS[type.id].map(function (row) { return makeMove(type.id, type.name, row); })];
    }));

    const api = {
        TYPES, TYPE_MAP, POKEDEX_COLORS, ARCHETYPES, RARITIES, RARITY_ORDER, NATURES,
        TYPE_CHART, PALETTES, NAME_MORPHEMES, OFFICIAL_NAME_BLOCKLIST, ABILITIES,
        MOVES_BY_TYPE, ABILITY_DESCRIPTIONS, getAbilityDescription, getEffectiveness, computeDefenseSummary
    };
    namespace.Data = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);

