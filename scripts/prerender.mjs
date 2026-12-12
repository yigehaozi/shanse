#!/usr/bin/env node
/**
 * 零依赖构建期 SSR 预渲染脚本：
 * 将 src/entry-server.tsx 编译到临时目录，输出默认英文（en）博客优先首屏外壳 HTML 注入 dist/index.html，
 * 同时生成支持全十语种自动检测/切换、新版「叠峰双 S」Logo 与双主题 Favicon 的静态兜底错误页（403 / 404 / 50x），
 * 随后自动清理临时产物并打印核心分包体积摘要。
 */
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, statSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'vite'

const FAVICON_DARK =
  "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2036%2036'%20fill='none'%3E%3Crect%20width='36'%20height='36'%20fill='%23101010'/%3E%3Cpath%20d='M5%2017.5L15%207.5H24.5L14.5%2017.5H5Z'%20fill='%23FCFCFA'/%3E%3Cpath%20d='M11.5%2028.5L21.5%2018.5H31L21%2028.5H11.5Z'%20fill='%23FCFCFA'/%3E%3Cpath%20d='M5%2028.5L11.5%2022V28.5H5Z'%20fill='%23FCFCFA'%20fill-opacity='0.34'/%3E%3Crect%20x='25.5'%20y='7.5'%20width='5.5'%20height='5.5'%20fill='%23FF4D00'/%3E%3C/svg%3E"

const FAVICON_LIGHT =
  "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2036%2036'%20fill='none'%3E%3Crect%20width='36'%20height='36'%20fill='%23FCFCFA'/%3E%3Cpath%20d='M5%2017.5L15%207.5H24.5L14.5%2017.5H5Z'%20fill='%23101010'/%3E%3Cpath%20d='M11.5%2028.5L21.5%2018.5H31L21%2028.5H11.5Z'%20fill='%23101010'/%3E%3Cpath%20d='M5%2028.5L11.5%2022V28.5H5Z'%20fill='%23101010'%20fill-opacity='0.34'/%3E%3Crect%20x='25.5'%20y='7.5'%20width='5.5'%20height='5.5'%20fill='%23FF4D00'/%3E%3C/svg%3E"

const COMMON_UI_I18N = {
  zh: { bcp47: 'zh-CN', native: '简体中文', brand: '山色', auto: '自动', langAria: '切换语言', theme: '明暗', reload: '刷新重试', home: '返回首页' },
  'zh-TW': { bcp47: 'zh-TW', native: '繁體中文', brand: '山色', auto: '自動', langAria: '切換語言', theme: '明暗', reload: '重新整理', home: '返回首頁' },
  en: { bcp47: 'en', native: 'English', brand: 'Shanse', auto: 'Auto', langAria: 'Select language', theme: 'Theme', reload: 'Reload', home: 'Back to Home' },
  ja: { bcp47: 'ja', native: '日本語', brand: '山色', auto: '自動', langAria: '言語を切り替え', theme: 'テーマ', reload: '再読み込み', home: 'ホームへ戻る' },
  ko: { bcp47: 'ko', native: '한국어', brand: 'Shanse', auto: '자동', langAria: '언어 선택', theme: '테마', reload: '새로고침', home: '홈으로 돌아가기' },
  ru: { bcp47: 'ru', native: 'Русский', brand: 'Shanse', auto: 'Авто', langAria: 'Выбор языка', theme: 'Тема', reload: 'Обновить', home: 'На главную' },
  fr: { bcp47: 'fr', native: 'Français', brand: 'Shanse', auto: 'Auto', langAria: 'Choisir la langue', theme: 'Thème', reload: 'Recharger', home: 'Retour à l’accueil' },
  de: { bcp47: 'de', native: 'Deutsch', brand: 'Shanse', auto: 'Auto', langAria: 'Sprache wählen', theme: 'Design', reload: 'Neu laden', home: 'Zur Startseite' },
  es: { bcp47: 'es', native: 'Español', brand: 'Shanse', auto: 'Auto', langAria: 'Seleccionar idioma', theme: 'Tema', reload: 'Recargar', home: 'Volver al inicio' },
  pt: { bcp47: 'pt', native: 'Português', brand: 'Shanse', auto: 'Auto', langAria: 'Selecionar idioma', theme: 'Tema', reload: 'Recarregar', home: 'Voltar ao início' },
}

function safeInlineJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
}

