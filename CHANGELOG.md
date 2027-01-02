# Changelog

All notable changes to Hamsa. Versions follow the signed builds: the committed manifest carries major.minor.patch, and CI builds add the run number as the patch.

## 0.9.0 (2027-01-02)

- **Fluid front page**. Discover and Keep stand up as cards, Maybe lies flat on the page, and tossed stories fade away in their own panel, the last one let go on top, each line fainter than the one above. Any line can be brought back.
- **The sift**: once per tab, the top of Hacker News shows as it came; what does not matter dissolves and what does rises into place (about 1.5 seconds). Every later change (dismiss, like, buckets, Focus, order) moves instead of jumping.
- **Toasts** open like a drop. Not for me and Dislike now offer Undo for 7 seconds; the timer waits while you point at the toast.
- **Update toast**: after Firefox installs a new version, the first Hacker News tab you look at says so once, with a link to the changes.
- **Learning from your upvotes, step by step**: an upvote on Hacker News no longer lifts a story or its lookalikes at once. Upvotes gather on topics, and a topic climbs four steps, reaching Keep by itself at about 15 upvotes spread over at least 8 days, and fading if you stop. A panel shows each topic's progress, with a button to forget it. Your own thumbs still act at once.
- **Scrolled past**: a story or comment fades as it moves above the middle of the window, if it was on screen for 0.6 seconds, and stays faded for the tab, so you see where you had got to. Pointing at it brings it back. Can be switched off.
- **Bionic reading** for comments (as in Pravaha): bolds the first part of each word, strength 1 to 5. Off by default; the button above the comments or `b` switches it. Code and links are left alone.
- **Expand parent**: a reply opens the whole comment it answers, in place, then the one above that, up to the top (`p`). Works in Survivors, Tree and strands, and for parents the filter removed.
- **Makers are heard**: a comment that speaks as the author, maintainer or founder is flagged and gains 0.25.
- Thread lists now move like the front page.
- **Three palettes**: Lotus, Banyan and Marigold (settings, Look and feel), on Hacker News, settings and the digest.
- **New look**: relevance strips run violet, lotus, coral, marigold, leaf, showing only as much as the score has earned. Dark mode builds depth from lighter surfaces instead of outlines. Titles in Literata, everything else in Inter (both already bundled; a font you chose yourself is kept), on a larger scale. Rounder cards, panels and controls.
- On a narrow window, stories now come before the side panels.
- All movement is in `content/motion.js` (no library). With reduced motion set in your system, every change is instant. No new permissions or requests. Scoring rules are now v0.9.

## 0.8.0 (2027-01-01)

- Focus highlights stories by bookmark tag or story type and comments by five reading interests. Optional Matches only mode retains conversation context. Choices stay on this device.
- Comment scoring compares live siblings. Position contributes up to 0.06 raw points. Discover considers all depths and shows each contribution. Summary budgeting allows for parent snippets.
- Fixed missing nested rebuttals in the Survivors view. No new permissions or services.

## 0.7.0 (2026-11-18)

Reading a thread well, while keeping Hamsa small and light in your production browser.

### New
- **Strands** replace sub-discussions. A strand is one conversation inside a thread: HN's own reply branches, merged when their distinctive words are similar (cosine of tf-idf profiles), so two separate arguments about the same thing become one strand. Each strand has a kind found by simple text rules (debate, experience, explainer, alternatives, stance, meta, or discussion) and the kind's colour, on its pill and as a stripe on every comment of the strand in the tree. On the 689-comment test thread, the sandboxing comments from three separate branches become one strand.
- **The strand reader**: press a strand's pill to read all of it in thread order, each reply saying what it answers. From its header: **Summarise this strand** (sends only that strand), **Copy as Markdown** (author, what it answers, link, text), **Earlier on HN**, **Next strand**. `[` and `]` step through strands from anywhere on the page.
- **Hide strand kinds** you never want (settings, Threads).
- **New since your last visit**: one pill with the comments that arrived since you last opened the thread, and a flag on each. Hamsa keeps only the highest comment id it showed you, per thread.
- **HN history** (settings, Threads; off by default): "Before this thread" lists earlier threads on the same link and similar threads; a strand's "Earlier on HN" lists earlier comments on its words. It uses the public Algolia HN search with its own permission, which Firefox asks for once and which is given back when you switch it off. Two requests per thread at most, cached; every result is re-scored against the thread and your tags, and weak matches are dropped.
- **Health** (settings, Health and activity): work per page, writes per hour, requests per site per day and background wake-ups, measured from Hamsa's side with no timers or polling. Healthy, Watch or Slow, with the setting that fixes what crossed a line, and **Lightest mode**.
- Strands you open are recorded in the reading log, a sharper signal for the learning planned in 0.8.

