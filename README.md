# Ippo (இப்போ)

**Not later, now.** Ippo is a voice-first chief of staff for students. Say everything on your mind in one go, in any mix of languages. Ippo splits it into tasks, puts each in the right box, and shows you the one to do now.

Built for the Sarvam Year-End Hackathon 2026.

## What works today

- Speak or type several tasks at once, for example "DBMS lab on Monday, naalaikku placement form, and call Amma".
- Each task gets a box (Classes, Placements, Clubs, Personal) and a date if you said one.
- The top of the screen shows one task: whatever is late or due, then whatever you have put off most.
- Photograph a notice or assignment sheet, and Ippo adds the tasks in it with their dates.
- "I'm stuck" asks what is in the way, then gives one step of five minutes or less with a timer. It never does the assignment for you.
- If someone sounds in distress, Ippo stops the task talk and shows support contacts.
- "Play brief" reads out what to start with, the next two tasks and how many are left. The words also appear on screen.
- "Later" asks for a date and counts how often you have moved a task. It steps aside for today and comes back tomorrow.

## How Sarvam is used

| Service | Job |
| --- | --- |
| Saaras v4, `codemix` mode | Turns mixed-language speech into text |
| Sarvam 105B, JSON output | Splits the text into tasks with a box and a date, finds one small step when you are stuck, and notices distress |
| Document AI Parse | Reads the text in a photo of a notice |
| Bulbul v4 Flash | Speaks the brief |

All calls are in [`lib/sarvam.ts`](lib/sarvam.ts). The prompt is in [`lib/extract.ts`](lib/extract.ts).

## Run it

You need Node 22 or later.

```bash
npm install
cp .env.example .env.local   # add your SARVAM_API_KEY
npm run check:sarvam         # three small real calls to confirm the key
npm run dev                  # http://localhost:3000
```

The microphone works on `localhost` and on `https` addresses only. To try it on a phone, use a deployed link.

To work on the interface without spending credits, run `npm run fake` in a second terminal and set `SARVAM_BASE_URL=http://localhost:8787` in `.env.local`.

## Save tasks across devices (optional)

Without Supabase, tasks stay in the browser they were added in. To store them in a database:

1. Create a Supabase project and run [`supabase/migrations/0001_tasks.sql`](supabase/migrations/0001_tasks.sql) in the SQL editor.
2. Turn on anonymous sign-ins in the authentication settings.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to `.env.local`.

Each browser gets its own anonymous account, and row-level security keeps its tasks private. Moving an account between devices needs a sign-in step that isn't built yet.

## Privacy and limits

- Recordings go to Sarvam to be transcribed. Ippo does not store the audio.
- Photos also go to Sarvam to be read. Your browser shrinks them first, which removes the location saved in them. Ippo does not store them.
- Recordings stop at 28 seconds, because Sarvam's direct endpoint accepts 30.
- To protect credits, each visitor gets 20 captures and 20 briefs per 10 minutes, and everyone together gets 300 captures and 200 briefs a day. These counts live in memory, so they reset on restart and are separate for each server instance.

## Checks

```bash
npm test
npm run typecheck
```

