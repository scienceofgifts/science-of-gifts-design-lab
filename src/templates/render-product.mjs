/* ==========================================================================
 * Science of Gifts — Reusable Editorial Product Page Renderer
 * Generates original Science of Gifts merchandise product pages from JSON
 * data into /preview/products/<slug>/index.html while copying studio assets.
 * ========================================================================== */

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { formatProductPrice } from '../../preview/assets/unified/product-utils.mjs';

const ICONS = {
  search: '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>',
  heart: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/></svg>',
  bookmark: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
  menu: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  close: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m18 6-12 12M6 6l12 12"/></svg>',
  external: '<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>',
  arrowRight: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
  chevronLeft: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
  chevronRight: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
  expand: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/></svg>',
  bag: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4ZM3 6h18M16 10a4 4 0 0 1-8 0"/></svg>',
};

const SHARED_NAV_ROOT = [
  { key: 'home', label: 'Editions', href: '/index.html' },
  { key: 'discovery-men', label: 'For Men', href: '/discovery/men' },
  { key: 'discovery-women', label: 'For Women', href: '/discovery/women' },
  { key: 'paris', label: 'Paris Guide', href: '/paris-themed-gifts.html' },
  { key: 'mechanics', label: 'Mechanics', href: '/gifts-for-mechanics.html' },
  { key: 'dinosaurs', label: 'Dinosaurs', href: '/dinosaur-gifts.html' },
  { key: 'stories', label: 'Stories', href: '/the-spotlight-effect.html' },
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, '&quot;');
}

function copyStudioAssets(product) {
  const assetPairs = [];
  for (const item of product.gallery || []) {
    if (item.sourceFile && item.src?.startsWith('/assets/')) {
      assetPairs.push({ sourceFile: item.sourceFile, targetRel: item.src.slice(1) });
    }
  }
  for (const rel of product.relatedProducts || []) {
    if (rel.sourceFile && rel.imageSrc?.startsWith('/assets/')) {
      assetPairs.push({ sourceFile: rel.sourceFile, targetRel: rel.imageSrc.slice(1) });
    }
  }

  for (const pair of assetPairs) {
    const srcPath = resolve(pair.sourceFile);
    const dstPath = resolve('preview', pair.targetRel);
    if (!existsSync(srcPath)) {
      throw new Error(`Missing studio product source image: ${pair.sourceFile}`);
    }
    mkdirSync(dirname(dstPath), { recursive: true });
    copyFileSync(srcPath, dstPath);
  }
}

function renderSizeTable(sizes, { showPriceCol = false } = {}) {
  const rowsHtml = sizes
    .map(
      (s) => `<tr>
            <td>${escapeHtml(s.code)}</td>
            <td data-inch-val="${escapeAttr(s.chestIn)}">${escapeHtml(s.chestIn)}&quot;</td>
            <td data-inch-val="${escapeAttr(s.lengthIn)}">${escapeHtml(s.lengthIn)}&quot;</td>
            <td data-inch-val="${escapeAttr(s.sleeveIn)}">${escapeHtml(s.sleeveIn)}&quot;</td>
            ${showPriceCol ? `<td>${escapeHtml(formatProductPrice(s.price))}</td>` : ''}
          </tr>`,
    )
    .join('\n          ');

  return `<div class="pdp-size-table-wrap">
        <table class="pdp-size-table">
          <thead>
            <tr>
              <th scope="col">Size</th>
              <th scope="col">Chest Width</th>
              <th scope="col">Body Length</th>
              <th scope="col">Sleeve</th>
              ${showPriceCol ? '<th scope="col">Price</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>`;
}

function renderProductHeader() {
  const navLinks = SHARED_NAV_ROOT.map(
    (item) => `<a href="${escapeAttr(item.href)}">${escapeHtml(item.label)}</a>`,
  ).join('\n          ');

  return `<a class="skip-link" href="#main-content">Skip to content</a>
<header class="site-header" id="site-header" data-scrolled="false">
  <div class="site-header-inner">
    <a class="site-brand" href="/index.html" aria-label="Science of Gifts home">
      <img class="site-brand-logo" src="/assets/unified/logo.png" alt="Science of Gifts" loading="eager" />
    </a>
    <nav class="site-nav" aria-label="Primary navigation">
      ${navLinks}
    </nav>
    <div class="site-tools">
      <button type="button" class="icon-btn" data-open="search" aria-label="Search guides and stories">
        ${ICONS.search}
      </button>
      <button type="button" class="icon-btn" data-open="saved" aria-label="Saved gifts (0)">
        ${ICONS.heart}
        <span class="saved-label">Saved</span>
        <span class="saved-count" data-saved-count data-empty="true">(0)</span>
      </button>
      <button type="button" class="icon-btn" data-open-cart aria-label="Shopping bag (0)">
        ${ICONS.bag}
        <span class="saved-label">Bag</span>
        <span class="saved-count" data-cart-count data-empty="true">(0)</span>
      </button>
      <button type="button" class="icon-btn mobile-only" data-open="menu" aria-label="Open menu">
        ${ICONS.menu}
      </button>
    </div>
  </div>
</header>`;
}

