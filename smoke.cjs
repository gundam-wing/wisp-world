const { chromium } = require('playwright')
const assert = require('node:assert/strict')

async function smoke() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--disable-gpu-compositing','--use-angle=swiftshader','--use-webgpu-adapter=swiftshader']
  })
  try {
    const page = await browser.newPage({viewport:{width:360,height:240}})
    await page.goto('http://127.0.0.1:8111/')
    await page.waitForFunction(() => !document.querySelector('section').inert && !document.querySelector('#apply').disabled)
    await page.click('#edit')
    await page.click("#pause")
    const status = () => page.locator('output').textContent()
    assert.match(await status(), /Running · relief 84/)
    const src = await page.inputValue('textarea')
    for (const [code, expected] of [
      [src.replace('(ridge "x")', '"raw-shader"'), /Wrong type/],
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
    await page.click("#switch")
    await page.waitForFunction(() => document.querySelector("#mode").textContent.startsWith("WebGPU · "))
    assert.equal(await page.inputValue("#file"),"worlds/obsidian.wisp")
    // SwiftShader presents asynchronously. Wait for two distinct frames,
    // sampling the canvas itself so the changing counter cannot pass the test.
    await page.waitForFunction(() => {
      const ctx = document.querySelector('canvas').getContext('2d')
      const pixels = ctx.getImageData(100,40,160,140).data
      const red = pixels.filter((_,i) => i%4===0)
      if (new Set(red).size < 30) return false
      window.firstFrame ??= red
      return red.filter((x,i) => Math.abs(x-firstFrame[i]) > 2).length > 100
    }, null, {timeout:60000})
  } finally {
    await browser.close()
  }
}
smoke().catch(error => { console.error(error); process.exitCode = 1 })
