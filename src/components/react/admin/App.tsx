import { useCallback, useEffect, useMemo, useState } from "react";
import type { SubmitEvent as FormSubmitEvent } from "react";
import { emptyMeta, parsePost } from "@libs/cms/frontmatter";
import type { PostData } from "@libs/cms/frontmatter";
import {
  fetchPostText,
  fetchTitle,
  fetchViewer,
  GitHubError,
  listPostSlugs,
  REPO,
} from "@libs/cms/github";
import { fetchQiitaArticle, qiitaIdFromUrl } from "@libs/cms/qiita";
import { clearToken, loadToken, saveToken, signInWithGitHub } from "./auth";
import Editor from "./Editor";

type Viewer = Readonly<{ login: string; canWrite: boolean }>;
type Current = Readonly<{
  /** Changes whenever a different article is opened, so the editor starts fresh. */
  key: string;
  slug: string | null;
  initial: PostData;
}>;

const today = () =>
  new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
const message = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

function Login({ onToken }: Readonly<{ onToken: (token: string) => void }>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pat, setPat] = useState("");

  const github = async () => {
    setBusy(true);
    setError("");
    try {
      onToken(await signInWithGitHub());
    } catch (error_) {
      setError(message(error_, "ログインできませんでした。"));
    } finally {
      setBusy(false);
    }
  };
  const withToken = (event: FormSubmitEvent) => {
    event.preventDefault();
    if (pat.trim() !== "") onToken(pat.trim());
  };

  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 p-6">
      <div>
        <h1 className="font-orbitron text-primary text-3xl">MCC</h1>
        <p className="mt-2 text-lg font-bold">記事の管理</p>
        <p className="text-base-content/70 mt-2 text-sm leading-relaxed">
          GitHub で {REPO.owner}{" "}
          の記事リポジトリに書き込める人は、ここから記事を書いたり直したりできます。
        </p>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        disabled={busy}
        onClick={() => void github()}
      >
        {busy ? "ログイン中…" : "GitHub でログイン"}
      </button>
      <p role="alert" className="text-error min-h-5 text-sm">
        {error}
      </p>
      <details className="text-sm">
        <summary className="text-base-content/70 cursor-pointer">
          アクセストークンでログイン
        </summary>
        <form className="mt-3 grid gap-2" onSubmit={withToken}>
          <input
            type="password"
            autoComplete="off"
            className="input input-bordered w-full"
            placeholder="ghp_…（repo の権限があるもの）"
            value={pat}
            onChange={(event) => {
              setPat(event.target.value);
            }}
          />
          <button type="submit" className="btn btn-sm">
            このトークンで入る
          </button>
        </form>
      </details>
    </main>
  );
}

