# Architecture

## Purpose

Salary Comparison PT is a static, browser-based calculator for comparing employment compensation proposals in Portugal. It lets a user model one or more proposals, including base salary, meal allowance, additional income, deductions, and the household situation used for IRS withholding, then compare annual and average monthly net compensation.

The application is intended as a transparent simulation tool. Its calculations are based on the versioned tax and meal-allowance data included in this repository and should be independently validated before being relied on for financial, tax, or employment decisions.

## Deployment model

The project is a dependency-free client-side web application:

- `index.html` loads the application entry point as a native ES module.
- `styles.css` provides the responsive presentation layer.
- All calculation, import, export, encryption, and rendering work happens in the browser.
- There is no backend, database, authentication, telemetry, analytics, cookie, `localStorage`, or `sessionStorage` usage.
- The project has no build step or runtime dependency; it can be served as static files, including through GitHub Pages.

The application state is held only in memory. Reloading or closing the browser tab clears it unless the user has explicitly exported a local simulation file.

### Publishing to GitHub Pages

`.github/workflows/deploy-pages.yml` publishes the site, so the repository's Pages source must be set to "GitHub Actions". It runs on every push to `main` and on manual dispatch:

1. It calls `.github/workflows/validate.yml` as a reusable workflow, so the syntax check and the test suite gate every deployment: if either fails, nothing is published. A manual run from a branch other than `main` runs the checks but does not deploy.
2. It copies only what the page loads, `index.html`, `styles.css`, and `src/`, into a staging folder, uploads that folder as the Pages artifact, and deploys it. Tests, documentation, and npm metadata are never published.

The published paths are listed once, in `PUBLISHED_PATHS` in that workflow, so serving a new top-level file or folder is a deliberate change to that list. The job only copies files, so there is still no build step, and because Actions deployments skip Jekyll, no `.nojekyll` file is needed. All runs share one concurrency group, so deployments never overlap.

## High-level component map

```text
index.html
    |
    v
src/app.js ---------------------------> src/calculator.js
    |                                      |
    |                                      +--> src/data/irs-pt-brackets.js
    |                                      +--> src/data/meal-allowance-pt.js
    |                                      +--> src/data/rnh-pt.js
    |                                      +--> src/data/social-security-pt.js
    |
    +--> src/domain/proposal.js
    +--> src/domain/constraints.js <------------------------------+
    +--> src/ui/*                                                 |
    +--> src/features/import-simulation.js --> src/import/simulation.js
    |                                           |
    |                                           +--> src/simulation/crypto.js
    |                                           +--> src/simulation/file-format.js
    +--> src/features/export-simulation.js --> src/export/simulation.js
    |                                           |
    |                                           +--> src/simulation/crypto.js
    |                                           +--> src/simulation/file-format.js
    +--> src/features/default-names.js
    +--> src/features/switch-language.js ----> src/i18n/language.js
                                                |
                                                +--> src/i18n/pt.js
                                                +--> src/i18n/en.js
```

`src/app.js` is the composition root. It owns the in-memory UI state, connects DOM events to domain factories and feature modules, recalculates every proposal after a state change, and re-renders the relevant UI regions.

## Application state and proposal domain

`src/domain/proposal.js` defines the reusable proposal model and factory functions:

- A proposal contains an ID, name, base salary, number of salary payments, meal allowance settings, its own IRS withholding table (`irsTableId`, such as `"III"`) and number of dependants (`irsDependents`), its own RNH cap setting (`rnhEnabled`, and `rnhLimit` as a fraction), additional income items, and deduction items.
- New proposals use the data file's default table, Tabela I, with no dependants. `irsProfileForTable` switches a proposal to another table and keeps its dependants only when that table accepts them, so the editor never holds a combination the import validator would reject. The dependants are only those of the withholding table; the health-insurance deduction keeps its own count.
- Additional income supports the `annualBonus`, `carAllowance`, `transportAllowance`, `remoteWorkAllowance`, and `otherPayment` types.
- Income and deductions support fixed amounts and the calculation modes exposed by the editor. Each income item also records whether it is subject to IRS and Social Security.
- Browser-generated UUIDs identify proposals and nested items. Cloning (used by "Duplicar proposta" and when imported proposals are added) creates new IDs for the proposal and all nested items, preventing collisions in the UI, and keeps every other field, including the RNH setting.

