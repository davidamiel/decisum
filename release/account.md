# My Docket, notes and sign-in

## How to run the checks

Run the existing account checks plus the additional regression suite from the repository root.

```sh
node scripts/check_account_sync.mjs
node scripts/check_docket.mjs
node scripts/check_docket_browser.cjs
```

The browser check expects Playwright on the Node module search path and a local Chrome installation. Set `CHROME_CHANNEL` to another installed Chromium channel if needed. Set `NINEFOLD_BUILD_DIR` to check a packaged site. The optional `DOCKET_EVIDENCE` points to a directory outside the artifact for screenshots. The browser test intercepts every request and supplies local files beneath the /ninefold/ prefix. With unpackaged source only, it supplies empty layout and argument indexes if they have not yet been generated. It never signs in to a production account, transmits credentials or sends mail.

## Routes and storage

- `#/library` retains the existing route. Following, Alerts, Reading & listening, and Notes all use the same library. Cases remain in the existing saved collection. Unavailable cases stay saved. Removing a case turns off its alert categories without removing any notes.
- In-app alerts start **off**. Each case and category has its own first-use baseline in the owner's progress collection, keyed by `_alerts:<case>:<category>`. Stable event IDs use the case, dated Court record or source URL, and available revision information. Read receipts have individual `_read:<event>` keys. Re-enabling alerts starts a new baseline. No external service or background schedule is involved.
- Activity comes from the case's dated Court documents, direct Court links, recorded milestones and qualifying entries on that case's docket. A scheduled argument and a delivered decision use distinct labels. A docket number that happens to appear inside a different matter's order cannot create an alert. Availability follows the published collection. The alert feed does not poll the Court.
- Existing account-scoped Firestore paths, auth providers, admin checks and rules stay intact. The shared browser state excludes notes, case follows, reading and listening history, workspace tabs, focused note and jump targets. Reading positions and workspaces use separate local keys for guests and each authenticated UID. Device storage and the existing Firebase offline cache can outlive sign-out. A shared browser profile is not a secure store against someone with local machine access.
- The reader tracks the printed page, visible fragment and relative position. An active reader keeps its visible position when another device syncs. In-flight writes are isolated by auth generation. Only explicit note removal or unfollow gestures delete a record. One delayed or partial snapshot cannot delete unseen entries. Simultaneous edits to the same note use Firestore's normal last-write-wins behavior. Audio transactions compare checkpoint timestamps, so newer rewinds beat older positions. Consistent device clocks matter.
- New highlights retain original source spans and neighboring text. If document identity, quote or context no longer matches, the original note remains available with an explanation. Repeated ambiguous PDF quotes do not resolve to the first copy. PDF annotations retain page rectangles and PDF identity when available. Legacy anchors without adequate evidence may require manual review. Undo is in memory for the current signed-in session, with a ten-second toast and a longer-lived action in Notes. JSON export retains the legacy format identifier.

## Self-guided review, December 28, 2026

The note editor reports whether autosave is active, offline or encountering a sync issue. The local Chrome test switched connectivity off and back on while editing a comment. The status updated both times. “Autosave on” describes the setting and does not claim that a server has acknowledged a write.

A Chrome walkthrough used a local copy of the production UI and the actual client source with a test-only in-memory Firebase SDK substitute. It covered guest Follow through email sign-in, Google cancellation, password-reset UI, per-case filing opt-in, one simulated update, marking read, passage selection, editing, removal, undo, filtering, JSON download, passage return, sign-out and account switching. The walkthrough detected a hidden duplicate delete control in the passage popup. The visible header now offers Remove. The retest passed. A remote reading-position update did not move the active reader. Notes overflow checks passed at 320, 390, 768, 1120 and 1440 pixels. The simulation changes only the fixture baseline. It does not invent a public Court event.

The Chrome test also checks that an empty signed-in account leaves its loading state, that guest positions survive reload, and that movement in a second 390-pixel tab does not move the first tab. A retest after switching from the empty account caught a missed Follow on a case URL with an implicit section. Comparing the canonical route before and after sign-in fixed the issue.

The pure-data suite checks duplicate suppression, baselines, read receipts, re-enabling, unavailable data, legacy selections, revised text and stale checkpoints. It walks every case in both source catalogs and independently checks retries, partial snapshots, two simulated clients and delayed session callbacks through the client substitute. The pending 26A841 stay exercises the distinction between an order and a final decision. Companion argument audio and transcript links on the same date yield one alert. These checks do not establish live OAuth delivery, Firestore permission enforcement, real network recovery or physical device behavior.

## Research, December 28, 2026

- [W3C modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) reviewed while implementing sign-in. Checked its keyboard and initial-focus guidance. A native dialog keeps focus inside during authentication. The pending action resumes only for the authenticated identity and the same location.
- [Firestore snapshot listeners](https://firebase.google.com/docs/firestore/query-data/listen) and [offline data](https://firebase.google.com/docs/firestore/manage-data/enable-offline) reviewed against the existing client. Cached and server updates can arrive separately. The client requests metadata changes, retains optimistic edits through unrelated snapshots and clears subscriptions when the account changes. The existing browser cache remains enabled. Private records are scoped to the authenticated owner.
