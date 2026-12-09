<template>
  <section
    id="use-cases"
    ref="sectionEl"
    class="mk-section mku"
    :class="{ 'is-held': held || !inView }"
    aria-labelledby="mku-title"
    @pointerenter="hovering = true"
    @pointerleave="hovering = false"
    @focusin="focused = true"
    @focusout="onFocusOut"
  >
    <div class="mk-container">
      <div class="mv-head">
        <div>
          <h2 id="mku-title" class="mv-h2">Built for <MvMark>every counter.</MvMark></h2>
        </div>
        <div class="mv-head__aside">
          <p class="mv-lede">
            Phones by IMEI, laptops by serial, groceries by barcode, cars by chassis number. Each
            one recorded the way your counter sells it.
          </p>
        </div>
      </div>

      <div class="mkw">
        <!-- An index of trades: the open one shows what Storvv does for it -->
        <ol class="mkw__index">
          <li
            v-for="(trade, i) in trades"
            :key="trade.id"
            class="mkw__item"
            :class="{ 'is-open': active === i }"
          >
            <!-- While the trades play on their own, the open row's rule fills as a timer -->
            <span
              v-if="active === i && cycling"
              :key="`progress-${active}`"
              class="mkw__progress"
              aria-hidden="true"
              @animationend="next"
            />
            <button
              :id="`mku-tab-${trade.id}`"
              type="button"
              class="mkw__head"
              :aria-expanded="active === i"
              :aria-controls="`mku-detail-${trade.id}`"
              @click="choose(i)"
            >
              <span class="mkw__name">{{ trade.label }}</span>
            </button>
            <div
              :id="`mku-detail-${trade.id}`"
              class="mkw__detail"
              role="region"
              :aria-labelledby="`mku-tab-${trade.id}`"
              :hidden="active !== i"
            >
              <h3 class="mkw__title">{{ trade.title }}</h3>
              <p class="mkw__text">{{ trade.text }}</p>
              <p class="mkw__specs">
                {{ trade.points.map((point) => point.label).join(' · ') }}
              </p>
            </div>
          </li>
        </ol>

        <!-- The photo, with what the app recorded on a card lifted over its corner -->
        <figure class="mkw__figure">
          <div class="mkw__frame">
            <Transition name="mkw-photo">
              <img
                :key="current.id"
                class="mkw__photo"
                :src="current.src"
                :alt="current.alt"
                width="864"
                height="1152"
                loading="lazy"
                decoding="async"
              />
            </Transition>
            <!-- Film grain, so the photo reads as taken, not rendered -->
            <span class="mkw__grain" aria-hidden="true" />
          </div>
          <figcaption class="mkw__caption">
            <!-- A paper slip with a torn receipt edge, the same edge as a printed receipt -->
            <div class="mkw__slip">
              <span :key="`tag-${current.id}`" class="mkw__tag">
                <span class="mkw__tag-dot" aria-hidden="true" />
                {{ current.label }} · recorded in Storvv
              </span>
              <ul :key="`notes-${current.id}`" class="mkw__readout" aria-hidden="true">
                <li v-for="(note, n) in current.notes" :key="note.title" :style="{ '--n': n }">
                  <b>{{ note.title }}</b>
                  <span>{{ note.text }}</span>
                </li>
              </ul>
            </div>
          </figcaption>
        </figure>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import MvMark from '~/components/marketing/v2/MvMark.vue'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  BellRing,
  Car,
  ClipboardList,
  HandCoins,
  Headphones,
  Laptop,
  Repeat,
  ScanBarcode,
  ShoppingBasket,
  Smartphone,
  Tv,
  Users,
  Wallet,
} from '~/icons'
import { useMarketingMotion } from '~/composables/useMarketingMotion'

