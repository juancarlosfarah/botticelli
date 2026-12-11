# Botticelli website

The GitHub Pages site for Botticelli: one page of plain HTML, CSS and JavaScript, with no build step and no dependencies.

## Preview locally

From the repository root:

```bash
python3 -m http.server 8765 --directory site
```

Then open <http://localhost:8765/>. Any static file server works.

## Files

- `index.html`: the whole page. Sections are anchored: `#download`, `#quick-start`, `#concepts`, `#case-study`, `#unsigned` and `#cite`.
- `assets/style.css`: styles, in light and dark following `prefers-color-scheme`.
- `assets/download.js`: detects the visitor's operating system (and CPU on Chromium browsers), asks the GitHub API for the latest release and links the matching installers. It matches asset names with the patterns at the top of the file, so keep those in step with the release workflow. Without JavaScript, or when GitHub cannot be reached, the download buttons link to the Releases page.
- `assets/copy.js`: copy buttons for commands and citations.
- `assets/icon.png`: the app icon, resized from `resources/icon.png`.

## Checks and deployment

`.github/workflows/pages.yml` checks that every in-page link points to an existing `id` and that every local file the page references exists. It runs on pull requests that change `site/`, and on pushes to `main` it also deploys `site/` to GitHub Pages. It can be run by hand from the Actions tab.

Deployment needs Pages to be enabled once in the repository settings: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Privacy

The page loads nothing from other sites and sets no cookies. Its only network request goes to `https://api.github.com/repos/juancarlosfarah/botticelli/releases/latest`, and its Content Security Policy blocks any other.

## Paper citation

The paper that describes the QuIET model is under double-anonymized review, so the site does not name it, its authors or its venue. A `TODO(JCF)` comment in `index.html` marks where its citation goes once anonymity no longer applies. Another one marks the Zenodo DOI placeholders (`10.5281/zenodo.TBD`).
