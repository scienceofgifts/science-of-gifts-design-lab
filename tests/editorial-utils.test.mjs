import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateReadingMinutes,
  formatEditorialIndex,
  parseProductListing,
  scoreSearchEntries,
  validateNewsletterEmail,
  computeReadingProgress,
  formatOfferPrice,
  formatAvailabilityMeta,
  normalizeRelAttribute,
  normalizeRetailerOffers,
  normalizeProductExtensions,
  classifyImageAspect,
  normalizeMerchandiseMeta,
  calculateCartSubtotal,
} from '../preview/assets/unified/editorial-utils.mjs';

test('estimateReadingMinutes calculates accurate reading duration and floors at 1', () => {
  const shortText = 'Short editorial note.';
  assert.equal(estimateReadingMinutes(shortText), 1);

  const words450 = Array.from({ length: 450 }, () => 'word').join(' ');
  assert.equal(estimateReadingMinutes(`<p>${words450}</p>`, 225), 2);
});

test('formatEditorialIndex produces two-digit tabular strings', () => {
  assert.equal(formatEditorialIndex(1), '01');
  assert.equal(formatEditorialIndex(9), '09');
  assert.equal(formatEditorialIndex(26), '26');
  assert.equal(formatEditorialIndex(-3), '00');
});

test('parseProductListing extracts listing title, retailer, price, and CTA cleanly', () => {
  const shopItem = parseProductListing(
    'Paris Themed Watercolor Style Backpack - Scienceofgifts.com',
    'View on Shop | $44',
  );
  assert.deepEqual(shopItem, {
    listingTitle: 'Paris Themed Watercolor Style Backpack',
    retailer: 'Science of Gifts Shop',
    price: '$44',
    actionLabel: 'View on Shop',
  });

  const amazonItem = parseProductListing(
    'Streets of Paris - Hardcover | Street & Travel Photography Book - Amazon.com',
    'View on Amazon',
  );
  assert.deepEqual(amazonItem, {
    listingTitle: 'Streets of Paris - Hardcover | Street & Travel Photography Book',
    retailer: 'Amazon',
    price: '',
    actionLabel: 'View on Amazon',
  });
});

test('scoreSearchEntries ranks exact title matches ahead of description matches', () => {
  const entries = [
    {
      title: 'The Spotlight Effect in Gift-Giving',
      description: 'Psychology explains why gift-givers obsess over every detail.',
      kind: 'Story',
      url: './the-spotlight-effect.html',
    },
    {
      title: 'Paris Themed Watercolor Style Backpack',
      description: 'An artistic gift spotlighting Parisian architecture.',
      kind: 'Gift Pick',
      url: './paris-themed-gifts.html#pick-1',
    },
  ];
  const results = scoreSearchEntries(entries, 'spotlight');
  assert.equal(results.length, 2);
  assert.equal(results[0].title, 'The Spotlight Effect in Gift-Giving');
  assert.deepEqual(scoreSearchEntries(entries, '   '), []);
});

test('validateNewsletterEmail enforces non-empty valid email syntax', () => {
  assert.equal(validateNewsletterEmail('').valid, false);
  assert.equal(validateNewsletterEmail('not-an-email').valid, false);
  assert.equal(validateNewsletterEmail('reader@scienceofgifts.com').valid, true);
});

test('computeReadingProgress clamps progress ratio between 0 and 1', () => {
  assert.equal(computeReadingProgress(0, 2000, 900), 0);
  assert.equal(computeReadingProgress(550, 2000, 900), 0.5);
  assert.equal(computeReadingProgress(5000, 2000, 900), 1);
});

test('formatOfferPrice handles multi-currency numbers and omits missing prices', () => {
  assert.equal(formatOfferPrice(44, 'USD'), '$44');
  assert.equal(formatOfferPrice(39, 'GBP'), '£39');
  assert.equal(formatOfferPrice(44.5, 'EUR'), '€44.50');
  assert.equal(formatOfferPrice('$29', 'USD'), '$29');
  assert.equal(formatOfferPrice(null, 'USD'), '');
  assert.equal(formatOfferPrice('', 'USD'), '');
});

test('formatAvailabilityMeta normalizes known states and returns null when omitted', () => {
  assert.equal(formatAvailabilityMeta(null), null);
  assert.equal(formatAvailabilityMeta('in_stock').label, 'In stock');
  assert.equal(formatAvailabilityMeta({ status: 'limited', note: 'Low stock' }).tone, 'caution');
  assert.equal(formatAvailabilityMeta('unavailable').tone, 'muted');
});

