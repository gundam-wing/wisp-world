// Shareable URL state (#s=...) via native CompressionStream + CSP-safe PNG Capture.

function toBase64Url(bytes) {
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(str) {
  const pad = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4)
  const bin = atob(pad)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function compressText(text) {
  const bytes = new TextEncoder().encode(text)
  if (typeof CompressionStream === 'undefined') return 'r.' + toBase64Url(bytes)
  const cs = new CompressionStream('deflate-raw')
  const w = cs.writable.getWriter()
  w.write(bytes); w.close()
  const buf = new Uint8Array(await new Response(cs.readable).arrayBuffer())
  return 'z.' + toBase64Url(buf)
}

async function decompressText(encoded) {
  if (encoded.startsWith('r.')) return new TextDecoder().decode(fromBase64Url(encoded.slice(2)))
  if (!encoded.startsWith('z.') || typeof DecompressionStream === 'undefined') return null
  const ds = new DecompressionStream('deflate-raw')
  const w = ds.writable.getWriter()
  w.write(fromBase64Url(encoded.slice(2))); w.close()
  return new TextDecoder().decode(await new Response(ds.readable).arrayBuffer())
}

export async function encodeShareHash(state) {
  const payload = await compressText(JSON.stringify(state))
  return '#s=' + payload
}

export async function decodeShareHash() {
  if (!location.hash.startsWith('#s=')) return null
  try {
    const raw = await decompressText(location.hash.slice(3))
    if (!raw || raw.length > 32768) return null
    const data = JSON.parse(raw)
    if (!data || typeof data !== 'object') return null
    if (data.d && typeof data.d === 'object') {
      for (const [k, v] of Object.entries(data.d)) {
        if (typeof v !== 'string' || v.length > 8192 || v.includes('\0')) delete data.d[k]
      }
    }
    return data
  } catch { return null }
}

export function triggerPngDownload(dataUrl, worldId, seed) {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = `wisp-world-${worldId}-s${seed}.png`
  document.body.appendChild(a)
  a.click()
  a.remove()
}
