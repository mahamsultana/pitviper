# Pitviper for Rattle & AnTT

Write [Rattle](https://github.com/anthropics/rattle) (`.rt`), a Rust-like language whose functions carry contracts, and AnTT (`.antt`), the proof assistant that checks them.

**This is an unofficial community extension. It is not made by, affiliated with or endorsed by Anthropic, and it is not a fork of Rattle.** Rattle is a research preview that its authors do not maintain and do not take contributions to. Please don't report problems with this extension there.

![An AnTT proof, with what is in scope and what is left to prove in a panel beside it](images/goals.png)

## Works at once, on every system

You need nothing but the extension for these.

**Type symbols by name.** AnTT has no plain spelling for `→`, `λ` or `≡`. Type a backslash and a name, and go on:

![Names such as \to turn into symbols while a proof is typed](images/symbols.gif)

| Type | Get | Type | Get | Type | Get |
|---|---|---|---|---|---|
| `\to` | → | `\nat` | ℕ | `\_1` | ₁ |
| `\lam` | λ | `\::` | ∷ | `\alpha` | α |
| `\==` | ≡ | `\times` | × | `\inst` | ⦃ ⦄ |

There are over 250 symbols. A list opens at the backslash, where Tab takes the marked entry, and hovering over a symbol tells you how to type it.

**Read contracts on hover.** Hover over a call in a `.rt` file to see what the function requires and ensures. You can also jump to its definition. No compiler has to be built.

![The contract of a function, shown over a call to it](images/contract.png)

**And also**

- Highlighting for both languages. The text in a Rattle contract is colored as AnTT, and Toggle Line Comment writes `--` there.
- An outline for both languages
- 37 snippets for shapes from Rattle's own examples. Type `fn`, `req` or `ens`, or press Ctrl+Space.
- Folding, brackets and indentation

## Works with `antt`, in `.antt` files

- **The goals panel.** Put `?` where a proof is missing, and press the checklist button in the editor's title bar. The panel shows what is in scope and what is left to prove at the cursor, and lists the other goals in the file.
- **From goal to goal.** Alt+N goes to the next hole and Alt+P to the one before it (Control+Option+N and P on a Mac), with the hole selected, so that you can type right over it. The status bar counts the goals that are left.
- Errors and warnings as you type
- Types on hover, and go to definition, also into the standard library
- Format document
- Colors that know what each name stands for

## Your first proof in two minutes

1. Run **Rattle: Set Up AnTT** from the Command Palette (Ctrl+Shift+P). It says what it will do before it does it.
2. Run **Rattle: Start Tutorial**. It opens six small proofs with holes to fill in, from "give back what you are given" to a proof by induction. You need to know nothing about proof assistants.

![The tutorial, with the goal at the cursor beside it and the count in the status bar](images/tutorial.png)

How AnTT gets onto your computer depends on the system:

- **Linux (x86-64):** it is downloaded, about 24 MB. The file was built from Anthropic's unchanged source by [a public workflow](https://github.com/mahamsultana/pitviper/blob/main/.github/workflows/antt.yml) on GitHub's servers, and the extension checks that it is the one published there. It is no official build. You can also choose to build it yourself.
- **Windows:** AnTT runs in WSL. Open your folder in a WSL window, install this extension there, and run the command in it. It then downloads the same file.
- **macOS and others:** it is built from source in a terminal that you can watch. It takes 15 to 30 minutes, 9 GB of memory and 3 GB of disk space, and needs git, curl and a C compiler. AnTT's authors have tested it on x86-64 Linux only, so the build may fail.

Everything goes in `~/.pitviper`, so delete that folder to undo it. The tutorial is in `~/pitviper-tutorial`.

If you have an `antt` already, put it on your `PATH` or set `rattle.anttPath`. In a WSL or SSH window, use the **Remote** tab of the settings, since VS Code ignores this setting in your local ones there.

## What it does not do

- **It does not check proofs in `.rt` files**, or show the compiler's errors there.
- **In `.rt` files, names are found by their spelling alone.** If several functions share a name, the hover says so and shows up to three.
- **There is no find references or rename**, since `antt lsp` doesn't offer them.
- Without `antt`, colors sometimes go by convention. A capitalized name is colored as a type, for example.

It was tested against `antt` built from Rattle's commit `3237c14` (17 December 2026), in WSL on x86-64.

## Install

Search for **Pitviper** in the Extensions view, or run `code --install-extension MahamSultana.pitviper`.

To build it from source you need Node.js 22 or newer:

```sh
npm ci
npm run package
code --install-extension pitviper-0.2.0.vsix
```

For a WSL window, run the last command in a WSL terminal.

Found a problem? [Open an issue](https://github.com/mahamsultana/pitviper/issues).

## Settings

| Setting | Default | Meaning |
|---|---|---|
| `rattle.anttPath` | `antt` | The `antt` program: a name on `PATH`, or a path. `~` is your home folder, and a relative path starts at the first workspace folder. Ignored if set by a workspace you don't trust. |
| `rattle.enableLsp` | `true` | Whether to start `antt lsp` when you open an `.antt` file. |
| `rattle.symbolInput` | `true` | Whether `\to` gives `→`, and whether hovering tells how a symbol is typed. |

## Commands

| Command | What it does |
|---|---|
| Rattle: Start Tutorial | Opens six small proofs to fill in. |
| Rattle: Show Goals | Opens the goals panel. |
| Rattle: Go to Next Goal, Go to Previous Goal | Selects the next hole, or the one before it. |
| Rattle: Set Up AnTT | Downloads or builds `antt`, and sets `rattle.anttPath` to it. |
| Rattle: Restart Language Server | Starts `antt lsp` again, for instance after you rebuilt it. |
| Rattle: Show Output | Shows the log of the client and the server. |

## Development

Open the folder in VS Code and press F5 to run the extension on the samples.

```sh
npm run build   # type-check and bundle
npm test        # unit tests, then integration tests in a real VS Code
```

The integration tests download a VS Code the first time. To use one that you have, set `VSCODE_PATH` to its executable. `NOTES.md` says where each word and rule of the grammars comes from, and which are guesses.

## License

MIT. Rattle itself is under the Apache License 2.0, copyright Anthropic PBC. The source folder of this extension holds some of Rattle's files as test samples, under that license. The packaged extension doesn't contain them. The licenses of the libraries it does contain are in `dist/THIRD_PARTY_NOTICES.txt`.
