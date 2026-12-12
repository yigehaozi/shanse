import type { Language } from './languages'
import { MARKET_V2_PROPS_I18N } from './i18n-market-v2-props'
import { MARKET_V2_NAMES_CARDS_I18N } from './i18n-market-v2-names-cards'
import { MARKET_V2_SEALS_FLOORS_I18N } from './i18n-market-v2-seals-floors'

const LANGS: readonly Language[] = ['zh', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'es', 'pt']

type TenTuple = [string, string, string, string, string, string, string, string, string, string]

export interface CosmeticItemLocale {
  name: string
  desc: string
}

const RAW_COSMETIC_ITEMS: Record<string, [TenTuple, TenTuple]> = {
  style_mystery_box: [
    ['风尚装扮盲盒', '風尚裝扮盲盒', 'Style Mystery Box', 'スタイル装飾ミステリーボックス', '스타일 꾸미기 미스터리 박스', 'Мистери-бокс оформления', 'Coffret mystère de style', 'Stil-Überraschungsbox', 'Caja misteriosa de estilo', 'Caixa misteriosa de estilo'],
    [
      '在行囊开启！必定解锁 1 款尚未拥有的在售昵称配色、名片皮肤、方印材质或楼层边线（全收集自动返还 160 SS）。',
      '在行囊開啟！必定解鎖 1 款尚未擁有的在售暱稱配色、名片皮膚、方印材質或樓層邊線（全收集自動返還 160 SS）。',
      'Open in bag to unlock 1 random unowned name style, card theme, seal finish, or floor spine (160 SS refund if complete).',
      'バッグで開封！未所持の販売中ニックネーム配色・カード背景・印章素材・投稿ラインを1つ確定解放（コンプ時は160 SS返還）。',
      '가방에서 개봉! 미보유 판매 중인 닉네임 색상·카드 스킨·인장 재질·게시글 라인 중 1종 확정 해금(전체 보유 시 160 SS 환급).',
      'Откройте в рюкзаке: гарантированно открывает 1 некупленный стиль ника, карточки, печати или линии постов (160 SS при полной коллекции).',
      'Ouvrez dans le sac pour débloquer 1 style de pseudo, carte, sceau ou filet non possédé (remboursement de 160 SS si complet).',
      'Im Inventar öffnen: schaltet 1 nicht besessenen Namens-, Karten-, Siegel- oder Linienstil frei (160 SS Erstattung bei Vollständigkeit).',
      'Ábrela en la mochila para desbloquear 1 estilo de apodo, tarjeta, sello o filete que no tengas (reembolso de 160 SS si completas todos).',
      'Abra na mochila para desbloquear 1 estilo de apelido, cartão, selo ou filete não possuído (reembolso de 160 SS se completo).',
    ],
  ],

  /* ── 16 Nickname Styles ────────────────────────────────────────────────── */
  name_vermilion: [
    ['朱砂印色', '朱砂印色', 'Vermilion Ink', '朱砂インク', '주사 인주색', 'Киноварная тушь', 'Encre vermillon', 'Zinnober-Tinte', 'Tinta bermellón', 'Tinta vermelhão'],
    [
      '永久昵称装扮。以国际瑞士朱砂橙红点亮全站昵称，醒目锐利。',
      '永久暱稱裝扮。以國際瑞士朱砂橙紅點亮全站暱稱，醒目銳利。',
      'Permanent nickname color in signature international Swiss vermilion.',
      '永久ニックネーム装飾。スイス朱砂の鮮やかなオレンジレッドで名前を際立たせます。',
      '영구 닉네임 꾸미기. 시그니처 스위스 주사 오렌지 레드로 닉네임을 선명하게 빛냅니다.',
      'Постоянный цвет ника в фирменном швейцарском киноварно-алом оттенке.',
      'Couleur permanente de pseudo en vermillon suisse international.',
      'Dauerhafte Namensfarbe im charakteristischen Schweizer Zinnoberrot.',
      'Color permanente de apodo en el icónico bermellón suizo.',
      'Cor permanente de apelido no característico vermelhão suíço.',
    ],
  ],
  name_cobalt: [
    ['克莱因钴蓝', '克萊因鈷藍', 'Swiss Cobalt', 'クラインコバルト', '클라인 코발트', 'Кобальтовый синий', 'Bleu cobalt suisse', 'Schweizer Kobalt', 'Azul cobalto', 'Azul cobalto'],
    [
      '永久昵称装扮。冷静精准的建筑蓝图克莱因钴蓝，深浅双色同样锐利。',
      '永久暱稱裝扮。冷靜精準的建築藍圖克萊因鈷藍，深淺雙色同樣銳利。',
      'Permanent nickname color in crisp architectural Klein cobalt blue.',
      '永久ニックネーム装飾。建築図面のような精悍なコバルトブルー。',
      '영구 닉네임 꾸미기. 건축 청사진처럼 또렷한 코발트 블루 색상.',
      'Постоянный цвет ника в точном архитектурном кобальтово-синем тоне.',
      'Couleur permanente de pseudo en bleu cobalt architectural net.',
      'Dauerhafte Namensfarbe in klarem architektonischem Kobaltblau.',
      'Color permanente de apodo en azul cobalto arquitectónico nítido.',
      'Cor permanente de apelido em azul cobalto arquitetônico nítido.',
    ],
  ],
  name_celadon: [
    ['龙泉青釉', '龍泉青釉', 'Celadon Jade', '龍泉青磁', '청자 비취', 'Селадоновый нефрит', 'Jade céladon', 'Seladon-Jade', 'Jade celadón', 'Jade celadon'],
    [
      '永久昵称装扮。温润东方松青玉翠，呼应「山色有无中」清雅气韵。',
      '永久暱稱裝扮。溫潤東方松青玉翠，呼應「山色有無中」清雅氣韻。',
      'Permanent nickname color in calm mountain celadon jade green.',
      '永久ニックネーム装飾。山色の雅趣に響き合う温潤な青磁グリーン。',
      '영구 닉네임 꾸미기. 산수의 운치를 담은 온화한 청자 비취빛.',
      'Постоянный цвет ника в спокойном оттенке горного селадонового нефрита.',
      'Couleur permanente de pseudo en vert jade céladon apaisant.',
      'Dauerhafte Namensfarbe in ruhigem Berg-Seladon-Jadegrün.',
      'Color permanente de apodo en verde jade celadón sereno.',
      'Cor permanente de apelido em verde jade celadon sereno.',
    ],
  ],
  name_amber: [
    ['琥珀松烟', '琥珀松煙', 'Smoked Amber', '燻し琥珀', '훈연 호박빛', 'Дымчатый янтарь', 'Ambre fumé', 'Rauchbernstein', 'Ámbar ahumado', 'Âmbar defumado'],
    [
      '永久昵称装扮。沉稳暖调焦糖琥珀古金，兼具质感与高可读性。',
      '永久暱稱裝扮。沉穩暖調焦糖琥珀古金，兼具質感與高可讀性。',
      'Permanent nickname color in rich warm smoked amber gold.',
      '永久ニックネーム装飾。深みと視認性を両立した落ち着いた琥珀ゴールド。',
      '영구 닉네임 꾸미기. 따뜻하고 깊이 있는 캐러멜 호박 골드 톤.',
      'Постоянный цвет ника в тёплом и благородном оттенке дымчатого янтаря.',
      'Couleur permanente de pseudo en ambre doré chaud et équilibré.',
      'Dauerhafte Namensfarbe in warmem, sattem Rauchbernstein-Gold.',
      'Color permanente de apodo en cálido ámbar dorado ahumado.',
      'Cor permanente de apelido em âmbar dourado defumado e quente.',
    ],
  ],
  name_plum: [
    ['寒梅绯红', '寒梅緋紅', 'Winter Plum', '寒梅クリムゾン', '한매 진홍', 'Зимняя слива', 'Prune d’hiver', 'Winterpflaume', 'Ciruela invernal', 'Ameixa de inverno'],
    [
      '永久昵称装扮。复古梅绛绯红色调，含蓄优雅而不失锋芒。',
      '永久暱稱裝扮。復古梅絳緋紅色調，含蓄優雅而不失鋒芒。',
      'Permanent nickname color in refined winter plum crimson.',
      '永久ニックネーム装飾。気品あるクラシックな寒梅の緋紅色。',
      '영구 닉네임 꾸미기. 절제된 우아함이 돋보이는 클래식 매화 진홍빛.',
      'Постоянный цвет ника в утончённом винтажном сливово-малиновом оттенке.',
      'Couleur permanente de pseudo en cramoisi prune d’hiver raffiné.',
      'Dauerhafte Namensfarbe in edlem Winterpflaumen-Karmesin.',
      'Color permanente de apodo en refinado carmesí ciruela invernal.',
      'Cor permanente de apelido em refinado carmesim ameixa de inverno.',
    ],
  ],
  name_violet: [
    ['紫岚暮色', '紫嵐暮色', 'Twilight Violet', '薄暮バイオレット', '황혼 바이올렛', 'Сумеречный фиолет', 'Violet crépuscule', 'Dämmerungsviolett', 'Violeta crepuscular', 'Violeta crepuscular'],
    [
      '永久昵称装扮。深邃克制的皇家堇紫，浅纸与深炭背景皆出众。',
      '永久暱稱裝扮。深邃克制的皇家堇紫，淺紙與深炭背景皆出眾。',
      'Permanent nickname color in deep twilight royal violet.',
      '永久ニックネーム装飾。明暗どちらの背景でも映える端正な菫紫。',
      '영구 닉네임 꾸미기. 밝은 테마와 어두운 테마 모두에서 돋보이는 깊은 제비꽃빛.',
      'Постоянный цвет ника в глубоком королевском сумеречном фиолетовом тоне.',
      'Couleur permanente de pseudo en violet crépusculaire profond.',
      'Dauerhafte Namensfarbe in tiefem, edlem Dämmerungsviolett.',
      'Color permanente de apodo en profundo violeta real crepuscular.',
      'Cor permanente de apelido em profundo violeta real crepuscular.',
    ],
  ],
  name_sunset_grad: [
    ['落日朱砂', '落日朱砂', 'Alpine Sunset', '夕映え朱砂', '노을 주사 그라데이션', 'Альпийский закат', 'Coucher alpin', 'Alpenglühen', 'Ocaso alpino', 'Pôr do sol alpino'],
    [
      '永久渐变昵称。朱砂橙红向暮琥珀金自然过渡，温暖夺目。',
      '永久漸變暱稱。朱砂橙紅向暮琥珀金自然過渡，溫暖奪目。',
      'Permanent gradient nickname blending Swiss vermilion into alpine amber.',
      '永久グラデーション装飾。朱砂オレンジから夕暮れの琥珀金へ滑らかに移ろう配色。',
      '영구 그라데이션 닉네임. 주사빛 오렌지에서 황혼 호박빛으로 이어지는 따뜻한 색감.',
      'Постоянный градиент ника от швейцарской киновари к тёплому янтарю.',
      'Dégradé permanent de pseudo mêlant vermillon suisse et ambre alpin.',
      'Dauerhafter Farbverlauf von Schweizer Zinnober zu warmem Bernstein.',
      'Degradado permanente de apodo del bermellón suizo al ámbar alpino.',
      'Degradê permanente de apelido do vermelhão suíço ao âmbar alpino.',
    ],
  ],
  name_mist_jade: [
    ['山岚青玉', '山嵐青玉', 'Misty Jade', '山嵐ひすい', '산안개 비취', 'Туманный нефрит', 'Jade brumeux', 'Nebeljade', 'Jade brumoso', 'Jade nebuloso'],
    [
      '永久渐变昵称。青岚翠玉与苍松墨绿交融，清冽脱俗。',
      '永久漸變暱稱。青嵐翠玉與蒼松墨綠交融，清冽脫俗。',
      'Permanent gradient nickname shifting from misty jade to deep pine.',
      '永久グラデーション装飾。朝霧の翡翠から深松の緑へと溶け合う清涼感。',
      '영구 그라데이션 닉네임. 산안개 비취와 깊은 소나무빛이 어우러진 청량한 색조.',
      'Постоянный градиент ника от дымчатого нефрита к глубокой хвое.',
      'Dégradé permanent de pseudo du jade brumeux au pin profond.',
      'Dauerhafter Farbverlauf von Nebeljade zu tiefem Tannengrün.',
      'Degradado permanente de apodo de jade brumoso a pino profundo.',
      'Degradê permanente de apelido de jade nebuloso a pinho profundo.',
    ],
  ],
  name_ocean_prism: [
    ['深海冰晶', '深海冰晶', 'Glacier Indigo', '氷河インディゴ', '빙하 인디고', 'Ледниковый индиго', 'Indigo glacier', 'Gletscher-Indigo', 'Índigo glaciar', 'Índigo glacial'],
    [
      '永久渐变昵称。凛冽冰晶青蓝渐入深海靛紫，极客审美首选。',
      '永久漸變暱稱。凜冽冰晶青藍漸入深海靛紫，極客審美首選。',
      'Permanent gradient nickname flowing from glacier cyan to deep indigo.',
      '永久グラデーション装飾。氷晶シアンから深海インディゴへ流れるクールな配色。',
      '영구 그라데이션 닉네임. 서늘한 빙하 시안에서 심해 인디고로 흐르는 세련된 톤.',
      'Постоянный градиент ника от ледникового циана к глубокому индиго.',
      'Dégradé permanent de pseudo du cyan glacier à l’indigo profond.',
      'Dauerhafter Farbverlauf von Gletscher-Cyan zu tiefem Indigo.',
      'Degradado permanente de apodo de cian glaciar a índigo profundo.',
      'Degradê permanente de apelido de ciano glacial a índigo profundo.',
    ],
  ],
  name_obsidian_gold: [
    ['黑曜鎏金', '黑曜鎏金', 'Obsidian Gold', '黒曜ゴールド', '흑요 유금', 'Обсидиановое золото', 'Or obsidienne', 'Obsidian-Gold', 'Oro obsidiana', 'Ouro obsidiana'],
    [
      '永久金属渐变昵称。浅色呈古铜深金，深色呈香槟 24K 鎏金质感。',
      '永久金屬漸變暱稱。淺色呈古銅深金，深色呈香檳 24K 鎏金質感。',
      'Permanent metallic gold gradient calibrated for both light and dark modes.',
      '永久メタリック装飾。ライトは重厚な古銅金、ダークは24Kシャンパンゴールドに最適化。',
      '영구 메탈릭 골드 닉네임. 라이트/다크 모드 각각에 최적화된 24K 유금 질감.',
      'Постоянный металлический золотой градиент, откалиброванный для светлой и тёмной тем.',
      'Dégradé métallique doré calibré pour les thèmes clair et sombre.',
      'Dauerhafter Metall-Goldverlauf, fein abgestimmt auf Hell- und Dunkelmodus.',
      'Degradado dorado metálico calibrado para modos claro y oscuro.',
      'Degradê dourado metálico calibrado para os modos claro e escuro.',
    ],
  ],
  name_sakura_quartz: [
    ['蔷薇石英', '薔薇石英', 'Rose Quartz', 'ローズクォーツ', '로즈 쿼츠', 'Розовый кварц', 'Quartz rose', 'Rosenquarz', 'Cuarzo rosa', 'Quartzo rosa'],
    [
      '永久渐变昵称。绯樱蔷薇渐染柔雾霞紫，柔和灵动。',
      '永久漸變暱稱。緋櫻薔薇漸染柔霧霞紫，柔和靈動。',
      'Permanent gradient nickname blending sakura rose into misty amethyst.',
      '永久グラデーション装飾。桜ローズから霞アメジストへ優雅に溶け込む配色。',
      '영구 그라데이션 닉네임. 벚꽃 로즈에서 안개빛 자수정으로 부드럽게 이어집니다.',
      'Постоянный градиент ника от розовой сакуры к дымчатому аметисту.',
      'Dégradé permanent de pseudo mêlant rose sakura et améthyste brumeuse.',
      'Dauerhafter Farbverlauf von Kirschblütenrosa zu zartem Amethyst.',
      'Degradado permanente de apodo de rosa sakura a amatista brumosa.',
      'Degradê permanente de apelido de rosa sakura a ametista nebulosa.',
    ],
  ],
  name_aurora_flow: [
    ['北极极光 · 流彩', '北極極光 · 流彩', 'Aurora Flow', 'オーロラ流彩', '오로라 플로우', 'Поток сияния', 'Flux boréal', 'Polarlicht-Fluss', 'Flujo boreal', 'Fluxo boreal'],
    [
      '动态流光昵称。翡翠绿、极光青与深邃靛紫在字面丝滑循环流淌。',
      '動態流光暱稱。翡翠綠、極光青與深邃靛紫在字面絲滑循環流淌。',
      'Animated aurora gradient flowing smoothly across emerald, teal, and indigo.',
      '動的オーロラ装飾。エメラルド、シアン、インディゴの光が文字上を滑らかに循環します。',
      '동적 오로라 닉네임. 에메랄드, 시안, 인디고 빛이 이름 위를 매끄럽게 순환합니다.',
      'Анимированное северное сияние, плавно переливающееся по буквам ника.',
      'Dégradé boréal animé glissant en douceur du vert émeraude à l’indigo.',
      'Animierter Polarlicht-Verlauf in Smaragd, Petrol und Indigo.',
      'Degradado boreal animado fluyendo entre esmeralda, turquesa e índigo.',
      'Degradê boreal animado fluindo suavemente entre esmeralda, turquesa e índigo.',
    ],
  ],
  name_solar_gold: [
    ['24K 鎏金 · 扫光', '24K 鎏金 · 掃光', '24K Gold Sheen', '24K純金スウィープ', '24K 유금 스윕', 'Блеск 24K золота', 'Reflet or 24K', '24K-Goldglanz', 'Destello oro 24K', 'Brilho ouro 24K'],
    [
      '动态鎏金昵称。如馆藏金属铭牌般定时斜掠镜面高光。',
      '動態鎏金暱稱。如館藏金屬銘牌般定時斜掠鏡面高光。',
      'Animated 24K bullion nickname with a periodic diagonal specular sheen.',
      '動的24Kゴールド装飾。金属プレートのように斜めの鏡面ハイライトが定期的に走ります。',
      '동적 24K 골드 닉네임. 금속 명판처럼 대각선 광택이 주기적으로 스쳐 지나갑니다.',
      'Анимированный золотой ник с периодическим зеркальным бликом по диагонали.',
      'Pseudo doré 24K animé traversé d’un reflet métallique diagonal périodique.',
      'Animierter 24K-Goldname mit regelmäßigem diagonalem Metallglanz.',
      'Apodo en oro 24K animado con un destello metálico diagonal periódico.',
      'Apelido em ouro 24K animado com brilho metálico diagonal periódico.',
    ],
  ],
  name_cyber_neon: [
    ['赛博霓虹 · 脉冲', '賽博霓虹 · 脈衝', 'Cyber Neon Pulse', 'サイバーネオン脈動', '사이버 네온 펄스', 'Кибер-неон пульс', 'Impulsion cyber néon', 'Cyber-Neon-Puls', 'Pulso ciberneón', 'Pulso ciberneon'],
    [
      '动态霓虹昵称。电光青与等离子紫流转辉映，深色模式自带微距柔晕。',
      '動態霓虹暱稱。電光青與等離子紫流轉輝映，深色模式自帶微距柔暈。',
      'Animated electric cyan-to-violet pulse with subtle dark-mode glow.',
      '動的ネオン装飾。電光シアンとプラズマ紫が脈動し、ダークでは繊細な発光を添えます。',
      '동적 네온 닉네임. 전기 시안과 플라즈마 퍼플이 순환하며 다크 모드에 은은한 광채를 더합니다.',
      'Анимированный электрический циан-фиолетовый пульс с мягким свечением в тёмной теме.',
      'Impulsion animée cyan électrique et violet plasma avec halo discret en mode sombre.',
      'Animierter Cyan-Violett-Neonpuls mit dezentem Leuchten im Dunkelmodus.',
      'Pulso animado cian eléctrico y violeta plasma con halo sutil en modo oscuro.',
      'Pulso animado ciano elétrico e violeta plasma com brilho suave no modo escuro.',
    ],
  ],
  name_vermilion_pulse: [
    ['炽焰朱砂 · 律动', '熾焰朱砂 · 律動', 'Vermilion Kinetic', '熾焔朱砂キネティック', '치염 주사 파동', 'Кинетика киновари', 'Vermillon cinétique', 'Zinnober-Kinetik', 'Bermellón cinético', 'Vermelhão cinético'],
    [
      '动态朱砂昵称。国际朱砂与熔金炽焰沿字符脉动流转。',
      '動態朱砂暱稱。國際朱砂與熔金熾焰沿字符脈動流轉。',
      'Animated kinetic vermilion-and-molten-gold wave flowing through your name.',
      '動的朱砂装飾。国際朱砂と溶融ゴールドの波が文字に沿って躍動します。',
      '동적 주사 닉네임. 스위스 주사와 용융 골드 파동이 이름을 따라 흐릅니다.',
      'Анимированная волна международной киновари и расплавленного золота.',
      'Onde cinétique animée de vermillon suisse et d’or en fusion.',
      'Animierte kinetische Welle aus Schweizer Zinnober und flüssigem Gold.',
      'Onda cinética animada de bermellón suizo y oro fundido.',
      'Onda cinética animada de vermelhão suíço e ouro fundido.',
    ],
  ],
  name_rainbow_prism: [
    ['全息棱镜 · 虹彩', '全息稜鏡 · 虹彩', 'Hologram Spectrum', 'ホログラム虹彩', '홀로그램 스펙트럼', 'Голограмма спектра', 'Spectre hologramme', 'Hologramm-Spektrum', 'Espectro holográfico', 'Espectro holográfico'],
    [
      '动态全光谱昵称。双极性独立校色的低刺眼全息虹彩，全站吸睛焦点。',
      '動態全光譜暱稱。雙極性獨立校色的低刺眼全息虹彩，全站吸睛焦點。',
      'Animated full-spectrum holographic sheen tuned for crisp legibility.',
      '動的フルスペクトル装飾。明暗それぞれに調色された上品なホログラム虹彩。',
      '동적 풀 스펙트럼 닉네임. 가독성을 지켜낸 눈부심 없는 홀로그램 무지개 광채.',
      'Анимированный голографический спектр с выверенной читаемостью в любой теме.',
      'Spectre holographique animé calibré pour une lisibilité impeccable.',
      'Animiertes holografisches Vollspektrum, fein abgestimmt auf hohe Lesbarkeit.',
      'Espectro holográfico animado calibrado para máxima legibilidad.',
      'Espectro holográfico animado calibrado para leitura nítida.',
    ],
  ],

  /* ── 8 Digital Identity Pass & Hover Card Themes ───────────────────────── */
  card_blueprint: [
    ['建筑蓝图 · 制图网格', '建築藍圖 · 製圖網格', 'Blueprint Grid', '建築ブループリント', '건축 블루프린트', 'Архитектурный чертёж', 'Plan bleu d’architecte', 'Blaupausen-Raster', 'Plano arquitectónico', 'Planta arquitetônica'],
    [
      '永久名片皮肤。为个人通行证、悬停名片与顶栏卡片铺上精密工程青蓝网格底纹。',
      '永久名片皮膚。為個人通行證、懸停名片與頂欄卡片鋪上精密工程青藍網格底紋。',
      'Permanent profile & hover card theme with crisp architectural cyan drafting grid.',
      '永久カード背景。プロフィールパスやホバーカードに精密な建築ブループリント方眼を纏わせます。',
      '영구 카드 스킨. 프로필 패스와 호버 카드에 정밀한 건축 청사진 격자를 입힙니다.',
      'Постоянная тема профиля и карточки с точным инженерным синим чертёжным фоном.',
      'Thème permanent de profil et carte survolée à grille bleue d’architecte.',
      'Dauerhaftes Profil- & Kartendesign mit präzisem Blaupausen-Raster.',
      'Tema permanente de perfil y tarjeta con cuadrícula azul de plano técnico.',
      'Tema permanente de perfil e cartão com grade azul de planta técnica.',
    ],
  ],
  card_ink_mountain: [
    ['水墨远山 · 宣纸叠嶂', '水墨遠山 · 宣紙疊嶂', 'Ink Mountain', '水墨遠山', '수묵 원산', 'Тушевые горы', 'Montagnes à l’encre', 'Tusche-Bergkette', 'Montañas en tinta', 'Montanhas em nanquim'],
    [
      '永久名片皮肤。淡墨层峦轮廓与烟岚渐变衬底，尽显东方山色意境。',
      '永久名片皮膚。淡墨層巒輪廓與煙嵐漸變襯底，盡顯東方山色意境。',
      'Permanent profile & hover card theme with layered misty mountain ink wash.',
      '永久カード背景。淡墨の重なる稜線と霧のグラデーションで山色の世界観を表現。',
      '영구 카드 스킨. 淡墨 산맥 실루엣과 안개 그라데이션으로 산수의 여운을 담았습니다.',
      'Постоянная тема карточки с многослойными силуэтами туманных гор в стиле туши.',
      'Thème permanent de carte aux silhouettes montagneuses brumeuses à l’encre.',
      'Dauerhaftes Kartendesign mit geschichteten Tusch-Bergsilhouetten im Nebel.',
      'Tema permanente de tarjeta con siluetas de montañas brumosas en tinta.',
      'Tema permanente de cartão com silhuetas de montanhas enevoadas em nanquim.',
    ],
  ],
  card_celadon_glaze: [
    ['青瓷冰裂 · 宋韵雅釉', '青瓷冰裂 · 宋韻雅釉', 'Celadon Glaze', '宋韻青磁釉', '청자 비색 유약', 'Глазурь селадон', 'Glaçure céladon', 'Seladon-Glasur', 'Esmalte celadón', 'Esmalte celadon'],
    [
      '永久名片皮肤。温润龙泉青瓷釉色顶栏与淡雅玉青底光，清冽端方。',
      '永久名片皮膚。溫潤龍泉青瓷釉色頂欄與淡雅玉青底光，清冽端方。',
      'Permanent profile & hover card theme dressed in serene Song celadon glaze.',
      '永久カード背景。温潤な龍泉青磁のヘッダー帯と淡い翡翠の光彩。',
      '영구 카드 스킨. 은은한 청자 헤더와 부드러운 비취빛 배경 광채를 더합니다.',
      'Постоянная тема карточки в спокойных оттенках глазури селадон.',
      'Thème permanent de carte habillé d’une douce glaçure céladon Song.',
      'Dauerhaftes Kartendesign in ruhiger Seladon-Porzellanglasur.',
      'Tema permanente de tarjeta revestido en sereno esmalte celadón.',
      'Tema permanente de cartão revestido em sereno esmalte celadon.',
    ],
  ],
  card_cinnabar_gold: [
    ['朱漆鎏金 · 馆藏铭牌', '朱漆鎏金 · 館藏銘牌', 'Cinnabar Bullion', '朱漆鎏金プレート', '주칠 유금 명판', 'Киноварь и золото', 'Laque cinabre & or', 'Zinnoberlack & Gold', 'Laca cinabrio y oro', 'Laca cinábrio e ouro'],
    [
      '永久名片皮肤。深朱漆顶带配暗金精密边线，仪式感与辨识度兼具。',
      '永久名片皮膚。深朱漆頂帶配暗金精密邊線，儀式感與辨識度兼具。',
      'Permanent profile & hover card theme pairing cinnabar lacquer with gilded trim.',
      '永久カード背景。深い朱漆のトップ帯と金彩アクセントの格調高い佇まい。',
      '영구 카드 스킨. 깊은 주칠 상단바와 은은한 금장 포인트의 고급스러운 명판.',
      'Постоянная тема карточки: глубокий киноварный лак и благородная позолота.',
      'Thème permanent associant laque cinabre profonde et finitions dorées.',
      'Dauerhaftes Kartendesign aus tiefem Zinnoberlack und vergoldeten Akzenten.',
      'Tema permanente que combina laca cinabrio profunda con ribetes dorados.',
      'Tema permanente que combina laca cinábrio profunda com detalhes dourados.',
    ],
  ],
  card_obsidian_bullion: [
    ['黑曜金砖 · 尊耀黑金', '黑曜金磚 · 尊耀黑金', 'Obsidian Bullion', '黒曜ブリオン', '흑요 골드 불리온', 'Обсидиановый слиток', 'Lingot obsidienne', 'Obsidian-Barren', 'Lingote obsidiana', 'Lingote obsidiana'],
    [
      '动态名片皮肤。碳黑金属斜拉丝底纹与 24K 镜面金芒定时掠过顶栏。',
      '動態名片皮膚。碳黑金屬斜拉絲底紋與 24K 鏡面金芒定時掠過頂欄。',
      'Animated carbon-black brushed bullion theme with a gentle 24K specular sweep.',
      '動的カード背景。カーボン黒の斜めヘアラインと24K金光スウィープ。',
      '동적 카드 스킨. 카본 블랙 브러시드 배경과 상단을 스치는 24K 황금 광택.',
      'Анимированная карбоново-чёрная тема с мягким 24K золотым бликом в шапке.',
      'Thème animé carbone brossé avec reflet doré 24K traversant l’en-tête.',
      'Animiertes gebürstetes Karbon-Design mit sanftem 24K-Goldglanz.',
      'Tema animado en carbono cepillado con un suave destello dorado 24K.',
      'Tema animado em carbono escovado com suave brilho dourado 24K.',
    ],
  ],
  card_cyber_grid: [
    ['赛博矩阵 · 脉冲扫描', '賽博矩陣 · 脈衝掃描', 'Cyber Matrix', 'サイバーマトリクス', '사이버 매트릭스', 'Кибер-матрица', 'Matrice cyber', 'Cyber-Matrix', 'Matriz cibernética', 'Matriz cibernética'],
    [
      '动态名片皮肤。电光青微点阵网格叠加顶部柔和呼吸扫描光带。',
      '動態名片皮膚。電光青微點陣網格疊加頂部柔和呼吸掃描光帶。',
      'Animated cyber cyan dot-matrix theme with a subtle breathing top scanline.',
      '動的カード背景。電光シアンのドットマトリクスと繊細なトップ走査光。',
      '동적 카드 스킨. 전기 시안 도트 매트릭스와 부드러운 상단 스캔 광선.',
      'Анимированная кибер-сетка с мягкой сканирующей полосой света.',
      'Thème animé à matrice de points cyan et faisceau de balayage doux.',
      'Animiertes Cyan-Punktmatrix-Design mit sanfter Scan-Lichtlinie.',
      'Tema animado de matriz de puntos cian con haz de escaneo suave.',
      'Tema animado de matriz de pontos ciano com feixe de varredura suave.',
    ],
  ],
  card_starfield: [
    ['子夜星图 · 天文星轨', '子夜星圖 · 天文星軌', 'Midnight Starfield', '真夜中の星図', '자정 성도', 'Полуночная карта звёзд', 'Carte stellaire de minuit', 'Mitternachts-Sternkarte', 'Mapa estelar nocturno', 'Mapa estelar noturno'],
    [
      '动态名片皮肤。深空子夜天文星轨圆弧与四角微闪星芒，静谧深邃。',
      '動態名片皮膚。深空子夜天文星軌圓弧與四角微閃星芒，靜謐深邃。',
      'Animated astronomical midnight star-chart arcs with twinkling starlight.',
      '動的カード背景。深淵な子夜の天文軌道アークと静かに瞬く星光。',
      '동적 카드 스킨. 깊은 자정의 천문 궤도 원호와 은은하게 반짝이는 별빛.',
      'Анимированная астрономическая карта звёздных орбит с мягким мерцанием.',
      'Thème animé d’arcs astronomiques nocturnes aux étoiles scintillantes.',
      'Animiertes astronomisches Sternkarten-Design mit dezent funkelndem Sternlicht.',
      'Tema animado de arcos astronómicos nocturnos con luz estelar titilante.',
      'Tema animado de arcos astronômicos noturnos com brilho estelar cintilante.',
    ],
  ],
  card_aurora_veil: [
    ['极光幕帘 · 柔光流彩', '極光幕簾 · 柔光流彩', 'Aurora Veil', 'オーロラヴェール', '오로라 베일', 'Завеса сияния', 'Voile boréal', 'Polarlicht-Schleier', 'Velo boreal', 'Véu boreal'],
    [
      '动态名片皮肤。北极极光翡翠与蓝紫柔雾在名片顶部缓缓流淌。',
      '動態名片皮膚。北極極光翡翠與藍紫柔霧在名片頂部緩緩流淌。',
      'Animated northern lights aurora veil drifting softly across your pass header.',
      '動的カード背景。翡翠と青紫のオーロラヴェールがカード上部をゆったり漂います。',
      '동적 카드 스킨. 에메랄드와 청자빛 오로라 안개가 카드 상단을 유유히 흐릅니다.',
      'Анимированная завеса северного сияния, плавно плывущая по шапке карточки.',
      'Voile boréal animé en émeraude et indigo dérivant sur l’en-tête.',
      'Animierter Polarlicht-Schleier in Smaragd und Indigo im Kartenkopf.',
      'Velo boreal animado en esmeralda e índigo fluyendo en el encabezado.',
      'Véu boreal animado em esmeralda e índigo deslizando pelo cabeçalho.',
    ],
  ],

  /* ── 7 Custom Swiss Seal Ink & Material Finishes ───────────────────────── */
  seal_cinnabar: [
    ['古法朱砂印', '古法朱砂印', 'Cinnabar Paste', '古法朱肉印', '고법 주사 인장', 'Киноварная паста', 'Pâte cinabre', 'Zinnober-Siegelpaste', 'Pasta cinabrio', 'Pasta cinábrio'],
    [
      '永久方印材质。传统高饱和朱红印泥双线边与淡朱底衬，古典鲜明。',
      '永久方印材質。傳統高飽和朱紅印泥雙線邊與淡朱底襯，古典鮮明。',
      'Permanent seal finish in traditional vermilion cinnabar stamp ink.',
      '永久印章素材。伝統的な高彩度朱肉の趣を再現した鮮烈な方印。',
      '영구 인장 재질. 전통 고채도 주사 인주의 클래식하고 선명한 질감.',
      'Постоянная отделка печати в оттенке традиционной киноварной штемпельной пасты.',
      'Finition permanente de sceau en encre cinabre traditionnelle.',
      'Dauerhaftes Siegel-Finish in klassischer Zinnober-Stempeltinte.',
      'Acabado permanente de sello en tinta tradicional de cinabrio.',
      'Acabamento permanente de selo em tinta tradicional de cinábrio.',
    ],
  ],
  seal_ink_reverse: [
    ['玄墨反白印', '玄墨反白印', 'Obsidian Reverse', '玄墨白抜き印', '현묵 반전 인장', 'Чёрная инверсия', 'Sceau encre inversée', 'Obsidian-Negativsiegel', 'Sello tinta invertida', 'Selo tinta invertida'],
    [
      '永久方印材质。硬朗碳黑实底配纸白反刻印文，瑞士工业感拉满。',
      '永久方印材質。硬朗碳黑實底配紙白反刻印文，瑞士工業感拉滿。',
      'Permanent inverted obsidian seal stamp with razor-sharp contrast.',
      '永久印章素材。硬質な黒地に白抜き印文のスイス工業ミニマルスタイル。',
      '영구 인장 재질. 단단한 흑색 바탕에 선명한 반전 각인 스타일.',
      'Постоянная инвертированная обсидиановая печать с бритвенным контрастом.',
      'Sceau obsidienne inversé permanent au contraste ultra-net.',
      'Dauerhaftes invertiertes Obsidian-Siegel mit messerscharfem Kontrast.',
      'Sello obsidiana invertido permanente con contraste nítido.',
      'Selo obsidiana invertido permanente com contraste nítido.',
    ],
  ],
  seal_cobalt: [
    ['珐琅钴蓝印', '琺瑯鈷藍印', 'Cobalt Enamel', 'コバルト琺瑯印', '코발트 법랑 인장', 'Кобальтовая эмаль', 'Émail bleu cobalt', 'Kobalt-Emaille', 'Esmalte cobalto', 'Esmalte cobalto'],
    [
      '永久方印材质。纯正国际克莱因钴蓝珐琅章面，沉稳冷峻。',
      '永久方印材質。純正國際克萊因鈷藍琺瑯章面，沉穩冷峻。',
      'Permanent Swiss Klein cobalt blue enamel seal finish.',
      '永久印章素材。静謐で精悍なクラインコバルトの琺瑯印面。',
      '영구 인장 재질. 차분하고 정밀한 스위스 코발트 블루 법랑 질감.',
      'Постоянная отделка печати в стиле швейцарской кобальтовой эмали.',
      'Finition permanente en émail bleu cobalt suisse.',
      'Dauerhaftes Siegel-Finish in Schweizer Kobalt-Emaille.',
      'Acabado permanente de sello en esmalte azul cobalto suizo.',
      'Acabamento permanente de selo em esmalte azul cobalto suíço.',
    ],
  ],
  seal_jade: [
    ['苍玉翠釉印', '蒼玉翠釉印', 'Celadon Stamp', '蒼玉青磁印', '창옥 비취 인장', 'Нефритовая глазурь', 'Sceau jade céladon', 'Jade-Glasur-Siegel', 'Sello jade celadón', 'Selo jade celadon'],
    [
      '永久方印材质。温润青玉松绿釉底与墨青印文，清雅耐看。',
      '永久方印材質。溫潤青玉松綠釉底與墨青印文，清雅耐看。',
      'Permanent warm celadon jade ceramic glaze finish for your personal seal.',
      '永久印章素材。温潤な青玉グリーン釉と端正な墨青文字。',
      '영구 인장 재질. 온화한 청옥 유약 바탕과 차분한 송록빛 인문.',
      'Постоянная отделка печати в тёплой керамической нефритовой глазури.',
      'Finition permanente en glaçure céramique jade céladon.',
      'Dauerhaftes Siegel-Finish in warmer Seladon-Keramikglasur.',
      'Acabado permanente en esmalte cerámico jade celadón.',
      'Acabamento permanente em esmalte cerâmico jade celadon.',
    ],
  ],
  seal_obsidian_gold: [
    ['曜石暗金印', '曜石暗金印', 'Obsidian Gold Seal', '黒曜暗金印', '흑요 암금 인장', 'Обсидиан и золото', 'Sceau obsidienne & or', 'Obsidian-Goldsiegel', 'Sello obsidiana y oro', 'Selo obsidiana e ouro'],
    [
      '永久方印材质。曜石碳黑底板镌刻 24K 亮金印文，低调奢华。',
      '永久方印材質。曜石碳黑底板鐫刻 24K 亮金印文，低調奢華。',
      'Permanent obsidian carbon seal engraved with luminous 24K gold ink.',
      '永久印章素材。漆黒の黒曜ベースに24K純金文字を刻んだ重厚な方印。',
      '영구 인장 재질. 흑요석 바탕 위에 24K 금빛 문자를 새긴 품격 있는 인장.',
      'Постоянная чёрная обсидиановая печать с золотой 24K гравировкой.',
      'Sceau carbone obsidienne gravé à l’encre d’or 24K lumineuse.',
      'Dauerhaftes Obsidian-Siegel mit leuchtender 24K-Goldgravur.',
      'Sello de obsidiana grabado con tinta luminosa de oro 24K.',
      'Selo de obsidiana gravado com tinta luminosa de ouro 24K.',
    ],
  ],
  seal_gilded_sheen: [
    ['24K 鎏金印 · 动态', '24K 鎏金印 · 動態', 'Gilded Gold Sheen', '24K鎏金スウィープ印', '24K 유금 동적 인장', 'Золотая печать 24K', 'Sceau doré 24K animé', '24K-Goldglanz-Siegel', 'Sello oro 24K animado', 'Selo ouro 24K animado'],
    [
      '动态方印材质。拉丝 24K 金章表面定时斜掠镜面高光。',
      '動態方印材質。拉絲 24K 金章表面定時斜掠鏡面高光。',
      'Animated brushed 24K bullion seal with a crisp diagonal light sweep.',
      '動的印章素材。ヘアライン24K金印の表面を鏡面ハイライトが斜めに駆け抜けます。',
      '동적 인장 재질. 브러시드 24K 금장 표면을 대각선 광택이 스쳐 지나갑니다.',
      'Анимированная печать из матового золота 24K с диагональным бликом.',
      'Sceau animé en or brossé 24K parcouru d’un éclat diagonal.',
      'Animiertes gebürstetes 24K-Goldsiegel mit diagonalem Lichtglanz.',
      'Sello animado en oro cepillado 24K con destello diagonal.',
      'Selo animado em ouro escovado 24K com brilho diagonal.',
    ],
  ],
  seal_holo_prism: [
    ['全息棱镜印 · 动态', '全息稜鏡印 · 動態', 'Hologram Seal', 'ホログラム稜鏡印', '홀로그램 프리즘 인장', 'Голографическая печать', 'Sceau prisme holo', 'Hologramm-Siegel', 'Sello prisma holo', 'Selo prisma holo'],
    [
      '动态方印材质。细腻全息虹彩渐变细框随流光缓缓流转。',
      '動態方印材質。細膩全息虹彩漸變細框隨流光緩緩流轉。',
      'Animated iridescent holographic prism rim for your Swiss square seal.',
      '動的印章素材。繊細なホログラム虹彩フレームがゆっくりと煌めく方印。',
      '동적 인장 재질. 은은한 홀로그램 무지개 테두리가 부드럽게 순환하는 인장.',
      'Анимированная голографическая переливающаяся окантовка для вашей печати.',
      'Bordure prismatique holographique animée pour votre sceau suisse.',
      'Animierter holografischer Prismenrand für dein Schweizer Siegel.',
      'Borde prismático holográfico animado para tu sello suizo.',
      'Borda prismática holográfica animada para o seu selo suíço.',
    ],
  ],
}

