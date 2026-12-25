import type { LyricLine } from "@/lib/lyrics"

export type AnimatedThemeId =
  | "winning-son"
  | "code"
  | "cinematic"
  | "fusion"
  | "distorted"
  | "chat"
  | "kinetic"
  | "vinyl"

export type AnimatedThemeMeta = {
  id: AnimatedThemeId
  label: string
  /** True for themes that animate continuously within a line and need the 60fps clock. */
  continuous: boolean
  /** Asks more of a device than the others, so it may not run well everywhere. */
  isExperimental?: boolean
}

export const ANIMATED_THEMES: readonly AnimatedThemeMeta[] = [
  { id: "winning-son", label: "Are ya winning son?", continuous: false },
  { id: "code", label: "Code", continuous: true },
  { id: "cinematic", label: "Cinematic Code", continuous: true, isExperimental: true },
  { id: "fusion", label: "Fusion", continuous: true, isExperimental: true },
  { id: "distorted", label: "Distorted", continuous: true },
  { id: "chat", label: "Chat Log", continuous: true },
  { id: "kinetic", label: "Kinetic Cover", continuous: true },
  { id: "vinyl", label: "Vinyl Liner", continuous: false },
] as const

export type CodeTokenKind =
  | "keyword" // const, let, function, import
  | "control" // if, return, else
  | "fn"
  | "string"
  | "number"
  | "type"
  | "property"
  | "operator"
  | "punct"
  | "comment"
  | "ident"
  | "constant" // this, true, false

export type CodeToken = {
  kind: CodeTokenKind
  text: string
  /** Optional VS Code yellow warning squiggle under uncertain/emotional arguments. */
  squiggle?: boolean
}

/** Progress (0..1) through the currently active line, clamped to [0, 1]. */
export function lineProgressAt(
  lines: LyricLine[],
  activeIndex: number,
  position: number,
  trackDuration: number
): number {
  if (activeIndex < 0 || activeIndex >= lines.length) return 0
  const start = lines[activeIndex].time
  const next = lines[activeIndex + 1]?.time
  // Fallback window of 4s for the final line when track duration is missing or close.
  const end = next !== undefined ? next : Math.max(start + 4, trackDuration)
  const span = Math.max(0.25, end - start)
  return Math.min(1, Math.max(0, (position - start) / span))
}

/** Deterministic slug for the Code theme's virtual filename. */
export function toCodeFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return `${slug || "track"}.js`
}

function escapeString(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/"/g, '\\"')
}

const CLEAN_IDENT = /^[a-zA-Z][a-zA-Z0-9]*$/
const SUBJECTS = new Set([
  "i",
  "you",
  "we",
  "they",
  "he",
  "she",
  "it",
  "there",
  "this",
  "that",
  "aku",
  "kamu",
  "kita",
  "dia",
  "kau",
])
const DOT_STARTERS = new Set([
  "do",
  "did",
  "does",
  "about",
  "in",
  "on",
  "at",
  "to",
  "for",
  "from",
  "with",
  "without",
  "into",
  "onto",
  "under",
  "over",
  "through",
  "before",
  "after",
  "until",
  "then",
  "so",
  "still",
  "just",
  "keep",
  "let",
  "make",
  "take",
  "give",
  "find",
  "feel",
  "know",
  "think",
  "want",
  "need",
  "love",
  "miss",
  "hold",
  "tell",
  "say",
  "see",
  "hear",
  "wait",
  "walk",
  "run",
  "stay",
  "leave",
  "come",
  "go",
  "tentang",
  "di",
  "ke",
  "dari",
  "untuk",
  "dengan",
  "tanpa",
])
const DETERMINERS = new Set([
  "the",
  "a",
  "an",
  "my",
  "your",
  "our",
  "his",
  "her",
  "their",
  "this",
  "that",
  "every",
  "some",
  "all",
  "no",
])
const ADVERBS = new Set([
  "still",
  "just",
  "always",
  "only",
  "ever",
  "already",
  "really",
  "almost",
  "masih",
  "selalu",
  "hanya",
])
const NEGATIONS = new Set(["don't", "never", "not", "tak", "tidak", "jangan"])
const CONDITIONALS = new Set(["if", "when", "while", "kalau", "jika", "saat", "ketika"])

