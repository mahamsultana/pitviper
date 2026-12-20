- **Linux (x86-64):** the command downloads AnTT, about 24 MB, into `~/.pitviper`. It was built from Anthropic's public source on GitHub's servers, and Pitviper checks that the file is the one published there. It is no official build. If you would rather build it yourself, choose that instead.
- **Windows:** AnTT runs in WSL. The command opens a WSL window, where you run it again.
- **macOS and others:** the command builds AnTT from source. It takes 15 to 30 minutes, 9 GB of memory and 3 GB of disk space. AnTT's authors have not tested it there, so the build may fail.

Already have `antt`? Set `rattle.anttPath` to it.
