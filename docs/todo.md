# Open work

Known gaps and planned work, grouped by area. Each item is something the
framework doesn't do yet, or does in a way we intend to change. Tick items
off, or delete them, as they land.

## Plugin runtime

- [ ] **Configurable shutdown time limit.** It is fixed at 10 seconds.
- [ ] **Build tooling for user-installed plugins.** Built-in plugins get
      TSX compilation and the federation remote from `scripts/build-plugins.mts`.
      Third-party authors have no equivalent; package it as a small CLI or
      SDK (with the `PluginContext`, `window.api` and view-prop types).
- [ ] **Type-check plugin source.** The build strips types (esbuild). Add a
      `plugins/tsconfig.json` and a CI step so `plugins/**` is checked; today
      only the test fixture is.
- [ ] **Federation build: CSS, assets and multiple views.** Verified with one
      TSX view. Check stylesheets, images, several exposed modules and shared
      third-party libraries.
- [x] **Keep the shared React range in sync.** The plugin build now reads it
      from `package.json`'s `dependencies.react` (a test checks the built ranges).
- [ ] **Built-in plugins: watch mode.** Rebuild and reload on source changes
      during `npm run dev`.
- [ ] **Packaging.** Copy `modules/` into the packaged app as
      `resources/modules`.
- [ ] **Linux packaging.** Install `assets/branding/tessera.desktop` and the
      generated Linux icon into the system applications and hicolor icon
      directories, and set the Linux app ID to match the desktop file. The
      WSL development setup only registers a per-user entry.
- [ ] **Built-in plugins: policy.** Decide whether users can disable (or
      deliberately override) a built-in plugin. Today the bundled copy always
      wins on a duplicate id. Add a manifest policy flag for protected built-ins
      (for example `protected: true`) that cannot be deactivated or overridden;
      use it for the bundled Tessera theme plugin because the shell assumes it
      is always packaged.
- [ ] **Built-in plugin dependencies.** The build bundles a plugin's npm
      dependencies into its file. Decide how shared libraries are handled so
      plugins don't each carry a copy.
- [ ] **Install, uninstall or update without restarting.** Discovery and
      activation happen once, at startup.
- [ ] **Lazy activation.** Every plugin activates at startup. Consider
      activation events (on first command, on view shown) as in Eclipse and
      VS Code.
- [ ] **Compatibility checks.** The manifest has no `engines.tessera`
      (framework version range), and `version` isn't validated as semver.
- [ ] **Declared extension points.** `ExtensionRegistry` accepts any point
      name. Let owners declare points (id and schema), and validate
      contributions against them.
- [ ] **Plugin trust.** Privileged code runs with full Node access in the
      main process. Decide on signing, a trust prompt, or a permission
      model before third-party plugins are supported.
- [ ] **Plugin SDK package.** Publish the `PluginContext` typings and
      contract types so plugin authors don't copy them from the repo.

## Plugin context and cleanup

- [ ] **Ownership and cleanup for the shared registries.** The plugin context
      hands plugins the shared `ipc`, `extensions`, `services`,
      `contextKeys` and `lifecycle`. Only `commands` (id prefix) and
      `events` are scoped, so a plugin can register another plugin's IPC
      channel, contribution id, context key or service id, and its
      registrations are not removed on deactivation unless it pushes the
      returned `Disposable` onto `context.subscriptions`. `storage-loki` and
      `app-state` don't yet. Decide whether to enforce this in the core or
      keep it as convention, and update the plugin guide to match.
- [ ] **`services.provides` is not enforced.** `createPluginContext` still
      accepts a `provides` option, but nothing checks it; only the
      "declared but not provided" warning remains.
- [ ] **Built plugin `package.json`.** The build writes `{"type":"cjs"}`;
      Node's valid value is `commonjs`. Changing it breaks loading the ESM
      renderer remote in tests, so decide how to separate the two.
- [ ] **Plugins import core code.** `app-state` imports
      `core/storage/TransactionManager` by relative path. Move shared
      storage helpers behind `@tessera/types` or a service.

## Services

- [ ] **Optional dependencies.** `has()` and `get()` work for undeclared
      services, but nothing orders their provider first. Add
      `services.optional`: order like `requires`, without the all-or-nothing
      rule.
- [ ] **Service versioning**, so breaking changes to a service like
      `vault.store` can be told apart from compatible ones.
- [ ] **Typed service tokens** for TypeScript plugins (`get<T>()` currently
      trusts the caller).
