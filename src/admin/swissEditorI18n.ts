import type { Language } from '../utils/languages'

export interface SwissEditorStrings {
  modeAria: string
  modeVisual: string
  modeSplit: string
  modeSource: string
  outlineBtn: (count: number) => string
  outlineTitle: string
  findBtn: string
  findTitle: string
  undo: string
  redo: string
  bodyText: string
  headingLabel: string
  paragraphOpt: string
  h2Opt: string
  h3Opt: string
  h4Opt: string
  bold: string
  italic: string
  strike: string
  inlineCode: string
  bulletList: string
  bulletTitle: string
  orderedList: string
  orderedTitle: string
  taskList: string
  taskTitle: string
  quote: string
  quoteTitle: string
  link: string
  linkTitle: string
  linkPopTitle: string
  linkTextPlaceholder: string
  unlink: string
  confirm: string
  image: string
  uploading: string
  uploadLocal: string
  pickMedia: string
  emoji: string
  emojiTitle: string
  moreTools: string
  lessTools: string
  advancedLabel: string
  codeBlock: string
  callout: string
  table: string
  tablePickTitle: (r: number, c: number) => string
  details: string
  detailsTitle: string
  footnote: string
  footnoteTitle: string
  divider: string
  dividerTitle: string
  colorToken: string
  colorTitle: string
  colorPopTitle: string
  insert: string
  clearFormat: string
  clearFormatTitle: string
  tableBarLabel: string
  rowBefore: string
  rowAfter: string
  delRow: string
  colBefore: string
  colAfter: string
  delCol: string
  delTable: string
  findPlaceholder: string
  caseSensitive: string
  caseSensitiveOn: string
  prevMatch: string
  nextMatch: string
  replaceToggle: string
  replacePlaceholder: string
  replaceOne: string
  replaceAll: string
  closeFind: string
  slashHead: string
  slashAria: string
  mentionHead: string
  mentionAria: string
  mentionSearching: string
  mentionEmpty: string
  previewEmpty: string
  outlineHead: string
  outlineClose: string
  outlineEmpty: string
  statusDefault: string
  statusVisual: string
  statusSplit: string
  statusSource: string
  statusMention: string
  statusTail: string
  slashItems: Record<
    'code' | 'diagram' | 'callout' | 'details' | 'table' | 'todo' | 'img' | 'math' | 'hr',
    { label: string; hint: string }
  >
}

