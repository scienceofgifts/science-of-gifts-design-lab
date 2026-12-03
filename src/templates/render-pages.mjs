import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  estimateReadingMinutes,
  formatEditorialIndex,
  parseProductListing,
  stripHtmlTags,
  normalizeRetailerOffers,
  normalizeProductExtensions,
  classifyImageAspect,
  normalizeMerchandiseMeta,
} from '../../preview/assets/unified/editorial-utils.mjs';
import { buildDiscoveryPages } from './render-discovery.mjs';
import { buildProductPages } from './render-product.mjs';

const imageMetaCache = new Map();

function readImageDimensionsFromBuffer(buf) {
  if (!buf || buf.length < 24) return { width: 0, height: 0 };
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) break;
      const marker = buf[i + 1];
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      const len = buf.readUInt16BE(i + 2);
      if (len < 2) break;
      i += 2 + len;
    }
  }
  // WebP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X' && buf.length >= 30) {
      return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    }
    if (chunk === 'VP8 ' && buf.length >= 30) {
      return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === 'VP8L' && buf.length >= 25) {
      const bits = buf.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
  }
  return { width: 0, height: 0 };
}

function getImageMeta(src) {
  const key = String(src || '').trim();
  if (!key) return classifyImageAspect(0, 0);
  if (imageMetaCache.has(key)) return imageMetaCache.get(key);

  let dims = { width: 0, height: 0 };
  if (key.startsWith('./')) {
    const diskPath = resolve('preview', key.slice(2));
    if (existsSync(diskPath)) {
      dims = readImageDimensionsFromBuffer(readFileSync(diskPath));
    }
  }
  const meta = classifyImageAspect(dims.width, dims.height);
  imageMetaCache.set(key, meta);
  return meta;
}

function buildImgDimensionAttrs(src) {
  const meta = getImageMeta(src);
  const parts = [];
  if (meta.width > 0 && meta.height > 0) {
    parts.push(`width="${meta.width}" height="${meta.height}"`);
  }
  parts.push(`data-aspect="${meta.orientation}"`);
  return parts.join(' ');
}

const ICONS = {
  search: '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>',
  heart: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/></svg>',
  bookmark: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
  menu: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  close: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m18 6-12 12M6 6l12 12"/></svg>',
  chevron: '<svg aria-hidden="true" class="note-chevron" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  external: '<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>',
  arrowRight: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
  check: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  xCircle: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/></svg>',
  user: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  bulb: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>',
  bag: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4ZM3 6h18M16 10a4 4 0 0 1-8 0"/></svg>',
  link: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
  eye: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>',
};

const NAV_ITEMS = [
  { key: 'home', label: 'Editions', href: './index.html' },
  { key: 'discovery-men', label: 'For Men', href: '/discovery/men' },
  { key: 'discovery-women', label: 'For Women', href: '/discovery/women' },
  { key: 'paris', label: 'Paris Guide', href: './paris-themed-gifts.html' },
  { key: 'mechanics', label: 'Mechanics', href: './gifts-for-mechanics.html' },
  { key: 'dinosaurs', label: 'Dinosaurs', href: './dinosaur-gifts.html' },
  { key: 'stories', label: 'Stories', href: './the-spotlight-effect.html' },
];

function escapeAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderHead({ title, description, ogTitle, ogDescription, ogImage, jsonLd = [] }) {
  const ldScripts = jsonLd
    .map((block) => `<script type="application/ld+json">\n${block}\n</script>`)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeAttr(title)}</title>
  <meta name="description" content="${escapeAttr(description)}" />
  <meta property="og:title" content="${escapeAttr(ogTitle || title)}" />
  <meta property="og:description" content="${escapeAttr(ogDescription || description)}" />
  <meta property="og:site_name" content="Science of Gifts" />
  ${ogImage ? `<meta property="og:image" content="${escapeAttr(ogImage)}" />` : ''}
  <link rel="icon" href="./favicon.ico" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,SOFT,wght@0,9..144,0..100,400..600;1,9..144,0..100,400..500&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="./assets/unified/tokens.css" />
  <link rel="stylesheet" href="./assets/unified/editorial.css" />
  ${ldScripts}
  <script type="module" src="./assets/unified/editorial.js"></script>
</head>`;
}

function renderHeader(activeKey, showProgress = false) {
  const navLinks = NAV_ITEMS.map((item) => {
    const current = item.key === activeKey ? ' aria-current="page"' : '';
    return `<a href="${item.href}"${current}>${item.label}</a>`;
  }).join('\n          ');

  return `<a class="skip-link" href="#main-content">Skip to content</a>
<header class="site-header" id="site-header" data-scrolled="false">
  <div class="site-header-inner">
    <a class="site-brand" href="./index.html" aria-label="Science of Gifts home">
      <img class="site-brand-logo" src="./assets/unified/logo.png" alt="Science of Gifts" loading="eager" />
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
      <a class="header-cta" href="./index.html#guides">Browse Guides</a>
      <button type="button" class="icon-btn mobile-only" data-open="menu" aria-label="Open menu">
        ${ICONS.menu}
      </button>
    </div>
  </div>
  ${showProgress ? '<div class="reading-progress" aria-hidden="true"><div class="reading-progress-fill" data-reading-progress></div></div>' : ''}
</header>`;
}

function renderFooter() {
  return `<footer class="site-footer">
  <div class="footer-grid">
    <div>
      <h3>Editorial Gift Discovery</h3>
      <a class="footer-brand" href="./index.html">Science of Gifts</a>
      <p class="footer-description">An editorial gift publication and discovery platform combining behavioral research, recipient suitability analysis, and curated gift guides.</p>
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
        <li><a href="./index.html#guides">Gift Guides</a></li>
        <li><a href="./paris-themed-gifts.html">Paris Lovers Guide</a></li>
        <li><a href="./gifts-for-mechanics.html">Mechanics Guide</a></li>
        <li><a href="./dinosaur-gifts.html">Dinosaur Lovers Guide</a></li>
        <li><a href="./dinosaur-collection.html">Original Dinosaur Collection</a></li>
        <li><a href="./the-spotlight-effect.html">Stories</a></li>
        <li><a href="./product-components.html">Product Components</a></li>
        <li><a href="https://shop.scienceofgifts.com/" rel="noopener">${ICONS.bag} Shop</a></li>
      </ul>
    </div>
    <div>
      <h3>Official Shop</h3>
      <ul class="footer-links">
        <li><a href="/products/artemis-stag-hoodie">Artemis Stag Hoodie</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/history-gifts" rel="noopener">Gifts for History Buffs</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/greek-mythology-gifts" rel="noopener">Greek Mythology Gifts</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/civil-war-gifts" rel="noopener">American Civil War Gifts</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/ww2-gifts" rel="noopener">WWII History Gifts</a></li>
        <li><a href="https://shop.scienceofgifts.com/pages/abraham-lincoln-gifts" rel="noopener">Abraham Lincoln Gifts</a></li>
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
      <span>Some links may be affiliate links. <a href="https://www.scienceofgifts.com/affiliate-disclosure/" rel="noopener">Read the Affiliate Disclosure</a>.</span>
      <span>© 2026 Science of Gifts. All rights reserved.</span>
    </div>
  </div>
</footer>`;
}

function renderDialogs(activeKey) {
  const mobileLinks = NAV_ITEMS.map((item) => {
    const current = item.key === activeKey ? ' aria-current="page"' : '';
    return `<a href="${item.href}"${current}><span>${item.label}</span>${ICONS.arrowRight}</a>`;
  }).join('\n        ');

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
        <a href="./dinosaur-collection.html"${activeKey === 'dinosaur-collection' ? ' aria-current="page"' : ''}><span>Original Dinosaur Collection</span>${ICONS.arrowRight}</a>
        <a href="./product-components.html"${activeKey === 'components' ? ' aria-current="page"' : ''}><span>Product Components</span>${ICONS.arrowRight}</a>
        <a href="https://shop.scienceofgifts.com/" rel="noopener"><span>Official Shop</span>${ICONS.external}</a>
      </nav>
    </div>
  </div>
</dialog>

<dialog class="modal quickview-modal" id="quickview" aria-labelledby="quickview-title">
  <div class="quickview-shell">
    <header class="quickview-header">
      <div>
        <span class="drawer-kicker" data-qv-kicker>Curated Pick</span>
        <h2 id="quickview-title" data-qv-title></h2>
      </div>
      <button type="button" class="icon-btn" data-close aria-label="Close quick view">${ICONS.close}</button>
    </header>
    <div class="quickview-body" data-qv-body></div>
  </div>
</dialog>`;
}

