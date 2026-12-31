# Architecture

## Runtime

Max Text Print is a dependency-free single-page application whose editable source is `src/index.template.html`. The Windows build injects app metadata and the embedded-asset manifest, then writes the self-contained `dist/index.html` and the gzip self-extracting `dist/index.self-extract.html`.

## Text splitting

Before fitting, the input is converted into one or more page strings according to the selected mode:

- Keep on one page: the complete input stays together.
- Each line: trim both ends of each line, then use one page per non-empty line.
- Each character: every non-whitespace grapheme becomes one page. `Intl.Segmenter` is used when available, with Unicode code-point splitting as a fallback.

The app’s Print buttons allow up to 200 pages. Above this limit the page count and navigation remain available, but the DOM contains only the current preview sheet. The browser’s own print command can therefore output that sheet alone. The navigation bar only announces all-page printing for a valid multi-page job. Older saved selections of the removed blank-line mode are migrated to the single-page option.

## Fitting algorithm

Each generated page is measured independently in an off-screen measurement box using the same font family, weight, line height, letter spacing, wrapping rules, and safe-area dimensions as the visible paper. The app binary-searches from 0.5 to 1200 pt and rounds the result down to 0.5 pt. Padding of 0.2 em plus the outline width and 1 px reserves room for font overhang; scroll extents and four-sided DOM Range bounds must both fit. If the first line or vertical column still extends past its starting edge (for example, Japanese fallback fonts in Firefox), the measured shortfall is added to both block edges. The app rechecks scroll extents and all four bounds, and carries the same correction into preview and print. Final rounded and common sizes use their own measurements.

With vertical writing and a line height below 1, a glyph can paint beyond its measured range. The app adds half the difference from 1 em to each outer block edge during measurement, preview and print. This does not increase the gap between columns.

For a fixed orientation, every page receives its own maximum size by default. With common sizing enabled, the minimum of these maxima is used for all pages, and Auto compares the resulting common sizes. In Auto orientation, portrait and landscape are evaluated for the full page set and one shared orientation is selected for the whole print job. Mixed portrait/landscape output is intentionally not generated.

## Preview / print invariant

The app creates one `.paper` DOM element for each generated page.

- On screen, only the selected preview page is displayed and visually scaled to fit the preview stage. Previous/Next, arrow shortcuts, and a validated page-number jump share the same `showPage` path. The page field is transient, accepts integers from 1 to the current total on Go/Enter, and does not alter stored text/settings or the print subset.
- On print media, all generated `.paper` elements are displayed at unscaled selected-paper geometry in sequence.
- Each paper uses millimeter dimensions and the selected safe margin inside the paper itself.
- `@page` is set to the exact selected-paper dimensions in millimeters with zero browser page margin.
- Page breaks are inserted between generated papers. In print media the paper flow boxes reserve 1 CSS pixel in width and height to avoid accidental second sheets from print-engine rounding, while `@page` remains the exact selected size. Print also cancels the screen root minimum viewport height.

Using the same paper DOM elements for preview and printing keeps line wrapping and fitted sizes as consistent as the browser allows. For centered lines with letter spacing, the browser includes a trailing inter-character advance in line centering, shifting the visible ink by half the spacing. The shared text styling balances logical inline-start and inline-end padding by half the configured letter spacing; the same correction runs in off-screen fitting, on-screen preview, and printed pages, for both horizontal and vertical writing.

## Persistence

Text, language and print settings share the local storage key `max-text-print:v1`. If reading storage throws on startup, the editor opens with defaults. The app does not write a test value.

When a write fails, the current state stays in memory. A persistent alert appears above the editor and a `beforeunload` listener requests confirmation before leaving. Browsers can suppress that prompt. Editing, preview and printing continue, and print media hides the warning. **Retry** writes the latest state. A failed retry keeps focus on the button. A successful retry returns focus to the editor. Any successful save, including a later autosave, hides the warning and removes the listener.

On short mobile screens, showing or hiding the warning can move the focused editor behind the header or fixed Print bar. After the layout changes or focus moves between the editor and Retry, the app scrolls just enough to uncover the focused control.

