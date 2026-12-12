import type { BlogBootstrap } from '../blog/types'
import { CoinLevelBadge } from '../economy/CoinLevelBadge'
import type { Language } from '../utils/constants'
import { DEFAULT_LEVEL_TITLES_I18N } from '../utils/i18n-economy-extra'

interface LiveRuleLabels {
  liveBadge: string
  earnCaption: (tz: string, cap: number, sym: string) => string
  earnHeaders: [string, string, string]
  earnRows: {
    register: [string, string]
    checkin1: [string, string]
    checkin3: [string, string]
    checkin7: [string, string]
    comment: [string, (min: number, daily: number, perPost: number) => string]
    thread: [string, (min: number, daily: number) => string]
    reply: [string, (min: number, daily: number, perThread: number) => string]
    replyRecv: [string, (cap: number) => string]
    reactRecv: [string, (cap: number) => string]
    qaAccept: [string, string]
    featured: [string, string]
    guestbook: [string, (weekly: number) => string]
    invite: [string, (inviter: number, invitee: number, sym: string) => string]
  }
  levelCaption: (count: number, sym: string) => string
  levelHeaders: [string, string, string, string, string, string]
  levelNoDiscount: string
  levelFreeMakeups: (n: number) => string
  sinksCaption: (sym: string) => string
  sinksHeaders: [string, string, string]
  sinksRows: {
    makeup: [string, (monthly: number) => string]
    bump: [string, (cdHours: number) => string]
    highlight: [string, (h24: number, sym: string) => string]
    customSeal: [string, (rename: number, minC: number, maxC: number, sym: string) => string]
    inviteQuota: [string, (monthly: number) => string]
    circleQuota: [string, (monthly: number) => string]
    renameUser: [string, (cdDays: number) => string]
    resourceUnlock: [string, (share: number, burn: number) => string]
    tip: [string, string]
    bounty: [string, string]
    uidMarket: [string, (minLv: number, cdDays: number) => string]
  }
  arcadeCaption: (sym: string) => string
  arcadeHeaders: [string, string, string, string]
  arcadeRows: {
    quarry: [string, (pity: number) => string]
    codebreaker: [string, (steps: number, s1: number, s4: number, s5: number, s6: number, sym: string) => string]
    mines: [string, (mines: string, edge: number, maxX: number) => string]
    wheel: [string, string]
    blackjack: [string, (bjMult: number) => string]
    hilo: [string, (skips: number, edge: number, maxX: number) => string]
  }
  perDay: (n: number) => string
  uidPoolLabel: string
}