function renderGiftBodyBlock(block) {
  if (block.type === 'p') {
    return `<p>${block.html}</p>`;
  }
  if (block.type === 'tipbox') {
    return `<aside class="editorial-tip" aria-label="Curator's Tip">
      <div class="editorial-tip-head">${ICONS.bulb}<span>Curator’s ${block.heading}</span></div>
      ${block.quoteHtml}
    </aside>`;
  }
  if (block.type === 'share') {
    return `<aside class="editorial-share-strip" aria-label="Share this guide">
      <span>${block.text}</span>
      <div class="editorial-share-actions">
        <a class="share-btn" href="${escapeAttr(block.href)}" rel="nofollow noopener" target="_blank">Share on Facebook ${ICONS.external}</a>
        <button type="button" class="share-btn" data-copy-link data-copy-url="https://www.scienceofgifts.com/gifts-for-mechanics/">${ICONS.link}<span>Copy link</span></button>
      </div>
    </aside>`;
  }
  return '';
}

function renderSuggestedBlock(block) {
  return `<aside class="editorial-crossref" aria-label="Further reading">
    <span class="editorial-crossref-label">Further Reading</span>
    <a class="editorial-crossref-link" href="${escapeAttr(block.href)}" rel="noopener">
      <img src="${escapeAttr(block.imageSrc)}" alt="${escapeAttr(block.imageAlt)}" loading="lazy" />
      <span>
        <strong>${block.title}</strong>
        <span class="crossref-excerpt">${block.excerpt}</span>
      </span>
    </a>
  </aside>`;
}

function renderAvailabilityInline(availability) {
  if (!availability) return '';
  const detail = availability.note ? ` · ${escapeAttr(availability.note)}` : '';
  return `<span class="availability-text availability-text--${escapeAttr(availability.tone)}">${escapeAttr(availability.label)}${detail}</span>`;
}

function renderPriceDetailsMeta(amazonMeta, isDemoPrice, detailsId) {
  if (amazonMeta) {
    return `<div class="amazon-price-meta">
              <span class="amazon-price-time">${escapeAttr(amazonMeta.timestampText)}</span>
              <span class="meta-sep" aria-hidden="true">·</span>
              <button type="button" class="price-details-trigger" data-price-details-toggle aria-expanded="false" aria-controls="${escapeAttr(detailsId)}">${escapeAttr(amazonMeta.detailsLabel)}</button>
            </div>
            <div class="price-details-panel" id="${escapeAttr(detailsId)}" role="region" aria-label="Amazon pricing disclaimer" hidden>
              <p>${escapeAttr(amazonMeta.detailsText)}</p>
            </div>`;
  }
  if (isDemoPrice) {
    return `<div class="amazon-price-meta">
              <span class="amazon-price-time">Demonstration price for preview</span>
            </div>`;
  }
  return '';
}

function renderPurchaseRegion(offers, listingTitle, productAvailability, contextId = 'pick') {
  if (!offers.length) return '';

  // Single-retailer state: authoritative merchandise pricing layout extended uniformly
  if (offers.length === 1) {
    const offer = offers[0];
    const effectiveAvailability = offer.availability || productAvailability;
    const relAttr = offer.rel ? ` rel="${escapeAttr(offer.rel)}"` : '';
    const targetAttr = offer.isPlaceholder ? '' : ' target="_blank"';
    const placeholderAttr = offer.isPlaceholder ? ` data-specimen-offer="${escapeAttr(offer.name)}"` : '';
    const ctaClass = offer.isUnavailable ? 'gift-buy-cta gift-buy-cta--muted' : 'gift-buy-cta';
    const detailsId = `price-details-${contextId}`;
    const priceMetaHtml = renderPriceDetailsMeta(offer.amazonMeta, offer.isDemoPrice, detailsId);

    return `<div class="merch-purchase-bar gift-purchase-unified">
          <div class="merch-purchase-top">
            <div class="gift-listing-stack">
              <div class="merch-origin-line">
                <span class="merch-origin-label">${escapeAttr(offer.name)}</span>
                ${offer.formattedPrice ? `<span class="meta-sep" aria-hidden="true">·</span><span class="merch-price">${escapeAttr(offer.formattedPrice)}</span>` : ''}
              </div>
              ${listingTitle ? `<div class="gift-listing-ref">${escapeAttr(listingTitle)}</div>` : ''}
              ${effectiveAvailability ? `<div class="gift-availability-line">${renderAvailabilityInline(effectiveAvailability)}</div>` : ''}
              ${priceMetaHtml}
            </div>
          </div>
          <div class="merch-actions">
            ${offer.url
              ? `<a class="${ctaClass}" href="${escapeAttr(offer.url)}"${relAttr}${targetAttr}${placeholderAttr}>
                  <span>${escapeAttr(offer.singleCtaLabel)}</span>
                  ${ICONS.external}
                </a>`
              : `<span class="gift-buy-cta gift-buy-cta--muted" aria-disabled="true">${escapeAttr(offer.singleCtaLabel)}</span>`}
          </div>
        </div>`;
  }

  // Multi-retailer state: compact refined "Where to Buy" ledger for the same product
  const firstAvailableIdx = offers.findIndex((o) => !o.isUnavailable);
  const rowsHtml = offers.map((offer, idx) => {
    const isPrimary = idx === (firstAvailableIdx >= 0 ? firstAvailableIdx : 0) && !offer.isUnavailable;
    const relAttr = offer.rel ? ` rel="${escapeAttr(offer.rel)}"` : '';
    const targetAttr = offer.isPlaceholder ? '' : ' target="_blank"';
    const placeholderAttr = offer.isPlaceholder ? ` data-specimen-offer="${escapeAttr(offer.name)}"` : '';
    const ctaClass = offer.isUnavailable
      ? 'retailer-cta retailer-cta--muted'
      : isPrimary
        ? 'retailer-cta retailer-cta--primary'
        : 'retailer-cta retailer-cta--secondary';
    const rowDetailsId = `price-details-${contextId}-r${idx + 1}`;
    const rowPriceMetaHtml = renderPriceDetailsMeta(offer.amazonMeta, offer.isDemoPrice, rowDetailsId);

    return `<li class="retailer-row${offer.isUnavailable ? ' retailer-row--unavailable' : ''}">
              <div class="retailer-identity">
                <div class="retailer-name-line">
                  <span class="retailer-name">${escapeAttr(offer.name)}</span>
                  ${offer.note ? `<span class="meta-sep" aria-hidden="true">·</span><span class="retailer-note">${escapeAttr(offer.note)}</span>` : ''}
                </div>
                ${offer.availability ? `<div class="retailer-availability">${renderAvailabilityInline(offer.availability)}</div>` : ''}
                ${rowPriceMetaHtml}
              </div>
              <div class="retailer-offer-actions">
                ${offer.formattedPrice ? `<span class="retailer-price">${escapeAttr(offer.formattedPrice)}</span>` : ''}
                ${offer.url
                  ? `<a class="${ctaClass}" href="${escapeAttr(offer.url)}"${relAttr}${targetAttr}${placeholderAttr}>
                      <span>${escapeAttr(offer.rowCtaLabel)}</span>
                      ${ICONS.external}
                    </a>`
                  : `<span class="${ctaClass}" aria-disabled="true">${escapeAttr(offer.rowCtaLabel)}</span>`}
              </div>
            </li>`;
  }).join('\n            ');

  return `<div class="where-to-buy" aria-label="Where to buy this exact product">
          ${listingTitle ? `<div class="gift-listing-ref where-to-buy-ref">${escapeAttr(listingTitle)}</div>` : ''}
          <div class="where-to-buy-head">
            <span class="where-to-buy-title">Where to Buy</span>
            <span class="where-to-buy-sub">Same product · ${offers.length} retailers</span>
          </div>
          <ul class="retailer-rows">
            ${rowsHtml}
          </ul>
          <p class="specimen-feedback" data-specimen-feedback role="status" aria-live="polite" hidden></p>
        </div>`;
}

