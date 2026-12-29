// The host owns dispatch, storage and entry points. Wisp supplies expressions only.
export async function webgpu(canvas, templates, lost) {
  const {sceneTemplate, sim2dCode, postCode} = typeof templates === 'string'
    ? {sceneTemplate: templates, sim2dCode: '', postCode: ''}
    : templates
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) throw Error('No WebGPU adapter')
  const device = await adapter.requestDevice()
  const software = Boolean(adapter.info?.isFallbackAdapter ?? adapter.isFallbackAdapter)
  const context = canvas.getContext(software ? '2d' : 'webgpu')
  const format = software ? 'rgba8unorm' : navigator.gpu.getPreferredCanvasFormat()
  if (!software) context.configure({device, format, alphaMode: 'opaque'})

  let dead = false
  function notifyLost(msg) {
    if (dead) return
    dead = true
    lost(msg || 'Device lost')
  }
  device.lost.then(info => notifyLost(info.message || info.reason))
  device.addEventListener?.('uncapturederror', e => {
    if (!dead) console.error('WebGPU error:', e.error?.message)
  })

  // Group 0: EXACT 80-byte Frame uniform + 1024x6 ping-pong storage buffers (gpu-smoke.cjs contract!)
  const uniforms = device.createBuffer({size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST})
  const cells = [0, 1].map(() => device.createBuffer({
    size: 1024 * 6 * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
  }))
  // Extended controls uniform (96 bytes = 24 floats — never length 20!)
  const extUniforms = device.createBuffer({size: 96, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST})
  // Post-processing uniform (32 bytes = 8 floats)
  const postUniforms = device.createBuffer({size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST})

  // Ping-pong rgba16float 2D field textures (no STORAGE buffer allocated -> preserves window.storage!)
  const fieldSize = software ? 64 : 128
  const fieldUsage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT
  const fieldTex = [0, 1].map(() => device.createTexture({size: [fieldSize, fieldSize], format: 'rgba16float', usage: fieldUsage}))
  const fieldViews = fieldTex.map(t => t.createView())
  const linearClamp = device.createSampler({magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge'})
  const linearRepeat = device.createSampler({magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat'})

  const {COMPUTE, FRAGMENT} = GPUShaderStage
  const simLayout = device.createBindGroupLayout({entries: [
    {binding: 0, visibility: COMPUTE | FRAGMENT, buffer: {type: 'uniform'}},
    {binding: 1, visibility: COMPUTE | FRAGMENT, buffer: {type: 'read-only-storage'}},
    {binding: 2, visibility: COMPUTE, buffer: {type: 'storage'}}
  ]})
  const renderExtLayout = device.createBindGroupLayout({entries: [
    {binding: 0, visibility: FRAGMENT, texture: {sampleType: 'float'}},
    {binding: 1, visibility: FRAGMENT, sampler: {type: 'filtering'}},
    {binding: 2, visibility: FRAGMENT, buffer: {type: 'uniform'}}
  ]})
  const computePipelineLayout = device.createPipelineLayout({bindGroupLayouts: [simLayout]})
  const renderPipelineLayout = device.createPipelineLayout({bindGroupLayouts: [simLayout, renderExtLayout]})

  const simGroups = cells.map((input, i) => device.createBindGroup({
    layout: simLayout,
    entries: [uniforms, input, cells[1 - i]].map((buffer, binding) => ({binding, resource: {buffer}}))
  }))
  const renderExtGroups = fieldViews.map(view => device.createBindGroup({
    layout: renderExtLayout,
    entries: [
      {binding: 0, resource: view},
      {binding: 1, resource: linearRepeat},
      {binding: 2, resource: {buffer: extUniforms}}
    ]
  }))

  // Static 2D Physics / Artificial Life Compute Pipeline (compiled ONCE)
  const fieldComputeLayout = device.createBindGroupLayout({entries: [
    {binding: 0, visibility: COMPUTE, buffer: {type: 'uniform'}},
    {binding: 1, visibility: COMPUTE, buffer: {type: 'uniform'}},
    {binding: 2, visibility: COMPUTE, texture: {sampleType: 'float'}},
    {binding: 3, visibility: COMPUTE, storageTexture: {access: 'write-only', format: 'rgba16float'}}
  ]})
  const sim2dMod = device.createShaderModule({code: sim2dCode})
  const sim2dPipe = await device.createComputePipelineAsync({
    layout: device.createPipelineLayout({bindGroupLayouts: [fieldComputeLayout]}),
    compute: {module: sim2dMod, entryPoint: 'step2d'}
  })
  const fieldComputeGroups = [0, 1].map(i => device.createBindGroup({
    layout: fieldComputeLayout,
    entries: [
      {binding: 0, resource: {buffer: uniforms}},
      {binding: 1, resource: {buffer: extUniforms}},
      {binding: 2, resource: fieldViews[i]},
      {binding: 3, resource: fieldViews[1 - i]}
    ]
  }))

  // Static HDR Post-Processing Pipelines: Dual Kawase Bloom + Minimal AgX + IGN Dither (compiled ONCE)
  const postMod = device.createShaderModule({code: postCode})
  const bloomLayout = device.createBindGroupLayout({entries: [
    {binding: 0, visibility: FRAGMENT, buffer: {type: 'uniform'}},
    {binding: 1, visibility: FRAGMENT, texture: {sampleType: 'float'}},
    {binding: 2, visibility: FRAGMENT, sampler: {type: 'filtering'}}
  ]})
  const compositeLayout = device.createBindGroupLayout({entries: [
    {binding: 0, visibility: FRAGMENT, buffer: {type: 'uniform'}},
    {binding: 1, visibility: FRAGMENT, texture: {sampleType: 'float'}},
    {binding: 2, visibility: FRAGMENT, sampler: {type: 'filtering'}},
    {binding: 3, visibility: FRAGMENT, texture: {sampleType: 'float'}}
  ]})
  const bloomPipeLayout = device.createPipelineLayout({bindGroupLayouts: [bloomLayout]})
  const compositePipeLayout = device.createPipelineLayout({bindGroupLayouts: [compositeLayout]})
  const [bloomPrefilterPipe, bloomDownPipe, bloomUpPipe, compositePipe] = await Promise.all([
    device.createRenderPipelineAsync({
      layout: bloomPipeLayout, vertex: {module: postMod, entryPoint: 'vsPost'},
      fragment: {module: postMod, entryPoint: 'bloomPrefilter', targets: [{format: 'rgba16float'}]}
    }),
    device.createRenderPipelineAsync({
      layout: bloomPipeLayout, vertex: {module: postMod, entryPoint: 'vsPost'},
      fragment: {module: postMod, entryPoint: 'bloomDown', targets: [{format: 'rgba16float'}]}
    }),
    device.createRenderPipelineAsync({
      layout: bloomPipeLayout, vertex: {module: postMod, entryPoint: 'vsPost'},
      fragment: {module: postMod, entryPoint: 'bloomUp', targets: [{
        format: 'rgba16float',
        blend: {
          color: {srcFactor: 'constant', dstFactor: 'one-minus-constant', operation: 'add'},
          alpha: {srcFactor: 'one', dstFactor: 'zero', operation: 'add'}
        }
      }]}
    }),
    device.createRenderPipelineAsync({
      layout: compositePipeLayout, vertex: {module: postMod, entryPoint: 'vsPost'},
      fragment: {module: postMod, entryPoint: 'composite', targets: [{format}]}
    })
  ])

  let current, assembledWGSL = ''
  let index = 0, fIdx = 0, age = 0, simTick = 0, frameCount = 0
  let previousSeed, previousSimMode, lastStep = -1, lastFieldStep = -1
  let target, staging, pending = false
  let hdrTex, hdrView, bloomTex, bloomViews = [], prefilterGroup, bloomMipGroups = [], compositeGroup
  let hdrW = 0, hdrH = 0, mipCount = 0
  let captureQueue = []

  function ensureRenderTargets(w, h) {
    if (hdrW === w && hdrH === h) return
    hdrTex?.destroy()
    bloomTex?.destroy()
    hdrW = w; hdrH = h
    hdrTex = device.createTexture({
      size: [w, h], format: 'rgba16float',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING
    })
    hdrView = hdrTex.createView()
    const bw = Math.max(1, Math.ceil(w / 2)), bh = Math.max(1, Math.ceil(h / 2))
    mipCount = Math.max(1, Math.min(software ? 3 : 5, Math.floor(Math.log2(Math.max(1, Math.min(bw, bh)))) + 1))
    bloomTex = device.createTexture({
      size: [bw, bh], mipLevelCount: mipCount, format: 'rgba16float',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING
    })
    bloomViews = Array.from({length: mipCount}, (_, m) => bloomTex.createView({baseMipLevel: m, mipLevelCount: 1}))
    prefilterGroup = device.createBindGroup({
      layout: bloomLayout,
      entries: [
        {binding: 0, resource: {buffer: postUniforms}},
        {binding: 1, resource: hdrView},
        {binding: 2, resource: linearClamp}
      ]
    })
    bloomMipGroups = bloomViews.map(view => device.createBindGroup({
      layout: bloomLayout,
      entries: [
        {binding: 0, resource: {buffer: postUniforms}},
        {binding: 1, resource: view},
        {binding: 2, resource: linearClamp}
      ]
    }))
    compositeGroup = device.createBindGroup({
      layout: compositeLayout,
      entries: [
        {binding: 0, resource: {buffer: postUniforms}},
        {binding: 1, resource: hdrView},
        {binding: 2, resource: linearClamp},
        {binding: 3, resource: bloomViews[0]}
      ]
    })
  }

  function toBody(s) { return s.startsWith('let ') ? s : 'return ' + s + ';' }

  async function install({terrain, sky, kernel, scene, environment, controls, relief, tide}) {
    const [WEATHER, EROSION, GROWTH, ADAPTATION] = kernel.map(toBody)
    const [SHAPE, MATERIAL, SUN_DIR, SUN_POWER] = scene.map(toBody)
    const expressions = {
      SHAPE, MATERIAL, SUN_DIR, SUN_POWER,
      EXPRESSION: toBody(terrain), SKY_COLOR: toBody(sky),
      WEATHER, EROSION, GROWTH, ADAPTATION
    }
    const code = sceneTemplate.replace(
      /SHAPE|MATERIAL|SUN_DIR|SUN_POWER|EXPRESSION|SKY_COLOR|WEATHER|EROSION|GROWTH|ADAPTATION/g,
      key => expressions[key]
    )
    device.pushErrorScope('validation')
    const module = device.createShaderModule({code})
    const info = await module.getCompilationInfo()
    const error = info.messages.find(m => m.type === 'error')
    if (error) {
      await device.popErrorScope().catch(() => null)
      throw Error('WGSL line ' + error.lineNum + ' · ' + error.message)
    }
    const [compute, render] = await Promise.all([
      device.createComputePipelineAsync({layout: computePipelineLayout, compute: {module, entryPoint: 'evolve'}}),
      device.createRenderPipelineAsync({
        layout: renderPipelineLayout,
        vertex: {module, entryPoint: 'vertex'},
        fragment: {module, entryPoint: 'fragment', targets: [{format: 'rgba16float'}]}
      })
    ])
    const valErr = await device.popErrorScope().catch(() => null)
    if (valErr) throw Error(valErr.message)
    assembledWGSL = code
    const ctrl = controls || {
      material: [0.48, 0, 0.38, 0, 0, 0],
      atmosphere: [0, 0.45, 0.55, 0.60, 0, 1.0],
      sim2d: [0, 1, 0, 0]
    }
    current = {compute, render, relief, tide, environment, controls: ctrl}
  }

  function clearFieldTextures(encoder) {
    for (const view of fieldViews) {
      const p = encoder.beginRenderPass({colorAttachments: [{view, loadOp: 'clear', storeOp: 'store', clearValue: {r: 0, g: 0, b: 0, a: 0}}]})
      p.end()
    }
    simTick = 0; fIdx = 0; lastFieldStep = -1
  }

  function draw(w, h, t, offset, seed, paused, camera, overrides = null, stepOnce = false) {
    if (!current || pending || dead || w < 1 || h < 1) return age
    ensureRenderTargets(w, h)
    if (software && (target?.width !== w || target.height !== h)) {
      target?.destroy()
      staging?.destroy()
      target = device.createTexture({size: [w, h], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC})
      staging = device.createBuffer({size: Math.ceil(w / 64) * 256 * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ})
    }
    const relief = overrides?.relief ?? current.relief
    const tide = overrides?.tide ?? current.tide
    const env = [
      overrides?.ground ?? current.environment[0],
      overrides?.metalness ?? current.environment[1],
      overrides?.skyHaze ?? current.environment[2],
      overrides?.impactRings ?? current.environment[3]
    ]
    const mat = current.controls.material
    const atm = current.controls.atmosphere
    const s2 = current.controls.sim2d
    const simMode = overrides?.simMode ?? s2[0]
    const iridescence = overrides?.iridescence ?? mat[1]
    const exposure = overrides?.exposure ?? atm[5]
    const godRays = overrides?.godRays ?? atm[2]
    const curvature = overrides?.curvature ?? atm[4]
    const fogDensity = overrides?.fogDensity ?? atm[1]

    const encoder = device.createCommandEncoder()
    if (previousSeed !== seed) {
      for (const buffer of cells) encoder.clearBuffer(buffer)
      clearFieldTextures(encoder)
      previousSeed = seed
      previousSimMode = simMode
      age = index = 0
      lastStep = -1
    } else if (previousSimMode !== simMode) {
      clearFieldTextures(encoder)
      previousSimMode = simMode
    }

    // EXACT 20-float write for gpu-smoke.cjs compatibility
    device.queue.writeBuffer(uniforms, 0, new Float32Array([
      w, h, t, offset, seed, relief / 100, tide / 100, age,
      ...camera.position, camera.yaw, camera.pitch, Number(camera.enabled), 0, 0,
      ...env
    ]))

    const dtField = lastFieldStep < 0 ? 1 / 60 : Math.min(0.05, Math.max(0.008, t - lastFieldStep))
    device.queue.writeBuffer(extUniforms, 0, new Float32Array([
      mat[0], iridescence, mat[2], mat[3],
      mat[4], mat[5], simMode, s2[2],
      atm[0], fogDensity, godRays, atm[3],
      curvature, exposure, s2[3], software ? 1 : 0,
      simTick, dtField, fieldSize, 0,
      0, 0, 0, 0
    ]))

    if (!paused) frameCount = (frameCount + 1) % 64
    const bloomIntensity = camera.enabled ? (0.18 + 0.16 * env[1] + 0.18 * mat[3] + 0.14 * s2[3]) : 0.0
    device.queue.writeBuffer(postUniforms, 0, new Float32Array([
      0.92, 0.55, bloomIntensity, exposure * (0.95 + 0.15 * env[1]),
      0.34 + 0.22 * env[1], camera.enabled ? 0.0028 : 0.0, camera.enabled ? 0 : 1, frameCount
    ]))

    // Pass 1: 1D Ecosystem Compute (20 Hz or single-step)
    if (stepOnce || (!paused && t - lastStep >= 1 / 20)) {
      const step = encoder.beginComputePass()
      step.setPipeline(current.compute)
      step.setBindGroup(0, simGroups[index])
      step.dispatchWorkgroups(16, 6)
      step.end()
      index = 1 - index
      age++
      lastStep = t
    }

    // Pass 2: 2D GPU Physics / Artificial Life Compute (ping-pong rgba16float textures)
    if (camera.enabled && (stepOnce || (!paused && (simTick < 2 || t - lastFieldStep >= (software ? 1 / 20 : 1 / 60))))) {
      const substeps = Math.min(software ? 2 : 6, Math.max(1, Math.round(s2[1])))
      const groups = fieldSize / 8
      for (let s = 0; s < substeps; s++) {
        const cpass = encoder.beginComputePass()
        cpass.setPipeline(sim2dPipe)
        cpass.setBindGroup(0, fieldComputeGroups[fIdx])
        cpass.dispatchWorkgroups(groups, groups)
        cpass.end()
        fIdx = 1 - fIdx
        simTick++
      }
      lastFieldStep = t
    }

    // Pass 3: Main Scene -> Linear HDR rgba16float
    const scenePass = encoder.beginRenderPass({colorAttachments: [{view: hdrView, loadOp: 'clear', storeOp: 'store'}]})
    scenePass.setPipeline(current.render)
    scenePass.setBindGroup(0, simGroups[index])
    scenePass.setBindGroup(1, renderExtGroups[fIdx])
    scenePass.draw(3)
    scenePass.end()

    // Passes 4..N: Dual Kawase Bloom (3D mode only)
    if (camera.enabled && bloomIntensity > 0.001) {
      const pre = encoder.beginRenderPass({colorAttachments: [{view: bloomViews[0], loadOp: 'clear', storeOp: 'store'}]})
      pre.setPipeline(bloomPrefilterPipe)
      pre.setBindGroup(0, prefilterGroup)
      pre.draw(3)
      pre.end()
      for (let m = 1; m < mipCount; m++) {
        const down = encoder.beginRenderPass({colorAttachments: [{view: bloomViews[m], loadOp: 'clear', storeOp: 'store'}]})
        down.setPipeline(bloomDownPipe)
        down.setBindGroup(0, bloomMipGroups[m - 1])
        down.draw(3)
        down.end()
      }
      for (let m = mipCount - 1; m >= 1; m--) {
        const up = encoder.beginRenderPass({colorAttachments: [{view: bloomViews[m - 1], loadOp: 'load', storeOp: 'store'}]})
        up.setPipeline(bloomUpPipe)
        up.setBlendConstant({r: 0.65, g: 0.65, b: 0.65, a: 1})
        up.setBindGroup(0, bloomMipGroups[m])
        up.draw(3)
        up.end()
      }
    }

    // Final Pass: Composite + Minimal AgX + TPDF IGN Dither -> Swapchain or Software Target
    let outView
    if (software) {
      outView = target.createView()
    } else {
      try { outView = context.getCurrentTexture().createView() }
      catch {
        context.configure({device, format, alphaMode: 'opaque'})
        return age
      }
    }
    const comp = encoder.beginRenderPass({colorAttachments: [{view: outView, loadOp: 'clear', storeOp: 'store'}]})
    comp.setPipeline(compositePipe)
    comp.setBindGroup(0, compositeGroup)
    comp.draw(3)
    comp.end()

    const pitch = Math.ceil(w / 64) * 256
    if (software) encoder.copyTextureToBuffer({texture: target}, {buffer: staging, bytesPerRow: pitch}, [w, h])
    device.queue.submit([encoder.finish()])

    if (software) {
      pending = true
      const buf = staging
      let mapped = false
      buf.mapAsync(GPUMapMode.READ).then(() => {
        mapped = true
        if (dead || buf !== staging) return
        const pixels = new Uint8ClampedArray(buf.getMappedRange())
        context.putImageData(new ImageData(pixels, pitch / 4, h), 0, 0)
        if (captureQueue.length) {
          const url = canvas.toDataURL('image/png')
          while (captureQueue.length) captureQueue.shift()(url)
        }
      }).catch(error => notifyLost(error.message)).finally(() => {
        if (mapped) try { buf.unmap() } catch {}
        pending = false
      })
    } else if (captureQueue.length) {
      const url = canvas.toDataURL('image/png')
      while (captureQueue.length) captureQueue.shift()(url)
    }
    return age
  }

  return {
    install, draw, software,
    getAssembledWGSL: () => assembledWGSL,
    capture: cb => captureQueue.push(cb)
  }
}