const ZH: SwissEditorStrings = {
  modeAria: '编辑模式',
  modeVisual: '可视化编辑',
  modeSplit: '分屏预览',
  modeSource: 'Markdown 源码',
  outlineBtn: n => `大纲 (${n})`,
  outlineTitle: '文章大纲速跳',
  findBtn: '查找',
  findTitle: '查找与替换 (⌘F / ⌘H)',
  undo: '撤销',
  redo: '重做',
  bodyText: '正文',
  headingLabel: '标题',
  paragraphOpt: '普通正文',
  h2Opt: '二级标题',
  h3Opt: '三级标题',
  h4Opt: '四级标题',
  bold: '加粗 (⌘B)',
  italic: '斜体 (⌘I)',
  strike: '删除线',
  inlineCode: '行内代码 (⌘E)',
  bulletList: '列表',
  bulletTitle: '无序列表',
  orderedList: '1. 编号',
  orderedTitle: '有序列表',
  taskList: '任务',
  taskTitle: '任务清单',
  quote: '引用',
  quoteTitle: '引用块',
  link: '链接',
  linkTitle: '插入/编辑链接 (⌘K)',
  linkPopTitle: '插入 / 编辑链接',
  linkTextPlaceholder: '显示文本（选填）',
  unlink: '取消链接',
  confirm: '确认',
  image: '插图',
  uploading: '上传中…',
  uploadLocal: '上传本地图片',
  pickMedia: '从媒体库选择',
  emoji: '表情',
  emojiTitle: '插入瑞士几何表情或颜文字',
  moreTools: '更多工具',
  lessTools: '收起进阶',
  advancedLabel: '进阶',
  codeBlock: '代码块',
  callout: '提示块',
  table: '表格',
  tablePickTitle: (r, c) => `插入表格：${r} 行 × ${c} 列`,
  details: '折叠面板',
  detailsTitle: '插入可折叠详情块 (:::details)',
  footnote: '脚注',
  footnoteTitle: '插入学术脚注 ([^N])',
  divider: '分割线',
  dividerTitle: '插入水平分割线 (---)',
  colorToken: '色块 #',
  colorTitle: '插入带可视化色块的 HEX 色值',
  colorPopTitle: '插入行内色块令牌',
  insert: '插入',
  clearFormat: '清除格式',
  clearFormatTitle: '清除选中文字格式',
  tableBarLabel: '表格',
  rowBefore: '+上方行',
  rowAfter: '+下方行',
  delRow: '删行',
  colBefore: '+左列',
  colAfter: '+右列',
  delCol: '删列',
  delTable: '删除表格',
  findPlaceholder: '查找文本…',
  caseSensitive: '区分大小写',
  caseSensitiveOn: '区分大小写：已开启',
  prevMatch: '上一处',
  nextMatch: '下一处',
  replaceToggle: '替换',
  replacePlaceholder: '替换为…',
  replaceOne: '替换',
  replaceAll: '全部',
  closeFind: '关闭查找栏',
  slashHead: '快捷插入',
  slashAria: '插入快捷块指令',
  mentionHead: '提及成员 @',
  mentionAria: '提及成员',
  mentionSearching: '正在检索成员…',
  mentionEmpty: '未找到匹配成员',
  previewEmpty: '实时预览区域',
  outlineHead: '文档大纲',
  outlineClose: '关闭大纲',
  outlineEmpty: '暂无 H1–H4 标题',
  statusDefault: '自动同步为标准 Markdown 存储',
  statusVisual: '可视化 · / 指令',
  statusSplit: '分屏预览',
  statusSource: 'Markdown 源码',
  statusMention: ' · @ 提及',
  statusTail: ' · 粘贴/拖拽传图 · ⌘S 保存',
  slashItems: {
    code: { label: '代码块', hint: '带语言、文件名与行号高亮' },
    diagram: { label: '矢量流程图', hint: '原生零依赖瑞士风格流程图' },
    callout: { label: '提示框', hint: 'NOTE / TIP / WARNING 标注块' },
    details: { label: '折叠面板', hint: ':::details 可展开补充说明' },
    table: { label: '数据表格 3×3', hint: '标准 GFM 网格表格' },
    todo: { label: '任务清单', hint: '可勾选的复选待办列表' },
    img: { label: '插入图片', hint: '从媒体库选择或本地上传' },
    math: { label: '数学公式块', hint: '$$ ... $$ 块级工程公式' },
    hr: { label: '水平分割线', hint: '章节硬切分隔线 (---)' },
  },
}