function renderProductDossier(ext) {
  if (!ext.hasDossier) return '';

  const specsHtml = ext.specifications.length
    ? `<div class="dossier-block">
        <h3 class="dossier-heading">Specifications</h3>
        <dl class="product-specs">
          ${ext.specifications.map((s) => `<div class="product-spec-row"><dt>${escapeAttr(s.label)}</dt><dd>${escapeAttr(s.value)}</dd></div>`).join('\n          ')}
        </dl>
      </div>`
    : '';

  const variationsHtml = ext.variations.length
    ? `<div class="dossier-block">
        <h3 class="dossier-heading">Available Variations</h3>
        <dl class="product-variations">
          ${ext.variations.map((v) => `<div class="product-variation-row"><dt>${escapeAttr(v.label)}</dt><dd>${v.options.map((opt) => escapeAttr(opt)).join(' <span class="meta-sep" aria-hidden="true">·</span> ')}</dd></div>`).join('\n          ')}
        </dl>
      </div>`
    : '';

  const considerationsHtml = ext.buyingConsiderations.length
    ? `<div class="dossier-block">
        <h3 class="dossier-heading">Buying Considerations</h3>
        <ul class="buying-considerations">
          ${ext.buyingConsiderations.map((note) => `<li>${escapeAttr(note)}</li>`).join('\n          ')}
        </ul>
      </div>`
    : '';

  return `<div class="product-dossier" aria-label="Product details">
      ${specsHtml}
      ${variationsHtml}
      ${considerationsHtml}
    </div>`;
}

function renderMerchandisePurchaseRegion(merch, item, listingTitle) {
  const ctaClass = merch.isUnavailable ? 'gift-buy-cta gift-buy-cta--muted' : 'gift-buy-cta';

  return `<div class="merch-purchase-bar">
          <div class="merch-purchase-top">
            <div class="gift-listing-stack">
              <div class="merch-origin-line">
                <span class="merch-origin-label">${escapeAttr(merch.collectionLabel)}</span>
                ${merch.formattedPrice ? `<span class="meta-sep" aria-hidden="true">·</span><span class="merch-price">${escapeAttr(merch.formattedPrice)}</span>` : ''}
              </div>
              ${listingTitle ? `<div class="gift-listing-ref">${escapeAttr(listingTitle)}</div>` : ''}
              ${merch.availability ? `<div class="gift-availability-line">${renderAvailabilityInline(merch.availability)}</div>` : ''}
            </div>
          </div>
          <div class="merch-actions">
            ${merch.productUrl
              ? `<a class="${ctaClass}" href="${escapeAttr(merch.productUrl)}" rel="noopener" target="_blank">
                  <span>${escapeAttr(merch.ctaLabel)}</span>
                  ${ICONS.external}
                </a>`
              : `<span class="gift-buy-cta gift-buy-cta--muted" aria-disabled="true">${escapeAttr(merch.ctaLabel)}</span>`}
          </div>
        </div>`;
}

function renderSimilarAlternatives(similarProducts) {
  if (!similarProducts.length) return '';

  const cardsHtml = similarProducts.map((alt) => {
    const relAttr = alt.rel ? ` rel="${escapeAttr(alt.rel)}"` : '';
    const targetAttr = alt.isInternal ? '' : ' target="_blank"';
    const metaParts = [alt.retailer, alt.formattedPrice].filter(Boolean).join(' · ');
    const imgAttrs = alt.image ? buildImgDimensionAttrs(alt.image) : '';

    return `<li class="alt-product-card">
        <a class="alt-product-link" href="${escapeAttr(alt.url)}"${relAttr}${targetAttr}>
          ${alt.image ? `<span class="alt-product-thumb"><img src="${escapeAttr(alt.image)}" alt="${escapeAttr(alt.imageAlt)}" ${imgAttrs} loading="lazy" /></span>` : ''}
          <span class="alt-product-copy">
            <strong>${escapeAttr(alt.title)}</strong>
            ${alt.note ? `<span class="alt-product-note">${escapeAttr(alt.note)}</span>` : ''}
            <span class="alt-product-foot">
              ${metaParts ? `<span class="alt-product-meta">${escapeAttr(metaParts)}</span>` : ''}
              <span class="alt-product-action">${escapeAttr(alt.actionLabel)} ${alt.isInternal ? ICONS.arrowRight : ICONS.external}</span>
            </span>
          </span>
        </a>
      </li>`;
  }).join('\n      ');

  return `<aside class="similar-alternatives" aria-label="Similar alternative products">
      <div class="similar-alternatives-head">
        <span class="similar-alternatives-title">Similar Alternatives</span>
        <span class="similar-alternatives-sub">Different products worth considering</span>
      </div>
      <ul class="similar-alternatives-grid">
        ${cardsHtml}
      </ul>
    </aside>`;
}

function renderEditorsPick(page, mergedItems) {
  if (!page.editorsPick || !page.editorsPick.anchorId) return '';
  const item = mergedItems.find((i) => i.anchorId === page.editorsPick.anchorId);
  if (!item) return '';

  const parsed = parseProductListing(item.listingTitleRaw, item.buyButtonRaw);
  const merch = normalizeMerchandiseMeta(item);
  const offers = normalizeRetailerOffers(item);
  const ext = normalizeProductExtensions(item);
  const imgMeta = getImageMeta(item.imageSrc);
  const imgAttrs = buildImgDimensionAttrs(item.imageSrc);
  const primaryOffer = offers[0] || null;

  const plateHref = merch?.productUrl || primaryOffer?.url || `#${item.anchorId}`;
  const plateRel = merch ? ' rel="noopener"' : (primaryOffer?.rel ? ` rel="${escapeAttr(primaryOffer.rel)}"` : '');
  const plateTarget = primaryOffer?.isPlaceholder ? '' : ' target="_blank"';

  const purchaseBlock = merch
    ? renderMerchandisePurchaseRegion(merch, item, parsed.listingTitle)
    : renderPurchaseRegion(offers, parsed.listingTitle, ext.availability, `ep-${item.anchorId}`);

  return `<section class="editors-pick" id="editors-pick" aria-labelledby="editors-pick-heading">
      <div class="editors-pick-head">
        <span class="kicker">${escapeAttr(page.editorsPick.kicker || 'Editor’s Pick')}</span>
        ${page.editorsPick.editionLabel ? `<span class="editors-pick-edition">${escapeAttr(page.editorsPick.editionLabel)}</span>` : ''}
      </div>
      <div class="editors-pick-grid" data-media-orientation="${imgMeta.orientation}">
        <a class="editors-pick-media" href="${escapeAttr(plateHref)}"${plateRel}${plateTarget}>
          <img src="${escapeAttr(item.imageSrc)}" alt="${escapeAttr(item.imageAlt)}" ${imgAttrs} loading="eager" />
        </a>
        <div class="editors-pick-body">
          <h2 id="editors-pick-heading"><a href="#${escapeAttr(item.anchorId)}">${item.title}</a></h2>
          <p class="editors-pick-rationale">${escapeAttr(page.editorsPick.rationale)}</p>
          ${purchaseBlock}
          <div class="editors-pick-links">
            <a class="text-link-arrow" href="#${escapeAttr(item.anchorId)}">Read full editorial entry ${ICONS.arrowRight}</a>
            ${ext.quickView ? `<button type="button" class="quickview-trigger" data-quickview="${escapeAttr(item.anchorId)}" aria-label="Quick view: ${escapeAttr(item.title)}">${ICONS.eye}<span>Quick View</span></button>` : ''}
          </div>
        </div>
      </div>
    </section>`;
}

function renderQuickPicks(page, mergedItems) {
  if (!page.quickPicks || !Array.isArray(page.quickPicks.items) || !page.quickPicks.items.length) return '';

  const cardsHtml = page.quickPicks.items
    .map((qp) => {
      const item = mergedItems.find((i) => i.anchorId === qp.anchorId);
      if (!item) return '';
      const parsed = parseProductListing(item.listingTitleRaw, item.buyButtonRaw);
      const merch = normalizeMerchandiseMeta(item);
      const offers = normalizeRetailerOffers(item);
      const primaryOffer = offers[0] || null;
      const ext = normalizeProductExtensions(item);
      const imgAttrs = buildImgDimensionAttrs(item.imageSrc);
      const isMulti = !merch && offers.length > 1;
      const priceLabel = merch ? merch.formattedPrice : (isMulti ? '' : (primaryOffer?.formattedPrice || ''));
      const sourceLabel = merch ? merch.collectionLabel : (isMulti ? `${offers.length} retailers` : (primaryOffer?.name || parsed.retailer));

      return `<li class="quick-pick-card">
          <a class="quick-pick-media" href="#${escapeAttr(item.anchorId)}">
            <img src="${escapeAttr(item.imageSrc)}" alt="${escapeAttr(item.imageAlt)}" ${imgAttrs} loading="lazy" />
          </a>
          <div class="quick-pick-copy">
            ${qp.label ? `<span class="quick-pick-label">${escapeAttr(qp.label)}</span>` : ''}
            <h3><a href="#${escapeAttr(item.anchorId)}">${item.title}</a></h3>
            <p class="quick-pick-reason">${escapeAttr(qp.reason)}</p>
            <div class="quick-pick-foot">
              <span class="quick-pick-meta"><span>${escapeAttr(sourceLabel)}</span>${priceLabel ? ` <span class="meta-sep" aria-hidden="true">·</span> <span class="gift-price">${escapeAttr(priceLabel)}</span>` : ''}</span>
              <span class="quick-pick-actions">
                ${ext.quickView ? `<button type="button" class="quick-pick-qv" data-quickview="${escapeAttr(item.anchorId)}" aria-label="Quick view: ${escapeAttr(item.title)}">Quick View</button>` : ''}
                <a class="quick-pick-jump" href="#${escapeAttr(item.anchorId)}">Pick ${formatEditorialIndex(item.rank)} ${ICONS.arrowRight}</a>
              </span>
            </div>
          </div>
        </li>`;
    })
    .filter(Boolean)
    .join('\n        ');

  if (!cardsHtml) return '';

  return `<section class="quick-picks" id="quick-picks" aria-labelledby="quick-picks-heading">
      <div class="quick-picks-head">
        <span class="kicker">Quick Picks</span>
        <h2 id="quick-picks-heading">${escapeAttr(page.quickPicks.title || 'Quick Picks at a Glance')}</h2>
        ${page.quickPicks.intro ? `<p>${escapeAttr(page.quickPicks.intro)}</p>` : ''}
      </div>
      <ul class="quick-picks-grid">
        ${cardsHtml}
      </ul>
    </section>`;
}

