# tuatmcc.com

## 概要

MCC のホームページ.

- [Astro](https://astro.build/)
- [Bun](https://bun.sh/)
- [Cloudflare Workers](https://developers.cloudflare.com/workers/).

## ロードマップ

- [x] マークダウン記事 (→ [コンテンツ専用リポジトリ](https://github.com/tuatmcc/hp-md-content))
- [x] 旧サイトからのリダイレクト
- [x] 部内講習資料
- [ ] CMS

## Setup

Clone repo and install bun and Node.js. The Bun version is pinned in `.tool-versions`, and the Node.js version is written to `.node-version` by the devShell.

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
bun dev
```

- Build the project

```sh
bun run build
```

- Run format

```sh
bun format
```

- Run type checks

```sh
bun typecheck
```

- Run tests

```sh
bun run test
```
