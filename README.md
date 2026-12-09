# Toki (時)
<img width="2048" height="768" alt="Zen Toki Mountain Landscape" src="https://github.com/user-attachments/assets/55ec34d6-febd-438b-8514-2847d7de36e3" />


A calm personal time tracker. You capture a task, place it on the day, and focus on one thing at a time. Everything stays in the browser: tasks, logs, the schedule, and the running timer. **There is no account and no server**.

Toki is a static single-page app. After it loads, your data lives in IndexedDB on this device.

## Philosophy

**One thing at a time.** There is a single timer. Starting another task logs the open stretch and moves the clock. The day can hold many blocks; attention holds one.

**Time is a wall clock.** The timer stores the moment focus began. Elapsed time is the gap between that moment and now, so sleep, a closed laptop, and a reloaded tab all count the same real interval. A log is a start and an end, and the summary is those intervals clipped to the local day.

**Breaks are honest.** A break saves the work so far as its own segment and parks the same task. Break time is not added to the log. Resume starts a new segment. Switching tasks does the same: the previous stretch is saved, then the next one begins.

**Capture lightly.** A task is a name, a duration, and an optional deadline. Notes come later, on the card, when you have something to remember. The list shows what is still in progress.

**Plan in fifteen-minute calm.** The schedule runs from 6:00 to 22:00 and snaps to the quarter hour. Open gaps stay visible. Overlaps are shown, so two blocks can share a moment only if you leave them that way. A planned break splits a block: the remaining work continues after fifteen minutes, and the day grows by the break rather than shrinking the work.

**Deadlines without noise.** A deadline is a date on a quiet calendar. Urgency comes from how much calendar time is left and how much work remains. The view answers “what is due,” and stops there.

**A record you can keep.** The summary is the day’s focused time: tasks, notes, and the timeline of segments. It is made to look at, download, copy, or share. It is a record of where the hours went.

**Your data stays here.** Preferences live in local storage. Tasks, logs, schedule slots, and the active timer live in IndexedDB. A JSON file is the spare copy. Import replaces what is on this device; it does not merge.

## A day in Toki

1. On **Tasks**, write something like `Design 2h`, choose one-time or daily, and add it.
2. On **Schedule**, drop it onto the day. Drag it until the block sits where you want it.
3. On **Focus**, start the timer. The ring shows minutes left. Take a break, stop, or move what remains to tomorrow.
4. On **Summary**, look back at the segments you actually kept.

## Focus

The home screen greets you by time of day, and by name if you set one in Settings. A live clock sits beside the greeting, in 12-hour or 24-hour form.

**Now** follows what is actually happening:

- While the timer runs, Now is that task, with its notes and how long this segment has lasted.
- On a break, Now stays on the same task and says the work so far is saved.
- With the timer idle, Now is the schedule block that contains the current minute, or a quiet “nothing scheduled” if the day is open.

The ring counts minutes left on the running task, or minutes left in the current block when nothing is running. **Next** names the following block, when it starts, how long it is, and its notes. **The day, from here** draws the remaining blocks from now through the last one, with a line for the present.

Under **Whenever there is room**, active tasks appear as chips, ordered by the earliest block on today’s schedule. Unscheduled tasks follow, most recently touched first. Tap a chip to select it. While a timer or a break is open, tapping another chip pauses the current task, logs its time, and starts the one you chose.

| Action | What it does |
| --- | --- |
| Start | Begins focus on the selected task. Resuming from a break on that same task continues it. |
| Break | Logs the open segment and parks the task. Time on break is not recorded. |
| Resume | Starts a new segment on the same task. |
| Stop / End | Logs the open segment, or simply clears a break, and leaves the timer idle. |
| Move to next | Stops, logs the segment, and, if time remains, creates a one-time task named `Name (continued)` with that leftover duration and tomorrow as the deadline. |

When remaining time reaches zero, the task is marked complete and the timer clears.

## Tasks

The composer reads a line as you type and shows the name and duration it understood.

| You type | Name | Duration |
| --- | --- | --- |
| `Design 2h` | Design | 2 hours |
| `Write 45m` | Write | 45 minutes |
| `Review 1.5 hours` | Review | 1 hour 30 minutes |
| `Inbox` | Inbox | 1 hour (the default when no duration is written) |

Durations accept `h`, `hr`, `hrs`, `hour`, `hours`, `m`, `min`, `mins`, `minute`, and `minutes`. The duration can sit anywhere in the line. You can override it with the pills — 15m, 30m, 1h, 2h, 3h — or with custom hours and minutes. The pill you leave selected is what gets saved.

**One-time** and **Daily** are labels on the task, so a repeating commitment reads differently from a single piece of work.

