const { chromium } = require('playwright')
const assert = require('node:assert/strict')

async function smoke() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--enable-unsafe-swiftshader']
  })
  try {
    const page = await browser.newPage({viewport:{width:720,height:480}})
    await page.goto('http://127.0.0.1:8111/')
    await page.waitForFunction(() => document.querySelector('output').textContent)
    await page.click('#edit')
    const status = () => page.locator('output').textContent()
    assert.match(await status(), /Running · relief 84/)
    const src = await page.inputValue('textarea')
    for (const [code, expected] of [
      [src.replace('ridge(x)', 'bad(x)'), /bad/i],
      [src.replace('42', '31'), /Running · relief 62/],
      ['(', /Check parentheses/],
      [src, /Running · relief 84/]
    ]) {
      await page.fill('textarea', code)
      await page.click('#apply')
      assert.match(await status(), expected)
    }
  } finally {
    await browser.close()
  }
}
smoke().catch(error => { console.error(error); process.exitCode = 1 })
