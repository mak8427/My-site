# Indovina il comune!

The game loads the selected province's municipality metadata, answer aliases,
polygon boundaries, outline and a 25,600-byte height grid. Province states,
draws in progress and records are saved in the browser. The previous session
keys and modifier IDs are retained.

- Run `sh tools/build-game.sh` from the portfolio root after editing the JS.
  Commit the resulting `dist/` bundle alongside the source. Three.js is bundled
  locally in a lazy-loaded chunk. See [Three.js license](../assets/orbit/three-LICENSE.txt).
- Run `node indovina-il-comune-il-gioco/tests/game.mjs` with Node 22.7+.
- After changing the province geometry, run `python3 tools/build-relief.py`
  with Pillow and NumPy. Each grid is sampled north to south over the
  bounding box of all municipality vertices. Heights are exaggerated in game.
- The Jersey 10 license is included in fonts. The UI also uses the portfolio's
  JetBrains Mono font.

[Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) were
accessed on 2026-12-13. Europe terrain data produced using Copernicus data
and information funded by the European Union – EU-DEM layers. Global GMTED2010
and SRTM terrain data courtesy of the U.S. Geological Survey. Global ETOPO1
terrain data U.S. National Oceanic and Atmospheric Administration.
[Attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).

## Public leaderboard

The trophy opens the all-time top 20 for each province. Players explicitly post
a nickname and their current run, including incomplete runs. The service replays
the sequence of finds, elapsed times, misses and card choices using the game's
scoring rules. It rejects impossible plays and mismatched totals. This is a
casual leaderboard. Client-reported moves and timing cannot prove human play.
A score from a save made before replay logging requires a new run to post.

A random browser token allows replacing a personal best or removing an entry
from that browser. Losing site storage loses this control. Nicknames are not
unique. The server stores a province-specific token hash, nickname, score and
number found. It never writes raw replays to the board. To moderate an entry,
stop the service, remove the row in the relevant province JSON and restart.

Run `node tests/scores.mjs` here to test with a temporary private store.
Production uses the systemd unit in server/ with Node 20.20+. Install the
server module, js/{game-state,scoring,deck,ranked-run,name-filter,hints}.js, the province
manifest and data/provinces/*/municipalities.json under /opt/comune-scores/
preserving relative paths. Restart the service when changing scoring or data.
The unit owns /var/lib/comune-scores/ outside the web root. Use one process.
In the site TLS virtual host proxy the scores route (including its query string)
to the loopback-only service:

```apache
ProxyPass "/indovina-il-comune-il-gioco/scores" "http://127.0.0.1:18767/scores"
```
