import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureAmazonAffiliateTag,
  parseLowestUsdPrice,
  resolveVerifiedDisplayPrice,
  resolveReviewLink,
  buildDiscoveryOffers,
  normalizeDiscoveryItem,
  filterDiscoveryCatalog,
  paginateDiscoveryItems,
  computeFacetCounts,
} from '../preview/assets/unified/discovery-utils.mjs';

test('ensureAmazonAffiliateTag appends scienceofgift-20 to Amazon URLs and leaves others untouched', () => {
  const tagged = ensureAmazonAffiliateTag('https://www.amazon.com/dp/031643924X/');
  assert.match(tagged, /tag=scienceofgift-20/);
  assert.equal(
    ensureAmazonAffiliateTag('https://www.etsy.com/listing/12345/poster'),
    'https://www.etsy.com/listing/12345/poster',
  );
  assert.equal(
    ensureAmazonAffiliateTag('https://shop.scienceofgifts.com/products/paris-bag'),
    'https://shop.scienceofgifts.com/products/paris-bag',
  );
});

test('parseLowestUsdPrice handles ranges, prefixes, and missing values', () => {
  assert.equal(parseLowestUsdPrice('$28.95'), 28.95);
  assert.equal(parseLowestUsdPrice('$77.34 to $107.09'), 77.34);
  assert.equal(parseLowestUsdPrice('From $35.68'), 35.68);
  assert.equal(parseLowestUsdPrice(null), null);
  assert.equal(parseLowestUsdPrice('Check price'), null);
});

test('resolveVerifiedDisplayPrice never fabricates static Amazon prices and picks lowest verified non-Amazon price', () => {
  const amazonOnly = {
    retailer: 'amazon',
    priceLabel: '$99.99', // must be ignored for amazon
    retailers: [{ name: 'Amazon', retailer: 'amazon', url: 'https://www.amazon.com/dp/B001/' }],
  };
  assert.deepEqual(resolveVerifiedDisplayPrice(amazonOnly), {
    label: '',
    minUsd: null,
    sourceRetailer: null,
  });

  const multi = {
    retailer: 'amazon',
    priceLabel: null,
    retailers: [
      { name: 'Amazon', retailer: 'amazon', url: 'https://www.amazon.com/dp/B002/' },
      { name: 'Best Buy', retailer: 'bestbuy', url: 'https://bestbuy.com/x', priceLabel: '$196.00' },
      { name: 'B&H Photo Video', retailer: 'bh', url: 'https://bh.com/x', priceLabel: '$179.99' },
    ],
  };
  const resolved = resolveVerifiedDisplayPrice(multi);
  assert.equal(resolved.label, '$179.99');
  assert.equal(resolved.minUsd, 179.99);
  assert.equal(resolved.sourceRetailer, 'B&H Photo Video');
});

test('resolveReviewLink maps local guides to local HTML and remote guides to canonical scienceofgifts.com', () => {
  const local = resolveReviewLink({
    directReviewUrl: '/paris-themed-gifts/#pick-1',
    sourceGuideTitle: 'The Best Gifts For Paris Lovers',
  });
  assert.equal(local.href, '/paris-themed-gifts.html#pick-1');
  assert.equal(local.isExternal, false);

  const remote = resolveReviewLink({
    directReviewUrl: '/gifts-for-singers/#pink-floyd-all-the-songs',
    sourceGuideTitle: '10 Awesome Gifts for Singers and Musicians',
  });
  assert.equal(remote.href, 'https://www.scienceofgifts.com/gifts-for-singers/#pink-floyd-all-the-songs');
  assert.equal(remote.isExternal, true);
});

