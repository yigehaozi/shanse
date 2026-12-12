import type { Language } from './languages'

export interface UpgradeUiCopy {
  code: {
    wrap: string
    unwrap: string
    expandLines: (total: number) => string
    collapseLines: string
    diagramTab: string
    sourceTab: string
    diagramBadge: string
  }
  bookmark: {
    save: string
    saved: string
    addedToast: string
    removedToast: string
    heading: string
    empty: string
    clearAll: string
    removeAria: string
    archiveTab: (n: number) => string
  }
  cite: {
    button: string
    title: string
    eyebrow: string
    copyFormat: (fmt: string) => string
    copiedToast: (fmt: string) => string
    printBtn: string
    printCmd: string
    exportBtn: string
    close: string
  }
  seriesIndex: {
    eyebrow: string
    title: string
    subtitle: (seriesCount: number, chapterCount: number) => string
    seriesUnit: string
    chaptersUnit: string
    minutesUnit: string
    openSeries: string
    startReading: string
    chaptersCount: (n: number) => string
    emptyTitle: string
    emptyHint: string
    navLabel: string
    viewAll: string
  }
  shortcuts: {
    eyebrow: string
    title: string
    hint: string
    cmdLabel: string
    groups: {
      general: string
      navigation: string
      reading: string
    }
    items: {
      search: string
      help: string
      theme: string
      esc: string
      goHome: string
      goNotes: string
      goArchive: string
      goSeries: string
      goLinks: string
      goGuestbook: string
      goDomains: string
      goObservatory: string
      listMove: string
      listOpen: string
      prevNextPost: string
      toggleBookmark: string
    }
  }
  a11y: {
    skipToContent: string
  }
  opml: {
    button: string
    title: string
  }
}

