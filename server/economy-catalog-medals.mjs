// Complete built-in medals catalog (127 sculpted 3D medals) & 42 live achievement auto-rules
// for 山色 (Shanse). Every rule is backed by real SQLite tables and dynamically configurable in Admin.

export const MEDAL_AUTO_RULES = [
  // Founding & Tenure
  { key: 'early_registrar_rank', operator: 'lte', labelZh: '创始注册顺位（前 N 名注册激活）', labelEn: 'Founding Registration Rank (First N Active Users)', unitZh: '名内', unitEn: 'top rank', defaultThreshold: 100 },
  { key: 'onboarding_completed', operator: 'gte', labelZh: '完成全站新手启程任务并领取毕业礼', labelEn: 'Completed Full-Site Onboarding Quests & Graduation', unitZh: '次', unitEn: 'done', defaultThreshold: 1 },
  { key: 'account_age_days', operator: 'gte', labelZh: '账号活跃陪伴天数', labelEn: 'Account Age (Days)', unitZh: '天', unitEn: 'days', defaultThreshold: 30 },
  // Profile & Security
  { key: 'profile_completed', operator: 'gte', labelZh: '完善个人资料（头像与简介）', labelEn: 'Completed Profile (Avatar & Bio)', unitZh: '项', unitEn: 'done', defaultThreshold: 1 },
  { key: 'has_totp_2fa', operator: 'gte', labelZh: '启用 2FA 双重安全验证', labelEn: '2FA Security Enabled', unitZh: '项', unitEn: 'enabled', defaultThreshold: 1 },
  { key: 'has_custom_seal', operator: 'gte', labelZh: '铸造定制瑞士方印', labelEn: 'Custom Swiss Seal Forged', unitZh: '枚', unitEn: 'seal', defaultThreshold: 1 },
  { key: 'has_vanity_uid', operator: 'gte', labelZh: '持有稀有/靓号 UID', labelEn: 'Owns a Vanity Numeric UID', unitZh: '个', unitEn: 'UID', defaultThreshold: 1 },
  // Check-ins
  { key: 'checkins_total', operator: 'gte', labelZh: '累计签到天数', labelEn: 'Total Check-in Days', unitZh: '天', unitEn: 'days', defaultThreshold: 1 },
  { key: 'checkin_streak', operator: 'gte', labelZh: '最高连续签到天数', labelEn: 'Longest Check-in Streak', unitZh: '天', unitEn: 'days', defaultThreshold: 7 },
  // Forum Boards & Threads
  { key: 'circles_joined', operator: 'gte', labelZh: '关注的活跃板块数', labelEn: 'Active Boards Followed', unitZh: '个', unitEn: 'boards', defaultThreshold: 3 },
  { key: 'boards_posted', operator: 'gte', labelZh: '发帖覆盖的活跃板块数', labelEn: 'Distinct Boards Posted In', unitZh: '个', unitEn: 'boards', defaultThreshold: 3 },
  { key: 'circles_created', operator: 'gte', labelZh: '创建并活跃的板块数', labelEn: 'Active Boards Founded', unitZh: '个', unitEn: 'boards', defaultThreshold: 1 },
  { key: 'threads_count', operator: 'gte', labelZh: '论坛发表主题数', labelEn: 'Published Forum Threads', unitZh: '篇', unitEn: 'threads', defaultThreshold: 1 },
  { key: 'featured_threads', operator: 'gte', labelZh: '获评精华主题数', labelEn: 'Featured Forum Threads', unitZh: '篇', unitEn: 'featured', defaultThreshold: 1 },
  { key: 'showcases_posted', operator: 'gte', labelZh: '发布作品展示主题数', labelEn: 'Showcase Threads Published', unitZh: '篇', unitEn: 'showcases', defaultThreshold: 1 },
  { key: 'resources_shared', operator: 'gte', labelZh: '发布资源分享主题数', labelEn: 'Resource Threads Shared', unitZh: '篇', unitEn: 'resources', defaultThreshold: 1 },
  { key: 'questions_asked', operator: 'gte', labelZh: '发起问答求助主题数', labelEn: 'Q&A Questions Asked', unitZh: '篇', unitEn: 'questions', defaultThreshold: 1 },
  { key: 'polls_created', operator: 'gte', labelZh: '发起社区投票主题数', labelEn: 'Community Polls Created', unitZh: '场', unitEn: 'polls', defaultThreshold: 1 },
  // Replies, Comments, Guestbook & Interactive Widgets
  { key: 'replies_and_comments', operator: 'gte', labelZh: '累计论坛回复与文章评论数', labelEn: 'Forum Replies & Blog Comments', unitZh: '条', unitEn: 'posts', defaultThreshold: 10 },
  { key: 'circle_replies', operator: 'gte', labelZh: '论坛主题回复总数', labelEn: 'Forum Thread Replies', unitZh: '条', unitEn: 'replies', defaultThreshold: 1 },
  { key: 'blog_comments', operator: 'gte', labelZh: '博客文章评论总数', labelEn: 'Blog Post Comments', unitZh: '条', unitEn: 'comments', defaultThreshold: 1 },
  { key: 'guestbook_posts', operator: 'gte', labelZh: '公共留言墙发布条数', labelEn: 'Published Guestbook Entries', unitZh: '条', unitEn: 'notes', defaultThreshold: 1 },
  { key: 'polls_voted', operator: 'gte', labelZh: '参与社区投票次数', labelEn: 'Community Polls Voted', unitZh: '次', unitEn: 'votes', defaultThreshold: 1 },
  { key: 'debates_joined', operator: 'gte', labelZh: '参与社区辩论表态数', labelEn: 'Debate Stances Taken', unitZh: '场', unitEn: 'debates', defaultThreshold: 1 },
  { key: 'events_rsvped', operator: 'gte', labelZh: '报名参与社区活动数', labelEn: 'Community Events RSVPed', unitZh: '场', unitEn: 'events', defaultThreshold: 1 },
  // Reputation, Reactions, Q&A & Bounties
  { key: 'reactions_given', operator: 'gte', labelZh: '送出社区赞许表态数', labelEn: 'Reactions Given', unitZh: '次', unitEn: 'likes', defaultThreshold: 1 },
  { key: 'reactions_received', operator: 'gte', labelZh: '主题与回复累计获赞数', labelEn: 'Reactions Received', unitZh: '次', unitEn: 'likes', defaultThreshold: 10 },
  { key: 'qa_accepted', operator: 'gte', labelZh: '问答最佳答案采纳数', labelEn: 'Accepted Q&A Answers', unitZh: '次', unitEn: 'accepted', defaultThreshold: 1 },
  { key: 'bounties_won', operator: 'gte', labelZh: '赢得悬赏问答次数', labelEn: 'Q&A Bounties Won', unitZh: '次', unitEn: 'bounties', defaultThreshold: 1 },
  // Social, Invites & Paid Unlocks
  { key: 'invited_users', operator: 'gte', labelZh: '成功邀请并激活好友数', labelEn: 'Invited Active Members', unitZh: '人', unitEn: 'members', defaultThreshold: 1 },
  { key: 'resource_unlocks_bought', operator: 'gte', labelZh: '解锁付费深度资源次数', labelEn: 'Paid Resources Unlocked', unitZh: '次', unitEn: 'unlocks', defaultThreshold: 1 },
  { key: 'resource_unlocks_sold', operator: 'gte', labelZh: '创作资源被他人解锁次数', labelEn: 'Creator Resources Unlocked by Others', unitZh: '次', unitEn: 'sales', defaultThreshold: 5 },
  // Economy, Levels & Tipping
  { key: 'coin_level', operator: 'gte', labelZh: '达到山石成长境界等级', labelEn: 'Growth Level Reached', unitZh: '级', unitEn: 'LV', defaultThreshold: 5 },
  { key: 'coin_earned_total', operator: 'gte', labelZh: '累计获取山石总量', labelEn: 'Lifetime Shanshi Earned', unitZh: 'SS', unitEn: 'SS', defaultThreshold: 1000 },
  { key: 'coin_spent_total', operator: 'gte', labelZh: '累计市集消耗山石总量', labelEn: 'Lifetime Shanshi Spent', unitZh: 'SS', unitEn: 'SS', defaultThreshold: 500 },
  { key: 'tips_sent_sum', operator: 'gte', labelZh: '累计打赏赠出山石数', labelEn: 'Total Shanshi Tipped Out', unitZh: 'SS', unitEn: 'SS', defaultThreshold: 50 },
  { key: 'tips_sent_count', operator: 'gte', labelZh: '打赏创作者次数', labelEn: 'Creator Tips Sent Count', unitZh: '次', unitEn: 'tips', defaultThreshold: 5 },
  { key: 'tips_received_sum', operator: 'gte', labelZh: '累计收到创作打赏山石数', labelEn: 'Total Shanshi Tips Received', unitZh: 'SS', unitEn: 'SS', defaultThreshold: 100 },
  // Arcade
  { key: 'arcade_plays', operator: 'gte', labelZh: '山石游艺累计完成局数', labelEn: 'Total Arcade Sessions Played', unitZh: '局', unitEn: 'plays', defaultThreshold: 20 },
  { key: 'quarry_plays', operator: 'gte', labelZh: '采石盲盒累计开启次数', labelEn: 'Quarry Draws Completed', unitZh: '次', unitEn: 'draws', defaultThreshold: 1 },
  { key: 'codebreaker_wins', operator: 'gte', labelZh: '密码破译累计胜场', labelEn: 'Codebreaker Wins', unitZh: '局', unitEn: 'wins', defaultThreshold: 3 },
  { key: 'mines_wins', operator: 'gte', labelZh: '山石探矿成功兑现/通关局数', labelEn: 'Mines Cashouts & Clears', unitZh: '局', unitEn: 'wins', defaultThreshold: 1 },
  { key: 'wheel_plays', operator: 'gte', labelZh: '瑞士大转盘累计旋转次数', labelEn: 'Fortune Wheel Spins Completed', unitZh: '次', unitEn: 'spins', defaultThreshold: 1 },
  { key: 'wheel_big_wins', operator: 'gte', labelZh: '大转盘单次命中 3× 及以上高倍次数', labelEn: 'Wheel High-Multiplier Hits (≥3×)', unitZh: '次', unitEn: 'hits', defaultThreshold: 3 },
  { key: 'blackjack_wins', operator: 'gte', labelZh: '瑞士二十一点累计胜场', labelEn: 'Swiss Blackjack Wins', unitZh: '局', unitEn: 'wins', defaultThreshold: 1 },
  { key: 'hilo_wins', operator: 'gte', labelZh: '高低牌链成功提石获胜局数', labelEn: 'Hi-Lo Cascade Winning Cashouts', unitZh: '局', unitEn: 'wins', defaultThreshold: 1 },
  // Collection Meta
  { key: 'frames_owned', operator: 'gte', labelZh: '收藏的头像框数量', labelEn: 'Avatar Frames Collected', unitZh: '款', unitEn: 'frames', defaultThreshold: 1 },
  { key: 'medals_owned', operator: 'gte', labelZh: '累计持有勋章总数', labelEn: 'Total Medals Collected', unitZh: '枚', unitEn: 'medals', defaultThreshold: 5 },
];

