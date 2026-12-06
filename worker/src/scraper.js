/**
 * Streaming HTML scraper for leiloesbr.com.br using Cloudflare Workers HTMLRewriter.
 * Never buffers full HTML pages in memory to stay well under the 10 ms Free-tier CPU cap.
 */

const BASE_URL = "https://www.leiloesbr.com.br";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const VALID_SOURCES = new Set(["andamento", "pos"]);
const VALID_COUNTS = new Set([21, 42, 84, 126]);

/**
 * Normalize text by lowercasing and removing diacritics for accent-insensitive matching.
 * @param {string} value
 * @returns {string}
 */
export function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Decode common HTML entities safely.
 * @param {string} str
 * @returns {string}
 */
export function decodeHtmlEntities(str) {
  if (!str || !str.includes("&")) return str || "";
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCharCode(code) : _;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : _;
    });
}

/**
 * Parse Brazilian currency like "R$ 1.250,50" into integer cents (125050).
 * Returns null when missing or unparseable.
 * @param {string} raw
 * @returns {number | null}
 */
export function parsePriceCents(raw) {
  if (!raw) return null;
  const cleaned = String(raw).replace(/\s+/g, " ").trim();
  const match = cleaned.match(/(\d[\d.]*)(?:,(\d{1,2}))?/);
  if (!match) return null;
  const intPart = match[1].replace(/\./g, "");
  const decPart = (match[2] || "00").padEnd(2, "0").slice(0, 2);
  const cents = Number(intPart) * 100 + Number(decPart);
  return Number.isFinite(cents) ? cents : null;
}

/**
 * Parse leiloesbr date strings such as "7/12/2026 - 15h - SP" or "7/12/2026 - 18:30h - RJ"
 * in Brasilia time (UTC-3) into ISO UTC timestamp and state UF.
 * @param {string} raw
 * @returns {{ auctionAt: string | null, stateUf: string }}
 */
export function parseAuctionDate(raw) {
  const cleaned = String(raw || "").replace(/\s+/g, " ").trim();
  if (!cleaned) return { auctionAt: null, stateUf: "" };

  const ufMatch = cleaned.match(/\b([A-Z]{2})\s*$/);
  const stateUf = ufMatch ? ufMatch[1] : "";

  const dateMatch = cleaned.match(
    /(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s*-\s*(\d{1,2})(?::(\d{2}))?h)?/i
  );
  if (!dateMatch) {
    return { auctionAt: null, stateUf };
  }

  const day = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const year = Number(dateMatch[3]);
  const hour = dateMatch[4] !== undefined ? Number(dateMatch[4]) : 12;
  const minute = dateMatch[5] !== undefined ? Number(dateMatch[5]) : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return { auctionAt: null, stateUf };
  }

  // Brasilia time is UTC-3 (add 3 hours to convert local BRT to UTC).
  const utcMs = Date.UTC(year, month - 1, day, hour + 3, minute, 0);
  if (!Number.isFinite(utcMs)) {
    return { auctionAt: null, stateUf };
  }
  return {
    auctionAt: new Date(utcMs).toISOString(),
    stateUf,
  };
}

/**
 * Build the leiloesbr.com.br search URL for a saved search configuration.
 * @param {object} search
 * @param {number} itemsPerFetch
 * @returns {string}
 */