function renderBrowseByRecipient(page, mergedItems) {
  if (!Array.isArray(page.recipients) || !page.recipients.length) return '';

  const buttonsHtml = page.recipients
    .map((rec) => {
      const count = mergedItems.filter((item) => Array.isArray(item.recipients) && item.recipients.includes(rec.id)).length;
      if (count === 0) return '';
      return `<button type="button" class="recipient-btn" data-recipient-filter="${escapeAttr(rec.id)}" aria-pressed="false">
          <span>${escapeAttr(rec.label)}</span>
          <span class="recipient-count">${count}</span>
        </button>`;
    })
    .filter(Boolean)
    .join('\n        ');

  if (!buttonsHtml) return '';

  return `<nav class="browse-recipients" id="browse-recipients" aria-label="Browse picks by recipient" data-recipient-nav>
      <div class="browse-recipients-head">
        <span class="kicker">Browse by Recipient</span>
        <span class="browse-recipients-hint">Filter recommendations by who you are shopping for</span>
      </div>
      <div class="recipient-controls">
        <button type="button" class="recipient-btn is-active" data-recipient-filter="all" aria-pressed="true">
          <span>All Picks</span>
          <span class="recipient-count">${mergedItems.length}</span>
        </button>
        ${buttonsHtml}
      </div>
      <p class="recipient-status" data-recipient-status role="status" aria-live="polite" hidden></p>
    </nav>`;
}

function renderGiftEntry(item, page, quickViewRegistry) {
  const parsed = parseProductListing(item.listingTitleRaw, item.buyButtonRaw);
  const merch = normalizeMerchandiseMeta(item);
  const offers = normalizeRetailerOffers(item);
  const ext = normalizeProductExtensions(item);
  const imgMeta = getImageMeta(item.imageSrc);
  const imgAttrs = buildImgDimensionAttrs(item.imageSrc);
  const primaryOffer = offers[0] || null;
  const rankFormatted = formatEditorialIndex(item.rank);
  const localItemUrl = `./${page.filename}#${item.anchorId}`;
  const isMultiRetailer = !merch && offers.length > 1;

  const mainBlocks = item.bodyBlocks.filter((b) => b.type !== 'suggested');
  const suggestedBlocks = item.bodyBlocks.filter((b) => b.type === 'suggested');

  const plateHref = merch?.productUrl || primaryOffer?.url || item.productUrl || `#${item.anchorId}`;
  const plateRel = merch ? ' rel="noopener"' : (primaryOffer?.rel ? ` rel="${escapeAttr(primaryOffer.rel)}"` : '');
  const plateTarget = primaryOffer?.isPlaceholder ? '' : ' target="_blank"';
  const platePlaceholder = !merch && primaryOffer?.isPlaceholder ? ` data-specimen-offer="${escapeAttr(primaryOffer.name)}"` : '';

  if (ext.quickView && quickViewRegistry) {
    const firstParagraph = mainBlocks.find((b) => b.type === 'p')?.html || '';
    quickViewRegistry[item.anchorId] = {
      anchorId: item.anchorId,
      rank: rankFormatted,
      category: page.category,
      title: item.title,
      listingTitle: parsed.listingTitle,
      imageSrc: item.imageSrc,
      imageAlt: item.imageAlt,
      imageWidth: imgMeta.width,
      imageHeight: imgMeta.height,
      imageOrientation: imgMeta.orientation,
      summary: stripHtmlTags(firstParagraph),
      curatorNotes: item.curatorNotes || null,
      merchandise: merch,
      offers,
      availability: ext.availability,
      specifications: ext.specifications,
      variations: ext.variations,
      buyingConsiderations: ext.buyingConsiderations,
      saveUrl: localItemUrl,
      savePrice: merch?.formattedPrice || (!isMultiRetailer && primaryOffer?.formattedPrice ? primaryOffer.formattedPrice : ''),
      pageSlug: page.slug,
    };
  }

  const headerMetaText = merch
    ? `<span>${escapeAttr(merch.collectionLabel)}</span>${merch.formattedPrice ? `<span class="meta-sep" aria-hidden="true">·</span><span class="gift-price">${escapeAttr(merch.formattedPrice)}</span>` : ''}`
    : isMultiRetailer
      ? `<span>${offers.length} retailers</span>`
      : `<span>${escapeAttr(primaryOffer?.name || parsed.retailer)}</span>${primaryOffer?.formattedPrice ? `<span class="meta-sep" aria-hidden="true">·</span><span class="gift-price">${escapeAttr(primaryOffer.formattedPrice)}</span>` : ''}`;

  const notesHtml = item.curatorNotes
    ? `<div class="curator-notes" aria-label="Curator's notes for ${escapeAttr(item.title)}">
        <details class="curator-note" open>
          <summary><span class="curator-note-label">${ICONS.check}<span>Why it Makes a Great Gift</span></span>${ICONS.chevron}</summary>
          <p>${item.curatorNotes.why}</p>
        </details>
        <details class="curator-note" open>
          <summary><span class="curator-note-label">${ICONS.user}<span>Ideal For</span></span>${ICONS.chevron}</summary>
          <p>${item.curatorNotes.idealFor}</p>
        </details>
      </div>`
    : '';

  const recipientAttr = Array.isArray(item.recipients) && item.recipients.length
    ? ` data-recipients="${escapeAttr(item.recipients.join(','))}"`
    : '';

  const purchaseHtml = merch
    ? renderMerchandisePurchaseRegion(merch, item, parsed.listingTitle)
    : renderPurchaseRegion(offers, parsed.listingTitle, ext.availability, item.anchorId);

  return `<section class="gift-entry" id="${escapeAttr(item.anchorId)}"${recipientAttr} aria-labelledby="title-${escapeAttr(item.anchorId)}">
    <header class="gift-entry-head">
      <div class="gift-entry-title-group">
        <span class="gift-rank" aria-hidden="true">${rankFormatted}</span>
        <h2 id="title-${escapeAttr(item.anchorId)}" itemprop="headline">${item.title}</h2>
      </div>
      <div class="gift-entry-meta">
        ${headerMetaText}
        ${ext.quickView ? `<button type="button" class="quickview-trigger" data-quickview="${escapeAttr(item.anchorId)}" aria-label="Quick view: ${escapeAttr(item.title)}">${ICONS.eye}<span>Quick View</span></button>` : ''}
        <button type="button" class="pick-save-btn" data-save data-url="${escapeAttr(localItemUrl)}" data-title="${escapeAttr(item.title)}" data-image="${escapeAttr(item.imageSrc)}" data-kind="Gift Pick" data-price="${escapeAttr(merch?.formattedPrice || (!isMultiRetailer && primaryOffer?.formattedPrice ? primaryOffer.formattedPrice : ''))}" data-page-slug="${escapeAttr(page.slug)}" aria-pressed="false">
          ${ICONS.bookmark}
          <span data-save-label>Save</span>
        </button>
      </div>
    </header>
    <div class="gift-entry-grid" data-media-orientation="${imgMeta.orientation}">
      <a class="gift-plate" href="${escapeAttr(plateHref)}"${plateRel}${plateTarget}${platePlaceholder}>
        <img src="${escapeAttr(item.imageSrc)}" alt="${escapeAttr(item.imageAlt)}" ${imgAttrs} loading="${item.rank <= 3 ? 'eager' : 'lazy'}" />
      </a>
      <div class="gift-editorial-body">
        <div class="prose">
          ${mainBlocks.map(renderGiftBodyBlock).join('\n          ')}
        </div>
        ${purchaseHtml}
      </div>
    </div>
    ${renderProductDossier(ext)}
    ${notesHtml}
    ${renderSimilarAlternatives(ext.similarProducts)}
    ${suggestedBlocks.map(renderSuggestedBlock).join('\n    ')}
  </section>`;
}

