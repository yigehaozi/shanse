import type { Language } from './languages'

export type NotificationPrefSubkey =
  | 'forum_replies'
  | 'reply_quotes'
  | 'blog_comments'
  | 'watches'
  | 'reactions'
  | 'events'
  | 'thread_lifecycle'
  | 'content_moderation'
  | 'board_membership'
  | 'moderation_queue'
  | 'account_invites'
  | 'economy_rewards'
  | 'economy_honors'
  | 'thread_boosts'

export interface NotifPrefItemCopy {
  title: string
  desc: string
}

export interface NotifPrefsCopy {
  inappSubtitle: string
  emailSubtitle: string
  expandAll: string
  collapseAll: string
  enabledCount: (on: number, total: number) => string
  parentMutedHint: string
  boardWatchTip: string
  securityTitle: string
  securityDesc: string
  alwaysOnBadge: string
  groupDesc: {
    replies: string
    mentions: string
    governance: string
    economy: string
  }
  emailDesc: {
    replies: string
    mentions: string
    governance: string
  }
  subItems: Record<NotificationPrefSubkey, NotifPrefItemCopy>
}

const ZH: NotifPrefsCopy = {
  inappSubtitle: '总开关可一键启停整组站内提醒，展开后可按具体场景自由勾选。',
  emailSubtitle: '邮件推送会自动尊重上方已关闭的细粒度子项，避免重复打扰。',
  expandAll: '展开全部细项',
  collapseAll: '收起全部细项',
  enabledCount: (on, total) => `${on}/${total} 项开启`,
  parentMutedHint: '该分组总开关已关闭，子项提醒暂不生效。',
  boardWatchTip: '板块新帖提醒可在任意板块页顶部点击「新帖提醒」按钮按板块独立订阅。',
  securityTitle: '账号安全提醒',
  securityDesc: '修改密码、换绑邮箱、2FA 及通行密钥变动将始终通过站内通知送达，不可关闭。',
  alwaysOnBadge: '始终开启',
  groupDesc: {
    replies: '帖子回复、楼层引用、文章评论、关注动态、表态与活动报名',
    mentions: '当他人在论坛主题、回复或博客文章评论中 @提及你时发送提醒',
    governance: '版务状态变更、内容审核、板块身份权限、治理队列与账号变动',
    economy: '山石打赏、悬赏结算、付费解锁、荣誉勋章、头像框与主题加持',
  },
  emailDesc: {
    replies: '收到新的论坛回复、楼层引用、最佳答案或关注主题更新时发送邮件',
    mentions: '他人在论坛正文、回复或文章评论中 @提及你时发送邮件',
    governance: '帖子迁移、置顶、锁定、审核结果、举报与账号权限变更时发送邮件',
  },
  subItems: {
    forum_replies: {
      title: '帖子与楼中楼回复',
      desc: '主题新回复、楼中楼回复、最佳答案采纳与 @ai 助手回复',
    },
    reply_quotes: {
      title: '楼层被引用',
      desc: '其他成员在论坛回复中引用你的楼层发言',
    },
    blog_comments: {
      title: '博客文章评论回复',
      desc: '读者或作者回复了你在博客文章发表的评论',
    },
    watches: {
      title: '关注主题与板块新帖',
      desc: '已关注主题的新回复，以及已开启提醒的板块发布新主题',
    },
    reactions: {
      title: '点赞与表态认可',
      desc: '主题或回复收到社区赞许表态（同人同内容 24 小时防刷屏合并）',
    },
    events: {
      title: '活动报名动态',
      desc: '社区成员报名参加你发起的论坛活动主题',
    },
    thread_lifecycle: {
      title: '帖子迁移、置顶、锁定与精华',
      desc: '版主或管理员迁移板块、置顶/取消置顶、锁定/解锁或调整精华状态',
    },
    content_moderation: {
      title: '内容审核、编辑、隐藏与删除',
      desc: '帖子或回复被版主编辑、隐藏、恢复、删除，以及博客评论审核通过',
    },
    board_membership: {
      title: '板块成员资格与权限变动',
      desc: '入驻审批结果、版主/负责人任免、禁言封禁及权限恢复',
    },
    moderation_queue: {
      title: '待审队列、入驻申请与举报处理',
      desc: '新举报、举报处理结案、新入驻申请及触发审核的待审内容提醒',
    },
    account_invites: {
      title: '账号、UID 变更与邀请码激活',
      desc: '管理员指派 UID、调整站内角色、账号激活及专属邀请码被使用',
    },
    economy_rewards: {
      title: '打赏、悬赏与付费解锁收益',
      desc: '收到创作打赏、赢得问答悬赏或付费资源被他人解锁',
    },
    economy_honors: {
      title: '勋章、头像框里程碑与调账',
      desc: '解锁或获授荣誉勋章、获赠头像框、靓号入手及站长余额/勋章调整',
    },
    thread_boosts: {
      title: '帖子顶帖与高亮加持',
      desc: '版主或管理员为你的主题施加顶帖曝光或视觉高亮加成',
    },
  },
}

