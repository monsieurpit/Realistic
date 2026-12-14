# Designing PitCode apps: the PatOS look

How to make a PatOS app in PitCode look designed, not thrown together. Every PitCode template in PatCode starts with
this stylesheet in `styles.pitoss`, and Pat (Code with Pat) builds on it. Everything here was checked by PitCode and
rendered in PatCode's preview, in Light and Dark.

## The rules

- **Follow the theme.** Colors come from `var(--patos-bg)`, `var(--patos-text)` and `var(--patos-accent)`, so the app
  is right in Light, Dark and with any accent color. Lines and soft fills are grey with alpha (`#7f7f7f40`, `#7f7f7f17`),
  which works on both. Never hard-code a white or black background.
- **Space on an 8 grid.** `pit space = 8`, then `space`, `space * 2`, `space * 3`. Never random numbers like 13 or 22.
- **Three corner sizes:** 8 (buttons, fields), 12 (cards, lists), 999 (pills).
- **Four text sizes at most:** title 26 bold, section 17 semi-bold, body 15, secondary 13 (`.muted`). Big numbers: `.big`.
- **One clear title** (h1) at the top, with an optional `.muted` line under it.
- **One primary action per screen:** `button.primary` (accent, white text). Every other button is plain.
  A dangerous action (Delete all, Reset) is plain with `.danger`.
- **A real empty state:** when a list is empty, say what goes there and how to add the first one (`.empty`).
- **Disable what can't be done yet** (`disabled={state.text.trim() == ""}`) instead of showing an error after.
- **Plain words.** Buttons are verbs ("Add", "Save", "Reset"). No emoji as icons, no "✨", no exclamation marks.
- **No decoration for its own sake:** no gradients, no glowing shadows, no neon colors, no animation on everything,
  not a card around every single thing. Structure comes from spacing, type and one list or card.
- **A column, not the whole width:** `main` is at most 560 wide and centered, so the app reads well in a big window.

## The stylesheet (styles.pitoss)

Put this in `styles.pitoss`, then add the app's own styles under it. (Every `.pitoss` file in a project is applied.)

```pitoss
// The PatOS look: it follows PatOS's theme (light or dark, and its accent color)
pit space = 8
pit line = #7f7f7f40
pit tint = #7f7f7f17

style * {
  box-sizing: border-box
}
style body {
  margin: 0
  background: var(--patos-bg)
  text-color: var(--patos-text)
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif
  font-size: 15
  line-height: 1.45
}
style main {
  max-width: 560
  margin: 0 auto
  padding: space * 3 space * 2
  display: flex
  flow: column
  gap: space * 2
}
style h1 {
  font-size: 26
  weight: 700
  margin: 0
}
style h2 {
  font-size: 17
  weight: 600
  margin: 0
}
style p {
  margin: 0
}
style .muted {
  opacity: 0.65
  font-size: 13
}
style .card {
  padding: space * 2
  corners: 12
  background: tint
  border: 1 solid line
  display: flex
  flow: column
  gap: space * 1.5
}
style .row {
  display: flex
  align: center
  gap: space
}
style .grow {
  flex: 1
  min-width: 0
}
style button {
  font: inherit
  height: 36
  padding: 0 space * 2
  corners: 8
  border: 1 solid line
  background: transparent
  text-color: inherit
  cursor: hand
  when hover {
    background: tint
  }
  when disabled {
    opacity: 0.4
    cursor: default
  }
}
style button.primary {
  background: var(--patos-accent)
  border-color: transparent
  text-color: white
  weight: 600
  when hover {
    filter: brightness(1.08)
  }
}
style input, textarea, select {
  font: inherit
  min-height: 36
  padding: 6 space * 1.5
  corners: 8
  border: 1 solid line
  background: transparent
  text-color: inherit
  when focus {
    outline: 2 solid var(--patos-accent)
    outline-offset: 1
  }
}
style input[type=checkbox] {
  width: 18
  height: 18
  min-height: 0
  padding: 0
  margin: 0
  accent-color: var(--patos-accent)
  when focus {
    outline: none
  }
}
style .list {
  list-style: none
  margin: 0
  padding: 0
  corners: 12
  border: 1 solid line
  overflow: hidden
  style li {
    display: flex
    align: center
    gap: space * 1.5
    padding: space * 1.5 space * 2
    border-bottom: 1 solid line
    style &:last-child {
      border-bottom: none
    }
  }
}
style .empty {
  text-align: center
  padding: space * 4 space * 2
  opacity: 0.6
}
style .big {
  font-size: 56
  weight: 700
  font-variant-numeric: tabular-nums
  text-align: center
}
style .seg {
  display: flex
  padding: 2
  gap: 2
  corners: 10
  background: tint
  style button {
    flex: 1
    height: 30
    border: none
    corners: 8
  }
  style button.on {
    background: var(--patos-bg)
    shadow: 0 1 3 #00000026
    weight: 600
  }
}
style label {
  display: flex
  flow: column
  gap: 4
  font-size: 13
  weight: 600
}
style .between {
  display: flex
  align: center
  arrange: space-between
  gap: space
}
style .danger {
  text-color: #e5484d
}
```

### Pitoss words to remember

`text-color` (CSS color) · `weight` (font-weight) · `corners` (border-radius) · `flow: column` (flex-direction) ·
`align` (align-items) · `arrange` (justify-content) · `shadow` (box-shadow) · `cursor: hand` (pointer) ·
numbers are pixels (`padding: 8 16`) · `when hover { }`, `when focus { }`, `when disabled { }` inside a style ·
`style &:last-child { }` for other pseudo-classes · a nested `style li { }` inside `style .list { }`.
Colors in `pit` variables are hex, with alpha as the last two digits (`#00000026`); `rgb(a b c / x)` and
`color-mix()` don't work in pit variables.

