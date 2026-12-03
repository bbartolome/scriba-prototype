---
id: SHL-26
title: Home and writing view: the project Home says what to do next, and the writing view reads a chapter and asks the assistant on any device
module: shell
phase: phase:studio
milestone: M7
blocked_by: [SHL-25]
parallel_with: []
unblocks: [SHL-27]
---

# SHL-26 — Home and writing view

This unit adds the two pages an author starts from. The project Home (`/projects/:projectId/home`) shows the book, its word and chapter counts, and five steps that say what to do next. The writing view (`/projects/:projectId/write`, with `?path=` for a chapter) shows the outline, a quiet reading page, and the assistant. The assistant is the real chat, embedded: the agent-loop's `ChatPanel`, which the full `/chat` page also uses. The landing and a project switch go to the Home, and the Go anywhere palette lists the chapters. The Studio's code is loaded after the first render, so it stays out of the initial bundle. Plan: `plans/SHL-26.md`.

## Why
- An author who opens a book sees the next thing to do, not an empty chat. Each step is done only when the app has read the fact that shows it, so the page never claims progress it cannot see.
- An author reads a chapter as a page, on a phone as well as a computer. The assistant is one tap away on a phone and a column beside the text on a computer. Focus hides the panels when the author wants only the text.
- A chapter is one place away in Go anywhere, from any page.

## Decisions
- **Routes and entry.** `home` (nav label "Home: what to do next", order 5) and `write` ("Read my chapters", order 6) are project routes in `app.routes.ts`, lazy from `features/studio/studio.routes.ts`. The project's empty path redirects to `home`. The landing and a project switch go to the Home. The frame's home link goes to the open book's Home, or to `/` when no book is open. An explicit `to` still wins.
- **The five steps.** Step 1 (connect the assistant) is done when the assistant reads connected. Step 2 (write) is done when the manuscript has words. Step 3 (assistant) is done when the project has a conversation. Steps 4 (review suggestions) and 5 (export) are never done. The highlighted step is the first open one of steps 1 to 3, else step 4 while suggestions wait, else step 5. A read that is loading or has failed claims nothing, and an unknown read stops the walk, so nothing that depends on it is highlighted (`home-steps.ts`).
- **Where the facts come from.** The manuscript view (`GET /api/compile-export/manuscript`) gives the chapters, their words and status, and the totals. The pending list (`GET /api/project-store/projects/:id/pending`) gives the suggestions. The agent conversations (`GET /api/agent-loop/conversations`) give the conversations, and `run-started` and `run-ended` re-read them. The assistant comes from the shell's `AssistantReadiness`, the same service the frame uses: the four provider codes that mean "not connected" (`NOT_CONNECTED_CODES`) are not connected, and any other failure is unknown. The Studio's copies of these shapes are checked against the contracts (`studio-contract.spec.ts`).
- **Chapter titles.** A chapter has no title field. Its title is the first level-one heading of its file, after any front matter and outside code fences. A file without one takes its name ("the-storm.md" is "The storm"). The title is read per file, cached, and dropped when the file changes. The reading page does not repeat a heading it already shows.
- **Reading.** The chapter's text is read through the project-store file read and rendered by the shell's Markdown preview, which strips the front matter and renders no raw HTML. A read for another chapter is dropped: the page unsubscribes from the earlier read, and a reply for a path that is no longer on screen never shows. A refresh keeps the text on screen until the new text arrives. The text is read again when its file changes, on each reconcile tick, on Try again, and when the page opens (so a return from the editor shows the saved text).
- **Suggestion chips.** The chips depend on the genre pack: fiction has "Tighten the dialogue", "What happens next?" and "Check this against my world rules"; nonfiction has its own wording (for example "Check this against my sources"); other packs get general wording. A chip puts its prompt in the message box and sends nothing; the author presses Send.
- **Embedded assistant.** `ChatPanel` (`features/agent-loop/chat-panel.ts`) is the one chat. `embedded` hides the settings sheet and the conversation list, and shows New conversation and "Open the full chat" (to `/projects/:id/chat`). `draft` puts text in the message box. The full chat page is a thin `ChatPage` around the same panel, so its capabilities and tests are unchanged. Other features reach the panel only through `agent-loop.routes.ts`.
- **Focus.** On a tablet or computer the outline and the assistant are columns. The Focus button (`aria-pressed`) hides both and leaves the reading column. Show panels brings them back.
- **Phone.** The chapters are chips in one horizontal row, the current one has `aria-current` and is scrolled into view. The assistant is a bottom sheet: a `role="dialog"` with `aria-modal`, a focus trap (`CdkTrapFocus`), opened by a floating Ask button. Focus moves to Close when it opens, and back to Ask when it closes. Escape, the backdrop and Close each close it. The sheet uses `dvh` and the bottom safe-area inset, and the message box is 16 px so iOS does not zoom. The editor is not mounted on a phone: the page shows "Reading only on a phone. Edit on a tablet or computer." where "Edit this page" would be.
- **Edit this page.** On a tablet or computer it opens the file in the files page (`/projects/:id/files?path=…`).
- **Palette chapters.** `BookState` publishes one entry per chapter, "Chapter: <title>", that opens the writing view at the chapter. It publishes through `PublishedPlaces`, which the composition root gives to `EXTRA_PLACES`. The app initializer starts the Studio from a dynamic import (`studio-boot.ts`), so the chunk that holds the Studio loads after boot.
- **One phone-and-desktop aside.** The assistant is one element for both device classes, shown or hidden by `[hidden]`, so its chat state survives a change of device class.
- **Stale replies.** The writing page and the book state each keep a generation and request counter. A reply that arrives after its project or chapter has changed is dropped (`book-state.ts`, `writing-page.ts`).

