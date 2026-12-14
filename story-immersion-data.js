/**
 * 《书里的人》沉浸感升级版核心数据模块
 * 覆盖：五年循环三幕结构、莉娜五档老化与声音演变、泰迪弧光、四态度与隐藏关系、
 * 7 条怀疑日志、5 件记忆袋物件、3 选 1 工坊礼物、5 个关键抉择、6 种结局变体及交互小玩法文案。
 */

export const STORY_YEARS = {
  1: {
    year: 1,
    act: '第一幕 · 重逢',
    title: '第一年 · 重逢',
    eliasGoal: '先把火生起来，她怕冷。再去放一盏河灯。',
    lenaVoice: '声音近，俏皮，像就在隔壁房间。',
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
    teddyOpening: '“你来了。她刚把屋里的火点着，正等着你去敲门呢。”',
    pageTurnNote: '蜡印落下的一瞬，风里混进一声很轻的婴儿啼哭，随即被翻页声盖住。',
  },
  2: {
    year: 2,
    act: '第一幕 · 重逢',
    title: '第二年 · 家里人',
    eliasGoal: '木屋里多了一双小袜子……先去热杯可可，看看那口钟。',
    lenaVoice: '声音里偶尔夹着一声孩子的笑，她笑着岔开。',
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
    teddyOpening: '“又下雪了。你今年看起来一点也没变，木屋里的袜子倒是多了一双。”',
    pageTurnNote: '书页轻轻合拢又翻开，屋檐下多了一块手写的旧木牌。',
  },
  3: {
    year: 3,
    act: '第二幕 · 怀疑',
    title: '第三年 · 桥',
    eliasGoal: '我要走过桥去接她。为什么脚印总在桥中央停住？',
    lenaVoice: '回信字迹开始变大变苍老，裂缝边第一次出现停顿的手。',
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
    teddyOpening: '“别去碰桥尽头的雪……那不是结冰。有些路，走一半就够了。”',
    pageTurnNote: '信纸翻动，空气里有了清晰的纸张摩擦声。',
  },
  4: {
    year: 4,
    act: '第二幕 · 怀疑',
    title: '第四年 · 最后一个音',
    eliasGoal: '提着泰迪的灯走一遍山谷，把音乐盒缺的那个音补上。',
    lenaVoice: '声音慢下来，带着轻咳，哼歌总在最后一个音停住。',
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
    teddyOpening: '“灯给你提着。照一照雪地吧——你很快就会看见纸纹了。”',
    pageTurnNote: '一只苍老的手从天幕边伸进来，轻轻扶正了微歪的圣诞树。',
  },
  5: {
    year: 5,
    act: '第三幕 · 告别',
    title: '第五年 · 最后一页',
    eliasGoal: '把记忆袋里的东西摆在最后一页，写好名字，听她怎么说。',
    lenaVoice: '八十四岁的声音温柔而缓慢，台灯在书外安静地亮着。',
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
    teddyOpening: '“她翻到最后一页了。灯给你……合上以后，我去哪儿？”',
    pageTurnNote: '整本书安静下来。最后一页空着，只有一个浅浅的人形压痕。',
  },
};

export const ATTITUDE_META = {
  probe: { id: 'probe', label: '追问', relation: 'obsession' },
  comfort: { id: 'comfort', label: '安慰', relation: 'peace' },
  joke: { id: 'joke', label: '玩笑', relation: 'trust' },
  silence: { id: 'silence', label: '……', relation: 'peace' },
};

