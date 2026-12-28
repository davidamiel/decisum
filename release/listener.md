# Listening and argument exchanges

## Visitor paths

Choose **Open listener** on an argument or **Listen** in the reader, then select a recording. These actions open the saved position paused. **Play argument** starts immediately. Selecting a timestamp, a question or its response preserves the current play or pause state. A click in the body text seeks only when that text is already the active recording. Selecting text for annotation does not initiate playback.

**By justice** is available in the transcript, the Contents pane and the listener. Select a justice, then a passage or its response. The list remembers its filter while the document is open. Reopen it to see the active exchange, step to the previous or next exchange or return to the full transcript. The recording bar's **Full transcript** returns to the current playhead. **Minimize** leaves the recording loaded, **Restore** reveals the controls again, and **Close** stops playback and releases the media. The site reserves the measured height of the listener under the reader. A route change preserves the active source. The listener never navigates to a document in response to a native play event.

**Options** offers voice switching for generated narration, session switching for multi-session arguments, text tracking, restart and a link to the current time. A copied link includes a public case or document ID, public recording selector and seconds. It excludes account IDs, saved items and notes. Opening such a link leaves playback paused until requested. Example targets relative to the site root are `#/case/25-840?section=Argument&listen=argument&session=official-25-840&t=145.36` and `#/reader/26A560?doc=26A560-e0601b5a934c&listen=document&voice=male&t=32`.

## Sources and research on December 28, 2026