### Removed, to keep the attack surface small
- **GitHub gist backup**: it carried a GitHub token and overlapped with the backup file and Firefox Sync.
- **Browser history as an interest source**, and with it the `history` permission.
- **Author karma requests on the front page** (about 40 a load); karma already cached is still used, and threads still read it.

### Measured (Firefox 160, QA round 3, against 0.6.0)
- 689-comment thread: content-process CPU 1.48 s to 1.06 s, drawn in 1.45 s instead of 1.74 s; front page CPU 170 ms to 128 ms with no karma requests.
- No memory growth over repeated redraws (0.1 MB over 20, from 12 MB in 0.6.0 measured the same way); stepping through strands 40 times leaves memory where it started.
- A strand summary sent about 5,700 tokens where the whole thread sends about 31,000.

### Fixed during QA
- HN history waits an hour after HN search fails, logs it once, and says so plainly; the two lookups no longer depend on each other.
- Health no longer counts waiting for author karma as Hamsa's work.
- "Earlier on HN" works after Firefox unloads the background page.
- Upgrading from 0.6 removes a saved GitHub token, the browser-history source and any GitHub permission.
- Stepping through strands no longer floods the reading log (a strand is logged once per page, after three seconds open); Lightest mode also gives back the all-sites and HN history permissions.

### For engineers
- New modules: `lib/strands.js` (replaces `lib/subtopics.js`), `lib/history.js`, `lib/health.js`. New IndexedDB keys: `visits`, `history`, `health`. New settings: `hnHistory`, `mutedKinds`. Formulas and thresholds are in SCHEMA.md.
- `test/v07.test.mjs`: strands on real threads (deterministic, merging, kinds), history parsing and re-scoring on saved Algolia answers, health thresholds; the background test covers visits, health, Lightest mode and strand summaries.

## 0.6.0 (2026-11-17)

An independent review of 0.5: the same features, much lighter, with the bugs a QA pass found fixed, a calibrated relevance engine, automatic HN login and self-updating builds.

### Lighter
- **Large data moved to IndexedDB**: the tag graph, karma, link previews, impressions, the reading log, saved summaries, topics, the digest and opened-site counts. Firefox used to copy every change to these (old value and new, up to several MB) into every open HN tab; IndexedDB sends nothing. Existing data moves over on first start.
- **What you teach is stored apart from the graph** (`teach`): a thumb now writes a few hundred bytes instead of the whole graph, and Firefox Sync carries it.
- **Writes are batched**: several changes within 1.5 seconds become one write.
- **No work at browser start**: the digest is built when you open it, from the front page you already read if it is fresh.
- **Fewer requests**: author karma for at most 60 new authors per thread (top-level first) and 40 per front page, down from 200; the extra front pages are kept for three minutes in the tab, so going back from a thread does not read them again; Summarise reuses the thread the page already holds instead of reading it from HN again after Firefox unloads the background page.
- **Threads**: replies are counted once instead of on every redraw; link-preview slots from a previous draw are released.
- Measured on the 689-comment fixture thread in Firefox 160: CPU 4.0 s to 2.4 s, time to a drawn thread 2.8 s to 1.6 s, karma requests 200 to 60, HN requests after an unload 1 to 0.

### Relevance engine, rules v0.6
- **An inverted index**: a comment or title visits only the tags whose anchor words it contains. Scores are identical to 0.5 (checked against a frozen copy of the 0.5 engine on every fixture and a 3,400-tag library); 600 comments score in 131 ms instead of 1,008 ms, 150 titles in 6.5 ms instead of 165 ms.
- **Interests fade slowly with age**: each tag counts its bookmarks with a one-year half-life, measured from your newest bookmark, never from today, and never below half weight. In simulation this lifted ranking quality (NDCG@10) from 0.645 to 0.750 for a reader whose interests move, and changed nothing for one whose interests are stable. Undated bookmarks are not faded.
- **Thumbs now teach**: a like or dislike moves the tags that fired on the item (±0.3), and changing or clearing it takes that back. In 0.5 thumbs were recorded but never reached the tag graph.
- **Short words in tag names count**: "ai safety" no longer fires on "Warehouse safety rules", nor "sovereign ai" on "Sovereign debt crisis", and a tag named "ml" can match.
- "Tags in use" counts only tags that can score: a library where no tag is used four times no longer tosses every story.
- Tested and not adopted, because neither beat the current rule beyond noise: Bayesian (Beta) learning in place of the ±0.3 steps, and IDF-weighted novelty for Discover. The keep line is unchanged until it can be tuned on your own reading log; raising it to 0.85 would roughly halve Keep.