function renderProductFooter() {
  return `<footer class="site-footer">
  <div class="footer-grid">
    <div>
      <h3>Editorial Gift Discovery</h3>
      <a class="footer-brand" href="/index.html">Science of Gifts</a>
      <p class="footer-description">An editorial gift publication and discovery platform combining behavioral research, recipient suitability analysis, and original in-house studio merchandise.</p>
      <button type="button" class="footer-saved-btn" data-open="saved">
        ${ICONS.bookmark}
        <span>Saved gifts</span>
      </button>
    </div>
    <div>
      <h3>Explore</h3>
      <ul class="footer-links">
        <li><a href="/discovery/men">Gifts for Men</a></li>
        <li><a href="/discovery/women">Gifts for Women</a></li>
        <li><a href="/products/artemis-stag-hoodie">Artemis Stag Hoodie</a></li>
        <li><a href="/paris-themed-gifts.html">Paris Lovers Guide</a></li>
        <li><a href="/gifts-for-mechanics.html">Mechanics Guide</a></li>
        <li><a href="/dinosaur-gifts.html">Dinosaur Lovers Guide</a></li>
        <li><a href="/dinosaur-collection.html">Original Dinosaur Collection</a></li>
        <li><a href="/the-spotlight-effect.html">Stories</a></li>
      </ul>
    </div>
    <div>
      <h3>Official Shop</h3>
      <ul class="footer-links">
        <li><a href="/products/artemis-stag-hoodie">Artemis Stag Hoodie</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/greek-mythology-gifts" rel="noopener">Greek Mythology Gifts</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/history-gifts" rel="noopener">Gifts for History Buffs</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/civil-war-gifts" rel="noopener">American Civil War Gifts</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/ww2-gifts" rel="noopener">WWII History Gifts</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/dinosaur-gifts" rel="noopener">Dinosaur Gifts</a></li>
      </ul>
    </div>
    <div>
      <h3>Publication</h3>
      <ul class="footer-links">
        <li><a href="https://www.scienceofgifts.com/about/" rel="noopener">About</a></li>
        <li><a href="https://www.scienceofgifts.com/contact/" rel="noopener">Contact</a></li>
        <li><a href="https://www.scienceofgifts.com/sitemap/" rel="noopener">Site Map</a></li>
        <li><a href="https://www.scienceofgifts.com/privacy-policy/" rel="noopener">Privacy Policy</a></li>
        <li><a href="https://www.scienceofgifts.com/affiliate-disclosure/" rel="noopener">Affiliate Disclosure</a></li>
      </ul>
    </div>
  </div>
  <div class="footer-band">
    <div class="footer-band-inner">
      <span>Original Science of Gifts merchandise is illustrated in-house and printed to order.</span>
      <span>© 2026 Science of Gifts. All rights reserved.</span>
    </div>
  </div>
</footer>`;
}