- [x] **Shell services: asking the user.** `shell.prompts` (native confirm and
      message boxes, a text prompt, `show` for contributed dialogs), the
      `shell.dialogs` extension point with the renderer's dialog host, and
      `shell.files` (open and save dialogs, `exists`, the OS trash). See
      [Asking the user](plugin-creation.md#asking-the-user-dialogs-prompts-and-files).
- [x] **`shell.files.showFolderDialog`:** a folder picker, for the backup
      folder. Book backups themselves are the book plugin's, not a shell
      service: see [Finance: backup and restore](#finance-backup-and-restore).
- [ ] **More shell services:** recent files, atomic writes and file locks for
      `shell.files`; later `shell.notifications`, `shell.settings`, and a
      secure password prompt.

## Finance: books and accounts

Design: [account-manager-design.md](account-manager-design.md); plan, phase by
phase: [account-manager-implementation.md](account-manager-implementation.md).
The storage engine it builds on is done ([storage-engine-redesign.md](storage-engine-redesign.md)).

- [x] **Phase 0, framework prerequisites:** the `@tessera/book-api` and
      `@tessera/accounts-api` contracts, `shell.prompts`, `shell.files`,
      `shell.dialogs`, `@tessera/ui` 1.1, and SQLite as the default engine.
- [x] **Phase 1:** the `book` plugin (files, sub-books, start view, Book
      panel). Results in
      [account-manager-implementation.md](account-manager-implementation.md#phase-1-results).
- [x] **Accounts:** phase 2's accounts half (the service, rules, money
      helpers) and phase 3's navigator, Accounts menu and dialogs. Results in
      [account-manager-implementation.md](account-manager-implementation.md#accounts-results-phase-2-accounts-half-and-most-of-phase-3).
- [x] **Phase 2, transactions half, and phase 4, the register:**
      transactions, transfers, payees, seeded categories, balances from
      transactions, minimum balances, and the register. Results in
      [account-manager-implementation.md](account-manager-implementation.md#transactions-and-register-results-phase-2-transactions-half-and-phase-4).
- [ ] **Phase 3, rest:** the accounts home view.
- [ ] **Register, later:** the two-line layout, windowed rendering for very
      long registers, sorting and filtering, splits, and an `externalId` on
      drafts for import.
- [x] **Phase 5, reconciliation:** Reconcile with Statement (statement date,
      starting and ending balance), the register's reconcile mode (ticks,
      correcting amounts, voiding), the Reconcile panel (Complete with an
      optional balance adjustment, Pause, Cancel restoring the marks), and
      `accounts.reconcile.actions` for other plugins. Also from review: one
      click opens a register, and the register has a toolbar for the selected
      row. Results in
      [account-manager-implementation.md](account-manager-implementation.md#reconciliation-results-phase-5).
- [x] **Reconciliation: service charge and interest** on the statement
      dialog, added as marked transactions (deleted again on Cancel).
- [ ] **Reconciliation, later:** undo last reconciliation, and a history of
      past statements.
- [ ] **Later:** per-file storage formats, splits, `.mny` migration.
      Statement import has its own design now; see _Finance: import and
      export_ below.

## Finance: import and export (proposed design)

Design: [import-export-design.md](import-export-design.md). Phases 1, 2, 3,
4, 5, S and A are done: **File ▸ Import Transactions… and File ▸ Export
Transactions… both work end to end** for OFX, QFX, QBO, QIF and CSV, with a
seeded book and matching bank files to test against. Four plugins — `exchange`,
`exchange-ofx`, `exchange-qif` and `exchange-csv`, all built — and
`@tessera/exchange-api`, building on `accounts.service`. It replaces the
`accounts.importers` sketch in [vault-design.md](vault-design.md).

- [x] **Phase 0, the parts phase 1 needed:** `@tessera/exchange-api` and its
      entry in `API_PACKAGES`; `externalId` on `TransactionDraft` (and so on
      `TransactionPatch`, which is how a merge adopts one and an undo clears
      it); `TransactionManager.createMany` (one storage transaction, each
      payee and account looked up once); the `exchange` plugin itself.
- [ ] **Phase 0, the rest:** `shell.files.writeFileAtomic` and
      `shell.contextMenus` (this feature is the fifth bespoke action point —
      see "Context menus and toolbars" above). Neither blocks phase 1: the
      atomic write lives in the plugin's own disk port, and the menus arrive
      with the review view in phase 3.
- [x] **Phase 1, the pipeline, headless:** the neutral `ExchangeDocument`,
      the `exchange.formats` point with sniffing,
      `read`/`plan`/`apply`/`undo`/`history`/`candidates`, account resolution
      and `exchange.links`, the four-tier matcher (bank id, near match, merge
      into an uncleared manual entry, and the user's own match overriding all
      three) with transfer pairing, the rule that only accepted rows are
      written and land as `E`, the currency rules, `ImportBatch` and an
      **all-or-nothing undo** (confirmations for since-reconciled or
      since-edited rows gathered before anything is written, then the whole
      batch reversed), and the IPC. Driven by a fake format plugin. 98 tests,
      over a real accounts service on the memory engine. Results in
      [import-export-design.md](import-export-design.md#phase-1-results),
      including the one decision that changed the design: an import is **not**
      a single storage transaction, because it writes through
      `accounts.service` and a plugin cannot enlist another's transaction, so
      a part-done import is recorded and undoable instead.
- [x] **Phase 2, OFX, QFX and QBO:** one tokeniser for both the SGML (1.x)
      and XML (2.x) syntaxes, the encoding rules (including Windows-1252
      declared as `USASCII`), bank and credit-card statements, `STMTTRN` in
      full, `CORRECTFITID`, balances, the three sign conventions, currencies,
      and investments counted as unsupported. Read only — Tessera does not
      write QFX or QBO. 95 tests, a third of them whole statements from the
      seeded fixtures and a third the pipeline importing one into a register.
      Two contract changes it needed: `sniff` is told which descriptor is
      asking (one service, three formats), and `ReadContext` gained `answers`
      so a settled convention never prompts again. Results in
      [import-export-design.md](import-export-design.md#phase-2-results).
- [x] **Phase 3, the review view, with Accept and Change…:** per-row
      **Accept** (confirms the match or non-match and marks the transaction
      `E`), **Accept All** / **Accept New**, and the **Change…** dialog for
      matching a row by hand against the account's unmatched transactions —
      including "import as a new transaction" and the amount correction.
      Plus dispositions, in-place payee and category editing, the
      statement-difference line, and the result banner with Undo. The first
      phase a user can use. 79 tests. Still to come, from this phase's list:
      progress and cancel during a long read (it matters for the whole-book
      QIF in phase 4), and windowed rendering of the grid (share the
      register's, when that lands). Results in
      [import-export-design.md](import-export-design.md#phase-3-results).
- [x] **Phase 4 (QIF, built 2026-11-18), QIF:** both dialects with detection (a name over 15
      characters settles it as Microsoft), date-order inference, every
      control line, the `!Account` whole-book form, opening-balance records,
      and the QIF writer in both flavours. **This is the migration path off
      Microsoft Money** — `.mny` is a private format, so a Money user exports
      Microsoft-dialect QIF and imports that.
- [x] **Phase 5, CSV and export (built 2026-11-18):** the `exchange-csv`
      plugin — RFC 4180 parsing, encoding and delimiter detection, column
      guessing from the header, dates and amounts read against the profile
      rather than guessed at, and the fixed-column writer with its BOM and
      formula-injection quoting. Profiles are matched by a fingerprint of the
      normalised header and saved in `exchange.profiles`, so the second import
      of a shape asks nothing; the mapping dialog's live preview calls the
      very same date and amount functions the reader does, which is why they
      cannot disagree. Plus the export dialog (scope, range, format, what to
      include), **File ▸ Export Transactions…**, and the per-account
      `exchange.exportAccount`. 162 tests, plus the export cases added to the
      activation suite. Two things it changed:
      `FormatProfile.answers` is a list rather than a map, because storage
      forbids a dot in a field name and every question id has one — as a map
      it silently never saved; and `exchange.formats.writable.count` is its
      own context key, since the readable and writable sets differ (QFX and
      QBO are read but never written).
      Plus **OFX 2.x writing** and the
      **`exchange.exportOptions`** point: `exchange` owns the one export
      dialog, and a format plugin contributes its own questions to it as
      declarative fields (a choice, a switch or a short text) rather than as a
      renderer module — a format plugin ships no renderer bundle, and data can
      be validated before any plugin code runs. QIF contributes its flavour,
      CSV its separator and BOM, and **OFX contributes nothing**, which the
      dialog renders as no section at all. OFX is written as **2.x only and
      the version is not an option**: 1.x is a second SGML write path whose
      only customer is software that would rather have QIF, which is already
      written. The write-side entries that were in `ExchangeOptions`
      (`writeFlavour`, `writeVersion`, `writeBom`, `delimiter`) are gone with
      it — a per-export choice belongs to the export, not the application, and
      keeping it in both places would be two sources of truth.
- [x] **Phase 6, rules and history (built 2026-11-19):** - **Per-row acceptance times, and the undo bug they fix.** A batch is
      accreted as rows are accepted, so "has this row been edited since it
      was imported?" is a question about the _row_: `CreatedRecord` holds
      `{ id, at }` and `MergedRecord` carries an `at`. Before this,
      `importedAt` was rewritten on every acceptance, so an edit made
      between two acceptances was **silently discarded** by undo instead of
      being asked about. `importedAt` is now when the batch began,
      `lastAcceptedAt` when it last grew, and `closedAt` when its statement
      was read through — a batch stays open until then, so undo takes back
      the whole statement however many sittings it took. Schema 3 → 4. - **Import history and undo, reachable at last.** `exchange.undo` was
      declared but never registered, so there had been no way to undo from
      the UI at all. Now **File ▸ Import History…** with per-import undo,
      `exchange.undo` for the most recent, confirmation gathered before
      anything is written, and `history.keep` trimming on batch close
      (deleting, not emptying — a batch you cannot undo must not look as
      though you could). - **Payee rules apply before matching.** They did not: the matcher saw
      the bank's raw text, so a rule-renamed row showed the tidy name,
      stayed _New_ beside the user's own identical transaction, and
      accepting it made a duplicate. `resolveRename` now settles the name
      once per row before `effectiveRows`, and it is carried on the row —
      the name matched on is the name drawn and the name written. - **Learning, rethought for phase 3.** There is no review grid to edit
      any more, so a pending row offers **Rename…** beside Accept and
      Change…, persisting as `PendingRow.userPayee`, with _Always rename
      this payee_ writing a `learned` rule. (Now **Edit…**, below.) The dialog shows the resulting
      disposition live, because renaming can turn a row from new into a
      merge and that must not happen unseen. - **File ▸ Payee Rules…**: the list, reordered and renumbered from
      position, enable/disable, per-account and per-category scoping. - **A category on an unmatched row.** A row that matches nothing
      arrived with none — OFX and most CSV exports carry no category — so
      the only way to categorise it was to accept it uncategorised and find
      it again in the register. The Rename action became **Edit…** (Edit
      Statement Line) and now carries the category too, persisting as
      `PendingRow.userCategoryId`. A row that _merges_ still takes the
      register transaction's own category, which is already the user's. - **The bank's two identifiers kept on the account.** `BANKID` was read
      from files, used for the account link, then discarded — so every
      exported OFX wrote `<BANKID>Tessera</BANKID>`, which is not a routing
      number and is what a receiving program keys the account on.
      `Account.routingNumber` now holds it, captured when an account is
      created from a statement, editable in the account dialog, and written
      back on export — or **omitted** when the account has none. - **The statement line, under the match it found.** A matched overlay
      row draws the register transaction's fields; the bank's own used to be
      flattened into a sentence — _the bank reported “Telus” for -CA$75.50
      on Oct 8_ — which asks the reader to hold three values in their head
      and hunt for each. They now sit in the **same columns**, one row
      below, with the cells that _differ_ in full strength and the ones that
      agree dimmed. - **Putting rows aside.** **Skip** on a statement row, and
      `exchange.skip` with `all` for the rest of a statement (confirmed).
      Skipped rows are counted on the batch, so `counts.skipped` finally
      means something, and a file taken nothing from still opens a batch. - **What an import created** is carried on the pending statement and
      taken by the batch when it opens, so Undo Import names the accounts
      and categories it is leaving behind. - **Re-import detection against the history**, not only against what is
      still waiting: `ALREADY_IMPORTED` with _Import Anyway_, and an undone
      batch does not count. - **The options page** at Tools ▸ Options ▸ Import and export, the
      first options page any plugin contributes. `OPTIONS_EXTENSION_POINT`
      moved to `@tessera/types`, since a plugin reaches the framework
      through `@tessera/*` alone and the architecture test says so. - **The per-source matching window.** `AccountLink.dateWindow` was
      declared and kept by `rememberLink` but never read. Matching now
      takes it through `dateWindowFor`, using the same `linkForSource`
      predicate as account resolution, and only for a statement filed in
      the account its link points at. Set in **File ▸ Statement Sources…**,
      which is also the first UI for forgetting a link. The 0–60 range is
      one shared check, `isDateWindow`, for the option and the override. - **Review follow-ups (2026-11-19):** undo journalled ahead of each
      step and backed out on failure (and recovered on the next undo if
      the app closed mid-way); CSV one account per file; Import History
      disabled on a read-only book; every timestamp shown as the user's
      local day by one helper (three places took the UTC day off the
      string); a window opened maximized keeps its opening size; a row's
      category can only be set to a real one ("None" is only how a row
      arrives); and the CSV anonymiser finds the header past a bank's
      preamble, keeps a preamble line as written unless it carries a name
      or a number, and shifts its dates — month names included — with the
      rest.
      Not built from the original design: showing the window in force on the
      register's overlay row as a link to the setting (it was a review-view
      label, and the review view is gone).
      **Splits are deferred** to double-entry bookkeeping rather than being
      done here, and **_Import rules from another book…_ is dropped**: it
      would mean opening a second book's database alongside the open one, and
      books being independent is the point of decision 10.
- [x] **Phase S, the seeded book:** `npm run seed:book` writes the
      “Household” book — four years (Jan 2023 – Oct 2026), five accounts in a
      Personal and a Business sub-book, monthly reconciliations through
      September 2026 — through the real plugins, so the app opens it like any
      other book. With it, the statement fixtures in
      `tests/fixtures/exchange/`: OFX in both syntaxes, QFX, QBO and two
      disagreeing CSV shapes, with rows the book has and rows it has not,
      dates the bank posted late, and Windows-1252 bytes. 25 tests check the
      generator's arithmetic and that the committed fixtures are still what
      it writes. See
      [import-export-design.md](import-export-design.md#the-seeded-book).
- [x] **Phase A, the anonymiser (OFX family, CSV and QIF, 2026-11-18):** `scripts/anonymize-statement.mts` —
      default-deny policy routing, HMAC-derived synthetic values, date shift
      by a multiple of 7, amount buckets with recomputed balances, and a
      verification pass that fails the run if anything from the input
      survives. Plus `--check` in the test suite, the gitignore rules and
      the pre-commit hook. **No longer blocks the parsers**: phase S gives
      them realistic files without a real statement to handle. This is worth
      building when a real file from a real bank defeats a parser and has to
      become a fixture. The gitignore rules it would have brought are in
      place already.
- [ ] **Later:** investment transactions, multi-currency, import without
      review, a watched folder, Direct Connect.
- **Not planned**, decided in review: reading `.mny` directly (the path is
  Microsoft QIF, phase 4) and a native round-trip export format — keeping a
  book whole is backup, restore and archive, not export, and round-tripping
  stays a test technique. Import never starts a reconciliation either; the
  review's Accept/Change step is where a statement is matched to the
  register.

## Finance: recurring transactions (proposed design)

Design: [recurring-transactions-design.md](recurring-transactions-design.md).
Nothing here is built yet. A `recurring` plugin and `@tessera/recurring-api`,
building on `accounts.service`.

- [x] **Phase 0, prerequisites:** the `@tessera/recurring-api` package
      (contract types, ids and channels; the schedule engine itself is
      phase 1), `accounts.transaction.actions` (a general row-action point for
      the register's context menu, so a plugin no longer has to borrow
      `accounts.reconcile.actions`), `accounts.navigator.items` (rows other
      plugins add to the Accounts navigator, badged from a context key),
      `ACCOUNTS_MENU` published so other plugins can add to the Accounts menu,
      four icons plus `Chip` in `@tessera/ui` (now 1.2.0), and the `recurring`
      plugin skeleton: its schema, the Recurring view and every way into it.
      Still dormant until later phases: the "Make Recurring…" row action and
      the two dialogs (their commands and components don't exist yet), and the
      overdue warning and navigator badge (nothing sets the count until the
      service lands in phase 2).
- [x] **Phase 1:** the schedule engine in `@tessera/recurring-api`
      (`scheduleEngine.ts`): five frequencies with an interval, month-end
      clamping that never walks backwards, the nth weekday of a month, twice a
      month, weekend rules that move the date and not the sequence, and both
      end rules — with `firstIndexOnOrAfter` estimating rather than scanning,
      so a series left alone for years costs nothing. Pure: no storage, no
      clock. 60 tests, five of them cross-checked against an independent
      implementation.
- [x] **Phase 2:** the `recurring` plugin's domain and `recurring.service` —
      series and postings in the book, CRUD with the rules enforced in the
      service, the snapshot behind the warnings (with per-currency totals of
      everything outstanding), `forecast` for a later cash-flow feature,
      entering through `accounts.service` with confirmations gathered before
      anything is written, skipping, pausing, `createFromTransaction`, the IPC,
      the context keys and the date rollover. It follows the account manager:
      a deleted account takes its series with it, a closed one pauses them with
      the reason. 70 tests, over a real accounts service on the memory engine.
- [x] **Phase 3:** the Recurring view — one row per series in ascending date
      order, tick-box selection, Enter in Register, Skip (and Skip All n Due),
      the row context menu, the overdue, due-soon and blocked banners, the
      result banner, per-currency figures, a detail strip for the selected
      series, the empty state and the keyboard map.
- [x] **Phase 4:** the series dialog (both halves — what the transaction is,
      and when it repeats — with the schedule editor and a live preview of the
      next few dates) and the enter dialog, through which every entry passes.
      Decided in review: a dialog rather than an inline row editor, because a
      series carries the whole repeat rule as well as a transaction's fields;
      the list's detail strip answers the common question without opening it.
- [x] **Phase 5:** _Make Recurring…_ in the register's row menu, the first
      consumer of `accounts.transaction.actions`. It prefills the series dialog
      from the transaction, previews dates from _after_ it, and records it as
      the new series' last entry so the register gains no duplicate. The
      Accounts menu group and the bottom-bar overdue item came with phases 0-3.
- [x] **Phase 5, rest:** the Recurring view is revealed when a book opens
      (not when one is created) with something overdue.
- [x] **From the later list:** business-day adjustment — the weekend rule now
      steps over the book's holidays too, kept in `recurring.holidays` and
      edited from _Holidays…_; every series' next date is placed again when
      the list changes. The **Upcoming** panel in the right bar (the forecast,
      grouped by day, over 7/30/90 days, net per currency). The register's
      **Projected (30 days)** figure, through a new `accounts.register.figures`
      point, transfers into the account included.
- [ ] **Phase 6:** automatic entry, _Enter All Overdue_, history in the UI.
- [ ] **Later:** splits in a template, loan amortisation, future occurrences
      in the register itself, pattern detection, a shared holiday calendar
      once there are settings.

## Finance: backup and restore

Design: [backup-restore-design.md](backup-restore-design.md). Built into the
`book` plugin: automatic backups when a book closes, backups on demand, and
restore over the open book or as a new book, all in the engine-neutral
`.tessera-backup` file.

- [x] **Phases 0–5:** `Database.snapshot()`/`load()`, the stable book id and
      the folder picker; the backup file and its disk port; automatic backups
      on close with the shutdown budget and retention; the Backups options
      page; _Back Up Now_, _Back Up To…_ and the failed-backup warnings;
      restore and the Restore dialog. Along the way, shutdown was made the
      reverse of start-up: `onShuttingDown` and the book's `onWillClose`
      listeners both run last registered first.
- [x] **Phase 6, timing:** a seeded book scaled to 303,000 documents backs up
      on quit in about 1.2 s on both engines, well inside the 6 s budget. See
      the design note's [phase 6 results](backup-restore-design.md#phase-6-results).
      `npm run bench:backup` repeats it on any machine.
- [x] **Deleted books' bookkeeping:** deleting a book removes its entry from
      the backup ledger and keeps its backup files; the backup status stops
      describing it.
- [ ] **Phase 6, on real hardware:** on Windows, renaming and trashing on a
      network share and a removable drive; Electron's `trashItem` must fail
      there rather than show a "permanently delete?" dialog. On every
      platform, an unplugged drive's folder reported as missing, never
      created. Not testable here, so not yet done.
- [ ] **Timing on a slow machine.** The figures above are from a fast
      processor. Run `npm run bench:backup` on an older laptop (and on
      Windows) before deciding the budget is safe for very large books.
- [ ] **Halve a backup's memory.** `snapshot()` deep-copies every document,
      so a backup briefly holds the book twice. Documents are never mutated
      once stored, so the book's own backups could use an uncopied snapshot.
- [ ] **Damaged backups in the Restore dialog** are listed as restorable and
      refused at restore time, since the list reads headers only. Verifying a
      backup when it is selected would say so sooner.
- [ ] **Later** (from the design note): periodic backups during a long
      session; a `book.backups` service (for example, _exchange_ backing up
      before a large import); participants describing a backup ("312
      accounts"); per-book settings; encrypted backups; opening the backup
      folder in the file manager; backing up options and
      application state.

## State and settings (proposed design)

Design: [settings-design.md](settings-design.md). Nothing here is built yet.

- [ ] **State store** (`context.state`): per-plugin opaque key/value for
      recent files, window bounds and similar.
- [ ] **Settings core** (`context.settings`): defaults, versioned
      migration, validation, change events, failure handling.
- [ ] **Settings dialog and `shell.settings.pages`:** navigation tree, draft
      with OK/Apply/Cancel, Restore Defaults, search, `Ctrl+,`. Needs view
      props and main → renderer events (both listed below).
- [ ] **Optional declarative settings form** for simple plugins; **vault
      scope** for per-vault settings.

## Theming and Material UI (proposed design)

Design: [theming-design.md](theming-design.md). Nothing here is built yet.

- [x] **Phase 0 spike:** `tessera-ui/` with a few components served to a
      plugin as a federation singleton; confirmed it sees the shell's theme.
      Results in [theming-design.md](theming-design.md#phase-0-results).
- [x] **Theme manager:** `ThemeService`, `ThemePort` over Electron
      `nativeTheme`, the `shell.themes` point, global selection plus
      per-window override, `shell.theme.*` commands and context keys,
      persistence in `app-state` (migrating the old `light`/`dark` value).
      The unused `useThemeState` hook is gone. Results in
      [theming-design.md](theming-design.md#phase-1-results).
- [x] **Choosing a theme and giving a window its own:** View ▸ Theme lists every
      registered theme, with a "This Window" submenu (see
      [theming-design.md](theming-design.md#phase-6-results)), and **Choose Theme…**
      opens a dialog with a preview ([theming-design.md](theming-design.md#the-theme-chooser)).
- [ ] **Tick the current theme and mode in View ▸ Theme** (needs radio or
      checkbox menu items, below).
- [ ] **List themes that appear after startup in View ▸ Theme.** The menu is built
      once after activation (see "Menu structure changes at runtime"); until then such a
      theme works as a command only.
- [ ] **Look at reduced motion and forced colours in the real app** (Windows "show
      animations" off, and a high-contrast theme). Tested only through the theme and CSS.
- [x] **MUI foundation and no flash:** `ShellThemeProvider`, `CssBaseline`,
      the bundled `theme-tessera` plugin, hidden window until the theme is
      applied. Results in [theming-design.md](theming-design.md#phase-2-results).
- [ ] **Check the first frame for real.** Phase 2 was verified in the running
      app over the DevTools protocol, but nothing asserts that no frame is ever
      painted in the wrong colours. A screenshot-on-launch check in an e2e suite
      would (see "End-to-end tests in the repo").
- [ ] **Show a splash screen** in the interval a window is hidden.
- [x] **`@tessera/ui` and icons:** curated MUI exports for plugins, standard
      icon set on `@mui/icons-material`, plugin-registered icons
      (`shell.icons`) loaded lazily and cached. Results in
      [theming-design.md](theming-design.md#phase-3-results).
- [x] **Shell components** (`Bar`, `ItemStrip`, rail, splitter styling) on
      MUI, and `test-layout` without hardcoded colours. Results in
      [theming-design.md](theming-design.md#phase-4-results).
- [x] **Plugins:** share `@tessera/ui`, reject direct `@mui/*` imports in the
      plugin build, "Styling and theming" guide section, sample themed plugin.
      Results in [theming-design.md](theming-design.md#phase-5-results).
- [ ] **Re-evaluate density.** The shell is compact throughout; revisit once
      there are real finance screens.
- [ ] **Later:** splash screen, themed title bar and window controls, and a
      settings page for the theme (needs the settings framework). Contrast checks for
      contributed themes are done (they warn).
- [ ] **Settle the open questions** in the note (curated vs complete
      `@tessera/ui`, token breadth, who may change the theme, per-window
      native chrome).

## Menus, commands and context keys

- [x] **Themed React menu bar:** replace Electron's native menu with a menu
      row in the window, using the existing `shell.menus` contributions and
      command enablement. The row follows the active theme; menu and command
      changes are sent to the renderer over the shell bridge.
- [ ] **Visibility.** Items can be disabled but not hidden; add a `when`
      expression for visibility.
- [ ] **Dynamic labels**, e.g. `Save "Home Vault"`.
- [ ] **Checkbox and radio items.**
- [ ] **Context menus and toolbars** as extension points bound to the same
      commands. There are now three bespoke points doing this one job —
      `accounts.reconcile.actions`, `accounts.transaction.actions` and
      `accounts.navigator.items`. A fourth should trigger replacing them with
      one shell-level `shell.contextMenus`, where a contribution names the menu
      it targets and the shell resolves it as it already does `shell.menus`.
      (Considered and deliberately deferred while building the Recurring view:
      a plugin's own menu items need no extension point, only another plugin's
      do. See [recurring-transactions-design.md](recurring-transactions-design.md#why-the-recurring-views-own-menu-is-not-an-extension-point).)
      A fourth point of the same shape, `accounts.register.figures`, now
      exists for contributed numbers above the register; a general
      "contributed figure" point would absorb it the same way.
- [x] **Menu structure changes at runtime.** Menu contributions and command
      enablement are refreshed in the themed React menu bar.
- [ ] **Context keys in the renderer**, so views can enable buttons from the
      same state as menus.
- [ ] **macOS application menu.** No app-name menu is added as the first
      menu on macOS.

## Views and the renderer

- [ ] **Main-area tabs.** The layout controller provides the five slots and
      tabbed bars, but the main area shows one active view with no tab strip
      (see phase 5 of
      [layout-controller-design.md](layout-controller-design.md)).
- [ ] **View props and context.** Views receive nothing from the shell;
      they use `window.api` directly.
- [ ] **Refresh views at runtime.** The renderer fetches the view list once.
- [ ] **Renderer takes part in shutdown.** `shuttingDown` reaches views as an
      event only. Views can't delay or veto a quit (say, to flush an editor);
      that needs an acknowledgement round trip with a time limit.
- [ ] **Hooks and typings for plugin views.** `useAppPhase` and
      `useContextKey` exist for shell components only. Offer them (and typed
      `window.api.on`) to plugin views through the SDK.
- [ ] **Events to one window.** Pushed events go to every open window; add
      targeting if multiple windows are supported.
- [ ] **Push more shell state.** Candidates: plugin list changes, settings
      changes, a "settings dialog open" request.
- [ ] **Example plugin with a real federation build**, e.g.
      `@module-federation/vite`, checked into the repo. Then the plugin
      guide can show tested build config instead of requirements only.

## Security

- [ ] **Content-Security-Policy.** None is set (Electron warns in dev). It
      must allow the `tessera-plugin:` scheme, and Emotion's runtime styles
      once MUI lands (use a nonce; see
      [theming-design.md](theming-design.md#plugins-and-module-federation)).
- [ ] **Set `contextIsolation` and `sandbox` explicitly** on the
      `BrowserWindow` (they're currently the defaults).
- [ ] **Validate IPC senders.** The invoke handler doesn't check which frame
      or window a request came from.

## Build and packaging

- [ ] **The federation build warns that `@tessera/ui` named imports "will not
      work in production builds"** (shared with `import: false`, not
      installed locally). Every plugin with a renderer remote gets it. Check
      before packaging whether the built remotes really resolve their
      `@tessera/ui` imports.

- [ ] **`npm install` fails from a clean checkout.** There is no lockfile, and
      `package.json` asks for versions that aren't published:
      `@rollup/plugin-alias@^6.0.1` (latest 6.0.0),
      `@rollup/plugin-typescript@^12.3.1` (12.3.0) and `rollup@^4.65.0`
      (4.64.12). `rollup-plugin-typescript2` also needs `--legacy-peer-deps`.
      Fix the ranges and commit a lockfile.
- [ ] **`@types/react` is not a dependency**, so every `.tsx` file reports
      "Could not find a declaration file for module 'react'" under
      `tsc --noEmit`, which hides real type errors in the renderer. Add
      `@types/react` and `@types/react-dom` (18.x) to `devDependencies`.

- [ ] **Production loading.** The window always loads
      `http://localhost:5173`; add a production `loadFile` path, a renderer
      production build, and packaging (e.g. electron-builder).
- [ ] **Clean `dist/` deliberately.** None of the three builds empties
      `dist/` any more, so files from renamed or removed bundles stay
      there. Add a `clean` step, or give each bundle its own output folder.
- [ ] **Stale imports from the restructure.** `tsc --noEmit -p shell` and
      `-p tests` report errors: modules still import `Logger`, `Disposable`
      and `PluginContext` from `core/ports` and `core/plugins/PluginContext`
      (they now live in `@tessera/types`), and `core/lifecycle/shutdown.ts`
      imports `AppLifecycle` from the implementation file. `lokijs` has no
      type declarations. These are type-only, so the app still runs.
- [ ] **`core/vite.config.ts` sits in `core/`**, and the boundary test has to
      skip `*.config.ts` files to allow it.
- [ ] **Debug logging.** `PluginManager`, `ServiceRegistryImpl` and the
      `storage-loki` plugin still print `console.log` diagnostics, including
      the whole plugin context.
- [ ] **`tsc -b` emits `.js` next to sources.** The tsconfigs have no
      `noEmit` or `outDir`, and project references lack `composite: true`.
- [ ] **Path aliases are inconsistent.** In `shell/preload/vite.config.ts`,
      `@shared` points to `shell/`. `@core` and `@extensions` aliases (and
      the `extension-registry` folder) don't match the code. The code
      itself mostly uses relative imports.
- [ ] **`@types/node` 26 vs Electron 30.** The type clash is currently
      hidden by `skipLibCheck`; align the Node types with Electron's Node
      version.
- [ ] **`scripts/dev.mts`:** it launches Electron on every stdout chunk
      containing `http://localhost:` (it could start more than one), and it
      swallows the renderer dev server's stdout.

## Testing and tooling

- [ ] **End-to-end tests in the repo.** The Playwright `_electron` driver
      used to verify features in the real app lives outside the repo; check
      it in as an e2e suite, or as a project run skill.
- [ ] **One Electron mock.** `tests/main/app.test.ts` defines its own inline
      mock alongside the global one in `tests/setup/mockElectron.ts`.
- [ ] **Vitest mock defaults.** `vitest.config.ts` sets `clearMocks`,
      `mockReset` and `restoreMocks` to `false` because Vitest 5 resets
      mocks before each test, which discards the calls made when the preload
      script is imported.
- [x] **Linting.** ESLint isn't configured.
- [ ] **CI.** Run tests, type-checks and the architecture boundary test on
      every push.
