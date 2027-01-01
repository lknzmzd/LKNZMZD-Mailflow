# LKNZMZD Mailflow

Local-first email productivity workspace v0.29.
Deploy with Cloudflare Pages: framework None, build command empty, output directory public, branch main.

Manual records only. Attachment references are metadata, not uploaded files. Due dates are visible in-app; no background notifications. Browser storage is unencrypted and device-specific. Export backups securely. No sending. A separate experimental read-only Gmail inbox preview is available.

## Gmail setup
Enable Gmail API in Google Cloud, configure OAuth consent and test users, create a Web application OAuth client with authorized JavaScript origin `https://mailflow.lknzmzd.com`. Open `/gmail.html`, enter the public client ID (never a client secret), and connect. Uses gmail.readonly scope and displays 20 inbox message headers per page, supports Gmail search and plain-text conversation reading. HTML, remote images and attachments are not rendered. Tokens are memory-only; no background sync or persistence. Public release may require Google restricted-scope verification. Integration not yet live-tested.

## Outlook preview
Register a Microsoft Entra application supporting personal and organizational accounts. Add a Single-page application redirect URI `https://mailflow.lknzmzd.com/outlook.html` and delegated Microsoft Graph Mail.Read permission. Enter its public application ID on the Outlook page. Uses MSAL popup authentication and memory-only cache; reads inbox metadata and plain-text message bodies. No sending or mailbox modification. Live authentication not tested.

## v0.7 cloud foundation
The mailbox connections page links both provider workspaces. Cloud sync is not enabled. `schema.sql` is a proposed D1 schema with workspace membership and revision fields; no public database endpoints are exposed. Before enabling sync, implement verified identity, server-side membership checks, transactional revision checks, deletion handling and migration tests. Never use email addresses or client-supplied workspace IDs as authentication.

## v0.8 authenticated API preview
`functions/api/workspace.js` is a disabled-by-default read-only Pages Function. Configure a Cloudflare Access application protecting `/api/workspace`, set ACCESS_ISSUER to the exact team issuer URL (no trailing slash), ACCESS_AUD to the application audience, bind D1 as DB, apply schema.sql, and provision user/workspace/membership rows administratively. Only then set CLOUD_SYNC_ENABLED=true. GET lists authorized workspaces; GET ?workspace=ID returns up to 200 non-deleted records. JWT signature and claims are verified against the configured issuer; SQL queries are scoped to membership. No write endpoints, browser synchronization, automatic provisioning or AI processing yet. Requires security and integration testing before enabling with real data.

## v0.9 workspace redesign
Dashboard breakdown, upcoming follow-ups, quick filters, compact record previews, full detail dialog, list/grid views and bulk completion/deletion of visible selected records. Existing local storage format is unchanged. Cloud API remains disabled by default; no new cloud writes.

## v0.10 productivity modules
Follow-up board with status transitions, monthly due-date calendar, derived contact directory with record history, local template-based draft studio, persistent appearance preference and Ctrl/Cmd+K search shortcut. No AI provider or cloud synchronization is enabled. Existing records remain compatible.

## v0.11 productivity toolkit
Six reusable template presets, plain-text signature builder, local record analytics, and all-day ICS export of active dated records (titles and dates only). Calendar import is manual; no Planflow API or AI provider is connected. Existing storage remains unchanged.

## v0.12 mailbox capture
Save a selected Gmail conversation message or Outlook message into the local workspace as an email, follow-up (due in three days), or reusable template. Explicit confirmation precedes local storage; duplicate content is checked. Bodies are limited to 30,000 characters. No mailbox writes or cloud transfer. Reload other open workspace tabs after capture; concurrent local edits are not supported.

