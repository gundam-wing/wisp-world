// Zero-dependency Lisp & WGSL syntax highlighter, S-expression cursor analyzer,
// error-line highlighter, and transparent-textarea overlay sync.

const SPECIALS = new Set([
  'defun','defmacro','defprimitive','defkernel','defscene','let','let*','cond','if',
  'and','or','not','do','fn','quote','apply','vector','list','cons','head','tail',
  'second','third','length','reverse','equal?','eq?','integer?','string?','list?'
])

const UNITS = new Set([
  'm','rad','deg','turns','sec','pct','ratio','freq','rad/m','rate','rad/s','count','unitless'
])

const PRIMS = new Set([
  'add','sub','mul','div','sin','cos','gpu-abs','fract','gpu-floor','gpu-min','gpu-max',
  'mix','exp','clamp','smoothstep','bell','ridge','noise','point','gpu-length','dot',
  'rgb','blend','vec3','translate','rotate-x','rotate-y','rotate-z','twist','bend',
  'polar-repeat','repeat','mirror-fold','plane-fold','octa-fold','icosa-fold','twist-fold',
  'sphere','box','torus','octahedron','capsule','gyroid','schwarz-p','kifs','menger',
  'apollonian','poincare','hopf','kleinian','union','cut','intersect','smooth-union',
  'smooth-cut','smooth-intersect','chamfer-union','stairs-union','shell','pipe',
  'round-sdf','relax-sdf','coord-x','coord-y','coord-z','gyroid-noise','fbm3','voronoi3',
  'vault','drips','wave','turbulence','pulse','union-all','with-shift','with-spin-y',
  'with-twist','with-smooth'
])

const esc = s => s.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))

