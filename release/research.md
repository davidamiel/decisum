# How the first visit took shape

December 28, 2026 · Self-guided review, Eastern time. The observations below come from navigating public pages and reading published guidance. The decisions are design judgments. We did not recruit participants or measure their preferences.

## Discovery and reading

| Source and task | Observation and friction | Decision for Decisum |
| --- | --- | --- |
| [Supreme Court argument audio](https://www.supremecourt.gov/oral_arguments/argument_audio/2025) → [Chatrie, 25-112](https://www.supremecourt.gov/oral_arguments/audio/2025/25-112) | I found the April 27 sitting by term and date and followed the docket to its recording. That works when you already know the date. A separate transcript register means another lookup for someone starting with a name. | Keep dates and docket numbers. Search across terms by default, then offer the argument and transcript together on the case. |
| [Cornell LII, 23-939](https://www.law.cornell.edu/supremecourt/text/23-939) | I followed the opinion links to Sotomayor’s dissent. The syllabus and author labels orient a reader within a long decision. Repeated download links compete with the reading path. | Give sections named destinations in Contents. Keep the source PDF one control away in View. Let the reader return to the case without losing a passage. |
| [Oyez, 23-939](https://www.oyez.org/cases/2023/23-939) | The text-only page was empty. In the rendered case I inspected the desktop layout and opened the April 25 argument at 390 px. Names including Roberts and Sauer and a persistent timeline gave the conversation context. A tall heading and small icon-only actions left less room for text and explanation. | Keep a visible session date and speaker names. Give the player labeled controls, a justice filter, a direct answer link and a way back to the complete transcript. Leave the full argument available when timestamps are absent. |
| [Project Gutenberg, Pride and Prejudice](https://www.gutenberg.org/ebooks/1342) → [Read online](https://www.gutenberg.org/cache/epub/1342/pg1342-images.html) | I followed the browser reading option from the edition record into the book. The direct reading action worked without an account. A long format list is useful for obtaining a file but would crowd a case with many briefs. | Make the opinion immediately readable. Separate the Court’s holding, the parties’ arguments and alternative formats. Keep Follow and Notes optional. |

## Access and recovery

I revisited [WAI’s dialog example and pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) when checking Escape and focus after closing sign-in. Native modal dialogs keep the page behind a prompt inactive. A search result changes the route, so browser Back also needs the query and results. The test enters an impossible query, then “chatr”, opens the prior-term result, returns with Back and closes search with Escape.

The [WCAG reflow discussion](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) prompted the 320 CSS px check and the [target size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) informed control spacing. A 24 px target or adequate separation is a minimum for many controls. The shared control height is 40 px. Narrow filters and an overlapping reader menu needed layout changes. [Visibility of system status](https://www.nngroup.com/articles/visibility-system-status/) informed feedback for unavailable audio, saves and retries. A paused cue, an active recording and a failed request need distinct feedback. See the [account](account.md) and [player](listener.md) notes for the source and persistence decisions.

## Two arrangements considered with the December records

1. A date-first column began with the December 23 Goldman Sachs and Missionaries amicus briefs and Woodcock filing. It put the newest records first but offered little help understanding why to open any of them. The Court’s December 9 decision was several dates away.
2. The chosen edition pairs the latest readable decision with a dated activity column. Salazar leads with what the Court held and how to read or listen. The filings remain visible alongside on desktop and follow it on a phone. Future sittings have their own heading. This avoids presenting a recent brief as a ruling or a calendar entry as an argument already heard.

These were editorial alternatives, not an A/B experiment. The implemented layout uses a shared static and interactive rendering function. A term label belongs with a filtered collection. Search remains visible on a small screen. My Docket collects the personal paths without asking a first-time visitor to configure a dashboard.

## Where the records meet

| Goal | Entry and return |
| --- | --- |
| Find a case by a partial name | Search → all-term match → case, with query recovery on Back. Cases also supports a term or all terms. |
| Check what happened | Home activity or Orders → docket timeline → ruling, order, filing or pending application. Briefs identify advocacy. The disposition reports the result. |
| Read or listen | Case → material or argument → page, citation, footnote or exchange. Exit returns to the originating view when known. Direct arrivals can use the case title. |
| Trace relationships | Justices and Explore → lawyers, amicus briefs and subjects → related matters → primary materials. |
| Resume and follow | Follow → sign-in if needed → My Docket → alerts by case, reading, listening and notes. Alerts begin with a baseline and require opt-in. |
| Edit the collection | Existing authorized editor → case preview → existing publication mechanism. Public visitors and ordinary members have no editor access. |

[Collection walkthrough](collection.md) · [Reader walkthrough](reader.md) · [Media checks](listener.md) · [Account and alert checks](account.md)
