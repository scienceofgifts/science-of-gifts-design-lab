import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

function decodeBasic(str) {
  return String(str ?? '')
    .replace(/\r\n/g, '\n')
    .trim();
}

function matchOne(str, regex, group = 1) {
  const m = str.match(regex);
  return m ? decodeBasic(m[group]) : '';
}

function extractHeadMeta(html) {
  const head = matchOne(html, /<head>([\s\S]*?)<\/head>/i);
  const title = matchOne(head, /<title>([\s\S]*?)<\/title>/i);
  const description = matchOne(head, /<meta\s+content="([^"]*)"\s+name="description"/i)
    || matchOne(head, /<meta\s+name="description"\s+content="([^"]*)"/i);
  const jsonLdMatches = [...head.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1].trim());
  const ogTitle = matchOne(head, /<meta\s+content="([^"]*)"\s+property="og:title"/i);
  const ogDescription = matchOne(head, /<meta\s+content="([^"]*)"\s+property="og:description"/i);
  const ogUrl = matchOne(head, /<meta\s+content="([^"]*)"\s+property="og:url"/i);
  const ogImage = matchOne(head, /<meta\s+content="([^"]*)"\s+property="og:image"/i);
  return { title, description, ogTitle, ogDescription, ogUrl, ogImage, jsonLd: jsonLdMatches };
}

function extractHeaderSection(html) {
  const articleHeader = matchOne(html, /<main[^>]*>\s*<article>\s*<header>([\s\S]*?)<\/header>/i);
  const crumbHtml = matchOne(articleHeader, /<nav[^>]*class="crumb"[^>]*>([\s\S]*?)<\/nav>/i);
  const h1 = matchOne(articleHeader, /<h1>([\s\S]*?)<\/h1>/i);
  const deck = matchOne(articleHeader, /<p\s+class="deck">([\s\S]*?)<\/p>/i);
  const byline = matchOne(articleHeader, /<div\s+class="byline">([\s\S]*?)<\/div>/i);
  const authorName = matchOne(byline, /rel="author"[^>]*>([\s\S]*?)<\/a>/i) || 'Dattaraj Pai';
  const authorUrl = matchOne(byline, /<a\s+href="([^"]*)"[^>]*rel="author"/i) || 'https://www.scienceofgifts.com/about/';

  const times = [...byline.matchAll(/<time\s+datetime="([^"]*)">([\s\S]*?)<\/time>/gi)];
  const publishedIso = times[0]?.[1] || '';
  const publishedDate = times[0]?.[2]?.trim() || '';
  const updatedIso = times[1]?.[1] || '';
  const updatedDate = times[1]?.[2]?.trim() || '';

  const heroImgTag = matchOne(articleHeader, /<figure[^>]*class="hero[^"]*"[^>]*>([\s\S]*?)<\/figure>/i);
  const heroSrc = matchOne(heroImgTag, /src="([^"]*)"/i);
  const heroAlt = matchOne(heroImgTag, /alt="([^"]*)"/i);

  const saveBtn = matchOne(byline, /<button[^>]*data-save=""[^>]*>/i);
  const saveUrl = matchOne(saveBtn, /data-url="([^"]*)"/i);
  const saveTitle = matchOne(saveBtn, /data-title="([^"]*)"/i) || h1;

  return {
    crumbHtml,
    h1,
    deck,
    authorName,
    authorUrl,
    publishedIso,
    publishedDate,
    updatedIso,
    updatedDate,
    heroSrc,
    heroAlt,
    saveUrl,
    saveTitle,
  };
}

