<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import { tagLabel } from '@/features/storefront/labels'
import PerfumeArt from '@/features/storefront/PerfumeArt.vue'
import { perfumeName } from '@/features/storefront/perfumeName'
import FieldError from '@/shared/FieldError.vue'
import MlAmount from '@/shared/MlAmount.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { formatColones } from '@/shared/money'

type Recommendation = components['schemas']['RecommendationResource']

/**
 * The recommender of a store (#128): the visitor describes what they like and the API answers perfumes of the
 * showcase with a reason, from the AI or from the rules when the AI fails (#120). The reason is plain text.
 * A line that screen readers announce says when the search starts and how it ended, because the answer can take
 * some seconds and appears below the form. The perfumes that the store can give to smell open the booking already
 * chosen (Backend #122).
 */
const route = useRoute()
const tienda = computed(() => String(route.params.tienda))

const EMPTY_TEXT = 'Escribe qué te gusta para recomendarte perfumes.'

const form = useTemplateRef<HTMLFormElement>('form')
// The home page sends what the visitor wrote as ?texto=, and the search starts right away.
const texto = ref(typeof route.query.texto === 'string' ? route.query.texto : '')
const sending = ref(false)
const problem = ref<ApiProblem | null>(null)
const recommendation = shallowRef<Recommendation | null>(null)

const originLabel = computed(() =>
  recommendation.value?.origen === 'ia'
    ? 'Recomendado con inteligencia artificial.'
    : 'Recomendado con las reglas de la tienda, sin inteligencia artificial.',
)

/** The perfumes with an open bottle, which the customer can try in an appointment (R52). */
const testable = computed(() => (recommendation.value?.perfumes ?? []).filter((perfume) => perfume.disponible_para_prueba))

/** The prices the recommender understood: a maximum, a minimum or a range. */
function budgetValues(min: number | null, max: number | null): string[] {
  if (min !== null && max !== null) return [`De ${formatColones(min)} a ${formatColones(max)}`]
  if (min !== null) return [`Desde ${formatColones(min)}`]

  return max === null ? [] : [formatColones(max)]
}

const preferenceGroups = computed(() => {
  const preferences = recommendation.value?.preferencias
  if (!preferences) return []

  return [
    { label: 'Notas', values: preferences.notas ?? [] },
    { label: 'Momento', values: preferences.momento ? [tagLabel(preferences.momento)] : [] },
    { label: 'Clima', values: preferences.clima ? [tagLabel(preferences.clima)] : [] },
    { label: 'Ocasión', values: preferences.ocasion ? [preferences.ocasion] : [] },
    { label: 'Presupuesto', values: budgetValues(preferences.presupuesto_minimo, preferences.presupuesto) },
  ].filter(({ values }) => values.length > 0)
})

const resultCount = computed(() => recommendation.value?.perfumes.length ?? 0)
const resultsTitle = computed(() =>
  resultCount.value === 1 ? 'Te sugerimos 1 perfume' : `Te sugerimos ${resultCount.value} perfumes`,
)

const status = computed(() => {
  if (sending.value) {
    return 'Buscando perfumes para ti. Puede tardar unos segundos…'
  }

  if (!recommendation.value) {
    return ''
  }

  if (resultCount.value === 0) {
    return 'No encontramos perfumes para esa descripción. Prueba con otras palabras.'
  }

  return `${resultsTitle.value}.`
})

onMounted(() => {
  if (texto.value.trim()) void recommend()
})

async function recommend(): Promise<void> {
  // The answer can take up to 10 seconds: a second click must not send the text again.
  if (sending.value) {
    return
  }

  if (!texto.value.trim()) {
    await showProblem(localProblem(EMPTY_TEXT))

    return
  }

  sending.value = true
  problem.value = null
  recommendation.value = null

  const outcome = await callApi(() =>
    api.POST('/tiendas/{tienda}/recomendaciones', {
      params: { path: { tienda: tienda.value } },
      body: { texto: texto.value },
    }),
  )

  sending.value = false
  recommendation.value = outcome.data?.data ?? null

  if (outcome.problem) {
    // The API rejects the language or the topic of the text without naming the field (Backend #118).
    const { type, message } = outcome.problem
    await showProblem(type === 'texto-recomendacion-invalido' ? localProblem(message) : outcome.problem)
  }
}

async function showProblem(found: ApiProblem): Promise<void> {
  problem.value = found
  await nextTick()

  if (form.value) {
    focusFirstInvalidField(form.value, found)
  }
}

