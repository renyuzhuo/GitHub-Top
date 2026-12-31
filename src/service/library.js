import Taro from '@tarojs/taro'
import { repoName } from './repository'

const SAVED = { key: 'library_saved_v1', time: 'savedAt', limit: 200 }
const RECENT = { key: 'library_recent_v1', time: 'visitedAt', limit: 50 }

function listFor(kind) {
  if (kind === 'saved') return SAVED
  if (kind === 'recent') return RECENT
  return null
}

function validName(name) {
  return typeof name === 'string' && repoName(name) === name
}

function validRow(list, item) {
  return item && item.private === false && validName(item.full_name) &&
    Number.isSafeInteger(item[list.time]) && item[list.time] > 0
}

function snapshot(item) {
  const row = {
    full_name: item.full_name,
    private: false,
    description: typeof item.description === 'string' ? item.description.slice(0, 320) : ''
  }
  if (Number.isSafeInteger(item.pickId) && item.pickId > 0) row.pickId = item.pickId
  return row
}

function sortedRows(list, items) {
  const rows = items.filter(item => validRow(list, item))
  rows.sort((a, b) => b[list.time] - a[list.time])
  const seen = new Set()
  const result = []
  for (const item of rows) {
    const id = item.full_name.toLowerCase()
    if (seen.has(id)) continue
    seen.add(id)
    result.push({ ...snapshot(item), [list.time]: item[list.time] })
  }
  return result
}

// Only readers may turn an unavailable list into an empty view.
function read(list) {
  try {
    const raw = Taro.getStorageSync(list.key)
    if (raw === '' || raw === undefined) return []
    if (!Array.isArray(raw)) return null
    return sortedRows(list, raw).slice(0, list.limit)
  } catch (error) {
    return null
  }
}

function write(list, rows) {
  try {
    Taro.setStorageSync(list.key, rows)
    return { ok: true, changed: true }
  } catch (error) {
    return { ok: false, reason: 'storage' }
  }
}

export function getLibrary() {
  return { saved: read(SAVED) || [], recent: read(RECENT) || [] }
}

export function isSaved(name) {
  if (!validName(name)) return false
  const id = name.toLowerCase()
  return (read(SAVED) || []).some(row => row.full_name.toLowerCase() === id)
}

function update(list, name, item) {
  if (!validName(name)) return { ok: false, reason: 'invalid' }
  const rows = read(list)
  if (!rows) return { ok: false, reason: 'storage' }
  const id = name.toLowerCase()
  const index = rows.findIndex(row => row.full_name.toLowerCase() === id)
  if (index === -1 && !item) return { ok: true, changed: false }
  if (index !== -1 && item && list === SAVED) return { ok: true, changed: false }

  if (index !== -1) rows.splice(index, 1)
  if (item) {
    if (list === SAVED && rows.length >= list.limit) return { ok: false, reason: 'full' }
    rows.unshift({ ...snapshot(item), [list.time]: Date.now() })
    if (rows.length > list.limit) rows.pop()
  }
  return write(list, rows)
}

export function setSaved(item, wanted) {
  if (!item || typeof wanted !== 'boolean') return { ok: false, reason: 'invalid' }
  if (item.private !== false) return { ok: false, reason: 'private' }
  return update(SAVED, item.full_name, wanted ? item : null)
}

export function recordVisit(item) {
  if (!item) return { ok: false, reason: 'invalid' }
  if (item.private !== false) return { ok: false, reason: 'private' }
  return update(RECENT, item.full_name, item)
}

export function removeVisit(name) {
  return update(RECENT, name, null)
}

export function clearLibrary(kind) {
  const list = listFor(kind)
  if (!list) return { ok: false, reason: 'invalid' }
  const rows = read(list)
  if (!rows) return { ok: false, reason: 'storage' }
  if (!rows.length) return { ok: true, changed: false }
  return write(list, [])
}

// Me restores the previous timestamps without recording a visit or replacing newer entries.
export function restoreRemoved(kind, removed) {
  const list = listFor(kind)
  if (!list || !Array.isArray(removed) || !removed.every(item => validRow(list, item))) {
    return { ok: false, reason: 'invalid' }
  }
  const rows = read(list)
  if (!rows) return { ok: false, reason: 'storage' }
  const merged = sortedRows(list, rows.concat(removed))
  if (merged.length > list.limit) return { ok: false, reason: 'full' }
  if (merged.length === rows.length) return { ok: true, changed: false }
  return write(list, merged)
}
