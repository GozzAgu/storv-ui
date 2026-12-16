import type {
  StorefrontPublicItemView,
  StorefrontPublicListing,
  StorefrontPublicProfile,
  StorefrontPublicStoreView,
} from '~/types/storefront'
import { legacyPaymentLinksEnabled } from '~/server/utils/legacy-payment-links'
import { resolveCategoryKind } from '~/utils/category-kinds'
import { safeSocialLinks } from '~/utils/storefront-social-links'
import { effectiveListingAvailability } from '~/server/utils/storefront-reservation'

/** Listings carry their writer's owner and store; only the storefront owner's own items count. */
export function isListingOfStore(
  listing: Pick<StorefrontPublicListing, 'ownerUid' | 'storeId'>,
  ownerUid: string | undefined,
  storeId: string | undefined
): boolean {
  return Boolean(
    ownerUid && storeId && listing.ownerUid === ownerUid && listing.storeId === storeId
  )
}

export function publicStorefrontProfileDto(
  profile: StorefrontPublicProfile
): StorefrontPublicStoreView {
  return {
    slug: profile.slug,
    displayName: profile.displayName,
    tagline: profile.tagline || null,
    description: profile.description || null,
    logoUrl: profile.logoUrl || null,
    city: profile.city || null,
    addressPublic: profile.addressPublic || null,
    phonePublic: profile.phonePublic || null,
    whatsappE164: profile.whatsappE164 || null,
    emailPublic: profile.emailPublic || null,
    social: safeSocialLinks(profile.social),
    collectionInfo: profile.collectionInfo || null,
    warrantyInfo: profile.warrantyInfo || null,
    currency: profile.currency || null,
    allowReservations: profile.allowReservations !== false,
    allowOnlineCheckout: profile.allowOnlineCheckout === true && legacyPaymentLinksEnabled(),
    acceptsPayments: false, // filled by handlers that check payout
  }
}

export function publicStorefrontListingDto(
  item: StorefrontPublicListing
): StorefrontPublicItemView {
  const toMs = (v: unknown): number | null => {
    if (!v) return null
    if (typeof v === 'number' && Number.isFinite(v)) return v
    const t = v as { toMillis?: () => number; seconds?: number }
    if (typeof t.toMillis === 'function') return t.toMillis()
    if (typeof t.seconds === 'number') return t.seconds * 1000
    if (v instanceof Date) return v.getTime()
    return null
  }

  return {
    id: item.id,
    title: item.title,
    price: item.price,
    currency: item.currency || null,
    // A lapsed guest hold shows as available before the cron releases it.
    availability: effectiveListingAvailability(item),
    categoryPath: item.categoryPath,
    categoryName: item.categoryName,
    // Listings saved before kinds existed have none; guess from the names until they resync.
    categoryKind: resolveCategoryKind(
      item.categoryKind,
      item.categoryName,
      item.categoryPath,
      item.title
    ),
    attributes: item.attributes || [],
    description: item.description || null,
    imageUrl: item.imageUrl || null,
    firstListedAtMs: toMs(item.firstListedAt) ?? toMs(item.updatedAt),
    updatedAtMs: toMs(item.updatedAt),
  }
}
