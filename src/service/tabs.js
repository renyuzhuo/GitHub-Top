const HOT = 'pages/hot/hot'
const ME = 'pages/account/account'
let tabs = []

export function initTabs(list) {
  tabs = list
}

export function isTabPage(route) {
  return tabs.some(tab => tab.pagePath === route)
}

export function visibleTabs(route, loggedIn, unread, showHot = false, mustHideHot = false) {
  const hotVisible = !mustHideHot && (loggedIn || showHot === true)
  return tabs.filter(tab => hotVisible || tab.pagePath !== HOT).map(tab => {
    const selected = tab.pagePath === route
    const icon = selected ? tab.selectedIconPath : tab.iconPath
    return {
      path: tab.pagePath,
      text: tab.text,
      icon: icon.replace(/^\.?\/?/, '/'),
      selected,
      dot: loggedIn && unread && tab.pagePath === ME
    }
  })
}