const ALL_COSMETIC_AND_V2_ITEMS: Record<string, [TenTuple, TenTuple]> = {
  ...RAW_COSMETIC_ITEMS,
  ...MARKET_V2_PROPS_I18N,
  ...MARKET_V2_NAMES_CARDS_I18N,
  ...MARKET_V2_SEALS_FLOORS_I18N,
}

export const COSMETIC_ITEMS_I18N: Record<Language, Record<string, CosmeticItemLocale>> = LANGS.reduce(
  (acc, lang, idx) => {
    const map: Record<string, CosmeticItemLocale> = {}
    for (const [key, [names, descs]] of Object.entries(ALL_COSMETIC_AND_V2_ITEMS)) {
      map[key] = { name: names[idx], desc: descs[idx] }
    }
    acc[lang] = map
    return acc
  },
  {} as Record<Language, Record<string, CosmeticItemLocale>>,
)

export type CosmeticSubFilterKey =
  | 'all'
  | 'name_style'
  | 'card_theme'
  | 'seal_style'
  | 'floor_style'
  | 'animated'
  | 'owned'

export interface CosmeticsUiCopy {
  shopFilterLabel: string
  subAll: (n: number) => string
  subNameStyle: (n: number) => string
  subCardTheme: (n: number) => string
  subSealStyle: (n: number) => string
  subFloorStyle: (n: number) => string
  subAnimated: (n: number) => string
  subOwned: (n: number) => string
  slotNameStyle: string
  slotCardTheme: string
  slotSealStyle: string
  slotFloorStyle: string
  bagWardrobeTitle: string
  bagWardrobeSub: string
  bagWardrobeEmpty: string
  bagEquipBtn: string
  bagUnequipBtn: string
  bagEquippedTag: string
  livePreviewTag: string
  sampleUserName: string
  sampleSealText: string
  forgeSealHint: string
  forgeSealCta: string
  toastCosmeticEquipped: (slotLabel: string, name: string) => string
  toastCosmeticUnequipped: (slotLabel: string) => string
  toastStyleBoxUnlocked: (slotLabel: string, name: string) => string
  toastStyleBoxRefund: (coins: number, unit: string) => string
  toastBundleUnpacked: (unlocked: number, refunded: number, unit: string) => string
  toastAiQuotaBoost: (bonusToday: number) => string
  toastMedalSlotUpgraded: (slots: number) => string
  medalSlotLabel: (current: number, max: number) => string
  medalSlotMaxTag: string
  medalSlotUpgradeLink: string
  highlightStampVermilion: string
  highlightStampEmerald: string
  highlightStampGold: string
  highlightStampAurora: string
  highlightPickerTitle: string
  tipWaiverUsedTag: string
  styleBoxDescShort: string
}

