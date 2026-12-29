/**
 * The icons of app and extension, all from Tabler. One family, one line weight; an icon from
 * anywhere else does not belong here. Names are Tabler's own (https://tabler.io/icons), with
 * `-filled` for the solid drawing.
 *
 * Imported one by one as text, so only these end up in the bundle and nothing is loaded later.
 */
import alertCircle from '@tabler/icons/outline/alert-circle.svg?raw'
import archive from '@tabler/icons/outline/archive.svg?raw'
import arrowBackUp from '@tabler/icons/outline/arrow-back-up.svg?raw'
import arrowLeft from '@tabler/icons/outline/arrow-left.svg?raw'
import bookmark from '@tabler/icons/outline/bookmark.svg?raw'
import check from '@tabler/icons/outline/check.svg?raw'
import chevronDown from '@tabler/icons/outline/chevron-down.svg?raw'
import chevronLeft from '@tabler/icons/outline/chevron-left.svg?raw'
import circlePlus from '@tabler/icons/outline/circle-plus.svg?raw'
import cloud from '@tabler/icons/outline/cloud.svg?raw'
import copy from '@tabler/icons/outline/copy.svg?raw'
import dots from '@tabler/icons/outline/dots.svg?raw'
import dotsVertical from '@tabler/icons/outline/dots-vertical.svg?raw'
import externalLink from '@tabler/icons/outline/external-link.svg?raw'
import eye from '@tabler/icons/outline/eye.svg?raw'
import eyeOff from '@tabler/icons/outline/eye-off.svg?raw'
import fileExport from '@tabler/icons/outline/file-export.svg?raw'
import fileImport from '@tabler/icons/outline/file-import.svg?raw'
import headphones from '@tabler/icons/outline/headphones.svg?raw'
import language from '@tabler/icons/outline/language.svg?raw'
import letterCase from '@tabler/icons/outline/letter-case.svg?raw'
import link from '@tabler/icons/outline/link.svg?raw'
import lockOpen from '@tabler/icons/outline/lock-open.svg?raw'
import login from '@tabler/icons/outline/login.svg?raw'
import news from '@tabler/icons/outline/news.svg?raw'
import plus from '@tabler/icons/outline/plus.svg?raw'
import refresh from '@tabler/icons/outline/refresh.svg?raw'
import rss from '@tabler/icons/outline/rss.svg?raw'
import search from '@tabler/icons/outline/search.svg?raw'
import server2 from '@tabler/icons/outline/server-2.svg?raw'
import settings from '@tabler/icons/outline/settings.svg?raw'
import share from '@tabler/icons/outline/share.svg?raw'
import share2 from '@tabler/icons/outline/share-2.svg?raw'
import sparkles from '@tabler/icons/outline/sparkles.svg?raw'
import tool from '@tabler/icons/outline/tool.svg?raw'
import transfer from '@tabler/icons/outline/transfer.svg?raw'
import trash from '@tabler/icons/outline/trash.svg?raw'
import x from '@tabler/icons/outline/x.svg?raw'
import bookmarkFilled from '@tabler/icons/filled/bookmark.svg?raw'
import playerPauseFilled from '@tabler/icons/filled/player-pause.svg?raw'
import playerPlayFilled from '@tabler/icons/filled/player-play.svg?raw'
import playerSkipBackFilled from '@tabler/icons/filled/player-skip-back.svg?raw'
import playerSkipForwardFilled from '@tabler/icons/filled/player-skip-forward.svg?raw'
import settingsFilled from '@tabler/icons/filled/settings.svg?raw'

export const ICONS = {
  'alert-circle': alertCircle,
  archive,
  'arrow-back-up': arrowBackUp,
  'arrow-left': arrowLeft,
  bookmark,
  check,
  'chevron-down': chevronDown,
  'chevron-left': chevronLeft,
  'circle-plus': circlePlus,
  cloud,
  copy,
  dots,
  'dots-vertical': dotsVertical,
  'external-link': externalLink,
  eye,
  'eye-off': eyeOff,
  'file-export': fileExport,
  'file-import': fileImport,
  headphones,
  language,
  'letter-case': letterCase,
  link,
  'lock-open': lockOpen,
  login,
  news,
  plus,
  refresh,
  rss,
  search,
  'server-2': server2,
  settings,
  share,
  'share-2': share2,
  sparkles,
  tool,
  transfer,
  trash,
  x,
  'bookmark-filled': bookmarkFilled,
  'player-pause-filled': playerPauseFilled,
  'player-play-filled': playerPlayFilled,
  'player-skip-back-filled': playerSkipBackFilled,
  'player-skip-forward-filled': playerSkipForwardFilled,
  'settings-filled': settingsFilled,
}

export function getIconSvg(name) {
  const svg = ICONS[name]
  if (!svg) {
    console.warn(`[icons] Unknown icon: "${name}" — add it to packages/core/src/icons.js.`)
    return ''
  }
  return svg
}