const ZH_TW: SwissEditorStrings = {
  ...ZH,
  modeAria: '編輯模式',
  modeVisual: '視覺化編輯',
  modeSplit: '分割預覽',
  modeSource: 'Markdown 原始碼',
  outlineBtn: n => `大綱 (${n})`,
  outlineTitle: '文章大綱速跳',
  findBtn: '尋找',
  findTitle: '尋找與取代 (⌘F / ⌘H)',
  undo: '復原',
  redo: '重做',
  bodyText: '內文',
  headingLabel: '標題',
  paragraphOpt: '普通內文',
  h2Opt: '二級標題',
  h3Opt: '三級標題',
  h4Opt: '四級標題',
  bold: '粗體 (⌘B)',
  italic: '斜體 (⌘I)',
  strike: '刪除線',
  inlineCode: '行內程式碼 (⌘E)',
  bulletList: '清單',
  bulletTitle: '無序清單',
  orderedList: '1. 編號',
  orderedTitle: '有序清單',
  taskList: '任務',
  taskTitle: '任務清單',
  quote: '引用',
  quoteTitle: '引用區塊',
  link: '連結',
  linkTitle: '插入/編輯連結 (⌘K)',
  linkPopTitle: '插入 / 編輯連結',
  linkTextPlaceholder: '顯示文字（選填）',
  unlink: '取消連結',
  confirm: '確認',
  image: '插圖',
  uploading: '上傳中…',
  uploadLocal: '上傳本機圖片',
  pickMedia: '從媒體庫選擇',
  emoji: '表情',
  emojiTitle: '插入瑞士幾何表情或顏文字',
  moreTools: '更多工具',
  lessTools: '收合進階',
  advancedLabel: '進階',
  codeBlock: '程式碼塊',
  callout: '提示塊',
  table: '表格',
  tablePickTitle: (r, c) => `插入表格：${r} 列 × ${c} 欄`,
  details: '折疊面板',
  detailsTitle: '插入可折疊詳情塊 (:::details)',
  footnote: '腳註',
  footnoteTitle: '插入學術腳註 ([^N])',
  divider: '分隔線',
  dividerTitle: '插入水平分隔線 (---)',
  colorToken: '色塊 #',
  colorTitle: '插入帶視覺化色塊的 HEX 色值',
  colorPopTitle: '插入行內色塊標記',
  insert: '插入',
  clearFormat: '清除格式',
  clearFormatTitle: '清除選取文字格式',
  tableBarLabel: '表格',
  rowBefore: '+上方列',
  rowAfter: '+下方列',
  delRow: '刪列',
  colBefore: '+左欄',
  colAfter: '+右欄',
  delCol: '刪欄',
  delTable: '刪除表格',
  findPlaceholder: '尋找文字…',
  caseSensitive: '區分大小寫',
  caseSensitiveOn: '區分大小寫：已開啟',
  prevMatch: '上一處',
  nextMatch: '下一處',
  replaceToggle: '取代',
  replacePlaceholder: '取代為…',
  replaceOne: '取代',
  replaceAll: '全部',
  closeFind: '關閉尋找列',
  slashHead: '快捷插入',
  slashAria: '插入快捷區塊指令',
  mentionHead: '提及成員 @',
  mentionAria: '提及成員',
  mentionSearching: '正在檢索成員…',
  mentionEmpty: '找不到相符成員',
  previewEmpty: '即時預覽區域',
  outlineHead: '文件大綱',
  outlineClose: '關閉大綱',
  outlineEmpty: '暫無 H1–H4 標題',
  statusDefault: '自動同步為標準 Markdown 儲存',
  statusVisual: '視覺化 · / 指令',
  statusSplit: '分割預覽',
  statusSource: 'Markdown 原始碼',
  statusMention: ' · @ 提及',
  statusTail: ' · 貼上/拖曳傳圖 · ⌘S 儲存',
  slashItems: {
    code: { label: '程式碼塊', hint: '支援語言、檔名與行號高亮' },
    diagram: { label: '向量流程圖', hint: '原生零依賴瑞士風格流程圖' },
    callout: { label: '提示框', hint: 'NOTE / TIP / WARNING 標註塊' },
    details: { label: '折疊面板', hint: ':::details 可展開補充說明' },
    table: { label: '資料表格 3×3', hint: '標準 GFM 網格表格' },
    todo: { label: '任務清單', hint: '可勾選的待辦清單' },
    img: { label: '插入圖片', hint: '從媒體庫選擇或本機上傳' },
    math: { label: '數學公式塊', hint: '$$ ... $$ 區塊工程公式' },
    hr: { label: '水平分隔線', hint: '章節硬切分隔線 (---)' },
  },
}

