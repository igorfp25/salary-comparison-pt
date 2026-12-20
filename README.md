# Salary Comparison PT

A static web app for comparing salary proposals for employees in Portugal.

## Running locally

The project uses only HTML, CSS and vanilla JavaScript, with no dependencies. Because the scripts are ES modules, browsers block them when `index.html` is opened directly as a file (`file://`), so the folder must be served by a local server, for example:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Then open `http://localhost:8000` in your browser.

## Tests and validation

Running the test suite requires Node.js 24 or later. Use `npm test` to run the automated tests and `npm run check` to syntax-check the entry points. The workflow in `.github/workflows/validate.yml` runs the syntax check and the tests on every push and pull request; a publishing workflow can depend on its result before deploying.

## Free hosting

This repository is designed for GitHub Pages:

1. Push the repository to GitHub.
2. In `Settings > Pages`, select `Deploy from a branch`.
3. Choose the `main` branch and the `/ (root)` folder.

## Structure

- `index.html`: the main page.
- `styles.css`: responsive styles.
- `src/app.js`: state, events and the wiring between modules.
- `src/calculator.js`: reusable calculation rules.
- `src/data/`: versioned tables for IRS (personal income tax), the meal allowance and Social Security.
- `src/domain/`: proposal, income and deduction models, and the limits of the numeric fields.
- `src/ui/`: interface rendering (proposal tabs, editor, results, dialogs).
- `src/features/`, `src/import/`, `src/export/`, `src/simulation/`: importing and exporting simulations, including local encryption.
- `src/i18n/pt.js`: all interface text, in Portuguese, ready for future translations.
- `docs/architecture.md`: the proposed architecture and the product's evolution.
- `docs/privacy.md`: the technical privacy and no-persistence policy.

## Privacy

The app uses no backend, accounts, cookies, analytics, `localStorage` or `sessionStorage`.
The values you enter stay only in the page's temporary state, in memory, and disappear when you reload or close the tab.

You can save all visible proposals to a local JSON file. The app shows a sensitive-data warning before exporting and can protect the file with a password, which is not stored.

You can also import a JSON export and choose to replace the current simulation (after confirming) or to add the imported proposals. Protected files ask for the password used when they were exported. Files saved by earlier versions are still accepted: the non-habitual resident (RNH) setting they had is applied to every proposal in the file.

## Tax notes

The calculations are a simulation based on the configured assumptions and on the IRS table versioned in the project. The goal is to compare the annual net income of different proposals:

- IRS is estimated with the official withholding tax tables (married, sole earner, no dependants), applied to the annual income spread over 14 payments. Proposals with the same annual income therefore get the same rate, whether they pay 12 or 14 salaries.
- The RNH IRS cap (off by default) is set on each proposal, so proposals with and without RNH can be compared. The Social Security rate (11%) is the same for all of them.
- Deductions and the annual settlement of the IRS return are not included.
- Monthly values are averages (annual total ÷ 12) for comparison, not the amount received in each month.

For public use, check the official rules and tables currently in force before publishing.
