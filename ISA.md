---
project: QAssistant
name: QAssistant
task: "Project ISA — QAssistant"
phase: scoping
progress: 126/136
absence_review: skipped — seeded draft; absence pass runs when the principal ratifies the ladder
started: 2026-12-14T09:30:00+11:00
updated: 2026-12-15T09:39:00+11:00
---

# QAssistant — Ideal State Artifact

<!-- Seeded draft from the repository (README.md, package.json, docker-compose.yml, vite.config.js, last 30 git commits, backend/src and frontend/src trees, and the existing test suites) on 2026-12-14. Ladder and criteria require the principal's ratification before they are authoritative; F7 is the new user-administration work requested on 2026-12-14. -->

## Ideal State

### L3 · One sentence

QAssistant is a private, multi-user AI assistant where anyone Steve invites signs in, asks in plain language, and gets a streamed answer that remembers earlier chats and reaches the tools and services it needs, without leaving the app or trusting a third-party UI with the keys.

### L2 · Summary

QAssistant is a self-hosted, multi-user AI chat application whose streaming answers, long-term memory, tool use, MCP connections and daily portal of mail, calendar, news and tasks make it a working assistant rather than a chat window.

- Any invited person can register or sign in with Google, and each person's chats, folders and providers stay private to them.
- Answers stream in, remember earlier turns, generate their own titles, and can call built-in and MCP tools in a bounded loop.
- People organise chats into folders with custom system prompts, choose an AI provider and model, and tune the interface to their taste.
- Administrators can see every registered account and remove one, and a removed account takes its data with it.

### L1 · Full articulation

QAssistant is a self-hosted, full-stack AI chat application for a small set of known people rather than the open internet. It pairs an Express 5 backend and MongoDB store with a React 19 single-page frontend served behind nginx, so the principal owns the deployment, the provider keys and the conversation record. Authentication is JWT-based with email/password and Google OAuth; every `/api/*` route except the auth endpoints requires a bearer token, and every stored record — conversation, folder, AI provider, MCP server, TTS provider — is scoped to its owning user.

At its best the app behaves like a working assistant, not a chat window. A question streams back token by token over SSE; before answering, the backend assembles one system prompt from the folder's stored prompt, the user's long-term Honcho memory and temporal context, attaches the available built-in and MCP tools, and runs the model/tool loop for up to five iterations. Each conversation stores its own system-prompt snapshot and hash at creation, keeps its full message history, and gets an auto-generated title. Users organise conversations into folders with per-folder system prompts, pick from their configured AI providers and models, and can switch themes and sidebar position. Text-to-speech reads assistant messages aloud through the user's ElevenLabs provider.

The app also exposes its own MCP server for external clients and connects out to user-configured MCP servers. Above the conversation view sits a daily portal: the first screen after sign-in gathers important messages and email, LinkedIn activity, news worth reading and the user's own to-do list into one page, with the chat assistant one click away. Messages and email, LinkedIn and news are live integrations from Steve's own data; Google Keep shows a setup state until its service-account key is added, and the to-do list is real, stored per user and survives reloads. The portal greets the user in their own time zone, which defaults to Australia/Sydney and can be changed in Settings. It refuses to be a public consumer product: there is no billing, no mobile app, no sharing, no organisation tenancy and no role system beyond the administrator who can see and remove registered accounts. The one-sentence test of done: an invited person signs in, sees what needs them on the portal, asks a question, gets a streamed answer that remembers the thread and uses a tool when useful, and the administrator can remove that person's account and know their data went with it.

## Problem

A capable AI assistant is only useful if it can be reached from anywhere, remember what was said before, act through tools and MCP services, and keep every conversation private to its owner. Assembling that from a chat API, a memory service, tool servers and a self-hosted UI is the connective tissue this project supplies; without it, each piece is a separate login and a separate silo.

## Vision

Open QAssistant on a phone or a laptop, sign in once, and ask. The answer streams immediately, the thread remembers last week's context, and when a question needs live data the assistant reaches the right tool without being told how. Euphoric surprise: a two-line question comes back with the current answer *and* the reasoning trail, from a system Steve owns end to end.

## Out of Scope

- **No public consumer sign-up.** Accounts are for people Steve invites; no marketing page, no moderation queue, no email verification flow in v1.
- **No organisation tenancy.** One user per account, one boolean administrator flag; no teams, no shared workspaces, no per-organisation roles.
- **No billing or quotas.** No usage metering, plan limits or payment collection; provider keys belong to the user.
- **No chat sharing.** No public links, embeds or export-to-web of conversations.
- **No native mobile app.** Responsive web only.
- **No identity providers beyond Google.** Email/password and Google OAuth are the only sign-in paths.
- **No self-service account deletion.** Removal is an administrator action from the app's user administration section.

## Constraints

- **Runtime:** Node 24+; Express 5 backend in ES modules; React 19 + Vite 8 single-page frontend with no router (state-driven views).
- **Data:** MongoDB via Mongoose 9; `User` is defined in `auth.js`, every other model in `db.js`.
- **Auth:** JWT signed with `JWT_SECRET`, 24-hour expiry, stored in `localStorage`; bcrypt password hashing; Google auth-code OAuth.
- **Config:** one `.env` at the repo root, loaded by backend `dotenv` and Vite `envDir`; only `VITE_*` values reach the browser.
- **Deploy:** Docker Compose on the host; nginx serves the SPA and proxies `/api/` and `/mcp`; ports 8111 (HTTP) and 8112 (HTTPS, Cloudflare Origin CA); public host `qassistant.alacritycore.com`.
- **Tests:** backend vitest + supertest + `mongodb-memory-server`; frontend vitest + jsdom + Testing Library.
- **Build never deploys.** Shipping is the project's gated deploy command after the principal's approval.

## Features

### F0 · Cross-cutting
Why: The app is only real when the suite passes, the bundle builds, and the public host serves the deployed code.

- [ ] ISC-1: The backend test suite passes with 0 failures.
- [x] ISC-2: The frontend production build emits `dist/index.html`.
- [x] ISC-3: The public host serves the app over HTTPS with status 200.
- [x] ISC-4: Anti: no protected `/api/*` route responds without a valid bearer token (401).

### F1 · Authentication
Why: Every route and record belongs to a signed-in person, and Google sign-in lands in the same account space.
Reach: / → form "Email"/"Password" ; / → button "Sign in with Google"

- [x] ISC-5: Registration stores the submitted password as a bcrypt hash.
- [x] ISC-6: Registration responds with a signed token alongside the new user record.
- [x] ISC-7: Login returns a signed token for valid credentials, 401 for invalid credentials.
- [x] ISC-8: Google login creates an account on first sign-in.
- [x] ISC-9: Google login links `googleId` onto an existing email-only account.
- [x] ISC-10: A default `admin` account is created once on startup.
- [x] ISC-106: The default admin account is only created when a password is configured.

### F2 · ChatAndConversations
Why: The streamed, remembered answer is the product; everything else supports it.
Reach: / → textbox "Send a message" ; / → sidebar "New Chat"

- [x] ISC-11: Conversation CRUD is scoped per user.
- [ ] ISC-12: `/api/chat` streams its answer over SSE.
- [ ] ISC-13: `/api/chat` persists the messages to the conversation.
- [x] ISC-14: A conversation receives an auto-generated title.
- [x] ISC-15: Title generation falls back to a safe title when the model call fails.
- [x] ISC-16: The LLM payload merges all supplied context into one system prompt.
- [ ] ISC-17: Requests resolve the user's configured AI provider.
- [ ] ISC-18: Requests fall back to the environment endpoint when no provider is configured.
- [ ] ISC-19: A first message with no active conversation creates one.
- [ ] ISC-20: A first message with no active conversation posts `/api/chat`.

### F3 · Folders
Why: Folders carry the custom system prompts that make the assistant fit different jobs.
Reach: / → sidebar button "New Folder"

- [x] ISC-21: Folder creation enforces a unique name per user.
- [x] ISC-22: Deleting a folder moves its conversations to ungrouped.

### F4 · ToolsAndMcp
Why: Answers that can act through built-in and remote tools beat answers that only talk.
Reach: / → settings "MCP Servers" → button "Add New Server"

- [x] ISC-23: The MCP client fetches remote tools in OpenAI function format.
- [x] ISC-24: The MCP client returns an empty list on connection failure.
- [x] ISC-25: Built-in tools are merged with MCP tools alphabetically.
- [x] ISC-26: The tool list is omitted when no tools are supplied.
- [x] ISC-27: MCP server CRUD is scoped per user.
- [x] ISC-28: An MCP server can be disabled from the settings toggle.

### F5 · ProvidersAndTts
Why: Users bring their own model and speech providers; the app stores and uses them per account.
Reach: / → settings "AI Providers" → button "Add New Provider" ; / → settings "Text-to-Speech" → button "Add TTS Provider"

- [x] ISC-29: AI provider CRUD is scoped per user.
- [x] ISC-30: AI provider creation rejects a missing name or base URL.
- [x] ISC-31: TTS provider CRUD is scoped per user.
- [ ] ISC-32: The speak endpoint synthesises speech through the user's TTS provider.

### F6 · FrontendExperience
Why: The interface is the assistant; it must feel immediate and stay readable.
Reach: / → heading "Login" ; / → chat view "Send a message"

- [x] ISC-33: Clicking the register link switches the login screen to register mode.
- [ ] ISC-34: The login form calls back with the user on success.
- [x] ISC-35: The chat view renders TTS controls.
- [ ] ISC-36: The chat view speaks an assistant message on demand.
- [x] ISC-37: Markdown renders its supported subset (bold, links, inline code, blockquotes).
- [x] ISC-38: The markdown renderer returns nothing for empty content.

### F7 · UserAdministration
Why: The administrator must be able to see who has an account and remove one, and removal must take that person's data with it.
Reach: / → sidebar profile → settings "Users" ; settings "Users" → button "Delete"

