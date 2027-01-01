import api from './api'

// Some Taro adapters expose abort even when the underlying task cannot cancel.
function abortRequest(task) {
  if (!task || !task.abort) return
  try {
    task.abort()
  } catch (error) {
    // The caller has already detached this task so a late response is ignored.
  }
}

// Include time spent in Taro's request queue in the deadline.
export default function loadReadme(url, complete) {
  let current
  let timer
  let retried = false
  let stopped = false

  function finish(result) {
    stopped = true
    complete(result)
  }

  function receive(res, error) {
    const status = res && res.statusCode
    const transient = (!status && !(error && error.code === 'auth')) || status === 408 || status >= 500
    if (transient && !retried) {
      retried = true
      timer = setTimeout(start, 500)
    } else if (status === 404 || (status === 200 && typeof res.data === 'string' && !res.data.trim())) {
      finish({ status: 'empty' })
    } else if (status === 200 && typeof res.data === 'string') {
      finish({ source: res.data })
    } else {
      let message = 'README 加载失败'
      if (status === 429 || status === 403) message = 'GitHub 限制了访问，请稍后再试'
      if (transient) message = '暂时无法连接 GitHub'
      finish({ status: 'error', message })
    }
  }

  function start() {
    if (stopped) return
    const task = api.baseOptions({ url, raw: true, auth: 'optional' })
    current = task
    function settle(res, error) {
      if (current !== task) return
      clearTimeout(timer)
      current = null
      receive(res, error)
    }
    timer = setTimeout(() => {
      settle()
      abortRequest(task)
    }, 11000)
    task.then(res => settle(res), error => settle(null, error))
  }

  // Let the repository controls mount before starting optional content.
  timer = setTimeout(start, 80)
  return () => {
    stopped = true
    clearTimeout(timer)
    const task = current
    current = null
    abortRequest(task)
  }
}
