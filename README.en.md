# Lucid

[中文](README.md) · [Changelog](CHANGELOG.md) · [GitHub repository](https://github.com/furtherun/nexttodo-lucid)

**A new home page for NextTodo.** Today's three stages, planned dates, all open tasks, flagged, urgent, done and your lists — all on one screen, instead of hopping between Next, Done and Calendar.

<img src="screenshots/01-home.jpg" width="880" alt="Lucid home: six numbered tiles and My Lists" />

- **Today without opening it**: overdue on top, then morning, afternoon and evening; times that have passed turn red.
- **Plans without guessing**: every date from today to the next 12 months laid out as a card, so empty days and crowded days are obvious.
- **Lists without hunting**: six numbered tiles take you anywhere, and the lists you use most can be pinned to the home screen and reordered with a long press.

**Install and go**: Settings → Plugins → Add plugin. A "Lucid" page joins the app's More menu; NextTodo's own pages stay exactly as they are — this is one more home page, not a replacement. It works offline and uploads nothing; the only exception is "AI parse", where the app forwards the sentence to your own model.

> Design references: the layout and interaction take cues from Apple Reminders (its grouping and "Today" three-stage breakdown) and the Jotsy todo app (jotsy.app) for the card and visual style.
>
> This plugin was **created entirely with AI assistance** — from the code and interface design through to packaging and release. It is built for personal use and shared publicly in case it is useful to others.

## Preview

| Phone | Today |
| --- | --- |
| <img src="screenshots/06-phone-home.jpg" width="230" alt="Lucid home on a phone" /> | <img src="screenshots/02-today.jpg" width="460" alt="Today page: overdue, morning, afternoon, evening" /> |

| Planned | Quick add |
| --- | --- |
| <img src="screenshots/03-plan.jpg" width="460" alt="Planned page: dates from today to the next 12 months" /> | <img src="screenshots/04-quick-add.jpg" width="460" alt="Quick add dialog: date, time, list, tags, reminder, flag, repeat" /> |

Dark mode follows the app's theme: <img src="screenshots/05-dark.jpg" width="680" alt="Lucid home in dark mode" />

More screenshots and notes live in the [GitHub repository](https://github.com/furtherun/nexttodo-lucid).

## Features in detail

- **Six tiles**: Today, Planned, All, Flagged, Urgent, Done — glass cards with tinted icon badges, counts and labels. "Today" is a small calendar plate whose day number updates daily; "Planned" uses a calendar icon. Long-press a preset tile to hide it, or long-press a pinned list tile for its details or to unpin it; hidden tiles and tile order are managed in **Edit lists**.
- **Top-right three-dot menu**: the "…" button beside the search box opens an icon menu with **Edit lists** and **Add list**.
- **Edit lists mode**: after "…" → "Edit lists" the Home page becomes a list layout with an "Edit lists / Done" header. The **Home grid** section lists every preset tile (shown and hidden) plus pinned lists in their grid order: the circle tick in front marks whether it shows on Home, and dragging the handle on the right reorders the grid. **My lists** below lists the remaining folders and has an **Add list** button in its header. Each list row has a **List details** shortcut (ⓘ) on the right that opens the details dialog to rename it, write notes and change its icon and colour without leaving Edit mode. Dragging a list by its handle up into the grid pins it, and dragging it back down unpins it; the red minus button on the left, aligned with the grid ticks above, deletes that folder after confirmation (noting how many tasks go with it).
- **Today**: an "Overdue" block (red) appears first when there are overdue tasks, with a one-tap **Move all to today** button on its right (keeping each task's time). Below it are Morning (before 12:00), Afternoon (before 18:00) and Evening. Stages with tasks are full cards listing them; tasks without a time sit in their own untitled card above Morning; empty stages show only a muted title that opens the editor on tap. A task set for today at a specific time that has already passed is also flagged red as overdue.
  - The "Plan today" link beside the title opens a host-native dialog (`nt.ui.dialog`): open tasks without a date, newest first, each with quick actions to move to Today, pick a date (via the app's date picker), or mark done.
  - Tap any stage title to open its editor: a dashed circle + input (date and time default to that stage), with the AI and Add-to-list buttons appearing on focus; press Enter to add. The dashed circle lines up with the solid circles of the tasks above and leaves the space after it blank.
- **Planned**: starts with the same "Overdue" block and **Move all to today** button, then Today, Tomorrow, the day after, the next few days, the rest of this month and the next 12 months. Dates with tasks are cards with a count and end with an open circle aligned with the task circles (tap it to start editing); empty dates show only a muted title that opens the editor.
  - "Rest of this month" follows "the next few days" with a default date of today + 7 days (hidden when that crosses into next month), collecting this month's tasks not already shown under the nearer groups.
  - Tasks added here default to no time; future month groups use the default day chosen in Settings (first / last / a fixed day).
- **Task rows** (shared by all lists): the circle on the left completes / restores; tapping the title opens the app's native task details (title, notes, date, repeat, tags, delete…); sortable lists support long-press (or mouse hold) and drag to reorder.
- **Batch actions on lists**: Today, Planned, All, Flagged, Urgent, Done and every folder list have a **Select** button beside the title. In selection mode each row's left circle becomes a selection ring and tapping anywhere on the row selects / deselects it, while a floating bar shows **Select all / None**, the selected count, **Done** (becomes **Reopen** when every selected task is completed), **Move to list** (Top level and creating a new list included) and **Delete** (asks first; deleted tasks are written to the Recently Deleted cache and can be restored there). While selecting, the + button hides and reordering pauses; opening search or leaving the page exits selection automatically.
- **All**: every open task, with a quick add that creates undated tasks.
- **Flagged**: tagged tasks grouped by `#tag`, with `#Flag` pinned first.
- **Urgent**: tasks with reminders (due, start or standalone).
- **Done**: completed tasks newest first, grouped by completion day (Today / Yesterday / MMM D, with the year when it differs), each row showing its list path under the title. Tap the circle to restore, tap the title for native details. The header shows "N completed" and a **Clear** menu for clearing completed tasks older than a month, older than a year, or all completed tasks after confirmation.
- **My Lists**: all folders, as wide as the official Folders page (16 px margins on both sides); **Add list** sits in the header and opens an inline field above the list card. **Long-press any folder for an icon menu**: Pin to grid / Unpin from grid (pin icon), **List details** (info icon), Delete list (red trash icon; asks for confirmation and warns about the tasks inside). **List details** is a standalone dialog showing the folder's icon, name and task counts; it lets you rename the list, write notes, and **Color & icon** opens the app's official look picker (`nt.ui.pickLook`); saving writes `folder.update` once. Holding the mouse on a folder also drags to reorder it.
- **Recently Deleted**: a default list that shows when it has cached content, fixed at the bottom of My Lists and styled like the other rows (not drag-sortable, cannot be pinned to the grid, hidden in Edit lists mode). A background page (`background.html`) listens for `task.deleted` and writes each deleted task's snapshot into plugin data `recentDeleted`; batch deletions from list pages also write into the same cache. Entries are kept for 30 days and pruned automatically; restoring a task in the app removes it from the cache too. Long-pressing it on Home offers only **Delete all** (with confirmation). Opening it shows a standalone page: a note explains the 30-day rule; tapping a task restores it to its original list (or Top level if that list is gone) after confirmation; the top-right **Select / Done** enters selection mode with a bottom bar for Select all / Clear, Move to list or permanent deletion; **Clear** empties everything at once.
- **Floating + button**: Home, Today, All, Flagged, Urgent and every folder list have a + at the bottom right that opens the host-native quick-add dialog (its title follows the page). Every add surface shares the same fields — title, AI button, an **Add-to-list button (↑)**, date chip, time chip, list chip, tag dialog, and reminder / flag / daily-repeat tools — with sensible defaults per page; the + on Today defaults to today's date only, with no time.
  - **Add-to-list button (↑)**: the primary round button beside the input; one tap equals Enter and adds the task.
  - **Date chip**: a quick-date menu with Today / Tomorrow / This weekend / Next Monday / In a week, each showing its concrete date and weekday, plus "Pick a date…" (calendar) and "No date".
  - **Time chip**: opens the app's native time picker (`pickTime`) and can clear the time.
  - **Reminder**: uses an alarm icon; with no date/time set, tapping it fills the next round hour.
  - **Chip row**: date / time / list / tag chips scroll horizontally on narrow screens; set chips are solid primary, unset ones grey.
  - **List chip**: opens the plugin's own "Choose a list" dialog (`dialogs/pick-folder.html`): Top level at the top, all folders in the middle, and an input + **Add list** at the bottom that creates a list, selects it and uses it for the task. When no list was picked by hand, the chip shows where the task will actually land (the folder fixed in the app's quick-add settings, or the app's name for the root, "Top level").
  - **Tag dialog**: lists tags already used on tasks (most used first), supports multi-select and creating a new tag, and applies the selection back onto the chip on "Done".
  - **AI**: calls the app's built-in AI to parse one sentence into title, date, time, list, tags, reminder and repeat; the result can be edited before pressing Enter to add.
  - Options in the dialog always stay expanded.
- **Input experience**: the quick-add dialog focuses the input on open and returns the caret to the input after chips or date / time / list / tag pickers. A single line sits vertically centred with equal top and bottom padding; long text grows the input and sheet automatically with the same padding, and anything past the task title limit is saved in the task notes. While typing, a data refresh keeps the input, caret position and native undo/redo history intact.
- **Host dialogs**: requires host API 1.2+. Quick add, Plan today, Tags, Choose a list and List details are separate dialog pages; the host provides the full-window backdrop, title bar and phone bottom sheet.
- **Drag to sort**: All, folders, Flagged, Urgent and search results support long-press (mouse hold) drag reordering, saved to the app's manual order (`sort_key`); folders on Home's My Lists drag with the mouse, and Edit lists mode reorders both the grid and the lists. Today and Planned stay chronological; Done is grouped by completion day newest-first.
- **Search**: every page has a search box at the top matching titles, notes, folders and tags in real time, including `#tag` and multi-word queries; results are grouped by folder (tasks without one go to "Uncategorised"); a summary shows "N completed" with a Show / Hide toggle, and completed tasks are collapsed by default except on Done.
- **Settings**: show existing tasks, default times for the three stages, and the plan's default day (first / last / fixed 1–31), presented as grouped cards with labels and notes like the app's own settings.

## Ownership rules

Tasks with a due time belong to Morning before 12:00, Afternoon before 18:00, Evening otherwise; tasks without a time appear in their own card above Morning. Today and Planned follow the due date; tasks added in Planned default to no time; "Rest of this month" follows "the next few days" (today + 7 days, hidden when that crosses into next month). With "Show existing tasks" turned off, Today and Planned keep only muted titles that open the editor on tap.

## Permissions

- `read`, `write`: read tasks and folders, create / update / delete tasks, manage folders, write tags and sort order
- `ai`: call the app's built-in AI model when you tap AI, to parse a sentence into task fields

Apart from AI recognition (proxied by the app to the model you configured), the plugin makes no network requests; everything stays in your own NextTodo account.

## Releases

The repository is [furtherun/nexttodo-lucid](https://github.com/furtherun/nexttodo-lucid); NextTodo installs and auto-updates plugins from `plugin.zip` on each Release. Pushing a `v*` tag runs `npm run build` and `npm run check` in GitHub Actions and publishes `dist/plugin.zip` as a Release, using the tag's message as release notes; the tag must match `plugin.json`'s `version`.

## Development

Requires Node.js 22.12+.

| Command | What it does |
|---|---|
| `npm install` | Install dependencies |
| `npm run build` | Type-check and build `dist/plugin.zip` |
| `npm run check -- --strict` | Strictly validate the plugin bundle |
| `npm run dev` | Watch-build to `http://127.0.0.1:5174` for NextTodo developer mode |
| `npm run preview` | Generate the local standalone preview in `preview/` (mock host, dev only) |

`dialogs` in `plugin.json` declares five dialog pages — `quick-add`, `plan-today`, `tags`, `pick-folder`, `folder-info`; `background` declares the background page `background.html`. After changing the manifest, rebuild and install `dist/plugin.zip` from file once.