export function highlightLisp(src, errorLine = 0) {
  let out = '', i = 0, depth = 0, n = src.length, line = 1
  const openLine = () => { if (errorLine > 0 && line === errorLine) out += '<span class="hl-err-line">' }
  const closeLine = () => { if (errorLine > 0 && line === errorLine) out += '</span>' }
  openLine()
  while (i < n) {
    const ch = src[i]
    if (ch === '\n') {
      closeLine()
      out += '\n'
      line++
      openLine()
      i++
    } else if (ch === ';') {
      let j = i
      while (j < n && src[j] !== '\n') j++
      out += '<span class="hl-c">' + esc(src.slice(i, j)) + '</span>'
      i = j
    } else if (ch === '"') {
      let j = i + 1
      while (j < n && src[j] !== '"' && src[j] !== '\n') j++
      if (j < n && src[j] === '"') j++
      out += '<span class="hl-s">' + esc(src.slice(i, j)) + '</span>'
      i = j
    } else if (ch === '(') {
      const cls = 'hl-p' + (depth % 4)
      depth++
      out += '<span class="' + cls + '">(</span>'
      i++
    } else if (ch === ')') {
      depth = Math.max(0, depth - 1)
      const cls = 'hl-p' + (depth % 4)
      out += '<span class="' + cls + '">)</span>'
      i++
    } else if (ch === "'") {
      out += '<span class="hl-k">&#39;</span>'
      i++
    } else if (/\s/.test(ch)) {
      out += ch
      i++
    } else {
      let j = i
      while (j < n && !/[\s();"']/.test(src[j])) j++
      if (j === i) j++
      const tok = src.slice(i, j)
      if (/^\d+$/.test(tok)) out += '<span class="hl-n">' + tok + '</span>'
      else if (UNITS.has(tok)) out += '<span class="hl-u">' + esc(tok) + '</span>'
      else if (SPECIALS.has(tok)) out += '<span class="hl-k">' + esc(tok) + '</span>'
      else if (PRIMS.has(tok)) out += '<span class="hl-f">' + esc(tok) + '</span>'
      else out += esc(tok)
      i = j
    }
  }
  closeLine()
  return {html: out + (src.endsWith('\n') ? ' ' : ''), balanced: depth === 0}
}

export function highlightWGSL(src) {
  return esc(src)
    .replace(/\b(fn|let|var|return|if|else|for|struct|const)\b/g, '<span class="hl-k">$1</span>')
    .replace(/\b(f32|u32|i32|bool|vec2f|vec3f|vec4f|mat2x2f|mat3x3f)\b/g, '<span class="hl-f">$1</span>')
    .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="hl-n">$1</span>')
    .replace(/\b(v[0-7])\b/g, '<span class="hl-s">$1</span>')
}

// Find the innermost S-expression call around cursorPos, plus active 1-based arg index.
export function findCallContext(src, cursorPos) {
  const limit = Math.max(0, Math.min(src.length, cursorPos))
  const stack = []
  let i = 0
  while (i < limit) {
    const ch = src[i]
    if (ch === ';') {
      while (i < limit && src[i] !== '\n') i++
    } else if (ch === '"') {
      const top = stack[stack.length - 1]
      if (top) top.items++
      i++
      while (i < limit && src[i] !== '"' && src[i] !== '\n') i++
      if (i < limit && src[i] === '"') i++
    } else if (ch === '(') {
      const parent = stack[stack.length - 1]
      if (parent) parent.items++
      stack.push({name: null, second: null, items: 0, start: i})
      i++
    } else if (ch === ')') {
      stack.pop()
      i++
    } else if (/\s/.test(ch) || ch === "'" || ch === '`' || ch === ',') {
      i++
    } else {
      let j = i
      while (j < src.length && !/[\s();"']/.test(src[j])) j++
      const tok = src.slice(i, j)
      const top = stack[stack.length - 1]
      if (top) {
        if (top.items === 0) top.name = tok
        else if (top.items === 1) top.second = tok
        top.items++
      }
      if (j >= limit) {
        // Cursor is inside or at end of this token
        if (top && top.items === 1) {
          return {name: tok, argIndex: 0, depth: stack.length}
        }
        break
      }
      i = j
    }
  }
  if (!stack.length) return null
  const top = stack[stack.length - 1]
  // Recognize (defun <control-name> () ...) so cursor inside control defs shows control docs
  if ((top.name === 'defun' || top.name === 'defscene' || top.name === 'defkernel') && top.second) {
    return {name: top.second, argIndex: 0, depth: stack.length, isDef: true}
  }
  if (!top.name) return null
  // Count whether cursor is past whitespace starting the next arg
  const afterSpace = limit > 0 && /\s/.test(src[limit - 1])
  const argIndex = Math.max(0, afterSpace ? top.items : top.items - 1)
  return {name: top.name, argIndex, depth: stack.length}
}

// Locate the 1-indexed offending line in a world buffer from a structured diagnostic or error message.
export function findErrorLine(src, diagnostic, message = '') {
  if (!src) return 0
  const lines = src.split('\n')
  const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (diagnostic?.channel) {
    const chRe = new RegExp(`\\(\\s*(?:defun|defscene|defkernel)\\s+${escapeRe(diagnostic.channel)}\\b`)
    let startIdx = -1
    for (let i = 0; i < lines.length; i++) {
      if (chRe.test(lines[i])) { startIdx = i; break }
    }
    if (startIdx >= 0) {
      // Find extent of this top-level definition by tracking parens
      let depth = 0, endIdx = startIdx
      for (let i = startIdx; i < lines.length; i++) {
        const clean = lines[i].replace(/;.*$/, '').replace(/"[^"]*"/g, '""')
        for (const ch of clean) {
          if (ch === '(') depth++
          else if (ch === ')') depth--
        }
        endIdx = i
        if (depth <= 0) break
      }
      if (diagnostic.op && diagnostic.op !== diagnostic.channel) {
        const opRe = new RegExp(`\\(\\s*${escapeRe(diagnostic.op)}(?:[\\s)]|$)`)
        for (let i = startIdx; i <= endIdx; i++) {
          if (opRe.test(lines[i].replace(/;.*$/, ''))) return i + 1
        }
      }
      return startIdx + 1
    }
  }
  // Fallback: control validation error "Control <group>[i] (<lisp-name>) ..."
  const ctrlMatch = message.match(/Control\s+\w+\[\d+\]\s+\(([a-z0-9-]+)\)/i)
  if (ctrlMatch) {
    const re = new RegExp(`\\(\\s*defun\\s+${escapeRe(ctrlMatch[1])}\\b`)
    for (let i = 0; i < lines.length; i++) if (re.test(lines[i])) return i + 1
  }
  // Fallback: Wisp unknown symbol error "(ERROR UNBOUND-VARIABLE FOO)" or similar
  const symMatch = message.match(/\(ERROR\s+[A-Z0-9-]+\s+([A-Z0-9_?/-]+)\)/)
  if (symMatch) {
    const sym = symMatch[1].toLowerCase()
    const re = new RegExp(`(^|[\\s(])${escapeRe(sym)}(?=[\\s)]|$)`, 'i')
    for (let i = 0; i < lines.length; i++) {
      if (re.test(lines[i].replace(/;.*$/, ''))) return i + 1
    }
  }
  return 0
}

export function bindEditorOverlay(textarea, preCode, badgeEl, onChange, onCursor) {
  const pre = preCode.parentElement
  let errorLine = 0

  function syncScroll() {
    pre.scrollTop = textarea.scrollTop
    pre.scrollLeft = textarea.scrollLeft
  }
  function scheduleScrollSync() {
    syncScroll()
    requestAnimationFrame(syncScroll)
  }
  function emitCursor() {
    if (!onCursor) return
    onCursor(findCallContext(textarea.value, textarea.selectionStart))
  }
  function sync() {
    const {html, balanced} = highlightLisp(textarea.value, errorLine)
    preCode.innerHTML = html
    syncScroll()
    if (badgeEl) {
      badgeEl.textContent = balanced ? '()' : '(!)'
      badgeEl.classList.toggle('warn', !balanced)
    }
    emitCursor()
  }
  function setErrorLine(line) {
    errorLine = line || 0
    sync()
    if (errorLine > 0) {
      const lineHeight = parseFloat(getComputedStyle(textarea).lineHeight) || 19
      const targetTop = Math.max(0, (errorLine - 3) * lineHeight)
      textarea.scrollTop = targetTop
      syncScroll()
    }
  }
  function insertAtCursor(snippet) {
    const s = textarea.selectionStart ?? textarea.value.length
    const e = textarea.selectionEnd ?? s
    textarea.focus()
    textarea.setRangeText(snippet, s, e, 'end')
    errorLine = 0
    sync()
    onChange()
  }

  textarea.addEventListener('scroll', syncScroll, {passive: true})
  textarea.addEventListener('focus', () => { scheduleScrollSync(); emitCursor() })
  textarea.addEventListener('input', () => { errorLine = 0; scheduleScrollSync() })
  textarea.addEventListener('keyup', () => { scheduleScrollSync(); emitCursor() })
  textarea.addEventListener('pointerup', () => { scheduleScrollSync(); emitCursor() })
  document.addEventListener('selectionchange', () => {
    if (document.activeElement === textarea) { scheduleScrollSync(); emitCursor() }
  })
  textarea.addEventListener('keydown', e => {
    if (e.key === 'Tab') {
      e.preventDefault()
      const s = textarea.selectionStart, end = textarea.selectionEnd
      textarea.setRangeText('  ', s, end, 'end')
      errorLine = 0
      sync(); onChange()
    } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      const pos = textarea.selectionStart, val = textarea.value
      let a = pos, b = pos
      while (a > 0 && /\d/.test(val[a - 1])) a--
      while (b < val.length && /\d/.test(val[b])) b++
      if (b > a) {
        e.preventDefault()
        const cur = parseInt(val.slice(a, b), 10)
        const step = e.shiftKey ? 10 : 1
        const next = Math.max(0, Math.min(10000, cur + (e.key === 'ArrowUp' ? step : -step)))
        const rep = String(next)
        textarea.setRangeText(rep, a, b, 'select')
        errorLine = 0
        sync(); onChange()
      }
    }
  })
  return {sync, setErrorLine, clearErrorLine: () => setErrorLine(0), insertAtCursor}
}
