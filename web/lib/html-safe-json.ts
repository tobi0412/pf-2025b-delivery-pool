/**
 * Escapes JSON for embedding in a script element (react-doctor/unsafe-json-in-html).
 * JSON.stringify alone does not escape `<`, `>`, or `&`, which can break out of `<script>`.
 */
export function htmlSafeJsonStringify(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
}
