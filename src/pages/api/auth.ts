/**
 * First half of the GitHub sign-in used by the article editor at /admin.
 * Sveltia CMS opens this in a popup; we send the browser on to GitHub.
 */
export const prerender = false;

import { GITHUB_OAUTH_ID } from "astro:env/server";
import type { APIRoute } from "astro";
import { STATE_COOKIE } from "../../libs/cmsAuth";

export const GET: APIRoute = ({ cookies }) => {
  if (GITHUB_OAUTH_ID === undefined || GITHUB_OAUTH_ID === "") {
    return new Response("The article editor sign-in is not set up.", {
      status: 503,
    });
  }

  // Ties the callback to this browser, so a forged callback is turned away.
  const state = crypto.randomUUID();
  cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: !import.meta.env.DEV,
    sameSite: "lax",
    path: "/api",
    maxAge: 600,
  });

  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", GITHUB_OAUTH_ID);
  // The article repository is public, so write access to public repositories is enough.
  url.searchParams.set("scope", "public_repo");
  url.searchParams.set("state", state);

  return new Response(null, {
    status: 302,
    headers: { Location: url.toString(), "Cache-Control": "no-store" },
  });
};
