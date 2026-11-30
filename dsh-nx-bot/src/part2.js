    const STYLES = [
      '.bx-root { --bx-shadow: 0 18px 44px rgba(0,0,0,.26); position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 13.5px; line-height: 1.5; -webkit-font-smoothing: antialiased; }',
      '.bx-shell { display: flex; flex: 1 1 auto; min-height: 0; }',
      '.bx-rail { flex: none; width: 68px; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 0 10px; border-right: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }',
      '.bx-railbtn { width: 58px; display: grid; justify-items: center; gap: 2px; padding: 6px 2px 5px; border: 0; border-radius: 9px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 9.5px; cursor: pointer; }',
      '.bx-railbtn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }',
      '.bx-railbtn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }',
      '.bx-railbtn[aria-current="true"] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, transparent); color: var(--dsw-alias-brand-primary); }',
      '.bx-railbtn[aria-current="true"] .bx-railicon { filter: none; }',
      '.bx-railicon { display: grid; place-items: center; height: 20px; }',
      '.bx-raillabel { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-railspacer { flex: 1 1 auto; }',
      '.bx-side { flex: none; width: 268px; min-width: 0; display: flex; flex-direction: column; min-height: 0; border-right: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }',
      '.bx-side.is-hidden { display: none; }',
      '.bx-side-head { flex: none; display: flex; align-items: center; gap: 8px; padding: 11px 12px 8px; }',
      '.bx-side-title { flex: 1 1 auto; font-size: 13px; font-weight: 700; letter-spacing: .02em; }',
      '.bx-side-search { flex: none; padding: 0 10px 8px; }',
      '.bx-search { width: 100%; box-sizing: border-box; font: inherit; font-size: 12.5px; padding: 6px 9px; min-height: 30px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }',
      '.bx-search:focus-visible { outline: none; border-color: var(--dsw-alias-brand-primary); }',
      '.bx-botlist { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 0 8px 10px; }',
      '.bx-group { margin: 4px 0 6px; }',
      '.bx-group-head { display: flex; align-items: center; gap: 6px; padding: 5px 6px 3px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 650; letter-spacing: .06em; text-transform: uppercase; }',
      '.bx-group-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }',
      '.bx-botitem { display: flex; align-items: center; gap: 9px; width: 100%; box-sizing: border-box; padding: 6px 7px; border: 0; border-radius: 9px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }',
      '.bx-botitem:hover { background: var(--dsw-alias-interactive-bg-hover); }',
      '.bx-botitem:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }',
      '.bx-botitem[aria-current="true"] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent); }',
      '.bx-bot-main { flex: 1 1 auto; min-width: 0; display: grid; gap: 1px; }',
      '.bx-bot-name { font-size: 13px; font-weight: 620; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-bot-sub { font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-bot-tail { flex: none; display: grid; justify-items: end; gap: 3px; }',
      '.bx-bot-time { font-size: 10px; color: var(--dsw-alias-label-secondary); }',
      '.bx-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-done-primary); }',
      '.bx-dot.is-busy { background: var(--dsw-alias-state-warn-primary); animation: bx-pulse 1.4s ease-in-out infinite; }',
      '.bx-side-foot { flex: none; padding: 8px 10px 10px; border-top: 1px solid var(--dsw-alias-border-l1); display: flex; gap: 6px; }',
      '.bx-main { flex: 1 1 auto; min-width: 0; min-height: 0; display: flex; flex-direction: column; background: var(--dsw-alias-bg-base); }',
      '.bx-head { flex: none; display: flex; align-items: center; gap: 10px; padding: 9px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }',
      '.bx-head-main { flex: 1 1 auto; min-width: 0; display: grid; gap: 1px; }',
      '.bx-head-name { font-size: 14.5px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-head-role { font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-head-actions { flex: none; display: flex; align-items: center; gap: 6px; }',
      '.bx-tabs { flex: none; display: flex; align-items: center; gap: 2px; padding: 0 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); overflow-x: auto; }',
      '.bx-tab { border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12.5px; padding: 7px 9px 8px; border-bottom: 2px solid transparent; cursor: pointer; white-space: nowrap; }',
      '.bx-tab:hover { color: var(--dsw-alias-label-primary); }',
      '.bx-tab[aria-current="true"] { color: var(--dsw-alias-brand-primary); border-bottom-color: var(--dsw-alias-brand-primary); }',
      '.bx-btn { display: inline-flex; align-items: center; justify-content: center; gap: 5px; font: inherit; font-size: 12.5px; font-weight: 600; padding: 4px 10px; min-height: 29px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; white-space: nowrap; }',
      '.bx-btn:hover:not([disabled]) { border-color: var(--dsw-alias-brand-primary); }',
      '.bx-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }',
      '.bx-btn[disabled] { opacity: .48; cursor: default; }',
      '.bx-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }',
      '.bx-btn-primary:hover:not([disabled]) { filter: brightness(1.06); }',
      '.bx-btn-ghost { background: transparent; border-color: transparent; color: var(--dsw-alias-label-secondary); }',
      '.bx-btn-ghost:hover:not([disabled]) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); border-color: transparent; }',
      '.bx-btn-danger { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); background: transparent; }',
      '.bx-btn-sm { min-height: 24px; font-size: 11.5px; padding: 2px 7px; border-radius: 7px; }',
      '.bx-btn-icon { min-width: 29px; padding: 4px 6px; }',
      '.bx-chip { display: inline-flex; align-items: center; gap: 4px; flex: none; font-size: 10.5px; font-weight: 600; padding: 1px 7px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); white-space: nowrap; }',
      '.bx-chip-brand { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, transparent); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }',
      '.bx-chip-warn { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 40%, transparent); }',
      '.bx-chip-err { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent); }',
      '.bx-chip-ok { color: var(--dsw-alias-state-done-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-done-primary) 40%, transparent); }',
      '.bx-avatar { flex: none; display: grid; place-items: center; border-radius: 32%; overflow: hidden; color: #fff; font-weight: 700; letter-spacing: .02em; user-select: none; box-shadow: inset 0 0 0 1px rgba(255,255,255,.14); }',
      '.bx-avatar svg { display: block; width: 100%; height: 100%; }',
      '.bx-avatar.is-busy { box-shadow: 0 0 0 2px var(--dsw-alias-bg-base), 0 0 0 4px var(--dsw-alias-state-warn-primary); }',
      '.bx-chat { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 12px 16px 6px; }',
      '.bx-chat-inner { max-width: 880px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px; }',
      '.bx-msg { display: flex; gap: 9px; padding: 5px 0; min-width: 0; }',
      '.bx-msg.is-user { flex-direction: row-reverse; }',
      '.bx-msg-main { min-width: 0; max-width: min(78%, 660px); display: grid; gap: 3px; }',
      '.bx-msg.is-user .bx-msg-main { justify-items: end; }',
      '.bx-msg-meta { display: flex; align-items: baseline; gap: 6px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); }',
      '.bx-msg-name { font-weight: 650; color: var(--dsw-alias-label-primary); }',
      '.bx-bubble { padding: 7px 11px; border-radius: 12px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); overflow-wrap: anywhere; }',
      '.bx-msg.is-user .bx-bubble { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, var(--dsw-alias-bg-base)); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); }',
      '.bx-bubble.is-report { border-left: 3px solid var(--dsw-alias-brand-primary); }',
      '.bx-bubble.is-failed { border-color: var(--dsw-alias-state-error-primary); }',
      '.bx-text { white-space: pre-wrap; }',
      '.bx-inline-code { padding: 0 4px; border-radius: 4px; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 12px; }',
      '.bx-text a { color: var(--dsw-alias-brand-primary); }',
      '.bx-text strong { font-weight: 700; }',
      '.bx-code { margin: 6px 0; padding: 8px 10px; border-radius: 8px; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); overflow-x: auto; font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 12px; }',
      '.bx-quote { display: grid; gap: 1px; margin: 0 0 6px; padding: 4px 8px; border-left: 2px solid var(--dsw-alias-border-l2); background: color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent); border-radius: 0 6px 6px 0; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }',
      '.bx-quote-who { font-weight: 650; color: var(--dsw-alias-label-primary); font-size: 10.5px; }',
      '.bx-msg-tools { display: flex; align-items: center; gap: 3px; opacity: 0; transition: opacity .12s ease; }',
      '.bx-msg:hover .bx-msg-tools, .bx-msg:focus-within .bx-msg-tools { opacity: 1; }',
      '.bx-threadlink { border: 0; background: transparent; color: var(--dsw-alias-brand-primary); font: inherit; font-size: 11px; cursor: pointer; padding: 1px 4px; border-radius: 5px; }',
      '.bx-threadlink:hover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }',
      '.bx-replies { margin: 2px 0 2px 38px; padding-left: 10px; border-left: 1px solid var(--dsw-alias-border-l1); display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }',
      '.bx-replies .bx-msg-main { max-width: min(88%, 640px); }',
      '.bx-whisper { display: flex; align-items: center; gap: 8px; padding: 2px 8px; color: var(--dsw-alias-label-secondary); font-size: 11px; }',
      '.bx-whisper::before, .bx-whisper::after { content: ""; height: 1px; flex: 1 1 auto; background: var(--dsw-alias-border-l1); }',
      '.bx-system { justify-self: center; font-size: 11px; color: var(--dsw-alias-label-secondary); padding: 1px 8px; }',
      '.bx-livebar { flex: none; display: flex; align-items: center; gap: 8px; padding: 5px 16px; border-top: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, transparent); color: var(--dsw-alias-label-secondary); font-size: 11.5px; }',
      '.bx-live-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-warn-primary); animation: bx-pulse 1.4s ease-in-out infinite; flex: none; }',
      '@keyframes bx-pulse { 0%, 100% { opacity: .35; transform: scale(.9); } 50% { opacity: 1; transform: scale(1.08); } }',
      '.bx-composer { flex: none; padding: 8px 16px 12px; border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }',
      '.bx-composer-inner { max-width: 880px; margin: 0 auto; display: grid; gap: 6px; }',
      '.bx-composer-box { display: grid; gap: 6px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; padding: 6px 7px 6px 10px; background: var(--dsw-alias-bg-base); }',
      '.bx-composer-box:focus-within { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }',
      '.bx-composer-quote { display: flex; align-items: flex-start; gap: 8px; padding: 4px 8px; border-radius: 7px; background: var(--dsw-alias-bg-layer-2); font-size: 11.5px; color: var(--dsw-alias-label-secondary); }',
      '.bx-composer-quote-text { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-textarea { width: 100%; box-sizing: border-box; resize: none; border: 0; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13.5px; line-height: 1.5; padding: 4px 2px; min-height: 24px; max-height: 180px; outline: none; }',
      '.bx-composer-foot { display: flex; align-items: center; gap: 8px; }',
      '.bx-composer-hint { flex: 1 1 auto; min-width: 0; font-size: 10.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-page { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 16px clamp(14px, 2.6vw, 28px) 36px; }',
      '.bx-page-inner { max-width: 1080px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }',
      '.bx-page-head { display: flex; align-items: flex-start; gap: 12px; flex-wrap: wrap; }',
      '.bx-page-title { margin: 0; font-size: 17px; font-weight: 700; letter-spacing: .01em; }',
      '.bx-page-sub { margin: 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); max-width: 720px; }',
      '.bx-page-head-actions { margin-left: auto; display: flex; gap: 6px; flex-wrap: wrap; }',
      '.bx-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); padding: 12px 14px; display: grid; gap: 9px; }',
      '.bx-card-head { display: flex; align-items: center; gap: 8px; }',
      '.bx-card-title { margin: 0; font-size: 13.5px; font-weight: 650; flex: 1 1 auto; min-width: 0; }',
      '.bx-muted { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; }',
      '.bx-error { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 12px; }',
      '.bx-grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }',
      '.bx-grid3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; }',
      '.bx-form { display: grid; gap: 11px; }',
      '.bx-form-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; }',
      '.bx-field { display: grid; gap: 3px; min-width: 0; }',
      '.bx-label { font-size: 11.5px; font-weight: 650; color: var(--dsw-alias-label-primary); }',
      '.bx-hint { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }',
      '.bx-input, .bx-select { width: 100%; box-sizing: border-box; font: inherit; font-size: 13px; padding: 5px 9px; min-height: 31px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }',
      '.bx-input:focus-visible, .bx-select:focus-visible { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }',
      '.bx-textarea-field { min-height: 84px; resize: vertical; line-height: 1.55; }',
      '.bx-check { display: flex; align-items: flex-start; gap: 7px; font-size: 12.5px; padding: 3px 0; cursor: pointer; }',
      '.bx-check input { margin-top: 2px; accent-color: var(--dsw-alias-brand-primary); }',
      '.bx-animal-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(50px, 1fr)); gap: 7px; }',
      '.bx-animal-tile { display: grid; justify-items: center; gap: 2px; padding: 4px 3px; border: 2px solid transparent; border-radius: 12px; background: transparent; color: inherit; font: inherit; cursor: pointer; }',
      '.bx-animal-tile:hover { background: var(--dsw-alias-interactive-bg-hover); }',
      '.bx-animal-tile:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }',
      '.bx-animal-tile[aria-pressed="true"] { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }',
      '.bx-animal-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 9.5px; color: var(--dsw-alias-label-secondary); }',
      '.bx-swatches { display: flex; flex-wrap: wrap; gap: 6px; }',
      '.bx-swatch { width: 22px; height: 22px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0; }',
      '.bx-swatch[aria-pressed="true"] { border-color: var(--dsw-alias-label-primary); }',
      '.bx-toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }',
      '.bx-filters { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }',
      '.bx-filter { border: 1px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 3px 9px; border-radius: 999px; cursor: pointer; }',
      '.bx-filter:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }',
      '.bx-filter[aria-pressed="true"] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); }',
      '.bx-list { display: grid; gap: 7px; }',
      '.bx-row { display: flex; align-items: center; gap: 9px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-base); min-width: 0; }',
      '.bx-row:hover { border-color: var(--dsw-alias-border-l2); }',
      '.bx-row-main { flex: 1 1 auto; min-width: 0; display: grid; gap: 1px; }',
      '.bx-row-title { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-row-sub { font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-row-actions { flex: none; display: flex; align-items: center; gap: 4px; }',
      '.bx-task-row { cursor: pointer; }',
      '.bx-task-row:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }',
      '.bx-board { display: grid; grid-template-columns: repeat(3, minmax(220px, 1fr)); gap: 12px; align-items: start; }',
      '.bx-col { display: grid; gap: 7px; min-height: 160px; padding: 8px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }',
      '.bx-col.is-over { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); }',
      '.bx-col-head { display: flex; align-items: center; gap: 6px; padding: 1px 2px 4px; font-size: 11.5px; font-weight: 700; color: var(--dsw-alias-label-secondary); letter-spacing: .04em; text-transform: uppercase; }',
      '.bx-col-count { margin-left: auto; font-size: 10.5px; }',
      '.bx-kcard { display: grid; gap: 4px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); cursor: grab; }',
      '.bx-kcard:active { cursor: grabbing; }',
      '.bx-kcard:hover { border-color: var(--dsw-alias-brand-primary); }',
      '.bx-kcard-top { display: flex; align-items: center; gap: 6px; }',
      '.bx-kcard-ref { font-size: 10px; font-family: var(--dsw-font-mono, ui-monospace, monospace); color: var(--dsw-alias-label-secondary); }',
      '.bx-kcard-title { font-size: 12.5px; font-weight: 600; }',
      '.bx-kcard-desc { font-size: 11.5px; color: var(--dsw-alias-label-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }',
      '.bx-kcard-foot { display: flex; align-items: center; gap: 5px; padding-top: 2px; }',
      '.bx-board-empty { padding: 16px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 12px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 10px; }',
      '.bx-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }',
      '.bx-table th { text-align: left; font-size: 10.5px; letter-spacing: .06em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); font-weight: 650; padding: 6px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); }',
      '.bx-table td { padding: 7px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); }',
      '.bx-table tr:last-child td { border-bottom: 0; }',
      '.bx-num { font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }',
      '.bx-bars { display: flex; align-items: flex-end; gap: 3px; height: 96px; padding-top: 6px; }',
      '.bx-bar { flex: 1 1 0; max-width: 64px; min-width: 3px; border-radius: 3px 3px 0 0; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 66%, transparent); position: relative; }',
      '.bx-bar:hover { background: var(--dsw-alias-brand-primary); }',
      '.bx-stat { display: grid; gap: 1px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-base); }',
      '.bx-stat-num { font-size: 20px; font-weight: 720; font-variant-numeric: tabular-nums; }',
      '.bx-stat-label { font-size: 11px; color: var(--dsw-alias-label-secondary); }',
      '.bx-empty { display: grid; justify-items: center; gap: 6px; padding: 34px 18px; text-align: center; color: var(--dsw-alias-label-secondary); }',
      '.bx-empty-icon { opacity: .5; }',
      '.bx-empty-title { font-size: 13.5px; font-weight: 650; color: var(--dsw-alias-label-primary); }',
      '.bx-empty-hint { font-size: 12px; max-width: 380px; }',
      '.bx-backdrop { position: absolute; inset: 0; z-index: 90; background: rgba(8,10,16,.5); display: grid; place-items: center; padding: 20px; }',
      '.bx-modal { width: min(660px, 100%); max-height: min(86vh, 900px); display: flex; flex-direction: column; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-overlay); box-shadow: var(--bx-shadow); overflow: hidden; }',
      '.bx-modal.is-wide { width: min(880px, 100%); }',
      '.bx-modal-head { flex: none; display: flex; align-items: center; gap: 8px; padding: 11px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); }',
      '.bx-modal-title { margin: 0; font-size: 14px; font-weight: 700; flex: 1 1 auto; min-width: 0; }',
      '.bx-modal-body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 14px; }',
      '.bx-modal-foot { flex: none; display: flex; align-items: center; justify-content: flex-end; gap: 6px; padding: 10px 14px; border-top: 1px solid var(--dsw-alias-border-l1); }',
      '.bx-toast { position: absolute; left: 50%; bottom: 22px; transform: translateX(-50%); z-index: 120; padding: 7px 14px; border-radius: 999px; background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l2); box-shadow: var(--bx-shadow); font-size: 12.5px; max-width: 80vw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-drawer { position: absolute; top: 0; right: 0; bottom: 0; z-index: 95; width: min(440px, 92vw); display: flex; flex-direction: column; background: var(--dsw-alias-bg-overlay); border-left: 1px solid var(--dsw-alias-border-l2); box-shadow: var(--bx-shadow); }',
      '.bx-drawer-head { flex: none; display: flex; align-items: center; gap: 8px; padding: 11px 13px; border-bottom: 1px solid var(--dsw-alias-border-l1); }',
      '.bx-drawer-body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 12px 14px; }',
      '.bx-tpl { display: grid; gap: 8px; padding: 12px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }',
      '.bx-tpl-top { display: flex; align-items: center; gap: 8px; }',
      '.bx-tpl-name { font-size: 13.5px; font-weight: 700; }',
      '.bx-faces { display: flex; align-items: center; }',
      '.bx-faces .bx-avatar { margin-right: -7px; box-shadow: 0 0 0 2px var(--dsw-alias-bg-base); }',
      '.bx-faces .bx-avatar:last-child { margin-right: 0; }',
      '.bx-spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--dsw-alias-border-l2); border-top-color: var(--dsw-alias-brand-primary); animation: bx-spin .8s linear infinite; }',
      '@keyframes bx-spin { to { transform: rotate(360deg); } }',
      '.bx-only-narrow { display: inline-flex; }',
      '.bx-mono { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11.5px; }',
      '.bx-sep { height: 1px; background: var(--dsw-alias-border-l1); }',
      '.bx-rowgap { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }',
      '@media (max-width: 960px) { .bx-board { grid-template-columns: 1fr; } }',
      '@media (max-width: 820px) { .bx-side { position: absolute; inset: 0 auto 0 62px; z-index: 40; box-shadow: var(--bx-shadow); } .bx-side.is-hidden { display: none; } }',
      '@media (max-width: 720px) { .bx-rail { width: 56px; } .bx-railbtn { width: 46px; } .bx-raillabel { display: none; } .bx-side { left: 56px; } }',
    ].join('\n')

    /** Translate a key, filling {placeholders}. */
    function makeT(dictionary, fallback) {
      return (key, vars) => {
        const raw = dictionary[key] ?? fallback[key] ?? key
        return String(raw).replace(/\{(\w+)\}/g, (match, name) => (vars && vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : match))
      }
    }

    /** Join class names, dropping falsy ones. */
    function cx(...values) {
      return values.filter(Boolean).join(' ')
    }

    /** A number with locale separators. */
    function formatN(value) {
      return new Intl.NumberFormat().format(Number(value) || 0)
    }

    /** Compact tokens: 1.2k, 3.4M. */
    function formatTokens(value) {
      const n = Number(value) || 0
      if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B'
      if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M'
      if (n >= 1e3) return (n / 1e3).toFixed(1) + 'k'
      return String(n)
    }

    /** How long ago, in words. */
    function ago(at, t, now = Date.now()) {
      if (!at) return ''
      const diff = Math.max(0, now - at)
      if (diff < 60_000) return t('justNow')
      if (diff < 3_600_000) return t('minutesAgo', { n: Math.floor(diff / 60_000) })
      if (diff < 86_400_000) return t('hoursAgo', { n: Math.floor(diff / 3_600_000) })
      return t('daysAgo', { n: Math.floor(diff / 86_400_000) })
    }

    /** A short date and time. */
    function dateTime(at, lang) {
      if (!at) return ''
      try {
        return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(at))
      } catch {
        return new Date(at).toLocaleString()
      }
    }

    /** A time only. */
    function clockTime(at, lang) {
      if (!at) return ''
      try {
        return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit' }).format(new Date(at))
      } catch {
        return new Date(at).toLocaleTimeString()
      }
    }

    /** The first characters of a name, with no pinyin machinery in the browser. */
    function lettersOf(name) {
      const value = String(name ?? '').trim()
      if (value === '') return '?'
      const chars = [...value]
      if (/[\u4e00-\u9fff]/.test(chars[0])) return chars.slice(0, 2).join('')
      const words = value.split(/[\s_-]+/).filter(Boolean)
      if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
      return chars.slice(0, 2).join('').toUpperCase()
    }

    /** A one-line excerpt. */
    function excerpt(value, max = 100) {
      const text = String(value ?? '').replace(/\s+/g, ' ').trim()
      return text.length > max ? text.slice(0, max - 1) + '…' : text
    }

    /** The label of a task status. */
    function statusKey(status) {
      const map = { queued: 'taskStatusQueued', working: 'taskStatusWorking', 'needs-you': 'taskStatusNeedsYou', blocked: 'taskStatusBlocked', done: 'taskStatusDone', failed: 'taskStatusFailed', stopped: 'taskStatusStopped' }
      return map[status] ?? 'taskStatusQueued'
    }

    /** The chip class of a task status. */
    function statusTone(status) {
      if (status === 'done') return 'bx-chip-ok'
      if (status === 'failed') return 'bx-chip-err'
      if (status === 'working' || status === 'queued' || status === 'needs-you') return 'bx-chip-warn'
      return ''
    }

    /** The value of a model option. */
    function modelValue(model) {
      if (!model || !model.provider || !model.model) return ''
      return [model.provider, model.model, model.reasoningEffort || ''].join('\u0000')
    }

    /** Parse a model option value. */
    function parseModel(value) {
      if (!value) return null
      const parts = String(value).split('\u0000')
      if (parts.length < 2 || !parts[0] || !parts[1]) return null
      return { provider: parts[0], model: parts[1], ...(parts[2] ? { reasoningEffort: parts[2] } : {}) }
    }

    /** The model options of a catalog, flattened for a select. */
    function modelOptions(catalog) {
      const out = []
      for (const group of catalog?.groups ?? []) {
        for (const model of group.models ?? []) {
          out.push({ value: modelValue({ provider: group.id, model: model.id }), label: group.name + ' · ' + (model.name || model.id) })
          const efforts = model.reasoning?.efforts ?? model.reasoningEfforts ?? []
          for (const effort of efforts) {
            out.push({ value: modelValue({ provider: group.id, model: model.id, reasoningEffort: effort.id }), label: group.name + ' · ' + (model.name || model.id) + ' · ' + (effort.name || effort.id) })
          }
        }
      }
      return out
    }

    /** A tiny stroke icon. */
    const ICONS = {
      chat: 'M4 5.5h16v10H8.5L4 19z',
      teams: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 2.4-5 5-5s5 2 5 5M13 20c0-2.4 1.7-4.2 3.8-4.8',
      board: 'M4 5h5v14H4zM10.5 5h3v9h-3zM15 5h5v6h-5z',
      tasks: 'M5 6h14M5 12h14M5 18h9M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2',
      memory: 'M12 4a4 4 0 0 1 4 4v1a4 4 0 0 1 0 8v1a4 4 0 1 1-8 0v-1a4 4 0 0 1 0-8V8a4 4 0 0 1 4-4z',
      chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-7',
      clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
      settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.3 1a7 7 0 0 0-1.7-1L14.5 3h-4L10 5.6a7 7 0 0 0-1.7 1L6 5.6l-2 3.4L6.1 11a7 7 0 0 0 0 2L4 14.5l2 3.4 2.3-1a7 7 0 0 0 1.7 1L10.5 21h4l.5-2.6a7 7 0 0 0 1.7-1l2.3 1 2-3.4-2.1-1.5c.1-.3.1-.7.1-1z',
      plus: 'M12 5v14M5 12h14',
      search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
      send: 'M4 12l16-8-5 16-3-7z',
      close: 'M6 6l12 12M18 6L6 18',
      reply: 'M9 7L4 12l5 5M4 12h9a7 7 0 0 1 7 7',
      external: 'M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5',
      play: 'M7 5l12 7-12 7z',
      stop: 'M6 6h12v12H6z',
      retry: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5',
      trash: 'M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13',
      edit: 'M4 20h4L20 8l-4-4L4 16zM14 6l4 4',
      chevron: 'M9 6l6 6-6 6',
      check: 'M5 12l5 5 9-10',
      bot: 'M9 3v3M15 3v3M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM8 11h.01M16 11h.01M8 15c1.2 1 2.4 1.5 4 1.5s2.8-.5 4-1.5',
      folder: 'M3 6a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
      spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
      users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.8M17 14.2c2.4.5 4 2.6 4 5.1',
    }

    function Icon({ name, size = 16 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false',
      }, h('path', { d: ICONS[name] ?? ICONS.spark }))
    }

    function Btn({ kind = 'default', size = 'md', icon, children, className, ...rest }) {
      return h('button', {
        type: 'button',
        ...rest,
        className: cx('bx-btn', kind !== 'default' && 'bx-btn-' + kind, size === 'sm' && 'bx-btn-sm', !children && icon && 'bx-btn-icon', className),
      }, icon ? h(Icon, { name: icon, size: size === 'sm' ? 13 : 15 }) : null, children)
    }

    function Chip({ tone = '', children }) {
      return h('span', { className: cx('bx-chip', tone) }, children)
    }

    function Avatar({ bot, size = 30, busy = false }) {
      const avatar = bot?.avatar || {}
      const animal = avatar.kind === 'animal' ? ANIMAL_BY_ID[avatar.animal] : null
      const color = avatar.color || animal?.bg || '#7c5cff'
      const text = avatar.kind === 'emoji' ? avatar.text : (avatar.text || lettersOf(bot?.name))
      return h('span', {
        className: cx('bx-avatar', busy && 'is-busy', animal && 'is-animal'),
        style: { width: size + 'px', height: size + 'px', fontSize: Math.max(10, Math.round(size * 0.36)) + 'px', background: color },
        title: bot?.name || '',
        'aria-hidden': 'true',
      }, animal
        ? h('svg', { viewBox: '0 0 64 64', role: 'presentation', focusable: 'false' }, ...animal.render())
        : text)
    }

    function Spinner() {
      return h('span', { className: 'bx-spin', 'aria-hidden': 'true' })
    }

    function Field({ label, hint, children }) {
      // A group, not a <label>: several fields hold a grid of buttons, and a
      // label wrapping buttons steals their activation.
      return h('div', { className: 'bx-field', role: 'group', 'aria-label': label || undefined },
        label ? h('span', { className: 'bx-label' }, label) : null,
        children,
        hint ? h('span', { className: 'bx-hint' }, hint) : null,
      )
    }

    function Empty({ icon = 'spark', title, hint, action }) {
      return h('div', { className: 'bx-empty' },
        h('span', { className: 'bx-empty-icon' }, h(Icon, { name: icon, size: 30 })),
        h('span', { className: 'bx-empty-title' }, title),
        hint ? h('span', { className: 'bx-empty-hint' }, hint) : null,
        action || null,
      )
    }

    function Modal({ title, onClose, children, footer, wide = false }) {
      return h('div', { className: 'bx-backdrop', onMouseDown: event => { if (event.target === event.currentTarget) onClose() } },
        h('div', { className: cx('bx-modal', wide && 'is-wide'), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
          h('div', { className: 'bx-modal-head' },
            h('h3', { className: 'bx-modal-title' }, title),
            h('button', { type: 'button', className: 'bx-btn bx-btn-ghost bx-btn-icon', onClick: onClose, 'aria-label': 'close' }, h(Icon, { name: 'close', size: 15 })),
          ),
          h('div', { className: 'bx-modal-body' }, children),
          footer ? h('div', { className: 'bx-modal-foot' }, footer) : null,
        ),
      )
    }
