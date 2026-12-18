# Project rules

- The product is an Expo phone app under `expo/`, a client for the user's own Personal Agent server; there is no Lovable backend. Why: the agent server already owns all data.
- All server calls go through `expo/lib/agent/api.ts` (types in `types.ts`, mirroring the server's OpenAPI document); screens never call `fetch` themselves. Why: one place for the address, errors and timeouts.
- Streamed replies and live alerts use `expo/fetch` with the parser in `expo/lib/agent/sse.ts`. Why: React Native's own fetch cannot read a response as it arrives.
- The server address lives in `expo/lib/agent/config.ts` (saved on the phone, editable on the Config screen); lists shared between screens are small stores in `expo/lib/agent/`. Why: changing the address must reset every list.
- Deletes are applied on screen at once and sent to the server after the Undo window (`afterUndoWindow`). Why: the server has no undelete.
- Tabs are defined once in `expo/lib/tabs.ts`; both tab layouts map over it.
- When checking the app, only read from the user's real server; test sending and deleting against a local stand-in. Why: writes there change the user's real data and spend their model usage.
