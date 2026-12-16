/**
 * 《致一夜后的你》（原题《书里的人》）沉浸感升级版核心数据模块
 * 口径：2026-12-15 最新脚本（他的一夜，她的六十年）
 * 覆盖：五年循环三幕结构、边角账、莉娜五档老化与声音演变、泰迪规则弧光、四态度与隐藏关系、
 * 7 条核心伏笔怀疑日志、5 件钥匙记忆物件（含最后一页莉娜短话）、3 选 1 工坊礼物、4 个关键抉择与 6 种结局变体。
 */

export const STORY_YEARS = {
  1: {
    year: 1,
    act: '第一幕 · 重逢',
    title: '第一年 · 重逢（林间初雪）',
    eliasGoal: '先把火生起来，她怕冷。去烤棉花糖、挂照片、放一盏河灯。',
    lenaVoice: '声音近，像就在隔壁房间：“你到了吗？慢些，桥上滑。”',
    marginLedger: '第一年边角账：火生起来了，第一枚蜡印落下。',
    handTier: 1,
    handCuffHex: 0x6f1f26, // 酒红毛衣袖口
    handSkinHex: 0xf0cdb2,
    handRough: 0.78,
    handMorphs: { finger_curl: 0.0, knuckle_age: 0.0, skin_slack: 0.0 },
    showGoldRing: false,
    showSilverRing: false,
    snowSpeedMul: 1.0,
    catScale: 0.85,
    catSpeedMul: 1.05,
    snowmanScarfHex: 0xb82824,
    photoCount: 3,
    stockingsVisible: 1,
    teddyOpening: '“你来了。屋里火刚点着，桥头空钩和绳子别乱动，先去见她吧。”',
    pageTurnNote: '第一枚蜡印落下，翻页一瞬，风里混进一声极轻的婴儿哭声。',
  },
  2: {
    year: 2,
    act: '第一幕 · 重逢',
    title: '第二年 · 家里人（盒式木屋）',
    eliasGoal: '收拾木屋等她吃姜饼：调火、擦霜、拉帘，看看变大的袜子和 23:47 的钟。',
    lenaVoice: '女儿声音初现，她笑着岔开；被问起小袜子时第一次露出一丝脾气。',
    marginLedger: '今年，女儿会走路了。',
    handTier: 2,
    handCuffHex: 0x1d4d32, // 婚后深绿袖口
    handSkinHex: 0xebc5aa,
    handRough: 0.82,
    handMorphs: { finger_curl: 0.14, knuckle_age: 0.15, skin_slack: 0.10 },
    showGoldRing: true,
    showSilverRing: false,
    snowSpeedMul: 0.86,
    catScale: 1.0,
    catSpeedMul: 0.92,
    snowmanScarfHex: 0xa63430,
    photoCount: 5,
    stockingsVisible: 2,
    teddyOpening: '“又下雪了。你一点也没变，屋里倒多了一双巴掌大的小袜子。”',
    pageTurnNote: '第二枚蜡印落下。边角账写着一行：“今年，女儿会走路了。”',
  },
  3: {
    year: 3,
    act: '第二幕 · 怀疑',
    title: '第三年 · 桥（折纸木桥）',
    eliasGoal: '去桥对岸接她，试试过桥、寄一封信，再用望远镜看远山。',
    lenaVoice: '回信立刻到了，字迹苍老且引用了你的愿望原句；裂缝边第一次出现停顿的手。',
    marginLedger: '今年，愿望牌写着“女儿考试顺利”。信到了就好。不必回。',
    handTier: 3,
    handCuffHex: 0x3b4d5a, // 母亲蓝灰袖口
    handSkinHex: 0xe3bca0,
    handRough: 0.86,
    handMorphs: { finger_curl: 0.28, knuckle_age: 0.42, skin_slack: 0.30 },
    showGoldRing: true,
    showSilverRing: true,
    snowSpeedMul: 0.72,
    catScale: 1.1,
    catSpeedMul: 0.75,
    snowmanScarfHex: 0x914440,
    photoCount: 7,
    stockingsVisible: 3,
    teddyOpening: '“灯本来不是你的。有些桥书里的人过不去，别再试了。”',
    pageTurnNote: '第三枚蜡印落下，盖印的那只手明显发抖，空气里纸声更响了。',
  },
  4: {
    year: 4,
    act: '第二幕 · 怀疑',
    title: '第四年 · 最后一个音（河心平台与泰迪）',
    eliasGoal: '陪泰迪守灯放七朵烟花，用提灯照出纸纹细线，补上音乐盒最后一个音。',
    lenaVoice: '声音慢下来，未开书那年的黑暗记忆浮现；她伸手从缝外扶正了圣诞树。',
    marginLedger: '今年，没打开。对不起，也没什么对不起的。',
    handTier: 4,
    handCuffHex: 0x25324a, // 祖母藏青袖口
    handSkinHex: 0xd9b297,
    handRough: 0.90,
    handMorphs: { finger_curl: 0.46, knuckle_age: 0.72, skin_slack: 0.58 },
    showGoldRing: true,
    showSilverRing: true,
    snowSpeedMul: 0.58,
    catScale: 1.05,
    catSpeedMul: 0.42,
    snowmanScarfHex: 0x7a514d,
    photoCount: 9,
    stockingsVisible: 4,
    teddyOpening: '“灯油快见底了。拿提灯照照纸纹吧，线全都连着书脊。”',
    pageTurnNote: '第四枚蜡印落下。边角账写着：“今年，没打开。对不起，也没什么对不起的。”',
  },
  5: {
    year: 5,
    act: '第三幕 · 告别',
    title: '第五年 · 最后一页（极光雪山）',
    eliasGoal: '把五件钥匙摆上最后一页，划掉怀疑日志，先问她想不想合上。',
    lenaVoice: '八十四岁的她在女儿家台灯下捧着书，字很大，猫窝空了，雪人只剩围巾。',
    marginLedger: '第六十年：最后一页留白，交给你来定。',
    handTier: 5,
    handCuffHex: 0x57677a, // 老年灰蓝袖口
    handSkinHex: 0xd1aa91,
    handRough: 0.94,
    handMorphs: { finger_curl: 0.72, knuckle_age: 1.0, skin_slack: 0.92 },
    showGoldRing: true,
    showSilverRing: true,
    snowSpeedMul: 0.44,
    catScale: 1.0,
    catSpeedMul: 0.18,
    snowmanScarfHex: 0x6b5c58,
    photoCount: 11,
    stockingsVisible: 4,
    teddyOpening: '“她翻到最后一页了。灯给你……按规矩得关灯。合上以后，我去哪儿？”',
    pageTurnNote: '书脊松动，整座山谷安静下来。最后一页留着人形轮廓，只等你落笔。',
  },
};

