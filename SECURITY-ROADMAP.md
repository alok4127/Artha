# Artha — security baseline and release gates

## Current local review

- [GitHub lists the source repository as public](https://github.com/alok4127/Artha). No access settings were changed. The repository includes the main source, lockfile and CI workflow. Local preflight verifies the Git root and registry integrity entries. It does not establish branch protection, a clean install, dependency safety or production readiness.
- The sample statement action is separate from the private file picker. It replaces only the in-memory demonstration. Uploaded statements require a private vault and explicit preview confirmation. A sample view can be displayed while a private session is active. Sign out to end the session.
- Print confirmation opens as a modal. Unmounted forms stop pending backup downloads, restore submissions and print requests before the next client action. Work already sent to a backend may complete. Browser print commands and compromised clients remain outside this protection.
- Use only synthetic fixtures. Local tests include account and standalone flows, an in-memory session timeout, encrypted backup restoration and a packaged Worker simulation. Hardware passkeys, real email, production storage, offsite recovery, native devices and independent assessment remain open.

### Local safeguards and verification

- Both account backends bind current-client vault passphrase changes to a session, record version and SHA-256 digest covering the account and proposed encrypted envelope. The grant expires after 60 seconds and a successful write clears it. Strict mode requires this digest. Development mode still permits older local clients without the digest, with session, time and version checks. This does not establish durable rollback protection or bind ordinary edits and restores to a trusted history.
- The standalone edition checks the original serialized revision on unlock and before saving. Web Locks serialize cooperating writers when supported. In other browsers, simultaneous writes can still race. Storage notifications and page hiding clear the private view. The application cannot guarantee memory erasure or prevent operating system screenshots.
- Private print styles hide the ledger outside the confirmed action. Client checks supplement server verification. Print interception in tests verifies the application path only. Backup export rejects invalid or oversized books before producing files.
- Account requests have bounded waits. Session teardown cancels pending client requests. A lost write acknowledgement triggers a read to compare account, next version and every encrypted field before reporting success. A request already received by a service can still complete.
- Local verification used synthetic fixtures only. The full suite passed 112 checks with one skipped historical reference. Chrome covered all eight sample views at six widths, 26 axe-core scans of selected states, keyboard navigation, two standalone tabs, synthetic account import, a simulated page-hide event and an idle deadline. The print call was intercepted. Manual screen-reader testing, physical devices, native print dialogs, actual browser cache restoration and production infrastructure remain unverified.

The following release checkpoints record earlier conditions. Their test counts, lockfile status and checkout notes are historical.

## Implementation checkpoint — security release 7

- Both backends have independently keyed redacted audit events with attempt/result correlation, a separate sink, HMAC integrity validation and a checker for invalid/duplicate/unpaired entries and recent denied actions. Production refuses to start/serve account APIs without audit configuration. A failed pre-operation audit write blocks the action; a failure after mutation returns an uncertain outcome without credentials. Local JSONL and simulated R2 conditional object writes are tested; whole-event deletion, independent WORM retention, key rotation, log shipping, external alerts and live bucket security remain open. No raw financial data is logged.
- New offline AES-256-GCM SQLite snapshot/restore tool uses Node 24.16 serialization without plaintext staging files. Recovery drill verified exact synthetic book and totals, tamper/wrong-key rejection, safe new-file restore, stale-session refusal and deletion state as of the snapshot. Older snapshots may resurrect later-deleted records; production reconciliation and retention, scheduled remote encrypted backups, KMS and actual RPO/RTO remain pending.
- Served CSV parsing moved to a same-origin worker with byte transfer, UTF-8/size validation, termination and timeout. Standalone/offline bounded parser remains. Packaged worker validation and both backends serving the worker under CSP are tested.
- Actual Brave offline browser: sample statement import succeeded (29 records, 4 flagged rows, December ₹35,000 income / ₹17,000 expenditure / ₹18,000 savings). In-app and Brave localhost attempts to the isolated synthetic strict backend timed out; no live authentication or hardware passkey claim. Synthetic backend automated contracts remain the evidence for enrollment and writes.
- Docker dependency allowlist updated; Compose config validation passed with synthetic values; engine unavailable, so no container runtime claim. Release preflight now requires registry-backed package lock integrity and a primary Git repository; dependency audit is part of release verification. Registry DNS still blocked the audited WebAuthn dependency and reproducible lockfile; no custom passkey-login verifier was substituted.
- No production changes, access to real customer records, credentials, bank/broker integrations, regulator approval or independent penetration testing occurred. Remain synthetic-only until outstanding release gates pass.

## Implementation checkpoint — security release 6

The following controls have now been implemented in local source and rebuilt, with synthetic regression tests. This is not a deployment or a public-release approval.

- Staging/production enrollment gate on Node and packaged Worker: verified email and TOTP required before protected ledger reads/writes and sensitive financial operations. Profile response contains no financial book while enrolled protection is pending. Production Docker config selects strict mode; mail credentials must be configured independently. The private development mode remains synthetic-only. Actual provider mail, real hosting configuration, and email ownership squatting/recovery policy remain pending.
- MFA replacement requires the existing factor, then a fresh code from the replacement authenticator; old sessions and recovery codes are invalidated. Mandatory MFA cannot be disabled in strict mode.
- New account and reset passwords enforce 15 characters server-side. Vault passphrases remain strong. WebAuthn PRF vault shortcut exposes device PIN/biometric UX; platform decides PIN length, retry limits and actual user verification. Native physical-device validation and genuine server passkey sign-in remain pending.
- Strict-mode session-bound ECDSA P-256 signing protects encrypted writes from a cookie-only thief and rejects signed ciphertext/request replay with altered versions. Signing keys are non-extractable and memory-only on the client. This does not prevent a fully compromised authorized client, storage rollback or a party with complete identity factors from deliberately overwriting ciphertext. Persistent vault authorization keys and independently protected recovery history remain future improvements.
- Per-account Node failure-window throttling, bounded strict vault writes and Worker isolate auth limits; in-flight client save results are ignored after lock/logout. Distributed limits, WAF, alerting and production audit remain pending.
- Import validation additionally detects Unicode-invisible prefixes concealing spreadsheet formulas.
- Reproducible dependency install is BLOCKED by registry DNS/network availability. Offline lock generation lacked registry integrity hashes and cross-platform packages; the incomplete generated file was removed. No public deployment, secrets changes, real customer data access, primary Git repository creation or regulatory claims were made.

Audit date: 2026-12-13. Product tagline: **Give your money a purpose.**

## Decision

Private development with synthetic data only. Do not enable public registration, real bank data, remote financial AI or live order execution until the relevant release gates pass. No system can promise zero risk. Preserve the existing design and browser-side vault encryption.

## Historical evidence collected on 13 December 2026

- Inspected React/TypeScript sources, `secure.ts`, `device.ts`, `backup.ts`, `security.mjs`, `server.mjs`, `vault.mjs`, `ledger.ts`, `validate.mjs`, `Unlock.tsx`, `main.tsx`, `SecurityCentre.tsx`, hosted Worker source, tests and deployment configuration.
- Node 24.16.0 / npm 11.13.0: 69 tests passed, zero failures, cancellations or skips. TypeScript and production build passed; packaged Worker and approved design checks passed. `git -C hosted diff --check` passed, with line-ending warnings only. Hosted repository remained clean. Parent directory is not a Git repository.
- Tests exercise synthetic ledgers and in-memory/simulated storage, not live R2 or an existing financial database. Real email delivery, physical authenticators, deployment access policy, live TLS, backups, IAM, monitoring and penetration testing were not verified.
- Independent synthetic probes against both local in-memory Node and packaged Worker fixtures confirmed: unverified accounts without MFA can save; correctly shaped tampered ciphertext is accepted by the backend but rejected by authenticated decryption; old ciphertext with the current API version can be written again. The last two are integrity/availability risks, not evidence of readable data leaking.

## Controls inventory with subsequent updates

| Control | Evidence / status | Work remaining |
| --- | --- | --- |
| Browser encryption | Tested AES-256-GCM; v2 random record DEK, wrapped by a PBKDF2-SHA256 600k-iteration passphrase-derived key; account/purpose AAD | Independent crypto review, password independence, migration and rollback protection, signed writes, native storage |
| Server encryption | Node scrypt + GCM; Worker password-based PBKDF2 chain and GCM; recovery wraps account key | Separate identity from data encryption, approved managed KMS, versioned key lifecycle; do not give server KMS ability to unwrap the customer vault |
| Identity | Verified email required in strict mode, mocked delivery, 15-character minimum for new passwords | Verified-email onboarding, anti-squatting and enumeration controls, reputable OIDC identity provider, Argon2id or approved password verifier, compromised-password screening |
| MFA | Tested TOTP and single-use recovery codes, replay/conflict checks | Strict enrollment implemented, phishing-resistant login outstanding; hardened factor changes and recovery |
| Passkeys | WebAuthn PRF vault shortcut after sign-in; mock PRF tests | Real server-verified WebAuthn registration/assertion with one-time challenges, origin/RP ID, signature and user verification; physical device tests |
| Sessions | Cookie flags, 5-minute idle, 8-hour absolute, up to 8 active sessions, revocation tests | Distributed session/risk controls, token rotation and reuse detection for native, cookie prefix consistency, test logout failures and asynchronous UI lock races |
| Tenant ownership | Session-derived ID, parameterized SQL, cross-account denial and conditional writes tested | Random stable subject IDs; PostgreSQL RLS under non-owner roles; authorization across every job, API and object |
| Import | Client-side 5 MB limit, strict UTF-8, parser bounds, formula/control-label rejection, preview, duplicates | Fuzzing, independent review of served worker isolation, data minimization and spreadsheet export safety, legacy data migration, schema allowlists and lower-memory tests |
| Security Centre | MFA, password/recovery, vault passkey, session list/revoke, recent events, backup, privacy and delete flows | Verified login passkeys, trusted devices, consent lifecycle, privacy rights, accurate security state and alerts |
| Audit/risk | Recent 50 encrypted events, browser labels and failed attempt warnings | Independent append-only structured audit; alert delivery, distributed rate limiting and risk escalation, safe retention and tamper resistance |
| Export/restore | Password/MFA prompts in UI; export/restore authorization events, encrypted backup tests | Vault-authorized writes, binding restore authorization to specific change, prevention of rollback, backup lifecycle tests |
| Transport/API | Origin checks, CSP, no-store, HSTS/Secure hosted cookies, body bounds, fixed quote providers | Verify deployed TLS/headers, WAF/DDoS, multi-instance limits, CSP tightening, credentials/egress policy, negative testing |
| AI | Local rules; market queries separate from ledger; opt-in network lookups | No remote AI by default; restricted explicit consent and minimized aggregates, injection and cross-user tests before any remote inference |
| Backup/deletion | Encrypted client backup roundtrip, active-row deletion/tombstone | Production scheduled encrypted backups, restore drill, recovery and deletion propagation incl. snapshots/logs, defined RPO/RTO |
| Supply chain | Pinned direct dependencies, registry lockfile, non-root/read-only Docker settings, local build tests | Clean reproducible installs, protected Git/CI, SBOM and secret/SCA/container scans, signed releases; no production secrets in source |

## P0: Before real data is used

1. Review source exposure, enforce CI and protected release approval, and verify clean installs from the lockfile. Verify development, staging and production isolation. Use synthetic fixtures only.
2. Require verified email and MFA before any financial write or account export in a public environment; use independently reviewed OIDC/WebAuthn and recovery. Maintain local/offline development policy separately. Enrollment, recovery and reauthentication must resist bypass, replay and concurrent requests. Never treat email verification as KYC.
3. Preserve client vault encryption. Require separate strong credentials at setup; retire plaintext legacy book reads after a controlled migration. Bind vault writes to an independently generated vault-authorized signing key and expected version/content digest; verify server-side. Do not claim this prevents deletion by a fully compromised storage administrator. Keep independently protected backups and test rollback recovery. Scope short-lived step-up grants to specific sensitive operations and digests; never claim an unlocked malicious client cannot copy displayed data.
4. Enforce session/device controls and distributed risk limits: account, network and global abuse limits, expiry, revocation, fresh-factor checks, alerting, bounded work. Mobile uses short-lived audience-restricted access tokens, rotation and reuse detection; web keeps opaque HttpOnly cookies/BFF. Do not store tokens in browser localStorage or mobile AsyncStorage.
5. Add fuzz/negative tests for imports and API, strict field allowlists, no raw files sent to servers, safe export encoding. No plaintext statements, secrets or account numbers in telemetry. Test clipboard/app switcher and in-flight UI lock behavior on actual clients.
6. Verify hosting access boundary, TLS and storage policies; secrets/IAM isolation, managed keys for metadata, private networking, independent tamper-resistant audit, redacted metrics, alerting, incident response and restore drills. Document retention and deletion with counsel and test snapshot handling.

## Target platform (incremental migration)

Keep React web; add React Native reusing platform-independent domain logic. React Native uses Android Keystore and Apple Keychain/Secure Enclave-supported key protection, with local user authentication and explicit reauthentication. Local device unlock is distinct from an authenticated server identity. Use a common API contract and parity tests. Migrate identity/authorization to Spring Security + established OIDC; use authorization code flow with PKCE for mobile, secure web BFF. PostgreSQL stores metadata and ciphertext with stable random tenant IDs and RLS; Redis stores expiring session/risk state only. Private S3-compatible storage for encrypted objects, distinct KMS keys per environment for server-controlled encryption; per-user vault DEKs are client-controlled. Never grant support/admin or model access to ledger decryption. Restrict infrastructure service identities and egress; isolate partner integration service. Allow no public bucket or database access. Keep browser JavaScript integrity and release supply chain as explicit threat boundaries: an unlocked or malicious client can still read its own data.

## Future feature gates

- AI: prefer local computation. Opt-in external processing only after provider privacy, contractual retention/region and data-flow review. Send only necessary explicitly approved aggregates, never complete statements or account identifiers. Treat all imported fields as untrusted data, not instructions. No tools to transfer money, no arbitrary retrieval or cross-user context, structured output with risks and assumptions. No personalized regulated advice without authorization.
- Banking: eligible regulated partner and purpose-specific signed consent artefact, expiry, user revocation, replay-resistant callback and reconciliation. Never collect a banking password or PIN. Clarify roles and permissions under RBI NBFC-AA Directions 2025; AA does not perform transactions.
- Investments: track educational/manual holdings first. A broker handoff is not an executed trade. Gate live buying on regulatory/legal review, licensed partners, KYC, narrowly scoped provider tokens, explicit order confirmation binding instrument/quantity/price, idempotency, callback authenticity, duplicate prevention, durable order state and reconciliation. Separate regulated advice/distribution from education and tracking.

## India compliance baseline (recheck before launch)

- DPDP Act commencement notification (13 Nov 2025): initial provisions effective on publication, specified consent-manager/Board provisions after one year, main processing and rights provisions after 18 months. DPDP Rules 2025: rules 1, 2, 17–21 on publication; rule 4 after one year; rules 3, 5–16, 22–23 after 18 months (13 May 2027). Build safeguards now, including notice, consent, grievance contact, erasure/retention, processors, breach response, appropriate log retention. Rule 7 provides prompt initial notification and a detailed Board update within 72 hours subject to extension, once applicable.
- CERT-In 28 April 2022 directions: assess coverage and report Annexure I incidents within six hours of awareness; covered entities maintain ICT logs for rolling 180 days within India. Coordinate applicable DPDP Rule 6 one-year retention with legal and privacy teams; do not log raw statements, secrets or unnecessary PII.
- RBI NBFC-AA Directions 2025 (28 Nov 2025) and SEBI IA Regulations (last amendment located 25 Nov 2025) need counsel/regulated partner applicability review. No claim of registration, certification or legal compliance.

Official sources:
- https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf
- https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf
- https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf
- https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=12936
- https://www.sebi.gov.in/legal/regulations/nov-2025/securities-and-exchange-board-of-india-investment-advisers-regulations-2013-and-securities-last-amended-on-november-25-2025-_98246.html

## Release acceptance gates

Map and track every applicable OWASP ASVS 5.0 control (use Level 2 as baseline and assess Level 3 for high-risk functions), OWASP API Security Top 10 and MASVS for mobile. Use ZAP/Burp only in authorized synthetic staging. Enable dependency and secret scanning, Dependabot/Snyk or equivalent, SBOM, IaC and container scanning. Run actual Android/iOS device tests. Obtain independent penetration test, fix and retest findings. Require no unresolved critical/high findings, reviewed exceptions, demonstrated user isolation, documented data-flow/consent, disaster recovery, incident response and regulatory signoff where applicable. Publish no real-data release on the basis of passing unit tests alone.

Next sprint: identity/privacy gate, vault write integrity and reproducible CI, while preserving design and the original 69 regression checks; then test staging infrastructure and recovery before native/mobile migration.

## Review follow-up (13 December 2026)

Implemented in the React/Node/Worker source: keyboard-accessible mobile navigation (Escape, focus containment and restoration, background inertness), focus-visible contrast improvements without changing the approved ivory/navy/champagne design, explicit private-report print confirmation with server password and MFA checks, per-account hashed and bounded browser recognition cookies, new-browser warnings in encrypted security history, and optional minimal email alerts with verified identity and a 30-minute per-account cooldown. An identifier is neither a credential nor a trusted-device bypass. Browser print shortcuts remain outside application enforcement.

Node readiness checks perform a rolled-back database write; Worker readiness performs a conditional write and verifies its readback at a non-account key. The endpoints expose only readiness. These probes do not attest to every infrastructure dependency. Optional Node scheduled backups use the existing AES-GCM snapshot format, a separate 256-bit key, a dedicated directory, a 60–1440 minute interval, and a 30-snapshot cap; errors are reported, not hidden. No automatic deletion of independent backups is performed. Configure `ARTHA_BACKUP_DIR`, `ARTHA_BACKUP_KEY`, and optionally `ARTHA_BACKUP_INTERVAL_MINUTES`; never put keys in source control. Enable new-browser email delivery explicitly with `ARTHA_SECURITY_ALERTS=true` and verified mail configuration. Live deployment, monitoring and email delivery remain pending.

Public release blockers remain: verified server-side passkey login (the existing vault PRF shortcut is not login), actual hardware and recovery testing, managed metadata keys and tested rotation, PostgreSQL RLS and multi-instance authorization, independent penetration testing, actual private staging infrastructure, encrypted offsite backups and deletion reconciliation, monitored incident response, legal/regulated partner approvals and app-store readiness. No real customer records or remote AI were used. The source repository and CI do not constitute approval to deploy publicly.
