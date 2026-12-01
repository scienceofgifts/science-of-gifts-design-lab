/**
 * Pure editorial utility functions shared by build templates and browser enhancements.
 * Designed to stay dependency-free and directly portable to Jekyll + vanilla JS.
 */

export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}

export function tokenizeWords(text) {
  return normalizeText(text).match(/[a-z0-9]+/g) || [];
}

export function stripHtmlTags(html) {
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function estimateReadingMinutes(text, wordsPerMinute = 225) {
  const plain = stripHtmlTags(text);
  const wordCount = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  if (wordCount === 0) return 1;
  return Math.max(1, Math.round(wordCount / Math.max(100, wordsPerMinute)));
}

export function formatEditorialIndex(num) {
  const n = Number(num);
  if (!Number.isFinite(n) || n < 0) return '00';
  return String(Math.floor(n)).padStart(2, '0');
}

/**
 * Separates a legacy product listing string like
 * "Paris Themed Tumbler - Scienceofgifts.com" into { listingTitle, retailer }.
 */
export function parseProductListing(rawListing, rawButtonText = '') {
  const cleaned = String(rawListing ?? '').replace(/\s+/g, ' ').trim();
  const domainMatch = cleaned.match(/\s*[-–—]\s*(Amazon\.com|Etsy\.com|Scienceofgifts\.com|Teespring\.com)\s*$/i);
  let listingTitle = cleaned;
  let retailerFromListing = '';
  if (domainMatch) {
    listingTitle = cleaned.slice(0, domainMatch.index).trim();
    const host = domainMatch[1].toLowerCase();
    if (host.includes('amazon')) retailerFromListing = 'Amazon';
    else if (host.includes('etsy')) retailerFromListing = 'Etsy';
    else if (host.includes('scienceofgifts')) retailerFromListing = 'Science of Gifts Shop';
    else if (host.includes('teespring')) retailerFromListing = 'Teespring';
  }

  const buttonClean = String(rawButtonText ?? '').replace(/\s+/g, ' ').trim();
  let price = '';
  let actionLabel = buttonClean || 'View item';
  const pipeParts = buttonClean.split('|').map((part) => part.trim()).filter(Boolean);
  if (pipeParts.length >= 2) {
    actionLabel = pipeParts[0];
    price = pipeParts[1];
  }

  let retailer = retailerFromListing;
  if (!retailer) {
    if (/amazon/i.test(actionLabel)) retailer = 'Amazon';
    else if (/etsy/i.test(actionLabel)) retailer = 'Etsy';
    else if (/teespring/i.test(actionLabel)) retailer = 'Teespring';
    else if (/shop/i.test(actionLabel)) retailer = 'Science of Gifts Shop';
    else retailer = 'Retailer';
  }

  return {
    listingTitle,
    retailer,
    price,
    actionLabel,
  };
}

/**
 * Deterministic relevance scorer for client-side publication search.
 */
export function scoreSearchEntries(entries, rawQuery) {
  const terms = [...new Set(tokenizeWords(rawQuery))].slice(0, 10);
  if (!terms.length || !Array.isArray(entries)) return [];

  return entries
    .map((entry) => {
      const titleWords = tokenizeWords(entry.title);
      const allWords = tokenizeWords([
        entry.title,
        entry.description,
        entry.kind,
        entry.guideTitle,
        entry.retailer,
        ...(entry.tags || []),
      ].join(' '));

      const termScores = terms.map((term) => {
        if (titleWords.includes(term)) return 5;
        if (titleWords.some((w) => w.startsWith(term))) return 4;
        if (allWords.includes(term)) return 2;
        if (allWords.some((w) => w.startsWith(term))) return 1;
        return 0;
      });

      const score = termScores.every(Boolean)
        ? termScores.reduce((sum, n) => sum + n, 0)
        : 0;

      return { entry, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || String(a.entry.title).localeCompare(String(b.entry.title)))
    .map(({ entry }) => entry);
}

export function validateNewsletterEmail(value) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return { valid: false, message: 'Please enter your email address.' };
  }
  const pattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!pattern.test(trimmed)) {
    return { valid: false, message: 'Please enter a valid email address.' };
  }
  return { valid: true, message: 'Thank you for subscribing. Weekly dispatches will arrive in your inbox.' };
}