export const DOUBT_ENTRIES = [
  {
    id: 'snow_no_melt',
    year: 1,
    title: '雪球拿到火边也不化',
    note: '手心里一点也不凉，火舌舔过也没有水渍。',
    resolvedNote: '假雪当然不会化，只有书外窗台上的真雪会化。',
  },
  {
    id: 'clock_1147',
    year: 2,
    title: '壁炉摆钟停在 11:47',
    note: '拆开表背，里面的齿轮是浅黄的厚纸剪出来的。',
    resolvedNote: '她把时间停在我还没走丢的那一分钟。',
  },
  {
    id: 'stockings_grow',
    year: 2,
    title: '针织袜一双比一双大',
    note: '最小的一双只有巴掌长；最大那双插着竹针，还没织完。',
    resolvedNote: '那是她的女儿和外孙女。她过完了完整的一生。',
  },
  {
    id: 'bridge_paper_edge',
    year: 3,
    title: '桥中央雪下露出纸边',
    note: '脚印到桥中央就断了，测绘地图上桥段永远差一截。',
    resolvedNote: '1824 年那场雪崩，就隔着这一座桥。',
  },
  {
    id: 'letters_larger',
    year: 3,
    title: '邮筒里的字越写越大',
    note: '没有邮票，投进去立刻就有回信，笔迹带着轻微颤抖。',
    resolvedNote: '她年纪大了，怕自己看不清，也怕我看不清。',
  },
  {
    id: 'lantern_paper_grain',
    year: 4,
    title: '提灯光下雪面显出纸纹',
    note: '泰迪在雪地上没有脚印，树顶星背后有一道折痕。',
    resolvedNote: '一草一木，连同泰迪和我，都是她折出来的。',
  },
  {
    id: 'stars_nailed',
    year: 4,
    title: '望远镜里山脊有笔直折线',
    note: '星星一颗都没动过，像用大头针钉在天幕上。',
    resolvedNote: '钉得牢些，是怕我在雪夜里迷路。',
  },
];

export const MEMORY_ARTIFACTS = [
  {
    id: 'wish_tag',
    name: '河灯愿望木牌',
    icon: '🏮',
    defaultText: '雪还没停',
    descByYear: [
      '崭新的桦木小牌，墨迹还带着微光。',
      '木牌边缘泛出一点暖黄，字迹清晰。',
      '背面多了一行小字：“女儿考试顺利。”',
      '麻绳微微起毛，木纹深了一层。',
      '六十年过去，牌子旧了，字还没褪。',
    ],
  },
  {
    id: 'polaroid',
    name: '拍立得相片',
    icon: '📷',
    defaultText: '雪、木屋、灯',
    descByYear: [
      '刚显影的相纸，灯影和初雪都很亮。',
      '相纸白边泛起一点淡淡米色。',
      '背景里多了一个在笑的小女孩。',
      '边角微卷，色调偏暖黄。',
      '画面里只有雪和灯，背面浮字：“雪还没停。”',
    ],
  },
  {
    id: 'postcard',
    name: '无邮票明信片',
    icon: '✉️',
    defaultText: '信到了就好',
    descByYear: [
      '没有贴邮票的牛皮信封，墨色清秀。',
      '“院子里的树结果了。”',
      '“今年的字写得大些，怕看不清。”',
      '“外孙女当妈妈了，手有点抖。”',
      '他写下回信：“我看见了。你好好活。”',
    ],
  },
  {
    id: 'pinecone',
    name: '雪谷松果',
    icon: '🌰',
    defaultText: '送给泰迪的松果',
    descByYear: [
      '刚从松林捡来的干爽松果，带着松香。',
      '鳞片微微张开，色泽变成深焦糖。',
      '泰迪一直揣在围巾兜里，摸得发亮。',
      '颜色更深了，像一块温润的老木头。',
      '书页间压出的浅印，留着六十个冬天的气味。',
    ],
  },
  {
    id: 'snowball_confetti',
    name: '不化的雪球 / 纸屑',
    icon: '❄️',
    defaultText: '手心里不凉的雪',
    descByYear: [
      '圆滚滚的小雪球，拿在手里半天不化。',
      '比去年小了一圈，摸起来干干的。',
      '更轻了，边缘露出一角微白的纤维。',
      '快散成薄片，像剪下来的白纸。',
      '只剩一小捧细细的纸屑，不再假装是雪。',
    ],
  },
];

export const WORKSHOP_GIFTS = [
  { id: 'star', icon: '⭐', name: '烫金纸星', note: '折好挂在木屋窗角，每年金箔都会柔和一分。' },
  { id: 'horse', icon: '🎠', name: '小木马', note: '放在壁炉旁，像音乐盒里多出来的那一匹。' },
  { id: 'flake', icon: '❄️', name: '折纸雪花', note: '六瓣镂空剪纸，贴在窗玻璃上永远不会化。' },
];

