import { z } from "astro/zod";

const KEY = "mcc-cms-token";
const Payload = z.object({
  token: z.string().optional(),
  message: z.string().optional(),
});

// Kept for this browser tab only: closing the tab signs the person out.
export const loadToken = (): string | null => sessionStorage.getItem(KEY);
export const saveToken = (token: string): void => {
  sessionStorage.setItem(KEY, token);
};
export const clearToken = (): void => {
  sessionStorage.removeItem(KEY);
};

const Message = /^authorization:github:(success|error):([\s\S]*)$/u;

/** Opens GitHub's sign-in in a popup (served by /api/auth) and resolves to the token. */
export function signInWithGitHub(): Promise<string> {
  return new Promise((resolve, reject) => {
    const popup = window.open(
      "/api/auth",
      "mcc-cms-login",
      "width=620,height=720",
    );
    if (popup === null) {
      reject(
        new Error(
          "ポップアップがブロックされました。許可してから、もう一度お試しください。",
        ),
      );
      return;
    }
    const finish = () => {
      removeEventListener("message", onMessage);
      clearInterval(timer);
    };
    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== location.origin || typeof event.data !== "string")
        return;
      if (event.data === "authorizing:github") {
        popup.postMessage("authorizing:github", location.origin);
        return;
      }
      const match = Message.exec(event.data);
      if (match === null) return;
      finish();
      try {
        const payload = Payload.parse(JSON.parse(match[2] ?? ""));
        if (match[1] === "success" && payload.token !== undefined) {
          resolve(payload.token);
          return;
        }
        reject(new Error(payload.message ?? "ログインできませんでした。"));
      } catch {
        reject(new Error("ログインの応答を読み取れませんでした。"));
      }
    };
    const timer = setInterval(() => {
      if (popup.closed) {
        finish();
        reject(new Error("ログインが中断されました。"));
      }
    }, 600);
    addEventListener("message", onMessage);
  });
}
