import { useState, useSyncExternalStore } from "react";
import { getSnapshot, login, subscribe, sync } from "./sync";

const LABEL = {
  syncing: "同步中…",
  ok: "☁️ 已同步",
  error: "同步失敗，先存在這台裝置・點我重試",
  "need-pass": "尚未同步・點我輸入密碼",
  "wrong-pass": "尚未同步・點我輸入密碼",
};

export default function SyncBar() {
  const { state } = useSyncExternalStore(subscribe, getSnapshot);
  const [skipped, setSkipped] = useState(false);
  const [pass, setPass] = useState("");

  if (state === "off") return null;
  const needPass = state === "need-pass" || state === "wrong-pass";

  return (
    <>
      <button
        onClick={() => (needPass ? setSkipped(false) : sync())}
        className={[
          "block text-xs text-left",
          state === "ok" ? "text-leaf" : state === "syncing" ? "text-tea-mute" : "text-red-700",
        ].join(" ")}
      >
        {LABEL[state]}
      </button>

      {needPass && !skipped && (
        <div className="fixed inset-0 z-[60] h-screen bg-ink/40 flex items-center justify-center p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const v = pass.trim();
              if (!v) return;
              setPass("");
              login(v);
            }}
            className="w-full max-w-xs bg-milk-light rounded-3xl shadow-xl p-6"
          >
            <p className="font-round text-xl">手搖飲日記</p>
            <p className="text-sm text-tea-mute mt-1">
              {state === "wrong-pass" ? "密碼不對，請再輸入一次" : "輸入密碼，手機和電腦就會同步"}
            </p>
            <input
              type="password"
              autoComplete="current-password"
              aria-label="密碼"
              autoFocus
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              className="mt-4 w-full h-12 rounded-2xl px-4 text-base bg-milk border border-transparent outline-none focus:border-tea"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSkipped(true)}
                className="h-11 px-4 rounded-full text-tea text-sm"
              >
                先不要
              </button>
              <button type="submit" className="h-11 px-6 rounded-full bg-tea text-white font-semibold text-sm">
                確定
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
