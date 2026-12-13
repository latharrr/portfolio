// shortcut: read once at load; a phone rotating past 768 px keeps its first layout. Upgrade to a listener if that matters.
export const isMobile = matchMedia('(max-width: 767px)').matches
export const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches
