# Collection review

## Scope

The case register, case detail, emergency applications, order lists, directories, profiles, About page and case editor use the shared site width, theme and typography. The register separates a single October term from the all-terms search. The individual case view places information about disposition alongside dated milestones and materials. At 860 CSS pixels and below, keyboard and document order put the timeline and materials immediately after the disposition. The issue and related records follow. A date attached to an interim order can appear without a final disposition.

People who follow a case without signing in get the same explanation in each entry point. Closing that dialog leaves the public case available. Account changes clear open editor panels, including minimized panels and private previews. The administrator claim is checked before showing editing controls and again at entry. Firebase permission checks continue to govern saves and publication.

## Reproducible checks

Run `node scripts/check_collection_browser.cjs` with Playwright on the Node module path, local Chrome installed and generated reader indexes in place. Set `NINEFOLD_BUILD_DIR` to target the packaged directory instead of dist. Set `COLLECTION_EVIDENCE` to an output directory outside the deployed files to save route screenshots and the layout issue report. The check serves local files through Playwright request interception at the /ninefold/ prefix. The injected authentication fixture is confined to the test. It never writes public content, changes roles or submits credentials.

## Self-guided findings, December 28, 2026

- The first phone pass exposed term and order controls too narrow to read. The revised filters put search across the available width. The single-column fallback also covers magnified text. A later integration pass exposed an older fixed-height rule that clipped the register and case after the first screen. The shared page now grows with its contents. The suite measures both dimensions.
- The Chrome run covered 18 list and profile routes, including five cases, at 17 widths between 320 and 1440 CSS pixels and again with 200% CSS zoom. It checked horizontal overflow, hidden vertical content, narrow controls, unnamed actions and gutters. The rerun found zero layout issues. Screenshots were inspected for the 390 and 1120 layouts and for selected dark-theme routes.
- The phone keyboard walkthrough searched for Roberts, recovered from an empty result, filtered the justice profile, expanded emergency docket history and opened the amicus section for Postal Service v. Konan. The pending application 26A841 retained its December 11 order without presenting it as a final decision. A partial search for “konan” in the prior term found 24-351. The empty-result controls then broadened and cleared the search.
- The guest Follow prompt closed with Escape. The fixture's ordinary member had no visible editing controls. The administrator opened the editor at 1120, 390 and 320 widths and previewed an unpublished title. Switching back to the ordinary member removed the editor and restored the original case title.

These are local Chrome runs with simulated accounts. They do not establish live Firebase access, successful publication, physical phone behavior, independent user testing, Firefox or WebKit behavior. CSS zoom is a stress test for reflow and differs from native browser zoom.