- [x] ISC-39: A signed-in non-admin receives 403 from the user list endpoint.
- [x] ISC-40: An administrator sees every registered account in the user list.
- [x] ISC-41: The user list omits password material.
- [x] ISC-42: Deleting a user removes every record that user owns.
- [x] ISC-43: An administrator cannot delete their own account (400).
- [x] ISC-44: The Users section renders in settings for an administrator.
- [x] ISC-45: The Users section is hidden from a non-admin.
- [x] ISC-46: Deleting a user from the section requires confirmation.
- [x] ISC-47: A confirmed delete removes the row from the list.
- [x] ISC-48: A token minted for a deleted account is rejected with 401.
- [x] ISC-49: A successful login records the current time as the user's last login.
- [x] ISC-50: The user list returns each account's last login time.
- [x] ISC-51: The Users card labels each account with its last login date, or "Not recorded" when absent.

### F8 · DailyPortal
Why: The first screen should show Steve what needs him now instead of waiting for a question.
Reach: / → portal sections "Messages & Email", "LinkedIn", "News", "To-dos" ; / → nav "Chat"

- [x] ISC-52: Signing in opens the portal as the default view.
- [x] ISC-53: The portal shows four sections: Messages & Email, LinkedIn, News, To-dos.
- [x] ISC-54: The not-yet-connected integration sections show sample cards marked as placeholders.
- [x] ISC-55: A nav control switches from the portal to the chat view.
- [x] ISC-56: The To-dos section lets the user add a task.
- [x] ISC-57: A user's tasks persist across reloads.
- [x] ISC-58: The To-dos section lets the user mark a task complete.
- [x] ISC-59: The To-dos section lets the user delete a task.
- [x] ISC-60: Another user's tasks are never returned.
- [x] ISC-61: The portal has no horizontal overflow at 1440px or 390px.

### F9 · Calendar
Why: Dates that matter — today's commitments, this week's plan, birthdays and holidays — should be visible without opening a separate app.
Reach: / → calendar card groups "Today", "This week", "This month" ; / → calendar form "Add"

- [x] ISC-62: The portal calendar card groups items as Today, This week or This month.
- [x] ISC-63: An event dated today appears in the Today group.
- [x] ISC-64: An event later this week appears in the This week group.
- [x] ISC-65: An event later this month appears in the This month group.
- [x] ISC-66: A yearly reminder recurs on its stored month/day.
- [x] ISC-67: The calendar lets the user add a titled event for a chosen date.
- [x] ISC-68: The calendar lets the user delete an event.
- [x] ISC-69: Calendar events persist per user across reloads.
- [x] ISC-70: Another user's calendar events are never returned.
- [x] ISC-71: The calendar has no horizontal overflow at 1440px or 390px.
- [x] ISC-91: Calendar items show their starting time.
- [x] ISC-92: Calendar items show their duration.
- [x] ISC-93: The event form captures an optional start time.
- [x] ISC-94: The event form captures an optional duration.
- [x] ISC-95: The portal's Notes card lists Google Keep notes.
- [x] ISC-96: The Notes card shows a setup state when Keep is not configured.
- [x] ISC-97: The Keep endpoint returns the signed-in user's non-trashed notes.
- [x] ISC-98: A Gmail message opens its thread in a new tab.
- [x] ISC-99: A Google Calendar event opens its Calendar page in a new tab.
- [x] ISC-100: The LinkedIn card lists items from Gmail notifications.
- [x] ISC-101: A LinkedIn item opens its LinkedIn link in a new tab.
- [x] ISC-102: The LinkedIn endpoint returns notification items.
- [x] ISC-103: The link extractor prefers content links over unsubscribe links.
- [x] ISC-104: A job-alert item links to its job posting.
- [x] ISC-105: The extractor ignores bare hub links.
- [x] ISC-107: The Gmail endpoint assigns each message a priority group.
- [x] ISC-108: Important, starred or security messages land in Needs you.
- [x] ISC-109: Promotions, social or forum messages land in Noise.
- [x] ISC-110: The messages card shows the priority groups.
- [x] ISC-111: A sender rule overrides the classifier in both directions.
- [x] ISC-112: Each email priority group renders as its own card.
- [x] ISC-113: Self-sent daily reports land in Reading.
- [x] ISC-114: Clicking a card title opens a modal with that card's content.
- [x] ISC-115: The email modal reveals more items with Show more.
- [x] ISC-116: The chat exposes read-only Google data tools.
- [x] ISC-117: The recent-email tool returns the user's latest inbox messages.

### F10 · GoogleData
Why: The daily portal should show Steve's own Gmail and Google Calendar, not sample cards.
Reach: / → Messages & Email header "Connect Google" ; / → Messages & Email list after consent

- [x] ISC-72: The portal offers a Connect Google action when the account is not connected.
- [x] ISC-73: The connect endpoint returns a consent URL with offline access.
- [x] ISC-74: The callback stores the account's Google refresh token encrypted.
- [x] ISC-75: The status endpoint reports whether the account has a Google connection.
- [x] ISC-76: The Gmail endpoint returns recent unread inbox messages.
- [x] ISC-77: The Calendar endpoint returns events for the next 30 days.
- [x] ISC-78: The Messages & Email card lists the connected account's unread messages.
- [x] ISC-79: The Calendar card merges Google events with local events.
- [x] ISC-80: Google data endpoints require a stored connection for the signed-in account.
- [x] ISC-81: Anti: every requested Google scope is read-only.
- [x] ISC-82: Anti: the consent URL does not merge previously granted scopes.
- [x] ISC-89: Storing a replacement refresh token does not revoke the stored grant.
- [x] ISC-90: The messages card stays connected when its data fetch fails.

### F11 · ConnectedServices
Why: A connected service must be visible and controllable from Settings, so it can be refreshed or removed without hunting for a button.
Reach: / → settings "Connected Services" ; / → settings button "Reconnect" ; / → settings button "Disconnect"

- [x] ISC-83: Settings lists each available service with its connection state.
- [x] ISC-84: Settings offers a reconnect action for a connected service.
- [x] ISC-85: Settings offers a disconnect action for a connected service.
- [x] ISC-86: Disconnecting revokes the stored token at the provider.
- [x] ISC-87: Disconnecting clears the account's stored connection.
- [x] ISC-88: Disconnecting asks for confirmation.

### F12 · News
Why: The portal's News card should show Steve's own interests from public feeds instead of a sample card.
Reach: / → portal card "News" ; / → news headline link

- [x] ISC-118: The news endpoint returns stories for all five requested topics.
- [x] ISC-119: Every news story carries its topic, source, published time, link.
- [x] ISC-120: A failed feed leaves the other topics populated.
- [x] ISC-121: The news card shows live stories instead of sample items.
- [x] ISC-122: A news headline opens its article in a new tab.
- [x] ISC-123: The news modal groups stories by topic.
- [x] ISC-124: The news modal reveals more stories with Show more.

### F13 · TimeZone
Why: Every date the portal shows should follow Steve's own clock, which defaults to Australia/Sydney.
Reach: / → settings "Time Zone" ; / → portal heading greeting

- [x] ISC-125: A new account defaults to the Australia/Sydney time zone.
- [x] ISC-126: Settings offers a time zone choice showing the saved zone.
- [x] ISC-127: Saving a time zone persists it on the account.
- [x] ISC-128: The portal greeting follows the account's time zone.
- [x] ISC-129: An invalid time zone is rejected.
- [x] ISC-130: Both compose services run with TZ=Australia/Sydney.

### F14 · PortalRefresh
Why: The portal should stay current while it stays open, reload on demand, and let Steve choose how often it reloads.
Reach: / → portal header select "Auto-refresh interval" ; / → portal header button "Refresh now"

- [x] ISC-131: The portal auto-refreshes its data every 5 minutes by default.
- [x] ISC-132: The auto-refresh interval can be adjusted from the portal.
- [x] ISC-133: The chosen refresh interval persists on the account.
- [x] ISC-134: A Refresh now button reloads the portal data immediately.
- [x] ISC-135: An invalid refresh interval is rejected.
- [x] ISC-136: Anti: no auto-refresh fires after the portal closes.

## Test Strategy

