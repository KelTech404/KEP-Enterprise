# Project memory

## Product intent & audience

- Production web app built with Vite + React (JSX), using Supabase as backend.
- Core features depend on Supabase: page data, user authentication (accounts/passwords), invitation system, audit log, and five background functions.
- No longer just a starter template — a real, data-driven application.

## Brand personality & voice

- Beautiful, production-worthy, not cookie-cutter — per `.bolt/prompt`.
- Assistant tone: helpful, explanatory, cautious when user actions risk breaking the app.

## Visual design & UX direction

- Stack: Vite + React, Tailwind CSS classes, `lucide-react` for icons.
- `.bolt/prompt` defines design quality bar and accessibility/usability defaults; reference it rather than restating.
- Avoid installing extra UI/icon packages unless explicitly requested or necessary.

## Decisions, constraints & rationale

- Supabase is the sole backend — disconnecting the Bolt↔Supabase management link only stops assistant-run DB changes; cancelling the Supabase project itself destroys all app data, auth, and background functions.
- App is on Supabase free tier; staying active incurs no cost.
- Safe migration off Supabase requires data export + new backend setup, not a settings flip.
- Git/GitHub integration is handled through Bolt's GitHub menu, not via assistant-run commands.
- Assistant cannot push, authenticate, or perform in-chat git operations on behalf of the user.

## Open questions & assumptions

- User's underlying goal for wanting to disconnect Supabase unclear (cost, ownership, different provider?).
- No explicit app feature spec or domain documented beyond what's inferred from Supabase usage.
- Assumed user will follow Bolt's GitHub and Supabase workflows rather than expecting in-chat operations.