export function computeReadingProgress(scrollY, docHeight, viewportHeight) {
  const scrollable = Math.max(1, Number(docHeight) - Number(viewportHeight));
  const ratio = Math.min(1, Math.max(0, Number(scrollY) / scrollable));
  return Math.round(ratio * 1000) / 1000;
}

const CURRENCY_SYMBOLS = {
  USD: '$',
  GBP: '£',
  EUR: '€',
  CAD: 'CA$',
  AUD: 'A$',
  JPY: '¥',
  INR: '₹',
};

/**
 * Formats a verified price with an optional ISO currency code.
 * Returns an empty string when no verified price is available (never fabricates a price).
 */
export function formatOfferPrice(price, currency = 'USD') {
  if (price === null || price === undefined) return '';
  if (typeof price === 'string') {
    const trimmed = price.trim();
    if (!trimmed) return '';
    if (/^[£$€¥₹]|^[A-Z]{2}\$/i.test(trimmed)) return trimmed;
    const numeric = Number(trimmed.replace(/,/g, ''));
    if (!Number.isFinite(numeric)) return trimmed;
    return formatOfferPrice(numeric, currency);
  }
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) return '';
  const code = String(currency || 'USD').toUpperCase();
  const symbol = CURRENCY_SYMBOLS[code] || `${code} `;
  const hasCents = Math.round(price * 100) % 100 !== 0;
  const formattedNumber = hasCents
    ? price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : price.toLocaleString('en-US', { maximumFractionDigits: 0 });
  return `${symbol}${formattedNumber}`;
}

const AVAILABILITY_MAP = {
  in_stock: { status: 'in_stock', label: 'In stock', tone: 'positive' },
  limited: { status: 'limited', label: 'Limited availability', tone: 'caution' },
  check_availability: { status: 'check_availability', label: 'Check availability', tone: 'neutral' },
  unavailable: { status: 'unavailable', label: 'Currently unavailable', tone: 'muted' },
};

/**
 * Normalizes optional availability metadata. Returns null when absent so empty UI is hidden.
 */
export function formatAvailabilityMeta(availability) {
  if (!availability) return null;
  if (typeof availability === 'string') {
    const key = availability.trim().toLowerCase();
    const mapped = AVAILABILITY_MAP[key];
    return mapped ? { ...mapped, note: '' } : null;
  }
  if (typeof availability === 'object') {
    const key = String(availability.status || '').trim().toLowerCase();
    const mapped = AVAILABILITY_MAP[key];
    const note = String(availability.note || '').trim();
    if (!mapped && !note) return null;
    if (!mapped) return { status: 'check_availability', label: note, tone: 'neutral', note: '' };
    return { ...mapped, note };
  }
  return null;
}

/**
 * Preserves affiliate rel attributes (nofollow, sponsored) while ensuring noopener on external links.
 */
export function normalizeRelAttribute(rel, isInternal = false) {
  if (isInternal) return '';
  const tokens = new Set(
    String(rel ?? '')
      .split(/\s+/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean),
  );
  tokens.add('noopener');
  return [...tokens].join(' ');
}

function buildSingleRetailerCta(name, formattedPrice, isUnavailable) {
  const shortName = /^science of gifts shop$/i.test(name) ? 'Shop' : name;
  if (isUnavailable) {
    return `Check availability on ${shortName}`;
  }
  if (formattedPrice) {
    return `View on ${shortName} · ${formattedPrice}`;
  }
  return `Check price on ${shortName}`;
}

/**
 * Normalizes retailer offers from either the structured `retailers` array (Jekyll/Sanity ready)
 * or legacy single-retailer item fields (`productUrl`, `listingTitleRaw`, `buyButtonRaw`, `rel`).
 */
