import { decryptSecret, encryptSecret } from './auth.mjs';
import { normalizeThreadTypesConfig } from './circle-widgets.mjs';
import { DEFAULT_SITE_SETTINGS } from './db.mjs';
import { getPublicEconomyConfig, normalizeEconomyConfig } from './economy-config.mjs';
import { normalizePowCaptchaSettings } from './pow.mjs';
import { getPublicAiSettings, normalizeAiSettings } from './ai-config.mjs';
import { getPublicOAuthSettings, normalizeOAuthSettings } from './oauth.mjs';

export const REGISTRATION_CHANNELS = ['open', 'approval', 'invite_only', 'member_invite'];
const REGISTRATION_CHANNEL_SET = new Set(REGISTRATION_CHANNELS);

export const THEME_SKINS = ['swiss', 'minimal', 'paper'];
const THEME_SKIN_SET = new Set(THEME_SKINS);

export function normalizeThemeSkin(value, fallback = 'swiss') {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return THEME_SKIN_SET.has(raw) ? raw : fallback;
}

export function normalizeRegistrationModes(rawModes, fallbackMode = 'open', legacyOpenIncludesMemberInvite = false) {
  if (Array.isArray(rawModes)) {
    const picked = new Set();
    for (const item of rawModes) {
      if (typeof item === 'string' && REGISTRATION_CHANNEL_SET.has(item)) {
        picked.add(item);
      }
    }
    // Codeless direct activation ('open') supersedes codeless manual approval ('approval')
    if (picked.has('open') && picked.has('approval')) {
      picked.delete('approval');
    }
    return REGISTRATION_CHANNELS.filter((ch) => picked.has(ch));
  }
  switch (fallbackMode) {
    case 'closed':
      return [];
    case 'approval':
      return ['approval'];
    case 'invite_only':
      return ['invite_only'];
    case 'member_invite':
      return ['member_invite'];
    case 'open':
    default:
      return legacyOpenIncludesMemberInvite ? ['open', 'member_invite'] : ['open'];
  }
}

export function deriveLegacyRegistrationMode(modes) {
  const list = Array.isArray(modes) ? modes : [];
  if (list.length === 0) return 'closed';
  if (list.includes('open')) return 'open';
  if (list.includes('approval')) return 'approval';
  if (list.includes('member_invite')) return 'member_invite';
  if (list.includes('invite_only')) return 'invite_only';
  return 'closed';
}

export function getRegistrationPolicyFlags(circleCfg = {}) {
  const hasExplicitArray = Array.isArray(circleCfg?.registrationModes);
  const modes = normalizeRegistrationModes(
    hasExplicitArray ? circleCfg.registrationModes : null,
    circleCfg?.registrationMode || 'open',
    !hasExplicitArray,
  );
  const legacyMode = deriveLegacyRegistrationMode(modes);
  const isClosed = modes.length === 0;
  const allowsOpen = modes.includes('open');
  const allowsApproval = !allowsOpen && modes.includes('approval');
  const allowsAdminInvite = modes.includes('invite_only');
  const allowsMemberInvite = modes.includes('member_invite');
  const allowsCodeless = allowsOpen || allowsApproval;
  const allowsAnyInvite = allowsAdminInvite || allowsMemberInvite;
  const requiresInvite = !isClosed && !allowsCodeless && allowsAnyInvite;
  return {
    modes,
    legacyMode,
    isClosed,
    allowsOpen,
    allowsApproval,
    allowsAdminInvite,
    allowsMemberInvite,
    allowsCodeless,
    allowsAnyInvite,
    requiresInvite,
  };
}

const SECRET_KEYS = {
  smtpPassword: 'secret:smtp_password',
  webhookUrl: 'secret:webhook_url',
  webhookSecret: 'secret:webhook_secret',
  umamiApiToken: 'secret:umami_api_token',
  aiApiKey: 'secret:ai_api_key',
  oauthGithubClientSecret: 'secret:oauth_github_client_secret',
  oauthGoogleClientSecret: 'secret:oauth_google_client_secret',
};

export function getRawSetting(db, key, fallback = undefined) {
  const row = db.prepare('SELECT value_json FROM site_settings WHERE key = ?').get(key);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value_json);
  } catch {
    return fallback;
  }
}

