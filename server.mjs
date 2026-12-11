#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { searchEpisodes } from './feeds.mjs';

const version = z.object({ title: z.string(), url: z.url() }).nullable();
const availability = z.enum(['available', 'unavailable']);
const server = new McpServer(
  { name: 'podcast-shelf', title: 'Podcast Shelf Reading Companion', version: '0.1.0', websiteUrl: 'https://podcastshelf.com/en' },
  { instructions: 'Search recent entries from the two public Podcast Shelf RSS feeds. Results include episode reading links and indicate whether either feed could not be used.' },
);

server.registerTool('search_podcast_episodes', {
  title: 'Find recent podcast editions',
  description: 'Search recent Podcast Shelf feed titles and get paired English and Chinese reading links.',
  inputSchema: {
    query: z.string().trim().max(120).optional().describe('Words to match in either title. Leave empty for recent episodes.'),
    edition: z.enum(['any', 'en', 'zh', 'bilingual']).default('any').describe('Require an English, Chinese, or two-language result.'),
    limit: z.number().int().min(1).max(20).default(10),
  },
  outputSchema: {
    matches: z.array(z.object({ en: version, zh: version, feedDate: z.string().nullable() })),
    totalMatches: z.number().int().nonnegative(),
    feedStatus: z.object({ en: availability, zh: availability }),
    checkedAt: z.iso.datetime(),
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
}, async (input) => {
  try {
    const result = await searchEpisodes(input);
    return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
  } catch {
    return {
      isError: true,
      content: [{ type: 'text', text: 'Podcast Shelf feeds are temporarily unavailable. Please try again later.' }],
    };
  }
});

await server.connect(new StdioServerTransport());