export const ATTITUDE_META = {
  probe: { id: 'probe', label: '追问', relation: 'obsession' },
  comfort: { id: 'comfort', label: '安慰', relation: 'peace' },
  joke: { id: 'joke', label: '玩笑', relation: 'trust' },
  silence: { id: 'silence', label: '沉默', relation: 'peace' },
};

/** 7 条怀疑日志（严格对齐新脚本七大伏笔：春天融雪/雪不化、23:47、家里人/围巾、桥与雪崩夜空钩绳索、未来留话/回信、纸纹汇聚书脊、母亲留白/山脊折痕） */
export const DOUBT_ENTRIES = [
  {
    id: 'snow_no_melt',
    year: 1,
    title: '雪球拿到火边也不化，只变轻',
    note: '画册里有春天融雪的河，可这里的雪握在手心不凉，凑近炉火也没一滴水。',
    resolvedNote: '假雪当然不会化；只有放下执念、合上书后的清晨，才能摸到会融化的真雪。',
  },
  {
    id: 'clock_1147',
    year: 2,
    title: '挂钟死停在 23:47，可可永远不烫',
    note: '盯着钟等了一分钟，指针只在原地抖；书里一切不老，只有照片和信在变旧。',
    resolvedNote: '她把时间定格在雪崩前那一刻——他的一夜，换了她在书外老去的六十年。',
  },
  {
    id: 'stockings_grow',
    year: 2,
    title: '袜子一双比一双大，围巾逐年变旧',
    note: '最小那双只有巴掌大，她说“家里人的”；雪人和空椅上的红围巾磨出了毛球。',
    resolvedNote: '她嫁木匠、生儿女、守作坊到七十岁。她过完了完整的一生，不是空等。',
  },
  {
    id: 'bridge_paper_edge',
    year: 3,
    title: '桥中央过不去，桥头悬着空钩与新绳',
    note: '快跑会被送回桥头，雪球变纸屑，脚印断在桥心；泰迪说“灯本来不是你的”。',
    resolvedNote: '暴雪夜他带走共用提灯和绳索强行过桥，差一座桥死在纸边，也害死了另一名赶路人。',
  },
  {
    id: 'letters_larger',
    year: 3,
    title: '苍老回信立刻到达，还引用了愿望原句',
    note: '没有邮票，字一年比一年大、越来越抖；童年图册扉页旁竟多出同一支笔的续句。',
    resolvedNote: '她怕他看不清，也记着他每一句愿望。“画不完的，留给活人走。”',
  },
  {
    id: 'lantern_paper_grain',
    year: 4,
    title: '提灯照出纸纹细线，全汇聚向书脊',
    note: '袜子、照片、信、愿望牌与泰迪的灯被细线牵在一起；那年书页曾一片漆黑。',
    resolvedNote: '所有年份在书里同时存在。儿子病走那年她没打开书，二十一岁的原句就缝在书脊里。',
  },
  {
    id: 'stars_nailed',
    year: 4,
    title: '望远镜里山脊是直折痕，星星印刷排列',
    note: '远山没有融雪河与清晨木屋，只是一页纸的折边；他当年为“地图不留白”和她吵过架。',
    resolvedNote: '装订匠母亲教过留白——书要留气口，人要留退路。最后一页的留白，是她留给他的自由。',
  },
];