| isc | type | check | threshold | tool | anchors_to | severity | tier |
|-----|------|-------|-----------|------|------------|----------|------|
| ISC-1 | bash | backend suite passes | exit 0 | `cd backend && npx vitest run` | literal |  | build |
| ISC-2 | bash | production build emits index.html | exit 0 and dist/index.html exists | `cd frontend && npm run build` | literal |  | build |
| ISC-3 | curl | public host serves the app | 200 + text/html | `curl -sfI https://qassistant.alacritycore.com/` | literal |  |  |
| ISC-4 | bash | protected route rejects anonymous callers | 401 | `test "$(curl -s -o /dev/null -w '%{http_code}' https://qassistant.alacritycore.com/api/conversations)" = "401"` | literal |  |  |
| ISC-5 | bash | registration stores a bcrypt hash | test passes | `cd backend && npx vitest run src/__tests__/auth.test.js -t "hashed password"` | literal |  |  |
| ISC-6 | bash | registration returns token and user | test passes | `cd backend && npx vitest run src/__tests__/auth.test.js -t "successful registration"` | literal |  |  |
| ISC-7 | bash | login accepts valid and rejects invalid | tests pass | `cd backend && npx vitest run src/__tests__/auth.test.js -t "login"` | literal |  |  |
| ISC-8 | bash | first Google login creates an account | test passes | `cd backend && npx vitest run src/__tests__/auth.test.js -t "first google login"` | literal |  |  |
| ISC-9 | bash | Google login links an existing account | test passes | `cd backend && npx vitest run src/__tests__/auth.test.js -t "links googleId"` | literal |  |  |
| ISC-10 | bash | default admin created once | tests pass | `cd backend && npx vitest run src/__tests__/auth.test.js -t "initializeDefaultAdmin"` | literal |  |  |
| ISC-106 | bash | default admin is never created without a password | tests pass | `cd backend && npx vitest run src/__tests__/auth.test.js -t "default admin password"` | literal |  |  |
| ISC-11 | bash | conversation CRUD is per-user scoped | tests pass | `cd backend && npx vitest run src/__tests__/conversations.test.js -t "Conversation CRUD"` | literal |  |  |
| ISC-12 | manual | chat answer arrives as an SSE stream | first token within 2s, stream closes cleanly | browser run: send "hello" and watch the network panel for `/api/chat` | derived: chat-stream |  |  |
| ISC-13 | manual | chat messages persist to the conversation | reload shows the same messages | browser run: send "hello", reload, reopen the conversation | derived: chat-persistence |  |  |
| ISC-14 | bash | conversation receives a generated title | test passes | `cd backend && npx vitest run src/__tests__/titleGeneration.test.js -t "LLM-generated title"` | literal |  |  |
| ISC-15 | bash | title generation falls back safely | test passes | `cd backend && npx vitest run src/__tests__/titleGeneration.test.js -t "fallback"` | literal |  |  |
| ISC-16 | bash | prompt assembly merges supplied context | tests pass | `cd backend && npx vitest run src/__tests__/generatePrompt.test.js` | literal |  |  |
| ISC-17 | manual | request resolves the configured AI provider | reply model matches the provider's first model | browser run: select the DeepSeek provider and send "hello" | derived: provider-routing |  |  |
| ISC-18 | manual | request falls back to env when no provider is configured | reply still returns without a provider | backend run with a fresh user and no provider rows | derived: provider-fallback |  |  |
| ISC-19 | manual | first message with no active conversation creates one | conversation appears in the sidebar | browser run: fresh login, type "hello", send | derived: first-send |  |  |
| ISC-20 | manual | first message posts /api/chat | request visible in the network panel | browser run: fresh login, type "hello", send | derived: first-send |  |  |
| ISC-21 | bash | folder names are unique per user | tests pass | `cd backend && npx vitest run src/__tests__/folders.test.js -t "duplicate folder name"` | literal |  |  |
| ISC-22 | bash | deleting a folder ungroups its conversations | test passes | `cd backend && npx vitest run src/__tests__/folders.test.js -t "cascades conversations"` | literal |  |  |
| ISC-23 | bash | MCP client fetches tools in OpenAI format | tests pass | `cd backend && npx vitest run src/__tests__/mcpClient.test.js -t "fetches and converts"` | literal |  |  |
| ISC-24 | bash | MCP client degrades to an empty list | tests pass | `cd backend && npx vitest run src/__tests__/mcpClient.test.js -t "connection error"` | literal |  |  |
| ISC-25 | bash | built-in and MCP tools merge alphabetically | test passes | `cd backend && npx vitest run src/__tests__/tools.test.js -t "combines local and MCP"` | literal |  |  |
| ISC-26 | bash | tool list is omitted when none supplied | test passes | `cd backend && npx vitest run src/__tests__/tools.test.js -t "returns undefined tools"` | literal |  |  |
| ISC-27 | bash | MCP server CRUD is per-user scoped | tests pass | `cd backend && npx vitest run src/__tests__/mcpServers.test.js` | literal |  |  |
| ISC-28 | bash | MCP server toggle disables the server | test passes | `cd backend && npx vitest run src/__tests__/mcpServers.test.js -t "disables server"` | literal |  |  |
| ISC-29 | bash | AI provider CRUD is per-user scoped | tests pass | `cd backend && npx vitest run src/__tests__/aiProviders.test.js` | literal |  |  |
| ISC-30 | bash | AI provider validation rejects missing fields | tests pass | `cd backend && npx vitest run src/__tests__/aiProviders.test.js -t "missing"` | literal |  |  |
| ISC-31 | bash | TTS provider CRUD is per-user scoped | tests pass | `cd backend && npx vitest run src/__tests__/ttsProviders.test.js` | literal |  |  |
| ISC-32 | bash | speak endpoint calls the user's TTS provider | tests pass | `cd backend && npx vitest run src/__tests__/tts.test.js` | literal |  |  |
| ISC-33 | bash | register link switches login mode | test passes | `cd frontend && npx vitest run src/__tests__/Login.test.jsx -t "register mode"` | literal |  |  |
| ISC-34 | bash | login form calls back on success | test passes | `cd frontend && npx vitest run src/__tests__/Login.test.jsx -t "calls onLogin"` | literal |  |  |
| ISC-35 | bash | chat view renders TTS controls | test passes | `cd frontend && npx vitest run src/__tests__/MainChat.test.jsx -t "auto-play TTS toggle"` | literal |  |  |
| ISC-36 | bash | chat view speaks an assistant message | test passes | `cd frontend && npx vitest run src/__tests__/MainChat.test.jsx -t "speak endpoint"` | literal |  |  |
| ISC-37 | bash | markdown renders the supported subset | tests pass | `cd frontend && npx vitest run src/__tests__/MarkdownRenderer.test.jsx -t "renders"` | literal |  |  |
| ISC-38 | bash | markdown renders nothing for empty content | tests pass | `cd frontend && npx vitest run src/__tests__/MarkdownRenderer.test.jsx -t "returns null"` | literal |  |  |
| ISC-39 | bash | non-admin user listing is refused | 403 | `cd backend && npx vitest run src/__tests__/users.test.js -t "admin gate"` | literal |  |  |
| ISC-40 | bash | admin listing returns every account | test passes | `cd backend && npx vitest run src/__tests__/users.test.js -t "lists users"` | literal |  |  |
| ISC-41 | bash | user listing omits password material | test passes | `cd backend && npx vitest run src/__tests__/users.test.js -t "no secrets"` | literal |  |  |
| ISC-42 | bash | deleting a user cascades owned records | test passes | `cd backend && npx vitest run src/__tests__/users.test.js -t "cascade"` | literal |  |  |
| ISC-43 | bash | self-deletion is refused | 400 | `cd backend && npx vitest run src/__tests__/users.test.js -t "self delete"` | literal |  |  |
| ISC-44 | bash | Users section renders for an admin | test passes | `cd frontend && npx vitest run src/__tests__/Settings.test.jsx -t "admin"` | literal |  |  |
| ISC-45 | bash | Users section is hidden from non-admins | test passes | `cd frontend && npx vitest run src/__tests__/Settings.test.jsx -t "non-admin"` | literal |  |  |
| ISC-46 | bash | delete requires confirmation | test passes | `cd frontend && npx vitest run src/__tests__/Settings.test.jsx -t "confirm"` | literal |  |  |
| ISC-47 | manual | confirmed delete removes the row | row disappears and the account is gone | browser run: admin signs in, settings "Users", Delete, confirm | derived: user-removal |  |  |
| ISC-48 | bash | deleted account token is rejected | 401 | `cd backend && npx vitest run src/__tests__/users.test.js -t "deleted account"` | literal |  |  |
| ISC-49 | bash | successful login records last login time | timestamp within 5s of login | `cd backend && npx vitest run src/__tests__/auth.test.js -t "last login"` | literal |  |  |
| ISC-50 | bash | user list returns last login time | field present | `cd backend && npx vitest run src/__tests__/users.test.js -t "last login"` | literal |  |  |
| ISC-51 | bash | user card shows last login date | date text or "Not recorded" | `cd frontend && npx vitest run src/__tests__/Settings.test.jsx -t "last login"` | literal |  |  |
| ISC-52 | manual | sign-in opens the portal by default | four portal sections visible | browser run: sign in and land on `/` | derived: landing-view |  |  |
| ISC-53 | bash | portal renders four sections | four headings | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "four sections"` | literal |  |  |
| ISC-54 | bash | integration sections are marked placeholders | three placeholder badges | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "placeholder"` | literal |  |  |
| ISC-55 | bash | portal nav opens the chat view | callback fires | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "chat nav"` | literal |  |  |
| ISC-56 | bash | todo can be added from the portal | task appears in the list | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "adds a task"` | literal |  |  |
| ISC-57 | bash | tasks persist per user | reload returns the task | `cd backend && npx vitest run src/__tests__/todos.test.js -t "persists"` | literal |  |  |
| ISC-58 | bash | todo can be marked complete | task shows completed | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "completes a task"` | literal |  |  |
| ISC-59 | bash | todo can be deleted | task leaves the list | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "deletes a task"` | literal |  |  |
| ISC-60 | bash | another user's tasks are never returned | empty list | `cd backend && npx vitest run src/__tests__/todos.test.js -t "another user"` | literal |  |  |
| ISC-61 | manual | portal has no horizontal overflow | scrollWidth ≤ clientWidth at 1440 and 390 | browser run: measure the portal at both widths | derived: responsive |  |  |
| ISC-62 | bash | calendar groups render | three group headings | `cd frontend && npx vitest run src/__tests__/CalendarCard.test.jsx -t "groups"` | literal |  |  |
| ISC-63 | bash | today event appears in Today | item under Today | `cd frontend && npx vitest run src/__tests__/CalendarCard.test.jsx -t "today"` | literal |  |  |
| ISC-64 | bash | this-week event appears in This week | item under This week | `cd frontend && npx vitest run src/__tests__/CalendarCard.test.jsx -t "this week"` | literal |  |  |
| ISC-65 | bash | this-month event appears in This month | item under This month | `cd frontend && npx vitest run src/__tests__/CalendarCard.test.jsx -t "this month"` | literal |  |  |
| ISC-66 | bash | yearly reminder recurs | birthday appears on its date | `cd frontend && npx vitest run src/__tests__/CalendarCard.test.jsx -t "recurs"` | literal |  |  |
| ISC-67 | bash | event can be added | POST called | `cd frontend && npx vitest run src/__tests__/CalendarCard.test.jsx -t "adds an event"` | literal |  |  |
| ISC-68 | bash | event can be deleted | DELETE called | `cd frontend && npx vitest run src/__tests__/CalendarCard.test.jsx -t "deletes an event"` | literal |  |  |
| ISC-69 | bash | events persist per user | stored then listed | `cd backend && npx vitest run src/__tests__/calendar.test.js -t "persists"` | literal |  |  |
| ISC-70 | bash | another user's events are never returned | empty list | `cd backend && npx vitest run src/__tests__/calendar.test.js -t "another user"` | literal |  |  |
| ISC-71 | manual | calendar has no horizontal overflow | scrollWidth ≤ clientWidth at 1440 and 390 | browser run: measure the calendar at both widths | derived: responsive |  |  |
| ISC-72 | bash | Connect Google action appears when disconnected | button present | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "connect"` | literal |  |  |
| ISC-73 | bash | consent URL carries offline access | access_type=offline | `cd backend && npx vitest run src/__tests__/google.test.js -t "consent URL"` | literal |  |  |
| ISC-74 | bash | refresh token stored encrypted | decrypts to the stored value | `cd backend && npx vitest run src/__tests__/google.test.js -t "encrypts"` | literal |  |  |
| ISC-75 | bash | status reports the connection | connected true/false | `cd backend && npx vitest run src/__tests__/google.test.js -t "status"` | literal |  |  |
| ISC-76 | bash | Gmail returns unread messages | mapped subjects | `cd backend && npx vitest run src/__tests__/google.test.js -t "gmail"` | literal |  |  |
| ISC-77 | bash | Calendar returns the next 30 days | mapped events | `cd backend && npx vitest run src/__tests__/google.test.js -t "calendar"` | literal |  |  |
| ISC-78 | bash | messages card lists Gmail items | subjects visible | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "gmail messages"` | literal |  |  |
| ISC-79 | bash | calendar merges Google events | Google item visible | `cd frontend && npx vitest run src/__tests__/CalendarCard.test.jsx -t "google events"` | literal |  |  |
| ISC-80 | bash | endpoints refuse without a connection | 409 | `cd backend && npx vitest run src/__tests__/google.test.js -t "not connected"` | literal |  |  |
| ISC-81 | bash | scopes are read-only | no write scope | `cd backend && npx vitest run src/__tests__/google.test.js -t "read-only scopes"` | literal |  |  |
| ISC-82 | bash | consent URL does not merge prior grants | no include_granted_scopes | `cd backend && npx vitest run src/__tests__/google.test.js -t "does not merge"` | literal |  |  |
| ISC-83 | bash | settings lists connections | Google row with state | `cd frontend && npx vitest run src/__tests__/Settings.test.jsx -t "lists connections"` | literal |  |  |
| ISC-84 | bash | settings offers reconnect | reconnect calls consent | `cd frontend && npx vitest run src/__tests__/Settings.test.jsx -t "reconnect"` | literal |  |  |
| ISC-85 | bash | settings offers disconnect | delete calls the endpoint | `cd frontend && npx vitest run src/__tests__/Settings.test.jsx -t "disconnect"` | literal |  |  |
| ISC-86 | bash | disconnect revokes the token | revoke URL called | `cd backend && npx vitest run src/__tests__/google.test.js -t "revokes"` | literal |  |  |
| ISC-87 | bash | disconnect clears the connection | fields unset | `cd backend && npx vitest run src/__tests__/google.test.js -t "clears"` | literal |  |  |
| ISC-88 | bash | disconnect asks for confirmation | confirm called | `cd frontend && npx vitest run src/__tests__/Settings.test.jsx -t "confirmation"` | literal |  |  |
| ISC-89 | bash | replacement token is not revoked | no revoke call | `cd backend && npx vitest run src/__tests__/google.test.js -t "does not revoke the replacement"` | literal |  |  |
| ISC-90 | bash | card stays connected when data fails | Gmail badge, no Connect | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "stays connected"` | literal |  |  |
| ISC-91 | bash | calendar shows the start time | time label visible | `cd frontend && npx vitest run src/__tests__/CalendarCard.test.jsx -t "start time"` | literal |  |  |
| ISC-92 | bash | calendar shows the duration | duration label visible | `cd frontend && npx vitest run src/__tests__/CalendarCard.test.jsx -t "duration"` | literal |  |  |
| ISC-93 | bash | form captures the start time | field stored | `cd backend && npx vitest run src/__tests__/calendar.test.js -t "start time"` | literal |  |  |
| ISC-94 | bash | form captures the duration | field stored | `cd backend && npx vitest run src/__tests__/calendar.test.js -t "duration"` | literal |  |  |
| ISC-95 | bash | Notes card lists Keep notes | note titles visible | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "keep notes"` | literal |  |  |
| ISC-96 | bash | Notes card shows the setup state | setup message visible | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "keep setup"` | literal |  |  |
| ISC-97 | bash | Keep endpoint returns non-trashed notes | mapped notes | `cd backend && npx vitest run src/__tests__/keep.test.js -t "non-trashed notes"` | literal |  |  |
| ISC-98 | bash | Gmail message opens its thread | link has mail.google.com and the id | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "gmail link"` | literal |  |  |
| ISC-99 | bash | Google event opens its Calendar page | link has calendar.google.com | `cd frontend && npx vitest run src/__tests__/CalendarCard.test.jsx -t "google link"` | literal |  |  |
| ISC-100 | bash | LinkedIn card lists notification items | titles visible | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "linkedin items"` | literal |  |  |
| ISC-101 | bash | LinkedIn item opens its link | link to linkedin.com | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "linkedin link"` | literal |  |  |
| ISC-102 | bash | LinkedIn endpoint returns items | mapped items | `cd backend && npx vitest run src/__tests__/linkedin.test.js -t "returns linkedin items"` | literal |  |  |
| ISC-103 | bash | extractor prefers content links | feed link chosen | `cd backend && npx vitest run src/__tests__/linkedin.test.js -t "content link"` | literal |  |  |
| ISC-104 | bash | job alert links to the posting | jobs/view chosen | `cd backend && npx vitest run src/__tests__/linkedin.test.js -t "job link"` | literal |  |  |
| ISC-105 | bash | bare hub links are ignored | no link returned | `cd backend && npx vitest run src/__tests__/linkedin.test.js -t "bare hub"` | literal |  |  |
| ISC-107 | bash | messages carry a priority group | group assigned | `cd backend && npx vitest run src/__tests__/emailPriority.test.js -t "priority group"` | literal |  |  |
| ISC-108 | bash | important messages land in Needs you | group is needsYou | `cd backend && npx vitest run src/__tests__/emailPriority.test.js -t "important messages"` | literal |  |  |
| ISC-109 | bash | promotions land in Noise | group is noise | `cd backend && npx vitest run src/__tests__/emailPriority.test.js -t "noise"` | literal |  |  |
| ISC-110 | bash | card shows the priority groups | group headings visible | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "email groups"` | literal |  |  |
| ISC-111 | bash | a sender rule overrides the classifier | rule wins | `cd backend && npx vitest run src/__tests__/emailPriority.test.js -t "sender rule"` | literal |  |  |
| ISC-112 | bash | each group is its own card | four headings | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "separate cards"` | literal |  |  |
| ISC-113 | bash | self-sent daily reports are Reading | group is reading | `cd backend && npx vitest run src/__tests__/emailPriority.test.js -t "self-sent"` | literal |  |  |
| ISC-114 | bash | card title opens a modal | dialog visible | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "opens a modal"` | literal |  |  |
| ISC-115 | bash | email modal shows more | extra items revealed | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "show more"` | literal |  |  |
| ISC-116 | bash | chat exposes Google data tools | four tool names | `cd backend && npx vitest run src/__tests__/tools.test.js -t "google data tools"` | literal |  |  |
| ISC-117 | bash | email tool returns latest messages | mapped message | `cd backend && npx vitest run src/__tests__/google.test.js -t "recent emails"` | literal |  |  |
| ISC-118 | bash | endpoint covers five topics | five topics | `cd backend && npx vitest run src/__tests__/news.test.js -t "five topics"` | literal |  |  |
| ISC-119 | bash | every story has its fields | fields present | `cd backend && npx vitest run src/__tests__/news.test.js -t "story fields"` | literal |  |  |
| ISC-120 | bash | failed feed leaves others | other topics populated | `cd backend && npx vitest run src/__tests__/news.test.js -t "failed feed"` | literal |  |  |
| ISC-121 | bash | card shows live stories | Live badge, no Sample | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "live news"` | literal |  |  |
| ISC-122 | bash | headline opens the article | new-tab link | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "news link"` | literal |  |  |
| ISC-123 | bash | modal groups by topic | five group headings | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "news groups"` | literal |  |  |
| ISC-124 | bash | modal shows more | extra stories revealed | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "news show more"` | literal |  |  |
| ISC-125 | bash | new account defaults to Sydney | timezone is Sydney | `cd backend && npx vitest run src/__tests__/auth.test.js -t "defaults to Sydney"` | literal |  |  |
| ISC-126 | bash | settings shows the saved zone | Sydney selected | `cd frontend && npx vitest run src/__tests__/Settings.test.jsx -t "time zone"` | literal |  |  |
| ISC-127 | bash | saving persists the zone | stored timezone | `cd backend && npx vitest run src/__tests__/auth.test.js -t "saves the time zone"` | literal |  |  |
| ISC-128 | bash | greeting follows the zone | morning vs afternoon | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "greeting"` | literal |  |  |
| ISC-129 | bash | invalid zone rejected | status 400 | `cd backend && npx vitest run src/__tests__/auth.test.js -t "invalid time zone"` | literal |  |  |
| ISC-130 | bash | compose sets TZ Sydney | two services | `cd /home/steve/QAssistant && test "$(grep -c 'TZ=Australia/Sydney' docker-compose.yml)" = "2"` | literal |  |  |
| ISC-131 | bash | portal auto-refreshes every 5 minutes by default | a refresh fires at 5 min | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "auto-refreshes every five minutes"` | literal |  |  |
| ISC-132 | bash | auto-refresh interval adjustable from the portal | select saves the new interval | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "changes the auto-refresh interval"` | literal |  |  |
| ISC-133 | bash | chosen interval persists on the account | default 5, saved value returned | `cd backend && npx vitest run src/__tests__/auth.test.js -t "portal refresh"` | literal |  |  |
| ISC-134 | bash | Refresh now reloads portal data | refetches immediately | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "refresh now"` | literal |  |  |
| ISC-135 | bash | invalid refresh interval rejected | status 400 | `cd backend && npx vitest run src/__tests__/auth.test.js -t "invalid portal refresh"` | literal |  |  |
| ISC-136 | bash | timer cleared on portal close | no refresh after unmount | `cd frontend && npx vitest run src/__tests__/Portal.test.jsx -t "portal closes"` | literal |  |  |

