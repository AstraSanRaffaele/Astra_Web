export default function BookConventionStyles() {
  return (
    <style>{`
      .book-page { color: var(--astra-ink); padding: 1.8rem 0 5rem; min-height: 85vh; }
      .book-shell { width: min(1170px, 100% - var(--astra-gutter) * 2); margin: 0 auto; }
      .book-page h1 { font-size: var(--astra-title); letter-spacing: -.037em; line-height: 1.14; }
      .book-page h2 { font-size: 1.25rem; letter-spacing: -.04em; }
      .book-page :is(button,input,select) { font-family: inherit; }
      .book-heading, .book-results-head, .book-product-footer { display: flex; justify-content: space-between; gap: .75rem; }
      .book-heading { align-items: center; padding-bottom: 1.7rem; border-bottom: 1px solid var(--astra-line); }
      .book-back-link { display: inline-flex; gap: .45rem; color: var(--astra-muted); align-items: center; text-decoration: none; font-size: .82rem; margin-bottom: 1rem; }
      .book-back-link:hover { color: var(--astra-blue); text-decoration: underline; }
      .book-status { font-size: .84rem; font-weight: 550; margin-top: .75rem; color: #85430a; }
      .book-status[data-open=true] { color: var(--astra-green); }
      .book-status::before { content: ''; display: inline-block; vertical-align: .12em; width: 7px; height: 7px; border-radius: 50%; background: currentColor; margin-right: .4rem; }
      .book-history, .book-retry-button, .book-inline-button, .book-product-action, .book-order {
        background: white; border: 1px solid var(--astra-field); border-radius: var(--astra-radius);
        min-height: 40px; padding: 0 .95rem; font-size: .86rem; font-weight: 600; color: var(--astra-ink);
        display: inline-flex; align-items: center; justify-content: center; gap: .55rem;
      }
      .book-history { white-space: nowrap; margin-top: 1rem; }
      .book-page :is(.book-history,.book-product-action,.book-inline-button,.book-retry-button):hover {
        background: var(--astra-tint); color: var(--astra-blue);
      }
      .book-product-action[aria-pressed=true], .book-order { background: var(--astra-blue); color: white; border-color: var(--astra-blue); }
      .book-order:hover { background: var(--astra-navy); }
      .book-order:disabled { background: var(--astra-line); color: var(--astra-ink); border-color: transparent; }
      .book-shop { margin-top: 1.35rem; }
      .book-store {
        display: grid; grid-template-columns: minmax(0,1fr) clamp(17rem,24vw,316px);
        column-gap: clamp(2rem,4vw,3.25rem); align-content: start;
      }
      .book-store > :is(.book-heading, .book-notices, .book-shop, .book-info) { grid-column: 1 / -1; }
      .book-toolbar { display: grid; grid-template-columns: 1fr .73fr 1.1fr; gap: 1.15rem; margin-bottom: 1.65rem; }
      .book-toolbar > * { min-width: 0; }
      .book-toolbar label { font-size: .81rem; font-weight: 620; color: #354769; display: block; }
      .book-toolbar input,.book-toolbar select { width: 100%; height: 44px; margin-top: .5rem; display: block; border: 1px solid var(--astra-field); border-radius: 4px; background: white; color: var(--astra-ink); font-size: .89rem; padding: 0 .65rem; text-overflow: ellipsis; }
      .book-toolbar input { padding-inline: 2.45rem; }
      .book-toolbar input::-webkit-search-cancel-button { display: none; }
      .book-search-field { position: relative; }
      .book-search-field > svg { position: absolute; top: 13px; left: .85rem; color: var(--astra-muted); }
      .book-search-field button { position: absolute; inset: 0 0 0 auto; width: 40px; border: 0; background: transparent; color: var(--astra-muted); }
      .book-results-head { align-items: center; height: 50px; border-bottom: 1px solid var(--astra-line); }
      .book-results-head [role=group] { display: flex; gap: clamp(.85rem,2vw,1.7rem); }
      .book-results-head button { height: 50px; border: none; color: var(--astra-muted); border-bottom: 2px solid transparent; background: transparent; font-size: .89rem; font-weight: 600; }
      .book-results-head button:hover, .book-results-head button[aria-pressed=true] { color: var(--astra-blue); border-color: currentColor; }
      .book-results-head small { margin-left: .2rem; }
      .book-sort { display: flex; align-items: center; position: relative; gap: .4rem; color: var(--astra-muted); }
      .book-sort select { font-size: .85rem; font-weight: 550; background: transparent; border: 0; height: 42px; color: inherit; }
      .book-sr { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
      .book-product-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 2.15rem 1.3rem; padding-top: 1.4rem; }
      .book-product-card { display: flex; flex-direction: column; min-width: 0; gap: .95rem; justify-content: space-between; }
      .book-inspect { display: flex; flex-direction: column; flex: 1; text-align: left; border: none; background: none; color: inherit; overflow-wrap: anywhere; }
      .book-inspect:hover .book-name { text-decoration: underline; text-underline-offset: .17em; }
      .book-product-media {
        position: relative; display: grid; place-items: center; aspect-ratio: 1.21; width: 100%; overflow: hidden;
        border-radius: 4px; background: linear-gradient(130deg,#f7f6f4,#efedec);
      }
      .book-product-card:nth-child(3n+2) .book-product-media { background: linear-gradient(130deg,#f1f6f5,#e8eeed); }
      .book-product-card:nth-child(3n) .book-product-media { background: linear-gradient(130deg,#f3f5f8,#eaedf4); }
      .book-jacket { height: 100%; width: 100%; object-fit: contain; }
      .book-product-media .book-jacket { position: absolute; inset: 10%; width: 80%; height: 80%; filter: drop-shadow(4px 5px 5px #0e14242f); }
      .book-fallback { display: grid; grid-template-rows: 1fr 54%; color: white; container-type: size; overflow: hidden; box-shadow: inset 3px 0 2px #ffffff38, inset 5px 0 1px #0001; }
      .book-product-media .book-fallback { width: auto; margin: auto; aspect-ratio: .69; }
      .book-fallback > span { align-self: start; margin: 13% 9% 0; padding-top: 6%; border-top: 1px solid #fff9; font-size: 11cqw; font-weight: 750; line-height: 1.06; letter-spacing: -.025em; overflow-wrap: anywhere; }
      .book-fallback svg { width: 100%; height: 100%; color: #ffebb1; }
      .book-pack { position: absolute; bottom: .55rem; left: .55rem; padding: .3rem .42rem; border-radius: 3px; border: 1px solid var(--astra-line); display: inline-flex; align-items: center; gap: .35rem; font-size: .7rem; font-weight: 600; background: white; }
      .book-name, .book-fallback > span {
        display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden;
      }
      .book-name {
        margin-top: .9rem; font-size: 1.04rem; letter-spacing: -.025em; font-weight: 700;
        line-height: 1.32; text-wrap: pretty;
      }
      .book-meta { display: block; font-size: .8rem; color: var(--astra-muted); margin-top: auto; padding-top: .4rem; }
      .book-product-action { padding: 0; width: 38px; min-height: 38px; flex-shrink: 0; color: var(--astra-blue); }
      .book-product-footer { align-items: flex-start; gap: .25rem; }
      .book-price { display: flex; flex-wrap: wrap; align-items: baseline; gap: .15rem .5rem; font-variant-numeric: tabular-nums; }
      .book-price strong { font-size: 1.05rem; letter-spacing: -.03em; }
      .book-price s { color: var(--astra-muted); font-size: .8rem; }
      .book-price :is(small,span) { width: 100%; font-size: .77rem; font-weight: 550; color: var(--astra-green); }
      .book-price span { color: #88420b; }
      [role="dialog"]:has(.book-detail) > header h2 {
        font-size: clamp(1.05rem, min(5vw, 4.5svh), 1.4rem); line-height: 1.26; text-wrap: pretty;
      }
      .book-detail { display: grid; gap: 1rem; line-height: 1.55; font-size: .93rem; }
      .book-detail .book-product-media { height: 245px; aspect-ratio: auto; }
      .book-detail .book-price strong { font-size: 1.35rem; }
      .book-detail p { white-space: pre-line; }
      .book-detail li { padding: .85rem 0; border-top: 1px solid var(--astra-line); list-style: none; }
      .book-detail small { display: block; color: var(--astra-muted); }
      .book-info { margin-top: 3.5rem; }
      .book-info > div { max-width: 800px; }
      .book-info h2 { margin-bottom: 1rem; }
      .book-info details { border-top: 1px solid var(--astra-line); font-size: .91rem; }
      .book-info summary { padding: 1rem 0; font-weight: 600; display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
      .book-info summary::after { content: "+"; color: var(--astra-muted); font-size: 1.1rem; }
      .book-info details[open] summary::after { content: "−"; }
      .book-info p { line-height: 1.6; margin-bottom: 1.2rem; color: var(--astra-muted); }
      .book-info > p { display: flex; align-items: center; gap: .5rem; border-top: 1px solid var(--astra-line); margin: 2.5rem 0 0; padding-top: 1.25rem; font-size: .8rem; }
      .book-notice { margin-top: 1rem; display: flex; gap: .75rem; padding: 1rem; color: var(--astra-green); background: #eff8f3; font-size: .88rem; line-height: 1.55; border-left: 3px solid currentColor; }
      .book-notice svg { flex: none; }
      .book-notice.warning { background: #fff8e9; color: #784408; }
      .book-loading p { color: var(--astra-muted); margin-block: 1.5rem; }
      .book-empty-catalog,.book-error-state { display: grid; gap: .9rem; justify-items: start; padding-block: 3rem; }
      .book-empty-title { font-weight: 700; }
      .book-empty-copy { color: var(--astra-muted); }
      @media (max-width: 1110px) {
        .book-product-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
      }
      @media (max-width: 880px) {
        .book-store {
          display: flex; flex-direction: column;
          width: 100%; padding-inline: var(--astra-gutter);
          min-height: calc(100svh - 70px); padding-bottom: 0;
        }
        .book-store .book-info { padding-bottom: 2.5rem; }
        .book-toolbar { grid-template-columns: 1.2fr 1fr; gap: .8rem; }
        .book-toolbar > div { grid-column: 1/-1; }
        .book-page :focus-visible { scroll-margin-block-end: calc(100px + env(safe-area-inset-bottom, 0px)); }
      }
      @media (max-width: 600px) {
        .book-page { padding-top: 1.2rem; }
        .book-heading { display: grid; grid-template-columns: 1fr auto; gap: .2rem; padding-bottom: 1rem; }
        .book-heading > div { display: contents; }
        .book-back-link { grid-column: 1/-1; margin-bottom: .35rem; }
        .book-heading .book-history { grid-row: 2; grid-column: 2; margin-top: 0; }
        .book-heading .book-status { grid-column: 1/-1; margin-top: 0; }
        .book-heading h1 { font-size: clamp(1.25rem,6.15vw,1.65rem); }
        .book-history { border: 0; padding: 0; font-size: .77rem; color: var(--astra-blue); }
        .book-history svg { display: none; }
        .book-status { font-size: .76rem; margin-top: .55rem; }
        .book-toolbar { gap: .7rem; margin-bottom: .85rem; }
        .book-toolbar input, .book-toolbar select { padding-inline: .35rem; }
        .book-toolbar input { padding-inline: 2.3rem; }
        .book-toolbar { grid-template-columns: minmax(0, 1fr); gap: .75rem; }
        .book-toolbar select { padding-inline: .5rem; }
        .book-toolbar label { font-size: .75rem; }
        .book-product-grid { gap: 1.65rem .8rem; padding-top: 1rem; }
        .book-product-media { aspect-ratio: .98; }
        .book-name { font-size: .96rem; margin-top: .65rem; }
        .book-price strong { font-size: .95rem; }
        .book-meta, .book-price s, .book-price :is(small,span) { font-size: .73rem; }
        .book-product-card { gap: .75rem; }
        .book-results-head button { font-size: .84rem; }
        .book-sort { width: 40px; justify-content: center; }
        .book-sort select { position: absolute; inset: 0; width: 100%; opacity: 0; }
        .book-sort:focus-within { outline: 2px solid var(--astra-blue); }
      }
    `}</style>
  );
}
