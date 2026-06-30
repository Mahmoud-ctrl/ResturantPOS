import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ClipboardList, Printer, RefreshCw, TrendingDown, ShoppingBag, Package, AlertCircle } from "lucide-react";
import { useCurrency } from "../context/CurrencyContext";
import { useLanguage } from "../context/LanguageContext";

interface ZTopItem {
  name: string;
  qty_sold: number;
  revenue_usd: number;
}

interface ZReportData {
  date: string;
  order_count: number;
  voided_count: number;
  items_sold: number;
  gross_usd: number;
  total_discount_usd: number;
  net_usd: number;
  cash_usd_collected: number;
  cash_lbp_collected: number;
  top_items: ZTopItem[];
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function ZReport() {
  const { rate, restaurantName, restaurantLogo, selectedPrinter } = useCurrency();
  const { t } = useLanguage();

  const [date, setDate] = useState(todayIso());
  const [data, setData] = useState<ZReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [printOk, setPrintOk] = useState(false);

  useEffect(() => {
    load();
  }, [date]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const result = await invoke<ZReportData>("get_z_report", { date });
      setData(result);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handlePrint() {
    if (!data || !selectedPrinter) return;
    setPrinting(true);
    try {
      await invoke("print_z_report", {
        printerName: selectedPrinter,
        restaurantName,
        restaurantLogo: restaurantLogo || null,
        report: data,
        exchangeRate: rate,
      });
      setPrintOk(true);
      setTimeout(() => setPrintOk(false), 3000);
    } catch (e) {
      setError(String(e));
    } finally {
      setPrinting(false);
    }
  }

  function fmtUsd(v: number) {
    return `$${v.toFixed(2)}`;
  }

  function fmtLbp(v: number) {
    return `${Math.round(v).toLocaleString()} LL`;
  }

  const hasOrders = data && data.order_count > 0;

  return (
    <div className="flex flex-col h-screen w-full bg-slate-50 dark:bg-slate-950 p-4 gap-4 overflow-y-auto font-sans">

      {/* Header */}
      <div className="flex items-center gap-3 bg-white dark:bg-slate-900 rounded-2xl px-5 py-4 shadow-sm border border-slate-200 dark:border-slate-800/60 shrink-0">
        <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-500/10 flex items-center justify-center">
          <ClipboardList size={18} className="text-orange-500" />
        </div>
        <div className="flex-1">
          <h1 className="text-sm font-bold text-slate-800 dark:text-slate-100">{t("zreport_title")}</h1>
          <p className="text-xs text-slate-400 dark:text-slate-500">{restaurantName}</p>
        </div>

        {/* Date picker */}
        <input
          type="date"
          value={date}
          max={todayIso()}
          onChange={(e) => setDate(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950
            text-slate-800 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20
            focus:border-orange-500 transition-all"
        />

        {/* Refresh */}
        <button
          onClick={load}
          disabled={loading}
          className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center
            text-slate-400 hover:text-orange-500 hover:border-orange-300 dark:hover:border-orange-500/40
            transition-all disabled:opacity-40"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
        </button>

        {/* Print */}
        <button
          onClick={handlePrint}
          disabled={printing || !hasOrders || !selectedPrinter}
          title={!selectedPrinter ? "Select a printer in Settings first" : undefined}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all shadow-sm
            disabled:opacity-40
            ${printOk
              ? "bg-green-500 text-white"
              : "bg-orange-500 hover:bg-orange-600 text-white shadow-orange-500/20"
            }`}
        >
          <Printer size={14} />
          {printing ? "…" : printOk ? "Printed!" : t("zreport_print")}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 px-4 py-3 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 shrink-0">
          <AlertCircle size={15} className="text-red-500 shrink-0 mt-0.5" />
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div className="flex items-center justify-center py-16 text-slate-400 dark:text-slate-600 text-sm">
          <RefreshCw size={16} className="animate-spin me-2" />
          {t("loading")}
        </div>
      )}

      {/* No orders */}
      {!loading && data && !hasOrders && (
        <div className="flex flex-col items-center justify-center py-16 gap-2">
          <ClipboardList size={36} className="text-slate-200 dark:text-slate-800" />
          <p className="text-sm text-slate-400 dark:text-slate-600">{t("zreport_no_orders")}</p>
        </div>
      )}

      {/* Content */}
      {!loading && hasOrders && data && (
        <div className="flex flex-col gap-4">

          {/* KPI row */}
          <div className="grid grid-cols-3 gap-3">
            <KpiCard
              icon={<ShoppingBag size={16} className="text-orange-500" />}
              bg="bg-orange-50 dark:bg-orange-500/10"
              label={t("zreport_orders")}
              value={String(data.order_count)}
              sub={data.voided_count > 0 ? `${data.voided_count} ${t("zreport_voided")}` : undefined}
            />
            <KpiCard
              icon={<Package size={16} className="text-blue-500" />}
              bg="bg-blue-50 dark:bg-blue-500/10"
              label={t("zreport_items_sold")}
              value={String(data.items_sold)}
            />
            <KpiCard
              icon={<TrendingDown size={16} className="text-green-500" />}
              bg="bg-green-50 dark:bg-green-500/10"
              label={t("zreport_net")}
              value={fmtUsd(data.net_usd)}
              sub={fmtLbp(data.net_usd * rate)}
              subGreen
            />
          </div>

          <div className="grid grid-cols-2 gap-4">

            {/* Revenue breakdown */}
            <Section title={t("zreport_revenue")}>
              <Row label={t("zreport_gross")} value={fmtUsd(data.gross_usd)} />
              {data.total_discount_usd > 0 && (
                <Row
                  label={t("zreport_discounts")}
                  value={`-${fmtUsd(data.total_discount_usd)}`}
                  red
                />
              )}
              <div className="border-t border-slate-100 dark:border-slate-800 mt-2 pt-2">
                <Row label={t("zreport_net")} value={fmtUsd(data.net_usd)} bold />
                <p className="text-end text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                  {fmtLbp(data.net_usd * rate)}
                </p>
              </div>
            </Section>

            {/* Cash collected */}
            <Section title={t("zreport_cash")}>
              <Row label={t("zreport_usd_cash")} value={fmtUsd(data.cash_usd_collected)} />
              <Row label={t("zreport_lbp_cash")} value={fmtLbp(data.cash_lbp_collected)} />
              <div className="border-t border-slate-100 dark:border-slate-800 mt-2 pt-2">
                <Row
                  label="Total Collected"
                  value={fmtUsd(data.cash_usd_collected + data.cash_lbp_collected / rate)}
                  bold
                />
              </div>
            </Section>
          </div>

          {/* Top items */}
          {data.top_items.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800/60 shadow-sm overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/50">
                <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  {t("zreport_top_items")}
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {data.top_items.map((item, i) => (
                  <div key={i} className="flex items-center gap-3 px-5 py-2.5">
                    <span className="text-xs font-bold text-slate-300 dark:text-slate-700 w-5 text-end shrink-0">
                      {i + 1}
                    </span>
                    <span className="flex-1 text-sm font-medium text-slate-700 dark:text-slate-200 truncate">
                      {item.name}
                    </span>
                    <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 shrink-0">
                      {item.qty_sold}×
                    </span>
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 shrink-0 min-w-[60px] text-end">
                      {fmtUsd(item.revenue_usd)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function KpiCard({
  icon, bg, label, value, sub, subGreen,
}: {
  icon: React.ReactNode;
  bg: string;
  label: string;
  value: string;
  sub?: string;
  subGreen?: boolean;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800/60 shadow-sm px-5 py-4">
      <div className={`w-8 h-8 rounded-xl ${bg} flex items-center justify-center mb-3`}>
        {icon}
      </div>
      <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 leading-none">{value}</p>
      {sub && (
        <p className={`text-xs font-medium mt-1 ${subGreen ? "text-green-500" : "text-slate-400 dark:text-slate-500"}`}>
          {sub}
        </p>
      )}
      <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{label}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800/60 shadow-sm overflow-hidden">
      <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/50">
        <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{title}</h3>
      </div>
      <div className="px-5 py-4 space-y-2">{children}</div>
    </div>
  );
}

function Row({
  label, value, bold, red,
}: {
  label: string;
  value: string;
  bold?: boolean;
  red?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className={`text-sm ${bold ? "font-bold text-slate-800 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"}`}>
        {label}
      </span>
      <span className={`text-sm font-semibold ${red ? "text-red-500" : bold ? "text-slate-800 dark:text-slate-100" : "text-slate-700 dark:text-slate-200"}`}>
        {value}
      </span>
    </div>
  );
}
