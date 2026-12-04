# tuatmcc.com

MCC のホームページ.

## Setup

Clone repo and install pnpm and Node.js. The pnpm version is pinned in `.tool-versions`, and the Node.js version is written to `.node-version` by the devShell.

With `mise`:

```sh
mise trust
mise install
```

With Nix:

```sh
direnv allow # or: nix develop
```

## Development

- Launch the development server

```sh
pnpm dev
```

- Build the project

```sh
pnpm run build
```

- Run lint

```sh
pnpm lint
```

- Run format

```sh
pnpm format
```

- Run type checks

```sh
pnpm typecheck
```

- Run tests

```sh
pnpm run test
```