export const BRIDGE_FAILURES = [
  {
    kind: 'curl',
    doubt: 'bridge_paper_edge',
    text: '他迈出一步，桥中央的雪面突然轻颤，露出一角微翘的淡黄纸边。脚印停在这里，再往前迈不开步。',
  },
  {
    kind: 'confetti',
    doubt: 'bridge_paper_edge',
    text: '风卷起桥面的雪，吹散的不是雪花，是一阵细细的纸屑。对岸的雪面完整得没有一道脚印。',
  },
  {
    kind: 'crease',
    doubt: 'bridge_paper_edge',
    text: '他伸手去扶桥栏，指尖触到一道笔直的纸折痕。对岸很近，却隔着一整页的距离。',
  },
];

/** 5 个关键抉择链（记录态度与隐藏关系：trust / peace / obsession） */
export const KEY_CHOICES = {
  choice_snow: {
    id: 'choice_snow',
    title: '雪球在炉火边没有化',
    prompt: '他把雪球举到壁炉前，火光映在雪上，没有一滴水落下来。莉娜在远方轻声问：“怎么发呆了？”',
    options: [
      { id: 'probe', label: '“今年的雪为什么不化？”', attitude: 'probe', delta: { obsession: 2 }, reply: '那边安静了两秒，她轻轻笑了一声：“假的才不会化呀。别想了，喝可可吧。”' },
      { id: 'comfort', label: '“没事，炉火很暖。”', attitude: 'comfort', delta: { peace: 2 }, reply: '她松了一口气似的：“暖就好。你手一直凉。”' },
      { id: 'joke', label: '“大概是连雪都舍不得走。”', attitude: 'joke', delta: { trust: 2 }, reply: '她笑出声来：“还是那么会说话。”' },
      { id: 'silence', label: '……', attitude: 'silence', delta: { peace: 1, obsession: 1 }, reply: '他把雪球悄悄放回窗台，没再提起。' },
    ],
  },
  choice_stocking: {
    id: 'choice_stocking',
    title: '壁炉边多出来的针织袜',
    prompt: '四只袜子一双比一双大，最小的一双只有巴掌长，最大的那双还插着两根竹织针。',
    options: [
      { id: 'probe', label: '“最小这双是谁的？”', attitude: 'probe', delta: { obsession: 2 }, reply: '“家里人的。”她的声音低了一点，“她长得很快，袜子织不及。”' },
      { id: 'comfort', label: '伸手把几双袜子理平整', attitude: 'comfort', delta: { peace: 2 }, reply: '毛线很软。他把歪掉的针脚轻轻抚顺，挂得很整齐。' },
      { id: 'joke', label: '“最后这双织得歪歪扭扭的。”', attitude: 'joke', delta: { trust: 2 }, reply: '“手不如从前灵巧了嘛，别笑话我。”' },
      { id: 'silence', label: '……', attitude: 'silence', delta: { peace: 1 }, reply: '他看着那双巴掌大的袜子，站了很久。' },
    ],
  },
  choice_bridge: {
    id: 'choice_bridge',
    title: '桥尽头的纸边',
    prompt: '脚印在桥中央戛然而止。天空边缘隐约有一道白线，一只微颤的手在缝隙外停住了。',
    options: [
      { id: 'probe', label: '“莉娜，桥的对面是不是根本没有路？”', attitude: 'probe', delta: { obsession: 2 }, reply: '那只手缩回了一寸。过了很久，她才轻声说：“我修不好那座桥。”' },
      { id: 'comfort', label: '“没关系，我在这边等你。”', attitude: 'comfort', delta: { peace: 2 }, reply: '暖黄的灯光从缝隙里落下来，照在他肩上，像轻轻拍了拍他。' },
      { id: 'joke', label: '“桥上结冰了，我先回屋烤火。”', attitude: 'joke', delta: { trust: 2, peace: 1 }, reply: '泰迪在身后低声说：“你其实早就猜到了，对吧。”' },
      { id: 'silence', label: '……', attitude: 'silence', delta: { peace: 1, trust: 1 }, reply: '他蹲下来，用手指轻轻碰了碰微微翘起的纸角。' },
    ],
  },
  choice_crystal: {
    id: 'choice_crystal',
    title: '水晶球里的抉择',
    prompt: '玻璃球里的雪落得很慢。泰迪站在门边，声音很轻：“摇下去，书外的光就会照进来。你现在就想看，还是先陪她过完今晚？”',
    options: [
      { id: 'shake_now', label: '摇晃水晶球，现在就看真相', attitude: 'probe', delta: { obsession: 2 }, triggersTruth: true, reply: '整个山谷晃了一下。雪花不再落下，而是缓缓升起。' },
      { id: 'stay_tonight', label: '放下水晶球，再陪她过完今晚', attitude: 'comfort', delta: { peace: 2, trust: 1 }, reply: '他把水晶球放回壁炉台。玻璃里细雪落稳了，留出最后一段安静的夜。' },
      { id: 'silence', label: '……', attitude: 'silence', delta: { peace: 1 }, reply: '他隔着玻璃看了看里面缩小的木屋，轻轻呼出一口气。' },
    ],
  },
};

