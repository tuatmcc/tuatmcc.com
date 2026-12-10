# 記事の管理画面（CMS）

`https://tuatmcc.com/admin/` で、記事・作品・部誌（`tuatmcc/hp-md-content` の `posts/`・`products/`・`booklets/`）を書いたり直したりできます。上の「記事／作品／部誌」で切り替えます。
保存すると、記事のリポジトリの `main` に直接コミットされ、サイトが作り直されて公開されます。

- 編集できる人は、`hp-md-content` に書き込み権限がある人です（GitHub が判断します）
- 画面は、このリポジトリの `src/components/react/admin/` にある自作のエディタです
- 左に記事の一覧、真ん中に書く欄、右にプレビューが出ます（スマホでは「書く／プレビュー」の切り替え）
- 画像は、貼り付けかドラッグで入れられます。記事と同じフォルダに、1回のコミットで保存されます
- 「Qiita から取り込む」に、Qiita の記事の URL を貼ると、本文と画像の参照を、新しい記事として取り込めます
  - `:::note` は引用に、`` ```ts:ファイル名 `` はサイトのコードブロックの書き方に変えます
  - 画像は Qiita 上のものを、そのまま参照します（記事のフォルダには保存されません）
  - 公開されている記事だけ取り込めます
- 「公開の状態」を「非公開」にして保存したものは、サイトに出ません（あとで「公開する」にして保存すると出ます）
- タグは、すでに使われているものから選べます。新しいタグは、横の欄から足せます
- Ctrl（Mac は Cmd）+ S で保存できます

プレビューは、サイトの表示と少し違います。数式やコードの装飾は、サイト側の仕組みで描くためです。

## しくみ

1. 「GitHub でログイン」を押すと、`/api/auth` から GitHub のログイン画面に移ります
2. ログインすると `/api/callback` が GitHub からトークンを受け取り、管理画面に渡します
   （トークンは、そのブラウザのタブにだけ保存され、閉じると消えます）
3. 管理画面は、そのトークンで GitHub の API を呼び、`hp-md-content` に直接コミットします
4. `hp-md-content` の `main` が更新されると、GitHub Actions が `content-updated` を送り、
   このリポジトリの deploy が走って、サイトが作り直されます

GitHub App を使わずに、個人のアクセストークンでもログインできます。
その場合は、`hp-md-content` だけに、Contents の Read and write を付けた、Fine-grained token を作ってください（Classic token の `repo` は、権限が広すぎます）。

## はじめに一度だけする設定

### 1. GitHub App を作って入れる（組織の管理者）

OAuth App ではなく **GitHub App** にします。ログインした人のトークンが、入れたリポジトリ（`hp-md-content`）の、Contents だけに限られます。
OAuth App の `public_repo` だと、その人の、すべての公開リポジトリに書けるトークンになってしまいます。

組織の Settings → Developer settings → GitHub Apps → New GitHub App

| 項目 | 値 |
| --- | --- |
| Application name | MCC 記事の管理 |
| Homepage URL | `https://tuatmcc.com` |
| Callback URL | `https://tuatmcc.com/api/callback` |
| Expire user authorization tokens | オン（トークンは8時間で切れ、切れたら再ログインになります） |
| Webhook | Active のチェックを外す |
| Repository permissions | Contents: Read and write、Metadata: Read-only |
| Where can this GitHub App be installed? | Only on this account |

作ったあとに、次の2つをします。

- Client ID と、Generate a new client secret で作った Client secret を控えます
- Install App で、組織に入れて、Repository access を「Only select repositories」→ `hp-md-content` だけにします

人は、ログインのときに、この App を許可します。許可しても、書けるのは、その人が元から書き込める `hp-md-content` だけです。

### 2. Worker に秘密の値を入れる

`GITHUB_OAUTH_ID` に Client ID、`GITHUB_OAUTH_SECRET` に Client secret を、`DISCORD_INVITE` などと同じやり方で、
本番の Worker `tuatmcc-com` の Secret として登録します。

登録するまでは、「GitHub でログイン」を押すと、ログインできませんでした、と出ます。
その間も、「アクセストークンでログイン」では使えます。

### 3. 記事のリポジトリに、書き込み権限を付ける

`hp-md-content` の Settings → Collaborators and teams で、組織のメンバー全員の Team（または組織全体）に Write を付けます。

### 4. 保存したらサイトを作り直す仕組み（hp-md-content 側）

`tuatmcc/hp-md-content` に、次のワークフローを `.github/workflows/notify-site.yml` として置きます。

```yaml
name: Rebuild the site
on:
  push:
    branches: [main]
permissions: {}
jobs:
  notify:
    runs-on: ubuntu-latest
    steps:
      - run: >
          gh api repos/tuatmcc/tuatmcc.com/dispatches
          -f event_type=content-updated
        env:
          GH_TOKEN: ${{ secrets.SITE_DISPATCH_TOKEN }}
```

`SITE_DISPATCH_TOKEN` は、`tuatmcc/tuatmcc.com` だけに対して、Contents の Read and write を付けた、
fine-grained personal access token です。
`hp-md-content` の Settings → Secrets and variables → Actions に登録します。

## 作品（Products）

- `products/<ID>/index.md` として保存されます。本文はなく、名前・ひとこと説明・画像・タグ・作った人・リンクを入れます
- 画像は、同じフォルダに保存されます（`image: ./img-….png`）
- 「ホームページにも出す」を入れたものが、ホームページの Products に出ます（3つまで。どれにも入れていなければ、新しい順）
- 1つも公開されていないときは、ホームページに Products の欄は出ません

## 部誌（Booklet）

- `booklets/<ID>/index.md` として保存されます。名前・発行日・紹介文・表紙（必須）・頒布の情報・目次を入れます
- 保存すると、`/booklet/<ID>` のページができ、`/booklet` の一覧にも並びます
- 最初の号（MCC Magazine 2026）は、サイトのコードに直接書いてあるので、ここには出ません

## 記事の書き方の決まり

- 新しい記事を作るときは、「記事ID」（半角の英小文字・数字・ハイフン）を入れてください。
  `posts/<公開日>-<記事ID>/index.md` として保存されます
- 著者は、GitHub のユーザー名です。古い記事の `author` は、保存するときに `authors` にまとめられます
- 画像は 8MB までです

## まだできないこと

- 記事の削除と、記事の名前（URL）の変更
- 講習会（`workshops/`）の編集
- 作品の詳しいページ（今は一覧のカードだけです）
- Note の取り込み
