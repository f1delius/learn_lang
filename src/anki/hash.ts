/** SHA-256 of the raw file bytes, hex-encoded. Used as a deck's `sourceHash`
 * so re-importing the same file updates in place instead of duplicating. */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  // `.slice()` gives a fresh ArrayBuffer-backed copy — `digest` rejects the
  // possibly-SharedArrayBuffer-backed view that callers may hand us.
  const digest = await crypto.subtle.digest('SHA-256', bytes.slice())
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
