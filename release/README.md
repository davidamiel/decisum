# Decisum · December 28, 2026

This release keeps the Pages path, Firebase project, providers, Firestore rules and existing public and private identifiers. It adds the new edition, cross-term search and collection layout, reading controls, listener, justice exchanges, saved work, opt-in in-app alerts and reviewed Court records. The deployed workflow remains manual. No external messages or recurring imports.

## Review evidence

- [Research and navigation decisions](https://github.com/davidamiel/ninefold/blob/0046e168069c86f9a37c5811a62c34bd6bee55d9/release/research.md) · [Court sources, before/after coverage, known gaps and refresh commands](court.md)
- [Collection](collection.md) · [Reader](reader.md) · [Audio, playback QA and alignment](listener.md) · [My Docket and privacy](account.md)
- [Previous edition](https://github.com/davidamiel/ninefold/blob/0046e168069c86f9a37c5811a62c34bd6bee55d9/release/screens/previous.png) · [New 1120 px](https://github.com/davidamiel/ninefold/blob/0046e168069c86f9a37c5811a62c34bd6bee55d9/release/screens/desktop.png) · [Phone](https://github.com/davidamiel/ninefold/blob/0046e168069c86f9a37c5811a62c34bd6bee55d9/release/screens/home-390.png) · [Dark](https://github.com/davidamiel/ninefold/blob/0046e168069c86f9a37c5811a62c34bd6bee55d9/release/screens/dark-phone.png) · [All screenshots](https://github.com/davidamiel/ninefold/tree/0046e168069c86f9a37c5811a62c34bd6bee55d9/release/screens)
- [Baseline validation](https://github.com/davidamiel/ninefold/actions/runs/52320439693) · [Primary sources](https://github.com/davidamiel/ninefold/actions/runs/52321643731) · [Filings](https://github.com/davidamiel/ninefold/actions/runs/52322762831) · [Audio review](https://github.com/davidamiel/ninefold/actions/runs/52324740673)

[Release discussion and checks](https://github.com/davidamiel/ninefold/pull/37) · [Pages publishing history](https://github.com/davidamiel/ninefold/actions/workflows/pages.yml)

The screenshot and research links point to the reviewed PR snapshot. These files stay out of the maintained tree. The screenshots show self-guided development and review runs. Personal examples come from a local SDK substitute. The player screenshot uses a media fixture. The served-site test separately exercises real recordings. These are browser tests with simulated devices. No production identity was used to test OAuth, email delivery, password reset, live Firestore reconciliation or administrator publishing.

## Layout and first visit

The shell uses a 1280 px maximum, fluid gutters and equal tracks on either side of the supplied fan and custom outlined wordmark. At 1120 px the outer edges sit at 34 px, with rules at 74 and 110 px. Browser checks measure both centers against the viewport within one pixel. Text uses locally served Spectral and Source Sans 3 with Georgia and system fallbacks. Both licenses are bundled in dist/fonts. Mobile keeps Search under the name. The visitor can go from a partial Chatrie search to the prior term and back, or open Salazar, exit to Home and return via Forward.

Review also removed a repeated author byline from the Salazar reader and added a check for one attribution. The first accessibility scan found a mixed tablist of select and close controls, a Listen label mismatch and insufficient contrast on the minimized workspace. The corrected group has independently named activation and close buttons, active state, keyboard navigation and a named document region. The check fails for critical or serious findings. A delayed sign-in test also caught a cold reader URL leaking into guest recents. The fix waits for an initial session before retaining work.

With a simulated shared 5 Mbit/s connection and 120 ms latency at 390 px, one Chrome comparison delivered 6,329,674 vs 5,015,135 bytes through the readiness sample. First content appeared after 1,056 vs 872 ms. Opening Chatrie from the loaded collection took 20 vs 28 ms. These are local, whole-response measurements before the last accessibility changes. They exclude external services and do not predict Pages latency.

## Maintenance

Use Node 24 and Python 3.12 on Linux x86-64 (matching the pinned test wheels) with a fresh directory outside the checkout. The output directory must be exclusive to this build. The manual Decisum release checks workflow runs the browser tests. Court updates require review of the next dated plan before writes. See release/court.md.

```sh
export NINEFOLD_BUILD_DIR="$(mktemp -d)/site-build"
npm ci --ignore-scripts
npm run build
npm run check
npm run check:release
python -m pip install --only-binary=:all: --require-hashes -r scripts/qa/requirements.txt
python scripts/check_court_refresh.py
node scripts/check_docket.mjs
node scripts/check_listener.mjs
```

## Integration and recovery

### Repository and Pages address migration

The renamed repository is `davidamiel/decisum`, and the Pages project address is `https://davidamiel.github.io/decisum/`. GitHub repository redirects preserve the old repository links, but the prior project website path does not automatically redirect. Update saved website bookmarks (keeping any URL fragment after the new path) and remove/reinstall any home-screen shortcut registered under the old URL. Firebase project identifiers and existing origin-scoped storage keys are unchanged; the browser origin remains `https://davidamiel.github.io`.

Merge with a merge commit after the checked tree matches the PR and main still matches the baseline. Dispatch pages.yml on main. Match the deployed commit, content version and asset hashes, then verify the public site from a clean browser and an older session. The baseline was [62b4803](https://github.com/davidamiel/ninefold/commit/62b480394d0b4084e17db03d29875cd2b57f2b53), [Pages run 47998007445](https://github.com/davidamiel/ninefold/actions/runs/47998007445), content version `295f3f8a1b66a3a4d143e453969d117278156430cef8897c9a07d8abcd096aaf`.

For rollback, branch from current main, use `git revert -m 1 <release-merge-sha>`, resolve any subsequent overlapping changes deliberately, repeat build and checks, merge that PR and dispatch pages.yml on the verified main. Confirm the reverted commit and the live reader, account entry and audio again. No history reset or database reversal is needed.