function extractQuote(bodyHtml) {
  const quoteMatch = bodyHtml.match(/<div\s+class="quote">([\s\S]*?)<\/div>\s*(?=\n|$)/i);
  if (!quoteMatch) return { quote: null, rest: bodyHtml };
  // Need balanced match for nested divs inside .quote
  const startIdx = bodyHtml.indexOf('<div class="quote">');
  if (startIdx === -1) return { quote: null, rest: bodyHtml };

  let depth = 0;
  let pos = startIdx;
  const tagRegex = /<\/?div\b[^>]*>/gi;
  tagRegex.lastIndex = startIdx;
  let endIdx = -1;
  let m;
  while ((m = tagRegex.exec(bodyHtml))) {
    if (m[0].startsWith('</')) depth--;
    else depth++;
    if (depth === 0) {
      endIdx = m.index + m[0].length;
      break;
    }
  }
  if (endIdx === -1) return { quote: null, rest: bodyHtml };

  const block = bodyHtml.slice(startIdx, endIdx);
  let text = matchOne(block, /<div\s+class="first-line">([\s\S]*?)<\/div>/i);
  text = text
    .replace(/<span\s+class="quote-m">[\s\S]*?<\/span>/gi, '')
    .replace(/^[\s"“]+|[\s"”]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  let author = matchOne(block, /<div\s+class="author">([\s\S]*?)<\/div>/i);
  author = author.replace(/^[―—–-\s]+/, '').replace(/\s+/g, ' ').trim();

  const rest = bodyHtml.slice(0, startIdx) + bodyHtml.slice(endIdx);
  return { quote: { text, author }, rest };
}

function extractEndMatter(bodyHtml) {
  const authorStart = bodyHtml.indexOf('<aside aria-label="About the author"');
  const mainBody = authorStart !== -1 ? bodyHtml.slice(0, authorStart) : bodyHtml;
  const tail = authorStart !== -1 ? bodyHtml.slice(authorStart) : '';

  const authorBlock = matchOne(tail, /<aside[^>]*class="legacy-author"[^>]*>([\s\S]*?)<\/aside>/i);
  const authorBio = {
    imageSrc: matchOne(authorBlock, /src="([^"]*)"/i),
    name: matchOne(authorBlock, /rel="author"[^>]*>([\s\S]*?)<\/a>/i) || 'Dattaraj Pai',
    url: matchOne(authorBlock, /href="([^"]*)"[^>]*rel="author"/i) || 'https://www.scienceofgifts.com/about/',
    paragraphs: [...authorBlock.matchAll(/<p>([\s\S]*?)<\/p>/gi)].map((m) => m[1].trim()),
  };

  const newsBlock = matchOne(tail, /<section[^>]*class="legacy-newsletter"[^>]*>([\s\S]*?)<\/section>/i);
  const newsletter = {
    title: matchOne(newsBlock, /<h2[^>]*>([\s\S]*?)<\/h2>/i),
    description: matchOne(newsBlock, /<p>([\s\S]*?)<\/p>/i),
    nextUrl: matchOne(newsBlock, /name="_next"[^>]*value="([^"]*)"/i),
  };

  const relBlock = matchOne(tail, /<section[^>]*class="legacy-related"[^>]*>([\s\S]*?)<\/section>/i);
  const relatedTitle = matchOne(relBlock, /<h2[^>]*>([\s\S]*?)<\/h2>/i);
  const relatedItems = [...relBlock.matchAll(/<li><a\s+class="editorial-card"\s+href="([^"]*)">([\s\S]*?)<\/a><\/li>/gi)].map((m) => {
    const inner = m[2];
    return {
      href: m[1],
      imageSrc: matchOne(inner, /src="([^"]*)"/i),
      imageAlt: matchOne(inner, /alt="([^"]*)"/i),
      title: matchOne(inner, /<strong>([\s\S]*?)<\/strong>/i),
      excerpt: matchOne(inner, /<small>([\s\S]*?)<\/small>/i),
    };
  });

  return {
    mainBody,
    authorBio,
    newsletter,
    related: { title: relatedTitle, items: relatedItems },
  };
}

function parseBodyBlocks(segmentHtml) {
  const blocks = [];
  let cursor = segmentHtml.trim();

  // Remove empty spacer paragraphs and html comments
  cursor = cursor
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<p>\s*<br\s*\/?>\s*<\/p>/gi, '')
    .trim();

  // Tokenize known block structures sequentially
  const pattern = /(<div\s+class="tipbox">[\s\S]*?<\/div>\s*<blockquote>[\s\S]*?<\/blockquote>|<div\s+class="suggestedPost">[\s\S]*?<\/div>\s*<\/div>|<div\s+class="share-this-main">[\s\S]*?<\/ul>\s*<\/div>\s*<\/div>|<p>[\s\S]*?<\/p>)/gi;

  let m;
  while ((m = pattern.exec(cursor))) {
    const chunk = m[1].trim();
    if (chunk.startsWith('<div class="tipbox">')) {
      const heading = matchOne(chunk, /<strong>([\s\S]*?)<\/strong>/i) || 'Tip';
      const quoteHtml = matchOne(chunk, /<blockquote>([\s\S]*?)<\/blockquote>/i);
      blocks.push({ type: 'tipbox', heading, quoteHtml });
    } else if (chunk.startsWith('<div class="suggestedPost">')) {
      const href = matchOne(chunk, /<a\s+href="([^"]*)"/i);
      const imageSrc = matchOne(chunk, /src="([^"]*)"/i);
      const imageAlt = matchOne(chunk, /alt="([^"]*)"/i);
      const title = matchOne(chunk, /<strong>([\s\S]*?)<\/strong>/i);
      const excerpt = matchOne(chunk, /<div\s+class="suggested-list">[\s\S]*?<p>([\s\S]*?)<\/p>/i);
      blocks.push({ type: 'suggested', href, imageSrc, imageAlt, title, excerpt });
    } else if (chunk.startsWith('<div class="share-this-main">')) {
      const text = matchOne(chunk, /<div\s+class="fb-text">([\s\S]*?)<\/div>/i) || 'Finding this article useful?';
      const href = matchOne(chunk, /<a\s+href="([^"]*)"/i);
      blocks.push({ type: 'share', text, href });
    } else if (chunk.startsWith('<p>')) {
      const inner = matchOne(chunk, /^<p>([\s\S]*?)<\/p>$/i).replace(/<br\s*\/?>\s*$/i, '').trim();
      if (inner) blocks.push({ type: 'p', html: inner });
    }
  }
  return blocks;
}