export function normalizeRetailerOffers(item) {
  const parsed = parseProductListing(item?.listingTitleRaw || '', item?.buyButtonRaw || '');

  if (Array.isArray(item?.retailers) && item.retailers.length > 0) {
    return item.retailers
      .filter((r) => r && typeof r.name === 'string' && r.name.trim())
      .map((r) => {
        const name = r.name.trim();
        const url = String(r.url || '').trim();
        const currency = String(r.currency || 'USD').toUpperCase();
        const formattedPrice = formatOfferPrice(r.price, currency);
        const availability = formatAvailabilityMeta(
          r.availability
            ? (typeof r.availability === 'string'
                ? { status: r.availability, note: r.availability_note || '' }
                : r.availability)
            : null,
        );
        const isUnavailable = availability?.status === 'unavailable';
        const isPlaceholder = Boolean(r.is_placeholder);
        const rel = normalizeRelAttribute(r.rel ?? (r.affiliate ? 'nofollow sponsored' : ''), false);
        const note = String(r.note || '').trim();
        const singleCtaLabel = r.cta_label
          ? String(r.cta_label).trim()
          : buildSingleRetailerCta(name, formattedPrice, isUnavailable);
        const rowCtaLabel = r.cta_label
          ? String(r.cta_label).trim()
          : (isUnavailable
              ? (url ? 'Check stock' : 'Unavailable')
              : (formattedPrice ? 'View offer' : 'Check price'));

        return {
          name,
          url,
          currency,
          formattedPrice,
          note,
          availability,
          isUnavailable,
          isPlaceholder,
          rel,
          singleCtaLabel,
          rowCtaLabel,
        };
      });
  }

  const formattedPrice = formatOfferPrice(parsed.price, item?.currency || 'USD');
  const availability = formatAvailabilityMeta(item?.availability);
  const isUnavailable = availability?.status === 'unavailable';
  const rel = normalizeRelAttribute(item?.rel, false);
  const name = parsed.retailer || 'Retailer';
  return [
    {
      name,
      url: String(item?.productUrl || '').trim(),
      currency: String(item?.currency || 'USD').toUpperCase(),
      formattedPrice,
      note: '',
      availability,
      isUnavailable,
      isPlaceholder: false,
      rel,
      singleCtaLabel: buildSingleRetailerCta(name, formattedPrice, isUnavailable),
      rowCtaLabel: formattedPrice ? 'View offer' : 'Check price',
    },
  ];
}

/**
 * Normalizes all optional product detail arrays/flags so empty sections are cleanly omitted.
 */
export function normalizeProductExtensions(item) {
  const specifications = Array.isArray(item?.specifications)
    ? item.specifications
        .filter((s) => s && String(s.label || '').trim() && String(s.value || '').trim())
        .map((s) => ({ label: String(s.label).trim(), value: String(s.value).trim() }))
    : [];

  const variations = Array.isArray(item?.variations)
    ? item.variations
        .map((v) => {
          if (typeof v === 'string' && v.trim()) {
            return { label: 'Option', options: [v.trim()] };
          }
          if (v && String(v.label || '').trim() && Array.isArray(v.options)) {
            const options = v.options.map((o) => String(o || '').trim()).filter(Boolean);
            if (options.length) return { label: String(v.label).trim(), options };
          }
          return null;
        })
        .filter(Boolean)
    : [];

  const buyingConsiderations = Array.isArray(item?.buying_considerations)
    ? item.buying_considerations.map((c) => String(c || '').trim()).filter(Boolean)
    : [];

  const similarProducts = Array.isArray(item?.similar_products)
    ? item.similar_products
        .filter((p) => p && String(p.title || '').trim() && String(p.url || '').trim())
        .map((p) => {
          const isInternal = Boolean(p.is_internal) || String(p.url).startsWith('#') || String(p.url).startsWith('./');
          const formattedPrice = formatOfferPrice(p.price, p.currency || 'USD');
          const retailer = String(p.retailer || '').trim();
          const rel = normalizeRelAttribute(p.rel ?? (p.affiliate ? 'nofollow sponsored' : ''), isInternal);
          const actionLabel = p.action_label
            ? String(p.action_label).trim()
            : isInternal
              ? 'Jump to pick'
              : formattedPrice
                ? `View${retailer ? ` on ${retailer}` : ''} · ${formattedPrice}`
                : `Check price${retailer ? ` on ${retailer}` : ''}`;

          return {
            title: String(p.title).trim(),
            note: String(p.note || '').trim(),
            image: String(p.image || '').trim(),
            imageAlt: String(p.image_alt || p.title).trim(),
            url: String(p.url).trim(),
            retailer,
            formattedPrice,
            isInternal,
            isPlaceholder: Boolean(p.is_placeholder),
            rel,
            actionLabel,
          };
        })
    : [];

  const availability = formatAvailabilityMeta(item?.availability);
  const quickView = Boolean(item?.quick_view);

  return {
    specifications,
    variations,
    buyingConsiderations,
    similarProducts,
    availability,
    quickView,
    hasDossier: specifications.length > 0 || variations.length > 0 || buyingConsiderations.length > 0,
  };
}

