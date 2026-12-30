# Logins and leaderboard: design

**Status:** Google and GitHub logins, the leaderboard, cloud progress and data deletion are built and tested against a local copy of Firebase. They stay hidden until `firebase` is set in `game/js/config.js` ([setup steps](leaderboard-setup.md)). Facebook and TikTok are not built.

## Goal
Players can compare scores per line and keep progress across devices, at no running cost to the maintainer.

## Rules
- Playing never needs an account. Signing in adds the leaderboard and cloud-saved progress.
- No service that can send a bill. If a free limit is hit, the leaderboard stops for the day and the game carries on.
- Players get a random nickname from fixed word lists and can swap it for another. Free text is not allowed, so there is nothing to moderate. Real names, emails and profile photos are never shown.
- Players can delete their account and scores from inside the game.

## Approaches
1. **Firebase, free Spark plan (recommended).** No payment card. Firestore allows 50,000 reads and 20,000 writes a day at no cost. Google, Facebook and GitHub logins are built in. TikTok is not.
2. **Supabase, free plan.** Similar features, but free projects pause after a week without activity, which would break the leaderboard in a quiet week.
3. **GitHub only.** Scores posted as discussions. Free and simple, but no real ranking, and most players have no GitHub account.

## Login order
1. **Google and GitHub:** first, the least setup.
2. **Facebook:** next. Needs a Meta developer app switched to live mode, and may need business verification.
3. **TikTok:** last. Needs TikTok's app review and a small server to hold a secret key and exchange logins.

## Data
- `players/{uid}`: nickname, saved progress.
- `boards/{line}/scores/{uid}`: nickname, best score, date. One row per player per line.
- The leaderboard reads the top 25 for a line and caches it for five minutes, to stay inside the free limits.

## Cheating
The code is public and scores come from the player's device, so a determined cheat can fake one. Database rules will reject impossible scores and let players write only their own row. That stops casual cheating, not all of it.

## Before launch
- Facebook and TikTok also need a public data deletion page.
- A check on Australian rules for children's data and accounts.
