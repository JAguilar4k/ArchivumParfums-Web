<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import { useApiData } from '@/shared/useApiData'
import BottleArt from './BottleArt.vue'
import CatalogIcon from './CatalogIcon.vue'
import { SHOWCASE_PAGE_SIZE, type Moment } from './filters'
import HeroTrailArt from './HeroTrailArt.vue'
import PerfumeCard from './PerfumeCard.vue'
import { STORE_PROFILE } from './profile'
import { cachedShowcase, loadShowcase, prefetchShowcase } from './publicStore'

const route = useRoute()
const router = useRouter()
const slug = computed(() => String(route.params.tienda))
const profile = inject(STORE_PROFILE)
const query = { por_pagina: SHOWCASE_PAGE_SIZE }
const decantsQuery = { ...query, con_decants: true }
const collection = useApiData(
  () => loadShowcase(slug.value, query),
  (page) => page.data.length === 0,
  { cached: () => cachedShowcase(slug.value, query) },
)

const moments: { value: Moment; name: string; description: string; family: string }[] = [
  { value: 'dia', name: 'Para el día', description: 'Cítricas, acuáticas y florales ligeras.', family: 'Cítrica' },
  { value: 'tarde', name: 'Para la tarde', description: 'Aromáticas y amaderadas suaves.', family: 'Amaderada' },
  { value: 'noche', name: 'Para la noche', description: 'Orientales, oud y cuero.', family: 'Oriental' },
]

const wish = ref('')
const photoSources = [
  ...moments.map(({ value }) => ({ section: value, filters: { por_pagina: 1, momento: value } })),
  { section: 'decants', filters: decantsQuery },
].map(({ section, filters }) => ({
  section,
  showcase: useApiData(() => loadShowcase(slug.value, filters), undefined, {
    cached: () => cachedShowcase(slug.value, filters),
  }),
}))
const photos = computed(() => Object.fromEntries(photoSources.map(({ section, showcase }) => [
  section, showcase.data.value?.data.find((perfume) => perfume.foto_url)?.foto_url ?? undefined,
])))

function recommend(): void {
  const text = wish.value.trim()
  void router.push({ name: 'recommendations', params: { tienda: slug.value }, query: text ? { texto: text } : {} })
}

function storefront(moment?: Moment) {
  return { name: 'storefront', params: { tienda: slug.value }, query: moment ? { momento: moment } : {} }
}

function preload(moment?: Moment): void {
  void prefetchShowcase(slug.value, { ...query, momento: moment })
}

watch(slug, () => {
  if (route.name !== 'store-home') return

  void collection.reload()
  for (const { showcase } of photoSources) void showcase.reload()
}, { immediate: true })
</script>

