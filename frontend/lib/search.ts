/**
 * search.ts: finds junctions by name or area, the way people in Ahmedabad type them.
 * Capitals, spaces and words like "char rasta" do not matter.
 */

/** Words that mean "junction": ignored, unless they are all the visitor typed. */
const JUNCTION_WORDS = /\b(char ?rasta|cross ?roads?|chokdi|circle|junction)\b/g

function simplify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
}

/** True if every typed word is in the junction's name or area. An empty query matches all. */
export function matchesSearch(junction: { name: string; area: string }, query: string): boolean {
  const text = simplify(`${junction.name} ${junction.area}`)
  const typed = simplify(query)
  const wanted = simplify(typed.replace(JUNCTION_WORDS, " ")) || typed
  // "prahladnagar" should also find "Prahlad Nagar"
  const textWithoutSpaces = text.replaceAll(" ", "")
  return wanted.split(" ").every((word) => textWithoutSpaces.includes(word))
}