## Harness

```yaml
surface: web
targets:
  local: http://localhost:5173
  prod: https://qassistant.alacritycore.com
launch: npm run start:dev
ready: curl -sf -o /dev/null http://localhost:5173/
ready_timeout: 120s
doctor: curl -s -o /dev/null -w '%{http_code}' -X POST http://localhost:3001/api/auth/login -H 'Content-Type: application/json' -d '{}'
drive: interceptor
identity: an administrator account and a throwaway test account; credentials entered at run time, never stored in this ISA
seed: POST /api/auth/register with the test account's email and password
isolation: serial
evidence: ./.harness/evidence
teardown: stop the processes launch started (backend nodemon and Vite), leaving the Docker stack untouched
```

## Decisions

- 2026-12-14 09:30: Seeded from the repository rather than scaffolded from a prompt, because QAssistant predates this ISA. Sources: README.md, package.json, docker-compose.yml, frontend/vite.config.js, the last 30 git commits, the `backend/src` and `frontend/src` trees, and the existing vitest suites. ISCs ISC-1..ISC-38 are seeded from existing test names and code surfaces; ISC-39..ISC-47 are the user-administration feature requested by the principal on 2026-12-14.
- 2026-12-14 09:30: The ladder is inferred from the README and repository and is not confirmed direction until the principal restates it. The seed found no explicit vision prose; L1 is assembled from the README's features, architecture and API sections without adding ambition those sources do not state.
- 2026-12-14 09:30: User administration is specified as administrator-only, with cascade deletion of the removed user's conversations, folders, AI providers, TTS providers and MCP servers, and no self-deletion. This is the safe default; the principal may widen or narrow it at Restate.
- 2026-12-14 09:45: Criteria ISC-12, ISC-13, ISC-17, ISC-18, ISC-19, ISC-20 and ISC-47 have manual rows because the repository has no automated coverage for the chat SSE endpoint, provider resolution or the first-send path; the browser run named in each row is the probe.
- 2026-12-14 09:45: Seed-generated draft. Run `Skill('ISA', 'interview me on /home/steve/QAssistant/ISA.md')` to fill Principles, refine Vision and the Ideal State ladder, and audit Criteria.
- 2026-12-14 09:45: Absence review skipped for the seed draft (it runs with the ratification pass, once the ladder is confirmed); advisory key set so the gap is visible rather than silent.
- 2026-12-14 09:50: Probes run against the seeded criteria. Backend 154/157 pass; the 3 failures are all in `tts.test.js` (`client.textToSpeech.stream is not a function`, an SDK/mock version drift), so ISC-1 and ISC-32 remain open. Frontend 18/24 pass; the Login submit-shell and MainChat speak tests fail, so ISC-34 and ISC-36 remain open; the build and MarkdownRenderer probes pass.
- 2026-12-14 09:50: ISC-12, ISC-13, ISC-17, ISC-18, ISC-19 and ISC-20 remain open — their probes are manual browser runs that need the Harness launch and were not run this turn.
- 2026-12-14 09:50: ISC-39, ISC-40, ISC-41, ISC-42, ISC-43, ISC-44, ISC-45, ISC-46 and ISC-47 remain open — F7 UserAdministration is not built; the build awaits the principal's go-ahead on the seeded direction.
- 2026-12-14 09:30: restate skipped — principal: "go for it" (approval to build F7 with the recorded defaults).
- 2026-12-14 09:45: F7 built and verified. Backend `users.test.js` 6/6 and frontend `Settings.test.jsx` 4/4 pass; full backend 160/163 (the 3 TTS failures above), frontend 22/28 (the 6 pre-existing Login/MainChat failures). A headless Chromium run against the local dev database listed every account as an admin, deleted a throwaway account with confirmation, and showed the row gone at 1440px and 390px widths; captures in `.harness/evidence/`.
- 2026-12-14 09:45: Independent review and fresh-agent acceptance are unavailable on this host: `Review.ts` reports the codex CLI not installed and no Google API key, and Interceptor reports `INTERCEPTOR_TEST_CONTEXT_ID` unset. The builder-run Chromium captures stand in for the local acceptance pass; the principal's acceptance or waiver, and the review waiver, are owed before deploy.
- 2026-12-14 09:45: Finding: the legacy `admin` account's email is literally `admin`, which the login form's `type="email"` validation rejects, so the promoted default account cannot sign in through the UI. The dev acceptance used a valid-email admin account instead. At deploy, mark `steve@gresham.id.au` as administrator.
- 2026-12-14 09:46: Shipped on the principal's "ship": `docker compose up -d --build` rebuilt both images and restarted both containers; `steve@gresham.id.au` was set `isAdmin` in production. Live checks: public HTTPS 200 serving bundle `index-uf9OA8cB.js`; `/api/auth/login` and `/api/auth/me` report `isAdmin: true` for the admin account; `GET /api/users` returns 7 accounts with Steve's account admin; anonymous `GET /api/users` returns 401.
- 2026-12-14 09:48: refined: F7 extended with ISC-48 after the principal asked whether a JWT can be revoked when its user is deleted and answered "yes" (Errata ERR-20261213-225012-2c7c) — `authenticateToken` verifies the account still exists on every protected request, so a deleted account's token is rejected immediately instead of remaining valid until its 24-hour expiry. `requireAdmin` and `/api/auth/me` reuse the same lookup.
- 2026-12-14 09:49: ISC-48 built and its test seen failing before the change, then passing; the full backend suite is 161/164 with only the known TTS failures. Not deployed yet.
- 2026-12-14 09:52: Shipped on the principal's "ship": the backend image was rebuilt and its container restarted. Live check: a throwaway account was registered, deleted through `DELETE /api/users/:id`, and its token then returned 401 "Account no longer exists" on `/api/auth/me` and `/api/conversations`; the account count returned to 6 with no test account left.
- 2026-12-14 09:54: refined: F7 extended with ISC-49, ISC-50 and ISC-51 on the principal's request to show last login dates on the user cards (Errata ERR-20261213-225459-97df). Accounts without a recorded login will show "Not recorded" until their next sign-in; no historical backfill is possible.
- 2026-12-14 09:56: ISC-49, ISC-50 and ISC-51 built, each test seen failing before the change and passing after; full backend 163/166 and frontend 23/29 with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 09:57: Shipped on the principal's "ship": both images rebuilt and both containers restarted. Live check: public HTTPS 200 serving bundle `index-CDpcVznT.js`; an admin login stamped `lastLoginAt` within two minutes and `GET /api/users` returned it; six accounts listed with one recorded login, Steve's card awaiting his next sign-in.
- 2026-12-14 10:04: F8 DailyPortal added on the principal's request to make QAssistant a daily-visit site (Errata ERR-20261213-230546-f9c5). Principal's choices: the portal becomes the landing view, the To-dos section is functional and per-user, and the other three sections show sample cards. The project ladder's L3 and L2 are unchanged; L1 gained the portal paragraph and F8 carries the new work's ideal state.
- 2026-12-14 10:09: F8 built and verified: portal landing view with four sections, three Sample placeholders, a functional per-user todo list (backend model, routes and 5 tests), Portal/Chat navigation, and a sidebar that starts collapsed under 720px. Backend 168/171 and frontend 29/35, with only the known pre-existing failures; the browser run at 1440px and 390px showed no overflow and no console errors, captures in `.harness/evidence/portal-*.png`. Not deployed yet.
- 2026-12-14 10:10: Shipped on the principal's "ship": both images rebuilt and both containers restarted. Live check: public HTTPS 200 serving bundle `index-BzQfmb2Q.js`; `/api/todos` GET 200, POST 201, list returned one, DELETE 200, list returned zero after the throwaway task was removed.
- 2026-12-14 10:14: F9 Calendar added on the principal's request for Today, This week and This month groups plus yearly reminders for birthdays, anniversaries and school holidays (Errata ERR-20261213-231426-c486). Principal's choices: events and reminders are functional per user; the three groups sit in one portal card.
- 2026-12-14 10:16: F9 built and verified: calendar card with the three groups, add/delete events, yearly recurring reminders, and per-user storage through GET/POST/DELETE `/api/calendar-events` with 5 backend tests and 7 component tests. Backend 173/176 and frontend 36/42, with only the known pre-existing failures; the browser run at 1440px and 390px grouped each event once with no overflow, captures in `.harness/evidence/calendar-*.png`. Not deployed yet.
- 2026-12-14 10:17: Shipped on the principal's "ship": both images rebuilt and both containers restarted. Live check: public HTTPS 200 serving bundle `index-BJGvR_Kf.js`; `/api/calendar-events` GET 200, POST 201 with `recurring: true` for a birthday, list returned one, DELETE 200, and the list returned zero after cleanup.
- 2026-12-14 10:20: F10 GoogleData added on the principal's request to populate the portal from Gmail, Google Calendar and Google Keep (Errata ERR-20261213-232123-c1ee). Principal's choices: Gmail and Calendar first, Keep staged for a later pass; Steve is the Workspace admin for gresham.id.au; Keep gets its own Notes card later. External prerequisites: the OAuth client needs the Calendar read-only scope on its consent screen and `https://qassistant.alacritycore.com/api/google/callback` as an authorized redirect URI.
- 2026-12-14 10:23: F10 phase 1 built and verified: server-side consent flow with offline access, AES-256-GCM token storage, status, Gmail and Calendar endpoints, and portal cards that show live Gmail and merged Google Calendar events. Backend 180/183 and frontend 39/45, with only the known pre-existing failures. The real consent needs the two Google Console settings above before the Connect Google button can complete. Not deployed yet.
- 2026-12-14 10:24: Shipped on the principal's "ship": both images rebuilt and both containers restarted. Live check: public HTTPS 200 serving bundle `index-DzEgHG-J.js`; `/api/google/status` returns `connected: false`; `/api/google/connect` returns an accounts.google.com URL with `access_type=offline`, `prompt=consent`, both read-only scopes and the public callback; `/api/google/gmail` returns 409 unconnected; anonymous status returns 401.
- 2026-12-14 10:32: The principal connected steve@gresham.id.au. Server-side check: token stored encrypted; Gmail returned 200 with 5 unread; Calendar returned 200 with 10 upcoming events. The granted scope set was broader than requested because `include_granted_scopes=true` merged scopes previously granted to the OAuth client; ISC-82 was added and the flag removed so the next consent stores a read-only-only token. Self-initiated during verification of the Google connection the principal requested in Errata ERR-20261213-232123-c1ee; the principal will reconnect after the next deploy.
- 2026-12-14 10:34: Shipped on the principal's "ship": the backend image was rebuilt and its container restarted. Live check: public HTTPS 200; the consent URL is on accounts.google.com with `access_type=offline`, `prompt=consent`, only the Gmail and Calendar read-only scopes, the public callback, and no `include_granted_scopes`. The principal's next Connect Google replaces the broad token.
- 2026-12-14 10:37: F11 ConnectedServices added on the principal's request (Errata ERR-20261213-233702-4a6b) after the portal no longer offered a reconnect action once Google was connected. Settings will list each service with its state, offer Reconnect through the consent flow, and offer Disconnect that revokes the token at the provider and clears the stored connection after confirmation.
- 2026-12-14 10:38: F11 built and verified: Settings lists connected services with state and scopes, Reconnect starts the consent flow, and Disconnect confirms, revokes the refresh token at Google, and clears the account's stored fields. Backend 184/187 and frontend 43/49, with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 10:39: Shipped on the principal's "ship": both images rebuilt and both containers restarted. Live check: public HTTPS 200 serving bundle `index-B4ukGI-R.js`; `/api/connections` returns Google with its connection state; `DELETE /api/google/connection` returns 200; anonymous connections returns 401.
- 2026-12-14 10:42: Bug found after the principal's reconnect (Errata ERR-20261213-234155-c3b4): `storeGoogleTokens` revoked the previous refresh token when a replacement arrived, and Google's revoke invalidates the whole client grant, so the new token died immediately with `invalid_grant`. Fixed by removing the revoke-on-store; Disconnect still revokes. The portal also keeps the connected state and shows an error instead of reverting to the sample card when the data fetch fails. Both changes verified: Google 12/12 and Portal 9/9; backend 185/188 and frontend 44/50 with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 10:43: Shipped on the principal's "ship": both images rebuilt and both containers restarted. Live check: public HTTPS 200 serving bundle `index-CJrtSIv4.js`; anonymous connections returns 401. The stored token is still dead; the principal's next Reconnect replaces it.
- 2026-12-14 10:45: The principal reconnected. Server-side check: the refresh succeeds; the granted scopes are exactly `gmail.readonly` and `calendar.readonly`; Gmail returned 200 with 3 unread; Calendar returned 200 with 10 upcoming events, first "take abby to gym". The connection is healthy with a read-only token.
- 2026-12-14 10:46: F9 extended with ISC-91..ISC-94 on the principal's request (Errata ERR-20261213-234656-55bf): calendar items will show a starting time and duration below the date; the local event form captures an optional start time and duration; Google events derive both from their start/end, and all-day items read "All day".
- 2026-12-14 10:48: The time extension is built and verified: local events capture an optional start time and duration through the form; each card row shows the date with the time and duration beneath it; Google timed events derive both from start/end; all-day items read "All day" or the day count for ranges. Backend 186/189 and frontend 46/52, with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 10:50: Shipped on the principal's "ship": both images rebuilt and both containers restarted. Live check: public HTTPS 200 serving bundle `index-Bk_-P1kJ.js`; a calendar event created with `startTime: "09:30"` and `durationMinutes: 90` returned both fields (201) and was deleted (200).
- 2026-12-14 10:52: F10 extended with ISC-95..ISC-97 on the principal's request to finish the Keep section (Errata ERR-20261213-235232-4756). Keep uses a Workspace service account with domain-wide delegation and the `keep.readonly` scope, impersonating the signed-in user; a Notes card on the portal lists the notes. External prerequisites: enable the Keep API, create the service account JSON key, and authorize its client ID for `keep.readonly` in the Admin console; the key is mounted read-only at `/run/credentials/google/google-keep-sa.json`.
- 2026-12-14 10:53: The Keep section is built and verified with tests: the backend impersonates the signed-in user through the service account and returns non-trashed notes; the portal Notes card lists titles and updated dates and shows a setup state when no key is present. Backend 188/191 and frontend 48/54, with only the known pre-existing failures. Not deployed; the live card waits on the service account key and its Admin-console delegation.
- 2026-12-14 10:55: Shipped on the principal's "ship": both images rebuilt and both containers restarted, with the credentials folder mounted read-only. Live check: public HTTPS 200 serving bundle `index-BqmM6fVS.js`; `GET /api/google/keep` returns 409 "Google Keep is not configured" until the service account key is added; anonymous returns 401.
- 2026-12-14 11:05: F10 extended with ISC-98 and ISC-99 on the principal's request (Errata ERR-20261214-000539-ad6b): Gmail messages link to their thread in a new tab, and Google Calendar events link to their `htmlLink` in a new tab.
- 2026-12-14 11:06: Built and verified: Gmail subjects link to `mail.google.com` with the signed-in account's `authuser` and the message id; Google Calendar events carry the API's `htmlLink` and open in a new tab; both links use `noopener noreferrer`. Backend 188/191 and frontend 50/56, with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 11:13: Shipped on the principal's "ship": both images rebuilt and both containers restarted. Live check: public HTTPS 200 serving bundle `index-CMkVP0Rp.js`; as Steve, `/api/google/calendar` returned 12 events and the first `link` is the API's `https://www.google.com/calendar/event?eid=…` URL for that event.
- 2026-12-14 11:20: F10 extended with ISC-100..ISC-103 on the principal's request (Errata ERR-20261214-002022-b06e): the LinkedIn card is populated from LinkedIn notification emails in Gmail, with each item linked to the content URL extracted from the email HTML. No LinkedIn login or scraping is used.
- 2026-12-14 11:21: Built and verified: the backend searches Gmail for LinkedIn notifications, extracts the content link from the email HTML while excluding unsubscribe, settings and privacy links, and returns up to five items; the portal card lists the title, summary and a new-tab LinkedIn link. Backend 190/193 and frontend 52/58, with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 11:22: Shipped on the principal's "ship": both images rebuilt and both containers restarted. Live check: public HTTPS 200 serving bundle `index-BAn4OVM2.js`; as Steve, `/api/google/linkedin` returned 200 with 5 items, the first "Brian just messaged you", and its link points at linkedin.com.
- 2026-12-14 11:27: Bug reported (Errata ERR-20261214-002806-ea81): links resolved to a bare `comm/messaging/` hub from a job-alert digest header. F10 extended with ISC-104 and ISC-105: the extractor now ignores bare hub URLs and uses the email subject to prefer the matching content type (job posting, message thread, invitation, feed update, newsletter).
- 2026-12-14 11:29: Fixed and verified: bare hub URLs are dropped, the subject selects the target (jobs/view, messaging/thread, mynetwork, feed/update, pulse), and the tests cover both the job-alert and the bare-hub cases. LinkedIn 4/4; backend 192/195 with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 11:30: Shipped on the principal's "ship": the backend image was rebuilt and its container restarted. Live check as Steve: 5 items; message items resolve to `/comm/messaging/thread/<id>` and job items to `/comm/jobs/view/<id>`; no item resolves to a bare hub.
- 2026-12-14 11:37: Security fix on the principal's "set strong password" (Errata ERR-20261214-003727-85dd): the live `admin` account's password was replaced with a discarded random value, so `admin`/`admin` now returns 401 and the account is effectively locked; `initializeDefaultAdmin` now creates the account only from `DEFAULT_ADMIN_PASSWORD`; README and AGENTS no longer publish a default password. ISC-106 added and verified: auth 23/23, full backend 193/196.
- 2026-12-14 11:39: Shipped on the principal's "ship": the backend image was rebuilt and its container restarted. Live check: public HTTPS 200; `admin`/`admin` still returns 401; the startup log reports the default admin already exists, so no account was recreated and the locked password stands.
- 2026-12-14 11:43: F10 extended with ISC-107..ISC-111 on the principal's approval of the four-group classifier (Errata ERR-20261214-004337-fd78): Gmail messages are grouped into Needs you, Updates, Reading and Noise from Gmail labels, bulk headers and subject signals, with per-sender important/ignore rules overriding the classifier.
- 2026-12-14 11:45: Classifier built and verified: `/api/google/gmail` fetches up to 20 unread inbox messages, classifies them into the four groups from labels, bulk headers, security/money/update subject signals and per-sender rules, sorts by group and caches five minutes; `/api/email-rules` stores important/ignore rules; the portal shows grouped email lists with star and ban buttons. Backend 199/202 and frontend 54/60, with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 11:47: Shipped on the principal's "ship": both images rebuilt and both containers restarted. Live check as Steve: public HTTPS 200 serving bundle `index-BQQDF7f4.js`; the classified feed returned 200 with 20 messages — 6 Needs you, 8 Updates, 0 Reading, 6 Noise; security alerts and the bank statement sit in Needs you. The self-sent "Greyhound picks" digests also landed in Needs you and look like Reading.
- 2026-12-14 11:48: F10 extended with ISC-112 on the principal's request (Errata ERR-20261214-004848-1187): the four email groups become separate portal cards, and the Notes card drops to half width to pair with To-dos.
- 2026-12-14 11:50: Built and verified: Needs you, Updates, Reading and Noise each render as their own card with a count and item limit; Notes now sits half width beside To-dos. Frontend 55/61, with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 11:51: Shipped on the principal's "ship": the frontend image was rebuilt and its container restarted. Live check with Steve's session at 1440px and 390px: four email cards (Needs you, Updates, Reading, Noise) plus LinkedIn, News, To-dos, Notes and Calendar; no console errors beyond the expected Keep 409; captures `portal-split-desktop.png` and `portal-split-phone.png`.
- 2026-12-14 11:53: F10 extended with ISC-113 on the principal's answer that greyhound and other daily reports should be Reading (Errata ERR-20261214-005307-50cc): self-sent mail with a daily/digest/report/picks/tips subject is classified as Reading, while external report senders and self-sent security alerts are unaffected.
- 2026-12-14 11:54: Built and verified: the classifier takes the signed-in user's email and sends self-sent daily/digest/report/picks/tips mail to Reading; the tests cover the greyhound case, an external DMARC report and a self-sent security alert. Classifier 7/7; backend 200/203 with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 11:55: Shipped on the principal's "ship": the backend image was rebuilt and its container restarted. Live check as Steve: 20 messages — Needs you 3, Updates 8, Reading 3, Noise 6; all three greyhound digests are now in Reading and none remain in Needs you.
- 2026-12-14 11:58: F10 extended with ISC-114 and ISC-115 on the principal's request (Errata ERR-20261214-005806-c731): clicking any card title opens a modal with the full card content, the email modal offers Show more to reveal additional items, and long modal bodies scroll.
- 2026-12-14 12:00: Modals built and verified: every portal card title is a button that opens a scrollable modal; the email modals start at 10 items and Show more adds 10; the calendar modal shows the three groups; the modal closes on the overlay, Escape or the close button. Frontend 58/64, with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 12:02: Shipped on the principal's "ship": the frontend image was rebuilt and its container restarted. Live check with Steve's session: the Needs you title opened a dialog with its 3 items; the Calendar title opened a dialog with TODAY, THIS WEEK and THIS MONTH and the Google events; Escape closed it; no page errors. Show more was absent because that group held fewer than 10 items.
- 2026-12-14 12:08: F10 extended with ISC-116 and ISC-117 on the principal's approval (Errata ERR-20261214-010959-cd3e): the chat gains read-only `get_recent_emails`, `get_calendar_events`, `get_keep_notes` and `get_linkedin_updates` tools, executed with the signed-in user's context.
- 2026-12-14 12:10: Chat data tools built and verified: the four tools are registered in TOOLS; execution receives `userId`/`userEmail` and reuses the Google, Keep and LinkedIn fetch functions. The HTTP handlers were refactored onto the same functions. Google 13/13, tools 10/10, Keep 2/2 and LinkedIn 4/4; backend 202/205 with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 12:12: Shipped on the principal's "ship": the backend image was rebuilt and its container restarted. Live chat check as Steve: asking "What was the last email I received? Use the get_recent_emails tool" produced a `tool_running` event and an answer naming the real latest email, "Greyhound picks 2026-12-14 (121 races)" from steve@gresham.id.au. The throwaway conversation was deleted.
- 2026-12-14 13:18: F12 added with ISC-118..ISC-124 on the principal's request (Errata ERR-20261214-021454-9e6c): the News card draws live public RSS stories for Australian news, US politics, AI, cyber and uplifting news, each linked to its article, with a topic-grouped modal and Show more. ISC-54 narrowed to the still-placeholder sections because News is no longer a sample.
- 2026-12-14 13:21: News built and verified: `/api/news` merges eleven public RSS feeds across the five topics with a ten-minute cache, a failed feed is isolated per topic, and the card shows one current story per topic with the grouped modal and Show more. Backend 205/208 and frontend 62/68, with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 14:56: Shipped on the principal's "ship": both images were rebuilt and both containers restarted. Live check: public HTTPS 200 serving bundle `index-CObympuT.js`; as Steve, `/api/news` returned 200 with 12 stories for each of the five topics and direct article links (ABC News, Politico, TechCrunch, BleepingComputer, The Optimist Daily). UI at 1440px and 390px: the News card showed five linked stories with a Live badge, the modal showed all five topic groups, Show more grew 15 to 40 stories, and there were no page errors; captures `news-desktop.png`, `news-phone-card.png`, `news-modal-desktop.png` and `news-modal-phone.png`.
- 2026-12-14 15:00: F13 added with ISC-125..ISC-130 on the principal's request (Errata ERR-20261214-035825-0e85): accounts carry a time zone defaulting to Australia/Sydney, Settings offers the choice, the portal greeting follows it, invalid zones are rejected and both compose services set TZ=Australia/Sydney. The chat prompt already used Australia/Sydney; the portal previously used the browser clock and Settings had no such control.
- 2026-12-14 15:11: Time zone setting built and verified: `User.timezone` defaults to `Australia/Sydney`; register/login/Google/`me` return it; `PUT /api/auth/timezone` validates IANA zones and persists; Settings has a Time Zone selector; the portal greeting uses the saved zone; both compose services carry `TZ=Australia/Sydney`. Backend 209/212 and frontend 65/71, with only the known pre-existing failures. Not deployed yet.
- 2026-12-14 15:05: Shipped on the principal's "ship": both images were rebuilt and both containers restarted. Live check: public HTTPS 200 serving bundle `index-DQ35pzKn.js`; `printenv TZ` returned `Australia/Sydney` in both containers; as Steve, `/api/auth/me` returned `Australia/Sydney`, a save to `Australia/Perth` returned 200 and was reflected by `me`, `Mars/Olympus` returned 400, and Sydney was restored. UI at 1440px and 390px: the portal greeted "Good afternoon, steve" and Settings showed Time Zone `Australia/Sydney`, with no page errors; captures `timezone-settings-desktop.png`, `timezone-settings-phone.png`, `timezone-portal-desktop.png` and `timezone-portal-phone.png`.
- 2026-12-15 09:26: F14 added with ISC-131..ISC-136 on the principal's request (Errata ERR-20261214-222517-86d2): the portal auto-refreshes its data every 5 minutes by default, the interval is adjustable from the portal header, the choice persists on the account through `PUT /api/auth/portal-refresh`, a Refresh now button refetches immediately, an invalid interval is rejected, and leaving the portal clears the timer.
- 2026-12-15 09:33: F14 built and verified: the portal header has an Auto-refresh select (1, 2, 5, 10, 15, 30 min; default 5) and a Refresh now button; the interval saves to the account through `PUT /api/auth/portal-refresh` (1–60 minutes, 400 otherwise) and the timer clears on unmount. New tests 4/4 backend and 4/4 frontend; full backend 213/216 and frontend 69/75 with only the known pre-existing failures. Local browser run at 1440px and 390px: default 5 shown, Refresh now refetched todos, news, status and keep, choosing 1 min fired the timer within 66s, no overflow and no page errors; captures `portal-refresh-desktop.png` and `portal-refresh-phone.png`. Not deployed yet.
- 2026-12-15 09:36: Shipped on the principal's "ship": both images were rebuilt and both containers restarted. Live check: public HTTPS 200 serving bundle `index-YXbw7-N9.js`; anonymous `PUT /api/auth/portal-refresh`, `GET /api/auth/me` and `GET /api/todos` return 401; the commit and ISA are pushed to origin main. The authenticated live smoke test (a minted owner token saving the interval through the API) was declined by the harness auto-mode classifier and was not run; the local browser checks at 1440px and 390px remain the interaction evidence.
- 2026-12-15 09:39: The principal approved the live account check; it ran with a short-lived minted token: `/api/auth/me` returned `portalRefreshMinutes: 5`, saving 10 returned 200 and `me` read 10, 0 returned 400, and restoring 5 read back as 5. The temporary token file was deleted.