const trades = [
  {
    id: 'gadgets',
    label: 'Phone shops',
    icon: Smartphone,
    title: 'Every phone by its IMEI',
    text: 'Know which unit sold. Trade-ins on the spot.',
    points: [
      { icon: ScanBarcode, label: 'IMEI and serial' },
      { icon: Repeat, label: 'Trade-ins' },
    ],
    notes: [
      { title: 'iPhone 13 · 128GB', text: 'IMEI saved · Ikeja branch' },
      { title: 'Trade-in priced', text: 'iPhone 11 · ₦180,000' },
    ],
    src: '/marketing/people/gadget-store.webp',
    alt: 'A gadget store attendant showing a smartwatch to a customer across a table of phones',
  },
  {
    id: 'laptops',
    label: 'Laptops & computers',
    icon: Laptop,
    title: 'Serials and specs per unit',
    text: 'Each laptop by serial, with RAM and storage.',
    points: [
      { icon: ScanBarcode, label: 'Serial numbers' },
      { icon: ClipboardList, label: 'Custom spec fields' },
    ],
    notes: [
      { title: 'HP EliteBook 840', text: 'Serial saved · 16GB · 512GB' },
      { title: 'Part payment', text: '₦250,000 of ₦610,000' },
    ],
    src: '/marketing/tour-stockroom.webp',
    alt: 'A shop owner checking stock on a tablet beside shelves of boxed laptops',
  },
  {
    id: 'electronics',
    label: 'Electronics & appliances',
    icon: Tv,
    title: 'Big tickets, paid in parts',
    text: 'TVs and appliances by serial, on part payment.',
    points: [
      { icon: Wallet, label: 'Part payments' },
      { icon: HandCoins, label: 'Customer balances' },
    ],
    notes: [
      { title: 'Part payment received', text: '₦150,000 of ₦420,000' },
      { title: '55" TV · Serial saved', text: 'Showroom 2' },
    ],
    src: '/marketing/people/electronics.webp',
    alt: 'An electronics store owner holding a tablet beside shelves of TVs and boxed speakers',
  },
  {
    id: 'accessories',
    label: 'Accessories',
    icon: Headphones,
    title: 'Fast sales, full shelves',
    text: 'Scan chargers and cases. Alerts before they run out.',
    points: [
      { icon: ScanBarcode, label: 'Camera barcode scan' },
      { icon: BellRing, label: 'Low-stock alerts' },
    ],
    notes: [
      { title: 'Low stock', text: '20W charger · 4 left' },
      { title: 'Receipt ready', text: '₦17,000 · PDF downloaded' },
    ],
    src: '/marketing/tour-counter.webp',
    alt: 'A shop attendant holding out a card terminal at the counter, a shopping bag beside him',
  },
  {
    id: 'supermarkets',
    label: 'Supermarkets & groceries',
    icon: ShoppingBasket,
    title: 'Hundreds of items, counted for you',
    text: 'Scan at the till. Stock drops with every sale.',
    points: [
      { icon: ScanBarcode, label: 'Barcode scan' },
      { icon: BellRing, label: 'Low-stock alerts' },
    ],
    notes: [
      { title: 'Rice · 50kg bag', text: '20 in stock · Barcode saved' },
      { title: 'Low stock', text: 'Vegetable oil 5L · 3 left' },
    ],
    src: '/marketing/people/supermarket.webp',
    alt: 'A supermarket attendant scanning stock with a handheld scanner beside shelves of fresh vegetables',
  },
  {
    id: 'cars',
    label: 'Car dealers',
    icon: Car,
    title: 'Every car by its chassis number',
    text: 'One record per car. Paid in parts, owed in full view.',
    points: [
      { icon: ClipboardList, label: 'Custom spec fields' },
      { icon: Users, label: 'Customer balances' },
    ],
    notes: [
      { title: 'Toyota Camry 2018', text: 'Chassis no. saved · Lot A' },
      { title: 'Part payment', text: '₦6,000,000 of ₦14,500,000' },
    ],
    src: '/marketing/people/car-dealer.webp',
    alt: 'A car dealer holding up a car key and a tablet in a showroom, a white SUV behind him',
  },
]

const route = useRoute()
/** `?trade=electronics` (from the header's Product menu) opens that tab */
const tradeFromQuery = () => trades.findIndex((trade) => trade.id === route.query.trade)
// Opens on the first trade so the page matches its pre-built HTML; ?trade= applies once mounted
const active = ref(0)
watch(
  () => route.query.trade,
  () => {
    const index = tradeFromQuery()
    if (index >= 0) choose(index)
  }
)
const current = computed(() => trades[active.value]!)

/*
 * The trades play on their own: the open row's rule fills over a few seconds, then the next
 * trade opens. It holds while the visitor points at or tabs into the section, or it is off
 * screen; it stops for good once they pick a trade; and it never runs for reduced motion or
 * after the site-wide pause.
 */
const { still } = useMarketingMotion()
const picked = ref(false)
const cycling = computed(() => !picked.value && !still.value)
const hovering = ref(false)
const focused = ref(false)
const inView = ref(false)
const held = computed(() => hovering.value || focused.value)
const sectionEl = ref<HTMLElement | null>(null)

function next() {
  active.value = (active.value + 1) % trades.length
}

function choose(index: number) {
  picked.value = true
  active.value = index
}

function onFocusOut(event: FocusEvent) {
  if (!sectionEl.value?.contains(event.relatedTarget as Node | null)) focused.value = false
}

// Fetch every trade's photo once the section is near, so switching shows the new one at once
let observer: IntersectionObserver | null = null
let viewObserver: IntersectionObserver | null = null
onMounted(() => {
  const fromQuery = tradeFromQuery()
  if (fromQuery >= 0) choose(fromQuery)
  const section = document.getElementById('use-cases')
  if (!section || !('IntersectionObserver' in window)) return
  viewObserver = new IntersectionObserver(
    (entries) => (inView.value = entries.some((entry) => entry.isIntersecting)),
    { threshold: 0.25 }
  )
  viewObserver.observe(section)
  observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      for (const trade of trades) new Image().src = trade.src
      observer?.disconnect()
    },
    { rootMargin: '400px 0px' }
  )
  observer.observe(section)
})
onUnmounted(() => {
  observer?.disconnect()
  viewObserver?.disconnect()
})
</script>
