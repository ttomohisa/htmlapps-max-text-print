# Printing behavior and limitations

## Check the print dialog

Select **Print** in the app. The browser or operating system opens its print dialog with all generated pages in order, even if you were previewing only one of them.

1. Select the printer or a PDF destination such as **Save as PDF**, if available. The app does not generate its own PDF.
2. Match the paper size and orientation shown in the app. **Auto** chooses one orientation for the whole job, so check the result rather than assuming portrait.
3. If the controls are available, use **100%** scale and turn off headers and footers. If the text looks smaller than expected, check for extra margins or a setting that shrinks pages to fit the printer.
4. Check the page count and the edges of the text. If a background color is missing, enable **Background graphics** or the equivalent option.

## What the margin means

The app requests the chosen paper size with zero CSS page margin. It reserves the selected margin **inside** the sheet when fitting the text. The presets are 10 mm (default), 5 mm and 0 mm. Custom values range from 0 to 40 mm.

For example, A4 portrait is 210 × 297 mm. A 10 mm margin on each side leaves a 190 × 277 mm area for layout. The visible ink will not necessarily start 10 mm from the edge: alignment, letter shapes and clearance for strokes can leave extra space. Setting the app margin to 0 mm cannot override a printer's non-printable area. If the edges are clipped, increase the app margin and preview again.

A3 is 297 × 420 mm, A5 is 148 × 210 mm and Letter is 215.9 × 279.4 mm. Landscape swaps the dimensions. Browser, OS and driver settings can change the physical output.

## Page splitting and text size

- **Keep on one page** preserves manual line breaks. With automatic wrapping off, a long line shrinks to fit rather than wrapping.
- **Each line** uses one page per non-empty line, trimming leading and trailing whitespace.
- **Each character** skips whitespace and groups graphemes when `Intl.Segmenter` is available. Otherwise, it splits by Unicode code point.

For more than **200 pages**, split the input into batches. The app disables **Print** but still lets you preview individual pages. The browser’s print shortcut (Ctrl+P or Cmd+P) remains available, but the generated print preview shows the reason when the app cannot print. It does not silently print only the selected page. The same applies to invalid or over-limit input.

Each page gets its own maximum size by default. Common sizing uses the smallest of those maxima so every page fits. Auto orientation compares portrait and landscape using the selected sizing rule.

Vertical writing uses right-to-left columns and mixed orientation for Latin text. It is independent of the paper orientation. Preview and print use the same page elements and styles, but local fonts can change line breaks and fitted sizes across devices. Tight line spacing can make neighboring lines or columns touch. Increase **Line height** under **Advanced settings** and check the result in the print dialog.
