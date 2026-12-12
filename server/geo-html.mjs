function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const FAVICON_DARK =
  "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2036%2036'%20fill='none'%3E%3Crect%20width='36'%20height='36'%20fill='%23101010'/%3E%3Cpath%20d='M5%2017.5L15%207.5H24.5L14.5%2017.5H5Z'%20fill='%23FCFCFA'/%3E%3Cpath%20d='M11.5%2028.5L21.5%2018.5H31L21%2028.5H11.5Z'%20fill='%23FCFCFA'/%3E%3Cpath%20d='M5%2028.5L11.5%2022V28.5H5Z'%20fill='%23FCFCFA'%20fill-opacity='0.34'/%3E%3Crect%20x='25.5'%20y='7.5'%20width='5.5'%20height='5.5'%20fill='%23FF4D00'/%3E%3C/svg%3E";

const FAVICON_LIGHT =
  "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2036%2036'%20fill='none'%3E%3Crect%20width='36'%20height='36'%20fill='%23FCFCFA'/%3E%3Cpath%20d='M5%2017.5L15%207.5H24.5L14.5%2017.5H5Z'%20fill='%23101010'/%3E%3Cpath%20d='M11.5%2028.5L21.5%2018.5H31L21%2028.5H11.5Z'%20fill='%23101010'/%3E%3Cpath%20d='M5%2028.5L11.5%2022V28.5H5Z'%20fill='%23101010'%20fill-opacity='0.34'/%3E%3Crect%20x='25.5'%20y='7.5'%20width='5.5'%20height='5.5'%20fill='%23FF4D00'/%3E%3C/svg%3E";

