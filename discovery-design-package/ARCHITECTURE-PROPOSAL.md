# Sustainable Discovery Catalog Architecture (Jekyll)

## Goals
- Zero new CMS, zero database, zero external backend service.
- Automatically pick up new and updated `approved-gift-guide` posts without manually duplicating products.
- Preserve full editorial control over featured hero picks, Editor's Selections, themed chapter order, and page copy.
- Reuse the existing cache-only `/api/products/<asin>` live Amazon pricing and Fourthwall merchandise architecture.

## Proposed Structure
1. **Build-Time Catalog Generator (`_plugins/discovery_catalog.rb`)**:
   - Runs during `jekyll build` (`Jekyll::Generator` with `priority :low`).
   - Scans `site.posts` where `layout == 'approved-gift-guide'` (plus `_data/guide_editorial/paris.json` for Paris) and deduplicates products by `asin` → normalized `url` → normalized `title`.
   - Excludes products flagged in `_data/excluded_discovery_items.yml` or missing local images on disk.
   - Attaches `sourceGuides[]` (with `directReviewUrl: "<permalink>#<id>"`) and classification tags (`audience`, `interests`, `appeals`, `giftType`, `budgetTier`).
   - Exposes `site.data['discovery_catalog']` to Liquid templates and writes a lightweight `/discovery-catalog.json` static asset for client-side filtering.
2. **Editorial Curation Config (`_data/curated_discovery.yml`)**:
   - Stores hand-picked `heroFeature`, `editorsSelections[]`, `themedCollections[]`, `unusualDiscoveries[]`, and `relatedGuides[]` for `men` and `women` by canonical product key (`asin:<ASIN>` or `url:...` or `guideSlug#id`).
   - Allows editors to reorder or swap featured picks in one YAML file without touching any guide post.
3. **Shared Discovery Layout (`_layouts/discovery-collection.html`)**:
   - Consumes `_data/curated_discovery.yml` + `site.data['discovery_catalog']` + `_includes/guide/purchase.html` (reusing `data-amazon-offer` and live `/api/products/<asin>` hydration automatically).
