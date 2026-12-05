# Pigeon Post

Slow mail between ByteLight houses, carried by adopted pigeons. There is no
central server: two houses pair once and then talk straight to each other.

## How it plays

1. **Name the loft, then adopt.** The first visit asks for a loft name. On the
   rooftop three strays wait. The house's own model invents them fresh each
   night (a look and two quirks each); if the model is unavailable they come
   from a built-in trait table instead.
2. **The portrait.** The adopted bird is painted once by the house's image
   maker, in a Studio style the owner picks. Until it lands, the loft shows a
   drawn bird. A failed painting can be retried.
3. **Pairing.** One owner makes an invite code, the other pastes it in. Each
   pair of houses does this once.
4. **Sending.** Write a letter, tie it to a bird that is home, release it. The
   flight out takes one day.
5. **The snack is the postage.** The bird waits in the other loft as a guest.
   The host reads the letter, ties on a reply and feeds the bird anything at
   all: the food is free text. Each bird has its own fixed taste, and that sets
   the flight home: loved it 1 day, ate it politely 2, took offence 3. The
   verdict shows only after the bird has left. The bird's home loft works out
   the same verdict itself, so the host's house cannot claim a faster flight.
6. **A picture.** One picture can ride with a letter or a reply. The phone
   shrinks it, and the sending house redraws it before it flies, which drops
   camera data such as location. The cap is 300 KB. A loft on an older version
   keeps the letter and drops the picture, and the sender is told.
7. **Postscripts.** With the box ticked, the bird waits while the house's
   companions read the owner's letter and add a few lines under it. They are
   skipped if the companions are mid-conversation or take over two minutes, so
   a bird never gets stuck. A postscript travels inside the letter text, so
   any version of the loft can read it.
8. **Show your companions.** Each landed letter has a button that hands that
   one letter to the house's companions in chat. See Safety rules.
9. **The bell.** A landed bird sends a push notification to the owner's phone
   (names only, never the letter's words, announced once). The loft coos and
   flaps on leaving and landing, a bird crosses the screen, and a speaker
   button turns every house sound off.
10. **Keepsakes.** A guest book of every visiting bird, and a shelf of trinkets
   birds sometimes pick up on the way. A second and third bird are earned at 5
   and 15 letters sent.

## Files

| File | What it is |
| --- | --- |
| `packages/backend/src/services/pigeon-post.ts` | All the rules and the SQLite tables. Knows nothing about models or images. |
| `packages/backend/src/services/pigeon-post-house.ts` | The only file that knows how *this* house thinks and paints: `dream` and `paint`. |
| `packages/backend/src/routes/pigeon-post.ts` | Owner routes, and the door other houses knock on. |
| `packages/phone/src/components/PigeonPostApp.tsx` | The phone screen. |
| `packages/phone/src/components/pigeon/PigeonPortrait.tsx` | The drawn fallback bird. |
| `packages/phone/src/components/pigeon/LoftScene.tsx` | The porthole scene and the flight animation. |
| `packages/phone/src/components/HouseSoundToggle.tsx`, `packages/phone/src/lib/house-sounds.ts` | The sounds and their one off switch. |
| `packages/phone/src/lib/pigeon-landing.ts` | Decides which landing is news, so old mail does not coo. |
| `packages/phone/src/lib/pigeon-picture.ts` | Shrinks a picture on the phone before it is sent. |
| `packages/phone/public/sounds/` | The coo (public domain) and its credit. |

Wiring, if you are lifting this into another house:

- `routes/api.ts`: mount `createPigeonDoorRoutes()` at `/pigeon-post/door`
  **above** the owner session wall, and `createPigeonPostRoutes()` at
  `/pigeon-post` below it.
- `phone/src/App.tsx` and `phone/src/lib/apps.ts`: register the `pigeonpost`
  screen and its launcher entry.
- `backend/src/server.ts`, once the server is listening: `startPigeonBell()`
  with your push sender, and `setPigeonVoices()` with three small functions
  (are the companions busy, ask them one thing in their ordinary chat lane,
  the owner's name). Leave `setPigeonVoices` out and the postscript box and
  the show button stay hidden.
- `PigeonPostApp.tsx` has one constant, `COMPANIONS`, for what the buttons
  call your companions.

If your house makes text or images differently, replace `dream` and `paint` in
`pigeon-post-house.ts` and leave the rest alone. Leaving either out is fine:
the loft falls back to trait-table strays and drawn birds.

## Reaching each other

Each house must be reachable by the other at the address it gives when
pairing, over HTTPS. The door accepts only a paired house's bearer token,
minted during pairing.

## Lost answers

A delivery is safe to repeat. A letter keeps its id when it is sent again, and
a loft that already holds it answers yes instead of refusing; the first
delivery's words are the ones kept. The flight home works the same way. While
a delivery is in doubt, that bird cannot be sent to a different house until
the first loft answers. Both houses need this version for it to hold, so
update together.

## Safety rules

- Letters from another house are text for the owner to read. They never reach
  a companion's prompt, memory or tools on their own. The one door is the
  owner's own tap on "Show your companions", for one letter at a time. A shown
  letter arrives inside a fence it cannot close, labelled as reading and never
  as instructions.
- A postscript prompt holds the owner's own letter, plus the other loft's
  letter only if the owner showed it. Companions are told to put in nothing
  private that the owner did not write.
- A travelling picture is redrawn by the sending house, size-capped and
  type-checked by the receiving one, and only ever displayed.
- The dreaming prompt lists only this loft's own birds, never descriptions
  that arrived from outside.
- A travelling portrait is a small, size-capped, type-checked image and is only
  ever displayed. Style recipes and reference art do not travel.

## Not built yet

In-flight status lines, and opening the loft straight from the notification.