/** 5 件钥匙记忆物件（第五年组装最后一页缺一不可；每放一件莉娜说一句短话） */
export const MEMORY_ARTIFACTS = [
  {
    id: 'wish_tag',
    name: '河灯愿望木牌',
    icon: '🏮',
    defaultText: '雪还没停',
    lenaLine: '“你第一年写下的愿望，我抄在边角账里，翻了六十年。”',
    descByYear: [
      '崭新的桦木小牌，记着你亲手写下的第一句愿望。',
      '木牌边缘泛出暖黄，连着一缕极细的纸纹。',
      '背面多了一行她的字：“女儿考试顺利。”',
      '麻绳微微起毛，木纹深了一层，像被常年摩挲。',
      '六十年过去，牌子旧了，愿望原句还没褪。',
    ],
  },
  {
    id: 'polaroid',
    name: '星云树照片',
    icon: '📷',
    defaultText: '雪、木屋、灯',
    lenaLine: '“从二十一岁到八十四岁，我都贴给你看了，我好好活过。”',
    descByYear: [
      '挂上星云树的第一张相片，灯影与初雪都很亮。',
      '相纸白边泛黄，新添了一张她抱着小女孩的笑脸。',
      '照片里的女孩缺了颗牙，穿红毛衣笑得弯起眼。',
      '又添了抱外孙女的照片，纸角微卷。',
      '最后一张，她在女儿家台灯下捧着一本书。',
    ],
  },
  {
    id: 'postcard',
    name: '无邮票明信片',
    icon: '✉️',
    defaultText: '信到了就好。不必回。',
    lenaLine: '“字一年比一年大，不是纸宽，是手抖，怕你看不清。”',
    descByYear: [
      '没有邮票的牛皮信封，墨色清秀：“慢些，桥上滑。”',
      '页脚记着一行账：“今年，女儿会走路了。”',
      '苍老回信立刻到达，引用了你的愿望：“信到了就好。不必回。”',
      '缺页补记：“今年，没打开。对不起，也没什么对不起的。”',
      '字写得很大很慢，旁边浮出成年续句：“画不完的，留给活人走。”',
    ],
  },
  {
    id: 'pinecone',
    name: '雪谷松果',
    icon: '🌰',
    defaultText: '送给泰迪的松果',
    lenaLine: '“谢谢你陪泰迪数了那么多回七朵烟花，他也怕孤单。”',
    descByYear: [
      '刚从松林捡来的干爽松果，送给守灯的小熊泰迪。',
      '鳞片微微张开，泰迪一直揣在围巾兜里。',
      '松果被摸得发亮，带着淡淡松香与纸味。',
      '颜色深如老木，压在书脊边能听见旧年的回响。',
      '最后一页的五把钥匙之一，留着六十个冬天的气味。',
    ],
  },
  {
    id: 'snowball_confetti',
    name: '不化的纸屑雪球',
    icon: '❄️',
    defaultText: '手心里不凉的雪',
    lenaLine: '“假的才不会化。若肯合上书，明天清晨就有会化的真雪。”',
    descByYear: [
      '圆滚滚的小雪球，拿到火边也不化，只变轻。',
      '比去年小了一圈，手心干干的没有融水。',
      '过桥失败时散成碎屑，露出一角微白的纸纤维。',
      '快散成薄片，像装订作坊裁下来的白纸屑。',
      '只剩一小捧细细的纸屑，不再假装是真雪。',
    ],
  },
];

