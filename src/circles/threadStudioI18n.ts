import type { Language } from '../utils/languages'

export interface ThreadStudioI18n {
  eyebrowCreate: string
  eyebrowEdit: string
  backToCircle: string
  backToThread: string
  unsavedBadge: string
  focusMode: string
  exitFocus: string
  publishBtn: string
  saveBtn: string
  titleLabel: string
  editorPlaceholder: string
  statusSummary: (words: number, minutes: number, chars: number, maxChars: number) => string
  draftBanner: (time: string) => string
  restoreDraft: string
  discardDraft: string
  propertiesTitle: string
  wordsLabel: string
  readLabel: string
  readTimeLabel: (min: number) => string
  quotaLabel: string
  mentionPrompt: string
  galleryTitle: (count: number, max: number) => string
  galleryHint: string
  galleryUpload: string
  insertIntoBody: string
  insertedToast: string
  removeImage: string
  syntaxTitle: string
  syntaxItems: Array<{ code: string; desc: string }>
  signInTitle: string
  signInDesc: string
  cannotPostTitle: string
  cannotPostJoinHint: string
  cannotEditTitle: string
  cannotEditDesc: string
  notFoundTitle: string
  leaveTitle: string
  leaveDesc: string
  keepEditing: string
  discardAndLeave: string
  titleTooShort: string
  contentTooLong: string
  publishedToast: string
  pendingReviewToast: string
  updatedToast: string
  uploadFailed: string
  tocTitle: string
  copyMarkdown: string
  printThread: string
}

const EN: ThreadStudioI18n = {
  eyebrowCreate: 'THREAD STUDIO // NEW TOPIC',
  eyebrowEdit: 'THREAD STUDIO // EDIT TOPIC',
  backToCircle: 'Back to Board',
  backToThread: 'Back to Thread',
  unsavedBadge: 'UNSAVED',
  focusMode: 'Focus',
  exitFocus: 'Exit Focus (ESC)',
  publishBtn: 'Publish Topic',
  saveBtn: 'Save Changes',
  titleLabel: 'TOPIC TITLE',
  editorPlaceholder:
    'Write with Markdown, type / for slash commands (code, flowchart, callout, math, table), @mention members, or paste/drop images…',
  statusSummary: (w, m, c, max) => `${w} words · ${m} min read · ${c.toLocaleString()} / ${max.toLocaleString()} chars`,
  draftBanner: (time) => `Local unsaved draft found (${time}).`,
  restoreDraft: 'Restore Draft',
  discardDraft: 'Discard',
  propertiesTitle: 'PROPERTIES // METADATA',
  wordsLabel: 'WORDS',
  readLabel: 'READ',
  readTimeLabel: (m) => `${m} min`,
  quotaLabel: 'QUOTA',
  mentionPrompt: 'MENTION @',
  galleryTitle: (n, max) => `GALLERY ATTACHMENTS (${n}/${max})`,
  galleryHint: 'Optional gallery below the body. Click "Insert" to embed inline as a numbered figure.',
  galleryUpload: 'Upload Image',
  insertIntoBody: 'Insert',
  insertedToast: 'Inserted image into thread body',
  removeImage: 'Remove',
  syntaxTitle: 'SYNTAX // QUICK REF',
  syntaxItems: [
    { code: '/', desc: 'Slash commands (code / diagram / callout / math)' },
    { code: '@handle', desc: 'Mention a community member' },
    { code: '```mermaid', desc: 'Native Swiss SVG flowchart' },
    { code: 'title="a.ts" {2}', desc: 'Code filename & highlight lines' },
    { code: '$$ ... $$ / [^1]', desc: 'Block math & footnotes' },
    { code: '> [!NOTE]', desc: 'Callout box & :::details fold' },
  ],
  signInTitle: 'Sign in required',
  signInDesc: 'Sign in to your community account to publish or edit threads in this board.',
  cannotPostTitle: 'Cannot publish in this board yet',
  cannotPostJoinHint: 'Check your account status or board posting permissions.',
  cannotEditTitle: 'Editing unavailable',
  cannotEditDesc: 'Only the thread author (while unlocked) or a board moderator can edit this topic.',
  notFoundTitle: 'Board or thread not found',
  leaveTitle: 'Discard unsaved changes?',
  leaveDesc: 'You have unsaved edits in this thread studio. Leaving now will discard changes not yet published.',
  keepEditing: 'Keep Editing',
  discardAndLeave: 'Discard & Leave',
  titleTooShort: 'Please enter a title of at least 2 characters.',
  contentTooLong: 'Thread content exceeds the 20,000-character limit.',
  publishedToast: 'Thread published',
  pendingReviewToast: 'Thread submitted and pending review',
  updatedToast: 'Thread updated',
  uploadFailed: 'Image upload failed (PNG/JPG/WebP/GIF, max 3MB).',
  tocTitle: 'OUTLINE',
  copyMarkdown: 'Copy Markdown',
  printThread: 'Print / PDF',
}