export function buildSearchUrl(search, itemsPerFetch = 84) {
  const source = VALID_SOURCES.has(search.source) ? search.source : "andamento";
  const count = VALID_COUNTS.has(Number(itemsPerFetch))
    ? Number(itemsPerFetch)
    : 84;
  const uf =
    search.uf && search.uf !== "*"
      ? String(search.uf).trim().toUpperCase()
      : "*";
  const keyword = String(search.keyword || "").trim();
  const sortMode = String(search.sort_mode || "1") === "10" ? "10" : "1";

  const params = new URLSearchParams();
  if (source === "pos") {
    params.set("pesquisa", keyword);
    params.set("ga", "*");
    params.set("uf", uf);
    params.set("v", String(count));
    params.set("b", "0");
    params.set("gbl", "2");
    params.set("tp", "|");
    return `${BASE_URL}/buscapos.asp?${params.toString()}`;
  }

  params.set("op", sortMode);
  params.set("pesquisa", keyword);
  params.set("ga", "*");
  params.set("uf", uf);
  params.set("v", String(count));
  params.set("b", "0");
  params.set("gbl", "0");
  params.set("tp", "|");

  const minPrice =
    search.min_price !== null &&
    search.min_price !== undefined &&
    search.min_price !== ""
      ? Number(search.min_price)
      : null;
  const maxPrice =
    search.max_price !== null &&
    search.max_price !== undefined &&
    search.max_price !== ""
      ? Number(search.max_price)
      : null;

  if (minPrice !== null || maxPrice !== null) {
    const lo = minPrice !== null && Number.isFinite(minPrice) ? Math.max(0, Math.floor(minPrice)) : 0;
    const hi = maxPrice !== null && Number.isFinite(maxPrice) ? Math.max(0, Math.floor(maxPrice)) : "";
    params.set("range", `${lo}|${hi}`);
  }

  return `${BASE_URL}/busca_andamento.asp?${params.toString()}`;
}

/**
 * Parse abre_catalogo.asp?t=1|<host>|<auctionId>|<pieceId> href into structured IDs and URL.
 * @param {string} href
 * @returns {{ pieceId: string, auctionId: string, catalogUrl: string } | null}
 */
function parseCatalogHref(href) {
  if (!href) return null;
  const decoded = decodeHtmlEntities(href).trim();
  const absUrl = decoded.startsWith("http")
    ? decoded
    : `${BASE_URL}/${decoded.replace(/^\/+/, "")}`;

  const qIdx = decoded.indexOf("t=1|");
  if (qIdx === -1) return null;
  const parts = decoded.slice(qIdx + 4).split("|");
  if (parts.length < 3) return null;
  const auctionId = parts[1].trim();
  const pieceId = parts[2].replace(/[^\d]/g, "").trim();
  if (!pieceId) return null;
  return {
    pieceId,
    auctionId: auctionId || "0",
    catalogUrl: absUrl,
  };
}

/**
 * Parse exclude_terms comma/newline-separated string into normalized tokens.
 * @param {string} excludeTerms
 * @returns {string[]}
 */
export function parseExcludeTokens(excludeTerms) {
  if (!excludeTerms) return [];
  return String(excludeTerms)
    .split(/[,;\n]+/)
    .map((t) => normalizeText(t))
    .filter(Boolean);
}

/**
 * Pre-compile search filters once per scrape/prune pass to avoid repeated normalization.
 * @param {object} search
 * @returns {{ excludes: string[], searchUf: string, minPriceCents: number | null, maxPriceCents: number | null }}
 */
export function compileSearchFilter(search) {
  const excludes = parseExcludeTokens(search?.exclude_terms);
  const searchUf =
    search?.uf && search.uf !== "*"
      ? String(search.uf).trim().toUpperCase()
      : "";
  const minPriceCents =
    search?.min_price !== null &&
    search?.min_price !== undefined &&
    search?.min_price !== ""
      ? Number(search.min_price) * 100
      : null;
  const maxPriceCents =
    search?.max_price !== null &&
    search?.max_price !== undefined &&
    search?.max_price !== ""
      ? Number(search.max_price) * 100
      : null;
  return {
    excludes,
    searchUf,
    minPriceCents: minPriceCents !== null && Number.isFinite(minPriceCents) ? minPriceCents : null,
    maxPriceCents: maxPriceCents !== null && Number.isFinite(maxPriceCents) ? maxPriceCents : null,
  };
}

