/** What the article editor does on GitHub, with the signed-in person's own token. */
import { z } from "astro/zod";
import { parsePost } from "./frontmatter";
import { parseItem } from "./items";

export const REPO = {
  owner: "tuatmcc",
  name: "hp-md-content",
  branch: "main",
} as const;

const API = "https://api.github.com";
const RAW = `https://raw.githubusercontent.com/${REPO.owner}/${REPO.name}/${REPO.branch}`;
const REPO_PATH = `/repos/${REPO.owner}/${REPO.name}`;

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request(
  token: string,
  path: string,
  init: Readonly<RequestInit> = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("X-GitHub-Api-Version", "2022-11-28");
  const res = await fetch(`${API}${path}`, { ...init, headers });
  if (!res.ok) {
    const reason =
      res.status === 401
        ? "ログインの有効期限が切れました。もう一度ログインしてください。"
        : `GitHub との通信に失敗しました（${String(res.status)}）`;
    throw new GitHubError(reason, res.status);
  }
  return res;
}

const Viewer = z.object({ login: z.string() });
const RepoInfo = z.object({
  permissions: z.object({ push: z.boolean() }).optional(),
});

export async function fetchViewer(
  token: string,
): Promise<{ login: string; canWrite: boolean }> {
  const [user, repo] = await Promise.all([
    request(token, "/user").then(async (r) => Viewer.parse(await r.json())),
    request(token, REPO_PATH).then(async (r) => RepoInfo.parse(await r.json())),
  ]);
  return { login: user.login, canWrite: repo.permissions?.push === true };
}

const Tree = z.object({
  tree: z.array(z.object({ path: z.string(), type: z.string() })),
});

/** The folders of the content repository the editor works in. */
export type Dir = "posts" | "products" | "booklets";

/** Folder names under one of them in reverse name order (articles start with their date, so that is newest first for them). */
export async function listSlugs(token: string, dir: Dir): Promise<string[]> {
  const pattern = new RegExp(`^${dir}/([^/]+)/index\\.md$`, "u");
  const res = await request(
    token,
    `${REPO_PATH}/git/trees/${REPO.branch}?recursive=1`,
  );
  const { tree } = Tree.parse(await res.json());
  return tree
    .map((entry) => pattern.exec(entry.path)?.[1])
    .filter((slug): slug is string => slug !== undefined)
    .toSorted()
    .toReversed();
}

export async function fetchItemText(
  token: string,
  dir: Dir,
  slug: string,
): Promise<string> {
  const res = await request(
    token,
    `${REPO_PATH}/contents/${dir}/${encodeURIComponent(slug)}/index.md?ref=${REPO.branch}`,
    { headers: { Accept: "application/vnd.github.raw+json" } },
  );
  return res.text();
}

export type PostSummary = {
  title: string;
  /** YYYY-MM-DD, or empty when unknown */
  date: string;
  tags: readonly string[];
  draft: boolean;
};

/** What the list needs from each entry, read from the public copy so it costs no API calls. */
export async function fetchSummary(
  dir: Dir,
  slug: string,
): Promise<PostSummary> {
  const none = { title: "", date: "", tags: [], draft: false };
  try {
    const res = await fetch(
      `${RAW}/${dir}/${encodeURIComponent(slug)}/index.md`,
    );
    if (!res.ok) return none;
    const text = await res.text();
    if (dir === "posts") {
      const { meta } = parsePost(text);
      return {
        title: meta.title,
        date: meta.date,
        tags: meta.tags,
        draft: meta.draft,
      };
    }
    const { values } = parseItem(text, dir);
    return {
      title: values.text.title ?? "",
      date: values.text.date ?? "",
      tags: values.lists.tags ?? [],
      draft: values.flags.draft ?? false,
    };
  } catch {
    return none;
  }
}

/** Where an image that sits next to an entry can be seen before the site shows it. */
export const rawUrl = (dir: Dir, slug: string, file: string): string =>
  `${RAW}/${dir}/${encodeURIComponent(slug)}/${encodeURIComponent(file)}`;

function toBase64(bytes: Readonly<Uint8Array>): string {
  let binary = "";
  const chunk = 0x80_00;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCodePoint(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export type CommitFile = { path: string; contents: string | Uint8Array };

const Commit = z.object({
  data: z
    .object({
      createCommitOnBranch: z.object({
        commit: z.object({ url: z.string() }),
      }),
    })
    .nullable()
    .optional(),
  errors: z.array(z.object({ message: z.string() })).optional(),
});
const Ref = z.object({ object: z.object({ sha: z.string() }) });

/** One commit on the branch holding every file; resolves to the commit's URL. */
export async function commitFiles(
  token: string,
  message: string,
  files: readonly Readonly<CommitFile>[],
  removed: readonly string[] = [],
): Promise<string> {
  const ref = Ref.parse(
    await (
      await request(token, `${REPO_PATH}/git/ref/heads/${REPO.branch}`)
    ).json(),
  );
  const additions = files.map(({ path, contents }) => ({
    path,
    contents: toBase64(
      typeof contents === "string"
        ? new TextEncoder().encode(contents)
        : contents,
    ),
  }));
  const res = await request(token, "/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: `mutation($input: CreateCommitOnBranchInput!) {
        createCommitOnBranch(input: $input) { commit { url } }
      }`,
      variables: {
        input: {
          branch: {
            repositoryNameWithOwner: `${REPO.owner}/${REPO.name}`,
            branchName: REPO.branch,
          },
          message: { headline: message },
          fileChanges: {
            additions,
            deletions: removed.map((path) => ({ path })),
          },
          expectedHeadOid: ref.object.sha,
        },
      },
    }),
  });
  const parsed = Commit.parse(await res.json());
  const url = parsed.data?.createCommitOnBranch.commit.url;
  if (url === undefined) {
    const reason = parsed.errors?.[0]?.message ?? "";
    throw new GitHubError(
      reason.includes("Expected branch to point to")
        ? "ほかの人が先に保存しました。ページを読み込み直してから、もう一度保存してください。"
        : `保存できませんでした。${reason}`,
      409,
    );
  }
  return url;
}
