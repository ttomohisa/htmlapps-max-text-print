# Max Text Print

[![GitHub Pages](https://github.com/ttomohisa/htmlapps-max-text-print/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/ttomohisa/htmlapps-max-text-print/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Single HTML](https://img.shields.io/badge/distribution-single%20HTML-0ea5e9)](https://ttomohisa.github.io/htmlapps-max-text-print/)

[日本語版 README](README.ja.md)

Print a sign at the largest text size that fits your paper. You can fit a whole notice on one sheet or print a separate sign for each line or character.

[Open Max Text Print on GitHub Pages](https://ttomohisa.github.io/htmlapps-max-text-print/) · No installation or account required.

[![Three signs entered on separate lines, with the first sign in the A4 print preview](assets/screenshot-en.png)](https://ttomohisa.github.io/htmlapps-max-text-print/)

## Features

- Choose A3, A4, A5 or Letter. **Auto** compares portrait and landscape and picks one orientation for the entire job.
- Fit each page independently or turn on **Use the same font size on all pages** to match a set of signs.
- Choose horizontal or vertical writing independently of paper orientation. Vertical text runs in columns from right to left.
- Set the typeface, bold, alignment, text and background colors, line height, letter spacing and outline. Turn off **Automatic wrapping** to keep only the line breaks you enter.

## How to print on A4

If you use landmark navigation, the main region starts with a short introduction. On desktop, the local processing notice follows it.

1. Enter your text. For three signs, type `ENTRY`, `CHECK-IN` and `EXIT` on separate lines.
2. Under **Page splitting**, choose **Each line** for one sheet per non-empty line. Leading and trailing spaces are removed. **Keep on one page** fits the entire notice on one sheet. **Each character** skips whitespace and prints one character per sheet.
3. Check that the paper size is **A4**. The default orientation is **Auto** and the margin is **10 mm**. To keep each sign on a single line as shown above, turn off **Automatic wrapping**.
4. Use the arrows to preview each page. To jump to a particular page, enter its number and choose **Go** or press Enter.
5. Click **Print** or use Tab to move to **Print** and press Enter. The browser receives **all pages in order**. Select your printer, or **Save as PDF** if available.
6. Match the paper size and orientation to the preview. Where available, set the scale to **100%**, turn off headers and footers and check the page count before printing.

On desktop, the preview sits beside the editor and settings. On a phone, scroll down from the editor to the preview and use **Print** at the bottom. If the button disappears while typing, close the keyboard. Expand **Paper and text settings** to change the paper or typeface, then **Layout, colors and more** for alignment, colors, wrapping and common sizing. **Before printing** appears above the sheet on desktop and below it on a phone. Warnings for a zero margin or colored background remain visible even when it is closed.

Use the upper-right **?** for **How to use & notes**. Expand **About this app** at the end for the version, full MIT license and the time this HTML file was built (UTC).

### Editing and preview

- Outside text and settings fields, use `←` / `→` to navigate between pages when Help is closed. This does not change what prints.
- **Clear** offers **Undo** for five seconds. Typing, pasting, starting text composition or seeing a new notification ends that option.
- **Reset to defaults** restores the print settings, including page splitting, without clearing your text. The reset under **Advanced settings** affects only line height, letter spacing and outline. Both offer **Undo**.
- **Print** is disabled for empty text, while the app recalculates, or when a page cannot fit. If you change the text or print settings before the dialog opens, choose **Print** again after the preview updates.
- **Limit each print job to 200 pages.** Split larger jobs into batches. When the app cannot print, the browser’s own print command shows a message instead of silently printing only the selected preview page.
- If the input exceeds 12,000 characters, the text is retained and a warning appears. Shorten or split the text before printing.

## Privacy and local storage

After the initial HTML loads, the app fits text and lays out pages in your browser. It does not upload your text or settings. It uses no analytics, CDN, remote fonts or runtime API, and its Content Security Policy sets `connect-src 'none'`. The desktop GitHub link opens an external page only when selected.

The app automatically saves text and settings in your browser. **If a save fails, a warning appears above the editor.** Choose **Retry** to save the latest changes. The warning disappears when a retry or a later edit saves successfully. If it stays visible, select your text in the editor and copy it somewhere safe before closing or reloading the page. You can still print, and the warning stays off the printed pages.

When using multiple tabs, changes to settings do not restore text from an older tab. If another tab has changed the saved text and you have a different draft, choose whether to load the saved text or save the text in the current tab before replacing either copy.

On a shared device, clear your text after use. If the warning remains after **Clear**, the browser may still hold the previous text. Delete the site's stored data in your browser to remove both text and settings. Your browser or operating system sends the finished pages to the destination you choose.

## Browser and printer limitations

Use a desktop or mobile browser with printing support. Available printers, PDF destinations and print options depend on the browser, operating system and printer driver.

- **Margins:** Choose 10 mm, 5 mm, 0 mm or **Custom** (0 to 40 mm). A valid custom value updates the preview and print layout without leaving the field. On A4 portrait, a 10 mm margin leaves a 190 × 277 mm area for the text. Letter shapes, alignment and extra clearance can leave more than 10 mm between the ink and the edge. Check for added margins or scaling in the print dialog if the text looks smaller than expected.
- **Edges and color:** A 0 mm margin does not enable borderless printing. A printer may clip the edges. For colored backgrounds, enable **Background graphics** if needed.
- **Fonts and characters:** The app uses installed fonts. Local substitutions can change wrapping and text size. If lines or vertical columns overlap, increase **Line height** under **Advanced settings**. Without `Intl.Segmenter`, **Each character** splits by Unicode code point, which can break up some emoji and combining characters.

See [Printing behavior and limitations](docs/PRINTING.md).

## Offline use

No local web server or internet connection is required.

- **GitHub Release:** Open `htmlapps-max-text-print-v<version>.html` in a browser. You can download the HTML on its own or extract it from the release ZIP.
- **Source checkout:** Open `max-text-print.html` or run `build-standalone.bat` on Windows to generate `dist/index.html`.

The smaller self-extracting file (`.self-extract.html`) requires `DecompressionStream`. If it does not open, use the regular HTML.

## Publish with GitHub Pages

The workflow builds and verifies a release from main, then deploys the exact published HTML to GitHub Pages.

1. Push the repository to GitHub as `htmlapps-max-text-print`.
2. Open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. Push to `main`, or manually run **Deploy standalone app to GitHub Pages** from the Actions tab.
4. After a successful deployment, the app is available at `https://ttomohisa.github.io/htmlapps-max-text-print/`.

Each new release verifies the standalone HTML, runtime-network restriction, favicon, self-extracting variant and print tests. Deployment verifies the published checksums and commit.

## Development and build layout

```text
.
├─ src/index.template.html       # Application source
├─ app.config.json               # App metadata and build settings
├─ dependencies.json             # Embedded runtime dependencies (none)
├─ dependencies.lock.json        # Pinned dependency lock
├─ build-standalone.bat          # Windows build entry point
├─ build-standalone.ps1          # Standalone HTML builder
├─ scripts/                      # Repository/build verification helpers
├─ assets/                       # Favicon and README screenshots
└─ dist/
   ├─ index.html                 # Readable standalone app
   └─ index.self-extract.html    # Gzip self-extracting app
```

On Windows 10/11:

```bat
build-standalone.bat
```

For the full repository check:

```powershell
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File .\scripts\check-repository.ps1
```

The full repository check also runs the dependency-free Node.js interaction regressions (Node.js 22 or newer) against source, both generated variants, and the root download. The tests cover Clear Undo boundaries, save failures and recovery, direct page navigation, queued-print cancellation, dialog shortcut isolation, and repeated Help dismissal. Source contracts check modal-only scroll locking and the existing Help shell. Browser QA is still needed for layout, wheel scrolling, native Escape/focus, and printing.

Commit the regenerated `max-text-print.html` with your source changes. CI compares the committed file with a fresh `dist/index.html`, allowing differences in build time, Git revision, the corresponding source link and line endings.

No npm runtime package is currently required by the app. The dependency-update workflow remains in the repository so future pinned dependencies can be reviewed through Issues rather than updated automatically.

Browser/PDF regressions are in `tests/browser-print.cjs` and run in CI with pinned dev-only Playwright 1.66.1 and pdf-lib 1.17.1. Wrangler 4.177.0 is used to publish PR previews. None is a runtime dependency.

Releases are prepared and checked as downloadable HTML, ZIP, and SHA-256 files during PR validation. After the repository owner merges a new version into `main`, [the release workflow](docs/RELEASING.md) builds and tests that exact commit, then creates its version tag and publishes the GitHub Release. An open PR never publishes a tag or release.

## Dependencies

Max Text Print has no third-party runtime dependencies. It uses browser-native APIs and locally installed system fonts. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Contributing

Bug reports and feature proposals are welcome through GitHub Issues. See [CONTRIBUTING.md](CONTRIBUTING.md) for development guidance.

## License

Copyright © 2026 ttomohisa

Licensed under the [MIT License](LICENSE).

## Version and licensing

In Help, open **About this app** for the version, UTC build time, full app license and source address. This works even in a saved HTML file with no connection. **Copy version info** copies only public build details and excludes your text and filenames.
