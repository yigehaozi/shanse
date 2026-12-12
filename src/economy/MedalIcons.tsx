import { useId } from 'react'

/**
 * 40 Original Handcrafted 3D Sculpted Metallic & Enamel Swiss Medallions for 山色 (Shanse).
 * Multi-layered 64×64 architectural relief geometry: 4 forged 3D metallic chassis shapes
 * (octagon, shield, diamond, hexagon), directional top-left studio lighting, recessed
 * cloisonné enamel wells, faceted 3D central reliefs, cast inner shadows, and specular sheen.
 * Zero external icon libraries, zero emojis, zero Unicode pseudo-icon characters.
 */

export type MedalTier = 'stone' | 'ink' | 'vermilion' | 'gold'
export type MedalChassis = 'octagon' | 'shield' | 'diamond' | 'hexagon'

export const MEDAL_CHASSIS_OPTIONS: { key: MedalChassis; labelZh: string; labelEn: string }[] = [
  { key: 'octagon', labelZh: '八角切面', labelEn: 'Octagon' },
  { key: 'shield', labelZh: '盾形仪仗', labelEn: 'Shield' },
  { key: 'diamond', labelZh: '菱形晶盾', labelEn: 'Diamond' },
  { key: 'hexagon', labelZh: '六角铭牌', labelEn: 'Hexagon' },
]

export interface MedalIconOption {
  key: string
  labelZh: string
  labelEn: string
}

export const MEDAL_ICON_OPTIONS: MedalIconOption[] = [
  { key: 'm_founding_100', labelZh: '创始王冠 (100)', labelEn: 'Founding Crown' },
  { key: 'm_first_step', labelZh: '初入山门', labelEn: 'Mountain Gate' },
  { key: 'm_seven_dawns', labelZh: '晨钟七日', labelEn: 'Seven Dawns' },
  { key: 'm_steadfast_30', labelZh: '恒心沙漏', labelEn: 'Chronometer' },
  { key: 'm_centurion_checkin', labelZh: '百日辉耀', labelEn: 'Sunburst Compass' },
  { key: 'm_first_spark', labelZh: '初露锋芒', labelEn: 'First Spark' },
  { key: 'm_ink_and_pen', labelZh: '笔耕钢尖', labelEn: 'Drafting Nib' },
  { key: 'm_warm_echo', labelZh: '热忱声波', labelEn: 'Acoustic Echo' },
  { key: 'm_dialogue_weaver', labelZh: '妙语双环', labelEn: 'Dialogue Knot' },
  { key: 'm_featured_beacon', labelZh: '精华灯塔', labelEn: 'Beacon Tower' },
  { key: 'm_sage_answers', labelZh: '解惑棱盾', labelEn: 'Sage Shield' },
  { key: 'm_guestbook_footprint', labelZh: '石碑印记', labelEn: 'Stone Stele' },
  { key: 'm_generous_patron', labelZh: '双石赠礼', labelEn: 'Twin Gems' },
  { key: 'm_beloved_creator', labelZh: '众望晶心', labelEn: 'Creator Heart' },
  { key: 'm_pathfinder', labelZh: '四向星盘', labelEn: 'Compass Rose' },
  { key: 'm_envoy_guild', labelZh: '三联星桥', labelEn: 'Envoy Triad' },
  { key: 'm_circle_founder', labelZh: '跨版开荒', labelEn: 'Board Pioneer' },
  { key: 'm_mountain_artisan', labelZh: '山石晶簇', labelEn: 'Ore Cluster' },
  { key: 'm_summit_ascendant', labelZh: '登峰金字塔', labelEn: 'Summit Pyramid' },
  { key: 'm_vanity_holder', labelZh: '靓号金钥', labelEn: 'Vault Cipher' },
  { key: 'm_vermilion_seal', labelZh: '朱砂方印', labelEn: 'Vermilion Seal' },
  { key: 'm_obsidian_peaks', labelZh: '玄墨双峰', labelEn: 'Twin Peaks' },
  { key: 'm_swiss_caliper', labelZh: '精密游标', labelEn: 'Swiss Caliper' },
  { key: 'm_two_letter', labelZh: '双 S 藏徽', labelEn: 'Dual SS Vault' },
  { key: 'm_code_master', labelZh: '密码轮盘', labelEn: 'Cipher Dial' },
  { key: 'm_arcade_veteran', labelZh: '等距晶骰', labelEn: 'Isometric Die' },
  { key: 'm_genesis_pillar', labelZh: '元老方碑', labelEn: 'Genesis Obelisk' },
  { key: 'r_shield_lock', labelZh: '安全金锁', labelEn: 'Security Padlock' },
  { key: 'r_profile_bust', labelZh: '名片雕像', labelEn: 'Identity Bust' },
  { key: 'r_laurel_wreath', labelZh: '桂冠荣环', labelEn: 'Laurel Wreath' },
  { key: 'r_ballot_cube', labelZh: '民意票箱', labelEn: 'Ballot Vault' },
  { key: 'r_debate_scales', labelZh: '思辨天平', labelEn: 'Debate Scales' },
  { key: 'r_calendar_gate', labelZh: '活动铭历', labelEn: 'Event Calendar' },
  { key: 'r_trophy_chalice', labelZh: '荣誉金杯', labelEn: 'Trophy Chalice' },
  { key: 'r_vault_key', labelZh: '藏库金钥', labelEn: 'Vault Key' },
  { key: 'r_quarry_pick', labelZh: '采矿镐斧', labelEn: 'Quarry Pickaxe' },
  { key: 'r_mine_radar', labelZh: '扫雷声呐', labelEn: 'Mine Sonar' },
  { key: 'r_frame_gallery', labelZh: '框艺画廊', labelEn: 'Frame Gallery' },
  { key: 'r_bauhaus_prism', labelZh: '包豪斯棱镜', labelEn: 'Bauhaus Prism' },
  { key: 'r_bug_shield', labelZh: '守护堡盾', labelEn: 'Guardian Fortress' },
  { key: 'r_fortune_wheel', labelZh: '精密星盘', labelEn: 'Fortune Wheel' },
  { key: 'r_blackjack_ace', labelZh: '黑杰克王牌', labelEn: 'Blackjack Ace' },
  { key: 'r_hilo_cascade', labelZh: '高低牌阶', labelEn: 'Hi-Lo Cascade' },
  { key: 'r_voyager_compass', labelZh: '启程山盘', labelEn: 'Voyager Compass' },
]

interface MedalGlyphProps {
  medalKey: string
  iconKey?: string
  chassis?: MedalChassis
  tier?: MedalTier
  size?: number
  locked?: boolean
  className?: string
}

interface TierPalette {
  extrudeTop: string
  extrudeBot: string
  rimHi: string
  rimMid: string
  rimLo: string
  rimEdge: string
  wellCenter: string
  wellEdge: string
  innerRing: string
  reliefHi: string
  reliefMid: string
  reliefLo: string
  gemHi: string
  gemMid: string
  gemLo: string
  rivet: string
  sheenOpacity: number
}

const TIER_PALETTES: Record<MedalTier, TierPalette> = {
  gold: {
    extrudeTop: '#8C580C',
    extrudeBot: '#462603',
    rimHi: '#FFF8CE',
    rimMid: '#F0BA3C',
    rimLo: '#A66A0D',
    rimEdge: '#663B05',
    wellCenter: '#452E12',
    wellEdge: '#181006',
    innerRing: '#F7D372',
    reliefHi: '#FFFBE0',
    reliefMid: '#F4C146',
    reliefLo: '#A66B10',
    gemHi: '#FFA270',
    gemMid: '#FF4D00',
    gemLo: '#9C1F00',
    rivet: '#FFE89E',
    sheenOpacity: 0.28,
  },
  vermilion: {
    extrudeTop: '#7D1900',
    extrudeBot: '#3A0900',
    rimHi: '#FFB082',
    rimMid: '#FF4D00',
    rimLo: '#B82600',
    rimEdge: '#611100',
    wellCenter: '#42160D',
    wellEdge: '#190704',
    innerRing: '#FF8E57',
    reliefHi: '#FFF6F0',
    reliefMid: '#F5CEBC',
    reliefLo: '#A8644B',
    gemHi: '#FFE894',
    gemMid: '#FF6A1A',
    gemLo: '#B82500',
    rivet: '#FFC2A1',
    sheenOpacity: 0.25,
  },
  ink: {
    extrudeTop: '#1D2026',
    extrudeBot: '#090A0D',
    rimHi: '#C4CCD9',
    rimMid: '#5D6675',
    rimLo: '#262B35',
    rimEdge: '#101217',
    wellCenter: '#2A303B',
    wellEdge: '#0E1016',
    innerRing: '#8892A3',
    reliefHi: '#F7FAFF',
    reliefMid: '#B5BFCF',
    reliefLo: '#576070',
    gemHi: '#FFA270',
    gemMid: '#FF4D00',
    gemLo: '#A32200',
    rivet: '#D5DCE8',
    sheenOpacity: 0.24,
  },
  stone: {
    extrudeTop: '#6A6C64',
    extrudeBot: '#363732',
    rimHi: '#FAFAFA',
    rimMid: '#C8C9BF',
    rimLo: '#7E8076',
    rimEdge: '#4B4D46',
    wellCenter: '#484C46',
    wellEdge: '#232522',
    innerRing: '#E2E2D8',
    reliefHi: '#FFFFFF',
    reliefMid: '#D9DAD1',
    reliefLo: '#82857C',
    gemHi: '#FFA06E',
    gemMid: '#FF4D00',
    gemLo: '#A62500',
    rivet: '#F2F2EB',
    sheenOpacity: 0.22,
  },
}