const ZH_TW: NotifPrefsCopy = {
  inappSubtitle: '總開關可一鍵啟停整組站內提醒，展開後可依具體情境自由勾選。',
  emailSubtitle: '郵件推送會自動尊重上方已關閉的細粒度子項，避免重複打擾。',
  expandAll: '展開全部細項',
  collapseAll: '收起全部細項',
  enabledCount: (on, total) => `${on}/${total} 項開啟`,
  parentMutedHint: '該分組總開關已關閉，子項提醒暫不生效。',
  boardWatchTip: '板塊新帖提醒可在任意板塊頁頂部點擊「新帖提醒」按鈕依板塊獨立訂閱。',
  securityTitle: '帳號安全提醒',
  securityDesc: '修改密碼、換綁信箱、2FA 及通行密鑰變動將始終透過站內通知送達，不可關閉。',
  alwaysOnBadge: '始終開啟',
  groupDesc: {
    replies: '貼文回覆、樓層引用、文章留言、關注動態、表態與活動報名',
    mentions: '當他人在論壇主題、回覆或部落格文章留言中 @提及你時發送提醒',
    governance: '版務狀態變更、內容審核、板塊身分權限、治理佇列與帳號變動',
    economy: '山石打賞、懸賞結算、付費解鎖、榮譽勳章、頭像框與主題加持',
  },
  emailDesc: {
    replies: '收到新的論壇回覆、樓層引用、最佳答案或關注主題更新時發送郵件',
    mentions: '他人在論壇內文、回覆或文章留言中 @提及你時發送郵件',
    governance: '貼文遷移、置頂、鎖定、審核結果、檢舉與帳號權限變更時發送郵件',
  },
  subItems: {
    forum_replies: {
      title: '貼文與樓中樓回覆',
      desc: '主題新回覆、樓中樓回覆、最佳答案採納與 @ai 助手回覆',
    },
    reply_quotes: {
      title: '樓層被引用',
      desc: '其他成員在論壇回覆中引用你的樓層發言',
    },
    blog_comments: {
      title: '部落格文章留言回覆',
      desc: '讀者或作者回覆了你在部落格文章發表的留言',
    },
    watches: {
      title: '關注主題與板塊新帖',
      desc: '已關注主題的新回覆，以及已開啟提醒的板塊發布新主題',
    },
    reactions: {
      title: '按讚與表態認可',
      desc: '主題或回覆收到社群讚許表態（同人同內容 24 小時防洗版合併）',
    },
    events: {
      title: '活動報名動態',
      desc: '社群成員報名參加你發起的論壇活動主題',
    },
    thread_lifecycle: {
      title: '貼文遷移、置頂、鎖定與精華',
      desc: '板主或管理員遷移板塊、置頂/取消置頂、鎖定/解鎖或調整精華狀態',
    },
    content_moderation: {
      title: '內容審核、編輯、隱藏與刪除',
      desc: '貼文或回覆被板主編輯、隱藏、恢復、刪除，以及文章留言審核通過',
    },
    board_membership: {
      title: '板塊成員資格與權限變動',
      desc: '入駐審批結果、板主/負責人任免、禁言封禁及權限恢復',
    },
    moderation_queue: {
      title: '待審佇列、入駐申請與檢舉處理',
      desc: '新檢舉、檢舉結案、新入駐申請及觸發審核的待審內容提醒',
    },
    account_invites: {
      title: '帳號、UID 變更與邀請碼啟用',
      desc: '管理員指派 UID、調整站內角色、帳號啟用及專屬邀請碼被使用',
    },
    economy_rewards: {
      title: '打賞、懸賞與付費解鎖收益',
      desc: '收到創作打賞、贏得問答懸賞或付費資源被他人解鎖',
    },
    economy_honors: {
      title: '勳章、頭像框里程碑與調帳',
      desc: '解鎖或獲授榮譽勳章、獲贈頭像框、靚號入手及站長餘額/勳章調整',
    },
    thread_boosts: {
      title: '貼文頂帖與高亮加持',
      desc: '板主或管理員為你的主題施加頂帖曝光或視覺高亮加成',
    },
  },
}

