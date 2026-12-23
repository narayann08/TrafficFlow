/**
 * search.ts: finds junctions by name or area, the way people in Ahmedabad type them,
 * in English or Gujarati letters. Capitals, spaces and words like "char rasta" do not matter.
 */

/** What people here call cross roads, and the other words that mean "junction". */
const CROSS_ROADS_WORDS = ["char rasta", "charrasta", "chokdi", "ચાર રસ્તા", "ચારરસ્તા", "ચોકડી"]
const JUNCTION_WORDS = [...CROSS_ROADS_WORDS, "cross roads", "cross road", "crossroads", "crossroad", "circle", "junction", "સર્કલ"]

/** Words in the names and areas that people also type another way. */
const ALSO_TYPED: [RegExp, string][] = [
  [/\brd\b/g, "rd road"], // 132 Ft Ring Rd
  [/\biskcon\b/g, "iskcon iscon"],
]

const CROSS_ROADS = anyOf(CROSS_ROADS_WORDS)
const JUNCTION = anyOf(JUNCTION_WORDS)

/** Finds any of these as whole words in simplified text. */
function anyOf(words: string[]): RegExp {
  return new RegExp(`(^| )(${words.map(simplify).join("|")})(?= |$)`, "g")
}

function simplify(text: string): string {
  return text
    .toLowerCase()
    // one place, two common spellings: મણિનગર and મણીનગર (short and long vowel), રેલવે and રેલ્વે (joined letters)
    .replaceAll("ી", "િ")
    .replaceAll("ૂ", "ુ")
    .replaceAll("ઈ", "ઇ")
    .replaceAll("\u0acd", "")
    // \p{M} keeps the vowel signs, which are not letters of their own
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim()
}

/** True if every typed word is in the junction's name or area. An empty query matches all. */
export function matchesSearch(junction: { name: string; name_gu: string; area: string }, query: string): boolean {
  let text = simplify(`${junction.name} ${junction.name_gu} ${junction.area}`)
  for (const [word, both] of ALSO_TYPED) text = text.replace(word, both)
  const typed = simplify(query)
  // junction words are ignored, unless they are all the visitor typed
  const wanted = simplify(typed.replace(JUNCTION, " ")) || simplify(typed.replace(CROSS_ROADS, " cross roads "))
  // "prahladnagar" should also find "Prahlad Nagar"
  const textWithoutSpaces = text.replaceAll(" ", "")
  return wanted.split(" ").every((word) => textWithoutSpaces.includes(word))
}
