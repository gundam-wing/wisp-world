let worker
export function reset() {
  worker?.terminate()
  worker = undefined
}

export function evaluate(files) {
  if (files.length !== 4 || files.some(source => source.length > 8192 || source.includes('\0'))) throw Error('Invalid source or over 8192 characters')
  worker ??= new Worker('./worker.js', {type:'module'})
  return new Promise((resolve,reject) => {
    function fail(message) {
      clearTimeout(timer)
      reset()
      reject(Error(message + ' · Wisp restarted'))
    }
    const timer = setTimeout(() => fail('Execution timed out'), 4000)
    worker.onerror = () => fail('Worker failed')
    worker.onmessage = ({data}) => {
      clearTimeout(timer)
      if (data.error) fail(data.error)
      else if (data.rejected) reject(Error(data.rejected))
      else resolve(data.result)
    }
    worker.postMessage(files)
  })
}
