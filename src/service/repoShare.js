import { repoLink, repoName, repoPath } from './repository'

function plainText(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
}

function shorten(value, limit) {
  const chars = Array.from(value)
  return chars.length > limit ? chars.slice(0, limit - 1).join('').trim() + '…' : value
}

function shareContent(repo, pick) {
  const name = repo && repo.private === false && repoName(repo.full_name)
  if (!name) return null
  const pickName = pick && repoName(pick.full_name)
  const match = pickName && pickName.toLowerCase() === name.toLowerCase() ? pick : null
  const title = plainText(match && match.title)
  const description = plainText(repo.description)
  return {
    name,
    pickId: match && match.pickId,
    headline: title.toLowerCase() === name.toLowerCase() ? '' : title,
    description: description.toLowerCase() === name.toLowerCase() ? '' : description,
    reason: plainText(match && match.why) || plainText(match && match.description)
  }
}

export function shareMessage(repo, pick) {
  const content = shareContent(repo, pick)
  if (!content) return null
  const { name, pickId, headline, description } = content
  const summary = shorten(headline || description, 48)
  return {
    title: summary ? name + ' · ' + summary : name,
    path: repoPath(name, { from: 'share', pickId, share: true })
  }
}

// Split at the owner boundary, then balance long segments to avoid orphan characters.
function splitName(name) {
  if (name.length <= 20) return [name]
  const [owner, project] = name.split('/')
  const rows = []
  for (const part of [owner + '/', project]) {
    const size = Math.ceil(part.length / Math.ceil(part.length / 20))
    for (let i = 0; i < part.length; i += size) rows.push(part.slice(i, i + size))
  }
  return rows
}

export function posterData(repo, pick, codePath) {
  if (!codePath) return null
  const content = shareContent(repo, pick)
  if (!content) return null
  const { name, headline, reason, description } = content
  const link = repoLink(name)
  const lines = []
  let top = 100
  function text(value, fontSize, maxLines = 1, fontWeight = 'normal') {
    const lineHeight = fontSize + 10
    lines.push({
      type: 'text', text: value,
      css: {
        left: '90rpx', top: top + 'rpx', width: '570rpx', color: '#ffffff',
        fontSize: fontSize + 'rpx', fontWeight, lineHeight: lineHeight + 'rpx', maxLines
      }
    })
    top += lineHeight * Math.min(maxLines, Math.ceil(value.length * fontSize / 540))
  }

  // Painter ellipsizes the last line. Reserve complete rows for both identifiers.
  const nameRows = splitName(name)
  const nameSize = Math.min(46, Math.floor(540 / Math.max(...nameRows.map(row => row.length))))
  nameRows.forEach(row => text(row, nameSize, 1, 'bold'))
  if (Number.isSafeInteger(repo.stargazers_count) && repo.stargazers_count >= 0) {
    top += 16
    text('Stars: ' + repo.stargazers_count, 28)
  }
  if (headline) {
    top += 44
    text(shorten(headline, 48), 34, 2, 'bold')
  }
  const summary = reason || description
  if (summary && summary !== headline) {
    top += headline ? 18 : 44
    text(shorten(summary, 120), 28, headline ? 3 : 4)
  }
  top += 48
  const linkRows = link.length <= 30 ? [link] : [link.slice(0, -name.length), ...nameRows]
  linkRows.forEach(row => text(row, 24))
  const footer = top + 50
  return {
    background: '#f7f7f7',
    width: '750rpx',
    height: (footer + 350) + 'rpx',
    views: [
      {
        type: 'rect',
        css: {
          left: '50rpx', top: '50rpx', width: '650rpx', height: (footer + 250) + 'rpx',
          color: '#ffffff', borderRadius: '20rpx', shadow: '10rpx 10rpx 5rpx #888888'
        }
      },
      {
        type: 'rect',
        css: {
          left: '50rpx', top: '50rpx', width: '650rpx', height: (footer - 50) + 'rpx',
          color: '#cf3939', borderRadius: '20rpx'
        }
      },
      ...lines,
      {
        type: 'image', url: codePath, required: true,
        css: { top: (footer + 50) + 'rpx', left: '100rpx', width: '200rpx', height: '200rpx' }
      },
      {
        type: 'text', text: '长按识别，查看此项目',
        css: { top: (footer + 130) + 'rpx', left: '330rpx', width: '340rpx', fontSize: '26rpx', color: '#666666' }
      }
    ]
  }
}