/** A problem of the form that the page finds before asking the API, shown like a 422. */
function localProblem(message: string): ApiProblem {
  return {
    kind: 'validation',
    status: null,
    type: null,
    message,
    fieldErrors: { texto: [message] },
    requestId: null,
    retryAfterSeconds: null,
  }
}
</script>

<template>
  <div class="page recommender">
    <div class="recommender__hero">
      <div>
        <p class="recommender__eyebrow">Recomendador</p>
        <h1>Cuéntanos qué te gusta</h1>
        <p class="form-intro">
          Describe con tus palabras un recuerdo, un lugar o una sensación. Te sugerimos hasta cinco perfumes del catálogo
          de la tienda y te decimos por qué.
        </p>
      </div>

      <form ref="form" class="form" novalidate @submit.prevent="recommend">
        <div class="form-field">
          <label for="texto-recomendacion" class="visually-hidden">Lo que te gusta</label>
          <textarea
            id="texto-recomendacion"
            v-model="texto"
            name="texto"
            rows="4"
            v-bind="fieldAttributes(problem, 'texto', 'pista-recomendacion aviso-ia')"
          ></textarea>
          <FieldError :problem="problem" field="texto" />
          <p id="aviso-ia" class="field-hint">
            Lo que escribas se envía a un proveedor externo de inteligencia artificial. No incluyas datos personales como tu
            nombre, correo o teléfono.
          </p>
        </div>

        <div class="form-actions recommender__form-actions">
          <p id="pista-recomendacion" class="field-hint">
            Hasta 1000 caracteres. Por ejemplo: algo fresco y cítrico para el día, que no cueste más de ₡60 000.
          </p>
          <!-- Keep the focus on the button while the request is on its way. -->
          <button type="submit" :aria-disabled="sending ? 'true' : undefined">
            {{ sending ? 'Buscando…' : 'Pedir sugerencias' }}
          </button>
        </div>
      </form>
    </div>

    <!-- Always in the page, so screen readers announce the wait and the answer. -->
    <p :class="[sending ? 'loading-state' : 'results-summary', { 'visually-hidden': resultCount > 0 }]" role="status">
      {{ status }}
    </p>

    <!-- A field with a problem already says it next to the field. -->
    <ProblemNotice v-if="problem && problem.kind !== 'validation'" :problem="problem" />
    <dl v-if="preferenceGroups.length" class="recommender__preferences" aria-label="Lo que entendimos">
      <div v-for="group in preferenceGroups" :key="group.label">
        <dt>{{ group.label }}</dt>
        <dd><span v-for="(value, index) in group.values" :key="index">{{ value }}</span></dd>
      </div>
    </dl>

    <section
      v-if="recommendation && resultCount > 0"
      class="page-section"
      aria-labelledby="results-title"
    >
      <div class="recommender__results-header">
        <h2 id="results-title">{{ resultsTitle }}</h2>
        <p class="recommender__origin">{{ originLabel }}</p>
      </div>
      <ol class="recommendations" role="list">
        <li v-for="(perfume, index) in recommendation.perfumes" :key="perfume.id" class="recommendation">
          <PerfumeArt
            :id="perfume.id"
            :photo="perfume.foto_url"
            :variants="perfume.foto_variantes"
            :family="perfume.familia"
            sizes="(max-width: 47.5rem) 120px, 208px"
            class="recommendation__art"
          >
            <span class="recommendation__rank" aria-hidden="true">{{ index + 1 }}</span>
          </PerfumeArt>
          <div class="recommendation__body">
            <p class="recommendation__brand">{{ perfume.marca }}</p>
            <h3>
              <RouterLink
                :to="{ name: 'perfume', params: { tienda, perfume: perfume.id } }"
                :aria-label="perfumeName(perfume.marca, perfume.nombre)"
              >
                {{ perfume.nombre }}
              </RouterLink>
            </h3>
            <p class="recommendation__reason"><strong>Por qué:</strong> {{ perfume.razon }}</p>
            <template v-if="perfume.presentaciones.length">
              <p class="recommendation__price">
                Botella desde {{ formatColones(Math.min(...perfume.presentaciones.map(({ precio_venta }) => precio_venta))) }}
              </p>
              <ul class="recommendation__variants" role="list">
                <li v-for="variant in perfume.presentaciones" :key="variant.ml">
                  Botella de <MlAmount :amount="variant.ml" /> · {{ formatColones(variant.precio_venta) }}
                </li>
              </ul>
            </template>
            <p v-if="perfume.disponible_para_prueba" class="recommendation__testable">Puedes probarlo en una cita.</p>
            <span class="recommendation__detail" aria-hidden="true">Ver el perfume →</span>
          </div>
        </li>
      </ol>
    </section>

    <div v-if="recommendation" class="form-actions">
      <RouterLink
        v-if="testable.length > 0"
        :to="{
          name: 'book-appointment',
          params: { tienda },
          query: { perfumes: testable.map((perfume) => perfume.id).join(',') },
        }"
        class="button button--secondary"
      >
        {{ testable.length === 1 ? 'Agendar una prueba con este perfume' : `Agendar una prueba con ${testable.length} perfumes` }}
      </RouterLink>
      <RouterLink :to="{ name: 'storefront', params: { tienda } }" class="action-link">
        Ver toda la colección
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.recommender__hero {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: end;
  gap: clamp(1.5rem, 4vw, 3rem);
  padding-block: 1rem 2.5rem;
  border-bottom: 1px solid var(--color-divider);
}

