import { LEGAL_EFFECTIVE_DATE,
  LEGAL_UPDATED_DATE, LEGAL_POLICY_VERSION, type LegalLocaleBundle } from '../legalTypes'

export const LEGAL_DOCS_EN: LegalLocaleBundle = {
  terms: {
    kind: 'terms',
    code: 'DOC // 01',
    title: 'Terms of Service',
    subtitle: 'TERMS OF SERVICE · {siteTitle}',
    lead: 'These Terms of Service govern your access to and use of {siteTitle} ({siteUrl}), including all publications, APIs, member accounts, the Open Forum, Shanshi Market, the UID Vault, and Shanshi Arcade.',
    takeaways: [
      'Checking the consent box at registration confirms that you are at least 16 years old (or the age of digital consent in your jurisdiction) and accept these Terms, our Privacy Policy, and our Community Rules.',
      'You retain full copyright to your original posts, comments, threads, and media; {siteTitle} receives only a non-exclusive license to host, cache, index, and syndicate public content via RSS/JSON Feed.',
      'Shanshi ({currencySymbol}), 30 growth levels, 50 avatar frames, 138 medals, shop vouchers, and vanity UIDs are non-cash virtual community perks with zero monetary value—no real-money top-ups, cash-outs, or off-site trading.',
      'All six Shanshi Arcade (/arcade) games are server-verified non-cash entertainment; bots, multi-account farming, and any real-money gambling are strictly prohibited.',
    ],
    sections: [
      {
        id: 't-acceptance',
        num: '01',
        title: 'Scope & Acceptance of Terms',
        paragraphs: [
          'Welcome to {siteTitle} (canonical URL {siteUrl}, host {siteHost}, referred to as the "Site"). These Terms of Service ("Terms") form a binding agreement between you and the Site operator governing your use of all publishing, community, digital identity, virtual points, arcade, and API features.',
          'By browsing the Site, posting guest comments or guestbook notes, subscribing to newsletters, submitting friend-link applications or domain inquiries, or checking the required legal consent box during registration, you acknowledge that you have read and agreed to these Terms together with our Privacy Policy and Community Rules & Handbook. Our Community Rules are incorporated by reference into these Terms. If you disagree with any provision, stop using the Site immediately.',
          'To register a member account, you must be at least 16 years old or meet the minimum statutory age required to independently consent to online services in your jurisdiction.',
        ],
      },
      {
        id: 't-account-uid',
        num: '02',
        title: 'Accounts, Numeric UIDs, Security & Client Boundaries',
        paragraphs: [
          'Depending on operational policy, the Site may enable one or more registration channels simultaneously: open registration, manual approval, administrator invite codes, or member invite links (/i/:code). You must register with a compliant username, a valid deliverable email address, and a password of at least 8 characters. Impersonating staff, other members, or reserved system routes is forbidden.',
          'Each registered member receives a unique numeric UID (auto-incrementing from 1000 while skipping reserved and vanity patterns) plus a public digital profile card (/u/:uid). Numeric UIDs and vanity UIDs swapped through the UID Vault are platform-scoped usage identifiers—not standalone transferable property—and may never be sold, rented, or hoarded for cash or other consideration.',
        ],
        subsections: [
          {
            title: 'Credentials, 2FA & Account Responsibility',
            paragraphs: [
              'Passwords are stored strictly as salted scrypt hashes and never in plaintext. You can enable TOTP Two-Factor Authentication (2FA), manage one-time recovery codes, and inspect or revoke active sessions at any time in /me?tab=security.',
              'Except where caused directly by a verified server-side security defect, all posts, replies, votes, tips, bounty locks, shop redemptions, and arcade rounds executed under your credentials are deemed your actions. If you suspect unauthorized access, revoke sessions, rotate your password, and contact {contactEmail} immediately.',
            ],
          },
          {
            title: 'Browser Extensions & Automated Access Boundaries',
            paragraphs: [
              'You may browse, search, subscribe via official RSS / JSON Feed endpoints, or use ordinary reader-helper browser extensions that do not interfere with site integrity.',
              'Bulk scraping, bypassing security checks, rate limits, or access controls, scripted account registration, automated check-ins, automated posting/bounty sniping, and automated arcade play are strictly prohibited. Any Shanshi or virtual items acquired through automation may be revoked without prior notice.',
            ],
          },
        ],
      },
      {
        id: 't-lifecycle',
        num: '03',
        title: 'Account Suspension, Enforcement & Deletion Consequences',
        paragraphs: [
          'If your account violates these Terms or the Community Rules, we may remove or hide content, restrict board posting, claw back irregular Shanshi or items, revoke invite or arcade access, suspend the account temporarily, or permanently ban the account under our 4-tier enforcement ladder. All moderation actions are written to immutable audit logs.',
          'You may request account deletion at any time by writing to {contactEmail} and completing identity verification. Open Q&A bounties or active abuse investigations must be resolved before final closure.',
        ],
        bullets: [
          'Permanent erasure: your email address, password hash, 2FA secret, recovery codes, active sessions, and private profile details are irreversibly deleted per our Privacy Policy.',
          'Public discussion continuity: to avoid breaking multi-participant threads, previously published public topics and replies may remain attributed to an anonymized "Deleted Member" placeholder (you may delete your own removable content prior to closure).',
          'Virtual asset forfeiture: unspent Shanshi ({currencySymbol}), inventory vouchers, avatar frames, medals, custom seals, and vanity UID usage rights terminate permanently upon deletion with zero cash refund. Former usernames remain reserved to prevent impersonation.',
        ],
      },
      {
        id: 't-ugc-ip',
        num: '04',
        title: 'User-Generated Content (UGC), Copyright & Infringement Notices',
        paragraphs: [
          'You retain full copyright and intellectual property ownership of every original article, comment, guestbook note, forum topic, reply, poll, resource listing, custom seal, and uploaded image you create on the Site. We never claim ownership of your work.',
          'To operate the Site, you grant {siteTitle} a worldwide, non-exclusive, royalty-free, sublicensable (solely to hosting, CDN caching, and backup infrastructure) license to store, render, generate full-text search indexes and share cards, and distribute public posts via official RSS / JSON Feed. Deleting your content terminates this license going forward, subject to reasonable cache TTLs, offline backups, external search caches, and legally required audit retention.',
          'You represent that you hold the necessary rights to publish all submitted content. Reprints must credit original authors and respect source licenses. Uploading pirated software, unlicensed copyrighted files, or malicious payloads is prohibited, and the uploader bears full legal liability.',
          'The Site’s original editorial writing, source code, Double-S Ridge brand mark, hand-drawn Swiss vector icons, and three-theme design system remain protected intellectual property and may not be mirrored maliciously or misappropriated commercially.',
        ],
        callout: {
          tone: 'info',
          title: 'Copyright & Takedown Notice Procedure',
          body: 'If you believe content on the Site infringes your copyright, trademark, or other legal rights, send proof of ownership, exact infringing URLs, and contact details to {contactEmail}. Verified notices will be addressed promptly via removal, hiding, or delinking.',
        },
      },
      {
        id: 't-circles',
        num: '05',
        title: 'Open Forum Boards, Moderation, Q&A Bounties & Paid Resources',
        paragraphs: [
          'Our Open Forum (/forum, /f/:slug, and /t/:id) uses a flat single-level board hierarchy supporting public, restricted, and private boards across six structured thread formats: Discussion, Q&A Bounty, Poll, Resource, Activity, and Debate. Browsing, watching, or posting in any board requires adhering to both its pinned guidelines and the site-wide Community Rules.',
          'Board lead moderators and appointed moderators manage day-to-day order within their board (pinning, featuring, locking, hiding, and board-scoped muting) under principles of restraint and auditability. Site administrators retain final review authority over abuse of moderation powers.',
        ],
        bullets: [
          'Q&A Bounties: publishing or increasing a bounty atomically locks the specified Shanshi ({currencySymbol}). Accepting a best answer transfers the locked bounty immediately and irreversibly to the respondent.',
          'Paid Resource Unlocks: creators may gate resource threads for 5–100 {currencySymbol}; 90% transfers immediately to the creator and 10% is burned for anti-inflation balance. Unlocks are final unless moderation confirms the listing is fraudulent or broken, in which case irregular creator gains may be clawed back and refunded.',
          'Member Tips: tips transfer immediately and cannot be reversed; using tips, bounties, or resource unlocks to funnel Shanshi between alt accounts is strictly forbidden.',
        ],
      },
      {
        id: 't-economy',
        num: '06',
        title: 'Shanshi Virtual Economy ({currencySymbol}), 30 Levels, Market & Vanity UIDs',
        paragraphs: [
          'The Site operates a non-cash community recognition economy built around Shanshi ({currencySymbol}), a 30-level growth ladder (LV.1–LV.30), 65 active functional consumables and privilege vouchers (including @AI passes & quota boosters, multi-color spotlights, zero-burn tip shields, targeted boxes, theme sets, and 3D medal slot upgrades), 51 avatar frames, 92 permanent Identity Style cosmetics (36 nickname styles, 24 card themes, 20 seal finishes, and 12 Floor Ink Spines), 139 collectible medals, and the UID Vault (/shanshi). Every balance delta is recorded in an append-only ledger with 10-language CSV export.',
          'Purchases of consumables, avatar frames, medals, custom seals, username changes, and UID swaps settle atomically on the server and are non-refundable once confirmed. Highlighted or bumped threads removed for rule violations do not qualify for voucher or point refunds.',
          'We reserve the right to tune reward tables, daily caps, level thresholds, shop pricing, or discontinue virtual features to preserve long-term anti-inflation balance without monetary compensation. Irregular balances or items obtained via exploits, race conditions, or scripts will be clawed back alongside account sanctions.',
        ],
        callout: {
          tone: 'important',
          title: 'Zero Monetary Value Disclaimer',
          body: 'Shanshi ({currencySymbol}), 30 growth levels, avatar frames, collectible medals, vouchers, custom seals, and vanity UIDs exist strictly as virtual perks inside {siteTitle} ({siteHost}). They carry zero fiat value, are not e-money, prepaid instruments, securities, or crypto-assets, cannot be purchased with or redeemed for cash, and may never be traded off-site for money, goods, or services.',
        },
      },
      {
        id: 't-arcade',
        num: '07',
        title: 'Shanshi Arcade (/arcade) Fairness & Non-Gambling Notice',
        paragraphs: [
          'Shanshi Arcade (/arcade) offers six lightweight community point games: Quarry Blind Box, Codebreaker, Shanshi Mines, Swiss Fortune Wheel, Swiss Blackjack, and Hi-Lo Cascade, accompanied by leaderboards and recent win feeds.',
          'All draws, mine placements, card shuffles, wheel stops, and pity guarantees are computed exclusively on the server using cryptographically secure randomness. Stakes, daily play limits, edge parameters, and maximum multipliers are transparently published in the Community Rules.',
          'Probabilistic point games may yield lower long-term averages than stakes; play responsibly and in moderation. Automated play, packet replay, concurrency attacks, or multi-account collusion will result in permanent leaderboard disqualification, balance forfeiture, and account bans.',
        ],
        callout: {
          tone: 'warning',
          title: 'Non-Gambling Pure Entertainment Notice',
          body: 'Shanshi Arcade operates solely on non-cash community points ({currencySymbol}). The Site offers no real-money deposits, cash payouts, or physical prize redemptions and does not provide real lottery or gambling services.',
        },
      },
      {
        id: 't-external',
        num: '08',
        title: 'Friend Links, Neighbor RSS, Domain Showroom & GeoIP Access Control',
        paragraphs: [
          'External independent websites listed in our Friend Links directory (/links) and Neighbor RSS feed reader are operated independently by their respective owners. We provide discovery and excerpts in good faith without warranting their uptime, legality, or privacy practices.',
          'Rare domain collectibles and inquiry forms in our Domain Showroom (/domains) are strictly informational. Submitting an inquiry does not form a binding sales offer, escrow commitment, or deposit agreement; any actual transaction requires a separate formal contract through lawful channels.',
          'For security and compliance reasons, the Site may apply regional GeoIP access policies. Visitors affected by proxy exit mismatches or IP database inaccuracies may submit a manual review ticket via the built-in self-service appeal flow.',
        ],
      },
      {
        id: 't-disclaimer',
        num: '09',
        title: 'Service Availability, Disclaimers & Limitation of Liability',
        paragraphs: [
          'To the maximum extent permitted by applicable law, the Site is provided free of charge on an "AS-IS" and "AS-AVAILABLE" basis without express or implied warranties of uninterrupted uptime, error-free operation, permanent data retention, or commercial fitness. Always maintain local backups of important original writing.',
          'While we make reasonable engineering efforts to restore service after maintenance, telecom outages, cloud/CDN disruptions, force majeure, or third-party attacks, we are not liable for indirect, incidental, consequential, or punitive damages.',
          'Opinions, code snippets, and recommendations posted by community members reflect solely their authors’ views and do not constitute official endorsement by the Site.',
          'The built-in community AI assistant (@ai) generates assistive replies only when explicitly mentioned by a signed-in member. AI outputs are generated probabilistically and may be inaccurate, outdated, or incomplete; they do not constitute professional engineering, legal, medical, or financial advice, and you assume full responsibility for verifying and relying on them. If a per-call Shanshi fee is enabled and the upstream model call fails, the deducted Shanshi is refunded automatically.',
          'Members may optionally enroll Passkeys in /me?tab=security for passwordless public-key sign-in. Site search and thread summaries powered by @ai strictly access publicly visible, non-encrypted content only; one-time Onboarding Quests (including exclusive graduation medals and animated avatar frames, which carry no monetary value and are non-transferable), Weekly Shanshi Challenges, creator follows, and automated weekly digests are governed by these Terms.',
        ],
      },
      {
        id: 't-changes',
        num: '10',
        title: 'Amendments, Severability & Contact',
        paragraphs: [
          'We may update these Terms as the platform evolves. Minor editorial corrections update the "Last Updated" date; substantive changes to user rights, data practices, or virtual economy rules increment the policy version (currently v' +
            LEGAL_POLICY_VERSION +
            '), append to the changelog, and prompt existing members to re-confirm in /me?tab=security. Continued use after effective updates constitutes acceptance.',
          'If any provision of these Terms is held invalid or unenforceable, it shall be narrowed to the minimum extent necessary while all remaining provisions remain in full force.',
          'Questions, copyright notices, or compliance inquiries may be sent to: {contactEmail}.',
        ],
      },
    ],
    changelog: [
      {
        version: LEGAL_POLICY_VERSION,
        date: LEGAL_UPDATED_DATE,
        summary:
          'Expanded Shanshi Market 2.0 to 209 non-cash virtual items: 92 Identity Style cosmetics (36 nickname styles, 24 card themes, 20 seal finishes, and 12 new Floor Ink Spines), 4 targeted style boxes, 3 four-piece theme sets (50% automatic SS duplicate refund), @AI invoke passes & daily quota boosters, multi-color thread spotlight cards, zero-burn tip shields, arcade supply packs, and permanent 3D medal showcase slot expansion (3→5 max).',
      },
      {
        version: '2026.11.30.2',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Launched 31 permanent Identity Style cosmetics (16 nickname colors & animated shimmers, 8 digital pass & hover card themes, 7 custom seal finishes) plus the Style Mystery Box, updating functional items to 47.',
      },
      {
        version: '2026.11.30.1',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Expanded Shanshi Market to 46 functional items, adding probabilistic Check-in Crit Cards, Streak Freeze Shields, 24h Ink Double Earnings charms, Weekly Quest 1.5× Boosts, Ascension 15% Off Vouchers, Bump Cooldown Resets, Market 20% Off Coupons, and Mines/Blackjack utilities.',
      },
      {
        version: '2026.11.30',
        date: '2026-11-30',
        summary:
          'Added terms covering the site-wide one-time Onboarding Quests and exclusive graduation collectibles (3D medal and animated avatar frame, non-monetary and non-transferable).',
      },
      {
        version: '2026.11.29.3',
        date: '2026-11-29',
        summary:
          'Added optional GitHub and Google third-party sign-in, 1-step legal-consent registration completion, and self-service account linking/unlinking in Security settings (basic identity and verified email only; no long-term external tokens stored).',
      },
      {
        version: '2026.11.29.1',
        date: '2026-11-29',
        summary:
          'Added disclosures for optional Passkeys passwordless sign-in, @ai public-only site search and thread summaries, non-cash Weekly Shanshi Challenges, creator follows, and automated weekly digest subscriptions.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Upgraded community spaces into an open Forum model (/forum, /f/:slug, /t/:id) with a flat single-level board hierarchy, clarifying direct posting in public boards, admin-managed board planning, global pin and digest curation, reply editing, and legacy URL compatibility.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Added disclaimer and automatic refund terms for the built-in @ai community assistant, and reserved the system username ai.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Published the complete 10-chapter Terms of Service covering numeric UIDs, client boundaries, account deletion, UGC & copyright notices, Circle bounties & paid resource split, 30-level Shanshi economy, non-gambling Arcade rules, and liability limits.',
      },
    ],
  },

  privacy: {
    kind: 'privacy',
    code: 'DOC // 02',
    title: 'Privacy Policy',
    subtitle: 'PRIVACY POLICY · {siteTitle}',
    lead: '{siteTitle} ({siteUrl}) follows strict data minimization and engineering transparency. This policy discloses every category of data collected, exact Cookie / localStorage / sessionStorage keys, security cryptography, retention schedules, and your privacy controls.',
    takeaways: [
      'We never sell or rent personal data—zero commercial ad SDKs and zero cross-site behavioral tracking cookies.',
      'Passwords use salted scrypt hashing, 2FA secrets use AES-256-GCM encryption, session cookies enforce HttpOnly + SameSite=Strict, and uploaded images are re-encoded to strip EXIF metadata.',
      'Traffic analytics run on self-hosted cookieless Umami ({umamiHost}); you can opt out for this browser with one click in Section 05 below.',
      'Manage profile info, active devices, email preferences, and 10-language Shanshi ledger CSV exports anytime in /me, or email us for full data export or account deletion.',
    ],
    sections: [
      {
        id: 'p-overview',
        num: '01',
        title: 'Privacy Commitment, Controller & Scope',
        paragraphs: [
          'Protecting visitor and member privacy is a foundational engineering principle of {siteTitle} ({siteUrl}, the "Site"). The Site is independently operated with its own self-managed database and never sells, rents, or trades personal information with ad networks or data brokers.',
          'This policy applies to all data processed when you browse pages, register or manage an account, post comments, guestbook notes, or forum content, use Shanshi Market or Arcade, subscribe to newsletters, submit friend-link or domain inquiries, or file a GeoIP appeal. Privacy contact: {contactEmail}.',
        ],
      },
      {
        id: 'p-collection',
        num: '02',
        title: 'Information We Collect',
        paragraphs: [
          'We collect only the minimum data strictly required to deliver features and protect platform security. If enabled by the administrator and explicitly chosen by you, optional GitHub or Google sign-in retrieves only your provider account identifier, display handle, avatar URL, and verified email during authorization; we never store external access tokens long-term, and member-to-member private messaging is not offered. Collected data falls into three categories:',
        ],
        subsections: [
          {
            title: 'Information You Provide Directly',
            bullets: [
              'Account & Profile Details: username, display name, email address (for verification, password recovery, and opt-in email notifications), password (stored strictly as a salted scrypt hash—never plaintext), bio, website URL, and uploaded avatar image.',
              'Two-Factor Credentials: if you enable 2FA, we store your TOTP secret encrypted with AES-256-GCM and one-way hashes of your recovery codes.',
              'Public Submissions & Forms: published articles, forum topics and replies, poll/activity/debate entries, comments, guestbook entries (optional guest email/URL), double-opt-in newsletter email, friend-link submissions, domain inquiry contact info, and GeoIP appeal messages.',
            ],
          },
          {
            title: 'Security & Session Data Recorded Automatically',
            bullets: [
              'Client IP Address: used for dynamic rate limiting, brute-force protection, security audit logs, regional access checks, legal consent audit trails, and anti-multi-account abuse detection.',
              'Session Metadata: session creation/expiry timestamps, browser User-Agent, and login IP (the server stores only one-way hashed session tokens; view and revoke active devices anytime in /me?tab=security).',
              'Legal Consent Trail: policy version accepted, confirmation timestamp, and IP at registration or re-confirmation.',
            ],
          },
          {
            title: 'Community & Virtual Economy Records',
            bullets: [
              'Identity & Progression: allocated or swapped numeric UID, 30-level growth progress, equipped avatar frames, collectible medals, custom seal, and member invite link lineage.',
              'Ledger & Arcade Logs: immutable Shanshi ({currencySymbol}) transactions (exportable as 10-language CSV in /me?tab=wallet), item inventory logs, bounty locks, arcade session logs, leaderboard rankings, notifications, and notification preferences.',
            ],
          },
        ],
      },
      {
        id: 'p-purpose',
        num: '03',
        title: 'How We Use Your Data',
        paragraphs: [
          'We process collected data solely for the explicit operational purposes below—never for cross-site profiling or targeted advertising:',
        ],
        bullets: [
          'Core Publishing & Authentication: signing in, enforcing permissions and 2FA, managing sessions, rendering posts, powering full-text search, and syndicating public RSS feeds.',
          'Economy & Arcade Integrity: atomic ledger accounting, daily cap enforcement, pity tracking, and detecting multi-account farming or script abuse.',
          'Security & Moderation: preventing brute-force attacks, spam, XSS/malicious uploads, and maintaining verifiable moderation audit logs.',
          'Requested Transactional Emails: sending verification links, password resets, confirmed newsletter issues, and opt-in alerts (every non-security email includes a one-click HMAC unsubscribe link).',
        ],
      },
      {
        id: 'p-cookies',
        num: '04',
        title: 'Complete Cookie, localStorage & sessionStorage Inventory',
        paragraphs: [
          'We set only essential first-party cookies for authentication and flicker-free language SSR, keeping theme, reading layout, arcade audio, and unsent drafts strictly in local browser storage. Every real key used by the Site is listed below:',
        ],
        table: {
          caption: 'Table 1: Real Cookies & Browser Storage Keys Used by {siteTitle} ({siteHost})',
          headers: ['Storage Type', 'Exact Key', 'Purpose & Security Attributes', 'Retention'],
          monoCols: [1],
          rows: [
            ['Essential Cookie', 'wwwss_member_session', 'Member login token (Path=/api; HttpOnly; SameSite=Strict; Secure)', '7 days or logout'],
            ['Essential Cookie', 'guestbook_session', 'Staff/admin console session (HttpOnly; SameSite=Strict; Secure)', '24 hours or logout'],
            ['Essential Cookie', 'wwwss_oauth_tx / wwwss_oauth_pending', 'Short-lived authorization state & 1-step registration ticket set only during user-initiated GitHub / Google sign-in (Path=/api/auth/oauth; HttpOnly; SameSite=Lax; Secure)', 'Up to 10 min; cleared immediately'],
            ['Functional Cookie', 'wwwss_lang', 'Explicit 10-language preference for zero-FOUL SSR rendering', 'Until cleared'],
            ['localStorage', 'wwwss-skin / wwwss-theme / wwwss-default-skin', 'Swiss/Minimal/Paper theme skin & light/dark/system preference', 'Local device only'],
            ['localStorage', 'wwwss-read-width / wwwss-read-font / progress & bookmarks', 'Reading width, font size, scroll progress, and saved bookmarks', 'Local device only'],
            ['localStorage', 'wwwss_arcade_sound / wwwss_arcade_turbo', 'Shanshi Arcade audio toggle and turbo animation mode', 'Local device only'],
            ['localStorage', 'Post drafts / commenter memory / search history / wwwss-dismissed-ann', 'Prevent draft loss, remember guest signature, recent searches & dismissed banners', 'Local device only'],
            ['localStorage', 'wwwss-auth-sync / wwwss-member-signed-out / nav snapshot', 'Cross-tab login/logout synchronization & flicker-free nav cache', 'Local device only'],
            ['localStorage', 'umami.disabled / wwwss-admin-browser', 'Completely disables Umami anonymous telemetry in this browser', 'Local device only'],
            ['sessionStorage', 'wwwss-unlock:<slug> / route scroll snapshots', 'Temporary unlock token for password-protected posts & scroll restore', 'Cleared on tab close'],
          ],
        },
      },
      {
        id: 'p-analytics-thirdparty',
        num: '05',
        title: 'Self-Hosted Analytics & Infrastructure Disclosure',
        paragraphs: [
          'We keep core data on self-managed infrastructure and rely only on minimal, clearly disclosed operational components:',
        ],
        bullets: [
          'Self-Hosted Cookieless Analytics (Umami · {umamiHost}): measures aggregate page views, popular articles, and country-level distribution (powering /observatory). No cross-site cookies or user identities are stored; toggle opt-out instantly below.',
          'Cloudflare Edge Network: provides HTTPS/TLS encryption, static edge caching, DDoS mitigation, and edge country header detection (CF-IPCountry).',
          'Offline Server-Side GeoIP Database: regional access policies evaluate open-source offline IP ranges locally first, avoiding unnecessary third-party IP lookups.',
          'Optional Gravatar Fallback: only if a member has no uploaded avatar and has an email on file may the browser fetch a hashed Gravatar image; uploading a custom avatar in /me?tab=profile serves it 100% locally with zero Gravatar requests.',
          'SMTP Mail & Webhooks: used exclusively for verification emails, password resets, confirmed subscriptions, opt-in notifications, and private operator alerts.',
          'Community AI assistant (@ai, opt-in per mention): Only when a signed-in member explicitly mentions @ai in forum boards, article comments, or the guestbook does the server transmit the public topic/article excerpt, public thread context, and prompt to the site-configured third-party LLM provider to generate a reply. Paid locked resource content, unpublished drafts, member emails, password hashes, session tokens, and client IP addresses are strictly excluded; please avoid including sensitive personal data in @ai prompts.',
          'Passkeys, Cloud Library, Live Events & Offline Cache: Optional Passkeys store only your public-key credential on our server (biometrics never leave your device). For signed-in members, cross-device bookmarks, reading highlights, unpublished thread drafts, and creator follow relationships are synced securely and erased upon account deletion. Live notifications and new-reply prompts use a real-time event stream; automated weekly digests are delivered only to double-opt-in active subscribers with a one-click unsubscribe link; and production browsers cache static assets and visited public pages offline while strictly bypassing private API and admin paths.',
        ],
        widget: 'umami-optout',
      },
      {
        id: 'p-security',
        num: '06',
        title: 'Data Storage & Security Principles',
        paragraphs: [
          'Core data is stored in an isolated server-side database with regular consistent backups and strict access controls, never exposed to public directories. To prevent targeted circumvention, internal anti-abuse thresholds and security implementation mechanics are not publicly disclosed.',
        ],
        bullets: [
          'Credential Protection: passwords are stored exclusively as salted one-way cryptographic hashes; sensitive security credentials such as 2FA secrets are encrypted at rest; session and email verification tokens are stored only as one-way hashes.',
          'Transport & Privacy-First Anti-Abuse: all traffic is encrypted over HTTPS/TLS; sensitive actions enforce strict access controls, dynamic rate limiting, and privacy-first human verification (no third-party ad/tracking CAPTCHAs, no tracking cookies, and no device fingerprinting), alongside rich-text sanitization.',
          'Image Metadata Stripping: uploaded avatars and forum images are validated and re-encoded server-side to strip GPS coordinates, camera details, and other redundant EXIF metadata.',
        ],
      },
      {
        id: 'p-retention',
        num: '07',
        title: 'Data Retention Schedule & Account Deletion Scope',
        paragraphs: [
          'We retain personal data only as long as required for active functionality, ledger integrity, or security auditing:',
        ],
        table: {
          caption: 'Table 2: Protection Controls & Default Retention Windows on {siteTitle}',
          headers: ['Data Category', 'Protection Controls', 'Default Retention'],
          monoCols: [],
          rows: [
            ['Account profile & legal consent trail', 'Salted password hash, encrypted 2FA credentials, strict isolation', 'Duration of account; sensitive fields purged upon verified deletion'],
            ['Sessions & email verification/reset tokens', 'One-way token hashes only; never plaintext', 'Auto-expire after validity period; invalidated immediately on logout or password reset'],
            ['Public articles, forum topics & replies', 'Rich-text sanitization & EXIF-stripped images', 'Retained until deleted by author/admin; anonymized on account closure'],
            ['Shanshi ledger & arcade/bounty records', 'Append-only transaction log for reconciliation', 'Retained for accounting & anti-abuse integrity; unlinked from personal email on closure'],
            ['Moderation & security audit logs', 'Immutable append-only audit trail', 'Retained as required for governance & dispute review'],
            ['Temporary anti-abuse & verification state', 'Short-lived non-personal anti-replay state; zero tracking or device fingerprints', 'Automatically purged once the brief security window expires'],
          ],
        },
        subsections: [
          {
            title: 'Exact Scope Upon Account Deletion',
            paragraphs: [
              'After verifying your deletion request sent to {contactEmail}, we perform the following irreversible cleanup:',
            ],
            bullets: [
              'Permanently erased: email address, password hash, encrypted 2FA secret and recovery codes, active sessions, bio, uploaded avatar file, notification preferences, unused invite links, and local drafts.',
              'Terminated & forfeited: remaining Shanshi ({currencySymbol}) balance, backpack items, avatar frames, medals, custom seal, and vanity UID usage rights; the former username remains reserved against impersonation.',
              'Anonymized retention: public threads and replies remain attributed to "Deleted Member" to preserve discussion coherence, while multi-party bounty/tip ledger entries remain de-identified for reconciliation.',
            ],
          },
        ],
      },
      {
        id: 'p-rights',
        num: '08',
        title: 'Your Privacy Rights & Self-Service Controls',
        paragraphs: [
          'Regardless of your location, we honor your rights of access, rectification, portability, consent withdrawal, and erasure. Use the self-service shortcuts below anytime, or write to {contactEmail} for a full data export or account deletion (typically fulfilled within 7 business days after identity verification).',
        ],
        widget: 'privacy-rights',
      },
      {
        id: 'p-children-updates',
        num: '09',
        title: 'Minors, International Transfers & Policy Updates',
        paragraphs: [
          'The Site is not directed at children under 16 years old, and we do not knowingly collect personal data from minors below the applicable digital consent age. Guardians who believe a minor registered without permission may contact {contactEmail} for prompt removal.',
          'Because the Site uses global edge CDN infrastructure, encrypted network transit may cross national borders under the same security protections described in this policy.',
          'Under our internal governance standard, any addition of data fields, storage keys, or third-party integrations triggers synchronized 10-language updates to this policy, a version increment, and changelog disclosure.',
        ],
      },
    ],
    changelog: [
      {
        version: LEGAL_POLICY_VERSION,
        date: LEGAL_UPDATED_DATE,
        summary:
          'Disclosed optional GitHub and Google sign-in data minimization scope and short-lived authorization cookies (wwwss_oauth_tx, wwwss_oauth_pending), clarifying that no external access tokens are retained and links may be disconnected anytime.',
      },
      {
        version: '2026.11.29.2',
        date: '2026-11-29',
        summary:
          'Disclosed Passkeys public-key credentials, cloud-synced bookmarks/highlights/drafts, creator follows, real-time event streams, automated weekly digest unsubscription, @ai public-only search/summary scope, and offline static browser caching.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Disclosed local forum view preference keys (wwwss-forum-view, wwwss-forum-last-board) and signed-in member storage for topic reading progress, bookmarks, topic watches, and board follows.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Disclosed opt-in data transmission boundaries and privacy exclusions for the @ai community assistant.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Published the complete 9-chapter Privacy Policy detailing all three collection scopes, 10 real Cookie/localStorage/sessionStorage keys, one-click Umami opt-out, retention table, and account deletion scope.',
      },
    ],
  },

  rules: {
    kind: 'rules',
    code: 'DOC // 03',
    title: 'Community Rules & Handbook',
    subtitle: 'COMMUNITY RULES & OPERATIONAL HANDBOOK · {siteTitle}',
    lead: '{siteTitle} ({siteUrl}) champions order, restraint, authentic dialogue, and long-term craft. This handbook establishes our behavioral red lines and transparently publishes live rules for accounts, invites, 6 structured thread formats, anti-abuse principles, Shanshi ({currencySymbol}) earnings & sinks, the full 30-level ladder, Market items, and all 6 Arcade games.',
    takeaways: [
      'Engage in good faith; zero tolerance for illegal content, harassment/doxxing, spam, mass AI slop, and scripted automation.',
      'All Shanshi ({currencySymbol}) earning rates, all 30 growth levels, Market sinks, and 6 Arcade game parameters sync live right inside this handbook.',
      'No multi-account farming of check-ins, invites, bounties, or tips, and zero cash/off-site trading of accounts, invite links, Shanshi, items, or vanity UIDs.',
      'Dual-layer governance (Board moderation + Site Admin oversight) with immutable audit logs, a 4-tier enforcement ladder, and independent appeals.',
    ],
    sections: [
      {
        id: 'r-ethos',
        num: '01',
        title: 'Community Values & Core Etiquette',
        paragraphs: [
          '{siteTitle} is a crafted independent space combining long-form writing, an Open Forum, numeric UID profiles, and a non-cash community economy. We prize high signal-to-noise discussions—engineering notes, design critiques, open-source releases, domain craft, and honest personal essays.',
          'When posting threads, comments, or debates, critique arguments and code rather than attacking people; search before asking questions and supply reproducible context; always attribute authors and licenses when quoting external work.',
        ],
      },
      {
        id: 'r-account-invite',
        num: '02',
        title: 'Accounts, Usernames & Member Invite Responsibility',
        paragraphs: [
          'Each individual may register and maintain one primary account. Sharing, lending, or transferring accounts is prohibited, and the holder remains responsible for all activity under their credentials.',
        ],
        subsections: [
          {
            title: 'Usernames, Profiles & Security',
            bullets: [
              'Usernames cannot be purely numeric (reserved for numeric UIDs), cannot match system routes (admin, api, terms, privacy, rules, etc.), and cannot impersonate staff or official entities.',
              'Usernames, display names, bios, and custom Swiss seals must be free of slurs, harassment, explicit content, or misleading official titles.',
              'Passwords require at least 8 characters; enabling TOTP 2FA in /me?tab=security is strongly recommended. When email verification is enabled, links expire after 24 hours.',
              'Login usernames may be changed via the Market Rename Card (default 150 {currencySymbol}) with a 30-day cooldown (resettable via Cooldown Reset Card), subject to reserved-word screening.',
            ],
          },
          {
            title: 'Member Invite Links & Chain Accountability',
            bullets: [
              'When member invitations (member_invite) are active, members receive bounded invite quotas, per-link max uses, and expiry caps (manageable and revocable in /me?tab=invites with unused slot refunds).',
              'Share personal invite links (/i/:code) only with trusted acquaintances. Selling, auctioning, or mass-posting invite links on public forums or trade groups is strictly forbidden.',
              'Inviters carry reasonable vetting responsibility: if an invited account is banned for spam, multi-account farming, or attacks, moderators may trace the invite chain, revoke your remaining invite links and quota, or impose linked account sanctions in severe cases.',
            ],
          },
        ],
      },
      {
        id: 'r-posting-limits',
        num: '03',
        title: 'Structured Threads & Anti-Abuse Safeguards',
        paragraphs: [
          'Before posting in the Forum (/forum), check the target board’s scope and pinned guidance, pick the right structured format, and avoid vague clickbait titles or duplicate cross-posting.',
        ],
        subsections: [
          {
            title: 'Six Structured Thread Formats',
            bullets: [
              'Discussion: summarize your thesis in the title and structure arguments clearly.',
              'Q&A Bounty: lock 10–5,000 {currencySymbol} when asking; include minimal reproduction details and accept the best answer promptly. Fake unsolvable bounties or alt-account self-accepting are banned.',
              'Poll: keep options neutral and fair; never manipulate votes with alt accounts or create targeted harassment polls.',
              'Resource: disclose author, version, license, and caveats; supports 5–100 {currencySymbol} unlock gates (90% creator / 10% burned). Broken bait links, affiliate hijacking, or pirated files are prohibited.',
              'Activity: specify accurate date, venue/method, and capacity; notify attendees promptly of any schedule changes.',
              'Debate: choose a side and argue with evidence; respect opposing viewpoints without name-calling.',
            ],
          },
          {
            title: 'Dynamic Rate Limiting & Anti-Automation Safeguards',
            paragraphs: [
              'To defend against brute-force attempts, automated sign-ups, spam floods, and resource abuse, authentication, posting, uploads, and public forms are protected by dynamic rate limits and privacy-first human verification.',
            ],
            bullets: [
              'Exceeding dynamic limits temporarily throttles requests (please wait and retry). Exact thresholds, verification difficulty, and internal detection logic are dynamically tuned and intentionally undisclosed to prevent scripted evasion.',
              'Probing limit boundaries, replaying verification states, or rotating proxies to bypass anti-abuse safeguards is strictly prohibited.',
            ],
          },
        ],
      },
      {
        id: 'r-checkin-earn',
        num: '04',
        title: 'Daily Check-In, Makeup Cards & Shanshi Earning Rules',
        paragraphs: [
          'Shanshi ({currencySymbol}) rewards genuine writing, helpful answers, and steady participation. Daily content rewards respect a per-day earning cap (starting at 100 {currencySymbol} at LV.1 and scaling up to 550 {currencySymbol} at LV.30; Q&A bounties, tips, and select milestone grants bypass the routine daily cap).',
          'Check-ins reset daily at 00:00 in the configured settlement timezone (default Asia/Shanghai). Streaks pay progressively higher rewards across Days 1–2, 3–6, and the Day 7 milestone; breaking a streak resets the counter without deducting past balances. Missed days can be restored via Makeup Check-In Cards or Shanshi (standard 2/month, plus 1–5 free monthly makeups unlocked from LV.6 onward). Double Check-In Charms (3/7/14d) multiply check-in payouts while active.',
          'In addition, the Quest Hub (/shanshi?tab=quests) offers one-time site-wide Onboarding Quests (claimable once per account, unlocking an exclusive 3D graduation medal and animated avatar frame upon completing all steps) alongside Weekly Challenges that award bonus Shanshi each calendar week for authentic check-ins, posting, and community engagement. Farming onboarding or weekly quests via alt accounts, spam, or automation is strictly prohibited, and members should use spoiler blocks responsibly when discussing sensitive plot or solution details.',
        ],
        widget: 'live-earn-table',
      },
      {
        id: 'r-levels',
        num: '05',
        title: 'Complete 30-Level Growth Ladder & Tier Privileges',
        paragraphs: [
          'Members ascend through 30 landscape-inspired tiers (LV.1 Pebble → LV.30 Shanse) spanning six distinct badge palettes: Stone (LV.1–5), Mist (LV.6–10), Ridge (LV.11–15), Summit (LV.16–20), Ink (LV.21–25), and Vermilion/Gold shimmer (LV.26–30).',
          'Ascension requires meeting the cumulative earned threshold plus paying a one-time minting fee. Legitimate spending never reduces cumulative earned progress, though clawed-back abuse gains are deducted. Higher levels permanently expand daily earn caps, unlock up to 50% Market discounts, raise tip limits, grant monthly free check-in makeups, unlock Custom Swiss Seals (LV.2+), and award bonus member invite quotas.',
        ],
        widget: 'live-level-ladder',
      },
      {
        id: 'r-economy-sinks',
        num: '06',
        title: 'Shanshi Sinks, Privilege Exchanges & Anti-Inflation Controls',
        paragraphs: [
          'To keep Shanshi ({currencySymbol}) meaningful over the long term, the platform balances issuance with transparent sinks: post promotion tools, identity forging, quota redemptions, 10% burn on paid resource unlocks, and level ascension fees. Live sink parameters appear below:',
        ],
        widget: 'live-sinks-table',
        callout: {
          tone: 'important',
          title: 'Non-Cash Economy & Anti-Transfer Rule',
          body: 'Shanshi ({currencySymbol}) and all virtual items carry zero fiat value. Funneling points between linked accounts via tips, bounties, paid resources, or arcade sessions results in full confiscation and account bans.',
        },
      },
      {
        id: 'r-market',
        num: '07',
        title: 'Shanshi Market: Consumables, Avatar Frames, Medals & UID Vault',
        paragraphs: [
          'Shanshi Market (/shanshi) unites four digital utility & collectible shelves, automatically applying your growth-tier discount (up to 50% off from LV.3 onward):',
        ],
        subsections: [
          {
            title: '65 Functional Consumables & Privilege Vouchers (incl. @AI, Spotlights, Boxes, Sets & Medal Slots)',
            paragraphs: [
              'Covers check-in boosters (Makeup Cards, 3/7/14d Double Check-In Charms, Daily Cap Boosts +50/+150), post visibility tools (Bump Passes, 24h/72h/7d Vermilion Highlight Cards), Arcade utilities (Quarry Free Tickets, Pity Boosters, Codebreaker Tickets/Hint Cards, Wheel Free Tickets, Hi-Lo Skip Cards, Daily Play Cap Passes), and identity privileges (Custom Swiss Seal & Rename Vouchers, Username Rename & Cooldown Reset Cards, UID Cooldown Reset Cards, Member Invite Quota Packs).',
              'Items are bound to your account and non-transferable. Highlighted or bumped threads remain fully subject to moderation—removing a rule-breaking promoted thread ends promotion immediately with zero refund.',
            ],
          },
          {
            title: '50 Industrial & Limited Avatar Frames (27 Animated)',
            paragraphs: [
              'Includes 50 bespoke avatar frames—27 featuring live shimmer, breathing glow, or orbiting ring animations—spanning industrial hairlines and limited founding editions. Unlocked frames can be equipped freely across all six theme appearances.',
            ],
          },
          {
            title: '138 Collectible Medals (10 Categories)',
            paragraphs: [
              'Spans Founding, Community, Collection, Check-In, Creation, Reputation, Economy, Arcade, Shop, and Special Honor categories. Most medals unlock automatically upon hitting milestones or via Market minting and can be showcased on your public profile card.',
            ],
          },
          {
            title: 'UID Vault & 11 Built-In Vanity Patterns',
            paragraphs: [
              'Regular sign-ups auto-allocate from UID 1000 while reserving 11 vanity pattern classes: single-digit (1–9), double-digit (10–99), triple-digit (100–999), repdigits (AAA+), triple pairs (AAABBB), double pairs (AABB/AABBCC), alternating cycles (ABAB/ABCABC), palindromes (ABBA/ABCBA), straights (ABCD/DCBA), round numbers (X000+), and triple tails (*AAA).',
              'Eligible members (LV.1+) can swap UIDs inside the Vault subject to a 7-day cooldown (resettable via UID Cooldown Reset Card). Scripted sniping or cash resale of UIDs results in forced reclamation and permanent bans.',
            ],
          },
        ],
      },
      {
        id: 'r-arcade',
        num: '08',
        title: 'Shanshi Arcade (/arcade) Seven-Game Specifications & Fair Play',
        paragraphs: [
          'Shanshi Arcade hosts seven server-verified non-cash point games, each governed by daily play caps (expandable legitimately via Arcade Play Cap Passes) and transparent payout boundaries:',
        ],
        widget: 'live-arcade-table',
        callout: {
          tone: 'warning',
          title: 'Strict Anti-Cheat & Responsible Disclosure',
          body: 'Every outcome is computed and logged server-side. Bots, replay attacks, race exploits, and multi-account leaderboard manipulation result in permanent bans and forfeiture. Report genuine economy or arcade bugs responsibly to {contactEmail} for official recognition and compliant Shanshi rewards.',
        },
      },
      {
        id: 'r-media-markdown',
        num: '09',
        title: 'Media Uploads, Markdown Formatting & @Mention Etiquette',
        paragraphs: [
          'All uploaded media and formatted content must adhere to technical limits and community decency standards:',
        ],
        subsections: [
          {
            title: 'Image Upload Quotas & Content Rules',
            bullets: [
              'Quotas: default 3 MB per image (10 MB system ceiling), up to 20 images and 30 MB combined per member per day.',
              'Sanitization: server validates file integrity and re-encodes images to strip EXIF privacy metadata; disguised extensions and malicious payloads are rejected.',
              'Decency: no explicit NSFW, gore, shock media, stolen copyrighted art, or spam QR-code banners in avatars or attachments.',
            ],
          },
          {
            title: 'Markdown & @Mention Etiquette',
            bullets: [
              'Supports GitHub Flavored Markdown (headings, lists, code blocks, quotes, tables) and KaTeX math; rendered HTML is strictly sanitized against XSS.',
              'Use @username mentions thoughtfully; mass-pinging unrelated users or repeatedly editing posts to spam notifications is treated as harassment.',
              'Fair use of the @ai assistant: Signed-in members may mention @ai in enabled areas for single or multi-turn assistance subject to cooldowns, daily quotas, and optional Shanshi fees. Prompt injection or jailbreaking attempts to elicit prohibited content, as well as scripted or multi-account farming of @ai quotas, are strictly prohibited.',
            ],
          },
        ],
      },
      {
        id: 'r-prohibited',
        num: '10',
        title: 'Zero-Tolerance Red Lines (10 Prohibited Behaviors)',
        paragraphs: [
          'The following 10 behaviors apply to every text field and upload surface across the Site and trigger immediate deletion, clawbacks, or permanent bans without first-offense leniency:',
        ],
        bullets: [
          '1. Illegal or Dangerous Content: unlawful material, violence/extremism, hate speech, explicit pornography, phishing/scams, or illegal proxy/gray-market trading.',
          '2. Harassment & Doxxing: personal insults, threats, brigading, or publishing anyone’s non-public identity, address, phone number, or private contact details.',
          '3. Spam & Unauthorized Promotion: unsolicited ads, hidden affiliate hijacking, broken clickbait links, or off-topic commercial flooding.',
          '4. Multi-Account Farming & Point Laundering: operating alt accounts to farm check-ins, invite bonuses, likes, self-accepted bounties, tips, or leaderboard positions.',
          '5. Off-Site Cash Trading: buying, selling, or renting accounts, invite links, Shanshi, vouchers, or vanity UIDs for cash, goods, or crypto.',
          '6. Exploiting Bugs & Piracy: abusing technical bugs or rule loopholes without reporting, or distributing cracked software and pirated copyrighted files.',
          '7. Security Probing & Safeguard Evasion: scanning undocumented routes, launching abusive traffic attacks, probing or bypassing security verification, dynamic rate limits, or regional access controls, or attempting injection/privilege escalation.',
          '8. Mass AI Slop: flooding topics or replies with low-effort, unreviewed bulk AI output (using AI to polish, translate, or proofread your own original writing is permitted).',
          '9. Abusing Paid Resources or Bounties: hiding prohibited, fraudulent, or broken material behind Shanshi unlock walls or fake bounties.',
          '10. Bots & Automated Gameplay: running scripts, bots, or browser macros to auto-check-in, auto-reply, auto-claim rewards, or auto-play Arcade games.',
        ],
      },
      {
        id: 'r-enforcement',
        num: '11',
        title: 'Dual-Layer Governance, 4-Tier Enforcement Ladder & Appeals',
        paragraphs: [
          'We practice dual-layer governance: board lead moderators and appointed moderators maintain day-to-day order within their board (pin, feature, lock, hide, board mute), while Site Administrators enforce site-wide red lines, account suspensions/bans, irregular Shanshi clawbacks, invite-chain audits, and appeal reviews. Every moderation action writes operator, timestamp, and reason to immutable audit logs and notifies the affected member.',
        ],
        table: {
          caption: 'Table 1: Four-Tier Moderation Enforcement Ladder on {siteTitle}',
          headers: ['Tier', 'Typical Triggers', 'Enforcement Actions'],
          monoCols: [],
          rows: [
            ['Tier 1 · Notice & Tidy', 'Off-topic replies, wrong board, vague clickbait titles, minor rudeness', 'Recategorize/hide low-quality posts, remove pin/feature, send governance notice'],
            ['Tier 2 · Board Limit & Clawback', 'Repeated flooding, flamebait, @mention spam, invalid paid resources or abused highlights', 'Delete content (no promo refund), temporary board mute, claw back irregular Shanshi'],
            ['Tier 3 · Site Suspension & Freeze', 'Spam ads, public invite-link selling, minor alt-account or script farming', 'Temporary site-wide suspension, revoke all invite links & quotas, wipe abnormal gains & rankings'],
            ['Tier 4 · Permanent Ban', 'Breaching the 10 Red Lines, doxxing, severe exploits/attacks, or cash trading accounts/UIDs', 'Permanent account ban, reclaim abused vanity UIDs, freeze asset display, ban linked alts'],
          ],
        },
        callout: {
          tone: 'info',
          title: 'Independent Appeals & Review Channel',
          body: 'If you believe your content was wrongly removed, your account was misjudged, or a board moderator abused their authority, email {contactEmail} with your numeric UID, relevant links, and objective context. Site Administrators will audit the complete log and promptly reverse verified mistakes.',
        },
      },
      {
        id: 'r-updates',
        num: '12',
        title: 'Live Parameter Sync & Rule Amendments',
        paragraphs: [
          'The Shanshi earning, 30-level ladder, Market sinks, and 7-game Arcade tables in Sections 04, 05, 06, and 08 synchronize live with server configuration. Operational parameter adjustments take effect immediately without retroactively altering settled ledger entries.',
          'Substantive changes to behavioral red lines, governance tiers, or member rights follow our synchronized 10-language update policy, increment the document version (currently v' +
            LEGAL_POLICY_VERSION +
            '), and surface in the changelog and Account Security Center.',
        ],
      },
    ],
    changelog: [
      {
        version: LEGAL_POLICY_VERSION,
        date: LEGAL_UPDATED_DATE,
        summary:
          'Updated Market 2.0 fair-use rules covering 92 four-slot Identity Style cosmetics (including Floor Ink Spines), 4 targeted mystery boxes, 3 theme sets with 50% SS duplicate auto-refund, @AI passes & quota boosters, multi-color thread highlights, zero-burn tip shields, and 3D medal slot upgrades (up to 5 slots).',
      },
      {
        version: '2026.11.30.2',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Added rules for 31 permanent Identity Style cosmetics (nickname styles, pass/card themes, seal finishes) and the Style Mystery Box (including 160 SS full-collection refund); expanded functional catalog to 47 items.',
      },
      {
        version: '2026.11.30.1',
        date: LEGAL_UPDATED_DATE,
        summary:
          'Updated Market utility catalog to 46 items, covering probabilistic Check-in Crit Cards, Streak Freeze Shields, 24h Ink Double Earnings, Weekly Quest Boosts, Ascension/Market discount vouchers, Bump Cooldown Resets, and Mines/Blackjack helpers.',
      },
      {
        version: '2026.11.30',
        date: '2026-11-30',
        summary:
          'Added fair-play and one-time eligibility rules for site-wide Onboarding Quests and exclusive graduation collectibles.',
      },
      {
        version: '2026.11.29.1',
        date: '2026-11-29',
        summary:
          'Added fair-play rules for Weekly Shanshi Challenges, creator follow etiquette, and Markdown spoiler/diagram formatting guidelines.',
      },
      {
        version: '2026.11.29',
        date: '2026-11-29',
        summary:
          'Updated community handbook for Open Forum Mode: flat single-level boards, public board posting etiquette, free topic tags, global pin and digest standards, and floor quoting/editing guidelines.',
      },
      {
        version: '2026.11.28.1',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Added fair-use, quota, and anti-prompt-injection rules for the built-in @ai assistant.',
      },
      {
        version: '2026.11.28',
        date: LEGAL_EFFECTIVE_DATE,
        summary:
          'Published the complete 12-chapter Community Rules & Handbook covering accounts & invites, 6 thread formats, anti-abuse safeguards, live Shanshi earn/spend & 30-level tables, Market & UID Vault rules, 6 Arcade games, upload & Markdown standards, 10 red lines, and 4-tier enforcement.',
      },
    ],
  },
}
