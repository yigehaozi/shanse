import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { SiteFooter } from '../blog/SiteFooter'
import type { BlogBootstrap } from '../blog/types'
import {
  ArcadeGridIcon,
  ArrowUpRightIcon,
  CipherLockIcon,
  FortuneWheelIcon,
  HiLoScaleIcon,
  LedgerIcon,
  MarketStoreIcon,
  MinePickIcon,
  PlayingCardIcon,
  ShanshiCoinIcon,
  SoundOffIcon,
  SoundOnIcon,
} from '../components/SwissIcons'
import { Link, navigate } from '../router'
import { getBrandDisplayName } from '../utils/constants'
import { getShanshiArcadePageCopy } from '../utils/i18n-economy'
import { getShanshiArcadeCopy } from '../utils/i18n-shanshi-arcade'
import { getShanshiArcadeV2Copy } from '../utils/i18n-shanshi-arcade-v2'
import type { Language } from '../utils/languages'
import '../blog/blog.css'
import { DrawerBoardIcon } from './ArcadeArtwork'
import { ArcadeLeaderboardView } from './ArcadeLeaderboardView'
import { getArcadeLeaderboardCopy } from './arcadeLeaderboardI18n'
import { CoinLevelBadge } from './CoinLevelBadge'
import { playArcadeClick, useArcadeSound } from './arcadeSound'
import { ShanshiArcadePanel, type ArcadeGameTab } from './ShanshiArcadePanel'
import {
  fetchEconomySummary,
  subscribeEconomyChange,
  useEconomyConfig,
  type ArcadeOverviewResponse,
  type EconomySummary,
} from './economyApi'
import './economy.css'

type ArcadePageView = ArcadeGameTab | 'leaderboard'

const VALID_VIEWS = new Set<ArcadePageView>([
  'quarry',
  'codebreaker',
  'mines',
  'wheel',
  'blackjack',
  'hilo',
  'leaderboard',
])

function resolveViewFromRoute(gameParam?: string, search?: string): ArcadePageView {
  const fromQuery = new URLSearchParams(search || '').get('game') || ''
  const raw = (gameParam || fromQuery || 'quarry').toLowerCase() as ArcadePageView
  return VALID_VIEWS.has(raw) ? raw : 'quarry'
}

interface ShanshiArcadePageProps {
  language: Language
  bootstrap?: BlogBootstrap | null
  initialGame?: string
  search?: string
  onCopyEmail?: () => void
  onCopyWechat?: () => void
}