/**
 * Classifies an image's natural dimensions into portrait / square / landscape
 * so adaptive product media slots preserve exact proportions without cropping.
 */
export function classifyImageAspect(width, height) {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return { width: 0, height: 0, ratio: 1, orientation: 'square' };
  }
  const ratio = Math.round((w / h) * 1000) / 1000;
  let orientation = 'square';
  if (ratio < 0.9) orientation = 'portrait';
  else if (ratio > 1.12) orientation = 'landscape';
  return { width: Math.round(w), height: Math.round(h), ratio, orientation };
}

/**
 * Normalizes optional original Science of Gifts merchandise metadata (for Add to Cart,
 * variant selection, and dedicated View Product page links). Returns null for affiliate items.
 */
export function normalizeMerchandiseMeta(item) {
  const explicitType = String(item?.product_type || '').trim().toLowerCase();
  const isMerch = explicitType === 'merchandise' || Boolean(item?.is_original_merchandise);
  if (!isMerch) return null;

  const parsed = parseProductListing(item?.listingTitleRaw || '', item?.buyButtonRaw || '');
  const currency = String(item?.currency || 'USD').toUpperCase();
  const rawPrice = item?.price !== undefined && item?.price !== null ? item.price : parsed.price;
  const formattedPrice = formatOfferPrice(rawPrice, currency);
  const numericPrice = typeof rawPrice === 'number'
    ? rawPrice
    : Number(String(rawPrice || '').replace(/[^0-9.]/g, ''));
  const unitPrice = Number.isFinite(numericPrice) && numericPrice > 0 ? numericPrice : 0;

  let variantSelector = null;
  if (item?.variant_selector && String(item.variant_selector.label || '').trim() && Array.isArray(item.variant_selector.options)) {
    const options = item.variant_selector.options.map((o) => String(o || '').trim()).filter(Boolean);
    if (options.length) {
      variantSelector = {
        label: String(item.variant_selector.label).trim(),
        options,
      };
    }
  }

  const availability = formatAvailabilityMeta(item?.availability);
  const isUnavailable = availability?.status === 'unavailable';
  const productUrl = String(item?.view_product_url || item?.productUrl || '').trim();

  return {
    isMerchandise: true,
    sku: String(item?.sku || item?.anchorId || '').trim(),
    productUrl,
    currency,
    unitPrice,
    formattedPrice,
    variantSelector,
    availability,
    isUnavailable,
    collectionLabel: String(item?.collection_label || 'Science of Gifts Original').trim(),
  };
}

/**
 * Computes item count and formatted subtotal for the prototype merchandise cart drawer.
 */
export function calculateCartSubtotal(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return { itemCount: 0, subtotal: 0, formattedSubtotal: '$0' };
  }
  let itemCount = 0;
  let subtotal = 0;
  for (const entry of items) {
    const qty = Math.max(1, Math.floor(Number(entry?.quantity) || 1));
    const unit = Number(entry?.unitPrice);
    itemCount += qty;
    if (Number.isFinite(unit) && unit > 0) {
      subtotal += unit * qty;
    }
  }
  subtotal = Math.round(subtotal * 100) / 100;
  return {
    itemCount,
    subtotal,
    formattedSubtotal: formatOfferPrice(subtotal, 'USD') || '$0',
  };
}


