/* Gold PitCode apps: whole small .pitx apps written for training, one idea each, short enough to read in one go.
   Rules for this file (quality over quantity):
     - every app passes PitCode's checker with 0 mistakes and 0 warnings (main.pitx, rules.pit, styles.pitoss together)
     - an app with logic worth testing keeps it in rules.pit, and its hidden test (rules_test.pit) must pass with pit test
     - no app repeats a nightly PatCode task (eval/patcode-tasks.ts) or a held-out item (eval/pitcode-heldout.cjs)
     - markup never assigns: buttons call functions; inputs use a typed(e) function
   An app that fails is left out of the dataset and reported by pitcode.ts, never patched by hand there. */
import type { Gold } from './gold-pitcode.ts';

const APP = (id: string, en: string[], fr: string[], files: { main: string; rules?: string; styles?: string }, test: string | undefined, noteEn: string, noteFr: string): Gold => ({
  id, kind: 'app', en, fr,
  files: { 'main.pitx': files.main, ...(files.rules ? { 'rules.pit': files.rules } : {}), ...(files.styles ? { 'styles.pitoss': files.styles } : {}) },
  test, noteEn, noteFr
});

export const GOLD_APPS: Gold[] = [
  APP('app-grade-average',
    ['Make a PitCode app where I type grades out of 100, add them to a list, and it shows the average.', 'PitCode .pitx: grade average calculator'],
    ['Fais une app PitCode où je tape des notes sur 100, je les ajoute à une liste, et elle montre la moyenne.'],
    {
      rules: `share mean(grades) => {
  when grades.isEmpty {
    back nil
  }
  back grades.average().round(1)
}
`,
      main: `use { mean } from "./rules.pit"

pit state = store({grades: [], text: ""})

typed(e) => {
  state.text = e.target.value
}

add() => {
  pit g = num(state.text)
  when g != nil and g >= 0 and g <= 100 {
    state.grades = state.grades + [g]
    state.text = ""
  }
}

App() => <main>
  <h1>Grade average</h1>
  <div class="row">
    <input class="grow" value={state.text} onInput={typed} placeholder="A grade out of 100"/>
    <button class="primary" onClick={() => add()}>Add</button>
  </div>
  <p class="big">{state.grades.isEmpty ? "No grades yet" : mean(state.grades)}</p>
  <p class="muted">{state.grades.join(", ")}</p>
</main>

draw(App)
`
    },
    `use { mean } from "./rules.pit"
test("mean", () => {
  expect(mean([80, 90, 75]), 81.7)
  expect(mean([100]), 100)
  expect(mean([]), nil)
})
`,
    'The math lives in rules.pit so it can be tested; add() ignores anything that isn’t a number from 0 to 100.',
    'Le calcul est dans rules.pit pour pouvoir le tester; add() ignore tout ce qui est pas un nombre de 0 à 100.'),

  APP('app-reading-list',
    ['Make a reading list app in PitCode: add book titles, and tapping a book’s status cycles To read → Reading → Done. Keep the list saved.'],
    ['Fais une liste de lecture en PitCode : on ajoute des titres, et toucher le statut d’un livre passe de À lire → En cours → Fini. Garde la liste sauvegardée.'],
    {
      main: `lock NEXT = {"To read": "Reading", "Reading": "Done", "Done": "To read"}

pit state = store({books: [], text: ""})

start() => {
  pit saved = wait js.patos.storage.get("books")
  when saved != nil {
    state.books = saved
  }
}

save(list) => {
  state.books = list
  js.patos.storage.set("books", list)
}

typed(e) => {
  state.text = e.target.value
}

add() => {
  pit title = state.text.trim()
  when title != "" {
    save(state.books + [{title: title, status: "To read"}])
    state.text = ""
  }
}

advance(i) => {
  save(state.books.map((b, k) => k == i ? {title: b.title, status: NEXT[b.status]} : b))
}

App() => <main>
  <h1>Reading list</h1>
  <div class="row">
    <input class="grow" value={state.text} onInput={typed} placeholder="Book title"/>
    <button class="primary" onClick={() => add()}>Add</button>
  </div>
  <ul class="list">
    {state.books.map((b, i) => <li class="row">
      <span class="grow">{b.title}</span>
      <button onClick={() => advance(i)}>{b.status}</button>
    </li>)}
  </ul>
  <p class="muted">{state.books.count((b) => b.status == "Done")} of {state.books.size} read</p>
</main>

start()
draw(App)
`
    },
    undefined,
    'NEXT maps each status to the one after it, so advance() is a single lookup. js.patos.storage is async: start() waits for the saved list, and save() writes every change.',
    'NEXT associe chaque statut au suivant, donc advance() fait juste une recherche. js.patos.storage est asynchrone : start() attend la liste sauvegardée, et save() écrit chaque changement.'),

  APP('app-times-quiz',
    ['Make a multiplication quiz in PitCode: it shows a random question like 7 × 8, I type the answer, and it keeps my score.'],
    ['Fais un quiz de tables de multiplication en PitCode : une question au hasard comme 7 × 8, je tape la réponse, et ça garde mon score.'],
    {
      main: `pit state = store({a: math.random(1, 10), b: math.random(1, 10), text: "", score: 0, asked: 0, last: ""})

typed(e) => {
  state.text = e.target.value
}

check() => {
  pit answer = num(state.text)
  when answer == nil {
    back
  }
  state.asked = state.asked + 1
  when answer == state.a * state.b {
    state.score = state.score + 1
    state.last = "Right!"
  } other {
    state.last = "Not quite: {state.a} × {state.b} = {state.a * state.b}"
  }
  state.a = math.random(1, 10)
  state.b = math.random(1, 10)
  state.text = ""
}

App() => <main>
  <h1>Times tables</h1>
  <p class="big">{state.a} × {state.b}</p>
  <div class="row">
    <input class="grow" value={state.text} onInput={typed} placeholder="Your answer"/>
    <button class="primary" onClick={() => check()}>Check</button>
  </div>
  <p>{state.last}</p>
  <p class="muted">Score: {state.score} / {state.asked}</p>
</main>

draw(App)
`
    },
    undefined,
    'A bare back leaves check() early when the box isn’t a number, so an empty answer doesn’t count as a try.',
    'Un back tout seul sort de check() tout de suite quand la boîte est pas un nombre : une réponse vide compte pas comme un essai.'),

  APP('app-tic-tac-toe',
    ['Make tic-tac-toe in PitCode for two players on the same screen, with a 3 by 3 grid, who wins, and a New game button. Test the winner check.', 'PitCode app: tic tac toe'],
    ['Fais un tic-tac-toe en PitCode pour deux joueurs sur le même écran : une grille 3 par 3, qui gagne, et un bouton Nouvelle partie. Teste la vérification du gagnant.'],
    {
      rules: `lock LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]

share winner(cells) => {
  loop line in LINES {
    pit a = cells[line[0]]
    when a != "" and a == cells[line[1]] and a == cells[line[2]] {
      back a
    }
  }
  back nil
}
`,
      main: `use { winner } from "./rules.pit"

lock EMPTY = ["", "", "", "", "", "", "", "", ""]

pit state = store({cells: EMPTY, turn: "X"})

play(i) => {
  when state.cells[i] == "" and winner(state.cells) == nil {
    state.cells = state.cells.map((c, k) => k == i ? state.turn : c)
    state.turn = state.turn == "X" ? "O" : "X"
  }
}

restart() => {
  state.cells = EMPTY
  state.turn = "X"
}

status() => {
  pit w = winner(state.cells)
  when w != nil {
    back "{w} wins!"
  } orwhen not state.cells.has("") {
    back "It's a draw"
  }
  back "{state.turn} to play"
}

Cell(props) => <button class="cell" onClick={() => play(props.i)}>{props.v}</button>

App() => <main>
  <h1>Tic-tac-toe</h1>
  <p>{status()}</p>
  <div class="board">{state.cells.map((c, i) => <Cell v={c} i={i}/>)}</div>
  <button class="primary" onClick={() => restart()}>New game</button>
</main>

draw(App)
`,
      styles: `style .board {
  display: grid
  column-sizes: repeat(3, 1fr)
  gap: 6
  max-width: 240
  margin: 12 0
}

style .cell {
  ratio: 1
  font-size: 28
  weight: 600
}
`
    },
    `use { winner } from "./rules.pit"
test("winner", () => {
  expect(winner(["X", "X", "X", "", "O", "O", "", "", ""]), "X")
  expect(winner(["O", "X", "", "X", "O", "", "", "X", "O"]), "O")
  expect(winner(["X", "O", "X", "X", "O", "O", "O", "X", "X"]), nil)
  expect(winner(["", "", "", "", "", "", "", "", ""]), nil)
})
`,
    'winner() checks the 8 lines in rules.pit, where the test can reach it; the board is a 3-column grid (column-sizes is .pitoss’s grid-template-columns).',
    'winner() vérifie les 8 lignes dans rules.pit, où le test peut l’atteindre; le plateau est une grille de 3 colonnes (column-sizes, c’est le grid-template-columns de .pitoss).'),

  APP('app-faq',
    ['Make an FAQ page in PitCode: questions you tap to open the answer, only one open at a time.'],
    ['Fais une page FAQ en PitCode : on touche une question pour voir la réponse, une seule ouverte à la fois.'],
    {
      main: `lock FAQ = [
  {q: "What is PitCode?", a: "A small language for writing PatOS apps."},
  {q: "Where do my apps run?", a: "Inside PatOS, each in its own window."},
  {q: "Can an app remember things?", a: "Yes: js.patos.storage keeps data when the app closes."}
]

pit state = store({open: nil})

toggle(i) => {
  state.open = state.open == i ? nil : i
}

App() => <main>
  <h1>FAQ</h1>
  {FAQ.map((item, i) => <section>
    <button class="question" onClick={() => toggle(i)}>{state.open == i ? "−" : "+"} {item.q}</button>
    {state.open == i ? <p>{item.a}</p> : nil}
  </section>)}
</main>

draw(App)
`
    },
    undefined,
    'open holds the number of the open question (nil when none); tapping it again closes it, and : nil shows nothing.',
    'open garde le numéro de la question ouverte (nil s’il y en a aucune); la retoucher la ferme, et : nil affiche rien.'),

  APP('app-recipe-scaler',
    ['Make a recipe scaler in PitCode: a pancake recipe for 4, and + / - buttons that change the number of people and every amount.'],
    ['Fais une app PitCode qui ajuste une recette : des crêpes pour 4, et des boutons + / - qui changent le nombre de personnes et toutes les quantités.'],
    {
      rules: `share scale(amount, from, to) => (amount * to / from).round(2)
`,
      main: `use { scale } from "./rules.pit"

lock BASE = 4
lock INGREDIENTS = [
  {name: "flour", amount: 250, unit: "g"},
  {name: "milk", amount: 500, unit: "ml"},
  {name: "eggs", amount: 2, unit: ""},
  {name: "sugar", amount: 30, unit: "g"}
]

pit state = store({people: BASE})

change(by) => {
  state.people = (state.people + by).clamp(1, 20)
}

App() => <main>
  <h1>Pancakes</h1>
  <div class="row">
    <button onClick={() => change(-1)}>-</button>
    <p class="grow">{state.people} people</p>
    <button onClick={() => change(1)}>+</button>
  </div>
  <ul class="list">
    {INGREDIENTS.map((x) => <li>{scale(x.amount, BASE, state.people)} {x.unit} {x.name}</li>)}
  </ul>
</main>

draw(App)
`
    },
    `use { scale } from "./rules.pit"
test("scale", () => {
  expect(scale(200, 4, 6), 300)
  expect(scale(1, 4, 2), 0.5)
  expect(scale(3, 4, 3), 2.25)
})
`,
    'Every amount is worked out from the recipe’s own 4 people, so going up and back down never drifts; clamp keeps 1 to 20 people.',
    'Chaque quantité est calculée à partir des 4 personnes de la recette, donc monter puis redescendre change rien; clamp garde de 1 à 20 personnes.'),

  APP('app-calculator',
    ['Make a simple calculator in PitCode: two number boxes and +, -, ×, ÷ buttons. Dividing by zero should say so instead of crashing.'],
    ['Fais une calculatrice simple en PitCode : deux boîtes pour les nombres et des boutons +, -, ×, ÷. Diviser par zéro doit le dire au lieu de planter.'],
    {
      rules: `share compute(a, op, b) => match op {
  "+" => a + b
  "-" => a - b
  "×" => a * b
  "÷" => b == 0 ? nil : a / b
  other => nil
}
`,
      main: `use { compute } from "./rules.pit"

pit state = store({a: "", b: "", result: ""})

typedA(e) => {
  state.a = e.target.value
}

typedB(e) => {
  state.b = e.target.value
}

run(op) => {
  pit a = num(state.a)
  pit b = num(state.b)
  when a == nil or b == nil {
    state.result = "Type two numbers"
    back
  }
  pit r = compute(a, op, b)
  state.result = r == nil ? "Can't divide by zero" : "{a} {op} {b} = {r.round(4)}"
}

App() => <main>
  <h1>Calculator</h1>
  <input value={state.a} onInput={typedA} placeholder="First number"/>
  <input value={state.b} onInput={typedB} placeholder="Second number"/>
  <div class="row">
    {["+", "-", "×", "÷"].map((op) => <button class="grow" onClick={() => run(op)}>{op}</button>)}
  </div>
  <p class="big">{state.result}</p>
</main>

draw(App)
`
    },
    `use { compute } from "./rules.pit"
test("compute", () => {
  expect(compute(2, "+", 3), 5)
  expect(compute(2, "×", 4), 8)
  expect(compute(10, "÷", 4), 2.5)
  expect(compute(1, "÷", 0), nil)
})
`,
    'match picks the operation; ÷ gives nil for zero and the app turns that into a message. Each box has its own typed function.',
    'match choisit l’opération; ÷ donne nil pour zéro et l’app en fait un message. Chaque boîte a sa propre fonction typed.'),

  APP('app-quotes',
    ['Make a quote viewer in PitCode with Previous and Next buttons that wrap around, and "2 / 4" showing where I am.'],
    ['Fais une app PitCode qui montre des citations, avec des boutons Précédente et Suivante qui recommencent au début, et « 2 / 4 » pour savoir où je suis.'],
    {
      main: `lock QUOTES = [
  "Well begun is half done.",
  "Practice makes progress.",
  "Small steps still move you forward.",
  "The best time to start is now."
]

pit state = store({i: 0})

go(by) => {
  state.i = (state.i + by + QUOTES.size) % QUOTES.size
}

App() => <main>
  <h1>Quotes</h1>
  <blockquote class="big">{QUOTES[state.i]}</blockquote>
  <div class="row">
    <button onClick={() => go(-1)}>Previous</button>
    <p class="grow muted">{state.i + 1} / {QUOTES.size}</p>
    <button onClick={() => go(1)}>Next</button>
  </div>
</main>

draw(App)
`
    },
    undefined,
    'Adding QUOTES.size before % keeps the position positive, so Previous on the first quote goes to the last one.',
    'Ajouter QUOTES.size avant le % garde la position positive : Précédente sur la première citation va à la dernière.'),

  APP('app-poll',
    ['Make a poll app in PitCode: Pizza, Sushi or Tacos, a Vote button for each, and the votes with percentages.'],
    ['Fais un sondage en PitCode : Pizza, Sushi ou Tacos, un bouton Voter pour chacun, et les votes avec les pourcentages.'],
    {
      rules: `share percents(votes) => {
  pit total = votes.sum()
  when total == 0 {
    back votes.map((v) => 0)
  }
  back votes.map((v) => (v * 100 / total).round())
}
`,
      main: `use { percents } from "./rules.pit"

lock OPTIONS = ["Pizza", "Sushi", "Tacos"]

pit state = store({votes: [0, 0, 0]})

vote(i) => {
  state.votes = state.votes.map((v, k) => k == i ? v + 1 : v)
}

App() => <main>
  <h1>Supper tonight?</h1>
  <ul class="list">
    {OPTIONS.map((name, i) => <li class="row">
      <span class="grow">{name}: {state.votes[i]} votes ({percents(state.votes)[i]}%)</span>
      <button onClick={() => vote(i)}>Vote</button>
    </li>)}
  </ul>
  <p class="muted">{state.votes.sum()} votes in all</p>
</main>

draw(App)
`
    },
    `use { percents } from "./rules.pit"
test("percents", () => {
  expect(percents([1, 1, 2]), [25, 25, 50])
  expect(percents([3, 0, 0]), [100, 0, 0])
  expect(percents([0, 0, 0]), [0, 0, 0])
})
`,
    'percents() handles zero votes first, so it never divides by zero; votes is a list in the same order as OPTIONS.',
    'percents() règle le cas sans vote en premier, donc elle divise jamais par zéro; votes est une liste dans le même ordre qu’OPTIONS.'),

  APP('app-leaderboard',
    ['Make a leaderboard in PitCode: type a player name and points, Add, and the list stays sorted from most to fewest points.'],
    ['Fais un tableau des meneurs en PitCode : on tape un nom de joueur et des points, Ajouter, et la liste reste triée du plus de points au moins.'],
    {
      main: `pit state = store({players: [], name: "", points: ""})

typedName(e) => {
  state.name = e.target.value
}

typedPoints(e) => {
  state.points = e.target.value
}

add() => {
  pit n = state.name.trim()
  pit p = num(state.points)
  when n != "" and p != nil {
    state.players = state.players + [{name: n, points: p}]
    state.name = ""
    state.points = ""
  }
}

ranked() => state.players.sortBy((p) => -p.points)

App() => <main>
  <h1>Leaderboard</h1>
  <div class="row">
    <input class="grow" value={state.name} onInput={typedName} placeholder="Player"/>
    <input value={state.points} onInput={typedPoints} placeholder="Points"/>
    <button class="primary" onClick={() => add()}>Add</button>
  </div>
  <ol class="list">
    {ranked().map((p) => <li class="row">
      <span class="grow">{p.name}</span>
      <b>{p.points}</b>
    </li>)}
  </ol>
</main>

draw(App)
`
    },
    undefined,
    'The list is stored in the order it was added; ranked() gives a sorted copy, highest first because it sorts by -points.',
    'La liste est gardée dans l’ordre d’ajout; ranked() donne une copie triée, la plus haute en premier parce qu’elle trie par -points.'),

  APP('app-speed',
    ['Make a speed calculator in PitCode: type a distance in km and a time in minutes, and it shows the average speed in km/h.'],
    ['Fais un calculateur de vitesse en PitCode : on tape une distance en km et un temps en minutes, et ça montre la vitesse moyenne en km/h.'],
    {
      rules: `share speed(km, minutes) => {
  when minutes <= 0 {
    back nil
  }
  back (km / minutes * 60).round(1)
}
`,
      main: `use { speed } from "./rules.pit"

pit state = store({km: "", minutes: ""})

typedKm(e) => {
  state.km = e.target.value
}

typedMinutes(e) => {
  state.minutes = e.target.value
}

result() => {
  pit k = num(state.km)
  pit m = num(state.minutes)
  when k == nil or m == nil {
    back "Type a distance and a time"
  }
  pit s = speed(k, m)
  back s == nil ? "The time has to be more than 0" : "{s} km/h"
}

App() => <main>
  <h1>Average speed</h1>
  <input value={state.km} onInput={typedKm} placeholder="Distance (km)"/>
  <input value={state.minutes} onInput={typedMinutes} placeholder="Time (minutes)"/>
  <p class="big">{result()}</p>
</main>

draw(App)
`
    },
    `use { speed } from "./rules.pit"
test("speed", () => {
  expect(speed(10, 30), 20)
  expect(speed(42, 180), 14)
  expect(speed(5, 0), nil)
})
`,
    'km per minute times 60 gives km/h; speed() refuses a time of 0 with nil, and result() turns each case into a sentence.',
    'Des km par minute fois 60, ça donne des km/h; speed() refuse un temps de 0 avec nil, et result() fait une phrase pour chaque cas.'),

  APP('app-hangman',
    ['Make a word guessing game in PitCode: a hidden word shown as _ _ _, letter buttons, 6 misses allowed, and a New word button. Test the hidden-word part.'],
    ['Fais un jeu de mot caché en PitCode : le mot montré comme _ _ _, des boutons de lettres, 6 erreurs permises, et un bouton Nouveau mot. Teste la partie qui cache le mot.'],
    {
      rules: `share masked(word, guessed) => word.chars().map((c) => guessed.has(c) ? c : "_").join(" ")

share solved(word, guessed) => word.chars().all((c) => guessed.has(c))
`,
      main: `use { masked, solved } from "./rules.pit"

lock WORDS = ["planet", "garden", "window", "rocket", "pencil"]
lock MAX_MISSES = 6

pit state = store({word: WORDS.random(), guessed: []})

misses() => state.guessed.count((c) => not state.word.has(c))

over() => solved(state.word, state.guessed) or misses() >= MAX_MISSES

guess(c) => {
  when not over() and not state.guessed.has(c) {
    state.guessed = state.guessed + [c]
  }
}

restart() => {
  state.word = WORDS.random()
  state.guessed = []
}

message() => {
  when solved(state.word, state.guessed) {
    back "You got it!"
  } orwhen misses() >= MAX_MISSES {
    back "It was {state.word}"
  }
  back "Misses: {misses()} / {MAX_MISSES}"
}

App() => <main>
  <h1>Guess the word</h1>
  <p class="big">{masked(state.word, state.guessed)}</p>
  <p class="muted">{message()}</p>
  <div class="letters">
    {"abcdefghijklmnopqrstuvwxyz".chars().map((c) => <button disabled={state.guessed.has(c) or over()} onClick={() => guess(c)}>{c}</button>)}
  </div>
  <button class="primary" onClick={() => restart()}>New word</button>
</main>

draw(App)
`,
      styles: `style .letters {
  display: flex
  wrap: wrap
  gap: 4
  margin: 12 0
}

style .letters button {
  width: 36
}
`
    },
    `use { masked, solved } from "./rules.pit"
test("masked", () => {
  expect(masked("pit", ["p"]), "p _ _")
  expect(masked("aa", []), "_ _")
  expect(solved("pit", ["t", "i", "p"]), true)
  expect(solved("pit", ["p"]), false)
})
`,
    'The guesses are one list; misses are the guessed letters not in the word, so nothing has to be counted twice. wrap is .pitoss’s flex-wrap.',
    'Les essais sont une seule liste; les erreurs, ce sont les lettres essayées qui sont pas dans le mot, donc rien à compter en double. wrap, c’est le flex-wrap de .pitoss.'),

  APP('app-pixel-grid',
    ['Make an 8 by 8 pixel drawing grid in PitCode: tapping a square turns it on or off, and a Clear button.'],
    ['Fais une grille de dessin de 8 par 8 pixels en PitCode : toucher un carré l’allume ou l’éteint, et un bouton Effacer.'],
    {
      main: `pit state = store({pixels: (1..=64).map((n) => false)})

paint(i) => {
  state.pixels = state.pixels.map((p, k) => k == i ? not p : p)
}

clear() => {
  state.pixels = state.pixels.map((p) => false)
}

App() => <main>
  <h1>Pixels</h1>
  <div class="pixels">
    {state.pixels.map((p, i) => <button class={p ? "px on" : "px"} aria-label={"Pixel {i + 1}"} onClick={() => paint(i)}/>)}
  </div>
  <p class="muted">{state.pixels.count((p) => p)} on</p>
  <button onClick={() => clear()}>Clear</button>
</main>

draw(App)
`,
      styles: `style .pixels {
  display: grid
  column-sizes: repeat(8, 1fr)
  gap: 2
  max-width: 320
  margin: 12 0
}

style .px {
  ratio: 1
  padding: 0
  corners: 2
  background: var(--patos-bg)
  border: 1 solid var(--patos-text)
}

style .px.on {
  background: var(--patos-text)
}
`
    },
    undefined,
    'The grid is one list of 64 true/false values; .pitoss lays it out in 8 columns, and ratio (aspect-ratio) keeps each square square.',
    'La grille, c’est une liste de 64 vrai/faux; .pitoss la place en 8 colonnes, et ratio (aspect-ratio) garde chaque carré carré.'),

  APP('app-chess-clock',
    ['Make a chess clock in PitCode: two players with 5 minutes each; a player taps their side after moving and the other clock starts. Show m:ss.'],
    ['Fais une horloge d’échecs en PitCode : deux joueurs avec 5 minutes chacun; un joueur touche son côté après avoir joué et l’autre horloge part. Affiche m:ss.'],
    {
      main: `lock START = 300

pit state = store({left: [START, START], turn: nil, timer: nil})

pad(n) => n < 10 ? "0{n}" : "{n}"

clock(s) => "{(s / 60).floor()}:{pad(s % 60)}"

stopIt() => {
  when state.timer != nil {
    cancel(state.timer)
    state.timer = nil
  }
}

tick() => {
  pit t = state.turn
  state.left = state.left.map((s, k) => k == t ? s - 1 : s)
  when state.left[t] == 0 {
    stopIt()
  }
}

press(player) => {
  when state.left.has(0) {
    back
  }
  state.turn = 1 - player
  when state.timer == nil {
    state.timer = every(1000, () => tick())
  }
}

reset() => {
  stopIt()
  state.left = [START, START]
  state.turn = nil
}

App() => <main>
  <h1>Chess clock</h1>
  <div class="row">
    {[0, 1].map((p) => <button class="grow big" disabled={state.turn != nil and state.turn != p} onClick={() => press(p)}>{clock(state.left[p])}</button>)}
  </div>
  <p class="muted">{state.left.has(0) ? "Time!" : "Tap your clock after your move"}</p>
  <button onClick={() => reset()}>Reset</button>
</main>

draw(App)
`
    },
    undefined,
    'One every() timer takes a second off whoever’s turn it is; only the player whose clock is running can tap. stop is a keyword, so it’s stopIt.',
    'Un seul timer every() enlève une seconde à celui dont c’est le tour; seul le joueur dont l’horloge roule peut toucher. stop est un mot-clé, donc c’est stopIt.'),

  APP('app-friend-search',
    ['Make a friends list in PitCode with a search box that filters the names as I type, and a message when nobody matches.'],
    ['Fais une liste d’amis en PitCode avec une boîte de recherche qui filtre les noms pendant que je tape, et un message quand personne correspond.'],
    {
      main: `lock FRIENDS = ["Alex Martin", "Béatrice Roy", "Chloé Gagnon", "David Tremblay", "Émile Côté", "Florence Lavoie"]

pit state = store({query: ""})

typed(e) => {
  state.query = e.target.value
}

shown() => FRIENDS.keep((f) => f.lower().has(state.query.trim().lower()))

App() => <main>
  <h1>Friends</h1>
  <input value={state.query} onInput={typed} placeholder="Search"/>
  <p class="muted">{shown().size} of {FRIENDS.size}</p>
  <ul class="list">
    {shown().map((f) => <li>{f}</li>)}
  </ul>
  {shown().isEmpty ? <p>No one matches “{state.query}”.</p> : nil}
</main>

draw(App)
`
    },
    undefined,
    'Nothing is stored but the query: shown() filters the full list every time, lower-casing both sides so Chl finds chloé.',
    'Rien est gardé sauf la recherche : shown() filtre la liste complète chaque fois, en minuscules des deux côtés pour que Chl trouve chloé.'),

  APP('app-study-log',
    ['Make a study log in PitCode: add a subject and minutes, list the sessions, and show the total like "2 h 15 min". Test the time formatting.'],
    ['Fais un journal d’étude en PitCode : on ajoute une matière et des minutes, ça liste les séances et montre le total comme « 2 h 15 min ». Teste le formatage du temps.'],
    {
      rules: `share duration(minutes) => {
  pit h = (minutes / 60).floor()
  pit m = minutes % 60
  when h == 0 {
    back "{m} min"
  } orwhen m == 0 {
    back "{h} h"
  }
  back "{h} h {m} min"
}
`,
      main: `use { duration } from "./rules.pit"

pit state = store({sessions: [], subject: "", minutes: ""})

typedSubject(e) => {
  state.subject = e.target.value
}

typedMinutes(e) => {
  state.minutes = e.target.value
}

add() => {
  pit s = state.subject.trim()
  pit m = num(state.minutes)
  when s != "" and m != nil and m > 0 {
    state.sessions = state.sessions + [{subject: s, minutes: m}]
    state.subject = ""
    state.minutes = ""
  }
}

App() => <main>
  <h1>Study log</h1>
  <div class="row">
    <input class="grow" value={state.subject} onInput={typedSubject} placeholder="Subject"/>
    <input value={state.minutes} onInput={typedMinutes} placeholder="Minutes"/>
    <button class="primary" onClick={() => add()}>Add</button>
  </div>
  <ul class="list">
    {state.sessions.map((s) => <li>{s.subject}: {duration(s.minutes)}</li>)}
  </ul>
  <p class="big">{duration(state.sessions.sumBy((s) => s.minutes))}</p>
</main>

draw(App)
`
    },
    `use { duration } from "./rules.pit"
test("duration", () => {
  expect(duration(135), "2 h 15 min")
  expect(duration(45), "45 min")
  expect(duration(120), "2 h")
  expect(duration(0), "0 min")
})
`,
    'Minutes are stored as numbers and only turned into text by duration(), so the total is just sumBy().',
    'Les minutes sont gardées en nombres et deviennent du texte seulement dans duration(), donc le total, c’est juste sumBy().'),

  APP('app-savings-goal',
    ['Make a savings goal app in PitCode: the goal, what I have saved, how much I add each week, and how many weeks are left.'],
    ['Fais une app PitCode pour un objectif d’épargne : l’objectif, ce que j’ai déjà, combien j’ajoute chaque semaine, et combien de semaines il reste.'],
    {
      rules: `share weeksToGoal(goal, saved, perWeek) => {
  when saved >= goal {
    back 0
  }
  when perWeek <= 0 {
    back nil
  }
  back ((goal - saved) / perWeek).ceil()
}
`,
      main: `use { weeksToGoal } from "./rules.pit"

pit state = store({goal: "", saved: "", perWeek: ""})

typed(field, e) => {
  state[field] = e.target.value
}

answer() => {
  pit g = num(state.goal)
  pit s = num(state.saved) or 0
  pit w = num(state.perWeek) or 0
  when g == nil {
    back "Type your goal"
  }
  pit weeks = weeksToGoal(g, s, w)
  when weeks == nil {
    back "Add something each week to get there"
  }
  back weeks == 0 ? "Goal reached!" : "{weeks} weeks to go"
}

App() => <main>
  <h1>Savings goal</h1>
  <input value={state.goal} onInput={(e) => typed("goal", e)} placeholder="Goal ($)"/>
  <input value={state.saved} onInput={(e) => typed("saved", e)} placeholder="Saved so far ($)"/>
  <input value={state.perWeek} onInput={(e) => typed("perWeek", e)} placeholder="Each week ($)"/>
  <p class="big">{answer()}</p>
</main>

draw(App)
`
    },
    `use { weeksToGoal } from "./rules.pit"
test("weeks to goal", () => {
  expect(weeksToGoal(500, 100, 50), 8)
  expect(weeksToGoal(100, 0, 30), 4)
  expect(weeksToGoal(500, 520, 10), 0)
  expect(weeksToGoal(500, 0, 0), nil)
})
`,
    'One typed(field, e) function serves the three boxes: each box calls it with its own field name. ceil() rounds a partial week up.',
    'Une seule fonction typed(champ, e) sert les trois boîtes : chacune l’appelle avec son propre nom de champ. ceil() arrondit une semaine pas finie vers le haut.'),

  APP('app-team-maker',
    ['Make a team maker in PitCode: type names one per line, and a button shuffles them into two even teams. Test the splitting.'],
    ['Fais une app PitCode qui fait des équipes : on tape des noms, un par ligne, et un bouton les mélange en deux équipes égales. Teste la séparation.'],
    {
      rules: `share split(names) => {
  pit a = []
  pit b = []
  loop name in names {
    when a.size <= b.size {
      a.add(name)
    } other {
      b.add(name)
    }
  }
  back [a, b]
}
`,
      main: `use { split } from "./rules.pit"

pit state = store({text: "", teams: [[], []]})

typed(e) => {
  state.text = e.target.value
}

make() => {
  pit names = state.text.lines().map((l) => l.trim()).keep((l) => l != "")
  state.teams = split(names.shuffle())
}

App() => <main>
  <h1>Teams</h1>
  <textarea rows="6" value={state.text} onInput={typed} placeholder="One name per line"/>
  <button class="primary" onClick={() => make()}>Make teams</button>
  <div class="row">
    {state.teams.map((team, i) => <section class="grow">
      <h2>Team {i + 1}</h2>
      <ul class="list">{team.map((n) => <li>{n}</li>)}</ul>
    </section>)}
  </div>
</main>

draw(App)
`
    },
    `use { split } from "./rules.pit"
test("split", () => {
  expect(split(["A", "B", "C"]), [["A", "C"], ["B"]])
  expect(split(["A", "B", "C", "D"]), [["A", "C"], ["B", "D"]])
  expect(split([]), [[], []])
})
`,
    'The shuffle happens in the app and split() stays predictable, which is what makes it testable; empty lines are dropped first.',
    'Le mélange se fait dans l’app et split() reste prévisible, c’est ce qui la rend testable; les lignes vides sont enlevées avant.'),

  APP('app-rating',
    ['Make a 1 to 5 star rating in PitCode: tapping a star fills it and the ones before it, with a word for each rating.'],
    ['Fais une note de 1 à 5 étoiles en PitCode : toucher une étoile la remplit avec celles d’avant, avec un mot pour chaque note.'],
    {
      main: `lock LABELS = ["Tap a star", "Bad", "Meh", "Okay", "Good", "Great"]

pit state = store({rating: 0})

rate(n) => {
  state.rating = n
}

App() => <main>
  <h1>Rate it</h1>
  <div class="row">
    {[1, 2, 3, 4, 5].map((n) => <button class={n <= state.rating ? "star on" : "star"} aria-label={"{n} stars"} onClick={() => rate(n)}>★</button>)}
  </div>
  <p>{LABELS[state.rating]}</p>
</main>

draw(App)
`,
      styles: `style .star {
  font-size: 28
  background: none
  border: none
  text-color: var(--patos-text)
  opacity: 0.3
}

style .star.on {
  text-color: var(--patos-accent)
  opacity: 1
}
`
    },
    undefined,
    'Only the number is stored; each star is "on" when its number is at most the rating, and LABELS[0] is the text before any tap.',
    'Seul le nombre est gardé; chaque étoile est « on » quand son numéro est plus petit ou égal à la note, et LABELS[0], c’est le texte avant de toucher.'),

  APP('app-breathing',
    ['Make a breathing exercise app in PitCode: Breathe in 4 seconds, Hold 4, Breathe out 6, repeating, with Start and Stop and a round count.'],
    ['Fais une app de respiration en PitCode : inspire 4 secondes, retiens 4, expire 6, en boucle, avec Démarrer et Arrêter et le nombre de tours.'],
    {
      main: `lock PHASES = [
  {name: "Breathe in", seconds: 4},
  {name: "Hold", seconds: 4},
  {name: "Breathe out", seconds: 6}
]

pit state = store({phase: 0, left: PHASES[0].seconds, rounds: 0, timer: nil})

tick() => {
  state.left = state.left - 1
  when state.left == 0 {
    state.phase = (state.phase + 1) % PHASES.size
    when state.phase == 0 {
      state.rounds = state.rounds + 1
    }
    state.left = PHASES[state.phase].seconds
  }
}

start() => {
  when state.timer == nil {
    state.timer = every(1000, () => tick())
  }
}

stopIt() => {
  when state.timer != nil {
    cancel(state.timer)
    state.timer = nil
  }
  state.phase = 0
  state.left = PHASES[0].seconds
}

App() => <main>
  <h1>Breathe</h1>
  <p class="big">{PHASES[state.phase].name}</p>
  <p class="big">{state.left}</p>
  <p class="muted">{state.rounds} rounds</p>
  <div class="row">
    <button class="grow primary" onClick={() => start()}>Start</button>
    <button class="grow" onClick={() => stopIt()}>Stop</button>
  </div>
</main>

draw(App)
`
    },
    undefined,
    'The phases are data, so changing a timing is one number; % loops back to the first phase and counts a round each time.',
    'Les phases sont des données, donc changer un temps, c’est un seul nombre; % revient à la première phase et compte un tour chaque fois.'),

  APP('app-unit-price',
    ['Make a grocery price comparer in PitCode: price and grams for product A and B, the price per 100 g of each, and which one is the better deal. Test the math.'],
    ['Fais un comparateur de prix en PitCode : le prix et les grammes du produit A et B, le prix aux 100 g de chacun, et lequel est le meilleur achat. Teste les calculs.'],
    {
      rules: `share per100(price, grams) => {
  when grams <= 0 {
    back nil
  }
  back (price / grams * 100).round(2)
}

share better(a, b) => {
  when a < b {
    back "A"
  } orwhen b < a {
    back "B"
  }
  back "same"
}
`,
      main: `use { per100, better } from "./rules.pit"

pit state = store({priceA: "", gramsA: "", priceB: "", gramsB: ""})

typed(field, e) => {
  state[field] = e.target.value
}

unit(price, grams) => {
  pit p = num(price)
  pit g = num(grams)
  when p == nil or g == nil {
    back nil
  }
  back per100(p, g)
}

verdict() => {
  pit a = unit(state.priceA, state.gramsA)
  pit b = unit(state.priceB, state.gramsB)
  when a == nil or b == nil {
    back "Fill in both products"
  }
  pit w = better(a, b)
  back w == "same" ? "Same price per 100 g" : "{w} is the better deal"
}

Product(props) => <section class="grow">
  <h2>{props.name}</h2>
  <input value={state["price" + props.name]} onInput={(e) => typed("price" + props.name, e)} placeholder="Price ($)"/>
  <input value={state["grams" + props.name]} onInput={(e) => typed("grams" + props.name, e)} placeholder="Grams"/>
  <p class="muted">{unit(state["price" + props.name], state["grams" + props.name]) or "–"} $ / 100 g</p>
</section>

App() => <main>
  <h1>Better deal</h1>
  <div class="row">
    <Product name="A"/>
    <Product name="B"/>
  </div>
  <p class="big">{verdict()}</p>
</main>

draw(App)
`
    },
    `use { per100, better } from "./rules.pit"
test("unit price", () => {
  expect(per100(4.5, 500), 0.9)
  expect(per100(3, 0), nil)
  expect(better(0.9, 1.2), "A")
  expect(better(2, 1), "B")
  expect(better(1, 1), "same")
})
`,
    'One Product component draws both columns; its name builds the field names (priceA, gramsB...), and one typed(field, e) fills them.',
    'Un seul composant Product dessine les deux colonnes; son nom sert à bâtir les noms de champs (priceA, gramsB...), et une seule fonction typed(champ, e) les remplit.'),

  APP('app-expenses',
    ['Make an expense tracker in PitCode: an amount and a category (Food, Transport, Fun), a list of expenses, and the total per category. Test the totals.'],
    ['Fais un suivi des dépenses en PitCode : un montant et une catégorie (Bouffe, Transport, Sorties), la liste des dépenses et le total par catégorie. Teste les totaux.'],
    {
      rules: `share totals(expenses, categories) => categories.map((c) => ({
  name: c,
  total: expenses.keep((e) => e.category == c).sumBy((e) => e.amount).round(2)
}))
`,
      main: `use { totals } from "./rules.pit"

lock CATEGORIES = ["Food", "Transport", "Fun"]

pit state = store({expenses: [], amount: "", category: "Food"})

typed(e) => {
  state.amount = e.target.value
}

pick(c) => {
  state.category = c
}

add() => {
  pit a = num(state.amount)
  when a != nil and a > 0 {
    state.expenses = state.expenses + [{amount: a, category: state.category}]
    state.amount = ""
  }
}

App() => <main>
  <h1>Expenses</h1>
  <input value={state.amount} onInput={typed} placeholder="Amount ($)"/>
  <div class="row">
    {CATEGORIES.map((c) => <button class={state.category == c ? "grow on" : "grow"} onClick={() => pick(c)}>{c}</button>)}
  </div>
  <button class="primary" onClick={() => add()}>Add</button>
  <ul class="list">
    {totals(state.expenses, CATEGORIES).map((t) => <li class="row">
      <span class="grow">{t.name}</span>
      <b>{t.total} $</b>
    </li>)}
  </ul>
  <p class="muted">{state.expenses.size} expenses</p>
</main>

draw(App)
`
    },
    `use { totals } from "./rules.pit"
test("totals", () => {
  pit list = [{amount: 10, category: "Food"}, {amount: 5.5, category: "Food"}, {amount: 3, category: "Fun"}]
  pit t = totals(list, ["Food", "Transport", "Fun"])
  expect(t[0].total, 15.5)
  expect(t[1].total, 0)
  expect(t[2].total, 3)
})
`,
    'totals() goes through the categories, not the expenses (a map after => goes in parentheses), so a category with nothing spent still shows 0 and the order never changes.',
    'totals() passe par les catégories, pas par les dépenses (une map après => va entre parenthèses) : une catégorie sans dépense montre quand même 0 et l’ordre change jamais.'),

  APP('app-morse',
    ['Make a Morse code translator in PitCode: type letters and it shows the Morse code, with / between words. Test the translation.'],
    ['Fais un traducteur de code Morse en PitCode : on tape des lettres et ça montre le Morse, avec / entre les mots. Teste la traduction.'],
    {
      rules: `lock CODE = {
  a: ".-", b: "-...", c: "-.-.", d: "-..", e: ".", f: "..-.", g: "--.", h: "....", i: "..",
  j: ".---", k: "-.-", l: ".-..", m: "--", n: "-.", o: "---", p: ".--.", q: "--.-", r: ".-.",
  s: "...", t: "-", u: "..-", v: "...-", w: ".--", x: "-..-", y: "-.--", z: "--.."
}

share toMorse(text) => text.lower().words().map((w) => w.chars().keep((c) => CODE.has(c)).map((c) => CODE[c]).join(" ")).join(" / ")
`,
      main: `use { toMorse } from "./rules.pit"

pit state = store({text: ""})

typed(e) => {
  state.text = e.target.value
}

App() => <main>
  <h1>Morse code</h1>
  <input value={state.text} onInput={typed} placeholder="Type a message"/>
  <p class="big">{toMorse(state.text)}</p>
  <p class="muted">Letters a to z; anything else is skipped.</p>
</main>

draw(App)
`
    },
    `use { toMorse } from "./rules.pit"
test("toMorse", () => {
  expect(toMorse("sos"), "... --- ...")
  expect(toMorse("Hi Pat"), ".... .. / .--. .- -")
  expect(toMorse(""), "")
})
`,
    'The table is a map from letter to code; has() skips characters that aren’t in it, and words are joined with " / ".',
    'La table est une map de lettre à code; has() saute les caractères qui y sont pas, et les mots sont joints avec « / ».'),

  APP('app-seats',
    ['Make a movie seat picker in PitCode: a 4 by 6 grid of seats, some already taken, tap to pick seats, and the total at 12 $ a seat.'],
    ['Fais une app PitCode pour choisir des places au cinéma : une grille de 4 par 6 sièges, certains déjà pris, on touche pour choisir, et le total à 12 $ la place.'],
    {
      main: `lock PRICE = 12
lock TAKEN = [2, 3, 9, 16, 17]

pit state = store({picked: []})

seatClass(i) => {
  when TAKEN.has(i) {
    back "seat taken"
  } orwhen state.picked.has(i) {
    back "seat picked"
  }
  back "seat"
}

toggle(i) => {
  when TAKEN.has(i) {
    back
  }
  state.picked = state.picked.has(i) ? state.picked.reject((s) => s == i) : state.picked + [i]
}

App() => <main>
  <h1>Pick your seats</h1>
  <p class="muted">Screen this way</p>
  <div class="seats">
    {(0..24).map((i) => <button class={seatClass(i)} disabled={TAKEN.has(i)} aria-label={"Seat {i + 1}"} onClick={() => toggle(i)}>{i + 1}</button>)}
  </div>
  <p class="big">{state.picked.size} seats: {state.picked.size * PRICE} $</p>
</main>

draw(App)
`,
      styles: `style .seats {
  display: grid
  column-sizes: repeat(6, 1fr)
  gap: 6
  max-width: 360
  margin: 12 0
}

style .seat {
  padding: 8 0
}

style .seat.picked {
  background: var(--patos-accent)
  text-color: white
}

style .seat.taken {
  opacity: 0.35
}
`
    },
    undefined,
    'Seats are numbers 0 to 23; the picked ones are a list, taken seats are disabled, and seatClass() gives each seat its look.',
    'Les sièges sont des nombres de 0 à 23; ceux choisis sont une liste, ceux déjà pris sont désactivés, et seatClass() donne son look à chaque siège.')
];