const EN: SwissEditorStrings = {
  modeAria: 'Editor mode',
  modeVisual: 'Visual',
  modeSplit: 'Split Preview',
  modeSource: 'Markdown',
  outlineBtn: n => `Outline (${n})`,
  outlineTitle: 'Document outline',
  findBtn: 'Find',
  findTitle: 'Find & Replace (⌘F / ⌘H)',
  undo: 'Undo',
  redo: 'Redo',
  bodyText: 'Text',
  headingLabel: 'Heading',
  paragraphOpt: 'Paragraph',
  h2Opt: 'Heading 2',
  h3Opt: 'Heading 3',
  h4Opt: 'Heading 4',
  bold: 'Bold (⌘B)',
  italic: 'Italic (⌘I)',
  strike: 'Strikethrough',
  inlineCode: 'Inline Code (⌘E)',
  bulletList: 'List',
  bulletTitle: 'Bulleted list',
  orderedList: '1. List',
  orderedTitle: 'Numbered list',
  taskList: 'Tasks',
  taskTitle: 'Task checklist',
  quote: 'Quote',
  quoteTitle: 'Blockquote',
  link: 'Link',
  linkTitle: 'Insert / Edit Link (⌘K)',
  linkPopTitle: 'Insert / Edit Link',
  linkTextPlaceholder: 'Link text (optional)',
  unlink: 'Remove Link',
  confirm: 'Apply',
  image: 'Image',
  uploading: 'Uploading…',
  uploadLocal: 'Upload Local Image',
  pickMedia: 'Choose from Media Vault',
  emoji: 'Emoji',
  emojiTitle: 'Insert Swiss geometric emoji or kaomoji',
  moreTools: 'More',
  lessTools: 'Less',
  advancedLabel: 'Blocks',
  codeBlock: 'Code',
  callout: 'Callout',
  table: 'Table',
  tablePickTitle: (r, c) => `Insert table: ${r} × ${c}`,
  details: 'Details',
  detailsTitle: 'Collapsible details block (:::details)',
  footnote: 'Footnote',
  footnoteTitle: 'Insert footnote ([^N])',
  divider: 'Divider',
  dividerTitle: 'Horizontal rule (---)',
  colorToken: 'Color #',
  colorTitle: 'Insert inline HEX color swatch',
  colorPopTitle: 'Insert Inline Color Token',
  insert: 'Insert',
  clearFormat: 'Clear',
  clearFormatTitle: 'Clear inline formatting',
  tableBarLabel: 'Table',
  rowBefore: '+Row Above',
  rowAfter: '+Row Below',
  delRow: 'Del Row',
  colBefore: '+Col Left',
  colAfter: '+Col Right',
  delCol: 'Del Col',
  delTable: 'Delete Table',
  findPlaceholder: 'Find text…',
  caseSensitive: 'Match case',
  caseSensitiveOn: 'Match case: On',
  prevMatch: 'Previous match',
  nextMatch: 'Next match',
  replaceToggle: 'Replace',
  replacePlaceholder: 'Replace with…',
  replaceOne: 'Replace',
  replaceAll: 'All',
  closeFind: 'Close find bar',
  slashHead: 'INSERT BLOCK',
  slashAria: 'Slash block commands',
  mentionHead: 'MENTION @',
  mentionAria: 'Mention member',
  mentionSearching: 'Searching members…',
  mentionEmpty: 'No matching members',
  previewEmpty: 'Live preview',
  outlineHead: 'OUTLINE',
  outlineClose: 'Close outline',
  outlineEmpty: 'No H1–H4 headings yet',
  statusDefault: 'Synced to standard Markdown',
  statusVisual: 'Visual · / commands',
  statusSplit: 'Split Markdown',
  statusSource: 'Raw Markdown',
  statusMention: ' · @ mention',
  statusTail: ' · Paste/drop images · ⌘S save',
  slashItems: {
    code: { label: 'Code Block', hint: 'Syntax highlighting, title & focus lines' },
    diagram: { label: 'Flowchart (SVG)', hint: 'Native zero-dependency Swiss diagram' },
    callout: { label: 'Callout Box', hint: 'NOTE / TIP / WARNING highlight box' },
    details: { label: 'Collapsible Block', hint: ':::details expandable section' },
    table: { label: 'Table 3×3', hint: 'Standard GFM grid table' },
    todo: { label: 'Task List', hint: 'Interactive checkbox checklist' },
    img: { label: 'Insert Image', hint: 'Upload local file or pick from vault' },
    math: { label: 'Math Block', hint: '$$ ... $$ display math formula' },
    hr: { label: 'Divider', hint: 'Horizontal section divider (---)' },
  },
}

