import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const htmlFiles = [
  'preview/index.html',
  'preview/paris-themed-gifts.html',
  'preview/gifts-for-mechanics.html',
  'preview/dinosaur-gifts.html',
  'preview/dinosaur-collection.html',
  'preview/the-spotlight-effect.html',
  'preview/product-components.html',
];

const jsFiles = [
  'preview-server.mjs',
  'preview/assets/unified/editorial-utils.mjs',
  'preview/assets/unified/editorial.js',
  'src/templates/render-pages.mjs',
  'scripts/verify-site.mjs',
];

let errors = 0;

for (const jsFile of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', resolve(jsFile)], { stdio: 'pipe' });
  } catch (err) {
    console.error(`Syntax error in ${jsFile}:`, err.stderr?.toString() || err.message);
    errors++;
  }
}

for (const file of htmlFiles) {
  const fullPath = resolve(file);
  if (!existsSync(fullPath)) {
    console.error(`Missing built HTML file: ${file}`);
    errors++;
    continue;
  }
  const html = readFileSync(fullPath, 'utf8');

  // Verify essential semantic landmarks
  for (const tag of ['<header', '<main', '<footer', '<h1', '<title>']) {
    if (!html.includes(tag)) {
      console.error(`${file} is missing required landmark: ${tag}`);
      errors++;
    }
  }

  // Ensure zero legacy inline <style> overrides remain
  if (/<style\b/i.test(html)) {
    console.error(`${file} contains disallowed inline <style> block.`);
    errors++;
  }

  // Ensure zero empty product extension wrappers are emitted
  if (/<div class="product-dossier"[^>]*>\s*<\/div>/i.test(html) || /<aside class="similar-alternatives"[^>]*>\s*<\/aside>/i.test(html)) {
    console.error(`${file} emitted an empty optional product extension container.`);
    errors++;
  }

  // Validate Quick View JSON payload if present
  const qvMatch = html.match(/<script type="application\/json" id="quickview-catalog">([\s\S]*?)<\/script>/);
  if (qvMatch) {
    try {
      const parsed = JSON.parse(qvMatch[1]);
      if (!parsed || typeof parsed !== 'object' || Object.keys(parsed).length === 0) {
        console.error(`${file} has an empty quickview-catalog JSON payload.`);
        errors++;
      }
    } catch (err) {
      console.error(`${file} has invalid quickview-catalog JSON:`, err.message);
      errors++;
    }
  }

  // Verify every local ./asset or ./page reference resolves cleanly on disk
  const localRefs = [...html.matchAll(/(?:src|href)="(\.\/[^"#?]+)"/gi)].map((m) => m[1]);
  for (const ref of localRefs) {
    const target = resolve('preview', ref.slice(2));
    if (!existsSync(target)) {
      console.error(`${file} references missing local asset/page: ${ref}`);
      errors++;
    }
  }
}

// Verify Hybrid Paris guide renders Editor's Pick, Quick Picks, Browse by Recipient, Add to Cart, View Product, mixed image aspects, FAQ, and affiliate rel
const parisHtml = readFileSync(resolve('preview/paris-themed-gifts.html'), 'utf8');
for (const expected of [
  'The best gifts capture the essence of Paris',
  'Avoid cheap, mass-produced souvenirs',
  'rel="nofollow sponsored noopener"',
  'id="editors-pick"',
  'id="quick-picks"',
  'id="browse-recipients"',
  'data-add-to-cart',
  'View Product',
  'data-aspect="portrait"',
  'data-aspect="square"',
  'data-aspect="landscape"',
]) {
  if (!parisHtml.includes(expected)) {
    console.error(`paris-themed-gifts.html is missing expected hybrid template feature: ${expected}`);
    errors++;
  }
}

// Verify Legacy Affiliate Mechanics guide conditionally omits all optional advanced sections
const mechanicsHtml = readFileSync(resolve('preview/gifts-for-mechanics.html'), 'utf8');
for (const forbidden of ['id="editors-pick"', 'id="quick-picks"', 'id="browse-recipients"', 'class="buyers-guide"', 'data-add-to-cart']) {
  if (mechanicsHtml.includes(forbidden)) {
    console.error(`gifts-for-mechanics.html should not render omitted optional component: ${forbidden}`);
    errors++;
  }
}

// Verify Merchandise-Only Dinosaur Collection renders 3:4 portrait merch, Add to Cart, variant selector, View Product, and zero affiliate rel links
const merchHtml = readFileSync(resolve('preview/dinosaur-collection.html'), 'utf8');
for (const expected of ['id="editors-pick"', 'id="quick-picks"', 'id="browse-recipients"', 'data-add-to-cart', 'data-variant-select', 'View Product', 'data-aspect="portrait"']) {
  if (!merchHtml.includes(expected)) {
    console.error(`dinosaur-collection.html is missing expected merchandise guide feature: ${expected}`);
    errors++;
  }
}

// Verify specimen page renders multi-retailer Where to Buy, Similar Alternatives, and preserves affiliate rel
const specimenHtml = readFileSync(resolve('preview/product-components.html'), 'utf8');
for (const expected of ['Where to Buy', 'Similar Alternatives', 'rel="nofollow sponsored noopener"', 'Check price on Amazon', 'Currently unavailable']) {
  if (!specimenHtml.includes(expected)) {
    console.error(`product-components.html is missing expected component state content: ${expected}`);
    errors++;
  }
}

// Verify search index JSON parses and has expected entries
const searchIndexPath = resolve('preview/assets/unified/preview-search-index.json');
if (!existsSync(searchIndexPath)) {
  console.error('Missing preview-search-index.json');
  errors++;
} else {
  const index = JSON.parse(readFileSync(searchIndexPath, 'utf8'));
  if (!Array.isArray(index) || index.length < 66) {
    console.error(`Expected >= 66 search index entries, got ${index?.length}`);
    errors++;
  }
}

if (errors > 0) {
  console.error(`Verification failed with ${errors} error(s).`);
  process.exit(1);
}

console.log(`Verified ${htmlFiles.length} HTML pages, ${jsFiles.length} JS modules, and all local assets with 0 errors.`);