export function setRawSetting(db, key, value, isSecret = false) {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO site_settings (key, value_json, is_secret, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, is_secret = excluded.is_secret, updated_at = excluded.updated_at`,
  ).run(key, JSON.stringify(value), isSecret ? 1 : 0, now);
}

export function getSecretSetting(db, secretName, encryptionSecret) {
  const key = SECRET_KEYS[secretName];
  if (!key) return '';
  const encoded = getRawSetting(db, key, '');
  return encoded ? decryptSecret(encoded, encryptionSecret) : '';
}

export function setSecretSetting(db, secretName, plaintext, encryptionSecret) {
  const key = SECRET_KEYS[secretName];
  if (!key) return;
  const encoded = plaintext ? encryptSecret(plaintext, encryptionSecret) : '';
  setRawSetting(db, key, encoded, true);
}

export function hasSecretSetting(db, secretName) {
  const key = SECRET_KEYS[secretName];
  if (!key) return false;
  const encoded = getRawSetting(db, key, '');
  return Boolean(typeof encoded === 'string' && encoded.startsWith('v1:'));
}

export function getSiteSettings(db) {
  const merged = {};
  for (const [key, def] of Object.entries(DEFAULT_SITE_SETTINGS)) {
    const stored = getRawSetting(db, key);
    if (key === 'friendLinks') {
      const s = stored && typeof stored === 'object' ? stored : {};
      merged.friendLinks = {
        ...def,
        ...s,
        mySiteInfo: {
          ...def.mySiteInfo,
          ...(s.mySiteInfo && typeof s.mySiteInfo === 'object' ? s.mySiteInfo : {}),
        },
        categories: Array.isArray(s.categories) && s.categories.length ? s.categories : [...def.categories],
      };
    } else if (key === 'navItems') {
      merged.navItems = Array.isArray(stored) && stored.length
        ? stored.map((item) =>
            item && item.kind === 'builtin' && item.key === 'circles' && item.to === '/circles'
              ? { ...item, to: '/forum' }
              : item,
          )
        : null;
    } else if (key === 'circles') {
      const s = stored && typeof stored === 'object' ? stored : {};
      const hasExplicitModes = Array.isArray(s.registrationModes);
      const regModes = normalizeRegistrationModes(
        hasExplicitModes ? s.registrationModes : null,
        s.registrationMode || def.registrationMode,
        !hasExplicitModes,
      );
      merged.circles = {
        ...def,
        ...s,
        registrationModes: regModes,
        registrationMode: deriveLegacyRegistrationMode(regModes),
        threadTypes: normalizeThreadTypesConfig(s.threadTypes),
      };
    } else if (key === 'geoAccess') {
      const s = stored && typeof stored === 'object' ? stored : {};
      const normCodes = (val, fallback) =>
        Array.isArray(val)
          ? [...new Set(val.map((c) => String(c || '').trim().toUpperCase()).filter((c) => /^[A-Z0-9]{2}$/.test(c)))]
          : [...fallback];
      const mode = ['block', 'shadow', 'off'].includes(s.mode) ? s.mode : def.mode;
      merged.geoAccess = {
        ...def,
        ...s,
        enabled: s.enabled !== undefined ? Boolean(s.enabled) : def.enabled,
        mode,
        blockedCountries: normCodes(s.blockedCountries, def.blockedCountries),
        exemptCountries: normCodes(s.exemptCountries, def.exemptCountries),
        exemptAdminRoutes: s.exemptAdminRoutes !== undefined ? Boolean(s.exemptAdminRoutes) : true,
        bypassStaff: s.bypassStaff !== undefined ? Boolean(s.bypassStaff) : true,
        fallbackLookupEnabled: s.fallbackLookupEnabled !== undefined ? Boolean(s.fallbackLookupEnabled) : true,
        offlineAutoSync: s.offlineAutoSync !== undefined ? Boolean(s.offlineAutoSync) : true,
        offlineSyncIntervalDays:
          Number.isInteger(Number(s.offlineSyncIntervalDays)) &&
          Number(s.offlineSyncIntervalDays) >= 1 &&
          Number(s.offlineSyncIntervalDays) <= 30
            ? Number(s.offlineSyncIntervalDays)
            : 7,
        allowlistIps: Array.isArray(s.allowlistIps)
          ? [...new Set(s.allowlistIps.map((x) => String(x || '').trim()).filter(Boolean))]
          : [],
        customNoticeZh: typeof s.customNoticeZh === 'string' ? s.customNoticeZh : '',
        customNoticeEn: typeof s.customNoticeEn === 'string' ? s.customNoticeEn : '',
        contactEmail: typeof s.contactEmail === 'string' ? s.contactEmail : '',
      };
    } else if (key === 'powCaptcha') {
      merged.powCaptcha = normalizePowCaptchaSettings(stored);
    } else if (key === 'economy') {
      merged.economy = normalizeEconomyConfig(stored);
    } else if (key === 'ai') {
      merged.ai = normalizeAiSettings(stored);
    } else if (key === 'oauth') {
      merged.oauth = normalizeOAuthSettings(stored);
    } else if (key === 'defaultThemeSkin') {
      merged.defaultThemeSkin = normalizeThemeSkin(stored, def);
    } else if (def && typeof def === 'object' && !Array.isArray(def)) {
      merged[key] = { ...def, ...(stored && typeof stored === 'object' ? stored : {}) };
    } else {
      merged[key] = stored !== undefined ? stored : def;
    }
  }

  // Synthesize default navItems respecting legacy navModules when navItems has not been customized yet
  if (!merged.navItems) {
    const mods = merged.navModules || DEFAULT_SITE_SETTINGS.navModules;
    merged.navItems = DEFAULT_SITE_SETTINGS.navItems.map((item) => {
      if (item.kind === 'builtin' && item.key in mods) {
        return { ...item, enabled: Boolean(mods[item.key]) };
      }
      if (item.kind === 'builtin' && item.key === 'links') {
        return { ...item, enabled: Boolean(merged.friendLinks?.enabled ?? true) };
      }
      return { ...item };
    });
  }

  return merged;
}

export function getPublicSiteSettings(db) {
  const full = getSiteSettings(db);
  return {
    siteTitle: full.siteTitle,
    siteSubtitle: full.siteSubtitle,
    siteDescription: full.siteDescription,
    announcement: full.announcement,
    defaultAuthorName: full.defaultAuthorName,
    defaultAuthorBio: full.defaultAuthorBio,
    contactEmail: typeof full.contactEmail === 'string' ? full.contactEmail : DEFAULT_SITE_SETTINGS.contactEmail,
    contactWechat: typeof full.contactWechat === 'string' ? full.contactWechat : DEFAULT_SITE_SETTINGS.contactWechat,
    commentModeration: full.commentModeration,
    guestbookModeration: full.guestbookModeration,
    postsPerPage: full.postsPerPage,
    newsletterEnabled: full.newsletterEnabled !== false,
    defaultThemeSkin: normalizeThemeSkin(full.defaultThemeSkin, 'swiss'),
    navModules: full.navModules,
    navItems: full.navItems,
    friendLinks: full.friendLinks,
    analytics: {
      statsMode: full.analytics?.statsMode === 'umami_api' ? 'umami_api' : 'static_json',
      respectAdminIgnore: Boolean(full.analytics?.respectAdminIgnore),
      umamiHost: (() => {
        if (full.analytics?.enabled === false) return '';
        try {
          const u = new URL(String(full.analytics?.scriptUrl || ''));
          return u.hostname || '';
        } catch {
          return '';
        }
      })(),
    },
    geoContactEmail: full.geoAccess?.contactEmail || '',
    circles: {
      enabled: full.circles?.enabled !== false,
      registrationMode: full.circles?.registrationMode || 'open',
      registrationModes: Array.isArray(full.circles?.registrationModes)
        ? full.circles.registrationModes
        : normalizeRegistrationModes(null, full.circles?.registrationMode || 'open', true),
      requireEmailVerification: Boolean(full.circles?.requireEmailVerification),
      creationPolicy: full.circles?.creationPolicy || 'staff_only',
      defaultMemberInviteQuota: Number(full.circles?.defaultMemberInviteQuota ?? 5),
      memberInviteExpireDays: Number(full.circles?.memberInviteExpireDays ?? 7),
      memberInviteMaxUsesPerLink: Number(full.circles?.memberInviteMaxUsesPerLink ?? 10),
      memberInviteMaxActiveLinks: Number(full.circles?.memberInviteMaxActiveLinks ?? 20),
      maxUploadBytes: Number(full.circles?.maxUploadBytes) || 3 * 1024 * 1024,
      threadTypes: normalizeThreadTypesConfig(full.circles?.threadTypes),
    },
    powCaptcha: normalizePowCaptchaSettings(full.powCaptcha),
    economy: getPublicEconomyConfig(full.economy),
    ai: getPublicAiSettings(full.ai, hasSecretSetting(db, 'aiApiKey')),
    oauth: getPublicOAuthSettings(
      full.oauth,
      hasSecretSetting(db, 'oauthGithubClientSecret'),
      hasSecretSetting(db, 'oauthGoogleClientSecret'),
    ),
  };
}

export function getAdminSiteSettings(db, analyticsService = null) {
  const full = getSiteSettings(db);
  return {
    ...full,
    smtp: {
      ...full.smtp,
      hasPassword: hasSecretSetting(db, 'smtpPassword'),
    },
    webhook: {
      ...full.webhook,
      hasUrl: hasSecretSetting(db, 'webhookUrl'),
      hasSecret: hasSecretSetting(db, 'webhookSecret'),
    },
    analytics: {
      ...full.analytics,
      hasApiToken: hasSecretSetting(db, 'umamiApiToken'),
      status: analyticsService ? analyticsService.getStatus() : null,
    },
    ai: {
      ...full.ai,
      hasApiKey: hasSecretSetting(db, 'aiApiKey'),
    },
    oauth: {
      ...full.oauth,
      github: {
        ...full.oauth.github,
        hasClientSecret: hasSecretSetting(db, 'oauthGithubClientSecret'),
      },
      google: {
        ...full.oauth.google,
        hasClientSecret: hasSecretSetting(db, 'oauthGoogleClientSecret'),
      },
    },
  };
}