const EN: NotifPrefsCopy = {
  inappSubtitle: 'Use group switches to pause an entire category, or expand to fine-tune individual alerts.',
  emailSubtitle: 'Email delivery automatically respects any sub-categories you disable above.',
  expandAll: 'Expand all',
  collapseAll: 'Collapse all',
  enabledCount: (on, total) => `${on}/${total} on`,
  parentMutedHint: 'Group switch is off — sub-item alerts are paused.',
  boardWatchTip: 'New-thread alerts per board are toggled with the bell button at the top of each board.',
  securityTitle: 'Account Security Alerts',
  securityDesc: 'Password, email, 2FA, and passkey changes are always delivered in-app for account safety.',
  alwaysOnBadge: 'Always on',
  groupDesc: {
    replies: 'Thread replies, floor quotes, blog comments, followed updates, reactions, and event RSVPs',
    mentions: 'Alert me whenever someone @mentions me in forum posts, replies, or blog comments',
    governance: 'Moderation actions, review queue, board roles, reports, and account/UID changes',
    economy: 'Shanshi tips, bounties, paid unlocks, medals, avatar frames, and thread boosts',
  },
  emailDesc: {
    replies: 'Email me for new forum replies, quotes, accepted answers, or followed-thread updates',
    mentions: 'Email me when someone @mentions me in forum threads, replies, or blog comments',
    governance: 'Email me for thread moves, pins, locks, moderation decisions, reports, and account updates',
  },
  subItems: {
    forum_replies: {
      title: 'Forum & Nested Replies',
      desc: 'Thread replies, nested replies, accepted Q&A answers, and @ai responses',
    },
    reply_quotes: {
      title: 'Floor Quotes',
      desc: 'When another member quotes your reply in a discussion',
    },
    blog_comments: {
      title: 'Blog Comment Replies',
      desc: 'When a reader or author replies to your blog article comment',
    },
    watches: {
      title: 'Followed Threads & Board Alerts',
      desc: 'Replies on watched threads and new threads in boards with alerts enabled',
    },
    reactions: {
      title: 'Reactions & Likes',
      desc: 'Community reactions on your threads or replies (deduplicated per 24h)',
    },
    events: {
      title: 'Event RSVPs',
      desc: 'When members sign up to attend an event thread you created',
    },
    thread_lifecycle: {
      title: 'Move, Pin, Lock & Featured Changes',
      desc: 'When staff moves a thread between boards, pins/unpins, locks/unlocks, or updates featured status',
    },
    content_moderation: {
      title: 'Content Edits, Visibility & Approvals',
      desc: 'Staff edits, hides, restores, or deletes on your posts/replies, plus blog comment approvals',
    },
    board_membership: {
      title: 'Board Membership & Permissions',
      desc: 'Join approvals/rejections, moderator role changes, mutes/bans, and access restoration',
    },
    moderation_queue: {
      title: 'Review Queue, Applications & Reports',
      desc: 'New reports, report resolutions, join applications, and pending-review alerts',
    },
    account_invites: {
      title: 'Account, UID & Invite Redemptions',
      desc: 'Admin UID assignments, role/status updates, and members registering with your invite code',
    },
    economy_rewards: {
      title: 'Tips, Bounties & Resource Unlocks',
      desc: 'Incoming Shanshi tips, Q&A bounty payouts, and paid resource earnings',
    },
    economy_honors: {
      title: 'Medals, Frames & Balance Adjustments',
      desc: 'Achievement or granted medals, avatar frames, vanity UIDs, and admin adjustments',
    },
    thread_boosts: {
      title: 'Thread Bumps & Highlights',
      desc: 'When staff bumps or highlights one of your forum threads',
    },
  },
}

const JA: NotifPrefsCopy = {
  inappSubtitle: 'グループ単位で一括切替できるほか、展開して項目ごとに細かく設定できます。',
  emailSubtitle: 'メール通知は上記でオフにした詳細項目を自動的に反映します。',
  expandAll: 'すべて展開',
  collapseAll: 'すべて折りたたむ',
  enabledCount: (on, total) => `${on}/${total} 有効`,
  parentMutedHint: 'グループ設定がオフのため、子項目の通知は一時停止中です。',
  boardWatchTip: 'ボード別の新着通知は、各ボード上部の「新着通知」ボタンから個別に設定できます。',
  securityTitle: 'セキュリティ通知',
  securityDesc: 'パスワード・メール変更、2FA・パスキーの変更は安全保護のため常にアプリ内通知されます。',
  alwaysOnBadge: '常時オン',
  groupDesc: {
    replies: 'トピック返信、引用、記事コメント、フォロー更新、リアクション、イベント参加',
    mentions: 'フォーラム投稿・返信やブログ記事コメントで @メンションされた際に通知',
    governance: 'モデレーション変更、承認待ち、ボード権限、通報、アカウント・UID 更新',
    economy: '山石チップ、報奨金、有料解除、勲章・フレーム獲得、トピック強化',
  },
  emailDesc: {
    replies: '新しい返信、引用、ベストアンサー、フォロー中トピックの更新時にメール送信',
    mentions: 'フォーラムやブログコメントで @メンションされた際にメール送信',
    governance: 'トピック移動・固定・ロック、審査結果、通報、権限変更時にメール送信',
  },
  subItems: {
    forum_replies: {
      title: 'トピック・スレッド返信',
      desc: 'トピック返信、ネスト返信、ベストアンサー採用、@ai アシスタント返信',
    },
    reply_quotes: {
      title: '投稿の引用',
      desc: '他のメンバーがあなたの返信を引用したとき',
    },
    blog_comments: {
      title: '記事コメントへの返信',
      desc: 'ブログ記事へのあなたのコメントに返信がついたとき',
    },
    watches: {
      title: 'フォロー中トピック・ボード新着',
      desc: 'フォロー中トピックの返信と、通知オンにしたボードの新規トピック',
    },
    reactions: {
      title: 'リアクション・いいね',
      desc: '投稿や返信へのリアクション（同一相手・投稿は 24 時間重複抑制）',
    },
    events: {
      title: 'イベント参加申込',
      desc: '作成したイベントトピックに参加登録があったとき',
    },
    thread_lifecycle: {
      title: '移動・固定・ロック・精選の変更',
      desc: 'ボード移動、ピン留め／解除、ロック／解除、精選状態の変更',
    },
    content_moderation: {
      title: '編集・非表示・削除・コメント承認',
      desc: '運営による投稿の編集・非表示・復元・削除およびブログコメント承認',
    },
    board_membership: {
      title: 'ボード参加・権限の変更',
      desc: '参加審査結果、モデレーター任免、ミュート・制限および解除',
    },
    moderation_queue: {
      title: '承認待ち・参加申請・通報管理',
      desc: '新規通報、通報対応完了、参加申請、承認待ちコンテンツ通知',
    },
    account_invites: {
      title: 'アカウント・UID 変更・招待成立',
      desc: 'UID 付与、サイト権限変更、アカウント有効化、招待コード利用',
    },
    economy_rewards: {
      title: 'チップ・懸賞・有料解除収益',
      desc: '創作チップ受取、Q&A 懸賞獲得、有料リソース購入収益',
    },
    economy_honors: {
      title: '勲章・フレーム・管理者調整',
      desc: '勲章やフレームの獲得・付与、希少 UID、管理者による残高／勲章調整',
    },
    thread_boosts: {
      title: 'トピック上げ・ハイライト強化',
      desc: '運営によりトピックが上げまたはハイライト強化されたとき',
    },
  },
}

