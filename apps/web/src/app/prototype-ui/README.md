# PROTOTYPE: UI shell variants (throwaway)

Question: which app shell and writing workspace makes Scriba most intuitive?

Run `npm run dev`, then add `?variant=` to any URL, for example
`http://localhost:4200/projects/<id>/manuscript?variant=A`.

| Key       | Name     | Idea                                                                                  |
| --------- | -------- | ------------------------------------------------------------------------------------- |
| `current` | Today    | The shipped UI, for comparison                                                        |
| `A`       | Studio   | Grouped sidebar, plain-language names, setup nudges                                   |
| `B`       | Desk     | A home dashboard and Plan / Write / Publish stages, no sidebar                        |
| `C`       | Page     | The manuscript is the screen; assistant docked, Ctrl+K to go                          |
| `D`       | Combined | B's home as a guide, C's quiet writing view and palette, A's setup menu behind a gear |

Arrows (buttons or ← → keys) cycle variants. Dev builds only; without `?variant=` nothing changes.
Reads are real. The prototype writes nothing: the assistant box in C is a stub.
The real pages are hosted unchanged inside each shell, with a loose restyle from `prototype.css.ts`.

Verdict (owner, 2026-12-03): **D wins**, with its guided setup screens ("That looks great!"). It
combines B's home ("what to do next"), C's quiet writing view with the search palette, and A's setup
menu behind a gear at the top left. The owner reviews on a phone. Open question: whether phones should
be able to edit text (today they cannot).

Setup in D (`setup-d.ts`): guided screens with hints. Reads and "Test connection" are real; saves are
stubs, and "Show the full form" opens the shipped page underneath.
