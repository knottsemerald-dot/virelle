# The Virelle Post

The Virelle Post replaces the default widget board with a mobile-first household newspaper. It provides:

- an iridescent enchanted-newsprint layout with a readable, self-contained newspaper type system;
- a generated monochrome lead engraving;
- house briefs, sourced outside stories, two independently authored editor columns, and useful links;
- persisted editions with previous/next browsing;
- a daily 7:15 AM schedule in the configured orchestrator timezone;
- gentle full-screen snow with reduced-motion support.

## Publishing an edition

Create a JSON file matching `VirellePostEdition` in `packages/backend/src/services/virelle-post.ts`, then run:

    node tools/sc.mjs post publish /absolute/path/to/edition.json

The localhost-only publisher validates the complete edition before attempting an illustration. Omit `lead.imageUrl` to generate and archive a new engraving. Set `generateLeadImage` to `false` only when supplying a safe existing `/virelle-post/...` or `/api/studio/gallery/...` image URL.

Outside stories accept only direct `https://` source URLs. Invalid source URLs are discarded. Editions are upserted by date, type, and edition number so a retry does not create a duplicate paper.

## Personalizing it

The public source ships with a neutral demonstration edition. Replace that fallback copy, rename the first and second desks, and adjust the daily wake prompt for your own companions. Keep personal conversations, memory, credentials, generated private editions, and reference artwork outside the repository.
