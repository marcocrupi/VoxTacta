# Design system

The visual and interaction foundations shared by every VoxTacta screen: tokens,
grid geometry and the shared components in `src/ui/`. The presentation
decision it implements is D14 in [PRODUCT.md](PRODUCT.md#d14-presentation);
the properties it must keep are UI-1 to UI-7 in
[INVARIANTS.md](INVARIANTS.md#presentation-ui). Status labels are defined in
[PRODUCT.md](PRODUCT.md#status-labels).

The PO visually approved the Design System Foundation (DSF and DSF.1) on
2026-12-11. It established fit-to-screen grids and adaptive typography
under D14. The app now uses these foundations for communication, the grid
library and editing. The [screen descriptions](#screens) also cover Start,
the multilingual keyboard and voice settings. Values marked Recommended
can be refined by an authorized task that keeps D14 and the invariants.

## Android tablets

Use the same tokens in density-independent units and the Android system font.
Follow system appearance and text scaling. Respect system bars and cutouts
in both orientations, including full-window editor sheets. Forms can scroll
when the IME is open. Communication cells and keys stay within a fixed board.
Only message history and long notice details scroll within their own areas.
Keep measurement layers, lifted copies, decorative images and inactive empty
cells out of TalkBack navigation. Retain tap-based Move alongside dragging.
Launcher resources use the VoxTacta artwork at each density and an adaptive
icon from API 26.

## Principles

- The communication grid gets the screen. Application chrome is kept to what
  the current screen needs.
- Every cell of a grid is always visible inside the available area: the grid
  never scrolls, and cells take the size the area allows (D14).
- Larger cells get larger labels; a label that cannot fit at the size of its
  neighbors shrinks on its own, never truncated.
- Accessibility is not traded for appearance: native semantics, Dynamic Type,
  measured contrast and support for Reduce Motion.
- Semantic tokens only: components never use raw colors or sizes.
- React Native `StyleSheet` and native accessibility props; no UI framework
  and no new dependency.

## Color (Recommended values)

Two palettes, light and dark, chosen from the system appearance with
`useColorScheme`. When the system reports no appearance, the light palette is
used. The brand teal is `#176B70`; the dark palette uses a lighter teal of the
same hue so that it keeps its contrast on dark surfaces.

Application colors and card colors are separate groups. Card colors are the
default style of communication cards; if per-card colors are ever approved,
they replace only the card group and must keep the label contrast below.

| Role                   | Use                                     | Light     | Dark      |
| ---------------------- | --------------------------------------- | --------- | --------- |
| `app.background`       | Screen background                       | `#F3F6F6` | `#0F1A1B` |
| `app.textPrimary`      | Screen text                             | `#102A2B` | `#E6F0F0` |
| `app.textSecondary`    | Secondary screen text                   | `#3F5859` | `#A3B9B9` |
| `app.accent`           | Control label and border; selected fill | `#176B70` | `#5BC0C3` |
| `app.onAccent`         | Text on an accent fill                  | `#FFFFFF` | `#0B2224` |
| `app.accentPressed`    | Pressed control fill                    | `#DCEDED` | `#17393B` |
| `app.accentStrong`     | Pressed selected control fill           | `#12585C` | `#4AA7AA` |
| `app.notice`           | Notice outline, error text, destructive | `#B3261E` | `#F2B8B5` |
| `app.surface`          | Grid tile, text field, raised area      | `#FFFFFF` | `#1B2829` |
| `app.border`           | Outline of a surface or a text field    | `#6F8A8B` | `#6B8A8B` |
| `card.surface`         | Card fill                               | `#FFFFFF` | `#1B2829` |
| `card.label`           | Card label                              | `#102A2B` | `#F1F7F7` |
| `card.border`          | Card outline                            | `#6F8A8B` | `#6B8A8B` |
| `card.pressedSurface`  | Pressed card fill                       | `#D7ECEC` | `#1F4547` |
| `card.pressedBorder`   | Pressed card outline                    | `#176B70` | `#5BC0C3` |
| `card.speakingSurface` | Fill of the card being spoken           | `#176B70` | `#5BC0C3` |
| `card.speakingBorder`  | Outline of the card being spoken        | `#12585C` | `#8ED6D8` |
| `card.speakingLabel`   | Label of the card being spoken          | `#FFFFFF` | `#0B2224` |
| `card.emptyBorder`     | Dashed outline of an empty cell         | `#A9BDBD` | `#3A5051` |

### Measured contrast

Computed with the WCAG 2.x relative luminance formula, as a measurement and
not as a compliance claim. Targets: at least 4.5:1 for every text pair (D14)
and, as an engineering choice, at least 3:1 for the boundaries of controls and
cards. The empty-cell outline of a communication grid is decorative: there an
empty cell has no action. In the editor an empty cell is a control, outlined
with `card.border` (3.40:1 on the background).
`src/ui/__tests__/tokens.test.ts` recomputes these ratios and fails when a pair
falls below its target.

| Pair (foreground on background)                      | Light   | Dark    |
| ---------------------------------------------------- | ------- | ------- |
| `app.textPrimary` on `app.background`                | 13.92:1 | 15.28:1 |
| `app.textSecondary` on `app.background`              | 7.02:1  | 8.61:1  |
| `app.accent` on `app.background` (button label)      | 5.73:1  | 8.25:1  |
| `app.accent` on `app.accentPressed`                  | 5.15:1  | 5.80:1  |
| `app.onAccent` on `app.accent` (button, mode banner) | 6.23:1  | 7.70:1  |
| `app.onAccent` on `app.accentStrong`                 | 8.15:1  | 5.83:1  |
| `card.label` on `card.surface`                       | 15.13:1 | 14.03:1 |
| `card.label` on `card.pressedSurface`                | 12.32:1 | 9.69:1  |
| `card.border` on `app.background` (boundary)         | 3.40:1  | 4.76:1  |
| `card.border` on `card.surface` (boundary)           | 3.69:1  | 4.08:1  |
| `card.pressedBorder` on `app.background` (boundary)  | 5.73:1  | 8.25:1  |
| `card.speakingLabel` on `card.speakingSurface`       | 6.23:1  | 7.70:1  |
| `card.speakingBorder` on `app.background` (boundary) | 7.50:1  | 10.78:1 |
| `card.speakingSurface` on `card.surface` (state)     | 6.23:1  | 7.07:1  |
| `app.notice` on `app.background` (boundary)          | 6.01:1  | 10.39:1 |
| `app.accent` on `app.background` (button boundary)   | 5.73:1  | 8.25:1  |
| `card.emptyBorder` on `app.background` (decorative)  | 1.81:1  | 2.07:1  |
| `app.textPrimary` on `app.surface`                   | 15.13:1 | 13.09:1 |
| `app.textSecondary` on `app.surface`                 | 7.63:1  | 7.38:1  |
| `app.accent` on `app.surface` (button label)         | 6.23:1  | 7.07:1  |
| `app.notice` on `app.background` (error text)        | 6.01:1  | 10.39:1 |
| `app.notice` on `app.surface` (error text, outline)  | 6.54:1  | 8.90:1  |
| `app.textPrimary` on `app.accentPressed` (Start)     | 12.52:1 | 10.74:1 |
| `app.textSecondary` on `app.accentPressed` (Start)   | 6.32:1  | 6.05:1  |
| `app.notice` on `app.accentPressed` (pressed label)  | 5.41:1  | 7.30:1  |
| `app.border` on `app.background` (boundary)          | 3.40:1  | 4.76:1  |
| `app.border` on `app.surface` (boundary)             | 3.69:1  | 4.08:1  |
| `app.textSecondary` on `app.background` (disabled)   | 7.02:1  | 8.61:1  |

Images inside cards are not measured: their content is the user's. The pressed
and speaking states are shown by a change of fill, outline and label color,
not by color alone in text: the speaking fill is a dark teal (light
appearance) or a light teal (dark appearance), far from the resting fill.

### States of a card

- **Pressed** (while a finger, VoiceOver or Switch Control presses it):
  pressed fill and outline. It wins over speaking, so a speaking card that is
  pressed again still shows the press.
- **Speaking** (D9, PO M1): speaking fill, outline and label, from the
  device's start event to the end of the card's speech, never on the mere
  acceptance of the request; also when the app ends speech whose end the
  device did not report (D6, PO M1.1). A card is activated only by a
  completed press. PO M1.1 keeps these colors for M1.
- No communication state changes the card's frame, border width, label size, text or
  accessible name.

## Typography

The Apple system font. Screen text uses the sizes of the matching iOS text
styles at the default text size and follows Dynamic Type along its style's
ramp (`dynamicTypeRamp`); no text disables font scaling.

| Token       | Size / line height | Weight | Dynamic Type ramp |
| ----------- | ------------------ | ------ | ----------------- |
| `title`     | 28 / 34            | 700    | `title1`          |
| `heading`   | 20 / 25            | 600    | `title3`          |
| `body`      | 17 / 22            | 400    | `body`            |
| `caption`   | 15 / 20            | 400    | `subheadline`     |
| `button`    | 17 / 22            | 600    | `headline`        |
| `cardLabel` | 22 / 28            | 600    | `title2`          |

Card labels keep the weight, the line height proportion (28 / 22) and the
ramp of `cardLabel`, but take their size from their cells: see
[Card labels](#card-labels). The keyboard fits key labels and the empty
message prompt to the available space. A typed message can scroll.

## Spacing, radii and layout (Recommended values)

- Spacing on a 4-point grid: 4, 8, 12, 16, 24, 32.
- Radii: 12 for controls, 16 for cards and empty cells.
- Grid gap: 12 pt requested (D14 target: 8 pt); only an area too small for it
  makes it smaller (see [Grid geometry](#grid-geometry)).
- Screen margin: 16 pt inside the safe area.
- Standard controls target at least 44 × 44 pt. Shared buttons have a
  minimum height of 48 pt. Card and keyboard targets depend on the space
  available, especially in narrow windows.
- Cards: 2 pt border and 8 pt padding. On an image card the picture keeps at
  least half of the inner height (`imageMinShare`), and the label sits below
  it after an 8 pt gap.

## Grid geometry

`src/ui/gridGeometry.ts` is pure TypeScript: it imports nothing from React,
React Native or native code.

- **Input:** rows and columns (integers from 1 to 6, D2), the measured content
  area (after safe areas, margins and screen controls) and the requested gap
  (at least the 8 pt target). Anything else is rejected with a `RangeError`,
  never laid out. The input is never changed.
- **Cells:** the cells and gaps fill the area exactly. Cell width is
  `(width − gap × (columns − 1)) / columns`, cell height likewise with the
  rows. Every cell lies inside the area: nothing scrolls, nothing overlaps.
- **Gaps:** each axis keeps the requested gap while that leaves cells at least
  as large as the gap. In a smaller area, for example six rows in 60 pt, gap
  and cell become equal (`length / (2 × count − 1)`), so the cells stay
  inside the area with a positive size. Both rules agree at the threshold, so
  resizing changes sizes continuously. The 8 pt target therefore holds
  whenever the cells are at least 8 pt.
- **Coordinates:** each cell's frame follows only its `(row, column)`:
  `x = column × (cellWidth + columnGap)` and
  `y = row × (cellHeight + rowGap)`. Frames are returned in row-major order.
  Resizing, rotating or changing the text size never moves, hides or reorders
  a cell; empty cells keep their place.
- **Recommended size:** cells take the size the area allows. The geometry
  reports the axes on which cells are below the recommended 72 pt
  (`belowRecommended`). All 36 grid sizes meet this target in the
  [full-screen test fixtures](../src/ui/__tests__/gridGeometry.test.ts).
  Actual cell sizes depend on the space remaining after controls, feedback
  and safe areas. Narrow windows and larger text can leave less room (D14).

## Card labels

`src/ui/labelSizing.ts` holds the rules as pure functions;
`CardGrid` measures the labels and applies them. Sizes are font sizes at the
default text size: Dynamic Type scales the rendered text on top of them, and
the measurements include it. The values below are Recommended
(`cardLabelSizing` in `src/ui/tokens.ts`).

1. **Base size from the cell.** Every label of a grid starts from one base
   size that depends only on the cell: the largest size at which a word of
   about nine characters (5 ems) fits the label width, two and a half lines
   fit a text card, and one line fits below the picture of an image card.
   It is never smaller than the card label text style (22 pt) and never
   larger than 96 pt. For example, a 374 × 312 pt cell in a 2 × 3 grid
   has 354 pt of label width after borders and padding, giving a base
   size of about 71 pt before text scaling and fitting.
2. **Dynamic Type on top.** The rendered size is the base size scaled along
   the `title2` ramp. A larger text size therefore gives larger labels
   wherever the cell has room for them.
3. **A common size per group of equivalent cards.** Text cards form one
   group and image cards another. A group shares the largest size at which at
   least 80 % of its labels fit (at least one card). One unusually long label
   therefore does not shrink the others, while a size that most labels need,
   for example at a large text size, is shared by the whole group.
4. **Outliers shrink on their own.** A label that does not fit at the common
   size gets the largest size at which it fits: smaller than its neighbors,
   but whole.
5. **Measuring.** Two invisible probes per card measure its label at the size
   the card shows: one lays out each word on its own line (the widest word),
   one lays out the label at the label width (the wrapped height). A widest
   word wider than the label area shrinks that card's size in proportion. A
   label taller than its area (half the inner height less the gap on an image
   card) shrinks it by the square root of the ratio; such a height counts
   only once the card's words are known to fit at the same size, because a
   broken word inflates the height. Every step shrinks by at least 2 %. The
   probes are created again for every size, so each measurement belongs to
   the size it reports, and they measure again until the label fits.
6. **Termination.** Sizes never grow within one fit, so the fit cannot
   oscillate. A new area, new cards or a new text size start a new fit from
   the base size with new probes. A technical minimum of 1 pt prevents a zero
   font size; it is not a readability claim.

Labels are never truncated and keep their full text and accessible name at
every size. They wrap between words over as many lines as fit. Down to the
technical minimum they are never broken inside a word and never overflow
their card; only a cell too small for the label even at 1 pt (a few points)
can break or clip it.

The probes live in one layer beside the cards, outside every card button:
absolutely positioned, fully transparent, ignoring touches and hidden from
assistive technology. They are never inside a card: a measurement inside a
card was exposed by iOS as an unnamed element next to it.

## Components

| Component           | Purpose and semantics                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Screen`            | Full-screen container: theme background, safe-area insets plus the screen margin.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `AppText`           | Screen text in a typography variant and tone, with its Dynamic Type ramp.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `Button`            | Application control: role `button`, optional `accessibilityLabel` and hint, `selected` state exposed only when given; minimum 44 pt wide and 48 pt high. `emphasis="primary"` fills it with the accent (the main action of a screen or sheet); `tone="destructive"` uses the notice color; `disabled` dims it and exposes the disabled state.                                                                                                                                                                                                      |
| `CommunicationCard` | One button named by its label, with an optional hint (the editor's). A text-only card centers its label; an image card shows a decorative local image above the label (hidden from assistive technology, `resizeMode="contain"`, ignores Smart Invert). Activates on a completed press (`onPress`). Pressed and speaking states: fill, outline, label color.                                                                                                                                                                        |
| `CardGrid`          | A grid of fixed coordinates filling its measured area, with label sizing from the cells. Cards are read in row-major order; empty cells are visible dashed outlines hidden from assistive technology. With `emptyCell` (the editor), each empty cell is instead a button named by its row and column, with a visible "+ Aggiungi", read in row-major order with the cards. Invalid cards (outside the grid, on an occupied cell, repeated key) are rejected with an error, never hidden. `speakingCardKey` names the speaking card. |
| `GridPreview`       | A small, decorative picture of a grid on Home: its cells, cards and empty cells in place, labels on at most two lines at a fixed small size. Hidden from assistive technology; the tile that contains it names the grid.                                                                                                                                                                                                                                                                                                            |
| `Sheet`             | A form sheet over the screen for a draft, in every orientation, with a title (header), an optional subtitle, scrolling content and its actions at the end. Not dismissed by a swipe: only its own buttons close it.                                                                                                                                                                                                                                                                                                                 |
| `TextField`         | A labelled text input, single line or multiline, uncontrolled to avoid writing stale text over newer input. An error outlines it in the notice color, shows the message under it, sets it as the input's hint and announces it. No maximum length: a text over its limit is refused, never cut.                                                                                                                                                                                                                                     |
| `Stepper`           | A number between bounds with "−" and "+" buttons named for what they change, disabled at the bounds; the value is read with its meaning.                                                                                                                                                                                                                                                                                                                                                                                            |
| `Disclosure`        | A collapsible group: one button named "<title>, <current value>" that exposes its expanded state and shows the value beside the title (wrapping below it when space is short), followed by its content only while expanded. A decorative chevron points down or up. Nothing animates. Header at least 64 pt high.                                                                                                                                                                                                                       |
| `Notice`            | A short bordered message: an error (notice outline, `alert` role, announced) or a status (border outline, not announced).                                                                                                                                                                                                                                                                                                                                                                                                           |

`ui` takes plain values and imports no VoxTacta feature module
([ARCHITECTURE.md](ARCHITECTURE.md#dependency-direction-approved)).

## Motion

Pressed and speaking colors change immediately. Only an explicit drag in
the editor can animate nearby cards. The lifted card tracks the finger.
When Reduce Motion is enabled or unknown, the preview updates positions
immediately without animating the transition (D14).

## Card images (M4A)

The new and edit sheets show the cell position beside the title, wrapping
below it as needed. The multiline field and short help line come first.
“Aggiungi immagine” opens Photos directly. The tinted button reserves the
height of two actions and their gap. With an image, the labelled preview
sits beside “Sostituisci immagine” (also Photos) and “Rimuovi immagine”.
The latter clears the draft image only. A dashed question mark indicates
an unavailable image, named as such in the editor. Import errors are
announced. Save or Add publishes the choice with the text.

On existing cards, “Altre azioni” groups Move and Delete above the
divider. Only Cancel and the primary action appear below it, at the end of
the scrollable form. Action pairs and the preview wrap to separate rows
when space is limited or text grows. The shared button supports a tinted
tile, a quiet surface with a neutral outline and optional decorative icons.
Every action keeps its visible text and accessible name.

In the editor grid, communication and Home, the same contained local image
is decorative. Its error placeholder keeps the same frame and adds no
accessibility stop. Only the card label names the communication button.
No text overlays the image. Home thumbnail image cards reserve one small
label line. A preview with images has height max(150 pt, 40 pt × rows)
to leave room even at six rows. Text-only previews retain the 150 pt height.
The list and form can scroll. Images leave the grid geometry and label
probes unchanged.

## Moving a card (M3A)

- In the editor, hold a saved card and drag it. Show the selected card
  under the finger, keeping it inside the grid. Outline the preview slot.
  Use the original layout to identify the destination. Release on the
  source, between cells or outside the grid to cancel. A system interruption cancels the preview.
- The edit sheet offers Sposta for a saved card. Pending label or image
  changes must be saved or cancelled first. The sheet explains the disabled
  action. A new card cannot be moved before it is saved.
- For Sposta the editor replaces the grid heading and Fine with “Sposta carta”,
  instructions to drag the highlighted card or tap a destination, and Annulla.
  The selected card alone can be dragged immediately, from anywhere on
  its surface. Show a decorative grip in its padding. During the drag,
  replace the instructions with a release cue without resizing the grid.
  An interrupted gesture leaves the selection available for another try.
  Keep the Home action and the existing measured grid. Give the source a
  selected button state, accent fill, contrasting label and a second outline
  inside the padding without reducing image or label space.
- Each button names its action and one-based coordinates, including the
  full label for occupied cells. Tapping the source cancels, occupied cells offer
  insertion and empty buttons show “Sposta qui”. In either interaction,
  an occupied destination shifts the intervening cards and holes one slot
  toward the source. An empty destination moves only the selected card.
  Keep row-major order. Neither focus nor activation requests app speech.
  Communication keeps its usual semantics.
- Lock interaction while saving or checking. Report errors with the shared
  notice. During a drop, show progress in the existing banner so the grid
  stays in place. Distinguish checking storage from explicitly retrying
  the same unapplied destination.

## Screens

The following descriptions use English and Italian examples from the
[interface catalogs](../src/i18n/). Start is the entry screen. Home in
the grid workflows means My grids.

- **Start** has no title. Two large cards, Keyboard then My grids, show a
  decorative symbol on a tinted plate, the name and a short description of
  what it is for; the description is also the card's
  accessibility hint. Settings follows as a quieter full-width bar with a
  neutral outline, the gear and the name, and no description. Place the
  two cards side by side in wide landscape and stack them in portrait,
  narrow windows or large text. Compact cards omit the symbol but keep
  the description.
- **Welcome** ("The story of VoxTacta") is a large page sheet over Start
  until it is dismissed on the device: the author's letter in one
  left-aligned reading column of at most 560 pt. The title is the header;
  the opening line is set larger in the accent color; body paragraphs use a
  1.5 line height; a short accent rule introduces the dedication and the
  signature. The one action, **Continue**, sits in a fixed footer below the
  scrolling letter. Settings ends with **About**, whose button opens the
  same sheet with **Close**; that never saves anything. The store review is
  asked for in text only.
- **Settings** is one centered column, at most 760 pt wide in every
  orientation, of grouped cards (`surface`, `border` outline, card radius)
  under `heading` section titles: Language and voice, Keyboard, Backup and
  restore, About. Rows inside a card are separated by hairlines.
- **Settings › Language and voice** holds two `Disclosure` rows, Language and Voice,
  both collapsed on each visit and opened independently; each names its
  current value. Opening or closing one stops keeping backup feedback in
  view. Language lists each language in its own language. Voice lists
  Automatic and each named voice with separate selection and Listen/Stop
  controls of equal height; keep the preview target stable and stack the
  pair at large text or narrow widths. Closing Voice ends a sample. Options
  are at least 72 pt high; selection uses a checkmark, tinted fill, accent
  outline and semantic selected state. A saved voice missing from the list
  has a disabled row and names the summary. Voice warnings, a failed list
  and its **Try again** stay visible while Voice is collapsed. A failed
  lookup alone does not establish that the iPad has no voice.
- **Settings › Keyboard** shows the layout heading and the two layouts side by side
  (stacked at large text or below 500 pt), then **Personalized
  suggestions**: a full-width switch with visible on/off text and a track
  whose knob follows the state, exposing its checked state; the privacy
  explanation of local learning as three plain secondary paragraphs
  (purpose and the **Read aloud** trigger, on-device data, backup
  exclusion and possible reconstruction, then that learning can be turned
  off and keeps its data until cleared), each read on its own in the
  interface language; and the separate destructive action,
  available while off. Confirm all-language deletion in a sheet with a cancel action.
- **Settings › Backup and restore** shows the last export and the library contents as
  labelled rows (each read as one element), the privacy warning, then two
  large actions of equal width that wrap. Keep the result visible after
  the picker returns.
  Use a scrolling sheet for current and backup counts, creation time and
  the full replacement warning. Separate Cancel from the destructive action.
  Keep both disabled during submission. Android Back cancels the preview.
- **Settings › About** is a row with a chevron that opens the story sheet.

- **Keyboard** places **Read aloud** below **Start** beside the scrolling
  message. In both layouts, budget for the safe area, a two-line Read label
  at the current text scale, feedback and all main key rows. When a stack
  leaves too little room, place the three actions side by side, fit Read
  to one line, reduce margins and gaps, and share a shorter header between
  the message and suggestions. Keep room for the latest line of text.
  In Alphabetical mode the alphabet runs in reading order with seven keys
  per full row, or five when the available width is below 370 pt. In the
  shortest windows, hide suggestions until space returns and use seven
  columns even on narrow boards to limit the number of rows. Italian uses 21
  primary letters with J K W X Y in the extra panel. Spanish places Ñ
  after N. English, French and German show A–Z.
  QWERTY always uses QWERTYUIOP, ASDFGHJKL (plus Ñ in Spanish) and
  ZXCVBNM. Center the shorter rows with half of each missing key and gap
  on either side. Use equal letter widths and reduce horizontal spacing
  to 4 when the regular gap would take the width below 48. Cap letter
  scaling at 1.25 in that case and let each glyph fit its key. Reduce row
  spacing to 4 when QWERTY rows would be shorter than 48. In Italian,
  J K W X Y move to the main panel. Italian, Spanish, French
  and German have an extra key for additional characters. Choose one to
  return or use ABC. In every language, **123** sits immediately after
  the extra key or first in English. It shows two rows (12345 and 67890)
  and stays open for consecutive digits. **ABC** returns to the chosen
  letter layout. The bottom row includes Space, a narrower Delete and
  an icon-only, labeled key feedback switch. Prevent leading and consecutive
  spaces and remove one character per press, except for immediate undo
  after choosing a suggestion. The message area to the right of Start and
  Read contains up to three suggestion slots below the scrolling text.
  When the strip fits, its width determines the count. Typing, prediction
  updates and notices never move the keys.
  The highest ranked option is on the left. Words may wrap. Only a complete
  word that fits its slot is selectable. Empty slots keep their space and
  have no accessible action. A held key does not repeat.
  Text survives navigation in memory only. **Read aloud** works even with
  spoken letters off (D13). The system keyboard is used for editor fields.
- **Home** ("Le mie griglie"): "Inizio", the title and the primary "Nuova griglia"
  button, then the grids as tiles in creation order, as many columns as fit
  (tiles at least 300 pt wide, up to four columns), scrolling when needed. A
  tile is one button that opens the grid for communication, named "<name>,
  <rows>, <columns>, <cards>"; it shows the preview, the whole name and the
  dimensions, followed by the buttons Modifica, Rinomina and Elimina (in the
  notice color), named with the grid's name. With no grid, Home says so and
  offers "Nuova griglia".
- **Communication:** the grid fills the space below the controls (D14).
  “Le mie griglie” is at the left and “Modifica” with a pencil is at the
  right. There is no title. The controls stay outside the grid.
- **Editor:** the top row keeps “Le mie griglie” and offers “Fine” with a
  checkmark to resume communication on the same grid. The grid name and
  dimensions move to a separate row when space is tight. The name takes
  up to two lines and keeps its full accessibility label. A persistent
  accent banner identifies “Modalità modifica” with a pencil and a heading.
  Instructions reflect the available cells. A card or an empty cell opens a
  sheet outside destination selection. Only explicit sheet actions commit
  changes there. Editing is silent.
- **Sheets:** new grid (name, rows and columns with steppers, an empty
  preview), rename, new card and edit card (a multiline label with a help
  line, optional image controls and "Elimina la carta" when editing). The primary action is the last
  button; buttons are disabled while a save runs or is being checked, and
  the reason is shown. Deletions ask for confirmation in a system alert.
- **Loading and problem screens:** a short loading text; when the library
  cannot be used, a title, what was found, the sentence that nothing is
  deleted or replaced without confirmation, and the actions (Riprova, and
  "Ripristina la copia di sicurezza" when safe). During reconciliation the
  draft text remains selectable. Retry verifies storage. A conflicting
  library requires an explicit choice to abandon the edit and reopen the
  stored grids. No action silently recreates an entity.

### Speech error notice

[`CommunicationFeedback`](../src/communicate/CommunicationFeedback.tsx)
reserves a row between the controls and the grid or keys, even when it is
empty. Its height follows text scaling, with a 44 pt minimum. At a given
window size and text scale, showing or clearing a notice leaves the touch
targets in place. This supersedes the M1 layout that resized the grid.

- A missing voice, unavailable audio or an unconfirmed reading produces a
  localized alert. The app requests an accessibility announcement for each
  failure. A successful speech start or leaving the screen clears the error.
  A new visit starts without the previous error.
- A temporary substitute voice produces an informational message in this
  row. A speech error takes precedence over that message.
- On the keyboard a storage warning can appear alongside speech feedback.
  Each box has its own full accessible name. When the text needs more room,
  a short heading and down arrow lead to details that scroll inside the box.
  The grid itself never scrolls.

See the [physical checks for errors](TESTING.md#physical-ipad-qualification-m1)
and [keyboard feedback](TESTING.md#start-and-keyboard-checks).

## Limits and evidence

- Jest has no layout engine. It proves the geometry, the sizing rules, the
  props and the fitting logic with simulated measurements, not the real text
  layout. The layout was inspected on the iOS simulator (iPad (A16),
  iOS 27.0); that is not a physical-device result.
- A narrow app window (about 375 pt wide, resized through the iPadOS
  window handle) was also inspected on the simulator. Not verified yet:
  VoiceOver, Switch Control, Voice Control and Full Keyboard Access on a
  device; Bold Text, Increase Contrast and Smart Invert; other window sizes
  and multitasking on a physical iPad. ROADMAP.md assigns them to M1 and M6.
- The speaking state was inspected on the simulator in the light appearance
  only; the dark speaking colors are measured and tested in Jest.
- M2A: Home, the editor, the sheets, the recovery screens and communication
  were inspected on the simulator (iPad (A16), iOS 27.0) in portrait and
  landscape, light and dark. Not inspected yet: the largest accessibility
  text sizes and narrow windows for Home and the editor, and every
  assistive technology on a device
  ([TESTING.md](TESTING.md#physical-ipad-qualification-m2a)).
- **Readability is not guaranteed in every cell.** To keep every label whole
  and inside its cell, the grid shrinks it as far as needed, with no minimum
  readable size. A very long word in a small cell, many lines in a flat cell,
  or any label in a cell of a few points (a 6 × 6 grid in a narrow window)
  can therefore become too small to read. D14 makes grid creators
  responsible for suitable dimensions; a minimum readable size and what to
  do below it are open PO decisions (D14).
- Word widths are not exactly proportional to size (the system font changes
  its spacing with size), so no size is extrapolated: the probes measure
  every label at the size its card shows, which is why fitting iterates.
