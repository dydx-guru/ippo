# Ippo

Voice-first chief of staff for Indian college students. Sarvam Year-End Hackathon entry; building ends at midnight IST on 29 December 2026.

## Commands
- `npm run dev`, `npm test`, `npm run typecheck`, `npm run build`
- `npm run fake` starts a stand-in for Sarvam. Use it for interface work so no credits are spent.

## Rules
- The repo is public. Never commit keys. `SARVAM_API_KEY` stays on the server.
- Do not copy code from Hound, which is a separate private product.
- All Sarvam calls go through `lib/sarvam.ts`. Check docs.sarvam.ai before adding a new one.
- Dates are `YYYY-MM-DD` strings in the student's own time zone. Use `lib/dates.ts`.
- Ranking and slip counting live in `lib/tasks.ts` and are tested. Update the tests with any change.
- Yellow marks only what to do now and the mic. Keep the rest of the screen quiet.
- Interface copy: plain, short, no guilt about missed tasks.
- Ippo never writes a student's assignment. If someone sounds in distress, stop the task talk and show support contacts.

## Next, in order
1. 27 Dec: "I'm stuck". One question to find the blocker, one step of five minutes or less, a timer, then "What pulled you away?"
2. 28 Dec: spoken morning brief (Bulbul v4 Flash), photo to tasks (Document AI).
3. 29 Dec: fixes, live link, demo video.
