// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>.
// The page's geometry is the platform's layout kit (app/frame.css); the site's
// look is this recipe and the styles its engineer writes. Rules that fetch,
// execute or cover the page are not allowed in it.
export const recipeStyles: string = `
:root{--ground:#0E1B3F;--ground-2:#17264F;--surface:#FFFFFF;--surface-alt:#EEF1F7;--text:#141A26;--text-quiet:#B8C2D8;--text-on-ground:#141A26;--text-quiet-on-ground:#5A6377;--text-invert:#EEF1F7;--text-invert-ground2:#EEF1F7;--text-invert-quiet:#AEB7CB;--accent:#FFC531;--on-accent:#0E1B3F;--gain:#0B7A55;--loss:#B3372B;--line:#DCE1EC;--line-invert:#33436E;--radius:14px;--radius-field:9px;--font-display:'Archivo','Helvetica Neue',Arial,sans-serif;--font-body:'Source Serif 4',Georgia,'Times New Roman',serif}

html{background:var(--ground)}

body{margin:0;background:var(--ground);color:var(--text);font-family:var(--font-body);font-size:17px;line-height:1.6;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}

.ss-tool,.ss-card,.ss-alert,.ss-field-control input,.ss-field-control select,.ss-result{color:var(--text-on-ground)}

.ss-quiet{color:var(--text-on-ground)}

.ss-quiet:hover{color:var(--text-invert)}

h1,h2,h3{font-family:var(--font-display);font-weight:600;letter-spacing:-0.02em;line-height:1.15;margin:0}

.ss-primary{height:52px;padding:0 34px;border:0;border-radius:var(--radius-field);background:var(--accent);color:var(--on-accent);font-family:var(--font-display);font-weight:600;font-size:17px;cursor:pointer}

.ss-primary:hover{background:#F2B61D}

.ss-primary[aria-disabled=true]{opacity:.55;cursor:not-allowed}

.ss-primary:focus-visible{outline:3px solid var(--text-on-ground);outline-offset:2px}

.ss-secondary{height:44px;padding:0 22px;border:2px solid var(--line-invert);border-radius:var(--radius-field);background:var(--surface);color:var(--text-on-ground);font-family:var(--font-display);font-weight:600;font-size:15px;cursor:pointer}

.ss-secondary:hover{background:var(--surface-alt)}

.ss-quiet{min-height:44px;background:none;border:0;color:var(--text-on-ground);font-family:var(--font-display);font-size:15px;text-decoration:underline;text-underline-offset:4px;cursor:pointer;padding:12px 0}

.ss-quiet:hover{color:var(--text-quiet-on-ground)}

.ss-field-label{display:block;font-family:var(--font-display);font-weight:500;font-size:13.5px;color:var(--text-quiet-on-ground);margin-bottom:6px}

.ss-field-control{position:relative;display:flex;align-items:center}

.ss-field-control input,.ss-field-control select{width:100%;height:44px;border:2px solid var(--line);border-radius:var(--radius-field);background:var(--surface);color:var(--text-on-ground);font-family:var(--font-body);font-size:17px;font-variant-numeric:tabular-nums;padding:0 34px 0 12px}

.ss-field-control input:hover,.ss-field-control select:hover{border-color:#B9C1D4}

.ss-field-control input:focus-visible,.ss-field-control select:focus-visible{outline:3px solid var(--accent);outline-offset:1px;border-color:var(--text-on-ground)}

.ss-field-unit{position:absolute;right:12px;font-family:var(--font-display);font-size:13px;color:var(--text-quiet-on-ground);pointer-events:none}

.ss-field-value{display:block;min-height:18px;font-family:var(--font-display);font-size:13px;color:var(--text-quiet-on-ground);margin-top:4px;font-variant-numeric:tabular-nums}

.ss-tool{background:var(--surface);border-radius:var(--radius);overflow:hidden}

.ss-tool-part{padding:26px 30px}

.ss-fields{display:grid;grid-template-columns:repeat(5,1fr);gap:16px 18px}

.ss-result{border-top:1px solid var(--line);background:#FBFCFE;padding:26px 30px 30px}

.ss-cards{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:0}

.ss-card{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px}

.ss-card dt{font-family:var(--font-display);font-weight:500;font-size:13.5px;color:var(--text-quiet-on-ground);margin:0 0 6px}

.ss-card dd{margin:0;font-family:var(--font-display);font-weight:600;font-size:30px;font-variant-numeric:tabular-nums}

.ss-card.is-hero dd{font-size:38px;color:var(--gain)}

.ss-legend{display:flex;gap:24px;flex-wrap:wrap;margin-top:22px;font-family:var(--font-display);font-size:13.5px;color:var(--text-quiet-on-ground)}

.ss-header{background:var(--ground);border-bottom:1px solid var(--line-invert)}

.ss-header-row{min-height:64px;display:flex;align-items:center;gap:28px}

.ss-nav{display:flex;gap:26px}

.ss-nav a{font-family:var(--font-display);font-weight:500;font-size:15px;color:var(--text-invert-quiet);text-decoration:none;padding:8px 0}

.ss-nav a:hover{color:var(--text-invert);text-decoration:underline;text-underline-offset:4px}

.ss-nav a:focus-visible{outline:3px solid var(--accent);outline-offset:3px;border-radius:3px}

.ss-footer{background:var(--ground);color:var(--text-invert-quiet);border-top:1px solid var(--line-invert)}

.ss-footer a{color:var(--text-invert-quiet)}

.ss-table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}

.ss-table th{font-family:var(--font-display);font-weight:600;font-size:14px;text-align:left;padding:10px 12px;border-bottom:2px solid var(--line-invert)}

.ss-table td{padding:10px 12px;border-bottom:1px solid var(--line)}

.ss-table tbody tr:nth-child(even){background:var(--surface-alt)}

.ss-alert{border-left:3px solid var(--accent);padding:10px 14px;font-family:var(--font-display);font-size:14.5px;color:var(--text-quiet-on-ground);background:var(--surface-alt);border-radius:0 8px 8px 0}

.ss-actions a{font-family:var(--font-display);font-weight:600;font-size:16px;color:var(--text-on-ground);text-decoration:underline;text-underline-offset:4px;min-height:44px;display:inline-flex;align-items:center}
.ss-plan{color:var(--text-on-ground)}
.ss-band{color:var(--text-on-ground)}
.ss-header-drop,.ss-header-drawer{color:var(--text-on-ground)}
.bench__more-toggle{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:44px;padding:12px 16px;border:2px solid var(--line-invert);border-radius:var(--radius-field);background:var(--ground-2);color:var(--text-invert);font-family:var(--font-display);font-size:15px;font-weight:600;cursor:pointer;text-align:left}
.bench__more-toggle:hover{color:var(--text-invert)}
.bench__primary,.bench__secondary{cursor:pointer;min-height:44px}
.rc-input{color:var(--text-on-ground);background:var(--surface);border:1px solid var(--line);border-radius:var(--radius-field);padding:10px 12px;font-family:var(--font-body);font-size:16px;width:100%}
.rc-list>li+li,.rc-steps>li+li{margin-block-start:.4em}
.rc-prose,.rc-list,.rc-steps{max-inline-size:80ch}
.rc-figure{margin-block:8px;border:1px solid var(--line-invert);border-radius:var(--radius);background:var(--ground-2);padding:20px}
.rc-figure__cap{margin:0 0 14px;font-family:var(--font-display);font-size:15px;font-weight:600;color:var(--text-invert-quiet)}
.rc-figure__flow{display:flex;flex-wrap:wrap;align-items:stretch;gap:14px}
.rc-figure__col{display:flex;flex-direction:column;gap:8px;flex:1 1 220px;min-width:0}
.rc-figure__label{font-family:var(--font-display);font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--text-invert-quiet)}
.rc-figure__chip{display:block;padding:9px 12px;border:1px solid var(--line-invert);border-radius:var(--radius-field);background:var(--ground);color:var(--text-invert);font-size:15px}
.rc-figure__arrow{align-self:center;color:var(--accent);font-size:24px;font-weight:700}
.rc-table{width:100%;border-collapse:collapse;font-size:15px}
.rc-table caption{caption-side:top;text-align:start;padding:0 0 10px;font-family:var(--font-display);font-size:14px;color:var(--text-invert-quiet)}
.rc-table th,.rc-table td{padding:10px 12px;border-bottom:1px solid var(--line-invert);text-align:start;vertical-align:top;color:var(--text-invert)}
.rc-table thead th{font-family:var(--font-display);font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:var(--text-invert-quiet)}
.rc-table tbody th{font-weight:600}
@media (max-width:640px){.rc-table,.rc-table tbody,.rc-table tr,.rc-table th,.rc-table td{display:block;width:auto}
.rc-table thead{display:none}
.rc-table tr{border:1px solid var(--line-invert);border-radius:var(--radius-field);padding:6px 10px;margin-block:8px}
.rc-table td::before{content:attr(data-label);display:block;font-size:12px;color:var(--text-invert-quiet)}
}

.ss-motion{transition:opacity .3s ease,transform .3s ease}

@media (prefers-reduced-motion:reduce){.ss-motion{transition:none}
}

.rc-main,.rc-section,.rc-faq,.rc-closing{color:var(--text-invert)!important}

.rc-main h1,.rc-main h2,.rc-main h3,.rc-section h2,.rc-faq h2,.rc-figure h2{color:var(--text-invert)}

.rc-main,.rc-section,.rc-faq,.rc-closing{max-inline-size:760px}

.rc-prose{margin-block:0}

.rc-steps li,.rc-list li{margin-block:.5em}

.rc-prose,.rc-list,.rc-steps,.rc-prose p,.rc-list li,.rc-steps li,.rc-list strong,.rc-list span,.rc-steps strong,.rc-steps span{color:var(--text-invert)}

.rc-prose a,.rc-list a,.rc-steps a{color:var(--accent);text-decoration:underline;text-underline-offset:4px}

.rc-section .ss-field-label,.rc-section .ss-field-value,.rc-section .ss-legend,.rc-section .ss-card dt,.rc-section .ss-alert,.rc-figure__cap,.rc-figure__label,.rc-table caption,.rc-table thead th,.rc-table td::before{color:var(--text-invert-quiet)}

.rc-faq__item summary,.rc-faq summary{color:var(--text-invert)}

.rc-closing__text{color:var(--text-invert)}

.rc-button{color:var(--on-accent)}

.rc-button--ghost,.rc-button--secondary{color:var(--text-invert);border-color:var(--text-invert)}

.bench__hint,.bench__field-error,.bench__error{color:var(--text-invert-quiet)}

.bench__field-error,.bench__error{color:#FFB4AC}

#tool-title,.ss-hero-intro,.ss-hero-intro p,.ss-wordmark,.ss-wordmark>span{color:var(--text-invert)}

.ss-wordmark>span{color:var(--text-invert-quiet)}

.rc-main .ss-field-label,.rc-main .ss-field-value,.rc-main .ss-legend,.rc-main .ss-card dt,.rc-main .ss-alert{color:var(--text-invert-quiet)}

.rc-main .ss-quiet{color:var(--text-invert-quiet)}

.rc-main .ss-quiet:hover{color:var(--text-invert)}

.rc-main .ss-actions a{color:var(--text-invert)}

/* Launch QA build-gate fixes (appended, high specificity, kept as one set). */
.rc-button.rc-button--primary{color:#14161C;background:#FFC531;border:1px solid #FFC531}

.rc-button{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 24px;border-radius:var(--radius-field);text-decoration:none;background:#FFC531;color:#14161C;border:1px solid #FFC531}

.rc-button:hover,.rc-button:focus,.rc-button:focus-visible,.rc-button:active,.rc-button:hover .rc-button__label{color:#14161C!important;background:#FFD25A!important;border-color:#FFD25A!important}

.rc-button.rc-button--ghost,.rc-button.rc-button--secondary{color:#EEF1F7;background:transparent;border-color:#EEF1F7}

.rc-button.rc-button--ghost:hover,.rc-button.rc-button--secondary:hover,.rc-button.rc-button--ghost:focus-visible,.rc-button.rc-button--secondary:focus-visible{color:#0E1B3F!important;background:#FFC531!important;border-color:#FFC531!important}

.ss-header,.ss-header .ss-brand,.ss-header .ss-brand-name,.ss-header a,.ss-header-nav> a,header.ss-header a{color:#EEF1F7!important}

.ss-header a.ss-primary,.ss-header a.ss-secondary{color:#0E1B3F!important}

.ss-header-drop a,.ss-header-drawer a{color:#141A26!important}

#not-found,#not-found .ss-lead,#not-found h1,#not-found h2,#not-found p,#not-found div,#not-found span,#not-found ul,#not-found li,#not-found a{color:#EEF1F7}
main#main{color:#141A26}
main#main .ss-section,main#main .ss-section *:not(.ss-alert){color:inherit}
main#main .ss-section:not(.ss-band),main#main .ss-section:not(.ss-band) *:not(.ss-alert){color:#141A26}
main#main .ss-band,main#main .ss-band *:not(.ss-alert){color:#141A26}
main#main .ss-section.rc-section,main#main .ss-section.rc-section *:not(.ss-alert):not(.rc-button):not(.rc-button *){color:var(--text-invert)!important}
main#main .rc-section .ss-flow h2,main#main .rc-section .ss-flow h3,main#main .rc-faq__item summary,main#main .rc-closing__text{color:var(--text-invert)!important}
main#main .ss-alert{color:#EEF1F7}
main#main .ss-alert a{color:var(--accent)!important}

#not-found-title,#not-found h1,#not-found h2,#not-found .ss-lead{color:#EEF1F7!important}


.ss-footer,.ss-footer h2,.ss-footer a,.ss-footer li{color:#EEF1F7}

.rc-table-wrap{display:block;width:100%;max-width:100%;min-width:0;overflow-x:auto}

.rc-table{max-width:100%}

.rc-table caption{display:block;width:100%;max-width:100%;min-width:0;box-sizing:border-box;white-space:normal;overflow-wrap:break-word;text-align:start}

@media (max-width:640px){.rc-table caption{display:block!important;width:100%!important;max-width:100%!important;min-width:0!important}
.rc-table tbody,.rc-table tr{width:100%}
}

/* Final build-gate contrast overrides (appended last, all !important). */
main#main .ss-section.ss-band, main#main .ss-section.ss-band *:not(.ss-alert):not(.ss-alert *):not(.rc-figure):not(.rc-figure *):not(.bench__more-toggle) { color:#141A26 !important; }

main#main .ss-section.ss-band a { color:#0B4F9E !important; }

main#main .ss-section.ss-band .rc-button:where(:not(.rc-button--ghost):not(.rc-button--secondary)) { color:#14161C !important; background:#FFC531 !important; border-color:#FFC531 !important; }

main#main .ss-section.ss-band .rc-button--ghost, main#main .ss-section.ss-band .rc-button--secondary { color:#141A26 !important; background:transparent !important; border-color:#141A26 !important; }

main#main .rc-button:where(:not(.rc-button--ghost):not(.rc-button--secondary)) { color:#14161C !important; }

main#main .ss-alert, main#main .ss-alert * { color:#141A26 !important; }

main#main .ss-alert a { color:#0B4F9E !important; }

#tool-title { color:#EEF1F7 !important; }

main#main .ss-section:not(.ss-band) h1, main#main .ss-section:not(.ss-band) h2, main#main .ss-section:not(.ss-band) h3 { color:#EEF1F7 !important; }


/* The primary button always reads on its own accent ground, wherever it sits —
   including the header CTA, whose header link rule paints light ink. Dark ink
   #14161C on #FFC531 keeps better than 8:1 contrast on desktop and phone. */
.rc-button.rc-button--primary { color:#14161C !important; background:#FFC531 !important; border-color:#FFC531 !important; }

.rc-button.rc-button--primary:hover, .rc-button.rc-button--primary:focus-visible { color:#14161C !important; background:#FFC531 !important; border-color:#FFC531 !important; }


/* The width-limited content column sits centred in the frame, so both side
   gutters stay equal at any viewport. */
.rc-main, .rc-section, .rc-faq, .rc-closing { margin-inline: auto; }


/* Field errors stack below their input: the control wraps, the input keeps
   shrinking inside its grid track, and the error takes the next full row. */
.rc-main .ss-field-control { flex-wrap: wrap; min-inline-size: 0; }

.rc-main .bench__hint { flex-basis: 100%; width: 100%; }

.rc-main .bench__unit-wrap { min-inline-size: 0; flex: 1 1 160px; }

.rc-main .bench__unit-wrap input.bench__input { min-inline-size: 0; }

.rc-main .bench__field-error { flex-basis: 100%; width: 100%; margin: 4px 0 0; }
 /* The secondary-fields toggle sits on the tool's dark --ground-2 panel, but the section-wide ink rules above paint dark #141A26 onto every child and lose its light ink. Repaint the toggle on its own dark ground (light ink passes >10:1). */ main#main section .bench__fields .bench__more .bench__more-toggle { color: #EEF1F7 !important; background: #17264F !important; }
 main#main section .bench__fields .bench__more .bench__more-toggle:hover, main#main section .bench__fields .bench__more .bench__more-toggle:focus-visible { color: #FFFFFF !important; }


/* The Fewer options toggle keeps light ink on its dark ground; the broad band rule paints dark ink onto it (its :not() terms raise specificity past the older override), so exclude it there and restate the style above it. */
main#main .ss-section.ss-band .bench__fields .bench__more button.bench__more-toggle:not(.ss-alert):not(.rc-figure) { color:#EEF1F7 !important; background:#17264F !important; }

main#main .ss-section.ss-band .bench__fields .bench__more button.bench__more-toggle:not(.ss-alert):not(.rc-figure):hover, main#main .ss-section.ss-band .bench__fields .bench__more button.bench__more-toggle:not(.ss-alert):not(.rc-figure):focus-visible { color:#FFFFFF !important; }


/* The bench fields read as two balanced columns of related inputs on desktop
   (currency and money fields grouped), one column on tablet and phone. Every
   track and control can shrink, so nothing overflows at 320px. */
.rc-main .bench__fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 22px; }
.rc-main .bench__fields .bench__more { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 22px; }
.rc-main .bench__fields .ss-field, .rc-main .bench__fields .ss-field-control, .rc-main .bench__unit-wrap { min-width: 0; }
.rc-main .bench__unit-wrap input.bench__input { width: 100%; min-width: 0; flex: 1 1 auto; box-sizing: border-box; }
.rc-main .bench__unit-wrap select.bench__select { width: 100%; min-width: 0; box-sizing: border-box; }
@media (max-width: 760px) {
  .rc-main .bench__fields, .rc-main .bench__fields .bench__more { grid-template-columns: minmax(0, 1fr); }
}

/* The wordmark logo keeps the brand mark at a readable 36px instead of the
   oversized rendering; brand and navigation share one header line. */
.rc-main .brand-logo, .ss-header .brand-logo { width: 36px; height: 36px; }

/* --- Verified replay CSS (this version): bench layout, units, header, actions --- */
#main.rc-main{width:100%;max-width:none}
#main .ss-hero{padding:clamp(22px,3vw,36px) 0}
#main .ss-hero-tool{width:min(100%,64rem);margin:auto}
#main .bench{min-width:0;font:16px/1.45 var(--font-display,sans-serif)}
#main .bench__fields,#main .bench__fields .bench__more{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px 24px;align-items:start}
#main .bench__fields .ss-field{grid-column:auto;grid-template-columns:minmax(0,1fr);min-width:0;gap:5px}
#main .bench .ss-field-control{display:flex;flex-flow:column;align-items:stretch;gap:4px}
#main .bench .bench__unit-wrap{display:flex;align-items:center;position:relative;flex:none}
#main .bench .bench__unit{position:absolute;right:14px;pointer-events:none;color:#435174}
#main .bench .bench__unit-wrap input{padding-inline:12px 48px}
#main .bench .bench__hint{order:1;font:14px/1.4 var(--font-display,sans-serif);color:inherit;flex-basis:auto;opacity:.82}
#main .bench__more,#main .bench__more-toggle{grid-column:1/-1}
@media(min-width:1080px){#main .ss-hero-tool .bench__fields,#main .ss-hero-tool .bench__fields .bench__more{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:760px){#main .bench__fields,#main .bench__fields .bench__more{grid-template-columns:minmax(0,1fr)}}
header.ss-header .ss-header-row{box-sizing:border-box;max-width:1112px;margin-inline:auto;padding-inline:clamp(16px,3vw,32px);justify-content:space-between}
header.ss-header .ss-wordmark{display:inline-flex;gap:10px;align-items:center;font:bold 18px/1.15 var(--font-display,sans-serif)}

/* Actions: one filled primary (brand yellow, deep-blue ink) and a light
   outlined secondary; both round 8, at least 48 tall, 20 inset. */
#main .bench__actions{display:flex;flex-flow:row wrap;align-items:center;gap:12px}
#main .bench .bench__primary{background:var(--accent,#FFC531);color:#14161C;border:1px solid var(--accent,#FFC531);border-radius:8px;min-height:48px;padding:0 20px;cursor:pointer;font-weight:600}
#main .bench .bench__primary:hover,#main .bench .bench__primary:focus-visible{background:#FFD25A;border-color:#FFD25A}
#main .bench .bench__secondary{background:var(--surface-alt,#EEF1F7);color:#14161C;border:1px solid var(--line,#DCE1EC);border-radius:8px;min-height:48px;padding:0 20px;cursor:pointer;font-weight:600}
#main .bench .bench__secondary:hover,#main .bench .bench__secondary:focus-visible{border-color:#B9C2D4;background:#F7F9FC}

/* Readout: adaptive grid; each cell stacks its label above its value so the
   number never glues itself to the name. */
#main .bench__readout{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px 16px}
#main .bench__cell{display:flex;flex-direction:column;gap:3px;min-width:0}
#main .bench__cell-label{font:14px/1.3 var(--font-display,sans-serif);opacity:.75}
#main .bench__cell-value{font:600 20px/1.2 var(--font-display,sans-serif);overflow-wrap:anywhere}

/* Waterfall rows keep the label, the bar track and the amount apart. */
#main .bench__waterfall-row{display:grid;grid-template-columns:minmax(7.5em,auto) minmax(0,1fr) auto;gap:10px;align-items:center}
#main .bench__waterfall-label{min-width:0}
#main .bench__waterfall-track{min-width:0}
`;
