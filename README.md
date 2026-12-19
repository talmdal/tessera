# Tessera

Tessera is a desktop personal-finance application, intended as a replacement
for Microsoft Money Plus, built with Electron, React and TypeScript.

It's built as a **framework that doesn't know about any business
function**, with Finance supplied by plugins. The shell provides a window, a
menu bar, IPC and a plugin runtime. Everything else is contributed by
plugins through extension points and services, in the spirit of the Eclipse
platform.

> **Status: early.** The shell, plugin framework and window layout work end
> to end. The first Finance feature is arriving as plugins: **books,
> sub-books, accounts, transactions, the register and reconciliation**
> work today; the accounts home view comes next
> ([plan](docs/account-manager-implementation.md)). See
> [docs/todo.md](docs/todo.md) for what's still open.

## What works today

- **Books** (the `book` plugin): File › New, Open, Close and Delete
  Book. A book is one SQLite file (`.tessera`) holding everything, with
  **sub-books** nested inside it, created with the same _New Book…_ by
  choosing a parent. Deleting sends the file to the OS trash. The last book
  reopens at start-up; a start view lists recent books; a _Book_ panel in
  the left bar manages sub-books. Other plugins store their data in the open
  book through the `book.session` service and the `book.schema`
  extension point ([@tessera/book-api](packages/book-api/),
  [design](docs/account-manager-design.md#the-book)).
- **Accounts** (the `accounts` plugin): chequing, savings, credit card,
  mortgage, investment and other accounts, in the book or any sub-book.
  An _Accounts_ menu and an _Accounts_ navigator in the left bar (which
  replaces the Book panel) create, edit, move, close, reopen and delete
  them. Balances are shown the Microsoft Money way (what you owe is negative,
  in red), with totals per currency. Reports and importers use the
  `accounts.service` service ([@tessera/accounts-api](packages/accounts-api/),
  [how](docs/plugin-creation.md#using-accounts-from-another-plugin)).
  An account can keep a **minimum balance** and show the balance above it.
- **Transactions and the register**: each account's **register** (in the
  main area; click an account) shows one line per transaction with a
  running balance. Enter edits a row in place, and a new-entry row at the
  bottom adds one, with payee autocomplete, categories and transfers
  between accounts (kept consistent on both sides). A toolbar edits, clears,
  voids and deletes the selected row (also Space, Ctrl+Shift+V and Delete);
  voiding keeps the amount but drops it from balances.
- **Reconciliation**: _Reconcile…_ asks for a statement's date, starting
  and ending balances, and any service charge and interest (added as
  transactions), then the register lists what the statement can include. Tick what it shows, correct an amount or void a transaction on the
  way, and a panel beside the accounts shows the difference, with Complete
  (adding a balance adjustment if you agree), Pause and Cancel. Other plugins
  add ways to reconcile through `accounts.reconcile.actions`
  ([how](docs/plugin-creation.md#adding-a-way-to-reconcile)).

- **Plugin runtime:** discovers plugins on disk, validates their manifests,
  orders activation by service dependencies, isolates failures (a broken
  plugin is logged and skipped), and disposes what the plugin context tracks
  (commands and anything pushed onto `context.subscriptions`) when a plugin
  is deactivated.
- **Menu bar extension point** (`shell.menus`): hierarchical menus, groups
  separated automatically, and fixed positions for `File`, then plugin
  menus, then `Tools`, then `Help`.
- **Commands with live enablement:** menu items follow their command's
  `enablement` expression over **context keys**, such as
  `book.isOpen && !book.isReadOnly`, and update while the app runs.
- **Views extension point** (`shell.views`): plugin UI is written as
  `.tsx` and loaded at runtime as a **Module Federation** remote. Views
  share the shell's React, and each is isolated by its own error boundary.
  A view targets a layout slot and can carry a `when` expression.
- **Layout controller:** the window is a fixed frame of five slots
  (`shell.main` in the centre, `shell.top`, `shell.bottom`, `shell.left` and
  `shell.right` around it). A bar is hidden when nothing targets it,
  collapsed to an icon rail, or expanded with its views as tabs; bars resize
  with a keyboard-accessible splitter and `F6` cycles regions. The state is
  per window and lives in the main process (`LayoutService`). `shell.layout.*`
  commands, context keys and a `View` menu drive it, and it is persisted
  through `app-state`. See
  [docs/layout-controller-design.md](docs/layout-controller-design.md).
- **Bar items extension point** (`shell.bar.items`): command buttons and
  status text with icons, placed in a bar without writing a React view.
- **Built-in plugins:** source in `plugins/<id>/`, built (TypeScript and
  TSX) into `modules/<id>/` with `npm run build:plugins`, and loaded before
  user-installed plugins.
- **Services:** plugins provide and require services, such as `book.session`,
  declared in their manifest. The shell provides `shell.prompts` and
  `shell.files`; plugins provide `storage.engine` (the `storage-sqlite` plugin
  by default, or `storage-loki`) and `app.state` (provided by `app-state`,
  which requires `storage.engine`).
- **Dialogs, prompts and files:** plugins ask the user through the shell:
  native confirmation and message boxes, a text prompt, open and save file
  dialogs, the OS trash, and modal dialogs of their own (`shell.dialogs`),
  drawn in the shell's frame. See
  [Asking the user](docs/plugin-creation.md#asking-the-user-dialogs-prompts-and-files).
- **Storage and application state:** a `StorageEngine` interface
  (collections, queries, transactions) with SQLite (the default) and LokiJS
  implementations, and an
  `app-state` plugin that keeps window, theme and per-window layout state on
  top of it, exposed to views over IPC (`app.state:get`, `:set`, `:update`,
  `:remove`).
- **Theming and Material UI:** the shell's components and icons are
  [Material UI](https://mui.com/), and plugins reach them only through
  `@tessera/ui` (never `@mui/*`), which the shell shares with plugin views. A theme
  manager follows the operating system's light or dark setting (View ▸ Theme to
  choose a theme, with a preview, or override it, for the application or one window), plugins can
  contribute themes (`shell.themes`, checked for contrast) and icons
  (`shell.icons`, fetched when first drawn), a window can use a theme of its own,
  the choice is saved, and a window stays hidden until its theme is applied. See [docs/theming-design.md](docs/theming-design.md) and
  [Styling and theming](docs/plugin-creation.md#styling-and-theming).
- **IPC:** a single dispatcher channel. Handlers are registered on channels
  named `<pluginId>:<event>` by convention, and replies are a structured
  success-or-error envelope. Events flow the other way too: the shell publishes its phase,
  context keys, views, bar items and layout, and plugins push their own events to views.

## Architecture

The code is hexagonal: the core is platform-free and depends only on ports,
and Electron and the file system sit behind adapters.

```
tessera-types/
          The common interfaces (@tessera/types): PluginContext, the registry
          interfaces (IPC, commands, extensions, context keys, services,
          lifecycle, events), StorageEngine and AppState. The core implements
          them, the shell composes them, and plugins are written against them.
shared/   Contracts any process may import: IPC envelope guards, manifest
          schema, menu, view and layout contracts, enablement expressions. No
          platform code.
core/     Main-process application core: plugin manager, plugin context,
          and the registry implementations (IPC, extensions, commands,
          context keys, services, lifecycle, events), the layout controller
          (LayoutService) and the storage engine registry and transaction
          manager. Depends only on tessera-types/,
          shared/ and its own ports.
shell/
  main/       Composition root and adapters: menu IPC, IPC binding,
              layout wiring (commands, keys, menus, persistence),
              file-system plugin source, tessera-plugin:// protocol.
  preload/    The typed bridge exposed to the renderer as window.api.
  renderer/   React host: <LayoutController> (bars, main area, splitters)
              and the federation view loader.
```

Dependencies point inwards only (`shell` → `core` → `shared`), and the
renderer never imports `core/` or main-process code. `@tessera/types` is
interfaces (plus a few helpers such as `channelFor`), so every layer may import it. The plugin context hands
plugins the application's shared registries. Only `commands` (ids must be
prefixed with the plugin id) and `events` (bound to the plugin id) are scoped.
[tests/architecture/boundaries.test.ts](tests/architecture/boundaries.test.ts)
enforces this on every test run.

How a plugin connects:

| Mechanism       | Use it to…                                                    | Example                            |
| --------------- | ------------------------------------------------------------- | ---------------------------------- |
| Extension point | add something the shell, or another plugin, shows or collects | a menu item, a view                |
| Command         | let the user trigger an action                                | `book.open`                        |
| Context key     | publish state that enablement depends on                      | `book.isOpen`                      |
| Service         | let other plugins call into your code                         | `book.session`                     |
| IPC             | connect your view to your own privileged code                 | `window.api.invoke('book:tree')`   |
| Lifecycle       | run code once everything has started, or before quitting      | `context.lifecycle.onShuttingDown` |

The full guide to writing a plugin is
**[docs/plugin-creation.md](docs/plugin-creation.md)**.

## Getting started

Prerequisites: Node.js and npm (developed with Node 24), on Windows, macOS or
Linux.

```bash
npm install
npm run dev
```

`npm run dev` ([scripts/dev.mts](scripts/dev.mts)) builds the main and preload
bundles and the bundled plugins, starts the Vite renderer dev server on port
5173, launches Electron, and stops the dev server when Electron exits.
The `development-tools` plugin contributes **Toggle Developer Tools**. Like
`test-layout`, it is disabled by default; enable either from Tools ▸ Options…
▸ Plugins. The Sunrise and Midnight themes are separate plugins and can be
disabled independently in Tools ▸ Options… ▸ Plugins.

### Linux file dialogs

On Linux, including WSLg, install an XDG desktop portal so the Open, Save and
folder dialogs work:

```bash
sudo apt install xdg-desktop-portal xdg-desktop-portal-gtk
```

Start a new session afterwards so the portal service is running. Tessera asks
Electron to use the portal's file chooser (`--xdg-portal-required-version=3`,
set in [shell/main/app.ts](shell/main/app.ts)). Without a portal, Electron
falls back to its own GTK chooser, which reports a double-clicked file as a
cancel, so the file never opens. Portals older than version 4 also ignore the
dialog's starting folder. Check the installed version with:

```bash
gdbus call --session --dest org.freedesktop.portal.Desktop \
  --object-path /org/freedesktop/portal/desktop \
  --method org.freedesktop.DBus.Properties.Get \
  org.freedesktop.portal.FileChooser version
```

### Windows installer

On Windows, run `npm run build:windows` to build the application and create an
MSI installer in `artifacts/`. The build includes the packaged renderer and
built-in plugins. The installer is unsigned; Windows may show a security
warning when it is first downloaded.

> **Running from VS Code's integrated terminal?** It may set
> `ELECTRON_RUN_AS_NODE=1`, which makes Electron run as plain Node. You'll
> see `does not provide an export named 'BrowserWindow'`. Unset it first:
> `env -u ELECTRON_RUN_AS_NODE npm run dev` in bash, or
> `Remove-Item Env:ELECTRON_RUN_AS_NODE` in PowerShell.

### Installing a plugin locally

Plugins are loaded from the `modules` folder in Electron's user-data
directory:

| OS      | Folder                                           |
| ------- | ------------------------------------------------ |
| Windows | `%APPDATA%\tessera\modules\`                     |
| macOS   | `~/Library/Application Support/tessera/modules/` |
| Linux   | `~/.config/tessera/modules/`                     |

Copy a plugin folder there (each needs a `manifest.json`) and restart.
Plugins that ship with Tessera are built from `plugins/` into `modules/`
instead; see [Built-in plugins](docs/plugin-creation.md#built-in-plugins).
To experiment without touching your real profile, launch Electron with
`--user-data-dir=<some folder>`. The
[Quick start](docs/plugin-creation.md#quick-start) has a complete plugin to
try.

### Logs and problems

Open **Help › Show Logs…** to view, filter, refresh or copy recent application
logs, or choose **Open Logs Folder** to access the files directly. Log files
are stored under Electron's user-data directory in `logs/`, rotate monthly or
when they reach 10 MB, and are retained for 180 days. **Help › Show Problems…**
is separate: it shows warnings and errors that may need attention, while
informational messages remain in the log.

## Scripts

| Script                             | What it does                                                                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                      | Generate branding assets, build main, preload and bundled plugins, start the renderer dev server, launch Electron |
| `npm run build`                    | Build branding, main, preload, renderer and bundled plugins into `dist/` and `modules/`                           |
| `npm run build:plugins`            | Build `plugins/<id>/` into `modules/<id>/`                                                                        |
| `npm run build:branding`           | Generate the Linux, macOS, Windows and web branding assets                                                        |
| `npm run wsl:setup`                | Register a per-user WSLg desktop entry and icon for the development build                                         |
| `npm run seed:book`                | Build the “Household” test book (four years, five accounts, reconciled) and the bank files that go with it        |
| `npm run bench:backup`             | Benchmark backup and restore, including shutdown timing                                                           |
| `npm run archive:book`             | Archive a Tessera book                                                                                            |
| `npm run anonymize`                | Anonymise a real statement into a safe test fixture, or verify fixtures                                           |
| `npm test`                         | Run the test suite once (Vitest)                                                                                  |
| `npm run test:watch`               | Run tests in watch mode                                                                                           |
| `npm run test:ui`                  | Vitest UI                                                                                                         |
| `npm run test:e2e`                 | Drive the built app with Playwright, in visible windows (run `npm run build` first)                               |
| `npm run test:e2e:headless`        | The same on a virtual display through `xvfb-run`, as CI does                                                      |
| `npm run dev:main` / `dev:preload` | Rebuild one bundle in watch mode                                                                                  |
| `npm run dev:renderer`             | Renderer dev server only                                                                                          |
| `npm run dev:electron`             | Launch Electron against the current build                                                                         |

On WSLg, run `npm run wsl:setup` once to register Tessera in the user-level
Linux application and icon directories. This creates a WSLg launcher for the
development build; restart Tessera after setup so the window manager can match
its app ID to the desktop entry.

End-to-end tests live in [e2e/](e2e/). Each test launches the built app
(`dist/app.js`) with `TESSERA_BUILT_RENDERER=1`, so it loads the built renderer
instead of the Vite dev server, and with a throwaway `--user-data-dir`, so your
own options and layouts are never touched. Native file dialogs can't be driven
by Playwright; stub `dialog` in the main process with `app.evaluate()` instead.
On WSL, `test:e2e:headless` needs `sudo apt install xvfb`. It unsets
`WAYLAND_DISPLAY` so Electron draws to the virtual display instead of WSLg.
The [e2e workflow](.github/workflows/e2e.yml) runs them on every pull request.

Type-check with `npx tsc --noEmit -p <core|shared|shell|plugins|scripts|tests>`.
Always pass `--noEmit`: the tsconfigs don't set an output directory yet, so a
bare `tsc -b` writes `.js` files next to the sources. The shell and tests
projects currently report errors from stale imports left by the restructure
(see [docs/todo.md](docs/todo.md)); the root `tsc --noEmit -p .` checks no
files because it only holds project references.

## Project layout

```
tessera-types/       @tessera/types: shared interfaces (no implementation)
tessera-ui/          @tessera/ui: the curated Material UI components plugin
                      views may use (renderer only; the shell provides it)
core/                 Platform-free application core (see Architecture)
shared/               Cross-process contracts
shell/main/           Electron main process: composition root and adapters
shell/preload/        window.api bridge
shell/renderer/       React host and view loading
scripts/              Command entry points and implementation:
                      dev.mts, build-plugins.mts, generate-icons.mts,
                      seed-book.mts, bench-backup.mts, archive-book.mts,
                      and anonymize-statement.mts
tests/                Vitest suites, mirroring the source folders, plus
                      architecture boundary tests and fixtures
docs/                 Plugin guide, design notes and open-work list
packages/             Published plugin contracts and shared libraries:
                      accounts-api, book-api, exchange-api,
                      recurring-api and storage-kit
plugins/              Source of bundled (built-in) plugins, one folder each:
                      accounts, app.state, book, development-tools, exchange,
                      exchange.csv, exchange.ofx, exchange.qif, recurring,
                      storage.loki, storage.sqlite, test-layout, theme-midnight,
                      theme-sunrise and theme-tessera
modules/              Built plugin output; manifests discovered at startup
assets/               Source branding assets
dist/                 Generated application bundles (gitignored)
```

## Documentation

- [docs/plugin-creation.md](docs/plugin-creation.md): how to write a plugin
  and connect it to the framework
- [docs/layout-controller-design.md](docs/layout-controller-design.md): the
  layout controller: slots, bars, `shell.bar.items`, commands and persistence
- [docs/account-manager-design.md](docs/account-manager-design.md): design
  of the first Finance feature: books and sub-books, accounts,
  transactions, the register and reconciliation; with its
  [implementation outline](docs/account-manager-implementation.md)
- [docs/import-export-design.md](docs/import-export-design.md): proposed
  import and export: OFX, QFX, QBO, QIF (in two dialects) and CSV behind one
  `read → resolve → match → review → apply` pipeline, where the user accepts
  or re-matches each row before anything is written, with an undoable import
  batch. **File ▸ Import Transactions… works** for OFX, QFX and QBO, with the
  seeded **Household** test book (`npm run seed:book`) to try it against. QIF,
  CSV and export are not built
- [docs/vault-design.md](docs/vault-design.md): the earlier proposal for
  pluggable storage, importers and file handling; its session half is
  superseded by the account manager design, and its importer half by the
  import and export note
- [docs/storage-api-design.md](docs/storage-api-design.md): proposed
  `Store` API that storage backends implement and domain plugins use (the
  lower-level `StorageEngine` it would build on already exists)
- [docs/settings-design.md](docs/settings-design.md): proposed settings
  framework where plugins own their settings shape and pages
- [docs/theming-design.md](docs/theming-design.md): proposed move to
  Material UI components and icons (`@tessera/ui`), and a theme manager that
  follows the system light or dark setting, with plugin themes and per-window
  overrides
- [docs/todo.md](docs/todo.md): known gaps and planned work

## License

[MIT](LICENSE) © 2026 Tim Almdal
