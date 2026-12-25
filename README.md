# Salary Comparison PT

A static web app for comparing salary proposals for employees in Portugal. The interface is available in Portuguese, the default, and in English; the selector at the top of the page switches between them.

## Running locally

The project uses only HTML, CSS and vanilla JavaScript, with no dependencies. Because the scripts are ES modules, browsers block them when `index.html` is opened directly as a file (`file://`), so the folder must be served by a local server, for example:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Then open `http://localhost:8000` in your browser.

## Tests and validation

Running the test suite requires Node.js 24 or later. Use `npm test` to run the automated tests and `npm run check` to syntax-check the entry points. The workflow in `.github/workflows/validate.yml` runs the syntax check and the tests on every push and pull request; the publishing workflow reuses it before every deployment.

## Free hosting

This repository is designed for GitHub Pages. The site is published by the `.github/workflows/deploy-pages.yml` workflow, which only deploys after the syntax check and the tests pass:

1. Push the repository to GitHub.
2. In `Settings > Pages`, under `Build and deployment > Source`, select `GitHub Actions`.
3. From then on, every push to the `main` branch publishes the site. To publish without a new push (for example, right after step 2), run the `Deploy Pages` workflow from the `Actions` tab.

Only the files the page needs are published: `index.html`, `styles.css` and the `src/` folder. Tests, documentation and npm files stay off the site. To publish a new file or folder, add it to the workflow's `PUBLISHED_PATHS` list.

## Structure

- `index.html`: the main page.
- `styles.css`: responsive styles.
- `src/app.js`: state, events and the wiring between modules.
- `src/calculator.js`: reusable calculation rules.
- `src/data/`: versioned tables for IRS (personal income tax) withholding, the meal allowance and Social Security.
- `src/domain/`: proposal, income and deduction models, and the limits of the numeric fields.
- `src/ui/`: interface rendering (proposal tabs, editor, results, dialogs).
- `src/features/`, `src/import/`, `src/export/`, `src/simulation/`: importing and exporting simulations, including local encryption, and switching the language.
- `src/i18n/`: all interface text, in Portuguese (`pt.js`) and English (`en.js`), and the active language (`language.js`).
- `docs/architecture.md`: the proposed architecture and the product's evolution.
- `docs/privacy.md`: the technical privacy and no-persistence policy.

## Privacy

The app uses no backend, accounts, cookies, analytics, `localStorage` or `sessionStorage`.
The values you enter stay only in the page's temporary state, in memory, and disappear when you reload or close the tab. The chosen language is not stored either, so the page always opens in Portuguese.

You can save all visible proposals to a local JSON file. The app shows a sensitive-data warning before exporting and can protect the file with a password, which is not stored.

You can also import a JSON export and choose to replace the current simulation (after confirming) or to add the imported proposals. Protected files ask for the password used when they were exported. Files saved by earlier versions are still accepted: the non-habitual resident (RNH) setting they had is applied to every proposal in the file, and proposals saved before withholding tables became selectable use Tabela III with no dependants, the only table those versions had, so they open with the same results.

## Tax notes

The calculations are a simulation based on the configured assumptions and on the IRS tables versioned in the project. The goal is to compare the annual net income of different proposals:

- IRS is estimated with the official 2026 withholding tables for Category A income (employment) in mainland Portugal, applied to the annual income spread over 14 payments. Proposals with the same annual income therefore get the same rate, whether they pay 12 or 14 salaries.
- Each proposal has its own withholding table (Tabela I to VII, one per household situation; Tabela I by default) and number of dependants, so different household situations can be compared. With three or more dependants, the marginal rate of every bracket is one percentage point lower, as the tables' rules set out. The extra abatements for dependants or a spouse with a disability are not included, and nor are the tables for the Azores and Madeira.
- The info button next to the table shows the table as the app has it (year, source and every bracket), so you can check it against the table currently in force at the Portal das Finanças.
- The RNH IRS cap (off by default) is set on each proposal, so proposals with and without RNH can be compared. The Social Security rate (11%) is the same for all of them.
- Deductions and the annual settlement of the IRS return are not included.
- Monthly values are averages (annual total ÷ 12) for comparison, not the amount received in each month.

For public use, check the official rules and tables currently in force before publishing.