const KO: NotifPrefsCopy = {
  inappSubtitle: '그룹 스위치로 한 번에 켜고 끄거나, 펼쳐서 항목별로 세밀하게 선택할 수 있습니다.',
  emailSubtitle: '이메일 알림은 위에서 끈 세부 항목 설정을 자동으로 따릅니다.',
  expandAll: '모두 펼치기',
  collapseAll: '모두 접기',
  enabledCount: (on, total) => `${on}/${total} 켜짐`,
  parentMutedHint: '그룹 스위치가 꺼져 있어 하위 알림이 일시 중지되었습니다.',
  boardWatchTip: '게시판별 새 글 알림은 각 게시판 상단의 알림 버튼으로 개별 구독할 수 있습니다.',
  securityTitle: '계정 보안 알림',
  securityDesc: '비밀번호·이메일 변경, 2FA 및 패스키 변경은 계정 보호를 위해 항상 앱 내 알림으로 전송됩니다.',
  alwaysOnBadge: '항상 켜짐',
  groupDesc: {
    replies: '게시글 답글, 인용, 블로그 댓글, 팔로우 소식, 공감 및 이벤트 신청',
    mentions: '포럼 게시글·답글이나 블로그 댓글에서 @멘션될 때 알림 수신',
    governance: '게시글 이동·고정·잠금, 검토 대기열, 게시판 권한, 신고 및 계정 변경',
    economy: '산석 후원, 현상금, 유료 잠금 해제, 훈장·프레임 및 게시글 부스트',
  },
  emailDesc: {
    replies: '새 답글, 인용, 베스트 답변 또는 관심 게시글 업데이트 시 이메일 발송',
    mentions: '포럼이나 블로그 댓글에서 @멘션될 때 이메일 발송',
    governance: '게시글 이동·고정·잠금, 검토 결과, 신고 및 계정 변경 시 이메일 발송',
  },
  subItems: {
    forum_replies: {
      title: '게시글 및 대댓글 답글',
      desc: '게시글 답글, 대댓글, 채택된 답변 및 @ai 어시스턴트 응답',
    },
    reply_quotes: {
      title: '답글 인용',
      desc: '다른 회원이 내 답글을 인용하여 답변할 때',
    },
    blog_comments: {
      title: '블로그 댓글 답글',
      desc: '블로그 글에 남긴 내 댓글에 새 답글이 달릴 때',
    },
    watches: {
      title: '관심 글 및 게시판 새 글',
      desc: '팔로우한 글의 새 답글과 알림을 켠 게시판의 새 게시글',
    },
    reactions: {
      title: '좋아요 및 반응',
      desc: '내 게시글·답글에 대한 반응 (동일 사용자·대상 24시간 중복 방지)',
    },
    events: {
      title: '이벤트 참가 신청',
      desc: '내가 만든 이벤트 게시글에 회원이 참가 신청할 때',
    },
    thread_lifecycle: {
      title: '이동·고정·잠금·추천 변경',
      desc: '운영진의 게시판 이동, 고정/해제, 잠금/해제 및 추천 상태 변경',
    },
    content_moderation: {
      title: '콘텐츠 수정·숨김·삭제·승인',
      desc: '운영진의 게시글/답글 수정·숨김·복구·삭제 및 블로그 댓글 승인',
    },
    board_membership: {
      title: '게시판 가입 및 권한 변경',
      desc: '가입 승인/거절, 관리자 임면, 제한 및 권한 복구',
    },
    moderation_queue: {
      title: '검토 대기·가입 신청·신고 처리',
      desc: '신규 신고, 신고 처리 완료, 가입 신청 및 승인 대기 알림',
    },
    account_invites: {
      title: '계정·UID 변경 및 초대 사용',
      desc: '관리자 UID 지정, 역할 변경, 계정 활성화 및 초대 코드 등록',
    },
    economy_rewards: {
      title: '후원·현상금·유료 해제 수익',
      desc: '창작 후원 수신, Q&A 현상금 정산 및 유료 자료 잠금 해제 수익',
    },
    economy_honors: {
      title: '훈장·프레임 및 관리자 조정',
      desc: '훈장/아바타 프레임 획득 및 지급, 희귀 UID, 관리자 잔액·훈장 조정',
    },
    thread_boosts: {
      title: '게시글 끌어올림·강조 부스트',
      desc: '운영진이 내 게시글을 끌어올리거나 강조 표시할 때',
    },
  },
}

