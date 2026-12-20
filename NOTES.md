# Notes on the syntax

Where the grammars' words and rules come from, what they guess, and what they leave out. All paths are in https://github.com/anthropics/rattle at commit `3237c1496bb7566637d2bacf51c67d8c984d4e56`.

The grammars are written in `scripts/grammars.mjs`. `npm run grammars` makes the two JSON files from it.

## Sources

| What | Where it is defined |
|---|---|
| Rattle's 56 keywords | `rattle/compiler/syntax/src/keyword.rt` |
| Rattle's names, numbers, strings, characters, lifetimes, comments | `rattle/compiler/syntax/src/scan.rt` |
| Clause words that are not keywords: `always`, `canceled`, `panics_only_if`, `spec`, `total_if` | `at_clause` in `Lookahead.antt` |
| Contract attributes: `never_panics`, `partial`, `total`, `unconfined` | `Hints.antt` |
| AnTT's words, names, numerals and layout | `antt/docs/elaborator/s2-lexing-layout-mixfix.md`, section 2.1 and appendix A |
| What the language server can do | `antt/crates/antt-lsp/src/server.rs` |

Rattle ships a TextMate grammar for AnTT, `antt/editors/antt.tmLanguage.json`. The one here was written from the specification, but its author had read that file.

## Easy to get wrong

- **Only AnTT has hyphenated names.** A Rattle name is made of letters, digits and `_`, so `a-b` in Rattle is a subtraction. `find-given` is an AnTT name. It can stand in a `.rt` file inside a contract, where the text is AnTT.
- `requires`, `ensures` and `ghost` are keywords of Rattle. The other clause words are ordinary names elsewhere.
- Twelve Rattle keywords are reserved and unused: `abstract become box gen macro override priv try typeof unsized virtual yield`. They are marked as invalid.
- `1.` is a float. `pair.0.1` holds none.
- In AnTT almost everything between spaces is one name: `n+n`, `x=y`, `[]`, `a--b`.

## Guesses

A TextMate grammar sees one line at a time and knows no types. These rules are right in the files we looked at, and can be wrong.

Rattle:

- `always`, `canceled`, `panics_only_if`, `spec` and `total_if` count as clause words only first in a line or after `|`, `)`, `}` or `>`.
- `pin`, `raw`, `safe`, `asm`, `finally`, `level` and `logic` are colored by the words around them.
- In `ghost x: { T } = { v }`, the second part is followed only if its `= {` is on the same line.
- The lists of primitive types and of macro fragments (`ident`, `tt` and so on) hold what occurs in the repository. We found no single definition of either.
- Capitalized names are colored as types, and names in capitals as constants.

AnTT:

- `from`, `instance`, `instances`, `pattern` and `syntax` are names that become words by their place. A constructor called `instance` may be colored wrongly.
- Tactics (`rw`, `simp`, `hlevel` and so on) are ordinary names that a file can redefine. They are always colored as tactics.
- Names are marked as definitions at their signature (`f : T`), and not at their clauses (`f x = …`).
- Holes have the scope `invalid.unimplemented`, so most themes show them in red.
- `.core.antt` files are the format of AnTT's kernel. They end in `.antt`, so they get the same grammar.

Editing:

- A lone `{` moves back one level, since it opens the body after a contract. That fits about 99% of the 42,854 such lines in the repository.
- Enter after `mod name … where` does not indent, because a file's own module has an unindented body. After `mod _ … where` it does.
- `// #region` and `// #endregion` fold, and so do their `--` forms. That is VS Code's convention and not part of either language.

## Left out

- `union`, `static mut` and `asm!`. They are Rust, and we found no sign of them in Rattle.
- AnTT's `syntax ⟦◌⟧` imports and raw bodies. The specification has them, but none of the files we read uses them.
- `only`, `at`, `fits` and `depth` after a tactic. They are colored as names.

## How the grammars are checked

`test/support/referenceLexer.ts` is a second lexer, written from the same sources but sharing no code with the grammars. `npm test` holds the grammars against it on every token of `samples/`.

`npm run sweep -- FOLDER` does that for a whole folder. We ran it on 28,910 `.rt` and `.antt` files of the repository, some 28 million tokens. One token differed, and one file left rules open at its end. Both are in upstream's tests of invalid programs (`contract_words.rt` and `unread_text.rt`).

## The download of AnTT, and the tutorial

- `.github/workflows/antt.yml` is run by hand. It builds AnTT with `resources/setup-antt.sh`, packs it with `scripts/package-antt.sh` and tries it on the tutorial with `scripts/try-antt.sh`. A job of its own then publishes it as a release, since the build runs other people's code and gets no right to write.
- `RELEASE` in `src/antt.ts` has the archive's SHA-256, so the extension takes only the file that was there when it was pinned. For a newer Rattle: change `commit` in `setup-antt.sh`, push, run the workflow, and put the new name and hash in `RELEASE`. A unit test compares the two.
- The package has AnTT's whole `lib`, with links followed, its license and notices, and the licenses of `third_party` and of every crate that cargo downloaded for the build.
- `out/tutorial.js` goes from the download to the finished tutorial in a real VS Code on Linux. It isn't part of `npm test`.
- `0 + n ≡ n` needs a proof in the tutorial and `n + 0 ≡ n` doesn't, since AnTT's `+` goes by its right side.
