# Privacy

This project is designed so that it can be published as a public repository and hosted on GitHub Pages without exposing the salary data users enter.

## What the app does not do

- It has no backend.
- It has no database.
- It requires no authentication.
- It uses no cookies.
- It does not use `localStorage`.
- It does not use `sessionStorage`.
- It sends no data through `fetch`, `XMLHttpRequest` or `sendBeacon`.
- It includes no analytics tools.

The browser also enforces these guarantees: `index.html` declares a Content Security Policy with `connect-src 'none'`, which blocks every network request made by the page, and only allows scripts, styles and images from the page's own origin.

## Where the data stays

The values entered in the form stay only in memory, in the JavaScript state of the page open in the browser. When the tab is reloaded or closed, those values are gone. The same goes for the chosen language: it is not stored, so the page always opens in Portuguese.

Users can, on their own initiative, export all visible simulations to a JSON file that the browser downloads. That file can contain sensitive salary data; the app warns about this before creating it and neither receives nor keeps a copy. The export can also be protected with a password, which the app never stores.

Users can also import a JSON file chosen from their device. The file is read and validated only in the browser, and the app neither sends nor stores it. Replacing the simulation in memory requires explicit confirmation.

## What becomes public

In a public repository, the following are public:

- the source code;
- the calculation rules it implements;
- the versioned tax tables;
- the starting examples included in the code.

The values each user enters in the page do not become public, as long as the app still has no way of storing or sending data.

## A note on GitHub Pages

GitHub Pages hosts the static files and may log technical access metadata, such as the visitor's IP address, for the platform's own operational and security purposes. This is independent of this app.

## Checklist before publishing

Before deploying, check that the code still has none of the following:

- `localStorage`;
- `sessionStorage`;
- `document.cookie`;
- `fetch` calls;
- `XMLHttpRequest` calls;
- `navigator.sendBeacon` calls;
- external analytics scripts;
- changes to the Content Security Policy in `index.html` that allow network connections or external origins.