## Components (the class names)

| Class | What it is |
|---|---|
| `main` | the page: a centered column with `space * 2` between its parts |
| `header` + `h1` + `p.muted` | the title and a short line under it |
| `.card` | a soft box that groups a few related things (a form, a big number and its buttons) |
| `.row` | things side by side, centered, with a gap; `.grow` takes the free space |
| `.between` | two things pushed to each side (a note on the left, a button on the right) |
| `button`, `button.primary`, `.danger` | plain button, the one main action, a dangerous action |
| `input`, `textarea`, `select` | fields with an accent focus ring; checkboxes use the accent color |
| `label` | a field's name above it: `<label>Name<input/></label>` |
| `ul.list` + `li` | rows with lines between them, inside one rounded border |
| `.empty` | the empty state of a list |
| `.big` | a big number (counter, timer, score) |
| `.seg` + `button.on` | a segmented control (2 to 4 choices, like tabs) |
| `.muted` | secondary text: smaller and softer |

## A to-do list

A header with what's left, a field with a primary Add (disabled while empty, Enter works too), the list, and an
empty state. Add `style .done { text-decoration: line-through  opacity: 0.5 }` under the stylesheet.

```pitx
// A to-do list in the PatOS look: a header, a card to add, the list, and an empty state
pit state = store({items: [], text: ""})

start() => {
  pit saved = wait js.patos.storage.get("items")
  when saved != nil {
    state.items = saved
  }
}

save() => {
  js.patos.storage.set("items", state.items)
}

add() => {
  when state.text.trim() != "" {
    state.items = state.items + [{text: state.text.trim(), done: false}]
    state.text = ""
    save()
  }
}

toggle(i) => {
  state.items = state.items.map((it, k) => k == i ? {text: it.text, done: not it.done} : it)
  save()
}

remove(i) => {
  state.items = state.items.keep((it, k) => k != i)
  save()
}

typed(e) => {
  state.text = e.target.value
}

pressed(e) => {
  when e.key == "Enter" {
    add()
  }
}

left() => state.items.keep((it) => not it.done).size

App() => <main>
  <header>
    <h1>To-do</h1>
    <p class="muted">{left()} left</p>
  </header>
  <div class="row">
    <input class="grow" value={state.text} onInput={typed} onKeyDown={pressed} placeholder="New item"/>
    <button class="primary" onClick={() => add()} disabled={state.text.trim() == ""}>Add</button>
  </div>
  {state.items.isEmpty ? <p class="empty">Nothing to do yet. Add your first item above.</p> : <ul class="list">
    {state.items.map((it, i) => <li>
      <input type="checkbox" checked={it.done} onChange={() => toggle(i)}/>
      <span class={it.done ? "grow done" : "grow"}>{it.text}</span>
      <button onClick={() => remove(i)}>Delete</button>
    </li>)}
  </ul>}
</main>

start()
draw(App)
```

## A counter in a card

```pitx
pit state = store({count: 0})
reset() => {
  state.count = 0
}
change(by) => {
  state.count = state.count + by
}
App() => <main>
  <header>
    <h1>Counter</h1>
    <p class="muted">Tap to count</p>
  </header>
  <div class="card">
    <p class="big">{state.count}</p>
    <div class="row">
      <button class="grow" onClick={() => change(-1)}>−1</button>
      <button class="grow primary" onClick={() => change(1)}>+1</button>
    </div>
  </div>
  <div class="row">
    <button class="danger" onClick={() => reset()} disabled={state.count == 0}>Reset</button>
  </div>
</main>
draw(App)
```

## A settings form

Fields grouped in one card, each with a label; the primary action under it, on the right.

```pitx
pit state = store({name: "", goal: "10"})
typedName(e) => {
  state.name = e.target.value
}
typedGoal(e) => {
  state.goal = e.target.value
}
App() => <main>
  <h1>Settings</h1>
  <div class="card">
    <label>Name<input value={state.name} onInput={typedName} placeholder="Your name"/></label>
    <label>Daily goal<input type="number" value={state.goal} onInput={typedGoal}/></label>
  </div>
  <div class="between">
    <span class="muted">Saved on this device</span>
    <button class="primary" onClick={() => say "saved"}>Save</button>
  </div>
</main>
draw(App)
```

## A segmented control (tabs)

A change to state goes in a function (`show("week")`), never `=` inside the markup.

```pitx
pit state = store({tab: "today"})
show(t) => {
  state.tab = t
}
Tabs() => <div class="seg">
  <button class={state.tab == "today" ? "on" : ""} onClick={() => show("today")}>Today</button>
  <button class={state.tab == "week" ? "on" : ""} onClick={() => show("week")}>Week</button>
</div>
App() => <main>
  <h1>Activity</h1>
  <Tabs/>
  {state.tab == "today" ? <p>Today's steps</p> : <p>This week</p>}
</main>
draw(App)
```

## Mistakes that make an app look unfinished

- A hard-coded color (`#0e4d5c`, `white` text on a white page in Light): use the theme variables.
- Three or four accent-colored buttons on one screen: keep one primary.
- Text right against the window's edge: `main` has padding.
- A list of plain lines with no empty state.
- Different corner sizes and spacing on every element.
- A button that does nothing yet stays clickable: disable it.
- Writing `box-shadow`, `border-radius`, `color`, `font-weight` in pitoss: the words are `shadow`, `corners`,
  `text-color`, `weight` (PitCode says so in the problems).
