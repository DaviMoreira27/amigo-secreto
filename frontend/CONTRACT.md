# API contract (shared by all agents)

All JSON. Errors: `{ "error": "mensagem em pt-BR" }` with 4xx/5xx. Money in cents (integer).

## Organizer (cookie `org_session`, httpOnly JWT, 7d)
- POST /api/auth/register `{email, password}` -> `{id, email}` (sets cookie). password min 6.
- POST /api/auth/login `{email, password}` -> `{id, email}` (sets cookie)
- POST /api/auth/logout -> `{ok:true}`
- GET  /api/auth/me -> `{id, email}` or 401
- GET  /api/groups -> `GroupSummary[]`
  `GroupSummary = {id, name, giftLimitCents, eventDate: string|null, status: 'drawn', inviteToken, participantCount, accessedCount, createdAt}`
- POST /api/groups `{name, giftLimitCents, eventDate?: string|null, participants: string[]}` -> `GroupSummary`
  Validates: name required, giftLimitCents > 0 required, >= 3 participants, unique names (case-insensitive, trimmed).
  Creating a group ALSO performs the draw immediately (single cycle) and generates inviteToken. status is always 'drawn'.
- GET  /api/groups/:id -> `GroupSummary & { participants: {id, name, hasPin: boolean, firstAccessAt: string|null, wishCount: number}[] }` (never exposes assignments)
- POST /api/groups/:id/participants/:pid/reset-pin -> `{ok:true}`
- DELETE /api/groups/:id -> `{ok:true}`

## Participant (cookie `p_session`, httpOnly JWT `{groupId, participantId}`, 30d)
- GET  /api/g/:token -> `{groupName, giftLimitCents, eventDate, participants: {id, name, hasPin}[]}`
- POST /api/g/:token/enter `{participantId, pin}` (pin = 4 digits). If participant has no PIN, sets it. Otherwise verifies. 5 wrong attempts -> 423 locked until organizer resets. -> `{ok:true}` (sets cookie)
- GET  /api/g/:token/me -> `{me: {id, name}, myWishes: Wish[], receiver: {id, name, wishes: Wish[]}, groupName, giftLimitCents, eventDate}`; 401 if no/invalid session for this group
- PUT  /api/g/:token/me/wishes `{wishes: {description, link?}[]}` (0..3, empty descriptions dropped) -> `{wishes: Wish[]}`
- POST /api/g/:token/logout -> `{ok:true}`
  `Wish = {position: 1|2|3, description: string, link: string|null}`

## Frontend routes
- `/` landing (links to login/cadastro)
- `/login`, `/cadastro`
- `/grupos` list (guard: organizer)
- `/grupos/novo` create form
- `/grupos/:id` detail: link to copy (`${origin}/g/${inviteToken}`), participants status, reset PIN, delete
- `/g/:token` choose name + PIN
- `/g/:token/eu` reveal receiver, receiver wishes, edit my 3 wishes

## Files ownership
- Backend agent: `src/server.ts`, `src/server/**`
- Organizer UI agent: `src/app/pages/landing/**`, `src/app/pages/auth/**`, `src/app/pages/groups/**`, `src/app/core/org-api.ts`, `src/app/core/org.guard.ts`
- Participant UI agent: `src/app/pages/participant/**`, `src/app/core/participant-api.ts`, `src/styles.scss`
- Shared (already written, do not restructure): `src/app/app.*`, `src/app/app.routes.ts`, `src/app/core/models.ts`