<template>
  <div class="store-home">
    <h1 id="home-title" class="visually-hidden">Inicio</h1>
    <section class="home-hero" aria-labelledby="home-hero-title">
      <div class="home-hero__inner">
        <div class="home-hero__copy">
          <p class="home-eyebrow">
            <span>Perfumería de nicho<template v-if="profile?.lugar_cita"> · {{ profile.lugar_cita }}</template></span>
          </p>
          <h2 id="home-hero-title" class="home-hero__title">Una fragancia también <em>guarda memoria</em></h2>
          <p class="home-hero__description">
            Prueba cada perfume en un decant antes de comprar la botella, o descúbrelo en persona con una cita de prueba.
          </p>
          <div class="home-hero__actions">
            <RouterLink class="button" :to="storefront()" @pointerenter="preload()" @focusin="preload()">
              Descubrir la colección
            </RouterLink>
            <RouterLink class="button button--secondary" :to="{ name: 'book-appointment', params: { tienda: slug } }">
              Reservar una cita
            </RouterLink>
          </div>
        </div>
        <HeroTrailArt class="home-hero__art" />
      </div>
    </section>

    <section class="home-benefits" aria-label="Cómo probar y comprar">
      <ul class="catalog-list home-benefits__grid">
        <li>
          <CatalogIcon name="decant" />
          <strong>Decants para probar</strong>
          <span>Prueba el perfume antes de comprar la botella.</span>
        </li>
        <li>
          <CatalogIcon name="calendar" />
          <strong>Cita de prueba</strong>
          <span>Huele los perfumes en la tienda con una persona que te asesora.</span>
        </li>
        <li>
          <CatalogIcon name="payment" />
          <strong>Pago con ONVO o PayPal</strong>
          <span>Tarjeta o SINPE Móvil con ONVO, o tu cuenta de PayPal.</span>
        </li>
        <li>
          <CatalogIcon name="sparkle" />
          <strong>Recomendación personal</strong>
          <span>Cuéntanos qué te gusta y te sugerimos perfumes.</span>
        </li>
      </ul>
    </section>

    <section class="catalog-shell home-section" aria-labelledby="collection-title">
      <div class="home-heading">
        <p class="home-eyebrow home-eyebrow--centered">La colección</p>
        <h2 id="collection-title">Fragancias de autor</h2>
      </div>
      <LoadingState v-if="collection.loading.value && !collection.data.value" message="Cargando la colección…" />
      <ErrorState v-else-if="collection.problem.value" :problem="collection.problem.value" @retry="collection.reload" />
      <EmptyState v-else-if="collection.empty.value" message="La tienda todavía no publica perfumes." />
      <ul v-else-if="collection.data.value" class="catalog-grid home-carousel">
        <PerfumeCard v-for="perfume in collection.data.value.data.slice(0, 4)" :key="perfume.id" :perfume="perfume" :slug="slug" />
      </ul>
      <p class="home-more">
        <RouterLink class="button button--secondary" :to="storefront()" @pointerenter="preload()" @focusin="preload()">
          Ver la colección completa
        </RouterLink>
      </p>
    </section>

    <section class="catalog-shell home-section" aria-labelledby="moments-title">
      <div class="home-heading home-heading--start">
        <p class="home-eyebrow">Elige según el momento</p>
        <h2 id="moments-title">Del primer café a la última copa</h2>
      </div>
      <ul class="catalog-list home-moments home-carousel">
        <li v-for="moment in moments" :key="moment.value">
          <RouterLink
            :class="`home-moment home-moment--${moment.value}`"
            :to="storefront(moment.value)"
            @pointerenter="preload(moment.value)"
            @focusin="preload(moment.value)"
          >
            <span class="home-moment__art" aria-hidden="true">
              <img v-if="photos[moment.value]" :src="photos[moment.value]" alt="" loading="lazy" decoding="async" />
              <BottleArt v-else :id="moment.value" :family="moment.family" />
            </span>
            <strong>{{ moment.name }}</strong>
            <span>{{ moment.description }}</span>
          </RouterLink>
        </li>
      </ul>
    </section>

    <section class="home-split" aria-label="Prueba y elige una fragancia">
      <div class="home-split__appointment">
        <img v-if="photos.decants" :src="photos.decants" class="home-split__photo" alt="" loading="lazy" decoding="async" />
        <div v-else class="home-split__art" aria-hidden="true">
          <svg class="home-split__trail" viewBox="0 0 400 600" preserveAspectRatio="none">
            <path d="M260 600c-60-90 90-150 30-250S170 210 230 110 330 30 300 0" />
            <path d="M330 600c-40-80 60-140 20-230S260 220 300 140 380 50 360 0" />
            <circle cx="236" cy="290" r="4" /><circle cx="318" cy="170" r="3" /><circle cx="196" cy="420" r="3" />
          </svg>
          <BottleArt id="decant-10" class="home-split__vial home-split__vial--a" family="Oriental" />
          <BottleArt id="decant-5" class="home-split__vial home-split__vial--b" family="Floral" />
          <BottleArt id="decant-2" class="home-split__vial home-split__vial--c" family="Amaderada" />
        </div>
        <div class="home-split__copy">
          <p class="home-eyebrow">Cita de prueba</p>
          <h2>Cada perfume se revela en la piel</h2>
          <p>
            Elige perfumes y pruébalos en la piel con una persona de la tienda<span v-if="profile?.lugar_cita">, en {{ profile.lugar_cita }}</span>.
          </p>
          <RouterLink class="button" :to="{ name: 'book-appointment', params: { tienda: slug } }">
            Ver horarios disponibles
          </RouterLink>
          <RouterLink class="button button--secondary" :to="{ ...storefront(), query: { con_decants: '1' } }">
            Ver perfumes con decants
          </RouterLink>
        </div>
      </div>
      <div class="home-split__recommender">
        <p class="home-eyebrow">Recomendador</p>
        <h2>Cuéntanos qué te gusta</h2>
        <p id="home-recommender-hint">
          Describe con tus palabras un recuerdo, un lugar o una sensación. Te sugerimos perfumes del catálogo de la tienda.
        </p>
        <form class="home-ask" role="search" aria-label="Pedir una recomendación" @submit.prevent="recommend">
          <label for="home-wish" class="visually-hidden">Lo que te gusta</label>
          <input
            id="home-wish"
            v-model="wish"
            type="text"
            name="texto"
            placeholder="Como la tierra después de la lluvia…"
            aria-describedby="home-recommender-hint"
          />
          <button type="submit" class="icon-button" aria-label="Pedir una recomendación">
            <svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16M14 6l6 6-6 6" /></svg>
          </button>
        </form>
      </div>
    </section>
  </div>
