<template>
  <MkNavMenu
    label="Features"
    :heading="{ label: 'Features', to: '/features', more: 'All features' }"
    :items="areas"
    :side="{
      groups: [
        { heading: 'Built in', items: builtIn },
        { heading: 'Coming soon', items: comingSoon },
      ],
      link: { label: 'Book a walkthrough', to: '?walkthrough=1' },
    }"
  />
</template>

<script setup lang="ts">
import {
  BarChart3,
  Boxes,
  Building2,
  CreditCard,
  FileDown,
  FileSpreadsheet,
  ReceiptText,
  Repeat,
  ScanBarcode,
  Store,
  TabletSmartphone,
  UserCog,
  WifiOff,
} from '~/icons'
import MkNavMenu, {
  type MkNavMenuItem,
  type MkNavMenuSideItem,
} from '~/components/marketing/MkNavMenu.vue'

/** The six areas on /features, with the same names, in the same order */
const areas: MkNavMenuItem[] = [
  {
    icon: Boxes,
    title: 'IMEI & stock',
    tint: 'sand',
    text: 'IMEI or serial per unit, spec fields and low-stock alerts.',
    to: '/features?area=inventory#explore',
  },
  {
    icon: ReceiptText,
    title: 'Sales',
    tint: 'peach',
    text: 'Quick Sale, PDF receipts with warranty terms, and refunds.',
    to: '/features?area=sales#explore',
  },
  {
    icon: Repeat,
    title: 'Trade-ins',
    tint: 'rose',
    text: 'Trade-in credit on the sale, deposits and part payments.',
    to: '/features?area=tradeins#explore',
  },
  {
    icon: Building2,
    title: 'Branches',
    tint: 'sage',
    text: 'A second store, confirmed transfers and stock loans.',
    to: '/features?area=branches#explore',
  },
  {
    icon: UserCog,
    title: 'Team',
    tint: 'lilac',
    text: 'Roles, departments, two-factor sign-in and an activity log.',
    to: '/features?area=team#explore',
  },
  {
    icon: BarChart3,
    title: 'Reports',
    tint: 'sky',
    text: 'Overview, global search, and PDF and Excel exports.',
    to: '/features?area=insights#explore',
  },
]

const builtIn: MkNavMenuSideItem[] = [
  { icon: WifiOff, label: 'Offline selling' },
  { icon: ScanBarcode, label: 'Camera barcode scanning' },
  { icon: FileDown, label: 'PDF receipts' },
  { icon: FileSpreadsheet, label: 'Excel import and export' },
]

/** The same list as the Coming soon section on /features */
const comingSoon: MkNavMenuSideItem[] = [
  { icon: Store, label: 'Storefront', to: '/features#soon', soon: true },
  { icon: CreditCard, label: 'Payment links', to: '/features#soon', soon: true },
  { icon: TabletSmartphone, label: 'iOS and Android apps', to: '/features#soon', soon: true },
]
</script>
