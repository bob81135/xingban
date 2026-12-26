import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  TrainFront,
  MessageCircle,
  ShieldCheck,
  Settings2,
  LockKeyhole,
  RotateCcw,
  Cloud,
  Database,
  ChevronDown,
  ArrowRight,
  ArrowUp,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  UserRound,
  FileJson,
  WifiOff,
  Armchair,
  CalendarDays,
  MapPin,
  Clock3,
  ShieldX,
  TicketCheck,
  WalletCards,
  FolderLock,
  CheckCheck,
  Info,
  Monitor,
  Server,
  BookOpen,
  NotebookTabs,
  Sparkles,
  LoaderCircle,
  ChevronRight,
} from "lucide-react";
import "./main.css";
const key = crypto.randomUUID();
const root = createRoot(document.getElementById("app")!);
async function api(path: string, method = "GET", data?: any) {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-Companion": key },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const r = await res.json();
  if (!res.ok) throw new Error(r.error || "無法完成操作");
  return r;
}
const greeting = "明天從家附近去高雄，下午三點前要到，照我平常的偏好訂票。";
const sample = "我叫陳小雨，電話 09XX-XXX-000，明天從台北到高雄，15:00 前到。";
const defaultCfg = {
  mode: "offline",
  privacy: "advanced",
  manual: true,
  source: "demo",
};
const pages = ["訂票助理", "個人記憶", "隱私紀錄", "模型設定"];
const icons = [MessageCircle, Database, ShieldCheck, Settings2];
const stages: any = {
  preview: "等待確認",
  ready: "推薦完成",
  blocked: "已攔截",
  ticket: "已出票",
  error: "未完成",
};
const modes: any = { offline: "離線展示", local: "單機模型", lan: "內網模型" };
const money = (n: number) => n.toLocaleString("en-US");
function Mark() {
  return (
    <span className="mark">
      <TrainFront size={24} strokeWidth={2.15} />
    </span>
  );
}
function PanelHead({ icon: Icon, title, children }: any) {
  return (
    <div className="panelhead">
      <div className="row">
        <Icon size={21} />
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  );
}
function Select({ label, value, options, onChange, disabled = false }: any) {
  return (
    <label className="selector">
      <select
        aria-label={label}
        value={value}
        onChange={(ev) => onChange(ev.target.value)}
        disabled={disabled}
      >
        {options.map(([v, t]: any) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  );
}
function Seg({ value, items, act }: any) {
  return (
    <div className="seg">
      {items.map(([v, t]: any) => (
        <button
          key={String(v)}
          aria-pressed={v === value}
          onClick={() => act(v)}
        >
          {t}
        </button>
      ))}
    </div>
  );
}
function Empty({ icon: I, children }: any) {
  return (
    <div className="empty">
      <I size={36} strokeWidth={1.6} />
      {children}
    </div>
  );
}
function Chat({
  run,
  reset,
  edit,
  draft,
  setDraft,
  record,
  busy,
  cfg,
  change,
  go,
}: any) {
  let p = record?.plan;
  return (
    <section className="panel chat">
      <PanelHead title="訂票對話" icon={MessageCircle}>
        <button
          className="icon"
          aria-label="重設訂票"
          title="重設訂票"
          onClick={reset}
        >
          <RotateCcw size={17} />
        </button>
      </PanelHead>
      <div className="column grow">
        <div className="flexbetween">
          <span className="muted mini">資料來源</span>
          <Select
            label="資料來源"
            value={cfg.source}
            options={[
              ["demo", "範例記憶"],
              ["mine", "我的記憶"],
            ]}
            onChange={(v: string) => change({ source: v })}
          />
        </div>
        <div className="assistant">
          <Mark />
          <div>
            <b>行伴</b>
            <p>告訴我出發地、目的地和希望抵達的時間，我會幫你比較車次。</p>
          </div>
        </div>
        {record?.prompt && <div className="query">{record.prompt}</div>}
        {p && (
          <div className="used">
            <div className="flexbetween">
              <b>
                <Database size={15} /> 本次套用
              </b>
              <button className="link" onClick={() => go(1)}>
                管理記憶
                <ChevronRight size={14} />
              </button>
            </div>
            <div className="usedrow">
              <MapPin />
              {p.origin}出發
              <Armchair />
              {p.seat}
              <span>{p.ticket_type}</span>
            </div>
            <div className="usedrow">
              <WalletCards />
              直達可多付 {p.premium} 元{" "}
              <span>{p.once ? "僅此一次" : "預設值"}</span>
            </div>
          </div>
        )}
        {record?.stage === "error" && (
          <div role="alert" className="alert">
            {record.message}
          </div>
        )}
        <div className="spacer"></div>
        <div className="hints">
          <button disabled={busy} onClick={() => run(greeting)}>
            <TrainFront />
            範例訂票
          </button>
          <button disabled={busy} onClick={() => run(sample, true)}>
            <ShieldX />
            模擬漏判
          </button>
          <button
            disabled={busy}
            onClick={() =>
              edit(
                record?.plan
                  ? "這次直達最多多付 50 元"
                  : "明天從台北到高雄，下午三點前到，這次直達最多多付 50 元",
              )
            }
          >
            <WalletCards />
            改價差
          </button>
        </div>
        <form
          className="compose"
          autoComplete="off"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!busy && draft.trim()) run(draft);
          }}
        >
          <textarea
            autoComplete="off"
            spellCheck={false}
            aria-label="輸入訂票需求"
            maxLength={700}
            rows={2}
            placeholder="輸入行程或修改條件…"
            value={draft}
            onChange={(ev) => edit(ev.target.value)}
            onKeyDown={(ev) => {
              if (
                ev.key === "Enter" &&
                !ev.shiftKey &&
                !ev.nativeEvent.isComposing
              ) {
                ev.preventDefault();
                ev.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <div className="flexbetween">
            <span className="muted tiny">
              <LockKeyhole size={13} />
              請只用虛構資料
            </span>
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              className="send"
              aria-label="送出需求"
            >
              <ArrowUp size={19} />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
function Preview({ r, cfg, change, busy, confirm, rerun, dirty }: any) {
  const [open, setOpen] = useState(false);
  const off = cfg.mode === "offline",
    adv = cfg.privacy === "advanced",
    blocked = r?.stage === "blocked",
    done = r?.advice;
  const labels = [
    "姓名",
    "生日",
    "證件",
    "付款資料",
    ...(adv ? ["起訖站", "日期時間"] : []),
    ...(r?.tags || []).filter((v: string) => v !== "地點別名"),
  ];
  return (
    <section className="panel center">
      <PanelHead title="地端隱私檢查" icon={ShieldCheck}>
        <span className={"status " + (blocked ? "danger" : "")}>
          {blocked ? <ShieldX /> : <LockKeyhole />}
          {blocked ? "已攔截" : r?.payload ? "檢查通過" : "地端保護"}
        </span>
      </PanelHead>
      <div className="column grow">
        <div className="optionline">
          <b>保護等級</b>
          <Seg
            value={cfg.privacy}
            items={[
              ["basic", "基本"],
              ["advanced", "進階"],
            ]}
            act={(v: string) => change({ privacy: v })}
          />
        </div>
        <div className="optionline">
          <b>送出方式</b>
          <Seg
            value={cfg.manual}
            items={[
              [true, "人工確認"],
              [false, "自動送出"],
            ]}
            act={(v: boolean) => change({ manual: v })}
          />
        </div>
        <div className="line"></div>
        {r?.tags?.length > 0 && (
          <div className="mini good">地端已辨識　{r.tags.join("、")}</div>
        )}
        <div>
          <div className="sectitle">
            <FolderLock />
            留在地端
          </div>
          <div className="chips">
            {Array.from(new Set(labels)).map((v) => (
              <span key={v}>
                <LockKeyhole />
                {v}
              </span>
            ))}
          </div>
        </div>
        {blocked ? (
          <div className="alert">
            <ShieldX size={25} />
            <h3>已阻止雲端傳送</h3>測試資料含禁止外送的電話欄位。本次雲端呼叫 0
            次，請重新選擇範例訂票。
          </div>
        ) : r?.payload ? (
          <div className="out">
            <div className="flexbetween">
              <div className="sectitle">
                <Cloud />
                {off
                  ? "雲端請求預覽"
                  : r.counts.cloud
                    ? "已送出內容"
                    : "待送雲端"}
              </div>
              <button className="link mono" onClick={() => setOpen(!open)}>
                <FileJson size={15} />
                {open ? "收合" : "JSON"}
                <ChevronDown size={13} />
              </button>
            </div>
            {open ? (
              <pre>{JSON.stringify(r.preview, null, 2)}</pre>
            ) : (
              <>
                {!adv && (
                  <p className="routeinfo">
                    {r.plan.origin} → {r.plan.destination} ·{" "}
                    {r.plan.travel_date} {r.plan.deadline}
                  </p>
                )}
                <table>
                  <thead>
                    <tr>
                      <th>方案</th>
                      <th>抵達差</th>
                      <th>價差</th>
                      <th>轉乘</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.payload.options.map((o: any) => (
                      <tr key={o.id}>
                        <td>
                          <b>{o.id}</b>
                        </td>
                        <td className={o.arrival_delta_min > 0 ? "bad" : ""}>
                          {o.arrival_delta_min > 0
                            ? "晚 "
                            : o.arrival_delta_min < 0
                              ? "早 "
                              : "準時"}
                          {o.arrival_delta_min !== 0 &&
                            Math.abs(o.arrival_delta_min) + " 分"}
                        </td>
                        <td>+{o.extra_twd} 元</td>
                        <td>{o.transfers ? o.transfers + " 次" : "直達"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mini muted wrap">
                  {off ? "模擬回應，資料未送出" : r.destination} ·{" "}
                  {adv ? "隱藏站名與確切時間" : "含站名與確切時間"}
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="muted mini">
            檢查通過後，可查看送給雲端的欄位與完整 JSON。
          </div>
        )}
        <div className="spacer"></div>
        {busy ? (
          <button className="primary" disabled>
            <LoaderCircle className="spin" />
            處理中
          </button>
        ) : blocked ? (
          <button className="outline" onClick={() => rerun(true)}>
            回到正常範例 <ArrowRight />
          </button>
        ) : done ? (
          <div className="pass">
            <CheckCheck />
            已完成檢查 · {off ? "本機模擬" : "雲端回應已核對"}
          </div>
        ) : (
          <button
            className="primary"
            disabled={dirty}
            onClick={r?.stage === "preview" ? confirm : () => rerun(false)}
          >
            {dirty
              ? "請先送出對話"
              : r?.stage !== "preview"
                ? "重新檢查需求"
                : off
                  ? "確認並模擬推理"
                  : "確認送往雲端"}
            <ArrowRight />
          </button>
        )}
      </div>
    </section>
  );
}
function Results({ r, busy, cfg, book, reset }: any) {
  const [sel, setSel] = useState("");
  const p = r?.plan,
    a = r?.advice,
    t = r?.receipt;
  const selected = sel || a?.first;
  const train = t && p.trains.find((v: any) => v.id === t.train);
  return (
    <section className="panel result">
      <PanelHead title="車次建議" icon={TrainFront}>
        <span className="muted mini">
          <Cloud size={15} /> {r?.counts?.cloud || 0} 次呼叫
        </span>
      </PanelHead>
      <div className="column grow" aria-live="polite">
        {!p || r?.stage === "blocked" || r?.stage === "error" ? (
          <Empty icon={r?.stage === "blocked" ? ShieldX : TrainFront}>
            {r?.stage === "blocked"
              ? "外送已攔截，未產生推薦"
              : busy
                ? "正在核對行程…"
                : "等待新的訂票需求"}
          </Empty>
        ) : (
          <>
            <div className="tripline">
              <div>
                <strong>{p.origin}</strong>
                <span className="track">
                  <i />
                  <TrainFront size={19} />
                  <i />
                </span>
                <strong>{p.destination}</strong>
              </div>
              <div className="muted mini">
                <CalendarDays size={15} />
                {p.travel_date.replaceAll("-", " / ")}
                <Clock3 size={15} />
                {p.deadline} 前到
              </div>
            </div>
            {t ? (
              <>
                <div className="boarding">
                  <div className="flexbetween">
                    <b>
                      <TicketCheck size={19} /> 模擬車票
                    </b>
                    <span>{t.number}</span>
                  </div>
                  <h2>
                    {train.depart} → {train.arrive}
                  </h2>
                  <p>
                    行伴 {train.number} 次 · {p.seat} · {p.ticket_type}
                  </p>
                  <div className="line" />
                  <p>
                    {r.masked.person}　{r.masked.card}
                  </p>
                  <h2>NT$ {money(train.price)}</h2>
                  <div className="barcode" />
                  <small>展示用 · 無法搭乘 · 未扣款</small>
                </div>
                <button className="primary" onClick={reset}>
                  開始新行程
                  <ArrowRight />
                </button>
              </>
            ) : (
              <>
                <div className="flexbetween">
                  <b>{a ? "推薦結果" : "本機候選車次"}</b>
                  <span className={"mini " + (a ? "good" : "muted")}>
                    {a
                      ? cfg.mode === "offline"
                        ? "模擬回應"
                        : "模型已回覆"
                      : "等待推理"}
                  </span>
                </div>
                <div className="trains">
                  {p.trains.map((v: any) => {
                    const ok = a && [a.first, a.backup].includes(v.id);
                    return (
                      <button
                        className={
                          "train " +
                          (ok && selected === v.id ? "chosen " : "") +
                          (v.delta > 0 || !v.within ? "late" : "")
                        }
                        key={v.id}
                        disabled={!ok || busy}
                        onClick={() => setSel(v.id)}
                      >
                        <span className="letter">{v.id}</span>
                        <div>
                          <b>
                            {v.depart} <ArrowRight size={14} /> {v.arrive}
                          </b>
                          <small>
                            {v.transfers ? "轉乘 1 次" : "直達"} ·{" "}
                            {!v.within
                              ? "超出預算"
                              : v.delta > 0
                                ? "晚到 " + v.delta + " 分"
                                : v.delta === 0
                                  ? "準時"
                                  : "提早 " + -v.delta + " 分"}
                          </small>
                        </div>
                        <div className="fare">
                          <b>NT$ {money(v.price)}</b>
                          <small>
                            {a?.first === v.id
                              ? "首選"
                              : a?.backup === v.id
                                ? "備選"
                                : v.number + " 次"}
                          </small>
                        </div>
                      </button>
                    );
                  })}
                </div>
                {a ? (
                  <>
                    <div className="reason">
                      <b>
                        <Sparkles size={16} />
                        推薦 {a.first} 方案
                      </b>
                      <p>{a.reason}</p>
                    </div>
                    <div className="mini muted">
                      本機回填　{r.masked.person} · {r.masked.card}
                    </div>
                    <button
                      className="primary"
                      onClick={() => book(selected)}
                      disabled={busy}
                    >
                      確認 {selected} 方案 · 模擬出票
                      <TicketCheck size={17} />
                    </button>
                  </>
                ) : (
                  <div className="tip">
                    <Info size={17} />
                    <p>
                      {cfg.mode === "offline"
                        ? "確認後，將以模擬回應比較票價、抵達時間與轉乘次數。"
                        : "確認送出後，雲端模型將比較各方案。"}{" "}
                      最後由你確認出票。
                    </p>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
function Memory({ status, updated, notify, apply }: any) {
  const [v, set] = useState<any>(null),
    [custom, fields] = useState<string[][]>([]),
    [reveal, show] = useState(false),
    [ask, alert] = useState(false),
    [dirty, modified] = useState(false);
  const load = () =>
    api("profile")
      .then((d) => {
        set(d);
        fields(Object.entries(d.custom));
        modified(false);
      })
      .catch((err) => notify(err.message));
  useEffect(() => {
    load();
  }, []);
  function update(k: string, value: any) {
    set({ ...v, [k]: value });
    modified(true);
  }
  async function save() {
    try {
      const items = custom.map(([k, value]) => [k.trim(), value.trim()]);
      if (
        items.some(([k, value]) => !k || !value) ||
        new Set(items.map((i) => i[0])).size !== items.length
      )
        throw new Error("自訂欄位請填入不重複的名稱與內容。");
      await api("profile", "PUT", {
        ...v,
        premium: Number(v.premium),
        custom: Object.fromEntries(items),
      });
      await load();
      show(false);
      updated();
      notify("已加密保存於本機。下一筆可選用「我的記憶」。");
    } catch (err: any) {
      notify(err.message);
    }
  }
  async function clear() {
    try {
      await api("profile", "DELETE");
      alert(false);
      await load();
      updated(true);
      notify("已清除個人記憶與訂票草稿。");
    } catch (e: any) {
      notify(e.message);
    }
  }
  function field(
    k: string,
    label: string,
    placeholder = "",
    choices?: string[],
  ) {
    const hide =
      !reveal &&
      v[k] &&
      [
        "name",
        "phone",
        "email",
        "dob",
        "identity",
        "passport",
        "address",
      ].includes(k);
    return (
      <label key={k} className="field">
        {label}
        <div>
          {choices ? (
            <select value={v[k]} onChange={(ev) => update(k, ev.target.value)}>
              {choices.map((opt) => (
                <option key={opt} value={opt}>
                  {opt || "未設定"}
                </option>
              ))}
            </select>
          ) : (
            <input
              autoComplete="off"
              readOnly={!!hide}
              type={
                hide
                  ? "text"
                  : k === "dob"
                    ? "date"
                    : k === "premium"
                      ? "number"
                      : "text"
              }
              maxLength={120}
              min={k === "premium" ? 0 : undefined}
              max={k === "premium" ? 2000 : undefined}
              value={hide ? "••••••" : v[k]}
              onFocus={() => {
                if (hide) show(true);
              }}
              placeholder={placeholder}
              onChange={(ev) => update(k, ev.target.value)}
            />
          )}
          {v[k] && k !== "premium" && !choices ? (
            <button
              className="icon"
              aria-label={"移除" + label}
              onClick={() => update(k, "")}
            >
              <Trash2 size={15} />
            </button>
          ) : null}
        </div>
      </label>
    );
  }
  return (
    <div className="subpage">
      <div className="subtitle">
        <div>
          <h1>個人記憶中心</h1>
          <p>只記住你主動儲存的資料。展示時請使用虛構內容。</p>
        </div>
        <div className="row">
          <button className="outline" onClick={() => show(!reveal)}>
            {reveal ? <EyeOff /> : <Eye />}
            {reveal ? "遮罩" : "顯示"}資料
          </button>
          <button className="primary" onClick={save} disabled={!v || !dirty}>
            <LockKeyhole />
            儲存到本機
          </button>
        </div>
      </div>
      {v && (
        <div className="grid2">
          <section className="panel">
            <PanelHead title="基本資料與證件" icon={UserRound} />
            <div className="fields">
              {field("name", "姓名", "例：林小禾")}
              {field("dob", "生日")}
              {field("gender", "性別", "", ["", "女", "男", "其他", "不透露"])}
              {field("identity", "身分證", "虛構證號")}
              {field("passport", "護照", "虛構護照號碼")}
            </div>
          </section>
          <section className="panel">
            <PanelHead title="聯絡方式與模擬付款" icon={WalletCards} />
            <div className="fields">
              {field("phone", "手機", "09XX-XXX-XXX")}
              {field("email", "電子郵件", "hello@example.com")}
              {field("address", "地址", "虛構地址")}
              <label className="field">
                預設付款方式
                <select
                  value={v.card}
                  onChange={(ev) => update("card", ev.target.value)}
                >
                  <option value="">不使用模擬卡</option>
                  <option value="demo1">模擬卡 •••• 1234</option>
                  <option value="demo2">模擬卡 •••• 8080</option>
                </select>
              </label>
              <p className="muted mini full">
                只提供示範用卡片，請勿輸入真實卡號或安全碼。
              </p>
            </div>
          </section>
          <section className="panel">
            <PanelHead title="常用地點與旅行偏好" icon={MapPin} />
            <div className="fields">
              {field("home", "家附近的車站", "", ["", ...status.stations])}
              {field("office", "公司附近的車站", "", ["", ...status.stations])}
              {field("seat", "座位偏好", "", ["不限", "靠窗", "走道"])}
              {field("premium", "直達可多付的金額（元）")}
            </div>
          </section>
          <section className="panel">
            <PanelHead title="自訂欄位" icon={NotebookTabs}>
              <button
                className="link"
                disabled={custom.length >= 20}
                onClick={() => {
                  fields([...custom, ["", ""]]);
                  modified(true);
                  show(true);
                }}
              >
                <Plus size={17} />
                新增欄位
              </button>
            </PanelHead>
            <div className="column">
              <p className="muted mini">
                自訂資料只在此管理，不會當成模型指令或訂票條件。
              </p>
              {custom.map(([k, val], i) => (
                <div key={i} className="custom">
                  {[k, val].map((z, j) => (
                    <input
                      key={j}
                      maxLength={j ? 120 : 32}
                      placeholder={j ? "內容" : "欄位名稱"}
                      value={!reveal && z ? "••••" : z}
                      onFocus={() => show(true)}
                      onChange={(ev) => {
                        const next = custom.map((x) => x.slice());
                        next[i][j] = ev.target.value;
                        fields(next);
                        modified(true);
                      }}
                    />
                  ))}
                  <button
                    className="icon"
                    aria-label="刪除欄位"
                    onClick={() => {
                      fields(custom.filter((_, ix) => ix !== i));
                      modified(true);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
      <div className="actions">
        <button className="link bad" onClick={() => alert(!ask)}>
          <Trash2 size={16} />
          清除全部記憶
        </button>
        {ask && (
          <>
            <span>確定刪除所有已儲存資料？</span>
            <button className="outline bad" onClick={clear}>
              確定清除
            </button>
            <button className="link" onClick={() => alert(false)}>
              取消
            </button>
          </>
        )}
        <span className="spacer" />
        <button
          className="outline"
          disabled={dirty || !status.saved}
          onClick={apply}
        >
          套用我的記憶訂票
          <ArrowRight />
        </button>
      </div>
    </div>
  );
}

function Connection({ kind, index, m, updated }: any) {
  const empty = (v: any) => ({
    base_url: v.base_url,
    model: v.model === "尚未設定" ? "" : v.model,
    key: "",
    clear: false,
  });
  const [draft, setDraft] = useState(() => empty(m));
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState({ error: false, text: "" });
  const edit = (patch: any) => {
    setDraft({ ...draft, ...patch });
    setNote({ error: false, text: "" });
  };
  const changed = draft.base_url !== m.base_url;
  async function act(action: string) {
    if (
      action === "reset" &&
      !window.confirm(
        "清除這組連線與儲存的金鑰？如有 models.toml，會恢復使用檔案設定。",
      )
    )
      return;
    setBusy(action);
    setNote({ error: false, text: "" });
    try {
      if (action === "test") {
        const r = await api("connections/test", "POST", { ...draft, kind });
        setNote({ error: false, text: "連線成功 · " + r.ms + " ms" });
      } else {
        const v =
          action === "reset"
            ? await api("connections/" + kind, "DELETE")
            : await api("connections/save", "POST", { ...draft, kind });
        setDraft(empty(v));
        setNote({
          error: false,
          text: action === "reset" ? "已清除介面設定" : "已儲存，設定即時生效",
        });
        updated();
      }
    } catch (e: any) {
      setNote({ error: true, text: e.message });
    } finally {
      setBusy("");
    }
  }
  const title = ["地端 · 本機", "地端 · 內網", "雲端推理"][index];
  return (
    <section className="panel connection" aria-label={title}>
      <PanelHead title={title} icon={[Monitor, Server, Cloud][index]}>
        <span className={m.ready ? "mini good" : "mini muted"}>
          {m.ready ? "已設定" : "未啟用"}
        </span>
      </PanelHead>
      <div className="column grow">
        <p className="mini muted">
          {
            [
              "僅限本機位址，請停用模型轉送。",
              "限私有 IP，需 HTTPS 與有效憑證。",
              "請使用可信任的 HTTPS 服務。",
            ][index]
          }
        </p>
        <label className="field">
          API URL
          <input
            disabled={!!busy}
            spellCheck={false}
            autoComplete="off"
            placeholder={
              [
                "http://127.0.0.1:11434/v1",
                "https://192.168.1.10/v1",
                "https://api.openai.com/v1",
              ][index]
            }
            value={draft.base_url}
            onChange={(e) => edit({ base_url: e.target.value })}
          />
        </label>
        <label className="field">
          API Key
          <input
            type="password"
            disabled={!!busy || draft.clear}
            autoComplete="new-password"
            placeholder={
              m.has_key && !changed
                ? "已設定，留空沿用"
                : kind === "local"
                  ? "選填，依服務需求"
                  : "請輸入 API Key"
            }
            value={draft.key}
            onChange={(e) => edit({ key: e.target.value })}
          />
        </label>
        <label className="field">
          模型名稱
          <input
            disabled={!!busy}
            spellCheck={false}
            autoComplete="off"
            placeholder={index === 2 ? "例如 gpt-4o-mini" : "例如 llama3.2:3b"}
            value={draft.model}
            onChange={(e) => edit({ model: e.target.value })}
          />
        </label>
        {kind === "local" && m.has_key && (
          <label className="mini">
            <input
              type="checkbox"
              disabled={!!busy}
              checked={draft.clear}
              onChange={(e) => edit({ clear: e.target.checked, key: "" })}
            />{" "}
            本機免金鑰
          </label>
        )}
        <div className="actions">
          <button
            disabled={!!busy}
            className="outline"
            onClick={() => act("test")}
          >
            {busy === "test" ? "測試中…" : "測試連線"}
          </button>
          <button
            disabled={!!busy}
            className="primary"
            onClick={() => act("save")}
          >
            {busy === "save" ? "儲存中…" : "儲存設定"}
          </button>
        </div>
        <div className="flexbetween mini">
          <span
            role="status"
            className={note.error ? "conerror" : note.text ? "good" : "muted"}
          >
            {note.text ||
              (m.has_key ? "已設定金鑰" : m.ready ? "未使用金鑰" : "")}
          </span>
          {m.custom && (
            <button
              disabled={!!busy}
              className="link"
              onClick={() => act("reset")}
            >
              清除設定
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function SettingsPage({ status, cfg, change, go, updated }: any) {
  return (
    <div className="subpage">
      <div className="subtitle">
        <div>
          <h1>模型設定</h1>
          <p>
            測試會使用目前欄位送出一次「Reply
            OK」，即使在離線模式也會連線，可能產生費用。
          </p>
        </div>
        <button className="outline" onClick={() => go(0)}>
          返回訂票
          <ArrowRight />
        </button>
      </div>
      <section className="panel">
        <PanelHead title="運行方式" icon={Settings2} />
        <div className="column">
          <Seg
            value={cfg.mode}
            items={Object.entries(modes)}
            act={(v: string) => change({ mode: v })}
          />
          <p>
            {cfg.mode === "offline"
              ? "離線訂票使用本機規則和預設回應，不會呼叫模型。"
              : cfg.mode === "lan"
                ? "請注意，輸入文字經初步過濾後會送到受信任的內網主機，早於雲端確認。"
                : "輸入文字先交給本機模型，只有通過欄位檢查的內容才能送到雲端。"}
          </p>
        </div>
      </section>
      <div className="modelgrid">
        {["local", "lan", "cloud"].map((kind, index) => (
          <Connection
            key={kind}
            {...{ kind, index, updated }}
            m={status.models[kind]}
          />
        ))}
      </div>
      <section className="panel">
        <PanelHead title="連線與隱私" icon={BookOpen} />
        <div className="column">
          <p>
            API URL 通常以 /v1 結尾，也可貼上完整的 /chat/completions
            網址。更換網址需重新輸入金鑰。
          </p>
          <p>
            儲存後由 Windows
            帳戶加密保管，優先使用頁面設定，並清除本次訂票草稿與預覽。請分別儲存地端與雲端，再選擇運行方式。
          </p>
        </div>
      </section>
    </div>
  );
}
function App() {
  const [status, setStatus] = useState<any>(),
    [page, setPage] = useState(location.hash === "#settings" ? 3 : 0),
    [cfg, configure] = useState(defaultCfg),
    [r, record] = useState<any>(),
    [draft, setDraft] = useState(""),
    [busy, loading] = useState(false),
    [log, add] = useState<any[]>([]),
    [msg, msgset] = useState("");
  const ver = useRef(0),
    timer = useRef<number>(0),
    last = useRef(""),
    idle = useRef<number>(0);
  function notify(s: string) {
    msgset(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => msgset(""), 5500);
  }
  const refresh = () =>
    api("status")
      .then(setStatus)
      .catch((e) => notify(e.message));
  function go(i: number) {
    history.replaceState(null, "", i === 3 ? "#settings" : location.pathname);
    setPage(i);
    window.scrollTo(0, 0);
  }
  function invalidate() {
    ver.current++;
    record(null);
    loading(false);
    return api("reset", "POST").catch(() => {});
  }
  function reset() {
    invalidate();
    last.current = "";
    setDraft("");
    add([]);
  }
  function change(p: any) {
    const next = { ...cfg, ...p };
    if (JSON.stringify(cfg) === JSON.stringify(next)) return;
    const old = draft || r?.prompt || last.current;
    const gateway = p.mode || p.source;
    reset();
    configure(next);
    if (!gateway && old) setDraft(old);
    if (gateway) notify("已切換並清除本次草稿。請重新輸入或選用範例。");
    else notify("舊預覽已失效，請重新送出對話。");
  }
  function edit(t: string) {
    if (r || busy) invalidate();
    setDraft(t);
  }
  async function process(
    path: string,
    body: any,
    prompt: string,
    config = cfg,
  ) {
    const id = ++ver.current;
    loading(true);
    msgset("");
    if (path === "plan") {
      record({ prompt });
      setDraft("");
    }
    try {
      const result = await api(path, "POST", body);
      if (id !== ver.current) return;
      record({ ...result, prompt });
      add((l) =>
        [
          {
            stamp: new Date().toLocaleTimeString("zh-TW", { hour12: false }),
            stage: result.stage,
            counts: result.counts,
            cfg: config,
          },
          ...l,
        ].slice(0, 20),
      );
    } catch (err: any) {
      if (id === ver.current) {
        notify(err.message);
        record(null);
      }
    } finally {
      if (id === ver.current) loading(false);
    }
  }
  function run(input: string, inject = false, conf = cfg) {
    let prompt = input.trim();
    if (!prompt || busy) return;
    if (prompt === greeting && conf.source === "mine" && !status?.saved)
      prompt = greeting.replace("家附近", "台北");
    if (
      last.current &&
      prompt !== last.current &&
      !inject &&
      prompt !== sample &&
      prompt !== greeting &&
      !/從.+到|從.+去/.test(prompt) &&
      (status?.stations?.filter((s: string) => prompt.includes(s)).length ||
        0) < 2
    ) {
      prompt = last.current + "；補充：" + prompt;
    }
    last.current = prompt;
    process("plan", { ...conf, prompt, inject }, prompt, conf);
  }
  useEffect(() => {
    refresh();
    run(greeting);
    const touch = () => {
      clearTimeout(idle.current);
      idle.current = window.setTimeout(() => {
        reset();
        go(0);
        notify("閒置逾時，已清除暫存。");
      }, 900000);
    };
    touch();
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    return () => {
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      clearTimeout(idle.current);
    };
  }, []);
  const off = cfg.mode === "offline";
  const model = status?.models[cfg.mode];
  return (
    <>
      <header>
        <div className="wrap bar">
          <button className="brand" onClick={() => go(0)}>
            <Mark />
            行伴
          </button>
          <nav>
            {pages.map((label, i) => {
              const I = icons[i];
              return (
                <button
                  key={label}
                  aria-current={page === i ? "page" : undefined}
                  onClick={() => go(i)}
                >
                  <I size={17} />
                  {label}
                </button>
              );
            })}
          </nav>
          <div className={"mode " + (off ? "" : "live")}>
            {off ? <WifiOff size={16} /> : <Cloud size={16} />}
            <Select
              label="運行方式"
              value={cfg.mode}
              options={Object.entries(modes)}
              onChange={(mode: string) => change({ mode })}
            />
          </div>
        </div>
      </header>
      <main className="wrap">
        {msg && (
          <div className="toast" role="status" onClick={() => msgset("")}>
            {msg}
          </div>
        )}
        {page === 0 && (
          <>
            <div className="hero">
              <div>
                <span>
                  <ShieldCheck size={17} />
                  個人 AI 智慧助理
                </span>
                <h1>今天，想去哪裡？</h1>
                <p>由行伴規劃車次，你決定哪些資料可以送出。</p>
              </div>
            </div>
            {!off && (
              <div className="banner">
                <Info size={18} />{" "}
                {cfg.mode === "lan" ? "內網會收到初步處理的對話" : "本機推理"} ·{" "}
                {model?.url}　
                {(!model?.ready || !status?.models.cloud?.ready) &&
                  "尚未備妥，請先設定連線。"}
                <button className="link" onClick={() => go(3)}>
                  模型設定
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
            <div className="panels">
              <Chat
                {...{
                  run,
                  reset,
                  edit,
                  draft,
                  setDraft,
                  record: r,
                  busy,
                  cfg,
                  change,
                  go,
                }}
              />
              <Preview
                key={r?.token || "new"}
                {...{
                  r,
                  cfg,
                  change,
                  busy,
                  dirty: !!draft,
                  confirm: () =>
                    process("confirm", { token: r.token }, r.prompt),
                  rerun: (normal: boolean) =>
                    run(normal ? greeting : last.current || greeting),
                }}
              />
              <Results
                key={"r" + (r?.token || "new")}
                {...{
                  r,
                  busy,
                  cfg,
                  reset,
                  book: (train: string) =>
                    process("ticket", { token: r.token, train }, r.prompt),
                }}
              />
            </div>
            <footer>
              <span>
                <ShieldCheck size={15} />
                {off ? "離線展示 · 未呼叫模型" : "真實 API · 訂單仍為模擬"}{" "}
              </span>
              <span>模擬班次與票價，無實際交易</span>
            </footer>
          </>
        )}
        {page === 1 && status && (
          <Memory
            {...{
              status,
              notify,
              updated: (cleared = false) => {
                reset();
                if (cleared) configure({ ...cfg, source: "demo" });
                refresh();
              },
              apply: () => {
                change({ source: "mine" });
                go(0);
              },
            }}
          />
        )}
        {page === 2 && (
          <div className="subpage">
            <div className="subtitle">
              <div>
                <h1>隱私紀錄</h1>
                <p>
                  只保留本次工作階段的狀態，不記錄輸入原文或卡片資料。次數為該筆需求累計。
                </p>
              </div>
              <button className="outline" onClick={() => add([])}>
                清除紀錄
              </button>
            </div>
            <section className="panel">
              <PanelHead title="最近的操作" icon={ShieldCheck} />
              <div className="column">
                {log.length ? (
                  <table>
                    <thead>
                      <tr>
                        {["時間", "運行", "保護", "狀態", "地端", "雲端"].map(
                          (k) => (
                            <th key={k}>{k}</th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {log.map((l, i) => (
                        <tr key={i}>
                          <td>{l.stamp}</td>
                          <td>{modes[l.cfg.mode]}</td>
                          <td>{l.cfg.privacy === "basic" ? "基本" : "進階"}</td>
                          <td>{stages[l.stage]}</td>
                          <td>{l.counts.local}</td>
                          <td>{l.counts.cloud}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p>目前沒有紀錄。</p>
                )}
              </div>
            </section>
            {r?.preview && (
              <section className="panel">
                <PanelHead title="本次雲端請求" icon={FileJson} />
                <div className="column">
                  <p className="wraptext">
                    {r.destination}　{r.counts.cloud ? "已嘗試送出" : "未傳送"}
                  </p>
                  <pre>{JSON.stringify(r.preview, null, 2)}</pre>
                </div>
              </section>
            )}
          </div>
        )}
        {page === 3 && status && (
          <SettingsPage
            updated={() => {
              reset();
              refresh();
            }}
            {...{ cfg, status, change, go }}
          />
        )}
      </main>
    </>
  );
}
root.render(<App />);
