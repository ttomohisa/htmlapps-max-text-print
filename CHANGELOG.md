# Changelog

## 1.2.6 - 2027-01-02

### English

- Warn when pasted text would exceed the input limit instead of silently losing text.
- Prevent changes in a second tab from restoring text cleared in the first tab.
- Improve text fitting for complex scripts, preserve full-page backgrounds, and make large print jobs more responsive.
- If the current print job cannot be generated, the browser print shortcut no longer silently prints only the preview page.
- Keep keyboard-focused controls visible above the mobile Print bar.
- Distinguish Pages setup from API errors and make workflow artifacts safe to retry.
- Update the development-only Playwright to 1.66.1 and Wrangler to 4.177.0. The app still has no runtime package dependencies.

### 日本語

- 入力上限を超える貼り付けで文字が黙って欠けないよう、警告を表示します。
- 別タブの設定変更で、消去済みの文字が復活する問題を修正しました。
- アラビア語などの文字の欠け、背景色の端に残る白線、大量ページ印刷時の待ち時間を改善しました。
- 印刷できない状態でブラウザの印刷機能を使っても、プレビュー中の1枚だけが黙って印刷されないようにしました。
- スマホでTabキーで移動した操作項目が固定印刷ボタンに隠れないようにしました。
- GitHub Pagesの設定未完了とAPIエラーを区別し、Actionsを再実行できるようにしました。
- 開発・公開検証用のPlaywrightとWranglerを更新しました。アプリ本体の依存パッケージは引き続きありません。

## 1.2.5 - 2026-12-31

### English

- Enlarge the Retry button and explain how to keep a copy of your text when autosave fails.
- Keep the focused editor and Retry button visible above the Print bar on short screens.
- Add regression tests for failed saves and recovery. CI now checks the committed HTML download against a fresh build.

### 日本語

- 保存に失敗したときの「再試行」ボタンを押しやすくし、入力欄から文字をコピーする方法を案内するようにしました。
- 画面の高さが限られるときに、入力中の欄や「再試行」が固定の印刷ボタンに隠れる問題を修正しました。
- 保存失敗と復旧の回帰テストを追加しました。配布用HTMLの更新漏れもCIで検出します。

## 1.2.4 - 2026-12-27

- If the browser cannot save text and print settings, a warning stays visible. Retry or copy the text before closing the page. The warning is excluded from printouts.

## 1.2.3 - 2026-12-27

### English

- The main landmark now starts with the introduction and, on desktop, the local processing notice. The print layout is unchanged.

### 日本語

- 読み上げでメイン領域に移ると、冒頭の説明とPCの「完全ローカル処理」も順に読めるようにしました。印刷レイアウトは変わりません。

## 1.2.2 - 2026-12-26

### English

- Keep Print and its focus outline visible below the header when tabbing through settings.

- Place the version and app license in the desktop footer. Make version details, source and the license available offline in Help on phones and desktops.
- Add a version-only copy action with a manual fallback when clipboard access is denied.

### 日本語

- キーボードで設定から「印刷する」に移ったとき、ボタンとフォーカス枠がヘッダーに隠れる不具合を修正しました。
- PCのフッターとヘルプでバージョンとライセンスを確認できます。スマホでもヘルプで参照でき、バージョン情報をコピーできます。

## 1.2.1 - 2026-12-15

### English

- Simplify the header and place the version, MIT license and UTC build time at the end of Help. Keep the footer and local-processing label on desktop only.
- Update the preview and native print layout as soon as a valid custom margin is entered. The first Print click after the preview updates now opens the dialog.
- Fix a Firefox issue that could leave Japanese text such as “本日休業” at 0.5 pt and disable printing.
- Fix clipped strokes in vertical text at line heights below 1.0, such as “本日休業” in a monospaced font.
- Hide “Print all … pages” when the job exceeds 200 pages or a page does not fit.
- Include the screenshots and local guides linked from both READMEs in the release ZIP.

### 日本語

- ヘッダーを整理し、「使い方と注意事項」の末尾にバージョン・MITライセンス・生成日時（UTC）を表示。スマホではフッターと「完全ローカル処理」を非表示にしました。
- 余白の指定後、入力欄から移動する前に印刷すると古い値が使われたり、最初の「印刷する」が効かなかったりする不具合を修正しました。
- 一部のFirefox環境で「本日休業」などの日本語を入力すると、文字サイズが0.5 ptのままになり印刷できない問題を修正しました。
- 縦書きで行間を1.0未満にすると、等幅の「本日休業」などで文字の端が欠ける問題を修正しました。
- 200ページを超えたときや文字が用紙に収まらないときは、「○ページをまとめて印刷します」と表示しないようにしました。
- 配布ZIPに日英READMEから参照する画像と説明書を同梱しました。

## 1.2.0 - 2026-11-05

- Add post-merge release automation with version-tag creation, GitHub Release, downloadable standalone HTML and ZIP assets, and SHA-256 checksums; PRs validate release packages without publishing them.

- Correct visible text centering with nonzero letter spacing, including horizontal and vertical writing. Match the fit measurement, print preview, and PDF output.

