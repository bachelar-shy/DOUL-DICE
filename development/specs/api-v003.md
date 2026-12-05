# dice prototype v0.0.3 API contract
The local fixture and separate local pilot mode have independent database identities and token namespaces. Pilot mode rejects synthetic fixture login. Accounts are created through local administrative code, not public registration. Passwords are salted and hashed, opaque sessions are stored as hashes, sign-out revokes a session, and logout-all revokes all sessions of the account. No production exposure or actual staff data.
- GET /api/info: mode, version.
- POST /api/auth/login: {user,password}; POST /api/auth/logout or logout-all: bearer token.
- GET /api/people: permitted directory.
- GET /api/rooms: accessible rooms with kind and personal pinned/muted state.
- POST /api/rooms: {kind:direct|group,members:[id],name?}; direct room is unique per pair.
- POST /api/rooms/{id}/preferences: {pinned:boolean,muted:boolean}; member only.
- Existing message, read cursor, reply and search contract unchanged.
Pinned/muted are preference storage only; mute does not yet control OS notifications. All protocols remain local-only and subject to production architecture selection.