## Interaction boundaries

Clear Undo belongs to the current clear operation. Starting text editing (including IME composition) invalidates it; both its operation identity and the empty editor/state are checked before restoring. Toast generations reject callbacks from expired or replaced toasts. Print-setting changes do not end Clear Undo, and editing text does not invalidate a settings-reset Undo. Page arrow shortcuts are suspended while a dialog is open.

## Printing

Valid custom margin input updates the same saved settings and fit calculation without requiring blur. Intermediate invalid values are left alone until change. When the committed value is already current, the handler skips an unnecessary refit so a click on Print can complete.

Text and print-setting changes invalidate an output revision and disable both Print buttons until the debounced fit completes. A Print request recomputes before checking validity, then captures that revision and a request token. At the final animation-frame handoff it rejects superseded requests, recomputes, and checks validity again. Preview navigation does not change the output revision, so printing still includes every page. `beforeprint` continues to refresh output for native browser shortcuts; Ctrl/Cmd+P is not intercepted.

`window.print()` opens the native browser/OS print dialog. The application does not bypass that dialog and does not implement its own PDF encoder. Users who need a PDF can select the browser or OS **Save as PDF** destination.

## Network

There are no third-party runtime dependencies. The generated application CSP blocks runtime connections with `connect-src 'none'`; external fonts, scripts, analytics, telemetry, and APIs are not used. The desktop GitHub link is an explicit navigation, not an application request.

## Brand assets

`assets/favicon.svg` is the canonical supplied artwork. The source template embeds the same SVG in the full-size header and favicon. The self-extracting loader inherits the readable HTML favicon; icon regression tests compare all source and generated copies.

## Root download

The standard build regenerates `max-text-print.html` byte-for-byte from the readable output. Explicit custom output builds leave the root download untouched. In CI, the interaction suite reads `HEAD:max-text-print.html` directly from Git so the build cannot mask a stale download. It compares the whole file with `dist/index.html` after normalizing line endings, the build timestamp and the revision in About and its source link.

## Writing and paper geometry

A central paper-size table supplies portrait dimensions for A3/A4/A5/Letter; landscape swaps the physical axes. Dynamic @page uses those exact dimensions. Automatic wrapping uses pre-wrap/anywhere; OFF uses pre/normal. Both preserve explicit line breaks. Vertical writing uses vertical-rl and text-orientation:mixed in measurement and output; paper orientation is unchanged. Physical horizontal/vertical alignment is mapped onto the corresponding inline/block axes.

The Help dialog uses a single top-right dismissal control plus Esc/backdrop, without a redundant footer Close action. A final About section displays the app version, the MIT license and the build timestamp in UTC from the readable HTML, also when opened through the self-extracting loader. Viewing the license does not require a connection. PDF saving remains a plain textual hint without a generic information icon.

The preprint summary describes the entire job, not only the preview page. It discloses browser/OS control limits and shows conditional edge and background warnings. On narrow screens the checklist is collapsed by default, but both warning boxes remain visible independently of its disclosure state.

## Responsive workflow

Desktop retains the side-by-side editor/settings and paper preview. At 980px and below, mobile starts with an 88px vertically resizable text box and uses one continuous flow: text editor, a single page-splitting select, collapsible paper/text settings, paper preview, page navigation, and a fixed Print action. Both split controls share the same persisted state; changing one updates the other. A compact settings summary reflects paper size, selected orientation setting, and safe margin. Its mobile disclosure presents Paper and Text groups first; Layout/Colors and wrapping/common-size/advanced settings are kept behind a second optional disclosure. Desktop shows all groups without the extra disclosure. The Bold control is a full-row label on mobile. The fixed Print action hides when the visual viewport shrinks by more than 140 px during editing, not simply on focus. The desktop subtitle, local-processing label and footer are omitted at this breakpoint. This responsive layout changes the presentation only; fit calculations, page DOM, native printing, page limits, settings persistence, and Undo keep the same implementation.
