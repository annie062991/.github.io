// src/App.jsx
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { MiniCup, PearlCup } from "./Cup";
import { hashShopColor } from "./palette";
import { fullShopName, matches } from "./shops";
import SyncBar from "./SyncBar";
import { getSnapshot, markChanged, subscribe } from "./sync";
import {
  loadDay,
  saveDay,
  deleteDay,
  buildYearStats,
  topShops,
  topCombos,
  mostUsed,
  loadAllDocs,
  lastPrice,
} from "./storage";

const SUGAR_OPTIONS = ["無糖", "一分", "微糖", "半糖", "少糖", "全糖", "固定"];
const ICE_OPTIONS = ["去冰", "微冰", "少冰", "正常", "常溫", "熱", "固定"];

const FAVOR_SHOPS = ["麻古茶坊", "清心福全", "茶湯會", "八曜和茶", "自己來", "一沐日"];
const FAVOR_ITEMS = ["梅子綠茶", "優多綠茶", "鐵觀音奶茶", "牧場黑烏龍 乳茶"];

const CHIP_COUNT = 5; // 常用店家、品項各顯示幾個

const TABS = [
  { key: "form", label: "記一杯", title: "對戰記錄" },
  { key: "calendar", label: "月曆", title: "奶茶怪出戰紀錄" },
  { key: "insights", label: "分析", title: "戰況分析" },
];

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

const emptyRow = () => ({
  shop: "",
  item: "",
  price: "",
  sugar: "微糖",
  ice: "微冰",
  isEco: false,
  isGift: false,
});

function isRowFilled(r) {
  if (!r || typeof r !== "object") return false;
  const shop = (r.shop || "").trim();
  const item = (r.item || "").trim();
  const price = String(r.price ?? "").trim();
  // 只要有填任一欄（或勾選請客/環保杯）就算一杯
  return Boolean(shop || item || price || r.isEco || r.isGift);
}

