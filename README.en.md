# Lucid

[中文](README.md)

A **Lucid** overview page plugin for NextTodo: today's three stages, planned dates, all open tasks, flagged, urgent, done and your folders at a glance — with a search box on every page and a "Reminders-style" theme. Adapted for narrow Android phones (safe areas, comfortable touch targets) and wide desktop windows, in light and dark.

> Design references: the layout and interaction take cues from Apple Reminders (its grouping and "Today" three-stage breakdown) and the Jotsy todo app (jotsy.app) for the card and visual style.
>
> This plugin was **created entirely with AI assistance** — from the code and interface design through to packaging and release. It is **built for personal use**, shared publicly in case it is useful to others.

## Features

- **Six tiles**: Today, Planned, All, Flagged, Urgent, Done — glass cards with tinted icon badges, counts and labels. "Today" is a small calendar plate whose day number updates daily; "Planned" uses a calendar icon; "Done" never shows a count.
- **Today**: an "Overdue" block (red) appears first when there are overdue tasks, with a one-tap **Move all to today** button on its right (keeps each task's time, changes the date to today). Below it are Morning (before 12:00), Afternoon (before 18:00) and Evening. Stages with tasks are full cards listing them; empty stages show only a muted title with no blank input row. **A task set for today at a specific time that has already passed (e.g. a Morning task when it's now afternoon) is also flagged red as overdue.**
  - Tasks without a time aren't mixed into Morning: they sit in their own untitled card above Morning. Stage titles no longer show their default add time on the right (real tasks often use a different time).
  - A small **Plan today** link sits beside the title and opens a **host-native dialog** (`nt.ui.dialog`): the title bar, close button, full-window dimmed backdrop, and the phone bottom sheet with drag-to-dismiss are all provided by the host. It lists every open task **without a date**, newest first, with three quick actions per row: move to today, pick a date (uses the app's date picker), or mark it done.
  - Tap any stage title to open the editor underneath: a dashed circle + input (date/time default to that stage); the AI and Add-to-list buttons only appear beside the input once it's focused — no chips or tools row pops up.
  - Press Enter to add; date and time default to that stage's setting and can be changed on the chips.
- **Planned**: also starts with the "Overdue" block and its **Move all to today** button, then Today, tomorrow, the day after, the next few days, the rest of this month and the next 12 months. Dates with tasks are cards with a count and "Add a task"; empty dates show only a muted title, tap it to open the editor.
  - "Rest of this month" continues right after "the next few days": its default add date is today + 7 days (on the 19th it opens on the 26th). If today + 7 already falls in next month, the rest of this month is fully covered by the next few days and the group is hidden. It lists this month's tasks whose dates aren't already shown under today–next few days.
  - Tasks added here **default to no time** (planned by date); the editor likewise shows only the input line, with the AI and Add-to-list buttons appearing on focus, no chips or tools row.
  - Future month groups use the default day set in Settings (first / last / a fixed day).
- **Task rows** (shared by all lists): only the lightweight list and native entry points remain — the circle on the left completes / restores; tapping the title opens the app's native task details (title, notes, date, repeat, tags, delete…); in sortable lists (All, folders, Flagged, Urgent and search results) long-press (or hold the mouse) and drag to reorder. **No swipe-action buttons are drawn behind rows**; swiping, rescheduling, moving and deleting all go through the app's own list gestures and task details instead of a second layer painted by the plugin.
- **All / Flagged / Urgent / Done**: open tasks, tagged tasks grouped by `#tag` (with `#Flag` pinned first), tasks with reminders, and completed tasks. The Done page follows the native Completed page's reading order: newest completion first, grouped by completion day (Today / Yesterday / MMM D, with the year when it differs), with each row showing its list path under the title. Tap the circle to restore, tap the title for native details. The top shows "N completed" plus a "Clear" menu: older than a month / older than a year / all completed — with a confirmation before anything is deleted. Completion history stays chronological and is not drag-sortable.
- **Why keep our own Done page instead of linking the native Completed page**: plugin API 1.3 has no way to open a host built-in page — `nt.ui.open` only accepts task or folder IDs, and plugin pages run in a sandboxed iframe that cannot change the app route, so a direct link is not technically possible. The native Completed page's exclusive extras (Recap view, batch operations, dropped tasks) remain available in the app's own Completed page.
- **My Lists**: all folders; open one to see and add its open tasks. Add, rename and delete folders (delete warns about the tasks inside). The list itself **supports long-press (or mouse-hold) drag to reorder**, saved to the app's folder order (`folder.sort_key`).
- **Floating + button**: Home, Today, All, Flagged, Urgent and every folder list have a + at the bottom right that opens the **host-native quick-add dialog** (titled "Add a task / Add to Today", shown as a host bottom sheet — no second hand-drawn layer). Every add surface (also each stage/date editor) shares the same fields — title, AI button, an **Add-to-list button (↑)**, date chip, optional time chip, list chip, tag dialog, and reminder / flag / daily-repeat tools — differing only in defaults: Home and All preset nothing; Today uses the current stage's default time; Planned uses the tapped date with no time; Flagged presets the flag tag; Urgent presets a reminder on today's morning; folders preset their folder. If you set a time, reminder or repeat on an entry with no date, the date is filled in as today; **turning the reminder or repeat back off retracts that auto-filled today again (unless a time is set or the date was picked by hand)**. Press Enter or tap ↑ to submit; the dialog closes and the current page refreshes.
  - **Add-to-list button (↑)**: the primary round button beside the AI button, right of the input — one tap equals Enter and puts the task into the list, no need to hunt for the keyboard's Enter.
  - **Date chip**: unset, it just reads "Date" (日期 in Chinese); tapping opens a **quick-date menu**: Today / Tomorrow / This weekend / Next Monday / In a week — each showing its **concrete date and weekday** (e.g. "Tomorrow · 12/20 Sun") — plus "🗓 Pick a date…" (opens the calendar) and "✕ No date" (clears), the two action items marked with a symbol to stand apart from the dated quick picks. A set date turns the chip solid primary.
  - **Time chip**: unset, it just reads "Time" (时间); set, it shows HH:MM and turns solid primary. It opens the app's native time picker (`pickTime`) with a "No time" option to clear.
  - **Reminder button**: uses an **alarm (timer) icon** rather than a bell; with no date or time set, tapping it auto-fills the **next round hour** (e.g. 14:27 → today 15:00); toggling the reminder back off retracts that auto-filled date/time.
  - **Chip row**: the date / time / list / tag chips **scroll horizontally** on narrow screens instead of wrapping the tag onto a second line; set chips are solid primary, unset ones are grey.
  - **List chip**: opens the app's native folder picker. When no list has been picked, the chip shows where the task will actually land: the folder fixed in the app's "Add tasks / Quick add" settings (and the task is really created there), otherwise the app's name for the root, "Top level" (根目录 in Chinese). It no longer says "No list".
  - **Tag dialog**: tapping the tag chip opens a host-native dialog (the app exposes no tag picker, so the plugin ships its own dialog page `dialogs/tags.html`): it lists tags already used on tasks (most used first), multi-select, and lets you create a new tag in the field at the bottom (Enter or "Add") which is checked automatically; tap "Done (N)" to apply the selection back onto the chip.
  - **AI** (the ✦ button beside the input): calls the app's built-in AI (configure a model in the app first) to parse one sentence into title, date, time, list, tags, reminder and repeat, and fills the fields in; clear messages appear when no model is configured, the device has AI off, or calls are too frequent. Review the result and press Enter to add.
  - Options in the dialog stay expanded and never collapse on blur.
- **Host dialogs**: requires host API 1.2+ (`dialogs` declared in `plugin.json`, opened/closed with `nt.ui.dialog` / `nt.ui.close`). Quick add, Plan today and Tags are separate dialog pages; the host provides the full-window backdrop, title bar and phone bottom sheet, so they look and feel like the app's own sheets.
- **Drag to sort**: All, folders, Flagged, Urgent and search results — plus the folders on the Home "My Lists" card — can be reordered by long-press drag (or holding the mouse); the order is saved to the app's manual order (`sort_key`). Today and Planned stay chronological, and Done is grouped by completion day newest-first without drag sorting.
- **Search**: every page has a search box at the top matching titles, notes, folders and tags in real time, including `#tag` and multi-word queries.
  - Results are grouped by folder (list); tasks without a folder go to "Uncategorised".
  - Instead of a hit count, a summary shows "N completed" with a "Show / Hide" toggle; completed tasks are collapsed by default everywhere except the Done page.
- **Settings**: show existing tasks, default times for the three stages, default day of month for the plan (first / last / fixed 1–31). Each group is a card with a label above and a note below, inset from the screen edges like the app's own settings; the overview title is managed by the app and is no longer a plugin setting.

## Ownership rules

Tasks with a due time belong to Morning before 12:00, Afternoon before 18:00, Evening otherwise; tasks without a time appear in their own untitled card above Morning. Today and Planned follow the due date; new Planned tasks have no time, and "Rest of this month" continues after the next few days (today + 7 days, hidden when that crosses into next month). With "Show existing tasks" turned off, those pages keep only muted titles that open the editor on tap.

## Permissions

- `read`, `write`: read tasks and folders, create/update/delete tasks, manage folders, write tags and sort order
- `ai`: call the app's built-in AI model when you tap "AI recognise", to parse a sentence into task fields

Apart from AI recognition (proxied by the app to the model you configured), the plugin makes no network requests; everything stays in your own NextTodo account.

## Screenshots

| Home | Today | Planned |
|---|---|---|
| ![Home tiles and My Lists](screenshots/01-home.jpg) | ![Today's stages and overdue](screenshots/02-today.jpg) | ![Planned grouped by date](screenshots/03-plan.jpg) |

| Quick add | Dark |
|---|---|
| ![Quick-add chips and tools](screenshots/04-quick-add.jpg) | ![Dark home](screenshots/05-dark.jpg) |

These five are also listed under `screenshots` in `plugin.json`, so the install confirmation and the plugin's details page show them.

## Releases

The repository is a public GitHub repository; NextTodo installs and auto-updates plugins from `plugin.zip` on each Release. `.github/workflows/release.yml` runs `npm run build` and `npm run check` whenever a `v*` tag is pushed, then publishes `dist/plugin.zip` as a Release, using the tag's message as the release notes.

To ship a version: bump `version` in `plugin.json`, commit, then push an annotated tag:

```sh
git tag -a v2.2.1 -m "What's new in this version"
git push origin v2.2.1
```

The tag must match `plugin.json`'s `version` — the workflow checks this first. Devices with the plugin installed check once a day and update automatically (unless the new version asks for more permissions).

## Development

Requires Node.js 22.12+.

| Command | What it does |
|---|---|
| `npm install` | Install dependencies |
| `npm run build` | Type-check and build `dist/plugin.zip` |
| `npm run dev` | Watch-build to `http://127.0.0.1:5174` for NextTodo dev mode |
| `npm run check -- --strict` | Strictly validate the plugin bundle |
| `npm run preview` | Generate the local standalone preview in `preview/` (mock host, dev only); open `harness.html?device=phone|desktop&theme=light|dark&page=home|today|plan|all|flag|urgent|done|settings&lang=en` |

Run `npm run build` and install the zip once from file, then `npm run dev` and enable developer mode in Settings → Plugins. Editing `plugin.json` (name, permissions, pages or dialog declarations) requires rebuilding and reinstalling from file once.

`dialogs` in `plugin.json` declares `quick-add` (quick add), `plan-today` (Plan today) and `tags` (choose tags), mapped to `dialogs/*.html` and `src/dialog-*.ts`. They are inlined into single files inside the zip just like pages. The mock host in `preview/` also implements `nt.ui.dialog` / `nt.ui.close` (loading each dialog as an iframe of `frame-dialog-<id>.html`), so `npm run preview` lets you open all three dialogs directly.
