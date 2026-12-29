// Zero-dependency Lisp & WGSL syntax highlighter + transparent-textarea overlay sync.

const SPECIALS = new Set([
  'defun','defmacro','defprimitive','defkernel','defscene','let','let*','cond','if',
  'and','or','not','do','fn','quote','apply','vector','list','cons','head','tail',
  'second','third','length','reverse','equal?','eq?','integer?','string?','list?'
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

export function highlightLisp(src) {
  let out = '', i = 0, depth = 0, n = src.length
  while (i < n) {
    const ch = src[i]
    if (ch === ';') {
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
      else if (SPECIALS.has(tok)) out += '<span class="hl-k">' + esc(tok) + '</span>'
      else if (PRIMS.has(tok)) out += '<span class="hl-f">' + esc(tok) + '</span>'
      else out += esc(tok)
      i = j
    }
  }
  return {html: out + (src.endsWith('\n') ? ' ' : ''), balanced: depth === 0}
}

export function highlightWGSL(src) {
  return esc(src)
    .replace(/\b(fn|let|var|return|if|else|for|struct|const)\b/g, '<span class="hl-k">$1</span>')
    .replace(/\b(f32|u32|i32|bool|vec2f|vec3f|vec4f|mat2x2f|mat3x3f)\b/g, '<span class="hl-f">$1</span>')
    .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="hl-n">$1</span>')
    .replace(/\b(v[0-7])\b/g, '<span class="hl-s">$1</span>')
}

export function bindEditorOverlay(textarea, preCode, badgeEl, onChange) {
  const pre = preCode.parentElement
  function syncScroll() {
    pre.scrollTop = textarea.scrollTop
    pre.scrollLeft = textarea.scrollLeft
  }
  function scheduleScrollSync() {
    syncScroll()
    requestAnimationFrame(syncScroll)
  }
  function sync() {
    const {html, balanced} = highlightLisp(textarea.value)
    preCode.innerHTML = html
    syncScroll()
    if (badgeEl) {
      badgeEl.textContent = balanced ? '()' : '(!)'
      badgeEl.classList.toggle('warn', !balanced)
    }
  }
  textarea.addEventListener('scroll', syncScroll, {passive: true})
  textarea.addEventListener('focus', scheduleScrollSync)
  textarea.addEventListener('input', scheduleScrollSync)
  textarea.addEventListener('keyup', scheduleScrollSync)
  textarea.addEventListener('pointerup', scheduleScrollSync)
  document.addEventListener('selectionchange', () => {
    if (document.activeElement === textarea) scheduleScrollSync()
  })
  textarea.addEventListener('keydown', e => {
    if (e.key === 'Tab') {
      e.preventDefault()
      const s = textarea.selectionStart, end = textarea.selectionEnd
      textarea.setRangeText('  ', s, end, 'end')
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
        sync(); onChange()
      }
    }
  })
  return {sync}
}