const RU: NotifPrefsCopy = {
  inappSubtitle: 'Управляйте целой группой или раскройте список для точной настройки каждого типа уведомлений.',
  emailSubtitle: 'Email-уведомления автоматически учитывают отключённые выше подкатегории.',
  expandAll: 'Развернуть все',
  collapseAll: 'Свернуть все',
  enabledCount: (on, total) => `${on}/${total} вкл.`,
  parentMutedHint: 'Группа отключена — вложенные уведомления временно приостановлены.',
  boardWatchTip: 'Уведомления о новых темах раздела включаются колокольчиком в шапке нужного раздела.',
  securityTitle: 'Уведомления безопасности',
  securityDesc: 'Смена пароля, email, 2FA и ключей доступа всегда доставляется внутри сайта для защиты аккаунта.',
  alwaysOnBadge: 'Всегда вкл.',
  groupDesc: {
    replies: 'Ответы, цитирование, комментарии блога, подписки, реакции и записи на события',
    mentions: 'Уведомлять при @упоминании в темах, ответах форума и комментариях блога',
    governance: 'Переносы, закрепления, модерация, очередь проверки, жалобы и изменения аккаунта',
    economy: 'Чаевые Shanshi, награды, платный доступ, медали, рамки и продвижение тем',
  },
  emailDesc: {
    replies: 'Письма о новых ответах, цитатах, принятых решениях и обновлениях подписок',
    mentions: 'Письма при @упоминании на форуме или в комментариях блога',
    governance: 'Письма о переносе, закреплении, блокировке, модерации и изменениях аккаунта',
  },
  subItems: {
    forum_replies: {
      title: 'Ответы в темах и ветках',
      desc: 'Ответы в теме, вложенные ответы, принятые решения и ответы @ai',
    },
    reply_quotes: {
      title: 'Цитирование сообщений',
      desc: 'Когда участник цитирует ваш ответ в обсуждении',
    },
    blog_comments: {
      title: 'Ответы на комментарии блога',
      desc: 'Когда читатель или автор отвечает на ваш комментарий к статье',
    },
    watches: {
      title: 'Отслеживаемые темы и разделы',
      desc: 'Новые ответы в отслеживаемых темах и новые темы в выбранных разделах',
    },
    reactions: {
      title: 'Реакции и лайки',
      desc: 'Отметки на ваши темы и ответы (дедупликация раз в 24 часа)',
    },
    events: {
      title: 'Записи на события',
      desc: 'Когда участники записываются на созданную вами встречу или событие',
    },
    thread_lifecycle: {
      title: 'Перенос, закрепление, блокировка и избранное',
      desc: 'Перенос между разделами, закрепление, закрытие и статус избранного',
    },
    content_moderation: {
      title: 'Правки, скрытие, удаление и одобрение',
      desc: 'Действия модераторов над вашими записями и одобрение комментариев блога',
    },
    board_membership: {
      title: 'Участие и права в разделах',
      desc: 'Решения по заявкам, смена ролей, ограничения и восстановление прав',
    },
    moderation_queue: {
      title: 'Очередь проверки, заявки и жалобы',
      desc: 'Новые жалобы, закрытие жалоб, заявки на вступление и материалы на проверке',
    },
    account_invites: {
      title: 'Аккаунт, UID и приглашения',
      desc: 'Назначение UID, смена роли/статуса и регистрация по вашему коду приглашения',
    },
    economy_rewards: {
      title: 'Чаевые, награды и платный доступ',
      desc: 'Полученные чаевые, выплаты за решения Q&A и разблокировка ваших материалов',
    },
    economy_honors: {
      title: 'Медали, рамки и корректировки',
      desc: 'Получение и выдача медалей, рамок аватара, редких UID и правки баланса',
    },
    thread_boosts: {
      title: 'Поднятие и выделение тем',
      desc: 'Когда модератор поднимает или визуально выделяет вашу тему',
    },
  },
}

