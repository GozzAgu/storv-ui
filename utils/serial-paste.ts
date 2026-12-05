/** Splits pasted text into serial numbers: one per line, or separated by commas or tabs. */
export function splitPastedSerials(text: string): string[] {
  return text
    .split(/[\r\n,\t]+/)
    .map((part) => part.trim())
    .filter(Boolean)
}