function renderProductDialogs(product) {
  const mobileLinks = SHARED_NAV_ROOT.map(
    (item) => `<a href="${escapeAttr(item.href)}"><span>${escapeHtml(item.label)}</span>${ICONS.arrowRight}</a>`,
  ).join('\n        ');

  const firstImg = product.gallery[0] || { src: '', alt: product.title, caption: '' };

  return `<dialog class="modal" id="search" aria-labelledby="search-title">
  <div class="modal-header">
    <h2 id="search-title">Search Science of Gifts</h2>
    <button type="button" class="icon-btn" data-close aria-label="Close search">${ICONS.close}</button>
  </div>
  <input type="search" class="search-input" id="search-query" aria-label="Search guides, stories, and gifts" placeholder="Search gifts, guides, recipients, or essays…" />
  <p class="search-status" data-search-status role="status"></p>
  <div class="search-results" data-search-results></div>
</dialog>

<dialog class="modal drawer" id="saved" aria-labelledby="saved-title">
  <div class="drawer-shell">
    <header class="drawer-header">
      <div>
        <span class="drawer-kicker" data-saved-summary>Saved in your browser · 0 items</span>
        <h2 id="saved-title">Your Saved Gifts</h2>
      </div>
      <button type="button" class="icon-btn" data-close aria-label="Close saved gifts">${ICONS.close}</button>
    </header>
    <div class="drawer-body" data-saved-list></div>
    <footer class="drawer-footer">
      <div class="drawer-footer-meta"><span data-saved-footer-count>0 saved items</span></div>
      <div class="drawer-footer-actions">
        <button type="button" class="drawer-clear-btn" data-saved-clear hidden>Clear all</button>
        <button type="button" class="btn-editorial-primary" data-close>Keep exploring</button>
      </div>
    </footer>
  </div>
</dialog>

<dialog class="modal drawer" id="menu" aria-labelledby="menu-title">
  <div class="drawer-shell">
    <header class="drawer-header">
      <div>
        <span class="drawer-kicker">Science of Gifts</span>
        <h2 id="menu-title">Browse Publication</h2>
      </div>
      <button type="button" class="icon-btn" data-close aria-label="Close menu">${ICONS.close}</button>
    </header>
    <div class="drawer-body">
      <nav class="mobile-nav" aria-label="Mobile navigation">
        ${mobileLinks}
        <a href="/products/artemis-stag-hoodie" aria-current="page"><span>Artemis Stag Hoodie</span>${ICONS.arrowRight}</a>
        <a href="/dinosaur-collection.html"><span>Original Dinosaur Collection</span>${ICONS.arrowRight}</a>
        <a href="https://shop.scienceofgifts.com/" rel="noopener"><span>Official Shop</span>${ICONS.external}</a>
      </nav>
    </div>
  </div>
</dialog>

<dialog class="modal pdp-lightbox" id="product-lightbox" aria-labelledby="lightbox-title">
  <div class="pdp-lightbox-shell">
    <header class="pdp-lightbox-head">
      <div>
        <span class="pdp-kicker">${escapeHtml(product.title)}</span>
        <h2 id="lightbox-title" class="visually-hidden">Enlarged product photograph</h2>
      </div>
      <button type="button" class="icon-btn" data-close aria-label="Close enlarged photograph">${ICONS.close}</button>
    </header>
    <div class="pdp-lightbox-body">
      <img src="${escapeAttr(firstImg.src)}" alt="${escapeAttr(firstImg.alt)}" data-lightbox-img />
    </div>
    <footer class="pdp-lightbox-foot">
      <span data-lightbox-caption>${escapeHtml(firstImg.caption)}</span>
      <div class="pdp-lightbox-controls">
        <span class="pdp-stage-counter" data-lightbox-counter>01 / ${String(product.gallery.length).padStart(2, '0')}</span>
        <button type="button" class="icon-btn" data-lightbox-prev aria-label="Previous photograph">${ICONS.chevronLeft}</button>
        <button type="button" class="icon-btn" data-lightbox-next aria-label="Next photograph">${ICONS.chevronRight}</button>
      </div>
    </footer>
  </div>
</dialog>

<dialog class="modal pdp-size-modal" id="size-guide-modal" aria-labelledby="size-guide-modal-title">
  <header class="pdp-lightbox-head">
    <div>
      <span class="pdp-kicker">Garment Measurements</span>
      <h2 id="size-guide-modal-title">${escapeHtml(product.title)} Size Guide</h2>
    </div>
    <button type="button" class="icon-btn" data-close aria-label="Close size guide">${ICONS.close}</button>
  </header>
  <div class="pdp-size-modal-body">
    <div class="pdp-size-panel-head">
      <h3>Flat Garment Dimensions</h3>
      <div class="pdp-unit-toggle" role="group" aria-label="Measurement unit">
        <button type="button" class="pdp-unit-btn" data-size-unit="in" aria-pressed="true">Inches</button>
        <button type="button" class="pdp-unit-btn" data-size-unit="cm" aria-pressed="false">cm</button>
      </div>
    </div>
    ${renderSizeTable(product.sizes, { showPriceCol: true })}
    <p class="pdp-fit-note">${escapeHtml(product.details.fitNote)}</p>
  </div>
</dialog>

<dialog class="modal drawer" id="studio-cart" aria-labelledby="studio-cart-title">
  <div class="drawer-shell">
    <header class="drawer-header">
      <div>
        <span class="drawer-kicker" data-cart-summary>Science of Gifts Studio Bag · 0 items</span>
        <h2 id="studio-cart-title">Your Studio Bag</h2>
      </div>
      <button type="button" class="icon-btn" data-close aria-label="Close studio bag">${ICONS.close}</button>
    </header>
    <div class="drawer-body" data-cart-list></div>
    <footer class="drawer-footer drawer-footer--cart">
      <div class="cart-subtotal-line">
        <span>Estimated Subtotal</span>
        <span class="cart-subtotal-amount" data-cart-subtotal>$0</span>
      </div>
      <p class="cart-footer-note">Shipping and applicable taxes are finalized at studio checkout. Free tracked US shipping over $75.</p>
      <button type="button" class="pdp-add-btn" data-cart-checkout disabled>Continue to Studio Checkout</button>
    </footer>
  </div>
</dialog>`;
}