const LIVE_LABELS: Record<Language, LiveRuleLabels> = {
  zh: {
    liveBadge: '实时同步配置',
    earnCaption: (tz, cap, sym) => `实时规则 · 结算时区 ${tz} · LV.1 基础日上限 ${cap} ${sym}（随 30 级境界提升至 550 ${sym}）`,
    earnHeaders: ['获取渠道', '标准奖励', '触发条件与防刷上限'],
    earnRows: {
      register: ['新成员注册激活', '一次性发放（需完成注册勾选与激活）'],
      checkin1: ['每日签到（连续第 1–2 天）', '每日 1 次，按结算时区 00:00 换日'],
      checkin3: ['每日签到（连续第 3–6 天）', '每日 1 次，断签重置连续天数'],
      checkin7: ['每日签到（连续第 7 天满勤）', '每 7 日循环结算一次额外高额奖励'],
      comment: ['发表博客文章评论', (m, d, p) => `正文不少于 ${m} 字；每日最多 ${d} 次，单篇最多 ${p} 次`],
      thread: ['论坛发起新主题', (m, d) => `正文不少于 ${m} 字；每日最多 ${d} 次`],
      reply: ['论坛发表楼层回复', (m, d, p) => `正文不少于 ${m} 字；每日最多 ${d} 次，单帖最多 ${p} 次`],
      replyRecv: ['话题/内容获他人有效回复', (c) => `单帖累计最多触发 ${c} 次，自回不计`],
      reactRecv: ['内容获赞同或正向表态', (c) => `每日累计最多触发 ${c} 次，自赞不计`],
      qaAccept: ['悬赏问答获采纳为最佳答案', '额外叠加发起人锁定悬赏，系统奖不占日常产出上限'],
      featured: ['论坛主题入选精华 / 精选', '由版主或管理员加精触发，取消加精不重复发奖'],
      guestbook: ['留言墙留下真诚寄语', (w) => `每自然周最多计奖 ${w} 次`],
      invite: ['成员邀请好友注册激活', (ir, ie, s) => `受邀人完成激活后：邀请人 +${ir} ${s}，受邀人 +${ie} ${s}`],
    },
    levelCaption: (count, sym) => `完整 ${count} 级成长境界阶梯 · 累计获得山石达标后可消耗对应 ${sym} 铸印晋阶`,
    levelHeaders: ['境界徽章', '累计产出门槛', '晋阶铸印费', '每日产出上限', '市集折扣', '单笔打赏 / 月免补签'],
    levelNoDiscount: '原价',
    levelFreeMakeups: (n) => (n > 0 ? `免补签 ${n} 次/月` : '标准补签'),
    sinksCaption: (sym) => `山石（${sym}）核心消耗、权益兑换与创作者分成明细`,
    sinksHeaders: ['功能与权益项', '标准额度 / 费用', '生效周期、冷却与防通胀说明'],
    sinksRows: {
      makeup: ['断签补签', (m) => `每月最多补签 ${m} 次；高阶境界附带每月免费补签额度`],
      bump: ['擦亮顶帖（话题重回顶部）', (h) => `同一话题冷却 ${h} 小时，也可使用市集擦亮顶帖券抵扣`],
      highlight: ['朱砂高亮卡（话题醒目标注）', (h, s) => `标准 24h 为 ${h} ${s}；市集另售 72h / 7 天长明卡，违规下架不退`],
      customSeal: ['定制瑞士方印', (r, minC, maxC, s) => `LV.2 起解锁，${minC}–${maxC} 字符；后续改字 ${r} ${s}/次`],
      inviteQuota: ['兑换成员邀请名额 +1', (m) => `每月最多兑换 ${m} 次；名额纳入个人邀请配额池`],
      circleQuota: ['兑换自建板块额度 +1', (m) => `每月最多兑换 ${m} 次；建版仍须遵守板块命名与治理规范`],
      renameUser: ['修改登录用户名', (d) => `冷却期 ${d} 天；改名后旧用户名释放规则按保留词校验，支持重置卡`],
      resourceUnlock: ['付费资源帖解锁', (sh, b) => `创作者实得 ${sh}%，剩余 ${b}% 销毁用于全站防通胀`],
      tip: ['成员赞赏 / 打赏作者', '即时到账且不可撤回，严禁利用打赏在关联小号间转移山石'],
      bounty: ['悬赏问答锁定', '发布或追加时原子锁定；采纳最佳回复后即时划转答主'],
      uidMarket: ['靓号阁换号', (lv, cd) => `LV.${lv} 起可参与，换号冷却 ${cd} 天；涵盖 11 类靓号规则与自选号池`],
    },
    arcadeCaption: (sym) => `山石游艺（/arcade）六款全服务端验真玩法参数与防通胀上限（单位：${sym}）`,
    arcadeHeaders: ['游艺项目', '单局投入', '每日局数上限', '核心机制、倍率与保底说明'],
    arcadeRows: {
      quarry: ['采石盲盒（Quarry）', (p) => `8 档原矿/道具/稀有勋章奖池；连续 ${p} 抽必出稀有或传说硬保底`],
      codebreaker: ['密码破译（Codebreaker）', (st, s1, s4, s5, s6, s) => `${st} 步内破译 4 位无重复数字：1–3 步 +${s1} / 4 步 +${s4} / 5 步 +${s5} / 6 步 +${s6} ${s}`],
      mines: ['山石探矿（Mines）', (ms, e, mx) => `5×5 矿区可选 ${ms} 雷；每翻安全格倍增，可随时安全撤离；边际 ${e}% · 上限 ${mx}×`],
      wheel: ['幸运大转盘（Wheel）', '12 枚工业刻度扇区，覆盖 0× 至 10× 倍率（默认理论返还率约 94.1%）'],
      blackjack: ['二十一点（Blackjack）', (bj) => `标准 21 点对局，支持要牌/停牌/加倍；天然 21 点按 ${bj}× 结算`],
      hilo: ['高低牌链（Hi-Lo Cascade）', (sk, e, mx) => `连续预测下张牌高低，每局 ${sk} 次免费换牌；边际 ${e}% · 上限 ${mx}×`],
    },
    perDay: (n) => `${n} 局 / 日`,
    uidPoolLabel: '11 类规则自选池',
  },
  'zh-TW': {
    liveBadge: '即時同步設定',
    earnCaption: (tz, cap, sym) => `即時規則 · 結算時區 ${tz} · LV.1 基礎日上限 ${cap} ${sym}（隨 30 級境界提升至 550 ${sym}）`,
    earnHeaders: ['獲取管道', '標準獎勵', '觸發條件與防刷上限'],
    earnRows: {
      register: ['新成員註冊啟用', '一次性發放（須完成註冊勾選與啟用）'],
      checkin1: ['每日簽到（連續第 1–2 天）', '每日 1 次，按結算時區 00:00 換日'],
      checkin3: ['每日簽到（連續第 3–6 天）', '每日 1 次，斷簽重設連續天數'],
      checkin7: ['每日簽到（連續第 7 天滿勤）', '每 7 日循環結算一次額外高額獎勵'],
      comment: ['發表部落格文章評論', (m, d, p) => `正文不少於 ${m} 字；每日最多 ${d} 次，單篇最多 ${p} 次`],
      thread: ['論壇發起新主題', (m, d) => `正文不少於 ${m} 字；每日最多 ${d} 次`],
      reply: ['論壇發表樓層回覆', (m, d, p) => `正文不少於 ${m} 字；每日最多 ${d} 次，單帖最多 ${p} 次`],
      replyRecv: ['話題/內容獲他人有效回覆', (c) => `單帖累計最多觸發 ${c} 次，自回不計`],
      reactRecv: ['內容獲讚同或正向表態', (c) => `每日累計最多觸發 ${c} 次，自讚不計`],
      qaAccept: ['懸賞問答獲採納為最佳答案', '額外疊加發起人鎖定懸賞，系統獎不佔日常產出上限'],
      featured: ['論壇主題入選精華 / 精選', '由版主或管理員加精觸發，取消加精不重複發獎'],
      guestbook: ['留言牆留下真誠寄語', (w) => `每自然週最多計獎 ${w} 次`],
      invite: ['成員邀請好友註冊啟用', (ir, ie, s) => `受邀人完成啟用後：邀請人 +${ir} ${s}，受邀人 +${ie} ${s}`],
    },
    levelCaption: (count, sym) => `完整 ${count} 級成長境界階梯 · 累計獲得山石達標後可消耗對應 ${sym} 鑄印晉階`,
    levelHeaders: ['境界徽章', '累計產出門檻', '晉階鑄印費', '每日產出上限', '市集折扣', '單筆打賞 / 月免補簽'],
    levelNoDiscount: '原價',
    levelFreeMakeups: (n) => (n > 0 ? `免補簽 ${n} 次/月` : '標準補簽'),
    sinksCaption: (sym) => `山石（${sym}）核心消耗、權益兌換與創作者分成明細`,
    sinksHeaders: ['功能與權益項', '標準額度 / 費用', '生效週期、冷卻與防通膨說明'],
    sinksRows: {
      makeup: ['斷簽補簽', (m) => `每月最多補簽 ${m} 次；高階境界附帶每月免費補簽額度`],
      bump: ['擦亮頂帖（話題重回頂部）', (h) => `同一話題冷卻 ${h} 小時，也可使用市集擦亮頂帖券折抵`],
      highlight: ['硃砂高亮卡（話題醒目標註）', (h, s) => `標準 24h 為 ${h} ${s}；市集另售 72h / 7 天長明卡，違規下架不退`],
      customSeal: ['訂製瑞士方印', (r, minC, maxC, s) => `LV.2 起解鎖，${minC}–${maxC} 字元；後續改字 ${r} ${s}/次`],
      inviteQuota: ['兌換成員邀請名額 +1', (m) => `每月最多兌換 ${m} 次；名額納入個人邀請配額池`],
      circleQuota: ['兌換自建板塊額度 +1', (m) => `每月最多兌換 ${m} 次；建版仍須遵守板塊命名與治理規範`],
      renameUser: ['修改登入用戶名', (d) => `冷卻期 ${d} 天；更名須遵守保留詞校驗，支援冷卻重設卡`],
      resourceUnlock: ['付費資源帖解鎖', (sh, b) => `創作者實得 ${sh}%，剩餘 ${b}% 銷毀用於全站防通膨`],
      tip: ['成員讚賞 / 打賞作者', '即時到帳且不可撤回，嚴禁利用打賞在關聯小號間轉移山石'],
      bounty: ['懸賞問答鎖定', '發布或追加時原子鎖定；採納最佳回覆後即時劃轉答主'],
      uidMarket: ['靚號閣換號', (lv, cd) => `LV.${lv} 起可參與，換號冷卻 ${cd} 天；涵蓋 11 類靚號規則與自選號池`],
    },
    arcadeCaption: (sym) => `山石遊藝（/arcade）六款全伺服端驗真玩法參數與防通膨上限（單位：${sym}）`,
    arcadeHeaders: ['遊藝項目', '單局投入', '每日局數上限', '核心機制、倍率與保底說明'],
    arcadeRows: {
      quarry: ['採石盲盒（Quarry）', (p) => `8 檔原礦/道具/稀有勳章獎池；連續 ${p} 抽必出稀有或傳說硬保底`],
      codebreaker: ['密碼破譯（Codebreaker）', (st, s1, s4, s5, s6, s) => `${st} 步內破譯 4 位無重複數字：1–3 步 +${s1} / 4 步 +${s4} / 5 步 +${s5} / 6 步 +${s6} ${s}`],
      mines: ['山石探礦（Mines）', (ms, e, mx) => `5×5 礦區可選 ${ms} 雷；每翻安全格倍增，可隨時撤離；邊際 ${e}% · 上限 ${mx}×`],
      wheel: ['幸運大轉盤（Wheel）', '12 枚工業刻度扇區，涵蓋 0× 至 10× 倍率（預設理論返還率約 94.1%）'],
      blackjack: ['二十一點（Blackjack）', (bj) => `標準 21 點對局，支援要牌/停牌/加倍；天然 21 點按 ${bj}× 結算`],
      hilo: ['高低牌鏈（Hi-Lo Cascade）', (sk, e, mx) => `連續預測下張牌高低，每局 ${sk} 次免費換牌；邊際 ${e}% · 上限 ${mx}×`],
    },
    perDay: (n) => `${n} 局 / 日`,
    uidPoolLabel: '11 類規則自選池',
  },
  en: {
    liveBadge: 'Live Config',
    earnCaption: (tz, cap, sym) => `Live rules · Reset timezone ${tz} · LV.1 base daily cap ${cap} ${sym} (scales up to 550 ${sym} at LV.30)`,
    earnHeaders: ['Earning Channel', 'Standard Reward', 'Eligibility & Anti-Farming Limits'],
    earnRows: {
      register: ['Account Registration Bonus', 'One-time grant upon account activation'],
      checkin1: ['Daily Check-In (Streak Day 1–2)', 'Once per day, resets 00:00 in settlement timezone'],
      checkin3: ['Daily Check-In (Streak Day 3–6)', 'Once per day; missing a day resets streak'],
      checkin7: ['Daily Check-In (7-Day Milestone)', 'Awarded on every 7th consecutive check-in day'],
      comment: ['Article Comment', (m, d, p) => `Min ${m} chars; max ${d}/day, max ${p} per article`],
      thread: ['New Forum Topic', (m, d) => `Min ${m} chars; max ${d}/day`],
      reply: ['Forum Thread Reply', (m, d, p) => `Min ${m} chars; max ${d}/day, max ${p} per thread`],
      replyRecv: ['Receiving Valid Replies', (c) => `Up to ${c} rewarded replies per thread (self-replies excluded)`],
      reactRecv: ['Receiving Reactions / Likes', (c) => `Up to ${c} rewarded reactions/day (self-likes excluded)`],
      qaAccept: ['Q&A Best Answer Accepted', 'System bonus + locked bounty payout; bypasses daily cap'],
      featured: ['Thread Featured by Moderators', 'One-time bonus per featured thread'],
      guestbook: ['Guestbook Entry', (w) => `Up to ${w} rewarded entry per calendar week`],
      invite: ['Member Invite Activation', (ir, ie, s) => `Upon invitee activation: Inviter +${ir} ${s}, Invitee +${ie} ${s}`],
    },
    levelCaption: (count, sym) => `Complete ${count}-Level Growth Ladder · Ascend by meeting cumulative earned threshold + minting fee (${sym})`,
    levelHeaders: ['Level Badge', 'Earned Threshold', 'Ascend Fee', 'Daily Earn Cap', 'Shop Discount', 'Tip Limit / Free Makeups'],
    levelNoDiscount: 'Standard',
    levelFreeMakeups: (n) => (n > 0 ? `${n} free/mo` : 'Standard'),
    sinksCaption: (sym) => `Shanshi (${sym}) Core Sinks, Market Privileges & Creator Revenue Split`,
    sinksHeaders: ['Feature / Privilege', 'Standard Cost / Range', 'Duration, Cooldown & Anti-Inflation Notes'],
    sinksRows: {
      makeup: ['Makeup Check-In', (m) => `Max ${m}/month; higher levels unlock monthly free makeups`],
      bump: ['Bump Thread to Top', (h) => `${h}h cooldown per thread; Bump Pass vouchers accepted`],
      highlight: ['Vermilion Highlight Card', (h, s) => `${h} ${s} for 24h; 72h / 7d packs in Market; non-refundable if moderated`],
      customSeal: ['Custom Swiss Seal', (r, minC, maxC, s) => `Unlocked at LV.2+, ${minC}–${maxC} chars; rename ${r} ${s}/time`],
      inviteQuota: ['Redeem Invite Quota +1', (m) => `Max ${m}/month; adds to personal invite pool`],
      circleQuota: ['Redeem Board Quota +1', (m) => `Max ${m}/month; subject to board naming & governance rules`],
      renameUser: ['Change Login Username', (d) => `${d}-day cooldown; checked against reserved keywords; reset card supported`],
      resourceUnlock: ['Paid Resource Unlock', (sh, b) => `${sh}% goes to creator; ${b}% burned for anti-inflation`],
      tip: ['Tip Author', 'Instant & irreversible; strictly prohibited for alt-account transfers'],
      bounty: ['Q&A Bounty Lock', 'Atomically locked on publish/add; paid instantly upon acceptance'],
      uidMarket: ['UID Vault Swap', (lv, cd) => `LV.${lv}+ eligible; ${cd}-day swap cooldown; 11 vanity pattern rules`],
    },
    arcadeCaption: (sym) => `Shanshi Arcade (/arcade) 6 Server-Verified Games — Stakes, Daily Caps & Mechanics (${sym})`,
    arcadeHeaders: ['Arcade Game', 'Stake / Entry', 'Daily Play Limit', 'Core Rules, Multipliers & Pity Mechanics'],
    arcadeRows: {
      quarry: ['Quarry Blind Box', (p) => `8-tier ore/item/medal pool; guaranteed Rare or Legendary every ${p} draws`],
      codebreaker: ['Codebreaker', (st, s1, s4, s5, s6, s) => `Crack 4 unique digits in ${st} tries: 1–3 +${s1} / 4 +${s4} / 5 +${s5} / 6 +${s6} ${s}`],
      mines: ['Shanshi Mines', (ms, e, mx) => `5×5 grid with ${ms} mines; cash out anytime; ${e}% edge · up to ${mx}×`],
      wheel: ['Swiss Fortune Wheel', '12 precision sectors from 0× to 10× (default theoretical RTP ~94.1%)'],
      blackjack: ['Swiss Blackjack', (bj) => `Classic 21 with Hit/Stand/Double; natural Blackjack pays ${bj}×`],
      hilo: ['Hi-Lo Cascade', (sk, e, mx) => `Predict higher/lower streak; ${sk} free skips/game; ${e}% edge · up to ${mx}×`],
    },
    perDay: (n) => `${n} / day`,
    uidPoolLabel: '11-Rule Pool',
  },
  ja: {
    liveBadge: 'リアルタイム同期',
    earnCaption: (tz, cap, sym) => `現行ルール · 基準時区 ${tz} · LV.1 日次上限 ${cap} ${sym}（LV.30 で最大 550 ${sym}）`,
    earnHeaders: ['獲得チャネル', '標準報酬', '条件・不正防止上限'],
    earnRows: {
      register: ['新規登録アクティベーション', '初回登録完了時に一度限り付与'],
      checkin1: ['毎日チェックイン（連続 1–2 日）', '1日1回、基準時区 00:00 リセット'],
      checkin3: ['毎日チェックイン（連続 3–6 日）', '1日1回、途切れると連続日数リセット'],
      checkin7: ['毎日チェックイン（7日連続達成）', '7日サイクルごとの満勤ボーナス'],
      comment: ['記事コメント投稿', (m, d, p) => `${m}文字以上；1日最大 ${d} 回、1記事最大 ${p} 回`],
      thread: ['フォーラムトピック作成', (m, d) => `${m}文字以上；1日最大 ${d} 回`],
      reply: ['フォーラム返信投稿', (m, d, p) => `${m}文字以上；1日最大 ${d} 回、1スレッド最大 ${p} 回`],
      replyRecv: ['有効な返信の受領', (c) => `1スレッド最大 ${c} 回まで（自己返信除外）`],
      reactRecv: ['リアクション・高評価の受領', (c) => `1日最大 ${c} 回まで（自己評価除外）`],
      qaAccept: ['懸賞Q&Aベストアンサー採用', '懸賞金と合算付与（日次上限対象外）'],
      featured: ['フォーラムトピック精選選出', 'モデレーター/管理者の精選指定で付与'],
      guestbook: ['ゲストブック投稿', (w) => `週あたり最大 ${w} 回`],
      invite: ['招待リンクによる新規登録', (ir, ie, s) => `被招待者の有効化後：招待者 +${ir} ${s}、被招待者 +${ie} ${s}`],
    },
    levelCaption: (count, sym) => `全 ${count} 段階の成長ランク · 累計獲得数到達後に ${sym} を消費して昇格`,
    levelHeaders: ['ランク', '累計獲得条件', '昇格費用', '日次上限', '市場割引', 'チップ上限 / 無料補填'],
    levelNoDiscount: '定価',
    levelFreeMakeups: (n) => (n > 0 ? `月${n}回無料` : '標準'),
    sinksCaption: (sym) => `山石（${sym}）主な消費・特典交換・クリエイター分配`,
    sinksHeaders: ['機能・特典', '標準費用 / 範囲', '期間・クールダウン・インフレ対策'],
    sinksRows: {
      makeup: ['チェックイン補填', (m) => `月最大 ${m} 回（上位ランクは月次無料枠あり）`],
      bump: ['スレッド再浮上', (h) => `同一スレッド ${h} 時間冷却；チケット利用可`],
      highlight: ['朱砂ハイライトカード', (h, s) => `24h は ${h} ${s}（72h/7日版あり）；違反削除時は返還不可`],
      customSeal: ['カスタム印章', (r, minC, maxC, s) => `LV.2 以上で解放、${minC}–${maxC} 文字；改字 ${r} ${s}`],
      inviteQuota: ['招待枠 +1 交換', (m) => `月最大 ${m} 回まで交換可能`],
      circleQuota: ['ボード作成枠 +1 交換', (m) => `月最大 ${m} 回まで交換可能`],
      renameUser: ['ユーザー名変更', (d) => `${d} 日間クールダウン；予約語審査あり`],
      resourceUnlock: ['有料リソース解放', (sh, b) => `作成者へ ${sh}% 還元、${b}% 焼却`],
      tip: ['著者へのチップ', '即時送付・取消不可（複垢間移動禁止）'],
      bounty: ['懸賞Q&Aロック', '投稿時にロック、ベストアンサー採用で即時送金'],
      uidMarket: ['良番UID交換', (lv, cd) => `LV.${lv} 以上；交換冷却 ${cd} 日；11種の良番ルール`],
    },
    arcadeCaption: (sym) => `山石遊芸（/arcade）全6種サーバー検証ゲーム仕様（単位：${sym}）`,
    arcadeHeaders: ['ゲーム', '参加コスト', '1日上限', 'ルール・倍率・天井仕様'],
    arcadeRows: {
      quarry: ['採石ブラインドボックス', (p) => `8段階プール；${p} 連でレア以上確定天井`],
      codebreaker: ['暗号解読', (st, s1, s4, s5, s6, s) => `${st} 手以内に4桁推理：1–3手 +${s1} / 4手 +${s4} / 5手 +${s5} / 6手 +${s6} ${s}`],
      mines: ['山石マインズ', (ms, e, mx) => `5×5 盤面・地雷 ${ms} 個；随時利確可；エッジ ${e}%・最大 ${mx}×`],
      wheel: ['幸運ルーレット', '12セクター 0×–10× 倍率（理論RTP 約 94.1%）'],
      blackjack: ['ブラックジャック', (bj) => `ヒット/スタンド/ダブル対応；ナチュラル21は ${bj}×`],
      hilo: ['ハイロー連鎖', (sk, e, mx) => `連続大小予測・無料スキップ ${sk} 回；エッジ ${e}%・最大 ${mx}×`],
    },
    perDay: (n) => `${n} 回 / 日`,
    uidPoolLabel: '11種ルール選出',
  },
  ko: {
    liveBadge: '실시간 동기화',
    earnCaption: (tz, cap, sym) => `실시간 규칙 · 기준 시간대 ${tz} · LV.1 일일 상한 ${cap} ${sym} (LV.30 최대 550 ${sym})`,
    earnHeaders: ['획득 경로', '표준 보상', '조건 및 어뷰징 방지 한도'],
    earnRows: {
      register: ['신규 가입 활성화 보너스', '가입 동의 및 활성화 완료 시 1회 지급'],
      checkin1: ['일일 출석 (연속 1–2일)', '하루 1회, 기준 시간대 00:00 초기화'],
      checkin3: ['일일 출석 (연속 3–6일)', '하루 1회, 누락 시 연속 일수 초기화'],
      checkin7: ['일일 출석 (7일 연속 달성)', '7일 주기 완주 보너스'],
      comment: ['블로그 댓글 작성', (m, d, p) => `최소 ${m}자; 일 최대 ${d}회, 글당 최대 ${p}회`],
      thread: ['포럼 새 토픽 작성', (m, d) => `최소 ${m}자; 일 최대 ${d}회`],
      reply: ['포럼 답글 작성', (m, d, p) => `최소 ${m}자; 일 최대 ${d}회, 토픽당 최대 ${p}회`],
      replyRecv: ['유효 답글 수신', (c) => `토픽당 최대 ${c}회 (본인 답글 제외)`],
      reactRecv: ['추천/반응 수신', (c) => `일 최대 ${c}회 (본인 추천 제외)`],
      qaAccept: ['현상금 Q&A 베스트 답변 채택', '현상금과 별도 지급 (일일 상한 미포함)'],
      featured: ['포럼 추천 토픽 선정', '운영진/관리자 선정 시 1회 지급'],
      guestbook: ['방명록 작성', (w) => `주당 최대 ${w}회`],
      invite: ['멤버 초대 가입 완료', (ir, ie, s) => `피초대자 활성화 시: 초대자 +${ir} ${s}, 피초대자 +${ie} ${s}`],
    },
    levelCaption: (count, sym) => `전체 ${count}단계 성장 등급표 · 누적 획득 달성 후 ${sym} 승급 비용으로 각인`,
    levelHeaders: ['등급 배지', '누적 획득 기준', '승급 비용', '일일 상한', '마켓 할인', '후원 한도 / 무료 보충'],
    levelNoDiscount: '정가',
    levelFreeMakeups: (n) => (n > 0 ? `월 ${n}회 무료` : '표준'),
    sinksCaption: (sym) => `산석(${sym}) 주요 소모, 마켓 특권 및 크리에이터 분배`,
    sinksHeaders: ['기능 / 특권', '표준 비용 / 범위', '유효기간, 쿨다운 및 인플레이션 억제'],
    sinksRows: {
      makeup: ['누락 출석 보충', (m) => `월 최대 ${m}회 (상위 등급 무료 보충 제공)`],
      bump: ['토픽 상단 끌어올리기', (h) => `동일 토픽 ${h}시간 쿨다운; 티켓 사용 가능`],
      highlight: ['주사 하이라이트 카드', (h, s) => `24h ${h} ${s} (72h/7일권 별도); 위반 삭제 시 환불 불가`],
      customSeal: ['맞춤 스위스 인장', (r, minC, maxC, s) => `LV.2 이상 해금, ${minC}–${maxC}자; 문구 변경 ${r} ${s}`],
      inviteQuota: ['초대 할당량 +1 교환', (m) => `월 최대 ${m}회 교환 가능`],
      circleQuota: ['게시판 개설권 +1 교환', (m) => `월 최대 ${m}회 교환 가능`],
      renameUser: ['로그인 아이디 변경', (d) => `${d}일 쿨다운; 예약어 검증 적용`],
      resourceUnlock: ['유료 자료 잠금 해제', (sh, b) => `작성자 ${sh}% 수령, ${b}% 소각`],
      tip: ['작성자 후원(팁)', '즉시 지급·취소 불가 (다계정 이전 금지)'],
      bounty: ['Q&A 현상금 예치', '게시 시 즉시 예치, 채택 시 즉시 지급'],
      uidMarket: ['레어 UID 교체', (lv, cd) => `LV.${lv} 이상; 교체 쿨다운 ${cd}일; 11종 패턴 규칙`],
    },
    arcadeCaption: (sym) => `산석 아케이드(/arcade) 6종 서버 검증 게임 규칙 및 일일 한도 (${sym})`,
    arcadeHeaders: ['아케이드 게임', '참여 비용', '일일 제한', '핵심 규칙, 배율 및 천장 안내'],
    arcadeRows: {
      quarry: ['채석 블라인드 박스', (p) => `8종 보상 풀; ${p}회마다 희귀/전설 확정 천장`],
      codebreaker: ['암호 해독', (st, s1, s4, s5, s6, s) => `${st}회 내 4자리 추리: 1–3회 +${s1} / 4회 +${s4} / 5회 +${s5} / 6회 +${s6} ${s}`],
      mines: ['산석 지뢰탐사', (ms, e, mx) => `5×5 보드 지뢰 ${ms}개; 언제든 정산; 엣지 ${e}% · 최대 ${mx}×`],
      wheel: ['행운의 룰렛', '12섹터 0×–10× 배율 (기본 이론 RTP 약 94.1%)'],
      blackjack: ['블랙잭', (bj) => `히트/스탠드/더블 지원; 내추럴 21 ${bj}× 배당`],
      hilo: ['하이로우 체인', (sk, e, mx) => `연속 높낮이 예측; 무료 스킵 ${sk}회; 엣지 ${e}% · 최대 ${mx}×`],
    },
    perDay: (n) => `일 ${n}회`,
    uidPoolLabel: '11종 규칙 풀',
  },
  ru: {
    liveBadge: 'Актуальные параметры',
    earnCaption: (tz, cap, sym) => `Актуальные правила · Часовой пояс ${tz} · Базовый лимит LV.1: ${cap} ${sym} (до 550 ${sym} на LV.30)`,
    earnHeaders: ['Источник начисления', 'Награда', 'Условия и лимиты анти-фарма'],
    earnRows: {
      register: ['Активация нового аккаунта', 'Единоразово после подтверждения правил и активации'],
      checkin1: ['Ежедневная отметка (дни 1–2)', '1 раз в сутки, сброс в 00:00 расчётного пояса'],
      checkin3: ['Ежедневная отметка (дни 3–6)', '1 раз в сутки; пропуск сбрасывает серию'],
      checkin7: ['Ежедневная отметка (7-й день)', 'Повышенный бонус каждые 7 дней подряд'],
      comment: ['Комментарий к статье', (m, d, p) => `От ${m} симв.; до ${d}/день, до ${p} на статью`],
      thread: ['Новая тема на Форуме', (m, d) => `От ${m} симв.; до ${d}/день`],
      reply: ['Ответ в теме Форума', (m, d, p) => `От ${m} симв.; до ${d}/день, до ${p} на тему`],
      replyRecv: ['Получение ответов', (c) => `До ${c} начислений на тему (свои ответы не считаются)`],
      reactRecv: ['Получение реакций', (c) => `До ${c} начислений в день`],
      qaAccept: ['Принятый лучший ответ Q&A', 'Сверх заблокированной награды; вне дневного лимита'],
      featured: ['Выбор темы в Избранное', 'Начисляется при отметке модератором'],
      guestbook: ['Запись в гостевой книге', (w) => `До ${w} раза в календарную неделю`],
      invite: ['Активация приглашённого друга', (ir, ie, s) => `Пригласившему +${ir} ${s}, новичку +${ie} ${s}`],
    },
    levelCaption: (count, sym) => `Полная лестница из ${count} уровней · Повышение при достижении порога + сбор (${sym})`,
    levelHeaders: ['Уровень', 'Порог дохода', 'Сбор', 'Дневной лимит', 'Скидка', 'Донат / Беспл. пропуски'],
    levelNoDiscount: 'Нет',
    levelFreeMakeups: (n) => (n > 0 ? `${n}/мес беспл.` : 'Стандарт'),
    sinksCaption: (sym) => `Основные расходы Shanshi (${sym}), привилегии Маркета и доля автора`,
    sinksHeaders: ['Функция / Привилегия', 'Стоимость / Диапазон', 'Срок, кулдаун и антиинфляция'],
    sinksRows: {
      makeup: ['Восстановление пропуска', (m) => `До ${m}/мес; высокие уровни дают бесплатные попытки`],
      bump: ['Поднятие темы вверх', (h) => `Кулдаун ${h} ч на тему; подходят купоны`],
      highlight: ['Киноварное выделение', (h, s) => `24ч — ${h} ${s}; 72ч/7д в Маркете; при удалении не возвращается`],
      customSeal: ['Персональная печать', (r, minC, maxC, s) => `С LV.2+, ${minC}–${maxC} симв.; смена текста ${r} ${s}`],
      inviteQuota: ['Квота приглашений +1', (m) => `До ${m} обменов в месяц`],
      circleQuota: ['Квота создания раздела +1', (m) => `До ${m} обменов в месяц`],
      renameUser: ['Смена логина', (d) => `Кулдаун ${d} дн.; проверка запрещённых имён`],
      resourceUnlock: ['Платная разблокировка ресурса', (sh, b) => `${sh}% автору, ${b}% сжигается`],
      tip: ['Благодарность автору', 'Мгновенно и необратимо; запрещён перелив между твинками'],
      bounty: ['Блокировка награды Q&A', 'Блокируется при создании и выплачивается при принятии'],
      uidMarket: ['Смена красивого UID', (lv, cd) => `С LV.${lv}+; кулдаун ${cd} дн.; 11 правил шаблонов`],
    },
    arcadeCaption: (sym) => `Аркада (/arcade): параметры 6 серверных игр и дневные лимиты (${sym})`,
    arcadeHeaders: ['Игра', 'Ставка', 'Лимит/день', 'Механика, множители и гарантии'],
    arcadeRows: {
      quarry: ['Каменный лутбокс', (p) => `8 уровней наград; гарант Редкой/Легендарной каждые ${p} попыток`],
      codebreaker: ['Взлом кода', (st, s1, s4, s5, s6, s) => `4 уникальные цифры за ${st} ходов: 1–3 +${s1} / 4 +${s4} / 5 +${s5} / 6 +${s6} ${s}`],
      mines: ['Сапёр Shanshi', (ms, e, mx) => `Поле 5×5, мин: ${ms}; вывод в любой ход; маржа ${e}% · до ${mx}×`],
      wheel: ['Колесо фортуны', '12 секторов от 0× до 10× (теоретический RTP ~94,1%)'],
      blackjack: ['Блэкджек', (bj) => `Классические 21 + удвоение; натуральный 21 — ${bj}×`],
      hilo: ['Выше-Ниже (Hi-Lo)', (sk, e, mx) => `Серия прогнозов; ${sk} бесплатных пропуска; маржа ${e}% · до ${mx}×`],
    },
    perDay: (n) => `${n} / день`,
    uidPoolLabel: 'Пул из 11 правил',
  },
  fr: {
    liveBadge: 'Config en direct',
    earnCaption: (tz, cap, sym) => `Règles actives · Fuseau ${tz} · Plafond de base LV.1 : ${cap} ${sym} (jusqu’à 550 ${sym} au LV.30)`,
    earnHeaders: ['Source de gain', 'Récompense', 'Conditions et plafonds anti-abus'],
    earnRows: {
      register: ['Bonus d’inscription', 'Attribué une seule fois à l’activation du compte'],
      checkin1: ['Pointage quotidien (Jours 1–2)', '1 fois/jour, réinitialisé à 00:00'],
      checkin3: ['Pointage quotidien (Jours 3–6)', '1 fois/jour ; tout oubli réinitialise la série'],
      checkin7: ['Pointage quotidien (Jour 7)', 'Bonus majoré chaque 7e jour consécutif'],
      comment: ['Commentaire d’article', (m, d, p) => `Min ${m} car. ; max ${d}/jour, ${p}/article`],
      thread: ['Nouveau sujet du Forum', (m, d) => `Min ${m} car. ; max ${d}/jour`],
      reply: ['Réponse dans le Forum', (m, d, p) => `Min ${m} car. ; max ${d}/jour, ${p}/sujet`],
      replyRecv: ['Réponses reçues', (c) => `Jusqu’à ${c} par sujet (hors auto-réponse)`],
      reactRecv: ['Réactions reçues', (c) => `Jusqu’à ${c} par jour`],
      qaAccept: ['Meilleure réponse Q&A acceptée', 'En plus de la prime verrouillée ; hors plafond journalier'],
      featured: ['Sujet mis en avant', 'Attribué par les modérateurs'],
      guestbook: ['Message au livre d’or', (w) => `Max ${w} fois par semaine civile`],
      invite: ['Parrainage activé', (ir, ie, s) => `Parrain +${ir} ${s}, Filleul +${ie} ${s}`],
    },
    levelCaption: (count, sym) => `Échelle complète des ${count} niveaux · Seuil cumulé + frais de gravure (${sym})`,
    levelHeaders: ['Niveau', 'Seuil cumulé', 'Frais', 'Plafond/jour', 'Remise', 'Pourboire / Rattrapages'],
    levelNoDiscount: 'Standard',
    levelFreeMakeups: (n) => (n > 0 ? `${n} gratuit/mois` : 'Standard'),
    sinksCaption: (sym) => `Dépenses clés en Shanshi (${sym}), privilèges du Marché et partage créateur`,
    sinksHeaders: ['Fonction / Privilège', 'Coût / Plage', 'Durée, délai et anti-inflation'],
    sinksRows: {
      makeup: ['Rattrapage de pointage', (m) => `Max ${m}/mois ; quotas gratuits aux niveaux élevés`],
      bump: ['Remonter un sujet', (h) => `Délai de ${h} h par sujet ; coupons acceptés`],
      highlight: ['Carte surbrillance vermillon', (h, s) => `${h} ${s} pour 24h (packs 72h/7j) ; non remboursé si modéré`],
      customSeal: ['Sceau suisse personnalisé', (r, minC, maxC, s) => `Dès LV.2+, ${minC}–${maxC} car. ; édition ${r} ${s}`],
      inviteQuota: ['Quota d’invitation +1', (m) => `Max ${m}/mois`],
      circleQuota: ['Quota de création de Salon +1', (m) => `Max ${m}/mois`],
      renameUser: ['Changement d’identifiant', (d) => `Délai de ${d} jours ; noms réservés exclus`],
      resourceUnlock: ['Déblocage de ressource payante', (sh, b) => `${sh} % créateur, ${b} % brûlé`],
      tip: ['Pourboire à l’auteur', 'Instantané et irréversible ; transfert entre comptes interdit'],
      bounty: ['Prime Q&A verrouillée', 'Verrouillée à la publication, versée à l’acceptation'],
      uidMarket: ['Échange UID de prestige', (lv, cd) => `Dès LV.${lv}+ ; délai ${cd} j ; 11 règles de motifs`],
    },
    arcadeCaption: (sym) => `Arcade (/arcade) : paramètres des 6 jeux vérifiés côté serveur (${sym})`,
    arcadeHeaders: ['Jeu', 'Mise', 'Limite/jour', 'Mécanique, multiplicateurs et garantie'],
    arcadeRows: {
      quarry: ['Coffret Carrière', (p) => `8 paliers ; Rare ou Légendaire garanti tous les ${p} tirages`],
      codebreaker: ['Décryptage', (st, s1, s4, s5, s6, s) => `4 chiffres uniques en ${st} coups : 1–3 +${s1} / 4 +${s4} / 5 +${s5} / 6 +${s6} ${s}`],
      mines: ['Mines Shanshi', (ms, e, mx) => `Grille 5×5 (${ms} mines) ; retrait libre ; marge ${e} % · max ${mx}×`],
      wheel: ['Roue de la Fortune', '12 secteurs de 0× à 10× (RTP théorique ~94,1 %)'],
      blackjack: ['Blackjack', (bj) => `21 classique + Double ; Blackjack naturel payé ${bj}×`],
      hilo: ['Cascade Hi-Lo', (sk, e, mx) => `Série plus/moins ; ${sk} passes gratuites ; marge ${e} % · max ${mx}×`],
    },
    perDay: (n) => `${n} / jour`,
    uidPoolLabel: 'Bassin à 11 règles',
  },
  de: {
    liveBadge: 'Live-Konfiguration',
    earnCaption: (tz, cap, sym) => `Aktive Regeln · Zeitzone ${tz} · Basis-Tageslimit LV.1: ${cap} ${sym} (bis 550 ${sym} ab LV.30)`,
    earnHeaders: ['Einnahmequelle', 'Belohnung', 'Bedingungen & Anti-Farming-Limits'],
    earnRows: {
      register: ['Registrierungsbonus', 'Einmalig nach Kontoaktivierung'],
      checkin1: ['Täglicher Check-in (Tag 1–2)', '1× täglich, Reset um 00:00'],
      checkin3: ['Täglicher Check-in (Tag 3–6)', '1× täglich; Unterbrechung setzt Serie zurück'],
      checkin7: ['Täglicher Check-in (7. Tag)', 'Erhöhter Meilenstein-Bonus alle 7 Tage'],
      comment: ['Artikelkommentar', (m, d, p) => `Min. ${m} Zeichen; max. ${d}/Tag, ${p}/Artikel`],
      thread: ['Neues Forenthema', (m, d) => `Min. ${m} Zeichen; max. ${d}/Tag`],
      reply: ['Forenantwort', (m, d, p) => `Min. ${m} Zeichen; max. ${d}/Tag, ${p}/Thema`],
      replyRecv: ['Erhaltene Antworten', (c) => `Bis zu ${c} pro Thema (ohne Selbstantworten)`],
      reactRecv: ['Erhaltene Reaktionen', (c) => `Bis zu ${c} pro Tag`],
      qaAccept: ['Beste Q&A-Antwort akzeptiert', 'Zusätzlich zum Kopfgeld; außerhalb des Tageslimits'],
      featured: ['Hervorgehobenes Thema', 'Durch Moderation ausgezeichnet'],
      guestbook: ['Gästebucheintrag', (w) => `Max. ${w}× pro Kalenderwoche`],
      invite: ['Einladung aktiviert', (ir, ie, s) => `Einladender +${ir} ${s}, Eingeladener +${ie} ${s}`],
    },
    levelCaption: (count, sym) => `Vollständige ${count}-Stufen-Leiter · Aufstieg bei Gesamtschwelle + Prägegebühr (${sym})`,
    levelHeaders: ['Stufe', 'Gesamtschwelle', 'Gebühr', 'Tageslimit', 'Rabatt', 'Trinkgeld / Frei-Nachholen'],
    levelNoDiscount: 'Standard',
    levelFreeMakeups: (n) => (n > 0 ? `${n}/Monat frei` : 'Standard'),
    sinksCaption: (sym) => `Shanshi (${sym}) Verbrauch, Markt-Privilegien & Urheberanteil`,
    sinksHeaders: ['Funktion / Privileg', 'Kosten / Rahmen', 'Dauer, Abklingzeit & Anti-Inflation'],
    sinksRows: {
      makeup: ['Check-in nachholen', (m) => `Max. ${m}/Monat; höhere Stufen bieten Freikontingente`],
      bump: ['Thema nach oben pushen', (h) => `${h} Std. Sperrfrist je Thema; Gutscheine nutzbar`],
      highlight: ['Zinnober-Highlight-Karte', (h, s) => `24 Std. = ${h} ${s} (auch 72 Std./7 T.); keine Erstattung bei Verstoß`],
      customSeal: ['Eigenes Schweizer Siegel', (r, minC, maxC, s) => `Ab LV.2+, ${minC}–${maxC} Zeichen; Änderung ${r} ${s}`],
      inviteQuota: ['Einladungskontingent +1', (m) => `Max. ${m}/Monat`],
      circleQuota: ['Forenbereich-Kontingent +1', (m) => `Max. ${m}/Monat`],
      renameUser: ['Benutzernamen ändern', (d) => `${d} Tage Sperrfrist; reservierte Namen gesperrt`],
      resourceUnlock: ['Ressourcen-Freischaltung', (sh, b) => `${sh} % an Autor, ${b} % verbrannt`],
      tip: ['Autoren-Trinkgeld', 'Sofortig & unwiderruflich; kein Transfer zwischen Zweitkonten'],
      bounty: ['Q&A-Kopfgeld', 'Bei Erstellung gesperrt, bei Annahme sofort ausgezahlt'],
      uidMarket: ['Wunsch-UID-Tausch', (lv, cd) => `Ab LV.${lv}+; ${cd} Tage Sperrfrist; 11 Musterregeln`],
    },
    arcadeCaption: (sym) => `Arcade (/arcade): 6 serverseitig geprüfte Spiele & Tageslimits (${sym})`,
    arcadeHeaders: ['Spiel', 'Einsatz', 'Tageslimit', 'Mechanik, Multiplikatoren & Schutz'],
    arcadeRows: {
      quarry: ['Steinbruch-Blindbox', (p) => `8 Stufen; alle ${p} Züge garantiert Selten oder Legendär`],
      codebreaker: ['Codeknacker', (st, s1, s4, s5, s6, s) => `4 Ziffern in ${st} Versuchen: 1–3 +${s1} / 4 +${s4} / 5 +${s5} / 6 +${s6} ${s}`],
      mines: ['Shanshi-Minen', (ms, e, mx) => `5×5-Feld (${ms} Minen); jederzeit auszahlen; ${e} % Edge · max. ${mx}×`],
      wheel: ['Glücksrad', '12 Sektoren von 0× bis 10× (theoretischer RTP ~94,1 %)'],
      blackjack: ['Blackjack', (bj) => `Klassisches 21 + Verdoppeln; Natural 21 zahlt ${bj}×`],
      hilo: ['Hi-Lo-Kaskade', (sk, e, mx) => `Höher/Niedriger-Serie; ${sk} Freiskips; ${e} % Edge · max. ${mx}×`],
    },
    perDay: (n) => `${n} / Tag`,
    uidPoolLabel: '11-Muster-Pool',
  },
  es: {
    liveBadge: 'Configuración en vivo',
    earnCaption: (tz, cap, sym) => `Reglas activas · Zona horaria ${tz} · Límite base LV.1: ${cap} ${sym} (hasta 550 ${sym} en LV.30)`,
    earnHeaders: ['Canal de obtención', 'Recompensa', 'Condiciones y límites anti-abuso'],
    earnRows: {
      register: ['Bono de registro', 'Una sola vez al activar la cuenta'],
      checkin1: ['Check-in diario (Días 1–2)', '1 vez/día, reinicio a las 00:00'],
      checkin3: ['Check-in diario (Días 3–6)', '1 vez/día; faltar reinicia la racha'],
      checkin7: ['Check-in diario (Día 7)', 'Bono extra cada 7 días consecutivos'],
      comment: ['Comentario en artículo', (m, d, p) => `Mín. ${m} car.; máx. ${d}/día, ${p}/artículo`],
      thread: ['Nuevo tema en el Foro', (m, d) => `Mín. ${m} car.; máx. ${d}/día`],
      reply: ['Respuesta en el Foro', (m, d, p) => `Mín. ${m} car.; máx. ${d}/día, ${p}/tema`],
      replyRecv: ['Respuestas recibidas', (c) => `Hasta ${c} por tema (excluye propias)`],
      reactRecv: ['Reacciones recibidas', (c) => `Hasta ${c} al día`],
      qaAccept: ['Mejor respuesta Q&A aceptada', 'Adicional a la recompensa bloqueada; fuera del límite diario'],
      featured: ['Tema destacado', 'Otorgado al ser destacado por moderación'],
      guestbook: ['Entrada en libro de visitas', (w) => `Máx. ${w} por semana calendario`],
      invite: ['Invitación activada', (ir, ie, s) => `Invitador +${ir} ${s}, Invitado +${ie} ${s}`],
    },
    levelCaption: (count, sym) => `Escalera completa de ${count} niveles · Umbral acumulado + tasa de ascenso (${sym})`,
    levelHeaders: ['Nivel', 'Umbral acumulado', 'Tasa', 'Límite diario', 'Descuento', 'Propina / Reposiciones'],
    levelNoDiscount: 'Estándar',
    levelFreeMakeups: (n) => (n > 0 ? `${n} gratis/mes` : 'Estándar'),
    sinksCaption: (sym) => `Consumos clave de Shanshi (${sym}), privilegios del Mercado y reparto al creador`,
    sinksHeaders: ['Función / Privilegio', 'Costo / Rango', 'Duración, espera y anti-inflación'],
    sinksRows: {
      makeup: ['Reposición de check-in', (m) => `Máx. ${m}/mes; niveles altos incluyen cupo gratuito`],
      bump: ['Subir tema al inicio', (h) => `Espera de ${h} h por tema; admite cupones`],
      highlight: ['Tarjeta resaltado bermellón', (h, s) => `24h = ${h} ${s} (packs 72h/7d); sin reembolso si se modera`],
      customSeal: ['Sello suizo personalizado', (r, minC, maxC, s) => `Desde LV.2+, ${minC}–${maxC} car.; cambio ${r} ${s}`],
      inviteQuota: ['Canjear cuota de invitación +1', (m) => `Máx. ${m}/mes`],
      circleQuota: ['Canjear cuota de Foro +1', (m) => `Máx. ${m}/mes`],
      renameUser: ['Cambiar nombre de usuario', (d) => `Espera de ${d} días; nombres reservados bloqueados`],
      resourceUnlock: ['Desbloqueo de recurso', (sh, b) => `${sh}% al autor, ${b}% quemado`],
      tip: ['Propina al autor', 'Instantánea e irreversible; prohibido transferir entre multicuentas'],
      bounty: ['Recompensa Q&A bloqueada', 'Bloqueada al publicar, abonada al aceptar respuesta'],
      uidMarket: ['Cambio de UID especial', (lv, cd) => `Desde LV.${lv}+; espera ${cd} días; 11 reglas de patrón`],
    },
    arcadeCaption: (sym) => `Arcade (/arcade): 6 juegos verificados en servidor y límites diarios (${sym})`,
    arcadeHeaders: ['Juego', 'Entrada', 'Límite/día', 'Mecánica, multiplicadores y garantía'],
    arcadeRows: {
      quarry: ['Caja Cantera', (p) => `8 niveles de premios; Raro o Legendario garantizado cada ${p} tiros`],
      codebreaker: ['Descifrador', (st, s1, s4, s5, s6, s) => `4 dígitos únicos en ${st} intentos: 1–3 +${s1} / 4 +${s4} / 5 +${s5} / 6 +${s6} ${s}`],
      mines: ['Minas Shanshi', (ms, e, mx) => `Tablero 5×5 (${ms} minas); retiro libre; margen ${e}% · máx. ${mx}×`],
      wheel: ['Ruleta de la Fortuna', '12 sectores de 0× a 10× (RTP teórico ~94,1%)'],
      blackjack: ['Blackjack', (bj) => `21 clásico + Doblar; Blackjack natural paga ${bj}×`],
      hilo: ['Cascada Hi-Lo', (sk, e, mx) => `Racha mayor/menor; ${sk} saltos gratis; margen ${e}% · máx. ${mx}×`],
    },
    perDay: (n) => `${n} / día`,
    uidPoolLabel: 'Fondo de 11 reglas',
  },
  pt: {
    liveBadge: 'Configuração ao vivo',
    earnCaption: (tz, cap, sym) => `Regras ativas · Fuso ${tz} · Limite base LV.1: ${cap} ${sym} (até 550 ${sym} no LV.30)`,
    earnHeaders: ['Canal de ganho', 'Recompensa', 'Condições e limites anti-abuso'],
    earnRows: {
      register: ['Bônus de cadastro', 'Concedido uma vez após ativação da conta'],
      checkin1: ['Check-in diário (Dias 1–2)', '1× por dia, reinício às 00:00'],
      checkin3: ['Check-in diário (Dias 3–6)', '1× por dia; faltar zera a sequência'],
      checkin7: ['Check-in diário (7º dia)', 'Bônus extra a cada 7 dias seguidos'],
      comment: ['Comentário em artigo', (m, d, p) => `Mín. ${m} car.; máx. ${d}/dia, ${p}/artigo`],
      thread: ['Novo tópico no Fórum', (m, d) => `Mín. ${m} car.; máx. ${d}/dia`],
      reply: ['Resposta no Fórum', (m, d, p) => `Mín. ${m} car.; máx. ${d}/dia, ${p}/tópico`],
      replyRecv: ['Respostas recebidas', (c) => `Até ${c} por tópico (exclui próprias)`],
      reactRecv: ['Reações recebidas', (c) => `Até ${c} por dia`],
      qaAccept: ['Melhor resposta Q&A aceita', 'Além da recompensa bloqueada; fora do limite diário'],
      featured: ['Tópico destacado', 'Concedido por destaque da moderação'],
      guestbook: ['Entrada no livro de visitas', (w) => `Máx. ${w} por semana civil`],
      invite: ['Convite ativado', (ir, ie, s) => `Convidante +${ir} ${s}, Convidado +${ie} ${s}`],
    },
    levelCaption: (count, sym) => `Escada completa de ${count} níveis · Meta acumulada + taxa de ascensão (${sym})`,
    levelHeaders: ['Nível', 'Meta acumulada', 'Taxa', 'Limite diário', 'Desconto', 'Gorjeta / Reposições'],
    levelNoDiscount: 'Padrão',
    levelFreeMakeups: (n) => (n > 0 ? `${n} grátis/mês` : 'Padrão'),
    sinksCaption: (sym) => `Consumos principais de Shanshi (${sym}), privilégios do Mercado e repasse ao autor`,
    sinksHeaders: ['Recurso / Privilégio', 'Custo / Faixa', 'Duração, recarga e anti-inflação'],
    sinksRows: {
      makeup: ['Reposição de check-in', (m) => `Máx. ${m}/mês; níveis altos ganham cota gratuita`],
      bump: ['Impulsionar tópico', (h) => `Recarga de ${h} h por tópico; aceita cupons`],
      highlight: ['Cartão destaque vermelhão', (h, s) => `24h = ${h} ${s} (pacotes 72h/7d); sem reembolso se moderado`],
      customSeal: ['Selo suíço personalizado', (r, minC, maxC, s) => `A partir do LV.2+, ${minC}–${maxC} car.; troca ${r} ${s}`],
      inviteQuota: ['Resgatar cota de convite +1', (m) => `Máx. ${m}/mês`],
      circleQuota: ['Resgatar cota de Fórum +1', (m) => `Máx. ${m}/mês`],
      renameUser: ['Alterar nome de usuário', (d) => `Espera de ${d} dias; nomes reservados bloqueados`],
      resourceUnlock: ['Desbloqueio de recurso', (sh, b) => `${sh}% ao autor, ${b}% queimado`],
      tip: ['Gorjeta ao autor', 'Instantânea e irreversível; proibida transferência entre contas'],
      bounty: ['Recompensa Q&A bloqueada', 'Bloqueada ao publicar, paga ao aceitar resposta'],
      uidMarket: ['Troca de UID especial', (lv, cd) => `A partir do LV.${lv}+; espera ${cd} dias; 11 regras de padrão`],
    },
    arcadeCaption: (sym) => `Arcade (/arcade): 6 jogos verificados no servidor e limites diários (${sym})`,
    arcadeHeaders: ['Jogo', 'Entrada', 'Limite/dia', 'Mecânica, multiplicadores e garantia'],
    arcadeRows: {
      quarry: ['Caixa da Pedreira', (p) => `8 faixas; Raro ou Lendário garantido a cada ${p} tentativas`],
      codebreaker: ['Decifrador', (st, s1, s4, s5, s6, s) => `4 dígitos únicos em ${st} jogadas: 1–3 +${s1} / 4 +${s4} / 5 +${s5} / 6 +${s6} ${s}`],
      mines: ['Minas Shanshi', (ms, e, mx) => `Grade 5×5 (${ms} minas); saque livre; margem ${e}% · máx. ${mx}×`],
      wheel: ['Roda da Fortuna', '12 setores de 0× a 10× (RTP teórico ~94,1%)'],
      blackjack: ['Blackjack', (bj) => `21 clássico + Dobrar; Blackjack natural paga ${bj}×`],
      hilo: ['Cascata Hi-Lo', (sk, e, mx) => `Sequência maior/menor; ${sk} pulos grátis; margem ${e}% · máx. ${mx}×`],
    },
    perDay: (n) => `${n} / dia`,
    uidPoolLabel: 'Pool de 11 regras',
  },
}

