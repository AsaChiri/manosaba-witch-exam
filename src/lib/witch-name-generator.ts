/*
 * Default witch name (design spec §3.3, added 2026-11-05). The name prompt
 * opens pre-filled with a generated name in the game's own convention —
 * kanji surname + katakana given name — rendered per locale the way the canon
 * names are: zh-CN / zh-TW in the fan transliteration, en surname-first
 * without macrons ("Sakuraba Ema"). The visitor may edit or replace it; the
 * record always carries a name (an emptied field takes the suggestion).
 *
 * Deterministic: the pick is a hash of (seed, draw). The seed is the run's
 * case number, so a reload re-suggests the same name and a retake (fresh case
 * number) suggests a new one. Every locale resolves the same pair index, so a
 * seed names the same girl in every language. No Math.random; never part of
 * any resolution path.
 *
 * Pool rule (owner decision 2026-11-05): a surname OR a given name may be
 * borrowed from a well-known character, never both. witch-names.json
 * "blocked" (surname → given names) holds every collision a web sweep found —
 * fictional characters, real people, long-vowel near matches, same-reading
 * surnames — and those pairs are skipped here. The 13 canon names stay out of
 * the pool entirely.
 *
 * The pool lives in witch-names.json, not as .ts literals: the font subsetter
 * scans .ts literals into EVERY locale's charset, but reads this JSON per
 * locale (scripts/subset-fonts.ts), so zh-CN never ships ja/zh-TW glyphs.
 */
import POOL from './witch-names.json'
import type { Locale } from '../i18n/config'

type Entry = Record<Locale, string>
const SURNAMES = POOL.surnames as Entry[]
const GIVEN = POOL.given as Entry[]
const BLOCKED = new Set(
  Object.entries(POOL.blocked as Record<string, string[]>).flatMap(([s, gs]) => gs.map((g) => `${s}|${g}`)),
)
const PAIRS = SURNAMES.length * GIVEN.length

/** FNV-1a over UTF-16 units + murmur3 fmix32 (FNV alone leaves the low bits
 *  of near-identical keys like "732-B|0" / "732-B|1" correlated). */
function hash32(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

/** A pair is unusable when it is a famous character's original name, or when
 *  its Chinese spellings share a character (a flower surname with a flower
 *  given name reads as a stutter; ja pairs kanji with katakana and en is
 *  romaji, so the Chinese renderings are where it shows). */
function unusable(s: Entry, g: Entry): boolean {
  if (BLOCKED.has(`${s.ja}|${g.ja}`)) return true
  for (const loc of ['zh-CN', 'zh-TW'] as const) {
    const sur = new Set(Array.from(s[loc]))
    if (Array.from(g[loc]).some((ch) => sur.has(ch))) return true
  }
  return false
}

function format(locale: Locale, s: Entry, g: Entry): string {
  return locale === 'en' ? `${s.en} ${g.en}` : `${s[locale]}${g[locale]}`
}

/** The suggested witch name for `seed` at reroll count `draw`. */
export function suggestWitchName(locale: Locale, seed: string, draw = 0): string {
  for (let probe = 0; probe < 32; probe++) {
    const idx = hash32(`${seed}|${draw}|${probe}`) % PAIRS
    const s = SURNAMES[Math.floor(idx / GIVEN.length)]!
    const g = GIVEN[idx % GIVEN.length]!
    if (!unusable(s, g)) return format(locale, s, g)
  }
  // unreachable with the shipped pool (a few percent of pairs are unusable)
  return format(locale, SURNAMES[0]!, GIVEN[0]!)
}

/** The next reroll count after `draw` whose suggestion actually differs. */
export function nextWitchNameDraw(locale: Locale, seed: string, draw: number): number {
  const current = suggestWitchName(locale, seed, draw)
  let next = draw + 1
  while (suggestWitchName(locale, seed, next) === current) next++
  return next
}