export function renderEditorialProductPage(product) {
  const defaultColor = product.colors.find((c) => c.id === product.defaultColorId) || product.colors[0];
  const defaultSize = product.sizes.find((s) => s.code === product.defaultSizeCode) || product.sizes[0];
  const defaultImg = product.gallery[defaultColor?.galleryIndex || 0] || product.gallery[0];
  const editorialStill = product.gallery[3] || product.gallery[product.gallery.length - 1];
  const defaultSku = `${product.skuPrefix}-${defaultColor.skuPart}-${defaultSize.code}`;
  const defaultPriceFormatted = formatProductPrice(defaultSize.price);

  const minPrice = Math.min(...product.sizes.map((s) => s.price));
  const maxPrice = Math.max(...product.sizes.map((s) => s.price));

  const jsonLd = JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.title,
      description: product.subtitle,
      brand: { '@type': 'Brand', name: 'Science of Gifts' },
      sku: defaultSku,
      image: defaultImg?.src || '',
      offers: {
        '@type': 'AggregateOffer',
        priceCurrency: 'USD',
        lowPrice: minPrice,
        highPrice: maxPrice,
        availability: 'https://schema.org/InStock',
      },
    },
    null,
    2,
  );

  const thumbsHtml = product.gallery
    .map(
      (img, idx) => `<button type="button" class="pdp-thumb" data-pdp-thumb="${idx}" aria-pressed="${idx === 0 ? 'true' : 'false'}" aria-label="View image ${idx + 1}: ${escapeAttr(img.viewLabel)}">
            <img src="${escapeAttr(img.src)}" alt="${escapeAttr(img.viewLabel)}" loading="${idx < 2 ? 'eager' : 'lazy'}" />
          </button>`,
    )
    .join('\n          ');

  const colorButtonsHtml = product.colors
    .map(
      (c) => `<button type="button" class="pdp-color-btn" data-pdp-color="${escapeAttr(c.id)}" aria-pressed="${c.id === defaultColor.id ? 'true' : 'false'}">
              <span class="pdp-swatch pdp-swatch--${escapeAttr(c.id)}" aria-hidden="true"></span>
              <span>${escapeHtml(c.name)}</span>
            </button>`,
    )
    .join('\n            ');

  const sizeButtonsHtml = product.sizes
    .map((s) => {
      const diff = s.price - product.basePrice;
      const deltaHtml = diff > 0 ? `<span class="pdp-size-delta">+$${diff}</span>` : '';
      return `<button type="button" class="pdp-size-btn" data-pdp-size="${escapeAttr(s.code)}" aria-pressed="${s.code === defaultSize.code ? 'true' : 'false'}" aria-label="Size ${escapeAttr(s.label)} (${escapeAttr(formatProductPrice(s.price))})">
              <span>${escapeHtml(s.code)}</span>
              ${deltaHtml}
            </button>`;
    })
    .join('\n            ');

  const shippingRowsHtml = product.shippingSummary
    .map(
      (row) => `<div class="pdp-fulfillment-row">
            <dt>${escapeHtml(row.label)}</dt>
            <dd>${escapeHtml(row.detail)}</dd>
          </div>`,
    )
    .join('\n          ');

  const verdictHighlightsHtml = product.giftVerdict.highlights
    .map(
      (h) => `<li>
            <strong>${escapeHtml(h.label)}</strong>
            <p>${escapeHtml(h.text)}</p>
          </li>`,
    )
    .join('\n          ');

  const storyParagraphsHtml = product.story.paragraphs
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join('\n          ');

  const motifsHtml = product.story.motifs
    .map(
      (m) => `<li>
            <span class="pdp-motif-index">${escapeHtml(m.index)}</span>
            <h3>${escapeHtml(m.title)}</h3>
            <p>${escapeHtml(m.detail)}</p>
          </li>`,
    )
    .join('\n          ');

  const audienceProseHtml = product.whoItsFor.prose
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join('\n          ');

  const recipientTagsHtml = product.whoItsFor.recipientLabels
    .map((label) => `<li>${escapeHtml(label)}</li>`)
    .join('');

  const occasionTagsHtml = product.whoItsFor.occasionLabels
    .map((label) => `<li>${escapeHtml(label)}</li>`)
    .join('');

  const specRowsHtml = product.details.specs
    .map(
      (spec) => `<div class="pdp-spec-row">
            <dt>${escapeHtml(spec.label)}</dt>
            <dd>${escapeHtml(spec.value)}</dd>
          </div>`,
    )
    .join('\n          ');

  const faqsHtml = product.faqs
    .map(
      (item, idx) => `<article class="pdp-faq-item">
            <span class="pdp-faq-num" aria-hidden="true">${String(idx + 1).padStart(2, '0')}</span>
            <h3 class="pdp-faq-q">${escapeHtml(item.question)}</h3>
            <p class="pdp-faq-a">${escapeHtml(item.answer)}</p>
          </article>`,
    )
    .join('\n          ');

  const relatedProductsHtml = product.relatedProducts
    .map((rel) => {
      const isExt = /^https?:\/\//i.test(rel.href);
      const extAttrs = isExt ? ' target="_blank" rel="noopener"' : '';
      return `<li>
            <a class="pdp-related-card" href="${escapeAttr(rel.href)}"${extAttrs}>
              <div class="pdp-related-media">
                <img src="${escapeAttr(rel.imageSrc)}" alt="${escapeAttr(rel.imageAlt)}" loading="lazy" />
              </div>
              <div class="pdp-related-meta">
                <span>${escapeHtml(rel.collection)}</span>
                <span class="pdp-related-price">${escapeHtml(formatProductPrice(rel.price))}</span>
              </div>
              <h3 class="pdp-related-title">${escapeHtml(rel.title)}</h3>
              <p class="pdp-related-note">${escapeHtml(rel.note)}</p>
            </a>
          </li>`;
    })
    .join('\n          ');

  const relatedGuidesHtml = product.relatedGuides
    .map((guide) => {
      const extAttrs = guide.isExternal ? ' target="_blank" rel="noopener"' : '';
      const arrow = guide.isExternal ? ICONS.external : ICONS.arrowRight;
      return `<li>
            <a class="pdp-guide-card" href="${escapeAttr(guide.href)}"${extAttrs}>
              <div>
                <span class="pdp-kicker">${escapeHtml(guide.kicker)}</span>
                <h3>${escapeHtml(guide.title)}</h3>
                <p>${escapeHtml(guide.description)}</p>
              </div>
              <span class="pdp-guide-cta"><span>${escapeHtml(guide.cta)}</span>${arrow}</span>
            </a>
          </li>`;
    })
    .join('\n          ');

  const safeJson = JSON.stringify(product).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeAttr(product.title)} — Science of Gifts Studio</title>
  <meta name="description" content="${escapeAttr(product.subtitle)}" />
  <meta property="og:title" content="${escapeAttr(product.title)} — Science of Gifts" />
  <meta property="og:description" content="${escapeAttr(product.subtitle)}" />
  <meta property="og:site_name" content="Science of Gifts" />
  <meta property="og:image" content="${escapeAttr(defaultImg?.src || '')}" />
  <link rel="icon" href="/favicon.ico" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,SOFT,wght@0,9..144,0..100,400..600;1,9..144,0..100,400..500&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/assets/unified/tokens.css" />
  <link rel="stylesheet" href="/assets/unified/editorial.css" />
  <link rel="stylesheet" href="/assets/unified/product.css" />
  <script type="application/ld+json">
