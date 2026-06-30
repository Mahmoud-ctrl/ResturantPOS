import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ScrollText, ChevronDown, ChevronUp } from "lucide-react";
import { useCurrency } from "../context/CurrencyContext";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n";

interface TxItem {
  name: string;
  quantity: number;
  unit_price: number;
}

interface Transaction {
  id: string;
  table_number: number | null;
  paid_at: string;
  items: TxItem[];
  total: number;
  paid_usd: number | null;
  paid_lbp: number | null;
  exchange_rate_used: number | null;
}

type Preset = "today" | "7d" | "month" | "custom";

function toYMD(d: Date) {
  return d.toISOString().split("T")[0];
}

function presetRange(p: Preset): [string, string] {
  const now = new Date();
  const today = toYMD(now);
  if (p === "today") return [today, today];
  if (p === "7d") {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    return [toYMD(d), today];
  }
  if (p === "month") {
    return [toYMD(new Date(now.getFullYear(), now.getMonth(), 1)), today];
  }
  return [today, today];
}

function shortId(id: string) {
  return "#" + id.replace(/-/g, "").slice(0, 8).toUpperCase();
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

const PRESET_KEYS: { key: Preset; tKey: TranslationKey }[] = [
  { key: "today", tKey: "preset_today" },
  { key: "7d",    tKey: "preset_7d" },
  { key: "month", tKey: "preset_this_month" },
  { key: "custom",tKey: "custom_range" },
];

export function Transactions() {
  const { rate, fmtUSD, fmtLBP, toLBP } = useCurrency();
  const { t, lang } = useLanguage();

  const locale = lang === "ar" ? "ar" : "en-GB";
  function fmtDate(iso: string) {
    return new Date(iso).toLocaleDateString(locale, { day: "2-digit", month: "short" });
  }

  const [preset, setPreset] = useState<Preset>("today");
  const [customFrom, setCustomFrom] = useState(toYMD(new Date()));
  const [customTo, setCustomTo] = useState(toYMD(new Date()));
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [dateFrom, dateTo] =
    preset === "custom" ? [customFrom, customTo] : presetRange(preset);

  useEffect(() => {
    setLoading(true);
    invoke<Transaction[]>("get_transactions", { dateFrom, dateTo })
      .then(setTransactions)
      .catch(() => setTransactions([]))
      .finally(() => setLoading(false));
  }, [dateFrom, dateTo]);

  const filtered = search.trim()
    ? transactions.filter(
        (tx) =>
          shortId(tx.id).toLowerCase().includes(search.toLowerCase()) ||
          (tx.table_number !== null &&
            `table ${tx.table_number}`.includes(search.toLowerCase()))
      )
    : transactions;

  const totalRevenue = filtered.reduce((s, tx) => s + tx.total, 0);

  return (
    <div className="min-h-full bg-stone-50 dark:bg-gray-950 flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-4 bg-white dark:bg-gray-900 border-b border-stone-200 dark:border-gray-800">
        <ScrollText size={18} className="text-orange-500" />
        <h1 className="text-lg font-bold text-stone-900 dark:text-white">{t("nav_txns")}</h1>
      </div>

      <div className="flex-1 p-6 space-y-4 max-w-4xl mx-auto w-full">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex bg-white dark:bg-gray-900 rounded-xl border border-stone-200 dark:border-gray-800 p-1 gap-0.5">
            {PRESET_KEYS.map(({ key, tKey }) => (
              <button
                key={key}
                onClick={() => setPreset(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  preset === key
                    ? "bg-orange-500 text-white shadow-sm"
                    : "text-stone-500 dark:text-gray-400 hover:text-stone-800 dark:hover:text-gray-200"
                }`}
              >
                {t(tKey)}
              </button>
            ))}
          </div>

          {preset === "custom" && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-gray-700
                  bg-white dark:bg-gray-900 text-stone-800 dark:text-gray-200 text-xs
                  focus:outline-none focus:ring-2 focus:ring-orange-500/30"
              />
              <span className="text-stone-400 dark:text-gray-600 text-xs">—</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-gray-700
                  bg-white dark:bg-gray-900 text-stone-800 dark:text-gray-200 text-xs
                  focus:outline-none focus:ring-2 focus:ring-orange-500/30"
              />
            </div>
          )}

          <input
            type="text"
            placeholder={t("search_txn")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="ms-auto px-3 py-1.5 rounded-xl border border-stone-200 dark:border-gray-700
              bg-white dark:bg-gray-900 text-stone-800 dark:text-gray-200 text-xs w-52
              focus:outline-none focus:ring-2 focus:ring-orange-500/30
              placeholder:text-stone-300 dark:placeholder:text-gray-600"
          />
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-stone-200 dark:border-gray-800 px-5 py-4">
            <p className="text-xs text-stone-400 dark:text-gray-500 uppercase tracking-wider font-medium">
              {t("nav_txns")}
            </p>
            <p className="text-2xl font-bold text-stone-900 dark:text-white mt-1">
              {filtered.length}
            </p>
          </div>
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-stone-200 dark:border-gray-800 px-5 py-4">
            <p className="text-xs text-stone-400 dark:text-gray-500 uppercase tracking-wider font-medium">
              {t("total_revenue_label")}
            </p>
            <p className="text-2xl font-bold text-orange-500 dark:text-orange-400 mt-1">
              {fmtUSD(totalRevenue)}
            </p>
            <p className="text-xs text-stone-400 dark:text-gray-500 mt-0.5">
              {fmtLBP(toLBP(totalRevenue))}
            </p>
          </div>
        </div>

        {/* List */}
        {loading ? (
          <div className="flex items-center justify-center h-40 text-stone-400 dark:text-gray-600 text-sm">
            {t("loading")}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 gap-2">
            <ScrollText size={32} className="text-stone-200 dark:text-gray-700" />
            <p className="text-sm text-stone-400 dark:text-gray-600">{t("no_transactions")}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((tx) => {
              const isOpen = expanded === tx.id;
              const label =
                tx.table_number !== null ? `${t("table")} ${tx.table_number}` : t("to_go");
              const itemCount = tx.items.reduce((s, i) => s + i.quantity, 0);
              const txRate = tx.exchange_rate_used ?? rate;
              const paidUSD = tx.paid_usd ?? 0;
              const paidLBP = tx.paid_lbp ?? 0;
              const totalPaid = paidUSD + paidLBP / txRate;
              const change = totalPaid - tx.total;
              const hasPaymentInfo = tx.paid_usd !== null || tx.paid_lbp !== null;

              return (
                <div
                  key={tx.id}
                  className="bg-white dark:bg-gray-900 rounded-2xl border border-stone-200 dark:border-gray-800 overflow-hidden"
                >
                  <button
                    onClick={() => setExpanded(isOpen ? null : tx.id)}
                    className="w-full flex items-center gap-4 px-5 py-4 hover:bg-stone-50 dark:hover:bg-gray-800/50 transition-colors text-start"
                  >
                    {/* Receipt ID + date */}
                    <div className="shrink-0 w-24">
                      <p className="text-xs font-mono font-bold text-stone-400 dark:text-gray-500">
                        {shortId(tx.id)}
                      </p>
                      <p className="text-xs text-stone-400 dark:text-gray-600 mt-0.5">
                        {fmtDate(tx.paid_at)}
                      </p>
                    </div>

                    <div className="shrink-0 w-px h-8 bg-stone-100 dark:bg-gray-800" />

                    {/* Table + items */}
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-stone-800 dark:text-gray-100">
                        {label}
                      </p>
                      <p className="text-xs text-stone-400 dark:text-gray-500">
                        {itemCount} {itemCount !== 1 ? t("item_many") : t("item_one")}
                      </p>
                    </div>

                    {/* Total + time */}
                    <div className="text-end shrink-0">
                      <p className="text-sm font-bold text-stone-900 dark:text-white">
                        {fmtUSD(tx.total)}
                      </p>
                      <p className="text-xs text-stone-400 dark:text-gray-500">
                        {fmtTime(tx.paid_at)}
                      </p>
                    </div>

                    {isOpen ? (
                      <ChevronUp size={16} className="shrink-0 text-stone-400 dark:text-gray-500" />
                    ) : (
                      <ChevronDown size={16} className="shrink-0 text-stone-400 dark:text-gray-500" />
                    )}
                  </button>

                  {/* Expanded detail */}
                  {isOpen && (
                    <div className="border-t border-stone-100 dark:border-gray-800 px-5 py-4 space-y-4">
                      {/* Items */}
                      <div className="space-y-2">
                        {tx.items.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between text-sm gap-2"
                          >
                            <div className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-md bg-orange-50 dark:bg-orange-500/10 text-orange-500 text-xs font-bold flex items-center justify-center shrink-0">
                                {item.quantity}
                              </span>
                              <span className="text-stone-700 dark:text-gray-300">
                                {item.name}
                              </span>
                            </div>
                            <div className="text-end shrink-0">
                              <span className="font-medium text-stone-900 dark:text-white block">
                                {fmtUSD(item.unit_price * item.quantity)}
                              </span>
                              <span className="text-stone-400 dark:text-gray-600 text-xs">
                                {fmtLBP(Math.round(item.unit_price * item.quantity * txRate))}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Total & payment */}
                      <div className="border-t border-dashed border-stone-200 dark:border-gray-700 pt-3 space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-stone-800 dark:text-gray-100 text-sm">
                            {t("total_label")}
                          </span>
                          <div className="text-end">
                            <span className="font-bold text-orange-500 dark:text-orange-400">
                              {fmtUSD(tx.total)}
                            </span>
                            <span className="block text-xs text-stone-400 dark:text-gray-500">
                              {fmtLBP(Math.round(tx.total * txRate))}
                            </span>
                          </div>
                        </div>

                        {hasPaymentInfo && (
                          <div className="bg-stone-50 dark:bg-gray-800 rounded-xl px-3 py-3 space-y-1.5">
                            {paidUSD > 0 && (
                              <div className="flex justify-between text-xs">
                                <span className="text-stone-500 dark:text-gray-400">
                                  {t("paid_usd_label")}
                                </span>
                                <span className="font-medium text-stone-800 dark:text-gray-200">
                                  {fmtUSD(paidUSD)}
                                </span>
                              </div>
                            )}
                            {paidLBP > 0 && (
                              <div className="flex justify-between text-xs">
                                <span className="text-stone-500 dark:text-gray-400">
                                  {t("paid_lbp_label")}
                                </span>
                                <span className="font-medium text-stone-800 dark:text-gray-200">
                                  {fmtLBP(paidLBP)}
                                </span>
                              </div>
                            )}
                            {change > 0.005 && (
                              <div className="flex justify-between text-xs border-t border-stone-200 dark:border-gray-700 pt-1.5 mt-1.5">
                                <span className="text-stone-500 dark:text-gray-400">
                                  {t("change_given")}
                                </span>
                                <span className="font-bold text-blue-600 dark:text-blue-400">
                                  {fmtUSD(change)}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