const FR: NotifPrefsCopy = {
  inappSubtitle: 'Activez toute une catégorie ou dépliez-la pour choisir précisément chaque type d’alerte.',
  emailSubtitle: 'Les e-mails respectent automatiquement les sous-catégories désactivées ci-dessus.',
  expandAll: 'Tout déplier',
  collapseAll: 'Tout replier',
  enabledCount: (on, total) => `${on}/${total} actifs`,
  parentMutedHint: 'Catégorie désactivée — les sous-alertes sont suspendues.',
  boardWatchTip: 'Les alertes de nouveaux sujets se règlent section par section via la cloche en haut de chaque forum.',
  securityTitle: 'Alertes de sécurité du compte',
  securityDesc: 'Les changements de mot de passe, d’e-mail, 2FA ou clé d’accès restent toujours actifs dans l’application.',
  alwaysOnBadge: 'Toujours actif',
  groupDesc: {
    replies: 'Réponses, citations, commentaires d’articles, suivis, réactions et inscriptions',
    mentions: 'M’alerter lors d’une @mention sur le forum ou dans les commentaires du blog',
    governance: 'Déplacements, épinglages, modération, file de validation, signalements et compte',
    economy: 'Pourboires Shanshi, primes, déblocages, médailles, cadres et mises en avant',
  },
  emailDesc: {
    replies: 'E-mail pour les nouvelles réponses, citations, solutions acceptées et sujets suivis',
    mentions: 'E-mail lorsqu’un membre vous @mentionne sur le forum ou le blog',
    governance: 'E-mail lors d’un déplacement, épinglage, verrouillage, modération ou mise à jour du compte',
  },
  subItems: {
    forum_replies: {
      title: 'Réponses de sujets et fils',
      desc: 'Réponses au sujet, sous-réponses, solutions acceptées et réponses @ai',
    },
    reply_quotes: {
      title: 'Citations de message',
      desc: 'Lorsqu’un membre cite votre réponse dans une discussion',
    },
    blog_comments: {
      title: 'Réponses aux commentaires du blog',
      desc: 'Lorsqu’un lecteur ou l’auteur répond à votre commentaire d’article',
    },
    watches: {
      title: 'Sujets suivis et nouveaux sujets',
      desc: 'Nouvelles réponses suivies et nouveaux sujets des forums avec alerte active',
    },
    reactions: {
      title: 'Réactions et mentions J’aime',
      desc: 'Réactions sur vos sujets ou réponses (regroupées par 24 h)',
    },
    events: {
      title: 'Inscriptions aux événements',
      desc: 'Lorsqu’un membre s’inscrit à un événement que vous organisez',
    },
    thread_lifecycle: {
      title: 'Déplacement, épinglage, verrouillage et sélection',
      desc: 'Déplacement de section, épinglage, verrouillage ou changement de mise en avant',
    },
    content_moderation: {
      title: 'Éditions, visibilité et validations',
      desc: 'Modifications, masquages, restaurations ou suppressions, et validation de commentaires',
    },
    board_membership: {
      title: 'Adhésion et rôles de section',
      desc: 'Validation d’adhésion, changement de rôle, restrictions et rétablissement d’accès',
    },
    moderation_queue: {
      title: 'File de modération, demandes et signalements',
      desc: 'Nouveaux signalements, résolutions, demandes d’accès et contenus en attente',
    },
    account_invites: {
      title: 'Compte, UID et invitations utilisées',
      desc: 'Attribution d’UID, changement de rôle/statut et inscription via votre code d’invitation',
    },
    economy_rewards: {
      title: 'Pourboires, primes et déblocages',
      desc: 'Pourboires reçus, primes Q&R remportées et revenus de ressources payantes',
    },
    economy_honors: {
      title: 'Médailles, cadres et ajustements',
      desc: 'Médailles et cadres obtenus, UID rares et ajustements effectués par l’administration',
    },
    thread_boosts: {
      title: 'Remontées et surbrillances de sujets',
      desc: 'Lorsqu’un modérateur remonte ou met en surbrillance l’un de vos sujets',
    },
  },
}

const DE: NotifPrefsCopy = {
  inappSubtitle: 'Schalte ganze Gruppen um oder klappe sie aus, um einzelne Benachrichtigungen fein abzustimmen.',
  emailSubtitle: 'E-Mail-Benachrichtigungen berücksichtigen automatisch die oben deaktivierten Unterpunkte.',
  expandAll: 'Alle ausklappen',
  collapseAll: 'Alle einklappen',
  enabledCount: (on, total) => `${on}/${total} aktiv`,
  parentMutedHint: 'Gruppenschalter ist aus — Unterbenachrichtigungen sind pausiert.',
  boardWatchTip: 'Benachrichtigungen für neue Themen lassen sich pro Forum über die Glocke oben aktivieren.',
  securityTitle: 'Kontosicherheitshinweise',
  securityDesc: 'Änderungen an Passwort, E-Mail, 2FA und Passkeys werden zum Schutz immer in der App zugestellt.',
  alwaysOnBadge: 'Immer aktiv',
  groupDesc: {
    replies: 'Antworten, Zitate, Blog-Kommentare, gefolgte Inhalte, Reaktionen und Event-Zusagen',
    mentions: 'Hinweis bei @Erwähnungen in Forum-Beiträgen, Antworten oder Blog-Kommentaren',
    governance: 'Verschieben, Anpinnen, Moderation, Prüfliste, Meldungen und Kontohinweise',
    economy: 'Shanshi-Trinkgelder, Prämien, Freischaltungen, Medaillen, Rahmen und Hervorhebungen',
  },
  emailDesc: {
    replies: 'E-Mail bei neuen Antworten, Zitaten, akzeptierten Lösungen oder gefolgten Themen',
    mentions: 'E-Mail, wenn dich jemand im Forum oder in Blog-Kommentaren @erwähnt',
    governance: 'E-Mail bei Themen-Verschiebung, Anpinnen, Sperre, Moderation oder Kontoänderungen',
  },
  subItems: {
    forum_replies: {
      title: 'Themen- & Antwort-Threads',
      desc: 'Antworten im Thema, Unterantworten, akzeptierte Lösungen und @ai-Antworten',
    },
    reply_quotes: {
      title: 'Beitragszitate',
      desc: 'Wenn ein Mitglied deine Antwort in einer Diskussion zitiert',
    },
    blog_comments: {
      title: 'Antworten auf Blog-Kommentare',
      desc: 'Wenn Leser oder Autor auf deinen Artikelkommentar antworten',
    },
    watches: {
      title: 'Gefolgte Themen & Foren-Neuheiten',
      desc: 'Antworten in beobachteten Themen sowie neue Themen in abonnierten Foren',
    },
    reactions: {
      title: 'Reaktionen & Likes',
      desc: 'Reaktionen auf deine Themen oder Antworten (24-Std.-Schutz gegen Spam)',
    },
    events: {
      title: 'Event-Anmeldungen',
      desc: 'Wenn Mitglieder sich für ein von dir erstelltes Event anmelden',
    },
    thread_lifecycle: {
      title: 'Verschieben, Anpinnen, Sperren & Empfehlungen',
      desc: 'Verschieben in ein anderes Forum, Anpinnen, Sperren oder Empfehlungsstatus',
    },
    content_moderation: {
      title: 'Bearbeitung, Sichtbarkeit & Freigaben',
      desc: 'Änderungen, Ausblenden, Wiederherstellen/Löschen sowie freigegebene Blog-Kommentare',
    },
    board_membership: {
      title: 'Foren-Mitgliedschaft & Rechte',
      desc: 'Beitrittsentscheidungen, Moderatorenrollen, Einschränkungen und Wiederherstellung',
    },
    moderation_queue: {
      title: 'Prüfliste, Anträge & Meldungen',
      desc: 'Neue Meldungen, Abschlussmeldungen, Beitrittsanträge und Prüfinhalte',
    },
    account_invites: {
      title: 'Konto, UID & eingelöste Einladungen',
      desc: 'UID-Zuweisungen, Rollen-/Statusänderungen und Registrierungen über deinen Code',
    },
    economy_rewards: {
      title: 'Trinkgelder, Prämien & Freischaltungen',
      desc: 'Erhaltene Trinkgelder, Q&A-Prämien und Einnahmen aus kostenpflichtigen Ressourcen',
    },
    economy_honors: {
      title: 'Medaillen, Rahmen & Anpassungen',
      desc: 'Freigeschaltete/verliehene Medaillen, Avatar-Rahmen, Wunsch-UIDs und Admin-Anpassungen',
    },
    thread_boosts: {
      title: 'Themen-Push & Hervorhebung',
      desc: 'Wenn Moderatoren dein Thema nach oben holen oder visuell hervorheben',
    },
  },
}

