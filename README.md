# Artha — Give your money a purpose.

With ₹35,000 in monthly income and ₹21,500 in expenses, how should you divide the remaining ₹13,500 between an emergency fund and a home deposit? Artha compares what you can save with what each deadline requires.

[Try the allocation demo](https://alokramtekeportfolio.vercel.app/demos/artha/) · [Watch the full app](https://alokramtekeportfolio.vercel.app/assets/demos/artha.webm)

For a local copy, run `npm ci` and `npm run build` in the repository root. Open the generated **Artha.html** and use the sample data. On Overview, expand the savings gap to try a different split without editing either goal. Open Goals to check the original targets.

## Source and privacy

[The source repository](https://github.com/alok4127/Artha) was public at the time of review. The npm private flag prevents accidental package publication. It does not restrict GitHub access. Treat all tracked content as public. Keep credentials, private statements, databases, backups and hosting bindings outside source control. Use only synthetic data during development. Source visibility does not establish who can access a running service.

The base CSS has a byte-level regression check. Chart behaviour is checked in rendered markup and Chrome. Every checkout checks the original stylesheet in `design/original.css`. When the local HTML archive is present, the test also compares its stylesheet and verifies the complete archive checksum. The built-in CSV fixture is in `sampleStatement.ts`.

## Monthly figures

The overview compares the selected calendar month with the prior month using recorded transactions. Savings equal credits minus debits. The goal estimate deducts the required contribution once from that month's savings. Future goals divide the remaining amount by months left, rounded up to the next paisa. Due and overdue balances count in full. Budget limits and recurring spending are not deducted again. Missing or partial statements can distort comparisons. The estimate excludes upcoming unrecorded bills and is not a bank balance. Planning and forecasts use the three-month average when all three months have records.

Use the spending slider with touch, arrow keys, Home or End, or expand the daily table for exact amounts. The chart compares through the last shared day initially. A dash means that calendar day does not exist in that month.

## Recovering from interrupted work

- In the standalone edition, saving checks the encrypted record against the one you opened. When another tab changes that record, Artha locks the stale view. Reopen the latest copy before re-entering an unsaved change. Keep the same browser profile and file location. Do not clear browser storage to fix a save error.
- The account client waits up to 30 seconds per request. If a save response is lost, it checks whether the server holds that exact encrypted update. It never repeats the write automatically. If the result remains uncertain, review the latest records before retrying.
- Use **Reports → Print report** for private records. Private content is hidden from ordinary print styles until the confirmed print action. A browser extension, modified page or compromised device can still copy unlocked information.
- Use **Tab** to reach Skip to content. The CSV preview can receive focus and scroll with the keyboard. Account and editor dialogs return focus to their opener when it remains available.

## Historical checkpoint for security release 7 — audit, offline recovery and isolated CSV parsing

Synthetic development only; public release remains blocked. No actual customer database, external mail, live bucket or production deployment was used in this checkpoint.

- Production mode now **requires** an independently generated 256-bit audit key (`ARTHA_AUDIT_KEY`, 64 hex characters) and separate audit storage. Node requires a private absolute `ARTHA_AUDIT_FILE`; Compose sets `/audit/events.jsonl` on a separate volume. Worker requires a separately provisioned private `AUDIT` R2 binding distinct from its ledger `BUCKET`. Do not put keys in code or source-controlled environment files. Audit records contain only a random request ID, fixed event name, time, attempt/result, status and HMAC-pseudonymized claimed account identity. No financial records, passwords, recovery material, tokens, full emails, raw request bodies or headers are recorded. A missing attempt sink blocks the operation; a result failure reports an uncertain outcome rather than sending credentials or claiming success. HMAC detects modified records, not wholesale removal or compromise of the audit key. Configure independent write-once retention, access controls and alerting at deployment; do not call the local file immutable.
- Review exported JSONL audit records with `node audit-check.mjs <absolute audit file>` using the privately supplied audit key. It identifies invalid MACs, duplicate or unmatched attempts/results and recent authentication/write rejection counts. It does not prove complete events were never removed. No external collector or notification service is configured.
- Added a bounded **offline** SQLite snapshot utility. Stop and checkpoint the service first. Use a distinct, securely supplied 256-bit `ARTHA_BACKUP_KEY`; never reuse the vault, account or audit key. `node ops-backup.mjs snapshot <absolute database> <new absolute .arthadb file>` validates and serializes the database in memory, then writes an AES-256-GCM encrypted file without a plaintext staging copy. `node ops-backup.mjs restore <absolute snapshot> <new absolute database>` verifies authentication and SQLite integrity before writing only to a new destination. Requires Node 24.16+; limited to 256 MB. Keep both snapshot and restored database outside synchronized/source directories, with restrictive permissions. Restore is offline-only until independent deletion reconciliation and authorization; an old snapshot can resurrect records deleted after its creation. The synthetic drill verified exact ledger restoration, bad key/tampering denial, no destination overwrite, old session rejection and deletion state at snapshot time. Automated off-site backups, actual retention and production RPO/RTO still require infrastructure.
- Served CSV imports run in a same-origin, dedicated parsing worker with transferred bytes, strict bounds and a ten-second timeout. If the worker fails, the served account edition refuses the import; the separate file-based offline edition retains its bounded local parser. No raw CSV leaves the device. Browser test used the offline built-in synthetic statement: 29 records, 4 flagged rows, December income ₹35,000 / expenses ₹17,000 / savings ₹18,000. Strict backend browser smoke test was blocked by localhost connection timeouts in both in-app and Brave browsers. The packaged worker itself and both asset responses were tested in automation.
- `npm run release:preflight` fails unless a registry-backed integrity lockfile and main source Git repository exist. `npm run release:verify` also runs the online dependency audit and regression build/test suite; this does not replace an independent release review. The npm registry was still unreachable and the Docker Engine was not running. Compose configuration syntax was validated using test-only values. No container, actual provider connection or app-store release was verified.

## Historical checkpoint for security release 6 — production enrollment and signed vault writes

This is a development build, not a production approval. Use synthetic data only. The current private site has not been redeployed or verified by this change.

- Keep the 15-character minimum for new account passwords and vault passphrases. For convenient unlocking, open Security Centre and select **Link device PIN / biometric unlock**. A compatible WebAuthn PRF authenticator may offer its platform PIN or biometric verification. PIN length and retry limits are chosen by the operating system; Artha does not receive or store the PIN or biometric. This shortcut unlocks the vault after account sign-in; it is not server-side passkey login. Keep the independent passphrase for recovery.
- `ARTHA_SECURITY_MODE=development` (default) is for synthetic local/private tests only. `staging` and `production` enforce verified email and MFA on the backend before financial records can be read or written. Both require `ARTHA_MAIL_KEY` and `ARTHA_MAIL_FROM`; production Node additionally requires its HTTPS origin and private invitation. Docker Compose now selects production mode and fails if required mail configuration is absent. Configure credentials through private runtime secret management, not source, frontend variables, command transcripts or screenshots. The existing Worker deployment must separately set its private runtime environment. No real verification mail or live infrastructure was tested.
- Enrollment takes place before a vault is loaded. Production MFA cannot be disabled; authenticator replacement requires the existing factor, confirms the replacement and revokes other sessions. Keep spare recovery codes safely.
- Staging/production writes require a P-256 ECDSA proof tied to the authenticated session, account identifier, expected version and ciphertext. The browser creates a non-extractable ephemeral private signing key at sign-in, holds it in memory, and sends only the public key and signatures. Refreshing the page loses this key and requires fresh sign-in. A stolen cookie alone cannot sign a new valid write. This is session proof-of-possession, **not** a long-term vault signing key or protection against a fully compromised unlocked client/storage administrator. Independent rollback recovery and managed backups remain open release gates.
- Both backends reject repeated failed authentication attempts; the Node backend now persists a bounded per-account failure window in SQLite. The additional request limits are not distributed WAF/DDoS protection.
- Run `npm run verify` locally. Tests use isolated synthetic accounts and mocked mail/Worker storage. A full package-registry-backed lockfile and clean install could not be verified while the registry was unreachable; do not use this build for public release until reproducibility, security scanning, actual infrastructure and independent penetration testing are verified.

## Windows

Use Node.js 24.16 or later. Double-click `Start-Artha.cmd` to start the account edition at http://localhost:5199/ and open Chrome. Keep the terminal open. If Chrome is unavailable, open the address manually. Stop the previous local server before restarting after a rebuild. `Start-Artha.cmd --rebuild` rebuilds before launch. `Start-Artha.cmd --build-only` generates the app, standalone HTML and packaged Worker without starting the account server.

`Artha.html` is the standalone edition with separate encrypted storage in the current browser. Keep the file in the same location and use the same browser profile for existing records. Account and offline storage do not sync automatically.

## Sign in with a passkey

The account edition supports one sign-in passkey per account. Use a current browser on the launcher address or the configured HTTPS origin, with a discoverable passkey that supports WebAuthn PRF and user verification. The standalone file has no account server.

1. Stop the previous local server and open `Start-Artha.cmd`. An existing account at the numeric loopback address uses the same database. Sign in again because localhost has separate browser cookies. Stay on the same address and port for passkey sign-in.
2. Open **Security Centre → Add sign-in passkey**. Confirm your password and any enabled MFA. Follow both device prompts to create and verify the credential. Check that the status reads **Active**.
3. After signing out, choose **Use my records → Use a passkey**, enter the account email and any required MFA code, then choose **Continue with passkey**. Unlock the vault separately. Keep your account password, recovery material and vault passphrase safe.

Choose **Use account password** if the device is unavailable. To replace a passkey, remove it in Security Centre before adding another. Adding or removing it ends other sessions. Changing or resetting the account password revokes the sign-in passkey and the separate device unlock link. Removing a link in Artha leaves the credential in your device or password manager. An interrupted setup may also leave an unused credential there.

Artha verifies the signed response on the server. The browser sends a key derived from the passkey PRF to the account service during setup and sign-in to protect or recover the outer account key. The browser strips the raw PRF result. The service stores the wrapped account key and public credential metadata. The device PIN, biometric data and vault passphrase stay off the server.

After `npm run build`, run `npm run test:passkeys` for the synthetic virtual authenticator checks or `npm run test:browser` for the full Chrome review. Both use isolated browser contexts and require Chrome. Use only synthetic data.

## Security release 5 · 13 December 2026

Use the private site or the Node account edition for account controls. Sign into personal records, unlock the vault and select Security Centre. On mobile open More. Existing sessions predating this release require sign-in again. Use a unique account password, a different vault passphrase and a separate backup password. Keep copies outside the device.

1. Choose Set up authenticator. Confirm your account password. In an authenticator app on a separate trusted device add a time-based account using the displayed secret. Confirm with a fresh six-digit code and your account password. The setup expires after ten minutes. Save all six single-use MFA recovery codes securely. They are separate from the account recovery code. Use a fresh OTP for each action.
2. Test sign-in on a second device and revoke that session. A lost authenticator requires spare codes for login and removing or replacing the factor. Retain at least two. Password reset still requires the second factor. There is no support override.
3. Use Reports to export a synthetic ledger and test restoration in an isolated test account. Protected export and restore prompt for the account password and the configured factor. These are application controls. A compromised unlocked client can already read the data. An authorisation event cannot establish that a download finished.
4. Security Centre shows the latest 50 account events. Device labels are browser estimates. No persistent hardware identification, external monitoring or immutable audit store is configured. Revoke other sessions on unexpected activity. Replace exposed credentials and rotate the vault passphrase. Account deletion removes the current record and sessions. Hosted storage keeps a deletion marker at a hashed identifier. Historical snapshots, previous installations, downloaded exports and original bank statements are separate.
5. Online lookups are opt-in for each personal session. The sample uses online search. Avoid entering any account information in a market query. The guide uses local rules and has no remote model or transfer tool.

Email delivery is disabled without ARTHA_MAIL_KEY and ARTHA_MAIL_FROM in server secrets. Enabling it discloses email addresses and one-time verification messages to Resend. Review vendor terms, sender domain and privacy implications first. The provider call has only been tested using a mock. Verification is optional and is not an identity guarantee. No secrets belong in Vite, git or screenshots.

## First use

1. Select **Use my records** and **Create account**. Your email identifies the account locally. Email verification depends on the server configuration. Strict environments require verification and MFA.
2. Save the one-time recovery code away from your password. Choose a separate unique vault passphrase with at least 15 characters and store it in a password manager. You need both account access and the vault passphrase on every device. Existing accounts can sign in, choose **Security Centre → Replace password recovery code** and enter their current password. Replacing a code invalidates the old one.
3. Select **Import CSV**. Preview rows before saving. Date, Description and Amount are required unless separate Debit and Credit columns replace Amount. Use YYYY-MM-DD or DD/MM/YYYY. Category is optional. Negative amounts represent spending. Quote amounts containing commas. Duplicate detection matches counts by date, description and amount. Review transfers and refunds manually.
4. Set monthly limits in **Budgets** and record target amounts, savings and due months in **Goals**. Goal balances are updated manually. Sample edits disappear on reload.
5. **Investments** allocates monthly capacity after the cash reserve, starting with the nearest deadlines. The independent investment calculator uses a hypothetical annual rate and end-of-month contributions. It excludes fees, inflation and taxes. Nothing executes trades or moves funds.
6. Fund lookup requests published Indian mutual fund NAVs from https://api.mfapi.in. Only search terms or numeric scheme codes are forwarded. The page shows the valuation date and fetch time. Refresh can return a cached result within five minutes. Quotes can be older on holidays or when the service is unavailable. A missing price does not count as zero.
7. **Reports** compares categories and averages three consecutive months of recorded transactions. Partial months can skew estimates. Recurring descriptions identify repeated payments, which may include unrelated purchases with the same description.
8. Under **Reports → Encrypted backup**, export all personal records with a separate password. Restore previews counts and requires confirmation before replacing existing records. Backup files do not contain the login password or recovery code. Keep backup passwords safe.
9. **Forgot password?** uses your saved code and email to re-encrypt records and close existing sessions. Save the new code. Without the password or a working code, you need a separate usable backup. Sign out on shared computers.

## Storage and security review

The default Windows database lives at %LOCALAPPDATA%\Artha\accounts.sqlite, outside the project and its OneDrive sync. The server stores names and emails in plain text. Financial records use AES-GCM and a password-derived scrypt key. Sessions keep the key in server memory for up to eight hours and expire on restart. A random recovery code protects a wrapped copy of the key. Backup files use a separate PBKDF2-derived key and AES-GCM. Stop the server before copying the SQLite file. The remote provider never receives your ledger through the fund lookup.

The API checks host and write origin, validates the encrypted envelope, restricts request size and authentication frequency, checks version numbers and enforces account ownership. A stale write is refused. Other tabs check every 30 seconds and on focus. While editing or viewing Reports, reload after a conflict to avoid losing work. This is a code and test review, not an independent audit. Outstanding risks include single-process availability, an instance-wide throttle, optional MFA, unconfigured verification email, and dependence on the integrity of the web client.

## Hosting and cross-device use

Local mode binds only to this computer. Two devices must reach the same hosted instance to sync automatically. An encrypted backup is an alternative for manual transfer. Local accounts are not uploaded automatically.

The Dockerfile copies the already built dist directory and the runtime modules. Run a single instance with a persistent writable volume mounted at /data. The supplied compose.yaml binds to host loopback for an HTTPS reverse proxy. Set ARTHA_ORIGIN to the exact external HTTPS origin without a trailing slash, set ARTHA_INVITE through secret management to a high-entropy random invitation of at least 24 characters, and run docker compose up --build -d. Terminate TLS at the proxy, preserve the external Host header and pass the original Origin. Block direct public access to the Node port. Set up private access, scheduled volume backups, restore drills and proxy rate limits before handling sensitive records. Do not deploy this SQLite service on ephemeral storage or as multiple replicas.

The hosted edition uses the build in hosted. It uses a Worker with an R2 binding named BUCKET. The Docker runtime targets a separate Node-compatible host. Each environment has its own accounts. For transfers, use an encrypted backup and review it before restoring.

The private Worker uses password-based key derivation with Web Crypto and stores encrypted objects with conditional writes. It supports up to eight sessions per account. Restrict access to the owner and explicitly invited viewers. Live access settings were not checked. The Worker relies on the platform access boundary instead of an invitation. Its request limits are per running isolate. Verify the access policy, persistence, concurrency, backups and resource limits on the target platform before production use. Never upload local account databases or backup files with source.

The eight main views share the centred Artha wordmark, tagline, palette and mobile navigation.

## Development and verification

Use `npm ci` on a fresh checkout. Run `npm run build` before `npm test` to generate the web app, offline HTML and local Worker bundle. `npm run release:preflight` verifies the source root and lockfile structure. It cannot evaluate source visibility, branch protection or deployment readiness. Keep runtime credentials and backup configuration out of the test process.

Run `npm run test:browser` with Google Chrome installed. Playwright Core starts a fresh browser context and an in-memory loopback service with no account configuration. The test blocks external page requests. Add `-- --screens` to capture synthetic views in `dist/review`. These checks cover six viewport widths, keyboard and touch controls, selected axe-core WCAG A/AA rules, synthetic account and standalone interactions, cross-tab changes and page hiding. The tests emulate print media and intercept the print call without sending anything to a printer. They do not certify accessibility or replace physical device testing.

## Phone use and financial guide

On your phone open the private site with the invited ChatGPT account. Use the browser menu to add it to your home screen where supported. The hosted app needs a connection. Tap More for budgets, goals, reports, and account controls. Records in the local app stay separate. Transfer them with an encrypted backup if needed.

Choose Financial guide on desktop or Guide on mobile. The comparison uses your monthly data, goals, cash buffer, deadline flexibility and loss tolerance. Its 24-month, 60-month and 20% cutoffs illustrate tradeoffs. They are not regulatory thresholds or risk scores. See https://investor.sebi.gov.in/investment-thingsbeforeinv.html and https://investor.sebi.gov.in/riskometer.html for background.

Payment check is a local checklist. Review highlights matching same-day debits, selected suspicious phrases and debits at least three times the median of up to twelve earlier payments with the same description, with at least three comparisons. These checks cannot confirm fraud or stop transfers. CSV matching against existing records happens before review. See https://www.npci.org.in/fraud-awareness for UPI guidance.


## Vault and testing

The browser validates ledger data and encrypts it with AES-256-GCM before saving. PBKDF2-SHA256 uses 600,000 iterations with a 16-byte random salt. Version 2 uses a random AES-256 key per write wrapped with the passphrase-derived key. Separate random 12-byte IVs and purpose-specific authenticated account identifiers protect the key and the ledger. Version 1 opens and migrates on the next save. Keep the new reader for any rollback. Account recovery resets the outer password only. Losing the vault passphrase requires an independent readable backup and a fresh account. Existing records are migrated only when setup succeeds. Historical database copies, CSVs and old backups remain under their previous protections. Account metadata, login and quote searches are outside the vault. The app clears the unlocked view after about five minutes of inactivity. The account server also enforces a five-minute idle cutoff with an absolute eight-hour limit. Unsaved input may be lost. Signing out also ends the server session. Avoid shared devices. Malicious scripts or a compromised device could read unlocked data.

In sample mode choose Transactions → Test CSV → Load test statement → Replace sample only. File selection is reserved for private imports. This replaces the sample until reload. Expect 29 transactions and four review flags. December 2026 has ₹35,000 income, ₹17,000 spending and ₹18,000 savings. Use synthetic statements until independent security and operational review.

## Market connections and reporting

The server needs UPSTOX_ANALYTICS_TOKEN in private runtime secrets for live snapshots. Use the read-only analytics token from https://upstox.com/developer/api-documentation/analytics-token/ and check provider display rights before enabling for viewers. Never paste credentials into chat or source, frontend build variables, logs, or browser storage. Rotate at expiry or suspected exposure. Only the ten predefined NSE equities are supported. The page refreshes every 15 seconds while visible after a successful response. Always check the last trade time. No streaming or automatic execution.

KITE_PUBLISHER_ID is a public Publisher app identifier only. Never put an API secret here. Review https://kite.trade/docs/connect/v3/basket/ and register the correct HTTPS redirect with Zerodha. Use a landing page that discards broker redirect parameters and has no analytics or request query logging. Artha does not exchange a callback token. With both services disconnected the order draft remains local and users can open their broker separately. Confirm prices and any order with the broker. No holdings or bank connection is implied.

Investments also supports a local Complete NAV Report from https://www.amfiindia.com/net-asset-value/nav-download. Verify the file and valuation date. Report suspected fraud opens verified bank contact options only. Recheck the official pages linked in Fraud.tsx before each release. No transaction is disputed automatically.

## Release gates and response plan

Development must run with synthetic records and isolated credentials. Use the in-memory service for tests. Stage with a separate project, bucket and secrets before admitting testers. Never duplicate a production bucket into a lower environment. The desktop server and hosted Worker are distinct backends. Preserve both sets of tests. The hosted directory contains generated UI assets after building. Edit React sources in the parent folder and run npm run build, then npm test. Verify both exit codes. Disable releases on failures. Preserve the deployed source and the version 2 decryption path. Do not roll back to version 4 after MFA or envelope migration.

- Lost device or unexpected login. Revoke sessions, secure the email account, retain timestamps, reset the account password using the recovery code and fresh factor, rotate vault keys and check independent broker or bank records. If the device held secrets, replace them. A disconnected device may retain displayed records.
- Storage incident. Isolate access, preserve evidence with restricted retention, revoke credentials, investigate scope, confirm legal deadlines with the responsible incident lead and assess customer notifications. Do not copy raw statements, secrets or recovery material into incident logs. Record decisions and timestamps. For covered entities assess CERT-In reportable incidents immediately against the six-hour deadline and applicable 180-day ICT log requirement. Review DPDP implementation dates, breach updates, erasure exceptions, grievance channels and retention with Indian counsel before launch.
- Recovery drill. Restore encrypted backups to a separate clean environment with authorised keys, verify transaction counts, paise totals and dates, test that deleted users and revoked sessions stay disabled, record actual recovery time and data loss. No automated infrastructure backups or recovery objectives have been verified.
- Production blockers. Complete independent identity, passkey and recovery review, protected release signing and reproducible dependency installs, independent monitoring and alerts, audit retention and deletion tests, provider-managed key management, private networking and abuse controls. Verify ASVS and API Security Top 10 requirements, MASVS with physical devices, an authorised independent review and remediation retest. Desktop Docker runtime and native apps remain unverified.
- Future architecture. Preserve browser-side encryption when moving service metadata to Spring Boot and PostgreSQL. Test row ownership with an unprivileged application role and deny-by-default row security. Separate server secrets and per-environment KMS keys. Keep raw ledger decryption out of support, telemetry, remote AI and partner services. Bank data must have purpose-specific, expiring, revocable consent through eligible regulated partners. Investment execution needs regulated onboarding, explicit signed order review, idempotency, durable receipts and reconciliation. Artha currently has no execution engine. Complete applicable review before enabling any of these paths.

## Gold reference dates

The metal quote must have an explicit time zone and be at most four days old. A one-minute clock tolerance applies to the timestamp. The exchange rate has only a date. The app compares that date to the portfolio calendar in India, accepts dates up to seven calendar days old, and rejects later dates. When a quote is unavailable, the portfolio still supports a manually dated price. Run the position tests to check the India midnight boundary and invalid quotes.