// ===== 日期工具 =====
function toDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}
const todayStr = () => toDateStr(new Date());
function parseDate(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function shiftDate(s, days) {
  const d = parseDate(s);
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}
const weekdayOf = (s) => `週${WEEKDAYS[(parseDate(s).getDay() + 6) % 7]}`;

// ===== 計算實付金額 =====
function calcFinalPrice(row) {
  const p = Number(row?.price) || 0;
  if (row?.isGift) return 0;
  if (row?.isEco) return Math.max(0, p - 5);
  return p;
}
const sumSpend = (rows) => rows.reduce((acc, r) => acc + calcFinalPrice(r), 0);
const shopColor = (shop) => hashShopColor(shop).barStyle.backgroundColor;
const taste = (x) => [x.sugar, x.ice].filter(Boolean).join("・");

// 同一天一模一樣的飲料合併顯示，idxs 是它們在 rows 裡的位置
function groupRows(rows) {
  const groups = new Map();
  rows.forEach((row, i) => {
    const key = JSON.stringify([row.shop, row.item, row.sugar, row.ice, row.price, row.isEco, row.isGift]);
    if (!groups.has(key)) groups.set(key, { key, row, idxs: [] });
    groups.get(key).idxs.push(i);
  });
  return [...groups.values()];
}

// ===== 小元件 =====
const CARD = "bg-milk-light rounded-3xl shadow-[0_2px_16px_rgba(110,69,40,0.08)]";

function Card({ className = "", children }) {
  return <section className={`${CARD} p-5 sm:p-7 ${className}`}>{children}</section>;
}

function Chip({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={[
        "shrink-0 h-10 px-4 rounded-full text-sm transition-colors",
        active ? "bg-tea text-white font-semibold" : "bg-milk text-tea-deep hover:bg-milk-line",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function ChipRow({ children }) {
  return (
    <div className="no-scrollbar -mx-5 sm:mx-0 px-5 sm:px-0 flex sm:flex-wrap gap-2 overflow-x-auto">{children}</div>
  );
}

function Field({ label, children }) {
  return (
    <div className="min-w-0 space-y-2.5">
      <p className="text-sm font-semibold text-tea-mute">{label}</p>
      {children}
    </div>
  );
}

function Stepper({ onPrev, onNext, prevLabel, nextLabel, children }) {
  const btn =
    "h-11 w-11 shrink-0 rounded-full bg-milk-light text-tea text-xl shadow-sm active:scale-95 transition-transform";
  return (
    <div className="flex items-center justify-between gap-3">
      <button onClick={onPrev} aria-label={prevLabel} className={btn}>
        ‹
      </button>
      <div className="min-w-0 text-center">{children}</div>
      <button onClick={onNext} aria-label={nextLabel} className={btn}>
        ›
      </button>
    </div>
  );
}

function Ranking({ title, list, unit, render }) {
  const max = list[0]?.count || 1;
  return (
    <div className="min-w-0">
      <h3 className="text-sm font-semibold text-tea-mute mb-3">{title}</h3>
      {list.length ? (
        <ol className="space-y-3.5">
          {list.map((x, i) => (
            <li key={i}>
              <div className="flex items-baseline justify-between gap-3">
                {render(x)}
                <span className="shrink-0 font-round text-tea tabular-nums">
                  {x.count} {unit}
                </span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-milk overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${(x.count / max) * 100}%`, backgroundColor: shopColor(x.shop) }}
                />
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-tea-mute">還沒有紀錄</p>
      )}
    </div>
  );
}

const renderShop = (x) => <span className="min-w-0 truncate font-semibold">{x.shop}</span>;
const renderCombo = (x) => (
  <span className="min-w-0">
    <span className="font-semibold">{x.item || "（未填品項）"}</span>
    <span className="block text-xs text-tea-mute">{[x.shop, taste(x)].filter(Boolean).join("・")}</span>
  </span>
);

function Stat({ label, value, unit }) {
  return (
    <div>
      <p className="text-sm text-tea-mute">{label}</p>
      <p className="font-round text-3xl mt-0.5 tabular-nums">
        {value}
        {unit && <span className="text-sm text-tea-mute ml-1">{unit}</span>}
      </p>
    </div>
  );
}

function TabButtons({ tab, setTab, mobile }) {
  return TABS.map((t) => (
    <button
      key={t.key}
      onClick={() => setTab(t.key)}
      aria-current={tab === t.key ? "page" : undefined}
      className={[
        "h-11 px-5 rounded-full text-sm transition-colors",
        mobile ? "flex-1" : "",
        tab === t.key ? "bg-tea text-white font-semibold" : "text-tea-deep hover:bg-milk",
      ].join(" ")}
    >
      {t.label}
    </button>
  ));
}

function CupCounter({ name, count, onMinus, onPlus }) {
  const btn = "h-10 w-9 text-lg text-tea active:scale-90 transition-transform";
  return (
    <div className="shrink-0 flex items-center rounded-full bg-milk">
      <button onClick={onMinus} aria-label={`${name} 少一杯`} className={btn}>
        −
      </button>
      <span className="min-w-[14px] text-center font-round tabular-nums">{count}</span>
      <button onClick={onPlus} aria-label={`${name} 多一杯`} className={btn}>
        ＋
      </button>
    </div>
  );
}

// 打字時列出符合的名稱；還沒打、已經選好或沒有符合的，就列最常點的
function pickChips(names, typed) {
  const t = typed.trim();
  const hits = t && !names.includes(t) ? names.filter((n) => matches(n, t)) : [];
  return (hits.length ? hits : names).slice(0, CHIP_COUNT);
}

// ===== 一杯飲料的表單 =====
function DrinkCard({ row: r, idx, update, remove, history, shopNames, itemNames }) {
  const shop = fullShopName(r.shop);
  const shopItems = useMemo(() => mostUsed(history.map((d) => ({ ...d, rows: d.rows.filter((x) => x.shop === shop) })), "item"), [history, shop]);
  // 先找這家店點過的品項；打的字在這家店找不到，再找全部的
  const typedItem = r.item.trim();
  const inShop = shopItems.length && (!typedItem || shopItems.some((n) => matches(n, typedItem)));
  const shopChips = pickChips(shopNames, r.shop);
  const itemChips = pickChips(inShop ? shopItems : itemNames, r.item);

  // 選品項時帶入上次的金額；自己打過的金額不動
  const pickItem = (item) => {
    const untouched = !r.price || r.price === lastPrice(history, shop, r.item);
    update({ item, ...(untouched && { price: lastPrice(history, shop, item) }) });
  };
  const input =
    "w-full h-12 px-4 rounded-2xl bg-milk text-base placeholder:text-tea-mute/60 border border-transparent focus:border-tea outline-none";
  return (
    <Card className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <MiniCup color={r.shop ? shopColor(r.shop) : "#E8D9C6"} className="h-8" />
          <h2 className="font-round text-lg">第 {idx + 1} 杯</h2>
        </div>
        <button onClick={remove} title="刪除" className="h-10 px-3 rounded-full text-sm text-red-700 hover:bg-red-50">
          刪除
        </button>
      </div>

      <Field label="店家">
        <input
          value={r.shop}
          aria-label="店家"
          onChange={(e) => update({ shop: e.target.value })}
          onFocus={(e) => e.target.select()}
          placeholder="打一兩個字就會列出來"
          className={input}
        />
        <ChipRow>
          {shopChips.map((s) => (
            <Chip key={s} active={r.shop === s} onClick={() => update({ shop: s })}>
              {s}
            </Chip>
          ))}
        </ChipRow>
      </Field>

      <Field label="品項">
        <input
          value={r.item}
          aria-label="品項"
          onChange={(e) => update({ item: e.target.value })}
          placeholder="打一兩個字就會列出來"
          className={input}
        />
        <ChipRow>
          {itemChips.map((s) => (
            <Chip key={s} active={r.item === s} onClick={() => pickItem(s)}>
              {s}
            </Chip>
          ))}
        </ChipRow>
      </Field>

      <div className="grid sm:grid-cols-2 gap-6">
        <Field label="甜度">
          <ChipRow>
            {SUGAR_OPTIONS.map((s) => (
              <Chip key={s} active={r.sugar === s} onClick={() => update({ sugar: s })}>
                {s}
              </Chip>
            ))}
          </ChipRow>
        </Field>
        <Field label="冰塊">
          <ChipRow>
            {ICE_OPTIONS.map((s) => (
              <Chip key={s} active={r.ice === s} onClick={() => update({ ice: s })}>
                {s}
              </Chip>
            ))}
          </ChipRow>
        </Field>
      </div>

      <Field label="金額">
        <div className="flex items-center gap-4">
          <div className="relative flex-1">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-tea-mute">$</span>
            <input
              inputMode="numeric"
              aria-label="金額"
              value={r.price}
              onChange={(e) => update({ price: e.target.value.replace(/[^\d]/g, "") })}
              placeholder="0"
              className={`${input} !pl-9`}
            />
          </div>
          <p className="shrink-0 text-sm text-tea-mute">
            實付 <span className="font-round text-2xl text-ink tabular-nums">${calcFinalPrice(r)}</span>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => update({ isGift: !r.isGift })}
            aria-pressed={r.isGift}
            className={[
              "flex-1 h-11 rounded-full text-sm transition-colors",
              r.isGift ? "bg-honey text-white font-semibold" : "bg-honey-soft text-honey",
            ].join(" ")}
          >
            🎁 別人請客
          </button>
        </div>
      </Field>
    </Card>
  );
}

// ===== 月曆的一天 =====
function DayCell({ day, rows, isToday, onClick }) {
  const n = rows.length;
  const show = rows.slice(0, n > 4 ? 3 : 4);
  return (
    <button
      onClick={onClick}
      aria-label={`${day} 日，${n} 杯`}
      className={[
        "min-w-0 h-[76px] sm:h-28 p-1 sm:p-2 rounded-xl sm:rounded-2xl",
        "flex flex-col items-center sm:items-start transition-colors",
        n ? "bg-milk hover:bg-milk-line" : "hover:bg-milk/60",
      ].join(" ")}
    >
      <span
        className={[
          "font-round text-xs sm:text-sm h-5 sm:h-6 min-w-[20px] sm:min-w-[24px] px-1 rounded-full",
          "flex items-center justify-center tabular-nums",
          isToday ? "bg-tea text-white" : n ? "text-ink" : "text-tea-mute",
        ].join(" ")}
      >
        {day}
      </span>
      {n > 0 && (
        <>
          <span
            className={[
              "mt-0.5 sm:mt-1 grid justify-items-center items-center gap-x-0.5 sm:flex sm:gap-1",
              n > 1 ? "grid-cols-2" : "grid-cols-1",
            ].join(" ")}
          >
            {show.map((r, i) => (
              <MiniCup key={i} color={shopColor(r.shop)} className={n > 1 ? "h-[21px] sm:h-7" : "h-8"} />
            ))}
            {n > 4 && <span className="text-[10px] sm:text-xs font-semibold text-tea">+{n - 3}</span>}
          </span>
          <span className="hidden sm:block w-full mt-auto truncate text-left text-xs text-tea-deep">
            {[...new Set(rows.map((r) => r.shop).filter(Boolean))].join("、")}
          </span>
        </>
      )}
    </button>
  );
}

export default function App() {
  const [tab, setTab] = useState("form");
  const [savedRev, setSavedRev] = useState(0);
  const { rev: cloudRev } = useSyncExternalStore(subscribe, getSnapshot);
  const storageRev = `${savedRev}-${cloudRev}`; // 本機存檔或雲端更新都要重算

  const [dateStr, setDateStr] = useState(() => todayStr());
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 1..12
  const [rows, setRows] = useState([emptyRow()]);
  const [undo, setUndo] = useState(null); // { dateStr, rows, text }

  // 最後一次載入或存檔時的表單內容，用來判斷有沒有還沒存的修改
  const cleanRef = useRef({ dateStr: "", json: "" });
  const hasUnsaved = () => cleanRef.current.json !== JSON.stringify(rows);

  // 讀當天資料（如果有）；雲端有更新時也重讀，但不蓋掉正在輸入的內容
  useEffect(() => {
    if (cleanRef.current.dateStr === dateStr && hasUnsaved()) return;
    const doc = loadDay(dateStr);
    const next = doc?.rows?.length
      ? doc.rows.map((r) => ({ ...r, price: String(r.price ?? "") }))
      : [emptyRow()];
    cleanRef.current = { dateStr, json: JSON.stringify(next) };
    setRows(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateStr, cloudRev]);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [undo]);

  // 換日期前，提醒還沒存檔的內容；回傳有沒有換成功
  const goDate = (ds) => {
    if (!ds || ds === dateStr) return true;
    if (hasUnsaved() && !window.confirm("這天還沒存檔，要放棄修改嗎？")) return false;
    setDateStr(ds);
    return true;
  };

  const filled = rows.filter(isRowFilled);
  const updateRow = (idx, patch) => setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  const addRow = () => setRows((prev) => [...prev, emptyRow()]);
  const removeRow = (idx) =>
    setRows((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      return next.length ? next : [emptyRow()];
    });

  const storeDay = (ds, dayRows) => {
    if (dayRows.length === 0) deleteDay(ds); // 清空就直接刪除那天紀錄
    else saveDay(ds, dayRows);
    markChanged(ds);
    setSavedRev((v) => v + 1); // 讓月曆、分析立刻更新
  };

  // 存檔後直接回到那個月的月曆
  const save = () => {
    const before = loadDay(dateStr)?.rows || [];
    const toSave = filled.map((r) => ({ ...r, shop: fullShopName(r.shop), item: r.item.trim() })); // 簡稱換成全名
    const next = toSave.length ? toSave : [emptyRow()];
    cleanRef.current = { dateStr, json: JSON.stringify(next) };
    setRows(next);
    storeDay(dateStr, toSave);
    const [y, m, d] = dateStr.split("-").map(Number);
    const text = filled.length ? `${m}/${d} 已存檔，共 ${filled.length} 杯` : `${m}/${d} 的紀錄已清空`;
    setUndo(filled.length || before.length ? { dateStr, rows: before, text } : null);
    setYear(y);
    setMonth(m);
    setTab("calendar");
    window.scrollTo(0, 0);
  };

  // 在月曆清單上直接改某一天，馬上存檔；如果表單正開著同一天也要跟著換
  const applyDay = (ds, dayRows) => {
    if (ds === dateStr) {
      if (hasUnsaved() && !window.confirm("這天在「記一杯」還有沒存檔的修改，要放棄嗎？")) return false;
      const next = dayRows.length ? dayRows : [emptyRow()];
      cleanRef.current = { dateStr, json: JSON.stringify(next) };
      setRows(next);
    }
    storeDay(ds, dayRows);
    return true;
  };
  const editDay = (doc, dayRows, removed) => {
    if (!applyDay(doc.dateStr, dayRows)) return;
    const text = removed && `${Number(doc.dateStr.slice(5, 7))}/${Number(doc.dateStr.slice(8))} ${removed.item || removed.shop} 少一杯`;
    setUndo(removed ? { dateStr: doc.dateStr, rows: doc.rows, text } : null);
  };

  /* eslint-disable react-hooks/exhaustive-deps -- storageRev 變了就要重讀 localStorage */
  const history = useMemo(() => loadAllDocs(), [storageRev]);
  const shopNames = useMemo(() => {
    const used = mostUsed(history, "shop");
    return used.length ? used : FAVOR_SHOPS;
  }, [history]);
  const itemNames = useMemo(() => {
    const used = mostUsed(history, "item");
    return used.length ? used : FAVOR_ITEMS;
  }, [history]);
  const yearStats = useMemo(() => buildYearStats(year), [year, storageRev]);
  /* eslint-enable react-hooks/exhaustive-deps */

  const docs = yearStats.docs;
  const ym = `${year}-${String(month).padStart(2, "0")}`;
  const monthDocs = docs.filter((d) => d.dateStr.startsWith(`${ym}-`) && d.rows.length);
  const monthRows = monthDocs.flatMap((d) => d.rows);
  const rowsByDate = Object.fromEntries(monthDocs.map((d) => [d.dateStr, d.rows]));

  const startWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const shiftMonth = (n) => {
    const d = new Date(year, month - 1 + n, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  };

  return (
    <div className="min-h-screen pb-28 sm:pb-12">
      <header className="sticky top-0 z-40 bg-milk pt-[env(safe-area-inset-top)]">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="min-w-0 sm:w-44">
            <h1 className="font-round text-xl leading-tight truncate">{TABS.find((t) => t.key === tab).title}</h1>
            <SyncBar />
          </div>
          <nav className="hidden sm:flex gap-1 p-1 rounded-full bg-milk-light shadow-sm">
            <TabButtons tab={tab} setTab={setTab} />
          </nav>
          <div className={tab === "form" ? "sm:w-44 text-right" : "hidden sm:block sm:w-44"}>
            {tab === "form" && (
              <button
                onClick={save}
                className="h-11 px-6 rounded-full bg-tea hover:bg-tea-deep text-white font-semibold whitespace-nowrap active:scale-95 transition"
              >
                存檔
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-3 space-y-4">
        {tab === "form" && (
          <>
            <Stepper
              onPrev={() => goDate(shiftDate(dateStr, -1))}
              onNext={() => goDate(shiftDate(dateStr, 1))}
              prevLabel="前一天"
              nextLabel="後一天"
            >
              <label className="relative inline-block cursor-pointer">
                <span className="font-round text-2xl">
                  {Number(dateStr.slice(5, 7))}月{Number(dateStr.slice(8))}日
                  <span className="text-base text-tea-mute ml-2">
                    {dateStr === todayStr() ? "今天" : weekdayOf(dateStr)}
                  </span>
                </span>
                <input
                  type="date"
                  aria-label="選擇日期"
                  value={dateStr}
                  onChange={(e) => goDate(e.target.value)}
                  onClick={(e) => e.currentTarget.showPicker?.()}
                  className="absolute inset-0 w-full opacity-0 cursor-pointer"
                />
              </label>
              <p className="text-sm text-tea-mute">
                {filled.length ? `${filled.length} 杯・$${sumSpend(filled)}` : "這天還沒有紀錄"}
              </p>
            </Stepper>

            {rows.map((r, idx) => (
              <DrinkCard
                key={idx}
                row={r}
                idx={idx}
                update={(patch) => updateRow(idx, patch)}
                remove={() => removeRow(idx)}
                history={history}
                shopNames={shopNames}
                itemNames={itemNames}
              />
            ))}

            <button
              onClick={addRow}
              className="w-full h-14 rounded-3xl border-2 border-dashed border-tea/30 text-tea font-semibold hover:bg-milk-light"
            >
              ＋ 再加一杯
            </button>
          </>
        )}

        {tab === "calendar" && (
          <>
            <Stepper onPrev={() => shiftMonth(-1)} onNext={() => shiftMonth(1)} prevLabel="上個月" nextLabel="下個月">
              <p className="font-round text-2xl">
                {month}月 <span className="text-base text-tea-mute">{year}</span>
              </p>
            </Stepper>

            <Card className="flex items-center justify-center gap-8 sm:gap-14">
              <PearlCup key={ym} count={monthRows.length} className="h-36 sm:h-44 shrink-0" />
              <div className="space-y-4">
                <Stat label="這個月喝了" value={monthRows.length} unit="杯" />
                <Stat label="花了" value={`$${sumSpend(monthRows).toLocaleString()}`} />
              </div>
            </Card>

            <section className={`${CARD} p-2.5 sm:p-5`}>
              <div className="grid grid-cols-7 text-center text-xs text-tea-mute py-2">
                {WEEKDAYS.map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {Array.from({ length: startWeekday }, (_, i) => (
                  <div key={`pad-${i}`} />
                ))}
                {Array.from({ length: daysInMonth }, (_, i) => {
                  const ds = `${ym}-${String(i + 1).padStart(2, "0")}`;
                  return (
                    <DayCell
                      key={ds}
                      day={i + 1}
                      rows={rowsByDate[ds] || []}
                      isToday={ds === todayStr()}
                      onClick={() => goDate(ds) && setTab("form")}
                    />
                  );
                })}
              </div>
            </section>

            {monthDocs.length > 0 && (
              <Card>
                <h2 className="font-round text-lg">這個月喝了什麼</h2>
                <p className="text-sm text-tea-mute mt-1 mb-2">幫別人買的按 − 扣掉；點飲料名稱可以改內容。</p>
                <ul className="divide-y divide-milk-line">
                  {[...monthDocs].reverse().map((d) => (
                    <li key={d.dateStr} className="py-3 flex gap-4">
                      <div className="w-10 shrink-0 text-center">
                        <p className="font-round text-xl leading-tight">{Number(d.dateStr.slice(8))}</p>
                        <p className="text-xs text-tea-mute">{weekdayOf(d.dateStr)}</p>
                      </div>
                      <ul className="flex-1 min-w-0 space-y-2.5">
                        {groupRows(d.rows).map(({ key, row: r, idxs }) => (
                          <li key={key} className="flex items-center gap-3">
                            <MiniCup color={shopColor(r.shop)} className="h-7 shrink-0" />
                            <button
                              onClick={() => goDate(d.dateStr) && setTab("form")}
                              className="flex-1 min-w-0 text-left"
                            >
                              <span className="block font-semibold truncate">{r.item || "（未填品項）"}</span>
                              <span className="block text-xs text-tea-mute">
                                {[r.isGift ? "🎁 請客" : `$${calcFinalPrice(r)}`, r.shop, taste(r)]
                                  .filter(Boolean)
                                  .join("・")}
                              </span>
                            </button>
                            <CupCounter
                              name={r.item || r.shop}
                              count={idxs.length}
                              onMinus={() => editDay(d, d.rows.filter((_, i) => i !== idxs.at(-1)), r)}
                              onPlus={() => editDay(d, d.rows.toSpliced(idxs.at(-1) + 1, 0, { ...r }))}
                            />
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </>
        )}

        {tab === "insights" && (
          <>
            <Stepper
              onPrev={() => setYear((y) => y - 1)}
              onNext={() => setYear((y) => y + 1)}
              prevLabel="前一年"
              nextLabel="後一年"
            >
              <p className="font-round text-2xl">{year} 年</p>
            </Stepper>

            <Card className="grid grid-cols-2 sm:grid-cols-4 gap-5">
              <Stat label="喝了" value={yearStats.totalCups} unit="杯" />
              <Stat label="花了" value={`$${yearStats.totalSpend.toLocaleString()}`} />
              <Stat label="最長連續" value={yearStats.bestStreakDays} unit="天" />
              <Stat label="喝過" value={yearStats.shopDistinct} unit="家店" />
            </Card>

            <Card>
              <h2 className="font-round text-lg mb-5">{year} 年最愛</h2>
              <div className="grid sm:grid-cols-2 gap-8">
                <Ranking title="店家 TOP 5" list={topShops(docs, 5)} unit="杯" render={renderShop} />
                <Ranking title="組合 TOP 5" list={topCombos(docs, 5)} unit="杯" render={renderCombo} />
              </div>
            </Card>

            <Card>
              <h2 className="font-round text-lg mb-5">{month} 月最愛</h2>
              <div className="grid sm:grid-cols-2 gap-8">
                <Ranking title="店家 TOP 3" list={topShops(monthDocs, 3)} unit="杯" render={renderShop} />
                <Ranking title="組合 TOP 3" list={topCombos(monthDocs, 3)} unit="杯" render={renderCombo} />
              </div>
            </Card>
          </>
        )}
      </main>

      {undo && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] sm:bottom-6 z-50 px-4 flex justify-center pointer-events-none"
        >
          <div className="pointer-events-auto max-w-full flex items-center gap-2 pl-5 pr-2 py-1.5 rounded-full bg-ink text-white text-sm shadow-lg">
            <span className="truncate">{undo.text}</span>
            <button
              onClick={() => applyDay(undo.dateStr, undo.rows) && setUndo(null)}
              className="shrink-0 h-9 px-3 rounded-full font-semibold text-[#F3C98F]"
            >
              復原
            </button>
          </div>
        </div>
      )}

      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pointer-events-none">
        <div className="pointer-events-auto flex gap-1 p-1.5 rounded-full bg-milk-light shadow-[0_4px_24px_rgba(59,36,23,0.18)]">
          <TabButtons tab={tab} setTab={setTab} mobile />
        </div>
      </nav>
    </div>
  );
}
