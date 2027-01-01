# Oi! My Lunch

A three-track train runner set around Sydney. An ibis has your lunch. Swipe to switch tracks, jump and slide, run along the train roofs, and chase it down the line.

**[Play it now](https://ankursingh16.github.io/oi-my-lunch/)**, best on a phone. There is no build step and no server.

Signing in to the leaderboard is optional. [How your data is handled](https://ankursingh16.github.io/oi-my-lunch/privacy.html).

Got a score or some feedback? [Post it in Discussions](https://github.com/AnkurSingh16/oi-my-lunch/discussions).

## How to win

A run is a work week. Each day, Monday to Friday, is one trip along the line, and wins back one of your five lunch items. Every day is harder than the last. Finish Friday and you win the line. After that you can stop, or run overtime until you crash.

## Lines

| Line | From and to | Opens |
|---|---|---|
| Harbour run | Newtown to Milsons Point | From the start |
| Bay run | Central to Bondi Junction | From the start |
| Surf run | Sydenham to Cronulla | After 6 stations |
| Mountain run | Penrith to Katoomba | After 15 stations |

Some stations are skipped, and the scenery is a cartoon, not a map.

## Run it

```bash
npm start
```

Then open <http://localhost:8123>. On a computer, use the arrow keys.

```bash
npm test
```

The tests play 400 generated tracks to prove each one can be survived.

## Where things are

- `game/js/rules.js`: all gameplay, with no graphics. New lines go in `LINES`.
- `game/js/models.js`: every train, building and character, built from shapes in code.
- `game/js/game.js`: drawing, controls, screens, saved progress and sharing.
- `game/js/sound.js`: synthesised sound and music.
- `docs/leaderboard-design.md`: the plan for logins and a leaderboard.
- `game/js/config.js`: set your own repository and web address if you fork this.

## Contributing

Pull requests are welcome. Please keep it original: no transport agency logos, liveries or maps, no Opera House, and nothing copied from other games. Only add art, fonts or sounds you made or that have an open licence.

## Privacy

If you play without signing in, your progress stays in your browser. The game has no ads and no tracking. It loads Three.js from cdnjs and a font from Google Fonts, and opening the leaderboard contacts Google, so those services see a normal web request.

Signing in to the leaderboard is optional. If you do, Google Firebase stores your login details, a random nickname, your best scores and your saved progress. Your nickname and scores are public. The [privacy page](https://ankursingh16.github.io/oi-my-lunch/privacy.html) says exactly what is kept and how to delete it.

## Credits and licence

Code and models: [MIT](LICENSE). Uses [Three.js](https://threejs.org) (MIT) and the Sofia Sans Condensed font (SIL Open Font License).

This is an independent fan-made game. It is not affiliated with or endorsed by Sydney Trains, Transport for NSW or any other operator. Station names are used only as place names.