`src/domain/constraints.js` defines the allowed range of every numeric proposal and item field. The editor clamps typed values to these limits (an empty field becomes the minimum while typing and the field shows the applied value once committed), the input card uses them for its `min`/`max`/`step` attributes, and the import validator rejects anything outside them. Sharing one definition guarantees that every simulation the UI can produce can be exported and imported again. The RNH limit is stored as a fraction but edited as a percentage; `src/ui/form-values.js` converts between the two and clamps the stored fraction. The number of dependants is the one limit that depends on another field: `getProposalLimits` narrows the shared 0–20 range to what the proposal's withholding table accepts (at least one for Tabelas II, V and VI, none for Tabela IV), and the editor, the import validator, and the calculator all use that narrowed range.

The in-memory state holds only the proposals and the ID of the selected proposal. It starts with two examples: `(exemplo) Atual` and `(exemplo) Nova oferta`. Each proposal has its own withholding table and dependants, so different household situations can be compared, and its own RNH cap setting, off by default since RNH is closed to new entrants, so an offer with RNH can be compared with one without it. The 11% employee Social Security rate is statutory: it is read from `src/data/social-security-pt.js`, is not part of the in-memory state, and is not taken from imported files. The editor states it next to the RNH setting for context, but it cannot be edited.

The detail-table view (Completo, Anual or Média mensal) and which detail groups the user has collapsed are presentation-only state, held by `src/app.js` outside the simulation state so they are never exported and survive result re-renders. The active language is presentation-only state too, held by `src/i18n/language.js` (see [Languages](#languages)).

## Calculation engine

`src/calculator.js` is a pure calculation module; locale formatting lives in `src/ui/format.js`. `calculateProposal` accepts a proposal and optional configuration and returns a structured annual result containing totals, the applicable IRS rate with the withholding table and dependants that produced it, a monthly net average, and the individual calculation lines used by the detailed results table.

The engine:

- calculates annual base salary from the monthly amount and number of salary payments;
- resolves annual amounts for additional income and deductions;
- splits meal allowance into tax-free and taxable portions using the chosen cash/card daily limit, working-day assumption, and payment count;
- determines the IRS withholding rate from the proposal's withholding table with the published formula (remuneration × marginal rate − abatement − additional abatement per dependant × dependants, never below zero), looking it up with annual taxable income divided by 14 (`IRS_REFERENCE_PAYMENTS_PER_YEAR`), the standard number of payments the tables are designed for;
- lowers the marginal rate of every bracket by one percentage point when the proposal has three or more dependants, leaving the abatements unchanged (`largeFamilyRule`);
- caps the calculated IRS rate at the proposal's RNH limit when the proposal enables it;
- applies the configured employee Social Security rate to applicable compensation lines; and
- rounds returned monetary totals and lines to cents.

As a last line of defence the engine coerces non-finite inputs to their defaults and negative inputs to zero, so a proposal with zero salary payments still taxes its other income. An unknown withholding table falls back to the default table, and the dependants are kept within what the table accepts, so a table without dependants never gets their abatement or the large-family cut. The top IRS bracket is open-ended (`Infinity`).

The current default assumptions are 22 working days per month and 11% employee Social Security. Callers may override the withholding table (`irsTable`, which replaces the proposal's own), the Social Security rate, and the working days when using the calculation module directly. The RNH cap is read from each proposal (only an explicit `rnhEnabled: true` enables it, and a missing limit falls back to the 20% in `src/data/rnh-pt.js`); the result repeats `irsTableId`, `irsDependents`, `rnhEnabled` and `rnhLimit` so the UI can label each proposal's tax situation.

### Modelling choices

The project's goal is to compare offers by **annual net income**, not to simulate individual payslips or the annual IRS return:

- The IRS rate comes from the official withholding tables but depends only on annual taxable income. Using a fixed divisor of 14 means two offers with the same annual income get the same rate, whether they pay 12 or 14 salaries or move part of the pay into bonuses. Dividing by each offer's own payment count would make 12-payment offers look worse for the same annual income.
- One rate is applied to every IRS-liable line of the year. Real withholding varies month to month, and the annual IRS return can still produce a refund or payment; deductions and that annual settlement are out of scope.
- Monthly figures are annual totals divided by 12, purely to compare offers with different payment counts.
- The household situation is the choice of one of the seven withholding tables plus a number of dependants. Only the 2026 tables for Category A income in mainland Portugal are modelled: the Azores and Madeira tables, the extra abatements for dependants or a spouse with a disability (Despacho n.º 233-A/2026, n.º 5 a) and b)), and one-off measures such as the reduced withholding of November 2026 (Despacho n.º 12523-A/2026) are out of scope. An annual IRS liability calculation remains a possible future feature.

The UI states these points in short notes under the summary cards (`results.notes` in the language modules).

### Result lines

Each line has a `kind` (`LINE_KINDS`: base salary, exempt or taxable meal allowance, additional income, deduction), the user's own `label` when given, and the income `type` for additional income. Additional income and deduction lines also carry the `itemId` of the item they come from, which the editor uses to show each item's annual total. The calculator returns no user-facing text; `lineLabel` in `src/ui/output-cards.js` resolves the displayed label in the active language.

## Versioned regulatory data

Regulatory inputs are isolated from the UI and engine logic:

- `src/data/irs-pt-brackets.js` contains the seven 2026 Category A withholding tables for mainland Portugal (Despacho n.º 233-A/2026), with the year, source, start date, default table, and large-family rule. Each table keeps its official description word for word, the one approved exception to keeping Portuguese text in `src/i18n/`, because the Portuguese interface shows the descriptions exactly as published. Each bracket mirrors a row of the published table, including its informative effective-rate column, which the tests recompute from the other columns to catch transcription errors. The file's header lists the steps for updating the tables. Other languages translate the descriptions and the area in `irsTable.officialText`, keyed by the official text itself: when a new despacho changes a text, its old translation stops matching, so the interface shows the official text and a test fails until the new one is translated. The legal source is a citation and stays in Portuguese in every language.
- `src/data/social-security-pt.js` contains the 11% employee Social Security rate.
- `src/data/rnh-pt.js` contains the 20% RNH special IRS rate, the default limit of each proposal's RNH cap.
- `src/data/meal-allowance-pt.js` contains 2026 meal-allowance exemption limits: EUR 6.15 per day when paid in cash and EUR 10.46 per day when paid by card.

These values require periodic review. Updating a tax year should preserve the source and effective-date metadata and be accompanied by calculation tests. The withholding-table dialog shows users the year, source, and brackets the app uses, so an out-of-date table can be noticed even before the data is updated.

## User interface

The page shows the comparison summary first, then the configuration panel (one tab per proposal above the selected proposal's editor), then the line-item detail tables. UI modules generate the interactive browser interface while keeping business rules outside the rendering code:

- `src/ui/output-cards.js` renders the summary cards (best proposal, rank and gap to the best, withholding-table and RNH badges), the notes explaining the estimates, and the detail tables with their Completo, Anual and Média mensal views. Changing the view only updates a `data-detail-view` attribute that the stylesheet uses to hide columns, so the tables are not rebuilt and the focus stays on the view switch. The module also manages accessible show/hide controls for each proposal's lines and keeps a collapsed group collapsed across re-renders.
- `src/ui/proposal-tabs.js` renders the proposal tabs, each showing the proposal's annual net. They are native radio buttons styled as tabs, so the arrow keys move between proposals.
- `src/ui/input-card.js` renders the selected proposal's editor as labelled rows (proposal, tax regime, base salary, meal allowance, additional income, deductions), including each item's annual total, which `updateItemTotals` refreshes while the user types. The tax regime row comes right after the name: its list of withholding tables is built from the data file, an info button beside it opens the selected table's details, and the dependants field takes the table's limits (it is disabled for Tabela IV).
- `src/ui/irs-table-dialog.js` renders the withholding-table dialog: the table's name, year, area, income category, source and start date, the formula, and every bracket (formula abatements as published), plus a note on the large-family rule when the proposal has three or more dependants.
- `src/ui/irs-table-display.js` names withholding tables ("Tabela III - Casado, único titular") and counts dependants the same way in the editor, the dialog, and the summary badges, and translates the tables' official text.
- `src/ui/segmented-control.js` renders radio groups styled as segmented buttons, used for the meal-allowance payment method and the detail view.
- `src/ui/proposal-display.js` holds the shared proposal title (with a fallback for unnamed proposals) and colour marker.
- `src/ui/form-values.js` reads editor controls into model values: it clamps numbers to the shared limits and converts percentage fields to fractions.
- `src/ui/focus.js` gives the focus back to the equivalent control after a region is re-rendered, so keyboard users keep their place when a choice rebuilds the editor or the tabs.
- `src/ui/format.js` formats money, percentages, plain numbers, and dates for the active locale.
- `src/ui/collapsible-panel.js` manages the accessible collapsed state of the configuration panel ("Ocultar configuração").
- `src/ui/import-dialog.js` and `src/ui/export-dialog.js` render and manage the import/export dialogs. Only one export runs at a time: encrypting takes a moment, and until it ends the export dialog does not open again.
- `src/ui/static-text.js` writes the text of the page skeleton, and `src/ui/language-select.js` the options of the language selector at the top of the page.

The interface escapes user-provided proposal names, labels, identifiers, filenames, and messages before placing them in generated HTML. `src/ui/html.js` provides the shared escaping helper.

### Languages

The interface is available in Portuguese, the default, and in English:

- `src/i18n/pt.js` and `src/i18n/en.js` hold all UI copy in the same structure, including the page's static text, example names, export filenames, and result-line labels. `src/i18n/format-message.js` fills `{placeholders}` in messages.
- `src/i18n/language.js` lists the languages and holds the active one. Modules call `getMessages()` each time they render and never keep the result, so no text stays in the previous language after a change.
- `index.html` has no text of its own. Its elements name the message they show, in `data-i18n` for their content or `data-i18n-label` for their accessible name. The one exception is the page title, which is needed before the scripts run and repeats the Portuguese one.
- `src/features/switch-language.js` changes the language when the user chooses another one and has the whole page rendered again from the same state.
- `src/features/default-names.js` names proposals on the app's behalf and writes those names again when the language changes.

The active language is neither exported nor stored, so the page always opens in Portuguese. The names the app itself gives to proposals, which are the two examples and numbered copies such as `Proposta 3`, follow the language until the user changes them. The app remembers which names it gave, because the user may type the same words and the text of a name cannot tell who chose it. That record is kept in memory, outside the simulation state, and is never exported. Every other name, including the names in an imported file, is the user's data and never changes.

## Local import and export

Simulation portability is implemented as separate feature, transport, and file-contract layers:

- `src/features/export-simulation.js` connects the export dialog to the current state and produces a fresh snapshot at download time.
- `src/export/simulation.js` creates plain JSON exports and optional encrypted exports, then downloads them through a temporary browser object URL.
- `src/features/import-simulation.js` coordinates local file selection, password/action prompts, state replacement or addition, and error presentation.
- `src/import/simulation.js` parses, decrypts when needed, and validates untrusted file contents before they can update application state.
- `src/simulation/file-format.js` defines the shared format identifiers, version, and password-derivation iteration count.
- `src/simulation/crypto.js` holds the single PBKDF2 key-derivation implementation, the salt/IV lengths, and the Base64 helpers used by both export and import.

Plain files use the versioned `salary-comparison-pt` format (currently version 3, which stores the withholding table, dependants, and RNH setting in each proposal). Encrypted files use `salary-comparison-pt-encrypted`; their envelope repeats the version, but only the decrypted contents' version is validated. Encryption and decryption occur locally with Web Crypto: AES-256-GCM, a random 16-byte salt, a random 12-byte IV, and PBKDF2-SHA-256 with 600,000 iterations. Passwords are never written into export files or persisted by the application.

Imports are capped at 5 MiB and undergo structural, type, range, collection-size, identifier-format, and identifier-uniqueness validation. Proposal and item identifiers must be UUIDs, matching what the application generates, because they are rendered into DOM attributes. The import layer accepts older proposal exports that omit the meal-allowance payment method and defaults them to card payment. Older versions are upgraded one step at a time before validation. Version 1 files held one RNH setting for the whole simulation plus the Social Security rate: those shared fields must be valid, the RNH setting is copied into every proposal, and the Social Security rate is dropped, since the statutory rate always applies. Version 2 files had no withholding table, because those versions always used Tabela III with no dependants, so every proposal gets that profile and opens with the results it was saved with. The upgraded result is then validated exactly like a version 3 file: the table must be one of the app's tables and the dependants must be a count that table accepts. Users may either replace the current state after confirmation or add imported proposals as fresh clones; added proposals keep their own RNH settings and the existing proposals are left unchanged.

## Privacy and security boundaries

The application keeps entered data in browser memory and does not send it to a server. Exported files may contain sensitive salary information, so the export dialog warns users and offers password protection.

Import files are untrusted input. They are validated before use, and encrypted imports are rejected when their cryptographic metadata, password, or ciphertext cannot be verified. The validation limits proposal and nested-item counts to protect the browser from excessively large structured data.

`index.html` declares a Content Security Policy through a `<meta>` tag, because GitHub Pages cannot set response headers. It allows only same-origin scripts, styles, and images, and sets `connect-src 'none'` so the browser itself blocks any network request from the page. Inline `style` attributes are blocked too, so generated markup is styled only through classes in `styles.css`. Any future change that needs a new source must update this policy deliberately.

The technical privacy policy is maintained in `docs/privacy.md`.

## Quality controls

The project uses Node's built-in test runner and no test framework dependency. Tests cover:

- calculator totals, every income/deduction calculation mode, cash/card meal-allowance splits, per-proposal RNH capping, rounding, and defensive handling of empty, zero, or negative inputs;
- the 2026 withholding tables: hand-computed reference rates, the dependant abatements, the large-family rule (including that formula abatements keep their published rate), clamping of dependants per table, the published effective rates recomputed from each bracket, and continuity at every bracket boundary;
- shared input limits, including the dependants limit of each table and that every clamped value is accepted on import with every table;
- proposal creation and cloning, including the withholding-table and RNH defaults and switching tables;
- plain/encrypted simulation export and import validation, including the version 1 and 2 upgrades (checked against files saved by earlier releases, kept in `test/import/fixtures/`; the version 2 file must also give the results it was saved with) and tampered encryption metadata and ciphertext;
- shared crypto, formatting, and HTML-escaping helpers;
- import replace/add state transitions, export password rules, and that only one export runs at a time;
- input-card, proposal-tab, segmented-control, output-card (summary, detail views and toggles), export-dialog, withholding-table dialog, and collapsible-panel behaviour, plus form-value reading and focus restoration, using lightweight DOM doubles;
- the languages: each has the same messages and placeholders and translates the official text of the withholding tables, `index.html` has no text of its own and names only messages that exist, and changing the language renames only the proposals the app named; and
- the stylesheet rule that keeps the `hidden` attribute effective over component `display` rules.

Run `npm test` to execute the suite and `npm run check` to syntax-check the application and calculator entry points. `.github/workflows/validate.yml` runs both on pushes and pull requests with Node.js 24, and the Pages workflow calls it before every deployment.

## Extension guidelines

Future changes should preserve the existing boundaries:

1. Add or revise tax rules and statutory values in `src/data/` and cover them with calculator tests.
2. Keep compensation rules in `src/calculator.js`, proposal defaults or shapes in `src/domain/proposal.js`, and numeric field limits in `src/domain/constraints.js`, rather than embedding them in UI modules or the import validator.
3. Treat import/export format changes as versioned compatibility changes and extend the validation logic before accepting new fields.
4. Put every user-facing text in `src/i18n/`, in every language. To add a language, create its module with the structure of `src/i18n/pt.js` and list it in `src/i18n/language.js`: the selector then offers it, and the tests check its messages.
5. Treat any server persistence, sharing feature, analytics integration, or external data source as an architectural and privacy change requiring documentation and explicit user consent design.