test('buildDiscoveryOffers formats original merch, Etsy, and Amazon CTAs correctly', () => {
  const orig = buildDiscoveryOffers({
    retailer: 'scienceofgifts',
    url: 'https://shop.scienceofgifts.com/products/paris-bag',
    priceLabel: '$49',
    retailers: [],
  });
  assert.equal(orig[0].ctaLabel, 'Shop · $49');
  assert.equal(orig[0].rel, 'noopener');

  const amz = buildDiscoveryOffers({
    retailer: 'amazon',
    url: 'https://www.amazon.com/dp/B0999/',
    priceLabel: null,
    retailers: [],
  });
  assert.equal(amz[0].ctaLabel, 'Check Price on Amazon');
  assert.equal(amz[0].formattedPrice, '');
  assert.match(amz[0].url, /tag=scienceofgift-20/);
  assert.equal(amz[0].rel, 'nofollow sponsored noopener');
});

test('filterDiscoveryCatalog combines lens, facets, query, and sorting accurately', () => {
  const rawItems = [
    {
      title: 'Pink Floyd: All The Songs',
      recommendationId: 'pf',
      retailer: 'amazon',
      url: 'https://www.amazon.com/dp/031643924X/',
      retailers: [
        { name: 'Amazon', retailer: 'amazon', url: 'https://www.amazon.com/dp/031643924X/' },
        { name: 'Hachette', retailer: 'hachette', url: 'https://hachette.com/pf', priceLabel: '$60.00' },
      ],
      image: { url: '/assets/pink-floyd-all-the-songs.jpg', alt: 'Pink Floyd' },
      classification: {
        audience: 'both',
        interests: ['music-audio', 'books-writing'],
        appeals: ['practical', 'luxury'],
        giftType: 'book-media',
        budgetTier: 'live-amazon',
        editorialScore: 151,
      },
    },
    {
      title: 'Paris Art Themed Candle',
      recommendationId: 'candle',
      retailer: 'scienceofgifts',
      url: 'https://shop.scienceofgifts.com/products/candle',
      priceLabel: '$19',
      retailers: [],
      image: { url: '/assets/paris-candle.jpg', alt: 'Paris Candle' },
      classification: {
        audience: 'both',
        interests: ['travel-culture'],
        appeals: ['creative'],
        giftType: 'original-merch',
        budgetTier: 'under-25',
        editorialScore: 130,
      },
    },
    {
      title: 'Abe Lincoln WPA Poster',
      recommendationId: 'lincoln',
      retailer: 'etsy',
      url: 'https://www.etsy.com/listing/123',
      priceLabel: '$28.95',
      retailers: [],
      image: { url: '/assets/lincoln-poster.jpg', alt: 'Lincoln' },
      classification: {
        audience: 'both',
        interests: ['books-writing', 'art-design-film'],
        appeals: ['creative'],
        giftType: 'keepsake-art',
        budgetTier: '25-50',
        editorialScore: 140,
      },
    },
  ];

  const catalog = rawItems.map((r) => normalizeDiscoveryItem(r, 'test'));

  assert.equal(filterDiscoveryCatalog(catalog, { lens: 'original' }).length, 1);
  assert.equal(filterDiscoveryCatalog(catalog, { lens: 'under-45' }).length, 2);
  assert.equal(filterDiscoveryCatalog(catalog, { interest: 'books-writing', appeal: 'creative' }).length, 1);
  assert.equal(filterDiscoveryCatalog(catalog, { query: 'pink floyd' })[0].title, 'Pink Floyd: All The Songs');
  assert.equal(filterDiscoveryCatalog(catalog, { query: 'nonexistent-xyz' }).length, 0);

  const asc = filterDiscoveryCatalog(catalog, { sort: 'price-asc' });
  assert.equal(asc[0].title, 'Paris Art Themed Candle');
  assert.equal(asc[2].title, 'Pink Floyd: All The Songs');

  const page1 = paginateDiscoveryItems(catalog, 2);
  assert.equal(page1.shown, 2);
  assert.equal(page1.remaining, 1);
  assert.equal(page1.hasMore, true);

  const counts = computeFacetCounts(catalog);
  assert.equal(counts.interests['books-writing'], 2);
  assert.equal(counts.appeals.creative, 2);
});
