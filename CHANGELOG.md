# Changelog

## 0.2.0

- "Set Up AnTT" downloads a built AnTT on x86-64 Linux, and on Windows through WSL. Before, everyone had to build it, which takes 15 to 30 minutes. You can still choose to.
- "Start Tutorial" opens six small proofs to fill in.
- Alt+N and Alt+P go to the next and the previous goal, and the status bar counts the goals that are left.
- "Set Up AnTT" starts the language server again when the new `antt` is at the same place as before.

## 0.1.1

- In `.antt` files, Enter makes a new line and no longer takes a suggestion. Before, a line that ended in a name such as `p` could turn into a snippet. Tab takes a suggestion.
- `.antt` and `.rt` files have icons of their own. Some icon themes put theirs on `.rt` files instead.
- The list of symbols shows each symbol right behind its name.
- "Set Up AnTT" builds with half of the processor's cores and at a low priority.
- Screenshots, and links to the source code.

## 0.1.0

First version:

- Highlighting, editing rules, snippets and an outline for Rattle and AnTT
- Symbols typed by name, such as `\to` for `→`
- Contracts on hover, and go to definition, in `.rt` files
- A client for `antt lsp`, and a goals panel
- A command that builds `antt`
