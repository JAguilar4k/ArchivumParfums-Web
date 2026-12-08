<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { HelpSection } from './content'

defineProps<{ section: HelpSection; anchors?: boolean }>()
const emit = defineEmits<{ navigate: [] }>()
</script>

<template>
  <div class="help-section-body">
    <p v-for="(paragraph, index) in section.paragraphs" :key="index">
      <template v-if="typeof paragraph === 'string'">{{ paragraph }}</template>
      <template v-else>
        {{ paragraph.before }} <RouterLink :to="paragraph.to" @click="emit('navigate')">{{ paragraph.label }}</RouterLink> {{ paragraph.after }}
      </template>
    </p>
    <template v-if="section.glossary">
      <h3 :id="anchors ? section.glossary.id : undefined" :tabindex="anchors ? -1 : undefined">{{ section.glossary.title }}</h3>
      <dl class="glossary">
        <template v-for="{ term, description } in section.glossary.definitions" :key="term">
          <dt>{{ term }}</dt>
          <dd>{{ description }}</dd>
        </template>
      </dl>
    </template>
  </div>
</template>

<style scoped>
.help-section-body {
  display: grid;
  gap: 1rem;
}
</style>