export const UPGRADE_I18N: Record<Language, UpgradeUiCopy> = {
  zh: {
    code: {
      wrap: '换行',
      unwrap: '不换行',
      expandLines: n => `展开全部 ${n} 行`,
      collapseLines: '收起代码',
      diagramTab: '图表',
      sourceTab: '源码',
      diagramBadge: '矢量流程图',
    },
    bookmark: {
      save: '稍后阅读',
      saved: '已收藏',
      addedToast: '已加入本地稍后阅读清单',
      removedToast: '已从稍后阅读清单移除',
      heading: '稍后阅读 · 书签',
      empty: '尚未收藏任何文章，阅读长文时可一键加入书签。',
      clearAll: '清空全部',
      removeAria: '移除书签',
      archiveTab: n => `稍后阅读 (${n})`,
    },
    cite: {
      button: '引用本文',
      title: '引用本文',
      eyebrow: '规范引文',
      copyFormat: fmt => `复制 ${fmt}`,
      copiedToast: fmt => `已复制 ${fmt} 引文格式`,
      printBtn: '打印 / PDF',
      printCmd: '打印或导出当前页面 PDF',
      exportBtn: '导出',
      close: '关闭',
    },
    seriesIndex: {
      eyebrow: '专栏合集',
      title: '专栏连载',
      subtitle: (s, c) => `共收录 ${s} 套专题连载、${c} 篇系统性长文，按章节顺序编排。`,
      seriesUnit: '专栏',
      chaptersUnit: '章节',
      minutesUnit: '分钟',
      openSeries: '浏览目录',
      startReading: '从首章开读',
      chaptersCount: n => `共 ${n} 章`,
      emptyTitle: '暂无公开专栏',
      emptyHint: '作者正在整理新的专题连载，敬请期待。',
      navLabel: '专栏连载',
      viewAll: '全部专栏',
    },
    shortcuts: {
      eyebrow: '键盘指令表',
      title: '全局快捷键',
      hint: '在非输入状态下随时按下对应按键即可触发。',
      cmdLabel: '快捷键速查表',
      groups: {
        general: '全局与检索',
        navigation: '双键路由直达（按 G 后接目标键）',
        reading: '列表与文章阅读',
      },
      items: {
        search: '打开 / 关闭全站搜索与指令面板',
        help: '显示 / 隐藏本快捷键速查表',
        theme: '循环切换浅色 / 深色 / 跟随系统主题',
        esc: '关闭当前弹窗、抽屉或灯箱',
        goHome: '返回博客首页',
        goNotes: '前往脉冲短动态',
        goArchive: '前往时间轴归档',
        goSeries: '前往专栏连载总览',
        goLinks: '前往邻里友链与阅读室',
        goGuestbook: '前往访客留言墙',
        goDomains: '前往稀有域名展厅',
        goObservatory: '前往 3D 访客观测站',
        listMove: '首页文章流向下 / 向上移动焦点',
        listOpen: '打开当前聚焦的文章',
        prevNextPost: '文章详情页切换上一篇 / 下一篇',
        toggleBookmark: '文章详情页收藏 / 取消稍后阅读',
      },
    },
    a11y: {
      skipToContent: '跳至正文内容',
    },
    opml: {
      button: '导出 OPML',
      title: '下载邻里友链 OPML 2.0 订阅合集（支持 NetNewsWire / Follow / Reeder）',
    },
  },
  'zh-TW': {
    code: {
      wrap: '換行',
      unwrap: '不換行',
      expandLines: n => `展開全部 ${n} 行`,
      collapseLines: '收起程式碼',
      diagramTab: '圖表',
      sourceTab: '源碼',
      diagramBadge: '向量流程圖',
    },
    bookmark: {
      save: '稍後閱讀',
      saved: '已收藏',
      addedToast: '已加入本地稍後閱讀清單',
      removedToast: '已從稍後閱讀清單移除',
      heading: '稍後閱讀 · 書籤',
      empty: '尚未收藏任何文章，閱讀長文時可一鍵加入書籤。',
      clearAll: '清空全部',
      removeAria: '移除書籤',
      archiveTab: n => `稍後閱讀 (${n})`,
    },
    cite: {
      button: '引用本文',
      title: '引用本文',
      eyebrow: '規範引文',
      copyFormat: fmt => `複製 ${fmt}`,
      copiedToast: fmt => `已複製 ${fmt} 引文格式`,
      printBtn: '列印 / PDF',
      printCmd: '列印或匯出目前頁面 PDF',
      exportBtn: '匯出',
      close: '關閉',
    },
    seriesIndex: {
      eyebrow: '專欄合集',
      title: '專欄連載',
      subtitle: (s, c) => `共收錄 ${s} 套專題連載、${c} 篇系統性長文，按章節順序編排。`,
      seriesUnit: '專欄',
      chaptersUnit: '章節',
      minutesUnit: '分鐘',
      openSeries: '瀏覽目錄',
      startReading: '從首章開讀',
      chaptersCount: n => `共 ${n} 章`,
      emptyTitle: '暫無公開專欄',
      emptyHint: '作者正在整理新的專題連載，敬請期待。',
      navLabel: '專欄連載',
      viewAll: '全部專欄',
    },
    shortcuts: {
      eyebrow: '鍵盤指令表',
      title: '全域快捷鍵',
      hint: '在非輸入狀態下隨時按下對應按鍵即可觸發。',
      cmdLabel: '快捷鍵速查表',
      groups: {
        general: '全域與檢索',
        navigation: '雙鍵路由直達（按 G 後接目標鍵）',
        reading: '列表與文章閱讀',
      },
      items: {
        search: '開啟 / 關閉全站搜尋與指令面板',
        help: '顯示 / 隱藏本快捷鍵速查表',
        theme: '循環切換淺色 / 深色 / 跟隨系統主題',
        esc: '關閉目前彈窗、抽屜或燈箱',
        goHome: '返回部落格首頁',
        goNotes: '前往脈衝短動態',
        goArchive: '前往時間軸歸檔',
        goSeries: '前往專欄連載總覽',
        goLinks: '前往鄰里友鏈與閱讀室',
        goGuestbook: '前往訪客留言牆',
        goDomains: '前往稀有域名展廳',
        goObservatory: '前往 3D 訪客觀測站',
        listMove: '首頁文章流向下 / 向上移動焦點',
        listOpen: '開啟目前聚焦的文章',
        prevNextPost: '文章詳情頁切換上一篇 / 下一篇',
        toggleBookmark: '文章詳情頁收藏 / 取消稍後閱讀',
      },
    },
    a11y: {
      skipToContent: '跳至正文內容',
    },
    opml: {
      button: '匯出 OPML',
      title: '下載鄰里友鏈 OPML 2.0 訂閱合集',
    },
  },
  en: {
    code: {
      wrap: 'WRAP',
      unwrap: 'NOWRAP',
      expandLines: n => `Expand all ${n} lines`,
      collapseLines: 'Collapse code',
      diagramTab: 'DIAGRAM',
      sourceTab: 'SOURCE',
      diagramBadge: 'FLOWCHART // VECTOR',
    },
    bookmark: {
      save: 'Save',
      saved: 'Saved',
      addedToast: 'Saved to local reading list',
      removedToast: 'Removed from reading list',
      heading: 'Reading List · Bookmarks',
      empty: 'No saved articles yet. Bookmark any article to read it later.',
      clearAll: 'Clear all',
      removeAria: 'Remove bookmark',
      archiveTab: n => `Reading List (${n})`,
    },
    cite: {
      button: 'Cite',
      title: 'Cite This Article',
      eyebrow: 'CITATION // REFERENCE',
      copyFormat: fmt => `Copy ${fmt}`,
      copiedToast: fmt => `Copied ${fmt} citation`,
      printBtn: 'Print / PDF',
      printCmd: 'Print or Export Current Page as PDF',
      exportBtn: 'Export',
      close: 'Close',
    },
    seriesIndex: {
      eyebrow: 'SERIALIZED MONOGRAPHS // COLLECTIONS',
      title: 'Series',
      subtitle: (s, c) => `${s} curated multi-part series · ${c} chapters in reading order.`,
      seriesUnit: 'Series',
      chaptersUnit: 'Chapters',
      minutesUnit: 'Min',
      openSeries: 'Open dossier',
      startReading: 'Start Chapter 01',
      chaptersCount: n => `${n} chapters`,
      emptyTitle: 'No published series yet',
      emptyHint: 'Multi-part collections will appear here once published.',
      navLabel: 'Series',
      viewAll: 'All series',
    },
    shortcuts: {
      eyebrow: 'KEYBOARD PROTOCOL // CHEATSHEET',
      title: 'Keyboard Shortcuts',
      hint: 'Press these keys anywhere outside text inputs or open dialogs.',
      cmdLabel: 'Keyboard Shortcuts',
      groups: {
        general: 'Global & Palette',
        navigation: 'Go-To Chords (Press G, then key)',
        reading: 'Feed & Article Reading',
      },
      items: {
        search: 'Toggle global command & search palette',
        help: 'Show or hide this shortcuts overlay',
        theme: 'Cycle Light / Dark / System theme',
        esc: 'Close active dialog, drawer, or lightbox',
        goHome: 'Go to Home feed',
        goNotes: 'Go to Pulse notes',
        goArchive: 'Go to Archive timeline',
        goSeries: 'Go to Series directory',
        goLinks: 'Go to Friend Links & Blogroll',
        goGuestbook: 'Go to Guestbook wall',
        goDomains: 'Go to Domain Collection',
        goObservatory: 'Go to 3D Visitor Observatory',
        listMove: 'Move focus down / up across Home articles',
        listOpen: 'Open focused article',
        prevNextPost: 'Previous / Next article on post page',
        toggleBookmark: 'Toggle reading list bookmark on post page',
      },
    },
    a11y: {
      skipToContent: 'Skip to main content',
    },
    opml: {
      button: 'Export OPML',
      title: 'Download OPML 2.0 subscription bundle for RSS readers',
    },
  },
  ja: {
    code: {
      wrap: '折り返し',
      unwrap: '解除',
      expandLines: n => `全 ${n} 行を展開`,
      collapseLines: '折りたたむ',
      diagramTab: '図',
      sourceTab: 'ソース',
      diagramBadge: 'フローチャート',
    },
    bookmark: {
      save: 'あとで読む',
      saved: '保存済み',
      addedToast: 'リーディングリストに保存しました',
      removedToast: 'リーディングリストから削除しました',
      heading: 'あとで読む · ブックマーク',
      empty: '保存済みの記事はまだありません。',
      clearAll: 'すべて削除',
      removeAria: 'ブックマークを削除',
      archiveTab: n => `あとで読む (${n})`,
    },
    cite: {
      button: '引用',
      title: 'この記事を引用',
      eyebrow: '引用形式',
      copyFormat: fmt => `${fmt} をコピー`,
      copiedToast: fmt => `${fmt} 形式でコピーしました`,
      printBtn: '印刷 / PDF',
      printCmd: '現在のページを印刷 / PDF 書き出し',
      exportBtn: '書き出し',
      close: '閉じる',
    },
    seriesIndex: {
      eyebrow: '連載コレクション',
      title: '連載シリーズ',
      subtitle: (s, c) => `全 ${s} シリーズ・${c} 話の体系的な長文コレクション。`,
      seriesUnit: '連載',
      chaptersUnit: '話',
      minutesUnit: '分',
      openSeries: '目次を見る',
      startReading: '第1話から読む',
      chaptersCount: n => `全 ${n} 話`,
      emptyTitle: '公開中の連載はありません',
      emptyHint: '新しい連載が公開されるとここに表示されます。',
      navLabel: '連載',
      viewAll: 'すべての連載',
    },
    shortcuts: {
      eyebrow: 'キーボードショートカット',
      title: 'キーボードショートカット',
      hint: '入力欄以外であればどこからでも操作できます。',
      cmdLabel: 'ショートカット一覧',
      groups: {
        general: 'グローバル & 検索',
        navigation: 'クイック移動（G の後にキー）',
        reading: '一覧 & 記事閲覧',
      },
      items: {
        search: 'コマンド＆検索パレットを開閉',
        help: 'ショートカット一覧を表示 / 非表示',
        theme: 'ライト / ダーク / システム切替',
        esc: '開いているダイアログやドロワーを閉じる',
        goHome: 'ホームへ移動',
        goNotes: 'パルス短文へ移動',
        goArchive: 'アーカイブへ移動',
        goSeries: '連載一覧へ移動',
        goLinks: 'リンク集へ移動',
        goGuestbook: 'ゲストブックへ移動',
        goDomains: 'ドメイン展示室へ移動',
        goObservatory: '3D 観測所へ移動',
        listMove: '記事リストのフォーカスを上下移動',
        listOpen: '選択中の記事を開く',
        prevNextPost: '記事ページで前後の記事へ移動',
        toggleBookmark: '記事をブックマーク / 解除',
      },
    },
    a11y: {
      skipToContent: '本文へスキップ',
    },
    opml: {
      button: 'OPML 出力',
      title: 'RSS リーダー用 OPML 2.0 ファイルをダウンロード',
    },
  },
  ko: {
    code: {
      wrap: '줄바꿈',
      unwrap: '해제',
      expandLines: n => `전체 ${n}줄 펼치기`,
      collapseLines: '코드 접기',
      diagramTab: '다이어그램',
      sourceTab: '소스',
      diagramBadge: '벡터 다이어그램',
    },
    bookmark: {
      save: '나중에 읽기',
      saved: '저장됨',
      addedToast: '로컬 읽기 목록에 저장했습니다',
      removedToast: '읽기 목록에서 제거했습니다',
      heading: '나중에 읽기 · 북마크',
      empty: '저장된 글이 없습니다. 긴 글을 북마크해 두세요.',
      clearAll: '전체 비우기',
      removeAria: '북마크 제거',
      archiveTab: n => `나중에 읽기 (${n})`,
    },
    cite: {
      button: '인용',
      title: '이 글 인용하기',
      eyebrow: '인용 형식',
      copyFormat: fmt => `${fmt} 복사`,
      copiedToast: fmt => `${fmt} 인용문을 복사했습니다`,
      printBtn: '인쇄 / PDF',
      printCmd: '현재 페이지 인쇄 / PDF 내보내기',
      exportBtn: '내보내기',
      close: '닫기',
    },
    seriesIndex: {
      eyebrow: '연재 컬렉션',
      title: '연재 시리즈',
      subtitle: (s, c) => `총 ${s}개 시리즈 · ${c}편의 체계적인 연재 글.`,
      seriesUnit: '시리즈',
      chaptersUnit: '챕터',
      minutesUnit: '분',
      openSeries: '목차 보기',
      startReading: '1장부터 읽기',
      chaptersCount: n => `총 ${n}장`,
      emptyTitle: '공개된 시리즈가 없습니다',
      emptyHint: '새 시리즈가 발행되면 여기에 표시됩니다.',
      navLabel: '시리즈',
      viewAll: '전체 시리즈',
    },
    shortcuts: {
      eyebrow: '단축키 안내',
      title: '키보드 단축키',
      hint: '입력창 바깥 어디서나 바로 사용할 수 있습니다.',
      cmdLabel: '단축키 안내',
      groups: {
        general: '전역 & 검색',
        navigation: '빠른 이동 (G 누른 뒤 키)',
        reading: '목록 & 글 읽기',
      },
      items: {
        search: '전역 검색 및 명령 팔레트 열기/닫기',
        help: '단축키 안내 표시/숨기기',
        theme: '라이트 / 다크 / 시스템 테마 순환',
        esc: '열린 대화상자나 서랍 닫기',
        goHome: '홈으로 이동',
        goNotes: '펄스 노트로 이동',
        goArchive: '아카이브로 이동',
        goSeries: '시리즈 목록으로 이동',
        goLinks: '블로그롤 링크로 이동',
        goGuestbook: '방명록으로 이동',
        goDomains: '도메인 컬렉션으로 이동',
        goObservatory: '3D 관측소로 이동',
        listMove: '홈 글 목록 포커스 이동',
        listOpen: '선택한 글 열기',
        prevNextPost: '글 페이지에서 이전 / 다음 글 이동',
        toggleBookmark: '글 페이지에서 북마크 전환',
      },
    },
    a11y: {
      skipToContent: '본문으로 건너뛰기',
    },
    opml: {
      button: 'OPML 내보내기',
      title: 'RSS 리더용 OPML 2.0 구독 파일 다운로드',
    },
  },
  ru: {
    code: {
      wrap: 'ПЕРЕНОС',
      unwrap: 'БЕЗ ПЕРЕНОСА',
      expandLines: n => `Показать все ${n} строк`,
      collapseLines: 'Свернуть код',
      diagramTab: 'СХЕМА',
      sourceTab: 'КОД',
      diagramBadge: 'СХЕМА · ВЕКТОР',
    },
    bookmark: {
      save: 'В закладки',
      saved: 'Сохранено',
      addedToast: 'Добавлено в список чтения',
      removedToast: 'Удалено из списка чтения',
      heading: 'Список чтения · Закладки',
      empty: 'Сохранённых статей пока нет.',
      clearAll: 'Очистить',
      removeAria: 'Удалить закладку',
      archiveTab: n => `Закладки (${n})`,
    },
    cite: {
      button: 'Цитировать',
      title: 'Цитировать статью',
      eyebrow: 'ЦИТИРОВАНИЕ',
      copyFormat: fmt => `Копировать ${fmt}`,
      copiedToast: fmt => `Формат ${fmt} скопирован`,
      printBtn: 'Печать / PDF',
      printCmd: 'Печать или экспорт в PDF',
      exportBtn: 'Экспорт',
      close: 'Закрыть',
    },
    seriesIndex: {
      eyebrow: 'СЕРИИ СТАТЕЙ',
      title: 'Серии статей',
      subtitle: (s, c) => `${s} серий · ${c} глав в порядке чтения.`,
      seriesUnit: 'Серии',
      chaptersUnit: 'Главы',
      minutesUnit: 'Мин',
      openSeries: 'Открыть серию',
      startReading: 'С 1-й главы',
      chaptersCount: n => `${n} глав`,
      emptyTitle: 'Опубликованных серий пока нет',
      emptyHint: 'Серии появятся здесь после публикации.',
      navLabel: 'Серии',
      viewAll: 'Все серии',
    },
    shortcuts: {
      eyebrow: 'КЛАВИАТУРНЫЕ КОМАНДЫ',
      title: 'Горячие клавиши',
      hint: 'Работают вне полей ввода и открытых окон.',
      cmdLabel: 'Горячие клавиши',
      groups: {
        general: 'Общие и поиск',
        navigation: 'Переход (G, затем клавиша)',
        reading: 'Лента и чтение',
      },
      items: {
        search: 'Открыть / закрыть поиск и команды',
        help: 'Показать / скрыть справку клавиш',
        theme: 'Переключить тему оформления',
        esc: 'Закрыть окно или панель',
        goHome: 'На главную',
        goNotes: 'К заметкам Pulse',
        goArchive: 'К архиву',
        goSeries: 'К сериям статей',
        goLinks: 'К ссылкам и RSS-лентам',
        goGuestbook: 'К гостевой книге',
        goDomains: 'К коллекции доменов',
        goObservatory: 'К 3D-обсерватории',
        listMove: 'Навигация по статьям на главной',
        listOpen: 'Открыть выбранную статью',
        prevNextPost: 'Предыдущая / следующая статья',
        toggleBookmark: 'Добавить / убрать закладку',
      },
    },
    a11y: {
      skipToContent: 'Перейти к основному содержимому',
    },
    opml: {
      button: 'Экспорт OPML',
      title: 'Скачать OPML 2.0 список RSS-подписок',
    },
  },
  fr: {
    code: {
      wrap: 'RETOUR',
      unwrap: 'LIGNE',
      expandLines: n => `Afficher les ${n} lignes`,
      collapseLines: 'Réduire le code',
      diagramTab: 'SCHÉMA',
      sourceTab: 'SOURCE',
      diagramBadge: 'ORGANIGRAMME',
    },
    bookmark: {
      save: 'Sauvegarder',
      saved: 'Enregistré',
      addedToast: 'Ajouté à la liste de lecture',
      removedToast: 'Retiré de la liste de lecture',
      heading: 'Liste de lecture · Favoris',
      empty: 'Aucun article enregistré pour le moment.',
      clearAll: 'Tout effacer',
      removeAria: 'Retirer le favori',
      archiveTab: n => `Liste (${n})`,
    },
    cite: {
      button: 'Citer',
      title: 'Citer cet article',
      eyebrow: 'RÉFÉRENCE',
      copyFormat: fmt => `Copier ${fmt}`,
      copiedToast: fmt => `Citation ${fmt} copiée`,
      printBtn: 'Imprimer / PDF',
      printCmd: 'Imprimer ou exporter en PDF',
      exportBtn: 'Exporter',
      close: 'Fermer',
    },
    seriesIndex: {
      eyebrow: 'COLLECTIONS',
      title: 'Séries',
      subtitle: (s, c) => `${s} séries · ${c} chapitres ordonnés.`,
      seriesUnit: 'Séries',
      chaptersUnit: 'Chapitres',
      minutesUnit: 'Min',
      openSeries: 'Voir la série',
      startReading: 'Chapitre 01',
      chaptersCount: n => `${n} chapitres`,
      emptyTitle: 'Aucune série publiée',
      emptyHint: 'Les collections apparaîtront ici dès publication.',
      navLabel: 'Séries',
      viewAll: 'Toutes les séries',
    },
    shortcuts: {
      eyebrow: 'RACCOURCIS CLAVIER',
      title: 'Raccourcis clavier',
      hint: 'Disponibles hors des champs de saisie.',
      cmdLabel: 'Raccourcis clavier',
      groups: {
        general: 'Global & Recherche',
        navigation: 'Navigation (G puis touche)',
        reading: 'Flux & Lecture',
      },
      items: {
        search: 'Ouvrir / fermer la palette de recherche',
        help: 'Afficher / masquer cette aide',
        theme: 'Changer le thème Clair / Sombre',
        esc: 'Fermer la fenêtre active',
        goHome: 'Aller à l’accueil',
        goNotes: 'Aller aux notes Pulse',
        goArchive: 'Aller aux archives',
        goSeries: 'Aller aux séries',
        goLinks: 'Aller aux liens & flux',
        goGuestbook: 'Aller au livre d’or',
        goDomains: 'Aller aux domaines',
        goObservatory: 'Aller à l’observatoire 3D',
        listMove: 'Parcourir les articles sur l’accueil',
        listOpen: 'Ouvrir l’article sélectionné',
        prevNextPost: 'Article précédent / suivant',
        toggleBookmark: 'Enregistrer / retirer des favoris',
      },
    },
    a11y: {
      skipToContent: 'Aller au contenu principal',
    },
    opml: {
      button: 'Exporter OPML',
      title: 'Télécharger le fichier OPML 2.0 des flux RSS',
    },
  },
  de: {
    code: {
      wrap: 'UMBRUCH',
      unwrap: 'KEIN UMBRUCH',
      expandLines: n => `Alle ${n} Zeilen anzeigen`,
      collapseLines: 'Code einklappen',
      diagramTab: 'DIAGRAMM',
      sourceTab: 'QUELLTEXT',
      diagramBadge: 'FLUSSDIAGRAMM',
    },
    bookmark: {
      save: 'Merken',
      saved: 'Gemerkt',
      addedToast: 'Zur Leseliste hinzugefügt',
      removedToast: 'Aus der Leseliste entfernt',
      heading: 'Leseliste · Lesezeichen',
      empty: 'Noch keine Artikel gespeichert.',
      clearAll: 'Alle leeren',
      removeAria: 'Lesezeichen entfernen',
      archiveTab: n => `Leseliste (${n})`,
    },
    cite: {
      button: 'Zitieren',
      title: 'Artikel zitieren',
      eyebrow: 'QUELLENANGABE',
      copyFormat: fmt => `${fmt} kopieren`,
      copiedToast: fmt => `${fmt}-Zitat kopiert`,
      printBtn: 'Drucken / PDF',
      printCmd: 'Aktuelle Seite drucken / als PDF',
      exportBtn: 'Export',
      close: 'Schließen',
    },
    seriesIndex: {
      eyebrow: 'ARTIKELREIHEN',
      title: 'Serien',
      subtitle: (s, c) => `${s} Reihen · ${c} Kapitel in Lesereihenfolge.`,
      seriesUnit: 'Serien',
      chaptersUnit: 'Kapitel',
      minutesUnit: 'Min',
      openSeries: 'Übersicht',
      startReading: 'Kapitel 01',
      chaptersCount: n => `${n} Kapitel`,
      emptyTitle: 'Keine veröffentlichten Serien',
      emptyHint: 'Neue Artikelreihen erscheinen hier nach Veröffentlichung.',
      navLabel: 'Serien',
      viewAll: 'Alle Serien',
    },
    shortcuts: {
      eyebrow: 'TASTENKÜRZEL',
      title: 'Tastenkürzel',
      hint: 'Außerhalb von Eingabefeldern jederzeit nutzbar.',
      cmdLabel: 'Tastenkürzel',
      groups: {
        general: 'Global & Suche',
        navigation: 'Navigation (G + Taste)',
        reading: 'Feed & Lesen',
      },
      items: {
        search: 'Suche & Befehlspalette öffnen/schließen',
        help: 'Diese Übersicht ein-/ausblenden',
        theme: 'Hell / Dunkel / System wechseln',
        esc: 'Aktiven Dialog schließen',
        goHome: 'Zur Startseite',
        goNotes: 'Zu Pulse-Notizen',
        goArchive: 'Zum Archiv',
        goSeries: 'Zu den Serien',
        goLinks: 'Zu Links & Blogroll',
        goGuestbook: 'Zum Gästebuch',
        goDomains: 'Zur Domain-Sammlung',
        goObservatory: 'Zum 3D-Observatorium',
        listMove: 'Artikel auf Startseite durchblättern',
        listOpen: 'Fokussierten Artikel öffnen',
        prevNextPost: 'Vorheriger / nächster Artikel',
        toggleBookmark: 'Artikel merken / entfernen',
      },
    },
    a11y: {
      skipToContent: 'Zum Hauptinhalt springen',
    },
    opml: {
      button: 'OPML Export',
      title: 'OPML 2.0 Feed-Sammlung herunterladen',
    },
  },
  es: {
    code: {
      wrap: 'AJUSTAR',
      unwrap: 'SIN AJUSTE',
      expandLines: n => `Ver las ${n} líneas`,
      collapseLines: 'Contraer código',
      diagramTab: 'DIAGRAMA',
      sourceTab: 'CÓDIGO',
      diagramBadge: 'DIAGRAMA VECTORIAL',
    },
    bookmark: {
      save: 'Guardar',
      saved: 'Guardado',
      addedToast: 'Guardado en tu lista de lectura',
      removedToast: 'Eliminado de la lista de lectura',
      heading: 'Lista de lectura · Guardados',
      empty: 'Aún no has guardado ningún artículo.',
      clearAll: 'Limpiar todo',
      removeAria: 'Quitar marcador',
      archiveTab: n => `Guardados (${n})`,
    },
    cite: {
      button: 'Citar',
      title: 'Citar este artículo',
      eyebrow: 'REFERENCIA',
      copyFormat: fmt => `Copiar ${fmt}`,
      copiedToast: fmt => `Cita ${fmt} copiada`,
      printBtn: 'Imprimir / PDF',
      printCmd: 'Imprimir o exportar página a PDF',
      exportBtn: 'Exportar',
      close: 'Cerrar',
    },
    seriesIndex: {
      eyebrow: 'COLECCIONES',
      title: 'Series',
      subtitle: (s, c) => `${s} colecciones · ${c} capítulos ordenados.`,
      seriesUnit: 'Series',
      chaptersUnit: 'Capítulos',
      minutesUnit: 'Min',
      openSeries: 'Ver serie',
      startReading: 'Capítulo 01',
      chaptersCount: n => `${n} capítulos`,
      emptyTitle: 'Sin series publicadas',
      emptyHint: 'Las colecciones aparecerán aquí al publicarse.',
      navLabel: 'Series',
      viewAll: 'Todas las series',
    },
    shortcuts: {
      eyebrow: 'ATAJOS DE TECLADO',
      title: 'Atajos de teclado',
      hint: 'Disponibles fuera de campos de texto.',
      cmdLabel: 'Atajos de teclado',
      groups: {
        general: 'Global y Búsqueda',
        navigation: 'Navegación (G + tecla)',
        reading: 'Lista y Lectura',
      },
      items: {
        search: 'Abrir / cerrar búsqueda y comandos',
        help: 'Mostrar / ocultar esta guía',
        theme: 'Cambiar tema Claro / Oscuro',
        esc: 'Cerrar diálogo o panel activo',
        goHome: 'Ir al inicio',
        goNotes: 'Ir a notas Pulse',
        goArchive: 'Ir al archivo',
        goSeries: 'Ir a series',
        goLinks: 'Ir a enlaces y blogroll',
        goGuestbook: 'Ir al libro de visitas',
        goDomains: 'Ir a colección de dominios',
        goObservatory: 'Ir al observatorio 3D',
        listMove: 'Mover foco entre artículos',
        listOpen: 'Abrir artículo enfocado',
        prevNextPost: 'Artículo anterior / siguiente',
        toggleBookmark: 'Guardar / quitar de lista de lectura',
      },
    },
    a11y: {
      skipToContent: 'Saltar al contenido principal',
    },
    opml: {
      button: 'Exportar OPML',
      title: 'Descargar archivo OPML 2.0 para lectores RSS',
    },
  },
  pt: {
    code: {
      wrap: 'QUEBRAR',
      unwrap: 'LINHA',
      expandLines: n => `Mostrar todas as ${n} linhas`,
      collapseLines: 'Recolher código',
      diagramTab: 'DIAGRAMA',
      sourceTab: 'CÓDIGO',
      diagramBadge: 'DIAGRAMA VETORIAL',
    },
    bookmark: {
      save: 'Salvar',
      saved: 'Salvo',
      addedToast: 'Salvo na lista de leitura local',
      removedToast: 'Removido da lista de leitura',
      heading: 'Lista de leitura · Salvos',
      empty: 'Nenhum artigo salvo ainda.',
      clearAll: 'Limpar tudo',
      removeAria: 'Remover marcador',
      archiveTab: n => `Salvos (${n})`,
    },
    cite: {
      button: 'Citar',
      title: 'Citar este artigo',
      eyebrow: 'REFERÊNCIA',
      copyFormat: fmt => `Copiar ${fmt}`,
      copiedToast: fmt => `Citação ${fmt} copiada`,
      printBtn: 'Imprimir / PDF',
      printCmd: 'Imprimir ou exportar página para PDF',
      exportBtn: 'Exportar',
      close: 'Fechar',
    },
    seriesIndex: {
      eyebrow: 'COLEÇÕES',
      title: 'Séries',
      subtitle: (s, c) => `${s} séries · ${c} capítulos em ordem de leitura.`,
      seriesUnit: 'Séries',
      chaptersUnit: 'Capítulos',
      minutesUnit: 'Min',
      openSeries: 'Ver série',
      startReading: 'Capítulo 01',
      chaptersCount: n => `${n} capítulos`,
      emptyTitle: 'Nenhuma série publicada',
      emptyHint: 'As coleções aparecerão aqui quando publicadas.',
      navLabel: 'Séries',
      viewAll: 'Todas as séries',
    },
    shortcuts: {
      eyebrow: 'ATALHOS DE TECLADO',
      title: 'Atalhos de teclado',
      hint: 'Pressione fora de campos de texto ou janelas abertas.',
      cmdLabel: 'Atalhos de teclado',
      groups: {
        general: 'Global & Busca',
        navigation: 'Navegação (G + tecla)',
        reading: 'Feed & Leitura',
      },
      items: {
        search: 'Abrir / fechar busca e comandos',
        help: 'Mostrar / ocultar atalhos',
        theme: 'Alternar tema Claro / Escuro',
        esc: 'Fechar diálogo ou painel ativo',
        goHome: 'Ir para início',
        goNotes: 'Ir para notas Pulse',
        goArchive: 'Ir para arquivo',
        goSeries: 'Ir para séries',
        goLinks: 'Ir para links e blogroll',
        goGuestbook: 'Ir para mural de visitas',
        goDomains: 'Ir para coleção de domínios',
        goObservatory: 'Ir para observatório 3D',
        listMove: 'Mover foco nos artigos da página inicial',
        listOpen: 'Abrir artigo focado',
        prevNextPost: 'Artigo anterior / próximo',
        toggleBookmark: 'Salvar / remover da lista de leitura',
      },
    },
    a11y: {
      skipToContent: 'Pular para o conteúdo principal',
    },
    opml: {
      button: 'Exportar OPML',
      title: 'Baixar pacote OPML 2.0 para leitores RSS',
    },
  },
}