## v0.13 AI assistant preview
Protect /api/assistant and /assistant.html with Cloudflare Access, configure ACCESS_ISSUER and ACCESS_AUD for the API, bind DB and provision memberships, set OPENAI_API_KEY as a secret and optionally OPENAI_MODEL. AI_ENABLED defaults to disabled. Before enabling, configure per-user rate limits and provider spending limits and test authentication. Explicit consent required for each request. Text is sent to OpenAI; store:false does not guarantee zero retention. No automatic sending, mailbox access or AI history. Provider costs apply.

## v0.14 AI quota and mailbox workflow
Apply migrations/001_ai_usage.sql to existing D1 databases before enabling AI. Atomic conditional counters limit provider attempts to 20 per user and 100 globally per UTC day by default (AI_USER_DAILY_LIMIT and AI_GLOBAL_DAILY_LIMIT). Failed attempts and global-limit rejections can consume user quota; no refund. These are request caps, not monetary spending caps. Set provider budget controls separately. Mailbox readers can transfer up to 12,000 characters to the assistant via same-tab sessionStorage, removed when the assistant loads; consent is still required before sending. No automatic AI calls.

## v0.15 cloud record management
Separate /cloud.html workspace supports manual refresh, create, edit and soft-delete. Requires existing Access/D1 configuration and CLOUD_SYNC_ENABLED=true plus CLOUD_WRITE_ENABLED=true. Writes enforce owner/editor membership in the mutation SQL and expected revisions; conflicts return 409. Viewers can read only. Existing local records are not migrated. Read limit remains 200. No automatic sync or conflict merge. Test before enabling.

## v0.16 explicit local migration and cloud backup
/cloud.html adds a consent-gated local-to-cloud import review and JSON export of cloud records. Import preserves local records, creates only new IDs using revision 0, stops on conflict/error and never overwrites existing IDs. The 200-record API limit prevents complete migrations/backups for larger workspaces; import/export are blocked when 200 records are returned. The browser does not synchronize edits automatically, and a backup is a snapshot rather than a restorable cloud backup. Keep independent backups. Live integration tests are pending.

## v0.17 paginated cloud records
GET /api/workspace?workspace=ID supports keyset pagination (100 records per page, nextCursor). Cloud UI retrieves all pages up to a 10,000-record safety cap before enabling import/export, preventing incomplete cloud snapshots caused by the former 200-record cap. Import remains opt-in and does not overwrite existing IDs. Pagination is not a transactionally consistent snapshot if another device changes records during loading; use backups with care. Live Cloudflare/D1 integration tests remain pending.

