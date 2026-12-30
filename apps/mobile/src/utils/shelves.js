/**
 * What one has saved, in four lists: 'saved' is the reading list, 'archive' what was filed away
 * from it, 'favorites' the starred ones of both, 'quotes' the passages marked in any of them.
 * In a wide window each has its line in the menu; on a phone the title of the list opens them.
 */
export const SHELVES = [
  { id: 'saved', path: '/saved', icon: 'bookmark', activeIcon: 'bookmark-filled', label: 'nav.saved' },
  { id: 'favorites', path: '/favorites', icon: 'star', activeIcon: 'star-filled', label: 'nav.favorites' },
  { id: 'quotes', path: '/quotes', icon: 'quote', activeIcon: 'quote', label: 'nav.quotes' },
  { id: 'archive', path: '/archive', icon: 'archive', activeIcon: 'archive', label: 'nav.archive' },
]