const ZH: ThreadStudioI18n = {
  eyebrowCreate: '主题工作台 · 发布新主题',
  eyebrowEdit: '主题工作台 · 编辑主题',
  backToCircle: '返回板块',
  backToThread: '返回主题',
  unsavedBadge: '未保存',
  focusMode: '专注全屏',
  exitFocus: '退出全屏 (ESC)',
  publishBtn: '发布主题',
  saveBtn: '保存修改',
  titleLabel: '主题标题',
  editorPlaceholder:
    '支持可视化与源码双模式排版，输入 / 呼出斜杠命令（代码块、SVG 流程图、提示框、公式、表格），支持 @用户名 提及与粘贴/拖拽上传配图…',
  statusSummary: (w, m, c, max) => `${w} 字 · 约 ${m} 分钟 · ${c.toLocaleString()} / ${max.toLocaleString()} 字符`,
  draftBanner: (time) => `检测到本地未发布草稿（${time}）`,
  restoreDraft: '恢复草稿',
  discardDraft: '丢弃',
  propertiesTitle: '主题属性',
  wordsLabel: '正文字数',
  readLabel: '预计阅读',
  readTimeLabel: (m) => `约 ${m} 分钟`,
  quotaLabel: '字符配额',
  mentionPrompt: '提及成员 @',
  galleryTitle: (n, max) => `图集附件 (${n}/${max})`,
  galleryHint: '附加展示在正文底部的图片组；也可一键「插入正文」以编号图注形式嵌入段落中。',
  galleryUpload: '上传配图',
  insertIntoBody: '插入正文',
  insertedToast: '已将图片插入正文光标处',
  removeImage: '移除',
  syntaxTitle: '写作速查',
  syntaxItems: [
    { code: '/', desc: '呼出斜杠命令（代码块 / 流程图 / 提示框 / 公式）' },
    { code: '@用户名', desc: '提及论坛成员并发送站内通知' },
    { code: '```mermaid', desc: '原生零依赖瑞士风格矢量流程图' },
    { code: 'title="app.ts" {2-4}', desc: '代码块文件名标头与指定行高亮' },
    { code: '$$ ... $$ / [^1]', desc: '行内/块级数学公式与脚注引用' },
    { code: '> [!NOTE]', desc: '高亮提示框与 :::details 折叠块' },
  ],
  signInTitle: '请先登录后发布主题',
  signInDesc: '登录社区账号即可使用完整文章级富文本编辑器在论坛板块内创作或编辑主题。',
  cannotPostTitle: '暂无法在该板块发布主题',
  cannotPostJoinHint: '请确认当前账号未被禁言，且具备该板块的发帖权限。',
  cannotEditTitle: '当前无法编辑该主题',
  cannotEditDesc: '仅主题作者（在未锁定状态下）或版主/管理员可编辑此主题内容。',
  notFoundTitle: '未找到对应的板块或主题',
  leaveTitle: '放弃未保存的改动？',
  leaveDesc: '当前主题编辑器仍有尚未发布或保存的内容，离开后未提交的更改将不会同步到服务端。',
  keepEditing: '继续编辑',
  discardAndLeave: '放弃并返回',
  titleTooShort: '请输入至少 2 个字符的主题标题。',
  contentTooLong: '主题正文超出 20,000 字符上限，请适当精简。',
  publishedToast: '主题已发布',
  pendingReviewToast: '主题已提交，等待审核通过',
  updatedToast: '主题修改已保存',
  uploadFailed: '图片上传失败（仅支持 PNG/JPG/WebP/GIF，单张 ≤ 3MB）。',
  tocTitle: '主题目录',
  copyMarkdown: '复制 Markdown',
  printThread: '打印 / PDF',
}

