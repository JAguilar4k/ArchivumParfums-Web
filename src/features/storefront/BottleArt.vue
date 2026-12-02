<script setup lang="ts">
import { computed, useId } from 'vue'

import { bottleTint } from './bottlePalettes'

/**
 * A studio bottle drawn in SVG (Noir, #15), for perfumes without a photo and for decoration. It is never a photo of a
 * real brand. The id picks the shape and the cap, the olfactory family picks the color of the glass.
 */
const props = defineProps<{ id: string; family?: string | null; label?: string; hero?: boolean }>()

const shapes = [
  { body: 'M62 96h76a8 8 0 0 1 8 8v148a10 10 0 0 1-10 10H64a10 10 0 0 1-10-10V104a8 8 0 0 1 8-8z', cap: [78, 34, 44, 50, 3], neck: [88, 82, 24, 16], label: [72, 160, 56, 56] },
  { body: 'M100 104c-44 0-64 36-64 78s20 80 64 80 64-38 64-80-20-78-64-78z', cap: [82, 40, 36, 44, 18], neck: [90, 82, 20, 26], label: [72, 168, 56, 44] },
  { body: 'M44 128h112a10 10 0 0 1 10 10v114a10 10 0 0 1-10 10H44a10 10 0 0 1-10-10V138a10 10 0 0 1 10-10z', cap: [70, 62, 60, 52, 4], neck: [86, 112, 28, 18], label: [62, 172, 76, 52] },
  { body: 'M76 88h48a14 14 0 0 1 14 14v148a12 12 0 0 1-12 12H74a12 12 0 0 1-12-12V102a14 14 0 0 1 14-14z', cap: [80, 22, 40, 58, 20], neck: [90, 76, 20, 14], label: [70, 150, 60, 70] },
] as const

const caps = [
  ['#f6e3b0', '#b8893a', '#6e4c14'],
  ['#f6e3b0', '#b8893a', '#6e4c14'],
  ['#5a5552', '#1b1817', '#000000'],
  ['#c89a6a', '#7a4f2c', '#3e2614'],
] as const

function hash(text: string, size: number): number {
  let index = 0
  for (const character of text) index = (index * 31 + character.charCodeAt(0)) % 997
  return index % size
}

const uid = useId()
const shape = computed(() => shapes[hash(props.id, shapes.length)] ?? shapes[0])
const cap = computed(() => caps[hash(`${props.id}cap`, caps.length)] ?? caps[0])
const tint = computed(() => bottleTint(props.family))
const geometry = computed(() => {
  const [cx, cy, cw, ch, cr] = shape.value.cap
  const [nx, ny, nw, nh] = shape.value.neck
  const [lx, ly, lw, lh] = shape.value.label
  return { cx, cy, cw, ch, cr, nx, ny, nw, nh, lx, ly, lw, lh }
})
const fontSize = computed(() => Math.min(8.5, geometry.value.lw / 7.4).toFixed(1))
</script>

<template>
  <svg class="bottle-art" :class="{ 'bottle-art--hero': hero }" aria-hidden="true" focusable="false" width="200" height="290" viewBox="0 0 200 290">
    <defs>
      <linearGradient :id="`${uid}l`" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" :stop-color="tint[0]" stop-opacity=".92" /><stop offset="1" :stop-color="tint[1]" />
      </linearGradient>
      <linearGradient :id="`${uid}g`" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#fff" stop-opacity=".55" /><stop offset=".18" stop-color="#fff" stop-opacity=".08" />
        <stop offset=".7" stop-color="#000" stop-opacity="0" /><stop offset="1" stop-color="#000" stop-opacity=".28" />
      </linearGradient>
      <linearGradient :id="`${uid}c`" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" :stop-color="cap[1]" /><stop offset=".28" :stop-color="cap[0]" />
        <stop offset=".55" :stop-color="cap[1]" /><stop offset="1" :stop-color="cap[2]" />
      </linearGradient>
      <radialGradient :id="`${uid}s`" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#000" stop-opacity=".6" /><stop offset="1" stop-color="#000" stop-opacity="0" />
      </radialGradient>
      <clipPath :id="`${uid}k`"><path :d="shape.body" /></clipPath>
    </defs>
    <ellipse cx="100" cy="266" rx="74" ry="9" :fill="`url(#${uid}s)`" />
    <rect :x="geometry.nx" :y="geometry.ny" :width="geometry.nw" :height="geometry.nh" :fill="`url(#${uid}c)`" />
    <rect :x="geometry.cx" :y="geometry.cy" :width="geometry.cw" :height="geometry.ch" :rx="geometry.cr" :fill="`url(#${uid}c)`" />
    <rect :x="geometry.cx + 4" :y="geometry.cy + 3" width="3" :height="geometry.ch - 6" rx="1.5" fill="#fff" opacity=".45" />
    <path :d="shape.body" :fill="`url(#${uid}l)`" />
    <g :clip-path="`url(#${uid}k)`">
      <rect x="0" y="0" width="200" height="290" :fill="`url(#${uid}g)`" />
      <rect :x="geometry.lx" :y="geometry.ly" :width="geometry.lw" :height="geometry.lh" fill="#120c0a" opacity=".94" />
      <rect
        :x="geometry.lx + 3"
        :y="geometry.ly + 3"
        :width="geometry.lw - 6"
        :height="geometry.lh - 6"
        fill="none"
        stroke="#cbb07a"
        stroke-width=".6"
      />
      <text
        v-if="label"
        x="100"
        :y="geometry.ly + geometry.lh / 2 + 3"
        text-anchor="middle"
        font-family="Bodoni Moda, Georgia, serif"
        font-style="italic"
        :font-size="fontSize"
        fill="#e6d2a6"
      >{{ label }}</text>
      <rect :x="geometry.lx - 30" y="0" width="10" height="290" fill="#fff" opacity=".22" transform="skewX(-8)" />
    </g>
    <path :d="shape.body" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.2" />
  </svg>
</template>