const ES: NotifPrefsCopy = {
  inappSubtitle: 'Activa o pausa grupos completos, o despliégalos para elegir cada tipo de aviso con precisión.',
  emailSubtitle: 'Los correos respetan automáticamente las subcategorías desactivadas arriba.',
  expandAll: 'Expandir todo',
  collapseAll: 'Contraer todo',
  enabledCount: (on, total) => `${on}/${total} activos`,
  parentMutedHint: 'El interruptor del grupo está apagado; los avisos secundarios están pausados.',
  boardWatchTip: 'Las alertas de nuevos temas por sección se activan con la campana en la cabecera de cada foro.',
  securityTitle: 'Alertas de seguridad de cuenta',
  securityDesc: 'Los cambios de contraseña, correo, 2FA y llaves de acceso siempre se notifican en la app.',
  alwaysOnBadge: 'Siempre activo',
  groupDesc: {
    replies: 'Respuestas, citas, comentarios del blog, seguimientos, reacciones e inscripciones',
    mentions: 'Avisarme cuando alguien me @mencione en el foro o en comentarios del blog',
    governance: 'Traslados, fijados, moderación, cola de revisión, reportes y avisos de cuenta',
    economy: 'Propinas Shanshi, recompensas, desbloqueos, medallas, marcos e impulsos de temas',
  },
  emailDesc: {
    replies: 'Correo ante nuevas respuestas, citas, soluciones aceptadas o temas seguidos',
    mentions: 'Correo cuando alguien te @menciona en temas, respuestas o comentarios del blog',
    governance: 'Correo ante traslados, fijados, bloqueos, moderación, reportes o cambios de cuenta',
  },
  subItems: {
    forum_replies: {
      title: 'Respuestas en temas e hilos',
      desc: 'Respuestas de tema, respuestas anidadas, soluciones aceptadas y respuestas @ai',
    },
    reply_quotes: {
      title: 'Citas de mensajes',
      desc: 'Cuando otro miembro cita tu respuesta en una conversación',
    },
    blog_comments: {
      title: 'Respuestas en comentarios del blog',
      desc: 'Cuando un lector o autor responde a tu comentario en un artículo',
    },
    watches: {
      title: 'Temas seguidos y nuevos temas',
      desc: 'Respuestas en temas seguidos y nuevos temas en foros con alerta activa',
    },
    reactions: {
      title: 'Reacciones y me gusta',
      desc: 'Reacciones a tus temas o respuestas (agrupadas cada 24 h contra spam)',
    },
    events: {
      title: 'Inscripciones a eventos',
      desc: 'Cuando miembros confirman asistencia a un evento que creaste',
    },
    thread_lifecycle: {
      title: 'Traslado, fijado, bloqueo y destacados',
      desc: 'Cambios de sección, fijado/desfijado, bloqueo/desbloqueo y estado destacado',
    },
    content_moderation: {
      title: 'Edición, visibilidad y aprobaciones',
      desc: 'Edición, ocultación, restauración o borrado de contenido y aprobación de comentarios',
    },
    board_membership: {
      title: 'Membresía y permisos de sección',
      desc: 'Solicitudes resueltas, cambios de rol, restricciones y restablecimiento de acceso',
    },
    moderation_queue: {
      title: 'Cola de revisión, solicitudes y reportes',
      desc: 'Nuevos reportes, resoluciones, solicitudes de ingreso y contenido pendiente',
    },
    account_invites: {
      title: 'Cuenta, UID e invitaciones usadas',
      desc: 'Asignación de UID, cambio de rol/estado y registros con tu código de invitación',
    },
    economy_rewards: {
      title: 'Propinas, recompensas y desbloqueos',
      desc: 'Propinas recibidas, recompensas Q&A ganadas e ingresos por recursos de pago',
    },
    economy_honors: {
      title: 'Medallas, marcos y ajustes',
      desc: 'Medallas o marcos otorgados, UID especiales y ajustes del administrador',
    },
    thread_boosts: {
      title: 'Impulsos y destacados de temas',
      desc: 'Cuando moderación impulsa o resalta visualmente uno de tus temas',
    },
  },
}