const JA: SwissEditorStrings = {
  ...EN,
  modeAria: '編集モード',
  modeVisual: 'ビジュアル',
  modeSplit: '分割プレビュー',
  modeSource: 'Markdown',
  outlineBtn: n => `目次 (${n})`,
  outlineTitle: '見出しアウトライン',
  findBtn: '検索',
  findTitle: '検索と置換 (⌘F / ⌘H)',
  undo: '元に戻す',
  redo: 'やり直し',
  bodyText: '本文',
  headingLabel: '見出し',
  paragraphOpt: '標準テキスト',
  h2Opt: '見出し 2',
  h3Opt: '見出し 3',
  h4Opt: '見出し 4',
  bulletList: '箇条書き',
  orderedList: '番号',
  taskList: 'タスク',
  quote: '引用',
  link: 'リンク',
  linkPopTitle: 'リンクを挿入 / 編集',
  linkTextPlaceholder: '表示テキスト（任意）',
  unlink: 'リンク解除',
  confirm: '適用',
  image: '画像',
  uploading: 'アップロード中…',
  uploadLocal: 'ローカル画像をアップロード',
  pickMedia: 'メディア庫から選択',
  emoji: 'スタンプ',
  moreTools: '詳細',
  lessTools: '閉じる',
  advancedLabel: 'ブロック',
  codeBlock: 'コード',
  callout: '注記',
  table: '表',
  details: '折りたたみ',
  footnote: '脚注',
  divider: '区切り線',
  colorToken: 'カラー #',
  insert: '挿入',
  clearFormat: '書式クリア',
  findPlaceholder: 'テキストを検索…',
  replaceToggle: '置換',
  replacePlaceholder: '置換後…',
  replaceOne: '置換',
  replaceAll: 'すべて',
  slashHead: 'ブロック挿入',
  mentionHead: 'メンション @',
  mentionSearching: 'メンバーを検索中…',
  mentionEmpty: '一致するメンバーがいません',
  previewEmpty: 'ライブプレビュー',
  outlineHead: '目次',
  outlineEmpty: 'H1–H4 見出しがありません',
  statusDefault: '標準 Markdown として自動同期',
  statusVisual: 'ビジュアル · / コマンド',
  statusSplit: '分割 Markdown',
  statusSource: 'Markdown ソース',
  statusMention: ' · @ メンション',
  statusTail: ' · 貼付/ドロップ画像 · ⌘S 保存',
}

const KO: SwissEditorStrings = {
  ...EN,
  modeAria: '편집 모드',
  modeVisual: '비주얼',
  modeSplit: '분할 미리보기',
  modeSource: 'Markdown',
  outlineBtn: n => `목차 (${n})`,
  outlineTitle: '문서 목차',
  findBtn: '찾기',
  undo: '실행 취소',
  redo: '다시 실행',
  bodyText: '본문',
  headingLabel: '제목',
  paragraphOpt: '일반 본문',
  bulletList: '목록',
  orderedList: '번호',
  taskList: '할 일',
  quote: '인용',
  link: '링크',
  confirm: '확인',
  image: '이미지',
  uploading: '업로드 중…',
  emoji: '이모지',
  moreTools: '더보기',
  lessTools: '접기',
  advancedLabel: '블록',
  codeBlock: '코드',
  callout: '콜아웃',
  table: '표',
  details: '접기 패널',
  footnote: '각주',
  divider: '구분선',
  insert: '삽입',
  clearFormat: '서식 지우기',
  findPlaceholder: '텍스트 찾기…',
  replaceToggle: '바꾸기',
  replacePlaceholder: '바꿀 내용…',
  replaceOne: '바꾸기',
  replaceAll: '모두',
  slashHead: '블록 삽입',
  mentionHead: '멘션 @',
  mentionSearching: '멤버 검색 중…',
  mentionEmpty: '일치하는 멤버가 없습니다',
  previewEmpty: '실시간 미리보기',
  outlineHead: '목차',
  outlineEmpty: 'H1–H4 제목이 없습니다',
  statusDefault: '표준 Markdown으로 자동 동기화',
  statusVisual: '비주얼 · / 명령어',
  statusSplit: '분할 Markdown',
  statusSource: 'Markdown 소스',
  statusMention: ' · @ 멘션',
  statusTail: ' · 이미지 붙여넣기/드롭 · ⌘S 저장',
}

const RU: SwissEditorStrings = {
  ...EN,
  modeVisual: 'Визуально',
  modeSplit: 'Раздельно',
  modeSource: 'Markdown',
  outlineBtn: n => `Оглавление (${n})`,
  findBtn: 'Поиск',
  bodyText: 'Текст',
  headingLabel: 'Заголовок',
  bulletList: 'Список',
  orderedList: '1. Список',
  taskList: 'Задачи',
  quote: 'Цитата',
  link: 'Ссылка',
  image: 'Фото',
  emoji: 'Стикеры',
  moreTools: 'Ещё',
  lessTools: 'Свернуть',
  slashHead: 'ВСТАВИТЬ БЛОК',
  mentionHead: 'УПОМЯНУТЬ @',
  mentionSearching: 'Поиск участников…',
  mentionEmpty: 'Участники не найдены',
  previewEmpty: 'Предпросмотр',
  outlineHead: 'СОДЕРЖАНИЕ',
  outlineEmpty: 'Нет заголовков H1–H4',
}

