import { useSyncExternalStore } from "react";
import { getSnapshot, subscribe, sync } from "./sync";

const LABEL = {
  syncing: "同步中…",
  ok: "☁️ 已同步",
  error: "同步失敗，先存在這台裝置・點我重試",
};
const COLOR = { syncing: "text-tea-mute", ok: "text-leaf", error: "text-red-700" };

export default function SyncBar() {
  const { state } = useSyncExternalStore(subscribe, getSnapshot);
  if (state === "off") return null;
  return (
    <button onClick={sync} className={`block text-xs text-left ${COLOR[state]}`}>
      {LABEL[state]}
    </button>
  );
}