function stripEdgePunct(word: string): string {
  return word.replace(/^[,;:()[\]"']+|[.,;:!?()[\]"']+$/g, "")
}

function isCleanIdent(word: string): boolean {
  return CLEAN_IDENT.test(word)
}

/**
 * Compiles a lyric line directly into fluent JS/TS method-chain syntax so the words
 * themselves become the code (e.g. "Do you think I've forgotten" -> `.do(you).think("I've forgotten")`).
 */
export function formatLyricAsCode(text: string): CodeToken[] {
  const trimmed = text.trim()
  if (!trimmed) return [{ kind: "comment", text: "// ♪ ..." }]

  const rawWords = trimmed.split(/\s+/).filter(Boolean)
  const words = rawWords.map(stripEdgePunct).filter(Boolean)
  if (words.length === 0) return [{ kind: "comment", text: `// ${trimmed}` }]

  const tokens: CodeToken[] = []
  let i = 0
  let hasPrefix = false
  let wrappedInConditional = false

  const firstLower = words[0].toLowerCase()
  if ((firstLower === "and" || firstLower === "dan") && words.length > 1) {
    tokens.push({ kind: "operator", text: "&& " })
    i = 1
    hasPrefix = true
  } else if ((firstLower === "or" || firstLower === "atau") && words.length > 1) {
    tokens.push({ kind: "operator", text: "|| " })
    i = 1
    hasPrefix = true
  } else if ((firstLower === "but" || firstLower === "tapi") && words.length > 1) {
    tokens.push({ kind: "control", text: "else " })
    i = 1
    hasPrefix = true
  }

  const headLower = words[i]?.toLowerCase() ?? ""
  if (CONDITIONALS.has(headLower) && words.length - i >= 3) {
    const kw = headLower === "while" ? "while" : "if"
    tokens.push({ kind: "control", text: kw }, { kind: "punct", text: " (" })
    if (headLower !== "if" && headLower !== "while") {
      // Keep the actual lyric word ("when", "saat", etc.) as the start of the condition.
      tokens.push({ kind: "fn", text: headLower }, { kind: "punct", text: "(" })
      i += 1
      hasPrefix = true
      wrappedInConditional = true
    } else {
      i += 1
      hasPrefix = true
      wrappedInConditional = true
    }
  } else if (NEGATIONS.has(headLower) && words.length - i >= 2) {
    tokens.push({ kind: "operator", text: "!" })
    i += 1
    hasPrefix = true
  }

  let chained = false
  // Track whether we opened a nested `when(` inside `if (`
  const extraParen =
    wrappedInConditional &&
    tokens.some((t) => t.kind === "fn" && CONDITIONALS.has(t.text))

  while (i < words.length) {
    const current = words[i]
    const lower = current.toLowerCase()
    const remaining = words.length - i

    // Subject word at the start of a chain becomes the receiver object: `you.broke(...)`
    if (!chained && SUBJECTS.has(lower) && remaining >= 2 && isCleanIdent(current)) {
      tokens.push({ kind: "ident", text: lower })
      chained = true
      i += 1
      continue
    }

    // Adverbs mid-chain act as property getters: `i.still.remember(...)`
    if (chained && ADVERBS.has(lower) && remaining >= 2 && isCleanIdent(current)) {
      tokens.push({ kind: "punct", text: "." }, { kind: "ident", text: lower })
      i += 1
      continue
    }

    // Non-identifier word (e.g. contraction "I've", "don't"): emit as string call or literal
    if (!isCleanIdent(current)) {
      const phrase = rawWords.slice(i).join(" ").replace(/[?!]+$/, "")
      if (chained) {
        tokens.push(
          { kind: "punct", text: "." },
          { kind: "fn", text: "say" },
          { kind: "punct", text: "(" },
          { kind: "string", text: `"${escapeString(phrase)}"` },
          { kind: "punct", text: ")" }
        )
      } else {
        tokens.push({ kind: "string", text: `"${escapeString(phrase)}"` })
      }
      break
    }

    // Emit method name: leading dot for chained segments or dot-starter lines (`.do(you)...`)
    const needsDot = chained || (!hasPrefix && DOT_STARTERS.has(lower))
    if (needsDot) tokens.push({ kind: "punct", text: "." })
    tokens.push({ kind: "fn", text: lower }, { kind: "punct", text: "(" })
    chained = true
    i += 1

    const restCount = words.length - i
    if (restCount === 0) {
      tokens.push({ kind: "punct", text: ")" })
      break
    }

    const next = words[i]
    const nextLower = next.toLowerCase()

    // Last single word: clean ident -> `(you)`, contraction/long -> `("don't")`
    if (restCount === 1) {
      if (isCleanIdent(next) && next.length <= 12) {
        tokens.push({ kind: "ident", text: nextLower })
      } else {
        tokens.push({ kind: "string", text: `"${escapeString(next)}"` })
      }
      tokens.push({ kind: "punct", text: ")" })
      break
    }

    // Exactly 2 words left: bundle as a string phrase when first is contraction or determiner
    // e.g. `.think("I've forgotten")`, `.of("the night")`
    if (restCount === 2) {
      const second = words[i + 1]
      if (!isCleanIdent(next) || !isCleanIdent(second) || DETERMINERS.has(nextLower)) {
        const phrase = `${next} ${second}`
        tokens.push(
          { kind: "string", text: `"${escapeString(phrase)}"` },
          { kind: "punct", text: ")" }
        )
        break
      }
      // Two clean words left: put first as arg and chain the second if it's a verb/tail
      tokens.push({ kind: "ident", text: nextLower }, { kind: "punct", text: ")" })
      i += 1
      continue
    }

    // 3+ words left:
    // Determiner + clean noun -> property expression `(the.middle)`
    if (DETERMINERS.has(nextLower) && isCleanIdent(next) && isCleanIdent(words[i + 1])) {
      tokens.push(
        { kind: "ident", text: nextLower },
        { kind: "punct", text: "." },
        { kind: "ident", text: words[i + 1].toLowerCase() },
        { kind: "punct", text: ")" }
      )
      i += 2
      continue
    }

    // Contraction mid-sentence -> wrap it + next word as a string argument
    if (!isCleanIdent(next)) {
      const phrase = `${next} ${words[i + 1]}`
      tokens.push(
        { kind: "string", text: `"${escapeString(phrase)}"` },
        { kind: "punct", text: ")" }
      )
      i += 2
      continue
    }

    // Default: pass the single clean word as argument and continue chaining
    tokens.push({ kind: "ident", text: nextLower }, { kind: "punct", text: ")" })
    i += 1
  }

  if (extraParen) tokens.push({ kind: "punct", text: ")" })
  if (wrappedInConditional) tokens.push({ kind: "punct", text: ")" })

  return tokens
}

/* -------------------------------------------------------------------------- */
/* Code theme: a whole lyric "source file"                                    */
/* -------------------------------------------------------------------------- */

export type CodePill = {
  label: string
  tone: "emerald" | "rose" | "amber" | "violet"
}

export type CodeRow = {
  /** "lyric" rows map to a lyric line and can be clicked to seek; "scaffold" rows are structure. */
  kind: "lyric" | "scaffold"
  lyricIndex: number
  indent: number
  /** Name of the enclosing song-section function, for the editor breadcrumb. */
  section: string | null
  tokens: CodeToken[]
  /** Optional inline inlay badge shown softly after the line finishes typing. */
  pill?: CodePill | null
}

const tok = (kind: CodeTokenKind, text: string, squiggle?: boolean): CodeToken =>
  squiggle ? { kind, text, squiggle } : { kind, text }
const SP = tok("punct", " ")
const strTok = (text: string, squiggle?: boolean) =>
  tok("string", `"${escapeString(text)}"`, squiggle)

/** FNV-1a, so a repeated lyric (a chorus) always compiles to the same statement. */
export function hashText(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

const RESERVED = new Set([
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "export",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "import",
  "in",
  "let",
  "new",
  "null",
  "return",
  "static",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
])

const NAME_FILLERS = new Set([
  "a",
  "an",
  "and",
  "the",
  "of",
  "to",
  "in",
  "on",
  "at",
  "with",
  "for",
  "my",
  "your",
  "his",
  "her",
  "dan",
  "di",
  "ke",
  "yang",
])

/** camelCase identifier from the first few words of a lyric: "Don't let me go" -> `dontLetMe`. */
export function toCamelName(text: string, maxWords = 3): string {
  const words = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .slice(0, maxWords)
  // "The legends and" -> `theLegends`: a name shouldn't trail off on a filler word.
  while (words.length > 1 && NAME_FILLERS.has(words[words.length - 1])) words.pop()
  if (words.length === 0) return "line"
  let name = words.map((w, i) => (i === 0 ? w : w[0].toUpperCase() + w.slice(1))).join("")
  if (/^[0-9]/.test(name)) name = `_${name}`
  if (RESERVED.has(name)) name = `${name}Line`
  return name
}

const CONTRACTIONS: Record<string, string> = {
  "i'm": "im",
  "i've": "ive",
  "i'll": "ill",
  "i'd": "id",
  "you're": "youre",
  "you've": "youve",
  "you'll": "youll",
  "you'd": "youd",
  "we're": "were",
  "we've": "weve",
  "we'll": "well",
  "they're": "theyre",
  "they've": "theyve",
  "it's": "its",
  "that's": "thats",
  "there's": "theres",
  "here's": "heres",
  "who's": "whos",
  "what's": "whats",
  "she's": "shes",
  "he's": "hes",
  "don't": "dont",
  "doesn't": "doesnt",
  "didn't": "didnt",
  "can't": "cant",
  "won't": "wont",
  "wouldn't": "wouldnt",
  "couldn't": "couldnt",
  "shouldn't": "shouldnt",
  "isn't": "isnt",
  "aren't": "arent",
  "wasn't": "wasnt",
  "weren't": "werent",
  "ain't": "aint",
  "'cause": "cause",
}

const PHRASAL_VERBS = new Set([
  "make my way",
  "let me go",
  "don't call",
  "dont call",
  "pick up",
  "hold on",
  "give up",
  "wake up",
  "fall apart",
  "run away",
  "come back",
  "turn around",
  "let go",
  "walk away",
  "fade away",
  "stay awake",
  "break down",
  "look back",
  "move on",
  "hold me",
  "call me",
  "tell me",
  "find me",
  "save me",
  "miss you",
  "love you",
  "need you",
  "want you",
  "get back",
  "go home",
  "come home",
])

const CLAUSE_SPLITTERS = new Set([
  "when",
  "while",
  "until",
  "before",
  "after",
  "because",
  "cause",
  "karena",
  "saat",
  "ketika",
  "sebelum",
  "sampai",
])

const CHOICE_SPLITTERS = new Set(["or", "but", "tapi", "atau"])

const EMOTIONAL_HIGHLIGHT = new Set([
  "miss",
  "missed",
  "missing",
  "heart",
  "love",
  "loved",
  "cry",
  "crying",
  "tears",
  "pain",
  "hurt",
  "broken",
  "call",
  "christmas",
  "sorry",
  "alone",
  "lonely",
  "goodbye",
  "forget",
  "forgotten",
  "die",
  "dead",
  "cold",
  "ghost",
  "gone",
  "leave",
  "leaving",
  "left",
  "lost",
  "rindu",
  "sakit",
  "pergi",
  "hilang",
  "luka",
  "menangis",
  "hancur",
  "kecewa",
  "maaf",
  "sendiri",
  "sepi",
])

const SQUIGGLE_WORDS = new Set([
  "your",
  "never",
  "nothing",
  "nobody",
  "wrong",
  "broken",
  "lost",
  "sorry",
  "alone",
  "forget",
  "forgotten",
  "dont",
  "cant",
  "wont",
  "jangan",
  "hilang",
  "lupa",
  "salah",
])

const NEGATIVE_WORDS = new Set([
  "don't",
  "dont",
  "never",
  "can't",
  "cant",
  "won't",
  "wont",
  "not",
  "tak",
  "tidak",
  "jangan",
])

const AWAIT_VERBS = new Set([
  "get",
  "find",
  "wait",
  "feel",
  "hear",
  "see",
  "call",
  "reach",
  "hold",
  "make",
  "take",
  "try",
  "wish",
  "hope",
  "dream",
  "know",
  "think",
  "tunggu",
  "cari",
  "rasa",
])

const RETURN_WORDS = new Set([
  "miss",
  "love",
  "need",
  "want",
  "stay",
  "gone",
  "left",
  "sorry",
  "true",
  "false",
  "all",
  "everything",
  "nothing",
  "rindu",
  "cinta",
  "maaf",
])

function normalizeWord(raw: string): string {
  return stripEdgePunct(raw).replace(/’/g, "'")
}

function toSafeIdent(word: string): string | null {
  const lower = word.toLowerCase()
  if (CONTRACTIONS[lower]) return CONTRACTIONS[lower]
  if (isCleanIdent(word)) return lower
  return null
}

function toCamelPair(a: string, b: string): string {
  return a + b[0].toUpperCase() + b.slice(1)
}

function toCamelJoin(parts: string[]): string {
  return parts.map((p, idx) => (idx === 0 ? p : p[0].toUpperCase() + p.slice(1))).join("")
}

type WordChunk = {
  raw: string
  ident: string | null
  camel: boolean
  emotional: boolean
  squiggle: boolean
}

/**
 * Groups raw lyric words into natural camelCase chunks (`makeMyWay`, `theChance`, `dontCall`,
 * `youre`) while preserving exact word order so every word stays readable as code.
 */
function chunkWords(rawWords: string[]): WordChunk[] {
  const words = rawWords.map(normalizeWord).filter(Boolean)
  const chunks: WordChunk[] = []
  let i = 0

  while (i < words.length) {
    const w0 = words[i]
    const w1 = words[i + 1]
    const w2 = words[i + 2]
    const l0 = w0.toLowerCase()
    const l1 = w1?.toLowerCase() ?? ""
    const l2 = w2?.toLowerCase() ?? ""

    // 3-word phrasal verb (e.g. "make my way" -> `makeMyWay`, "let me go" -> `letMeGo`)
    if (w1 && w2 && PHRASAL_VERBS.has(`${l0} ${l1} ${l2}`)) {
      const p0 = toSafeIdent(w0)
      const p1 = toSafeIdent(w1)
      const p2 = toSafeIdent(w2)
      if (p0 && p1 && p2) {
        chunks.push({
          raw: `${w0} ${w1} ${w2}`,
          ident: toCamelJoin([p0, p1, p2]),
          camel: true,
          emotional: EMOTIONAL_HIGHLIGHT.has(l0) || EMOTIONAL_HIGHLIGHT.has(l2),
          squiggle: SQUIGGLE_WORDS.has(l0),
        })
        i += 3
        continue
      }
    }

    // 2-word phrasal verb (e.g. "don't call" -> `dontCall`, "pick up" -> `pickUp`)
    if (w1 && PHRASAL_VERBS.has(`${l0} ${l1}`)) {
      const p0 = toSafeIdent(w0)
      const p1 = toSafeIdent(w1)
      if (p0 && p1) {
        chunks.push({
          raw: `${w0} ${w1}`,
          ident: toCamelPair(p0, p1),
          camel: true,
          emotional: EMOTIONAL_HIGHLIGHT.has(l0) || EMOTIONAL_HIGHLIGHT.has(l1),
          squiggle: SQUIGGLE_WORDS.has(l0) || SQUIGGLE_WORDS.has(l1),
        })
        i += 2
        continue
      }
    }

    // Determiner + noun -> camelCase argument (`theChance`, `myHeart`, `yourName`), except `this`
    if (
      w1 &&
      l0 !== "this" &&
      DETERMINERS.has(l0) &&
      !CLAUSE_SPLITTERS.has(l1) &&
      !CHOICE_SPLITTERS.has(l1)
    ) {
      const p0 = toSafeIdent(w0)
      const p1 = toSafeIdent(w1)
      if (p0 && p1) {
        chunks.push({
          raw: `${w0} ${w1}`,
          ident: toCamelPair(p0, p1),
          camel: true,
          emotional: EMOTIONAL_HIGHLIGHT.has(l1),
          squiggle: SQUIGGLE_WORDS.has(l0) || SQUIGGLE_WORDS.has(l1),
        })
        i += 2
        continue
      }
    }

    const ident = toSafeIdent(w0)
    chunks.push({
      raw: w0,
      ident,
      camel: false,
      emotional: EMOTIONAL_HIGHLIGHT.has(l0),
      squiggle: SQUIGGLE_WORDS.has(l0) || (ident !== null && SQUIGGLE_WORDS.has(ident)),
    })
    i += 1
  }

  return chunks
}

/**
 * Compiles a list of chunks into a crisp JS method-chain expression without generic wrappers
 * (e.g. `i.get(theChance)`, `this.holiday.feels(soCold)`, `youre.leaving(me)`).
 */
function compileExpression(chunks: WordChunk[], allowSquiggle: { used: boolean }): CodeToken[] {
  if (chunks.length === 0) return []
  const tokens: CodeToken[] = []
  let i = 0
  let chained = false

  const takeSquiggle = (flag: boolean) => {
    if (!flag || allowSquiggle.used) return false
    allowSquiggle.used = true
    return true
  }

  const pushArg = (chunk: WordChunk, preferString = false) => {
    const sq = takeSquiggle(chunk.squiggle)
    if (!preferString && chunk.ident) {
      if (chunk.ident === "this") {
        tokens.push(tok("constant", "this", sq))
      } else if (chunk.ident === "true" || chunk.ident === "false") {
        tokens.push(tok("constant", chunk.ident, sq))
      } else if (chunk.emotional) {
        tokens.push(tok("control", chunk.ident, sq))
      } else if (chunk.camel) {
        tokens.push(tok("property", chunk.ident, sq))
      } else {
        tokens.push(tok("ident", chunk.ident, sq))
      }
    } else {
      tokens.push(strTok(chunk.raw, sq))
    }
  }

  // Leading negation: `!call()`, `!letMeGo()`
  if (chunks.length >= 2 && NEGATIVE_WORDS.has(chunks[0].raw.toLowerCase())) {
    tokens.push(tok("operator", "!"))
    i = 1
  }

  while (i < chunks.length) {
    const cur = chunks[i]
    const remaining = chunks.length - i

    // Leading `this` becomes the JS `this` receiver (`this.holiday...`)
    if (!chained && cur.ident === "this" && remaining >= 2) {
      tokens.push(tok("constant", "this"))
      chained = true
      i += 1
      continue
    }

    // Subject / receiver object at start of chain (`i.miss(you)`, `youre.leaving(...)`, `merry.christmas(...)`)
    if (
      !chained &&
      cur.ident &&
      remaining >= 2 &&
      (SUBJECTS.has(cur.ident) ||
        cur.ident === "im" ||
        cur.ident === "ive" ||
        cur.ident === "youre" ||
        cur.ident === "its" ||
        cur.ident === "thats" ||
        cur.ident === "were" ||
        cur.ident === "theyre" ||
        (!DOT_STARTERS.has(cur.ident) && !cur.camel && remaining >= 3))
    ) {
      tokens.push(tok(cur.emotional ? "control" : "ident", cur.ident))
      chained = true
      i += 1
      continue
    }

    // Adverbs or short modifiers mid-chain act as property accessors (`i.still.remember(...)`)
    if (
      chained &&
      cur.ident &&
      remaining >= 2 &&
      (ADVERBS.has(cur.ident) || cur.ident === "cant" || cur.ident === "dont" || cur.ident === "wont")
    ) {
      tokens.push(tok("punct", "."), tok("property", cur.ident, takeSquiggle(cur.squiggle)))
      i += 1
      continue
    }

    // Non-identifier chunk fallback -> string literal
    if (!cur.ident) {
      const restText = chunks
        .slice(i)
        .map((c) => c.raw)
        .join(" ")
      if (chained) {
        tokens.push(tok("punct", "."), tok("fn", "of"), tok("punct", "("), strTok(restText), tok("punct", ")"))
      } else {
        tokens.push(strTok(restText))
      }
      break
    }

    // Method call on the chain: `.miss(...)`, `makeMyWay(...)`, `merry.christmas(...)`
    if (chained) tokens.push(tok("punct", "."))
    tokens.push(tok(cur.emotional ? "control" : "fn", cur.ident), tok("punct", "("))
    chained = true
    i += 1

    const rest = chunks.length - i
    if (rest === 0) {
      tokens.push(tok("punct", ")"))
      break
    }

    // 1 chunk left: clean argument or emotional string at the end
    if (rest === 1) {
      const tail = chunks[i]
      // Occasional quoted string on final nouns gives authentic JS contrast (`("phone")`)
      const preferStr =
        !tail.ident || (tail.raw.includes("'") && !CONTRACTIONS[tail.raw.toLowerCase()]) || (!tail.camel && tail.raw.length >= 5 && hashText(tail.raw) % 3 === 0)
      pushArg(tail, preferStr)
      tokens.push(tok("punct", ")"))
      break
    }

    // 2 chunks left: chain `(you).remember()` when first is a subject, else pass `(a, b)`
    if (rest === 2) {
      const a = chunks[i]
      const b = chunks[i + 1]
      if (!a.ident || !b.ident) {
        tokens.push(strTok(`${a.raw} ${b.raw}`, takeSquiggle(a.squiggle || b.squiggle)), tok("punct", ")"))
        break
      }
      if (!SUBJECTS.has(a.ident) && (b.camel || a.raw.length <= 3)) {
        pushArg(a)
        tokens.push(tok("punct", ", "))
        pushArg(b, hashText(b.raw) % 2 === 0 && !b.camel)
        tokens.push(tok("punct", ")"))
        break
      }
      pushArg(a)
      tokens.push(tok("punct", ")"))
      i += 1
      continue
    }

    // 3+ chunks left: pass one clean arg and continue chaining the rest
    pushArg(chunks[i])
    tokens.push(tok("punct", ")"))
    i += 1
  }

  return tokens
}

function detectCodePill(text: string, index: number): CodePill | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  if (/\b(call|phone|ring|ringing|text|message|telpon|pesan)\b/i.test(trimmed)) {
    return { label: "ringing", tone: "emerald" }
  }
  if (/\b(miss|cry|crying|tears|pain|hurt|heart|broken|sorry|rindu|sakit|luka|menangis)\b/i.test(trimmed)) {
    return { label: "heartbreak", tone: "rose" }
  }
  if (/\b(love|hold|kiss|close|warm|cinta|peluk|sayang)\b/i.test(trimmed)) {
    return { label: "connected", tone: "emerald" }
  }
  if (/\b(night|midnight|dream|sleep|dark|malam|mimpi|tidur)\b/i.test(trimmed)) {
    return { label: "03:00 AM", tone: "violet" }
  }
  if (/\b(leave|left|gone|goodbye|bye|forget|forgotten|pergi|hilang|lupa)\b/i.test(trimmed)) {
    return { label: "disconnected", tone: "rose" }
  }
  if (/\b(wait|waiting|stay|time|still|tunggu|menunggu|masih)\b/i.test(trimmed)) {
    return { label: "waiting...", tone: "amber" }
  }
  if (trimmed.endsWith("?")) {
    return { label: "pending", tone: "violet" }
  }
  return index % 5 === 4 ? { label: "200 OK", tone: "emerald" } : null
}

/**
 * Turns one lyric line into a poetic, readable JavaScript statement where the lyric's own
 * words form the syntax (`await i.get(theChance);`, `return i.miss(you);`,
 * `hold(me).before(() => i.go());`) — no generic `console.log`/`sing` wrappers.
 */
export function lyricToStatement(text: string, durationMs: number): CodeToken[] {
  const trimmed = text.trim()
  if (!trimmed) {
    return [
      tok("control", "await"),
      SP,
      tok("fn", "pause"),
      tok("punct", "("),
      tok("number", String(Math.max(1, Math.round(durationMs / 1000)))),
      tok("punct", ");"),
    ]
  }

  if (/^\(.*\)$/.test(trimmed)) return [tok("comment", `// ${trimmed}`)]

  const rawWords = trimmed.split(/\s+/).filter(Boolean)
  const cleanLower = rawWords.map((w) => normalizeWord(w).toLowerCase())
  const h = hashText(trimmed.toLowerCase())
  const squiggleBudget = { used: false }

  // Leading logical continuation (`and ...` -> `&& ...`, `or ...` -> `|| ...`, `but ...` -> `// but` / `else`)
  let prefix: CodeToken[] = []
  let startIndex = 0
  if ((cleanLower[0] === "and" || cleanLower[0] === "dan") && rawWords.length > 1) {
    prefix = [tok("operator", "&& ")]
    startIndex = 1
  } else if ((cleanLower[0] === "or" || cleanLower[0] === "atau") && rawWords.length > 1) {
    prefix = [tok("operator", "|| ")]
    startIndex = 1
  } else if ((cleanLower[0] === "but" || cleanLower[0] === "tapi") && rawWords.length > 1) {
    // `else` would be invalid without an `if` above it; `??` reads as "or else" and always works.
    prefix = [tok("operator", "?? ")]
    startIndex = 1
  }

  const bodyRaw = rawWords.slice(startIndex)
  const bodyLower = cleanLower.slice(startIndex)

  // Leading conditional (`if / when / while ...`)
  if (CONDITIONALS.has(bodyLower[0]) && bodyRaw.length >= 3 && prefix.length === 0) {
    const kw = bodyLower[0] === "while" ? "while" : "if"
    const inner = compileExpression(chunkWords(bodyRaw.slice(1)), squiggleBudget)
    return [
      tok("control", kw),
      tok("punct", " ("),
      ...inner,
      tok("punct", ") "),
      tok("control", "return"),
      tok("punct", ";"),
    ]
  }

  // Mid-line temporal/causal splitter -> arrow callback: `hold(me).before(() => i.go());`
  const splitIdx = bodyLower.findIndex(
    (w, idx) => idx >= 2 && idx <= bodyLower.length - 2 && CLAUSE_SPLITTERS.has(w)
  )
  if (splitIdx !== -1 && prefix.length === 0) {
    const left = compileExpression(chunkWords(bodyRaw.slice(0, splitIdx)), squiggleBudget)
    const splitter = bodyLower[splitIdx]
    const right = compileExpression(chunkWords(bodyRaw.slice(splitIdx + 1)), squiggleBudget)
    return [
      ...left,
      tok("punct", "."),
      tok("fn", splitter),
      tok("punct", "(() "),
      tok("operator", "=>"),
      SP,
      ...right,
      tok("punct", ");"),
    ]
  }

  // Mid-line choice/contrast (`or` / `but`) -> `left || right;`
  const choiceIdx = bodyLower.findIndex(
    (w, idx) => idx >= 2 && idx <= bodyLower.length - 2 && CHOICE_SPLITTERS.has(w)
  )
  if (choiceIdx !== -1 && prefix.length === 0) {
    const left = compileExpression(chunkWords(bodyRaw.slice(0, choiceIdx)), squiggleBudget)
    const right = compileExpression(chunkWords(bodyRaw.slice(choiceIdx + 1)), squiggleBudget)
    const op = bodyLower[choiceIdx] === "or" || bodyLower[choiceIdx] === "atau" ? " || " : " ?? "
    return [...left, tok("operator", op), ...right, tok("punct", ";")]
  }

  const chunks = chunkWords(bodyRaw)
  const expr = compileExpression(chunks, squiggleBudget)

  // Leading continuation (`&& ...` / `|| ...`) has no trailing semicolon here (handled by buildCodeDocument)
  if (prefix.length > 0 && prefix[0].kind === "operator") {
    return [...prefix, ...expr]
  }

  // Questions -> `return ...;` or `if (...)`
  if (trimmed.endsWith("?")) {
    return [tok("control", "return"), SP, ...expr, tok("punct", ";")]
  }

  // Choose natural statement prefix (`await`, `return`, or bare expression) by lyric mood
  const hasReturnCue = bodyLower.some((w) => RETURN_WORDS.has(w))
  const hasAwaitCue = bodyLower.some((w) => AWAIT_VERBS.has(w))
  if (prefix.length === 0) {
    if (hasReturnCue && h % 2 === 0) {
      return [tok("control", "return"), SP, ...expr, tok("punct", ";")]
    }
    if (hasAwaitCue && h % 2 === 0) {
      return [tok("control", "await"), SP, ...expr, tok("punct", ";")]
    }
    if (h % 5 === 0) {
      return [tok("control", "await"), SP, ...expr, tok("punct", ";")]
    }
    if (h % 5 === 1) {
      return [tok("control", "return"), SP, ...expr, tok("punct", ";")]
    }
  }

  return [...prefix, ...expr, tok("punct", ";")]
}
function normalizeLyric(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
}

const SECTION_GAP_SECONDS = 7

export type LyricSection = {
  /** `verse1`, `chorus`, `interlude`… */
  name: string
  /** Indices into the lyric lines. */
  indices: number[]
}

/**
 * Splits a song into sections: after an empty (instrumental) line, or before a line that
 * follows a long silence. Leading silence stays inside the first verse instead of an
 * "intro" stub. A section made mostly of repeated lines is a chorus.
 */
export function splitLyricSections(lines: LyricLine[]): LyricSection[] {
  const groups: number[][] = []
  let current: number[] = []
  const hasSung = (group: number[]) => group.some((index) => lines[index].text.trim())
  lines.forEach((line, index) => {
    const prev = lines[index - 1]
    const longGap =
      Boolean(line.text.trim()) &&
      Boolean(prev?.text.trim()) &&
      line.time - prev.time > SECTION_GAP_SECONDS
    if (hasSung(current) && longGap) {
      groups.push(current)
      current = []
    }
    current.push(index)
    if (!line.text.trim() && lines[index + 1]?.text.trim() && hasSung(current)) {
      groups.push(current)
      current = []
    }
  })
  if (current.length > 0) groups.push(current)

  const rawParts = groups.flatMap((group) => splitLongSection(group, lines))

  // A line is "echoed" when a similar line is sung in a different part of the song — that is
  // what makes a chorus: it comes back. Repeats inside one part (a "la la la" run) don't count.
  const wordSets = lines.map(
    (line) => new Set(normalizeLyric(line.text).split(" ").filter(Boolean))
  )
  const sungOf = (part: number[]) => part.filter((index) => lines[index].text.trim())
  const rawSung = rawParts.map(sungOf)
  const rawChorus = rawSung.map((sung, partIndex) => {
    if (sung.length < 2) return false
    const echoed = sung.filter((index) =>
      rawSung.some(
        (other, otherIndex) =>
          otherIndex !== partIndex && other.some((o) => similarWords(wordSets[index], wordSets[o]))
      )
    )
    return echoed.length / sung.length >= 0.6
  })

  // A part of one single line is not worth its own function: it joins the closest neighbour.
  const merged = absorbLoneLines(
    rawParts.map((indices, i) => ({ indices, chorus: rawChorus[i] })),
    lines
  )
  const parts = merged.map((part) => part.indices)
  const sungIn = parts.map(sungOf)
  const isChorus = merged.map((part) => part.chorus)

  let verse = 0
  let chorus = 0
  let prechorus = 0
  let interlude = 0
  let bridgeUsed = false
  const numbered = (base: string, n: number) => (n === 1 ? base : `${base}${n}`)
  return parts.map((indices, partIndex) => {
    const sung = sungIn[partIndex]
    let name: string
    if (sung.length === 0) {
      if (partIndex === 0) name = "intro"
      else if (partIndex === parts.length - 1) name = "outro"
      else name = numbered("interlude", ++interlude)
    } else if (isChorus[partIndex]) {
      name = numbered("chorus", ++chorus)
    } else if (
      sung.length <= 3 &&
      isChorus[partIndex + 1] &&
      partIndex > 0 &&
      sungIn[partIndex - 1].length > 0 &&
      !isChorus[partIndex - 1]
    ) {
      // A short build-up right before the chorus.
      name = numbered("prechorus", ++prechorus)
    } else if (
      !bridgeUsed &&
      chorus >= 2 &&
      (isChorus[partIndex + 1] || sungIn.slice(partIndex + 1).every((rest) => rest.length === 0))
    ) {
      // A one-off part late in the song, after the chorus has come back at least once.
      bridgeUsed = true
      name = "bridge"
    } else {
      name = `verse${++verse}`
    }
    return { name, indices }
  })
}

const LONE_LINE_MAX_GAP_SECONDS = 12

/**
 * Joins a part that holds only one sung line to the neighbouring verse-like part it sits
 * closest to (in time), unless that neighbour is a chorus or it is far from both.
 */
function absorbLoneLines(
  parts: { indices: number[]; chorus: boolean }[],
  lines: LyricLine[]
): { indices: number[]; chorus: boolean }[] {
  const list = parts.map((part) => ({ ...part, indices: [...part.indices] }))
  const sungOf = (indices: number[]) => indices.filter((index) => lines[index].text.trim())
  const joinable = (part?: { indices: number[]; chorus: boolean }) =>
    part && !part.chorus && sungOf(part.indices).length > 0 ? part : undefined

  for (let i = 0; i < list.length; i++) {
    const sung = sungOf(list[i].indices)
    if (list[i].chorus || sung.length !== 1) continue
    const time = lines[sung[0]].time
    const before = joinable(list[i - 1])
    const after = joinable(list[i + 1])
    const gapBefore = before ? time - lines[sungOf(before.indices).at(-1)!].time : Infinity
    const gapAfter = after ? lines[sungOf(after.indices)[0]].time - time : Infinity
    if (Math.min(gapBefore, gapAfter) > LONE_LINE_MAX_GAP_SECONDS) continue
    if (before && gapBefore <= gapAfter) before.indices.push(...list[i].indices)
    else after!.indices.unshift(...list[i].indices)
    list.splice(i, 1)
    i--
  }
  return list
}

/** Two lines count as "the same" when they share most of their words. */
function similarWords(a: Set<string>, b: Set<string>): boolean {
  if (a.size === 0 || b.size === 0) return false
  let shared = 0
  for (const word of a) if (b.has(word)) shared++
  return shared / (a.size + b.size - shared) >= 0.7
}

/** A very long stretch of singing is cut at its biggest pause, so one "verse" doesn't swallow a song. */
function splitLongSection(group: number[], lines: LyricLine[]): number[][] {
  const sung = group.filter((index) => lines[index].text.trim())
  if (sung.length <= 10) return [group]
  let best = -1
  let bestGap = 4 // pauses shorter than this are just breathing
  for (let i = 3; i <= sung.length - 3; i++) {
    const gap = lines[sung[i]].time - lines[sung[i - 1]].time
    if (gap > bestGap) {
      bestGap = gap
      best = i
    }
  }
  if (best === -1) return [group]
  const cut = group.indexOf(sung[best])
  return [
    ...splitLongSection(group.slice(0, cut), lines),
    ...splitLongSection(group.slice(cut), lines),
  ]
}

/** Pauses shorter than this (in seconds) are left out of the code theme. */
const MIN_VISIBLE_PAUSE_SECONDS = 5

/**
 * The code row that belongs to the lyric line being sung. A silent line whose pause is hidden
 * has no row of its own, so the cursor stays on the last line written; `own` is false then and
 * that line should be shown as finished, not typed again.
 */
export function codeRowForLine(
  rows: CodeRow[],
  lineIndex: number
): { row: number; own: boolean } {
  if (lineIndex < 0) return { row: -1, own: false }
  let before = -1
  for (let i = 0; i < rows.length; i++) {
    const { kind, lyricIndex } = rows[i]
    if (kind !== "lyric") continue
    if (lyricIndex === lineIndex) return { row: i, own: true }
    if (lyricIndex < lineIndex) before = i
  }
  return { row: before, own: false }
}

/**
 * A function can only `return` once, at its end — a `return` mid-function would make every
 * following line unreachable. Only the last statement of a section keeps a bare `return`;
 * earlier ones become `await ...;` or a plain expression statement, chosen from the lyric text.
 * Guard clauses (`if (...) return;`) are untouched: they are valid anywhere.
 */
function demoteEarlyReturns(sectionRows: CodeRow[], lines: LyricLine[]) {
  // Continuation rows (`&& ...`) belong to the statement above; comments are not statements.
  const starts = sectionRows.filter((row) => row.indent === 1 && row.tokens[0]?.kind !== "comment")
  const last = starts[starts.length - 1]
  for (const row of starts) {
    const [first, space] = row.tokens
    if (row === last || first?.kind !== "control" || first.text !== "return" || space !== SP) {
      continue
    }
    // Decided by the lyric itself, so the same sentence is written the same way every time.
    const sameWayEveryTime = hashText(lines[row.lyricIndex].text.trim().toLowerCase()) % 2 === 0
    row.tokens = sameWayEveryTime
      ? [tok("control", "await"), ...row.tokens.slice(1)]
      : row.tokens.slice(2)
  }
}

/**
 * Lays the whole song out as a compact JavaScript file: imports, a one-line doc comment,
 * and one function per song section (verse / chorus), with no blank rows between sections.
 */
export function buildCodeDocument(
  lines: LyricLine[],
  meta: { title: string; artist: string; duration: number }
): CodeRow[] {
  const rows: CodeRow[] = []
  const scaffold = (tokens: CodeToken[], indent = 0, section: string | null = null) => {
    rows.push({ kind: "scaffold", lyricIndex: -1, indent, section, tokens })
  }
  const safe = (text: string) => text.replace(/\*\//g, "* /")

  scaffold([
    tok("keyword", "import"),
    tok("punct", " { "),
    tok("ident", "you"),
    tok("punct", ", "),
    tok("ident", "memory"),
    tok("punct", ", "),
    tok("ident", "pause"),
    tok("punct", " } "),
    tok("keyword", "from"),
    SP,
    tok("string", '"feelings"'),
    tok("punct", ";"),
  ])
  scaffold([])
  scaffold([tok("comment", `/** ${safe(meta.title)} — ${safe(meta.artist)} */`)])

  splitLyricSections(lines).forEach(({ name, indices }) => {
    scaffold(
      [tok("keyword", "async function"), SP, tok("fn", name), tok("punct", "() {")],
      0,
      name
    )

    const sectionRows: CodeRow[] = []
    for (const index of indices) {
      const line = lines[index]
      const nextTime = lines[index + 1]?.time ?? Math.max(line.time + 4, meta.duration)
      // A short silence is not worth a line of code; only a real instrumental gap shows a pause.
      if (!line.text.trim() && nextTime - line.time < MIN_VISIBLE_PAUSE_SECONDS) continue
      let tokens = lyricToStatement(line.text, (nextTime - line.time) * 1000)
      let continuation = tokens[0]?.kind === "operator" && tokens[0].text !== "!"
      if (continuation) {
        // `&& …` continues the previous statement: move its semicolon to the end of this line.
        const prevRow = rows[rows.length - 1]
        const prevLast = prevRow?.tokens[prevRow.tokens.length - 1]
        const prevFirst = prevRow?.tokens[0]
        // Gluing `&& …` onto an `if (…) return;` or onto a pause would not make sense.
        const prevIsPlain =
          !(prevFirst?.kind === "control" && ["if", "while"].includes(prevFirst.text)) &&
          !(prevFirst?.kind === "control" && prevFirst.text === "await" && prevRow.tokens[2]?.text === "pause")
        if (
          prevIsPlain &&
          prevRow?.kind === "lyric" &&
          prevLast?.kind === "punct" &&
          prevLast.text.endsWith(";")
        ) {
          prevRow.tokens = [
            ...prevRow.tokens.slice(0, -1),
            { ...prevLast, text: prevLast.text.slice(0, -1) },
          ]
          tokens = [...tokens, tok("punct", ";")]
        } else {
          // Nothing to continue (first line, or after a comment): start a statement instead of
          // leaving a dangling `&&` / `||` / `??` at the front.
          continuation = false
          tokens = [...tokens.slice(1), tok("punct", ";")]
        }
      }
      const row: CodeRow = {
        kind: "lyric",
        lyricIndex: index,
        indent: continuation ? 2 : 1,
        section: name,
        tokens,
        pill: detectCodePill(line.text, index),
      }
      rows.push(row)
      sectionRows.push(row)
    }
    demoteEarlyReturns(sectionRows, lines)

    scaffold([tok("punct", "}")], 0, name)
  })

  return rows
}

/* -------------------------------------------------------------------------- */
/* Distorted theme                                                            */
/* -------------------------------------------------------------------------- */

const GLITCH_SWAP = "▓▒░#%&@$*/\\<>=+"

/**
 * Deterministic "bad signal" corruption for the Distorted theme: a share of the letters is
 * swapped for noise glyphs. `intensity` in [0, 1]; 0 returns the text unchanged, and as it
 * falls toward 0 more letters resolve, so the line appears to tune in.
 */
export function glitchText(text: string, seed: number, intensity: number): string {
  if (intensity <= 0 || !text) return text
  let out = ""
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === " ") {
      out += ch
      continue
    }
    const h = Math.abs(Math.imul(seed + 1, 2654435761) ^ Math.imul(i + 17, 1597334677)) % 100
    out += h < intensity * 55 ? GLITCH_SWAP[h % GLITCH_SWAP.length] : ch
  }
  return out
}