const FR: SwissEditorStrings = {
  ...EN,
  modeVisual: 'Visuel',
  modeSplit: 'Aperçu partagé',
  modeSource: 'Markdown',
  outlineBtn: n => `Plan (${n})`,
  findBtn: 'Chercher',
  bodyText: 'Texte',
  headingLabel: 'Titre',
  bulletList: 'Liste',
  orderedList: '1. Liste',
  taskList: 'Tâches',
  quote: 'Citation',
  link: 'Lien',
  image: 'Image',
  emoji: 'Emoji',
  moreTools: 'Plus',
  lessTools: 'Moins',
  slashHead: 'INSÉRER UN BLOC',
  mentionHead: 'MENTIONNER @',
  mentionSearching: 'Recherche…',
  mentionEmpty: 'Aucun membre trouvé',
  previewEmpty: 'Aperçu en direct',
  outlineHead: 'SOMMAIRE',
  outlineEmpty: 'Aucun titre H1–H4',
}

const DE: SwissEditorStrings = {
  ...EN,
  modeVisual: 'Visuell',
  modeSplit: 'Geteilt',
  modeSource: 'Markdown',
  outlineBtn: n => `Gliederung (${n})`,
  findBtn: 'Suchen',
  bodyText: 'Text',
  headingLabel: 'Überschrift',
  bulletList: 'Liste',
  orderedList: '1. Liste',
  taskList: 'Aufgaben',
  quote: 'Zitat',
  link: 'Link',
  image: 'Bild',
  emoji: 'Emoji',
  moreTools: 'Mehr',
  lessTools: 'Weniger',
  slashHead: 'BLOCK EINFÜGEN',
  mentionHead: 'ERWÄHNEN @',
  mentionSearching: 'Suche Mitglieder…',
  mentionEmpty: 'Keine passenden Mitglieder',
  previewEmpty: 'Live-Vorschau',
  outlineHead: 'INHALT',
  outlineEmpty: 'Keine H1–H4 Überschriften',
}

const ES: SwissEditorStrings = {
  ...EN,
  modeVisual: 'Visual',
  modeSplit: 'Vista dividida',
  modeSource: 'Markdown',
  outlineBtn: n => `Índice (${n})`,
  findBtn: 'Buscar',
  bodyText: 'Texto',
  headingLabel: 'Título',
  bulletList: 'Lista',
  orderedList: '1. Lista',
  taskList: 'Tareas',
  quote: 'Cita',
  link: 'Enlace',
  image: 'Imagen',
  emoji: 'Emoji',
  moreTools: 'Más',
  lessTools: 'Menos',
  slashHead: 'INSERTAR BLOQUE',
  mentionHead: 'MENCIONAR @',
  mentionSearching: 'Buscando miembros…',
  mentionEmpty: 'Sin miembros coincidentes',
  previewEmpty: 'Vista previa',
  outlineHead: 'ÍNDICE',
  outlineEmpty: 'Sin encabezados H1–H4',
}

const PT: SwissEditorStrings = {
  ...EN,
  modeVisual: 'Visual',
  modeSplit: 'Dividido',
  modeSource: 'Markdown',
  outlineBtn: n => `Sumário (${n})`,
  findBtn: 'Buscar',
  bodyText: 'Texto',
  headingLabel: 'Título',
  bulletList: 'Lista',
  orderedList: '1. Lista',
  taskList: 'Tarefas',
  quote: 'Citação',
  link: 'Link',
  image: 'Imagem',
  emoji: 'Emoji',
  moreTools: 'Mais',
  lessTools: 'Menos',
  slashHead: 'INSERIR BLOCO',
  mentionHead: 'MENCIONAR @',
  mentionSearching: 'Buscando membros…',
  mentionEmpty: 'Nenhum membro encontrado',
  previewEmpty: 'Pré-visualização',
  outlineHead: 'SUMÁRIO',
  outlineEmpty: 'Nenhum título H1–H4',
}

const EDITOR_I18N: Record<Language, SwissEditorStrings> = {
  zh: ZH,
  'zh-TW': ZH_TW,
  en: EN,
  ja: JA,
  ko: KO,
  ru: RU,
  fr: FR,
  de: DE,
  es: ES,
  pt: PT,
}

export function getSwissEditorStrings(language: Language): SwissEditorStrings {
  return EDITOR_I18N[language] || EN
}