const FALLBACK_LEVELS = [
  { level: 1, nameZh: '初石', nameEn: 'Pebble', minEarned: 0, upgradeCost: 0, dailyCap: 100, itemDiscountPct: 0, tipMaxAmount: 500, freeMakeupsPerMonth: 0, badgeTone: 'stone' },
  { level: 2, nameZh: '青岚', nameEn: 'Mist', minEarned: 100, upgradeCost: 25, dailyCap: 110, itemDiscountPct: 0, tipMaxAmount: 500, freeMakeupsPerMonth: 0, badgeTone: 'stone' },
  { level: 3, nameZh: '松声', nameEn: 'Pine', minEarned: 260, upgradeCost: 50, dailyCap: 120, itemDiscountPct: 5, tipMaxAmount: 800, freeMakeupsPerMonth: 0, badgeTone: 'stone' },
  { level: 4, nameZh: '云岫', nameEn: 'Ridge', minEarned: 500, upgradeCost: 80, dailyCap: 130, itemDiscountPct: 5, tipMaxAmount: 1000, freeMakeupsPerMonth: 0, badgeTone: 'stone' },
  { level: 5, nameZh: '叠峰', nameEn: 'Summit', minEarned: 850, upgradeCost: 120, dailyCap: 140, itemDiscountPct: 8, tipMaxAmount: 1200, freeMakeupsPerMonth: 0, badgeTone: 'stone' },
  { level: 6, nameZh: '观澜', nameEn: 'Tide', minEarned: 1300, upgradeCost: 180, dailyCap: 150, itemDiscountPct: 8, tipMaxAmount: 1500, freeMakeupsPerMonth: 1, badgeTone: 'mist' },
  { level: 7, nameZh: '听泉', nameEn: 'Spring', minEarned: 1900, upgradeCost: 260, dailyCap: 160, itemDiscountPct: 10, tipMaxAmount: 2000, freeMakeupsPerMonth: 1, badgeTone: 'mist' },
  { level: 8, nameZh: '翠微', nameEn: 'Glade', minEarned: 2700, upgradeCost: 360, dailyCap: 170, itemDiscountPct: 10, tipMaxAmount: 2500, freeMakeupsPerMonth: 1, badgeTone: 'mist' },
  { level: 9, nameZh: '竹影', nameEn: 'Bamboo', minEarned: 3700, upgradeCost: 480, dailyCap: 180, itemDiscountPct: 12, tipMaxAmount: 3000, freeMakeupsPerMonth: 1, badgeTone: 'mist' },
  { level: 10, nameZh: '溪月', nameEn: 'Brook', minEarned: 5000, upgradeCost: 650, dailyCap: 195, itemDiscountPct: 15, tipMaxAmount: 4000, freeMakeupsPerMonth: 1, badgeTone: 'mist' },
  { level: 11, nameZh: '烟霞', nameEn: 'Haze', minEarned: 6600, upgradeCost: 850, dailyCap: 210, itemDiscountPct: 15, tipMaxAmount: 5000, freeMakeupsPerMonth: 2, badgeTone: 'ridge' },
  { level: 12, nameZh: '飞瀑', nameEn: 'Cascade', minEarned: 8600, upgradeCost: 1100, dailyCap: 225, itemDiscountPct: 18, tipMaxAmount: 6000, freeMakeupsPerMonth: 2, badgeTone: 'ridge' },
  { level: 13, nameZh: '苍崖', nameEn: 'Cliff', minEarned: 11000, upgradeCost: 1400, dailyCap: 240, itemDiscountPct: 18, tipMaxAmount: 7000, freeMakeupsPerMonth: 2, badgeTone: 'ridge' },
  { level: 14, nameZh: '霜林', nameEn: 'Frost', minEarned: 14000, upgradeCost: 1750, dailyCap: 255, itemDiscountPct: 20, tipMaxAmount: 8000, freeMakeupsPerMonth: 2, badgeTone: 'ridge' },
  { level: 15, nameZh: '晴雪', nameEn: 'Snow', minEarned: 18000, upgradeCost: 2200, dailyCap: 270, itemDiscountPct: 22, tipMaxAmount: 10000, freeMakeupsPerMonth: 2, badgeTone: 'ridge' },
  { level: 16, nameZh: '浮云', nameEn: 'Cloud', minEarned: 23000, upgradeCost: 2700, dailyCap: 285, itemDiscountPct: 22, tipMaxAmount: 12000, freeMakeupsPerMonth: 3, badgeTone: 'summit' },
  { level: 17, nameZh: '鹤影', nameEn: 'Crane', minEarned: 29000, upgradeCost: 3300, dailyCap: 300, itemDiscountPct: 25, tipMaxAmount: 14000, freeMakeupsPerMonth: 3, badgeTone: 'summit' },
  { level: 18, nameZh: '丹枫', nameEn: 'Maple', minEarned: 36000, upgradeCost: 4000, dailyCap: 315, itemDiscountPct: 25, tipMaxAmount: 16000, freeMakeupsPerMonth: 3, badgeTone: 'summit' },
  { level: 19, nameZh: '霁虹', nameEn: 'Prism', minEarned: 45000, upgradeCost: 4800, dailyCap: 330, itemDiscountPct: 28, tipMaxAmount: 18000, freeMakeupsPerMonth: 3, badgeTone: 'summit' },
  { level: 20, nameZh: '绝顶', nameEn: 'Apex', minEarned: 56000, upgradeCost: 5800, dailyCap: 350, itemDiscountPct: 30, tipMaxAmount: 20000, freeMakeupsPerMonth: 3, badgeTone: 'summit' },
  { level: 21, nameZh: '沧溟', nameEn: 'Abyss', minEarned: 70000, upgradeCost: 7000, dailyCap: 365, itemDiscountPct: 30, tipMaxAmount: 24000, freeMakeupsPerMonth: 3, badgeTone: 'ink' },
  { level: 22, nameZh: '揽月', nameEn: 'Lunar', minEarned: 86000, upgradeCost: 8400, dailyCap: 380, itemDiscountPct: 32, tipMaxAmount: 28000, freeMakeupsPerMonth: 4, badgeTone: 'ink' },
  { level: 23, nameZh: '星河', nameEn: 'Astral', minEarned: 105000, upgradeCost: 10000, dailyCap: 400, itemDiscountPct: 32, tipMaxAmount: 32000, freeMakeupsPerMonth: 4, badgeTone: 'ink' },
  { level: 24, nameZh: '玄穹', nameEn: 'Zenith', minEarned: 128000, upgradeCost: 11800, dailyCap: 420, itemDiscountPct: 35, tipMaxAmount: 35000, freeMakeupsPerMonth: 4, badgeTone: 'ink' },
  { level: 25, nameZh: '昆仑', nameEn: 'Kunlun', minEarned: 155000, upgradeCost: 13800, dailyCap: 440, itemDiscountPct: 35, tipMaxAmount: 38000, freeMakeupsPerMonth: 4, badgeTone: 'ink' },
  { level: 26, nameZh: '蓬莱', nameEn: 'Penglai', minEarned: 188000, upgradeCost: 15600, dailyCap: 460, itemDiscountPct: 38, tipMaxAmount: 40000, freeMakeupsPerMonth: 4, badgeTone: 'vermilion' },
  { level: 27, nameZh: '鸿蒙', nameEn: 'Genesis', minEarned: 228000, upgradeCost: 17500, dailyCap: 480, itemDiscountPct: 40, tipMaxAmount: 40000, freeMakeupsPerMonth: 4, badgeTone: 'vermilion' },
  { level: 28, nameZh: '乾坤', nameEn: 'Cosmos', minEarned: 275000, upgradeCost: 21000, dailyCap: 500, itemDiscountPct: 40, tipMaxAmount: 50000, freeMakeupsPerMonth: 4, badgeTone: 'vermilion' },
  { level: 29, nameZh: '无极', nameEn: 'Infinity', minEarned: 330000, upgradeCost: 25000, dailyCap: 525, itemDiscountPct: 45, tipMaxAmount: 75000, freeMakeupsPerMonth: 5, badgeTone: 'gold' },
  { level: 30, nameZh: '山色', nameEn: 'Shanse', minEarned: 400000, upgradeCost: 30000, dailyCap: 550, itemDiscountPct: 50, tipMaxAmount: 100000, freeMakeupsPerMonth: 5, badgeTone: 'gold' },
]

