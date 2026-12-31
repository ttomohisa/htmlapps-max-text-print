# Security and privacy

Max Text Print is designed to run entirely in the browser.

- Runtime network connections are blocked by Content Security Policy (`connect-src 'none'`).
- No analytics, telemetry, account, API, CDN, or remote font is used.
- Text and settings are saved in the current browser. If a write fails, a warning stays above the editor until **Retry** or a later autosave succeeds. You can still print. The warning is excluded from printouts.
- Printing is delegated to the browser/operating system through `window.print()`.
- The app does not silently send output to a printer and cannot bypass the native print dialog.

If the warning persists, copy any text you need from the editor before closing or reloading. Browsers may skip the confirmation prompt when you leave.

On a shared device, use **Clear** after printing. If that change cannot be saved, the previous text may remain in storage. Remove the site's data in the browser to erase saved text and settings.