### New
- **Automatic HN login** (Settings, Sources): when HN shows you logged out, Hamsa logs you in through HN's own login form and reloads the page. The password stays in this browser only: no backup, sync or gist ever reads it. It stops after a wrong password or a captcha, and logging out by hand pauses it until you next log in yourself.
- **Self-updating**: installed copies check `updates.json` in this repository and install newer signed builds by themselves, verified by hash. 0.6 must be installed by hand once.
- **Full width**: a page width for ultrawide screens, with the front page in two or three columns; comments keep their reading measure.

### Look: Kshira
- A new palette: jade-white paper and pond-green ink, lotus for Discover, turmeric for maybe, lotus leaf for keep. Dark mode is Pond (the lotus pond at night); neutral and black remain. No blue anywhere.
- **Heat strip**: every score is drawn on the whole 0 to 1 scale from silt through turmeric to leaf, with a tick at your keep line. The score line itself opens "Why this score".
- **Quieter story cards**: title, then the meta line with the actions as small icons at its end, then the score. The Discover ribbon, badge and gradient are gone; the section heading and a lotus rule say it once.
- No all-capital labels; person colours in threads meet 4.5:1 contrast in light mode.

### Fixed (from the QA pass)
- Settings: editing an AI provider (key, name, URL, models) could be lost and the field revert, because the page held a stale copy. The first key pasted after opening settings was the usual victim.
- Firefox Sync failed with non-ASCII likes (Hindi, Japanese) and ran within 176 bytes of the limit with ASCII: items are now sized in UTF-8 bytes as Firefox counts them.
- Every Firefox Sync push triggered a second one (its own change came back as a pull).
- `/bestcomments` (and other pages starting with best, ask or show) became an empty "Stories, filtered" page.
- A thumbs-down was logged as an open, which raised later scores for that site and similar titles.
- The digest failed entirely when one later HN page failed, and read the pages again that the front page had just read.
- Two settings changes at once could lose one.
- j and k now move keyboard focus, not only the highlight; smooth scrolling respects reduced motion.
- A PDF link with a broken %-escape failed a whole batch of previews; a Raindrop token stuck on "too many requests" retried forever; duplicate detection lower-cased link paths and dropped any parameter starting with "share".
- Liked links in the settings list pointed to a broken HN address; a saved summary now says it used no new tokens; HN votes are written to likes only when they change.
- The background page no longer asks Firefox for permissions it can only get from a click.

### For engineers
- `test/background.test.mjs` runs the background page end to end with a fake browser and fake IndexedDB.
- `scripts/release.mjs` signs and stages a release; the release workflow tests every push and signs on request. See DEPLOY.md.

## 0.5.1 (2026-11-10)

### Fixed
- The Discover ribbon no longer sits on top of the story title.
- A preview whose picture fails to load closes the empty space it left.
- Labels use plain capitals again; the synthesised small capitals rendered some letters oddly.

## 0.5.0 (2026-11-10)

### Link previews
- **A preview card for links**: the page's own title, summary, picture, site and date, read from the first part of the page (Open Graph, Twitter cards and plain meta tags) with no cookies and no scripts run. On the thread's story, on links inside comments (up to two per comment, each page once per thread), and on Discover stories on the front page.
- Cards load as you scroll near them, four at a time, and are kept for two weeks. PDFs, images and YouTube links are recognised without a full fetch.
- **A thumbs up on a preview likes the link** itself, kept with the thread it came from.
- Off until you allow it: one switch in settings asks Firefox once for permission to read the pages links point to. Pictures can be switched off, and load without telling the site where you came from.

### Threads that read like a conversation
- **Quotes become quote blocks** in the colour of the person quoted, with their name, found by searching the comments above. Tap a quote to jump to the comment it came from.
- **Every person has one bright colour** for the whole thread: on their name, on quotes of their words, and on the "reply to" line, which now reads as a quote too. Blue is left out; amber takes its place.
- **Typography**: comment text kept to about 72 characters a line, curly quotes, proper dashes and ellipses (never inside code), small capitals for labels, old-style figures with the serif fonts.
- **Sub-discussions**: branches that share their distinctive words are grouped and labelled ("piracy, donations, emulator · 38"). Chips at the top show one at a time; the tree view marks where each begins.

