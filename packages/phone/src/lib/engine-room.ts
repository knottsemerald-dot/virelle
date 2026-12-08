// The Engine Room: one drawer folder for the house's plumbing, so the drawer
// itself is only the rooms the owner actually lives in. Nothing is removed:
// every app inside still opens the same way and still turns up in search.

export const ENGINE_ROOM_ID = 'engineroom';

/** Diagnostics, wiring and inventories. Rooms for living in never go here. */
export const ENGINE_ROOM_APP_IDS: readonly string[] = ['status', 'integrations', 'agent', 'packs', 'xray', 'artifacts'];

export const inEngineRoom = (id: string) => ENGINE_ROOM_APP_IDS.includes(id);

/**
 * Fit the folder into a drawer the owner has already arranged, without moving
 * anything else: the folder takes the place of the first tile that went inside
 * it, and the other tiles that went inside leave gaps where they were.
 */
export function withEngineRoom(layout: Array<string | null> | null): Array<string | null> | null {
  if (!layout) return null;
  let placed = layout.includes(ENGINE_ROOM_ID);
  return layout.map((slot) => {
    if (!slot || !inEngineRoom(slot)) return slot;
    if (placed) return null;
    placed = true;
    return ENGINE_ROOM_ID;
  });
}
