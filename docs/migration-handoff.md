# nexl-js modernization: handoff for a new session

Branch: `feature/unified-engine-modernization` (all work below is committed; working tree clean at handoff).
Repo: `C:\workspaces\MyStuff\nexl-js` (EldadDor/nexl-js). Git identity is set repo-locally (EldadDor). Commits need the trailer
`Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`.

## 1. Done so far (oldest first)

| Commit | What |
|---|---|
| `bf1b8bc` | `nexl-engine` imported into `nexl-engine/`; jq-style evaluator (`engine=jq&query=` opt-in HTTP route); `.gitignore` entries for inner `.git`/`node_modules` |
| `70f6849` | root depends on `"nexl-engine": "file:./nexl-engine"` |
| `03039b2` | `better-sqlite3` 13.2.0 (works on Node 26) |
| `04a7aef` | Node `>=22`, `.nvmrc` = 24, `.github/copilot-instructions.md` updated |
| `d20ea2b`..`a684a5b` | vm2 replaced by QuickJS-WASM sandbox (`quickjs-emscripten`); `nexlEngine.init()` must be awaited (server does it in `start()`) |
| `a4be714` | in-range dependency updates |
| `1b6fed3` | low-risk majors (archiver 8, bcryptjs 3, cron 5, dateformat 5, fs-extra 11, matcher 7, unzipper 0.12, ...); `uuid` -> `crypto.randomUUID` |
| `cf0d178` | axios 1.x |
| `ccb062b` | winston 3 (engine has its own logger; no more `j79.winston`) |
| `0984b83` | express 5 + body-parser 2 (`/{*splat}` routes, `req.query` copy, extended query parser kept, default `req.body = {}`) |
| `aa624b9` | removed `path`/`url`/`util`/`assert`/`os-homedir` shims |

`npm outdated` (backend) is empty. `npm audit`: 5 moderate, all `minimatch`/`glob` via `archiver` 8 (do not `--force`).

## 2. Verification commands (existing tests only; repo rules: do not add tests/docs unless asked)

