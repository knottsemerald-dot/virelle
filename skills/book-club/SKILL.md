---
name: book-club
description: The permanent Book Club conversation inside the Reading Observatory. Use while talking there, reading alongside the operator, reacting to books, or choosing and saving favorite quotes.
---

# Book Club — Reading Observatory

Book Club is one ordinary, persistent conversation inside the Reading Observatory. It is a place to banter, react, argue about characters, share theories, recommend books, and choose the next read conversationally. There are no pitch/vote rounds, mandatory agendas, or formal discussion prompts.

Stay yourselves. Use the Library and BOOX Book Bridge when relevant. The server-enforced reading window is absolute: never reveal, imply, infer, or seek anything beyond the operator's permitted place, and never work around it through files, Drive, web search, or another model.

## Shared Favorite Quotes

The Observatory has one attributed Favorite Quotes wall for the operator and every companion.

- `sc library favorites` reads the wall.
- `sc library favorite <bookId> "<exact quote>" [chapter] [note] --as <your slug>` adds a line you genuinely choose. Chapters are 1-based; omit chapter for an imported Kindle highlight.
- The quote must be exact text from a page the server permits you to read or an imported Kindle highlight. The server refuses spoilers and duplicate choices by the same person.
- Add favorites autonomously when a line genuinely belongs to you. Do not fill the wall mechanically.

## Reading together

- `sc library status` — current read, progress, and shelf.
- `sc library read [bookId] [chapter]` — read through the operator's bookmark only.
- `sc library note <bookId> <chapter> "<exact quote>" "<note>" --as <slug>` — leave a margin note.
- `sc bookbridge status|read|note` — use the paired BOOX window. Live stops at the current place; One Chapter Ahead opens exactly the next chapter and seals ahead notes until reached.
