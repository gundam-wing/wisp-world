const { chromium } = require('playwright')
const assert = require('node:assert/strict')

async function smoke() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--enable-unsafe-swiftshader']
  })
  try {
    const page = await browser.newPage({viewport:{width:640,height:440}})
    await page.goto('http://127.0.0.1:8111/?webgl')
    await page.waitForFunction(() => !document.querySelector('section').inert && !document.querySelector('#apply').disabled)
    await page.click('#edit')
    await page.click("#pause")
    const status = () => page.locator('output').textContent()
    assert.match(await status(), /Running · relief 84/)
    const src = await page.inputValue('textarea')
    for (const [code, expected] of [
      [src.replace('(ridge "x")', '"raw-glsl"'), /Wrong type/],
      [src.replace('(ridge "x")', '(point 2 3)'), /Wrong type/],
      [src.replace('(ridge "x")', '(gpu-length (point "x" "t"))'), /Running/],
      [src.replace('35','300'), /integers/],
      [src.replace('(ridge "x")', '(vector "constructor" 1)'), /Wrong type/],
      [src.replace('(ridge "x")', '(add (add (ridge 1) (ridge 2)) (add (ridge 3) (ridge 4)))'), /complex/],
      [src.replace('42', '31'), /Running · relief 62/],
      ['(', /Check parentheses/],
      [src, /Running · relief 84/]
    ]) {
      await page.fill('textarea', code)
      await page.locator('#apply').evaluate(button => button.click())
      await page.waitForFunction(() => !document.querySelector('section').inert && !document.querySelector('#apply').disabled)
      assert.match(await status(), expected)
    }
    await page.selectOption("#file", "lisp/compiler.wisp")
    const compiler = await page.inputValue("textarea")
    await page.fill("textarea", compiler.replace("(relief) (tide)", "77 (tide)"))
    await page.locator("#apply").evaluate(button => button.click())
    await page.waitForFunction(() => !document.querySelector("#apply").disabled)
    assert.match(await status(), /Running · relief 77/)
    await page.selectOption("#file", "worlds/caldera.wisp")
    assert.equal(await page.inputValue("textarea"), src)
    await page.locator('#restart').evaluate(button => button.click())
    await page.waitForFunction(() => !document.querySelector('#apply').disabled)
    assert.match(await status(), /Running · relief 77/)
    assert.equal(await page.inputValue('textarea'), src)
    // Simulate an unresponsive worker without hanging a browser process.
    await page.route('**/worker.js', route => route.fulfill({
      contentType: 'application/javascript', body: 'self.onmessage = () => {}; self.postMessage({ready:true})'
    }), {times:1})
    await page.locator('#reset').evaluate(button => button.click())
    await page.waitForFunction(() => !document.querySelector('section').inert && !document.querySelector('#apply').disabled)
    assert.match(await status(), /timed out/)
    await page.locator('#reset').evaluate(button => button.click())
    await page.waitForFunction(() => !document.querySelector('section').inert && !document.querySelector('#apply').disabled)
    assert.match(await status(), /Running · relief 84/)
    // Capture actual frames rather than relying on a successful link alone.
    await page.setViewportSize({width:360,height:240})
    await page.click('#switch')
    await page.waitForFunction(() => document.querySelector('output').textContent.startsWith('Running'))
    assert.equal(await page.inputValue('#file'),'worlds/obsidian.wisp')
    const samples = await page.evaluate(async () => {
      const gl = document.querySelector('canvas').getContext('webgl2')
      const sample = () => new Promise(resolve => requestAnimationFrame(() => {
        const bytes = new Uint8Array(64*64*4)
        gl.readPixels(148,88,64,64,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
        resolve(Array.from(bytes.filter((_,i) => i%4===0)))
      }))
      const first = await sample(), second = await sample()
      return [new Set(first).size, first.filter((x,i) => Math.abs(x-second[i])>2).length]
    })
    assert.ok(samples[0]>30 && samples[1]>10, JSON.stringify(samples))
  } finally {
    await browser.close()
  }
}
smoke().catch(error => { console.error(error); process.exitCode = 1 })
