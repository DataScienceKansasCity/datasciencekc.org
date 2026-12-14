# Data Science Kansas City Website - Architecture

Technical documentation for the Data Science Kansas City website (datasciencekc.org), built with Hugo.

## 🛠️ Technology Stack

- **Hugo** (extended) - static site generator
- **Blowfish** - theme, pinned as a git submodule
- **Markdown** - content authoring
- **Playwright** - end-to-end tests

Build tool versions (Hugo, Dart Sass) are single-sourced in [`versions.env`](versions.env): both GitHub workflows and the Netlify preview build read from it, and Renovate opens PRs to keep it current.

## 📁 Project Structure

```
datasciencekc.org/
├── .github/workflows/  # GitHub Actions: Pages deploy (hugo.yaml), e2e + pre-commit (e2e.yml)
├── archetypes/         # Templates for `hugo new`
├── assets/             # Pipeline-processed assets (custom CSS)
├── config/_default/    # Hugo configuration (see Configuration below)
├── content/            # Pages and posts (Markdown)
├── layouts/            # Project template overrides for the theme
├── scripts/            # Build helpers (Netlify preview build)
├── static/             # Pass-through static assets (images, etc.)
├── tests/              # Playwright e2e specs
├── themes/blowfish/    # Theme (git submodule, pinned)
├── netlify.toml        # PR preview deploy config
├── package.json        # Root npm project (Playwright devDependency, scripts)
├── serve-local.sh      # Local dev server
└── versions.env        # Pinned Hugo / Dart Sass versions
```

## 🚀 Getting Started

### Prerequisites

- [Hugo extended](https://gohugo.io/installation/) - the version used by CI is pinned in `versions.env`
- [Git](https://git-scm.com/)
- Node.js - for the e2e tests

### Setup

1. **Clone the repository** (the theme is a submodule):

   ```bash
   git clone https://github.com/DataScienceKansasCity/datasciencekc.org.git
   cd datasciencekc.org
   git submodule update --init themes/blowfish
   ```

2. **Run the development server**:

   ```bash
   ./serve-local.sh
   ```

   This runs `hugo server` with drafts enabled at `http://localhost:1313`. `HOST`, `PORT`, and `BASE_URL` environment variables override the bind address and base URL; extra flags pass through (`./serve-local.sh --disableFastRender`). `npm run dev` does the same.

3. **View the site** at `http://localhost:1313`

### Tests

```bash
npm ci
npx playwright install chromium
npm run test:e2e
```

Specs live in `tests/e2e/`; the e2e workflow runs them (plus the pre-commit hooks) on pull requests.

## 📝 Content Management

### Adding New Pages

1. Create a new markdown file in the `content/` directory
2. Add front matter at the top of the file:

   ```markdown
   ---
   title: "Page Title"
   description: "Page description for SEO"
   date: 2025-01-01
   ---
   ```

3. Add your content below the front matter

### Updating the Homepage

Edit `content/_index.md` to modify the homepage content. The file uses standard markdown with Hugo shortcodes for special features like YouTube embeds.

### Adding Images

1. Place images in the `static/` directory
2. Reference them in markdown using relative paths:

   ```markdown
   ![Alt text](/path/to/image.jpg)
   ```

## 🎨 Customization

### Themes

The site uses the [Blowfish](https://blowfish.page/) theme, pinned as a git
submodule under `themes/blowfish/`. Site-specific customizations live in the
project's `layouts/` directory, which takes precedence over theme templates.

Note: the home `<title>` element stays the site title for now. Blowfish
hardcodes it (upstream `main` does too), and the front-matter title feeds
`og:title` / `twitter:title` instead. A longer home `<title>` is deferred to
upstream support for a page-level SEO title (open issue #3172 direction;
upstream already honors `seoTitle` on subpages). The site-wide RSS feed
title inherits the longer front-matter title in the meantime ("…on Data
Science Kansas City") — accepted as not important.

### Styling

- Custom CSS lives in `assets/css/custom.css`; Blowfish picks it up through the asset pipeline (`resources.Get "css/custom.css"`) and inlines it in the head.
- Theme behavior (color scheme, appearance, search, etc.) is controlled by `config/_default/params.toml` - prefer theme params over custom CSS.

## 🔧 Configuration

Hugo configuration lives in `config/_default/`:

- `hugo.toml` - site identity (`title`, `baseURL`), theme, Google Analytics, sitemap and output settings
- `params.toml` - Blowfish theme parameters
- `menus.en.toml` - site navigation
- `markup.toml` - Markdown/goldmark settings
- `languages.en.toml` - language settings

## 🚀 Deployment

### Production

Pushing to `main` triggers `.github/workflows/hugo.yaml`, which builds with the pinned Hugo version and deploys to GitHub Pages. The site is served at **https://datasciencekc.org**.

### Pull request previews

Netlify builds a preview deploy for every PR (`netlify.toml` → `scripts/netlify-build.sh`). Previews run with `HUGO_ENVIRONMENT=preview`, which excludes Google Analytics and serves a noindex `robots.txt`.

### Manual fallback

`hugo --minify` and serve or deploy the contents of `public/`.

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