function renderBuyersGuide(bg) {
  if (!bg) return '';
  const hasSections = Array.isArray(bg.sections) && bg.sections.length > 0;
  const hasTables = Array.isArray(bg.tables) && bg.tables.length > 0;
  if (!hasSections && !hasTables) return '';

  const sectionsHtml = hasSections
    ? `<ol class="buyers-guide-pillars">
        ${bg.sections.map((sec, idx) => `<li class="buyers-guide-pillar">
          <div class="pillar-head">
            <span class="pillar-index" aria-hidden="true">${formatEditorialIndex(idx + 1)}</span>
            <h3>${sec.title}</h3>
          </div>
          <p>${sec.body}</p>
        </li>`).join('\n        ')}
      </ol>`
    : '';

  const panels = hasTables
    ? `<div class="comparison-ledgers">
      ${bg.tables.map((table, idx) => {
        const isPositive = idx === 0;
        const panelClass = isPositive ? 'ledger-panel--positive' : 'ledger-panel--caution';
        const icon = isPositive ? ICONS.check : ICONS.xCircle;
        const heading = table.headers[0] || (isPositive ? 'What to Look For' : 'What to Avoid');
        const col2 = table.headers[1] || (isPositive ? 'Why?' : 'Why Not?');

        const rowsHtml = table.rows.map((row, rIdx) => `<tr>
          <td><span class="ledger-term"><span class="ledger-row-index">${formatEditorialIndex(rIdx + 1)}</span><span>${row[0]}</span></span></td>
          <td>${row[1]}</td>
        </tr>`).join('\n            ');

        return `<div class="ledger-panel ${panelClass}">
          <div class="ledger-panel-head">${icon}<span>${heading}</span></div>
          <div class="ledger-table-wrap">
            <table class="ledger-table">
              <thead>
                <tr>
                  <th scope="col">${heading}</th>
                  <th scope="col">${col2}</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
        </div>`;
      }).join('\n    ')}
    </div>`
    : '';

  return `<section class="buyers-guide" id="${escapeAttr(bg.id)}" aria-labelledby="heading-${escapeAttr(bg.id)}">
    <div class="section-intro-head">
      <span class="kicker">Buyer’s Guide</span>
      <h2 id="heading-${escapeAttr(bg.id)}">${bg.title}</h2>
      ${bg.introHtml ? `<p>${bg.introHtml}</p>` : ''}
    </div>
    ${sectionsHtml}
    ${panels}
  </section>`;
}

function renderFinalThoughts(ft) {
  if (!ft) return '';
  return `<section class="final-thoughts" id="${escapeAttr(ft.id)}" aria-labelledby="heading-${escapeAttr(ft.id)}">
    <div class="section-intro-head">
      <span class="kicker">Closing Perspective</span>
      <h2 id="heading-${escapeAttr(ft.id)}">${ft.title}</h2>
    </div>
    <div class="prose">
      ${ft.paragraphs.map((p) => `<p>${p}</p>`).join('\n      ')}
    </div>
  </section>`;
}

function renderFaq(faq) {
  if (!faq || !faq.items.length) return '';
  const itemsHtml = faq.items.map((item, idx) => `<details class="faq-item" open>
      <summary>
        <span class="faq-num" aria-hidden="true">${formatEditorialIndex(idx + 1)}</span>
        <span class="faq-question-text">${item.question}</span>
        <span class="faq-toggle-icon" aria-hidden="true">${ICONS.chevron}</span>
      </summary>
      <div class="faq-answer-body">
        <p>${item.answerText}</p>
        ${item.readMoreHref ? `<a class="faq-read-more" href="${escapeAttr(item.readMoreHref)}">${item.readMoreLabel} ${ICONS.arrowRight}</a>` : ''}
      </div>
    </details>`).join('\n    ');

  return `<section class="editorial-faq" id="${escapeAttr(faq.id)}" aria-labelledby="heading-${escapeAttr(faq.id)}">
    <div class="section-intro-head">
      <span class="kicker">Common Questions</span>
      <h2 id="heading-${escapeAttr(faq.id)}">${faq.title}</h2>
    </div>
    <div class="faq-list">
      ${itemsHtml}
    </div>
  </section>`;
}

function renderSources(sources) {
  if (!sources || !sources.items.length) return '';
  const listItems = sources.items.map((src) => `<li id="${escapeAttr(src.id)}" value="${src.number}">
      <span class="source-num" aria-hidden="true">[${src.number}]</span>
      <div class="source-content">
        <p>${src.html}</p>
        <div class="source-returns" data-source-returns></div>
      </div>
    </li>`).join('\n    ');

  return `<section class="editorial-sources" id="${escapeAttr(sources.id)}" aria-labelledby="article-sources-heading">
    <div class="section-intro-head">
      <span class="kicker">${sources.kicker}</span>
      <h2 id="article-sources-heading">${sources.title}</h2>
      <p>${sources.intro}</p>
    </div>
    <ol class="sources-list">
      ${listItems}
    </ol>
  </section>`;
}

function renderEndMatter(page, emailInputId) {
  const authorHtml = page.authorBio
    ? `<aside class="author-colophon" aria-label="About the author">
    <img src="${escapeAttr(page.authorBio.imageSrc)}" alt="${escapeAttr(page.authorBio.name)}" width="64" height="64" loading="lazy" />
    <div>
      <span class="kicker">About the Author</span>
      <h2><a href="${escapeAttr(page.authorBio.url)}" rel="author noopener">${page.authorBio.name}</a></h2>
      ${page.authorBio.paragraphs.map((p) => `<p>${p}</p>`).join('\n      ')}
    </div>
  </aside>`
    : '';

  const newsletterHtml = page.newsletter
    ? `<section class="newsletter-band" aria-labelledby="newsletter-heading">
    <span class="kicker">Weekly Dispatch</span>
    <h2 id="newsletter-heading">${page.newsletter.title}</h2>
    <p>${page.newsletter.description}</p>
    <form data-newsletter-form novalidate>
      <label class="sr-only" for="${emailInputId}">Email address</label>
      <div class="newsletter-form-row">
        <input id="${emailInputId}" name="email" type="email" autocomplete="email" placeholder="you@example.com" required />
        <button type="submit" class="btn-editorial-primary">Subscribe</button>
      </div>
      <p class="newsletter-status" data-newsletter-status role="status" aria-live="polite"></p>
    </form>
  </section>`
    : '';

  return [authorHtml, newsletterHtml].filter(Boolean).join('\n  ');
}

function renderRelatedShelf(related) {
  if (!related || !related.items.length) return '';
  const cards = related.items.map((item) => `<li>
      <a class="related-card" href="${escapeAttr(item.href)}" rel="noopener">
        <span class="related-card-thumb">
          <img src="${escapeAttr(item.imageSrc)}" alt="${escapeAttr(item.imageAlt)}" loading="lazy" />
        </span>
        <strong>${item.title}</strong>
        ${item.excerpt ? `<small>${item.excerpt}</small>` : ''}
      </a>
    </li>`).join('\n    ');

  return `<section class="related-shelf" aria-labelledby="related-shelf-heading">
    <div class="related-shelf-head">
      <div>
        <span class="kicker">Continue Reading</span>
        <h2 id="related-shelf-heading">${related.title}</h2>
      </div>
    </div>
    <ul class="related-grid">
      ${cards}
    </ul>
  </section>`;
}

function computeGuideMinutes(page) {
  const allText = [
    page.header.deck,
    ...page.introParagraphs,
    ...page.items.flatMap((it) => [
      it.title,
      it.curatorNotes?.why || '',
      it.curatorNotes?.idealFor || '',
      ...it.bodyBlocks.map((b) => b.html || b.quoteHtml || ''),
    ]),
    ...(page.buyersGuide ? [page.buyersGuide.introHtml, ...page.buyersGuide.tables.flatMap((t) => t.rows.flat())] : []),
    ...(page.finalThoughts ? page.finalThoughts.paragraphs : []),
    ...(page.faq ? page.faq.items.flatMap((f) => [f.question, f.answerText]) : []),
  ].join(' ');
  return estimateReadingMinutes(allText, 220);
}

