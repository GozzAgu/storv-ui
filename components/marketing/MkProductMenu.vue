<template>
  <MkNavMenu
    label="Product"
    :heading="{ label: 'Who it’s for', to: '/#use-cases', more: 'See every shop' }"
    :items="businesses"
    :side="{
      groups: [{ heading: 'Also in the app', items: inTheApp }],
      link: { label: 'Watch a sample sale', to: '/#try' },
    }"
  />
</template>

<script setup lang="ts">
import {
  ArrowLeftRight,
  Car,
  ClipboardList,
  Handshake,
  Headphones,
  History,
  Laptop,
  Repeat,
  ShoppingBasket,
  Smartphone,
  Truck,
  Tv,
} from '~/icons'
import MkNavMenu, {
  type MkNavMenuItem,
  type MkNavMenuSideItem,
} from '~/components/marketing/MkNavMenu.vue'

/** The trades on the home page's use-case section, gadgets first */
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
    title: 'Electronics & appliances',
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
    icon: ShoppingBasket,
    title: 'Supermarkets & groceries',
    tint: 'sand',
    text: 'Barcode scanning, stock counted for you.',
    to: '/?trade=supermarkets#use-cases',
  },
  {
    icon: Car,
    title: 'Car dealers',
    tint: 'rose',
    text: 'Every car by chassis number.',
    to: '/?trade=cars#use-cases',
  },
]

/** Pages from the app's own sidebar (utils/shell-nav.ts), named as the app names them */
const inTheApp: MkNavMenuSideItem[] = [
  { icon: ArrowLeftRight, label: 'Branch transfers', to: '/features?area=branches#explore' },
  { icon: Handshake, label: 'Stock lent out', to: '/features?area=branches#explore' },
  { icon: Repeat, label: 'Customer trade-ins', to: '/features?area=tradeins#explore' },
  { icon: Truck, label: 'Returns & write-offs', to: '/features?area=inventory#explore' },
  { icon: ClipboardList, label: 'Sales leads', to: '/features?area=sales#explore' },
  { icon: History, label: 'Activity log', to: '/features?area=team#explore' },
]
</script>
