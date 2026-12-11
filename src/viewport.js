'use strict';

(() => {
  const { $, backingSize } = ArenaLab;

  function mountViewport() {
    const screen = $('screen');
    const bench = document.querySelector('.bench');
    const style = document.createElement('style');
    style.textContent = `
      html.arena-app, .arena-app body { margin:0; min-width:0; overflow:hidden; background:#101712; color-scheme:dark }
      .arena-app :is(.bench,#rotation,#menu,#tuning,.run-touch-actions)[hidden] { display:none !important }
      .arena-app #screen { position:fixed !important; inset:0 !important; box-sizing:border-box; width:100% !important;
        height:100% !important; height:100dvh !important; display:block !important; min-width:0; min-height:0;
        max-width:none; max-height:none; margin:0; padding:0; border:0; border-radius:0; transform:none; translate:none;
        background:#151d18; overflow:hidden }
      .arena-app #screen > :not(canvas,.run-hud) { display:none !important }
      #screen > canvas { display:block; position:absolute; inset:0; width:100% !important; height:100% !important; margin:0 !important }
      #screen::after { content:''; position:absolute; inset:0; z-index:2; pointer-events:none;
        background:radial-gradient(ellipse at center, transparent 43%, #080d09a6 100%) }
      #menu, .arena-tools { --accent:#f5c56b; --line:#c6b18445; --muted:#c3c8bc; font:15px/1.45 system-ui,sans-serif; color:#f6f2e7 }
      #menu { position:fixed; inset:0; z-index:10; display:grid; overflow:auto; overscroll-behavior:contain; box-sizing:border-box;
        padding:max(16px,env(safe-area-inset-top)) max(clamp(16px,4vw,64px),env(safe-area-inset-right))
          max(16px,env(safe-area-inset-bottom)) max(clamp(16px,4vw,64px),env(safe-area-inset-left));
        background:linear-gradient(116deg,#0b110ff2 3%,#101913d9 44%,#10150f6b 78%,#080d09df) }
      #menu::before { content:''; position:fixed; inset:0; pointer-events:none; opacity:.16;
        background:repeating-linear-gradient(90deg,transparent 0 79px,#bebcb522 79px 80px),
          url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.83' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.42'/%3E%3C/svg%3E") }
      #menu > section { position:relative; min-width:0 }
      .arena-home { display:flex; flex-direction:column; gap:28px; width:min(100%,1240px); margin-inline:auto }
      .arena-home > div { margin-block:auto }
      .arena-kicker, .arena-footer { color:var(--muted); font:12px/1.45 ui-monospace,Consolas,monospace; letter-spacing:.15em; text-transform:uppercase }
      .arena-kicker { display:flex; align-items:center; gap:10px; margin:0 0 4px }
      .arena-kicker::before { content:''; width:26px; height:1px; background:var(--accent) }
      .arena-home h1 { color:var(--accent); font-size:clamp(56px,12vw,144px); line-height:.95; letter-spacing:.035em; margin:0 }
      .arena-tagline { color:var(--muted); margin:.85rem 0 clamp(20px,5vh,56px) }
      .arena-nav { list-style:none; margin:0; padding:0; width:min(100%,360px); border-top:1px solid var(--line) }
      .arena-nav li { animation:arena-in 260ms cubic-bezier(.33,1,.68,1) backwards; animation-delay:calc(40ms * var(--i,0)) }
      .arena-nav li:nth-child(2) { --i:1 } .arena-nav li:nth-child(3) { --i:2 }
      #menu :is(button,select,input:not([type=range],[type=checkbox])), .arena-tools button { box-sizing:border-box; font:inherit; color:inherit;
        min-height:40px; padding:6px 11px; border:1px solid var(--line); border-radius:3px; background:#212c22 }
      #menu button:not(:disabled), .arena-tools button:not(:disabled) { cursor:pointer }
      #menu button:hover:not(:disabled), .arena-tools button:hover:not(:disabled) { border-color:var(--accent); color:var(--accent) }
      #menu :focus-visible, .arena-tools :focus-visible { outline:2px solid var(--accent); outline-offset:2px }
      #menu button:disabled { opacity:.55 }
      #menu .arena-nav button { position:relative; display:flex; align-items:center; gap:12px; width:100%; min-height:52px;
        text-align:left; border:0; border-bottom:1px solid var(--line); border-radius:0; background:#171f18b8; font-size:clamp(18px,3vw,24px);
        transform-origin:left center; transition:transform 120ms,background-color 120ms,color 120ms }
      #menu .arena-nav button small { font:11px ui-monospace,monospace; color:var(--accent) }
      #menu .arena-nav button::after { content:''; position:absolute; left:0; bottom:0; width:100%; height:2px;
        background:linear-gradient(90deg,var(--accent),transparent); transform:scaleX(0); transform-origin:left; transition:transform 120ms }
      #menu .arena-nav button:is(:hover,:focus-visible) { color:var(--accent); background:#2c3020; transform:translateX(2px) }
      #menu .arena-nav button:is(:hover,:focus-visible)::after { transform:scaleX(1) }
      #menu button:is(:active,.pressed):not(:disabled) { transform:scale(1.02); background:#f5c56b; color:#19190e }
      #menu .arena-nav button:is(:active,.pressed) { transform:translateX(2px) scale(1.02); background:#f5c56b; color:#19190e }
      #menu .arena-nav button:is(:active,.pressed) small { color:inherit }
      #menu.leaving { pointer-events:none; animation:arena-leave 220ms cubic-bezier(.33,1,.68,1) both }
      @keyframes arena-in { from { opacity:0; transform:translateY(8px) } }
      @keyframes arena-leave { to { opacity:0; transform:scale(1.02) } }
      .arena-footer, .arena-row { display:flex; align-items:center; flex-wrap:wrap; gap:8px 12px }
      .arena-footer { justify-content:space-between; padding-top:12px; border-top:1px solid var(--line) }
      .arena-footer [role=status] { flex-basis:100% }
      .arena-footer [role=status]:empty { position:absolute }
      .arena-panel, #menu dialog { box-sizing:border-box; width:min(100%,620px); margin:auto; padding:clamp(14px,3vw,26px);
        border:1px solid var(--line); background:#141d17f5; box-shadow:0 14px 42px #0006; color:inherit }
      #menu dialog { width:min(calc(100% - 32px),440px) }
      #menu dialog::backdrop { background:#080c0bd9 }
      .arena-panel h2 { font-size:clamp(25px,6vw,38px); line-height:1.1; margin:0 0 .65em; color:var(--accent) }
      .arena-panel small { display:block; color:var(--muted) }
      #menu .arena-panel > :last-child { margin-bottom:0 }
      .arena-panel [role=status]:empty { margin:0 }
      .arena-settings { display:grid; gap:12px; margin-block:12px }
      .arena-range { display:grid; grid-template-columns:1fr auto; gap:4px 8px }
      #menu input:is([type=range],[type=checkbox]), .run-xp progress { accent-color:#f5c56b }
      .arena-range input { grid-column:1/-1; width:100%; margin:0 }
      #menu input[name=seed] { width:8ch; font-family:ui-monospace,Consolas,monospace; text-transform:uppercase }
      .arena-mods { list-style:none; margin:.6em 0; padding:0 }
      .arena-mods li { display:flex; align-items:center; flex-wrap:wrap; gap:5px; padding:7px 0; border-top:1px solid var(--line) }
      .arena-mods li > div { flex:1 1 190px }
      .run-xp { display:flex; align-items:center; flex-wrap:wrap; gap:6px }
      .run-xp progress { width:clamp(50px,14vw,120px) }
      .run-xp[data-mastery] b { color:#f5c56b }
      .arena-tools, .arena-touch { display:none; position:fixed; z-index:6 }
      [data-arena-screen=arena] .arena-tools { display:block; top:calc(var(--hud-height) + env(safe-area-inset-top) + 8px); right:max(8px,env(safe-area-inset-right)) }
      .arena-tools #tuning { position:static; box-sizing:border-box; width:min(340px,calc(100vw - 16px)); max-height:calc(100dvh - 112px);
        overflow:auto; transform:none; margin:4px 0 0 auto; padding:12px; background:#152017f5; border:1px solid var(--line) }
      .arena-touch { left:max(8px,env(safe-area-inset-left)); right:max(8px,env(safe-area-inset-right));
        bottom:max(8px,env(safe-area-inset-bottom)); grid-template-columns:1fr auto 1fr; align-items:end; gap:6px; pointer-events:none }
      .arena-touch > :is(#move-stick,#aim-stick), .run-touch-actions > button { position:relative !important; inset:auto !important;
        display:grid !important; place-items:center; width:var(--arena-stick); min-width:0; height:auto; aspect-ratio:1;
        margin:0; transform:none; translate:none; touch-action:none; pointer-events:auto }
      .arena-touch > #aim-stick { justify-self:end }
      .run-touch-actions { display:grid; grid-template-columns:repeat(2,1fr); gap:4px }
      .run-touch-actions > button { width:clamp(44px,11vw,62px); padding:0; border:1px solid #81966e; border-radius:50%;
        background:#26382e; color:#f1f6e3; font:700 10px system-ui,sans-serif }
      @media (any-pointer:coarse) { [data-arena-screen=arena] .arena-touch:not([hidden]) { display:grid } }
      @media (prefers-reduced-motion:reduce) {
        #menu, #menu *, #menu *::after { animation:none !important; transition:none !important }
        #menu button { transform:none !important }
      }
    `;
    document.head.append(style);
    document.documentElement.classList.add('arena-app');
    document.body.prepend(screen);
    if (bench && bench !== screen) bench.hidden = true;
    $('rotation').hidden = true;
    screen.tabIndex = -1;
    return screen;
  }

  const viewportSize = screen => backingSize(screen.clientWidth, screen.clientHeight, window.devicePixelRatio);

  function observeViewport(screen, scale) {
    let timer;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const [w, h] = viewportSize(screen);
        if (w !== scale.width || h !== scale.height) scale.setParentSize(w, h);
      }, 100);
    };
    const watchDpr = () => matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener('change', () => {
      schedule();
      watchDpr();
    }, { once: true });
    new ResizeObserver(schedule).observe(screen);
    document.addEventListener('fullscreenchange', schedule);
    watchDpr();
  }

  Object.assign(ArenaLab, { mountViewport, viewportSize, observeViewport });
})();
