# LSAT Finder

A lightweight, mobile-first PWA for recognizing LSAT question text from a photo or screenshot and searching for explanations. OCR runs in the browser; the selected image is never sent to a server.

## Features

- Take a photo, select an existing screenshot, or paste an image from the clipboard.
- Preview the selected image before running OCR.
- Lazy-load Tesseract.js and reuse its browser worker while the page is open.
- Review and correct the question stem and answer choices A–E separately, or edit the full OCR text and re-extract.
- Search LSATHacks first, then 7Sage only after tapping **Report Wrong Match**.
- If 7Sage is also wrong, edit the question and retry or use a manual Google search.
- Installable PWA with an offline-cached application shell.

Searches include at most the first 20 characters of the stem and 20 characters combined across choices A–E, in order. The app does not score or automatically confirm results. Google Search opens in a new tab so the question remains available for corrections.

## Run locally

The service worker and install prompt require HTTPS or localhost. From the repository root, start a static server in this folder, for example:

```sh
cd lsat-finder
python -m http.server 8000
```

Then open `http://localhost:8000`. OCR loads Tesseract.js and its English language data from jsDelivr when first requested, so an internet connection is needed for the first OCR run. The screenshot itself is processed locally and is not uploaded.

## Run browser tests

Start the local server from the repository root as above, then open `http://localhost:8000/tests/browser-tests.html` and select **Run browser tests**. The browser test page uploads `assets/testImages/test1.png` to the app, runs real OCR, checks extracted text and answer choices, verifies the search query limit and LSATHacks → 7Sage → no-match flow, and tests clipboard-image import. The first run needs internet access to download Tesseract.js and its English language data.

## Deploy to GitHub Pages

1. Commit the `lsat-finder/` project to your repository.
2. In GitHub, open **Settings → Pages**.
3. For **Deploy from a branch**, GitHub Pages supports the repository root or `/docs`, not an arbitrary `/lsat-finder` directory. Copy the project contents into the repository root or `/docs` and select that source. Alternatively, configure a GitHub Actions Pages workflow to publish the `lsat-finder/` directory as its deployment artifact.
4. Wait for the Pages deployment and open the HTTPS URL. The manifest, icon paths, and service worker use relative URLs and work under project-site paths.

Google search results and the initial OCR library/language download require an internet connection. Once loaded, the application shell remains cached for offline reopening.

## Install on a phone

### iPhone / iPad

1. Open the deployed HTTPS site in Safari.
2. Tap **Share**, then **Add to Home Screen**.
3. Confirm **Add**. Launch LSAT Finder from the new home-screen icon.

### Android

1. Open the deployed HTTPS site in Chrome.
2. Tap **Install app** / **Add to Home screen** in the browser menu or install prompt.
3. Confirm and launch LSAT Finder from the home screen.

## Privacy

Images are held as temporary browser object URLs and revoked when replaced or when **Start Over** is used. No account or backend is used. OCR is performed on-device by Tesseract.js. Google receives only the search text when a user opens a search result or runs the manual search.