export const MEDAL_AUTO_RULE_MAP = new Map(MEDAL_AUTO_RULES.map((r) => [r.key, r]));
export const VALID_MEDAL_AUTO_RULES = new Set(MEDAL_AUTO_RULES.map((r) => r.key));

export const VALID_MEDAL_CHASSIS = new Set(['octagon', 'shield', 'diamond', 'hexagon']);
export const VALID_MEDAL_CATEGORIES = new Set([
  'founding',
  'checkin',
  'creation',
  'community',
  'reputation',
  'economy',
  'arcade',
  'collection',
  'shop',
  'honor',
]);

// 40 handcrafted sculpted 3D relief emblems
export const MEDAL_ICON_KEYS = [
  'm_founding_100',
  'm_first_step',
  'm_seven_dawns',
  'm_steadfast_30',
  'm_centurion_checkin',
  'm_first_spark',
  'm_ink_and_pen',
  'm_warm_echo',
  'm_dialogue_weaver',
  'm_featured_beacon',
  'm_sage_answers',
  'm_guestbook_footprint',
  'm_generous_patron',
  'm_beloved_creator',
  'm_pathfinder',
  'm_envoy_guild',
  'm_circle_founder',
  'm_mountain_artisan',
  'm_summit_ascendant',
  'm_vanity_holder',
  'm_vermilion_seal',
  'm_obsidian_peaks',
  'm_swiss_caliper',
  'm_two_letter',
  'm_code_master',
  'm_arcade_veteran',
  'm_genesis_pillar',
  // 13 newly sculpted 3D reliefs (total 40 distinct 3D reliefs!)
  'r_shield_lock',
  'r_profile_bust',
  'r_laurel_wreath',
  'r_ballot_cube',
  'r_debate_scales',
  'r_calendar_gate',
  'r_trophy_chalice',
  'r_vault_key',
  'r_quarry_pick',
  'r_mine_radar',
  'r_frame_gallery',
  'r_bauhaus_prism',
  'r_bug_shield',
  'r_fortune_wheel',
  'r_blackjack_ace',
  'r_hilo_cascade',
  'r_voyager_compass',
];

export const VALID_MEDAL_ICON_KEYS = new Set(MEDAL_ICON_KEYS);

function m(
  key,
  code,
  nameZh,
  nameEn,
  descZh,
  descEn,
  tier,
  category,
  autoRule,
  autoThreshold,
  sortOrder,
  iconKey,
  chassis = 'octagon',
  extra = {},
) {
  return {
    key,
    iconKey: iconKey || key,
    chassis,
    category,
    code,
    nameZh,
    nameEn,
    descZh,
    descEn,
    sourceType: extra.sourceType || 'achievement',
    tier,
    price: extra.price || 0,
    maxSupply: extra.maxSupply || 0,
    enabled: true,
    autoRule: (extra.sourceType || 'achievement') === 'achievement' ? autoRule : '',
    autoThreshold: (extra.sourceType || 'achievement') === 'achievement' ? autoThreshold : 0,
    sortOrder,
  };
}

/**
 * 127 Built-in Medals:
 * - Preserves all 27 previous built-in keys verbatim for 100% backward compatibility
 * - Adds 100 brand-new capability-backed medals across Founding, Tenure, Profile/2FA, Check-in,
 *   Writing/Showcases/Resources/Q&A/Polls/Debates/Events, Reactions/Bounties, Social/Unlocks,
 *   Economy/Levels/Tips, Arcade Mastery, Collection Meta, Shop Collectibles & Founder Honors.
 */
