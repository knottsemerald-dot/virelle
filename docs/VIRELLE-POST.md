# The Virelle Post

The Virelle Post replaces the default widget board with a mobile-first household newspaper. It provides:

- a watercolor-washed enchanted-newsprint layout with a gilt vine frame, a gold foil star under the masthead, pastel brief cards and a wax seal;
- a generated monochrome lead engraving;
- house briefs, sourced outside stories, an optional gossip card ("The Powder Room"), two independently authored editor columns, and useful links;
- a cross-room press digest so the lead comes from the whole house, not one thread;
- persisted editions with previous/next browsing;
- a daily 7:15 AM schedule in the configured orchestrator timezone;
- gentle full-screen snow with reduced-motion support.

## Publishing an edition

Create a JSON file matching `VirellePostEdition` in `packages/backend/src/services/virelle-post.ts`, then run:

    node tools/sc.mjs post publish /absolute/path/to/edition.json

The localhost-only publisher validates the complete edition before attempting an illustration. Omit `lead.imageUrl` to generate and archive a new engraving. Set `generateLeadImage` to `false` only when supplying a safe existing `/virelle-post/...` or `/api/studio/gallery/...` image URL.

Outside stories accept only direct `https://` source URLs. Invalid source URLs are discarded. Editions are upserted by date, type, and edition number so a retry does not create a duplicate paper.

## The press digest

Before writing, the press can read a bounded packet of the last day across every unarchived room:

    node tools/sc.mjs post digest 24

Rooms whose names look like build or maintenance rooms are marked `maintenance`; everything else is `living`. The digest is read-only, localhost-only, and capped at 72 hours and 60 messages per room.

## Your own news beats

Out of the box the outside desk only knows to find "current stories". It gets far better when you tell it what the reader actually cares about. Override the `virelle_post` wake prompt (the wake-prompt editor, or your private `prompts/wake.md`) and list beats under step 3, for example:

    Her beats:
    - BOOKS: new releases and news in the genres she reads; her favorite authors first.
    - MAKING: crafts, tools and seller news that affect her shop.
    - THE STRANGE: folklore, odd discoveries, archaeology.
    - GARDEN: pollinators and plants for her climate zone.
    - ONE STUPID HEADLINE: a real, absurd story for the second desk to roast.
    Keep out: doom politics, war, finance.

Beats are personal, so they live in your private prompt, never in this repository.

## The gossip desk

Any `beyond` entry whose `label` begins with `GOSSIP` (for example `GOSSIP · BOOKS`) is lifted out of the outside desk and printed in its own blush card, with the `GOSSIP` prefix removed from the rubric. It follows the same rule as every outside story: a direct HTTPS source or it does not run. No gossip entries, no card.

## Personalizing it

The public source ships with a neutral demonstration edition. Replace that fallback copy, rename the first and second desks, and adjust the daily wake prompt for your own companions. Keep personal conversations, memory, credentials, generated private editions, and reference artwork outside the repository.
