// The host owns dispatch, storage and entry points. Wisp supplies expressions only.
export async function webgpu(canvas, template, lost) {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) throw Error('No WebGPU adapter')
  const device = await adapter.requestDevice()
  // SwiftShader can compute and render without a compositor swap chain.
  const software = adapter.info?.isFallbackAdapter
  const context = canvas.getContext(software ? '2d' : 'webgpu')
  const format = software ? 'rgba8unorm' : navigator.gpu.getPreferredCanvasFormat()
  if (!software) context.configure({device,format,alphaMode:'opaque'})
  let target, staging, pending = false
  device.lost.then(info => lost(info.message))

  const uniforms = device.createBuffer({size:80,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  const cells = [0,1].map(() => device.createBuffer({
    size:1024*6*16, usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST
  }))
  const {COMPUTE,FRAGMENT} = GPUShaderStage
  const bindings = device.createBindGroupLayout({entries:[
    {binding:0,visibility:COMPUTE|FRAGMENT,buffer:{type:'uniform'}},
    {binding:1,visibility:COMPUTE|FRAGMENT,buffer:{type:'read-only-storage'}},
    {binding:2,visibility:COMPUTE,buffer:{type:'storage'}}
  ]})
  const layout = device.createPipelineLayout({bindGroupLayouts:[bindings]})
  const groups = cells.map((input,i) => device.createBindGroup({
    layout:bindings,entries:[uniforms,input,cells[1-i]].map((buffer,binding) =>
      ({binding,resource:{buffer}}))
  }))
  let current, index=0, age=0, previousSeed, lastStep=-1

  async function install({terrain,sky,kernel,scene,environment,relief,tide}) {
    const [WEATHER,EROSION,GROWTH,ADAPTATION] = kernel
    const [SHAPE,MATERIAL,SUN_DIR,SUN_POWER] = scene
    const expressions = {SHAPE,MATERIAL,SUN_DIR,SUN_POWER,EXPRESSION:terrain,SKY_COLOR:sky,WEATHER,EROSION,GROWTH,ADAPTATION}
    const code = template.replace(/SHAPE|MATERIAL|SUN_DIR|SUN_POWER|EXPRESSION|SKY_COLOR|WEATHER|EROSION|GROWTH|ADAPTATION/g,
      key => expressions[key])
    const module = device.createShaderModule({code})
    const info = await module.getCompilationInfo()
    const error = info.messages.find(m => m.type === 'error')
    if (error) throw Error('WGSL line '+error.lineNum+' · '+error.message)
    const [compute,render] = await Promise.all([
      device.createComputePipelineAsync({layout,compute:{module,entryPoint:'evolve'}}),
      device.createRenderPipelineAsync({layout,vertex:{module,entryPoint:'vertex'},
        fragment:{module,entryPoint:'fragment',targets:[{format}]}})
    ])
    current = {compute,render,relief,tide,environment}
  }

  function draw(w,h,t,offset,seed,paused,camera) {
    if (!current || pending) return age
    if (software && (target?.width !== w || target.height !== h)) {
      target?.destroy()
      staging?.destroy()
      target = device.createTexture({size:[w,h],format,
        usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC})
      staging = device.createBuffer({size:Math.ceil(w/64)*256*h,
        usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    }
    const encoder = device.createCommandEncoder()
    if (previousSeed !== seed) {
      for (const buffer of cells) encoder.clearBuffer(buffer)
      previousSeed = seed
      age = index = 0
      lastStep = -1
    }
    device.queue.writeBuffer(uniforms,0,new Float32Array([
      w,h,t,offset,seed,current.relief/100,current.tide/100,age,
      ...camera.position,camera.yaw,camera.pitch,Number(camera.enabled),0,0,
      ...current.environment
    ]))
    if (!paused && t-lastStep >= 1/20) {
      const step = encoder.beginComputePass()
      step.setPipeline(current.compute)
      step.setBindGroup(0,groups[index])
      step.dispatchWorkgroups(16,6)
      step.end()
      index = 1-index
      age++
      lastStep = t
    }
    const pass = encoder.beginRenderPass({colorAttachments:[{
      view:(target ?? context.getCurrentTexture()).createView(),loadOp:'clear',storeOp:'store'
    }]})
    pass.setPipeline(current.render)
    pass.setBindGroup(0,groups[index])
    pass.draw(3)
    pass.end()
    const pitch = Math.ceil(w/64)*256
    if (software) encoder.copyTextureToBuffer({texture:target},
      {buffer:staging,bytesPerRow:pitch},[w,h])
    device.queue.submit([encoder.finish()])
    if (software) {
      pending = true
      staging.mapAsync(GPUMapMode.READ).then(() => {
        const pixels = new Uint8ClampedArray(staging.getMappedRange())
        context.putImageData(new ImageData(pixels,pitch/4,h),0,0)
      }).catch(error => lost(error.message)).finally(() => {
        staging.unmap()
        pending = false
      })
    }
    return age
  }
  return {install,draw,software}
}
