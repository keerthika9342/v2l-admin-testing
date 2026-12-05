/** Pulls a human-readable message out of any DRF error response shape. */
export function extractError(e: any, fallback: string): string {
  const data = e?.response?.data
  if (!data) return e?.message ? `${fallback}: ${e.message}` : fallback
  if (typeof data === 'string') return data
  if (data.detail) return data.detail
  // field-level validation errors: { field: ["message"] }
  for (const key of Object.keys(data)) {
    const val = data[key]
    if (Array.isArray(val) && val.length) return `${key}: ${val[0]}`
    if (typeof val === 'string') return `${key}: ${val}`
  }
  return fallback
}

/**
 * Same as extractError, but for requests made with `responseType: 'blob'`
 * (file downloads). Axios wraps EVERY response body as a Blob when that
 * option is set — including error responses — so a plain JSON error like
 * {"detail": "..."} arrives as an opaque Blob instead of a parsed object.
 * Without this, any error on a blob/download request always shows a
 * generic fallback message no matter what the server actually said.
 * This reads the Blob as text first, then tries to parse it as JSON.
 */
export async function extractBlobError(e: any, fallback: string): Promise<string> {
  const data = e?.response?.data
  if (data instanceof Blob) {
    try {
      const text = await data.text()
      try {
        const json = JSON.parse(text)
        return json.detail || text || fallback
      } catch {
        return text || fallback
      }
    } catch {
      return fallback
    }
  }
  return extractError(e, fallback)
}