function renderSpecimenSchemaReference() {
  const sampleYaml = `retailers:
  - name: Publisher Direct
    url: https://shop.example.com/item
    price: 48
    currency: USD
    availability: in_stock
    note: Official Store
    rel: ""
  - name: UK Bookseller
    url: https://partner.example.co.uk/item
    price: 39
    currency: GBP
    availability: limited
    availability_note: Low stock
    affiliate: true
  - name: Marketplace
    url: https://marketplace.example.com/item
    price: null
    availability: check_availability
    affiliate: true
specifications:
  - label: Format
    value: Hardcover monograph
variations:
  - label: Edition
    options: [Standard Hardcover, Linen Slipcase]
buying_considerations:
  - Substantial coffee-table weight; best gifted in person.
similar_products:
  - title: Paris in Color by Nichole Robertson
    note: Smaller bedside format organized by color.
    image: ./assets/paris-in-color.jpg
    url: ./paris-themed-gifts.html#pick-6
    is_internal: true
quick_view: true`;

  return `<section class="schema-reference" id="schema-reference" aria-labelledby="schema-reference-heading">
    <details class="schema-disclosure">
      <summary>
        <span>
          <span class="kicker">Portable Data Structure</span>
          <strong id="schema-reference-heading">Jekyll YAML / Sanity Field Reference</strong>
        </span>
        ${ICONS.chevron}
      </summary>
      <p class="schema-intro">All product fields are optional. Omitting any array or field hides its section completely with zero residual whitespace, and legacy single-retailer items require no migration.</p>
      <pre class="schema-code"><code>${escapeAttr(sampleYaml)}</code></pre>
    </details>
  </section>`;
}

function renderGuidePage(page, extensionsMap = {}, enhancement = null) {
  const itemOverrides = enhancement?.itemOverrides || {};
  const mergedItems = page.items.map((item) => {
    const ext = extensionsMap[`${page.slug}:${item.anchorId}`] || {};
    const override = itemOverrides[item.anchorId] || {};
    return { ...item, ...ext, ...override };
  });

  const mergedBuyersGuide = page.buyersGuide
    ? {
        ...page.buyersGuide,
        sections: enhancement?.buyersGuideSections || page.buyersGuide.sections || [],
      }
    : (enhancement?.buyersGuideSections?.length
        ? {
            id: 'buyers-guide',
            title: 'Editorial Buyer’s Guide',
            introHtml: '',
            sections: enhancement.buyersGuideSections,
            tables: [],
          }
        : null);

  const mergedPage = {
    ...page,
    guideType: enhancement?.guideType || page.guideType || 'affiliate',
    disclosureHtml: enhancement?.disclosureHtml || page.disclosureHtml || '',
    editorsPick: enhancement?.editorsPick || page.editorsPick || null,
    quickPicks: enhancement?.quickPicks || page.quickPicks || null,
    recipients: enhancement?.recipients || page.recipients || null,
    buyersGuide: mergedBuyersGuide,
    items: mergedItems,
  };

  const readMins = computeGuideMinutes(mergedPage);
  const pickCount = mergedPage.items.length;
  const quickViewRegistry = {};

  const sectionAnchors = [];
  if (mergedPage.editorsPick) sectionAnchors.push({ id: 'editors-pick', label: 'Editor’s Pick' });
  if (mergedPage.quickPicks?.items?.length) sectionAnchors.push({ id: 'quick-picks', label: 'Quick Picks' });
  if (mergedPage.recipients?.length) sectionAnchors.push({ id: 'browse-recipients', label: 'Browse by Recipient' });
  sectionAnchors.push({
    id: mergedPage.items[0]?.anchorId || 'picks',
    label: mergedPage.isSpecimen ? `Component States (${pickCount})` : `Curated Picks (${pickCount})`,
  });
  if (mergedPage.buyersGuide) sectionAnchors.push({ id: mergedPage.buyersGuide.id, label: 'Buyer’s Guide' });
  if (mergedPage.finalThoughts) sectionAnchors.push({ id: mergedPage.finalThoughts.id, label: mergedPage.finalThoughts.title });
  if (mergedPage.faq) sectionAnchors.push({ id: mergedPage.faq.id, label: 'FAQ' });
  if (mergedPage.isSpecimen) sectionAnchors.push({ id: 'schema-reference', label: 'YAML & Sanity Schema' });

  const railPicksHtml = mergedPage.items.map((item) => `<li>
    <a href="#${escapeAttr(item.anchorId)}">
      <span class="rail-index-num">${formatEditorialIndex(item.rank)}</span>
      <span>${item.title}</span>
    </a>
  </li>`).join('\n            ');

  const inlineTocPicks = mergedPage.items.map((item) => `<li>
    <a href="#${escapeAttr(item.anchorId)}">
      <span class="rail-index-num">${formatEditorialIndex(item.rank)}</span>
      <span>${item.title}</span>
    </a>
  </li>`).join('\n            ');

  const inlineTocSections = sectionAnchors.length > 1
    ? `<ul class="guide-toc-sections">
        ${sectionAnchors.map((s) => `<li><a href="#${escapeAttr(s.id)}">${s.label}</a></li>`).join('\n        ')}
      </ul>`
    : '';

  const railSectionsHtml = sectionAnchors.map((s, idx) => `<li>
    <a href="#${escapeAttr(s.id)}">
      <span class="rail-index-num">${formatEditorialIndex(idx + 1)}</span>
      <span>${s.label}</span>
    </a>
  </li>`).join('\n          ');

  const bylineFacts = [
    `<a class="byline-author" href="${escapeAttr(mergedPage.header.authorUrl)}" rel="author noopener">${mergedPage.header.authorName}</a>`,
    mergedPage.header.publishedDate ? `<time datetime="${escapeAttr(mergedPage.header.publishedIso)}">${mergedPage.header.publishedDate}</time>` : '',
    mergedPage.header.updatedDate ? `<span>Updated <time datetime="${escapeAttr(mergedPage.header.updatedIso)}">${mergedPage.header.updatedDate}</time></span>` : '',
    `<span>${readMins} min read</span>`,
    `<span>${pickCount} ${mergedPage.isSpecimen ? 'demonstrated states' : 'curated picks'}</span>`,
  ].filter(Boolean).join('\n            <span class="meta-sep" aria-hidden="true">·</span>\n            ');

  const disclosureText = mergedPage.disclosureHtml
    || 'Some links in this guide are affiliate links. <a href="https://www.scienceofgifts.com/affiliate-disclosure/" rel="noopener">Affiliate disclosure</a>.';

  const renderedPicksHtml = mergedPage.items
    .map((item) => renderGiftEntry(item, mergedPage, quickViewRegistry))
    .join('\n\n          ');

  const editorsPickHtml = renderEditorsPick(mergedPage, mergedItems);
  const quickPicksHtml = renderQuickPicks(mergedPage, mergedItems);
  const recipientsHtml = renderBrowseByRecipient(mergedPage, mergedItems);

  const quickViewScript = Object.keys(quickViewRegistry).length
    ? `\n<script type="application/json" id="quickview-catalog">${JSON.stringify(quickViewRegistry).replace(/</g, '\\u003c')}</script>`
    : '';

  const tocMetaParts = [
    mergedPage.isSpecimen ? `${pickCount} states` : `${pickCount} picks`,
    mergedPage.quickPicks?.items?.length ? 'Quick Picks' : '',
    mergedPage.buyersGuide ? 'Buyer’s Guide' : '',
    mergedPage.faq ? 'FAQ' : '',
    mergedPage.isSpecimen ? 'YAML Schema' : '',
  ].filter(Boolean).join(' · ');

  return `${renderHead(mergedPage.head)}
<body class="is-guide" data-page-slug="${escapeAttr(mergedPage.slug)}" data-guide-type="${escapeAttr(mergedPage.guideType)}" data-search-index="./assets/unified/preview-search-index.json">
${renderHeader(mergedPage.navKey, true)}
<main id="main-content" class="editorial-page">
  <article>
    <header class="editorial-header">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="./index.html">Home</a>
        <span class="breadcrumb-sep" aria-hidden="true">/</span>
        <a href="./index.html#guides">Gift Guides</a>
        <span class="breadcrumb-sep" aria-hidden="true">/</span>
        <span>${mergedPage.category}</span>
      </nav>
      <h1>${mergedPage.header.h1}</h1>
      <p class="editorial-deck">${mergedPage.header.deck}</p>
      <div class="editorial-byline">
        <div class="byline-facts">
          ${bylineFacts}
        </div>
        <button type="button" class="save-action" data-save data-url="./${escapeAttr(mergedPage.filename)}" data-title="${escapeAttr(mergedPage.header.h1)}" data-image="${escapeAttr(mergedPage.header.heroSrc)}" data-kind="${mergedPage.isSpecimen ? 'Pattern Specimen' : 'Gift Guide'}" data-page-slug="${escapeAttr(mergedPage.slug)}" aria-pressed="false">
          ${ICONS.heart}
          <span data-save-label>Save guide</span>
        </button>
      </div>
      ${mergedPage.isSpecimen ? '' : `<figure class="editorial-hero">
        <div class="editorial-hero-frame">
          <img src="${escapeAttr(mergedPage.header.heroSrc)}" alt="${escapeAttr(mergedPage.header.heroAlt)}" fetchpriority="high" loading="eager" />
        </div>
        ${mergedPage.header.heroAlt ? `<figcaption>${mergedPage.header.heroAlt}</figcaption>` : ''}
      </figure>`}
    </header>

    <div class="editorial-layout">
      <div class="editorial-main" data-editorial>
        <p class="editorial-disclosure">${disclosureText}</p>

        ${mergedPage.quote ? `<figure class="editorial-epigraph">
          <blockquote>“${mergedPage.quote.text}”</blockquote>
          <figcaption>— ${mergedPage.quote.author}</figcaption>
        </figure>` : ''}

        <details class="guide-toc" ${mergedPage.isSpecimen ? 'open' : ''}>
          <summary>
            <span>Contents &amp; Index</span>
            <span class="guide-toc-meta"><span>${tocMetaParts}</span>${ICONS.chevron}</span>
          </summary>
          ${inlineTocSections}
          <ol class="guide-toc-picks">
            ${inlineTocPicks}
          </ol>
        </details>

        <div class="guide-intro prose">
          ${mergedPage.introParagraphs.map((p) => `<p>${p}</p>`).join('\n          ')}
        </div>

        ${editorsPickHtml}
        ${quickPicksHtml}
        ${recipientsHtml}

        <div class="picks-collection" data-picks-collection aria-label="${mergedPage.isSpecimen ? 'Product component state demonstrations' : 'Curated gift recommendations'}">
          ${renderedPicksHtml}
        </div>

        ${renderBuyersGuide(mergedPage.buyersGuide)}
        ${renderFinalThoughts(mergedPage.finalThoughts)}
        ${renderFaq(mergedPage.faq)}
        ${mergedPage.isSpecimen ? renderSpecimenSchemaReference() : ''}
        ${renderEndMatter(mergedPage, `newsletter-email-${mergedPage.slug}`)}
      </div>

      <aside class="editorial-rail" aria-label="Guide navigation">
        <div class="rail-section">
          <div class="rail-heading">
            <span>In This Guide</span>
            <span class="rail-progress-label" data-rail-progress>0%</span>
          </div>
          <ul class="rail-links">
            ${railSectionsHtml}
          </ul>
          <details class="rail-picks-disclosure" ${pickCount <= 19 ? 'open' : ''}>
            <summary>
              <span>${mergedPage.isSpecimen ? `All ${pickCount} States` : `All ${pickCount} Picks`}</span>
              ${ICONS.chevron}
            </summary>
            <ol class="rail-picks-list">
              ${railPicksHtml}
            </ol>
          </details>
        </div>
        <div class="rail-section">
          <div class="rail-heading"><span>Your Shortlist</span></div>
          <div class="rail-saved-summary">
            <span data-guide-saved-count>0 saved</span>
            <button type="button" class="rail-saved-btn" data-open="saved">Open drawer</button>
          </div>
        </div>
      </aside>
    </div>

    ${renderRelatedShelf(mergedPage.related)}
  </article>
</main>
${renderFooter()}
${renderDialogs(mergedPage.navKey)}${quickViewScript}
</body>
</html>`;
}