const ZH_TW: ThreadStudioI18n = {
  ...ZH,
  eyebrowCreate: '主題工作台 · 發布新主題',
  eyebrowEdit: '主題工作台 · 編輯主題',
  backToCircle: '返回板塊',
  backToThread: '返回主題',
  unsavedBadge: '未儲存',
  focusMode: '專注全螢幕',
  exitFocus: '退出全螢幕 (ESC)',
  publishBtn: '發布主題',
  saveBtn: '儲存修改',
  titleLabel: '主題標題',
  editorPlaceholder:
    '支援視覺化與原始碼雙模式排版，輸入 / 呼出斜線指令（程式碼區塊、SVG 流程圖、提示框、公式、表格），支援 @使用者名稱 提及與貼上/拖曳上傳配圖…',
  statusSummary: (w, m, c, max) => `${w} 字 · 約 ${m} 分鐘 · ${c.toLocaleString()} / ${max.toLocaleString()} 字元`,
  draftBanner: (time) => `偵測到本機未發布草稿（${time}）`,
  restoreDraft: '還原草稿',
  discardDraft: '捨棄',
  propertiesTitle: '主題屬性',
  wordsLabel: '內文字數',
  readLabel: '預計閱讀',
  readTimeLabel: (m) => `約 ${m} 分鐘`,
  quotaLabel: '字元配額',
  mentionPrompt: '提及成員 @',
  galleryTitle: (n, max) => `圖集附件 (${n}/${max})`,
  galleryHint: '附加顯示於內文底部的圖片組；亦可一鍵「插入內文」以編號圖說嵌入段落中。',
  galleryUpload: '上傳配圖',
  insertIntoBody: '插入內文',
  insertedToast: '已將圖片插入內文游標處',
  syntaxTitle: '寫作速查',
  signInTitle: '請先登入後發布主題',
  signInDesc: '登入社群帳號即可使用完整文章級編輯器在論壇板塊內創作或編輯主題。',
  cannotPostTitle: '暫無法在該板塊發布主題',
  cannotPostJoinHint: '請確認目前帳號未被禁言，且具備該板塊的發文權限。',
  cannotEditTitle: '目前無法編輯該主題',
  cannotEditDesc: '僅主題作者（未鎖定狀態）或版主／管理員可編輯此主題內容。',
  notFoundTitle: '找不到對應的板塊或主題',
  leaveTitle: '捨棄未儲存的變更？',
  leaveDesc: '目前主題編輯器仍有尚未發布或儲存的內容，離開後未提交的變更將不會同步至伺服器。',
  keepEditing: '繼續編輯',
  discardAndLeave: '捨棄並返回',
  titleTooShort: '請輸入至少 2 個字元的主題標題。',
  contentTooLong: '主題內文超出 20,000 字元上限。',
  publishedToast: '主題已發布',
  pendingReviewToast: '主題已送出，等待審核通過',
  updatedToast: '主題修改已儲存',
  uploadFailed: '圖片上傳失敗（僅支援 PNG/JPG/WebP/GIF，單張 ≤ 3MB）。',
  tocTitle: '主題目錄',
  copyMarkdown: '複製 Markdown',
  printThread: '列印 / PDF',
}