| Task | What the source exposed | Decisum decision |
| --- | --- | --- |
| [Find an argument](https://www.supremecourt.gov/oral_arguments/argument_audio/2026), follow [25-183](https://www.supremecourt.gov/oral_arguments/audio/2026/25-183) and locate its transcript | The Court groups cases by sitting and offers MP3 and PDF links together. The separate [transcript register](https://www.supremecourt.gov/oral_arguments/argument_transcript/2026) requires an extra lookup from a case. | Keep session dates beside audio and a direct transcript control beside playback. Avoid making people switch registers. |
| Check an [Oyez case](https://www.oyez.org/cases/2023/22-451) and the repository's Oyez-derived turn data | The web text view returned an empty JavaScript shell. Imported data contained named speakers, timed turns and sessions. | Base navigation on the source records. No claim of having operated Oyez's live player. |
| Read W3C WAI guidance on [players](https://www.w3.org/WAI/media/av/player/) and [transcripts](https://www.w3.org/WAI/media/av/transcripts/) | Both discuss interactive text and playing from the matching position. The player guidance identifies visible focus, keyboard use, zoom and speed controls. | Provide range, speed and speaker controls, explicit keyboard-operable time buttons and a text path when cues are missing. |
| Check the consolidated Louisiana arguments against [March 2025](https://www.supremecourt.gov/oral_arguments/hearinglists/HearingList-March2025.pdf) and [October 2025](https://www.supremecourt.gov/oral_arguments/hearinglists/HearingList-October2025.pdf) hearing lists | The two matters share recordings. The arguments occurred in different terms, with different advocate lineups. | Select the bench and counsel from the sitting. Preserve each source session ID, clock and transcript. |

## Grouping and coverage

`dist/argument-exchanges.js` indexes the transcript in source order. A justice who takes the floor starts an entry. Follow-ups with the same advocate stay in that entry if the next question starts within 90 seconds of the justice's previous question. For untimed passages the limit is four intervening turn positions, measured as a difference of at most four indices. A different justice, a new advocate or a procedural handoff ends the sequence. Recognition of a speaker, thanks, introductions, calls for rebuttal and submission of a case are screened out by text patterns. A repeated advocate is identified as giving rebuttal only when the session metadata or an explicit call supports it. The grouping is heuristic. Very short interruptions may appear separately and some procedural speech may remain.

Each item points to the original turn. The first identified response in the sequence gets a separate link. Interrupted turns without a distinct reply remain accessible without a synthetic response. An excerpt is a trimmed opening slice of source text. A timestamp comes from the exact session-local start of a positive-duration source turn. No concatenated offsets or interpolation of missing times. Zero-length turns remain available in text. The on-screen times are approximate, even when word alignments exist.

| Timing source | Session entries | Exchanges | Timed | Explicit responses |
| --- | ---: | ---: | ---: | ---: |
| Oyez imports | 70 | 3,331 | 3,330 | 2,782 |
| Court recordings aligned to text | 15 | 720 | 710 | 601 |
| Total | 85 | 4,051 | 4,040 | 3,383 |

These are entries across 83 case IDs and 77 distinct recording URLs, including consolidated dockets. Eleven text-only entries occur in 25-5343 (1), 25-352 (4), 25-459 (4) and 25-498 (2).

Three additional December arguments have Court recordings and filed transcripts without synchronized timing. The index identified 64 exchanges in [25-1017](https://www.supremecourt.gov/oral_arguments/argument_transcripts/2026/25-1017_cb7d.pdf), 36 in [26-426](https://www.supremecourt.gov/oral_arguments/argument_transcripts/2026/26-426_j42k.pdf) and 35 in [25-965](https://www.supremecourt.gov/oral_arguments/argument_transcripts/2026/25-965_4315.pdf). The Chrome walkthrough reached the first and middle questions and the last linked response in each transcript. The index marked the choices as text only. Opening each middle question and response left a paused 36-second fixture playhead unchanged. Returning to the full transcript restored its first turn. The original PDF is available in the View menu.

## Checkpoint and isolation design

The original save function replaced a seeded 47-second cue with zero when called with a forced save before metadata. An isolated execution of the original function reproduced this. The old argument handler also entered the reader and called play on opening, and the play event entered the transcript again. The old voice-change path could apply a proportional guess before the cue data arrived.

Each load now owns a fresh media element and abortable event handlers. A deferred seek waits for metadata. Selection or voice mapping may also require a cue file. A user seek supersedes any pending cue lookup. Unmatched text produces a paused warning. Late callbacks check the identity of the active track. Recording URLs, available hashes, session IDs, document source ranges, sentence text and relative cue offsets support matching across reloads and voice changes. Existing `audio:` keys remain readable. An old record without a source identifier cannot prove that media is unchanged.

While playing, checkpoints use the first time-update event after five seconds. Browser throttling can delay that event. Pause, seek, navigation, end, close, tab hiding and page hide also flush changed progress. The per-user local checkpoint precedes network writes. Timestamp reconciliation accepts deliberate rewind and never seeks a live player on a background update. Account switching stops the old track, releases its callbacks and isolates subsequent checkpoints. Guest progress stays local.

## Verification

Run from the repository root. Browser checks require a local server serving a clean build at the specified URL, Playwright and the selected Chromium channel. The second browser check substitutes a test SDK and never requires a production identity.

```sh
node scripts/check_listener.mjs
node scripts/check_argument_timing.mjs
node scripts/check_recorded_audio.mjs
node scripts/check_listener_browser.cjs http://127.0.0.1:4327/ninefold/
node scripts/check_listener_sync.cjs http://127.0.0.1:4327/ninefold/
```

- The Node listener tests passed across all 85 indexed sessions, checking source turns, ordering, bounds, speaker membership, phase, response pointers, interrupted playback, stale events, voice changes and legacy checkpoints. Existing timing checks passed for 19 current-term recordings, 7,227 turns and 245,412 word cues. The existing recorded audio check passed for both voices, source ranges, sentence seeking and buffering across 339 prepared documents.
- A self-guided Chrome walkthrough used Playwright request interception to serve local files and generated reader assets under `/ninefold/`. A repository MP3 fixture supplied real native media playback with byte-range responses. It was substituted for remote recording URLs in the isolated test browser only. The fixture exercises clocks and controls. It cannot validate that a particular voice speaks in a Court recording.
- Signed-out checks passed for first open without playback, rapid close and reopen, delayed source switching, interruption, unavailable audio followed by retry, seek and rewind, page hide, periodic save, secondary session restoration, voice switch and paused deep links. Reopening restored an argument at 75 and 19 seconds and narration at 115 and 32 seconds with a two-second acceptance threshold. A separate page-hide check caught an unsaved subsecond interval before the first periodic event. The corrected forced save recorded 38.211 seconds against the 38.212-second playhead.
- Browser layout checks passed at 320, 390, 768, 844 landscape, 940, 941, 1,100, 1,101, 1,120 and 1,440 pixels in the test layout. The 390-pixel walkthrough exposed truncation of playback status. The revised bar reserves separate mobile lines for source and status. Keyboard selection, filtering by Clarence Thomas, moving to his question at 145.36 seconds and the reply at 153.28 seconds, then previous and next, passed in the 25-840 transcript.
- A Firebase SDK substitute and two isolated Chrome contexts passed restoration of an argument at 60 seconds and narration at 80 seconds, rewinding to 15 and 20 seconds, respectively, then delivering stale snapshots and reopening on the first client. Changing accounts and signing out cleared the active bar and the visible progress. Live authentication and production cross-device sync were not exercised by this test.
- The [recording review](https://github.com/davidamiel/ninefold/actions/runs/52324740673) used short excerpts decoded from the official public MP3s. I listened at all nine cues in the first three rows below. The audible passages matched the attributed transcript turns, including the Washington brief, other areas of law and predictive judgments in 25-840, the Dubinsky address, Jackson precedent and department position in 25-183, and the redistricting exchanges in the older March session. I also checked the replies at 153.28 s in 25-840 and 5506.20 s in 25-183. The test checks what is said against the transcript attribution. It does not independently identify a person by voice. Some cues caught the end of the previous speaker or clipped an opening syllable. Keep the approximate time labels. The October reargument row is a test target only. The older session uses Oyez playback in the app, while the listening sample used the corresponding Court MP3.
- A second pass found that a timestamp link on an already played track could silently replace a checkpoint. The revised player gives a passive link its own playback state. Opening and closing a 143-second link now leaves a previously saved 40-second position intact in the Chrome regression test.

| Docket and session | Early | Middle | Late |
| --- | --- | --- | --- |
| [25-840](https://www.supremecourt.gov/oral_arguments/audio/2026/25-840) | Thomas 145.36 s | Sotomayor 3380.127 s | Jackson 7407.25 s |
| [25-183](https://www.supremecourt.gov/oral_arguments/audio/2026/25-183) | Thomas 131.36 s | Gorsuch 2885.06 s | Kavanaugh 5499.10 s |
| 24-109, March 24, 2025 | Thomas 110.81 s | Thomas 2230.885 s | Jackson 4592.76 s |
| 24-109, October 15, 2025 | Thomas 151.695 s | Kavanaugh 3998.58 s | Jackson 8617.28 s |