export const COSMETICS_UI: Record<Language, CosmeticsUiCopy> = {
  zh: {
    shopFilterLabel: '风尚装扮',
    subAll: (n) => `全部装扮 (${n})`,
    subNameStyle: (n) => `昵称配色 (${n})`,
    subCardTheme: (n) => `名片皮肤 (${n})`,
    subSealStyle: (n) => `方印材质 (${n})`,
    subFloorStyle: (n) => `楼层边线 (${n})`,
    subAnimated: (n) => `动态流光 (${n})`,
    subOwned: (n) => `我已拥有 (${n})`,
    slotNameStyle: '昵称配色',
    slotCardTheme: '名片皮肤',
    slotSealStyle: '方印材质',
    slotFloorStyle: '楼层边线',
    bagWardrobeTitle: '我的风尚装扮衣橱',
    bagWardrobeSub: '已解锁的昵称配色、名片皮肤、方印材质与楼层墨韵边线可随时一键佩戴或卸下，全站即时生效。',
    bagWardrobeEmpty: '尚未收藏任何风尚装扮，去市集挑一款心仪配色或开启装扮盲盒吧。',
    bagEquipBtn: '佩戴装扮',
    bagUnequipBtn: '卸下恢复默认',
    bagEquippedTag: '佩戴中',
    livePreviewTag: '实时预览',
    sampleUserName: '山色旅人',
    sampleSealText: '山色',
    forgeSealHint: '尚未铸造方印，铸造后即刻生效',
    forgeSealCta: '去铸造方印',
    toastCosmeticEquipped: (slot, name) => `已佩戴${slot}「${name}」，全站已实时生效`,
    toastCosmeticUnequipped: (slot) => `已卸下${slot}，恢复默认样式`,
    toastStyleBoxUnlocked: (slot, name) => `盲盒惊喜！解锁永久${slot}「${name}」`,
    toastStyleBoxRefund: (coins, unit) => `该品类装扮已全收集！盲盒自动返还 +${coins} ${unit}`,
    toastBundleUnpacked: (u, r, unit) =>
      r > 0
        ? `礼盒拆封成功！新解锁 ${u} 款装扮，已拥有重复项折算返还 +${r} ${unit}`
        : `礼盒拆封成功！一次性解锁全套 ${u} 款永久风尚装扮`,
    toastAiQuotaBoost: (b) => `@AI 灵感扩容卡已激活！今日配额额外 +${b} 次，当前冷却已清零`,
    toastMedalSlotUpgraded: (s) => `3D 勋章展示槽位已永久扩容至 ${s} 枚！`,
    medalSlotLabel: (c, m) => `已佩戴 ${c}/${m}`,
    medalSlotMaxTag: '已扩容至满级 5 槽',
    medalSlotUpgradeLink: '扩容展示槽位',
    highlightStampVermilion: '朱砂推荐',
    highlightStampEmerald: '翡翠推荐',
    highlightStampGold: '鎏金尊耀',
    highlightStampAurora: '极光流彩',
    highlightPickerTitle: '选择高亮卡色系',
    tipWaiverUsedTag: '已核销免损券 · 100% 实收',
    styleBoxDescShort: '必得 1 款未拥有装扮',
  },
  'zh-TW': {
    shopFilterLabel: '風尚裝扮',
    subAll: (n) => `全部裝扮 (${n})`,
    subNameStyle: (n) => `暱稱配色 (${n})`,
    subCardTheme: (n) => `名片皮膚 (${n})`,
    subSealStyle: (n) => `方印材質 (${n})`,
    subFloorStyle: (n) => `樓層邊線 (${n})`,
    subAnimated: (n) => `動態流光 (${n})`,
    subOwned: (n) => `我已擁有 (${n})`,
    slotNameStyle: '暱稱配色',
    slotCardTheme: '名片皮膚',
    slotSealStyle: '方印材質',
    slotFloorStyle: '樓層邊線',
    bagWardrobeTitle: '我的風尚裝扮衣櫥',
    bagWardrobeSub: '已解鎖的暱稱配色、名片皮膚、方印材質與樓層墨韻邊線可隨時一鍵佩戴或卸下，全站即時生效。',
    bagWardrobeEmpty: '尚未收藏任何風尚裝扮，去市集挑一款心儀配色或開啟裝扮盲盒吧。',
    bagEquipBtn: '佩戴裝扮',
    bagUnequipBtn: '卸下恢復預設',
    bagEquippedTag: '佩戴中',
    livePreviewTag: '即時預覽',
    sampleUserName: '山色旅人',
    sampleSealText: '山色',
    forgeSealHint: '尚未鑄造方印，鑄造後即刻生效',
    forgeSealCta: '去鑄造方印',
    toastCosmeticEquipped: (slot, name) => `已佩戴${slot}「${name}」，全站已即時生效`,
    toastCosmeticUnequipped: (slot) => `已卸下${slot}，恢復預設樣式`,
    toastStyleBoxUnlocked: (slot, name) => `盲盒驚喜！解鎖永久${slot}「${name}」`,
    toastStyleBoxRefund: (coins, unit) => `該品類裝扮已全收集！盲盒自動返還 +${coins} ${unit}`,
    toastBundleUnpacked: (u, r, unit) =>
      r > 0
        ? `禮盒拆封成功！新解鎖 ${u} 款裝扮，已擁有重複項折算返還 +${r} ${unit}`
        : `禮盒拆封成功！一次性解鎖全套 ${u} 款永久風尚裝扮`,
    toastAiQuotaBoost: (b) => `@AI 靈感擴容卡已啟用！今日配額額外 +${b} 次，目前冷卻已清零`,
    toastMedalSlotUpgraded: (s) => `3D 勳章展示槽位已永久擴容至 ${s} 枚！`,
    medalSlotLabel: (c, m) => `已佩戴 ${c}/${m}`,
    medalSlotMaxTag: '已擴容至滿級 5 槽',
    medalSlotUpgradeLink: '擴容展示槽位',
    highlightStampVermilion: '朱砂推薦',
    highlightStampEmerald: '翡翠推薦',
    highlightStampGold: '鎏金尊耀',
    highlightStampAurora: '極光流彩',
    highlightPickerTitle: '選擇高亮卡色系',
    tipWaiverUsedTag: '已核銷免損券 · 100% 實收',
    styleBoxDescShort: '必得 1 款未擁有裝扮',
  },
  en: {
    shopFilterLabel: 'Identity Styles',
    subAll: (n) => `All Styles (${n})`,
    subNameStyle: (n) => `Name Colors (${n})`,
    subCardTheme: (n) => `Card Themes (${n})`,
    subSealStyle: (n) => `Seal Finishes (${n})`,
    subFloorStyle: (n) => `Floor Spines (${n})`,
    subAnimated: (n) => `Animated (${n})`,
    subOwned: (n) => `Owned (${n})`,
    slotNameStyle: 'Name Color',
    slotCardTheme: 'Card Theme',
    slotSealStyle: 'Seal Finish',
    slotFloorStyle: 'Floor Spine',
    bagWardrobeTitle: 'Identity Style Wardrobe',
    bagWardrobeSub: 'Equip or clear your unlocked nickname colors, card themes, seal finishes, and floor spines anytime.',
    bagWardrobeEmpty: 'No identity styles unlocked yet. Browse the market or open a Style Mystery Box.',
    bagEquipBtn: 'Equip',
    bagUnequipBtn: 'Unequip',
    bagEquippedTag: 'Equipped',
    livePreviewTag: 'Live Preview',
    sampleUserName: 'Shanse Traveler',
    sampleSealText: 'SHANSE',
    forgeSealHint: 'Forge your personal seal to apply this finish',
    forgeSealCta: 'Forge Seal',
    toastCosmeticEquipped: (slot, name) => `${slot} equipped: "${name}"`,
    toastCosmeticUnequipped: (slot) => `${slot} cleared back to default`,
    toastStyleBoxUnlocked: (slot, name) => `Unlocked permanent ${slot}: "${name}"!`,
    toastStyleBoxRefund: (coins, unit) => `Pool complete! Refunded +${coins} ${unit}`,
    toastBundleUnpacked: (u, r, unit) =>
      r > 0
        ? `Set opened! Unlocked ${u} new styles & refunded +${r} ${unit} for duplicates`
        : `Set opened! Unlocked all ${u} permanent identity styles`,
    toastAiQuotaBoost: (b) => `@AI Quota Boost active! Today’s extra quota is now +${b} & cooldown cleared`,
    toastMedalSlotUpgraded: (s) => `3D Medal showcase permanently upgraded to ${s} slots!`,
    medalSlotLabel: (c, m) => `Equipped ${c}/${m}`,
    medalSlotMaxTag: 'Max 5 Slots',
    medalSlotUpgradeLink: 'Expand Slots',
    highlightStampVermilion: 'SPOTLIGHT',
    highlightStampEmerald: 'EMERALD',
    highlightStampGold: '24K GOLD',
    highlightStampAurora: 'AURORA',
    highlightPickerTitle: 'Choose Spotlight Color',
    tipWaiverUsedTag: 'Zero-Burn Shield · 100% Net',
    styleBoxDescShort: '1 guaranteed unowned style',
  },
  ja: {
    shopFilterLabel: 'スタイル装飾',
    subAll: (n) => `すべて (${n})`,
    subNameStyle: (n) => `名前配色 (${n})`,
    subCardTheme: (n) => `カード背景 (${n})`,
    subSealStyle: (n) => `印章素材 (${n})`,
    subFloorStyle: (n) => `投稿ライン (${n})`,
    subAnimated: (n) => `動的エフェクト (${n})`,
    subOwned: (n) => `所持済み (${n})`,
    slotNameStyle: '名前配色',
    slotCardTheme: 'カード背景',
    slotSealStyle: '印章素材',
    slotFloorStyle: '投稿ライン',
    bagWardrobeTitle: 'スタイル装飾クローゼット',
    bagWardrobeSub: '解放済みの名前配色・カード背景・印章素材・投稿ラインをいつでもワンクリックで着脱できます。',
    bagWardrobeEmpty: 'スタイル装飾はまだありません。市集やスタイル盲盒から解放してみましょう。',
    bagEquipBtn: '装着する',
    bagUnequipBtn: '外す',
    bagEquippedTag: '装着中',
    livePreviewTag: 'ライブプレビュー',
    sampleUserName: '山色の旅人',
    sampleSealText: '山色',
    forgeSealHint: '個人印章を作成すると適用されます',
    forgeSealCta: '印章を作成',
    toastCosmeticEquipped: (slot, name) => `${slot}「${name}」を装着しました`,
    toastCosmeticUnequipped: (slot) => `${slot}をデフォルトに戻しました`,
    toastStyleBoxUnlocked: (slot, name) => `永久${slot}「${name}」を解放しました！`,
    toastStyleBoxRefund: (coins, unit) => `コンプリート済み！+${coins} ${unit} を返還しました`,
    toastBundleUnpacked: (u, r, unit) =>
      r > 0
        ? `セット開封！新規 ${u} 種を解放し、重複分 +${r} ${unit} を返還しました`
        : `セット開封！全 ${u} 種の永久スタイル装飾を解放しました`,
    toastAiQuotaBoost: (b) => `@AI 利用枠を拡張しました（本日追加 +${b} 回・クールダウン解除）`,
    toastMedalSlotUpgraded: (s) => `3D 勲章の装着上限が永久に ${s} 枠へ拡張されました！`,
    medalSlotLabel: (c, m) => `装着中 ${c}/${m}`,
    medalSlotMaxTag: '最大5枠到達',
    medalSlotUpgradeLink: '装着枠を拡張',
    highlightStampVermilion: '朱砂推薦',
    highlightStampEmerald: '翡翠推薦',
    highlightStampGold: '24K鎏金',
    highlightStampAurora: 'オーロラ',
    highlightPickerTitle: 'ハイライト色を選択',
    tipWaiverUsedTag: '免除券適用 · 100%到達',
    styleBoxDescShort: '未所持スタイル1種確定',
  },
  ko: {
    shopFilterLabel: '스타일 꾸미기',
    subAll: (n) => `전체 (${n})`,
    subNameStyle: (n) => `닉네임 색상 (${n})`,
    subCardTheme: (n) => `카드 스킨 (${n})`,
    subSealStyle: (n) => `인장 재질 (${n})`,
    subFloorStyle: (n) => `게시글 라인 (${n})`,
    subAnimated: (n) => `애니메이션 (${n})`,
    subOwned: (n) => `보유 중 (${n})`,
    slotNameStyle: '닉네임 색상',
    slotCardTheme: '카드 스킨',
    slotSealStyle: '인장 재질',
    slotFloorStyle: '게시글 라인',
    bagWardrobeTitle: '내 스타일 옷장',
    bagWardrobeSub: '보유한 닉네임 색상, 카드 스킨, 인장 재질, 게시글 라인을 언제든 원클릭으로 착용·해제하세요.',
    bagWardrobeEmpty: '아직 보유한 스타일 꾸미기가 없습니다. 마켓이나 미스터리 박스를 확인해 보세요.',
    bagEquipBtn: '착용하기',
    bagUnequipBtn: '착용 해제',
    bagEquippedTag: '착용 중',
    livePreviewTag: '실시간 미리보기',
    sampleUserName: '산색 여행자',
    sampleSealText: '산색',
    forgeSealHint: '맞춤 인장을 먼저 각인하면 즉시 적용됩니다',
    forgeSealCta: '인장 각인',
    toastCosmeticEquipped: (slot, name) => `${slot} 「${name}」 착용 완료`,
    toastCosmeticUnequipped: (slot) => `${slot} 기본 스타일로 복원됨`,
    toastStyleBoxUnlocked: (slot, name) => `영구 ${slot} 「${name}」 해금!`,
    toastStyleBoxRefund: (coins, unit) => `해당 컬렉션 완성! +${coins} ${unit} 환급`,
    toastBundleUnpacked: (u, r, unit) =>
      r > 0
        ? `세트 개봉 완료! 신규 ${u}종 해금 및 중복 항목 +${r} ${unit} 환급`
        : `세트 개봉 완료! 영구 스타일 ${u}종을 모두 해금했습니다`,
    toastAiQuotaBoost: (b) => `@AI 한도 확장 완료! 오늘 추가 호출 +${b}회 및 쿨타임 초기화`,
    toastMedalSlotUpgraded: (s) => `3D 훈장 장착 슬롯이 영구 ${s}칸으로 확장되었습니다!`,
    medalSlotLabel: (c, m) => `장착 ${c}/${m}`,
    medalSlotMaxTag: '최대 5칸 달성',
    medalSlotUpgradeLink: '슬롯 확장',
    highlightStampVermilion: '주사 추천',
    highlightStampEmerald: '비취 추천',
    highlightStampGold: '24K 황금',
    highlightStampAurora: '오로라',
    highlightPickerTitle: '하이라이트 색상 선택',
    tipWaiverUsedTag: '면제권 적용 · 100% 전달',
    styleBoxDescShort: '미보유 스타일 1종 확정',
  },
  ru: {
    shopFilterLabel: 'Оформление',
    subAll: (n) => `Все (${n})`,
    subNameStyle: (n) => `Цвета ника (${n})`,
    subCardTheme: (n) => `Фоны карт (${n})`,
    subSealStyle: (n) => `Печати (${n})`,
    subFloorStyle: (n) => `Линии постов (${n})`,
    subAnimated: (n) => `Анимация (${n})`,
    subOwned: (n) => `Куплено (${n})`,
    slotNameStyle: 'Цвет ника',
    slotCardTheme: 'Фон карточки',
    slotSealStyle: 'Отделка печати',
    slotFloorStyle: 'Линия поста',
    bagWardrobeTitle: 'Гардероб оформления',
    bagWardrobeSub: 'Надевайте или снимайте цвета ника, темы карточек, печати и линии постов в один клик.',
    bagWardrobeEmpty: 'Оформление пока не открыто. Загляните на рынок или откройте мистери-бокс.',
    bagEquipBtn: 'Надеть',
    bagUnequipBtn: 'Снять',
    bagEquippedTag: 'Активно',
    livePreviewTag: 'Предпросмотр',
    sampleUserName: 'Путник Шаньсэ',
    sampleSealText: 'SHANSE',
    forgeSealHint: 'Сначала создайте личную печать',
    forgeSealCta: 'Создать печать',
    toastCosmeticEquipped: (slot, name) => `${slot} «${name}» активирован`,
    toastCosmeticUnequipped: (slot) => `${slot} сброшен к стандартному`,
    toastStyleBoxUnlocked: (slot, name) => `Открыт постоянный стиль (${slot}): «${name}»!`,
    toastStyleBoxRefund: (coins, unit) => `Коллекция собрана! Возвращено +${coins} ${unit}`,
    toastBundleUnpacked: (u, r, unit) =>
      r > 0
        ? `Набор открыт! Новых стилей: ${u}, возврат за дубли: +${r} ${unit}`
        : `Набор открыт! Разблокировано ${u} постоянных стилей`,
    toastAiQuotaBoost: (b) => `Квота @AI расширена (+${b} сегодня), кулдаун сброшен`,
    toastMedalSlotUpgraded: (s) => `Лимит 3D-медалей навсегда увеличен до ${s} слотов!`,
    medalSlotLabel: (c, m) => `Надето ${c}/${m}`,
    medalSlotMaxTag: 'Макс. 5 слотов',
    medalSlotUpgradeLink: 'Расширить слоты',
    highlightStampVermilion: 'КИНОВАРЬ',
    highlightStampEmerald: 'ИЗУМРУД',
    highlightStampGold: 'ЗОЛОТО 24K',
    highlightStampAurora: 'АВРОРА',
    highlightPickerTitle: 'Цвет выделения',
    tipWaiverUsedTag: 'Без комиссии · 100%',
    styleBoxDescShort: '1 новый стиль гарантирован',
  },
  fr: {
    shopFilterLabel: 'Styles',
    subAll: (n) => `Tous (${n})`,
    subNameStyle: (n) => `Pseudos (${n})`,
    subCardTheme: (n) => `Cartes (${n})`,
    subSealStyle: (n) => `Sceaux (${n})`,
    subFloorStyle: (n) => `Filets (${n})`,
    subAnimated: (n) => `Animés (${n})`,
    subOwned: (n) => `Possédés (${n})`,
    slotNameStyle: 'Style de pseudo',
    slotCardTheme: 'Thème de carte',
    slotSealStyle: 'Finition de sceau',
    slotFloorStyle: 'Filet de message',
    bagWardrobeTitle: 'Garde-robe de style',
    bagWardrobeSub: 'Équipez ou retirez vos styles de pseudo, cartes, sceaux et filets de message en un clic.',
    bagWardrobeEmpty: 'Aucun style débloqué. Parcourez le marché ou ouvrez un coffret mystère.',
    bagEquipBtn: 'Équiper',
    bagUnequipBtn: 'Retirer',
    bagEquippedTag: 'Équipé',
    livePreviewTag: 'Aperçu réel',
    sampleUserName: 'Voyageur Shanse',
    sampleSealText: 'SHANSE',
    forgeSealHint: 'Forgez votre sceau personnel pour l’appliquer',
    forgeSealCta: 'Forger un sceau',
    toastCosmeticEquipped: (slot, name) => `${slot} équipé : « ${name} »`,
    toastCosmeticUnequipped: (slot) => `${slot} réinitialisé par défaut`,
    toastStyleBoxUnlocked: (slot, name) => `${slot} permanent débloqué : « ${name} » !`,
    toastStyleBoxRefund: (coins, unit) => `Collection complète ! +${coins} ${unit} remboursés`,
    toastBundleUnpacked: (u, r, unit) =>
      r > 0
        ? `Coffret ouvert ! ${u} nouveaux styles et +${r} ${unit} remboursés pour doublons`
        : `Coffret ouvert ! ${u} styles permanents débloqués`,
    toastAiQuotaBoost: (b) => `Quota @AI augmenté (+${b} aujourd’hui) et délai réinitialisé`,
    toastMedalSlotUpgraded: (s) => `Emplacements de médailles 3D étendus à ${s} en permanence !`,
    medalSlotLabel: (c, m) => `Équipées ${c}/${m}`,
    medalSlotMaxTag: 'Max 5 emplacements',
    medalSlotUpgradeLink: 'Agrandir les slots',
    highlightStampVermilion: 'VERMILLON',
    highlightStampEmerald: 'ÉMERAUDE',
    highlightStampGold: 'OR 24K',
    highlightStampAurora: 'AURORE',
    highlightPickerTitle: 'Choisir la couleur',
    tipWaiverUsedTag: 'Sans frais · 100 % net',
    styleBoxDescShort: '1 style non possédé garanti',
  },
  de: {
    shopFilterLabel: 'Stil-Dekor',
    subAll: (n) => `Alle (${n})`,
    subNameStyle: (n) => `Namensfarben (${n})`,
    subCardTheme: (n) => `Karten (${n})`,
    subSealStyle: (n) => `Siegel (${n})`,
    subFloorStyle: (n) => `Linien (${n})`,
    subAnimated: (n) => `Animiert (${n})`,
    subOwned: (n) => `Im Besitz (${n})`,
    slotNameStyle: 'Namensfarbe',
    slotCardTheme: 'Kartendesign',
    slotSealStyle: 'Siegel-Finish',
    slotFloorStyle: 'Beitragslinie',
    bagWardrobeTitle: 'Stil-Garderobe',
    bagWardrobeSub: 'Lege Namensfarben, Karten-Themes, Siegel und Beitragslinien jederzeit mit einem Klick an.',
    bagWardrobeEmpty: 'Noch keine Stile freigeschaltet. Stöbere im Markt oder öffne eine Überraschungsbox.',
    bagEquipBtn: 'Anlegen',
    bagUnequipBtn: 'Ablegen',
    bagEquippedTag: 'Aktiv',
    livePreviewTag: 'Live-Vorschau',
    sampleUserName: 'Shanse-Reisender',
    sampleSealText: 'SHANSE',
    forgeSealHint: 'Präge zuerst dein persönliches Siegel',
    forgeSealCta: 'Siegel prägen',
    toastCosmeticEquipped: (slot, name) => `${slot} angelegt: „${name}“`,
    toastCosmeticUnequipped: (slot) => `${slot} auf Standard zurückgesetzt`,
    toastStyleBoxUnlocked: (slot, name) => `Dauerhaft freigeschaltet (${slot}): „${name}“!`,
    toastStyleBoxRefund: (coins, unit) => `Sammlung komplett! +${coins} ${unit} erstattet`,
    toastBundleUnpacked: (u, r, unit) =>
      r > 0
        ? `Set geöffnet! ${u} neue Stile freigeschaltet & +${r} ${unit} für Duplikate erstattet`
        : `Set geöffnet! Alle ${u} dauerhaften Stile freigeschaltet`,
    toastAiQuotaBoost: (b) => `@AI-Kontingent erweitert (+${b} heute) & Cooldown zurückgesetzt`,
    toastMedalSlotUpgraded: (s) => `3D-Medaillen-Slots dauerhaft auf ${s} erweitert!`,
    medalSlotLabel: (c, m) => `Angelegt ${c}/${m}`,
    medalSlotMaxTag: 'Max. 5 Slots',
    medalSlotUpgradeLink: 'Slots erweitern',
    highlightStampVermilion: 'ZINNOBER',
    highlightStampEmerald: 'SMARAGD',
    highlightStampGold: '24K GOLD',
    highlightStampAurora: 'AURORA',
    highlightPickerTitle: 'Highlight-Farbe wählen',
    tipWaiverUsedTag: 'Gebührenfrei · 100 %',
    styleBoxDescShort: '1 neuer Stil garantiert',
  },
  es: {
    shopFilterLabel: 'Estilos',
    subAll: (n) => `Todos (${n})`,
    subNameStyle: (n) => `Apodos (${n})`,
    subCardTheme: (n) => `Tarjetas (${n})`,
    subSealStyle: (n) => `Sellos (${n})`,
    subFloorStyle: (n) => `Filetes (${n})`,
    subAnimated: (n) => `Animados (${n})`,
    subOwned: (n) => `Tuyos (${n})`,
    slotNameStyle: 'Color de apodo',
    slotCardTheme: 'Tema de tarjeta',
    slotSealStyle: 'Acabado de sello',
    slotFloorStyle: 'Filete lateral',
    bagWardrobeTitle: 'Armario de estilos',
    bagWardrobeSub: 'Equipa o quita colores de apodo, temas de tarjeta, sellos y filetes laterales al instante.',
    bagWardrobeEmpty: 'Aún no tienes estilos desbloqueados. Explora el mercado o abre una caja misteriosa.',
    bagEquipBtn: 'Equipar',
    bagUnequipBtn: 'Quitar',
    bagEquippedTag: 'Equipado',
    livePreviewTag: 'Vista previa',
    sampleUserName: 'Viajero Shanse',
    sampleSealText: 'SHANSE',
    forgeSealHint: 'Forja tu sello personal para aplicarlo',
    forgeSealCta: 'Forjar sello',
    toastCosmeticEquipped: (slot, name) => `${slot} equipado: «${name}»`,
    toastCosmeticUnequipped: (slot) => `${slot} restablecido por defecto`,
    toastStyleBoxUnlocked: (slot, name) => `¡${slot} permanente desbloqueado: «${name}»!`,
    toastStyleBoxRefund: (coins, unit) => `¡Colección completa! +${coins} ${unit} reembolsados`,
    toastBundleUnpacked: (u, r, unit) =>
      r > 0
        ? `¡Lote abierto! ${u} estilos nuevos y +${r} ${unit} reembolsados por duplicados`
        : `¡Lote abierto! ${u} estilos permanentes desbloqueados`,
    toastAiQuotaBoost: (b) => `¡Cupo @AI ampliado (+${b} hoy) y enfriamiento reiniciado!`,
    toastMedalSlotUpgraded: (s) => `¡Ranuras de medallas 3D ampliadas permanentemente a ${s}!`,
    medalSlotLabel: (c, m) => `Equipadas ${c}/${m}`,
    medalSlotMaxTag: 'Máx. 5 ranuras',
    medalSlotUpgradeLink: 'Ampliar ranuras',
    highlightStampVermilion: 'DESTACADO',
    highlightStampEmerald: 'ESMERALDA',
    highlightStampGold: 'ORO 24K',
    highlightStampAurora: 'AURORA',
    highlightPickerTitle: 'Elegir color de destaque',
    tipWaiverUsedTag: 'Sin tasa · 100 % neto',
    styleBoxDescShort: '1 estilo nuevo garantizado',
  },
  pt: {
    shopFilterLabel: 'Estilos',
    subAll: (n) => `Todos (${n})`,
    subNameStyle: (n) => `Apelidos (${n})`,
    subCardTheme: (n) => `Cartões (${n})`,
    subSealStyle: (n) => `Selos (${n})`,
    subFloorStyle: (n) => `Filetes (${n})`,
    subAnimated: (n) => `Animados (${n})`,
    subOwned: (n) => `Seus (${n})`,
    slotNameStyle: 'Cor de apelido',
    slotCardTheme: 'Tema de cartão',
    slotSealStyle: 'Acabamento de selo',
    slotFloorStyle: 'Filete lateral',
    bagWardrobeTitle: 'Guarda-roupa de estilos',
    bagWardrobeSub: 'Equipe ou remova cores de apelido, temas de cartão, selos e filetes laterais quando quiser.',
    bagWardrobeEmpty: 'Nenhum estilo desbloqueado ainda. Visite o mercado ou abra uma caixa misteriosa.',
    bagEquipBtn: 'Equipar',
    bagUnequipBtn: 'Remover',
    bagEquippedTag: 'Equipado',
    livePreviewTag: 'Prévia ao vivo',
    sampleUserName: 'Viajante Shanse',
    sampleSealText: 'SHANSE',
    forgeSealHint: 'Forje seu selo pessoal para aplicar',
    forgeSealCta: 'Forjar selo',
    toastCosmeticEquipped: (slot, name) => `${slot} equipado: "${name}"`,
    toastCosmeticUnequipped: (slot) => `${slot} restaurado ao padrão`,
    toastStyleBoxUnlocked: (slot, name) => `${slot} permanente desbloqueado: "${name}"!`,
    toastStyleBoxRefund: (coins, unit) => `Coleção completa! +${coins} ${unit} reembolsados`,
    toastBundleUnpacked: (u, r, unit) =>
      r > 0
        ? `Conjunto aberto! ${u} novos estilos e +${r} ${unit} reembolsados por duplicatas`
        : `Conjunto aberto! ${u} estilos permanentes desbloqueados`,
    toastAiQuotaBoost: (b) => `Cota @AI ampliada (+${b} hoje) e tempo de espera zerado!`,
    toastMedalSlotUpgraded: (s) => `Espaços de medalhas 3D ampliados permanentemente para ${s}!`,
    medalSlotLabel: (c, m) => `Equipadas ${c}/${m}`,
    medalSlotMaxTag: 'Máx. 5 espaços',
    medalSlotUpgradeLink: 'Ampliar espaços',
    highlightStampVermilion: 'DESTAQUE',
    highlightStampEmerald: 'ESMERALDA',
    highlightStampGold: 'OURO 24K',
    highlightStampAurora: 'AURORA',
    highlightPickerTitle: 'Escolher cor de destaque',
    tipWaiverUsedTag: 'Sem taxa · 100% líquido',
    styleBoxDescShort: '1 estilo novo garantido',
  },
}

export function getCosmeticsUiCopy(language: Language): CosmeticsUiCopy {
  return COSMETICS_UI[language] || COSMETICS_UI.en
}

export function getCosmeticSlotLabel(
  kind: 'name_style' | 'card_theme' | 'seal_style' | 'floor_style' | string,
  language: Language,
): string {
  const ui = getCosmeticsUiCopy(language)
  if (kind === 'name_style') return ui.slotNameStyle
  if (kind === 'card_theme') return ui.slotCardTheme
  if (kind === 'floor_style') return ui.slotFloorStyle
  return ui.slotSealStyle
}

export function getHighlightStampLabel(
  style: string | undefined | null,
  language: Language,
): string {
  const ui = getCosmeticsUiCopy(language)
  if (style === 'emerald') return ui.highlightStampEmerald
  if (style === 'gold') return ui.highlightStampGold
  if (style === 'aurora') return ui.highlightStampAurora
  return ui.highlightStampVermilion
}
