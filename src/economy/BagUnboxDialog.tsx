import type { ReactNode } from 'react'
import type { MemberUser } from '../auth/authApi'
import { SwissDialog } from '../components/SwissDialogs'
import {
  CheckIcon,
  DewBoostIcon,
  ResourceBoxIcon,
  ShanshiCoinIcon,
  SparkHighlightIcon,
} from '../components/SwissIcons'
import { GuestbookAvatar } from '../guestbook/shared'
import { getBagUnboxCopy } from '../utils/i18n-bag-unbox'
import { getCosmeticSlotLabel } from '../utils/i18n-cosmetics'
import { localizeMedal, localizeShopItem } from '../utils/i18n-shanshi-catalog'
import { SHOP_EXPANSION_UI } from '../utils/i18n-shop-catalog'
import type { Language } from '../utils/languages'
import { FramedAvatar } from './MedalBadge'
import { MedalGlyph } from './MedalIcons'
import { CosmeticPreviewStage } from './UserCosmetics'
import type { CosmeticSlot, MedalConfig, ShopCatalogItem } from './economyApi'

export interface BagUnboxReveal {
  seq: number
  kind: 'unpack' | 'ore_pouch' | 'frame_box' | 'style_box' | 'style_bundle'
  sourceItem: ShopCatalogItem
  unpacked?: Array<{ key: string; qty: number }>
  addedBoostDays?: number
  coinsWon?: number
  refundCoins?: number
  duplicateKeys?: string[]
  bonusItem?: string | null
  unlockedFrame?: { key: string; nameZh: string; nameEn: string; animated: boolean } | null
  unlockedCosmetic?: {
    key: string
    kind: CosmeticSlot
    nameZh: string
    nameEn: string
    animated: boolean
  } | null
  unlockedCosmetics?: Array<{
    key: string
    kind: CosmeticSlot
    nameZh: string
    nameEn: string
    animated: boolean
  }>
  newlyGrantedMedals?: MedalConfig[]
}

interface BagUnboxDialogProps {
  reveal: BagUnboxReveal | null
  language: Language
  user: MemberUser
  currencySymbol: string
  shopItems: ShopCatalogItem[]
  remainingQty: number
  equippedFrameKey: string
  equippedCosmetics: {
    nameStyle?: string
    cardTheme?: string
    sealStyle?: string
    floorStyle?: string
  }
  busyKey: string
  renderItemGlyph: (itemKey: string, size?: number) => ReactNode
  onEquipFrame: (frameKey: string) => void
  onEquipCosmetic: (slot: CosmeticSlot, itemKey: string) => void
  onOpenAnother: (sourceItem: ShopCatalogItem) => void
  onClose: () => void
}

