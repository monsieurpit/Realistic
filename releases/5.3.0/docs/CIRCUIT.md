# Circuit: Léo, the racer persona (PatOS 4.6.0 beta 76)

Léo Bouchard is Pat Intelligence's third persona. He's a 22-year-old rookie racing driver from Trois-Rivières who learns real
Grand Prix circuits on PatOS's Mac. He shares nothing with Pat or Félix except the model, and he knows nothing about
them. The **Circuit** app (`js/apps/circuit.js`) lets anyone signed in watch him live. Only the PatOS system account can
start or stop him, send him to a circuit, or call a race weekend.

## Where things are

| Piece | File | What it does |
|---|---|---|
| Circuits | `pat-intelligence/personas/racer/tracks.json`, `track.ts` | Eight real outlines, resampled every 5 m (built by `tools/make-tracks.ts` from GeoJSON). Curvature, numbered corners, sectors, DRS zones, run-off, climate and race length for each circuit. |
| Car | `physics.ts` | Friction circle with downforce. Grip depends on the compound (soft, medium, hard, inter, wet), tyre temperature, wear (with a cliff past 72%), rain, fuel mass and damage. Also braking lock-ups, DRS, slipstream, gravel, track limits (a lap over them doesn't count), walls (a glancing hit damages the car, a real hit ends the run), stalls and sectors. |
| Brain | `brain.ts` | A 15-14-2 network. It senses lateral position, heading error, speed, look-ahead curvature, corner demand against the grip available, grip level, whether he's off the track, and the car ahead (gap, which side, how fast he's closing). It outputs steering and pedal. Can be trained by backprop. |
| Corpus | `corpus.ts` | About 40 bilingual driving lessons (braking, the line, tyres, wet, racecraft, strategy, mind), notes on each circuit, and the coach's principles. `lessonsFor(situation)` picks the lessons that fit a moment. |
| Coach | `coach.ts` | The corpus's principles as a driver: a late-apex line and a speed profile with a braking pass. It finishes every circuit, dry and wet. |
| Learning | `learningEngine.ts` | The simulator: on a new circuit, and each time he comes back to one, he does laps of it behind the coach, trained gently on top of what he knows (`simulator`, `bringIn`), so nothing is lost. A demonstration that crashes puts the car back on track and carries on. Study sessions (DAgger) after 8 generations without progress, at most every 12. His own call (`strategy.work`, a corner chosen by his mind) weighs his mistakes there more. Traffic in practice once he completes a lap (`trafficFor`: 2 cars, one more every 40 generations, up to 5, paced just off his best lap); damage costs fitness. Driving school (imitation of the coach, who wobbles on purpose so Léo also learns to recover). Practice (neuroevolution: 40 drivers, 4 elites, the 1-in-5 rule for mutation size, scaled by his chosen risk). Study sessions when he's stuck (DAgger: his own laps, labelled by the coach). A notebook of the corners where he crashes or goes off, and a hall of fame of his best laps. |
| Weather | `weather.ts` | Showers come and go according to each circuit's climate. The track wets faster than it dries, and a wet track is cooler. |
| Weekends | `weekend.ts` | Eleven fictional rivals. Qualifying is an out-lap plus two flying laps. Races have five lights, racecraft (slipstream, a pass on the side with room, lifting when there's none, going around stopped cars), contact (a nudge, a bent wing or a race-ending hit), pit stops (wear, the wrong tyre for the weather, Léo's planned stops, damage) and points. `matchField` sets the rivals' pace around Léo's best lap, so a race is a race. |
| Traffic | `traffic.ts` | Other cars. Racecraft for the programme's drivers (slipstream, pass on the side with room, lift when blocked, go around stopped cars, give room alongside); contact between any two cars (damage by how hard they hit, one touch per 1.5 s); traffic cars driving the coach's line at a set pace; `paceFor` finds the pace that laps in a given time. Léo gets no racecraft: he has to learn it. |
| Simulator | `sim.ts` | A run is either a practice generation or a race. It's plain JSON and deterministic, so it can be saved mid-lap. `frame()` is what the app sees. |
| His own best moments (beta 76) | `learningEngine.ts` (`Tape`, `bestMoments`, `selfImitate`, `lossesOf`), `sim.ts` (`tapes`) | Every practice car is recorded (senses and actions, every other step) through 16 mini-sectors. After each generation the fastest clean pass through each mini-sector, from any car, is put together and his best driving is trained on it (self-imitation: only what a version of him actually did). Their sum is his ideal lap (`e.ideal`); `e.where` is where his best lap loses the most against it. Memory only, never saved. |
| The blend and credit (beta 76) | `learningEngine.ts` (`evolve`) | Each generation adds the log-weighted average of the ten best (evolution-strategy recombination) and a jittered copy. Every member of the field carries its origin (`e.origin`: school, sim, skill, mutation, cross, blend, self, study, race, newcomer); a new best credits the origin of the car that set it (`e.credit`, `e.lastWin`), shown in the Learning tab and told to his mind. |
| Race lessons and debrief (beta 76) | `weekend.ts` (`raceTape`, `report`), `learningEngine.ts` (`raceLesson`, `addLesson`), `index.ts` (`endRace`, `s.lastRace`) | Léo's race is recorded with what the coach (with racecraft) would have done at each moment. After the flag he learns from it (DAgger on his own race states plus his best race passes); the lesson joins the field of the next circuit (two members tagged `race`), where practice decides. The debrief: grid → finish, places won and lost lap by lap, pace against the winner on comparable laps, time stationary in the pits, offs and contact. It goes to his mind and to the Season tab. |
| Physics fixes (beta 76) | `traffic.ts` (`slipstream`), `weekend.ts` | The slipstream is computed for every car, Léo included (before, only the rivals' racecraft set it). A pit stop is about 2.5 s stationary (+3 s with a broken wing), then out at pit-lane speed. Finishers are classified by laps done, then crossing order. `tools/race-check.ts` replays a Grand Prix offline with his saved brain. |
| Skill | `index.ts` (`s.skill`) | His newest best driving, from any circuit: a new circuit starts from it (never back to driving school), and a circuit he returns to gets it in its field. |
| Persona | `index.ts` | Runs the session and keeps state on disk (`<HOME>/racer`). Triggers race weekends and runs the championship. Asks the model for his radio, journal, mood, strategy, the corner to work on and stop count. Answers are read whatever shape they come in (`textOf`, `cleanLine`): a line wrapped in an object, markdown or a label never reaches the app as "[object Object]". Builds the app's view. |

## How he pauses

`server.ts` calls `tick(gate, ms)` every 50 ms. `gate()` is busy whenever any other job wants the model: a message to Pat
or Félix (`pat`/`felix`), or Félix living a moment of his life (`life`). While it's busy nothing moves, and the session
carries on from the exact same step afterwards. His own thinking (`race.think`) goes last in the queue and gives way
through its `yield` signal. The run is saved every 10 s and on shutdown, so a restart picks it up mid-lap.

The session runs in real time while someone watches (frames every 0.1 s, posted twice a second), and 60× faster when no
one does. Once the car they follow is out of a practice generation, the rest of it runs 180× faster, so the next try starts
within seconds.

## Relay (`pat-relay.js`)

- `GET /api/pat/race?geo=1&lang=`: his full state (any signed-in account).
- `POST /api/pat/race/control {action: start|stop|track|auto|weekend, track, auto, lang}`: the system account only.
- `GET /api/pat/race/stream`: SSE carrying `{status}` and `{frames}`. Every field is checked and clamped. Each frame has 5
  numbers per car: x and y in dm, heading in mrad, state (0 running, 1 crashed, 2 out, 3 finished, 5 in the pits), and
  flags (1 sliding, 2 off track, 4 DRS, 8 slipstream, 16 damaged, 32 locking up, plus 64 × the compound).

## Tests

`test/unit/circuit.test.js` covers circuits, the car, tyres and rain, the coach on every circuit, traffic (seeing the car ahead, contact with it, cars touching each other, more traffic as he improves), learning and transfer
to a new circuit, determinism, a full race, contact, the gate, pause and resume after a restart, a race weekend scoring
the championship, and his mind (cleaned radio, corpus lessons, no knowledge of the other personas). The relay routes
are covered in `test/unit/pat-relay.test.js`.
