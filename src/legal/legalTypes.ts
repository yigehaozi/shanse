/**
 * Shared legal policy versioning & strongly-typed structured document schema.
 *
 * IMPORTANT: Keep `LEGAL_POLICY_VERSION`, `LEGAL_EFFECTIVE_DATE`, and `LEGAL_UPDATED_DATE`
 * strictly synchronized with `server/legal.mjs` (enforced by `server/legal.test.mjs`).
 */

export const LEGAL_POLICY_VERSION = '2026.11.30.3'
export const LEGAL_EFFECTIVE_DATE = '2026-11-28'
export const LEGAL_UPDATED_DATE = '2026-11-30'

export type LegalDocKind = 'terms' | 'privacy' | 'rules'

export interface LegalSiteContext {
  siteTitle: string
  siteUrl: string
  siteHost: string
  umamiHost: string
  contactEmail: string
  currencySymbol: string
}

export interface LegalTable {
  caption?: string
  headers: string[]
  rows: string[][]
  /** 0-based column indexes that should render in monospace (e.g. keys, codes, limits). Defaults to [] */
  monoCols?: number[]
}

export interface LegalCallout {
  tone: 'info' | 'important' | 'warning'
  title: string
  body: string
}

export interface LegalSubSection {
  title: string
  paragraphs?: string[]
  bullets?: string[]
  table?: LegalTable
  callout?: LegalCallout
}

export type LegalWidgetKind =
  | 'umami-optout'
  | 'privacy-rights'
  | 'live-earn-table'
  | 'live-level-ladder'
  | 'live-sinks-table'
  | 'live-arcade-table'

export interface LegalSection {
  id: string
  num: string
  title: string
  paragraphs: string[]
  bullets?: string[]
  subsections?: LegalSubSection[]
  table?: LegalTable
  tables?: LegalTable[]
  callout?: LegalCallout
  /** Optional interactive or live-synced rule table slot rendered inside this section */
  widget?: LegalWidgetKind
}

export interface LegalChangelogEntry {
  version: string
  date: string
  summary: string
}

export interface LegalDocument {
  kind: LegalDocKind
  code: string
  title: string
  subtitle: string
  lead: string
  takeaways: string[]
  sections: LegalSection[]
  changelog: LegalChangelogEntry[]
}

export type LegalLocaleBundle = Record<LegalDocKind, LegalDocument>

export function interpolateLegal(text: string, ctx: LegalSiteContext): string {
  return text
    .replace(/\{siteTitle\}/g, ctx.siteTitle)
    .replace(/\{siteUrl\}/g, ctx.siteUrl)
    .replace(/\{siteHost\}/g, ctx.siteHost)
    .replace(/\{umamiHost\}/g, ctx.umamiHost)
    .replace(/\{contactEmail\}/g, ctx.contactEmail)
    .replace(/\{currencySymbol\}/g, ctx.currencySymbol)
}