export function BagUnboxDialog({
  reveal,
  language,
  user,
  currencySymbol,
  shopItems,
  remainingQty,
  equippedFrameKey,
  equippedCosmetics,
  busyKey,
  renderItemGlyph,
  onEquipFrame,
  onEquipCosmetic,
  onOpenAnother,
  onClose,
}: BagUnboxDialogProps) {
  if (!reveal) return null

  const copy = getBagUnboxCopy(language)
  const shopExtra = SHOP_EXPANSION_UI[language] || SHOP_EXPANSION_UI.en
  const sourceLoc = localizeShopItem(language, reveal.sourceItem)

  const title =
    reveal.kind === 'unpack' || reveal.kind === 'style_bundle'
      ? copy.titleUnpack
      : reveal.kind === 'ore_pouch'
        ? copy.titleOrePouch
        : copy.titleMysteryBox

  const eyebrow =
    reveal.kind === 'unpack' || reveal.kind === 'style_bundle'
      ? copy.eyebrowUnpack
      : reveal.kind === 'ore_pouch'
        ? copy.eyebrowOrePouch
        : copy.eyebrowMysteryBox

  const findItem = (key: string) => shopItems.find((i) => i.key === key)

  const unlockedFrameItem = reveal.unlockedFrame ? findItem(reveal.unlockedFrame.key) : undefined
  const unlockedFrameLoc = reveal.unlockedFrame
    ? unlockedFrameItem
      ? localizeShopItem(language, unlockedFrameItem)
      : { name: reveal.unlockedFrame.nameZh || reveal.unlockedFrame.key, desc: '' }
    : null
  const isFrameEquipped = Boolean(reveal.unlockedFrame && equippedFrameKey === reveal.unlockedFrame.key)

  const unlockedCosmeticItem = reveal.unlockedCosmetic ? findItem(reveal.unlockedCosmetic.key) : undefined
  const unlockedCosmeticLoc = reveal.unlockedCosmetic
    ? unlockedCosmeticItem
      ? localizeShopItem(language, unlockedCosmeticItem)
      : { name: reveal.unlockedCosmetic.nameZh || reveal.unlockedCosmetic.key, desc: '' }
    : null
  const isCosmeticEquipped = Boolean(
    reveal.unlockedCosmetic &&
      ((reveal.unlockedCosmetic.kind === 'name_style' &&
        equippedCosmetics.nameStyle === reveal.unlockedCosmetic.key) ||
        (reveal.unlockedCosmetic.kind === 'card_theme' &&
          equippedCosmetics.cardTheme === reveal.unlockedCosmetic.key) ||
        (reveal.unlockedCosmetic.kind === 'seal_style' &&
          equippedCosmetics.sealStyle === reveal.unlockedCosmetic.key) ||
        (reveal.unlockedCosmetic.kind === 'floor_style' &&
          equippedCosmetics.floorStyle === reveal.unlockedCosmetic.key)),
  )

  const bonusItemObj = reveal.bonusItem ? findItem(reveal.bonusItem) : undefined
  const bonusItemLoc = bonusItemObj ? localizeShopItem(language, bonusItemObj) : null

  const coinsWon = Number(reveal.coinsWon || 0)
  const pouchTierLabel =
    coinsWon >= 145
      ? copy.pouchTierJackpot
      : coinsWon >= 95
        ? copy.pouchTierRich
        : copy.pouchTierNormal
  const pouchTierClass =
    coinsWon >= 145 ? 'is-jackpot' : coinsWon >= 95 ? 'is-rich' : 'is-normal'

  const openingBusy = busyKey === `use:${reveal.sourceItem.key}`
  const equipFrameBusy = Boolean(reveal.unlockedFrame && busyKey === `frame:${reveal.unlockedFrame.key}`)
  const equipCosmeticBusy = Boolean(
    reveal.unlockedCosmetic &&
      busyKey === `cosmetic:${reveal.unlockedCosmetic.kind}:${reveal.unlockedCosmetic.key}`,
  )

  const unpackedCount =
    (reveal.unpacked?.length || 0) + (reveal.addedBoostDays && reveal.addedBoostDays > 0 ? 1 : 0)

  const hasActiveEquipPrimary =
    (reveal.kind === 'frame_box' && Boolean(reveal.unlockedFrame) && !isFrameEquipped) ||
    (reveal.kind === 'style_box' && Boolean(reveal.unlockedCosmetic) && !isCosmeticEquipped)

  return (
    <SwissDialog
      open={Boolean(reveal)}
      title={title}
      className="eco-unbox-dialog"
      onClose={() => {
        if (!openingBusy) onClose()
      }}
    >
      <div key={reveal.seq} className="eco-unbox-body">
        {/* Source item receipt header */}
        <div className="eco-unbox-source-bar">
          <div className="eco-unbox-source-lead">
            <span className="eco-unbox-source-ico" aria-hidden="true">
              {renderItemGlyph(reveal.sourceItem.key, 15)}
            </span>
            <div className="eco-unbox-source-text">
              <span className="eco-unbox-eyebrow">{eyebrow}</span>
              <strong className="eco-unbox-source-name">{sourceLoc.name}</strong>
            </div>
          </div>
          <span className="eco-unbox-stock-pill eco-num">
            {copy.remainingStock(remainingQty)}
          </span>
        </div>

        {/* STAGE 1: Avatar Frame Mystery Box */}
        {reveal.kind === 'frame_box' && (
          reveal.unlockedFrame && unlockedFrameLoc ? (
            <div className="eco-unbox-stage is-collectible">
              <div className="eco-unbox-visual-wrap">
                <FramedAvatar frame={reveal.unlockedFrame.key}>
                  <GuestbookAvatar
                    seed={user.id}
                    avatarUrl={user.avatarUrl}
                    size={64}
                  />
                </FramedAvatar>
              </div>
              <div className="eco-unbox-badges">
                <span className="eco-meta-tag is-onboarding">
                  <SparkHighlightIcon size={10} />
                  <span>{copy.newUnlockTag}</span>
                </span>
                <span
                  className={`eco-meta-tag${reveal.unlockedFrame.animated ? ' is-animated' : ' is-static'}`}
                >
                  {reveal.unlockedFrame.animated ? shopExtra.badgeAnimated : shopExtra.badgeStatic}
                </span>
              </div>
              <h3 className="eco-unbox-prize-name">{unlockedFrameLoc.name}</h3>
              {unlockedFrameLoc.desc && (
                <p className="eco-unbox-prize-desc">{unlockedFrameLoc.desc}</p>
              )}
            </div>
          ) : (
            <div className="eco-unbox-stage is-coins">
              <span className="eco-meta-tag is-founding">{copy.refundAllOwnedTag}</span>
              <div className="eco-unbox-coins-hero eco-num">
                <ShanshiCoinIcon size={24} />
                <strong>+{coinsWon}</strong>
                <span>{currencySymbol}</span>
              </div>
              <p className="eco-unbox-prize-desc">
                {copy.refundAllOwnedDesc(coinsWon, currencySymbol)}
              </p>
            </div>
          )
        )}

        {/* STAGE 2: Style Cosmetic Mystery Box */}
        {reveal.kind === 'style_box' && (
          reveal.unlockedCosmetic && unlockedCosmeticLoc ? (
            <div className="eco-unbox-stage is-collectible">
              <div className="eco-unbox-cosmetic-wrap">
                <CosmeticPreviewStage
                  kind={reveal.unlockedCosmetic.kind}
                  itemKey={reveal.unlockedCosmetic.key}
                  sampleName={user.displayName || user.username}
                  sampleHandle={user.username}
                  sampleSeal={user.customSeal || '山色'}
                  avatarSeed={user.id}
                  avatarUrl={user.avatarUrl}
                  avatarFrame={equippedFrameKey || undefined}
                />
              </div>
              <div className="eco-unbox-badges">
                <span className="eco-meta-tag is-onboarding">
                  <SparkHighlightIcon size={10} />
                  <span>{copy.newUnlockTag}</span>
                </span>
                <span className="eco-meta-tag">
                  {getCosmeticSlotLabel(reveal.unlockedCosmetic.kind, language)}
                </span>
                <span
                  className={`eco-meta-tag${reveal.unlockedCosmetic.animated ? ' is-animated' : ' is-static'}`}
                >
                  {reveal.unlockedCosmetic.animated ? shopExtra.badgeAnimated : shopExtra.badgeStatic}
                </span>
              </div>
              <h3 className="eco-unbox-prize-name">{unlockedCosmeticLoc.name}</h3>
              {unlockedCosmeticLoc.desc && (
                <p className="eco-unbox-prize-desc">{unlockedCosmeticLoc.desc}</p>
              )}
            </div>
          ) : (
            <div className="eco-unbox-stage is-coins">
              <span className="eco-meta-tag is-founding">{copy.refundAllOwnedTag}</span>
              <div className="eco-unbox-coins-hero eco-num">
                <ShanshiCoinIcon size={24} />
                <strong>+{coinsWon}</strong>
                <span>{currencySymbol}</span>
              </div>
              <p className="eco-unbox-prize-desc">
                {copy.refundAllOwnedDesc(coinsWon, currencySymbol)}
              </p>
            </div>
          )
        )}

        {/* STAGE 2b: Curated 4-Piece Cosmetic Theme Bundle */}
        {reveal.kind === 'style_bundle' && (
          <div className="eco-unbox-stage is-unpack">
            <div className="eco-unbox-section-label">
              <SparkHighlightIcon size={12} />
              <span>{copy.unpackedSectionLabel}</span>
            </div>
            {(reveal.unlockedCosmetics || []).length > 0 && (
              <div className="eco-unbox-bundle-grid">
                {(reveal.unlockedCosmetics || []).map((piece) => {
                  const target = findItem(piece.key)
                  const loc = target
                    ? localizeShopItem(language, target)
                    : { name: piece.nameZh || piece.key, desc: '' }
                  const isPieceEq =
                    (piece.kind === 'name_style' && equippedCosmetics.nameStyle === piece.key) ||
                    (piece.kind === 'card_theme' && equippedCosmetics.cardTheme === piece.key) ||
                    (piece.kind === 'seal_style' && equippedCosmetics.sealStyle === piece.key) ||
                    (piece.kind === 'floor_style' && equippedCosmetics.floorStyle === piece.key)
                  return (
                    <div key={piece.key} className="eco-unbox-bundle-tile">
                      <div className="eco-unbox-bundle-tile-head">
                        <span className="eco-meta-tag is-slot">{getCosmeticSlotLabel(piece.kind, language)}</span>
                        <strong>{loc.name}</strong>
                      </div>
                      <CosmeticPreviewStage
                        kind={piece.kind}
                        itemKey={piece.key}
                        sampleName={user.displayName || user.username}
                        sampleHandle={user.username}
                        sampleSeal={user.customSeal || '山色'}
                        avatarSeed={user.id}
                        avatarUrl={user.avatarUrl}
                        avatarFrame={equippedFrameKey || undefined}
                      />
                      <button
                        type="button"
                        className={`eco-btn eco-btn-sm${isPieceEq ? '' : ' eco-btn-accent'}`}
                        disabled={isPieceEq || busyKey === `cosmetic:${piece.kind}:${piece.key}`}
                        onClick={() => onEquipCosmetic(piece.kind, piece.key)}
                      >
                        {isPieceEq ? copy.equippedDoneBtn : copy.equipNowBtn}
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
            {Number(reveal.refundCoins || 0) > 0 && (
              <div className="eco-unbox-bonus-drop">
                <span className="eco-unbox-bonus-ico" aria-hidden="true">
                  <ShanshiCoinIcon size={16} />
                </span>
                <div className="eco-unbox-bonus-text">
                  <span className="eco-unbox-bonus-label">{copy.refundAllOwnedTag}</span>
                  <strong>+{Number(reveal.refundCoins)} {currencySymbol}</strong>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STAGE 3: Shanshi Ore Pouch */}
        {reveal.kind === 'ore_pouch' && (
          <div className={`eco-unbox-stage is-coins ${pouchTierClass}`}>
            <span className={`eco-meta-tag ${coinsWon >= 145 ? 'is-founding' : coinsWon >= 95 ? 'is-animated' : ''}`}>
              <SparkHighlightIcon size={10} />
              <span>{pouchTierLabel}</span>
            </span>
            <div className="eco-unbox-coins-hero eco-num">
              <ShanshiCoinIcon size={26} />
              <strong>+{coinsWon}</strong>
              <span>{currencySymbol}</span>
            </div>

            {reveal.bonusItem && bonusItemLoc && (
              <div className="eco-unbox-bonus-drop">
                <span className="eco-unbox-bonus-ico" aria-hidden="true">
                  {renderItemGlyph(reveal.bonusItem, 16)}
                </span>
                <div className="eco-unbox-bonus-text">
                  <span className="eco-unbox-bonus-label">{copy.bonusDropLabel}</span>
                  <strong>{bonusItemLoc.name}</strong>
                </div>
                <span className="eco-unbox-qty-badge eco-num">×1</span>
              </div>
            )}
          </div>
        )}

        {/* STAGE 4: Bundle Packs & Starter Kits */}
        {reveal.kind === 'unpack' && (
          <div className="eco-unbox-stage is-unpack">
            <div className="eco-unbox-section-label">
              <ResourceBoxIcon size={12} />
              <span>{copy.unpackedSectionLabel}</span>
            </div>
            <div className={`eco-unbox-items-grid${unpackedCount === 1 ? ' is-single' : ''}`}>
              {(reveal.unpacked || []).map((entry) => {
                const target = findItem(entry.key)
                const loc = target
                  ? localizeShopItem(language, target)
                  : { name: entry.key, desc: '' }
                return (
                  <div key={entry.key} className="eco-unbox-item-tile">
                    <span className="eco-unbox-item-ico" aria-hidden="true">
                      {renderItemGlyph(entry.key, 18)}
                    </span>
                    <div className="eco-unbox-item-info">
                      <strong className="eco-unbox-item-name">{loc.name}</strong>
                      {loc.desc && <span className="eco-unbox-item-desc">{loc.desc}</span>}
                    </div>
                    <span className="eco-unbox-qty-badge eco-num">×{entry.qty}</span>
                  </div>
                )
              })}

              {Boolean(reveal.addedBoostDays && reveal.addedBoostDays > 0) && (
                <div className="eco-unbox-item-tile is-boost">
                  <span className="eco-unbox-item-ico" aria-hidden="true">
                    <DewBoostIcon size={18} />
                  </span>
                  <div className="eco-unbox-item-info">
                    <strong className="eco-unbox-item-name">{copy.boostDaysLabel}</strong>
                  </div>
                  <span className="eco-unbox-qty-badge eco-num">
                    {copy.boostDaysValue(Number(reveal.addedBoostDays || 0))}
                  </span>
                </div>
              )}
            </div>
            <p className="eco-unbox-stored-hint">{copy.storedInBagHint}</p>
          </div>
        )}

        {/* Linked Achievement Medals Unlocked */}
        {reveal.newlyGrantedMedals && reveal.newlyGrantedMedals.length > 0 && (
          <div className="eco-unbox-medals-strip">
            <span className="eco-unbox-medals-title">{copy.medalsUnlockedTitle}</span>
            <div className="eco-unbox-medals-list">
              {reveal.newlyGrantedMedals.map((medal) => {
                const mLoc = localizeMedal(language, medal)
                return (
                  <span key={medal.key} className="eco-unbox-medal-chip">
                    <MedalGlyph
                      medalKey={medal.key}
                      iconKey={medal.iconKey}
                      chassis={medal.chassis}
                      tier={medal.tier}
                      size={24}
                    />
                    <span>{mLoc.name}</span>
                  </span>
                )
              })}
            </div>
          </div>
        )}

        {/* Equal-height Footer Actions */}
        <div className="eco-unbox-foot">
          <div className="eco-unbox-foot-left">
            {reveal.kind === 'frame_box' && reveal.unlockedFrame && (
              <button
                type="button"
                className={`eco-btn eco-unbox-btn${isFrameEquipped ? '' : ' eco-btn-accent'}`}
                disabled={isFrameEquipped || equipFrameBusy || openingBusy}
                onClick={() => onEquipFrame(reveal.unlockedFrame!.key)}
              >
                {isFrameEquipped ? (
                  <>
                    <CheckIcon size={13} />
                    <span>{copy.equippedDoneBtn}</span>
                  </>
                ) : (
                  <span>{equipFrameBusy ? copy.equippingBtn : copy.equipNowBtn}</span>
                )}
              </button>
            )}

            {reveal.kind === 'style_box' && reveal.unlockedCosmetic && (
              <button
                type="button"
                className={`eco-btn eco-unbox-btn${isCosmeticEquipped ? '' : ' eco-btn-accent'}`}
                disabled={isCosmeticEquipped || equipCosmeticBusy || openingBusy}
                onClick={() =>
                  onEquipCosmetic(reveal.unlockedCosmetic!.kind, reveal.unlockedCosmetic!.key)
                }
              >
                {isCosmeticEquipped ? (
                  <>
                    <CheckIcon size={13} />
                    <span>{copy.equippedDoneBtn}</span>
                  </>
                ) : (
                  <span>{equipCosmeticBusy ? copy.equippingBtn : copy.equipNowBtn}</span>
                )}
              </button>
            )}

            {remainingQty > 0 && (
              <button
                type="button"
                className="eco-btn eco-unbox-btn"
                disabled={openingBusy}
                onClick={() => onOpenAnother(reveal.sourceItem)}
              >
                <span>
                  {openingBusy
                    ? copy.openingBtn
                    : reveal.kind === 'unpack'
                      ? copy.unpackAnotherBtn(remainingQty)
                      : copy.openAnotherBtn(remainingQty)}
                </span>
              </button>
            )}
          </div>

          <button
            type="button"
            className={`eco-btn eco-unbox-btn eco-unbox-confirm${hasActiveEquipPrimary ? '' : ' eco-btn-accent'}`}
            disabled={openingBusy}
            onClick={onClose}
          >
            <span>{copy.confirmBtn}</span>
          </button>
        </div>
      </div>
    </SwissDialog>
  )
}
