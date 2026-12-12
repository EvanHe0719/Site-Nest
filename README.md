# Site Nest

Site Nest is a local-first Windows desktop workspace for collecting and using websites in one focused window. It combines personal websites, work systems, research resources, Chrome bookmarks, schedules, controlled page actions, browser identities, and the Xiaoxu companion assistant.

## Highlights

- Form feedback shows unsaved changes, saving, saved and retry states. Long settings forms keep their action bar available while scrolling; site and Customer dialogs scroll their fields independently from the actions. Background refreshes preserve pending edits, and repeated submits are blocked while saving.
- Shared error feedback explains recognized failures in plain Chinese, removes raw IPC wrappers, paths, URL parameters and credential-like details, and provides a manual next step. Read-only runtime-location and Customer lookups can be retried in place; a saved record with a later display or draft-cleanup failure is not presented as a failed submission.
- A download and local-media hub with current-video/Douyin share-link detection, queue controls, video playback, timestamp notes, subtitle-based streaming AI summaries, and offline PDF/text snapshots. Recovery guidance distinguishes detection, transfer, missing-file and playback problems; relocating an original file preserves its notes and summaries. See [usage and limits](docs/media-library.md).
- Streaming AI answers with stop and retry controls, plus named conversations separated into Personal, Work, and Research spaces with search and archive/restore. User messages appear on the right in light blue; assistant messages use a neutral background on the left. Speaker names remain available to assistive technology without a visible label. Conversation titles and rename controls are preserved; see [usage and validation notes](docs/ai-conversations-history.md).
- A resizable sidebar with a locally remembered width, keyboard controls, and a default-width reset. Drag its right edge between 220 and 420 pixels; narrower windows reserve at least 640 pixels for the main content.
- Browsing history with date, website, workspace, and keyword filters; global search also covers visits and AI conversations.
- Three workspaces: Personal, Work, and Research, each with its own sites, tabs, groups, ordering, and recent activity.
- Embedded websites powered by Electron `WebContentsView`, with navigation history, refresh, zoom, login windows, safe popup handling, and external browser fallback.
- Site library with custom groups, compact card/list layouts, search, pinning, workspace filters, drag ordering, and bulk moves, pinning or deletion. Search, filters, selected group and scroll position are remembered separately for each workspace in encrypted local storage. The latest local library edit can be undone for five minutes; undo restores records and placement without reopening closed pages.
- Same-window split browsing reuses two existing pages from the current workspace, including a Customer page and its originating ticket. Resize the divider by mouse or keyboard, swap sides, and exit without reloading either page. Split pairing lasts only for the current application run.
- Local videos remember playback progress; media search results provide matching excerpts and locate notes, subtitles, summaries or offline text. Timed subtitles support seeking; plain text does not invent timestamps. Audio transcription is deferred.
- Local schedules with date ranges, all-day events, recurrence, reminders, priorities, colors, tags, notes, a 24-hour conflict timeline, and completion tracking.
- Timeline views for work and personal records, including yearly month scale, monthly day scale, detail cards, filtering, and zooming.
- Chrome bookmark import from local `Bookmarks` and `AccountBookmarks` files. Imports are read-only and do not modify Chrome or Google bookmarks.
- Two-way Chrome bookmark sync through a paired Manifest V3 extension. My Sites shows the original folders, empty folders and duplicate bookmarks; create, rename, move and delete actions write back through a persistent queue with conflict review and deletion recovery. Settings only handles setup and connections.
- Optional Google Drive synchronization with per-record conflict review, including local/remote choices and supported keep-both records. Browser sessions, cookies, tokens, API keys, credentials, raw page contents, and form data are excluded.
- Password-encrypted application-data backups with restore previews and automatic recovery backups, plus privacy-filtered diagnostic exports.
- Controlled userscripts with name/domain search, status and existing-tag filters, and separate Installed and Trash views. Page diagnostics prioritize matched, running, failed or stopped scripts; other unmatched or disabled entries can be expanded to inspect their reasons.
- Userscript Website and Workspace settings with reviewed scope changes, exact-host exclusions, and centralized authorization revocation without opening the affected website. Select at least one workspace; selecting every workspace includes future spaces. These controls restrict execution within the script's original matching and permission rules and do not grant new access. Excluding `example.com` does not exclude `sub.example.com`.
- Userscript execution logs remain filterable, remote reviews can be cancelled, and managed resources can be stopped. Existing custom scripts can be edited with persistent local drafts, syntax locations, and a source/permission review before saving a version. Drafts are excluded from sync and application backups; stopping does not reverse arbitrary page changes.
- Local Chrome extension loading for unpacked Manifest V2/V3 extensions, with per-identity enable/disable, toolbar actions, popup support, and permission review.
- Built-in automation center with per-site daily check-in times, stop controls, bounded checks, execution history, and real status reporting. Stopping a check cannot undo a request already sent to a website.
- Xiaoxu companion assistant floating inside the current webpage. It supports optional weather forecasts, focus and wellness reminders, synced personal conversation memory, searchable/editable long-term memories, DeepSeek-compatible questions, page summaries, and selection explanations. A summary can open a personal-record or schedule draft; nothing is saved until the user confirms.
- Zoho Desk read-only connector with OAuth, ticket lists, public thread context, caching, refresh, and triage metrics.
- Persistent browser identities for ordinary websites, NodeSeek, and SAP Support, with explicit session boundaries.

