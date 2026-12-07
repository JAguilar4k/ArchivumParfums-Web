<script setup lang="ts">
withDefaults(defineProps<{
  name: 'menu' | 'search' | 'moon' | 'sun' | 'account' | 'bag' | 'chat' | 'close' | 'minus' | 'plus' | 'access' | 'pause'
    | 'play' | 'calendar' | 'box' | 'chart' | 'perfume' | 'upload' | 'drop' | 'people' | 'list' | 'clock' | 'shop'
  size?: number
}>(), { size: 22 })
</script>

<template>
  <svg
    aria-hidden="true"
    focusable="false"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path v-if="name === 'menu'" d="M4 7h16M4 12h16M4 17h16" />
    <g v-else-if="name === 'search'"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></g>
    <path v-else-if="name === 'moon'" d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
    <g v-else-if="name === 'sun'">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19" />
    </g>
    <g v-else-if="name === 'account'"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></g>
    <path v-else-if="name === 'bag'" d="M6 7h12l-1 13H7L6 7Zm3 0a3 3 0 0 1 6 0" />
    <path v-else-if="name === 'chat'" d="m4 20 1.3-3.9A8 8 0 1 1 8 19Z" />
    <path v-else-if="name === 'close'" d="m6 6 12 12M18 6 6 18" />
    <path v-else-if="name === 'minus'" d="M6 12h12" />
    <g v-else-if="name === 'access'">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="6.6" r="1.4" />
      <path d="M6.5 9.3 12 10.5l5.5-1.2M12 10.5v3.6l-2.6 4.6M12 14.1l2.6 4.6" />
    </g>
    <path v-else-if="name === 'pause'" d="M9 6v12M15 6v12" />
    <path v-else-if="name === 'play'" d="M8 5.5v13l10-6.5Z" />
    <path v-else-if="name === 'calendar'" d="M3 5h18v16H3zM3 10h18M8 3v4m8-4v4" />
    <path v-else-if="name === 'box'" d="m3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10M7.5 5l9 4" />
    <path v-else-if="name === 'chart'" d="M4 4v16h16M8 15v-4m5 4V7m5 8V4" />
    <path v-else-if="name === 'perfume'" d="M9 3h6v3H9zM10 6v2m4-2v2M6 8h12v13H6zM9 13h6" />
    <path v-else-if="name === 'upload'" d="M12 16V4M7 9l5-5 5 5M4 20h16" />
    <path v-else-if="name === 'drop'" d="M12 3c-2 4-7 8-7 12a7 7 0 0 0 14 0c0-4-5-8-7-12Z" />
    <g v-else-if="name === 'people'">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2 21a7 7 0 0 1 14 0m1-16a3.5 3.5 0 0 1 0 7m1 3a6 6 0 0 1 4 6" />
    </g>
    <path v-else-if="name === 'list'" d="M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1" />
    <g v-else-if="name === 'clock'"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></g>
    <path v-else-if="name === 'shop'" d="M3 9l1.5-5h15L21 9M3 9h18M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M5 12v9h14v-9m-9 9v-5h4v5" />
    <path v-else d="M6 12h12m-6-6v12" />
  </svg>
</template>