/** 结尾前「先问莉娜：你想合上吗？」根据隐藏关系态给出不同回应 */
export function getAskLenaResponse(relations = { trust: 0, peace: 0, obsession: 0 }) {
  const { trust = 0, peace = 0, obsession = 0 } = relations;
  if (peace >= obsession && peace >= trust) {
    return '台灯下，八十四岁的莉娜笑了起来，眼角满是细纹：“其实我早就准备好了。只是怕你一个人醒在黑夜里，舍不得先合上。如果你愿意睡了，我就放心了。”';
  }
  if (obsession > peace && obsession >= trust) {
    return '她的手指在书页边停了很久，微微发抖：“我活了八十四年，什么都见过了，只有那座桥没走过去。如果你还想留着这一夜……我再撑一年也行。”';
  }
  return '她轻轻摸了摸书页里泰迪的小铜灯：“连泰迪都替你守了六十年了。合上，或者再翻一页，我都听你的——今年，换你替我们做决定。”';
}

/** 6 种结局文本变体（2 大结局 × 3 关系主导：peace / trust / obsession） */
export const ENDING_VARIANTS = {
  close_book: {
    peace: {
      subtitle: '安宁之终 · 晨曦落雪',
      extraPage: '书外台灯轻轻熄灭。窗台上的真雪化作一滴清水，顺着玻璃滑落。\n她把立体书放回书架最暖的那一层，安心地睡去了。\n\n藏书票印着五枚蜡印与你的名字，背面写着：“谢谢你让我好好活过。”',
    },
    trust: {
      subtitle: '守灯之约 · 同眠于书',
      extraPage: '泰迪吹熄了铜灯，把你送他的松果放进书页折缝里，靠着木屋门槛坐下。\n“睡吧，”泰迪说，“等哪天她外孙女的女儿翻开这本书，我们再一起把灯点亮。”\n\n藏书票背面多了一枚小熊灯印：“雪还没停，灯还留着。”',
    },
    obsession: {
      subtitle: '迟来的告别 · 桥彼端',
      extraPage: '他终于在最后一页写完自己的名字，把测绘地图上缺的那一截桥用铅笔补齐。\n“原来走不过去也没关系。”\n书合上的那一瞬，书外窗玻璃上的雪终于化了。\n\n你打开它，他就醒来；你关掉它，他就睡去。',
    },
  },
  turn_page: {
    peace: {
      subtitle: '温柔续页 · 明年再热两次可可',
      extraPage: '书页翻过去，新的一页立起细雪。书外台灯没有熄，她把老花镜摘下来擦了擦，笑着把两只可可杯重新画满热气。\n\n你可以继续留在山谷里。明年圣诞，她还会来。',
    },
    trust: {
      subtitle: '守灯人的新年 · 提灯同行',
      extraPage: '泰迪把铜灯重新举高，松果在炉火边噼啪作响。\n“太好了，”泰迪小声说，“我也还没准备好睡呢。明年我们再数七朵烟花。”\n\n时钟停在十一点四十七分，山谷安静地亮着。',
    },
    obsession: {
      subtitle: '第六十一年 · 颤抖的笔迹',
      extraPage: '新的一页雪下得更慢了。邮筒里多了一封字迹更大、更抖的信，照片墙上又老了一档。\n\n你可以继续留在山谷里。只是你要知道，他还要再等一年。而她，已经八十四岁了。',
    },
  },
};
