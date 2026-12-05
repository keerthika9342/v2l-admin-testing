# Events -> Games rename + Tournament Stages — admin-v2l changelog

Validated with `npx tsc -b --noEmit` (clean) and a full `npm run build`
(clean) against the actual backend contract in the paired `backend-v2l`
update.

## Renamed
- `src/api/events.ts` -> `src/api/games.ts` — `Event`->`Game` types,
  `event_type`->`game_type`, `event`->`game` FK fields throughout, calls
  now hit `/api/games/...` (the backend still serves `/api/events/...` as
  an alias, so nothing breaks mid-rollout).
- `src/pages/events/AdminEventsPage.tsx` -> `src/pages/games/AdminGamesPage.tsx`.
- Route `/events` -> `/games`, nav label, i18n keys (`nav.events` ->
  `nav.games`) updated in `AdminLayout.tsx` / `en.json` / `ta.json`.

## New in AdminGamesPage.tsx
Each tournament row now has a **Manage** button opening a bracket panel:
- Create sub-tournaments under an Initial Match bracket (e.g. "3 with
  prefix demo" -> demo1/demo2/demo3).
- Schedule a 2-team fixture directly under any tournament stage (bracket,
  sub-tournament, semi-final, final) — separate from the peer-to-peer
  Challenge flow.
- Standings table: Played/Won/Lost/Tied/Points/Net Run Rate.
- "Seed from Standings" — auto-creates the next stage (Semi Final from an
  Initial Match bracket, Final from a Semi Final) with matches paired by
  rank, and lets you set the venue/date/time for that stage explicitly
  (not inherited from the bracket).
- Roster modal now also shows each team's district.
- Tournament create form gained Stage and Overs Limit fields.

## Also fixed (pre-existing, unrelated to this task)
`src/components/ui/Input.tsx` was missing the `rightElement` prop that
`UsersPage.tsx` already used (a newer copy with it existed in the
`admin-src/` staging folder but was never copied over) — this was
silently breaking `npm run build` entirely. Copied the complete version
over; `npm run build` now passes.