${jsonLd}
  </script>
  <script type="module" src="/assets/unified/editorial.js"></script>
  <script type="module" src="/assets/unified/product.js"></script>
</head>
<body class="product-page" data-page-slug="product-${escapeAttr(product.slug)}" data-search-index="/assets/unified/preview-search-index.json" data-home-href="/index.html#guides" data-root-prefix="/">
${renderProductHeader()}
<main id="main-content">
  <nav class="pdp-breadcrumb" aria-label="Breadcrumb">
    <div class="pdp-container">
      <ol>
        <li><a href="/index.html">Home</a></li>
        <li class="pdp-breadcrumb-sep" aria-hidden="true">/</li>
        <li><a href="/dinosaur-collection.html">Original Merchandise</a></li>
        <li class="pdp-breadcrumb-sep" aria-hidden="true">/</li>
        <li><a href="https://shop.scienceofgifts.com/pages/greek-mythology-gifts" target="_blank" rel="noopener">Greek Mythology</a></li>
        <li class="pdp-breadcrumb-sep" aria-hidden="true">/</li>
        <li class="pdp-breadcrumb-current" aria-current="page">${escapeHtml(product.title)}</li>
      </ol>
    </div>
  </nav>

  <!-- 1. PRODUCT GALLERY & PURCHASE PANEL -->
  <section class="pdp-container" aria-labelledby="pdp-product-title">
    <div class="pdp-hero">
      <div class="pdp-gallery">
        <div class="pdp-stage">
          <img class="pdp-stage-img" src="${escapeAttr(defaultImg.src)}" alt="${escapeAttr(defaultImg.alt)}" data-pdp-stage-img fetchpriority="high" loading="eager" />
          <button type="button" class="pdp-stage-trigger" data-pdp-enlarge aria-label="Enlarge product photograph"></button>
          <button type="button" class="pdp-stage-nav pdp-stage-nav--prev" data-pdp-prev aria-label="Previous product image">${ICONS.chevronLeft}</button>
          <button type="button" class="pdp-stage-nav pdp-stage-nav--next" data-pdp-next aria-label="Next product image">${ICONS.chevronRight}</button>
          <button type="button" class="pdp-enlarge-btn" data-pdp-enlarge aria-label="Enlarge photograph">
            ${ICONS.expand}
            <span>Enlarge</span>
          </button>
        </div>
        <div class="pdp-stage-caption">
          <span data-pdp-caption>${escapeHtml(defaultImg.caption)}</span>
          <span class="pdp-stage-counter" data-pdp-counter>01 / ${String(product.gallery.length).padStart(2, '0')}</span>
        </div>
        <div class="pdp-thumbs" role="group" aria-label="Product views">
          ${thumbsHtml}
        </div>
      </div>

      <div class="pdp-purchase">
        <div class="pdp-header-block">
          <span class="pdp-kicker">${escapeHtml(product.editionMeta)}</span>
          <h1 class="pdp-title" id="pdp-product-title">${escapeHtml(product.title)}</h1>
          <p class="pdp-intro">${escapeHtml(product.subtitle)}</p>
        </div>

        <div class="pdp-price-bar">
          <div class="pdp-price-group">
            <span class="pdp-price" data-pdp-price>${escapeHtml(defaultPriceFormatted)}</span>
            <span class="pdp-price-note" data-pdp-price-note>Standard studio edition</span>
          </div>
          <span class="pdp-sku-meta" data-pdp-sku>SKU ${escapeHtml(defaultSku)}</span>
        </div>

        <div class="pdp-option-group">
          <div class="pdp-option-head">
            <span class="pdp-option-label">Color<span class="pdp-option-value" data-pdp-color-label>${escapeHtml(defaultColor.name)}</span></span>
          </div>
          <div class="pdp-color-list" role="group" aria-label="Select colorway">
            ${colorButtonsHtml}
          </div>
          <p class="pdp-color-note" data-pdp-color-note>${escapeHtml(defaultColor.note)}</p>
        </div>

        <div class="pdp-option-group">
          <div class="pdp-option-head">
            <span class="pdp-option-label">Size<span class="pdp-option-value" data-pdp-size-label>${escapeHtml(defaultSize.label)} (${escapeHtml(defaultSize.code)})</span></span>
            <button type="button" class="pdp-size-guide-link" data-open-size-guide>Size Guide</button>
          </div>
          <div class="pdp-size-grid" role="group" aria-label="Select size">
            ${sizeButtonsHtml}
          </div>
        </div>

        <div class="pdp-buy-row">
          <div class="pdp-qty-control" role="group" aria-label="Quantity">
            <button type="button" class="pdp-qty-btn" data-pdp-qty-dec aria-label="Decrease quantity">−</button>
            <span class="pdp-qty-value" data-pdp-qty-value aria-live="polite">1</span>
            <button type="button" class="pdp-qty-btn" data-pdp-qty-inc aria-label="Increase quantity">+</button>
          </div>
          <button type="button" class="pdp-add-btn" data-pdp-add>
            ${ICONS.bag}
            <span data-pdp-add-label>Add to Cart · ${escapeHtml(defaultPriceFormatted)}</span>
          </button>
        </div>

        <p class="pdp-feedback" data-pdp-feedback role="status" aria-live="polite" hidden></p>

        <div class="pdp-secondary-actions">
          <button
            type="button"
            class="pdp-save-btn"
            data-pdp-save
            data-save
            data-url="${escapeAttr(product.route)}"
            data-title="${escapeAttr(product.title)}"
            data-image="${escapeAttr(defaultImg.src)}"
            data-kind="Original Gift"
            data-price="${escapeAttr(defaultPriceFormatted)}"
            data-page-slug="product-${escapeAttr(product.slug)}"
            aria-pressed="false"
          >
            ${ICONS.bookmark}
            <span data-save-label>Save Gift</span>
          </button>
          <div class="pdp-jump-anchors">
            <a href="#gift-verdict">Gift Verdict</a>
            <a href="#design-story">Design Story</a>
            <a href="#product-details">Details &amp; Sizing</a>
            <a href="#product-faq">FAQs</a>
          </div>
        </div>

        <dl class="pdp-fulfillment-list" aria-label="Shipping, returns, and fulfillment">
          ${shippingRowsHtml}
        </dl>
      </div>
    </div>
  </section>

  <!-- 2. EDITORIAL GIFT VERDICT -->
  <section class="pdp-section pdp-section--warm" id="gift-verdict" aria-labelledby="verdict-heading">
    <div class="pdp-container">
      <div class="pdp-verdict-grid">
        <div>
          <span class="pdp-kicker">${escapeHtml(product.giftVerdict.kicker)}</span>
          <h2 class="pdp-verdict-headline" id="verdict-heading">${escapeHtml(product.giftVerdict.headline)}</h2>
          <p class="pdp-verdict-copy">${escapeHtml(product.giftVerdict.summary)}</p>
        </div>
        <ul class="pdp-verdict-points">
          ${verdictHighlightsHtml}
        </ul>
      </div>
    </div>
  </section>

  <!-- 3. STORY BEHIND THE DESIGN -->
  <section class="pdp-section" id="design-story" aria-labelledby="story-heading">
    <div class="pdp-container">
      <div class="pdp-story-grid">
        <figure class="pdp-story-figure">
          <img src="${escapeAttr(editorialStill.src)}" alt="${escapeAttr(editorialStill.alt)}" loading="lazy" />
          <figcaption>${escapeHtml(editorialStill.caption)}</figcaption>
        </figure>
        <div class="pdp-story-body">
          <div>
            <span class="pdp-kicker">${escapeHtml(product.story.kicker)}</span>
            <h2 class="pdp-section-heading" id="story-heading">${escapeHtml(product.story.headline)}</h2>
          </div>
          <p class="pdp-story-lead">${escapeHtml(product.story.lead)}</p>
          ${storyParagraphsHtml}
        </div>
      </div>

      <ol class="pdp-motifs-grid" aria-label="Iconography motifs">
        ${motifsHtml}
      </ol>
    </div>
  </section>

  <!-- 4. WHO IT'S FOR -->
  <section class="pdp-section pdp-section--warm" id="who-its-for" aria-labelledby="audience-heading">
    <div class="pdp-container">
      <div class="pdp-audience-grid">
        <div class="pdp-audience-prose">
          <div>
            <span class="pdp-kicker">${escapeHtml(product.whoItsFor.kicker)}</span>
            <h2 class="pdp-section-heading" id="audience-heading">${escapeHtml(product.whoItsFor.headline)}</h2>
            <p class="pdp-section-lead">${escapeHtml(product.whoItsFor.lead)}</p>
          </div>
          ${audienceProseHtml}
        </div>
        <div class="pdp-audience-index">
          <div class="pdp-tag-group">
            <h3>Suited For</h3>
            <ul class="pdp-unboxed-tags">${recipientTagsHtml}</ul>
          </div>
          <div class="pdp-tag-group">
            <h3>Natural Occasions</h3>
            <ul class="pdp-unboxed-tags">${occasionTagsHtml}</ul>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- 5. PRODUCT DETAILS & GARMENT SIZE GUIDE -->
  <section class="pdp-section" id="product-details" aria-labelledby="details-heading">
    <div class="pdp-container">
      <span class="pdp-kicker">Specifications &amp; Fit</span>
      <h2 class="pdp-section-heading" id="details-heading">Materials, Construction &amp; Size Guide</h2>
      <div class="pdp-details-grid">
        <dl class="pdp-spec-list">
          ${specRowsHtml}
        </dl>
        <div class="pdp-size-panel" id="size-guide">
          <div class="pdp-size-panel-head">
            <h3>Garment Size Guide</h3>
            <div class="pdp-unit-toggle" role="group" aria-label="Measurement unit">
              <button type="button" class="pdp-unit-btn" data-size-unit="in" aria-pressed="true">Inches</button>
              <button type="button" class="pdp-unit-btn" data-size-unit="cm" aria-pressed="false">cm</button>
            </div>
          </div>
          ${renderSizeTable(product.sizes, { showPriceCol: false })}
          <p class="pdp-fit-note">${escapeHtml(product.details.fitNote)}</p>
        </div>
      </div>
    </div>
  </section>

  <!-- 6. FREQUENTLY ASKED QUESTIONS (OPEN BY DEFAULT) -->
  <section class="pdp-section pdp-section--warm" id="product-faq" aria-labelledby="faq-heading">
    <div class="pdp-container">
      <span class="pdp-kicker">Common Questions</span>
      <h2 class="pdp-section-heading" id="faq-heading">Frequently Asked Questions</h2>
      <p class="pdp-section-lead">Straightforward answers on sizing, water-based archival printing, mythology symbolism, and gift exchanges.</p>
      <div class="pdp-faq-list">
        ${faqsHtml}
      </div>
    </div>
  </section>

  <!-- 7. RELATED SCIENCE OF GIFTS PRODUCTS -->
  <section class="pdp-section" id="related-products" aria-labelledby="related-products-heading">
    <div class="pdp-container">
      <div class="pdp-related-head">
        <div>
          <span class="pdp-kicker">More From the Studio</span>
          <h2 class="pdp-section-heading" id="related-products-heading">Related Science of Gifts Originals</h2>
        </div>
        <a class="text-link-arrow" href="https://shop.scienceofgifts.com/" target="_blank" rel="noopener">Browse Full Official Shop ${ICONS.external}</a>
      </div>
      <ul class="pdp-related-grid">
        ${relatedProductsHtml}
      </ul>
    </div>
  </section>

  <!-- 8. RELATED GIFT GUIDES -->
  <section class="pdp-section pdp-section--warm" id="related-guides" aria-labelledby="related-guides-heading">
    <div class="pdp-container">
      <span class="pdp-kicker">Continue Exploring</span>
      <h2 class="pdp-section-heading" id="related-guides-heading">Related Gift Guides &amp; Editions</h2>
      <p class="pdp-section-lead">Pair this piece with curated discovery editions and specialist guides from the Science of Gifts editorial desk.</p>
      <ul class="pdp-guides-grid">
        ${relatedGuidesHtml}
      </ul>
    </div>
  </section>
</main>
${renderProductFooter()}
${renderProductDialogs(product)}
<script type="application/json" id="product-data">${safeJson}</script>
</body>
</html>`;
}

export function buildProductPages() {
  const productFiles = ['src/data/product-artemis-hoodie.json'];
  const built = [];

  for (const file of productFiles) {
    const product = JSON.parse(readFileSync(resolve(file), 'utf8'));
    copyStudioAssets(product);
    const outDir = resolve('preview/products', product.slug);
    mkdirSync(outDir, { recursive: true });
    const html = renderEditorialProductPage(product);
    writeFileSync(resolve(outDir, 'index.html'), html, 'utf8');
    built.push({
      slug: product.slug,
      title: product.title,
      route: product.route,
      subtitle: product.subtitle,
      basePrice: product.basePrice,
      imageSrc: product.gallery?.[0]?.src || '',
    });
  }

  return built;
}
