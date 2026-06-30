import { useState, useEffect } from "react";
import type { ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useTheme } from "../context/ThemeContext";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import { TrendingUp, TrendingDown, DollarSign, ShoppingCart, BarChart3, Package } from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface DailyPoint   { date: string; revenue: number; expenses: number; order_count: number; }
interface CategoryData { name: string; value: number; count: number; }
interface TopItem      { name: string; category: string; qty_sold: number; revenue: number; }
interface TableData    { table_number: number; revenue: number; order_count: number; }
interface PaymentData  { method: string; total: number; count: number; }

interface ReportData {
  total_revenue: number;
  total_expenses: number;
  net_profit: number;
  order_count: number;
  avg_order_value: number;
  items_sold: number;
  daily_data: DailyPoint[];
  revenue_by_category: CategoryData[];
  expenses_by_category: CategoryData[];
  top_items: TopItem[];
  revenue_by_table: TableData[];
  expenses_by_payment: PaymentData[];
}

// ── Constants ─────────────────────────────────────────────────────────────────

const PALETTE = [
  "#f97316", "#3b82f6", "#8b5cf6", "#eab308",
  "#22c55e", "#ef4444", "#06b6d4", "#a78bfa",
];

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash", card: "Card", bank_transfer: "Bank Transfer", other: "Other",
};

const PRESET_DEFS: { key: string; tKey: TranslationKey; from: () => string; to: () => string }[] = [
  { key: "today",  tKey: "preset_today",      from: () => new Date().toISOString().slice(0, 10), to: () => new Date().toISOString().slice(0, 10) },
  { key: "7d",     tKey: "preset_7d",          from: () => { const d = new Date(); d.setDate(d.getDate() - 6); return d.toISOString().slice(0, 10); }, to: () => new Date().toISOString().slice(0, 10) },
  { key: "month",  tKey: "preset_this_month",  from: () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; }, to: () => new Date().toISOString().slice(0, 10) },
  { key: "30d",    tKey: "preset_30d",         from: () => { const d = new Date(); d.setDate(d.getDate() - 29); return d.toISOString().slice(0, 10); }, to: () => new Date().toISOString().slice(0, 10) },
  { key: "90d",    tKey: "preset_90d",         from: () => { const d = new Date(); d.setDate(d.getDate() - 89); return d.toISOString().slice(0, 10); }, to: () => new Date().toISOString().slice(0, 10) },
  { key: "year",   tKey: "preset_year",        from: () => `${new Date().getFullYear()}-01-01`, to: () => new Date().toISOString().slice(0, 10) },
];

// ── Format helpers ────────────────────────────────────────────────────────────

const fmt$ = (n: number) =>
  "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtShort$ = (n: number) =>
  n >= 1000 ? `$${(n / 1000).toFixed(1)}k` : `$${n.toFixed(0)}`;

// ── Component ─────────────────────────────────────────────────────────────────