## Privacy and security boundaries

Site Nest stores application state in the local Electron `userData` directory: `site-nest.db` is the primary SQLite store, and `site-nest-data.json` is a compatibility mirror. Application state schema 20 and sync database schema 2 are separate version numbers. Sensitive credentials are kept through Electron `safeStorage` where supported. Google synchronization uses an explicit allowlist and removes authentication parameters from URLs before upload.

Site Nest does not read Chrome passwords, browser history, cookies, or open tabs during bookmark import. It does not upload raw page contents, form input, cookies, browser sessions, OAuth credentials, or execution logs to Google Drive. Personal conversations, explicitly saved memories, and summaries saved as records may contain private content and follow their corresponding sync settings.

Userscript exact-host exclusions and advanced website/local-network authorizations remain local and are not cloud-synced. Configure and review them separately on each computer. Website and Workspace settings can revoke existing authorizations; granting new access still requires the existing website and sensitive-permission confirmations.

Encrypted backups include portable application records and settings, not browser login sessions, installed extensions/password vaults, OAuth tokens, API keys, or device identities. Restore replaces the previewed data and can propagate through later sync; it first saves a recovery archive encrypted with the same password. Do not share the live SQLite/JSON files or unencrypted migration snapshots as diagnostic attachments.

Page AI features use visible page text only after the relevant safety checks. Login, authorization, payment, and password pages are blocked from page summarization. AI results are presented as assistance and are not claimed to be live web search.

Loaded extensions run inside Electron's extension compatibility layer. "Loaded" means the extension was accepted by the runtime; it does not guarantee complete compatibility with every Chrome API. An isolated Bitwarden probe can display its login page, but real account unlocking and autofill are not accepted as working in this release; user acceptance testing is deferred.

## Current limitations

- Google does not provide a general Chrome Sync bookmark read/write API for ordinary desktop applications. Two-way sync requires loading and pairing the bundled Chrome extension once per profile. Site Nest confirms local Chrome changes; Google account and cross-device sync remain Chrome's responsibility.
- NodeSeek, SAP, Zoho, and other websites may still require their own login, verification, CAPTCHA, permissions, or account access.
- Check-ins run while Site Nest is running; a fully closed application does not wake Windows to run them.
- Reminders depend on Windows notifications and a running application. Recurring occurrences are tracked separately; expired reminders are not replayed indefinitely after restart.
- Electron extension compatibility varies by extension. Chrome Web Store online installation is not included.
- The Zoho connector is read-only and requires the user's own OAuth client and organization configuration.

## Development

```powershell
npm install
npm run dev
npm run lint
npm run typecheck
npm test
npm run build:code
```

The project uses Electron 44, Node.js, and plain HTML/CSS/JavaScript. `build:code` performs syntax validation only. Packaging commands create Windows artifacts:

```powershell
npm run package:portable
npm run package:win
npm run package:desktop
npm run package:dir
```

`package:dir` is the default delivery and creates `release/<version>/win-unpacked/` without installer compression; retain the whole folder. `release` runs the checks and then builds this directory. `package:desktop` builds both the offline installer and portable EXE only when requested, without publishing. Online installers require a separately hosted application payload and a stable download URL; they are not configured in this release.

## Repository contents

- `electron/` — main-process services, browser integration, storage, sync, automation, and security boundaries.
- `renderer/` — application UI and interaction logic.
- `test/` — unit and Electron integration tests.
- `docs/` — architecture, integration, release, and feature documentation.
- `assets/` — application assets.

The **0.5.57** release adds bounded close checks for unresponsive pages, per-workspace site-library position recovery, local-video resume, media-search excerpts and content navigation, and same-window split browsing. Closing a page offers continue waiting, force close of that page only, or cancel after the content check waits three seconds. Existing successful-summary protection and encrypted local media drafts remain available. Audio transcription is deferred at the user's request. The directory build target is `release/0.5.57/win-unpacked/`; packaging status, verification results and limits are recorded in the [release notes](docs/releases/0.5.57-browsing-continuity.md). Retain the entire program folder. Development deliveries use `package:dir`; installers and portable executables are generated only when explicitly requested. See the [daily-use guide](docs/daily-use-guide.md) for usage and troubleshooting, and [sync conflict handling](docs/sync-conflict-resolution.md) for schema-2 upgrade and conflict boundaries.

## License and dependency note

Review the licenses of all dependencies before distributing a closed-source build. The extension compatibility layer currently uses `electron-chrome-extensions`, whose distribution terms should be evaluated for the intended release model.
