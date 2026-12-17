(function () {
  'use strict';

  const ICONS = {
    home: '<path d="M3 10.8 12 3l9 7.8"/><path d="M5.2 9.5V21h13.6V9.5"/><path d="M9.5 21v-6.4h5V21"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    album: '<circle cx="12" cy="12" r="9.3"/><circle cx="12" cy="12" r="2.6"/><path d="M12 2.7v6.7"/><path d="M20.3 15.3c-1.5 1-2.9 0-3.8-2"/>',
    artists: '<rect x="8" y="2.6" width="8" height="13" rx="4"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3.4"/><path d="M8 21.4h8"/>',
    heart: '<path d="M20.7 5.8a5.1 5.1 0 0 0-7.2 0L12 7.3l-1.5-1.5a5.1 5.1 0 0 0-7.2 7.2L12 21l8.7-8a5.1 5.1 0 0 0 0-7.2Z"/>',
    queue: '<path d="M4 6h11"/><path d="M4 11h11"/><path d="M4 16h7"/><path d="M17 11v8.5"/><path d="M20.5 12.5v8"/><path d="M14 18.3c1.7-1.5 5.7-1.5 6.5.8"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.7 4.7"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    sliders: '<path d="M4 6h9"/><path d="M17 6h3"/><circle cx="15" cy="6" r="2"/><path d="M4 12h3"/><path d="M11 12h9"/><circle cx="9" cy="12" r="2"/><path d="M4 18h10"/><path d="M18 18h2"/><circle cx="16" cy="18" r="2"/>',
    chevronRight: '<path d="m9 5 7 7-7 7"/>',
    chevronLeft: '<path d="m15 5-7 7 7 7"/>',
    chevronDown: '<path d="m5 9 7 7 7-7"/>',
    chevronUp: '<path d="m5 15 7-7 7 7"/>',
    more: '<circle cx="5" cy="12" r="1.25" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.25" fill="currentColor" stroke="none"/>',
    moreVertical: '<circle cx="12" cy="5" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.3" fill="currentColor" stroke="none"/>',
    shuffle: '<path d="M3 7h3.2c4.8 0 6.8 10 11.6 10H21"/><path d="m18 4 3 3-3 3"/><path d="M3 17h3.2c1.8 0 3.2-1.4 4.4-3.1"/><path d="M14.2 8.8C15.3 7.5 16.5 7 18 7h3"/><path d="m18 14 3 3-3 3"/>',
    repeat: '<path d="m17 2.5 3.2 3.2L17 9"/><path d="M3.8 11.2V9.7A4 4 0 0 1 7.7 5.7h12.5"/><path d="m7 21.5-3.2-3.2L7 15"/><path d="M20.2 12.8v1.5a4 4 0 0 1-4 4H3.8"/>',
    skipBack: '<path d="M19.5 4.6v14.8L8.3 12 19.5 4.6Z" fill="currentColor" stroke="none"/><path d="M5 5v14" stroke-width="2.2"/>',
    skipForward: '<path d="M4.5 4.6v14.8L15.7 12 4.5 4.6Z" fill="currentColor" stroke="none"/><path d="M19 5v14" stroke-width="2.2"/>',
    play: '<path d="M7.2 4.8v14.4c0 .8.9 1.3 1.6.8l10.5-7.2c.6-.4.6-1.2 0-1.6L8.8 4c-.7-.5-1.6 0-1.6.8Z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="4.5" width="4.3" height="15" rx="1.3" fill="currentColor" stroke="none"/><rect x="13.7" y="4.5" width="4.3" height="15" rx="1.3" fill="currentColor" stroke="none"/>',
    volume: '<path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16 8.2a5.5 5.5 0 0 1 0 7.6"/><path d="M18.8 5.5a9.3 9.3 0 0 1 0 13"/>',
    volumeLow: '<path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16 8.2a5.5 5.5 0 0 1 0 7.6"/>',
    volumeMute: '<path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="m17 9 5 6"/><path d="m22 9-5 6"/>',
    server: '<rect x="3" y="4" width="18" height="6.3" rx="2"/><rect x="3" y="13.7" width="18" height="6.3" rx="2"/><circle cx="7" cy="7.15" r=".8" fill="currentColor" stroke="none"/><circle cx="7" cy="16.85" r=".8" fill="currentColor" stroke="none"/><path d="M11 7.15h6"/><path d="M11 16.85h6"/>',
    wifi: '<path d="M2.5 8.7a14.5 14.5 0 0 1 19 0"/><path d="M5.7 12.2a9.8 9.8 0 0 1 12.6 0"/><path d="M8.9 15.6a5.1 5.1 0 0 1 6.2 0"/><circle cx="12" cy="19" r="1.1" fill="currentColor" stroke="none"/>',
    x: '<path d="m6 6 12 12"/><path d="M18 6 6 18"/>',
    check: '<path d="m4.5 12.5 5 5L20 6.8"/>',
    refresh: '<path d="M20.5 7v5h-5"/><path d="M4.3 17v-5h5"/><path d="M6.2 7.2A8 8 0 0 1 20.4 11"/><path d="M17.8 16.8A8 8 0 0 1 3.6 13"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="m6.5 7 .8 13.5h9.4L17.5 7"/><path d="M10 11v6"/><path d="M14 11v6"/>',
    folder: '<path d="M3 7.5a2 2 0 0 1 2-2h5l2 2.2h7a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7.5Z"/>',
    folderPlus: '<path d="M3 7.5a2 2 0 0 1 2-2h5l2 2.2h7a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7.5Z"/><path d="M12 11v6"/><path d="M9 14h6"/>',
    sparkles: '<path d="M12 3c.8 5.2 3.8 8.2 9 9-5.2.8-8.2 3.8-9 9-.8-5.2-3.8-8.2-9-9 5.2-.8 8.2-3.8 9-9Z"/><path d="M19 3v4"/><path d="M17 5h4"/>',
    monitor: '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.3 2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r="1" fill="currentColor" stroke="none"/>',
    playCircle: '<circle cx="12" cy="12" r="9.3"/><path d="m9.8 7.8 6 4.2-6 4.2V7.8Z" fill="currentColor" stroke="none"/>',
    headphones: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2.8" y="12.5" width="4.5" height="7.5" rx="2"/><rect x="16.7" y="12.5" width="4.5" height="7.5" rx="2"/>',
    arrowDown: '<path d="M12 4v15"/><path d="m6 13 6 6 6-6"/>',
    download: '<path d="M12 3.5v11.5"/><path d="m7 10.5 5 5 5-5"/><path d="M4.5 20h15"/>',
    arrowUp: '<path d="M12 20V5"/><path d="m6 11 6-6 6 6"/>',
    closeCircle: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6"/><path d="m15 9-6 6"/>',
    wave: '<path d="M3 12h2.5"/><path d="M7 8v8"/><path d="M10.5 4.5v15"/><path d="M14 7v10"/><path d="M17.5 9.5v5"/><path d="M21 12h-1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2"/><path d="M12 19.3v2.2"/><path d="m5.3 5.3 1.6 1.6"/><path d="m17.1 17.1 1.6 1.6"/><path d="M2.5 12h2.2"/><path d="M19.3 12h2.2"/><path d="m5.3 18.7 1.6-1.6"/><path d="m17.1 6.9 1.6-1.6"/>',
    moon: '<path d="M20.5 14.3A8.8 8.8 0 0 1 9.7 3.5a.7.7 0 0 0-.9-.8A9.8 9.8 0 1 0 21.3 15.2a.7.7 0 0 0-.8-.9Z"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.1 0l2.3-2.3a5 5 0 0 0-7.1-7.1L11 4.9"/><path d="M14 11a5 5 0 0 0-7.1 0l-2.3 2.3a5 5 0 0 0 7.1 7.1L13 19.1"/>',
    list: '<path d="M8 6h12"/><path d="M8 12h12"/><path d="M8 18h12"/><circle cx="4" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1" fill="currentColor" stroke="none"/>',
    minus: '<path d="M5 12h14"/>',
    square: '<rect x="6" y="6" width="12" height="12" rx="1.8"/>',
    expand: '<path d="m8 3-5 5"/><path d="M3 8V3h5"/><path d="m16 3 5 5"/><path d="M21 8V3h-5"/><path d="m8 21-5-5"/><path d="M3 16v5h5"/><path d="m16 21 5-5"/><path d="M21 16v5h-5"/>',
  };

  window.AriaIcons = {
    has(name) { return Object.prototype.hasOwnProperty.call(ICONS, name); },
    render(name, size = 20, className = '') {
      const body = ICONS[name] || ICONS.info;
      return `<svg class="icon ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
    },
  };
})();