export const WORKSHOP_GIFTS = [
  { id: 'star', icon: '⭐', name: '烫金纸星', note: '按装订作坊的规矩留出折边，挂在窗角，金箔逐年柔和。' },
  { id: 'horse', icon: '🎠', name: '补音小木马', note: '放在壁炉旁，像替缺音的音乐盒补回来的那一匹。' },
  { id: 'flake', icon: '❄️', name: '留白剪纸雪花', note: '六瓣镂空剪纸，中间留了气口，贴在玻璃上永远不化。' },
];

export const BRIDGE_FAILURES = [
  {
    kind: 'curl',
    doubt: 'bridge_paper_edge',
    text: '他加快脚步冲向桥对岸，雪面却轻颤着翘起一角淡黄纸边——一晃神，人又站回了桥头空钩旁。',
  },
  {
    kind: 'confetti',
    doubt: 'bridge_paper_edge',
    text: '他往对岸掷出一颗雪球，雪球在桥中央炸开成一蓬细碎白纸屑，对岸雪面依旧毫无脚印。',
  },
  {
    kind: 'crease',
    doubt: 'bridge_paper_edge',
    text: '他扶住缠着新绳的桥栏远望，山脊分明是一道笔直的纸折痕。对岸很近，却隔着书里书外。',
  },
];