## Verification

- ISC-2: `frontend vite build` 2026-12-14 — exit 0, `dist/index.html` emitted in 452ms.
- ISC-3: `curl -I https://qassistant.alacritycore.com/` 2026-12-14 — HTTP 200, `text/html`.
- ISC-4: `curl /api/conversations` without a token 2026-12-14 — 401.
- ISC-5..ISC-10: `backend auth.test.js` 2026-12-14 — all auth tests pass (154/157 suite).
- ISC-11: `conversations.test.js -t "Conversation CRUD"` 2026-12-14 — pass.
- ISC-14: `titleGeneration.test.js -t "LLM-generated title"` 2026-12-14 — pass.
- ISC-15: `titleGeneration.test.js -t "fallback"` 2026-12-14 — pass.
- ISC-16: `generatePrompt.test.js` 2026-12-14 — pass.
- ISC-21..ISC-22: `folders.test.js` 2026-12-14 — pass.
- ISC-23..ISC-24: `mcpClient.test.js` 2026-12-14 — pass.
- ISC-25..ISC-26: `tools.test.js` 2026-12-14 — pass.
- ISC-27..ISC-28: `mcpServers.test.js` 2026-12-14 — pass.
- ISC-29..ISC-30: `aiProviders.test.js` 2026-12-14 — pass.
- ISC-31: `ttsProviders.test.js` 2026-12-14 — pass.
- ISC-33: `Login.test.jsx -t "register mode"` 2026-12-14 — pass.
- ISC-35: `MainChat.test.jsx -t "auto-play TTS toggle"` 2026-12-14 — pass.
- ISC-37..ISC-38: `MarkdownRenderer.test.jsx` 2026-12-14 — 7/7 pass.
- ISC-39..ISC-43: `backend users.test.js` 2026-12-14 — 6/6 pass (admin gate, list, no secrets, cascade, self-delete refused).
- ISC-44..ISC-46: `frontend Settings.test.jsx` 2026-12-14 — 4/4 pass (admin section, non-admin hidden, confirmation, row removal).
- ISC-47: headless Chromium run 2026-12-14 — Users section listed 3 accounts, deleted a throwaway account after confirmation, 2 remained; captures `users-desktop.png`, `users-desktop-after-delete.png`, `users-phone.png` in `.harness/evidence/`.
- ISC-48: `users.test.js -t "deleted account"` 2026-12-14 — pass; full backend 161/164 (the 3 pre-existing TTS failures).
- ISC-49: `auth.test.js -t "last login"` 2026-12-14 — pass; full backend 163/166 (the 3 pre-existing TTS failures).
- ISC-50: `users.test.js -t "last login"` 2026-12-14 — pass.
- ISC-51: `Settings.test.jsx` 2026-12-14 — 5/5 pass; full frontend 23/29 (the 6 pre-existing Login/MainChat failures).
- ISC-52: headless Chromium 2026-12-14 — sign-in landed on the portal with the greeting and four sections; capture `portal-desktop.png`.
- ISC-53: `Portal.test.jsx -t "four sections"` 2026-12-14 — pass (6/6 portal suite).
- ISC-54: `Portal.test.jsx -t "placeholder"` 2026-12-14 — pass; the browser run counted 3 Sample badges.
- ISC-55: `Portal.test.jsx -t "chat nav"` 2026-12-14 — pass.
- ISC-56: `Portal.test.jsx -t "adds a task"` 2026-12-14 — pass; the browser run added two tasks.
- ISC-57: `todos.test.js -t "persists"` 2026-12-14 — pass (5/5 todo suite).
- ISC-58: `Portal.test.jsx -t "completes a task"` 2026-12-14 — pass; the browser run showed one completed task.
- ISC-59: `Portal.test.jsx -t "deletes a task"` 2026-12-14 — pass; the browser run deleted a task.
- ISC-60: `todos.test.js -t "another user"` 2026-12-14 — pass.
- ISC-61: headless Chromium 2026-12-14 — document scrollWidth equalled innerWidth at 1440px and 390px; capture `portal-phone.png`.
- ISC-62..ISC-66: `CalendarCard.test.jsx` 2026-12-14 — 7/7 pass; the browser run placed each event in exactly one group.
- ISC-67..ISC-68: `CalendarCard.test.jsx -t "adds an event"` and `-t "deletes an event"` 2026-12-14 — pass; the browser run added four events and deleted them all.
- ISC-69..ISC-70: `calendar.test.js` 2026-12-14 — 5/5 pass (persistence and per-user scoping).
- ISC-71: headless Chromium 2026-12-14 — scrollWidth equalled innerWidth at 1440px and 390px; captures `calendar-desktop.png` and `calendar-phone.png`.
- ISC-72: `Portal.test.jsx -t "connect"` 2026-12-14 — pass (8/8 portal suite).
- ISC-73..ISC-77: `google.test.js` 2026-12-14 — 7/7 pass (consent URL, encryption, status, Gmail mapping, Calendar mapping).
- ISC-78: `Portal.test.jsx -t "gmail messages"` 2026-12-14 — pass.
- ISC-79: `CalendarCard.test.jsx -t "google events"` 2026-12-14 — pass (8/8 calendar suite).
- ISC-80: `google.test.js -t "not connected"` 2026-12-14 — pass (409).
- ISC-81: `google.test.js -t "read-only scopes"` 2026-12-14 — pass.
- ISC-82: `google.test.js -t "does not merge"` 2026-12-14 — pass (8/8 Google suite).
- ISC-83..ISC-85: `Settings.test.jsx` 2026-12-14 — 9/9 pass (connection list, reconnect, disconnect).
- ISC-86..ISC-87: `google.test.js -t "revokes"` and `-t "clears"` 2026-12-14 — 11/11 pass.
- ISC-88: `Settings.test.jsx -t "confirmation"` 2026-12-14 — pass.
- ISC-89: `google.test.js -t "does not revoke the replacement"` 2026-12-14 — pass (12/12 Google suite).
- ISC-90: `Portal.test.jsx -t "stays connected"` 2026-12-14 — pass (9/9 portal suite).
- ISC-91: `CalendarCard.test.jsx -t "start time"` 2026-12-14 — pass (10/10 calendar suite).
- ISC-92: `CalendarCard.test.jsx -t "duration"` 2026-12-14 — pass.
- ISC-93: `calendar.test.js -t "start time"` 2026-12-14 — pass (6/6).
- ISC-94: `calendar.test.js -t "duration"` 2026-12-14 — pass.
- ISC-95..ISC-96: `Portal.test.jsx` 2026-12-14 — 11/11 pass (Keep notes list and setup state).
- ISC-97: `keep.test.js -t "non-trashed notes"` 2026-12-14 — 2/2 pass.
- ISC-98: `Portal.test.jsx -t "gmail link"` 2026-12-14 — pass (12/12 portal suite).
- ISC-99: `CalendarCard.test.jsx -t "google link"` 2026-12-14 — pass (11/11 calendar suite).
- ISC-100..ISC-101: `Portal.test.jsx` 2026-12-14 — 14/14 pass (LinkedIn items and links).
- ISC-102..ISC-103: `linkedin.test.js` 2026-12-14 — 2/2 pass (endpoint and content-link extraction).
- ISC-104..ISC-105: `linkedin.test.js` 2026-12-14 — 4/4 pass (job link preferred; bare hub ignored).
- ISC-106: `auth.test.js -t "default admin password"` 2026-12-14 — pass (23/23 auth suite); full backend 193/196 (the 3 pre-existing TTS failures). Live: `admin`/`admin` returns 401.
- ISC-107..ISC-109: `emailPriority.test.js` 2026-12-14 — 6/6 pass (groups, important, noise).
- ISC-110: `Portal.test.jsx -t "email groups"` 2026-12-14 — pass (16/16 portal suite).
- ISC-111: `emailPriority.test.js -t "sender rule"` 2026-12-14 — pass.
- ISC-112: `Portal.test.jsx -t "separate cards"` 2026-12-14 — pass (17/17 portal suite).
- ISC-113: `emailPriority.test.js -t "self-sent"` 2026-12-14 — pass (7/7 classifier suite).
- ISC-114: `Portal.test.jsx -t "opens a modal"` 2026-12-14 — pass (19/19 portal suite); the calendar modal test also passes.
- ISC-115: `Portal.test.jsx -t "show more"` 2026-12-14 — pass.
- ISC-116: `tools.test.js -t "google data tools"` 2026-12-14 — pass (10/10 tools suite).
- ISC-117: `google.test.js -t "recent emails"` 2026-12-14 — pass (13/13 Google suite).
- ISC-118..ISC-120: `news.test.js` 2026-12-14 — 3/3 pass; a direct live run returned 12 stories for each of the five topics with direct article URLs.
- ISC-121..ISC-124: `Portal.test.jsx` 2026-12-14 — 23/23 pass; the production build emits `dist/index.html`. Live at 1440px and 390px: 5 card links, 5 modal groups, Show more 15 to 40, no page errors (`news-desktop.png`, `news-phone-card.png`, `news-modal-desktop.png`, `news-modal-phone.png`).
- ISC-125..ISC-127, ISC-129: `auth.test.js` 2026-12-14 — 27/27 pass (Sydney default, saved zone returned, persisted, invalid zone 400).
- ISC-126, ISC-128: `Settings.test.jsx` 11/11 and `Portal.test.jsx` 24/24 2026-12-14 — the saved zone is shown and saved; the greeting is morning in Sydney and afternoon in New York at the same instant.
- ISC-130: `grep -c 'TZ=Australia/Sydney' docker-compose.yml` 2026-12-14 — 2. Live: `printenv TZ` in both containers returned `Australia/Sydney`.
- ISC-125..ISC-130 live 2026-12-14: `/api/auth/me` returned Sydney; saving Perth persisted and was restored; an invalid zone returned 400; the portal greeted "Good afternoon" and Settings showed Sydney at 1440px and 390px with no page errors.
- ISC-131..ISC-136: `auth.test.js -t "portal refresh"` 4/4 and `Portal.test.jsx -t "portal refresh"` 4/4 on 2026-12-15; full backend 213/216 and frontend 69/75 with only the pre-existing TTS and Login/MainChat failures; `vite build` exit 0 emitting `dist/index.html`.
- ISC-131..ISC-136 live local 2026-12-15: `/api/auth/me` returned `portalRefreshMinutes: 5`; saving 10 persisted and returned 10; 0 returned 400 and 5 was restored; at 1440px and 390px the header showed "Auto-refresh" at 5 min and "Refresh now", Refresh now requested `/api/todos`, `/api/google/status`, `/api/google/keep` and `/api/news`, choosing 1 min and waiting 66s fired one refresh round, no overflow and no page errors; captures `portal-refresh-desktop.png`, `portal-refresh-phone.png`.
- ISC-131..ISC-136 live 2026-12-15: public HTTPS 200 serving bundle `index-YXbw7-N9.js`; anonymous `PUT /api/auth/portal-refresh` returns 401. With the principal's approval, the signed-in check ran: `me` returned 5, saving 10 returned 200 and `me` read 10, 0 returned 400, restoring 5 read back as 5; the temporary token file was removed.

## Status

- acceptance: waived 2026-12-14 — principal: "ship" (builder captures in `.harness/evidence/`).
- review: waived 2026-12-14 — principal: "ship"; Review.ts reviewer unavailable (no codex CLI, no Google API key).
