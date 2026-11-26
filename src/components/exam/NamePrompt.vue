<script setup lang="ts">
/*
 * Witch-name prompt (design spec §3.3) — 「記録に刻む名」. Optional; sanitized;
 * capped at 20. The instrument's final registration step before the verdict.
 * The field opens PRE-FILLED with a generated name (seeded by the case number,
 * so it survives a reload); the visitor edits or replaces it, ↻ draws another.
 * The record always carries a name (owner decision 2026-11-05): an emptied
 * field shows the suggestion as its placeholder and submits it.
 */
import { ref, computed } from 'vue'
import { t } from '../../i18n'
import { WITCH_NAME_MAX, sanitizeWitchName } from '../../lib/sanitize'
import { suggestWitchName, nextWitchNameDraw } from '../../lib/witch-name-generator'
import type { Locale } from '../../i18n/config'

const props = defineProps<{ locale: Locale; caseNo: string }>()
const emit = defineEmits<{ submit: [name: string] }>()
const T = (k: string) => t(props.locale, k)

const draw = ref(0)
const suggested = computed(() => suggestWitchName(props.locale, props.caseNo, draw.value))

const value = ref(suggested.value)
const remaining = computed(() => WITCH_NAME_MAX - Array.from(value.value).length)
/* Romaji names run to 19 characters ("Yukinoshita Tsubasa"); in the wide
 * en inscription caps that overruns a phone-width field, so long names step
 * down a size. CJK names (≤ 8 chars) never trip it. */
const long = computed(() => Array.from(value.value || suggested.value).length > 14)

/** ↻ replaces the field with the next suggestion (even over a typed name —
 *  it is an explicit, labelled action). */
function reroll() {
  draw.value = nextWitchNameDraw(props.locale, props.caseNo, draw.value)
  value.value = suggested.value
}
/* Input that sanitizes to nothing (cleared, whitespace, a stray tag) takes the
 * suggestion the placeholder is showing — never a nameless record. */
function confirm() {
  emit('submit', sanitizeWitchName(value.value) || suggested.value)
}
</script>

<template>
  <section class="name" :lang="locale">
    <div class="name__panel">
      <p class="name__eyebrow">{{ T('exam.namePrompt.eyebrow') }}</p>
      <h1 class="name__title">{{ T('exam.namePrompt.title') }}</h1>

      <form class="name__form" @submit.prevent="confirm">
        <div class="name__field">
          <input
            class="name__input"
            :class="{ 'is-long': long }"
            type="text"
            :maxlength="WITCH_NAME_MAX"
            :placeholder="suggested"
            v-model="value"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
            aria-label="witch name"
          />
          <button
            type="button"
            class="name__reroll"
            :aria-label="T('exam.namePrompt.reroll')"
            :title="T('exam.namePrompt.reroll')"
            :style="{ '--turn': draw }"
            @click="reroll"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.2h-4.2"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
        </div>
        <div class="name__meta">
          <span class="name__hint">{{ T('exam.namePrompt.hint') }}</span>
          <span class="name__count">{{ remaining }}</span>
        </div>
        <span class="sr-only" aria-live="polite">{{ suggested }}</span>

        <div class="name__actions">
          <button type="submit" class="name__confirm">{{ T('exam.namePrompt.confirm') }}</button>
        </div>
      </form>
    </div>
  </section>
</template>

<style scoped>
.name {
  flex: 1;
  display: grid;
  place-items: center;
  padding: clamp(1.6rem, 8vh, 4rem) 1.2rem;
}
.name__panel {
  width: min(34rem, 100%);
  text-align: center;
}
.name__eyebrow {
  font-family: var(--font-instrument);
  letter-spacing: 0.26em;
  font-size: 0.78rem;
  color: var(--exam-ember);
  text-transform: uppercase;
}
.name__title {
  font-family: var(--font-inscription);
  font-weight: 600;
  font-size: clamp(1.6rem, 5.6vw, 2.2rem);
  color: var(--bone);
  letter-spacing: 0.08em;
  margin: 0.8rem 0 2rem;
}
.name__form {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}
.name__field {
  position: relative;
}
.name__input {
  width: 100%;
  background: transparent;
  border: none;
  border-bottom: 1px solid color-mix(in srgb, var(--exam-ember) 45%, transparent);
  color: var(--bone);
  font-family: var(--font-inscription);
  font-size: clamp(1.4rem, 5vw, 1.9rem);
  text-align: center;
  letter-spacing: 0.08em;
  /* symmetric inline room so the centred name never runs under ↻ */
  padding: 0.6rem 2.6rem;
  transition: border-color 180ms;
}
.name__input.is-long {
  font-size: clamp(1.05rem, 4.1vw, 1.6rem);
  letter-spacing: 0.04em;
}
/* Shown only once the field is emptied: the suggestion that will be carved,
 * set in the inscription face it will be carved in, only faint. */
.name__input::placeholder {
  color: var(--bone-faint);
  font-family: var(--font-inscription);
  opacity: 1;
}
.name__input:focus {
  outline: none;
  border-bottom-color: var(--exam-ember);
  box-shadow: 0 6px 18px -12px var(--exam-ember);
}
.name__reroll {
  position: absolute;
  right: 0.2rem;
  top: 50%;
  translate: 0 -50%;
  display: grid;
  place-items: center;
  width: 2.2rem;
  height: 2.2rem;
  color: color-mix(in srgb, var(--exam-ember) 70%, var(--bone-faint));
  transition:
    color 160ms,
    opacity 160ms;
}
.name__reroll svg {
  transform: rotate(calc(var(--turn, 0) * 1turn));
  transition: transform 420ms var(--ease-ceremony);
}
.name__reroll:hover,
.name__reroll:focus-visible {
  color: var(--exam-ember);
}
.name__reroll:focus-visible {
  outline: 1px solid var(--exam-ember);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .name__reroll svg {
    transition: none;
  }
}
.name__meta {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  font-family: var(--font-instrument);
  font-size: 0.8rem;
  color: var(--bone-faint);
}
.name__actions {
  margin-top: 1.8rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.4rem;
  flex-wrap: wrap;
}
/* Outlined, not filled: gold stays seal/ornament (spec §2.1) — a solid gold
 * slab was the palette's only filled-gold control and read louder than the
 * ceremony it opens. */
.name__confirm {
  font-family: var(--font-inscription);
  font-weight: 600;
  font-size: 1.02rem;
  letter-spacing: 0.06em;
  color: var(--verdict-gold-bright);
  background: color-mix(in srgb, var(--verdict-gold) 8%, transparent);
  border: 1px solid var(--verdict-gold);
  padding: 0.8rem 1.9rem;
  transition:
    transform 160ms var(--ease-ceremony),
    background-color 160ms,
    box-shadow 160ms;
}
.name__confirm:hover {
  transform: translateY(-1px);
  background: color-mix(in srgb, var(--verdict-gold) 16%, transparent);
  box-shadow: 0 10px 24px -14px var(--verdict-gold);
}
</style>