const GEO_I18N = {
  zh: {
    bcp47: 'zh-CN',
    native: '简体中文',
    autoPrefix: '自动',
    langAria: '切换语言',
    pageTitle: '访问受限',
    theme: '明暗',
    eyebrow: 'HTTP 403 // 网络线路服务范围',
    title: '当前网络环境暂不支持直接访问',
    desc: '本站服务器部署于海外节点，为保障整体访问速度、线路质量与服务稳定性，当前暂未对您所在的网络区域开放直连服务。若因运营商路由、CDN 节点或出口识别偏差导致无法访问，请通过下方表单提交反馈，站长核实后将尽快协助处理。',
    diagTitle: '当前请求与 IP 诊断信息',
    copyAll: '复制诊断信息',
    copied: '已复制',
    copy: '复制',
    lblIp: '客户端 IP / CLIENT IP',
    lblCountry: '识别国家 / 地区',
    lblLoc: '省 / 城市',
    lblIsp: '运营商 / ASN',
    lblSource: '判定来源',
    lblTrace: '追踪 ID / CF-RAY',
    lblPath: '请求路径',
    lblTime: '判定时间 (UTC)',
    diagHint: '以上信息由服务端基于当前连接实时提取，用于排查 GeoIP 归属滞后、运营商路由波动或出口节点识别偏差。',
    appealTitle: '识别偏差申诉 / 提交访问问题',
    lblCat: '问题类型',
    optFalse: '网络归属地识别偏差（IP 定位不准）',
    optProxy: '企业网络 / 代理出口识别异常',
    optWhite: '申请个人或固定 IP 访问放行',
    optOther: '其他连接或访问问题',
    lblEmail: '联系邮箱（选填，便于站长回复结果）',
    lblMsg: '问题描述（必填，请说明当前网络环境或遇到的情况）',
    msgPh: '请简要说明您当前的网络环境、运营商或遇到的访问问题，方便站长快速核实并处理…',
    autoAttach: '提交时将自动附带左侧 IP 诊断快照',
    submit: '提交问题反馈',
    submitting: '提交中…',
    adminEntry: '站长控制台入口',
    okMsg: '已收到您的问题反馈！站长核实后将尽快为您处理，请保存工单号：',
    errRate: '提交过于频繁，请稍后再试。',
    errInput: '请填写至少 5 个字符的问题描述，并检查邮箱格式。',
    errNet: '提交失败，请检查网络后重试。',
  },
  'zh-TW': {
    bcp47: 'zh-TW',
    native: '繁體中文',
    autoPrefix: '自動',
    langAria: '切換語言',
    pageTitle: '存取受限',
    theme: '明暗',
    eyebrow: 'HTTP 403 // 網路線路服務範圍',
    title: '目前網路環境暫不支援直接存取',
    desc: '本站伺服器部署於海外節點，為保障整體存取速度、線路品質與服務穩定性，目前暫未對您所在的網路區域開放直連服務。若因電信業者路由、CDN 節點或出口識別偏差導致無法開啟，請透過下方表單提交回報，站長核實後將儘速協助處理。',
    diagTitle: '目前請求與 IP 診斷資訊',
    copyAll: '複製診斷資訊',
    copied: '已複製',
    copy: '複製',
    lblIp: '用戶端 IP / CLIENT IP',
    lblCountry: '識別國家 / 地區',
    lblLoc: '省 / 城市',
    lblIsp: '電信業者 / ASN',
    lblSource: '判定來源',
    lblTrace: '追蹤 ID / CF-RAY',
    lblPath: '請求路徑',
    lblTime: '判定時間 (UTC)',
    diagHint: '以上資訊由伺服器端依據目前連線即時擷取，用於排查 GeoIP 歸屬滯後、路由波動或出口節點識別偏差。',
    appealTitle: '識別偏差申訴 / 提交存取問題',
    lblCat: '問題類型',
    optFalse: '網路歸屬地識別偏差（IP 定位不準）',
    optProxy: '企業網路 / 代理出口識別異常',
    optWhite: '申請個人或固定 IP 存取放行',
    optOther: '其他連線或存取問題',
    lblEmail: '聯繫信箱（選填，便於站長回覆結果）',
    lblMsg: '問題描述（必填，請說明目前網路環境或遇到的情況）',
    msgPh: '請簡要說明您目前的網路環境、電信業者或遇到的存取問題，方便站長快速核實並處理…',
    autoAttach: '提交時將自動附帶左側 IP 診斷快照',
    submit: '提交問題回報',
    submitting: '提交中…',
    adminEntry: '站長控制台入口',
    okMsg: '已收到您的問題回報！站長核實後將儘速處理，請保存工單編號：',
    errRate: '提交過於頻繁，請稍後再試。',
    errInput: '請填寫至少 5 個字的問題描述，並檢查信箱格式。',
    errNet: '提交失敗，請檢查網路連線後重試。',
  },
  en: {
    bcp47: 'en',
    native: 'English',
    autoPrefix: 'Auto',
    langAria: 'Select language',
    pageTitle: 'Access Restricted',
    theme: 'Theme',
    eyebrow: 'HTTP 403 // SERVICE REGION NOTICE',
    title: 'Direct access is unavailable from your network',
    desc: 'This site is hosted on overseas infrastructure. To ensure connection reliability and optimal performance across our service routes, direct access is currently unavailable from your detected network region. If you believe this is a routing misclassification, please submit a report below.',
    diagTitle: 'Request & IP Diagnostics',
    copyAll: 'Copy Diagnostics',
    copied: 'Copied',
    copy: 'Copy',
    lblIp: 'CLIENT IP',
    lblCountry: 'DETECTED REGION',
    lblLoc: 'REGION / CITY',
    lblIsp: 'ISP / ASN',
    lblSource: 'DETECTION SOURCE',
    lblTrace: 'TRACE ID / CF-RAY',
    lblPath: 'REQUEST PATH',
    lblTime: 'TIMESTAMP (UTC)',
    diagHint: 'Extracted directly from your active connection to help verify GeoIP database drift or exit node routing.',
    appealTitle: 'Report Routing Issue / Access Feedback',
    lblCat: 'Issue Type',
    optFalse: 'Network geolocation misclassified (inaccurate IP lookup)',
    optProxy: 'Corporate / proxy exit node matched',
    optWhite: 'Request IP allowlist exemption',
    optOther: 'Other connection or access issue',
    lblEmail: 'Contact Email (optional)',
    lblMsg: 'Details (required, describe your network / ISP)',
    msgPh: 'Briefly describe your current network environment, ISP, or access issue so we can verify and assist…',
    autoAttach: 'IP diagnostic snapshot is attached automatically',
    submit: 'Submit Report',
    submitting: 'Submitting…',
    adminEntry: 'Admin Console',
    okMsg: 'Your report has been recorded. Please keep your ticket number:',
    errRate: 'Too many submissions. Please try again later.',
    errInput: 'Please provide at least 5 characters and a valid email if entered.',
    errNet: 'Submission failed. Please retry shortly.',
  },
  ja: {
    bcp47: 'ja',
    native: '日本語',
    autoPrefix: '自動',
    langAria: '言語を切り替え',
    pageTitle: 'アクセス制限',
    theme: 'テーマ',
    eyebrow: 'HTTP 403 // サービス提供地域のご案内',
    title: '現在のネットワーク環境からは直接アクセスできません',
    desc: '当サイトは海外サーバーで運用されており、接続品質と安定性を保つため、現在ご利用のネットワーク地域からの直接アクセスには対応していません。ISP ルーティングやプロキシ出口の誤判定と思われる場合は、下のフォームよりご報告ください。',
    diagTitle: 'リクエストと IP 診断情報',
    copyAll: '診断情報をコピー',
    copied: 'コピー済み',
    copy: 'コピー',
    lblIp: 'クライアント IP',
    lblCountry: '判定国 / 地域',
    lblLoc: '都道府県 / 都市',
    lblIsp: 'ISP / ASN',
    lblSource: '判定ソース',
    lblTrace: 'トレース ID / CF-RAY',
    lblPath: 'リクエストパス',
    lblTime: '判定時刻 (UTC)',
    diagHint: '現在の接続からリアルタイムに抽出された情報です。GeoIP のズレや出口ノード誤判定の確認に使用されます。',
    appealTitle: '地域誤判定の報告・アクセス相談',
    lblCat: '問題の種類',
    optFalse: '地域判定の誤り（IP 位置情報のズレ）',
    optProxy: '企業ネットワーク / プロキシ出口の誤検出',
    optWhite: '個人または固定 IP の許可リスト登録申請',
    optOther: 'その他の接続・アクセスに関する問題',
    lblEmail: '連絡用メール（任意・返信希望の場合）',
    lblMsg: '詳細内容（必須・5文字以上）',
    msgPh: 'ご利用のネットワーク環境、ISP、発生している状況をご記入ください…',
    autoAttach: '送信時に左の IP 診断スナップショットが自動添付されます',
    submit: '報告を送信',
    submitting: '送信中…',
    adminEntry: '管理コンソール',
    okMsg: 'ご報告を受け付けました。受付番号をお控えください：',
    errRate: '送信回数が多すぎます。しばらくしてから再試行してください。',
    errInput: '5文字以上で内容を入力し、メールアドレス形式を確認してください。',
    errNet: '送信に失敗しました。接続を確認して再試行してください。',
  },
  ko: {
    bcp47: 'ko',
    native: '한국어',
    autoPrefix: '자동',
    langAria: '언어 선택',
    pageTitle: '접속 제한',
    theme: '테마',
    eyebrow: 'HTTP 403 // 서비스 지역 안내',
    title: '현재 네트워크 환경에서는 직접 접속할 수 없습니다',
    desc: '본 사이트는 해외 인프라에서 운영되며, 전반적인 연결 품질과 안정성을 유지하기 위해 현재 감지된 네트워크 지역에서의 직접 접속을 지원하지 않습니다. 통신사 라우팅이나 출구 노드 오판으로 보이면 아래 양식으로 신고해 주세요.',
    diagTitle: '요청 및 IP 진단 정보',
    copyAll: '진단 정보 복사',
    copied: '복사됨',
    copy: '복사',
    lblIp: '클라이언트 IP',
    lblCountry: '감지된 국가 / 지역',
    lblLoc: '시 / 도',
    lblIsp: '통신사 / ASN',
    lblSource: '판정 출처',
    lblTrace: '추적 ID / CF-RAY',
    lblPath: '요청 경로',
    lblTime: '판정 시각 (UTC)',
    diagHint: '현재 연결에서 실시간 추출된 정보로, GeoIP 오차나 프록시 출구 라우팅 확인에 사용됩니다.',
    appealTitle: '지역 오판 신고 / 접속 문제 제출',
    lblCat: '문제 유형',
    optFalse: '네트워크 위치 오판 (IP 위치 부정확)',
    optProxy: '기업망 / 프록시 출구 노드 오탐지',
    optWhite: '개인 또는 고정 IP 허용 목록 등록 요청',
    optOther: '기타 연결 또는 접속 문제',
    lblEmail: '연락처 이메일 (선택)',
    lblMsg: '문제 설명 (필수, 5자 이상)',
    msgPh: '현재 네트워크 환경, 통신사 또는 겪고 있는 문제를 간략히 적어 주세요…',
    autoAttach: '제출 시 왼쪽 IP 진단 스냅샷이 자동으로 첨부됩니다',
    submit: '신고 제출',
    submitting: '제출 중…',
    adminEntry: '관리자 콘솔',
    okMsg: '신고가 접수되었습니다. 아래 접수 번호를 보관해 주세요:',
    errRate: '제출이 너무 잦습니다. 잠시 후 다시 시도해 주세요.',
    errInput: '5자 이상 입력하시고 이메일 형식을 확인해 주세요.',
    errNet: '제출에 실패했습니다. 네트워크 상태를 확인 후 다시 시도해 주세요.',
  },
  ru: {
    bcp47: 'ru',
    native: 'Русский',
    autoPrefix: 'Авто',
    langAria: 'Выбор языка',
    pageTitle: 'Доступ ограничен',
    theme: 'Тема',
    eyebrow: 'HTTP 403 // РЕГИОНАЛЬНАЯ ДОСТУПНОСТЬ',
    title: 'Прямой доступ недоступен для вашей сети',
    desc: 'Сайт размещён на зарубежной инфраструктуре. Для обеспечения стабильности и качества маршрутизации прямой доступ из вашего сетевого региона временно ограничен. Если вы считаете это ошибкой геолокации, отправьте обращение ниже.',
    diagTitle: 'Диагностика запроса и IP',
    copyAll: 'Копировать всё',
    copied: 'Скопировано',
    copy: 'Копировать',
    lblIp: 'IP КЛИЕНТА',
    lblCountry: 'СТРАНА / РЕГИОН',
    lblLoc: 'ОБЛАСТЬ / ГОРОД',
    lblIsp: 'ПРОВАЙДЕР / ASN',
    lblSource: 'ИСТОЧНИК',
    lblTrace: 'ID ТРАССИРОВКИ / CF-RAY',
    lblPath: 'ПУТЬ ЗАПРОСА',
    lblTime: 'ВРЕМЯ (UTC)',
    diagHint: 'Данные получены из текущего подключения для проверки точности GeoIP и маршрутизации выходного узла.',
    appealTitle: 'Сообщить об ошибке региона',
    lblCat: 'Тип проблемы',
    optFalse: 'Неверная геолокация IP',
    optProxy: 'Корпоративный / прокси-выход определён ошибочно',
    optWhite: 'Запрос на добавление IP в белый список',
    optOther: 'Другая проблема с доступом',
    lblEmail: 'Email для связи (необязательно)',
    lblMsg: 'Описание (обязательно, от 5 символов)',
    msgPh: 'Кратко опишите вашу сеть, провайдера или возникшую проблему…',
    autoAttach: 'Снимок IP-диагностики прикрепится автоматически',
    submit: 'Отправить заявку',
    submitting: 'Отправка…',
    adminEntry: 'Консоль администратора',
    okMsg: 'Ваше обращение зарегистрировано. Сохраните номер заявки:',
    errRate: 'Слишком много отправок. Попробуйте позже.',
    errInput: 'Введите не менее 5 символов и проверьте формат email.',
    errNet: 'Не удалось отправить. Проверьте сеть и повторите попытку.',
  },
  fr: {
    bcp47: 'fr',
    native: 'Français',
    autoPrefix: 'Auto',
    langAria: 'Choisir la langue',
    pageTitle: 'Accès restreint',
    theme: 'Thème',
    eyebrow: 'HTTP 403 // ZONE DE SERVICE RÉSEAU',
    title: 'Accès direct indisponible depuis votre réseau',
    desc: 'Ce site est hébergé sur une infrastructure internationale. Pour préserver la fiabilité et les performances de nos routes, l’accès direct n’est pas ouvert depuis votre région réseau détectée. En cas d’erreur de routage, envoyez un signalement ci-dessous.',
    diagTitle: 'Diagnostics réseau et IP',
    copyAll: 'Copier le diagnostic',
    copied: 'Copié',
    copy: 'Copier',
    lblIp: 'IP CLIENT',
    lblCountry: 'PAYS / RÉGION',
    lblLoc: 'RÉGION / VILLE',
    lblIsp: 'FAI / ASN',
    lblSource: 'SOURCE',
    lblTrace: 'ID DE TRACE / CF-RAY',
    lblPath: 'CHEMIN DEMANDÉ',
    lblTime: 'HORODATAGE (UTC)',
    diagHint: 'Informations extraites en temps réel de votre connexion pour vérifier la géolocalisation IP.',
    appealTitle: 'Signaler une erreur de routage',
    lblCat: 'Type de problème',
    optFalse: 'Géolocalisation IP inexacte',
    optProxy: 'Nœud d’entreprise / proxy mal identifié',
    optWhite: 'Demander l’autorisation de l’IP',
    optOther: 'Autre problème de connexion',
    lblEmail: 'E-mail de contact (facultatif)',
    lblMsg: 'Détails (obligatoire, 5 caractères minimum)',
    msgPh: 'Décrivez brièvement votre réseau, FAI ou le problème rencontré…',
    autoAttach: 'Le diagnostic IP est joint automatiquement',
    submit: 'Envoyer le signalement',
    submitting: 'Envoi…',
    adminEntry: 'Console d’administration',
    okMsg: 'Votre signalement a été enregistré. Conservez votre numéro de ticket :',
    errRate: 'Trop de tentatives. Veuillez réessayer plus tard.',
    errInput: 'Saisissez au moins 5 caractères et un e-mail valide si renseigné.',
    errNet: 'Échec de l’envoi. Vérifiez votre connexion et réessayez.',
  },
  de: {
    bcp47: 'de',
    native: 'Deutsch',
    autoPrefix: 'Auto',
    langAria: 'Sprache wählen',
    pageTitle: 'Zugriff eingeschränkt',
    theme: 'Design',
    eyebrow: 'HTTP 403 // NETZWERK-SERVICEREGION',
    title: 'Direktzugriff aus Ihrem Netzwerk derzeit nicht verfügbar',
    desc: 'Diese Website wird auf internationaler Infrastruktur betrieben. Zur Sicherung von Verbindungsqualität und Stabilität ist der Direktzugriff aus Ihrer erkannten Netzwerkregion derzeit nicht verfügbar. Bei einer Fehlklassifizierung melden Sie dies bitte unten.',
    diagTitle: 'Anfrage- & IP-Diagnose',
    copyAll: 'Diagnose kopieren',
    copied: 'Kopiert',
    copy: 'Kopieren',
    lblIp: 'CLIENT-IP',
    lblCountry: 'LAND / REGION',
    lblLoc: 'REGION / STADT',
    lblIsp: 'ISP / ASN',
    lblSource: 'QUELLE',
    lblTrace: 'TRACE-ID / CF-RAY',
    lblPath: 'ANFRAGEPFAD',
    lblTime: 'ZEITSTEMPEL (UTC)',
    diagHint: 'Direkt aus Ihrer aktiven Verbindung extrahiert, um GeoIP-Abweichungen oder Proxy-Routing zu prüfen.',
    appealTitle: 'Fehlklassifizierung / Zugriffsproblem melden',
    lblCat: 'Problemtyp',
    optFalse: 'Ungenaue IP-Standortzuordnung',
    optProxy: 'Firmennetz / Proxy-Ausgang fehlerhaft erkannt',
    optWhite: 'IP-Freigabe beantragen',
    optOther: 'Anderes Verbindungs- oder Zugriffsproblem',
    lblEmail: 'Kontakt-E-Mail (optional)',
    lblMsg: 'Beschreibung (Pflichtfeld, mind. 5 Zeichen)',
    msgPh: 'Beschreiben Sie kurz Ihr Netzwerk, Ihren Anbieter oder das Zugriffsproblem…',
    autoAttach: 'IP-Diagnose wird automatisch angehängt',
    submit: 'Meldung senden',
    submitting: 'Wird gesendet…',
    adminEntry: 'Admin-Konsole',
    okMsg: 'Ihre Meldung wurde erfasst. Bitte bewahren Sie Ihre Ticketnummer auf:',
    errRate: 'Zu viele Anfragen. Bitte versuchen Sie es später erneut.',
    errInput: 'Bitte mindestens 5 Zeichen eingeben und E-Mail-Format prüfen.',
    errNet: 'Übermittlung fehlgeschlagen. Bitte Netzwerk prüfen.',
  },
  es: {
    bcp47: 'es',
    native: 'Español',
    autoPrefix: 'Auto',
    langAria: 'Seleccionar idioma',
    pageTitle: 'Acceso restringido',
    theme: 'Tema',
    eyebrow: 'HTTP 403 // COBERTURA DE RED',
    title: 'Acceso directo no disponible desde tu red',
    desc: 'Este sitio está alojado en infraestructura internacional. Para garantizar la estabilidad y calidad de conexión, el acceso directo no está disponible desde tu región de red detectada. Si crees que es un error de enrutamiento, envía un reporte abajo.',
    diagTitle: 'Diagnóstico de solicitud e IP',
    copyAll: 'Copiar diagnóstico',
    copied: 'Copiado',
    copy: 'Copiar',
    lblIp: 'IP DEL CLIENTE',
    lblCountry: 'PAÍS / REGIÓN',
    lblLoc: 'PROVINCIA / CIUDAD',
    lblIsp: 'ISP / ASN',
    lblSource: 'FUENTE',
    lblTrace: 'ID DE RASTREO / CF-RAY',
    lblPath: 'RUTA SOLICITADA',
    lblTime: 'HORA (UTC)',
    diagHint: 'Datos extraídos en tiempo real de tu conexión para verificar posibles desvíos de GeoIP o nodos proxy.',
    appealTitle: 'Reportar error de región / acceso',
    lblCat: 'Tipo de problema',
    optFalse: 'Geolocalización de IP inexacta',
    optProxy: 'Nodo corporativo o proxy mal identificado',
    optWhite: 'Solicitar inclusión de IP en lista permitida',
    optOther: 'Otro problema de conexión o acceso',
    lblEmail: 'Correo de contacto (opcional)',
    lblMsg: 'Descripción (obligatoria, mínimo 5 caracteres)',
    msgPh: 'Describe brevemente tu red, ISP o el problema de acceso…',
    autoAttach: 'El diagnóstico de IP se adjunta automáticamente',
    submit: 'Enviar reporte',
    submitting: 'Enviando…',
    adminEntry: 'Consola de administración',
    okMsg: 'Tu reporte fue registrado. Guarda tu número de ticket:',
    errRate: 'Demasiados envíos. Inténtalo más tarde.',
    errInput: 'Introduce al menos 5 caracteres y verifica el correo si lo indicas.',
    errNet: 'Error al enviar. Revisa tu conexión e inténtalo de nuevo.',
  },
  pt: {
    bcp47: 'pt',
    native: 'Português',
    autoPrefix: 'Auto',
    langAria: 'Selecionar idioma',
    pageTitle: 'Acesso restrito',
    theme: 'Tema',
    eyebrow: 'HTTP 403 // COBERTURA DE REDE',
    title: 'Acesso direto indisponível na sua rede',
    desc: 'Este site é hospedado em infraestrutura internacional. Para preservar a estabilidade e a qualidade das rotas, o acesso direto não está disponível na sua região de rede detectada. Se acreditar em erro de roteamento, envie um relato abaixo.',
    diagTitle: 'Diagnóstico de solicitação e IP',
    copyAll: 'Copiar diagnóstico',
    copied: 'Copiado',
    copy: 'Copiar',
    lblIp: 'IP DO CLIENTE',
    lblCountry: 'PAÍS / REGIÃO',
    lblLoc: 'ESTADO / CIDADE',
    lblIsp: 'PROVEDOR / ASN',
    lblSource: 'FONTE',
    lblTrace: 'ID DE RASTREIO / CF-RAY',
    lblPath: 'CAMINHO SOLICITADO',
    lblTime: 'HORÁRIO (UTC)',
    diagHint: 'Informações extraídas em tempo real da sua conexão para verificar desvios de GeoIP ou roteamento.',
    appealTitle: 'Relatar erro de região / acesso',
    lblCat: 'Tipo de problema',
    optFalse: 'Geolocalização de IP imprecisa',
    optProxy: 'Rede corporativa / proxy identificado incorretamente',
    optWhite: 'Solicitar liberação de IP (allowlist)',
    optOther: 'Outro problema de conexão ou acesso',
    lblEmail: 'E-mail de contato (opcional)',
    lblMsg: 'Detalhes (obrigatório, mínimo 5 caracteres)',
    msgPh: 'Descreva brevemente sua rede, provedor ou problema de acesso…',
    autoAttach: 'O diagnóstico de IP é anexado automaticamente',
    submit: 'Enviar relato',
    submitting: 'Enviando…',
    adminEntry: 'Console administrativo',
    okMsg: 'Seu relato foi registrado. Guarde seu número de protocolo:',
    errRate: 'Muitos envios. Tente novamente mais tarde.',
    errInput: 'Informe pelo menos 5 caracteres e verifique o e-mail.',
    errNet: 'Falha no envio. Verifique sua conexão e tente novamente.',
  },
};

function safeInlineJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

const SHORT_LANG_LABELS = {
  en: 'EN',
  zh: 'ZH',
  'zh-TW': 'ZH-TW',
  ja: 'JA',
  ko: 'KO',
  ru: 'RU',
  fr: 'FR',
  de: 'DE',
  es: 'ES',
  pt: 'PT',
};

function resolveInitialBrand(rawTitle, langCode) {
  const clean = String(rawTitle || '').trim();
  const lower = clean.toLowerCase();
  const isDefault = !clean || clean === '山色' || lower === 'Shanse' || lower === 'shanse';
  if (!isDefault) return clean;
  return langCode === 'zh' || langCode === 'zh-TW' || langCode === 'ja' ? '山色' : 'Shanse';
}

function formatServerCountry(geo, langCode, bcp47) {
  const cc = String(geo?.countryCode || '').trim().toUpperCase();
  if (!cc) return langCode === 'zh' ? '未知地区' : langCode === 'zh-TW' ? '未知地區' : 'Unknown';
  if (langCode === 'zh' && geo?.countryName) return `${geo.countryName} (${cc})`;
  let localized = '';
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      localized = new Intl.DisplayNames([bcp47], { type: 'region' }).of(cc) || '';
    }
  } catch {
    localized = '';
  }
  const label = localized || geo?.countryNameEn || geo?.countryName || cc;
  return `${label} (${cc})`;
}