### Discover, sharper
- **In threads**: a "You wouldn't have found these" strip at the top, and the same comments highlighted in place. A comment qualifies when it sits outside your usual topics, has 40 or more words, and is worth reading by HN's own signals: its place in HN's order, its author's karma, the replies it drew, evidence, and first-hand experience ("I worked on…", "at my company…"). Each says why.
- **On the front page**: Discover stays at the top and is now highlighted: a plum band, a tint and a ribbon, in HN's own order too.

### Topics on the front page
- Stories on one subject are **grouped**: the best one in full, the others as rows beneath it, scored as one topic.
- **Topic memory**: Hamsa remembers the topics it has seen for 30 days, so a topic is marked **new today** or **returning · day n**. Only new topics count as *emerging* for Discover.

### Thresholds
- **Flame wars are left out by default**: 40 or more comments at two or more comments per point goes to toss, and never to Discover. A story you liked always stays.
- **Minimum points and comments**, off by default. Discover is exempt, because new stories start small.

### The digest, made from your likes
- **Look again**: what you liked comes back for another look after 1, 3, 7, 16, 35, 90 and 180 days. *Still useful* moves it to the next gap; *Remind me tomorrow*, *Stop reminding* and *Unlike* do what they say.
- **Today, because you liked…**: today's front pages scored only against your likes (shared words, rarer ones counting more; sites; tags). Each story names the like that brought it.
- **Everything you liked**, by topic, as Stories, Comments and Links, each with its context: the thread, the author, an excerpt, the links in it, the date, and whether it was your thumbs up or an HN upvote.
- Likes now keep that context when you make them.

### Fonts
- **Source Sans 3** and **IBM Plex Sans** join the bundled fonts, grouped as serif, sans serif and monospace.
- **Pairings** in one step: Editorial (Source Serif titles, Source Sans text), Classic (Literata and Inter), Modern (Inter), Bookish (Literata), Easy reading (Atkinson) and Technical (Plex Sans).

### Fixed
- A threshold reason now shows even when a story was already below the floor.
- Scoring rules are now v0.5.

## 0.4.0 (2026-11-10)

### Discover: what you would not have known
- A **Discover** section now leads the front page. A story qualifies when it is **new to you** (most of its words appear in none of your tags, opens, likes or favourites, and the site is one you have never saved) and the **home page says it is worth a look** (votes per hour by HN's gravity formula, a healthy comment-to-point ratio, the submitter's karma). Several unrelated submissions on one new subject mark it as **emerging**.
- Score = 0.45 x novelty + 0.30 x quality + 0.15 x new site + 0.10 x emerging, shown line by line under "Why this score". Five per page by default (0 to 15, 0 switches it off).
- **Near-clustering**: stories sharing a tag or most of their title words form a topic; a story on the same topic as one you keep is lifted ("Same topic as a story you keep").