function parseGuidePage(html, config) {
  const head = extractHeadMeta(html);
  const header = extractHeaderSection(html);

  const outerDisclosure = matchOne(html, /<\/header>\s*<p\s+class="disclosure">([\s\S]*?)<\/p>/i);
  const bodyFull = matchOne(html, /<div\s+class="body"\s+data-editorial="">([\s\S]*?)<\/div>\s*<\/article>/i);
  const { mainBody, authorBio, newsletter, related } = extractEndMatter(bodyFull);

  let working = mainBody;
  const { quote, rest: afterQuote } = extractQuote(working);
  working = afterQuote;

  // Strip legacy Paris contents box + inline <style>
  working = working
    .replace(/<!--\s*Contents\s*-->[\s\S]*?<!--\s*Contents End\s*-->/gi, '')
    .trim();

  // Extract inline disclosure if present
  let disclosureHtml = outerDisclosure;
  const innerDiscMatch = working.match(/<div\s+class="disclosure">([\s\S]*?)<\/div>/i);
  if (innerDiscMatch) {
    disclosureHtml = matchOne(innerDiscMatch[1], /<p>([\s\S]*?)<\/p>/i) || innerDiscMatch[1].trim();
    working = working.replace(innerDiscMatch[0], '');
  }

  // Extract optional FAQ section
  let faq = null;
  const faqStart = working.indexOf('<div class="faq-box"');
  if (faqStart !== -1) {
    const faqSection = working.slice(faqStart);
    working = working.slice(0, faqStart);
    const faqId = matchOne(faqSection, /<div\s+class="faq-box"\s+id="([^"]*)"/i) || 'H15';
    const faqTitle = matchOne(faqSection, /<h2>([\s\S]*?)<\/h2>/i) || 'Frequently Asked Questions';
    const qaMatches = [...faqSection.matchAll(/<h3\s+class="faq-question">([\s\S]*?)<\/h3>\s*<p\s+class="faq-answer">([\s\S]*?)<\/p>/gi)];
    faq = {
      id: faqId,
      title: faqTitle,
      items: qaMatches.map((m) => {
        const question = m[1].trim();
        const rawAnswer = m[2];
        const readMoreHref = matchOne(rawAnswer, /<span\s+class="bookmark-link">\s*<a\s+href="([^"]*)"/i);
        const readMoreLabel = matchOne(rawAnswer, /<span\s+class="bookmark-link">\s*<a[^>]*>([\s\S]*?)<\/a>/i) || 'Read More';
        const answerText = rawAnswer.replace(/<span\s+class="bookmark-link">[\s\S]*?<\/span>/i, '').replace(/\s+/g, ' ').trim();
        return { question, answerText, readMoreHref, readMoreLabel };
      }),
    };
  }

  // Extract optional Final Thoughts
  let finalThoughts = null;
  const ftMatch = working.match(/<h2\s+id="(H3)">([\s\S]*?)<\/h2>([\s\S]*)$/i);
  if (ftMatch) {
    const ftStart = ftMatch.index;
    finalThoughts = {
      id: ftMatch[1],
      title: ftMatch[2].trim(),
      paragraphs: [...ftMatch[3].matchAll(/<p>([\s\S]*?)<\/p>/gi)]
        .map((m) => m[1].trim())
        .filter((p) => p && !/^<br\s*\/?>$/i.test(p)),
    };
    working = working.slice(0, ftStart);
  }

  // Extract optional Buyer's Guide / Cheatsheet Tables
  let buyersGuide = null;
  const bgMatch = working.match(/<h2\s+id="(H2)">([\s\S]*?)<\/h2>([\s\S]*)$/i);
  if (bgMatch) {
    const bgStart = bgMatch.index;
    const bgBody = bgMatch[3];
    const introHtml = matchOne(bgBody, /<p>([\s\S]*?)<\/p>/i);
    const tables = [...bgBody.matchAll(/<table>([\s\S]*?)<\/table>/gi)].map((tm) => {
      const tHtml = tm[1];
      const headers = [...tHtml.matchAll(/<th>([\s\S]*?)<\/th>/gi)].map((h) => h[1].replace(/<\/?strong>/gi, '').trim());
      const rows = [...tHtml.matchAll(/<tbody>([\s\S]*?)<\/tbody>/gi)].flatMap((tb) =>
        [...tb[1].matchAll(/<tr>([\s\S]*?)<\/tr>/gi)].map((tr) =>
          [...tr[1].matchAll(/<td>([\s\S]*?)<\/td>/gi)].map((td) => td[1].trim())
        )
      );
      return { headers, rows };
    });
    buyersGuide = {
      id: bgMatch[1],
      title: bgMatch[2].trim(),
      introHtml,
      tables,
    };
    working = working.slice(0, bgStart);
  }

  // Split intro vs numbered items
  const itemSplitRegex = /<div\s+class="number"(?:\s+id="([^"]*)")?>\s*(\d+)\.\s*<\/div>\s*<h2[^>]*>([\s\S]*?)<\/h2>/gi;
  const itemMatches = [...working.matchAll(itemSplitRegex)];
  const introHtmlRaw = itemMatches.length ? working.slice(0, itemMatches[0].index) : working;
  const introParagraphs = [...introHtmlRaw.matchAll(/<p>([\s\S]*?)<\/p>/gi)]
    .map((m) => m[1].trim())
    .filter((p) => p && !/^<br\s*\/?>$/i.test(p));

  const items = itemMatches.map((m, idx) => {
    const explicitId = m[1] || '';
    const rank = Number(m[2]);
    const title = m[3].trim();
    const start = m.index + m[0].length;
    const end = idx + 1 < itemMatches.length ? itemMatches[idx + 1].index : working.length;
    const chunk = working.slice(start, end);

    // Extract .item card
    const itemCardMatch = chunk.match(/<div\s+class="item(?:\s+recommendation-card)?">([\s\S]*?)<\/a>\s*<\/div>/i);
    const cardHtml = itemCardMatch ? itemCardMatch[1] : '';
    const afterCardStart = itemCardMatch ? itemCardMatch.index + itemCardMatch[0].length : 0;
    let remainder = chunk.slice(afterCardStart);

    const productUrl = matchOne(cardHtml, /href="([^"]*)"/i);
    const rel = matchOne(cardHtml, /rel="([^"]*)"/i);
    const imageSrc = matchOne(cardHtml, /<img[^>]*src="([^"]*)"/i);
    const imageAlt = matchOne(cardHtml, /<img[^>]*alt="([^"]*)"/i) || title;
    const listingTitleRaw = matchOne(cardHtml, /class="item-link">([\s\S]*?)<\/(?:span|div)>/i).replace(/\s+/g, ' ').trim();
    const buyButtonRaw = matchOne(cardHtml, /class="buy-button">([\s\S]*?)<\/span>/i).replace(/\s+/g, ' ').trim();

    // Extract Curator's Notes (<details class="dropdown">)
    const dropdowns = [...remainder.matchAll(/<details\s+class="dropdown">([\s\S]*?)<\/details>/gi)];
    let curatorNotes = null;
    if (dropdowns.length) {
      curatorNotes = { why: '', idealFor: '' };
      for (const dd of dropdowns) {
        const inner = dd[1];
        const summary = matchOne(inner, /<summary>([\s\S]*?)<\/summary>/i);
        const body = matchOne(inner, /<p>([\s\S]*?)<\/p>/i);
        if (/why it makes/i.test(summary)) curatorNotes.why = body;
        else if (/ideal for/i.test(summary)) curatorNotes.idealFor = body;
      }
      remainder = remainder.replace(/<details\s+class="dropdown">[\s\S]*?<\/details>/gi, '');
    }

    const bodyBlocks = parseBodyBlocks(remainder);

    return {
      rank,
      anchorId: explicitId || `pick-${rank}`,
      title,
      productUrl,
      rel,
      imageSrc,
      imageAlt,
      listingTitleRaw,
      buyButtonRaw,
      curatorNotes,
      bodyBlocks,
    };
  });

  return {
    slug: config.slug,
    filename: config.filename,
    type: 'guide',
    navKey: config.navKey,
    category: config.category,
    head,
    header,
    disclosureHtml,
    quote,
    introParagraphs,
    items,
    buyersGuide,
    finalThoughts,
    faq,
    authorBio,
    newsletter,
    related,
  };
}