</template>

<style scoped>
.store-home {
  display: flex;
  flex-direction: column;
  gap: clamp(4rem, 9vw, 7rem);
}

.home-hero {
  --color-text: var(--color-light);
  --color-text-muted: #d8cdc3;
  --color-link: #e8cf9c;
  --color-accent: var(--color-link);
  --color-accent-strong: #f5e2b8;
  --color-on-accent: #1a1210;
  --color-border: #8a7a6c;
  --color-focus: var(--color-focus-on-dark);
  --hero-light-position: 75% 58%;
  position: relative;
  width: 100vw;
  margin-inline: calc(50% - 50vw);
  overflow: hidden;
  background: radial-gradient(42rem 34rem at var(--hero-light-position), #3a2620 0%, #1c1310 45%, var(--color-hero) 80%);
  color: var(--color-text);
}

.home-hero__inner {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 4fr);
  align-items: center;
  gap: clamp(1.5rem, 4vw, 3.5rem);
  max-width: var(--page-width);
  margin-inline: auto;
  padding: clamp(2.5rem, 5vw, 4rem) var(--page-gutter);
}

.home-hero__copy {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: start;
  gap: 1.5rem;
}

.home-hero__title {
  max-width: 17ch;
  font-size: clamp(2.75rem, 6.4vw, 5.25rem);
  font-weight: 400;
  line-height: 1.02;
}

.home-hero__title em {
  color: var(--color-link);
  font-style: italic;
}

.home-hero__art {
  justify-self: center;
  width: min(100%, 24rem);
  height: auto;
}

.home-hero__description {
  max-width: 46ch;
  color: var(--color-text-muted);
  font-size: 1.0625rem;
}

.home-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.home-hero__actions .button {
  min-height: 3.25rem;
  padding-inline: clamp(1rem, 3vw, 2rem);
}

/* Benefits: four short promises between two lines. */
.home-benefits {
  margin-block-start: calc(-1 * clamp(4rem, 9vw, 7rem));
  border-block: 1px solid var(--color-divider);
}

.home-benefits__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  max-width: var(--page-width);
  margin-inline: auto;
}

.home-benefits__grid li {
  display: grid;
  justify-items: center;
  align-content: start;
  gap: 0.35rem;
  max-width: none;
  padding: 1.5rem 1rem;
  text-align: center;
}

.home-benefits__grid li + li {
  border-inline-start: 1px solid var(--color-divider);
}

.home-benefits__grid :deep(svg) {
  color: var(--color-link);
}

