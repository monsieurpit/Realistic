# Show Me (5.2)

Record how you do something in PatOS, then play it back as a live guide on anyone's PatOS. The code is `js/showme.js`. It loads the first time it's used (`PatOS.lazyExports` in `js/shell.js`), and its styles come with it.

## Using it
- **Record:** PatOS menu › **Record a Guide…**. Do the task as usual. The Pill shows "Recording a guide" with the step count and **Stop**. The PatOS menu also offers **Stop Recording Guide**.
- **Save:** Stop asks for a name and saves `/Documents/Show Me/<name>.showme`. If nothing was recorded, nothing is saved. Send the file like any file (Messages, PatDrop).
- **Play:** open a `.showme` file from Finder, or choose **Play** in the "Guide saved" notification. A card says each step in words ("Click “Wallpaper” in Settings"), and a ring goes around the real control on your screen.
  - **Do it yourself:** the guide moves on when you click the outlined control, type the text, flip the switch or press the keys.
  - **Do It for Me:** PatOS does the step.
  - **Run All:** PatOS does every step. It stops, with a notification, at a step whose control isn't on the screen.
  - **Skip** / **Next** / **Finish**, and **×** or **Esc** to stop.
  - If a step needs an app that isn't open, the guide first says "Open <app>" and outlines its Dock icon.
- **Shortcuts:** the step **Play a Show Me guide** runs a guide by itself (Run All). It fails if the guide stopped before the end.

## What a step is
A step is what you did, in words, plus how to find the same control again. It is never a picture or a video.
- **Kinds:**
  - `open`: an app opened from the Dock;
  - `click`;
  - `type`: the text in a field, merged while you keep typing;
  - `choose`: a menu choice;
  - `toggle`: a switch or checkbox, with the state it ended in;
  - `key`: Enter in a field, or a shortcut with Ctrl, Alt or Cmd.
- **Where:** `app` (the window's `data-app`), or `area`: `dock`, `menubar`, `menu` or `desktop`.
- **How to find it again:**
  - `sel`: the control's tag plus one stable attribute (`data-app`, `data-pane`, `data-id`, `data-key`, `name`…), or otherwise its first non-state class;
  - `name`: its label (`aria-label`, title, placeholder, label, or its text);
  - `index` and `count`: its position among the controls that match.

  On playback, the name decides first. The position is used only when the list has the same size, because names change with the language.
- `say`: the step in words, in the recorder's language. The player rewrites it in the player's language.

## Privacy
- Nothing typed in a password field is kept (`type: password`, or a field whose name, autocomplete or label looks like a password or code). The step is kept as "Type your text in …" (`secret: true`), and only you can do it: Do It for Me is off.
- In the Passwords app, clicks are kept without names, and nothing typed is kept.
- A guide is a plain file in your Documents. Nothing is sent anywhere unless you send the file.

## Limits
- 80 steps per guide.
- A guide made on a different PatOS version can lose a step if that control changed. The step then says "Can't find it on your screen", and you can do it yourself and choose Next.
- Drag and drop, drawing and scrolling are not recorded.

## API (`PatOS.showme`)
- `record()`
- `stop({ name })`: returns the path
- `play(pathOrGuide, { auto })`: resolves `true` when the guide finished
- `end()`, `runAll()`, `say(step)`, `menuItems()`, `list()`
- `recording`, `playing`, `steps`
- `PatOS.showmeRecording`: a plain flag, so the PatOS menu can say Stop without loading the module

## Tests
`test/browser/showme52.test.js` covers:
- recording from the Dock and a search field, the steps in words, and the saved file;
- a password never kept;
- playback: the ring around the Dock icon, moving on by itself, Do It for Me, and the password step left to you;
- a Shortcut running a guide;
- a missing control stopping Run All with a reason;
- Esc;
- the French wording, with « ».
