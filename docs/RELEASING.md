# Releases / リリース

## Release policy

The repository owner merges reviewed PRs. No tag or GitHub Release is created while the PR is open.

When a new version is merged into **main**, the **Deploy standalone app to GitHub Pages** workflow invokes the shared **Publish GitHub Release** pipeline:

1. Reads the stable SemVer from `app.config.json` and checks the matching section in `CHANGELOG.md`.
2. Verifies the current main commit and version. A published Release at that exact commit is reused; an existing tag at another commit requires a version bump.
3. Builds both standalone HTML variants from the *exact main commit*, runs `scripts/check-repository.ps1` and Chromium/PDF tests, and creates a verified versioned release ZIP and checksums.
4. Creates `v<version>` as a lightweight tag at that commit only after those checks pass. Existing tags are never moved or replaced.
5. Publishes a GitHub Release named **Max Text Print v<version>** with the four downloadable assets.
6. If Pages is configured, downloads the published assets, verifies their checksums, ZIP provenance and self-extract payload, and deploys those exact HTML bytes. Pages and Release therefore identify the same commit and build time.

For v1.2.6, the expected downloads are:

- `htmlapps-max-text-print-v1.2.6.html` — readable standalone HTML.
- `htmlapps-max-text-print-v1.2.6.self-extract.html` — compressed, self-extracting standalone HTML.
- `htmlapps-max-text-print-v1.2.6.zip` — HTML variants, bilingual documentation, manifests, licenses, and build provenance.
- `SHA256SUMS.txt` — SHA-256 checksums for the three files above.

The source release version, tag, release title, and download names are derived from the config. New versions require a version bump and a changelog entry before merging.

## Recovery and safeguards

- A PR validation run generates a **release-candidate** artifact for review but does **not** create a tag or a public Release.
- A published Release for the current main commit is never rebuilt or replaced. A Pages-only retry uses the original assets. An existing tag pointing to a different commit, or a version older than the latest Release, stops publication.
- If the tag exists but the Release does not (for example after a failed upload), rerunning the workflow for the **same commit** resumes publication. It refuses to reuse a tag that points to another commit.
- To retry, open the failed publication run in **Actions** and choose **Re-run failed jobs** or **Re-run all jobs**. The build artifact and Pages uploads are named per attempt; a publish-only retry obtains the successful build artifact. Manual publication is allowed only on the current `main`.
- Only confirmed disabled Pages is skipped. API, permission or service errors fail the job; Pages must use GitHub Actions as its source.
- GitHub Actions must permit `GITHUB_TOKEN` to write repository contents, and no repository ruleset may forbid creation of the version tag.
- Both app variants remain local-only at runtime. CI validates generated HTML and Chromium/PDF output, not native Android/iOS print dialogs.

## 日本語

リリース用の変更も通常のPRでレビューし、**マージはリポジトリ所有者が行います**。マージ後に `main` 上でチェックがすべて成功した場合だけ、バージョンのタグとGitHub Releaseを公開します。

PRのチェックでは配布候補ファイルのみ生成し、タグやReleaseは作成しません。マージ後は公開済みReleaseのチェックサム・ZIP・生成情報を検証し、同じHTMLをPagesへ配置します。再実行時は公開済みの配布物を再利用し、既存タグが異なるコミットを指している場合はバージョンを上げるまで停止します。途中で失敗した場合は現在のmainのActionsを再試行してください。Pagesの設定が明確に無効なときだけ配置をスキップし、APIエラーは失敗として扱います。

ネイティブのAndroid・iOS印刷画面はCIでは検証できないため、必要に応じて実機で最終確認してください。
