import Taro from '@tarojs/taro'

export const DISCOVERY_METRIC = 'discovery:metric'
const SOURCES = ['trending', 'top', 'history', 'saved', 'recent', 'share', 'other']

function isValid(event, from, result) {
  if (!SOURCES.includes(from)) return false
  if (event === 'share_intent') return result === 'intent'
  if (event === 'saved_reopen') return from === 'saved' && result === 'ok'
  if (result !== 'ok' && result !== 'error') return false
  if (event === 'board_visible') return from === 'trending'
  return ['detail_visible', 'save', 'copy', 'star'].includes(event)
}

export function track(event, options) {
  try {
    if (!options || typeof options !== 'object' || Array.isArray(options) || options.private === true) return
    const { from, result } = options
    if (!isValid(event, from, result)) return
    Taro.eventCenter.trigger(DISCOVERY_METRIC, { event, from, result })
  } catch (error) {
    // A local listener must never interrupt the page action.
  }
}