const PT: NotifPrefsCopy = {
  inappSubtitle: 'Ative ou pause grupos inteiros, ou expanda para ajustar cada tipo de alerta individualmente.',
  emailSubtitle: 'Os e-mails respeitam automaticamente as subcategorias desativadas acima.',
  expandAll: 'Expandir tudo',
  collapseAll: 'Recolher tudo',
  enabledCount: (on, total) => `${on}/${total} ativos`,
  parentMutedHint: 'O interruptor do grupo está desligado — os alertas internos estão pausados.',
  boardWatchTip: 'Alertas de novos tópicos por seção são configurados pelo sino no topo de cada fórum.',
  securityTitle: 'Alertas de segurança da conta',
  securityDesc: 'Alterações de senha, e-mail, 2FA e chaves de acesso são sempre entregues no app por segurança.',
  alwaysOnBadge: 'Sempre ativo',
  groupDesc: {
    replies: 'Respostas, citações, comentários do blog, acompanhamentos, reações e inscrições',
    mentions: 'Avisar sempre que alguém me @mencionar no fórum ou nos comentários do blog',
    governance: 'Movimentações, fixações, moderação, fila de revisão, denúncias e avisos da conta',
    economy: 'Gorjetas Shanshi, recompensas, desbloqueios, medalhas, molduras e impulsos',
  },
  emailDesc: {
    replies: 'E-mail para novas respostas, citações, soluções aceitas ou tópicos acompanhados',
    mentions: 'E-mail quando alguém @mencionar você no fórum ou em comentários do blog',
    governance: 'E-mail para movimentação, fixação, bloqueio, moderação, denúncias ou conta',
  },
  subItems: {
    forum_replies: {
      title: 'Respostas em tópicos e fios',
      desc: 'Respostas no tópico, sub-respostas, soluções aceitas e respostas @ai',
    },
    reply_quotes: {
      title: 'Citações de mensagens',
      desc: 'Quando outro membro cita sua resposta em uma discussão',
    },
    blog_comments: {
      title: 'Respostas em comentários do blog',
      desc: 'Quando um leitor ou autor responde ao seu comentário em um artigo',
    },
    watches: {
      title: 'Tópicos acompanhados e novos tópicos',
      desc: 'Respostas em tópicos seguidos e novos tópicos em fóruns com alerta ativo',
    },
    reactions: {
      title: 'Reações e curtidas',
      desc: 'Reações em seus tópicos ou respostas (agrupadas a cada 24 h)',
    },
    events: {
      title: 'Inscrições em eventos',
      desc: 'Quando membros confirmam presença em um evento criado por você',
    },
    thread_lifecycle: {
      title: 'Movimentação, fixação, bloqueio e destaque',
      desc: 'Mudança de seção, fixação, bloqueio/desbloqueio ou alteração de destaque',
    },
    content_moderation: {
      title: 'Edições, visibilidade e aprovações',
      desc: 'Edição, ocultação, restauração ou remoção de conteúdo e aprovação de comentários',
    },
    board_membership: {
      title: 'Participação e permissões de seção',
      desc: 'Aprovações de entrada, mudança de cargo, restrições e restauração de acesso',
    },
    moderation_queue: {
      title: 'Fila de revisão, solicitações e denúncias',
      desc: 'Novas denúncias, resoluções, pedidos de entrada e conteúdo pendente',
    },
    account_invites: {
      title: 'Conta, UID e convites utilizados',
      desc: 'Atribuição de UID, mudança de cargo/status e cadastros com seu código de convite',
    },
    economy_rewards: {
      title: 'Gorjetas, recompensas e desbloqueios',
      desc: 'Gorjetas recebidas, prêmios de Q&A e receita de recursos pagos',
    },
    economy_honors: {
      title: 'Medalhas, molduras e ajustes',
      desc: 'Medalhas ou molduras conquistadas/concedidas, UIDs raros e ajustes administrativos',
    },
    thread_boosts: {
      title: 'Impulsos e destaques de tópicos',
      desc: 'Quando a moderação impulsiona ou destaca visualmente um de seus tópicos',
    },
  },
}

const MAP: Record<Language, NotifPrefsCopy> = {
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

export function getNotifPrefsCopy(lang: Language): NotifPrefsCopy {
  return MAP[lang] || EN
}
