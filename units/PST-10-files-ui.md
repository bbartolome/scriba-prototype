---
id: PST-10
title: Files UI — tree, Markdown preview, editor with direct save and stale-base warning
module: project-store
phase: phase:files
milestone: M1 (editing at M3 when Shell phase:editor lands)
blocked_by: [PST-06, "Frontend shell phase:core (SHL-09)", "Frontend shell Markdown preview (SHL-11)"]
parallel_with: [PST-07, PST-08, PST-09]
unblocks: [PST-12, PST-14, PST-21, PST-34]
---

# PST-10 — Files UI

## Decisions
- Route `/projects/:projectId/files` (project-scoped, minimum class `phone`); `?path=` opens a file (Graph runner links here).
- A tree of the active project (dot-entries hidden).
- Opening a file: on desktop and tablet, the Shell's CodeMirror 6 editor with **direct save** through the file API `write` carrying `baseHash` (the `hash` from the last read or successful save); `PROJECT_WRITE_CONFLICT` shows the stale-base warning. **Until Shell `phase:editor` lands, files open read-only in the Shell's Markdown preview**; adopt the editor in a follow-up PR when it lands (not blocking this unit).
- On the `phone` device class the page opens a file in the read-only preview. Revised on 2026-12-03 (owner request): Edit this page, or a `?mode=edit` link, opens it in the editor.
- Refetches on `files-changed` for the active project.
- Draft version history UI is PST-21; the search box is PST-14.

## Acceptance criteria
- [x] Component tests: tree renders from list, `?path=` opens that file, preview renders Markdown, a `files-changed` event refreshes the tree.
- [x] Phone viewport: read-only preview, no editor.
- Moved to PST-34 by revision on 2026-11-15.