## Scope
- `apps/web/src/app/features/studio/`: `home-page.ts`, `writing-page.ts`, `book-state.ts`, `home-steps.ts`, `chapter-title.ts`, `writing-prompts.ts`, `studio-links.ts`, `studio-contract.ts`, `studio-boot.ts`, `studio.routes.ts`, and their specs and `testing/book-fakes.ts`.
- `apps/web/src/app/features/agent-loop/`: `chat-panel.ts` (the chat logic, moved from `chat-page.ts`, with `embedded` and `draft`), `chat-page.ts` (now the thin page), `agent-loop.routes.ts` (exports `ChatPanel`).
- `apps/web/src/app/shell/`: `places.ts` (`PublishedPlaces`), `app-frame.ts` (the home link by `homeHrefOf`), `landing.ts`, `assistant-readiness.ts` (`answered`, a public `refresh`), `index.ts`.
- `apps/web/src/app/app.routes.ts`, `app.config.ts`, `features/project-store/project-picker.ts` (the switch opens the Home).
- Specs updated for the new landing and Home targets, listed in the plan.
- `e2e/specs/studio-phone.e2e.ts` (new), and the e2e specs that expected chat after a switch or a landing.
- Not in scope: the manuscript page's controls, the files editor, any new contract, any change to the chat's behaviour.