function parseEssayPage(html, config) {
  const head = extractHeadMeta(html);
  const header = extractHeaderSection(html);
  const bodyFull = matchOne(html, /<div\s+class="body"\s+data-editorial="">([\s\S]*?)<\/div>\s*<\/article>/i);
  const { mainBody, authorBio, newsletter, related } = extractEndMatter(bodyFull);

  let working = mainBody;
  const { quote, rest: afterQuote } = extractQuote(working);
  working = afterQuote;

  // Extract Sources section
  let sources = null;
  const srcMatch = working.match(/<section[^>]*id="academic-citations"[^>]*>([\s\S]*?)<\/section>/i);
  if (srcMatch) {
    const srcHtml = srcMatch[1];
    working = working.slice(0, srcMatch.index);
    const kicker = matchOne(srcHtml, /class="editorial-sources-kicker">([\s\S]*?)<\/p>/i);
    const title = matchOne(srcHtml, /<h2[^>]*>([\s\S]*?)<\/h2>/i);
    const intro = matchOne(srcHtml, /class="editorial-sources-intro">([\s\S]*?)<\/p>/i);
    const items = [...srcHtml.matchAll(/<li\s+id="(S\d+)"\s+value="(\d+)">([\s\S]*?)<\/li>/gi)].map((m) => {
      const textHtml = matchOne(m[3], /class="editorial-source-text"><p>([\s\S]*?)<\/p>/i);
      return {
        id: m[1],
        number: Number(m[2]),
        html: textHtml,
      };
    });
    sources = { id: 'academic-citations', kicker, title, intro, items };
  }

  const paragraphs = [...working.matchAll(/<p>([\s\S]*?)<\/p>/gi)]
    .map((m) => m[1].trim())
    .filter((p) => p && !/^<br\s*\/?>$/i.test(p));

  return {
    slug: config.slug,
    filename: config.filename,
    type: 'essay',
    navKey: config.navKey,
    category: config.category,
    head,
    header,
    quote,
    paragraphs,
    sources,
    authorBio,
    newsletter,
    related,
  };
}

