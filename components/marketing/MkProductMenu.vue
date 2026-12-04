<template>
  <MkNavMenu
    label="Product"
    :heading="{ label: 'How Storvv works', to: '/#product' }"
    lede="One system for the stock room, the counter and the daily report, built for gadget stores."
    :items="businesses"
    :side="{
      heading: 'Problems it solves',
      lede: 'The everyday headaches Storvv takes off your plate.',
      items: problems,
      link: { label: 'Watch a sample sale', to: '/#try' },
    }"
  />
</template>

<script setup lang="ts">
import {
  BarChart3,
  Building2,
  HandCoins,
  Headphones,
  Laptop,
  PackageSearch,
  ShieldCheck,
  Smartphone,
  Tv,
  WifiOff,
  Workflow,
} from '~/icons'
import MkNavMenu, {
  type MkNavMenuItem,
  type MkNavMenuSideItem,
} from '~/components/marketing/MkNavMenu.vue'

const businesses: MkNavMenuItem[] = [
  {
    icon: Smartphone,
    title: 'Phone shops',
    tint: 'sky',
    text: 'Every phone by its IMEI, plus trade-ins.',
    to: '/?trade=gadgets#use-cases',
  },
  {
    icon: Laptop,
    title: 'Laptops & computers',
    tint: 'lilac',
    text: 'Serials and spec fields on every unit.',
    to: '/?trade=laptops#use-cases',
  },
  {
    icon: Tv,
    title: 'Electronics',
    tint: 'sage',
    text: 'Big tickets sold on part payment.',
    to: '/?trade=electronics#use-cases',
  },
  {
    icon: Headphones,
    title: 'Accessories',
    tint: 'peach',
    text: 'Fast scanning and low-stock alerts.',
    to: '/?trade=accessories#use-cases',
  },
  {
    icon: Building2,
    title: 'Many branches',
    tint: 'sand',
    text: 'One stock count, with confirmed transfers.',
    to: '/#product',
  },
  {
    icon: Workflow,
    title: 'See what it does',
    tint: 'rose',
    text: 'IMEI, selling, trade-ins and branches, with real screens.',
    to: '/#product',
  },
]

const problems: MkNavMenuSideItem[] = [
  {
    icon: PackageSearch,
    label: "Stock counts that don't add up",
    to: '/features?area=inventory#explore',
  },
  { icon: HandCoins, label: 'Losing track of who owes you', to: '/features?area=sales#explore' },
  {
    icon: WifiOff,
    label: 'Sales stuck when the internet drops',
    to: '/features?area=sales#explore',
  },
  {
    icon: Building2,
    label: "Branches you can't see from home",
    to: '/features?area=branches#explore',
  },
  {
    icon: ShieldCheck,
    label: 'Staff seeing more than they should',
    to: '/features?area=team#explore',
  },
  { icon: BarChart3, label: 'Adding up the day by hand', to: '/features?area=insights#explore' },
]
</script>
