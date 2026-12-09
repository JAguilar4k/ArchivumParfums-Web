<script setup lang="ts">
import { ref, useId, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import ScreenHelp from '@/features/help/ScreenHelp.vue'
import StoreIcon from './StoreIcon.vue'

defineProps<{
  label: string
  menuLabel: string
  groups: readonly {
    id: string
    label: string
    links: readonly {
      name: string
      label: string
      icon: InstanceType<typeof StoreIcon>['$props']['name']
      under?: readonly string[]
    }[]
  }[]
}>()

const route = useRoute()
const navId = useId()
const expanded = ref(false)

watch(() => route.path, () => { expanded.value = false })

function isCurrent(link: { name: string; under?: readonly string[] }): boolean {
  return route.name === link.name || link.under?.includes(String(route.name)) === true
}
</script>

<template>
  <div class="sidebar-layout">
    <div class="sidebar-layout__side">
      <button
        type="button"
        class="button--secondary sidebar-layout__toggle"
        :aria-expanded="expanded"
        :aria-controls="navId"
        @click="expanded = !expanded"
      >
        <StoreIcon :name="expanded ? 'minus' : 'menu'" :size="20" /> {{ menuLabel }}
      </button>
      <div :id="navId" class="sidebar-layout__menu" :class="{ 'sidebar-layout__menu--expanded': expanded }">
        <slot name="identity" />
        <nav :aria-label="label">
          <div v-for="group in groups" :key="group.id">
            <p :id="`${navId}-${group.id}`" class="sidebar-layout__group-label">{{ group.label }}</p>
            <ul class="sidebar-layout__links" :aria-labelledby="`${navId}-${group.id}`">
              <li v-for="link in group.links" :key="link.name">
                <RouterLink :to="{ name: link.name }" :aria-current="isCurrent(link) ? 'page' : undefined">
                  <StoreIcon :name="link.icon" :size="20" /> {{ link.label }}
                </RouterLink>
              </li>
            </ul>
          </div>
        </nav>
      </div>
    </div>
    <div class="sidebar-layout__main">
      <header class="sidebar-layout__header"><ScreenHelp /></header>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.sidebar-layout {
  display: grid;
  grid-template-columns: 16.5rem minmax(0, 1fr);
  min-height: 70vh;
  border-block-start: 1px solid var(--color-divider);
}

.sidebar-layout__side {
  min-width: 0;
  padding-block: 1.75rem 2rem;
  border-inline-end: 1px solid var(--color-divider);
  background: var(--color-footer);
}

.sidebar-layout__toggle { display: none; }

.sidebar-layout__group-label {
  margin: 1.25rem 1.5rem 0.4rem;
  color: var(--color-text-muted);
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  overflow-wrap: break-word;
}

.sidebar-layout__links {
  margin: 0;
  padding: 0;
  list-style: none;
}

.sidebar-layout__links a {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: var(--target-size);
  padding: 0 1.5rem;
  border-inline-start: 2px solid transparent;
  color: var(--color-text);
  font-size: 0.9375rem;
  text-decoration: none;
  overflow-wrap: break-word;
}

.sidebar-layout__links a svg,
.sidebar-layout__toggle svg { flex: none; }

.sidebar-layout__links a:hover {
  background: var(--color-surface);
  text-decoration: underline;
}

.sidebar-layout__links a[aria-current] {
  border-inline-start-color: var(--color-accent);
  background: var(--color-surface);
  font-weight: 600;
}

.sidebar-layout__links a:focus-visible { outline-offset: -4px; }

.sidebar-layout__main {
  width: min(100%, 84rem);
  min-width: 0;
  padding: 1rem 0 4rem var(--page-gutter);
  overflow-wrap: break-word;
}

.sidebar-layout__header {
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 66rem) {
  /* auto 1fr: with the 70vh minimum, two auto rows would share the spare height and leave the menu bar half empty. */
  .sidebar-layout {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto 1fr;
  }
  .sidebar-layout__main { padding-inline: var(--page-gutter); }

  .sidebar-layout__side {
    padding-block: 0.75rem;
    border-inline-end: 0;
    border-block-end: 1px solid var(--color-divider);
  }

  .sidebar-layout__toggle {
    display: flex;
    gap: 0.75rem;
    margin-inline: var(--page-gutter);
    max-width: calc(100% - 2 * var(--page-gutter));
  }

  .sidebar-layout__menu { display: none; }
  .sidebar-layout__menu--expanded {
    display: block;
    margin-block-start: 1rem;
  }
}
</style>