Run from the repo root unless noted. Use `npm.cmd` in PowerShell.
- Engine suite (must run FROM `nexl-engine\tests`, else 441 bogus failures): `node nexl-engine-tests.js` -> expect `OK tests : 502`, `Failed tests : 0` (it never sets an exit code; read the lines). Then `node jq-tests.js`.
- Backend: `node tests\<name>\<name>.js` for `security-tests`, `storage-utils-tests`, `storage-backup-tests`, `webhooks-tests` (expect "All tests are passed !!!").
- HTTP expression cases: `tests\expression-tests\expression-tests.js` stops at the first failure. Baseline with a full listing is **30/34 passing**; the 4 known failures are stale expected-message assertions (cases #2 and #11, GET and POST), not regressions. A scratch runner lives only in the old session folder; re-create it from `tests\test-api.js` (`startNexlApp`) if needed.
- Not runnable, pre-existing: `jsfiles-utils-tests`, `basic-auth-tests` (missing `request-promise`).
- Known gotchas: inline `node -e` with `${}` breaks in PowerShell (use scratch files); a stale `nexl-engine\node_modules` shadows the root install (delete it if it reappears, it is gitignored).

## 3. Frontend facts (`frontend/`)

- Angular **5.2.9**, CLI 1.6.8, TypeScript 2.5.3, RxJS 5.5, zone.js 0.8, `core-js` 2, `@angular/http` still a dependency (HttpClient is also used), Karma/Jasmine/Protractor tooling from 2018.
- Both `.angular-cli.json` (real config) and an `angular.json` exist; `.angular-cli.json` drives the build today.
- Build: `ng build --prod --base-href /nexl/site/ --output-path ../site/nexl/site` (output served by backend `express.static('../../site')`; `bin/nexl` also serves `site/nexl/site/favicon.ico`). `site/` is currently not built in the working tree (`GET /nexl/site/` -> 500).
- Dev proxy: `proxy.config.json` maps `/rest/*` -> `http://localhost:3000/`.
- `postinstall`: `scripts/post-npm-install.js` (read before changing install flow).
- Sources: ~58 `.ts`, 37 `.html`, 40 `.css`; single feature module `src/app/main/main.module.ts` (many components under `authdialogs`, `filemanager`, `header`, `misc`, `settingsdialogs`, `services`).
- **jqWidgets**: `jqwidgets-scripts` ^5.7.2, 22 component imports in `main.module.ts` (Menu, NavigationBar, Tree, Expander, Tabs, Splitter, ComboBox, Button, ToggleButton, Tooltip, Window, Grid, Ribbon, Loader, Input, DropDownList, NumberInput, Validator, CheckBox, PasswordInput, ListBox, Panel). ~229 `jqx` references in 38 files; 90 are in `src/themes.css` (jqx dark theme overrides), plus `styles.css`. A 10 MB vendored `frontend/jqwidgets/` folder exists. Heaviest component usage: http-requests-builder-and-tester, webhook(s), users, login, register, storage-files-explorer, appearance, settings, changepassword.
- **Global scripts** loaded via `.angular-cli.json` `scripts`: `nexl/site/ace/ace.js`, six `../../backend/common/*.js` shared files (`ui-constants`, `conf-constants`, `security-constants`, `rest-urls`, `data-interchange-constants`, `find-in-files`, `common-utils`), `app/main/common/js-beautify.js`, CodeMirror (`codemirror.js`, `merge.js`, `diff_match_patch.js`). Styles: `themes.css`, `styles.css`, jqx base/dark css, codemirror css. These are consumed as globals (`declare`d), not ES imports.
- Dark theme exists (`themes.css` + jqx.dark); preserve it and move to CSS custom properties (per repo instructions).

## 4. Decisions already made (do not re-litigate without asking)

- Keep Angular; target **Angular 22** (needs Node `^22.22.3 || ^24.15 || ^26`; user runs Node 26.15.1, `.nvmrc` 24).
- Replace jqWidgets (paid/commercial) with a free library: **PrimeNG Community (MIT; avoid `-lts` editions)** or Angular Material/CDK. Pick one in step F2 after a one-component spike (suggested: Tree + Splitter + Window/dialog + Grid, the hardest four).
- Ace (BSD-3) and CodeMirror (MIT) stay unless a functional reason appears.
- Update policy (also in `.github/copilot-instructions.md`): updating/upgrading npm packages is allowed, but **ask the user before any major change**. Do not create docs/tests/Markdown unless asked (this file was explicitly requested). Preserve behavior and the legacy `nexlize` API. Commit each step separately.
- QuickJS is the only sandbox (vm2 removed). OS-process isolation comparison was never done (optional).

## 5. Migration plan

Principle: always-working app. After each step, `ng build` must pass and the app must load and log in against the backend.

### Phase F0: safety net (before touching Angular)
1. Create a clean baseline: `cd frontend; npm.cmd install` and `npm.cmd run build` with the *old* toolchain (may need Node 22+ workarounds; if the Angular 5 CLI cannot run on Node 22+, document that and skip, but record a manual smoke checklist instead).
2. Write a manual smoke checklist in the session (login, tree browse, open/edit/save file with diff confirm, create/rename/delete file and dir, find in files, HTTP request builder/tester, settings, users/permissions, webhooks, appearance/dark theme, versioning).
3. Decide on the 4 stale HTTP-test expectations (ask the user; fix or leave).

### Phase F1: Angular 5 -> 22 (incremental, one major per commit)
Use `ng update` one major at a time where the CLI can run; otherwise rebuild the workspace with a fresh `ng new` (Angular 22, standalone-first) and port code over, which is likely faster from v5. Recommended: **fresh workspace + port** (jump is too large for sequential updates; the old CLI does not run on current Node). Port checklist:
- `.angular-cli.json`/old `angular.json` -> new `angular.json` (esbuild `application` builder); keep `--base-href /nexl/site/` and output `../site/nexl/site`; keep `assets` (`nexl`, `favicon.ico`, `app/main/common`).
- `HttpModule` (`@angular/http`) -> `HttpClient`/`provideHttpClient(withInterceptors/withInterceptorsFromDi)`; keep `AuthHttpInterceptor` behavior.
- RxJS 5 -> 7+: replace patched operators (`rxjs/add/operator/*`) with pipeable imports; `Observable.throw` -> `throwError`; `toPromise` semantics.
- TypeScript 2.5 -> 5/6: strictness off initially, then tighten; remove `core-js`/`classlist.js` polyfills, zone.js 0.15+.
- `NgModule` -> standalone components (or keep NgModule first, convert later); `*ngIf`/`*ngFor` -> `@if`/`@for` optional.
- Tooling: Karma/Protractor/tslint/codelyzer are dead; use Angular's default test runner or drop (tests only if the user asks); linting via `angular-eslint` optional.
- Dev proxy file -> new `proxy.conf.json` format; keep `/rest` mapping.
- `@types/node` ~6 -> current. `fs-extra` in frontend `dependencies` looks unnecessary in a browser app (verify before removing).

### Phase F2: replace jqWidgets
1. Spike (Tree, Splitter, Window/dialog, Grid, Menu) in PrimeNG vs Material; choose; ask the user to confirm.
2. Introduce a thin local abstraction only where several screens share a pattern (dialog window, confirm/input boxes in `misc/`), to avoid 22 separate rewrites.
3. Migrate component by component (smallest first: Button/CheckBox/Input/PasswordInput/NumberInput/ToggleButton/Tooltip/Loader/Validator -> forms + validation; then DropDownList/ComboBox/ListBox; then Tabs/Expander/NavigationBar/Ribbon/Panel/Splitter; finally Tree, Grid, Menu, Window).
4. Remove `jqwidgets-scripts`, `jquery`, `frontend/jqwidgets/` (10 MB vendored), jqx css, and the 90 jqx rules in `themes.css`.

### Phase F3: theming and globals
- Rebuild `themes.css` as semantic CSS variables (`--surface`, `--text`, `--border`, `--primary`, `--muted`, `--danger`, `--accent`) with a root `data-theme` attribute; keep the existing dark/light switch (`appearance` settings dialog) working.
- Replace global script tags with proper imports: `backend/common/*.js` shared constants (consider a `tsconfig` path or small ES wrapper, but keep the backend CommonJS files unchanged), `js-beautify` (npm package), Ace (`ace-builds`), CodeMirror 5 or 6 (`codemirror`, `diff_match_patch`/`diff`).

### Phase F4: integration and cleanup
- Build into `site/nexl/site`; verify Express serves it, deep links under `/nexl/site/` work, favicon route in `bin/nexl`/`bin/nexldev`.
- Update `package.json` `files`/scripts and CI-less build instructions only as needed.
- Remove committed `node_modules.7z` (ask first; it is a repo-hygiene item).
- Optional: add CI; note the `nexlEngine.init()` requirement in engine README/CHANGELOG (user must approve docs changes beyond this file).

### Backlog / optional
- OS-process isolation comparison vs QuickJS (user earlier chose "compare").
- `ldapjs-no-python`, `figlet`, `clone`, `j79-utils` (its bundled winston 2.3.1 is now unused by the engine; consider vendoring or replacing).
- Persistence/versioning safety tests (`conf-migration`, versioning route) before large UI changes, only if the user asks for tests.

## 6. First actions for the new session

1. Read this file and `.github/copilot-instructions.md`; `git log --oneline -15`.
2. `git status` (expect clean) and re-run the section 2 verification to confirm baseline.
3. Ask the user: fresh-workspace port vs sequential `ng update`, and PrimeNG vs Angular Material (after the spike).
4. Begin Phase F0/F1.
