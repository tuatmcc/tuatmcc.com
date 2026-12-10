/**
 * Second half of the GitHub sign-in used by the article editor at /admin:
 * trade GitHub's one-time code for a token and give it to the editor window.
 */
export const prerender = false;

import { GITHUB_OAUTH_ID, GITHUB_OAUTH_SECRET } from "astro:env/server";
import type { APIRoute } from "astro";
import { z } from "astro/zod";
import { popupPage, STATE_COOKIE } from "../../libs/cmsAuth";
import type { PopupResult } from "../../libs/cmsAuth";

const GitHubReply = z.object({
  access_token: z.string().optional(),
  error_description: z.string().optional(),
});

const page = (origin: string, result: PopupResult) =>
  new Response(popupPage(origin, result), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      // this page holds the token: never framed, never leaks a referrer
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": "frame-ancestors 'none'",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });

export const GET: APIRoute = async ({ url, cookies }) => {
  const origin = url.origin;
  if (
    GITHUB_OAUTH_ID === undefined ||
    GITHUB_OAUTH_ID === "" ||
    GITHUB_OAUTH_SECRET === undefined ||
    GITHUB_OAUTH_SECRET === ""
  ) {
    return page(origin, { error: "sign-in is not set up" });
  }

  const expected = cookies.get(STATE_COOKIE)?.value;
  cookies.delete(STATE_COOKIE, { path: "/api" });
  const code = url.searchParams.get("code");
  if (
    code === null ||
    code === "" ||
    expected === undefined ||
    url.searchParams.get("state") !== expected
  ) {
    return page(origin, { error: "the sign-in request did not match" });
  }

  try {
    const res = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: GITHUB_OAUTH_ID,
        client_secret: GITHUB_OAUTH_SECRET,
        code,
      }),
    });
    const parsed = GitHubReply.safeParse(await res.json());
    const reply = parsed.success ? parsed.data : {};
    if (reply.access_token === undefined || reply.access_token === "") {
      return page(origin, { error: reply.error_description ?? "no token" });
    }
    return page(origin, { token: reply.access_token });
  } catch {
    return page(origin, { error: "could not reach GitHub" });
  }
};