export function Reports() {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const isDark = theme === "dark";

  const locale = lang === "ar" ? "ar" : "en-US";

  const fmtDate = (s: string) => {
    const parts = s.split("-");
    const date = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    return date.toLocaleDateString(locale, { month: "short", day: "numeric" });
  };

  const [preset,   setPreset]   = useState("month");
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [dateTo,   setDateTo]   = useState(() => new Date().toISOString().slice(0, 10));
  const [report,   setReport]   = useState<ReportData | null>(null);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState<string | null>(null);

  const gridColor    = isDark ? "#374151" : "#e7e5e4";
  const axisColor    = isDark ? "#6b7280" : "#a8a29e";
  const tooltipStyle = {
    backgroundColor: isDark ? "#1f2937" : "#ffffff",
    border: `1px solid ${isDark ? "#374151" : "#e7e5e4"}`,
    borderRadius: "8px",
    fontSize: "12px",
    color: isDark ? "#f9fafb" : "#1c1917",
    boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
  };

  useEffect(() => {
    if (!dateFrom || !dateTo || dateFrom > dateTo) return;
    setLoading(true);
    setError(null);
    invoke<ReportData>("get_report", { dateFrom, dateTo })
      .then(setReport)
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [dateFrom, dateTo]);

  function applyPreset(p: (typeof PRESET_DEFS)[number]) {
    setPreset(p.key);
    setDateFrom(p.from());
    setDateTo(p.to());
  }

  const tickInterval = report
    ? Math.max(0, Math.floor(report.daily_data.length / 8) - 1)
    : 0;

  return (
    <div className="p-6 space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-bold text-stone-900 dark:text-white">{t("nav_reports")}</h1>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1 bg-stone-100 dark:bg-gray-800 p-1 rounded-xl">
            {PRESET_DEFS.map((p) => (
              <button
                key={p.key}
                onClick={() => applyPreset(p)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all duration-150 ${
                  preset === p.key
                    ? "bg-orange-500 text-white shadow-sm shadow-orange-500/30"
                    : "text-stone-500 dark:text-gray-400 hover:text-stone-700 dark:hover:text-gray-200"
                }`}
              >
                {t(p.tKey)}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date" value={dateFrom}
              onChange={(e) => { setPreset("custom"); setDateFrom(e.target.value); }}
              className="px-2 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-gray-700
                bg-white dark:bg-gray-900 text-stone-700 dark:text-gray-300 focus:outline-none
                focus:ring-2 focus:ring-orange-500/30"
            />
            <span className="text-stone-400 dark:text-gray-600 text-xs">—</span>
            <input
              type="date" value={dateTo}
              onChange={(e) => { setPreset("custom"); setDateTo(e.target.value); }}
              className="px-2 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-gray-700
                bg-white dark:bg-gray-900 text-stone-700 dark:text-gray-300 focus:outline-none
                focus:ring-2 focus:ring-orange-500/30"
            />
          </div>

          {loading && <span className="text-xs text-stone-400 dark:text-gray-500 animate-pulse">{t("fetching_dots")}</span>}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20
          px-4 py-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {report && (
        <>
          {/* ── KPI Cards ── */}
          <div className="grid grid-cols-6 gap-4">
            {[
              { label: t("kpi_revenue"),    value: fmt$(report.total_revenue),    Icon: TrendingUp,   cls: "text-orange-500", bg: "bg-orange-50 dark:bg-orange-500/10" },
              { label: t("kpi_expenses"),   value: fmt$(report.total_expenses),   Icon: TrendingDown, cls: "text-red-500",    bg: "bg-red-50 dark:bg-red-500/10" },
              {
                label: t("kpi_net_profit"),
                value: (report.net_profit < 0 ? "−" : "") + fmt$(Math.abs(report.net_profit)),
                Icon: DollarSign,
                cls: report.net_profit >= 0 ? "text-green-500" : "text-red-500",
                bg:  report.net_profit >= 0 ? "bg-green-50 dark:bg-green-500/10" : "bg-red-50 dark:bg-red-500/10",
              },
              { label: t("kpi_orders"),     value: report.order_count.toString(),  Icon: ShoppingCart, cls: "text-blue-500",   bg: "bg-blue-50 dark:bg-blue-500/10" },
              { label: t("kpi_avg_order"),  value: fmt$(report.avg_order_value),   Icon: BarChart3,    cls: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-500/10" },
              { label: t("kpi_items_sold"), value: report.items_sold.toString(),   Icon: Package,      cls: "text-yellow-500", bg: "bg-yellow-50 dark:bg-yellow-500/10" },
            ].map(({ label, value, Icon, cls, bg }) => (
              <div key={label} className="bg-white dark:bg-gray-900 rounded-2xl border border-stone-200
                dark:border-gray-800 p-4 flex flex-col gap-2">
                <div className={`w-8 h-8 rounded-lg ${bg} flex items-center justify-center`}>
                  <Icon size={16} className={cls} />
                </div>
                <p className="text-xs text-stone-500 dark:text-gray-400">{label}</p>
                <p className={`text-sm font-bold truncate ${cls}`}>{value}</p>
              </div>
            ))}
          </div>

          {/* ── Revenue & Expenses Over Time ── */}
          <Section title={t("sec_revenue_time")}>
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={report.daily_data} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#f97316" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gExp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#ef4444" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis
                  dataKey="date" tickFormatter={fmtDate} interval={tickInterval}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={{ stroke: gridColor }} tickLine={false}
                />
                <YAxis
                  tickFormatter={fmtShort$} width={60}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false} tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v) => fmt$(v as number)}
                  labelFormatter={(label) => fmtDate(String(label))}
                />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Area type="monotone" dataKey="revenue"  name={t("kpi_revenue")}  stroke="#f97316" fill="url(#gRev)" strokeWidth={2} dot={false} />
                <Area type="monotone" dataKey="expenses" name={t("kpi_expenses")} stroke="#ef4444" fill="url(#gExp)" strokeWidth={2} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </Section>

          {/* ── Sales Breakdown ── */}
          <div className="grid grid-cols-2 gap-6">
            <Section title={t("sec_revenue_cat")}>
              {report.revenue_by_category.length === 0 ? <Empty /> : (
                <div className="flex items-start gap-4">
                  <div className="w-[180px] shrink-0">
                    <ResponsiveContainer width="100%" height={200}>
                      <PieChart>
                        <Pie data={report.revenue_by_category} dataKey="value" nameKey="name"
                          cx="50%" cy="50%" outerRadius={84} innerRadius={46} strokeWidth={0}>
                          {report.revenue_by_category.map((_, i) => (
                            <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmt$(v as number)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="flex-1 space-y-2.5 pt-3 text-xs">
                    {report.revenue_by_category.map((c, i) => (
                      <li key={c.name} className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: PALETTE[i % PALETTE.length] }} />
                        <span className="flex-1 truncate text-stone-700 dark:text-gray-300">{c.name}</span>
                        <span className="font-semibold text-stone-900 dark:text-white tabular-nums">{fmt$(c.value)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Section>

            <Section title={t("sec_top_items")}>
              {report.top_items.length === 0 ? <Empty /> : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={report.top_items.slice(0, 7)} layout="vertical"
                    margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                    <XAxis type="number" tickFormatter={fmtShort$}
                      tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" width={120}
                      tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [fmt$(v as number), t("kpi_revenue")]} />
                    <Bar dataKey="revenue" name={t("kpi_revenue")} fill="#f97316" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Section>
          </div>

          {/* ── Expense Analysis ── */}
          <div className="grid grid-cols-2 gap-6">
            <Section title={t("sec_expenses_cat")}>
              {report.expenses_by_category.length === 0 ? <Empty /> : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={report.expenses_by_category} layout="vertical"
                    margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                    <XAxis type="number" tickFormatter={fmtShort$}
                      tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" width={130}
                      tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [fmt$(v as number), t("total_label")]} />
                    <Bar dataKey="value" name={t("total_label")} fill="#ef4444" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Section>

            <Section title={t("sec_expenses_pay")}>
              {report.expenses_by_payment.length === 0 ? <Empty /> : (
                <div className="flex items-start gap-4">
                  <div className="w-[180px] shrink-0">
                    <ResponsiveContainer width="100%" height={200}>
                      <PieChart>
                        <Pie data={report.expenses_by_payment} dataKey="total" nameKey="method"
                          cx="50%" cy="50%" outerRadius={84} innerRadius={46} strokeWidth={0}>
                          {report.expenses_by_payment.map((_, i) => (
                            <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmt$(v as number)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="flex-1 space-y-2.5 pt-3 text-xs">
                    {report.expenses_by_payment.map((p, i) => (
                      <li key={p.method} className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: PALETTE[i % PALETTE.length] }} />
                        <span className="flex-1 text-stone-700 dark:text-gray-300">{PAYMENT_LABELS[p.method] ?? p.method}</span>
                        <span className="font-semibold text-stone-900 dark:text-white tabular-nums">{fmt$(p.total)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Section>
          </div>

          {/* ── Revenue by Table ── */}
          {report.revenue_by_table.length > 0 && (
            <Section title={t("sec_revenue_table")}>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={report.revenue_by_table.slice(0, 24)}
                  margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="table_number" tickFormatter={(n: number) => `T${n}`}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={{ stroke: gridColor }} tickLine={false} />
                  <YAxis tickFormatter={fmtShort$} width={60}
                    tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v) => [fmt$(v as number), t("kpi_revenue")]}
                    labelFormatter={(label) => `${t("table")} ${label}`}
                  />
                  <Bar dataKey="revenue" name={t("kpi_revenue")} fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Section>
          )}

          {/* ── Detail Tables ── */}
          <div className="grid grid-cols-2 gap-6">
            <Section title={t("sec_items_detail")}>
              {report.top_items.length === 0 ? <Empty /> : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-stone-100 dark:border-gray-800">
                      {["#", t("col_item"), t("category_label"), t("col_qty"), t("kpi_revenue")].map((h, i) => (
                        <th key={h} className={`py-2 text-stone-400 dark:text-gray-500 font-medium ${i > 2 ? "text-end" : "text-start"}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.top_items.map((item, i) => (
                      <tr key={i} className="border-b border-stone-50 dark:border-gray-800/40">
                        <td className="py-2 text-stone-400 dark:text-gray-600 w-5">{i + 1}</td>
                        <td className="py-2 text-stone-800 dark:text-gray-200 font-medium max-w-[110px] truncate">{item.name}</td>
                        <td className="py-2 text-stone-500 dark:text-gray-400 max-w-[90px] truncate">{item.category}</td>
                        <td className="py-2 text-end text-stone-700 dark:text-gray-300 tabular-nums">{item.qty_sold}</td>
                        <td className="py-2 text-end font-semibold text-orange-500 tabular-nums">{fmt$(item.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Section>

            <Section title={t("sec_table_detail")}>
              {report.revenue_by_table.length === 0 ? <Empty /> : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-stone-100 dark:border-gray-800">
                      {[t("table"), t("kpi_orders"), t("kpi_revenue"), t("col_avg_order")].map((h, i) => (
                        <th key={h} className={`py-2 text-stone-400 dark:text-gray-500 font-medium ${i === 0 ? "text-start" : "text-end"}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.revenue_by_table.map((tb) => (
                      <tr key={tb.table_number} className="border-b border-stone-50 dark:border-gray-800/40">
                        <td className="py-2 text-stone-800 dark:text-gray-200 font-medium">{t("table")} {tb.table_number}</td>
                        <td className="py-2 text-end text-stone-700 dark:text-gray-300 tabular-nums">{tb.order_count}</td>
                        <td className="py-2 text-end font-semibold text-blue-500 tabular-nums">{fmt$(tb.revenue)}</td>
                        <td className="py-2 text-end text-stone-500 dark:text-gray-400 tabular-nums">
                          {fmt$(tb.order_count > 0 ? tb.revenue / tb.order_count : 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Section>
          </div>

          {/* ── Profit / Loss Summary ── */}
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-stone-200 dark:border-gray-800 p-6">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-white mb-4">{t("profit_loss_title")}</h3>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div className="rounded-xl bg-orange-50 dark:bg-orange-500/10 p-5">
                <p className="text-xs text-stone-500 dark:text-gray-400 mb-1.5">{t("total_revenue_label")}</p>
                <p className="text-2xl font-bold text-orange-500 tabular-nums">{fmt$(report.total_revenue)}</p>
                <p className="text-xs text-stone-400 dark:text-gray-600 mt-1">{report.order_count} {t("orders_suffix")}</p>
              </div>
              <div className="rounded-xl bg-red-50 dark:bg-red-500/10 p-5">
                <p className="text-xs text-stone-500 dark:text-gray-400 mb-1.5">{t("total_expenses_label")}</p>
                <p className="text-2xl font-bold text-red-500 tabular-nums">{fmt$(report.total_expenses)}</p>
                <p className="text-xs text-stone-400 dark:text-gray-600 mt-1">
                  {report.total_revenue > 0
                    ? `${((report.total_expenses / report.total_revenue) * 100).toFixed(1)}${t("pct_of_revenue")}`
                    : "—"}
                </p>
              </div>
              <div className={`rounded-xl p-5 ${report.net_profit >= 0 ? "bg-green-50 dark:bg-green-500/10" : "bg-red-50 dark:bg-red-500/10"}`}>
                <p className="text-xs text-stone-500 dark:text-gray-400 mb-1.5">{t("kpi_net_profit")}</p>
                <p className={`text-2xl font-bold tabular-nums ${report.net_profit >= 0 ? "text-green-500" : "text-red-500"}`}>
                  {report.net_profit < 0 ? "−" : ""}{fmt$(Math.abs(report.net_profit))}
                </p>
                {report.total_revenue > 0 && (
                  <p className="text-xs text-stone-400 dark:text-gray-600 mt-1">
                    {((report.net_profit / report.total_revenue) * 100).toFixed(1)}{t("pct_margin")}
                  </p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-white dark:bg-gray-900 rounded-2xl border border-stone-200 dark:border-gray-800 p-6">
      <h3 className="text-sm font-semibold text-stone-900 dark:text-white mb-4">{title}</h3>
      {children}
    </div>
  );
}

function Empty() {
  const { t } = useLanguage();
  return (
    <div className="flex items-center justify-center h-24 text-xs text-stone-400 dark:text-gray-600">
      {t("no_data_period")}
    </div>
  );
}