function renderEssayPage(page) {
  const allText = [page.header.deck, ...page.paragraphs].join(' ');
  const readMins = estimateReadingMinutes(allText, 220);

  const bylineFacts = [
    `<a class="byline-author" href="${escapeAttr(page.header.authorUrl)}" rel="author noopener">${page.header.authorName}</a>`,
    page.header.publishedDate ? `<time datetime="${escapeAttr(page.header.publishedIso)}">${page.header.publishedDate}</time>` : '',
    `<span>${readMins} min read</span>`,
    page.sources?.items?.length ? `<span>${page.sources.items.length} research citation</span>` : '',
  ].filter(Boolean).join('\n            <span class="meta-sep" aria-hidden="true">·</span>\n            ');

  const firstSource = page.sources?.items?.[0];

  return `${renderHead(page.head)}
<body class="is-essay" data-page-slug="${escapeAttr(page.slug)}" data-search-index="./assets/unified/preview-search-index.json">
${renderHeader(page.navKey, true)}
<main id="main-content" class="editorial-page">
  <article>
    <header class="editorial-header">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="./index.html">Home</a>
        <span class="breadcrumb-sep" aria-hidden="true">/</span>
        <a href="./index.html">Stories</a>
        <span class="breadcrumb-sep" aria-hidden="true">/</span>
        <span>${page.category}</span>
      </nav>
      <h1>${page.header.h1}</h1>
      <p class="editorial-deck">${page.header.deck}</p>
      <div class="editorial-byline">
        <div class="byline-facts">
          ${bylineFacts}
        </div>
        <button type="button" class="save-action" data-save data-url="./${escapeAttr(page.filename)}" data-title="${escapeAttr(page.header.h1)}" data-image="${escapeAttr(page.header.heroSrc)}" data-kind="Research Story" data-page-slug="${escapeAttr(page.slug)}" aria-pressed="false">
          ${ICONS.heart}
          <span data-save-label>Save story</span>
        </button>
      </div>
      <figure class="editorial-hero">
        <div class="editorial-hero-frame">
          <img src="${escapeAttr(page.header.heroSrc)}" alt="${escapeAttr(page.header.heroAlt)}" fetchpriority="high" loading="eager" />
        </div>
        ${page.header.heroAlt ? `<figcaption>${page.header.heroAlt}</figcaption>` : ''}
      </figure>
    </header>

    <div class="editorial-layout">
      <div class="editorial-main" data-editorial>
        ${page.quote ? `<figure class="editorial-epigraph">
          <blockquote>“${page.quote.text}”</blockquote>
          <figcaption>— ${page.quote.author}</figcaption>
        </figure>` : ''}

        <div class="prose essay-prose" id="essay-body">
          ${page.paragraphs.map((p) => `<p>${p}</p>`).join('\n          ')}
        </div>

        ${renderSources(page.sources)}
        ${renderEndMatter(page, `newsletter-email-${page.slug}`)}
      </div>

      <aside class="editorial-rail" aria-label="Essay notes and citations">
        <div class="rail-section">
          <div class="rail-heading">
            <span>Reading Depth</span>
            <span class="rail-progress-label" data-rail-progress>0%</span>
          </div>
          <ul class="rail-links">
            <li><a href="#essay-body"><span class="rail-index-num">01</span><span>Essay</span></a></li>
            ${page.sources ? `<li><a href="#${escapeAttr(page.sources.id)}"><span class="rail-index-num">02</span><span>${page.sources.title}</span></a></li>` : ''}
          </ul>
        </div>
        ${firstSource ? `<div class="rail-section">
          <div class="rail-heading"><span>Cited Research</span></div>
          <div class="margin-study-note">
            <p><strong>[1]</strong> Gilovich, Medvec, &amp; Savitsky (2000) — <em>Journal of Personality and Social Psychology</em>, 78(2), 211–222.</p>
            <a href="#S1">Jump to bibliography →</a>
          </div>
        </div>` : ''}
      </aside>
    </div>

    ${renderRelatedShelf(page.related)}
  </article>
</main>
${renderFooter()}
${renderDialogs(page.navKey)}
</body>
</html>`;
}