const JA: ThreadStudioI18n = {
  ...EN,
  eyebrowCreate: '新規トピック',
  eyebrowEdit: 'トピック編集',
  backToCircle: 'ボードに戻る',
  backToThread: 'トピックに戻る',
  unsavedBadge: '未保存',
  focusMode: '集中モード',
  exitFocus: '集中解除 (ESC)',
  publishBtn: 'トピックを公開',
  saveBtn: '変更を保存',
  titleLabel: 'トピックタイトル',
  propertiesTitle: 'トピック属性',
  wordsLabel: '文字数',
  readLabel: '読了目安',
  readTimeLabel: (m) => `約 ${m} 分`,
  quotaLabel: '上限比率',
  mentionPrompt: 'メンバーをメンション @',
  syntaxTitle: '記法ガイド',
  restoreDraft: '下書きを復元',
  discardDraft: '破棄',
  galleryUpload: '画像をアップロード',
  insertIntoBody: '本文に挿入',
  removeImage: '削除',
  leaveTitle: '未保存の変更を破棄しますか？',
  keepEditing: '編集を続ける',
  discardAndLeave: '破棄して戻る',
  tocTitle: '目次',
  copyMarkdown: 'Markdown をコピー',
  printThread: '印刷 / PDF',
}

const KO: ThreadStudioI18n = {
  ...EN,
  eyebrowCreate: '새 주제 작성',
  eyebrowEdit: '주제 편집',
  backToCircle: '게시판으로 돌아가기',
  backToThread: '주제로 돌아가기',
  unsavedBadge: '미저장',
  focusMode: '집중 모드',
  exitFocus: '집중 해제 (ESC)',
  publishBtn: '주제 게시',
  saveBtn: '변경 저장',
  titleLabel: '주제 제목',
  propertiesTitle: '주제 속성',
  wordsLabel: '글자 수',
  readLabel: '읽기 시간',
  readTimeLabel: (m) => `약 ${m}분`,
  quotaLabel: '사용량',
  mentionPrompt: '멤버 멘션 @',
  syntaxTitle: '문법 안내',
  restoreDraft: '임시저장 복구',
  discardDraft: '버리기',
  galleryUpload: '이미지 업로드',
  insertIntoBody: '본문에 삽입',
  removeImage: '제거',
  leaveTitle: '저장하지 않은 변경사항을 버릴까요?',
  keepEditing: '계속 편집',
  discardAndLeave: '버리고 나가기',
  tocTitle: '목차',
  copyMarkdown: 'Markdown 복사',
  printThread: '인쇄 / PDF',
}

const RU: ThreadStudioI18n = {
  ...EN,
  eyebrowCreate: 'НОВАЯ ТЕМА',
  eyebrowEdit: 'РЕДАКТИРОВАНИЕ ТЕМЫ',
  backToCircle: 'К разделу',
  backToThread: 'К теме',
  unsavedBadge: 'НЕ СОХРАНЕНО',
  focusMode: 'Фокус',
  exitFocus: 'Выйти (ESC)',
  publishBtn: 'Опубликовать',
  saveBtn: 'Сохранить',
  propertiesTitle: 'СВОЙСТВА',
  wordsLabel: 'СЛОВА',
  readLabel: 'ЧТЕНИЕ',
  quotaLabel: 'ЛИМИТ',
  mentionPrompt: 'УПОМЯНУТЬ @',
  syntaxTitle: 'СИНТАКСИС',
  tocTitle: 'СОДЕРЖАНИЕ',
  copyMarkdown: 'Копировать Markdown',
  printThread: 'Печать / PDF',
}

