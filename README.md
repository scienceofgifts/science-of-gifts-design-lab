# Science of Gifts editorial reference

Open preview/index.html after extraction. It links to the four redesigned pages as static HTML. Run a local static server from the extracted directory for browser features that depend on an HTTP origin. Jekyll, Ruby and Liquid are unnecessary for the preview. The original Markdown, scoped Liquid and CSS references are in jekyll-reference/. Rendered legacy snapshots are in legacy-reference/. The package omits live commerce, form submission and sitewide search for standalone use. External retailer and site links stay external. Local fonts use system fallbacks when the existing Google Fonts stylesheet is unavailable.

In AI Studio Build mode provide AI-STUDIO-PROMPT.md and the contents of preview/ and screenshots/ as design context using the import options available in your account. If using a repository, import the extracted package into an isolated repository you control. Start modifications from preview/index.html and keep jekyll-reference/ read-only. No repository was created for this package.

The redesigned screenshots show desktop and mobile. See screenshots/SOURCES.md for whether each historical comparison is a live capture or a saved legacy build. The legacy build omits unavailable original font files and uses its fallback font stack.

## Run the preview

With Node.js installed, run npm run dev and open http://localhost:5173. The server serves only preview/. It uses no npm dependencies, Jekyll, credentials, commerce or deployment integration. For AI Studio, select Build > Add files (+) > Import from GitHub and choose this private design lab. Use AI-STUDIO-PROMPT.md as the editing brief.
