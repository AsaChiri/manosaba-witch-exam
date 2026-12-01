/*
 * The collection / archive: the cards a visitor has reached across retakes.
 *
 * Deliberately kept in its own module with NO dependency on the content layer
 * (`content.ts` eager-imports the whole card corpus). This lets the collection
 * island and the discreet footer link ship a tiny, content-free bundle, and
 * keeps the near-zero-JS card share surface clean.
 *
 * Unlike exam progress, this store is NOT content-hash gated: a card — its TAG
 * and its variant number — is a stable identity, so a content release must never
 * wipe someone's collection. Stale cards (no longer authored) are tolerated here
 * and skipped at render time. Every access is failure-tolerant (private mode /
 * disabled storage).
 */

const COLLECTION_KEY = 'manosaba-exam-collection-v2'

/** A reached card: its tag and the variant number the visitor was served. */
export interface CollectedCard {
  tag: string
  variant: number
}

interface StoredCollection {
  version: 2
  /** Reached cards as `<TAG>/<variant>`, insertion order. */
  cards: string[]
  /** Special character records reached (§3.7) — character ids, stable like cards. */
  chars?: string[]
}

function loadStore(): StoredCollection | null {
  try {
    const raw = localStorage.getItem(COLLECTION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredCollection
    if (parsed?.version !== 2 || !Array.isArray(parsed.cards)) return null
    return parsed
  } catch {
    return null
  }
}

function emptyStore(): StoredCollection {
  return { version: 2, cards: [] }
}

function cardKey(tag: string, variant: number): string {
  return `${tag}/${variant}`
}

function saveStore(store: StoredCollection): void {
  try {
    localStorage.setItem(COLLECTION_KEY, JSON.stringify(store))
  } catch {
    /* quota / disabled — silent */
  }
}

/** The collected cards in insertion order (the island reverses for recent-first). */
export function loadCollected(): CollectedCard[] {
  const out: CollectedCard[] = []
  for (const entry of loadStore()?.cards ?? []) {
    const m = typeof entry === 'string' ? /^(.+)\/(\d+)$/.exec(entry) : null
    if (m) out.push({ tag: m[1]!, variant: Number(m[2]) })
  }
  return out
}

/** The special character ids reached (§3.7), insertion order. */
export function loadCollectedCharacters(): string[] {
  const chars = loadStore()?.chars
  return Array.isArray(chars) ? chars.filter((c): c is string => typeof c === 'string') : []
}

/** Append a reached card — its TAG and the served variant number (deduped).
 *  Called when an exam resolves to a card. */
export function recordCollected(tag: string, variant: number): void {
  if (!tag || !Number.isInteger(variant) || variant < 1) return
  const store = loadStore() ?? emptyStore()
  const key = cardKey(tag, variant)
  if (store.cards.includes(key)) return
  store.cards.push(key)
  saveStore(store)
}

/** Append a reached special character id (deduped, §3.7). */
export function recordCharacter(id: string): void {
  if (!id) return
  const store = loadStore() ?? emptyStore()
  const chars = Array.isArray(store.chars) ? store.chars : []
  if (chars.includes(id)) return
  chars.push(id)
  store.chars = chars
  saveStore(store)
}

/** Has the visitor collected at least one record (i.e. finished ≥1 exam)?
 * Special character records count — a special-only result (§3.7) stores no
 * tag. Gates the discreet footer link so it only appears to returning
 * collectors. */
export function hasCollected(): boolean {
  return loadCollected().length > 0 || loadCollectedCharacters().length > 0
}