export default function App() {
  const [token, setToken] = useState<string | null>(loadToken);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [slugs, setSlugs] = useState<readonly string[]>([]);
  const [titles, setTitles] = useState<ReadonlyMap<string, string>>(new Map());
  const [current, setCurrent] = useState<Current | null>(null);
  const [dirty, setDirty] = useState(false);
  const [query, setQuery] = useState("");
  const [listOpen, setListOpen] = useState(false);
  const [notice, setNotice] = useState<Readonly<{
    text: string;
    url: string;
  }> | null>(null);
  const [problem, setProblem] = useState("");
  const [importing, setImporting] = useState(false);
  const [importUrl, setImportUrl] = useState("");

  const signOut = useCallback(() => {
    clearToken();
    setToken(null);
    setViewer(null);
    setCurrent(null);
  }, []);

  const onFailure = useCallback(
    (error: unknown) => {
      if (error instanceof GitHubError && error.status === 401) signOut();
      setProblem(message(error, "うまくいきませんでした。"));
    },
    [signOut],
  );

  useEffect(() => {
    if (token === null) return;
    void (async () => {
      try {
        const [who, list] = await Promise.all([
          fetchViewer(token),
          listPostSlugs(token),
        ]);
        setViewer(who);
        setSlugs(list);
        await Promise.all(
          list.map(async (slug) => {
            const title = await fetchTitle(slug);
            setTitles((previous) => new Map(previous).set(slug, title));
          }),
        );
      } catch (error) {
        onFailure(error);
      }
    })();
  }, [token, onFailure]);

  useEffect(() => {
    if (!dirty) return () => {};
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    addEventListener("beforeunload", warn);
    return () => {
      removeEventListener("beforeunload", warn);
    };
  }, [dirty]);

  const leave = () =>
    !dirty || confirm("保存していない変更があります。破棄して移りますか？");

  const open = async (slug: string) => {
    if (token === null || !leave()) return;
    setProblem("");
    setNotice(null);
    try {
      const post = parsePost(await fetchPostText(token, slug));
      setCurrent({ key: slug, slug, initial: post });
      setListOpen(false);
    } catch (error) {
      onFailure(error);
    }
  };

  const startNew = (initial?: PostData) => {
    if (!leave()) return;
    setProblem("");
    setNotice(null);
    setCurrent({
      key: `new-${String(Date.now())}`,
      slug: null,
      initial: initial ?? {
        meta: {
          ...emptyMeta(),
          date: today(),
          authors: viewer ? [viewer.login] : [],
          tags: ["blog"],
        },
        body: "",
      },
    });
    setListOpen(false);
  };

  const importQiita = async (event: FormSubmitEvent) => {
    event.preventDefault();
    const id = qiitaIdFromUrl(importUrl);
    if (id === undefined) {
      setProblem(
        "Qiita の記事の URL（…/items/英数字20文字）を入れてください。",
      );
      return;
    }
    setImporting(true);
    try {
      const article = await fetchQiitaArticle(id);
      startNew({
        meta: {
          ...emptyMeta(),
          title: article.title,
          date: today(),
          authors: viewer ? [viewer.login] : [],
          tags: ["blog"],
        },
        body: article.body,
      });
      setImportUrl("");
    } catch (error) {
      setProblem(message(error, "取り込めませんでした。"));
    } finally {
      setImporting(false);
    }
  };

  const onSaved = async (slug: string, url: string) => {
    if (token === null) return;
    setNotice({
      text: "保存しました。サイトに反映されるまで、数分かかります。",
      url,
    });
    setProblem("");
    try {
      const [text, list] = await Promise.all([
        fetchPostText(token, slug),
        listPostSlugs(token),
      ]);
      const post = parsePost(text);
      setSlugs(list);
      setTitles((previous) => new Map(previous).set(slug, post.meta.title));
      // a new key, so the editor starts again from what is now on GitHub
      setCurrent({ key: `${slug}@${String(Date.now())}`, slug, initial: post });
    } catch (error) {
      onFailure(error);
    }
  };

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return slugs.filter(
      (slug) =>
        needle === "" ||
        `${slug} ${titles.get(slug) ?? ""}`.toLowerCase().includes(needle),
    );
  }, [slugs, titles, query]);
  const taken = useMemo(() => new Set(slugs), [slugs]);

  if (token === null) {
    return (
      <Login
        onToken={(next) => {
          saveToken(next);
          setToken(next);
        }}
      />
    );
  }

  return (
    <div className="flex h-dvh flex-col">
      <header className="border-base-content/15 flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <button
          type="button"
          className="btn btn-sm btn-ghost md:hidden"
          aria-expanded={listOpen}
          onClick={() => {
            setListOpen(!listOpen);
          }}
        >
          記事一覧
        </button>
        <h1 className="font-orbitron text-primary mr-2 text-lg">MCC</h1>
        <span className="text-base-content/70 hidden text-sm sm:inline">
          記事の管理
        </span>
        <form
          className="ml-auto flex items-center gap-1"
          onSubmit={(event) => void importQiita(event)}
        >
          <input
            type="url"
            aria-label="Qiita の記事の URL"
            className="input input-sm input-bordered hidden w-56 lg:block"
            placeholder="Qiita の記事の URL を貼る"
            value={importUrl}
            onChange={(event) => {
              setImportUrl(event.target.value);
            }}
          />
          <button
            type="submit"
            className="btn btn-sm"
            disabled={importing || importUrl.trim() === ""}
          >
            {importing ? "取り込み中…" : "Qiita から取り込む"}
          </button>
        </form>
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => {
            startNew();
          }}
        >
          新しい記事
        </button>
        <span className="text-base-content/70 hidden text-sm sm:inline">
          {viewer?.login}
        </span>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={signOut}
        >
          ログアウト
        </button>
      </header>

      {viewer !== null && !viewer.canWrite ? (
        <p role="alert" className="bg-warning/20 px-4 py-2 text-sm">
          このアカウントは {REPO.name}{" "}
          に書き込めないため、保存できません。組織のメンバーに権限をもらってください。
        </p>
      ) : null}
      {problem === "" ? null : (
        <p role="alert" className="bg-error/15 text-error px-4 py-2 text-sm">
          {problem}
        </p>
      )}
      {notice === null ? null : (
        <output className="bg-success/20 block px-4 py-2 text-sm">
          {notice.text}{" "}
          <a
            className="link"
            href={notice.url}
            target="_blank"
            rel="noreferrer noopener"
          >
            変更を GitHub で見る
          </a>
        </output>
      )}

      <div className="relative flex min-h-0 flex-1">
        <aside
          className={`border-base-content/15 bg-base-100 absolute inset-y-0 left-0 z-10 w-72 max-w-full shrink-0 flex-col border-r md:static md:flex ${listOpen ? "flex" : "hidden"}`}
        >
          <div className="p-3">
            <input
              type="search"
              aria-label="記事をさがす"
              className="input input-sm input-bordered w-full"
              placeholder="記事をさがす"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />
          </div>
          <ul className="min-h-0 flex-1 overflow-auto">
            {shown.map((slug) => (
              <li key={slug}>
                <button
                  type="button"
                  aria-current={current?.slug === slug}
                  className={`hover:bg-base-content/5 block w-full px-3 py-2 text-left text-sm ${current?.slug === slug ? "bg-primary/10 border-primary border-l-2" : ""}`}
                  onClick={() => void open(slug)}
                >
                  <span className="text-base-content/60 block text-xs">
                    {slug.slice(0, 10)}
                  </span>
                  <span className="line-clamp-2">
                    {titles.get(slug) ?? slug}
                  </span>
                </button>
              </li>
            ))}
            {slugs.length === 0 && problem === "" ? (
              <li className="text-base-content/60 p-3 text-sm">読み込み中…</li>
            ) : null}
          </ul>
        </aside>

        <main className="min-w-0 flex-1">
          {current === null ? (
            <div className="text-base-content/60 grid h-full place-items-center p-6 text-center text-sm">
              左の一覧から記事を選ぶか、「新しい記事」を押してください。
            </div>
          ) : (
            <Editor
              key={current.key}
              token={token}
              slug={current.slug}
              initial={current.initial}
              taken={taken}
              onSaved={(slug, url) => void onSaved(slug, url)}
              onDirtyChange={setDirty}
            />
          )}
        </main>
      </div>
    </div>
  );
}