/** 4 个关键抉择链（记录态度与隐藏关系：trust / peace / obsession，沉默是正式选择） */
export const KEY_CHOICES = {
  choice_snow: {
    id: 'choice_snow',
    title: '第一年 · 雪球在火边没有化',
    prompt: '他把雪球举到火边，火光映在雪上，没有一滴水落下来，只在手心变轻。莉娜的声音轻声问：“怎么发呆了？”',
    options: [
      { id: 'probe', label: '追问：“今年的雪为什么拿到火边也不化？”', attitude: 'probe', delta: { obsession: 2 }, reply: '那边停顿了两秒，她轻轻笑了一声：“假的才不会化。别想了，烤棉花糖吧。”' },
      { id: 'comfort', label: '装没事：“没事，火生起来了，暖和得很。”', attitude: 'comfort', delta: { peace: 2 }, reply: '她的声音明显放松下来：“暖就好。你手一直凉，慢点吃，烫。”' },
      { id: 'joke', label: '玩笑：“大概是连雪都想留下来陪你过夜。”', attitude: 'joke', delta: { trust: 2 }, reply: '她笑出声来：“还是那么会哄人。”' },
      { id: 'silence', label: '沉默……', attitude: 'silence', delta: { peace: 1, obsession: 1 }, reply: '他把变轻的雪球悄悄放回窗台，没再追问。' },
    ],
  },
  choice_stocking: {
    id: 'choice_stocking',
    title: '第二年 · 壁炉边变大的针织袜',
    prompt: '袜子一双比一双大，最小的一双只有巴掌长；壁炉摆钟停在 23:47，远处刚飘过一声小女孩的笑。',
    options: [
      { id: 'probe', label: '问袜子：“最小这双是谁的？”', attitude: 'probe', delta: { obsession: 2 }, reply: '“家里人的。”她的语气第一次带上一点脾气，“她长得很快，袜子织不及。”' },
      { id: 'joke', label: '问她：“你为什么总不出来见我？”', attitude: 'joke', delta: { trust: 1, obsession: 1 }, reply: '门外的泰迪赶紧岔开话头：“哎呀，可可要凉了，快先吃姜饼吧！”' },
      { id: 'comfort', label: '帮她把几双袜子挂整齐', attitude: 'comfort', delta: { peace: 2, trust: 1 }, reply: '毛线很软。他把歪掉的袜子一双双理顺，她轻声说：“你还是这么细心。”' },
      { id: 'silence', label: '沉默……', attitude: 'silence', delta: { peace: 1 }, reply: '他望着那双巴掌大的袜子，在 23:47 的滴答声里站了很久。' },
    ],
  },
  choice_bridge: {
    id: 'choice_bridge',
    title: '第三年 · 过不去的折纸木桥',
    prompt: '三次过桥全部失败，望远镜里山脊是一道直折痕。天空裂缝边伸出一只停顿的手；泰迪低声说：“灯本来不是你的。”',
    options: [
      { id: 'probe', label: '质问泰迪：“她到底在哪儿？你别瞒我了。”', attitude: 'probe', delta: { obsession: 2 }, reply: '泰迪沉默了一下，终于说出半句真话：“她在外面。外面冷，她年纪大了。”' },
      { id: 'comfort', label: '朝天空轻声说：“没关系，我在桥这边等你。”', attitude: 'comfort', delta: { peace: 2, trust: 1 }, reply: '裂缝边那只手微微一颤。书外传来她又哭又笑的声音：“傻瓜，别等太久。”' },
      { id: 'joke', label: '假装结冰：“桥上太滑了，我先回屋烤火。”', attitude: 'joke', delta: { trust: 1, peace: 1 }, reply: '泰迪低头看着铜灯，罕见地一句话也没接，只是沉默地陪他往回走。' },
      { id: 'silence', label: '沉默……', attitude: 'silence', delta: { peace: 1, obsession: 1 }, reply: '他蹲在桥头空钩下，摸了摸那段绷紧的新绳，暴雪夜的画面拼出了一半。' },
    ],
  },
  choice_crystal: {
    id: 'choice_crystal',
    title: '第四年 · 摇不摇水晶球',
    prompt: '提灯已照出连向书脊的纸纹细线，音乐盒补上了最后一个音，灯油快见底。泰迪问：“摇下去就会看见真相——你现在问，还是陪完今晚？”',
    options: [
      { id: 'shake_now', label: '摇晃水晶球，现在就问真相', attitude: 'probe', delta: { obsession: 2 }, triggersTruth: true, reply: '整个山谷晃了一下。纸雪不再落下，天空裂开一道缝，暖黄的台灯光倾泻进来。' },
      { id: 'stay_tonight', label: '放下水晶球，陪完今晚再翻最后一页', attitude: 'comfort', delta: { peace: 2, trust: 1 }, reply: '他把水晶球轻轻放稳：“先把今晚的七朵烟花看完。”泰迪点点头，握紧了铜灯。' },
      { id: 'silence', label: '沉默……', attitude: 'silence', delta: { peace: 1 }, reply: '他隔着玻璃望了望缩小的山谷与木桥，深吸一口气，决定自己承担接下来的答案。' },
    ],
  },
};

