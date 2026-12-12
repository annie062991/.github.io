// src/sync.js
// 雲端同步：localStorage 當本機快取，/api/days 是手機和電腦共用的資料。
// 還沒傳上去的日期記在 DIRTY_KEY，連不上時先留在這台裝置，下次再補傳。
import { KEY_PREFIX, loadDay, saveDay, deleteDay, listDays } from "./storage";

const PASS_KEY = "tea-archive-pro::pass";
const DIRTY_KEY = "tea-archive-pro::dirty";

// GitHub Pages 沒有 API，只有部署在 Vercel（根路徑）時才同步
export const CLOUD = import.meta.env.BASE_URL === "/";

let state = CLOUD ? "syncing" : "off"; // off | syncing | ok | need-pass | wrong-pass | error
let rev = 0; // 每次從雲端套用資料就 +1
let snapshot = { state, rev };
const listeners = new Set();

function emit(next) {
  state = next;
  snapshot = { state, rev };
  listeners.forEach((fn) => fn());
}
export const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const getSnapshot = () => snapshot;

function getDirty() {
  try {
    return new Set(JSON.parse(localStorage.getItem(DIRTY_KEY)) || []);
  } catch {
    return new Set();
  }
}
const setDirty = (set) => localStorage.setItem(DIRTY_KEY, JSON.stringify([...set]));
const raw = (d) => localStorage.getItem(KEY_PREFIX + d);

async function api(method, body) {
  const r = await fetch("/api/days", {
    method,
    cache: "no-store",
    headers: {
      "content-type": "application/json",
      "x-tea-key": encodeURIComponent(localStorage.getItem(PASS_KEY) || ""),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) {
    localStorage.removeItem(PASS_KEY);
    throw new Error("wrong-pass");
  }
  if (!r.ok) throw new Error("error");
  return r.json();
}

async function pushDirty() {
  const sent = [...getDirty()].map((d) => [d, raw(d)]);
  if (!sent.length) return;
  const days = Object.fromEntries(sent.map(([d]) => [d, loadDay(d)?.rows ?? null]));
  await api("PUT", { days });
  // 傳送途中又改過的日期要留著，下次再傳
  const left = getDirty();
  for (const [d, before] of sent) if (raw(d) === before) left.delete(d);
  setDirty(left);
}

async function run() {
  if (!localStorage.getItem(PASS_KEY)) return emit("need-pass");
  emit("syncing");
  try {
    await pushDirty();
    const { days } = await api("GET");

    // 雲端是空的但這台有資料：當成第一次使用，把本機資料傳上去，不要清掉本機
    if (!Object.keys(days).length && listDays().length) {
      setDirty(new Set(listDays()));
      await pushDirty();
      return emit("ok");
    }

    const dirty = getDirty();
    for (const [d, rows] of Object.entries(days)) {
      if (!dirty.has(d)) saveDay(d, rows);
    }
    for (const d of listDays()) {
      if (!(d in days) && !dirty.has(d)) deleteDay(d);
    }
    rev += 1;
    emit("ok");
  } catch (e) {
    emit(e.message === "wrong-pass" ? "wrong-pass" : "error");
  }
}

// 一次只跑一個同步，避免舊的回應蓋掉新的存檔
let queue = Promise.resolve();
export function sync() {
  if (!CLOUD) return queue;
  queue = queue.then(run);
  return queue;
}

export function markChanged(dateStr) {
  if (!CLOUD) return;
  setDirty(getDirty().add(dateStr));
  sync();
}

export function login(pass) {
  localStorage.setItem(PASS_KEY, pass);
  return sync();
}

if (CLOUD) {
  sync();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && localStorage.getItem(PASS_KEY)) sync();
  });
  window.addEventListener("online", sync);
}