function renderRelief(
  resolvedKey: string,
  ids: { hi: string; mid: string; lo: string; gem: string },
  p: TierPalette,
) {
  const hi = `url(#${ids.hi})`
  const mid = `url(#${ids.mid})`
  const lo = `url(#${ids.lo})`
  const gem = `url(#${ids.gem})`

  switch (resolvedKey) {
    /* M-00 创始用户 — Sculpted 3D Genesis Crown + Pedestal Bar + Starburst Jewel */
    case 'm_founding_100':
      return (
        <g>
          {/* Crown plinth */}
          <polygon points="17,41 47,41 45,45.5 19,45.5" fill={lo} />
          <polygon points="18,38 46,38 47,41 17,41" fill={hi} />
          {/* Left crown wing (lit) */}
          <polygon points="18,38 15,23 25,29 25,38" fill={hi} />
          <polygon points="25,29 25,38 32,38 32,16" fill={mid} />
          {/* Center main spire split left/right for 3D bevel */}
          <polygon points="32,15 24.5,29 32,38" fill={hi} />
          <polygon points="32,15 39.5,29 32,38" fill={lo} />
          {/* Right crown wing (shaded) */}
          <polygon points="46,38 49,23 39,29 39,38" fill={lo} />
          <polygon points="46,38 49,23 44,29.5 42,38" fill={mid} />
          {/* Crown finials */}
          <polygon points="15,20 17.5,22.5 15,25 12.5,22.5" fill={hi} />
          <polygon points="49,20 51.5,22.5 49,25 46.5,22.5" fill={mid} />
          {/* Central vermilion genesis diamond */}
          <polygon points="32,25 36,30 32,35 28,30" fill={gem} />
          <polygon points="32,25 32,35 28,30" fill="#ffffff" opacity="0.28" />
          {/* Embossed '100' precision notches on base */}
          <rect x="23" y="40.5" width="2.2" height="3.2" fill={p.wellEdge} />
          <rect x="28" y="40.5" width="4.5" height="3.2" fill={p.wellEdge} />
          <rect x="29.3" y="41.4" width="1.9" height="1.4" fill={p.reliefHi} />
          <rect x="35" y="40.5" width="4.5" height="3.2" fill={p.wellEdge} />
          <rect x="36.3" y="41.4" width="1.9" height="1.4" fill={p.reliefHi} />
        </g>
      )

    /* M-01 初入山门 — 3D Stepped Architectural Mountain Gate */
    case 'm_first_step':
      return (
        <g>
          {/* Base steps */}
          <polygon points="16,44 48,44 46,47 18,47" fill={lo} />
          <polygon points="18,41 46,41 48,44 16,44" fill={hi} />
          {/* Left & right stone pillars with lit/shaded planes */}
          <rect x="20" y="27" width="4.5" height="14" fill={hi} />
          <rect x="24.5" y="27" width="2.5" height="14" fill={lo} />
          <rect x="37" y="27" width="4.5" height="14" fill={mid} />
          <rect x="41.5" y="27" width="2.5" height="14" fill={lo} />
          {/* Stepped pediment roof */}
          <polygon points="15,28 32,16 32,22 20,28" fill={hi} />
          <polygon points="49,28 32,16 32,22 44,28" fill={lo} />
          <polygon points="20,28 32,22 44,28" fill={mid} />
          {/* Hanging vermilion threshold lantern */}
          <polygon points="32,25.5 36.5,30 32,34.5 27.5,30" fill={gem} />
          <polygon points="32,25.5 27.5,30 32,30" fill="#ffffff" opacity="0.3" />
        </g>
      )

    /* M-02 晨钟七日 — 3D Rising Dawn Pyramid & 7 Horizon Ticks */
    case 'm_seven_dawns':
      return (
        <g>
          {/* Rising geometric sun crystal */}
          <polygon points="32,16 42,27 32,35 22,27" fill={gem} />
          <polygon points="32,16 22,27 32,27" fill="#ffffff" opacity="0.34" />
          <polygon points="32,16 42,27 32,27" fill="#000000" opacity="0.14" />
          {/* Mountain horizon split */}
          <polygon points="15,37 25,28 32,34 32,37" fill={hi} />
          <polygon points="49,37 39,28 32,34 32,37" fill={lo} />
          <rect x="15" y="36" width="34" height="2.6" fill={hi} />
          <rect x="15" y="38.6" width="34" height="1.6" fill={lo} />
          {/* 7 precision dawn ticks */}
          {[17.5, 22, 26.5, 31, 35.5, 40, 44.5].map((x, i) => (
            <rect key={i} x={x} y={i === 3 ? 41.5 : 42.3} width="2.4" height={i === 3 ? 4.5 : 3.2} fill={i === 3 ? gem : i < 3 ? hi : mid} />
          ))}
        </g>
      )

    /* M-03 寒暑不辍 — 3D Architectural Hourglass Chronometer */
    case 'm_steadfast_30':
      return (
        <g>
          {/* Top & bottom bronze caps */}
          <polygon points="19,17 45,17 43,20.5 21,20.5" fill={hi} />
          <polygon points="19,43.5 45,43.5 45,47 19,47" fill={lo} />
          <rect x="20" y="42.5" width="24" height="2.2" fill={hi} />
          {/* Side rails */}
          <rect x="20.5" y="20.5" width="2.5" height="22" fill={hi} />
          <rect x="41" y="20.5" width="2.5" height="22" fill={lo} />
          {/* Upper & lower faceted glass prisms */}
          <polygon points="24,20.5 32,20.5 32,31.5" fill={hi} />
          <polygon points="40,20.5 32,20.5 32,31.5" fill={mid} />
          <polygon points="32,32.5 24,42.5 32,42.5" fill={mid} />
          <polygon points="32,32.5 40,42.5 32,42.5" fill={lo} />
          {/* Glowing vermilion core sand */}
          <polygon points="27,23 37,23 32,29.5" fill={gem} />
          <polygon points="32,36 37.5,42 26.5,42" fill={gem} />
        </g>
      )

    /* M-22 百日朝圣 — 3D 8-Ray Sunburst Starburst Compass */
    case 'm_centurion_checkin':
      return (
        <g>
          {/* Diagonal secondary rays */}
          <polygon points="20,20 32,28 28,32" fill={mid} />
          <polygon points="44,20 36,32 32,28" fill={lo} />
          <polygon points="44,44 32,36 36,32" fill={lo} />
          <polygon points="20,44 28,32 32,36" fill={mid} />
          {/* Cardinal 3D faceted star needles (lit left / shaded right) */}
          <polygon points="32,14 28,28 32,32" fill={hi} />
          <polygon points="32,14 36,28 32,32" fill={lo} />
          <polygon points="32,50 28,36 32,32" fill={mid} />
          <polygon points="32,50 36,36 32,32" fill={lo} />
          <polygon points="14,32 28,28 32,32" fill={hi} />
          <polygon points="14,32 28,36 32,32" fill={mid} />
          <polygon points="50,32 36,28 32,32" fill={hi} />
          <polygon points="50,32 36,36 32,32" fill={lo} />
          {/* Central octagonal ruby jewel */}
          <polygon points="29,26 35,26 38,29 38,35 35,38 29,38 26,35 26,29" fill={gem} />
          <polygon points="29,26 35,26 32,32 26,29" fill="#ffffff" opacity="0.32" />
        </g>
      )

    /* M-15 初露锋芒 — 3D Faceted Lightning Spark Crystal */
    case 'm_first_spark':
      return (
        <g>
          {/* Background architectural diamond plate */}
          <polygon points="32,16 46,32 32,48 18,32" fill={lo} opacity="0.45" />
          {/* Sculpted 3D lightning crystal */}
          <polygon points="35,15 21,34 31,34 28,49 43,29 33,29" fill={hi} />
          <polygon points="35,15 33,29 43,29 28,49 31,34" fill={gem} />
          <polygon points="35,15 21,34 31,34 33,29" fill={hi} />
          <polygon points="33,29 43,29 35.5,39 31,34" fill="#ffffff" opacity="0.24" />
        </g>
      )

    /* M-04 笔耕墨韵 — 3D Faceted Drafting Fountain Nib */
    case 'm_ink_and_pen':
      return (
        <g>
          {/* Pen collar base */}
          <polygon points="23,41 41,41 43,46 21,46" fill={lo} />
          <rect x="23" y="39" width="18" height="3" fill={hi} />
          {/* Split metallic nib halves (3D ridge down center) */}
          <polygon points="32,15 21,31 25,39 32,39" fill={hi} />
          <polygon points="32,15 43,31 39,39 32,39" fill={lo} />
          <polygon points="32,15 39,30 36,39 32,39" fill={mid} />
          {/* Center slit */}
          <rect x="31.2" y="15" width="1.6" height="14" fill={p.wellEdge} />
          {/* Vermilion breather diamond */}
          <polygon points="32,26.5 35.8,30.5 32,34.5 28.2,30.5" fill={gem} />
          <polygon points="32,26.5 28.2,30.5 32,30.5" fill="#ffffff" opacity="0.35" />
        </g>
      )

    /* M-16 热忱回响 — 3D Stepped Dialogue Prism & Resonance Waves */
    case 'm_warm_echo':
      return (
        <g>
          {/* Left isometric speech slab */}
          <polygon points="16,20 42,20 42,36 27,36 20,44 20,36 16,36" fill={hi} />
          <polygon points="42,20 46,24 46,40 31,40 24,47 20,44 27,36 42,36" fill={lo} />
          {/* Inner recessed audio bars */}
          <rect x="21" y="25" width="3.5" height="6" fill={p.wellEdge} />
          <rect x="27" y="23" width="3.5" height="10" fill={gem} />
          <rect x="33" y="25.5" width="3.5" height="5" fill={p.wellEdge} />
        </g>
      )

    /* M-17 妙语连珠 — 3D Interlocking Twin Dialogue Links */
    case 'm_dialogue_weaver':
      return (
        <g>
          {/* Back diamond ring */}
          <polygon points="38,18 49,29 38,40 27,29" fill={lo} />
          <polygon points="38,22.5 44.5,29 38,35.5 31.5,29" fill={p.wellCenter} />
          {/* Front elevated diamond ring */}
          <polygon points="26,22 37,33 26,44 15,33" fill={hi} />
          <polygon points="26,22 37,33 34,33 26,25 18,33 15,33" fill={hi} />
          <polygon points="26,44 37,33 34,33 26,41 18,33 15,33" fill={mid} />
          <polygon points="26,26.5 32.5,33 26,39.5 19.5,33" fill={p.wellEdge} />
          {/* Interlock vermilion keystone */}
          <polygon points="32,27 36,31 32,35 28,31" fill={gem} />
          <polygon points="32,27 28,31 32,31" fill="#ffffff" opacity="0.32" />
        </g>
      )

    /* M-18 精华灯塔 — 3D Architectural Lighthouse & Volumetric Beams */
    case 'm_featured_beacon':
      return (
        <g>
          {/* Twin volumetric light beams */}
          <polygon points="28,23 14,17 14,29 28,27" fill={hi} opacity="0.38" />
          <polygon points="36,23 50,17 50,29 36,27" fill={hi} opacity="0.28" />
          {/* Tower base */}
          <polygon points="21,44 43,44 45,47 19,47" fill={lo} />
          {/* Tapered tower shaft (lit left, shaded right) */}
          <polygon points="27,29 32,29 32,44 23,44" fill={hi} />
          <polygon points="32,29 37,29 41,44 32,44" fill={lo} />
          {/* Architectural bands */}
          <polygon points="25.5,35 32,35 32,38 24.5,38" fill={gem} />
          <polygon points="32,35 38.5,35 39.5,38 32,38" fill={p.gemLo} />
          {/* Lantern gallery & glowing beacon */}
          <rect x="26" y="27.5" width="12" height="2.4" fill={hi} />
          <rect x="28" y="21.5" width="8" height="6" fill={gem} />
          <rect x="28" y="21.5" width="4" height="6" fill="#ffffff" opacity="0.26" />
          {/* Spire roof */}
          <polygon points="32,15.5 26,21.5 32,21.5" fill={hi} />
          <polygon points="32,15.5 38,21.5 32,21.5" fill={lo} />
        </g>
      )

    /* M-05 解惑宗师 — 3D Faceted Diamond Shield & Extruded Check Crest */
    case 'm_sage_answers':
      return (
        <g>
          {/* 3D 4-facet beveled shield */}
          <polygon points="32,15 47,23 44,39 32,49 20,39 17,23" fill={lo} />
          <polygon points="32,15 20,39 17,23" fill={hi} />
          <polygon points="32,15 32,49 20,39" fill={mid} />
          <polygon points="32,19 43,25 40.8,37.2 32,44.5 23.2,37.2 21,25" fill={p.wellEdge} />
          {/* Extruded checkmark crest */}
          <polygon points="24,31.5 26.8,28.8 30.5,32.5 38.2,24.5 41,27.3 30.5,38" fill={hi} />
          {/* Top crown jewel */}
          <polygon points="32,19.5 35,22.5 32,25.5 29,22.5" fill={gem} />
        </g>
      )

    /* M-19 山色留痕 — 3D Carved Architectural Stone Stele & Vermilion Stamp */
    case 'm_guestbook_footprint':
      return (
        <g>
          {/* Plinth */}
          <polygon points="18,43 46,43 48,47 16,47" fill={lo} />
          {/* Carved tablet body with side bevel */}
          <polygon points="20,17 40,17 40,43 20,43" fill={hi} />
          <polygon points="40,17 44,20 44,43 40,43" fill={lo} />
          {/* Engraved horizontal inscriptions */}
          <rect x="23.5" y="21.5" width="13" height="2.4" fill={p.wellEdge} />
          <rect x="23.5" y="26.5" width="10" height="2.2" fill={p.wellEdge} />
          <rect x="23.5" y="31.2" width="6.5" height="2.2" fill={p.wellEdge} />
          {/* Raised vermilion chop signature */}
          <rect x="31.5" y="31.5" width="6.5" height="6.5" fill={gem} />
          <rect x="33.2" y="33.2" width="3.1" height="3.1" fill="#ffffff" opacity="0.4" />
        </g>
      )

    /* M-06 慷慨赠石 — 3D Twin Faceted Shanshi Prisms & Vermilion Clasp */
    case 'm_generous_patron':
      return (
        <g>
          {/* Left faceted stone */}
          <polygon points="23,18 30,25 30,39 23,46 16,39 16,25" fill={lo} />
          <polygon points="23,18 23,46 16,39 16,25" fill={hi} />
          <polygon points="23,18 30,25 23,32 16,25" fill={hi} />
          {/* Right faceted stone */}
          <polygon points="41,18 48,25 48,39 41,46 34,39 34,25" fill={lo} />
          <polygon points="41,18 41,46 34,39 34,25" fill={mid} />
          <polygon points="41,18 48,25 41,32 34,25" fill={hi} />
          {/* Bridging vermilion gem */}
          <polygon points="32,26 38,32 32,38 26,32" fill={gem} />
          <polygon points="32,26 26,32 32,32" fill="#ffffff" opacity="0.35" />
        </g>
      )

    /* M-20 众望所归 — 3D Sculpted Faceted Heart-Cut Gemstone */
    case 'm_beloved_creator':
      return (
        <g>
          {/* Faceted geometric heart crystal */}
          <polygon points="32,47 16,31 16,23 23,18 32,25" fill={hi} />
          <polygon points="32,47 48,31 48,23 41,18 32,25" fill={lo} />
          <polygon points="16,23 23,18 32,25 24,31" fill={hi} />
          <polygon points="48,23 41,18 32,25 40,31" fill={mid} />
          {/* Central crimson-vermilion heart facet */}
          <polygon points="32,42 21,31 24.5,24.5 32,29 39.5,24.5 43,31" fill={gem} />
          <polygon points="32,29 24.5,24.5 21,31 32,35" fill="#ffffff" opacity="0.28" />
        </g>
      )

    /* M-07 伯乐引路 — 3D Precision 4-Axis Surveyor Compass Rose */
    case 'm_pathfinder':
      return (
        <g>
          {/* Outer machined compass ring */}
          <polygon points="24,16 40,16 48,24 48,40 40,48 24,48 16,40 16,24" fill="none" stroke={mid} strokeWidth="2.4" />
          {/* 3D alternating compass needles */}
          <polygon points="32,14 27,32 32,32" fill={gem} />
          <polygon points="32,14 37,32 32,32" fill={p.gemLo} />
          <polygon points="32,50 27,32 32,32" fill={hi} />
          <polygon points="32,50 37,32 32,32" fill={lo} />
          <polygon points="14,32 32,27 32,32" fill={hi} />
          <polygon points="14,32 32,37 32,32" fill={lo} />
          <polygon points="50,32 32,27 32,32" fill={mid} />
          <polygon points="50,32 32,37 32,32" fill={lo} />
          {/* Center brass pivot */}
          <polygon points="32,28 36,32 32,36 28,32" fill={hi} />
        </g>
      )

    /* M-21 引路使者 — 3D Tri-Node Architectural Envoy Bridge */
    case 'm_envoy_guild':
      return (
        <g>
          {/* Connecting beveled struts */}
          <polygon points="32,21 20,41 23,43 35,23" fill={mid} />
          <polygon points="32,21 44,41 41,43 29,23" fill={lo} />
          <rect x="20" y="40" width="24" height="3.2" fill={mid} />
          {/* Three sculpted hexagonal nodes */}
          <polygon points="32,14 38,18 38,24 32,28 26,24 26,18" fill={gem} />
          <polygon points="32,14 26,18 26,24 32,21" fill="#ffffff" opacity="0.3" />
          <polygon points="20,35 26,38.5 26,44.5 20,48 14,44.5 14,38.5" fill={hi} />
          <polygon points="20,35 26,38.5 26,44.5 20,48" fill={mid} />
          <polygon points="44,35 50,38.5 50,44.5 44,48 38,44.5 38,38.5" fill={mid} />
          <polygon points="44,35 50,38.5 50,44.5 44,48" fill={lo} />
          {/* Center nexus */}
          <polygon points="32,30 36,34 32,38 28,34" fill={hi} />
        </g>
      )

    /* M-08 跨版开荒 — 3D Isometric 2×2 Architectural Citadel Territory */
    case 'm_circle_founder':
      return (
        <g>
          {/* Top-left block */}
          <polygon points="18,18 30,18 30,30 18,30" fill={hi} />
          <polygon points="30,18 32,20 32,32 30,30" fill={lo} />
          {/* Top-right block */}
          <polygon points="34,18 46,18 46,30 34,30" fill={mid} />
          <polygon points="46,18 48,20 48,32 46,30" fill={lo} />
          {/* Bottom-left block */}
          <polygon points="18,34 30,34 30,46 18,46" fill={mid} />
          <polygon points="18,46 30,46 32,48 20,48" fill={lo} />
          {/* Bottom-right glowing vermilion cornerstone */}
          <polygon points="34,34 46,34 46,46 34,46" fill={gem} />
          <polygon points="34,34 46,34 40,40 34,40" fill="#ffffff" opacity="0.25" />
          {/* Elevated central keystone */}
          <polygon points="27,27 37,27 37,37 27,37" fill={hi} stroke={p.wellEdge} strokeWidth="2" />
          <rect x="30" y="30" width="4" height="4" fill={p.wellEdge} />
        </g>
      )

    /* M-23 山石行家 — 3D Faceted Shanshi Ore Ingot Cluster */
    case 'm_mountain_artisan':
      return (
        <g>
          {/* Back-left crystal */}
          <polygon points="22,22 28,27 28,43 17,43 17,27" fill={mid} />
          <polygon points="22,22 22,43 17,43 17,27" fill={hi} />
          {/* Back-right crystal */}
          <polygon points="42,24 47,29 47,43 36,43 36,29" fill={lo} />
          <polygon points="42,24 42,43 36,43 36,29" fill={mid} />
          {/* Tall center hero Shanshi crystal */}
          <polygon points="32,14 39,22 39,45 25,45 25,22" fill={lo} />
          <polygon points="32,14 32,45 25,45 25,22" fill={hi} />
          <polygon points="32,14 39,22 32,27 25,22" fill={gem} />
          <polygon points="32,14 25,22 32,27" fill="#ffffff" opacity="0.3" />
          {/* Base shadow ledge */}
          <rect x="16" y="44" width="32" height="2.6" fill={lo} />
        </g>
      )

    /* M-24 登峰造极 — 3D Stepped Summit Pyramid & Floating Vermilion Apex */
    case 'm_summit_ascendant':
      return (
        <g>
          {/* Tier 1 base */}
          <polygon points="15,41 32,41 32,46 15,46" fill={hi} />
          <polygon points="32,41 49,41 49,46 32,46" fill={lo} />
          {/* Tier 2 */}
          <polygon points="19.5,35 32,35 32,40 19.5,40" fill={hi} />
          <polygon points="32,35 44.5,35 44.5,40 32,40" fill={lo} />
          {/* Tier 3 */}
          <polygon points="24,29 32,29 32,34 24,34" fill={hi} />
          <polygon points="32,29 40,29 40,34 32,34" fill={mid} />
          {/* Hovering faceted vermilion apex */}
          <polygon points="32,14.5 24.5,26.5 32,26.5" fill={gem} />
          <polygon points="32,14.5 39.5,26.5 32,26.5" fill={p.gemLo} />
          <polygon points="32,14.5 24.5,26.5 29,26.5" fill="#ffffff" opacity="0.32" />
        </g>
      )

    /* M-25 靓号藏主 — 3D Embossed Vault Collector '#' Plaque & Jewel */
    case 'm_vanity_holder':
      return (
        <g>
          {/* Sculpted double-bevel vault plaque */}
          <polygon points="17,19 47,19 47,45 17,45" fill={lo} />
          <polygon points="17,19 45,19 45,43 17,43" fill={hi} />
          <rect x="20" y="22" width="22" height="18" fill={p.wellEdge} />
          {/* Raised 3D '#' glyph inside */}
          <polygon points="27,24.5 29.8,24.5 28.5,37.5 25.7,37.5" fill={hi} />
          <polygon points="34,24.5 36.8,24.5 35.5,37.5 32.7,37.5" fill={mid} />
          <rect x="23" y="27.5" width="16" height="2.6" fill={gem} />
          <rect x="22.5" y="32.5" width="16" height="2.6" fill={hi} />
        </g>
      )

    /* M-09 朱砂孤印 — 3D Imperial Cinnabar Square Chop Seal */
    case 'm_vermilion_seal':
      return (
        <g>
          {/* Extruded crimson side walls */}
          <polygon points="19,19 46,19 48,21 48,48 21,48 19,46" fill={p.gemLo} />
          {/* Raised lacquered vermilion face */}
          <rect x="18" y="18" width="27" height="27" fill={gem} />
          <polygon points="18,18 45,18 42,21 21,21 21,42 18,45" fill="#ffffff" opacity="0.28" />
          {/* Carved Swiss seal glyph in relief */}
          <rect x="23" y="23" width="17" height="3.2" fill={hi} />
          <rect x="29.9" y="25" width="3.2" height="13" fill={hi} />
          <rect x="23" y="36.8" width="17" height="3.2" fill={hi} />
          <rect x="23" y="29.8" width="4.5" height="3" fill={hi} />
          <rect x="35.5" y="29.8" width="4.5" height="3" fill={hi} />
        </g>
      )

    /* M-10 玄墨双峰 — 3D Sculpted Twin Alpine Peaks + Sun Block */
    case 'm_obsidian_peaks':
      return (
        <g>
          {/* Floating vermilion sun square */}
          <rect x="38" y="17" width="8" height="8" fill={gem} />
          <polygon points="38,17 46,17 42,21 38,21" fill="#ffffff" opacity="0.3" />
          {/* Left main peak (lit left / deep shadow right) */}
          <polygon points="14,45 27,20 27,45" fill={hi} />
          <polygon points="27,20 38,45 27,45" fill={lo} />
          {/* Right secondary peak (lit left / shadow right) */}
          <polygon points="30,45 40,26 40,45" fill={mid} />
          <polygon points="40,26 50,45 40,45" fill={lo} />
          {/* Snow/ridge specular line */}
          <polygon points="27,20 22,30 27,27" fill="#ffffff" opacity="0.35" />
          <rect x="14" y="44" width="36" height="2.4" fill={hi} />
        </g>
      )

    /* M-11 精密刻度 — 3D Machined Swiss Vernier Caliper */
    case 'm_swiss_caliper':
      return (
        <g>
          {/* Main horizontal steel beam */}
          <rect x="15" y="22" width="34" height="8" fill={hi} />
          <rect x="15" y="27.5" width="34" height="2.5" fill={lo} />
          {/* Fixed left jaw */}
          <polygon points="17,30 23.5,30 23.5,46 19,46 17,41" fill={hi} />
          <polygon points="21.5,30 23.5,30 23.5,46 21.5,46" fill={lo} />
          {/* Sliding right jaw */}
          <polygon points="35,30 41.5,30 41.5,41 39.5,46 35,46" fill={mid} />
          <polygon points="39.5,30 41.5,30 41.5,41 39.5,46" fill={lo} />
          {/* Vermilion precision vernier lock */}
          <rect x="33.5" y="16.5" width="9.5" height="5.5" fill={gem} />
          <rect x="33.5" y="16.5" width="9.5" height="2" fill="#ffffff" opacity="0.28" />
          {/* Engraved graduation ticks */}
          {[18, 22, 26, 30, 34, 38, 42, 46].map((x, idx) => (
            <rect key={idx} x={x} y="22" width="1.3" height={idx % 2 === 0 ? 4.2 : 2.6} fill={p.wellEdge} />
          ))}
        </g>
      )

    /* M-12 双字藏家 — 3D Extruded Dual 'SS' Collector Monogram */
    case 'm_two_letter':
      return (
        <g>
          {/* Left S shadow & bright face */}
          <path d="M29.5,21.5 H19.5 V31.5 H29.5 V43.5 H19.5" fill="none" stroke={lo} strokeWidth="4.6" strokeLinecap="square" transform="translate(1.5,1.5)" />
          <path d="M29.5,21.5 H19.5 V31.5 H29.5 V43.5 H19.5" fill="none" stroke={hi} strokeWidth="4.2" strokeLinecap="square" />
          {/* Right S shadow & vermilion face */}
          <path d="M44.5,21.5 H34.5 V31.5 H44.5 V43.5 H34.5" fill="none" stroke={p.gemLo} strokeWidth="4.6" strokeLinecap="square" transform="translate(1.5,1.5)" />
          <path d="M44.5,21.5 H34.5 V31.5 H44.5 V43.5 H34.5" fill="none" stroke={gem} strokeWidth="4.2" strokeLinecap="square" />
        </g>
      )

    /* M-13 破译神算 — 3D Four-Quadrant Precision Cipher Vault */
    case 'm_code_master':
      return (
        <g>
          {/* Crosshair vault divider */}
          <rect x="30.5" y="16" width="3" height="32" fill={hi} />
          <rect x="16" y="30.5" width="32" height="3" fill={hi} />
          {/* Quadrant 1 (TL — vermilion raised cube) */}
          <rect x="17" y="17" width="11.5" height="11.5" fill={gem} />
          <polygon points="17,17 28.5,17 26,19.5 19.5,19.5 19.5,26 17,28.5" fill="#ffffff" opacity="0.3" />
          {/* Quadrant 2 (TR — metallic cube) */}
          <rect x="35.5" y="17" width="11.5" height="11.5" fill={mid} />
          <polygon points="35.5,17 47,17 44.5,19.5 38,19.5 38,26 35.5,28.5" fill={hi} />
          {/* Quadrant 3 (BL — metallic cube) */}
          <rect x="17" y="35.5" width="11.5" height="11.5" fill={mid} />
          <polygon points="17,35.5 28.5,35.5 26,38 19.5,38 19.5,44.5 17,47" fill={hi} />
          {/* Quadrant 4 (BR — vermilion raised cube) */}
          <rect x="35.5" y="35.5" width="11.5" height="11.5" fill={gem} />
          <polygon points="35.5,35.5 47,35.5 44.5,38 38,38 38,44.5 35.5,47" fill="#ffffff" opacity="0.25" />
        </g>
      )

    /* M-26 游艺达人 — 3D Isometric Faceted Arcade Hexa-Die */
    case 'm_arcade_veteran':
      return (
        <g>
          {/* Top face (brightest) */}
          <polygon points="32,16 47,24.5 32,33 17,24.5" fill={hi} />
          {/* Left face (vermilion enamel) */}
          <polygon points="17,24.5 32,33 32,49 17,40.5" fill={gem} />
          {/* Right face (deep metallic shade) */}
          <polygon points="47,24.5 32,33 32,49 47,40.5" fill={lo} />
          {/* Die pips */}
          <polygon points="32,22 35,24.5 32,27 29,24.5" fill={p.wellEdge} />
          <rect x="21" y="31" width="3.2" height="3.2" fill={hi} />
          <rect x="25.5" y="37" width="3.2" height="3.2" fill={hi} />
          <rect x="38" y="34" width="3.4" height="3.4" fill={hi} />
        </g>
      )

    /* R-28 安全金锁 — 3D Machined Security Padlock & Vermilion Keyhole */
    case 'r_shield_lock':
      return (
        <g>
          {/* Steel shackle arch */}
          <path d="M23,28 V21 L27,17 H37 L41,21 V28" fill="none" stroke={hi} strokeWidth="3.6" strokeLinecap="square" />
          <path d="M32,17 H37 L41,21 V28" fill="none" stroke={lo} strokeWidth="3.6" strokeLinecap="square" />
          {/* Extruded lock body */}
          <polygon points="18,28 46,28 46,47 18,47" fill={lo} />
          <polygon points="18,28 43,28 43,45 18,45" fill={hi} />
          <polygon points="31,28 43,28 43,45 31,45" fill={mid} />
          {/* Vermilion keyhole core */}
          <polygon points="30.5,32 34.5,35.5 30.5,39 26.5,35.5" fill={gem} />
          <rect x="29.1" y="37" width="2.8" height="5" fill={gem} />
        </g>
      )

    /* R-29 名片雕像 — 3D Architectural Geometric Bust & Nameplate */
    case 'r_profile_bust':
      return (
        <g>
          {/* Geometric head crystal */}
          <polygon points="32,15 39,21 37,29 27,29 25,21" fill={lo} />
          <polygon points="32,15 32,29 27,29 25,21" fill={hi} />
          {/* Broad architectural shoulders */}
          <polygon points="17,45 21,33 32,33 32,45" fill={hi} />
          <polygon points="47,45 43,33 32,33 32,45" fill={lo} />
          {/* Collar vermilion badge */}
          <polygon points="32,33 36.5,37.5 32,42 27.5,37.5" fill={gem} />
          <polygon points="32,33 27.5,37.5 32,37.5" fill="#ffffff" opacity="0.32" />
        </g>
      )

    /* R-30 桂冠荣环 — 3D Faceted Architectural Laurel Wreath & Center Jewel */
    case 'r_laurel_wreath':
      return (
        <g>
          {/* Left sculpted leaves */}
          <polygon points="18,20 25,23 21,28 15,25" fill={hi} />
          <polygon points="15,28 22,30 19,36 14,34" fill={hi} />
          <polygon points="18,37 25,38 24,44 17,43" fill={mid} />
          {/* Right sculpted leaves */}
          <polygon points="46,20 39,23 43,28 49,25" fill={mid} />
          <polygon points="49,28 42,30 45,36 50,34" fill={lo} />
          <polygon points="46,37 39,38 40,44 47,43" fill={lo} />
          {/* Pedestal tie */}
          <rect x="24" y="42" width="16" height="4" fill={hi} />
          <rect x="32" y="42" width="8" height="4" fill={lo} />
          {/* Elevated 4-point vermilion honor star */}
          <polygon points="32,17 35.5,27 45,30.5 35.5,34 32,41 28.5,34 19,30.5 28.5,27" fill={gem} />
          <polygon points="32,17 32,30.5 19,30.5 28.5,27" fill="#ffffff" opacity="0.28" />
        </g>
      )

    /* R-31 民意票箱 — 3D Isometric Ballot Vault & Vermilion Ballot Card */
    case 'r_ballot_cube':
      return (
        <g>
          {/* Ballot cube body */}
          <polygon points="16,28 44,28 44,46 16,46" fill={hi} />
          <polygon points="44,28 48,31 48,46 44,46" fill={lo} />
          <polygon points="16,28 21,23 48,23 44,28" fill={mid} />
          {/* Recessed slot */}
          <rect x="22" y="25" width="18" height="2.4" fill={p.wellEdge} />
          {/* Entering vermilion ballot card */}
          <polygon points="24,15 39,15 39,26 24,26" fill={gem} />
          <polygon points="24,15 32,15 32,26 24,26" fill="#ffffff" opacity="0.22" />
          {/* Raised checkmark on cube front */}
          <polygon points="23,37 26,34.5 29,37.5 36,31 38.5,33.5 29,42.5" fill={p.wellEdge} />
        </g>
      )

    /* R-32 思辨天平 — 3D Precision Balance Scales */
    case 'r_debate_scales':
      return (
        <g>
          {/* Central pillar & base */}
          <polygon points="22,43 42,43 44,47 20,47" fill={lo} />
          <rect x="30" y="19" width="4" height="24" fill={hi} />
          <rect x="32" y="19" width="2" height="24" fill={lo} />
          {/* Cross beam */}
          <rect x="16" y="21" width="32" height="3.2" fill={hi} />
          {/* Top fulcrum diamond */}
          <polygon points="32,14.5 36,19.5 32,24.5 28,19.5" fill={gem} />
          {/* Left pan (lit) */}
          <line x1="20" y1="24" x2="16" y2="33" stroke={hi} strokeWidth="1.6" />
          <line x1="20" y1="24" x2="24" y2="33" stroke={mid} strokeWidth="1.6" />
          <polygon points="14,33 26,33 24,38 16,38" fill={hi} />
          {/* Right pan (shaded) */}
          <line x1="44" y1="24" x2="40" y2="33" stroke={mid} strokeWidth="1.6" />
          <line x1="44" y1="24" x2="48" y2="33" stroke={lo} strokeWidth="1.6" />
          <polygon points="38,33 50,33 48,38 40,38" fill={mid} />
        </g>
      )

    /* R-33 活动铭历 — 3D Architectural Calendar Slab */
    case 'r_calendar_gate':
      return (
        <g>
          {/* Binding lugs */}
          <rect x="22" y="15" width="4" height="6" fill={hi} />
          <rect x="38" y="15" width="4" height="6" fill={mid} />
          {/* Calendar body & side extrusion */}
          <rect x="16" y="19" width="29" height="27" fill={hi} />
          <polygon points="45,19 48,22 48,46 45,46" fill={lo} />
          {/* Vermilion header bar */}
          <rect x="16" y="19" width="29" height="7" fill={gem} />
          <rect x="16" y="19" width="15" height="7" fill="#ffffff" opacity="0.2" />
          {/* Grid cells */}
          <rect x="20" y="29" width="5.5" height="5.5" fill={p.wellEdge} />
          <rect x="27.8" y="29" width="5.5" height="5.5" fill={p.wellEdge} />
          <rect x="35.5" y="29" width="5.5" height="5.5" fill={p.wellEdge} />
          <rect x="20" y="37" width="5.5" height="5.5" fill={p.wellEdge} />
          <rect x="27.8" y="37" width="5.5" height="5.5" fill={gem} />
          <rect x="35.5" y="37" width="5.5" height="5.5" fill={p.wellEdge} />
        </g>
      )

    /* R-34 荣誉金杯 — 3D Faceted Championship Trophy Chalice */
    case 'r_trophy_chalice':
      return (
        <g>
          {/* Side handles */}
          <polygon points="15,20 22,20 22,30 15,28" fill="none" stroke={mid} strokeWidth="2.4" />
          <polygon points="42,20 49,20 49,28 42,30" fill="none" stroke={lo} strokeWidth="2.4" />
          {/* Chalice cup (lit left, shaded right) */}
          <polygon points="21,17 32,17 32,35 24,33" fill={hi} />
          <polygon points="32,17 43,17 40,33 32,35" fill={lo} />
          {/* Stem & stepped plinth */}
          <rect x="29.5" y="34" width="5" height="7" fill={mid} />
          <polygon points="21,41 43,41 45,46.5 19,46.5" fill={lo} />
          <rect x="22" y="40" width="20" height="2.6" fill={hi} />
          {/* Vermilion jewel emblem on cup */}
          <polygon points="32,20.5 36.5,25 32,29.5 27.5,25" fill={gem} />
          <polygon points="32,20.5 27.5,25 32,25" fill="#ffffff" opacity="0.32" />
        </g>
      )

    /* R-35 藏库金钥 — 3D Machined Swiss Vault Key */
    case 'r_vault_key':
      return (
        <g>
          {/* Octagonal key bow */}
          <polygon points="20,16 32,16 36,20 36,32 32,36 20,36 16,32 16,20" fill={hi} />
          <polygon points="26,16 32,16 36,20 36,32 32,36 26,36" fill={mid} />
          <polygon points="23,21 29,21 31,23 31,29 29,31 23,31 21,29 21,23" fill={gem} />
          {/* Key shaft & precision bitting teeth */}
          <polygon points="31,29 48,46 44,49 27,32" fill={hi} />
          <polygon points="33,31 48,46 46,48 31,33" fill={lo} />
          <polygon points="41,38 46,35 48,37 43,40" fill={hi} />
          <polygon points="37,42 42,39 44,41 39,44" fill={mid} />
        </g>
      )

    /* R-36 采矿镐斧 — 3D Architectural Quarry Pickaxe & Ore Crystal */
    case 'r_quarry_pick':
      return (
        <g>
          {/* Diagonal steel handle */}
          <polygon points="18,45 41,22 44,25 21,48" fill={hi} />
          <polygon points="19.5,46.5 42.5,23.5 44,25 21,48" fill={lo} />
          {/* Curved angular pick head */}
          <polygon points="22,18 35,16 47,28 45,41 40,36 41,29 33,21 26,22" fill={hi} />
          <polygon points="35,16 47,28 45,41 40,36 41,29 33,21" fill={mid} />
          {/* Glowing ore shard at bottom-right */}
          <polygon points="36,38 43,35 47,42 41,47 34,44" fill={gem} />
          <polygon points="36,38 43,35 41,41 34,44" fill="#ffffff" opacity="0.28" />
        </g>
      )

    /* R-37 扫雷声呐 — 3D Octagonal Sonar Radar & Vermilion Ping */
    case 'r_mine_radar':
      return (
        <g>
          {/* Concentric precision rings */}
          <polygon points="24,16 40,16 48,24 48,40 40,48 24,48 16,40 16,24" fill="none" stroke={hi} strokeWidth="2.4" />
          <polygon points="27,22 37,22 42,27 42,37 37,42 27,42 22,37 22,27" fill="none" stroke={mid} strokeWidth="2" />
          {/* Crosshairs */}
          <rect x="31.2" y="16" width="1.6" height="32" fill={mid} opacity="0.65" />
          <rect x="16" y="31.2" width="32" height="1.6" fill={mid} opacity="0.65" />
          {/* Sweep wedge */}
          <polygon points="32,32 32,16 45,23" fill={gem} opacity="0.58" />
          {/* Target mine ping */}
          <polygon points="39,23 42.5,26.5 39,30 35.5,26.5" fill={gem} />
          <rect x="29.5" y="29.5" width="5" height="5" fill={hi} />
        </g>
      )

    /* R-38 框艺画廊 — 3D Layered Mitered Gallery Frame & Corner Jewels */
    case 'r_frame_gallery':
      return (
        <g>
          {/* Outer mitered frame */}
          <polygon points="16,16 48,16 43,21 21,21" fill={hi} />
          <polygon points="16,16 21,21 21,43 16,48" fill={hi} />
          <polygon points="48,16 48,48 43,43 43,21" fill={lo} />
          <polygon points="16,48 21,43 43,43 48,48" fill={mid} />
          {/* Inner recessed frame */}
          <rect x="23.5" y="23.5" width="17" height="17" fill={p.wellEdge} stroke={mid} strokeWidth="1.5" />
          {/* Vermilion centerpiece */}
          <polygon points="32,26 38,32 32,38 26,32" fill={gem} />
          <polygon points="32,26 26,32 32,32" fill="#ffffff" opacity="0.32" />
          {/* Four accent corners */}
          <rect x="15" y="15" width="4.5" height="4.5" fill={gem} />
          <rect x="44.5" y="44.5" width="4.5" height="4.5" fill={gem} />
        </g>
      )

    /* R-39 包豪斯棱镜 — 3D Bauhaus Tri-Geometry Architectural Composition */
    case 'r_bauhaus_prism':
      return (
        <g>
          {/* Left vertical slab */}
          <rect x="16" y="18" width="10" height="28" fill={hi} />
          <rect x="23" y="18" width="3" height="28" fill={mid} />
          {/* Top-right vermilion block */}
          <rect x="29" y="18" width="18" height="12" fill={gem} />
          <polygon points="29,18 47,18 44,21 29,21" fill="#ffffff" opacity="0.28" />
          {/* Bottom-right architectural triangle */}
          <polygon points="29,46 38,32 48,46" fill={hi} />
          <polygon points="38,32 48,46 38,46" fill={lo} />
        </g>
      )

    /* R-40 守护堡盾 — 3D Fortress Bastion Shield & Diagnostic Pulse */
    case 'r_bug_shield':
      return (
        <g>
          {/* Bastion crest */}
          <polygon points="18,17 46,17 46,35 32,48 18,35" fill={lo} />
          <polygon points="18,17 32,17 32,48 18,35" fill={hi} />
          <polygon points="22,21 42,21 42,33.5 32,43 22,33.5" fill={p.wellEdge} />
          {/* Vermilion diagnostic heartbeat bar */}
          <polyline
            points="23,31 27.5,31 30,25.5 33.5,36 36,31 41,31"
            fill="none"
            stroke={gem}
            strokeWidth="2.8"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
          {/* Top battlements */}
          <rect x="20" y="14.5" width="5" height="3.5" fill={hi} />
          <rect x="29.5" y="14.5" width="5" height="3.5" fill={gem} />
          <rect x="39" y="14.5" width="5" height="3.5" fill={mid} />
        </g>
      )

    /* R-41 精密星盘 — 3D Octagonal Swiss Fortune Wheel & Vermilion Top Pointer */
    case 'r_fortune_wheel':
      return (
        <g>
          <polygon points="24,18 40,18 48,26 48,40 40,48 24,48 16,40 16,26" fill={p.wellEdge} stroke={hi} strokeWidth="2.4" />
          <polygon points="32,33 32,19 42,24" fill={gem} opacity="0.88" />
          <polygon points="32,33 46,33 42,43" fill={hi} opacity="0.72" />
          <polygon points="32,33 22,43 18,33" fill={mid} opacity="0.85" />
          <polygon points="32,33 22,23 32,19" fill={lo} opacity="0.75" />
          <rect x="31.2" y="19" width="1.6" height="28" fill={hi} />
          <rect x="18" y="32.2" width="28" height="1.6" fill={hi} />
          <polygon points="29,13 35,13 32,20.5" fill={gem} />
          <rect x="29" y="30" width="6" height="6" fill={hi} />
          <rect x="30.8" y="31.8" width="2.4" height="2.4" fill={gem} />
        </g>
      )

    /* R-42 黑杰克王牌 — 3D Stacked Architectural Ace Cards & Vermilion Diamond */
    case 'r_blackjack_ace':
      return (
        <g>
          {/* Back card */}
          <rect x="24" y="16" width="21" height="28" fill={mid} />
          <rect x="27" y="19" width="15" height="22" fill={lo} />
          {/* Front Ace card */}
          <rect x="17" y="20" width="21" height="28" fill={hi} />
          <rect x="19.5" y="22.5" width="16" height="23" fill={p.wellEdge} />
          {/* Vermilion center diamond pip */}
          <polygon points="27.5,27 33,34 27.5,41 22,34" fill={gem} />
          <polygon points="27.5,27 22,34 27.5,34" fill="#ffffff" opacity="0.32" />
          {/* Corner indices */}
          <rect x="20.5" y="23.5" width="3" height="3" fill={hi} />
          <rect x="31.5" y="41.5" width="3" height="3" fill={hi} />
        </g>
      )

    /* R-43 高低牌阶 — 3D Opposing Ascent/Descent Stepped Chevrons */
    case 'r_hilo_cascade':
      return (
        <g>
          {/* Left rising vermilion pillar & arrow */}
          <polygon points="24,16 32,26 27.5,26 27.5,46 20.5,46 20.5,26 16,26" fill={gem} />
          <polygon points="24,16 20.5,26 24,26" fill="#ffffff" opacity="0.28" />
          {/* Right descending architectural arrow */}
          <polygon points="40,48 48,38 43.5,38 43.5,18 36.5,18 36.5,38 32,38" fill={hi} />
          <polygon points="40,48 43.5,38 40,38 40,18 43.5,18 43.5,38 48,38" fill={mid} />
        </g>
      )

    /* R-44 启程山盘 — 3D Sculpted Shanse Twin Peaks & Guiding Cardinal Compass Star */
    case 'r_voyager_compass':
      return (
        <g>
          {/* Outer cardinal precision frame ticks */}
          <rect x="30.8" y="12.5" width="2.4" height="4.2" fill={hi} />
          <rect x="30.8" y="47.3" width="2.4" height="3.2" fill={lo} />
          <rect x="13" y="30.8" width="4.2" height="2.4" fill={hi} />
          <rect x="46.8" y="30.8" width="4.2" height="2.4" fill={lo} />
          {/* Lower architectural twin mountain peaks */}
          <polygon points="15,46 25.5,31 25.5,46" fill={hi} />
          <polygon points="25.5,31 35,46 25.5,46" fill={lo} />
          <polygon points="29,46 38.5,34 38.5,46" fill={mid} />
          <polygon points="38.5,34 49,46 38.5,46" fill={lo} />
          {/* Ground plinth */}
          <rect x="15" y="45" width="34" height="2.4" fill={p.wellEdge} />
          {/* Elevated 4-point faceted compass star hovering above peaks */}
          <polygon points="32,16 35.6,25.4 32,29 28.4,25.4" fill={gem} />
          <polygon points="32,16 32,29 28.4,25.4" fill="#ffffff" opacity="0.34" />
          <polygon points="32,42 35.6,32.6 32,29 28.4,32.6" fill={p.gemLo} />
          <polygon points="19,29 28.4,25.4 32,29 28.4,32.6" fill={hi} />
          <polygon points="45,29 35.6,25.4 32,29 35.6,32.6" fill={mid} />
          {/* Central compass jewel */}
          <polygon points="32,26 35,29 32,32 29,29" fill={hi} />
          <rect x="31" y="28" width="2" height="2" fill={gem} />
        </g>
      )

    /* M-14 山色元老 — 3D Monumental Stepped Obelisk & Vermilion Pyramidion */
    case 'm_genesis_pillar':
    default:
      return (
        <g>
          {/* Dual stepped architectural plinths */}
          <polygon points="17,43 47,43 49,47 15,47" fill={lo} />
          <polygon points="20.5,39 43.5,39 45.5,43 18.5,43" fill={hi} />
          {/* Obelisk shaft (left lit, right shaded) */}
          <polygon points="26.5,25 32,25 32,39 24.5,39" fill={hi} />
          <polygon points="32,25 37.5,25 39.5,39 32,39" fill={lo} />
          {/* Central fluted seam */}
          <rect x="31.3" y="27" width="1.4" height="10" fill={p.wellEdge} />
          {/* Faceted vermilion pyramidion apex */}
          <polygon points="32,14 25.5,25 32,25" fill={gem} />
          <polygon points="32,14 38.5,25 32,25" fill={p.gemLo} />
          <polygon points="32,14 25.5,25 29.5,25" fill="#ffffff" opacity="0.34" />
        </g>
      )
  }
}

