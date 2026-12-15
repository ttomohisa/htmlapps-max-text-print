# Offline verification

1. From a source checkout, run `build-standalone.bat` on Windows. Open the browser's Network panel, disable networking and load `dist/index.html` directly with `file://`. Use a fresh browser profile so earlier print settings do not affect the checks.
2. With an empty editor, check that Print is disabled. Enter `受付`, `会場入口` and `出口` on separate lines. With the defaults (A4, Auto, 10 mm) they share one preview page.
3. Select **Each line** and check for three pages. Insert an empty line and check that the count remains three. Use the arrows and page number + **Go** or Enter to move between pages. With focus outside the fields and Help closed, try the Left/Right keys too.
4. Choose **Each character**. The same text makes eight pages, ignoring whitespace. Return to **Each line**.
5. Switch between Japanese and English without reloading. Open **?** in both languages, scroll to the end and expand **About this app**. Check the version, UTC build time and full MIT license. Close with Esc, the top-right button and a click outside, reopening between checks.
6. Check the desktop side-by-side layout and the narrow phone layout. On a phone, use the split selector, expand **Paper and text settings**, and check the bottom Print button. The desktop footer and local-processing label should be hidden, but Help must remain available.
7. Change orientation, margins, typeface and advanced settings. Check that the preview updates. Verify the edge warning at 0 mm and the background warning for a non-white background even when **Before printing** is closed. Check both settings resets and their Undo actions.
8. Restore A4, Auto, 10 mm and **Each line**. Turn off automatic wrapping to keep each sign on one line. Preview page 2, then choose **Print**. Where supported, match paper and orientation, use 100% scale and disable headers and footers. Check for three pages in the original order, with no app controls or extra blank pages. Use a local PDF destination if available, or cancel after inspecting the preview.
9. Select **Custom** and enter 35 mm. Leave focus in that field and confirm the preview summary updates. Check the browser's print preview using its keyboard shortcut, then cancel. Edit the margin again, wait for the preview and confirm that the first click on **Print** opens the dialog with the new margin.
10. Check that the app made no network requests. Repeat with `dist/index.self-extract.html` in a browser with `DecompressionStream` support. The two variants from the same build should show the same app information and print the same pages.

Opening the desktop GitHub link is a separate, user-initiated navigation. The operating system may independently contact printer services. Neither is needed to edit text or check page layout offline.
