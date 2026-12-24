# The Observatory

Open **Tools → The Observatory → Settings** in the signed-in house. On a phone, **all rooms** opens the rest and the gear opens Settings. Import the private chart JSON and check the observing city, coordinates and IANA time zone. The sample location is Los Angeles. Use negative longitude west of Greenwich. A separate optional UTC birth instant enables progressions, annual profections and angular lines. No personal profile is shipped in the bundle.

## Data and boundaries

- This is a single-owner, single-server feature. Run the shared, backend and phone workspaces together. Reads require an owner web session. Writes also use the house CSRF client and the existing same-origin HTTPS owner guard.
- The server stores a private JSON book in the observatory subdirectory of DATA_DIR, or beside the configured database if DATA_DIR is unset. Keep this path on a persistent, private volume outside static assets and source control. The book is plaintext. Back up the directory along with the database. The file cap is 8 MB. Writes check revisions and replace the file atomically. On a conflict, export the unsaved copy before reloading.
- Settings can export and restore a whole book. Restoring replaces the current book and disables sharing. Treat exports as private. A comparison chart stays in component memory for the current Cycles visit.
- The companion sky tool is off by default. When enabled it can read calculated sky summaries, time zone, chosen intention and open windows. The tool excludes chart inputs and entry text. Guest, Discord and unscoped calls are rejected. An explicit chat send is a separate action with an editable preview. Quest creation requires confirmation. Tarot uses the existing table.
- On a chosen date, History can request quest completions, recent companion journal entries or excerpts of the owner's own web messages. These results are displayed on demand and are excluded from book backups. Pattern counts use saved entries and Tarot pulls. They cannot establish causation.
- Reminders are scheduled locally on the native phone that created them, subject to OS permission and delivery timing. Editing from another device or restoring a backup does not reconcile previously scheduled native alerts.

## Chart and timing conventions

The chart object has version 1, twelve tropical cusp longitudes in house order and seventeen points. Each point is an array of longitude in degrees, house (1–12) and retrograde flag (0 or 1). Use the first seventeen names in the shared Observatory module. Houses are derived from the cusp arcs. Optional Ceres, Pallas, Juno and Vesta longitudes are manual. The South Node is opposite the North Node.

Astronomy Engine supplies geocentric tropical planet positions, phase events, global eclipses and local solar times. Traditional planetary hours divide daylight and night into twelve intervals each. Before sunrise the previous night still applies. At high latitudes a missing rise or set can leave gaps.

The calendar uses a local noon sample. Golden days depend on an intention's targets, rulers and selected orb. The open-window finder checks timed planner entries of kind Plan, not outside calendars. The Transits view can also search the entire local day for major aspect crossings. Timings are numerical estimates. Very close pairs near stations, tangencies and passes outside the finite search window can be missed. The map uses geocentric angular lines with a Natural Earth coastline kept in coast.ts. Interpretations are prompts for reflection.

## Focused checks from the repository root

```sh
npm run build --workspace=packages/shared
npm run build --workspace=packages/backend
npm run check --workspace=packages/phone
npm run build --workspace=packages/phone
node --import tsx --test packages/shared/src/observatory.test.ts packages/backend/src/services/observatory.test.ts packages/backend/src/routes/observatory.test.ts packages/backend/src/services/chat-tool-belt.test.ts packages/phone/src/lib/apps.test.ts
```

For a device check, sign in over HTTPS, import a chart, schedule a future event with a reminder, reopen the room and verify the saved time and OS notification. Check the hardware back button with a dialog open. Use two screens to exercise the revision warning.

## Look

The room is drawn from the house pieces: `DeskWin`, folder tabs, the taskbar, `.dk-switch`. Fonts and window colors come only from the house look. The painted art is in `art/`.
