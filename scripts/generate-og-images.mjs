// Generates crisp 1200x630 Swiss Industrial OG / Share PNG images + PWA icons for 山色 (Shanse).
// Usage: node scripts/generate-og-images.mjs
import { mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'

const ROOT = resolve(new URL('..', import.meta.url).pathname)
const PUBLIC_DIR = resolve(ROOT, 'public')
const OG_DIR = resolve(PUBLIC_DIR, 'og')
mkdirSync(OG_DIR, { recursive: true })

function loadPlaywright() {
  try {
    return createRequire(resolve(ROOT, 'package.json'))('playwright-core')
  } catch {
    return createRequire(resolve(ROOT, 'package.json'))('playwright')
  }
}

const { chromium } = loadPlaywright()
const CHROME_PATH =
  process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const renderBrandMark = (isDark) => `<svg width="46" height="46" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M5 17.5L15 7.5H24.5L14.5 17.5H5Z" fill="${isDark ? '#FCFCFA' : '#101010'}"/>
  <path d="M11.5 28.5L21.5 18.5H31L21 28.5H11.5Z" fill="${isDark ? '#FCFCFA' : '#101010'}"/>
  <path d="M5 28.5L11.5 22V28.5H5Z" fill="${isDark ? '#FCFCFA' : '#101010'}" fill-opacity="0.34"/>
  <rect x="25.5" y="7.5" width="5.5" height="5.5" fill="#FF4D00"/>
</svg>`

const CARDS = [
  {
    out: resolve(PUBLIC_DIR, 'og-image.png'),
    theme: 'dark',
    index: '00 // PUBLICATION',
    badge: 'SHANSE',
    title: '山色 · SHANSE',
    subtitle: '山色有无中 · 独立写作、圈子与全球足迹。',
    enSub: 'Shanse · Essays, Circles, Rare Domains & Telemetry',
    url: 'https://example.com/',
    graphic: `
      <svg width="430" height="430" viewBox="0 0 430 430" fill="none">
        <rect x="16" y="16" width="398" height="398" stroke="#2D2D2A" stroke-width="2"/>
        <line x1="16" y1="148" x2="414" y2="148" stroke="#2D2D2A" stroke-width="1.5"/>
        <line x1="16" y1="282" x2="414" y2="282" stroke="#2D2D2A" stroke-width="1.5"/>
        <line x1="215" y1="16" x2="215" y2="414" stroke="#2D2D2A" stroke-width="1.5"/>
        <rect x="40" y="42" width="150" height="82" fill="#1B1B19" stroke="#FCFCFA" stroke-width="2"/>
        <rect x="54" y="56" width="34" height="10" fill="#FF4D00"/>
        <rect x="54" y="76" width="118" height="8" fill="#FCFCFA"/>
        <rect x="54" y="92" width="90" height="6" fill="#7A7A73"/>
        <rect x="238" y="42" width="152" height="82" fill="#151514" stroke="#3F3F3A" stroke-width="1.5"/>
        <circle cx="314" cy="83" r="28" stroke="#FCFCFA" stroke-width="2"/>
        <circle cx="314" cy="83" r="14" stroke="#FF4D00" stroke-width="2"/>
        <rect x="310" y="79" width="8" height="8" fill="#FF4D00"/>
        <rect x="40" y="172" width="350" height="86" fill="#FCFCFA"/>
        <rect x="60" y="192" width="14" height="46" fill="#FF4D00"/>
        <rect x="90" y="194" width="205" height="16" fill="#101010"/>
        <rect x="90" y="220" width="260" height="8" fill="#6F6F68"/>
        <rect x="90" y="234" width="180" height="8" fill="#A0A098"/>
        <rect x="40" y="306" width="150" height="84" fill="#151514" stroke="#3F3F3A" stroke-width="1.5"/>
        <rect x="56" y="324" width="118" height="10" fill="#FCFCFA"/>
        <rect x="56" y="344" width="92" height="6" fill="#6B6B65"/>
        <rect x="56" y="362" width="44" height="12" fill="#2A2A27"/>
        <rect x="238" y="306" width="152" height="84" fill="#FF4D00"/>
        <rect x="256" y="326" width="48" height="44" fill="#101010"/>
        <rect x="316" y="328" width="56" height="10" fill="#101010"/>
        <rect x="316" y="348" width="40" height="10" fill="#101010"/>
      </svg>
    `,
  },
  {
    out: resolve(OG_DIR, 'post.png'),
    theme: 'light',
    index: '01 // EDITORIAL',
    badge: 'ARTICLE',
    title: '长文出版 · ARTICLE',
    subtitle: '瑞士工业风长文阅读、结构化目录与双主题代码高亮。',
    enSub: 'Long-form Engineering Essays & Technical Monograph',
    url: 'https://example.com/posts/',
    graphic: `
      <svg width="430" height="430" viewBox="0 0 430 430" fill="none">
        <rect x="24" y="24" width="382" height="382" fill="#FFFFFF" stroke="#101010" stroke-width="3"/>
        <rect x="24" y="24" width="12" height="382" fill="#FF4D00"/>
        <rect x="64" y="58" width="92" height="18" fill="#101010"/>
        <rect x="64" y="96" width="302" height="24" fill="#101010"/>
        <rect x="64" y="130" width="234" height="24" fill="#101010"/>
        <line x1="64" y1="176" x2="374" y2="176" stroke="#D5D5CE" stroke-width="2"/>
        <rect x="64" y="198" width="210" height="10" fill="#52524C"/>
        <rect x="64" y="218" width="230" height="10" fill="#52524C"/>
        <rect x="64" y="238" width="184" height="10" fill="#52524C"/>
        <rect x="64" y="270" width="230" height="96" fill="#101010"/>
        <rect x="82" y="290" width="52" height="8" fill="#FF4D00"/>
        <rect x="82" y="310" width="174" height="8" fill="#FCFCFA"/>
        <rect x="82" y="328" width="136" height="8" fill="#8C8C84"/>
        <rect x="82" y="346" width="110" height="8" fill="#7AD9A2"/>
        <line x1="316" y1="196" x2="316" y2="366" stroke="#101010" stroke-width="2"/>
        <rect x="315" y="196" width="4" height="44" fill="#FF4D00"/>
        <rect x="328" y="200" width="46" height="8" fill="#101010"/>
        <rect x="328" y="220" width="38" height="6" fill="#8C8C84"/>
        <rect x="328" y="238" width="42" height="6" fill="#8C8C84"/>
        <rect x="328" y="256" width="34" height="6" fill="#8C8C84"/>
      </svg>
    `,
  },
  {
    out: resolve(OG_DIR, 'archive.png'),
    theme: 'light',
    index: '02 // CHRONOLOGY',
    badge: 'ARCHIVE',
    title: '时间归档 · ARCHIVE',
    subtitle: '按年份脉络、分类目录与标签索引浏览全部已发布文章。',
    enSub: 'Complete Chronological Index, Categories & Tag Matrix',
    url: 'https://example.com/archive',
    graphic: `
      <svg width="430" height="430" viewBox="0 0 430 430" fill="none">
        <rect x="20" y="20" width="390" height="390" fill="#FFFFFF" stroke="#101010" stroke-width="3"/>
        <line x1="112" y1="20" x2="112" y2="410" stroke="#101010" stroke-width="2"/>
        <text x="42" y="88" fill="#FF4D00" font-family="ui-monospace, Menlo, monospace" font-size="24" font-weight="700">2026</text>
        <rect x="104" y="72" width="16" height="16" fill="#FF4D00"/>
        <rect x="142" y="64" width="236" height="36" fill="#F2F2EC" stroke="#101010" stroke-width="1.5"/>
        <rect x="158" y="78" width="150" height="10" fill="#101010"/>
        <rect x="106" y="130" width="12" height="12" fill="#101010"/>
        <rect x="142" y="118" width="236" height="36" fill="#FFFFFF" stroke="#C8C8C0" stroke-width="1.5"/>
        <rect x="158" y="132" width="182" height="10" fill="#52524C"/>
        <rect x="106" y="184" width="12" height="12" fill="#101010"/>
        <rect x="142" y="172" width="236" height="36" fill="#FFFFFF" stroke="#C8C8C0" stroke-width="1.5"/>
        <rect x="158" y="186" width="136" height="10" fill="#52524C"/>
        <line x1="20" y1="234" x2="410" y2="234" stroke="#101010" stroke-width="2"/>
        <text x="42" y="294" fill="#101010" font-family="ui-monospace, Menlo, monospace" font-size="24" font-weight="700">2025</text>
        <rect x="104" y="278" width="16" height="16" fill="#101010"/>
        <rect x="142" y="270" width="236" height="36" fill="#101010"/>
        <rect x="158" y="284" width="166" height="10" fill="#FCFCFA"/>
        <rect x="106" y="336" width="12" height="12" fill="#FF4D00"/>
        <rect x="142" y="324" width="236" height="36" fill="#F2F2EC" stroke="#101010" stroke-width="1.5"/>
        <rect x="158" y="338" width="128" height="10" fill="#101010"/>
      </svg>
    `,
  },
  {
    out: resolve(OG_DIR, 'links.png'),
    theme: 'dark',
    index: '03 // NETWORK',
    badge: 'LINKS',
    title: '友情链接 · LINKS',
    subtitle: '彼此独立、保持更新、值得长期订阅的数字邻里与自助互链。',
    enSub: 'Independent Digital Neighbors & Reciprocal Exchange',
    url: 'https://example.com/links',
    graphic: `
      <svg width="430" height="430" viewBox="0 0 430 430" fill="none">
        <line x1="108" y1="108" x2="322" y2="108" stroke="#FF4D00" stroke-width="2.5"/>
        <line x1="108" y1="108" x2="108" y2="322" stroke="#3D3D38" stroke-width="2"/>
        <line x1="322" y1="108" x2="322" y2="322" stroke="#3D3D38" stroke-width="2"/>
        <line x1="108" y1="322" x2="322" y2="322" stroke="#3D3D38" stroke-width="2"/>
        <line x1="108" y1="108" x2="322" y2="322" stroke="#3D3D38" stroke-width="1.5" stroke-dasharray="6 6"/>
        <line x1="322" y1="108" x2="108" y2="322" stroke="#FF4D00" stroke-width="1.5" stroke-dasharray="6 6"/>
        <rect x="44" y="44" width="128" height="128" fill="#FCFCFA" stroke="#FCFCFA" stroke-width="2"/>
        <rect x="60" y="60" width="32" height="32" fill="#FF4D00"/>
        <rect x="60" y="108" width="90" height="12" fill="#101010"/>
        <rect x="60" y="130" width="66" height="8" fill="#6F6F68"/>
        <rect x="258" y="44" width="128" height="128" fill="#191917" stroke="#FCFCFA" stroke-width="2"/>
        <rect x="274" y="60" width="32" height="32" fill="#FCFCFA"/>
        <rect x="274" y="108" width="88" height="12" fill="#FCFCFA"/>
        <rect x="274" y="130" width="60" height="8" fill="#8C8C84"/>
        <rect x="44" y="258" width="128" height="128" fill="#191917" stroke="#52524C" stroke-width="2"/>
        <rect x="60" y="274" width="32" height="32" fill="#32322E" stroke="#FCFCFA" stroke-width="1.5"/>
        <rect x="60" y="322" width="84" height="12" fill="#FCFCFA"/>
        <rect x="60" y="344" width="64" height="8" fill="#7A7A73"/>
        <rect x="258" y="258" width="128" height="128" fill="#FF4D00"/>
        <rect x="274" y="274" width="32" height="32" fill="#101010"/>
        <rect x="274" y="322" width="86" height="12" fill="#101010"/>
        <rect x="274" y="344" width="58" height="8" fill="#101010"/>
        <rect x="197" y="197" width="36" height="36" fill="#101010" stroke="#FF4D00" stroke-width="3"/>
      </svg>
    `,
  },
  {
    out: resolve(OG_DIR, 'guestbook.png'),
    theme: 'light',
    index: '04 // TRACES',
    badge: 'GUESTBOOK',
    title: '访客留言墙 · GUESTBOOK',
    subtitle: '留给世界各地路过访客的公共足迹墙与实时对话记录。',
    enSub: 'Public Visitor Trace Wall & Open Guestbook Notes',
    url: 'https://example.com/guestbook',
    graphic: `
      <svg width="430" height="430" viewBox="0 0 430 430" fill="none">
        <rect x="34" y="34" width="286" height="156" fill="#FFFFFF" stroke="#101010" stroke-width="3"/>
        <rect x="42" y="42" width="286" height="156" fill="#101010" opacity="0.08"/>
        <rect x="34" y="34" width="286" height="156" fill="#FFFFFF" stroke="#101010" stroke-width="3"/>
        <rect x="56" y="56" width="34" height="34" fill="#FF4D00"/>
        <rect x="104" y="60" width="110" height="12" fill="#101010"/>
        <rect x="104" y="80" width="70" height="8" fill="#8C8C84"/>
        <rect x="56" y="112" width="234" height="10" fill="#3A3A35"/>
        <rect x="56" y="132" width="206" height="10" fill="#3A3A35"/>
        <rect x="56" y="152" width="142" height="10" fill="#7A7A73"/>

        <rect x="110" y="220" width="286" height="168" fill="#101010" stroke="#101010" stroke-width="3"/>
        <rect x="110" y="220" width="286" height="8" fill="#FF4D00"/>
        <rect x="134" y="250" width="34" height="34" fill="#FCFCFA"/>
        <rect x="182" y="254" width="122" height="12" fill="#FCFCFA"/>
        <rect x="182" y="274" width="84" height="8" fill="#8C8C84"/>
        <rect x="134" y="308" width="230" height="10" fill="#E2E2DA"/>
        <rect x="134" y="328" width="194" height="10" fill="#A0A098"/>
        <rect x="134" y="348" width="96" height="10" fill="#FF4D00"/>
      </svg>
    `,
  },
  {
    out: resolve(OG_DIR, 'domains.png'),
    theme: 'dark',
    index: '05 // ARTIFACTS',
    badge: 'DOMAINS',
    title: '域名藏品 · DOMAINS',
    subtitle: '9 件极简互联网域名标识与实时 3D 几何雕塑展厅。',
    enSub: 'Curated Collection of 9 Minimalist Domain Artifacts',
    url: 'https://example.com/domains',
    graphic: `
      <svg width="430" height="430" viewBox="0 0 430 430" fill="none">
        <rect x="22" y="22" width="386" height="386" stroke="#363632" stroke-width="2"/>
        <rect x="64" y="64" width="302" height="302" stroke="#FCFCFA" stroke-width="2"/>
        <polygon points="215,82 348,215 215,348 82,215" stroke="#FF4D00" stroke-width="3" fill="rgba(255,77,0,0.08)"/>
        <circle cx="215" cy="215" r="88" stroke="#FCFCFA" stroke-width="2" stroke-dasharray="5 5"/>
        <rect x="185" y="185" width="60" height="60" fill="#FCFCFA"/>
        <rect x="197" y="197" width="36" height="36" fill="#101010"/>
        <rect x="209" y="209" width="12" height="12" fill="#FF4D00"/>
        <text x="80" y="100" fill="#8C8C84" font-family="ui-monospace, Menlo, monospace" font-size="15" font-weight="700">01 // SHANSE.DEV</text>
        <text x="242" y="346" fill="#FF4D00" font-family="ui-monospace, Menlo, monospace" font-size="15" font-weight="700">09 ARTIFACTS</text>
      </svg>
    `,
  },
  {
    out: resolve(OG_DIR, 'observatory.png'),
    theme: 'dark',
    index: '06 // TELEMETRY',
    badge: 'OBSERVATORY',
    title: '全球观测站 · OBSERVATORY',
    subtitle: '基于自建统计驱动的 3D 经纬地球与全球访客地区排行。',
    enSub: 'Interactive 3D Meridional Globe & Global Visitor Telemetry',
    url: 'https://example.com/observatory',
    graphic: `
      <svg width="430" height="430" viewBox="0 0 430 430" fill="none">
        <circle cx="215" cy="215" r="172" stroke="#FCFCFA" stroke-width="2.5"/>
        <circle cx="215" cy="215" r="126" stroke="#3D3D38" stroke-width="1.5"/>
        <ellipse cx="215" cy="215" rx="82" ry="172" stroke="#52524C" stroke-width="1.5"/>
        <ellipse cx="215" cy="215" rx="172" ry="64" stroke="#52524C" stroke-width="1.5"/>
        <line x1="215" y1="22" x2="215" y2="408" stroke="#363632" stroke-width="1.5"/>
        <line x1="22" y1="215" x2="408" y2="215" stroke="#363632" stroke-width="1.5"/>
        <path d="M114 152 Q215 84 316 172" stroke="#FF4D00" stroke-width="3" fill="none"/>
        <path d="M132 276 Q220 198 316 172" stroke="#FF4D00" stroke-width="2.5" stroke-dasharray="5 4" fill="none"/>
        <rect x="308" y="164" width="16" height="16" fill="#FF4D00"/>
        <rect x="108" y="146" width="12" height="12" fill="#FCFCFA"/>
        <rect x="126" y="270" width="12" height="12" fill="#FCFCFA"/>
        <circle cx="316" cy="172" r="24" stroke="#FF4D00" stroke-width="1.5"/>
      </svg>
    `,
  },
  {
    out: resolve(OG_DIR, 'about.png'),
    theme: 'light',
    index: '07 // DOSSIER',
    badge: 'ABOUT',
    title: '关于本站 · ABOUT',
    subtitle: '独立工程师的瑞士工业风数字档案、站点规格与联系方式。',
    enSub: 'Architectural Site Dossier, Telemetry Specs & Contacts',
    url: 'https://example.com/about',
    graphic: `
      <svg width="430" height="430" viewBox="0 0 430 430" fill="none">
        <rect x="22" y="22" width="386" height="386" fill="#FFFFFF" stroke="#101010" stroke-width="3"/>
        <rect x="22" y="22" width="154" height="386" fill="#F2F2EC" stroke="#101010" stroke-width="2"/>
        <rect x="48" y="54" width="60" height="60" fill="#101010"/>
        <rect x="58" y="92" width="12" height="12" fill="#FF4D00"/>
        <rect x="48" y="138" width="96" height="12" fill="#101010"/>
        <rect x="48" y="160" width="72" height="8" fill="#7A7A73"/>
        <line x1="48" y1="196" x2="152" y2="196" stroke="#C8C8C0" stroke-width="1.5"/>
        <rect x="48" y="216" width="10" height="10" fill="#FF4D00"/>
        <rect x="66" y="217" width="64" height="8" fill="#101010"/>
        <line x1="48" y1="248" x2="152" y2="248" stroke="#C8C8C0" stroke-width="1.5"/>
        <rect x="48" y="268" width="100" height="8" fill="#52524C"/>
        <rect x="48" y="290" width="84" height="8" fill="#8C8C84"/>
        <rect x="48" y="340" width="102" height="32" fill="#FF4D00"/>

        <rect x="206" y="58" width="168" height="20" fill="#101010"/>
        <rect x="206" y="96" width="174" height="10" fill="#52524C"/>
        <rect x="206" y="116" width="158" height="10" fill="#52524C"/>
        <rect x="206" y="136" width="132" height="10" fill="#52524C"/>
        <rect x="206" y="176" width="174" height="90" fill="#F6F6F2" stroke="#101010" stroke-width="1.5"/>
        <rect x="206" y="176" width="6" height="90" fill="#FF4D00"/>
        <rect x="228" y="198" width="128" height="10" fill="#101010"/>
        <rect x="228" y="220" width="110" height="8" fill="#6F6F68"/>
        <rect x="228" y="238" width="90" height="8" fill="#6F6F68"/>
        <rect x="206" y="294" width="160" height="10" fill="#52524C"/>
        <rect x="206" y="314" width="142" height="10" fill="#52524C"/>
        <rect x="206" y="334" width="116" height="10" fill="#8C8C84"/>
      </svg>
    `,
  },
  {
    out: resolve(OG_DIR, 'profile.png'),
    theme: 'light',
    index: '08 // IDENTITY PASS',
    badge: 'PROFILE CARD',
    title: '数字名片 · PASS',
    subtitle: '瑞士工业风数字身份通行证、创作数据矩阵与公开互动足迹。',
    enSub: 'Swiss Digital Identity Pass, Telemetry Matrix & Public Footprints',
    url: 'https://example.com/authors/',
    graphic: `
      <svg width="430" height="430" viewBox="0 0 430 430" fill="none">
        <rect x="30" y="38" width="374" height="358" fill="#101010"/>
        <rect x="22" y="30" width="374" height="358" fill="#FFFFFF" stroke="#101010" stroke-width="3"/>
        <rect x="22" y="30" width="374" height="40" fill="#101010"/>
        <rect x="38" y="45" width="10" height="10" fill="#FF4D00"/>
        <rect x="56" y="46" width="140" height="8" fill="#FCFCFA"/>
        <rect x="44" y="92" width="76" height="76" fill="#F0F0EA" stroke="#101010" stroke-width="2.5"/>
        <rect x="48" y="96" width="34" height="68" fill="#101010"/>
        <rect x="82" y="96" width="34" height="34" fill="#FF4D00"/>
        <circle cx="82" cy="130" r="18" fill="#FCFCFA"/>
        <rect x="138" y="96" width="64" height="18" fill="#FF4D00"/>
        <rect x="138" y="124" width="184" height="22" fill="#101010"/>
        <rect x="138" y="156" width="112" height="10" fill="#7A7A73"/>
        <line x1="22" y1="192" x2="396" y2="192" stroke="#101010" stroke-width="2"/>
        <line x1="209" y1="192" x2="209" y2="294" stroke="#D5D5CE" stroke-width="1.5"/>
        <rect x="44" y="212" width="68" height="8" fill="#7A7A73"/>
        <rect x="44" y="232" width="54" height="34" fill="#FF4D00"/>
        <rect x="230" y="212" width="68" height="8" fill="#7A7A73"/>
        <rect x="230" y="232" width="96" height="34" fill="#101010"/>
        <line x1="22" y1="294" x2="396" y2="294" stroke="#101010" stroke-width="2"/>
        <rect x="44" y="312" width="58" height="58" fill="#FFFFFF" stroke="#101010" stroke-width="2"/>
        <rect x="52" y="320" width="16" height="16" fill="#101010"/>
        <rect x="78" y="320" width="16" height="16" fill="#101010"/>
        <rect x="52" y="346" width="16" height="16" fill="#101010"/>
        <rect x="74" y="344" width="20" height="20" fill="#FF4D00"/>
        <rect x="120" y="320" width="144" height="12" fill="#101010"/>
        <rect x="120" y="342" width="196" height="8" fill="#7A7A73"/>
      </svg>
    `,
  },
  {
    out: resolve(OG_DIR, 'circles.png'),
    theme: 'dark',
    index: '09 // COMMUNITY',
    badge: 'CIRCLES',
    title: '圈子社区 · CIRCLES',
    subtitle: '专题讨论、两级盖楼、成员共创与透明治理的瑞士风社区空间。',
    enSub: 'Topic Circles, Structured Threads & Member Governance',
    url: 'https://example.com/circles',
    graphic: `
      <svg width="430" height="430" viewBox="0 0 430 430" fill="none">
        <rect x="20" y="20" width="390" height="390" stroke="#363632" stroke-width="2"/>
        <rect x="44" y="44" width="156" height="156" fill="#181816" stroke="#FCFCFA" stroke-width="2.5"/>
        <rect x="62" y="62" width="38" height="38" fill="#FF4D00"/>
        <rect x="62" y="116" width="112" height="12" fill="#FCFCFA"/>
        <rect x="62" y="140" width="84" height="8" fill="#8C8C84"/>
        <rect x="62" y="160" width="60" height="8" fill="#52524C"/>

        <rect x="230" y="44" width="156" height="156" fill="#FCFCFA" stroke="#FCFCFA" stroke-width="2.5"/>
        <rect x="248" y="62" width="38" height="38" fill="#101010"/>
        <rect x="296" y="72" width="18" height="18" fill="#FF4D00"/>
        <rect x="248" y="116" width="114" height="12" fill="#101010"/>
        <rect x="248" y="140" width="90" height="8" fill="#6F6F68"/>
        <rect x="248" y="160" width="64" height="8" fill="#A0A098"/>

        <rect x="44" y="230" width="342" height="156" fill="#151514" stroke="#FCFCFA" stroke-width="2"/>
        <rect x="44" y="230" width="10" height="156" fill="#FF4D00"/>
        <rect x="74" y="254" width="74" height="18" fill="#FF4D00"/>
        <rect x="160" y="256" width="186" height="14" fill="#FCFCFA"/>
        <rect x="74" y="292" width="270" height="10" fill="#8C8C84"/>
        <rect x="74" y="314" width="234" height="10" fill="#6F6F68"/>
        <rect x="74" y="346" width="88" height="16" fill="#2A2A27" stroke="#52524C" stroke-width="1"/>
        <rect x="174" y="346" width="88" height="16" fill="#2A2A27" stroke="#52524C" stroke-width="1"/>
      </svg>
    `,
  },
]

function renderCardHtml(card) {
  const isDark = card.theme === 'dark'
  const bg = isDark ? '#101010' : '#FCFCFA'
  const fg = isDark ? '#FCFCFA' : '#101010'
  const muted = isDark ? '#9E9E96' : '#5F5F59'
  const grid = isDark ? 'rgba(255,255,255,0.055)' : 'rgba(16,16,16,0.055)'
  const border = isDark ? '#32322E' : '#101010'
  const badgeBg = '#FF4D00'
  const badgeInk = '#101010'

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1200px; height: 630px; overflow: hidden; background: ${bg}; color: ${fg}; font-family: "Inter", "PingFang SC", "Noto Sans SC", -apple-system, sans-serif; }
  .canvas {
    position: relative;
    width: 1200px;
    height: 630px;
    padding: 46px 54px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 430px;
    gap: 44px;
    align-items: center;
    background-image:
      linear-gradient(to right, ${grid} 1px, transparent 1px),
      linear-gradient(to bottom, ${grid} 1px, transparent 1px);
    background-size: 60px 60px;
  }
  .frame {
    position: absolute;
    inset: 18px;
    border: 2px solid ${border};
    pointer-events: none;
  }
  .frame::before {
    content: '';
    position: absolute;
    top: -2px;
    left: -2px;
    width: 140px;
    height: 6px;
    background: #FF4D00;
  }
  .left {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    height: 500px;
    padding: 12px 0;
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 16px;
  }
  .brand-text {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 24px;
    font-weight: 800;
    letter-spacing: 0.14em;
  }
  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 16px;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: ${muted};
  }
  .eyebrow i {
    width: 10px;
    height: 10px;
    background: #FF4D00;
    display: inline-block;
  }
  .center {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .badge {
    align-self: flex-start;
    padding: 6px 14px;
    background: ${badgeBg};
    color: ${badgeInk};
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 15px;
    font-weight: 800;
    letter-spacing: 0.14em;
  }
  h1 {
    font-size: ${card.title.length > 13 ? '46px' : '54px'};
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.12;
    white-space: nowrap;
  }
  .sub {
    font-size: 24px;
    line-height: 1.5;
    color: ${muted};
    max-width: 560px;
  }
  .en-sub {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 15px;
    letter-spacing: 0.04em;
    color: ${muted};
    opacity: 0.85;
  }
  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 18px;
    border-top: 2px solid ${border};
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 16px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: ${muted};
  }
  .brand-text {
    font-size: 28px;
    font-weight: 800;
    letter-spacing: 0.16em;
    margin-right: -0.16em;
    line-height: 1;
    color: ${fg};
  }
  .foot strong {
    color: ${fg};
  }
  .right {
    display: flex;
    align-items: center;
    justify-content: center;
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="frame"></div>
    <div class="left">
      <div class="top">
        <div class="brand">
          ${renderBrandMark(isDark)}
          <span class="brand-text">山色</span>
        </div>
        <span class="eyebrow"><i></i>${card.index}</span>
      </div>
      <div class="center">
        <span class="badge">${card.badge}</span>
        <h1>${card.title}</h1>
        <p class="sub">${card.subtitle}</p>
        <p class="en-sub">${card.enSub}</p>
      </div>
      <div class="foot">
        <strong>${card.url}</strong>
        <span>SHANSE · SWISS PROTOCOL</span>
      </div>
    </div>
    <div class="right">${card.graphic}</div>
  </div>
</body>
</html>`
}

const PWA_ICONS = [
  { out: resolve(PUBLIC_DIR, 'apple-touch-icon.png'), size: 180 },
  { out: resolve(PUBLIC_DIR, 'icon-192.png'), size: 192 },
  { out: resolve(PUBLIC_DIR, 'icon-512.png'), size: 512 },
]

const logoSvgSource = readFileSync(resolve(PUBLIC_DIR, 'logo.svg'), 'utf8')

const browser = await chromium.launch({
  executablePath: CHROME_PATH,
  headless: true,
  args: ['--use-mock-keychain', '--password-store=basic'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  for (const card of CARDS) {
    await page.setContent(renderCardHtml(card), { waitUntil: 'load' })
    await page.screenshot({ path: card.out, type: 'png' })
    console.log('Generated:', card.out)
  }

  for (const icon of PWA_ICONS) {
    const iconPage = await browser.newPage({
      viewport: { width: icon.size, height: icon.size },
      deviceScaleFactor: 1,
    })
    try {
      await iconPage.setContent(
        `<!DOCTYPE html><html><body style="margin:0;padding:0;width:${icon.size}px;height:${icon.size}px;background:#101010;overflow:hidden;">${logoSvgSource.replace('<svg ', `<svg style="display:block" width="${icon.size}" height="${icon.size}" `)}</body></html>`,
        { waitUntil: 'load' },
      )
      await iconPage.screenshot({
        path: icon.out,
        type: 'png',
        clip: { x: 0, y: 0, width: icon.size, height: icon.size },
      })
      console.log('Generated:', icon.out)
    } finally {
      await iconPage.close()
    }
  }
} finally {
  await browser.close()
}