/** 结尾前「先问莉娜：你想合上吗？」根据隐藏关系给出不同回应，绝不替玩家做决定 */
export function getAskLenaResponse(relations = { trust: 0, peace: 0, obsession: 0 }) {
  const { trust = 0, peace = 0, obsession = 0 } = relations;
  if (peace >= obsession && peace >= trust) {
    return '台灯下，八十四岁的莉娜眼睛弯起来：“二十一岁做这本书时，是爱也是怨，总想着‘进来就别走了’。可我活完了自己的一生，女儿外孙女都好好的。六十年都是我打开书，这一次，你想睡我就合上，你想再看雪我就再翻一页——我听你的。”';
  }
  if (obsession > peace && obsession >= trust) {
    return '她布满皱纹的手指在书脊原句旁停了很久：“你一辈子都在赶路，连地图都不肯留白。暴雪夜的事我怨过你，也守了你六十年。书页已经松了，可如果你还没准备好回头……我这把老骨头再撑一年也行，你自己选。”';
  }
  return '她轻轻碰了碰最后一页留白处：“母亲说书要留气口，人要留退路。我记了六十年边角账，却从来没收过账。泰迪也替我们守够久了——合上，还是再翻一页，这一次换你替我们决定。”';
}

/** 6 种结局文本变体（2 大结局 × 3 关系主导：peace / trust / obsession） */
export const ENDING_VARIANTS = {
  close_book: {
    peace: {
      subtitle: '晨曦融雪 · 回头也是路',
      extraPage: '他把红围巾留在桥头，铜灯挂回空钩。时钟走到 12:00，晨曦照在桥对岸，一片真雪在他掌心融化成水。\n书外台灯轻轻熄灭，她的声音不再出现。音乐盒完整响起最后一次。\n\n藏书票印着五枚蜡印与你的摆法，背面写着：“他的一夜，她的六十年。回头也是路。”',
    },
    trust: {
      subtitle: '违抗规则的灯 · 桥头守夜',
      extraPage: '按书的规则，翻到最后一页必须关灯。可泰迪头一回违抗了规则——他把松果藏进书脊折缝，将那盏铜灯留亮在桥头。\n“你去看看会化的雪吧，”泰迪说，“等她外孙女哪天翻开这本书，我再把灯举高。”\n\n晨曦越过木桥，她声音不再出现，藏书票背面多了一枚亮着的小熊灯印。',
    },
    obsession: {
      subtitle: '迟来的留白 · 补齐的地图',
      extraPage: '他在人形留白里签完名字，亲手把绳索系回书脊，第一次在测绘地图的尽头留出空白。\n“赶不到，就回头。回头也是路。”\n书合上的刹那，假雪停止，12:00 的钟声响起，真雪在清晨融化。书外寂静无声，世界落幕，他终于自由。',
    },
  },
  turn_page: {
    peace: {
      subtitle: '翻页风暴 · 再守一年',
      extraPage: '纸屑雪崩平息后，书页边缘破了一截，物件全旧了一层。台灯没有熄，她摘下老花镜揉了揉眼角，又把可可杯热了两次。\n\n时钟停在 23:47。二周目桥头空钩旁多了一盏新灯，世界延续，她还要再守一年。',
    },
    trust: {
      subtitle: '见底的灯油 · 明年见',
      extraPage: '翻页风暴卷过河心岛，泰迪死死护着油已见底的铜灯，松果在兜里晃动。\n“那就明年见，”泰迪按着规矩低声说，“明年我再陪你数七朵烟花。”\n\n桥头空钩旁多了一盏新灯，时钟仍是 23:47，书页比去年更脆了。',
    },
    obsession: {
      subtitle: '第六十一年 · 再赶一次',
      extraPage: '翻页风暴把山谷吹得更旧，装订线几乎松开。邮筒里多了一封字迹更大、抖得几乎辨不清的信，照片里的她又老了一岁。\n\n书没有合上，时钟死死停在 23:47。他还要再赶一年，而八十四岁的她，还在台灯下撑着下一页。',
    },
  },
};