/**
 * Self-contained, zero-external-dependency Swiss Industrial HTTP 403 Regional Restriction page.
 * Works immediately even when SPA chunks are blocked, displays rich IP/Region/ISP telemetry,
 * renders initial HTML directly in the negotiated visitor language (zero FOUL),
 * supports automatic detection + manual switching across all 10 site languages,
 * and embeds a live appeal submission form routed to the whitelisted POST /api/blog/geo/appeal endpoint.
 */
export function renderGeoBlockedHtml({
  siteTitle = '山色',
  geo,
  appealToken = '',
  customNoticeZh = '',
  customNoticeEn = '',
  contactEmail = '',
  initialLang = 'zh',
}) {
  const resolvedInitLang = Object.prototype.hasOwnProperty.call(GEO_I18N, initialLang) ? initialLang : 'en';
  const initDict = GEO_I18N[resolvedInitLang] || GEO_I18N.en;
  const initShort = SHORT_LANG_LABELS[resolvedInitLang] || 'EN';
  const rawTitle = String(siteTitle || '山色').trim() || '山色';
  const initBrand = resolveInitialBrand(rawTitle, resolvedInitLang);
  const safeSite = esc(initBrand);
  const locStr = [geo.regionName, geo.city].filter(Boolean).join(' · ') || '—';
  const netStr = [geo.asn, geo.isp || geo.org].filter(Boolean).join(' · ') || '—';
  const traceStr = geo.cfRay || geo.requestId || '—';
  const regionLabelZh = geo.countryCode ? `${geo.countryName || geo.countryCode} (${geo.countryCode})` : '未知地区';
  const regionLabelEn = geo.countryCode ? `${geo.countryNameEn || geo.countryCode} (${geo.countryCode})` : 'Unknown';
  const initRegionLabel = formatServerCountry(geo, resolvedInitLang, initDict.bcp47);
  const initCustomNotice =
    (resolvedInitLang === 'zh' || resolvedInitLang === 'zh-TW' ? customNoticeZh : customNoticeEn) ||
    customNoticeZh ||
    customNoticeEn;

  const diagPayload = safeInlineJson({
    siteTitle: rawTitle,
    initialLang: resolvedInitLang,
    ip: geo.ip,
    countryCode: geo.countryCode,
    countryName: geo.countryName,
    countryNameEn: geo.countryNameEn,
    region: geo.regionName,
    city: geo.city,
    isp: geo.isp,
    asn: geo.asn,
    traceId: traceStr,
    source: geo.source,
    path: geo.path,
    checkedAt: geo.checkedAt,
    appealToken,
  });

  const i18nPayload = safeInlineJson(GEO_I18N);

  return `<!DOCTYPE html>
<html lang="${esc(initDict.bcp47)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="robots" content="noindex, nofollow" />
  <link rel="icon" media="(prefers-color-scheme: dark)" href="${FAVICON_DARK}" />
  <link rel="icon" media="(prefers-color-scheme: light)" href="${FAVICON_LIGHT}" />
  <title>403 · ${esc(initDict.pageTitle)} · ${safeSite}</title>
  <style>html[data-foul-guard='1'] body{visibility:hidden}</style>
  <noscript><style>html[data-foul-guard='1'] body{visibility:visible!important}</style></noscript>
  <script>
    (function () {
      try {
        var saved = localStorage.getItem('wwwss-theme');
        if (saved === 'light' || saved === 'dark') {
          document.documentElement.setAttribute('data-theme', saved);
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
        [['wwwss-font-sans', '/fonts/harmonyos/sans.css'], ['wwwss-font-sc', '/fonts/harmonyos/sc.css']].forEach(function (pair) {
          if (document.getElementById(pair[0])) return;
          var lk = document.createElement('link');
          lk.id = pair[0]; lk.rel = 'stylesheet'; lk.href = pair[1];
          document.head.appendChild(lk);
        });
      }
      if (resolvedTarget !== ${JSON.stringify(resolvedInitLang)}) {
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
      --line-strong: #B6B6AC;
      --frame: #101010;
      --accent: #FF4D00;
      --accent-ink: #FFFFFF;
      --ok: #157F3C;
      --danger: #D22B1E;
      --shadow: 6px 6px 0 0 rgba(16, 16, 16, 0.14);
      --mono: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
      --sans: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', sans-serif;
    }
    :root[data-lang="zh"],
    :root[data-lang="en"] {
      --sans: 'HarmonyOS Sans', 'HarmonyOS Sans SC', 'Helvetica Neue', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
    }
    @media (prefers-color-scheme: dark) {
      :root:not([data-theme="light"]) {
        --bg: #101010;
        --bg-elev: #171715;
        --surface: #141413;
        --ink: #FCFCFA;
        --ink-soft: #DCDCD6;
        --muted: #98988F;
        --line: #282825;
        --line-strong: #3F3F3A;
        --frame: #FCFCFA;
        --accent: #FF550A;
        --accent-ink: #101010;
        --ok: #3AD17A;
        --danger: #F1564A;
        --shadow: 6px 6px 0 0 rgba(0, 0, 0, 0.55);
      }
    }
    :root[data-theme="dark"] {
      --bg: #101010;
      --bg-elev: #171715;
      --surface: #141413;
      --ink: #FCFCFA;
      --ink-soft: #DCDCD6;
      --muted: #98988F;
      --line: #282825;
      --line-strong: #3F3F3A;
      --frame: #FCFCFA;
      --accent: #FF550A;
      --accent-ink: #101010;
      --ok: #3AD17A;
      --danger: #F1564A;
      --shadow: 6px 6px 0 0 rgba(0, 0, 0, 0.55);
    }
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      min-height: 100dvh;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--sans);
      -webkit-font-smoothing: antialiased;
      overflow-x: hidden;
    }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 10;
      border-bottom: 2px solid var(--frame);
      background: var(--surface);
      padding: env(safe-area-inset-top) 20px 0;
    }
    .topbar-in {
      max-width: 980px;
      margin: 0 auto;
      min-height: 52px;
      padding: 8px 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px 12px;
      flex-wrap: wrap;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      font-family: var(--mono);
      font-size: 0.86rem;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--ink);
      text-decoration: none;
      min-width: 0;
    }
    .brand-mark { flex-shrink: 0; display: block; }
    .brand-tag {
      padding: 2px 7px;
      background: var(--accent);
      color: var(--accent-ink);
      font-size: 0.68rem;
      font-weight: 800;
      letter-spacing: 0.08em;
      white-space: nowrap;
    }
    .tools {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .lang-dd {
      position: relative;
      display: inline-flex;
    }
    .lang-menu {
      position: absolute;
      top: calc(100% + 4px);
      right: 0;
      z-index: 40;
      min-width: 196px;
      max-height: min(440px, 75dvh);
      overflow-y: auto;
      border: 2px solid var(--frame);
      background: var(--surface);
      box-shadow: var(--shadow);
      padding: 4px 0;
    }
    .lang-menu[hidden] { display: none; }
    .lang-opt {
      width: 100%;
      box-sizing: border-box;
      border: 0;
      background: transparent;
      color: var(--ink);
      padding: 8px 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-family: var(--sans);
      font-size: 0.8rem;
      font-weight: 600;
      text-align: left;
      cursor: pointer;
      white-space: nowrap;
      transition: background-color 110ms ease, color 110ms ease;
    }
    .lang-opt:hover {
      background: var(--bg-elev);
    }
    .lang-opt.is-active {
      background: var(--frame);
      color: var(--bg);
    }
    .lang-opt-code {
      font-family: var(--mono);
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      color: var(--muted);
    }
    .lang-opt.is-active .lang-opt-code {
      color: var(--accent);
    }
    .lang-opt-sep {
      height: 1px;
      margin: 4px 0;
      background: var(--line);
    }
    .btn-chev {
      transition: transform 140ms ease;
    }
    .btn[aria-expanded="true"] .btn-chev {
      transform: rotate(180deg);
    }
    .btn {
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      height: 34px;
      min-height: 34px;
      padding: 0 12px;
      border: 1px solid var(--line-strong);
      border-radius: 0;
      background: var(--bg-elev);
      color: var(--ink);
      font-family: var(--mono);
      font-size: 0.74rem;
      font-weight: 700;
      letter-spacing: 0.05em;
      cursor: pointer;
      text-decoration: none;
      white-space: nowrap;
      transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
    }
    .btn:hover:not(:disabled) {
      background: var(--frame);
      border-color: var(--frame);
      color: var(--bg);
    }
    .btn:disabled { opacity: 0.48; cursor: not-allowed; }
    .btn-primary {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--accent-ink);
    }
    .btn-primary:hover:not(:disabled) {
      filter: brightness(0.92);
      background: var(--accent);
      border-color: var(--accent);
      color: var(--accent-ink);
    }
    .wrap {
      max-width: 980px;
      margin: 0 auto;
      padding: 28px 20px calc(44px + env(safe-area-inset-bottom));
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .hero {
      border: 2px solid var(--frame);
      border-top: 4px solid var(--accent);
      background: var(--surface);
      box-shadow: var(--shadow);
      padding: 24px 24px 22px;
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 20px;
      align-items: start;
    }
    .code-box {
      padding: 12px 18px;
      background: var(--frame);
      color: var(--bg);
      font-family: var(--mono);
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }
    .code-num {
      font-size: 2.5rem;
      font-weight: 800;
      line-height: 1;
      letter-spacing: -0.04em;
      color: var(--accent);
    }
    .code-sub {
      font-size: 0.65rem;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      opacity: 0.85;
    }
    .hero-main {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .eyebrow {
      font-family: var(--mono);
      font-size: 0.7rem;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--accent);
    }
    h1 {
      margin: 0;
      font-size: clamp(1.22rem, 2.4vw, 1.56rem);
      line-height: 1.3;
      letter-spacing: -0.015em;
    }
    .lead {
      margin: 0;
      font-size: 0.9rem;
      line-height: 1.65;
      color: var(--ink-soft);
    }
    .notice {
      margin-top: 4px;
      padding: 10px 12px;
      border: 1px solid var(--line-strong);
      border-left: 3px solid var(--accent);
      background: var(--bg-elev);
      font-size: 0.82rem;
      line-height: 1.55;
      color: var(--ink-soft);
    }
    .grid {
      display: grid;
      grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
      gap: 20px;
      align-items: start;
    }
    .panel {
      border: 2px solid var(--frame);
      background: var(--surface);
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-width: 0;
    }
    .panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--line);
    }
    .panel-title {
      margin: 0;
      font-size: 0.96rem;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .kv-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1px;
      background: var(--line);
      border: 1px solid var(--line-strong);
    }
    .kv-cell {
      background: var(--surface);
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .kv-cell.full { grid-column: 1 / -1; }
    .kv-lbl {
      font-family: var(--mono);
      font-size: 0.66rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--muted);
    }
    .kv-val {
      font-family: var(--mono);
      font-size: 0.84rem;
      font-weight: 700;
      color: var(--ink);
      word-break: break-all;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .kv-val.accent { color: var(--accent); }
    .field {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .field label {
      font-family: var(--mono);
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: var(--muted);
    }
    .input, .textarea {
      box-sizing: border-box;
      width: 100%;
      border: 1px solid var(--line-strong);
      border-radius: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--sans);
      font-size: 0.86rem;
      padding: 0 10px;
      transition: border-color 120ms ease;
    }
    .input {
      height: 36px;
      min-height: 36px;
    }
    .sw-dd {
      position: relative;
      width: 100%;
    }
    .sw-trigger {
      box-sizing: border-box;
      width: 100%;
      height: 36px;
      min-height: 36px;
      padding: 0 10px;
      border: 1px solid var(--line-strong);
      border-radius: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--sans);
      font-size: 0.86rem;
      line-height: 1.2;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      text-align: left;
      cursor: pointer;
      transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease;
    }
    .sw-trigger:hover {
      border-color: var(--accent);
      background: var(--bg-elev);
    }
    .sw-trigger:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
      border-color: var(--accent);
    }
    .sw-trigger[aria-expanded="true"] {
      border-color: var(--frame);
      background: var(--frame);
      color: var(--bg);
    }
    .sw-trigger[aria-expanded="true"] .btn-chev {
      transform: rotate(180deg);
    }
    .sw-trigger-val {
      min-width: 0;
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .sw-menu {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      right: 0;
      z-index: 35;
      border: 2px solid var(--frame);
      background: var(--surface);
      box-shadow: var(--shadow);
      padding: 4px 0;
    }
    .sw-menu[hidden] { display: none; }
    .sw-opt {
      width: 100%;
      box-sizing: border-box;
      border: 0;
      background: transparent;
      color: var(--ink);
      padding: 9px 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-family: var(--sans);
      font-size: 0.84rem;
      line-height: 1.35;
      text-align: left;
      cursor: pointer;
      transition: background-color 110ms ease, color 110ms ease;
    }
    .sw-opt:hover {
      background: var(--bg-elev);
    }
    .sw-opt.is-active {
      background: var(--frame);
      color: var(--bg);
      font-weight: 600;
    }
    .sw-opt-check {
      flex-shrink: 0;
      opacity: 0;
      color: var(--accent);
    }
    .sw-opt.is-active .sw-opt-check {
      opacity: 1;
    }
    .textarea {
      min-height: 92px;
      padding: 8px 10px;
      resize: vertical;
      line-height: 1.55;
    }
    .input:focus, .textarea:focus {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
      border-color: var(--accent);
    }
    .form-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .hint {
      font-size: 0.76rem;
      color: var(--muted);
      line-height: 1.5;
    }
    .status-box {
      padding: 12px 14px;
      border: 1px solid var(--line-strong);
      background: var(--bg-elev);
      font-size: 0.84rem;
      line-height: 1.6;
      display: none;
    }
    .status-box.is-show { display: block; }
    .status-box.is-ok { border-left: 3px solid var(--ok); }
    .status-box.is-err { border-left: 3px solid var(--danger); color: var(--danger); }
    .ticket {
      display: inline-block;
      margin-top: 4px;
      padding: 2px 8px;
      background: var(--frame);
      color: var(--bg);
      font-family: var(--mono);
      font-size: 0.8rem;
      font-weight: 700;
      letter-spacing: 0.06em;
    }
    .foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding-top: 12px;
      border-top: 1px solid var(--line);
      font-family: var(--mono);
      font-size: 0.72rem;
      color: var(--muted);
    }
    .foot a { color: var(--ink); text-decoration: none; border-bottom: 1px solid var(--line-strong); }
    .foot a:hover { color: var(--accent); border-bottom-color: var(--accent); }
    .hp { position: absolute; left: -9999px; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
    @media (max-width: 820px) {
      .hero { grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 18px; }
      .grid { grid-template-columns: minmax(0, 1fr); }
    }
    @media (max-width: 520px) {
      .wrap { padding: 18px 14px calc(32px + env(safe-area-inset-bottom)); }
      .topbar { padding: env(safe-area-inset-top) 14px 0; }
      .panel { padding: 16px; }
      .kv-grid { grid-template-columns: minmax(0, 1fr); }
      .brand-tag { display: none; }
    }
    @media (pointer: coarse) {
      .btn, .input, .sw-trigger { height: 38px; min-height: 38px; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-in">
      <div class="brand">
        <svg class="brand-mark" width="22" height="22" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M5 17.5L15 7.5H24.5L14.5 17.5H5Z" fill="currentColor" />
          <path d="M11.5 28.5L21.5 18.5H31L21 28.5H11.5Z" fill="currentColor" />
          <path d="M5 28.5L11.5 22V28.5H5Z" fill="currentColor" fill-opacity="0.34" />
          <rect x="25.5" y="7.5" width="5.5" height="5.5" fill="var(--accent, #FF4D00)" />
        </svg>
        <span id="brand-name">${safeSite}</span>
        <span class="brand-tag">HTTP 403</span>
      </div>
      <div class="tools">
        <div class="lang-dd" id="lang-dd">
          <button type="button" class="btn" id="btn-lang" aria-haspopup="menu" aria-expanded="false" aria-label="Language">
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true">
              <rect x="2" y="2" width="12" height="12" />
              <path d="M2 8h12M8 2v12M5 2.5v11M11 2.5v11" />
            </svg>
            <span id="lang-code">${esc(initShort)}</span>
            <svg class="btn-chev" width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true">
              <path d="M4 6l4 4 4-4" />
            </svg>
          </button>
          <div class="lang-menu" id="lang-menu" role="menu" hidden>
            <button type="button" class="lang-opt" role="menuitemradio" data-lang="auto" aria-checked="true">
              <span id="lang-auto-label">${esc(initDict.autoPrefix)}</span>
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
        <button type="button" class="btn" id="btn-theme" aria-label="Toggle theme">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true">
            <rect x="3" y="3" width="10" height="10" />
            <rect x="8" y="3" width="5" height="10" fill="currentColor" stroke="none" />
          </svg>
          <span data-i18n="theme">${esc(initDict.theme)}</span>
        </button>
      </div>
    </div>
  </header>

  <main class="wrap">
    <section class="hero" aria-labelledby="err-title">
      <div class="code-box">
        <span class="code-num">403</span>
        <span class="code-sub">FORBIDDEN</span>
      </div>
      <div class="hero-main">
        <span class="eyebrow" data-i18n="eyebrow">${esc(initDict.eyebrow)}</span>
        <h1 id="err-title" data-i18n="title">${esc(initDict.title)}</h1>
        <p class="lead" data-i18n="desc">${esc(initDict.desc)}</p>
        ${customNoticeZh || customNoticeEn ? `<div class="notice" id="custom-notice" data-zh="${esc(customNoticeZh)}" data-en="${esc(customNoticeEn)}">${esc(initCustomNotice)}</div>` : ''}
      </div>
    </section>

    <div class="grid">
      <section class="panel" aria-labelledby="diag-title">
        <div class="panel-head">
          <h2 class="panel-title" id="diag-title">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true">
              <rect x="2" y="2.2" width="12" height="4.4" />
              <rect x="2" y="9.4" width="12" height="4.4" />
              <path d="M4.5 4.4h1.6M4.5 11.6h1.6M9.5 4.4h2M9.5 11.6h2" />
            </svg>
            <span data-i18n="diagTitle">${esc(initDict.diagTitle)}</span>
          </h2>
          <button type="button" class="btn" id="btn-copy-all" data-i18n="copyAll">${esc(initDict.copyAll)}</button>
        </div>

        <div class="kv-grid">
          <div class="kv-cell full">
            <span class="kv-lbl" data-i18n="lblIp">${esc(initDict.lblIp)}</span>
            <div class="kv-val accent">
              <span>${esc(geo.ip || 'unknown')}</span>
              <button type="button" class="btn" style="height:26px;min-height:26px;padding:0 8px;font-size:0.68rem" id="btn-copy-ip" data-i18n="copy">${esc(initDict.copy)}</button>
            </div>
          </div>
          <div class="kv-cell">
            <span class="kv-lbl" data-i18n="lblCountry">${esc(initDict.lblCountry)}</span>
            <div class="kv-val" id="val-country" data-zh="${esc(regionLabelZh)}" data-en="${esc(regionLabelEn)}">${esc(initRegionLabel)}</div>
          </div>
          <div class="kv-cell">
            <span class="kv-lbl" data-i18n="lblLoc">${esc(initDict.lblLoc)}</span>
            <div class="kv-val">${esc(locStr)}</div>
          </div>
          <div class="kv-cell full">
            <span class="kv-lbl" data-i18n="lblIsp">${esc(initDict.lblIsp)}</span>
            <div class="kv-val">${esc(netStr)}</div>
          </div>
          <div class="kv-cell">
            <span class="kv-lbl" data-i18n="lblSource">${esc(initDict.lblSource)}</span>
            <div class="kv-val">${esc(geo.source || 'edge')}</div>
          </div>
          <div class="kv-cell">
            <span class="kv-lbl" data-i18n="lblTrace">${esc(initDict.lblTrace)}</span>
            <div class="kv-val">${esc(traceStr)}</div>
          </div>
          <div class="kv-cell">
            <span class="kv-lbl" data-i18n="lblPath">${esc(initDict.lblPath)}</span>
            <div class="kv-val">${esc(geo.path || '/')}</div>
          </div>
          <div class="kv-cell">
            <span class="kv-lbl" data-i18n="lblTime">${esc(initDict.lblTime)}</span>
            <div class="kv-val">${esc((geo.checkedAt || '').replace('T', ' ').slice(0, 19))}</div>
          </div>
        </div>

        <p class="hint" data-i18n="diagHint">${esc(initDict.diagHint)}</p>
      </section>

      <section class="panel" aria-labelledby="appeal-title">
        <div class="panel-head">
          <h2 class="panel-title" id="appeal-title">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true">
              <path d="M2 2.5h12v8.2H6.5L3 13.5v-2.8H2V2.5Z" />
              <path d="M5 5.8h6M5 8.2h3.8" />
            </svg>
            <span data-i18n="appealTitle">${esc(initDict.appealTitle)}</span>
          </h2>
        </div>

        <form id="appeal-form" style="display:flex;flex-direction:column;gap:12px">
          <input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" />

          <div class="field">
            <label for="btn-cat" id="lbl-cat" data-i18n="lblCat">${esc(initDict.lblCat)}</label>
            <input type="hidden" id="f-cat" name="category" value="false_positive" />
            <div class="sw-dd" id="cat-dd">
              <button type="button" class="sw-trigger" id="btn-cat" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="lbl-cat cat-val">
                <span class="sw-trigger-val" id="cat-val">${esc(initDict.optFalse)}</span>
                <svg class="btn-chev" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" aria-hidden="true">
                  <path d="M4 6l4 4 4-4" />
                </svg>
              </button>
              <div class="sw-menu" id="cat-menu" role="listbox" aria-labelledby="lbl-cat" hidden>
                <button type="button" class="sw-opt is-active" role="option" data-val="false_positive" data-key="optFalse" aria-selected="true">
                  <span data-i18n="optFalse">${esc(initDict.optFalse)}</span>
                  <svg class="sw-opt-check" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" /></svg>
                </button>
                <button type="button" class="sw-opt" role="option" data-val="proxy_exit" data-key="optProxy" aria-selected="false">
                  <span data-i18n="optProxy">${esc(initDict.optProxy)}</span>
                  <svg class="sw-opt-check" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" /></svg>
                </button>
                <button type="button" class="sw-opt" role="option" data-val="whitelist_request" data-key="optWhite" aria-selected="false">
                  <span data-i18n="optWhite">${esc(initDict.optWhite)}</span>
                  <svg class="sw-opt-check" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" /></svg>
                </button>
                <button type="button" class="sw-opt" role="option" data-val="other" data-key="optOther" aria-selected="false">
                  <span data-i18n="optOther">${esc(initDict.optOther)}</span>
                  <svg class="sw-opt-check" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" /></svg>
                </button>
              </div>
            </div>
          </div>

          <div class="field">
            <label for="f-email" data-i18n="lblEmail">${esc(initDict.lblEmail)}</label>
            <input id="f-email" name="email" type="email" maxlength="254" class="input" placeholder="you@example.com" />
          </div>

          <div class="field">
            <label for="f-msg" data-i18n="lblMsg">${esc(initDict.lblMsg)}</label>
            <textarea id="f-msg" name="message" class="textarea" required minlength="5" maxlength="1000" placeholder="${esc(initDict.msgPh)}"></textarea>
          </div>

          <div class="status-box" id="status-box" role="status" aria-live="polite"></div>

          <div class="form-foot">
            <span class="hint" data-i18n="autoAttach">${esc(initDict.autoAttach)}</span>
            <button type="submit" class="btn btn-primary" id="btn-submit" data-i18n="submit">${esc(initDict.submit)}</button>
          </div>
        </form>
      </section>
    </div>

    <footer class="foot">
      <span><span id="foot-brand">${safeSite}</span> · ACCESS GUARD${contactEmail ? ` · <a href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a>` : ''}</span>
      <span><a href="/admin/" data-i18n="adminEntry">${esc(initDict.adminEntry)}</a></span>
    </footer>
  </main>

  <script>
    (function () {
      var DIAG = ${diagPayload};
      var I18N = ${i18nPayload};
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

      function displayBrand(langCode) {
        var raw = String(DIAG.siteTitle || '').trim();
        var lower = raw.toLowerCase();
        var isDefault = !raw || raw === '山色' || lower === 'Shanse' || lower === 'shanse';
        if (!isDefault) return raw;
        return (langCode === 'zh' || langCode === 'zh-TW' || langCode === 'ja') ? '山色' : 'Shanse';
      }

      function formatCountry(langCode, bcp47) {
        var cc = String(DIAG.countryCode || '').trim().toUpperCase();
        if (!cc) return langCode === 'zh' ? '未知地区' : (langCode === 'zh-TW' ? '未知地區' : 'Unknown');
        if (langCode === 'zh' && DIAG.countryName) return DIAG.countryName + ' (' + cc + ')';
        var localized = '';
        try {
          if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
            localized = new Intl.DisplayNames([bcp47], { type: 'region' }).of(cc) || '';
          }
        } catch (e) {}
        var label = localized || DIAG.countryNameEn || DIAG.countryName || cc;
        return label + ' (' + cc + ')';
      }

      var pref = readSavedPref();
      var lang = pref === 'auto' ? detectBrowserLang() : pref;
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

      var btnCat = document.getElementById('btn-cat');
      var catMenu = document.getElementById('cat-menu');
      var catValEl = document.getElementById('cat-val');
      var catInput = document.getElementById('f-cat');
      var CAT_KEY_MAP = {
        false_positive: 'optFalse',
        proxy_exit: 'optProxy',
        whitelist_request: 'optWhite',
        other: 'optOther'
      };

      function setCatMenuOpen(open) {
        if (!catMenu || !btnCat) return;
        catMenu.hidden = !open;
        btnCat.setAttribute('aria-expanded', open ? 'true' : 'false');
      }

      function setCategoryValue(val) {
        var next = Object.prototype.hasOwnProperty.call(CAT_KEY_MAP, val) ? val : 'false_positive';
        if (catInput) catInput.value = next;
        var dict = I18N[lang] || I18N.en;
        var key = CAT_KEY_MAP[next];
        if (catValEl && dict[key]) catValEl.textContent = dict[key];
        if (catMenu) {
          var items = catMenu.querySelectorAll('.sw-opt');
          for (var c = 0; c < items.length; c++) {
            var active = items[c].getAttribute('data-val') === next;
            items[c].classList.toggle('is-active', active);
            items[c].setAttribute('aria-selected', active ? 'true' : 'false');
          }
        }
      }

      function applyLang(nextPref) {
        pref = nextPref;
        var detected = detectBrowserLang();
        lang = pref === 'auto' ? detected : pref;
        var dict = I18N[lang] || I18N.en;
        var brand = displayBrand(lang);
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
        document.title = '403 · ' + dict.pageTitle + ' · ' + brand;
        var bEl = document.getElementById('brand-name');
        if (bEl) bEl.textContent = brand;
        var fEl = document.getElementById('foot-brand');
        if (fEl) fEl.textContent = brand;
        if (langCodeEl) langCodeEl.textContent = SHORT_LABELS[lang] || lang.toUpperCase();
        if (btnLang) btnLang.setAttribute('aria-label', dict.langAria);
        if (autoLabelEl) {
          var detName = (I18N[detected] && I18N[detected].native) || detected;
          autoLabelEl.textContent = dict.autoPrefix + ' (' + detName + ')';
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
        var msgEl = document.getElementById('f-msg');
        if (msgEl) msgEl.placeholder = dict.msgPh;
        setCategoryValue(catInput ? catInput.value : 'false_positive');
        var vc = document.getElementById('val-country');
        if (vc) vc.textContent = formatCountry(lang, dict.bcp47);
        var cn = document.getElementById('custom-notice');
        if (cn) {
          var isZh = lang === 'zh' || lang === 'zh-TW';
          var txt = (isZh ? cn.getAttribute('data-zh') : cn.getAttribute('data-en')) || cn.getAttribute('data-zh') || cn.getAttribute('data-en') || '';
          cn.textContent = txt;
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
          var cdd = document.getElementById('cat-dd');
          if (cdd && !cdd.contains(e.target)) setCatMenuOpen(false);
        });
        document.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') {
            setMenuOpen(false);
            setCatMenuOpen(false);
          }
        });
      }

      if (btnCat && catMenu) {
        btnCat.addEventListener('click', function (e) {
          e.stopPropagation();
          setMenuOpen(false);
          setCatMenuOpen(catMenu.hidden);
        });
        catMenu.addEventListener('click', function (e) {
          var opt = e.target && e.target.closest ? e.target.closest('.sw-opt') : null;
          if (!opt) return;
          setCategoryValue(opt.getAttribute('data-val') || 'false_positive');
          setCatMenuOpen(false);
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

      function copyText(text, btn) {
        if (!navigator.clipboard) return;
        navigator.clipboard.writeText(text).then(function () {
          var orig = btn.textContent;
          btn.textContent = (I18N[lang] || I18N.en).copied;
          setTimeout(function () { btn.textContent = orig; }, 1600);
        }).catch(function () {});
      }

      document.getElementById('btn-copy-ip').addEventListener('click', function (e) {
        copyText(DIAG.ip || '', e.currentTarget);
      });

      document.getElementById('btn-copy-all').addEventListener('click', function (e) {
        var lines = [
          'Site: ' + displayBrand(lang),
          'IP: ' + (DIAG.ip || 'unknown'),
          'Country: ' + (DIAG.countryName || '') + ' (' + (DIAG.countryCode || '') + ')',
          'Location: ' + [DIAG.region, DIAG.city].filter(Boolean).join(' / '),
          'ISP/ASN: ' + [DIAG.asn, DIAG.isp].filter(Boolean).join(' · '),
          'Trace: ' + (DIAG.traceId || ''),
          'Path: ' + (DIAG.path || '/'),
          'Time: ' + (DIAG.checkedAt || '')
        ];
        copyText(lines.join('\\n'), e.currentTarget);
      });

      var form = document.getElementById('appeal-form');
      var statusBox = document.getElementById('status-box');
      var submitBtn = document.getElementById('btn-submit');

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var dict = I18N[lang] || I18N.en;
        var msg = (document.getElementById('f-msg').value || '').trim();
        var email = (document.getElementById('f-email').value || '').trim();
        var category = document.getElementById('f-cat').value || 'false_positive';
        var hp = form.querySelector('input[name="website"]').value || '';
        if (msg.length < 5) {
          statusBox.className = 'status-box is-show is-err';
          statusBox.textContent = dict.errInput;
          return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = dict.submitting;
        statusBox.className = 'status-box';

        fetch('/api/blog/geo/appeal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: category,
            email: email,
            message: msg,
            website: hp,
            appealToken: DIAG.appealToken || '',
            requestPath: DIAG.path || window.location.pathname
          })
        })
          .then(function (r) {
            return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, data: d }; });
          })
          .then(function (res) {
            if (res.ok && res.data && res.data.ticketNo) {
              statusBox.className = 'status-box is-show is-ok';
              statusBox.innerHTML = '';
              var p = document.createElement('div');
              p.textContent = dict.okMsg;
              var code = document.createElement('span');
              code.className = 'ticket';
              code.textContent = res.data.ticketNo;
              statusBox.appendChild(p);
              statusBox.appendChild(code);
              form.reset();
              setCategoryValue('false_positive');
            } else if (res.status === 429) {
              statusBox.className = 'status-box is-show is-err';
              statusBox.textContent = dict.errRate;
            } else {
              statusBox.className = 'status-box is-show is-err';
              statusBox.textContent = dict.errInput;
            }
          })
          .catch(function () {
            statusBox.className = 'status-box is-show is-err';
            statusBox.textContent = dict.errNet;
          })
          .finally(function () {
            submitBtn.disabled = false;
            submitBtn.textContent = (I18N[lang] || I18N.en).submit;
          });
      });
    })();
  </script>
</body>
</html>`;
}
