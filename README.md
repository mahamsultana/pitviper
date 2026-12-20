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
- Errors and warnings as you type
- Types on hover, and go to definition, also into the standard library
- Format document
- Colors that know what each name stands for

Run **Rattle: Set Up AnTT** to get `antt`. It says what it will do, and then builds it in a terminal that you can watch.

- **Linux:** it takes 15 to 30 minutes, 9 GB of memory and 3 GB of disk space. Everything goes in `~/.pitviper`, so delete that folder to undo it. You need git, curl and a C compiler.
- **Windows:** AnTT runs in WSL. Open your folder in a WSL window, install this extension there, and run the command in it.
- **macOS:** AnTT's authors have tested it on x86-64 Linux only, so the build may fail.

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
code --install-extension pitviper-0.1.1.vsix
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
| Rattle: Show Goals | Opens the goals panel. |
| Rattle: Set Up AnTT | Builds `antt`, and sets `rattle.anttPath` to it. |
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
