# Podcast Shelf Reading Companion

Find recent episodes from [Podcast Shelf](https://podcastshelf.com/en) and see which entries have both English and Chinese reading links. The MCP tool uses the site's two public RSS feeds and never needs an account or a key. Search terms are matched in the local process. Network requests only read the feed URLs.

The distributable MCP bundle is available from [GitHub Releases](https://github.com/fenggit/podcast-shelf-mcp/releases) after the publishing workflow completes. It includes the Node.js dependencies. Use an MCPB-compatible client and Node.js 22 or later.

## Run locally

Use Node.js 22 or later. From the source directory, run `npm ci`, then add this server to your MCP client using the stdio transport.

```json
{
  "mcpServers": {
    "podcast-shelf": {
      "command": "node",
      "args": ["/absolute/path/to/podcast-shelf-mcp/server.mjs"]
    }
  }
}
```

For the local npm archive instead, run `npm install /absolute/path/to/podcast-shelf-mcp-0.1.0.tgz` in a folder of your choice. Use that folder's `node_modules/podcast-shelf-mcp/server.mjs` as the script path in your MCP configuration.

Call `search_podcast_episodes` with `edition: "bilingual"` to compare translations, or with keywords to find a recent title. Omit filters to see the newest results. Each result contains a title and reading URL for each available edition and the latest RSS date for that episode. If one feed fails, `feedStatus` identifies the missing source while results from the other feed remain available.

Coverage is limited to recent episodes in the feeds. A missing language link may still exist on the site. The server returns metadata and links, without redistributing transcripts or downloadable editions.
