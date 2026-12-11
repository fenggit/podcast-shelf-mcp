import Parser from 'rss-parser';

const feeds = {
  en: 'https://podcastshelf.com/en/feed.xml',
  zh: 'https://podcastshelf.com/zh/feed.xml',
};
const parser = new Parser();
const feedSizeLimit = 1024 * 1024;
const cacheDuration = 60_000;
let cachedSnapshot;

async function readFeed(source) {
  const response = await fetch(source, {
    headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
    redirect: 'error',
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok || !response.body) {
    throw new Error('Feed request failed');
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > feedSizeLimit) throw new Error('Feed exceeded the supported size');
    chunks.push(chunk);
  }

  const xml = Buffer.concat(chunks).toString('utf8');
  if (/<!DOCTYPE/i.test(xml)) throw new Error('RSS feed with a document type is not supported');
  return (await parser.parseString(xml)).items;
}

function normalizeItem(item, edition) {
  if (typeof item.title !== 'string' || typeof item.link !== 'string') return null;
  const title = item.title.trim();
  if (!title) return null;

  const match = /^https:\/\/podcastshelf\.com\/(en|zh)\/(podcasts\/[^?#\s]+)(?:[?#].*)?$/.exec(item.link.trim());
  if (!match || match[1] !== edition) return null;

  const path = match[2].replace(/\/+$/, '');
  const timestamp = Date.parse(item.isoDate ?? item.pubDate ?? '');
  return {
    path,
    version: { title, url: `https://podcastshelf.com/${edition}/${path}` },
    timestamp: Number.isFinite(timestamp) ? timestamp : null,
  };
}

async function readSnapshot() {
  const editions = Object.keys(feeds);
  const results = await Promise.allSettled(editions.map((edition) => readFeed(feeds[edition])));
  const episodes = new Map();
  const feedStatus = { en: 'unavailable', zh: 'unavailable' };

  for (const [index, result] of results.entries()) {
    if (result.status !== 'fulfilled') continue;
    const edition = editions[index];

    for (const item of result.value) {
      const entry = normalizeItem(item, edition);
      if (!entry) continue;
      feedStatus[edition] = 'available';

      const episode = episodes.get(entry.path) ?? { en: null, zh: null, timestamp: null };
      if (episode[edition]) continue;
      episode[edition] = entry.version;
      if (entry.timestamp !== null && (episode.timestamp === null || entry.timestamp > episode.timestamp)) {
        episode.timestamp = entry.timestamp;
      }
      episodes.set(entry.path, episode);
    }
  }

  if (!episodes.size) throw new Error('Neither feed returned usable episode links');
  const earliestDate = Number.MIN_SAFE_INTEGER;
  const ordered = [...episodes.values()].sort((a, b) => (b.timestamp ?? earliestDate) - (a.timestamp ?? earliestDate));
  return { ordered, feedStatus, checkedAt: new Date().toISOString() };
}

function snapshot() {
  if (!cachedSnapshot || Date.now() >= cachedSnapshot.expires) {
    const request = readSnapshot().catch((error) => {
      if (cachedSnapshot?.request === request) cachedSnapshot = undefined;
      throw error;
    });
    cachedSnapshot = { request, expires: Date.now() + cacheDuration };
  }
  return cachedSnapshot.request;
}

export async function searchEpisodes({ query, edition, limit }) {
  const { ordered, feedStatus, checkedAt } = await snapshot();
  const terms = (query ?? '').normalize('NFKC').toLowerCase().split(/\s+/u).filter(Boolean);
  const matches = ordered.filter((episode) => {
    if (edition === 'bilingual' && (!episode.en || !episode.zh)) return false;
    if ((edition === 'en' || edition === 'zh') && !episode[edition]) return false;

    const titles = [episode.en?.title, episode.zh?.title].filter(Boolean).join('\n').normalize('NFKC').toLowerCase();
    return terms.every((term) => titles.includes(term));
  });

  return {
    matches: matches.slice(0, limit).map(({ en, zh, timestamp }) => ({
      en,
      zh,
      feedDate: timestamp === null ? null : new Date(timestamp).toISOString().slice(0, 10),
    })),
    totalMatches: matches.length,
    feedStatus,
    checkedAt,
  };
}