.home-benefits__grid strong {
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.home-benefits__grid span {
  max-width: 28ch;
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.home-heading {
  display: grid;
  justify-items: center;
  gap: 0.9rem;
  margin-block-end: 2.5rem;
  text-align: center;
}

.home-heading--start {
  justify-items: start;
  text-align: start;
}

.home-heading h2 {
  font-size: clamp(2rem, 4vw, 3rem);
  font-weight: 400;
}

.home-more {
  display: flex;
  justify-content: center;
  max-width: none;
  margin-block-start: 2.5rem;
}

/* Moments: three studio scenes that open the collection filtered by the moment. */
.home-moments {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.5rem;
}

.home-moment {
  --color-text: #f4ece1;
  --color-text-muted: #e6dccf;
  --color-focus: #a5cdff;
  display: grid;
  align-content: start;
  gap: 0.35rem;
  min-height: 22rem;
  padding: 1.75rem;
  border: 1px solid #3a2e28;
  color: var(--color-text);
  text-decoration: none;
  transition: border-color 0.3s;
}

.home-moment:hover {
  border-color: #8a7a6c;
}

.home-moment--dia { background: radial-gradient(60% 60% at 50% 35%, #4a3d24, #1f1912 75%); }
.home-moment--tarde { background: radial-gradient(60% 60% at 50% 35%, #5a3420, #201410 75%); }
.home-moment--noche { background: radial-gradient(60% 60% at 50% 35%, #3f1a2c, #160c11 75%); }

.home-moment__art {
  display: grid;
  place-items: center;
  justify-self: center;
  width: 100%;
  height: 13rem;
  margin-block-end: auto;
  filter: drop-shadow(0 18px 18px rgb(0 0 0 / 55%));
}

.home-moment__art :deep(.bottle-art) {
  width: min(100%, 6.5rem);
  height: auto;
}

.home-moment__art img {
  width: auto;
  max-width: 100%;
  height: 100%;
  min-height: 0;
  object-fit: contain;
}

.home-moment strong {
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 400;
}

.home-moment span:last-child {
  color: var(--color-text-muted);
  font-size: 0.9375rem;
}

/* Split: the appointment over a wine panel with drawn decants, and the recommender beside it. */
.home-split {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border-block-start: 1px solid var(--color-divider);
}

.home-split__appointment {
  --color-text: #f4ece1;
  --color-text-muted: #f0e6d8;
  --color-link: #e8cf9c;
  --color-accent: #e8cf9c;
  --color-accent-strong: #f5e2b8;
  --color-on-accent: #1a1210;
  --color-focus: #a5cdff;
  position: relative;
  overflow: hidden;
  background: linear-gradient(135deg, #5a1430, #3d0c22);
  color: var(--color-text);
}

.home-split__art {
  position: absolute;
  inset: 0 0 0 auto;
  width: 50%;
  pointer-events: none;
}

.home-split__photo {
  position: absolute;
  inset: 0 0 0 auto;
  width: 38%;
  height: 100%;
  object-fit: cover;
}

.home-split__trail {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  fill: none;
  stroke: #e8cf9c;
  stroke-opacity: 0.35;
  stroke-width: 1.2;
}

.home-split__trail circle {
  fill: #e8cf9c;
  fill-opacity: 0.4;
  stroke: none;
}

.home-split__art .home-split__vial {
  position: absolute;
  bottom: -0.5rem;
  height: auto;
  opacity: 0.85;
  filter: drop-shadow(0 12px 14px rgb(0 0 0 / 55%));
}

.home-split__vial--a { right: 40%; width: 4.5rem; }
.home-split__vial--b { right: 18%; width: 5.75rem; }
.home-split__vial--c { right: 3%; width: 3.75rem; bottom: 2.5rem; }

.home-split__copy,
.home-split__recommender {
  display: grid;
  align-content: center;
  justify-items: start;
  gap: 1.1rem;
  padding: clamp(2.5rem, 6vw, 5rem) var(--page-gutter);
}

.home-split__copy {
  position: relative;
  max-width: min(44ch, 62%);
}

.home-split h2 {
  max-width: 13ch;
  font-size: clamp(2rem, 3.6vw, 3rem);
  font-weight: 400;
  line-height: 1.08;
}

.home-split p:not(.home-eyebrow) {
  color: var(--color-text-muted);
}

.home-ask {
  display: flex;
  align-items: center;
  width: 100%;
  max-width: 34rem;
  border-block-end: 1px solid var(--color-border);
}

.home-ask input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  font-family: var(--font-display);
  font-size: 1.0625rem;
  font-style: italic;
}

@media (max-width: 64rem) {
  .home-benefits__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .home-benefits__grid li:nth-child(3) { border-inline-start: 0; }
  .home-benefits__grid li:nth-child(n + 3) { border-block-start: 1px solid var(--color-divider); }
  .home-split { grid-template-columns: 1fr; }
}

/* Phone: the collection and the moments become rows that slide sideways, so the page is shorter. */
@media (max-width: 47.5rem) {
  .home-hero {
    --hero-light-position: 50% 85%;
  }

  .home-hero__inner {
    grid-template-columns: minmax(0, 1fr);
  }

  .home-hero__art {
    width: min(100%, 14rem);
  }

  .home-carousel {
    display: grid;
    grid-auto-columns: minmax(15rem, 72%);
    grid-auto-flow: column;
    grid-template-columns: none;
    gap: 0.75rem;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x mandatory;
    padding-block-end: 0.75rem;
  }

  .home-carousel > li {
    scroll-snap-align: start;
  }

  .home-moment {
    min-height: 17rem;
  }

  .home-moment__art {
    height: 10rem;
  }

  .home-benefits__grid li {
    padding: 1rem 0.5rem;
  }

  .home-split__art {
    display: none;
  }

  .home-split__photo {
    position: static;
    width: 100%;
    height: 12rem;
  }

  .home-split__copy {
    max-width: none;
  }

  .home-hero .home-eyebrow::before {
    display: none;
  }
}
</style>
