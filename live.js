let worker, cancel
export function reset() {
  if (cancel) return cancel('Cancelled')
  worker?.terminate()
  worker = undefined
}

export function evaluate(files) {
  if (cancel) throw Error('Wisp is already running')
  if (files.length !== 4 || files.some(source => source.length > 8192 || source.includes('\0')))
    throw Error('Invalid source or over 8192 characters')
  const cold = !worker
  worker ??= new Worker('./worker.js', {type:'module'})
  return new Promise((resolve,reject) => {
    let timer, starting = cold
    function cleanup() {
      clearTimeout(timer)
      worker.onmessage = worker.onerror = worker.onmessageerror = null
      cancel = undefined
    }
    function fail(message) {
      cleanup()
      reset()
      reject(Error(message + ' · Wisp restarted'))
    }
    function start() {
      starting = false
      clearTimeout(timer)
      timer = setTimeout(() => fail('Execution timed out'), 4000)
      try { worker.postMessage(files) }
      catch { fail('Could not send source') }
    }
    cancel = fail
    worker.onerror = () => fail('Worker failed')
    worker.onmessageerror = () => fail('Invalid worker message')
    worker.onmessage = ({data}) => {
      if (data.error) return fail(data.error)
      if (starting && data.ready) return start()
      if (starting || data.ready) return fail('Unexpected worker message')
      cleanup()
      if (data.rejected) {
        const err = Error(data.rejected)
        if (data.diagnostic) err.diagnostic = data.diagnostic
        reject(err)
      } else resolve(data.result)
    }
    if (cold) timer = setTimeout(() => fail('Wisp startup timed out'), 30000)
    else start()
  })
}