.recommender__eyebrow,
.recommendation__brand {
  color: var(--color-gold);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.recommender__eyebrow {
  margin-block-end: 0.5rem;
}

.recommender__hero .form-intro {
  max-width: 46ch;
  margin-block-start: 1rem;
  font-size: 1.0625rem;
}

.recommender__hero .form {
  max-width: none;
  gap: 0.75rem;
}

.recommender__hero textarea {
  min-height: 7.5rem;
  resize: vertical;
}

.recommender__form-actions {
  align-items: center;
  justify-content: space-between;
}

.recommender__form-actions .field-hint {
  flex: 1 1 14rem;
  font-size: 0.875rem;
}

.recommender__preferences,
.recommender__preferences > div,
.recommender__preferences dd {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  min-width: 0;
}

.recommender__preferences {
  gap: 0.5rem 1.25rem;
}

.recommender__preferences dt {
  color: var(--color-text-muted);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.recommender__preferences dd {
  margin: 0;
}

.recommender__preferences span {
  min-width: 0;
  padding: 0.25rem 0.65rem;
  border: 1px solid var(--color-accent);
  color: var(--color-accent-strong);
  font-size: 0.875rem;
  overflow-wrap: break-word;
}

.recommender__results-header {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}

.recommender__origin,
.recommendation__variants {
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.recommendations,
.recommendation__variants {
  list-style: none;
  padding: 0;
}

.recommendations {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.5rem;
}

.recommendation {
  position: relative;
  display: grid;
  grid-template-columns: min(38%, 13rem) minmax(0, 1fr);
  max-width: none;
  border: 1px solid var(--color-divider);
  background: var(--color-surface);
  overflow-wrap: break-word;
}

.recommendation:hover {
  border-color: var(--color-accent);
}

.recommendation:focus-within {
  outline: 3px solid var(--color-focus);
  outline-offset: 3px;
}

.recommendation .recommendation__art {
  aspect-ratio: auto;
  border-inline-end: 1px solid var(--color-divider);
}

.recommendation__rank {
  position: absolute;
  inset-block-start: 0.75rem;
  inset-inline-start: 0.75rem;
  padding-inline: 0.5rem;
  background: var(--color-dark);
  color: var(--color-light);
  font-family: var(--font-display);
  font-size: 1.25rem;
}

.recommendation__body {
  display: grid;
  align-content: start;
  gap: 0.4rem;
  padding: clamp(1rem, 2vw, 1.5rem);
}

.recommendation h3 {
  font-family: var(--font-display);
  font-size: clamp(1.25rem, 2.5vw, 1.625rem);
  font-weight: 500;
}

.recommendation h3 a {
  color: var(--color-text);
  text-decoration: none;
}

.recommendation h3 a::after {
  content: '';
  position: absolute;
  inset: 0;
}

.recommendation h3 a:focus-visible {
  outline: none;
}

.recommendation:hover h3 a,
.recommendation h3 a:focus-visible {
  text-decoration: underline;
}

.recommendation__price {
  margin-block-start: 0.35rem;
  font-weight: 700;
}

.recommendation__detail {
  margin-block-start: 0.25rem;
  color: var(--color-accent-strong);
  font-size: 0.875rem;
  font-weight: 700;
}

@media (forced-colors: active) {
  .recommendation:focus-within {
    outline-color: Highlight;
  }
}

@media (max-width: 68.75rem) {
  .recommendations {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 47.5rem) {
  .recommender__hero {
    grid-template-columns: minmax(0, 1fr);
  }

  .recommendation {
    grid-template-columns: min(38%, 7.5rem) minmax(0, 1fr);
  }
}
</style>