const FR: ThreadStudioI18n = {
  ...EN,
  eyebrowCreate: 'NOUVEAU SUJET',
  eyebrowEdit: 'MODIFIER LE SUJET',
  backToCircle: 'Retour au salon',
  backToThread: 'Retour au sujet',
  unsavedBadge: 'NON ENREGISTRÉ',
  focusMode: 'Plein écran',
  exitFocus: 'Quitter (ESC)',
  publishBtn: 'Publier le sujet',
  saveBtn: 'Enregistrer',
  propertiesTitle: 'PROPRIÉTÉS',
  wordsLabel: 'MOTS',
  readLabel: 'LECTURE',
  quotaLabel: 'QUOTA',
  mentionPrompt: 'MENTIONNER @',
  syntaxTitle: 'SYNTAXE',
  tocTitle: 'SOMMAIRE',
  copyMarkdown: 'Copier Markdown',
  printThread: 'Imprimer / PDF',
}

const DE: ThreadStudioI18n = {
  ...EN,
  eyebrowCreate: 'NEUES THEMA',
  eyebrowEdit: 'THEMA BEARBEITEN',
  backToCircle: 'Zurück zum Bereich',
  backToThread: 'Zurück zum Thema',
  unsavedBadge: 'UNGESPEICHERT',
  focusMode: 'Fokus',
  exitFocus: 'Beenden (ESC)',
  publishBtn: 'Thema veröffentlichen',
  saveBtn: 'Speichern',
  propertiesTitle: 'EIGENSCHAFTEN',
  wordsLabel: 'WÖRTER',
  readLabel: 'LESEZEIT',
  quotaLabel: 'KONTINGENT',
  mentionPrompt: 'ERWÄHNEN @',
  syntaxTitle: 'SYNTAX',
  tocTitle: 'INHALT',
  copyMarkdown: 'Markdown kopieren',
  printThread: 'Drucken / PDF',
}

const ES: ThreadStudioI18n = {
  ...EN,
  eyebrowCreate: 'NUEVO HILO',
  eyebrowEdit: 'EDITAR HILO',
  backToCircle: 'Volver al foro',
  backToThread: 'Volver al tema',
  unsavedBadge: 'SIN GUARDAR',
  focusMode: 'Enfoque',
  exitFocus: 'Salir (ESC)',
  publishBtn: 'Publicar tema',
  saveBtn: 'Guardar cambios',
  propertiesTitle: 'PROPIEDADES',
  wordsLabel: 'PALABRAS',
  readLabel: 'LECTURA',
  quotaLabel: 'CUOTA',
  mentionPrompt: 'MENCIONAR @',
  syntaxTitle: 'SINTAXIS',
  tocTitle: 'ÍNDICE',
  copyMarkdown: 'Copiar Markdown',
  printThread: 'Imprimir / PDF',
}

const PT: ThreadStudioI18n = {
  ...EN,
  eyebrowCreate: 'NOVO TÓPICO',
  eyebrowEdit: 'EDITAR TÓPICO',
  backToCircle: 'Voltar ao fórum',
  backToThread: 'Voltar ao tópico',
  unsavedBadge: 'NÃO SALVO',
  focusMode: 'Foco',
  exitFocus: 'Sair (ESC)',
  publishBtn: 'Publicar tópico',
  saveBtn: 'Salvar alterações',
  propertiesTitle: 'PROPRIEDADES',
  wordsLabel: 'PALAVRAS',
  readLabel: 'LEITURA',
  quotaLabel: 'COTA',
  mentionPrompt: 'MENCIONAR @',
  syntaxTitle: 'SINTAXE',
  tocTitle: 'SUMÁRIO',
  copyMarkdown: 'Copiar Markdown',
  printThread: 'Imprimir / PDF',
}

export const THREAD_STUDIO_I18N: Record<Language, ThreadStudioI18n> = {
  en: EN,
  zh: ZH,
  'zh-TW': ZH_TW,
  ja: JA,
  ko: KO,
  ru: RU,
  fr: FR,
  de: DE,
  es: ES,
  pt: PT,
}

export function getThreadStudioI18n(language: Language): ThreadStudioI18n {
  return THREAD_STUDIO_I18N[language] || EN
}