An optional deadline is a date. Notes are added afterward, on the task: open the note, edit, and leave the field (or press Ctrl/Cmd+Enter). Notes save on their own and show up on Focus, the schedule, and the day summary.

Each card shows time done against time planned, a soft color of its own, and the due date when there is one.

| Action | What it does |
| --- | --- |
| Focus | Opens Focus with this task selected. |
| Schedule | Opens the schedule ready to place this task. |
| Complete | Marks the task done and clears any timer on it. It leaves the active list. |
| Delete | Hides the task. For a few seconds an undo toast can bring it back. Deleting the task that is timing also clears the timer. |

## Schedule

A week strip, Monday through Sunday, moves by day or by week. The timeline for the chosen day runs from **6:00 to 22:00**. Today scrolls to the live block, or to the present if you are between blocks.

Unscheduled tasks wait in a pool. Each one’s length is its remaining time, and never shorter than 15 minutes. Place one and Toki looks for an open quarter-hour starting from 9:00. Drag a block to move it; it snaps to 15 minutes. If the new position crosses another block, the overlap is marked so you can see it.

Gaps of at least 15 minutes between blocks are drawn as open space. The day header totals planned time, the span from the first block to the last, and the largest open stretch between them.

A block can be split for a break when it is at least 30 minutes long. You choose the break point in 5-minute steps, leaving at least 15 minutes of work on each side. The first part ends there. After a 15-minute break, the rest of the original work continues on the same task, so the schedule extends by the break.

From a block you can start focus, edit the task’s notes, or remove the block from the day. Removing a block does not delete the task.

## Deadlines

Active tasks that have a date appear on a month calendar, Monday first. Days with deadlines carry the task color. Selecting a day lists what is due, how much calendar time remains until the end of that day, and how much work is still needed.

A day takes its color from the most pressing task on it:

| Tone | When |
| --- | --- |
| Calm | More than three days out, with enough room for the remaining work |
| Near | Due within three days |
| Tight | Due today or tomorrow, or the remaining hours are more than the days left can comfortably hold |
| Late | The deadline day has passed |

## Summary

Pick any day. The card shows total focused time, one row per task (longest first, with notes), and a timeline of each segment with start, end, and length. A log that crosses midnight is clipped to the day you are viewing, so each summary belongs to one calendar day.

When the day has focused time, you can download a PNG, copy the image, or share it. Sharing uses the device share sheet when it can accept a file, and downloads the picture otherwise. The file is named `toki-day-YYYY-MM-DD.png`. Your display name, if set, is printed on the card.

## Settings

| Setting | What it does |
| --- | --- |
| Display name | Used in the Focus greeting and printed on the day summary. |
| Time format | 12-hour or 24-hour, everywhere a clock time is written. |
| Warn before end | A soft beep this many minutes before a scheduled block ends. Choose 5, 10, 15 (the default), 20, 30, 45, or 60. Off silences the warning. |
| Beep when a block ends | A short chime at the end of the block. |
| System notifications | The same moments as an OS notification, after the browser allows them. |

Alerts run while this tab is open. Each warning and each ending sounds once per block per day. If you return within about a minute and a half of a block’s end, the ending chime can still play. The first click or keypress on the page unlocks sound; until then, the toast asks you to tap once. Test buttons play a sample beep and, when notifications are on, a sample notification.

**Export to JSON** downloads tasks (including ones you deleted), time logs, schedule slots, and the active timer. **Import from JSON** replaces all of that local data with the file. Toki accepts backups marked version 1.

## What is stored

| Store | Holds |
| --- | --- |
| Task | Name, notes, one-time or daily, planned duration, remaining time, deadline, active or completed, and a deleted-at time while undo is still possible |
| Time log | Task, start, end, and duration for one focused segment |
| Schedule slot | Task, date, and start and end as minutes from midnight |
| Active timer | The one running or paused task, its start time, and whether it is running or on break |
| Preferences | Display name, hour format, and alert choices, in local storage |

## Stack

- [SvelteKit](https://svelte.dev/docs/kit) as a static single-page app, with [Svelte 5](https://svelte.dev) runes
- [Tailwind CSS](https://tailwindcss.com)
- [Dexie](https://dexie.org) and IndexedDB
- A day timeline snapped to 15 minutes
- [html-to-image](https://github.com/bubkoo/html-to-image) for the summary picture

## Develop

```bash
pnpm install
pnpm dev
```

Check types:

```bash
pnpm check
```

Build a static site. Output lands in `build/`, with `200.html` as the fallback so client routes resolve on a static host.

```bash
pnpm build
pnpm preview
```
