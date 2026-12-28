# Reading workspace

## Working with a source

The case title opens its public record. **Exit** keeps the open tabs. **Documents** opens another filing and **Contents** jumps to a heading. On phones the six reader tools occupy one row. An opened panel replaces the visible text area until the panel closes, keeping the document in place. The player reserves its measured height below the document. **Minimize** frees space while keeping audio loaded. **View** provides reading and PDF modes, an original file link when available, page navigation, size, typeface, spacing, line width, color and full screen where supported.

**Find** and Ctrl or Command + F search within the active document. Enter advances and Shift + Enter moves back. Escape closes the bar. Reading mode maps case-insensitive literal matches back across inline markup and collapsed whitespace without rewriting text nodes. It searches each rendered source span individually. An exact phrase that crosses separate spans or page boundaries may need a shorter query. PDF mode moves among matching pages in the extracted source range. It uses the text index, so pages with no extraction are unavailable for this search. The browser's native PDF viewer retains its own shortcuts.

For a selection, Tab moves into the annotation toolbar and the arrow keys move between choices. Fixed controls follow changes to the visible viewport. The Notes panel remains available on small screens where margin controls would collide with the text. Enter or Space opens an inline citation. Escape returns to the citation. A mapped footnote opens in a dialog with **Return to passage**. When a legacy reference has no matching footnote boundaries, the dialog identifies the source page and its uncertainty and offers the source PDF. Existing inline notes without linked reference markers remain inline.

## Self-guided walkthrough on December 28, 2026

Chrome ran against a local build through Playwright request interception under `/ninefold/`. Tests used isolated, signed-out sessions. No private account writes or independent participants were involved.

| Route | Verification |
| --- | --- |
| `#/reader/26A560?doc=26A560-e0601b5a934c` | Changed to 28 px, narrow, relaxed, dark sans serif. Compared every displayed source span before and after changes, reload and search. Tested search success, no result, both directions, citation preview and keyboard return, full screen entry and exit, source page 3, PDF rendering, indexed PDF search and return to reading mode. |
| `#/reader/24-440?doc=24-440-55fd77b4c91b` | Verified a mapped footnote and focus return. The first numbered reference lacks a matching source block. Examined the underlying text, added a labeled source-page fallback and checked that it closes with Escape. |
| `#/reader/25-365?doc=25-365-06668450ad03--5-626` | Opened the Court opinion in the 194-page filing. Tested jumping to the last heading from mobile Contents, selecting a source passage and reaching the annotation toolbar with Tab. |
| `#/reader/24-38?doc=24-38-235a84ee0c58` | Loaded a scan-only certificate, checked the rendered canvas for nonwhite content, inspected the image and verified that settings explain the lack of searchable text. |
| `#/reader/25-840?doc=25-840-argument-official-25-840` | Checked timed transcript layout at 390 and 1120 px. The listening walkthrough covers session switching and transcript-only links in the newest Court records. |

The first mobile review found that an inherited toolbar height placed View beneath Notes. The corrected two-row toolbar passed hit testing on both sides of the 760 and 950 px breakpoints. At 320 px, scrollbar gutters initially clipped the right side of the settings menu. Its placement now uses the actual root rectangle. The untimed transcript review exposed clipped advocate initials. Explicit size and type rules fixed the fallback portrait. The PDF walkthrough now waits for page drawing before inspecting the scan.

Layout checks covered 320, 390, 760, 761, 768, 844 landscape, 950, 951, 1120 and 1440 px. Screenshots included the mobile selection toolbar, settings, contents, dark citation preview, reading and PDF modes, and timed and untimed transcripts. Keyboard and viewport simulation cannot confirm physical iOS selection handles, screen-reader output or browser back swipes.

## Reproduce

Use a local build with generated startup and reader assets. Serve it at the URL supplied to the test. Install Playwright and Chromium or set `BROWSER_CHANNEL=chrome` for installed Chrome.

```sh
node scripts/check_reader_browser.cjs http://127.0.0.1:4327/ninefold/
```

The exported function accepts a Playwright page, build URL and optional screenshot callback. See [listening verification](listener.md) for the separate media and account checks.
