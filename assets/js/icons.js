/* =========================================================
   FlowMind Icons — inline stroke SVG set (offline friendly)
   ========================================================= */
(function (global) {
  "use strict";

  var ICONS = {
    logo:
      '<circle cx="5.6" cy="6" r="2.3"/><circle cx="18.4" cy="6" r="2.3"/><circle cx="12" cy="18" r="2.3"/><path d="M7.9 6h8.2M6.6 8.1l4.2 7.8M17.4 8.1l-4.2 7.8"/>',
    home: '<path d="m3 10.6 9-7.6 9 7.6"/><path d="M5.2 9.6V20a1 1 0 0 0 1 1h4.1v-6h3.4v6h4.1a1 1 0 0 0 1-1V9.6"/>',
    dashboard:
      '<rect x="3" y="3" width="7.5" height="9" rx="1.6"/><rect x="13.5" y="3" width="7.5" height="5.5" rx="1.6"/><rect x="13.5" y="11.5" width="7.5" height="9.5" rx="1.6"/><rect x="3" y="15" width="7.5" height="6" rx="1.6"/>',
    sparkles:
      '<path d="M12 3.2l1.7 4.4 4.4 1.7-4.4 1.7L12 15.4l-1.7-4.4L5.9 9.3l4.4-1.7z"/><path d="M18.6 15.2l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/><path d="M5 16.2l.6 1.5 1.5.6-1.5.6L5 20.4l-.6-1.5-1.5-.6 1.5-.6z"/>',
    "file-text":
      '<path d="M14 2H6.8C5.8 2 5 2.8 5 3.8v16.4c0 1 .8 1.8 1.8 1.8h10.4c1 0 1.8-.8 1.8-1.8V8z"/><path d="M14 2v6h6"/><path d="M8.6 12.6h6.8M8.6 16h6.8M8.6 9.2h2"/>',
    "file-spreadsheet":
      '<path d="M14 2H6.8C5.8 2 5 2.8 5 3.8v16.4c0 1 .8 1.8 1.8 1.8h10.4c1 0 1.8-.8 1.8-1.8V8z"/><path d="M14 2v6h6"/><path d="M8.6 12h6.8M8.6 15.2h6.8M8.6 18.4h4"/>',
    "file-pdf":
      '<path d="M14 2H6.8C5.8 2 5 2.8 5 3.8v16.4c0 1 .8 1.8 1.8 1.8h10.4c1 0 1.8-.8 1.8-1.8V8z"/><path d="M14 2v6h6"/><path d="M8.6 13.4c1.4-.6 2 .6 1.4 2.2-.5 1.3 1.6 2.6 2.4 1.4.7-1.1 2.1-.8 2.8.2"/>',
    "file-word":
      '<path d="M14 2H6.8C5.8 2 5 2.8 5 3.8v16.4c0 1 .8 1.8 1.8 1.8h10.4c1 0 1.8-.8 1.8-1.8V8z"/><path d="M14 2v6h6"/><path d="m8.4 12 1.1 4.6L11 12l1.5 4.6L13.6 12"/>',
    "bar-chart":
      '<path d="M3 3v16.7c0 .7.6 1.3 1.3 1.3H21"/><path d="M7 16.5v-4M12 16.5V8M17 16.5v-6.5"/>',
    "line-chart":
      '<path d="M3 3v16.7c0 .7.6 1.3 1.3 1.3H21"/><path d="m7 14.5 3.6-3.8 3.1 2.6 4.8-5.6"/><path d="M18.5 7.7V10h-2.3"/>',
    "pie-chart":
      '<path d="M20.8 13.2A9 9 0 1 1 10.8 3.2"/><path d="M15 3.3A9 9 0 0 1 20.7 9H15z"/>',
    workflow:
      '<rect x="3" y="3" width="7" height="6" rx="1.6"/><rect x="14" y="15" width="7" height="6" rx="1.6"/><rect x="14" y="3" width="7" height="6" rx="1.6"/><path d="M10 6h4"/><path d="M17.5 9v6"/><path d="M6.5 9v4.4c0 1.2 1 2.1 2.1 2.1H14"/>',
    "git-branch":
      '<line x1="6" y1="3.5" x2="6" y2="15"/><circle cx="18" cy="6" r="2.6"/><circle cx="6" cy="18" r="2.6"/><path d="M18 8.6a9 9 0 0 1-9 9"/>',
    table:
      '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
    "book-open":
      '<path d="M12 6.4C10.5 4.9 8.6 4.4 4 4.4v14.2c4.6 0 6.5.5 8 2 1.5-1.5 3.4-2 8-2V4.4c-4.6 0-6.5.5-8 2z"/><path d="M12 6.4v14.2"/>',
    users:
      '<path d="M16 21v-1.8a4 4 0 0 0-4-4H6.2a4 4 0 0 0-4 4V21"/><circle cx="9.1" cy="7.4" r="3.9"/><path d="M22 21v-1.8a4 4 0 0 0-3-3.8"/><path d="M16.2 3.6a3.9 3.9 0 0 1 0 7.5"/>',
    shield:
      '<path d="M12 2.7 20 6v5.8c0 4.9-3.4 8.1-8 9.5-4.6-1.4-8-4.6-8-9.5V6z"/><path d="m9.4 11.8 1.9 1.9 3.5-3.8"/>',
    activity: '<path d="M3 12h4l2.5-7 5 14L17 12h4"/>',
    flask:
      '<path d="M9.2 2.8h5.6"/><path d="M10.2 2.8v6.6L5 18.1a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5.2-8.7V2.8"/><path d="M7.6 15h8.8"/>',
    cpu:
      '<rect x="5" y="5" width="14" height="14" rx="2.2"/><rect x="9.2" y="9.2" width="5.6" height="5.6" rx="1"/><path d="M9.2 2.5v2.5M14.8 2.5v2.5M9.2 19v2.5M14.8 19v2.5M2.5 9.2H5M2.5 14.8H5M19 9.2h2.5M19 14.8h2.5"/>',
    settings:
      '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.65 8.86a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9c.24.63.84 1.03 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51.97z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
    bell:
      '<path d="M18 8.2a6 6 0 1 0-12 0c0 6.6-2.8 6.6-2.8 8.6h17.6c0-2-2.8-2-2.8-8.6"/><path d="M10.3 20.4a2 2 0 0 0 3.4 0"/>',
    sun:
      '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20.5 14.4A8.5 8.5 0 0 1 9.6 3.5a8.5 8.5 0 1 0 10.9 10.9z"/>',
    palette:
      '<path d="M12 3a9 9 0 1 0 0 18c1 0 1.8-.8 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.6" cy="11.5" r=".9"/><circle cx="9.4" cy="7.6" r=".9"/><circle cx="14.2" cy="7.4" r=".9"/><circle cx="17" cy="11" r=".9"/>',
    "chevron-down": '<path d="m6 9 6 6 6-6"/>',
    "chevron-up": '<path d="m6 15 6-6 6 6"/>',
    "chevron-right": '<path d="m9 18 6-6-6-6"/>',
    "chevron-left": '<path d="m15 18-6-6 6-6"/>',
    "chevrons-up-down": '<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
    paperclip:
      '<path d="M21.4 11.6 12.3 20.7a5.5 5.5 0 0 1-7.8-7.8l9-9a3.7 3.7 0 0 1 5.2 5.2l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.3-8.3"/>',
    mic: '<rect x="9" y="2.8" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
    "more-horizontal":
      '<circle cx="5" cy="12" r="1.1"/><circle cx="12" cy="12" r="1.1"/><circle cx="19" cy="12" r="1.1"/>',
    check: '<path d="m5 12.5 4.4 4.4L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.2V12l3.2 2"/>',
    "arrow-right": '<path d="M4 12h16"/><path d="m14 6 6 6-6 6"/>',
    "arrow-left": '<path d="M20 12H4"/><path d="m10 6-6 6 6 6"/>',
    "arrow-up-right": '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
    "arrow-up": '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>',
    "arrow-down": '<path d="M12 5v14"/><path d="m6 13 6 6 6-6"/>',
    upload:
      '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    download:
      '<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/>',
    filter: '<path d="M3 5h18l-7 8.2v5.6l-4 2.2v-7.8z"/>',
    refresh:
      '<path d="M20 11a8 8 0 0 0-14-4L3 10"/><path d="M3 5v5h5"/><path d="M4 13a8 8 0 0 0 14 4l3-3"/><path d="M21 19v-5h-5"/>',
    "external-link":
      '<path d="M14 3h7v7"/><path d="M10 14 21 3"/><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>',
    database:
      '<ellipse cx="12" cy="5.4" rx="8" ry="3"/><path d="M4 5.4v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/><path d="M4 11.4v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    wrench:
      '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-3-3z"/>',
    plug: '<path d="M9 2.8v6M15 2.8v6"/><path d="M6 8.8h12v3a6 6 0 0 1-12 0z"/><path d="M12 17.8v3.4"/>',
    layers:
      '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',
    lock:
      '<rect x="4" y="10" width="16" height="11" rx="2.2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2.5"/>',
    unlock:
      '<rect x="4" y="10" width="16" height="11" rx="2.2"/><path d="M8 10V7a4 4 0 0 1 7.5-2"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.2"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    "eye-off":
      '<path d="M10.6 5.2A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.3 3.2"/><path d="M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7c1.9 0 3.6-.6 5-1.4"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M3 3l18 18"/>',
    logout:
      '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    folder:
      '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    "message-square":
      '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    calendar:
      '<rect x="3" y="5" width="18" height="16" rx="2.2"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M8 14h.1M12 14h.1M16 14h.1M8 17.5h.1M12 17.5h.1"/>',
    "check-circle": '<circle cx="12" cy="12" r="9"/><path d="m8.4 12.2 2.5 2.5 4.7-5.2"/>',
    "alert-circle": '<circle cx="12" cy="12" r="9"/><path d="M12 7.8v5.1"/><path d="M12 16.4v.1"/>',
    "alert-triangle":
      '<path d="M10.3 3.9 2.5 17.4a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4.2"/><path d="M12 16.9v.1"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.2"/><path d="M12 7.8v.1"/>',
    "help-circle": '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.2a2.7 2.7 0 0 1 5.2.9c0 1.8-2.7 2.7-2.7 2.7"/><path d="M12 17v.1"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    "panel-left": '<rect x="3" y="3" width="18" height="18" rx="2.2"/><path d="M9 3v18"/>',
    "panel-left-close": '<rect x="3" y="3" width="18" height="18" rx="2.2"/><path d="M9 3v18"/><path d="m16 9-3 3 3 3"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    copy:
      '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    "thumbs-up":
      '<path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/><path d="M7 11l4-8a2.5 2.5 0 0 1 4 3l-1.5 4H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 22H7z"/>',
    "thumbs-down":
      '<path d="M17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"/><path d="M17 13l-4 8a2.5 2.5 0 0 1-4-3l1.5-4H5a2 2 0 0 1-2-2.3l1.2-7A2 2 0 0 1 6.2 2H17z"/>',
    play: '<path d="M7 4.8v14.4L19.5 12z"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    zap: '<path d="M13 2 4 14h6l-1 8 9-12h-6z"/>',
    globe:
      '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18z"/>',
    server:
      '<rect x="3" y="3.5" width="18" height="7" rx="2"/><rect x="3" y="13.5" width="18" height="7" rx="2"/><path d="M7 7h.1M7 17h.1"/><path d="M11 7h.1M11 17h.1"/>',
    code: '<path d="m8 6-6 6 6 6M16 6l6 6-6 6"/>',
    terminal: '<path d="m5 7 5 5-5 5"/><path d="M12 17h7"/>',
    key: '<circle cx="8" cy="15.5" r="3.8"/><path d="m10.8 12.7 8.5-8.5"/><path d="m17.2 6.3 3 3"/><path d="m14 8.9 3 3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
    "user-check":
      '<circle cx="9.5" cy="8" r="4"/><path d="M2.5 21a7 7 0 0 1 14 0"/><path d="m16.5 11.5 2 2 3.5-4"/>',
    building:
      '<rect x="4" y="3" width="16" height="18" rx="1.6"/><path d="M9 8h.1M15 8h.1M9 12h.1M15 12h.1M9 16h.1M15 16h.1"/><path d="M10 21v-3h4v3"/>',
    briefcase:
      '<rect x="3" y="7" width="18" height="13" rx="2.2"/><path d="M8.5 7V5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2"/><path d="M3 12.5h18"/><path d="M10.5 12.5v2h3v-2"/>',
    target:
      '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.8"/><circle cx="12" cy="12" r="1"/>',
    "trending-up": '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    trash:
      '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6"/>',
    edit:
      '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    rotate:
      '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    sliders:
      '<path d="M4 6h9M18 6h2M4 12h3M12 12h8M4 18h11M20 18h0"/><circle cx="15.5" cy="6" r="2.2"/><circle cx="9.5" cy="12" r="2.2"/><circle cx="17.5" cy="18" r="2.2"/>',
    grid:
      '<rect x="3" y="3" width="7" height="7" rx="1.2"/><rect x="14" y="3" width="7" height="7" rx="1.2"/><rect x="3" y="14" width="7" height="7" rx="1.2"/><rect x="14" y="14" width="7" height="7" rx="1.2"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.1M3.5 12h.1M3.5 18h.1"/>',
    command:
      '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
    bot:
      '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V5.5"/><circle cx="12" cy="3.8" r="1.4"/><path d="M9.2 13h.1M14.8 13h.1"/><path d="M9.5 16.6h5"/>',
    brain:
      '<path d="M10 4.2a3 3 0 0 0-4.5 2.7A3.2 3.2 0 0 0 3.8 12a3.2 3.2 0 0 0 1.7 5.1A3 3 0 0 0 10 19.8V4.2z"/><path d="M14 4.2a3 3 0 0 1 4.5 2.7 3.2 3.2 0 0 1 1.7 5.1 3.2 3.2 0 0 1-1.7 5.1 3 3 0 0 1-4.5 2.7V4.2z"/><path d="M10 9.5H8.2M14 9.5h1.8M10 14.5H8.2M14 14.5h1.8"/>',
    scan:
      '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M4 12h16"/>',
    link:
      '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.5-1.5"/>',
    cloud:
      '<path d="M17.5 19a4.5 4.5 0 0 0 .5-9 6.5 6.5 0 0 0-12.4-1.8A4 4 0 0 0 6 19z"/>',
    clipboard:
      '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1"/><path d="M9 10h6M9 14h6M9 18h4"/>',
    book:
      '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    circle: '<circle cx="12" cy="12" r="8.5"/>',
    "more-vertical":
      '<circle cx="12" cy="5" r="1.1"/><circle cx="12" cy="12" r="1.1"/><circle cx="12" cy="19" r="1.1"/>',
    "corner-down-left": '<path d="M9 10 4 15l5 5"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/>',
    "maximize": '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    "shield-check":
      '<path d="M12 2.7 20 6v5.8c0 4.9-3.4 8.1-8 9.5-4.6-1.4-8-4.6-8-9.5V6z"/><path d="m8.8 11.6 2.2 2.2 4.2-4.4"/>',
    "message-circle":
      '<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-3.9-.9L3 21l1.9-5.6a9 9 0 0 1-.9-3.9A8.5 8.5 0 0 1 12.5 3 8.5 8.5 0 0 1 21 11.5z"/>',
    "git-merge":
      '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 9v4a5 5 0 0 0 5 5h4"/><path d="M18 15V9"/>'
  };

  function icon(name, size, cls) {
    var body = ICONS[name] || ICONS.circle;
    var s = size || 18;
    return (
      '<svg class="fm-icon ' +
      (cls || "") +
      '" width="' +
      s +
      '" height="' +
      s +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      body +
      "</svg>"
    );
  }

  global.FMIcons = { map: ICONS, icon: icon };
  global.icon = icon;
})(window);