interface ChassisGeometry {
  extrude: string
  outer: string
  hiEdge: string
  loEdge: string
  well: string
  wellShadow: string
  rivets: [number, number, number][]
  reliefTransform?: string
}

const CHASSIS_GEOMETRIES: Record<MedalChassis, ChassisGeometry> = {
  octagon: {
    extrude: '20,6 48,6 62,20 62,48 48,62 20,62 6,48 6,20',
    outer: '18,3 46,3 60,17 60,45 46,59 18,59 4,45 4,17',
    hiEdge: '6,43.5 6,18 19,5 44.5,5',
    loEdge: '58,18.5 58,44 45,57 19.5,57',
    well: '20.5,9 43.5,9 54,19.5 54,42.5 43.5,53 20.5,53 10,42.5 10,19.5',
    wellShadow: '11.5,41.5 11.5,20.2 21.2,10.5 42.8,10.5',
    rivets: [
      [13.5, 12.5, 0.85],
      [48.3, 12.5, 0.7],
      [13.5, 47.3, 0.7],
      [48.3, 47.3, 0.55],
    ],
  },
  shield: {
    extrude: '13,7 55,7 60,14 58,40 34,62 10,40 8,14',
    outer: '11,4 53,4 58,11 56,37 32,59 8,37 6,11',
    hiEdge: '9.5,36 7.8,12 12,6 51.5,6',
    loEdge: '56.2,12 54.4,36 32,56.8',
    well: '15,10 49,10 52.5,14.8 50.8,35.2 32,52.8 13.2,35.2 11.5,14.8',
    wellShadow: '14.5,34.5 13,15.5 16,11.5 48,11.5',
    rivets: [
      [12.5, 7.2, 0.85],
      [49.5, 7.2, 0.72],
      [30.9, 53.8, 0.65],
    ],
    reliefTransform: 'translate(32, 30.5) scale(0.9) translate(-32, -32)',
  },
  diamond: {
    extrude: '34,6 62,34 34,62 6,34',
    outer: '32,3 60,31 32,59 4,31',
    hiEdge: '6.8,31 32,5.8 57.2,31',
    loEdge: '57.2,31 32,56.2 6.8,31',
    well: '32,10.5 52.5,31 32,51.5 11.5,31',
    wellShadow: '13.2,31 32,12.2 50.8,31',
    rivets: [
      [30.9, 6.2, 0.85],
      [54.2, 29.9, 0.7],
      [7.6, 29.9, 0.78],
      [30.9, 53.6, 0.6],
    ],
    reliefTransform: 'translate(32, 31) scale(0.78) translate(-32, -32)',
  },
  hexagon: {
    extrude: '20,7 48,7 62,34 48,61 20,61 6,34',
    outer: '18,4 46,4 60,31 46,58 18,58 4,31',
    hiEdge: '6.5,31 19.2,6 44.8,6',
    loEdge: '57.5,31 44.8,56 19.2,56',
    well: '21,10 43,10 53.8,31 43,52 21,52 10.2,31',
    wellShadow: '12,31 22,11.5 42,11.5',
    rivets: [
      [18.8, 6.8, 0.85],
      [43.2, 6.8, 0.72],
      [18.8, 53, 0.68],
      [43.2, 53, 0.56],
    ],
    reliefTransform: 'translate(32, 31) scale(0.92) translate(-32, -32)',
  },
}

export function MedalGlyph({
  medalKey,
  iconKey,
  chassis = 'octagon',
  tier = 'stone',
  size = 24,
  locked = false,
  className,
}: MedalGlyphProps) {
  const rawUid = useId()
  const uid = `mg_${rawUid.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const resolvedKey = iconKey || medalKey
  const p = TIER_PALETTES[tier] || TIER_PALETTES.stone
  const geom = CHASSIS_GEOMETRIES[chassis] || CHASSIS_GEOMETRIES.octagon
  const cls = className ? `eco-medal-svg ${className}` : 'eco-medal-svg'

  const ids = {
    extrude: `${uid}_ex`,
    rim: `${uid}_rm`,
    well: `${uid}_wl`,
    hi: `${uid}_hi`,
    mid: `${uid}_md`,
    lo: `${uid}_lo`,
    gem: `${uid}_gm`,
    clip: `${uid}_cp`,
    shadow: `${uid}_sh`,
  }

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className={cls}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ids.extrude} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={p.extrudeTop} />
          <stop offset="100%" stopColor={p.extrudeBot} />
        </linearGradient>
        <linearGradient id={ids.rim} x1="0.08" y1="0.05" x2="0.92" y2="0.95">
          <stop offset="0%" stopColor={p.rimHi} />
          <stop offset="32%" stopColor={p.rimMid} />
          <stop offset="68%" stopColor={p.rimLo} />
          <stop offset="88%" stopColor={p.rimMid} />
          <stop offset="100%" stopColor={p.rimEdge} />
        </linearGradient>
        <radialGradient id={ids.well} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor={p.wellCenter} />
          <stop offset="100%" stopColor={p.wellEdge} />
        </radialGradient>
        <linearGradient id={ids.hi} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={p.reliefHi} />
          <stop offset="100%" stopColor={p.reliefMid} />
        </linearGradient>
        <linearGradient id={ids.mid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={p.reliefMid} />
          <stop offset="100%" stopColor={p.reliefLo} />
        </linearGradient>
        <linearGradient id={ids.lo} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={p.reliefLo} />
          <stop offset="100%" stopColor={p.wellEdge} />
        </linearGradient>
        <linearGradient id={ids.gem} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={p.gemHi} />
          <stop offset="52%" stopColor={p.gemMid} />
          <stop offset="100%" stopColor={p.gemLo} />
        </linearGradient>
        <filter id={ids.shadow} x="-20%" y="-20%" width="145%" height="145%">
          <feDropShadow dx="1.3" dy="2" stdDeviation="1.15" floodColor="#000000" floodOpacity="0.65" />
        </filter>
        <clipPath id={ids.clip}>
          <polygon points={geom.outer} />
        </clipPath>
      </defs>

      {/* 1. Physical 3D Extruded Bottom-Right Metallic Chassis Thickness */}
      <polygon points={geom.extrude} fill={`url(#${ids.extrude})`} />

      {/* 2. Primary Forged Architectural Bezel */}
      <polygon
        points={geom.outer}
        fill={`url(#${ids.rim})`}
        stroke={p.rimEdge}
        strokeWidth="1.2"
      />

      {/* 3. Top-Left Catch-Light Bevel Edge & Bottom-Right Shade Edge */}
      <polyline
        points={geom.hiEdge}
        stroke="#ffffff"
        strokeWidth="1.4"
        opacity={locked ? 0.25 : 0.65}
      />
      <polyline
        points={geom.loEdge}
        stroke="#000000"
        strokeWidth="1.4"
        opacity="0.38"
      />

      {/* 4. Recessed Inner Bevel Frame & Cloisonné Enamel Well */}
      <polygon
        points={geom.well}
        fill={`url(#${ids.well})`}
        stroke={p.innerRing}
        strokeWidth="1.15"
        opacity="0.96"
      />
      {/* Deep inner cast rim shadow inside enamel well (top-left recessed depth) */}
      <polyline
        points={geom.wellShadow}
        stroke="#000000"
        strokeWidth="2.2"
        opacity="0.52"
      />

      {/* 5. Architectural Micro-Rivets on Chamfer Frame */}
      {geom.rivets.map(([rx, ry, ro], idx) => (
        <rect key={idx} x={rx} y={ry} width="2.2" height="2.2" fill={p.rivet} opacity={ro} />
      ))}

      {/* 6. Sculpted Multi-Faceted 3D Central Relief with Native Contact Shadow */}
      <g filter={`url(#${ids.shadow})`} transform={geom.reliefTransform}>
        {renderRelief(resolvedKey, ids, p)}
      </g>

      {/* 7. Diagonal Studio Specular Sheen Band Clipped to Chassis */}
      <g clipPath={`url(#${ids.clip})`} pointerEvents="none">
        <polygon points="0,24 28,0 41,0 0,37" fill="#ffffff" opacity={p.sheenOpacity} />
        <polygon points="0,42 46,0 51,0 0,47" fill="#ffffff" opacity={p.sheenOpacity * 0.45} />
      </g>
    </svg>
  )
}