function renderStaticFallbackErrorHtml({ code, copy, iconPaths, showHome = true }) {
  const mergedDict = {}
  for (const [langCode, ui] of Object.entries(COMMON_UI_I18N)) {
    const c = copy[langCode] || copy.en
    mergedDict[langCode] = { ...ui, ...c }
  }
  const zhDefault = mergedDict.zh
  const dictPayload = safeInlineJson(mergedDict)

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="robots" content="noindex, nofollow" />
  <link rel="icon" media="(prefers-color-scheme: dark)" href="${FAVICON_DARK}" />
  <link rel="icon" media="(prefers-color-scheme: light)" href="${FAVICON_LIGHT}" />
  <title>${code} · ${zhDefault.title} · 山色</title>
  <style>html[data-foul-guard='1'] body{visibility:hidden}</style>
  <noscript><style>html[data-foul-guard='1'] body{visibility:visible!important}</style></noscript>
  <script>
    (function () {
      try {
        var saved = localStorage.getItem('wwwss-theme');
        if (saved === 'light' || saved === 'dark') {
          document.documentElement.setAttribute('data-theme', saved);
        }
        var ss = localStorage.getItem('wwwss-skin') || localStorage.getItem('wwwss-default-skin');
        if (ss === 'swiss' || ss === 'minimal' || ss === 'paper') {
          document.documentElement.setAttribute('data-skin', ss);
        }
      } catch (e) {}
      var SUP = { en: 1, zh: 1, 'zh-TW': 1, ja: 1, ko: 1, ru: 1, fr: 1, de: 1, es: 1, pt: 1 };
      function res(tag) {
        if (!tag || typeof tag !== 'string') return null;
        var parts = tag.trim().toLowerCase().replace(/_/g, '-').split('-');
        if (parts[0] === 'zh') {
          for (var i = 1; i < parts.length; i++) {
            if (parts[i] === 'hant' || parts[i] === 'tw' || parts[i] === 'hk' || parts[i] === 'mo') return 'zh-TW';
          }
          return 'zh';
        }
        return SUP[parts[0]] ? parts[0] : null;
      }
      var target = null;
      try {
        var sl = localStorage.getItem('wwwss-lang');
        if (sl && sl !== 'auto') target = SUP[sl] ? sl : res(sl);
      } catch (e) {}
      if (!target) {
        var list = Array.isArray(navigator.languages) ? navigator.languages.slice() : [];
        if (navigator.language) list.push(navigator.language);
        for (var j = 0; j < list.length; j++) {
          var hit = res(list[j]);
          if (hit) { target = hit; break; }
        }
      }
      var resolvedTarget = target || 'en';
      document.documentElement.dataset.lang = resolvedTarget;
      if (resolvedTarget === 'zh' || resolvedTarget === 'en') {
        var hd = document.head;
        [['wwwss-font-sans', '/fonts/harmonyos/sans.css'], ['wwwss-font-sc', '/fonts/harmonyos/sc.css']].forEach(function (pair) {
          if (document.getElementById(pair[0])) return;
          var lk = document.createElement('link');
          lk.id = pair[0]; lk.rel = 'stylesheet'; lk.href = pair[1];
          hd.appendChild(lk);
        });
      }
      if (resolvedTarget !== 'zh') {
        document.documentElement.setAttribute('data-foul-guard', '1');
        setTimeout(function () { document.documentElement.removeAttribute('data-foul-guard'); }, 800);
      }
    })();
  </script>
  <style>
    :root {
      --bg: #FCFCFA;
      --bg-elev: #F2F2EC;
      --surface: #FFFFFF;
      --ink: #101010;
      --ink-soft: #2C2C2A;
      --muted: #62625C;
      --line: #DCDCD4;
      --line-strong: #101010;
      --accent: #FF4D00;
      --accent-ink: #FFFFFF;
      --mono: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
      --sans: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
    }
    :root[data-lang="zh"],
    :root[data-lang="en"] {
      --sans: 'HarmonyOS Sans', 'HarmonyOS Sans SC', 'Helvetica Neue', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
    }
    @media (prefers-color-scheme: dark) {
      :root:not([data-theme="light"]) {
        --bg: #101010;
        --bg-elev: #181816;
        --surface: #141413;
        --ink: #FCFCFA;
        --ink-soft: #D6D6CE;
        --muted: #9A9A92;
        --line: #2B2B27;
        --line-strong: #52524C;
        --accent-ink: #101010;
      }
    }
    :root[data-theme="dark"] {
      --bg: #101010;
      --bg-elev: #181816;
      --surface: #141413;
      --ink: #FCFCFA;
      --ink-soft: #D6D6CE;
      --muted: #9A9A92;
      --line: #2B2B27;
      --line-strong: #52524C;
      --accent-ink: #101010;
    }
    :root[data-skin="minimal"] {
      --bg: #F8F9FB;
      --bg-elev: #F1F3F6;
      --surface: #FFFFFF;
      --ink: #18181B;
      --ink-soft: #363944;
      --muted: #646874;
      --line: #E4E7EE;
      --line-strong: #CBD2DF;
      --accent: #3B5BDB;
      --accent-ink: #FFFFFF;
    }
    @media (prefers-color-scheme: dark) {
      :root[data-skin="minimal"]:not([data-theme="light"]) {
        --bg: #0F1115;
        --bg-elev: #161920;
        --surface: #171A21;
        --ink: #F1F3F7;
        --ink-soft: #C6CCD8;
        --muted: #8E95A5;
        --line: #252A34;
        --line-strong: #384050;
        --accent: #748FFC;
        --accent-ink: #0F1115;
      }
    }
    :root[data-skin="minimal"][data-theme="dark"] {
      --bg: #0F1115;
      --bg-elev: #161920;
      --surface: #171A21;
      --ink: #F1F3F7;
      --ink-soft: #C6CCD8;
      --muted: #8E95A5;
      --line: #252A34;
      --line-strong: #384050;
      --accent: #748FFC;
      --accent-ink: #0F1115;
    }
    :root[data-skin="paper"] {
      --bg: #F6F1E7;
      --bg-elev: #EDE6D8;
      --surface: #FBF8F1;
      --ink: #26211B;
      --ink-soft: #433B31;
      --muted: #6D6458;
      --line: #DFD6C5;
      --line-strong: #C7BBA6;
      --accent: #2B6A56;
      --accent-ink: #FBF8F1;
    }
    @media (prefers-color-scheme: dark) {
      :root[data-skin="paper"]:not([data-theme="light"]) {
        --bg: #171411;
        --bg-elev: #1F1B17;
        --surface: #211D18;
        --ink: #EDE5D8;
        --ink-soft: #C8BEB0;
        --muted: #9E9384;
        --line: #332C24;
        --line-strong: #493F34;
        --accent: #58B392;
        --accent-ink: #121C18;
      }
    }
    :root[data-skin="paper"][data-theme="dark"] {
      --bg: #171411;
      --bg-elev: #1F1B17;
      --surface: #211D18;
      --ink: #EDE5D8;
      --ink-soft: #C8BEB0;
      --muted: #9E9384;
      --line: #332C24;
      --line-strong: #493F34;
      --accent: #58B392;
      --accent-ink: #121C18;
    }
    :root[data-skin="minimal"] .topbar,
    :root[data-skin="paper"] .topbar {
      border-bottom-color: var(--line);
    }
    :root[data-skin="minimal"] .card {
      border-color: var(--line);
      border-top: 1px solid var(--line);
      border-radius: 12px;
      box-shadow: 0 12px 28px -12px rgba(15, 20, 30, 0.14);
      overflow: hidden;
    }
    :root[data-skin="paper"] .card {
      border-color: var(--line);
      border-top: 1px solid var(--line);
      border-radius: 8px;
      box-shadow: 0 12px 28px -12px rgba(38, 30, 20, 0.14);
      overflow: hidden;
    }
    :root[data-skin="minimal"] .top-btn,
    :root[data-skin="minimal"] .btn,
    :root[data-skin="minimal"] .icon-box {
      border-radius: 8px;
    }
    :root[data-skin="paper"] .top-btn,
    :root[data-skin="paper"] .btn,
    :root[data-skin="paper"] .icon-box {
      border-radius: 5px;
    }
    :root[data-skin="minimal"] .brand-code,
    :root[data-skin="paper"] .brand-code {
      border-radius: 4px;
    }
    :root[data-skin="minimal"] .eyebrow::before,
    :root[data-skin="paper"] .eyebrow::before,
    :root[data-skin="minimal"] .icon-box::after,
    :root[data-skin="paper"] .icon-box::after {
      border-radius: 999px;
    }
    :root[data-skin="minimal"] .lang-menu,
    :root[data-skin="paper"] .lang-menu {
      border-width: 1px;
      border-radius: 10px;
      box-shadow: 0 12px 30px -8px rgba(15, 20, 30, 0.18);
      padding: 4px;
    }
    :root[data-skin="minimal"] .lang-opt,
    :root[data-skin="paper"] .lang-opt {
      border-radius: 6px;
    }
    :root[data-skin="minimal"] .lang-opt.is-active,
    :root[data-skin="paper"] .lang-opt.is-active {
      background: color-mix(in srgb, var(--accent) 12%, transparent);
      color: var(--accent);
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: var(--bg); color: var(--ink); font-family: var(--sans); overflow-x: hidden; }
    body { min-height: 100dvh; display: flex; flex-direction: column; }
    .topbar { border-bottom: 1px solid var(--line-strong); background: var(--surface); padding-top: env(safe-area-inset-top); }
    .topbar-inner { max-width: 820px; margin: 0 auto; min-height: 52px; padding: 8px 16px; display: flex; align-items: center; justify-content: space-between; gap: 10px 12px; flex-wrap: wrap; font-family: var(--mono); font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
    .brand { display: inline-flex; align-items: center; gap: 9px; color: var(--ink); text-decoration: none; min-width: 0; }
    .brand-mark { flex-shrink: 0; display: block; }
    .brand-code { padding: 2px 7px; background: var(--accent); color: var(--accent-ink); font-size: 11px; font-weight: 800; letter-spacing: .08em; white-space: nowrap; }
    .tools { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .lang-dd { position: relative; display: inline-flex; }
    .lang-menu { position: absolute; top: calc(100% + 4px); right: 0; z-index: 40; min-width: 196px; max-height: min(440px, 75dvh); overflow-y: auto; border: 2px solid var(--line-strong); background: var(--surface); box-shadow: 4px 4px 0 var(--line); padding: 4px 0; }
    .lang-menu[hidden] { display: none; }
    .lang-opt { width: 100%; box-sizing: border-box; border: 0; background: transparent; color: var(--ink); padding: 8px 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px; font-family: var(--sans); font-size: 13px; font-weight: 600; text-align: left; text-transform: none; letter-spacing: 0; cursor: pointer; white-space: nowrap; transition: background-color 110ms ease, color 110ms ease; }
    .lang-opt:hover { background: var(--bg-elev); }
    .lang-opt.is-active { background: var(--ink); color: var(--bg); }
    .lang-opt-code { font-family: var(--mono); font-size: 11px; font-weight: 700; letter-spacing: .06em; color: var(--muted); }
    .lang-opt.is-active .lang-opt-code { color: var(--accent); }
    .lang-opt-sep { height: 1px; margin: 4px 0; background: var(--line); }
    .btn-chev { transition: transform 140ms ease; }
    .top-btn[aria-expanded="true"] .btn-chev { transform: rotate(180deg); }
    .top-btn { box-sizing: border-box; height: 34px; min-height: 34px; padding: 0 11px; border: 1px solid var(--line-strong); border-radius: 0; background: var(--bg-elev); color: var(--ink); font-family: var(--mono); font-size: 12px; font-weight: 700; letter-spacing: .04em; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; white-space: nowrap; transition: border-color 120ms ease, background-color 120ms ease; }
    .top-btn:hover { border-color: var(--accent); }
    main { flex: 1; width: 100%; max-width: 820px; margin: 0 auto; padding: clamp(20px, 5vw, 48px) 16px max(32px, env(safe-area-inset-bottom)); }
    .card { border: 1px solid var(--line-strong); border-top: 3px solid var(--accent); background: var(--surface); box-shadow: 4px 4px 0 var(--line); }
    .head { padding: clamp(18px, 3vw, 28px); border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .eyebrow { display: inline-flex; align-items: center; gap: 7px; font-family: var(--mono); font-size: 11px; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; color: var(--accent); margin-bottom: 10px; }
    .eyebrow::before { content: ''; width: 7px; height: 7px; background: var(--accent); display: inline-block; flex-shrink: 0; }
    .code { margin: 0; font-family: var(--mono); font-size: clamp(46px, 11vw, 76px); font-weight: 800; line-height: .92; letter-spacing: -.04em; font-variant-numeric: tabular-nums; }
    h1 { margin: 12px 0 0; font-size: clamp(19px, 3vw, 25px); font-weight: 800; line-height: 1.3; }
    .icon-box { flex: 0 0 auto; width: 48px; height: 48px; border: 1px solid var(--line-strong); background: var(--bg-elev); display: inline-flex; align-items: center; justify-content: center; position: relative; }
    .icon-box::after { content: ''; position: absolute; top: -1px; right: -1px; width: 9px; height: 9px; background: var(--accent); }
    .body { padding: clamp(18px, 3vw, 28px); display: flex; flex-direction: column; gap: 16px; }
    p.desc { margin: 0; font-size: 14.5px; line-height: 1.7; color: var(--ink-soft); }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; padding-top: 4px; }
    .btn { box-sizing: border-box; height: 38px; min-height: 38px; padding: 0 16px; border: 1px solid var(--line-strong); border-radius: 0; background: var(--bg); color: var(--ink); font-family: inherit; font-size: 13.5px; font-weight: 700; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; white-space: nowrap; }
    .btn:hover { border-color: var(--accent); background: var(--bg-elev); }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
    .btn-primary:hover { opacity: .92; background: var(--accent); }
    @media (max-width: 520px) {
      .brand-code { display: none; }
    }
    @media (pointer: coarse) {
      .top-btn { height: 38px; min-height: 38px; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="/">
        <svg class="brand-mark" width="22" height="22" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M5 17.5L15 7.5H24.5L14.5 17.5H5Z" fill="currentColor" />
          <path d="M11.5 28.5L21.5 18.5H31L21 28.5H11.5Z" fill="currentColor" />
          <path d="M5 28.5L11.5 22V28.5H5Z" fill="currentColor" fill-opacity="0.34" />
          <rect x="25.5" y="7.5" width="5.5" height="5.5" fill="var(--accent, #FF4D00)" />
        </svg>
        <span id="brand-name">山色</span>
        <span class="brand-code">HTTP ${code}</span>
      </a>
      <div class="tools">
        <div class="lang-dd" id="lang-dd">
          <button type="button" class="top-btn" id="btn-lang" aria-haspopup="menu" aria-expanded="false" aria-label="Language">
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true">
              <rect x="2" y="2" width="12" height="12" />
              <path d="M2 8h12M8 2v12M5 2.5v11M11 2.5v11" />
            </svg>
            <span id="lang-code">ZH</span>
            <svg class="btn-chev" width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true">
              <path d="M4 6l4 4 4-4" />
            </svg>
          </button>
          <div class="lang-menu" id="lang-menu" role="menu" hidden>
            <button type="button" class="lang-opt" role="menuitemradio" data-lang="auto" aria-checked="true">
              <span id="lang-auto-label">自动</span>
              <span class="lang-opt-code">AUTO</span>
            </button>
            <div class="lang-opt-sep" role="separator"></div>
            <button type="button" class="lang-opt" role="menuitemradio" data-lang="en" aria-checked="false"><span>English</span><span class="lang-opt-code">EN</span></button>
            <button type="button" class="lang-opt" role="menuitemradio" data-lang="zh" aria-checked="false"><span>简体中文</span><span class="lang-opt-code">ZH</span></button>
            <button type="button" class="lang-opt" role="menuitemradio" data-lang="zh-TW" aria-checked="false"><span>繁體中文</span><span class="lang-opt-code">ZH-TW</span></button>
            <button type="button" class="lang-opt" role="menuitemradio" data-lang="ja" aria-checked="false"><span>日本語</span><span class="lang-opt-code">JA</span></button>
            <button type="button" class="lang-opt" role="menuitemradio" data-lang="ko" aria-checked="false"><span>한국어</span><span class="lang-opt-code">KO</span></button>
            <button type="button" class="lang-opt" role="menuitemradio" data-lang="ru" aria-checked="false"><span>Русский</span><span class="lang-opt-code">RU</span></button>
            <button type="button" class="lang-opt" role="menuitemradio" data-lang="fr" aria-checked="false"><span>Français</span><span class="lang-opt-code">FR</span></button>
            <button type="button" class="lang-opt" role="menuitemradio" data-lang="de" aria-checked="false"><span>Deutsch</span><span class="lang-opt-code">DE</span></button>
            <button type="button" class="lang-opt" role="menuitemradio" data-lang="es" aria-checked="false"><span>Español</span><span class="lang-opt-code">ES</span></button>
            <button type="button" class="lang-opt" role="menuitemradio" data-lang="pt" aria-checked="false"><span>Português</span><span class="lang-opt-code">PT</span></button>
          </div>
        </div>
        <button type="button" class="top-btn" id="btn-theme" aria-label="Toggle theme">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true">
            <rect x="3" y="3" width="10" height="10" />
            <rect x="8" y="3" width="5" height="10" fill="currentColor" stroke="none" />
          </svg>
          <span data-i18n="theme">明暗</span>
        </button>
      </div>
    </div>
  </header>
  <main>
    <section class="card">
      <div class="head">
        <div style="min-width:0;flex:1">
          <div class="eyebrow" data-i18n="eyebrow">${zhDefault.eyebrow}</div>
          <p class="code">${code}</p>
          <h1 data-i18n="title">${zhDefault.title}</h1>
        </div>
        <div class="icon-box" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter">${iconPaths}</svg>
        </div>
      </div>
      <div class="body">
        <p class="desc" data-i18n="desc">${zhDefault.desc}</p>
        <div class="actions">
          <button type="button" class="btn btn-primary" onclick="location.reload()" data-i18n="reload">${zhDefault.reload}</button>
          ${showHome ? `<a class="btn" href="/" data-i18n="home">${zhDefault.home}</a>` : ''}
        </div>
      </div>
    </section>
  </main>
  <script>
    (function () {
      var CODE = ${JSON.stringify(code)};
      var I18N = ${dictPayload};
      var LANG_KEY = 'wwwss-lang';
      var THEME_KEY = 'wwwss-theme';

      function resolveLang(tag) {
        if (!tag || typeof tag !== 'string') return null;
        var norm = tag.trim().toLowerCase().replace(/_/g, '-');
        if (!norm) return null;
        var parts = norm.split('-');
        var p = parts[0];
        if (p === 'zh') {
          for (var i = 1; i < parts.length; i++) {
            if (parts[i] === 'hant' || parts[i] === 'tw' || parts[i] === 'hk' || parts[i] === 'mo') return 'zh-TW';
          }
          return 'zh';
        }
        return Object.prototype.hasOwnProperty.call(I18N, p) ? p : null;
      }

      function detectBrowserLang() {
        var list = [];
        if (Array.isArray(navigator.languages)) {
          for (var i = 0; i < navigator.languages.length; i++) list.push(navigator.languages[i]);
        }
        if (navigator.language) list.push(navigator.language);
        for (var j = 0; j < list.length; j++) {
          var hit = resolveLang(list[j]);
          if (hit) return hit;
        }
        return 'en';
      }

      function readSavedPref() {
        try {
          var saved = localStorage.getItem(LANG_KEY);
          if (!saved || saved === 'auto') return 'auto';
          if (Object.prototype.hasOwnProperty.call(I18N, saved)) return saved;
          return resolveLang(saved) || 'auto';
        } catch (e) {
          return 'auto';
        }
      }

      var pref = readSavedPref();
      var btnLang = document.getElementById('btn-lang');
      var langMenu = document.getElementById('lang-menu');
      var langCodeEl = document.getElementById('lang-code');
      var autoLabelEl = document.getElementById('lang-auto-label');
      var SHORT_LABELS = { en: 'EN', zh: 'ZH', 'zh-TW': 'ZH-TW', ja: 'JA', ko: 'KO', ru: 'RU', fr: 'FR', de: 'DE', es: 'ES', pt: 'PT' };

      function setMenuOpen(open) {
        if (!langMenu || !btnLang) return;
        langMenu.hidden = !open;
        btnLang.setAttribute('aria-expanded', open ? 'true' : 'false');
      }

      function applyLang(nextPref) {
        pref = nextPref;
        var detected = detectBrowserLang();
        var lang = pref === 'auto' ? detected : pref;
        var dict = I18N[lang] || I18N.en;
        document.documentElement.lang = dict.bcp47;
        document.documentElement.dataset.lang = lang;
        if (lang === 'zh' || lang === 'en') {
          [['wwwss-font-sans', '/fonts/harmonyos/sans.css'], ['wwwss-font-sc', '/fonts/harmonyos/sc.css']].forEach(function (pair) {
            if (document.getElementById(pair[0])) return;
            var lk = document.createElement('link');
            lk.id = pair[0]; lk.rel = 'stylesheet'; lk.href = pair[1];
            document.head.appendChild(lk);
          });
        }
        document.title = CODE + ' · ' + dict.title + ' · ' + dict.brand;
        var bEl = document.getElementById('brand-name');
        if (bEl) bEl.textContent = dict.brand;
        if (langCodeEl) langCodeEl.textContent = SHORT_LABELS[lang] || lang.toUpperCase();
        if (btnLang) btnLang.setAttribute('aria-label', dict.langAria);
        if (autoLabelEl) {
          var detName = (I18N[detected] && I18N[detected].native) || detected;
          autoLabelEl.textContent = dict.auto + ' (' + detName + ')';
        }
        if (langMenu) {
          var opts = langMenu.querySelectorAll('.lang-opt');
          for (var j = 0; j < opts.length; j++) {
            var active = opts[j].getAttribute('data-lang') === pref;
            opts[j].classList.toggle('is-active', active);
            opts[j].setAttribute('aria-checked', active ? 'true' : 'false');
          }
        }
        var nodes = document.querySelectorAll('[data-i18n]');
        for (var i = 0; i < nodes.length; i++) {
          var k = nodes[i].getAttribute('data-i18n');
          if (dict[k]) nodes[i].textContent = dict[k];
        }
      }

      function syncLangCookie(nextPref) {
        try {
          var sec = location.protocol === 'https:' ? '; Secure' : '';
          if (nextPref === 'auto') document.cookie = 'wwwss_lang=; Path=/; Max-Age=0; SameSite=Lax' + sec;
          else document.cookie = 'wwwss_lang=' + encodeURIComponent(nextPref) + '; Path=/; Max-Age=31536000; SameSite=Lax' + sec;
        } catch (e) {}
      }

      applyLang(pref);
      document.documentElement.removeAttribute('data-foul-guard');

      if (btnLang && langMenu) {
        btnLang.addEventListener('click', function (e) {
          e.stopPropagation();
          setMenuOpen(langMenu.hidden);
        });
        langMenu.addEventListener('click', function (e) {
          var opt = e.target && e.target.closest ? e.target.closest('.lang-opt') : null;
          if (!opt) return;
          var next = opt.getAttribute('data-lang') || 'auto';
          try {
            if (next === 'auto') localStorage.removeItem(LANG_KEY);
            else localStorage.setItem(LANG_KEY, next);
          } catch (err) {}
          syncLangCookie(next);
          applyLang(next);
          setMenuOpen(false);
        });
        document.addEventListener('click', function (e) {
          var dd = document.getElementById('lang-dd');
          if (dd && !dd.contains(e.target)) setMenuOpen(false);
        });
        document.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') setMenuOpen(false);
        });
      }

      window.addEventListener('languagechange', function () {
        if (pref === 'auto') applyLang('auto');
      });

      document.getElementById('btn-theme').addEventListener('click', function () {
        var cur = document.documentElement.getAttribute('data-theme');
        var nextTheme;
        if (!cur) {
          var isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
          nextTheme = isDark ? 'light' : 'dark';
        } else {
          nextTheme = cur === 'dark' ? 'light' : 'dark';
        }
        document.documentElement.setAttribute('data-theme', nextTheme);
        try { localStorage.setItem(THEME_KEY, nextTheme); } catch (e) {}
      });
    })();
  </script>
</body>
</html>
`
}

const STATIC_ERROR_SPECS = [
  {
    file: '403.html',
    code: '403',
    iconPaths: '<path d="M8 1.8 13.6 3.8v4.5L8 14.2 2.4 8.3V3.8L8 1.8Z"/><path d="M4.8 10.6 11.2 4.8"/>',
    showHome: false,
    copy: {
      zh: {
        eyebrow: 'HTTP 403 // 网络线路服务范围',
        title: '当前网络环境暂不支持直接访问',
        desc: '本站服务器部署于海外节点，为保障整体访问速度、线路质量与服务稳定性，当前暂未对您所在的网络区域开放直连服务。',
      },
      'zh-TW': {
        eyebrow: 'HTTP 403 // 網路線路服務範圍',
        title: '目前網路環境暫不支援直接存取',
        desc: '本站伺服器部署於海外節點，為保障整體存取速度、線路品質與服務穩定性，目前暫未對您所在的網路區域開放直連服務。',
      },
      en: {
        eyebrow: 'HTTP 403 // SERVICE REGION NOTICE',
        title: 'Direct Access Temporarily Unavailable',
        desc: 'This site is hosted on overseas infrastructure. To ensure connection reliability and optimal performance across our service routes, direct access is currently unavailable from your network.',
      },
      ja: {
        eyebrow: 'HTTP 403 // サービス提供地域のご案内',
        title: '現在のネットワーク環境からは直接アクセスできません',
        desc: '当サイトは海外サーバーで運用されており、接続品質と安定性を保つため、現在ご利用のネットワーク地域からの直接アクセスには対応していません。',
      },
      ko: {
        eyebrow: 'HTTP 403 // 서비스 지역 안내',
        title: '현재 네트워크 환경에서는 직접 접속할 수 없습니다',
        desc: '본 사이트는 해외 인프라에서 운영되며, 전반적인 연결 품질과 안정성을 유지하기 위해 현재 감지된 네트워크 지역에서의 직접 접속을 지원하지 않습니다.',
      },
      ru: {
        eyebrow: 'HTTP 403 // РЕГИОНАЛЬНАЯ ДОСТУПНОСТЬ',
        title: 'Прямой доступ недоступен для вашей сети',
        desc: 'Сайт размещён на зарубежной инфраструктуре. Для обеспечения стабильности и качества соединения прямой доступ из вашего сетевого региона временно ограничен.',
      },
      fr: {
        eyebrow: 'HTTP 403 // ZONE DE SERVICE RÉSEAU',
        title: 'Accès direct indisponible depuis votre réseau',
        desc: 'Ce site est hébergé sur une infrastructure internationale. Pour garantir la fiabilité et les performances de nos routes, l’accès direct est actuellement indisponible depuis votre réseau.',
      },
      de: {
        eyebrow: 'HTTP 403 // NETZWERK-SERVICEREGION',
        title: 'Direktzugriff aus Ihrem Netzwerk derzeit nicht verfügbar',
        desc: 'Diese Website wird auf internationaler Infrastruktur betrieben. Zur Sicherung von Stabilität und Verbindungsqualität ist der Direktzugriff aus Ihrer Netzwerkregion derzeit nicht verfügbar.',
      },
      es: {
        eyebrow: 'HTTP 403 // COBERTURA DE RED',
        title: 'Acceso directo no disponible desde tu red',
        desc: 'Este sitio está alojado en infraestructura internacional. Para garantizar la estabilidad y calidad de conexión, el acceso directo no está disponible desde tu región de red.',
      },
      pt: {
        eyebrow: 'HTTP 403 // COBERTURA DE REDE',
        title: 'Acesso direto indisponível na sua rede',
        desc: 'Este site é hospedado em infraestrutura internacional. Para preservar a estabilidade e a qualidade das rotas, o acesso direto não está disponível na sua região de rede.',
      },
    },
  },
  {
    file: '404.html',
    code: '404',
    iconPaths: '<rect x="3" y="3" width="10" height="10"/><path d="M8 1.4v2.6M8 12v2.6M1.4 8H4M12 8h2.6"/><rect x="6.8" y="6.8" width="2.4" height="2.4" fill="currentColor" stroke="none"/>',
    showHome: true,
    copy: {
      zh: {
        eyebrow: 'HTTP 404 // 资源未找到',
        title: '页面未找到',
        desc: '你访问的链接可能已失效、路径拼写有误，或对应资源已迁移。请返回首页继续浏览。',
      },
      'zh-TW': {
        eyebrow: 'HTTP 404 // 找不到資源',
        title: '找不到頁面',
        desc: '你存取的連結可能已失效、路徑拼寫有誤，或對應資源已遷移。請返回首頁繼續瀏覽。',
      },
      en: {
        eyebrow: 'HTTP 404 // RESOURCE NOT FOUND',
        title: 'Page Not Found',
        desc: 'The requested URL could not be found on this server. Return to the homepage to continue browsing.',
      },
      ja: {
        eyebrow: 'HTTP 404 // リソースが見つかりません',
        title: 'ページが見つかりません',
        desc: '指定された URL は存在しないか、移動・削除された可能性があります。ホームページへ戻って閲覧を続けてください。',
      },
      ko: {
        eyebrow: 'HTTP 404 // 리소스를 찾을 수 없음',
        title: '페이지를 찾을 수 없습니다',
        desc: '요청하신 주소가 잘못되었거나 리소스가 이동·삭제되었습니다. 홈으로 돌아가 계속 둘러보세요.',
      },
      ru: {
        eyebrow: 'HTTP 404 // РЕСУРС НЕ НАЙДЕН',
        title: 'Страница не найдена',
        desc: 'Запрошенный адрес не найден на сервере или был перемещён. Вернитесь на главную страницу.',
      },
      fr: {
        eyebrow: 'HTTP 404 // RESSOURCE INTROUVABLE',
        title: 'Page introuvable',
        desc: 'L’URL demandée est introuvable sur ce serveur ou a été déplacée. Retournez à l’accueil pour continuer.',
      },
      de: {
        eyebrow: 'HTTP 404 // RESSOURCE NICHT GEFUNDEN',
        title: 'Seite nicht gefunden',
        desc: 'Die angeforderte URL wurde auf diesem Server nicht gefunden oder verschoben. Kehren Sie zur Startseite zurück.',
      },
      es: {
        eyebrow: 'HTTP 404 // RECURSO NO ENCONTRADO',
        title: 'Página no encontrada',
        desc: 'La URL solicitada no se encontró en este servidor o ha sido movida. Vuelve al inicio para continuar.',
      },
      pt: {
        eyebrow: 'HTTP 404 // RECURSO NÃO ENCONTRADO',
        title: 'Página não encontrada',
        desc: 'O endereço solicitado não foi encontrado neste servidor ou foi movido. Volte à página inicial para continuar.',
      },
    },
  },
  {
    file: '50x.html',
    code: '503',
    iconPaths: '<path d="M8 2.2 14.2 13.4H1.8L8 2.2Z"/><path d="M8 6.2v3.6"/><rect x="7.1" y="11" width="1.8" height="1.8" fill="currentColor" stroke="none"/>',
    showHome: true,
    copy: {
      zh: {
        eyebrow: 'HTTP 502 / 503 // 服务暂时不可用',
        title: '服务正在短暂重启或维护',
        desc: '源站应用正在执行版本切换或短暂维护，通常在数十秒内自动恢复。请稍候点击刷新重试。',
      },
      'zh-TW': {
        eyebrow: 'HTTP 502 / 503 // 服務暫時無法使用',
        title: '服務正在短暫重啟或維護',
        desc: '源站應用正在執行版本切換或短暫維護，通常在數十秒內自動恢復。請稍候點擊重新整理重試。',
      },
      en: {
        eyebrow: 'HTTP 502 / 503 // SERVICE TEMPORARILY UNAVAILABLE',
        title: 'Service Temporarily Unavailable',
        desc: 'The origin service is restarting or undergoing brief maintenance and should recover shortly. Please reload in a few seconds.',
      },
      ja: {
        eyebrow: 'HTTP 502 / 503 // サービス一時停止中',
        title: 'サービスを再起動またはメンテナンス中です',
        desc: 'オリジンサーバーは現在アップデートまたは一時メンテナンスを実施しており、数十秒以内に自動復旧します。しばらくして再読み込みしてください。',
      },
      ko: {
        eyebrow: 'HTTP 502 / 503 // 일시적 서비스 중단',
        title: '서비스 재시작 또는 점검 중입니다',
        desc: '원본 서버가 버전 배포 또는 짧은 점검을 진행 중이며 수십 초 내에 자동 복구됩니다. 잠시 후 새로고침해 주세요.',
      },
      ru: {
        eyebrow: 'HTTP 502 / 503 // СЕРВИС ВРЕМЕННО НЕДОСТУПЕН',
        title: 'Выполняется перезапуск или обслуживание',
        desc: 'Исходный сервер обновляется или перезапускается и скоро восстановится автоматически. Обновите страницу через несколько секунд.',
      },
      fr: {
        eyebrow: 'HTTP 502 / 503 // SERVICE TEMPORAIREMENT INDISPONIBLE',
        title: 'Service en cours de maintenance',
        desc: 'Le serveur d’origine redémarre ou subit une brève maintenance et sera rétabli sous peu. Veuillez recharger dans quelques secondes.',
      },
      de: {
        eyebrow: 'HTTP 502 / 503 // DIENST VORÜBERGEHEND NICHT VERFÜGBAR',
        title: 'Dienst wird kurzzeitig gewartet',
        desc: 'Der Ursprungsserver wird neu gestartet oder kurz gewartet und ist in wenigen Sekunden wieder erreichbar.',
      },
      es: {
        eyebrow: 'HTTP 502 / 503 // SERVICIO TEMPORALMENTE NO DISPONIBLE',
        title: 'Servicio en reinicio o mantenimiento',
        desc: 'El servidor de origen se está actualizando o reiniciando y se recuperará en breve. Recarga en unos segundos.',
      },
      pt: {
        eyebrow: 'HTTP 502 / 503 // SERVIÇO TEMPORARIAMENTE INDISPONÍVEL',
        title: 'Serviço em reinicialização ou manutenção',
        desc: 'O servidor de origem está passando por uma breve atualização ou manutenção e voltará em instantes. Recarregue em alguns segundos.',
      },
    },
  },
]

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = resolve(root, 'dist')
const ssrOutDir = resolve(root, '.ssr-temp')

try {
  await build({
    root,
    logLevel: 'warn',
    build: {
      ssr: resolve(root, 'src/entry-server.tsx'),
      outDir: ssrOutDir,
      emptyOutDir: true,
      minify: false,
      rollupOptions: {
        output: {
          format: 'esm',
          entryFileNames: 'entry-server.mjs',
        },
      },
    },
  })

  const serverEntryUrl = pathToFileURL(resolve(ssrOutDir, 'entry-server.mjs')).href
  const { render } = await import(serverEntryUrl)
  const enHtml = render('en')
  const zhHtml = render('zh')

  assert.ok(
    enHtml.includes('SHANSE') || enHtml.includes('Shanse') || enHtml.includes('山色'),
    'SSR EN HTML missing brand header',
  )
  assert.ok(zhHtml.includes('山色'), 'SSR ZH HTML missing brand header')
  assert.ok(enHtml.includes('bl-masthead'), 'SSR HTML missing blog masthead')
  assert.ok(enHtml.includes('/archive'), 'SSR HTML missing archive navigation')
  assert.ok(enHtml.includes('/guestbook'), 'SSR HTML missing guestbook navigation')

  const assetsDir = resolve(distDir, 'assets')
  const assetEntries = readdirSync(assetsDir)
  const themeSkinsCss = assetEntries.find(name => /^theme-skins-.*\.css$/.test(name)) || ''
  const skinLoaderSnippet = themeSkinsCss
    ? `<script>(function(){try{var s=document.documentElement.dataset.skin;if(s&&s!=='swiss'&&!document.getElementById('wwwss-theme-skins-css')){var l=document.createElement('link');l.id='wwwss-theme-skins-css';l.rel='stylesheet';l.crossOrigin='anonymous';l.href='/assets/${themeSkinsCss}';document.documentElement.setAttribute('data-skin-loading','1');var done=function(){l.dataset.loaded='1';document.documentElement.removeAttribute('data-skin-loading')};l.onload=done;l.onerror=done;window.setTimeout(done,450);document.head.appendChild(l)}}catch(e){}})()</script>`
    : ''

  const indexPath = resolve(distDir, 'index.html')
  const template = readFileSync(indexPath, 'utf8')
  const marker = '<div id="root"></div>'
  assert.ok(template.includes(marker), 'dist/index.html missing <div id="root"></div> marker')

  let prerendered = template
    .replace(
      /<meta\s+name="wwwss-ssr-lang"\s+content="[^"]*"\s*\/?>/i,
      '<meta name="wwwss-ssr-lang" content="en" />',
    )
    .replace(
      marker,
      `<div id="root" data-ssr="1" data-ssr-lang="en"><!-- WWWSS_SSR_SHELL_START -->${enHtml}<!-- WWWSS_SSR_SHELL_END --></div>`,
    )
  if (skinLoaderSnippet && !prerendered.includes('wwwss-theme-skins-css')) {
    prerendered = prerendered.replace('</head>', `    ${skinLoaderSnippet}\n  </head>`)
  }
  writeFileSync(indexPath, prerendered, 'utf8')
  writeFileSync(resolve(distDir, 'ssr-shell-zh.html'), zhHtml, 'utf8')

  const adminIndexPath = resolve(distDir, 'admin/index.html')
  if (skinLoaderSnippet) {
    try {
      const adminHtml = readFileSync(adminIndexPath, 'utf8')
      if (!adminHtml.includes('wwwss-theme-skins-css')) {
        writeFileSync(
          adminIndexPath,
          adminHtml.replace('</head>', `    ${skinLoaderSnippet}\n  </head>`),
          'utf8',
        )
      }
    } catch {
      /* ignore if admin html missing */
    }
  }

  // Generate standalone zero-dependency Swiss HTML error fallbacks for Nginx / upstream outages
  const errorsDir = resolve(distDir, 'errors')
  mkdirSync(errorsDir, { recursive: true })
  for (const spec of STATIC_ERROR_SPECS) {
    writeFileSync(resolve(errorsDir, spec.file), renderStaticFallbackErrorHtml(spec), 'utf8')
  }
  console.log(`Generated ${STATIC_ERROR_SPECS.length} static fallback error pages in dist/errors/`)

  const files = assetEntries
    .filter(name => /\.(js|css)$/.test(name))
    .map(name => ({ name, kb: (statSync(resolve(assetsDir, name)).size / 1024).toFixed(2) }))
    .sort((a, b) => Number(b.kb) - Number(a.kb))

  console.log(
    `Prerendered dist/index.html (+${(Buffer.byteLength(enHtml) / 1024).toFixed(2)} KB EN + ${(Buffer.byteLength(zhHtml) / 1024).toFixed(2)} KB ZH SSR shells)`,
  )
  for (const file of files) {
    console.log(`  asset ${file.name.padEnd(36)} ${file.kb.padStart(7)} KB`)
  }
} finally {
  rmSync(ssrOutDir, { recursive: true, force: true })
}