## v0.18 automated checks
GitHub Actions runs JavaScript syntax validation and Node built-in tests for the cloud API: disabled-by-default behavior, signed Access JWT validation, authorization, malformed cursors, pagination, viewer write denial, cross-origin rejection, input validation and revision conflicts. Tests use mocked D1 and a generated signing key; they do not prove real Cloudflare Access/D1 integration. Run locally with Node 22: node --test tests/*.test.mjs. CI results must be inspected after the push.

## v0.19 cloud conflict review
Cloud edit HTTP 409 opens a side-by-side comparison of the unsaved draft and latest cloud record. Users can copy the draft, return to editing, or explicitly overwrite the latest revision (still protected by optimistic concurrency). Deleted records cannot be overwritten. Optional 60-second refresh runs only when the page is visible and no editor/import/conflict dialog is open. Auto-refresh defaults off; no automatic upload of local records. Cloud deployment and live integration tests remain pending.

## v0.20 editor draft recovery
Cloud editor stores an unsaved draft in tab-scoped sessionStorage as fields change and offers Recover unsaved draft after a reload. Recovery requires the original workspace and editor permission, and saving still uses revision checks. Successful saves and explicit Cancel clear the draft. Drafts expire after 24 hours. sessionStorage is unencrypted and may survive tab restore; avoid sensitive drafts on shared devices. Only one draft per tab is retained; opening another record replaces it. No automatic cloud upload or sync.

## v0.21 draft and conflict regression coverage
Added shared, side-effect-free cloud-safety.mjs validation and Node tests for draft expiry, field constraints, workspace IDs, revision comparisons and overwrite eligibility. Cloud UI imports the tested validator and checks that overwrite targets are a newer revision of the same record. Repeated 409 conflicts now update the already-open comparison dialog rather than attempting showModal twice. Cloud.js runs as an ES module; Cloudflare Pages serves the .mjs module as a static asset. No automatic uploads or cross-device local sync. Browser end-to-end and live D1 tests remain pending.

## v0.22 cloud consistency checks
Import review now reloads cloud IDs, then checks that local candidate content and cloud ID/revision listing are unchanged before upload. Cloud export fetches two full paginated listings and refuses export if their IDs/revisions differ. Nine new regression tests exercise these comparisons. This is best-effort consistency, NOT an atomic database snapshot: changes can occur between checks, and imports can partially succeed. Never treat a JSON export as a transactionally consistent backup. Live D1/browser verification remains outstanding.

## v0.23 interrupted import recovery
Migration review now binds candidates to the selected workspace. Starting an import after switching workspaces is refused. Each confirmed uploaded ID is reported on failure, and the UI instructs users to re-review a fresh cloud listing to skip already-present IDs. Creates still use revision 0 with server-side duplicate protection; an ambiguous network failure must not be interpreted as a guaranteed rollback. This is manual resume by re-review, not an automatic retry queue. Live D1 integration remains unverified.

## v0.24 import recovery regression tests
Added a pure planImportRetry function and nine Node tests for interrupted import retries, already-present IDs, ambiguous successful uploads, workspace switches, local edits, missing records, duplicate cloud IDs, and unrelated cloud records. The migration start path invokes this validator after checking the refreshed cloud listing. Retries remain manual and require a new review; no automatic overwrite or background sync. CI tests are mocked/unit tests, not browser or live Cloudflare D1 integration tests.

## v0.25 refresh safety and pagination regression tests
Cloud page loading is now shared between refresh, conflict review, import review and backup export. A failed refresh retains the last successfully loaded records instead of clearing them, warns that retained data may be stale, and restores the previous workspace selection when switching fails. The shared pagination helper rejects malformed, duplicate, unordered, oversized and invalid-cursor pages; 11 Node regression tests cover failures and boundaries. Import execution uses the validated pending plan rather than the unfiltered candidate list. This does not provide transactional snapshots or browser end-to-end testing; cloud writes remain gated by Access, D1 and explicit feature flags.

## v0.26 unsaved draft replacement protection
Opening another cloud record now checks the existing valid tab-scoped unsaved draft and requires explicit confirmation before replacing it. Declining preserves the draft and points the user to recovery. Eight new Node regression tests cover same-record, cross-record, cross-workspace, revision changes, invalid targets and immutability. Draft storage is still unencrypted sessionStorage and only one draft per tab is supported. Browser-level end-to-end testing and live D1 verification remain pending.

## v0.27 opt-in draft recovery
Draft recovery is disabled by default on page load. Enabling it explicitly permits unencrypted tab-scoped sessionStorage writes. Disabling requires confirmation before discarding an existing recoverable draft. Existing drafts remain recoverable after reload. This does not encrypt browser storage or provide end-to-end browser tests.

## v0.28 browser regression tests
Added Playwright Chromium browser tests with a local static test server and mocked workspace API. Tests cover draft storage disabled by default, opt-in recovery across reload, refusing to overwrite a recoverable draft, and refusing to disable recovery when discard confirmation is declined. GitHub Actions now runs browser tests in a separate job in addition to Node tests. This is not a real Cloudflare Access/D1 integration test; automatic sync remains disabled.

## v0.29 browser CI compatibility and coverage
Pinned Playwright browser job to ubuntu-24.04 after ubuntu-latest selected unsupported ubuntu-26.04, preventing Chromium installation. Added browser tests for optimistic edit conflict presentation and interrupted local-to-cloud imports, including preservation of local records. The browser suite uses mocked workspace responses; live Cloudflare Access and D1 integration remain unverified. No automatic cloud sync was enabled.
