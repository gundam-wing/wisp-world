const {chromium} = require('playwright')
const assert = require('node:assert/strict')

async function smoke() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--disable-gpu-compositing',
           '--use-angle=swiftshader','--use-webgpu-adapter=swiftshader']
  })
  try {
    const page = await browser.newPage({viewport:{width:480,height:320}})
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    // Only the test grants readback access to the simulation buffers.
    await page.addInitScript(() => {
      const write = GPUQueue.prototype.writeBuffer
      GPUQueue.prototype.writeBuffer = function(buffer, offset, data, ...rest) {
        if (data instanceof Float32Array && data.length === 20)
          window.eye = Array.from(data.slice(8,13))
        return write.call(this,buffer,offset,data,...rest)
      }
      const create = GPUDevice.prototype.createBuffer
      window.storage = []
      GPUDevice.prototype.createBuffer = function(desc) {
        if (!(desc.usage & GPUBufferUsage.STORAGE)) return create.call(this,desc)
        window.device = this
        const buffer = create.call(this,{...desc,usage:desc.usage | GPUBufferUsage.COPY_SRC})
        storage.push(buffer)
        return buffer
      }
      window.steps = () => Number(document.querySelector('#mode').textContent.split(' · ')[1])
      window.sample = async () => {
        const src = storage[steps()%2]
        const dest = device.createBuffer({size:src.size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
        const encoder = device.createCommandEncoder()
        encoder.copyBufferToBuffer(src,0,dest,0,src.size)
        device.queue.submit([encoder.finish()])
        await dest.mapAsync(GPUMapMode.READ)
        const sums = [0,0,0,0]
        new Float32Array(dest.getMappedRange()).forEach((x,i) => sums[i%4]+=x)
        dest.destroy()
        return sums
      }
    })
    await page.goto('http://127.0.0.1:8111/')
    await page.waitForFunction(() => steps() >= 5)
    const click = id => page.locator(id).evaluate(el => el.click())
    await click('#pause')
    const before = await page.evaluate(() => sample())
    assert.ok(before.every(n => n>0 && n<=6144))
    assert.equal(await page.textContent('#view'),'2D')
    // Simulate touch events without movementX/Y, including a competing finger.
    await page.evaluate(() => {
      const c = document.querySelector('canvas')
      c.setPointerCapture = () => {}
      const finger = (pointerId,clientX,clientY) => ({pointerId,clientX,clientY})
      c.onpointerdown(finger(1,10,300))
      c.onpointerdown(finger(2,40,30))
      c.onpointermove(finger(2,120,50))
      c.onpointermove(finger(1,110,0))
      c.onlostpointercapture(finger(1))
      c.onpointermove(finger(1,0,0))
      delete c.setPointerCapture
    })
    await page.waitForFunction(() => Math.abs(eye[3]-.4)<.0001 && Math.abs(eye[4]-1.07)<.0001)
    await page.keyboard.down('KeyW')
    await page.waitForFunction(() => eye[1]>3.2)
    await page.keyboard.up('KeyW')
    const [x,y,z,yaw,pitch] = await page.evaluate(() => eye)
    assert.ok(Math.abs((y-3.1)/Math.hypot(x,z-10)-Math.tan(pitch))<.001)
    assert.ok(Math.abs(Math.atan2(x,10-z)-yaw)<.001)
    await click('#home')
    await click('#edit')
    const src = await page.inputValue('textarea')
    async function run(code) {
      await page.fill('textarea',code)
      await click('#apply')
      await page.waitForFunction(() => !document.querySelector('#apply').disabled)
      return page.textContent('output')
    }
    assert.match(await run(src+'\n(defun scene (p) (rgb 1 0 0))'),/Scene/)
    assert.match(await run(src+`
(defscene scene (p) (sphere (vec3 0 0 0) 0))
      (defun tide () 200)
      (defun material (p) (rgb (unitless (coord-x p)) (unitless (coord-y p)) (unitless (coord-z p))))`),/Running/)
    assert.match(await run(src+'\n(defscene scene (p) (cut (box p (vec3 2 2 2)) (sphere p 1)))'),/Running/)
    assert.match(await run(src+'\n(defscene scene (p) (smooth-union (vault p 4 "t") (drips p 4 "t") 1))'),/Running/)
    await click('#view')
    assert.equal(await page.textContent('#view'),'3D')
    assert.match(await run(src+'\n(defkernel weather (rgb 1 1 1))'),/Kernel/)
    assert.match(await run(src+'\n(defkernel weather 1)'),/Running/)
    assert.deepEqual(await page.evaluate(() => sample()),before)
    const age = await page.evaluate(() => steps())
    await click('#pause')
    await page.waitForFunction(n => steps() >= n+81,age,{timeout:60000})
    await click('#pause')
    assert.ok((await page.evaluate(() => sample()))[0]>before[0])
    await click('#seed')
    await page.waitForFunction(() => steps()===0)
    assert.deepEqual(await page.evaluate(() => sample()),[0,0,0,0])
    await page.evaluate(() => device.destroy())
    await page.waitForFunction(() => document.querySelector('#mode').textContent.includes('Device lost'))
    assert.match(await run(src), /Running/)
    await page.waitForFunction(() => steps() === 0)
    assert.deepEqual(errors,[])
  } finally {
    await browser.close()
  }
}
smoke().catch(error => { console.error(error); process.exitCode = 1 })