## Acceptance criteria
- [x] The Home shows the book's title, its word and chapter counts, a Continue writing button to the writing view, and the five steps in order (home-page HP1, HP2, HP9).
- [x] Step 1 is done only when the assistant is connected; step 2 only when the manuscript has words; step 3 only when there is a conversation; steps 4 and 5 are never done (home-steps H1 to H4; home-page HP2).
- [x] The highlighted step follows the rule: 1 if not connected, else 2 if no words, else 3 if no conversation, else 4 if suggestions wait, else 5; at most one step is highlighted for every combination of facts (home-steps H6, H7, H10).
- [x] While a read is loading or has failed, nothing that depends on it is done or highlighted (home-steps H5, H8, H9; home-page HP4, HP5, HP7, HP8).
- [x] The Home has a loading state, an error state with Try again, and an empty-book state (home-page HP4, HP5, HP6, HP7).
- [x] A provider that cannot answer (any of the four not-connected codes) makes step 1 the next step, and the writing view shows its warning; the rest of Home stays usable while the check is pending (home-page HP3, HP10, HP11; writing-page W12, W12b).
- [x] The writing view lists the chapters with their number, title, words and status, and marks the chapter on screen (writing-page W1).
- [x] The reading page shows the chapter without its front matter; its heading is its title; a chapter without a heading takes its title from the file name; `?path=` opens the chapter (writing-page W2, W3; chapter-title T1 to T7).
- [x] A stale reply for an earlier chapter never replaces the one on screen (writing-page W7).
- [x] The text is read again when its file changes, on a reconcile tick, and on Try again; a failed read shows its message (writing-page W4, W6).
- [x] A suggestion chip puts its prompt in the message box and sends nothing; the wording follows the genre pack (writing-page W10, W11; writing-chat C7).
- [x] Focus hides the outline and the assistant on a computer, and Show panels brings them back; the button's `aria-pressed` follows (writing-page W9).
- [x] The warning with a link to set up the assistant shows when it is not connected; the link to the suggestions shows when they wait (writing-page W12, W13).
- [x] The embedded assistant sends, streams, shows tool cards, stops, shows a refused start, starts a new conversation, and links to the full chat; the full chat's specs are unchanged and pass (writing-chat C1 to C6; chat-page.spec).
- [x] On a phone the chapters are chips with the current one marked and scrolled into view; the assistant is a dialog sheet that opens from Ask, takes focus, traps it, and closes on Escape, the backdrop and Close, returning focus to Ask (writing-page W14 to W19).
- [x] On a phone the page is reading only: the note replaces the edit link, and no editor is mounted (writing-page W14; e2e studio-phone).
- [x] The palette lists "Chapter: <title>" for each chapter of the open book, opens the writing view at that chapter, drops a previous book's chapters on a project switch, and follows a changed heading (book-state B1 to B3).
- [x] The events of the book re-read the suggestion count and the conversations (book-state B4, B5).
- [x] The Home and the writing view open at 390 by 844 with no sideways scroll, and the sheet opens and closes (e2e studio-phone).
- [x] The landing and a project switch go to the project's Home (landing C1, project-switch-follow, project-route, project-picker P2 and P5, setup-page C1b and W1).
- [x] The Studio's code is not in the initial chunk; the initial bundle grows by the shell's additions only (build: 577.61 kB at SHL-25's tip, 578.99 kB after).
- [x] Component styles stay under the 4 kB `anyComponentStyle` budget (the production build reports no style warning).
- [x] `npm run lint`, `npm test -w @bbartolome/scriba-web` and `NG_BUILD_MAX_WORKERS=1 npm run build` exit 0, and the touched e2e specs pass.

## Rework after the review of dc3a350

The review's changes are in their own commits on `unit/SHL-26`; `plans/SHL-26.md` section 5 has the commit for each item and its check. What changed in the behaviour this unit specifies:

- **Landscape phone (844 by 390).** The phone's styles follow the `.phone` class, so a landscape phone gets the sheet, and on a short screen the sheet's composer scrolls instead of covering the chat's New conversation row (studio-phone).
- **Switch.** Home, the writing view and the palette read only the active book. A project switch re-reads it, even for the same id, and drops any earlier reply (book-state B6, B7).
- **Tablet.** Below 1040 px the writing view is one column: the reading keeps at least 420 px, the chapters are a row above it, and the assistant sits below it (studio-tablet at 768 by 1024 and 600 by 960).
- **Wide agent diff.** The diff scrolls in its own box and does not widen the chat (chat-page V5).
- **Phone sheet.** Escape closes it wherever focus is, focus stays in it after Send or a tap, and the page behind does not scroll while it is open (writing-page W20 to W22; studio-phone landscape).
- **`?path=` that is not a chapter.** The page shows "Chapter not found." with a link to the first chapter, and a project change drops the path (writing-page W23 to W26).
- **Computer.** The assistant column scrolls within the window's height, and its latest turn stays in view (writing-page W27; studio-desktop).
- **Continue writing.** Opens the chapter last read in this project, if it still exists, else the first chapter (home-page HP2 to HP4; writing-page W28).
- **Chapter title.** The first level-one heading after front matter, as plain text, taken from the Markdown lexer, so a setext heading counts and a comment or a fence does not. One front-matter stripper serves the title and the Markdown preview, so a leading `---` scene break hides no heading (front-matter F1 to F6; chapter-title T8 to T12).
- **Chapter chips.** Pills 44 px tall, with the number and the title spaced apart (studio-tablet).

The rework supersedes these Decisions lines: the phone sheet's Escape is handled at the document, not on the aside (D11 in the plan, now D24); the title rule is the lexer's heading (the Decisions line on chapter titles).

The front matter's `unblocks: [SHL-27]` names a unit whose file is on the sibling branch `unit/SHL-27`, not in this branch's `units/` folder.
