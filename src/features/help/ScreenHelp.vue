<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import SideDrawer from '@/shared/SideDrawer.vue'
import HelpSectionBody from './HelpSectionBody.vue'
import { helpForRoute, helpSections } from './content'

const route = useRoute()
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const headingId = useId()
const open = ref(false)
const section = computed(() => helpForRoute(route.name))
const helpLink = computed(() => ({ name: 'help', hash: helpSections.includes(section.value) ? `#${section.value.id}` : '' }))

watch(() => route.fullPath, () => { open.value = false })
</script>

<template>
  <button
    ref="trigger"
    type="button"
    class="icon-button screen-help__trigger"
    aria-label="Ayuda de esta pantalla"
    aria-haspopup="dialog"
    @click="open = true"
  >?</button>
  <SideDrawer v-model:open="open" :trigger="trigger" :title="section.title" :heading-id="headingId" close-label="Cerrar la ayuda">
    <HelpSectionBody class="screen-help__content" :section="section" @navigate="open = false" />
    <template #footer>
      <RouterLink :to="helpLink" class="action-link" @click="open = false">Ver toda la ayuda</RouterLink>
    </template>
  </SideDrawer>
</template>

<style scoped>
.screen-help__trigger { font-size: 1.25rem; }
.screen-help__content { padding: 1rem 1.25rem; }
</style>