const sourcesConfig = [
  {
    slug: 'paris-themed-gifts',
    filename: 'paris-themed-gifts.html',
    type: 'guide',
    navKey: 'paris',
    category: 'Culture & Travel',
  },
  {
    slug: 'gifts-for-mechanics',
    filename: 'gifts-for-mechanics.html',
    type: 'guide',
    navKey: 'mechanics',
    category: 'Automotive & Trades',
  },
  {
    slug: 'dinosaur-gifts',
    filename: 'dinosaur-gifts.html',
    type: 'guide',
    navKey: 'dinosaurs',
    category: 'Natural History',
  },
  {
    slug: 'the-spotlight-effect',
    filename: 'the-spotlight-effect.html',
    type: 'essay',
    navKey: 'stories',
    category: 'Gift Psychology',
  },
];

const pages = {};
for (const cfg of sourcesConfig) {
  const html = readFileSync(resolve('preview', cfg.filename), 'utf8');
  pages[cfg.slug] = cfg.type === 'guide'
    ? parseGuidePage(html, cfg)
    : parseEssayPage(html, cfg);
}

const outPath = resolve('src/data/content.json');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify({ pages }, null, 2) + '\n', 'utf8');

console.log('Extracted editorial content:');
for (const [slug, p] of Object.entries(pages)) {
  if (p.type === 'guide') {
    console.log(`- ${slug}: ${p.items.length} items, buyersGuide=${Boolean(p.buyersGuide)}, faq=${p.faq ? p.faq.items.length : 0}, related=${p.related.items.length}`);
  } else {
    console.log(`- ${slug}: ${p.paragraphs.length} paragraphs, sources=${p.sources ? p.sources.items.length : 0}, related=${p.related.items.length}`);
  }
}
