<script setup lang="ts">
// Old paths kept for bookmarks and notification deep links: both open the storefront page.
definePageMeta({ alias: ['/dashboard/storefront-inquiries'] })
await navigateTo('/dashboard/storefront', { redirectCode: 301, replace: true })
</script>