test('normalizeRetailerOffers handles legacy verified, legacy unverified Check price, and multi-retailer arrays', () => {
  const verified = normalizeRetailerOffers({
    productUrl: 'https://shop.scienceofgifts.com/products/paris-watercolor-art-backpack',
    listingTitleRaw: 'Paris Backpack - Scienceofgifts.com',
    buyButtonRaw: 'View on Shop | $44',
    rel: '',
  });
  assert.equal(verified.length, 1);
  assert.equal(verified[0].singleCtaLabel, 'View on Shop · $44');
  assert.equal(verified[0].rel, 'noopener');

  const unverified = normalizeRetailerOffers({
    productUrl: 'https://www.amazon.com/example',
    listingTitleRaw: 'Streets of Paris - Amazon.com',
    buyButtonRaw: 'View on Amazon',
    rel: 'nofollow sponsored',
  });
  assert.equal(unverified.length, 1);
  assert.equal(unverified[0].singleCtaLabel, 'Check price on Amazon');
  assert.equal(unverified[0].rel, 'nofollow sponsored noopener');

  const multi = normalizeRetailerOffers({
    retailers: [
      { name: 'Publisher Direct', url: 'https://example.com/a', price: 48, currency: 'USD', availability: 'in_stock' },
      { name: 'Marketplace', url: 'https://example.com/b', price: null, affiliate: true },
    ],
  });
  assert.equal(multi.length, 2);
  assert.equal(multi[0].formattedPrice, '$48');
  assert.equal(multi[0].rowCtaLabel, 'View offer');
  assert.equal(multi[1].formattedPrice, '');
  assert.equal(multi[1].rowCtaLabel, 'Check price');
  assert.equal(multi[1].rel, 'nofollow sponsored noopener');
  assert.equal(normalizeRelAttribute('nofollow sponsored', true), '');
});

test('normalizeProductExtensions strips empty entries and reports hasDossier accurately', () => {
  const empty = normalizeProductExtensions({});
  assert.equal(empty.hasDossier, false);
  assert.equal(empty.quickView, false);
  assert.equal(empty.similarProducts.length, 0);

  const populated = normalizeProductExtensions({
    specifications: [{ label: 'Format', value: 'Hardcover' }, { label: '', value: 'Ignored' }],
    variations: [{ label: 'Finish', options: ['Gold', 'Silver'] }],
    buying_considerations: ['Higher price point.'],
    quick_view: true,
  });
  assert.equal(populated.hasDossier, true);
  assert.equal(populated.specifications.length, 1);
  assert.equal(populated.variations.length, 1);
  assert.equal(populated.buyingConsiderations.length, 1);
  assert.equal(populated.quickView, true);
});

test('classifyImageAspect distinguishes portrait, square, and landscape photographs accurately', () => {
  assert.equal(classifyImageAspect(896, 1200).orientation, 'portrait');
  assert.equal(classifyImageAspect(600, 600).orientation, 'square');
  assert.equal(classifyImageAspect(1200, 896).orientation, 'landscape');
  assert.equal(classifyImageAspect(0, 0).orientation, 'square');
});

test('normalizeMerchandiseMeta detects original merchandise and extracts variant selectors', () => {
  assert.equal(normalizeMerchandiseMeta({ productUrl: 'https://www.amazon.com/dp/123' }), null);

  const merch = normalizeMerchandiseMeta({
    anchorId: 'H1',
    product_type: 'merchandise',
    productUrl: 'https://shop.scienceofgifts.com/products/dinosaur-unisex-premium-oversized-hoodie',
    buyButtonRaw: 'View on Shop | $49',
    variant_selector: { label: 'Size', options: ['S', 'M', 'L', 'XL'] },
  });
  assert.equal(merch.isMerchandise, true);
  assert.equal(merch.unitPrice, 49);
  assert.equal(merch.formattedPrice, '$49');
  assert.deepEqual(merch.variantSelector, { label: 'Size', options: ['S', 'M', 'L', 'XL'] });
});

test('calculateCartSubtotal sums quantities and unit prices accurately', () => {
  assert.deepEqual(calculateCartSubtotal([]), { itemCount: 0, subtotal: 0, formattedSubtotal: '$0' });
  const summary = calculateCartSubtotal([
    { unitPrice: 49, quantity: 2 },
    { unitPrice: 19, quantity: 1 },
  ]);
  assert.equal(summary.itemCount, 3);
  assert.equal(summary.subtotal, 117);
  assert.equal(summary.formattedSubtotal, '$117');
});