interface LiveTableProps {
  kind: 'live-earn-table' | 'live-level-ladder' | 'live-sinks-table' | 'live-arcade-table'
  language: Language
  bootstrap: BlogBootstrap | null
  currencySymbol: string
}

export function LegalLiveTables({ kind, language, bootstrap, currencySymbol }: LiveTableProps) {
  const L = LIVE_LABELS[language] || LIVE_LABELS.en
  const eco = bootstrap?.settings.economy
  const sym = currencySymbol || eco?.currencySymbol || 'SS'

  if (kind === 'live-earn-table') {
    const r = eco?.rewards
    const tz = eco?.timezone || 'Asia/Shanghai'
    const baseCap = r?.defaultDailyEarnedCap ?? 100
    const rows: [string, string, string][] = [
      [L.earnRows.register[0], `+${r?.registerBonus ?? 50} ${sym}`, L.earnRows.register[1]],
      [L.earnRows.checkin1[0], `+${r?.checkinDay1_2 ?? 10} ${sym}`, L.earnRows.checkin1[1]],
      [L.earnRows.checkin3[0], `+${r?.checkinDay3_6 ?? 15} ${sym}`, L.earnRows.checkin3[1]],
      [L.earnRows.checkin7[0], `+${r?.checkinDay7 ?? 30} ${sym}`, L.earnRows.checkin7[1]],
      [
        L.earnRows.comment[0],
        `+${r?.postComment ?? 5} ${sym}`,
        L.earnRows.comment[1](r?.postCommentMinChars ?? 8, r?.postCommentDailyMax ?? 5, r?.postCommentPerPostMax ?? 2),
      ],
      [
        L.earnRows.thread[0],
        `+${r?.circleThread ?? 10} ${sym}`,
        L.earnRows.thread[1](r?.circleThreadMinChars ?? 20, r?.circleThreadDailyMax ?? 3),
      ],
      [
        L.earnRows.reply[0],
        `+${r?.circleReply ?? 4} ${sym}`,
        L.earnRows.reply[1](r?.circleReplyMinChars ?? 8, r?.circleReplyDailyMax ?? 8, r?.circleReplyPerThreadMax ?? 2),
      ],
      [L.earnRows.replyRecv[0], `+${r?.replyReceived ?? 2} ${sym}`, L.earnRows.replyRecv[1](r?.replyReceivedPerThreadCap ?? 20)],
      [L.earnRows.reactRecv[0], `+${r?.reactionReceived ?? 2} ${sym}`, L.earnRows.reactRecv[1](r?.reactionReceivedDailyCap ?? 20)],
      [L.earnRows.qaAccept[0], `+${r?.qaAccepted ?? 25} ${sym}`, L.earnRows.qaAccept[1]],
      [L.earnRows.featured[0], `+${r?.threadFeatured ?? 30} ${sym}`, L.earnRows.featured[1]],
      [L.earnRows.guestbook[0], `+${r?.guestbookPost ?? 5} ${sym}`, L.earnRows.guestbook[1](r?.guestbookWeeklyMax ?? 1)],
      [
        L.earnRows.invite[0],
        `+${r?.inviteInviter ?? 30} / +${r?.inviteInvitee ?? 20} ${sym}`,
        L.earnRows.invite[1](r?.inviteInviter ?? 30, r?.inviteInvitee ?? 20, sym),
      ],
    ]

    return (
      <div className="lg-table-block">
        <div className="lg-table-caption-row">
          <span className="lg-table-caption">{L.earnCaption(tz, baseCap, sym)}</span>
          <span className="lg-live-pill">{L.liveBadge}</span>
        </div>
        <div className="lg-table-wrap">
          <table className="lg-table">
            <thead>
              <tr>
                {L.earnHeaders.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([ch, reward, cond]) => (
                <tr key={ch}>
                  <td>{ch}</td>
                  <td className="is-mono">{reward}</td>
                  <td>{cond}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  if (kind === 'live-level-ladder') {
    const levels = eco?.levels?.length ? eco.levels : FALLBACK_LEVELS
    return (
      <div className="lg-table-block">
        <div className="lg-table-caption-row">
          <span className="lg-table-caption">{L.levelCaption(levels.length, sym)}</span>
          <span className="lg-live-pill">{L.liveBadge}</span>
        </div>
        <div className="lg-table-wrap is-tall">
          <table className="lg-table is-sticky-head">
            <thead>
              <tr>
                {L.levelHeaders.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {levels.map((lvl) => {
                const defaultTitles = DEFAULT_LEVEL_TITLES_I18N[lvl.level]
                const localizedName =
                  defaultTitles?.[language] || (language === 'zh' || language === 'zh-TW' ? lvl.nameZh : lvl.nameEn)
                return (
                  <tr key={lvl.level}>
                    <td>
                      <CoinLevelBadge
                        level={lvl.level}
                        levelInfo={{
                          level: lvl.level,
                          nameZh: localizedName,
                          nameEn: localizedName,
                          badgeTone: lvl.badgeTone,
                        }}
                        lang={language}
                        showTitle
                      />
                    </td>
                    <td className="is-mono">{lvl.minEarned.toLocaleString()} {sym}</td>
                    <td className="is-mono">{lvl.upgradeCost > 0 ? `${lvl.upgradeCost.toLocaleString()} ${sym}` : '—'}</td>
                    <td className="is-mono">{lvl.dailyCap.toLocaleString()} {sym}</td>
                    <td className="is-mono">{lvl.itemDiscountPct > 0 ? `-${lvl.itemDiscountPct}%` : L.levelNoDiscount}</td>
                    <td className="is-mono">
                      {lvl.tipMaxAmount.toLocaleString()} {sym} · {L.levelFreeMakeups(lvl.freeMakeupsPerMonth)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  if (kind === 'live-sinks-table') {
    const s = eco?.sinks
    const um = eco?.uidMarket
    const sharePct = s?.resourceUnlockCreatorSharePct ?? 90
    const burnPct = Math.max(0, 100 - sharePct)
    const rows: [string, string, string][] = [
      [L.sinksRows.makeup[0], `${s?.makeupCheckinCost ?? 20} ${sym}`, L.sinksRows.makeup[1](s?.makeupCheckinMonthlyMax ?? 2)],
      [L.sinksRows.bump[0], `${s?.bumpThreadCost ?? 15} ${sym}`, L.sinksRows.bump[1](s?.bumpThreadCooldownHours ?? 24)],
      [
        L.sinksRows.highlight[0],
        `${s?.highlightThreadCost ?? 50} ${sym} / 24h`,
        L.sinksRows.highlight[1](s?.highlightThreadCost ?? 50, sym),
      ],
      [
        L.sinksRows.customSeal[0],
        `${s?.customSealCost ?? 80} ${sym}`,
        L.sinksRows.customSeal[1](
          s?.customSealRenameCost ?? 30,
          s?.customSealMinChars ?? 2,
          s?.customSealMaxChars ?? 6,
          sym,
        ),
      ],
      [
        L.sinksRows.inviteQuota[0],
        `${s?.redeemInviteQuotaCost ?? 100} ${sym}`,
        L.sinksRows.inviteQuota[1](s?.redeemInviteQuotaMonthlyMax ?? 5),
      ],
      [
        L.sinksRows.renameUser[0],
        `${s?.changeUsernameCost ?? 150} ${sym}`,
        L.sinksRows.renameUser[1](s?.changeUsernameCooldownDays ?? 30),
      ],
      [
        L.sinksRows.resourceUnlock[0],
        `${s?.resourceUnlockMin ?? 5}–${s?.resourceUnlockMax ?? 100} ${sym}`,
        L.sinksRows.resourceUnlock[1](sharePct, burnPct),
      ],
      [L.sinksRows.tip[0], `${s?.tipMin ?? 1}–${s?.tipMaxDefault ?? 500}+ ${sym}`, L.sinksRows.tip[1]],
      [L.sinksRows.bounty[0], `${s?.bountyMin ?? 10}–${s?.bountyMax ?? 5000} ${sym}`, L.sinksRows.bounty[1]],
      [
        L.sinksRows.uidMarket[0],
        L.uidPoolLabel,
        L.sinksRows.uidMarket[1](um?.minLevel ?? 1, um?.cooldownDays ?? 7),
      ],
    ]

    return (
      <div className="lg-table-block">
        <div className="lg-table-caption-row">
          <span className="lg-table-caption">{L.sinksCaption(sym)}</span>
          <span className="lg-live-pill">{L.liveBadge}</span>
        </div>
        <div className="lg-table-wrap">
          <table className="lg-table">
            <thead>
              <tr>
                {L.sinksHeaders.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, cost, desc]) => (
                <tr key={name}>
                  <td>{name}</td>
                  <td className="is-mono">{cost}</td>
                  <td>{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  // live-arcade-table
  const g = eco?.games
  const q = g?.quarry
  const cb = g?.codebreaker
  const mi = g?.mines
  const wh = g?.wheel
  const bj = g?.blackjack
  const hl = g?.hilo
  const rows: [string, string, string, string][] = [
    [
      L.arcadeRows.quarry[0],
      `${q?.cost ?? 20} ${sym}`,
      L.perDay(q?.dailyMaxPlays ?? 10),
      L.arcadeRows.quarry[1](q?.pityThreshold ?? 10),
    ],
    [
      L.arcadeRows.codebreaker[0],
      `${cb?.cost ?? 10} ${sym}`,
      L.perDay(cb?.dailyMaxPlays ?? 5),
      L.arcadeRows.codebreaker[1](
        cb?.maxAttempts ?? 6,
        cb?.rewardStep1_3 ?? 35,
        cb?.rewardStep4 ?? 22,
        cb?.rewardStep5 ?? 15,
        cb?.rewardStep6 ?? 10,
        sym,
      ),
    ],
    [
      L.arcadeRows.mines[0],
      `${(mi?.betOptions || [10, 20, 50]).join(' / ')} ${sym}`,
      L.perDay(mi?.dailyMaxPlays ?? 10),
      L.arcadeRows.mines[1](
        (mi?.mineOptions || [3, 5, 8]).join('/'),
        mi?.houseEdgePct ?? 5,
        mi?.maxPayoutMultiplier ?? 12,
      ),
    ],
    [
      L.arcadeRows.wheel[0],
      `${(wh?.betOptions || [10, 20, 50]).join(' / ')} ${sym}`,
      L.perDay(wh?.dailyMaxPlays ?? 15),
      L.arcadeRows.wheel[1],
    ],
    [
      L.arcadeRows.blackjack[0],
      `${(bj?.betOptions || [10, 20, 50]).join(' / ')} ${sym}`,
      L.perDay(bj?.dailyMaxPlays ?? 15),
      L.arcadeRows.blackjack[1](bj?.blackjackPayoutMultiplier ?? 2.3),
    ],
    [
      L.arcadeRows.hilo[0],
      `${(hl?.betOptions || [10, 20, 50]).join(' / ')} ${sym}`,
      L.perDay(hl?.dailyMaxPlays ?? 12),
      L.arcadeRows.hilo[1](hl?.freeSkips ?? 2, hl?.houseEdgePct ?? 5, hl?.maxPayoutMultiplier ?? 15),
    ],
  ]

  return (
    <div className="lg-table-block">
      <div className="lg-table-caption-row">
        <span className="lg-table-caption">{L.arcadeCaption(sym)}</span>
        <span className="lg-live-pill">{L.liveBadge}</span>
      </div>
      <div className="lg-table-wrap">
        <table className="lg-table">
          <thead>
            <tr>
              {L.arcadeHeaders.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, stake, cap, desc]) => (
              <tr key={name}>
                <td>{name}</td>
                <td className="is-mono">{stake}</td>
                <td className="is-mono">{cap}</td>
                <td>{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