- Start mobile text entry at 88px height, with vertical resizing, to show the print preview sooner.
- Retire blank-line splitting from the UI, mapping saved selections to single-page mode.
- Prevent an extra print sheet with a 1px print-only paper sizing tolerance and no viewport minimum height.
- Test the reported one-page A4 monospace/line-height 1.29/letter-spacing 0.20 em configuration in Chromium PDF output.

- Reduce Japanese and English Help to three practical steps plus essential printing, storage, and privacy notes.
- Validate persisted state on startup to recover from malformed or outdated browser settings without breaking the editor.
- Localize accessible custom-margin labels, increase compact header tap targets, and show vertical-writing guidance only when that mode is selected.

- Replace the smartphone four-tab layout with one editor-to-preview flow and a single fixed Print action.
- Collapse print settings behind a compact paper/orientation/margin summary on mobile; keep all original controls and reset/Undo behaviors.
- Use a mobile page-splitting select synchronized with desktop presets and persisted settings.
- Put the paper preview before the optional preprint checklist on mobile, while keeping edge/background warnings visible.
- Simplify smartphone labels and remove the local-processing badge and version chip from the compact header. Keep desktop behavior and privacy guarantees unchanged.
- スマホ版の入力・プレビュー・印刷を1画面に整理。設定の開閉、ページ分割切替、注意表示を改善し、既存の印刷・保存・Undoは維持。
- Group mobile settings into Paper and Text, with layout, colors, and advanced controls behind an optional disclosure; keep desktop controls unchanged.
- Remove the duplicate footer Help close control, remove the unclear information icon before the PDF hint, and make the Bold row easier to tap.


## 1.1.0 - 2026-10-25

- Add automatic-wrapping ON/OFF and optional common maximum font size across all pages.
- Add A3, A5, Letter and genuine vertical Japanese writing, separate from paper orientation.
- Show a localized preprint summary and settings-dependent edge/background warnings without another confirmation dialog.
- Label line-height and letter-spacing sliders for assistive technology; remove the redundant Help dismissal sentence in both languages while preserving controls.
- Preserve A4, Auto orientation, horizontal writing, wrapping ON and independent-size defaults; include new settings in persistence and reset Undo.
- 自動折り返し・全ページサイズ統一・用紙追加・縦書き・印刷前確認・読み上げ名を追加。既存の分割・保存・Undoを維持。


- Clarify Japanese and English help by removing internal layout, implementation, and audit commentary while preserving usage guidance and cautions.

## 1.0.4 - 2026-10-11

- Stop background page scrolling only while Help is modal, preserving the existing scrollable Help, close controls, and print layout.
- ヘルプのモーダル表示中だけ背後のスクロールを停止し、ヘルプ内のスクロール・閉じる操作・印刷レイアウトを維持。
- Add source contracts for modal-only root/body locking, the existing Help shell, and the local-processing shield; cover repeated close-button/backdrop use in both languages.
- 日英のヘルプ・仕様・使い方を更新。実際のスクロール、Esc、フォーカス、印刷の確認には別途ブラウザ検証が必要。

## 1.0.3 - 2026-10-10

- Replace the app icon with the supplied artwork in the canonical SVG, full-size header, and embedded favicon.
- Regenerate release HTML and the Browser Kitty root alias; verify icon and compressed-payload parity.
- Keep the root download alias synchronized automatically during standard builds.

## 1.0.2 - 2026-10-09

- Normalize brand icon backgrounds to #16624f with exact 25% corner radii across SVG assets, header icons, and embedded favicons, preserving existing artwork.
- Add focused brand representation regression checks.

## 1.0.1 - 2026-10-07

- Standardize the language button to EN / JA, with target-language labels and tooltips in the current UI language.
- Keep the Help tooltip synchronized with its localized accessible name.

- Add direct preview navigation with a localized page-number field, Go action, and Enter support.
- Validate page jumps on commit without clamping intermediate input; preserve all-page printing.
- Disable Print during pending fitting, reject invalid current output, and cancel queued requests after text or print-setting changes.
- Recheck fitted output at the final native-print handoff and prevent duplicate queued print requests.

- End Clear Undo when new typing, pasting, or IME composition starts, preserving newer saved text.
- Reject expired/replaced Undo actions and earlier Clear callbacks after repeated clears.
- Keep preview arrow shortcuts inactive while Help or another dialog is open.
- Add bilingual interaction regressions for source, root download, and both standalone variants.

## 1.0.0 - 2026-08-31

- Initial public release of Max Text Print.
- Added automatic maximum-size text fitting for A4 with portrait, landscape, and automatic orientation.
- Added page splitting modes for one page, blank-line blocks, one line per page, and one character per page.
- Added independent fitting for every generated page, paged preview controls, keyboard navigation, and one-job multi-page printing.
- Added 10 mm / 5 mm / 0 mm / custom margins, local system font choices, bold, alignment, colors, line height, letter spacing, and outline controls.
- Added locally persisted text and print settings, reset-to-default actions with Undo, Japanese/English UI, mobile bottom navigation, and help.
- Added a 200-page safety limit and grapheme-aware character splitting where `Intl.Segmenter` is available.
- Added standalone and gzip self-extracting HTML builds with runtime network access blocked by CSP.