export const DEFAULT_MEDALS = [
  /* ══ 1. Founding & Tenure (创始与陪伴 · 10 枚) ══════════════════════════════ */
  m('m_founding_10', 'M-27', '创世十杰', 'Genesis Ten', '山色社区前 10 名注册并激活的开山元勋，极罕见创始序列。', 'One of the very first 10 active pioneers ever registered at Shanse.', 'gold', 'founding', 'early_registrar_rank', 10, 2, 'm_founding_100', 'shield'),
  m('m_onboarding_graduate', 'M-138', '山色启程', 'Shanse Voyager', '完成全站 8 项新手启程任务并领取毕业礼解锁的专属纪念盾章，见证初行山色的完整足迹。', 'Exclusive graduation shield emblem unlocked upon completing all 8 site-wide Onboarding Quests.', 'vermilion', 'founding', 'onboarding_completed', 1, 3, 'r_voyager_compass', 'shield'),
  m('m_founding_50', 'M-28', '创始五十', 'First Fifty', '山色社区前 50 名注册并激活的早期共建先驱。', 'Among the first 50 active pioneers who built Shanse from day one.', 'gold', 'founding', 'early_registrar_rank', 50, 4, 'm_genesis_pillar', 'shield'),
  m('m_founding_100', 'M-00', '创始用户', 'Founding Member', '山色社区前 100 名注册并激活的创始先驱，注册即自动镌刻颁授并获赠创世动态头像框。', 'Automatically awarded to the first 100 registered and activated pioneers of Shanse along with the animated Founding Frame.', 'gold', 'founding', 'early_registrar_rank', 100, 5, 'm_founding_100', 'octagon'),
  m('m_founding_500', 'M-29', '早期开拓者', 'Early Trailblazer', '山色社区前 500 名注册激活的早期同行者。', 'Registered and activated within the first 500 Shanse members.', 'vermilion', 'founding', 'early_registrar_rank', 500, 6, 'm_pathfinder', 'shield'),
  m('m_founding_1000', 'M-30', '千人纪元', 'First Thousand', '见证山色突破千人规模的早期纪元成员。', 'Joined Shanse within the milestone first 1,000 active members.', 'ink', 'founding', 'early_registrar_rank', 1000, 7, 'r_laurel_wreath', 'octagon'),
  m('m_age_30d', 'M-31', '初月同行', 'First Moon', '加入山色社区满 30 天，开启长久相伴的独立时光。', 'Active member of Shanse for at least 30 days.', 'stone', 'founding', 'account_age_days', 30, 8, 'r_laurel_wreath', 'octagon'),
  m('m_age_100d', 'M-32', '百日知交', 'Hundred Days Kin', '与山色相伴满 100 天，成为熟悉的数字邻里。', 'Celebrated 100 days as a member of the Shanse community.', 'ink', 'founding', 'account_age_days', 100, 9, 'r_laurel_wreath', 'hexagon'),
  m('m_age_365d', 'M-33', '周年守护', 'First Anniversary', '陪伴山色走过整整一年春秋，初心未改。', 'One full year of membership and presence at Shanse.', 'vermilion', 'founding', 'account_age_days', 365, 11, 'r_laurel_wreath', 'shield'),
  m('m_age_730d', 'M-34', '两载山色', 'Two Years Strong', '与山色共同走过两周年岁月的资深常驻居民。', 'Two full years of enduring presence in the Shanse community.', 'gold', 'founding', 'account_age_days', 730, 12, 'r_laurel_wreath', 'shield'),

  /* ══ 2. Profile, Security & Identity (安全与身份 · 6 枚) ═════════════════════ */
  m('m_profile_architect', 'M-35', '形象完备', 'Profile Architect', '完善个人头像与简介名片，在社区留下清晰印记。', 'Completed your public profile with both avatar and bio.', 'stone', 'community', 'profile_completed', 1, 14, 'r_profile_bust', 'octagon'),
  m('m_guardian_2fa', 'M-36', '双因子卫士', '2FA Guardian', '开启 TOTP 双重身份验证，为数字资产筑牢安全防线。', 'Enabled TOTP two-factor authentication to protect your account.', 'ink', 'community', 'has_totp_2fa', 1, 15, 'r_shield_lock', 'shield'),
  m('m_seal_engraver', 'M-37', '方印篆刻师', 'Seal Engraver', '铸造并拥有一枚属于自己的定制瑞士方印。', 'Forged a bespoke personal Swiss square seal.', 'vermilion', 'collection', 'has_custom_seal', 1, 16, 'm_vermilion_seal', 'diamond'),
  m('m_vanity_holder', 'M-25', '靓号藏主', 'Vanity Holder', '持有稀有靓号或特选短号 UID，彰显独特数字坐标。', 'Holds a rare vanity or collector numeric UID at Shanse.', 'vermilion', 'collection', 'has_vanity_uid', 1, 17, 'm_vanity_holder', 'diamond'),
  m('m_circle_explorer_3', 'M-38', '板块漫游', 'Board Explorer', '关注 3 个以上论坛板块，探索多元独立兴趣领地。', 'Followed 3+ active forum boards across Shanse.', 'stone', 'community', 'circles_joined', 3, 18, 'm_pathfinder', 'hexagon'),
  m('m_circle_explorer_10', 'M-39', '全域旅人', 'Realm Traveler', '关注 10 个以上论坛板块，足迹遍及山色各方领地。', 'Followed 10+ active forum boards spanning the Shanse landscape.', 'ink', 'community', 'circles_joined', 10, 19, 'm_pathfinder', 'hexagon'),

  /* ══ 3. Check-in & Persistence Ladder (签到修行 · 13 枚) ═════════════════════ */
  m('m_first_step', 'M-01', '初入山门', 'First Footstep', '完成首次每日签到，正式开启山色社区修行。', 'Completed your first daily check-in at Shanse.', 'stone', 'checkin', 'checkins_total', 1, 20, 'm_first_step', 'octagon'),
  m('m_checkin_3d', 'M-40', '三日新芽', 'Three Mornings', '累计完成 3 日社区签到，养成轻盈晨间习惯。', 'Accumulated 3 total community check-in days.', 'stone', 'checkin', 'checkins_total', 3, 21, 'm_first_step', 'hexagon'),
  m('m_seven_dawns', 'M-02', '晨钟七日', 'Seven Dawns', '达成连续 7 日不间断签到，晨光相伴。', 'Maintained a 7-day consecutive check-in streak.', 'stone', 'checkin', 'checkin_streak', 7, 22, 'm_seven_dawns', 'octagon'),
  m('m_checkin_14d', 'M-41', '双周不怠', 'Fortnight Regular', '累计完成 14 日社区签到，日复一日步履不停。', 'Accumulated 14 total check-in days.', 'stone', 'checkin', 'checkins_total', 14, 23, 'm_seven_dawns', 'hexagon'),
  m('m_streak_14', 'M-42', '连签十四', 'Fortnight Streak', '达成连续 14 日不断签记录，毅力初显锋芒。', 'Maintained a 14-day unbroken check-in streak.', 'ink', 'checkin', 'checkin_streak', 14, 24, 'm_seven_dawns', 'diamond'),
  m('m_checkin_21d', 'M-43', '习惯成章', 'Habit Formed', '累计完成 21 日社区签到，让阅读与互动成为日常。', 'Accumulated 21 check-in days to forge a lasting habit.', 'ink', 'checkin', 'checkins_total', 21, 25, 'm_steadfast_30', 'octagon'),
  m('m_steadfast_30', 'M-03', '寒暑不辍', 'Steadfast Thirty', '累计完成 30 日社区签到，恒心可鉴。', 'Accumulated 30 total check-in days.', 'ink', 'checkin', 'checkins_total', 30, 26, 'm_steadfast_30', 'octagon'),
  m('m_streak_30', 'M-44', '满月连签', 'Lunar Streak', '达成连续 30 日整月不断签壮举，风雨无阻。', 'Achieved a 30-day unbroken consecutive check-in streak.', 'vermilion', 'checkin', 'checkin_streak', 30, 27, 'm_steadfast_30', 'shield'),
  m('m_checkin_60d', 'M-45', '双月长明', 'Sixty Dawns', '累计完成 60 日社区签到，如常青松柏长驻山色。', 'Accumulated 60 total check-in days at Shanse.', 'ink', 'checkin', 'checkins_total', 60, 28, 'm_centurion_checkin', 'hexagon'),
  m('m_centurion_checkin', 'M-22', '百日朝圣', 'Hundred Dawns', '累计完成 100 日社区签到，与山色共历四季流转。', 'Accumulated 100 total check-in days through every season.', 'gold', 'checkin', 'checkins_total', 100, 29, 'm_centurion_checkin', 'octagon'),
  m('m_streak_100', 'M-46', '百日连绵', 'Centurion Streak', '连续 100 天无断签打卡，罕见的极致自律标杆。', 'Sustained an extraordinary 100-day unbroken check-in streak.', 'gold', 'checkin', 'checkin_streak', 100, 30, 'm_centurion_checkin', 'shield'),
  m('m_checkin_180d', 'M-47', '半载星辰', 'Half-Year Pilgrim', '累计完成 180 日社区签到，半年时光历历在目。', 'Accumulated 180 total check-in days.', 'vermilion', 'checkin', 'checkins_total', 180, 31, 'm_centurion_checkin', 'diamond'),
  m('m_checkin_365d', 'M-48', '全年全勤', 'Solar Year Legend', '累计完成 365 日社区签到，见证一整年星辰更迭。', 'Accumulated 365 total check-in days across the calendar.', 'gold', 'checkin', 'checkins_total', 365, 32, 'm_centurion_checkin', 'shield'),

  /* ══ 4. Writing, Showcases, Resources & Structured Creation (创作矩阵 · 15 枚) ══ */
  m('m_first_spark', 'M-15', '初露锋芒', 'First Thread', '在论坛发表首篇公开主题，迈出独立表达的第一步。', 'Published your very first public thread in the community forum.', 'stone', 'creation', 'threads_count', 1, 35, 'm_first_spark', 'octagon'),
  m('m_ink_and_pen', 'M-04', '笔耕墨韵', 'Ink & Pen', '在论坛累计发表 5 篇主题或获评精华主题。', 'Published 5+ forum threads or earned a featured thread.', 'ink', 'creation', 'threads_count', 5, 36, 'm_ink_and_pen', 'octagon'),
  m('m_threads_10', 'M-49', '十篇成集', 'Ten Folio', '在论坛累计发表 10 篇公开主题，思绪渐成文集。', 'Published 10+ public threads across forum boards.', 'ink', 'creation', 'threads_count', 10, 37, 'm_ink_and_pen', 'hexagon'),
  m('m_threads_25', 'M-50', '高产作者', 'Prolific Writer', '在论坛累计发表 25 篇公开主题，笔力源源不绝。', 'Published 25+ public forum threads.', 'vermilion', 'creation', 'threads_count', 25, 38, 'm_ink_and_pen', 'shield'),
  m('m_threads_50', 'M-51', '半百华章', 'Fifty Chapters', '在论坛累计发表 50 篇公开主题，撑起社区内容脊梁。', 'Published 50+ public threads enriching the community.', 'vermilion', 'creation', 'threads_count', 50, 39, 'm_ink_and_pen', 'diamond'),
  m('m_threads_100', 'M-52', '百篇巨匠', 'Centurion Author', '在论坛累计发表 100 篇公开主题，著作等身的社区大师。', 'Published 100+ public threads — a monumental literary legacy.', 'gold', 'creation', 'threads_count', 100, 40, 'm_ink_and_pen', 'shield'),
  m('m_featured_beacon', 'M-18', '精华灯塔', 'Featured Beacon', '至少有 1 篇论坛主题获评官方「精华」，成为社区标杆内容。', 'Earned an official Featured highlight on at least one forum thread.', 'vermilion', 'creation', 'featured_threads', 1, 41, 'm_featured_beacon', 'octagon'),
  m('m_featured_3', 'M-53', '三度加精', 'Triple Featured', '累计 3 篇论坛主题入选官方「精华」，精品频出。', 'Earned Featured status on 3+ forum threads.', 'vermilion', 'creation', 'featured_threads', 3, 42, 'm_featured_beacon', 'shield'),
  m('m_featured_10', 'M-54', '十佳精华', 'Hall of Features', '累计 10 篇论坛主题获评官方「精华」，殿堂级创作者。', 'Earned Featured status on 10+ forum threads.', 'gold', 'creation', 'featured_threads', 10, 43, 'm_featured_beacon', 'shield'),
  m('m_showcase_1', 'M-55', '初展锋芒', 'First Showcase', '在论坛发布首篇「作品展示」主题，亮出你的匠心造物。', 'Published your first Showcase thread in the forum.', 'stone', 'creation', 'showcases_posted', 1, 44, 'r_bauhaus_prism', 'diamond'),
  m('m_showcase_5', 'M-56', '匠心展馆', 'Curated Studio', '累计发布 5 篇「作品展示」主题，打造个人造物展厅。', 'Published 5+ Showcase threads highlighting original craft.', 'vermilion', 'creation', 'showcases_posted', 5, 45, 'r_bauhaus_prism', 'shield'),
  m('m_resource_1', 'M-57', '开源共享', 'Open Resource', '发布首篇「资源分享」主题，慷慨传递工具与干货。', 'Shared your first structured Resource thread with the community.', 'stone', 'creation', 'resources_shared', 1, 46, 'r_vault_key', 'hexagon'),
  m('m_resource_5', 'M-58', '宝库筑造', 'Archive Builder', '累计发布 5 篇「资源分享」主题，沉淀社区知识宝库。', 'Shared 5+ structured Resource threads.', 'ink', 'creation', 'resources_shared', 5, 47, 'r_vault_key', 'shield'),
  m('m_question_1', 'M-59', '虚心求索', 'Curious Mind', '在论坛发起首篇「问答求助」主题，好问则裕。', 'Asked your first structured Q&A question in the forum.', 'stone', 'creation', 'questions_asked', 1, 48, 'm_first_spark', 'diamond'),
  m('m_question_5', 'M-60', '问题猎手', 'Inquiry Seeker', '累计发起 5 篇高质量「问答求助」主题，激发深度思辨。', 'Initiated 5+ Q&A threads sparking technical discussions.', 'ink', 'creation', 'questions_asked', 5, 49, 'm_first_spark', 'hexagon'),

  /* ══ 5. Dialogue, Comments, Guestbook & Civic Widgets (互动交流 · 17 枚) ══════ */
  m('m_replies_1', 'M-61', '初次发声', 'First Reply', '在论坛发表首条公开回复，加入面对面的社区对话。', 'Posted your very first forum reply.', 'stone', 'community', 'circle_replies', 1, 51, 'm_warm_echo', 'octagon'),
  m('m_warm_echo', 'M-16', '热忱回响', 'Active Voice', '在论坛与文章评论区累计发表 10 条真诚回复与互动。', 'Posted 10+ thoughtful replies across forum and blog comments.', 'stone', 'community', 'replies_and_comments', 10, 52, 'm_warm_echo', 'octagon'),
  m('m_replies_25', 'M-62', '热心讨论', 'Engaged Debater', '在论坛累计发表 25 条互动回复，让话题持续升温。', 'Contributed 25+ replies inside forum boards.', 'ink', 'community', 'circle_replies', 25, 53, 'm_warm_echo', 'hexagon'),
  m('m_dialogue_weaver', 'M-17', '妙语连珠', 'Dialogue Weaver', '累计贡献 50 条高质量社区回复或文章评论，编织思想脉络。', 'Contributed 50+ replies and comments weaving vibrant community dialogues.', 'ink', 'community', 'replies_and_comments', 50, 54, 'm_dialogue_weaver', 'octagon'),
  m('m_replies_100', 'M-63', '百回辩才', 'Hundred Echoes', '累计发表 100 条社区回复与评论，活跃于每场精彩交流。', 'Posted 100+ replies and comments across Shanse.', 'vermilion', 'community', 'replies_and_comments', 100, 55, 'm_dialogue_weaver', 'shield'),
  m('m_replies_300', 'M-64', '社区话匣', 'Voice of Shanse', '累计发表 300 条社区回复与评论，不可或缺的灵魂对话者。', 'Posted 300+ replies and comments — a true pillar of discourse.', 'gold', 'community', 'replies_and_comments', 300, 56, 'm_dialogue_weaver', 'shield'),
  m('m_blog_cmt_1', 'M-65', '读者首评', 'First Blog Note', '在博客文章评论区留下首条正式读后感。', 'Published your first comment on a Shanse blog article.', 'stone', 'community', 'blog_comments', 1, 57, 'm_guestbook_footprint', 'hexagon'),
  m('m_blog_cmt_5', 'M-66', '专栏常客', 'Regular Reader', '在博客文章累计发表 5 条深度评论，与作者隔空共振。', 'Published 5+ thoughtful comments on blog articles.', 'ink', 'community', 'blog_comments', 5, 58, 'm_guestbook_footprint', 'hexagon'),
  m('m_blog_cmt_20', 'M-67', '深度书评', 'Literary Critic', '在博客文章累计发表 20 条正式评论，堪称长文知音。', 'Published 20+ blog article comments.', 'vermilion', 'community', 'blog_comments', 20, 59, 'm_guestbook_footprint', 'shield'),
  m('m_guestbook_footprint', 'M-19', '山色留痕', 'Guestbook Footprint', '在全站公共留言墙留下正式足迹，铭刻与山色的相遇。', 'Left a published footprint on the Shanse public guestbook wall.', 'stone', 'community', 'guestbook_posts', 1, 60, 'm_guestbook_footprint', 'octagon'),
  m('m_guestbook_3', 'M-68', '三顾留痕', 'Returning Guest', '在公共留言墙累计留下 3 条正式印记，常回来看看。', 'Left 3+ published entries on the guestbook wall.', 'ink', 'community', 'guestbook_posts', 3, 61, 'm_guestbook_footprint', 'diamond'),
  m('m_guestbook_10', 'M-69', '石碑常铭', 'Wall Chronicler', '在公共留言墙累计留下 10 条正式足迹，镌刻时光长卷。', 'Left 10+ published entries on the guestbook wall.', 'vermilion', 'community', 'guestbook_posts', 10, 62, 'm_guestbook_footprint', 'shield'),
  m('m_poll_vote_1', 'M-70', '民意一票', 'First Ballot', '首次参与论坛投票表决，投出你的独立主张。', 'Cast your first vote in a community forum poll.', 'stone', 'community', 'polls_voted', 1, 63, 'r_ballot_cube', 'octagon'),
  m('m_poll_vote_10', 'M-71', '决策达人', 'Civic Voter', '累计参与 10 场社区投票，积极共建社区共识。', 'Participated in 10+ community polls.', 'ink', 'community', 'polls_voted', 10, 64, 'r_ballot_cube', 'hexagon'),
  m('m_poll_create_1', 'M-72', '议题发起', 'Poll Convenor', '首次发起「投票」主题，汇集社区成员真实声音。', 'Created your first interactive community poll thread.', 'ink', 'community', 'polls_created', 1, 65, 'r_ballot_cube', 'diamond'),
  m('m_debate_1', 'M-73', '思辨入局', 'Debate Contender', '在论坛「辩论」主题亮明立场，理性交锋碰撞火花。', 'Declared a stance in a structured community debate.', 'vermilion', 'community', 'debates_joined', 1, 66, 'r_debate_scales', 'diamond'),
  m('m_event_rsvp_1', 'M-74', '赴约同行', 'Event Participant', '首次报名参加论坛「活动」议程，线下线上共聚山色。', 'RSVPed to join a community forum event.', 'vermilion', 'community', 'events_rsvped', 1, 67, 'r_calendar_gate', 'hexagon'),

  /* ══ 6. Reputation, Reactions, Q&A & Bounties (声望与认可 · 11 枚) ═══════════ */
  m('m_react_give_1', 'M-75', '初递赞许', 'First Applause', '首次为他人主题或回复点下表态认可，传递善意。', 'Gave your first appreciation reaction to a fellow member.', 'stone', 'reputation', 'reactions_given', 1, 70, 'm_beloved_creator', 'octagon'),
  m('m_react_give_25', 'M-76', '暖心点赞', 'Warm Supporter', '累计送出 25 次赞许表态，让好内容被更多人看见。', 'Shared 25+ positive reactions across threads and replies.', 'ink', 'reputation', 'reactions_given', 25, 71, 'm_beloved_creator', 'hexagon'),
  m('m_react_give_100', 'M-77', '社区鼓手', 'Cheerleader', '累计送出 100 次赞许表态，社区氛围的活力引擎。', 'Shared 100+ positive reactions supporting fellow creators.', 'vermilion', 'reputation', 'reactions_given', 100, 72, 'm_beloved_creator', 'diamond'),
  m('m_react_recv_10', 'M-78', '初获共鸣', 'First Resonance', '发表的主题与回复累计收获 10 次社区表态赞许。', 'Earned 10+ total reactions on your threads and replies.', 'stone', 'reputation', 'reactions_received', 10, 73, 'm_first_spark', 'hexagon'),
  m('m_react_recv_50', 'M-79', '备受好评', 'Crowd Favorite', '主题与回复累计收获 50 次社区表态赞许，口碑出众。', 'Earned 50+ total reactions from the community.', 'ink', 'reputation', 'reactions_received', 50, 74, 'm_featured_beacon', 'hexagon'),
  m('m_react_recv_200', 'M-80', '万众喝彩', 'Standing Ovation', '主题与回复累计收获 200 次社区表态赞许，众口交赞。', 'Earned 200+ total reactions across your community works.', 'gold', 'reputation', 'reactions_received', 200, 75, 'r_trophy_chalice', 'shield'),
  m('m_sage_answers', 'M-05', '解惑宗师', 'Sage of Answers', '在论坛问答中回复被采纳为最佳答案。', 'Had an answer accepted as the best solution in Q&A.', 'vermilion', 'reputation', 'qa_accepted', 1, 76, 'm_sage_answers', 'octagon'),
  m('m_qa_accepted_3', 'M-81', '三解迷津', 'Problem Solver', '累计 3 次在论坛问答中被采纳为最佳答案。', 'Had 3+ answers accepted as best solutions in Q&A.', 'vermilion', 'reputation', 'qa_accepted', 3, 77, 'm_sage_answers', 'shield'),
  m('m_qa_accepted_10', 'M-82', '百科导师', 'Grand Mentor', '累计 10 次获评最佳答案，社区公认的技术与百科导师。', 'Had 10+ answers accepted as best solutions.', 'gold', 'reputation', 'qa_accepted', 10, 78, 'm_sage_answers', 'shield'),
  m('m_bounty_win_1', 'M-83', '首揭悬赏', 'First Bounty', '凭借精准解答首次赢得论坛山石悬赏奖励。', 'Won your first Shanshi Q&A bounty.', 'vermilion', 'reputation', 'bounties_won', 1, 79, 'r_trophy_chalice', 'diamond'),
  m('m_bounty_win_5', 'M-84', '赏金猎手', 'Bounty Hunter', '累计 5 次攻克难题并赢得社区山石悬赏。', 'Won 5+ Shanshi Q&A bounties.', 'gold', 'reputation', 'bounties_won', 5, 80, 'r_trophy_chalice', 'shield'),

  /* ══ 7. Social, Guild, Invites & Paid Knowledge (人脉与共建 · 9 枚) ══════════ */
  m('m_pathfinder', 'M-07', '伯乐引路', 'Pathfinder', '成功邀请好友注册并激活加入山色社区。', 'Invited a new member who activated their account.', 'ink', 'community', 'invited_users', 1, 82, 'm_pathfinder', 'octagon'),
  m('m_invite_3', 'M-85', '三友同行', 'Trio Guide', '成功邀请 3 位好友激活加入山色，志同道合。', 'Invited 3+ active members to join Shanse.', 'ink', 'community', 'invited_users', 3, 83, 'm_envoy_guild', 'hexagon'),
  m('m_envoy_guild', 'M-21', '引路使者', 'Community Envoy', '成功邀请 5 位以上好友注册并激活，壮大山色同好社群。', 'Successfully invited 5+ active members to join the Shanse community.', 'vermilion', 'community', 'invited_users', 5, 84, 'm_envoy_guild', 'octagon'),
  m('m_invite_10', 'M-86', '十方引路', 'Tenfold Herald', '成功邀请 10 位以上好友加入山色，社区口碑传播者。', 'Invited 10+ active members to the community.', 'vermilion', 'community', 'invited_users', 10, 85, 'm_envoy_guild', 'shield'),
  m('m_invite_25', 'M-87', '布道先驱', 'Grand Evangelist', '成功邀请 25 位以上活跃成员，影响深远的引路领袖。', 'Invited 25+ active members — a legendary community evangelist.', 'gold', 'community', 'invited_users', 25, 86, 'm_envoy_guild', 'shield'),
  m('m_circle_founder', 'M-08', '跨版开荒', 'Board Pioneer', '在 3 个不同论坛板块发表公开主题，跨领域开启高质量讨论。', 'Published public threads across 3+ distinct forum boards.', 'vermilion', 'community', 'boards_posted', 3, 87, 'm_circle_founder', 'octagon'),
  m('m_circle_create_3', 'M-88', '全域笔耕', 'Forum Pillar', '在 6 个不同论坛板块发表公开主题，成为活跃多领域的社区中坚。', 'Published public threads across 6+ distinct forum boards.', 'gold', 'community', 'boards_posted', 6, 88, 'm_circle_founder', 'shield'),
  m('m_unlock_buy_1', 'M-89', '求知解锁', 'Knowledge Seeker', '首次使用山石解锁付费深度资源帖，尊重原创价值。', 'Unlocked your first Shanshi-gated premium resource.', 'stone', 'economy', 'resource_unlocks_bought', 1, 89, 'r_vault_key', 'octagon'),
  m('m_unlock_sell_5', 'M-90', '知识变现', 'Knowledge Artisan', '创作的付费深度资源累计被社区成员解锁 5 次以上。', 'Had your premium resources unlocked 5+ times by readers.', 'gold', 'economy', 'resource_unlocks_sold', 5, 90, 'r_vault_key', 'shield'),

  /* ══ 8. Shanshi Economy, Levels & Patronage (经济与境界 · 21 枚) ═════════════ */
  m('m_level_2', 'M-91', '青岚初升', 'Mist Ascendant', '成长境界晋升至 LV.2「青岚」，解锁方印铸造权限。', 'Ascended to Growth Level 2 (Mist).', 'stone', 'economy', 'coin_level', 2, 92, 'm_summit_ascendant', 'octagon'),
  m('m_level_3', 'M-92', '松声入耳', 'Pine Resonant', '成长境界晋升至 LV.3「松声」，开启市集道具专属折扣礼遇。', 'Ascended to Growth Level 3 (Pine) and unlocked Market item discounts.', 'ink', 'economy', 'coin_level', 3, 93, 'm_summit_ascendant', 'hexagon'),
  m('m_level_4', 'M-93', '云岫高致', 'Ridge Wayfarer', '成长境界晋升至 LV.4「云岫」，获赠额外邀请配额。', 'Ascended to Growth Level 4 (Ridge).', 'ink', 'economy', 'coin_level', 4, 94, 'm_summit_ascendant', 'diamond'),
  m('m_summit_ascendant', 'M-24', '登峰造极', 'Summit Ascendant', '成长境界晋升至 LV.5「叠峰」及以上，位列社区高阶行者。', 'Ascended to Growth Level 5 (Summit) or higher in the Shanse ladder.', 'gold', 'economy', 'coin_level', 5, 95, 'm_summit_ascendant', 'octagon'),
  m('m_level_6', 'M-94', '观澜博雅', 'Tide Sovereign', '成长境界晋升至 LV.6「观澜」，打赏零损耗尊享权益。', 'Ascended to Growth Level 6 (Tide) with zero tip burn.', 'vermilion', 'economy', 'coin_level', 6, 96, 'm_summit_ascendant', 'shield'),
  m('m_level_7', 'M-95', '听泉涤尘', 'Spring Listener', '成长境界晋升至 LV.7「听泉」，步入林泉清雅新境。', 'Ascended to Growth Level 7 (Spring).', 'ink', 'economy', 'coin_level', 7, 97, 'm_summit_ascendant', 'hexagon'),
  m('m_level_10', 'M-133', '溪月澄明', 'Brook Clarity', '成长境界晋升至 LV.10「溪月」，获赠自建板块配额与十境礼遇。', 'Ascended to Growth Level 10 (Brook) with bonus board quota.', 'ink', 'economy', 'coin_level', 10, 98, 'm_summit_ascendant', 'hexagon'),
  m('m_level_15', 'M-134', '晴雪凌霜', 'Snow Ascendant', '成长境界晋升至 LV.15「晴雪」，跻身三十境中坚高阶。', 'Ascended to Growth Level 15 (Snow) in the 30-tier Shanse ladder.', 'vermilion', 'economy', 'coin_level', 15, 99, 'm_summit_ascendant', 'diamond'),
  m('m_level_20', 'M-135', '绝顶揽胜', 'Apex Sovereign', '成长境界晋升至 LV.20「绝顶」，览尽二十重山色气象。', 'Ascended to Growth Level 20 (Apex) with commanding community perks.', 'vermilion', 'economy', 'coin_level', 20, 100, 'm_summit_ascendant', 'octagon'),
  m('m_level_25', 'M-136', '昆仑柱石', 'Kunlun Pillar', '成长境界晋升至 LV.25「昆仑」，屹立社区巍峨柱石之位。', 'Ascended to Growth Level 25 (Kunlun) as a community pillar.', 'gold', 'economy', 'coin_level', 25, 101, 'm_summit_ascendant', 'shield'),
  m('m_level_30', 'M-137', '山色圆满', 'Shanse Apex', '登顶最高成长境界 LV.30「山色」，历尽三十境至臻宗师。', 'Reached the pinnacle Growth Level 30 (Shanse) across all 30 tiers.', 'gold', 'economy', 'coin_level', 30, 102, 'm_summit_ascendant', 'shield'),
  m('m_earned_500', 'M-96', '小有积蓄', 'Stone Purse', '累计通过活跃与创作获取 500 枚以上山石。', 'Earned 500+ cumulative Shanshi.', 'stone', 'economy', 'coin_earned_total', 500, 103, 'm_mountain_artisan', 'octagon'),
  m('m_mountain_artisan', 'M-23', '山石行家', 'Shanshi Collector', '通过社区活跃与创作累计获取 1,000 枚以上山石收益。', 'Earned 1,000+ cumulative Shanshi through active community participation.', 'ink', 'economy', 'coin_earned_total', 1000, 104, 'm_mountain_artisan', 'octagon'),
  m('m_earned_5000', 'M-97', '五千富矿', 'Rich Vein', '累计获取 5,000 枚以上山石收益，矿藏丰沛。', 'Earned 5,000+ cumulative Shanshi.', 'vermilion', 'economy', 'coin_earned_total', 5000, 105, 'm_mountain_artisan', 'hexagon'),
  m('m_earned_20000', 'M-98', '万石巨擘', 'Shanshi Tycoon', '累计获取 20,000 枚以上山石收益，山色经济巨擘。', 'Earned 20,000+ cumulative Shanshi across your journey.', 'gold', 'economy', 'coin_earned_total', 20000, 106, 'm_mountain_artisan', 'shield'),
  m('m_spent_500', 'M-99', '市集行客', 'Market Patron', '在山石市集、打赏与铸造中累计流通消耗 500 枚以上山石。', 'Circulated and spent 500+ Shanshi across the ecosystem.', 'stone', 'economy', 'coin_spent_total', 500, 107, 'm_generous_patron', 'hexagon'),
  m('m_spent_3000', 'M-100', '豪掷千石', 'Grand Spender', '累计流通消耗 3,000 枚以上山石，助力社区经济繁荣。', 'Spent 3,000+ Shanshi fueling community circulation.', 'gold', 'economy', 'coin_spent_total', 3000, 108, 'm_generous_patron', 'shield'),
  m('m_tip_count_5', 'M-101', '五度赠石', 'Fivefold Giver', '累计向社区创作者发起 5 次以上赞赏打赏。', 'Sent 5+ individual Shanshi tips to creators.', 'ink', 'economy', 'tips_sent_count', 5, 109, 'm_generous_patron', 'diamond'),
  m('m_generous_patron', 'M-06', '慷慨赠石', 'Generous Patron', '累计向社区创作者打赏赠出 50 枚以上山石。', 'Tipped 50+ Shanshi to fellow creators.', 'vermilion', 'economy', 'tips_sent_sum', 50, 110, 'm_generous_patron', 'octagon'),
  m('m_beloved_creator', 'M-20', '众望所归', 'Beloved Creator', '凭借优质创作累计获得社区成员打赏 100 枚以上山石。', 'Received 100+ Shanshi in creator tips from appreciative members.', 'gold', 'reputation', 'tips_received_sum', 100, 111, 'm_beloved_creator', 'octagon'),
  m('m_tip_recv_500', 'M-102', '五百赞赏', 'Acclaimed Muse', '凭借卓越创作累计获得社区打赏 500 枚以上山石。', 'Received 500+ Shanshi in tips from appreciative readers.', 'gold', 'reputation', 'tips_received_sum', 500, 112, 'm_beloved_creator', 'shield'),

  /* ══ 9. Shanshi Arcade Mastery (游艺挑战 · 16 枚) ═══════════════════════════ */
  m('m_quarry_1', 'M-103', '初探矿脉', 'Quarry Initiate', '在采石工坊首次开启原石盲盒，试探山石气运。', 'Completed your first Quarry blind-box draw.', 'stone', 'arcade', 'quarry_plays', 1, 115, 'r_quarry_pick', 'octagon'),
  m('m_quarry_10', 'M-104', '采石熟手', 'Quarry Artisan', '在采石工坊累计开启 10 次原石盲盒。', 'Completed 10+ Quarry blind-box draws.', 'ink', 'arcade', 'quarry_plays', 10, 116, 'r_quarry_pick', 'hexagon'),
  m('m_quarry_50', 'M-105', '矿场大亨', 'Quarry Baron', '在采石工坊累计开启 50 次原石盲盒，掘石如流。', 'Completed 50+ Quarry draws in search of rare relics.', 'gold', 'arcade', 'quarry_plays', 50, 117, 'r_quarry_pick', 'shield'),
  m('m_code_win_1', 'M-106', '初破玄机', 'First Decipher', '在「山色密码破译」首次成功破译 4 位密文。', 'Won your first Swiss Codebreaker game.', 'stone', 'arcade', 'codebreaker_wins', 1, 118, 'm_code_master', 'diamond'),
  m('m_code_master', 'M-13', '破译神算', 'Codebreaker', '在游艺「山色密码破译」累计胜出 3 局，或于采石盲盒罕见开出。', 'Won 3+ Codebreaker games or uncovered from the Quarry.', 'vermilion', 'arcade', 'codebreaker_wins', 3, 119, 'm_code_master', 'octagon'),
  m('m_code_win_10', 'M-107', '密码宗师', 'Cipher Grandmaster', '在「山色密码破译」累计胜出 10 局，逻辑缜密如钟表。', 'Won 10+ Swiss Codebreaker challenges.', 'gold', 'arcade', 'codebreaker_wins', 10, 120, 'm_code_master', 'shield'),
  m('m_mines_win_1', 'M-108', '排雷初捷', 'First Extraction', '在「山石探矿」首次安全兑现收益或完美通关。', 'Successfully cashed out or cleared a Shanshi Mines board.', 'stone', 'arcade', 'mines_wins', 1, 121, 'r_mine_radar', 'hexagon'),
  m('m_mines_win_10', 'M-109', '扫石专家', 'Mines Specialist', '在「山石探矿」累计 10 局成功撤离获利，胆大心细。', 'Secured 10+ winning extractions in Shanshi Mines.', 'vermilion', 'arcade', 'mines_wins', 10, 122, 'r_mine_radar', 'shield'),
  m('m_arcade_veteran', 'M-26', '游艺达人', 'Arcade Veteran', '在山石游艺厅累计完成 20 局任意游艺挑战。', 'Completed 20+ sessions across the Shanshi Arcade.', 'ink', 'arcade', 'arcade_plays', 20, 123, 'm_arcade_veteran', 'octagon'),
  m('m_arcade_100', 'M-110', '游艺传奇', 'Arcade Legend', '在山石游艺厅累计完成 100 局精密博弈与探索。', 'Completed 100+ total sessions in the Shanshi Arcade.', 'gold', 'arcade', 'arcade_plays', 100, 124, 'm_arcade_veteran', 'shield'),
  m('m_wheel_spin_1', 'M-127', '初转星盘', 'First Spin', '在「瑞士精密大转盘」完成首次旋转，开启精密刻度气运之旅。', 'Completed your first spin on the Swiss Fortune Wheel.', 'stone', 'arcade', 'wheel_plays', 1, 125, 'r_fortune_wheel', 'octagon'),
  m('m_wheel_jackpot', 'M-128', '天选指针', 'Chosen Pointer', '在「瑞士精密大转盘」累计 3 次命中 3× 及以上高倍扇区暴击。', 'Landed 3× or higher multiplier hits 3+ times on the Fortune Wheel.', 'gold', 'arcade', 'wheel_big_wins', 3, 125, 'r_fortune_wheel', 'shield'),
  m('m_blackjack_win_1', 'M-129', '牌局新锐', 'Table Rookie', '在「瑞士二十一点」赢得首场牌局胜利，沉稳决断。', 'Won your first hand of Swiss Blackjack.', 'stone', 'arcade', 'blackjack_wins', 1, 125, 'r_blackjack_ace', 'diamond'),
  m('m_blackjack_ace', 'M-130', '黑杰克大师', 'Blackjack Master', '在「瑞士二十一点」累计胜出 10 局，洞悉牌靴节奏的牌桌大师。', 'Secured 10+ winning hands in Swiss Blackjack.', 'vermilion', 'arcade', 'blackjack_wins', 10, 125, 'r_blackjack_ace', 'shield'),
  m('m_hilo_win_1', 'M-131', '顺势而为', 'Trend Rider', '在「高低牌链」首次成功判断走势并提石落袋。', 'Completed your first winning cashout in Hi-Lo Cascade.', 'stone', 'arcade', 'hilo_wins', 1, 125, 'r_hilo_cascade', 'hexagon'),
  m('m_hilo_streak', 'M-132', '牌链猎手', 'Cascade Hunter', '在「高低牌链」累计 10 局顺势收官获利，直觉与概率兼具。', 'Secured 10+ winning cashouts in Hi-Lo Cascade.', 'vermilion', 'arcade', 'hilo_wins', 10, 125, 'r_hilo_cascade', 'shield'),

  /* ══ 10. Collectors Meta-Medals (收藏图鉴 · 6 枚) ════════════════════════════ */
  m('m_frames_1', 'M-111', '初戴标框', 'First Frame', '收藏并拥有首款瑞士工业或动态头像框。', 'Collected your very first avatar frame.', 'stone', 'collection', 'frames_owned', 1, 126, 'r_frame_gallery', 'octagon'),
  m('m_frames_5', 'M-112', '框艺藏家', 'Frame Connoisseur', '累计收藏 5 款不同风格的专属头像框。', 'Collected 5+ distinct avatar frames.', 'vermilion', 'collection', 'frames_owned', 5, 127, 'r_frame_gallery', 'diamond'),
  m('m_frames_15', 'M-113', '光影衣橱', 'Gallery Wardrobe', '累计收藏 15 款以上头像框，随心切换百变视觉装扮。', 'Collected 15+ avatar frames in your personal gallery.', 'gold', 'collection', 'frames_owned', 15, 128, 'r_frame_gallery', 'shield'),
  m('m_medals_5', 'M-114', '五章齐辉', 'Five Medallions', '累计解锁或铸造 5 枚不同勋章，初具藏家气象。', 'Collected 5+ medals in your personal vault.', 'ink', 'collection', 'medals_owned', 5, 129, 'r_trophy_chalice', 'hexagon'),
  m('m_medals_15', 'M-115', '勋章博藏', 'Medal Curator', '累计收藏 15 枚以上勋章，见证多维活跃历程。', 'Collected 15+ medals across the Shanse ecosystem.', 'vermilion', 'collection', 'medals_owned', 15, 130, 'r_trophy_chalice', 'diamond'),
  m('m_medals_30', 'M-116', '满堂星耀', 'Grand Collector', '累计收藏 30 枚以上勋章，熠熠生辉的荣誉殿堂。', 'Collected 30+ medals — an iconic hall of honor.', 'gold', 'collection', 'medals_owned', 30, 131, 'r_trophy_chalice', 'shield'),

  /* ══ 11. Market-Forged Collectibles (市集典藏铸造 · 10 枚) ══════════════════ */
  m('m_vermilion_seal', 'M-09', '朱砂孤印', 'Vermilion Seal', '山石市集典藏铸造。朱砂方章几何徽记，醒目夺伦。', 'Market-forged vermilion square seal emblem.', 'vermilion', 'shop', '', 0, 135, 'm_vermilion_seal', 'octagon', { sourceType: 'shop', price: 180, maxSupply: 0 }),
  m('m_obsidian_peaks', 'M-10', '玄墨双峰', 'Obsidian Peaks', '山石市集典藏铸造。呼应「山色」叠峰意象的墨黑几何章。', 'Market-forged twin peaks obsidian geometric emblem.', 'ink', 'shop', '', 0, 136, 'm_obsidian_peaks', 'octagon', { sourceType: 'shop', price: 320, maxSupply: 0 }),
  m('m_swiss_caliper', 'M-11', '精密刻度', 'Swiss Caliper', '山石市集限量铸造。瑞士工业游标刻度美学典藏章。', 'Limited edition Swiss industrial vernier precision emblem.', 'gold', 'shop', '', 0, 137, 'm_swiss_caliper', 'octagon', { sourceType: 'shop', price: 480, maxSupply: 100 }),
  m('m_two_letter', 'M-12', '双字藏家', 'Two-Letter Collector', '山石市集限量铸造。致敬 Shanse 稀有双字母数字藏品。', 'Limited collector emblem celebrating rare two-letter domains.', 'gold', 'shop', '', 0, 138, 'm_two_letter', 'octagon', { sourceType: 'shop', price: 880, maxSupply: 50 }),
  m('m_shop_bauhaus_prism', 'M-117', '包豪斯棱镜', 'Bauhaus Prism', '山石市集铸造。致敬理性几何与功能主义的立体棱镜章。', 'Market-forged sculptural prism honoring Bauhaus rationalism.', 'ink', 'shop', '', 0, 139, 'r_bauhaus_prism', 'diamond', { sourceType: 'shop', price: 240, maxSupply: 0 }),
  m('m_shop_jade_mountain', 'M-118', '青玉山峦', 'Jade Peaks', '山石市集铸造。东方层峦意象与建筑切面融合的温润雕章。', 'Market-forged mountain relief uniting Eastern peaks with Swiss facets.', 'stone', 'shop', '', 0, 140, 'm_obsidian_peaks', 'hexagon', { sourceType: 'shop', price: 260, maxSupply: 0 }),
  m('m_shop_solar_dial', 'M-119', '日晷刻度', 'Solar Dial', '山石市集限量铸造。精密星盘与日晷时刻交错的典藏金章。', 'Limited edition celestial sundial precision emblem.', 'gold', 'shop', '', 0, 141, 'm_centurion_checkin', 'diamond', { sourceType: 'shop', price: 560, maxSupply: 80 }),
  m('m_shop_cyber_monolith', 'M-120', '赛博方碑', 'Cyber Monolith', '山石市集限量铸造。冷冽枪灰与朱砂核心交织的未来方碑。', 'Limited forged monolith combining gunmetal alloy and vermilion core.', 'vermilion', 'shop', '', 0, 142, 'm_genesis_pillar', 'hexagon', { sourceType: 'shop', price: 420, maxSupply: 120 }),
  m('m_shop_aurora_crest', 'M-121', '极光徽章', 'Aurora Crest', '山石市集限量铸造。灵感源自极地地磁星辉的立体八芒徽。', 'Limited edition crest inspired by polar magnetic starlight.', 'vermilion', 'shop', '', 0, 143, 'm_first_spark', 'shield', { sourceType: 'shop', price: 640, maxSupply: 60 }),
  m('m_shop_sovereign_cube', 'M-122', '主权魔方', 'Sovereign Cube', '山石市集极稀限量铸造。象征极客藏家身份的 24K 立体魔方。', 'Ultra-limited 24K collector isometric cube emblem.', 'gold', 'shop', '', 0, 144, 'm_arcade_veteran', 'shield', { sourceType: 'shop', price: 1280, maxSupply: 30 }),

  /* ══ 12. Founder Special Honors (站长特授荣誉 · 5 枚) ════════════════════════ */
  m('m_genesis_pillar', 'M-14', '山色元老', 'Genesis Pillar', '站长特别颁授荣誉勋章，致敬社区奠基者与核心共建人。', 'Special honor granted by the site founder to community pillars.', 'gold', 'honor', '', 0, 145, 'm_genesis_pillar', 'octagon', { sourceType: 'special' }),
  m('m_honor_bug_hunter', 'M-123', '漏洞猎手', 'Bug Hunter', '站长特别颁授，致谢发现并协助修复关键安全或系统漏洞的白帽守护者。', 'Founder honor awarded to members who reported critical bugs or security issues.', 'vermilion', 'honor', '', 0, 146, 'r_bug_shield', 'shield', { sourceType: 'special' }),
  m('m_honor_translator', 'M-124', '十语译者', 'Polyglot Scribe', '站长特别颁授，致谢为山色多语言本地化与跨文化传播贡献良多的译者。', 'Founder honor celebrating contributors to Shanse multi-language localization.', 'ink', 'honor', '', 0, 147, 'm_dialogue_weaver', 'hexagon', { sourceType: 'special' }),
  m('m_honor_open_source', 'M-125', '开源贡献者', 'Open Source Contributor', '站长特别颁授，致敬积极贡献代码、工具与设计资产的开源践行者。', 'Founder honor for open-source code, design, and tooling contributors.', 'vermilion', 'honor', '', 0, 148, 'm_swiss_caliper', 'diamond', { sourceType: 'special' }),
  m('m_honor_community_star', 'M-126', '年度山色之星', 'Star of Shanse', '站长年度最高荣誉特授，致敬全年最具影响力与温度的社区之星。', 'Annual highest founder distinction for the most inspiring community member.', 'gold', 'honor', '', 0, 149, 'm_founding_100', 'shield', { sourceType: 'special' }),
];

export const BUILTIN_MEDAL_KEYS = new Set(DEFAULT_MEDALS.map((item) => item.key));

export function getMedalRuleOperator(autoRule) {
  return MEDAL_AUTO_RULE_MAP.get(autoRule)?.operator || 'gte';
}

export function isMedalRuleSatisfied(autoRule, currentValue, threshold) {
  const th = Number(threshold || 0);
  if (!autoRule || th <= 0) return false;
  const val = Number(currentValue || 0);
  const op = getMedalRuleOperator(autoRule);
  if (op === 'lte') {
    return val > 0 && val <= th;
  }
  return val >= th;
}