### Likes, dislikes and signals from the home page
- **Thumbs up and down** on every story, on the thread's story, and on every comment. Kept in this browser (`hamsa.prefs/1`) and used straight away: similar titles, sites and tags rise or fall; a liked story is kept, a disliked one is tossed.
- **Your HN votes become likes**: stories you upvoted and comments you upvoted or downvoted are read from the page (only HN's own "unvote" and "undown" links count). Your own thumbs always win over a vote read from HN.
- **Submitter karma** (HN public API, cached) as a small signal, and as part of Discover's quality.

### Backup and sync
- **Backup file**: everything you set and taught Hamsa in one open JSON file (`hamsa.backup/1`): settings, blocklist, likes and dislikes, dismissals, what you open, and topic boosts and mutes; optionally the reading log, and only if you tick it, your keys. **Restore** merges, never overwrites.
- **Firefox Sync**: settings, blocklist, likes and dismissals follow you to every Firefox where you are signed in. No keys and no reading log; trimmed to fit Firefox's 100 KB.
- **GitHub (private gist)**: the same backup pushed to a secret gist and pulled anywhere, by hand or automatically after changes.

### Settings, redesigned
- A new settings page: an illustrated hero with live status (interests, AI, sync, likes), a sticky section menu, an illustrated **How Hamsa works** in four steps, a **Getting started** checklist, and for every section a short **In plain words** explanation with its own drawing.
- Discover, likes and the reading log share one section; backup, Firefox Sync and GitHub sit side by side.

### Front page
- **Five pages** by default (about 150 stories), and a page selector (1 to 6) on the front page itself.
- Sections in Hamsa's order: Discover, Keep, Maybe, Toss.

### Fixed
- An empty karma lookup no longer rewrites the karma cache.
- Thumbs on comments now show their state straight away.
- Scoring rules are now v0.4.

## 0.3.0 (2026-11-10)

### Fixed
- **First load could fail after an install or a browser start.** Every request read the whole tag graph from storage (several megabytes for a large library), and the page gave up while the background page was still starting. The graph now stays compiled in memory and only the keys a request needs are read; page requests retry while the background page wakes; a failure shows a card with *Try again* instead of a half-drawn page.
- **"Show original" did not show the original page.** HN's page was un-hidden but Hamsa's layer stayed on top of it. The layer now hides properly.
- A comment answered by a rebuttal could be removed as "quote only". It is now protected like the rebuttal.
- `scoreFront` could be left synchronous while awaiting the graph; every script is now parse-checked by `npm test`.

### Relevance and ranking
- **Thread context.** A comment on the subject of a story you care about counts as on-topic even when it does not repeat your tag words ("On the thread's topic", up to 0.15).
- **Reply inheritance.** A reply to a relevant comment carries part of its relevance ("Continues a relevant comment", up to 0.12).
- **Author karma**, read from HN's public API and cached for a week, within a 1.2 second budget per thread; missing values keep loading for next time. Can be switched off.
- **Replies drawn** as a signal, and a separate *quality* figure (HN's vote-driven position, karma, replies) used for ordering.
- **Minimum survivors.** A long thread is never cut below 15 comments, or 8 percent of it, by the interest floor; the best-ranked held-back comments return as maybe and say why.
- **What you open is a signal**: sites you open, titles like ones you opened, and tags you click most.
- **HN's published gravity formula**, `(points - 1) / (hours + 2)^1.8`, breaks ties on the front page.
- Scoring rules are now v0.3; cached summaries from v0.2 are re-run on request.

### Duplicates
- **Duplicate submissions** (the same link, after removing tracking parameters, or near-identical titles) merge into one card led by the best-voted submission, with the others listed.
- **Near-duplicate comments** (the same point, by word-shingle overlap) fold under the better-ranked comment as "+n similar".

### Reading threads
- **Survivors view** (the new default): one scroll of what survived, ordered Best (relevance and quality), Relevance or Thread order. Each reply says what it answers, and can show it. **Rebuttals sit directly under the comment they answer.**
- Every comment collapses to one line, smoothly; *Collapse all* and *Expand all*; **j / k** move between comments and **c** collapses.
- **Tree view** keeps the thread in place, with folds that say what was hidden; **Collapse tossed threads** removes the folds entirely.

### Reading options
- **Five bundled fonts** (Inter, Literata, Source Serif 4, Atkinson Hyperlegible, IBM Plex Mono; SIL OFL), chosen separately for text and titles.
- **Better dark mode**: a refined warm charcoal, plus neutral grey and black (OLED) styles. Hamsa works out light or dark itself, so it follows the system instantly.
- In the spirit of Modern for Hacker News: text size, page width, justified comment text, density, and a **skin** that themes the HN pages Hamsa does not redraw (profiles, reply and submit pages, and the Original view).
- **Open in background**: buttons for the story and the filtered thread, and a setting for where story links open (this tab, a new tab, a background tab).
- **Reading log** in this browser: stories, threads and links you open, and the stories you were shown. *Download reading log (JSONL)* gives one row per story with Hamsa's score and what you did, ready for tuning a local model.
- Settings has a **Recent problems** list for anything that goes wrong.

## 0.2.0 (2026-11-10)

Replaced the sidebar with an in-page layer on Hacker News.

- Front page: pages 1 to 4 merged into one list; every story scored 0 to 1 with its reasons; keep, stretch, maybe and toss buckets; *Not for me* with restore; HN order toggle.
- Threads: crust removal (dead, downvoted, abusive, flame chains, meta, quote-only, short), protected rebuttals, an interest floor that keeps off-topic comments away from the model, folds that say what was hidden and why.
- Summary card with tokens sent and received, the cost, and a daily total in the header.
- Daily digest, clustered by topic, built once a day with no model.
- Blocklist: shareable JSON groups, drafted by the model from plain words, suggested from dismissals, tested against today's front page.
- Interest sources: Raindrop, browser bookmarks, HN favourites and upvotes, browser history, bookmark files.
- Parshva's theme system with an Auto, Light and Dark toggle; a swan icon.

## 0.1.0 (2026-11-08)

First version: a Firefox sidebar that summarises one HN thread relevance-first, with deterministic cleaning, a tag graph built from Raindrop, and bring-your-own-key providers.