function renderFrontPage(pages, dinosaurCollectionPage) {
  const spotlight = pages['the-spotlight-effect'];
  const spotlightMins = estimateReadingMinutes(
    [spotlight.header.deck, ...spotlight.paragraphs].join(' '),
    220,
  );

  const guideEntries = [
    {
      page: pages['paris-themed-gifts'],
      formatNote: 'Hybrid Guide · 26 Picks · 3:4 Merch & Square Affiliate · Quick Picks & Buyer’s Guide',
    },
    {
      page: pages['gifts-for-mechanics'],
      formatNote: 'Legacy Affiliate Guide · 19 Picks · Streamlined Minimal Template',
    },
    {
      page: dinosaurCollectionPage,
      formatNote: 'Merchandise-Only Guide · 7 Originals · 3:4 Portrait Photos · Unified Shop Links',
    },
  ];

  const guideCardsHtml = guideEntries.map(({ page, formatNote }) => {
    const mins = computeGuideMinutes(page);
    return `<li class="guide-feature">
      <a class="guide-feature-image" href="./${escapeAttr(page.filename)}">
        <img src="${escapeAttr(page.header.heroSrc)}" alt="${escapeAttr(page.header.heroAlt)}" loading="eager" />
      </a>
      <div class="guide-feature-meta">${page.category} · ${mins} min read</div>
      <h3><a href="./${escapeAttr(page.filename)}">${page.header.h1}</a></h3>
      <p>${page.header.deck}</p>
      <div class="guide-feature-footer">
        <span>${formatNote}</span>
        <a class="text-link-arrow" href="./${escapeAttr(page.filename)}">Read guide ${ICONS.arrowRight}</a>
      </div>
    </li>`;
  }).join('\n        ');

  return `${renderHead({
    title: 'Science of Gifts — Editorial Gift Guides & Gifting Psychology',
    description: 'An independent editorial gift publication combining behavioral research, recipient suitability analysis, and curated gift guides.',
    ogTitle: 'Science of Gifts',
    ogDescription: 'An independent editorial gift publication combining behavioral research, recipient suitability analysis, and curated gift guides.',
    ogImage: './assets/the-spotlight-effect.jpg',
  })}
<body class="is-frontpage" data-page-slug="home" data-search-index="./assets/unified/preview-search-index.json">
${renderHeader('home', false)}
<main id="main-content" class="frontpage">
  <div class="frontpage-masthead">
    <span class="frontpage-masthead-title">Behavioral Research &amp; Curated Gift Guides</span>
    <span class="frontpage-masthead-meta">Edited by Dattaraj Pai · 4 Representative Editions · 55 Curated Picks</span>
  </div>

  <section class="lead-feature" aria-labelledby="lead-story-title">
    <div class="lead-feature-copy">
      <span class="kicker">Featured Essay · ${spotlight.category}</span>
      <h1 id="lead-story-title"><a href="./${escapeAttr(spotlight.filename)}">${spotlight.header.h1}</a></h1>
      <p class="lead-feature-deck">${spotlight.header.deck}</p>
      <div class="meta-line">
        <span class="byline-author">${spotlight.header.authorName}</span>
        <span class="meta-sep" aria-hidden="true">·</span>
        <time datetime="${escapeAttr(spotlight.header.publishedIso)}">${spotlight.header.publishedDate}</time>
        <span class="meta-sep" aria-hidden="true">·</span>
        <span>${spotlightMins} min read</span>
      </div>
      <div class="lead-feature-actions">
        <a class="btn-editorial-primary" href="./${escapeAttr(spotlight.filename)}">Read the Essay ${ICONS.arrowRight}</a>
        <a class="text-link-arrow" href="#guides">Explore Gift Guides</a>
      </div>
    </div>
    <figure class="lead-feature-media">
      <a href="./${escapeAttr(spotlight.filename)}">
        <img src="${escapeAttr(spotlight.header.heroSrc)}" alt="${escapeAttr(spotlight.header.heroAlt)}" fetchpriority="high" loading="eager" />
      </a>
      <figcaption>${spotlight.header.heroAlt}</figcaption>
    </figure>
  </section>

  <section class="frontpage-section" id="guides" aria-labelledby="guides-section-title">
    <div class="section-header-bar">
      <div>
        <span class="kicker">Curated Gift Discovery</span>
        <h2 id="guides-section-title">Selected Gift Guides</h2>
      </div>
      <p class="section-header-note">Long-form structured guides with comparison ledgers and FAQs alongside focused, streamlined collections.</p>
    </div>
    <ul class="guides-shelf">
      ${guideCardsHtml}
    </ul>
  </section>

  <section class="frontpage-section" aria-labelledby="colophon-heading">
    <div class="colophon-grid">
      <div>
        <span class="kicker">Editorial Approach</span>
        <p class="colophon-statement" id="colophon-heading">Thoughtful gift-giving rests on understanding people, not chasing novelty.</p>
      </div>
      <div class="colophon-columns">
        <div class="colophon-item">
          <h3>Grounded in Behavioral Research</h3>
          <p>Essays examine how givers and recipients actually experience gifts—exploring cognitive biases like the spotlight effect with primary academic citations.</p>
        </div>
        <div class="colophon-item">
          <h3>Recipient-First Curation</h3>
          <p>Every guide pairs natural product presentation with candid editorial commentary on why an object lasts in someone’s routine and who will genuinely use it.</p>
          <p class="colophon-link-row"><a class="text-link-arrow" href="/products/artemis-stag-hoodie">Explore Original Studio Merchandise: Artemis Stag Hoodie ${ICONS.arrowRight}</a></p>
          <p class="colophon-link-row"><a class="text-link-arrow" href="./product-components.html">Inspect Product Component States ${ICONS.arrowRight}</a></p>
        </div>
      </div>
    </div>
  </section>
</main>
${renderFooter()}
${renderDialogs('home')}
</body>
</html>`;
}

function buildSearchIndex(pages) {
  const entries = [];
  for (const page of Object.values(pages)) {
    entries.push({
      title: page.header.h1,
      description: page.header.deck,
      kind: page.type === 'essay' ? 'Research Story' : 'Gift Guide',
      url: `./${page.filename}`,
      image: page.header.heroSrc,
      tags: [page.category],
    });
    if (page.type === 'guide') {
      for (const item of page.items) {
        const parsed = parseProductListing(item.listingTitleRaw, item.buyButtonRaw);
        const firstParagraph = item.bodyBlocks.find((b) => b.type === 'p')?.html || '';
        entries.push({
          title: item.title,
          description: stripHtmlTags(item.curatorNotes?.why || firstParagraph).slice(0, 160),
          kind: 'Gift Pick',
          guideTitle: page.header.h1,
          retailer: parsed.retailer,
          price: parsed.price,
          url: `./${page.filename}#${item.anchorId}`,
          image: item.imageSrc,
          tags: [page.category, parsed.retailer],
        });
      }
    }
  }
  return entries;
}

const data = JSON.parse(readFileSync(resolve('src/data/content.json'), 'utf8'));
const extensionsMap = JSON.parse(readFileSync(resolve('src/data/product-extensions.json'), 'utf8'));
const enhancementsMap = JSON.parse(readFileSync(resolve('src/data/guide-enhancements.json'), 'utf8'));
const specimenPage = JSON.parse(readFileSync(resolve('src/data/component-specimen.json'), 'utf8'));
const dinosaurCollectionPage = JSON.parse(readFileSync(resolve('src/data/dinosaur-collection.json'), 'utf8'));
const { pages } = data;

writeFileSync(resolve('preview/index.html'), renderFrontPage(pages, dinosaurCollectionPage), 'utf8');
writeFileSync(
  resolve('preview/paris-themed-gifts.html'),
  renderGuidePage(pages['paris-themed-gifts'], extensionsMap, enhancementsMap['paris-themed-gifts']),
  'utf8',
);
writeFileSync(
  resolve('preview/gifts-for-mechanics.html'),
  renderGuidePage(pages['gifts-for-mechanics'], extensionsMap, enhancementsMap['gifts-for-mechanics'] || null),
  'utf8',
);
writeFileSync(
  resolve('preview/dinosaur-gifts.html'),
  renderGuidePage(pages['dinosaur-gifts'], extensionsMap, enhancementsMap['dinosaur-gifts']),
  'utf8',
);
writeFileSync(
  resolve('preview/dinosaur-collection.html'),
  renderGuidePage(dinosaurCollectionPage, {}, null),
  'utf8',
);
writeFileSync(resolve('preview/the-spotlight-effect.html'), renderEssayPage(pages['the-spotlight-effect']), 'utf8');
writeFileSync(resolve('preview/product-components.html'), renderGuidePage(specimenPage, {}, null), 'utf8');

const productPages = buildProductPages();
const searchIndex = buildSearchIndex({ ...pages, 'dinosaur-collection': dinosaurCollectionPage });
for (const prod of productPages) {
  searchIndex.push({
    title: prod.title,
    description: prod.subtitle,
    kind: 'Original Merchandise',
    retailer: 'Science of Gifts Studio',
    price: `$${prod.basePrice}`,
    url: prod.route,
    image: prod.imageSrc,
    tags: ['Original Merchandise', 'Greek Mythology', 'Hoodie'],
  });
}
writeFileSync(
  resolve('preview/assets/unified/preview-search-index.json'),
  JSON.stringify(searchIndex, null, 2) + '\n',
  'utf8',
);

const discoveryStats = buildDiscoveryPages();

console.log(
  `Built 7 editorial pages, 2 discovery editions (Men: ${discoveryStats.menCount}, Women: ${discoveryStats.womenCount}), ${productPages.length} product page(s), and search index (${searchIndex.length} entries).`,
);