export function ShanshiArcadePage({
  language,
  bootstrap = null,
  initialGame,
  search,
  onCopyEmail = () => {},
  onCopyWechat = () => {},
}: ShanshiArcadePageProps) {
  const pageCopy = useMemo(() => getShanshiArcadePageCopy(language), [language])
  const aCopy = useMemo(() => getShanshiArcadeCopy(language), [language])
  const v2 = useMemo(() => getShanshiArcadeV2Copy(language), [language])
  const lbCopy = useMemo(() => getArcadeLeaderboardCopy(language), [language])
  const ecoCfg = useEconomyConfig()
  const { user, openAuthModal } = useAuth()
  const { soundEnabled, toggleSound } = useArcadeSound()

  const activeView = resolveViewFromRoute(initialGame, search)
  const isLeaderboard = activeView === 'leaderboard'
  const [summary, setSummary] = useState<EconomySummary | null>(null)
  const [arcadeOverview, setArcadeOverview] = useState<ArcadeOverviewResponse | null>(null)

  useEffect(() => {
    const brand = getBrandDisplayName(bootstrap?.settings.siteTitle, language)
    document.title = isLeaderboard ? `${lbCopy.pageTitle} · ${brand}` : `${pageCopy.title} · ${brand}`
  }, [isLeaderboard, lbCopy.pageTitle, pageCopy.title, bootstrap?.settings.siteTitle, language])

  const loadSummary = useCallback(async () => {
    if (!user) {
      setSummary(null)
      return
    }
    try {
      const res = await fetchEconomySummary()
      setSummary(res)
    } catch {
      /* ignore silent balance refresh error */
    }
  }, [user])

  useEffect(() => {
    void loadSummary()
    return subscribeEconomyChange(() => void loadSummary())
  }, [loadSummary])

  const symbol = summary?.config.currencySymbol || ecoCfg?.currencySymbol || 'SS'
  const uStats = arcadeOverview?.userStats || null

  const switchGame = useCallback((next: ArcadeGameTab) => {
    playArcadeClick()
    navigate(next === 'quarry' ? '/arcade' : `/arcade/${next}`, { replace: false })
  }, [])

  const openLeaderboard = useCallback(() => {
    playArcadeClick()
    navigate('/arcade/leaderboard', { replace: false })
  }, [])

  const gameTabs = useMemo(
    () =>
      [
        { id: 'quarry' as const, label: aCopy.tabQuarry, icon: <MinePickIcon size={14} /> },
        { id: 'codebreaker' as const, label: aCopy.tabCodebreaker, icon: <CipherLockIcon size={14} /> },
        { id: 'mines' as const, label: aCopy.tabMines, icon: <ArcadeGridIcon size={14} /> },
        { id: 'wheel' as const, label: v2.tabWheel, icon: <FortuneWheelIcon size={14} /> },
        { id: 'blackjack' as const, label: v2.tabBlackjack, icon: <PlayingCardIcon size={14} /> },
        { id: 'hilo' as const, label: v2.tabHilo, icon: <HiLoScaleIcon size={14} /> },
      ] as const,
    [aCopy.tabQuarry, aCopy.tabCodebreaker, aCopy.tabMines, v2.tabWheel, v2.tabBlackjack, v2.tabHilo],
  )

  return (
    <main id="main-content" className="bl-page eco-hub-shell eco-arcade-shell">
      <div className="bl-container">
        <div className="eco-hub-page">
          {/* Independent Swiss Arcade Masthead */}
          <header className="eco-hub-masthead eco-arcade-masthead">
            <div className="eco-hub-masthead-copy">
              <div className="eco-arcade-title-row">
                <h1 className="eco-hub-title">
                  <ArcadeGridIcon size={22} />
                  <span>{pageCopy.title}</span>
                </h1>
                <span className="eco-arcade-live-pill eco-num">{pageCopy.gamesCountBadge(gameTabs.length)}</span>
              </div>
              <p className="eco-hub-subtitle">{pageCopy.subtitle}</p>
            </div>

            <div className="eco-hub-masthead-right">
              {user ? (
                <div className="eco-hub-wallet-card eco-arcade-hub-card">
                  <div className="eco-hub-wallet-head">
                    <div className="eco-hub-wallet-bal eco-num">
                      <ShanshiCoinIcon size={16} />
                      <strong className="eco-hub-wallet-val">
                        {(summary?.balance ?? user.coinBalance ?? 0).toLocaleString()}
                      </strong>
                      <span className="eco-hub-wallet-sym">{symbol}</span>
                    </div>
                    <div className="eco-hub-wallet-meta eco-num">
                      {uStats ? (
                        <>
                          <span className="eco-arcade-head-chip">
                            <span className="eco-muted">{aCopy.statPlays}</span>
                            <strong>{uStats.totalPlays}</strong>
                          </span>
                          <span className="eco-arcade-head-chip">
                            <span className="eco-muted">{aCopy.statNet}</span>
                            <strong className={uStats.netProfit >= 0 ? 'eco-pos' : 'eco-neg'}>
                              {uStats.netProfit >= 0 ? `+${uStats.netProfit}` : uStats.netProfit} {symbol}
                            </strong>
                          </span>
                        </>
                      ) : (
                        <CoinLevelBadge
                          level={summary?.levelState.level ?? user.coinLevel ?? 1}
                          levelInfo={summary?.levelState.current ?? user.coinLevelInfo}
                          lang={language}
                          showTitle
                        />
                      )}
                    </div>
                  </div>
                  <div className="eco-arcade-card-actions">
                    <Link to="/me?tab=wallet" className="eco-hub-wallet-link">
                      <span className="eco-hub-wallet-link-label">
                        <LedgerIcon size={13} />
                        <span>{pageCopy.walletLink}</span>
                      </span>
                      <ArrowUpRightIcon size={12} className="eco-hub-wallet-link-arrow" />
                    </Link>
                    <Link to="/shanshi?tab=shop&filter=consumable" className="eco-hub-wallet-link is-secondary">
                      <span className="eco-hub-wallet-link-label">
                        <MarketStoreIcon size={13} />
                        <span>{pageCopy.marketTicketsLink}</span>
                      </span>
                      <ArrowUpRightIcon size={12} className="eco-hub-wallet-link-arrow" />
                    </Link>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="eco-btn eco-btn-accent eco-hub-login-btn"
                  onClick={() => openAuthModal('login')}
                >
                  <ArcadeGridIcon size={14} />
                  <span>{pageCopy.loginToPlay}</span>
                </button>
              )}
            </div>
          </header>

          {/* 6-Game Equal-Height Precision Milled Arcade Cartridge Rail (URL-synced) + Rankings Page + Sound Toggle */}
          <div className="eco-arcade-nav-strip arc-cartridge-rail">
            <nav className="eco-hub-tabs eco-arcade-nav-tabs" role="tablist" aria-label={pageCopy.title}>
              {gameTabs.map(t => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={activeView === t.id}
                  className={`eco-hub-tab-btn eco-arcade-cart-btn${activeView === t.id ? ' is-active' : ''}`}
                  onClick={() => switchGame(t.id)}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
            </nav>
            <div className="eco-arcade-nav-tools">
              <button
                type="button"
                className={`eco-arcade-sound-btn eco-arcade-rank-btn${isLeaderboard ? ' is-active' : ''}`}
                aria-current={isLeaderboard ? 'page' : undefined}
                aria-label={lbCopy.navAria}
                title={lbCopy.pageTitle}
                onClick={openLeaderboard}
              >
                <DrawerBoardIcon size={14} />
                <span className="eco-arcade-sound-label">{lbCopy.navBtn}</span>
              </button>
              <button
                type="button"
                className={`eco-arcade-sound-btn${soundEnabled ? ' is-on' : ' is-off'}`}
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? v2.sound.ariaOn : v2.sound.ariaOff}
                title={soundEnabled ? v2.sound.ariaOn : v2.sound.ariaOff}
                onClick={() => toggleSound()}
              >
                {soundEnabled ? <SoundOnIcon size={14} /> : <SoundOffIcon size={14} />}
                <span className="eco-arcade-sound-label">{soundEnabled ? v2.sound.on : v2.sound.off}</span>
              </button>
            </div>
          </div>

          <div className="eco-hub-body">
            {isLeaderboard ? (
              <ArcadeLeaderboardView
                language={language}
                symbol={symbol}
                onPlayGame={switchGame}
              />
            ) : (
              <ShanshiArcadePanel
                language={language}
                activeGame={activeView}
                balance={summary?.balance ?? user?.coinBalance ?? null}
                onGameChange={switchGame}
                onOverviewSync={setArcadeOverview}
                hideHeaderBar
              />
            )}
          </div>
        </div>

        <SiteFooter
          language={language}
          bootstrap={bootstrap}
          onCopyEmail={onCopyEmail}
          onCopyWechat={onCopyWechat}
        />
      </div>
    </main>
  )
}