/**
 * Shared filter check for both live scraping and DB pruning after search edits.
 * Evaluates excluded words, min/max price, and optional UF state filter.
 * @param {object} item
 * @param {object} search
 * @param {ReturnType<typeof compileSearchFilter> | null} [compiled]
 * @returns {boolean}
 */
export function itemMatchesSearchFilters(item, search, compiled = null) {
  const { excludes, searchUf, minPriceCents, maxPriceCents } =
    compiled || compileSearchFilter(search);

  if (excludes.length > 0) {
    const haystack = normalizeText(`${item?.title || ""} ${item?.auction_house || ""}`);
    if (excludes.some((ex) => haystack.includes(ex))) return false;
  }

  const itemUf = String(item?.state_uf || "").trim().toUpperCase();
  if (searchUf && itemUf && itemUf !== searchUf) {
    return false;
  }

  if (item?.price_cents !== null && item?.price_cents !== undefined) {
    const cents = Number(item.price_cents);
    if (Number.isFinite(cents)) {
      if (minPriceCents !== null && cents < minPriceCents) {
        return false;
      }
      if (maxPriceCents !== null && cents > maxPriceCents) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Scrape a saved search page from leiloesbr.com.br via streaming HTMLRewriter.
 * @param {object} search
 * @param {number} itemsPerFetch
 * @returns {Promise<{ items: Array<object>, totalRemoteCount: number, sourceUrl: string, durationMs: number }>}
 */
export async function scrapeSearch(search, itemsPerFetch = 84) {
  const startedAt = Date.now();
  const sourceUrl = buildSearchUrl(search, itemsPerFetch);

  const response = await fetch(sourceUrl, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`leiloesbr returned HTTP ${response.status}`);
  }

  let totalCountBuf = "";
  const rawCards = [];
  let currentCard = null;

  const finalizeCard = (card) => {
    if (!card || card._finalized) return;
    card._finalized = true;

    const catalog = parseCatalogHref(card.href);
    if (!catalog) return;

    const title = decodeHtmlEntities(
      card.imgAlt || card.linkTitle || card.h3Text || ""
    )
      .replace(/\s+/g, " ")
      .trim();
    if (!title) return;

    const imageUrl = decodeHtmlEntities(card.imgSrc || "").trim();
    const priceCents = parsePriceCents(card.priceText);
    const badge = decodeHtmlEntities(card.badgeText || "")
      .replace(/\s+/g, " ")
      .trim();
    const auctionDateRaw = decodeHtmlEntities(card.dateInfoText || "")
      .replace(/\s+/g, " ")
      .trim();
    const { auctionAt, stateUf: parsedUf } = parseAuctionDate(auctionDateRaw);
    const stateUf = decodeHtmlEntities(card.ufText || "")
      .replace(/\s+/g, "")
      .toUpperCase() || parsedUf;

    const auctionHouse = decodeHtmlEntities(card.houseText || "")
      .replace(/\s+/g, " ")
      .trim();
    let auctionHouseUrl = decodeHtmlEntities(card.houseHref || "").trim();
    if (auctionHouseUrl && !auctionHouseUrl.startsWith("http")) {
      auctionHouseUrl = `https://${auctionHouseUrl.replace(/^\/+/, "")}`;
    }

    rawCards.push({
      piece_id: catalog.pieceId,
      auction_id: catalog.auctionId,
      title,
      image_url: imageUrl,
      catalog_url: catalog.catalogUrl,
      auction_house: auctionHouse,
      auction_house_url: auctionHouseUrl,
      state_uf: stateUf,
      auction_date_raw: auctionDateRaw,
      auction_at: auctionAt,
      price_cents: priceCents,
      badge,
    });
  };

  const rewriter = new HTMLRewriter()
    .on("p.mb-3.h3 span.number", {
      text(chunk) {
        if (chunk.text) totalCountBuf += chunk.text;
      },
    })
    .on("div.col-md-3.px-2.mostbidded", {
      element(el) {
        if (currentCard) finalizeCard(currentCard);
        const card = {
          href: "",
          imgSrc: "",
          imgAlt: "",
          linkTitle: "",
          h3Text: "",
          priceText: "",
          badgeText: "",
          dateInfoText: "",
          ufText: "",
          houseText: "",
          houseHref: "",
          _inHouseLink: false,
          _finalized: false,
        };
        currentCard = card;
        el.onEndTag(() => {
          finalizeCard(card);
          if (currentCard === card) currentCard = null;
        });
      },
    })
    .on(".mostbidded a.stretched-link", {
      element(el) {
        if (!currentCard) return;
        const href = el.getAttribute("href");
        if (href) currentCard.href = href;
      },
    })
    .on(".mostbidded div.product-image > img", {
      element(el) {
        if (!currentCard) return;
        const src = el.getAttribute("src");
        const alt = el.getAttribute("alt");
        if (src) currentCard.imgSrc = src;
        if (alt) currentCard.imgAlt = alt;
      },
    })
    .on(".mostbidded div.sale-flash", {
      text(chunk) {
        if (currentCard && chunk.text) currentCard.badgeText += chunk.text;
      },
    })
    .on(".mostbidded div.product-title a", {
      element(el) {
        if (!currentCard) return;
        const titleAttr = el.getAttribute("title");
        if (titleAttr) currentCard.linkTitle = titleAttr;
        if (!currentCard.href) {
          const href = el.getAttribute("href");
          if (href && href.includes("abre_catalogo.asp")) {
            currentCard.href = href;
          }
        }
      },
    })
    .on(".mostbidded div.product-title h3", {
      text(chunk) {
        if (currentCard && chunk.text) currentCard.h3Text += chunk.text;
      },
    })
    .on(".mostbidded div.venda-price", {
      text(chunk) {
        if (currentCard && chunk.text) currentCard.priceText += chunk.text;
      },
    })
    .on(".mostbidded div.mostbidded__info", {
      text(chunk) {
        if (currentCard && !currentCard._inHouseLink && chunk.text) {
          currentCard.dateInfoText += chunk.text;
        }
      },
    })
    .on(".mostbidded span.pesq-uf", {
      text(chunk) {
        if (currentCard && chunk.text) currentCard.ufText += chunk.text;
      },
    })
    .on(".mostbidded div.mostbidded__info a", {
      element(el) {
        if (!currentCard) return;
        const card = currentCard;
        card._inHouseLink = true;
        const href = el.getAttribute("href");
        if (href) card.houseHref = href;
        el.onEndTag(() => {
          card._inHouseLink = false;
        });
      },
      text(chunk) {
        if (currentCard && chunk.text) currentCard.houseText += chunk.text;
      },
    })
    .on(".mostbidded div.ellipsis-overflow a", {
      element(el) {
        if (!currentCard) return;
        const href = el.getAttribute("href");
        if (href && !currentCard.houseHref) currentCard.houseHref = href;
      },
      text(chunk) {
        if (currentCard && chunk.text) currentCard.houseText += chunk.text;
      },
    });

  const transformed = rewriter.transform(response);
  if (transformed.body) {
    const reader = transformed.body.getReader();
    while (true) {
      const { done } = await reader.read();
      if (done) break;
    }
  }
  if (currentCard) finalizeCard(currentCard);

  const totalDigits = totalCountBuf.replace(/[^\d]/g, "");
  const totalRemoteCount = totalDigits ? Number(totalDigits) : rawCards.length;

  // Deduplicate by piece_id and apply exclude_terms, UF, and price filters
  const compiledFilter = compileSearchFilter(search);
  const deduped = [];
  const seenIds = new Set();
  for (const item of rawCards) {
    if (seenIds.has(item.piece_id)) continue;
    seenIds.add(item.piece_id);
    if (!itemMatchesSearchFilters(item, search, compiledFilter)) continue;
    deduped.push(item);
  }

  return {
    items: deduped,
    totalRemoteCount,
    sourceUrl,
    durationMs: Date.now() - startedAt,
  };
}
