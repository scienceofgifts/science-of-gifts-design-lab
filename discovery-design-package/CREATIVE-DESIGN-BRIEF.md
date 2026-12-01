# Science of Gifts — Men's & Women's Discovery Pages: AI Studio Design Brief

## 1. Creative Direction
Combine the editorial warmth of a **premium lifestyle magazine** with the tactile restraint of an **independent curated gift boutique**.
- **Palette (Archival Warm Paper — never stereotypical pink/blue)**:
  - Canvas: `#FAF8F4` (`--sog-canvas`)
  - Card / Paper: `#FFFFFF` (`--sog-paper`)
  - Warm Surface: `#F3EFE7` (`--sog-surface-warm`)
  - Ink Strong: `#1C1B18`, Ink Body: `#2B2925`, Muted: `#6B675E`
  - Primary Accent (Deep Navy): `#1B3D5F`, Hover: `#132C46`, Link: `#224C75`
  - Rules: `#E4DFD5` / `#CCC5B8`
- **Typography**:
  - Display & Editorial Headings: `Fraunces` (serif, `450`–`500` weight)
  - Body & UI: `Plus Jakarta Sans`
  - Price & Spec Indices: `JetBrains Mono` (`tabular-nums`)
- **Anti-Patterns**:
  - No generic 4-column ecommerce grids.
  - No pink-vs-blue gender clichés.
  - No static Amazon prices (Amazon items show live cached USD price via `/api/products/<asin>` or `Check Price` fallback).

## 2. Page Identity & SEO Metadata
- **Gifts For Men**:
  - URL: `/gifts-for-men/`
  - Title: `Gifts For Men` (`seoTitle`: `The Best Gifts for Men`)
  - Meta description: `Thoughtfully curated gifts for men across craft, sound, outdoors, culinary, and design.`
- **Gifts For Women**:
  - URL: `/gifts-for-women/`
  - Title: `Gifts For Women` (`seoTitle`: `Cool Gift Ideas for Women`)
  - Meta description: `An editorial collection of thoughtful gifts for women across travel, literature, art, culinary craft, and design.`

## 3. Shared Chrome & Components (Preserved)
- Use `design-system/header.html` (`_includes/unified/header.html`) and `design-system/footer.html` (`_includes/unified/footer.html`) verbatim—preserving logo, search bar, primary nav, `Saved (0)`, Cart `0`, `Browse Gifts`, and responsive mobile menu.
- Reference `design-system/approved-guide.css` and `design-system/design.css` for all tokens.

## 4. Page Architecture & Editorial Sections
Design **distinct** editorial compositions for `/gifts-for-men/` and `/gifts-for-women/` using `catalog/men-curated.json` and `catalog/women-curated.json` (each with 39 curated featured items + access to the full 897 / 911 eligible catalog in `catalog/full-catalog.json`):
1. **Editorial Hero + Featured Hero Product**: Asymmetric magazine opener introducing the page's point of view alongside 1 hero spotlight pick.
2. **Editor's Selections** (6 picks): Editorial lead cards with rich *Why it Makes a Great Gift* rationale.
3. **Interactive Discovery Filter Bar**: Filter the broader eligible catalog by **Interest / Hobby**, **Appeal** (Practical, Sentimental, Creative, Humorous, Luxury), **Gift Type**, and **Budget Tier** (verified non-Amazon/merchandise tiers + live Amazon pricing).
4. **Themed Collections** (4 distinct editorial chapters per page, 4 picks each):
   - *Men*: Sound & Listening Rooms; Workshop & Everyday Craft; Spirits & Culinary Rituals; Cinema, Sim Racing & Collectibles.
   - *Women*: Travel & City Keepsakes; Literary Salon & Writing Desk; Artisan Jewelry & Studio Objects; Kitchen, Tea & Mindful Rituals.
5. **Unusual & Unexpected Discoveries** (4 picks).
6. **Affordable Gift Ideas** (4 verified picks under $45) & **Premium Gifts** (4 high-craft / verified $45+ picks).
7. **Original Science of Gifts Merchandise** (4 `scienceofgifts` items linking to `shop.scienceofgifts.com` or `/products/...`).
8. **Related Specialist Gift Guides Shelf** (6–8 deep-dive guide cards).

## 5. Required Product Card Actions
Every product card must support:
- **Primary Retailer CTA**: `View on Amazon · $XX.XX` / `Check Price` (preserving `tag=scienceofgift-20`), `View on Etsy · $XX.XX`, or `Shop · $XX` for original merchandise.
- **Read Review**: Direct link to `directReviewUrl` (`<sourceGuideUrl>#<recommendationId>`).
- **Save to Shortlist** (`data-save`) & **Quick View** modal.

## 6. Design Lab Integration Instructions
1. Open the Design Lab repository and create a new route/view (e.g., `/discovery/men` and `/discovery/women`) — **do not overwrite** the approved Paris guide view (`74a9da9`).
2. Import `catalog/men-curated.json`, `catalog/women-curated.json`, and `images/` into the Design Lab's data/public directory.
3. Reuse the existing `Fraunces` / `Plus Jakarta Sans` / `JetBrains Mono` tokens from `design-system/approved-guide.css` and match the shared header/footer from `design-system/header.html` and `design-system/footer.html`.
