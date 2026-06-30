import { useEffect, useState, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useRouter } from "@tanstack/react-router";
import { ArrowLeft, Printer, CheckCircle, Receipt, DollarSign, Banknote, AlertCircle, Tag } from "lucide-react";
import { Order, Table } from "../types/pos";
import { checkoutRoute } from "../router";
import { useCurrency } from "../context/CurrencyContext";
import { useLanguage } from "../context/LanguageContext";

export function Checkout() {
  const { orderId } = checkoutRoute.useSearch();
  const router = useRouter();
  const fromUrl = !!orderId;
  const { rate, fmtUSD, fmtLBP, toLBP, selectedPrinter, restaurantName, restaurantLogo } = useCurrency();
  const { t } = useLanguage();

  const [tables, setTables] = useState<Table[]>([]);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [tablesLoading, setTablesLoading] = useState(false);
  const [pendingTableId, setPendingTableId] = useState<string | null>(null);
  const [noOrderTableId, setNoOrderTableId] = useState<string | null>(null);

  const [order, setOrder] = useState<Order | null>(null);
  const [orderFetching, setOrderFetching] = useState(fromUrl);
  const [confirming, setConfirming] = useState(false);
  const [showReceipt, setShowReceipt] = useState(fromUrl);

  // Payment inputs (strings so the user can type freely)
  const [usdPaid, setUsdPaid] = useState("");
  const [lbpPaid, setLbpPaid] = useState("");

  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);

  const now = new Date();
  const dateStr = now.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
  const timeStr = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  useEffect(() => {
    if (showReceipt) return;
    setTablesLoading(true);
    Promise.all([
      invoke<Table[]>("get_tables"),
      invoke<string[]>("get_busy_table_ids"),
    ])
      .then(([t, ids]) => {
        setTables(t);
        setBusyIds(new Set(ids));
      })
      .finally(() => setTablesLoading(false));
  }, [showReceipt]);

  useEffect(() => {
    if (!fromUrl || !orderId) return;
    invoke<Order>("get_order", { orderId })
      .then(setOrder)
      .finally(() => setOrderFetching(false));
  }, [orderId, fromUrl]);

  const handleTableClick = useCallback(async (table: Table) => {
    setNoOrderTableId(null);
    setPendingTableId(table.id);
    try {
      const activeOrder = await invoke<Order | null>("get_active_order_for_table", { tableId: table.id });
      if (activeOrder) {
        setOrder(activeOrder);
        setShowReceipt(true);
      } else {
        setNoOrderTableId(table.id);
        setTimeout(() => setNoOrderTableId(null), 2500);
      }
    } finally {
      setPendingTableId(null);
    }
  }, []);

  const handlePrint = useCallback(async () => {
    if (!order) return;
    if (!selectedPrinter) {
      setPrintError(t("no_printer_warning"));
      setTimeout(() => setPrintError(null), 4000);
      return;
    }
    const pUSD = parseFloat(usdPaid) || 0;
    const pLBP = parseFloat(lbpPaid) || 0;
    const totalPaid = pUSD + pLBP / rate;
    const change = totalPaid - order.total;
    const includeChange = (pUSD > 0 || pLBP > 0) && change > 0.005;

    setPrinting(true);
    setPrintError(null);
    try {
      await invoke("print_receipt", {
        printerName: selectedPrinter,
        restaurantName,
        restaurantLogo: restaurantLogo || null,
        tableLabel: order.table_number ? `Table ${order.table_number}` : "To Go",
        date: dateStr,
        time: timeStr,
        items: order.items.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          unit_price: i.unit_price,
          note: i.note ?? null,
        })),
        totalUsd: order.total,
        discountUsd: order.discount > 0 ? order.discount : null,
        exchangeRate: rate,
        changeUsd: includeChange ? change : null,
      });
    } catch (e) {
      setPrintError(String(e));
      setTimeout(() => setPrintError(null), 5000);
    } finally {
      setPrinting(false);
    }
  }, [order, selectedPrinter, usdPaid, lbpPaid, rate, dateStr, timeStr]);

  const handleBack = () => {
    if (fromUrl) {
      router.navigate({ to: "/" });
    } else {
      setOrder(null);
      setShowReceipt(false);
      setUsdPaid("");
      setLbpPaid("");
    }
  };

  const handleConfirm = useCallback(async () => {
    if (!order) return;
    setConfirming(true);
    try {
      const pUSD = parseFloat(usdPaid) || 0;
      const pLBP = parseFloat(lbpPaid) || 0;
      await invoke("close_order", {
        orderId: order.id,
        paidUsd: pUSD > 0 ? pUSD : null,
        paidLbp: pLBP > 0 ? pLBP : null,
        exchangeRateUsed: rate,
      });
      window.dispatchEvent(new CustomEvent("pos:refresh"));
      if (fromUrl) {
        router.navigate({ to: "/" });
      } else {
        setOrder(null);
        setShowReceipt(false);
        setUsdPaid("");
        setLbpPaid("");
        invoke<string[]>("get_busy_table_ids").then(ids => setBusyIds(new Set(ids)));
      }
    } finally {
      setConfirming(false);
    }
  }, [order, fromUrl, router]);

  // ── Table-selection view ──────────────────────────────────────────────────────
  if (!showReceipt) {
    return (
      <div className="min-h-full bg-stone-50 dark:bg-gray-950 flex flex-col">
        <div className="flex items-center gap-4 px-6 py-4
          bg-white dark:bg-gray-900 border-b border-stone-200 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <Receipt size={18} className="text-orange-500" />
            <h1 className="text-lg font-bold text-stone-900 dark:text-white">{t("cashier_checkout")}</h1>
          </div>
          <span className="ms-auto text-sm text-stone-400 dark:text-gray-500">
            {t("select_table_checkout")}
          </span>
        </div>

        <div className="flex-1 p-8">
          {tablesLoading ? (
            <div className="flex items-center justify-center h-64 text-stone-400 dark:text-gray-600">
              {t("loading_tables")}
            </div>
          ) : tables.length === 0 ? (
            <div className="flex items-center justify-center h-64 text-stone-400 dark:text-gray-600">
              No tables found.
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-4 max-w-3xl mx-auto">
              {tables.map((table) => {
                const busy = busyIds.has(table.id);
                const pending = pendingTableId === table.id;
                const noOrder = noOrderTableId === table.id;
                return (
                  <div key={table.id} className="flex flex-col items-center gap-1.5">
                    <button
                      onClick={() => busy && handleTableClick(table)}
                      disabled={!!pendingTableId}
                      className={`
                        w-full aspect-square rounded-2xl flex flex-col items-center justify-center
                        transition-all select-none
                        ${busy
                          ? "bg-orange-500 hover:bg-orange-600 text-white shadow-md shadow-orange-500/25 cursor-pointer active:scale-[0.95]"
                          : "bg-white dark:bg-gray-900 border-2 border-stone-100 dark:border-gray-800 text-stone-200 dark:text-gray-700 cursor-default"
                        }
                        ${noOrder ? "ring-2 ring-red-400 ring-offset-2 ring-offset-stone-50 dark:ring-offset-gray-950" : ""}
                        ${pending ? "opacity-60 scale-[0.97]" : ""}
                        disabled:cursor-default
                      `}
                    >
                      <span className={`text-3xl font-extrabold leading-none ${busy ? "text-white" : "text-stone-200 dark:text-gray-700"}`}>
                        {table.number}
                      </span>
                      <span className={`text-[10px] font-semibold uppercase tracking-widest mt-1 ${busy ? "text-orange-100" : "text-stone-200 dark:text-gray-700"}`}>
                        {pending ? "…" : busy ? "Active" : "Empty"}
                      </span>
                    </button>
                    <span className={`text-[11px] font-medium h-4 transition-opacity ${noOrder ? "text-red-500 opacity-100" : "opacity-0"}`}>
                      {t("no_active_order")}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (orderFetching) {
    return (
      <div className="flex h-full items-center justify-center text-stone-400 dark:text-gray-600">
        Loading order…
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex h-full items-center justify-center text-stone-400 dark:text-gray-600">
        Order not found.
      </div>
    );
  }

  // ── Payment calculations ──────────────────────────────────────────────────────
  const paidUSD = parseFloat(usdPaid) || 0;
  const paidLBP = parseFloat(lbpPaid) || 0;
  const totalPaidUSD = paidUSD + paidLBP / rate;
  const changeUSD = totalPaidUSD - order.total;
  const hasPaid = paidUSD > 0 || paidLBP > 0;
  const isOverpaid = changeUSD > 0.005;
  const isExact = Math.abs(changeUSD) <= 0.005;
  const isUnderpaid = changeUSD < -0.005;

  // ── Receipt view ──────────────────────────────────────────────────────────────
  return (
    <>
      <div className="min-h-full bg-stone-50 dark:bg-gray-950 flex flex-col">
        <div className="flex items-center gap-4 px-6 py-4
          bg-white dark:bg-gray-900 border-b border-stone-200 dark:border-gray-800">
          <button
            onClick={handleBack}
            className="w-9 h-9 rounded-xl flex items-center justify-center
              bg-stone-100 dark:bg-gray-800 text-stone-500 dark:text-gray-400
              hover:bg-stone-200 dark:hover:bg-gray-700 transition-colors"
          >
            <ArrowLeft size={18} className="rtl:rotate-180" />
          </button>
          <div className="flex items-center gap-2">
            <Receipt size={18} className="text-orange-500" />
            <h1 className="text-lg font-bold text-stone-900 dark:text-white">{t("checkout")}</h1>
          </div>
          <span className="ms-auto text-sm text-stone-400 dark:text-gray-500">
            {order.table_number ? `${t("table")} ${order.table_number}` : t("to_go")}
          </span>
        </div>

        <div className="flex-1 flex items-start justify-center gap-6 p-8 flex-wrap">

          {/* Receipt card */}
          <div className="w-full max-w-sm">
            <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-sm
              border border-stone-200 dark:border-gray-800 overflow-hidden">

              <div className="bg-orange-500 px-6 py-5 text-center">
                <p className="text-white font-bold text-xl tracking-wide">{restaurantName}</p>
                <p className="text-orange-100 text-sm mt-0.5">Thank you for dining with us</p>
              </div>

              <div className="px-6 py-4 border-b border-dashed border-stone-200 dark:border-gray-700">
                <div className="flex justify-between text-sm">
                  <span className="text-stone-500 dark:text-gray-400">{t("order_summary")}</span>
                  <span className="font-semibold text-stone-800 dark:text-gray-200">
                    {order.table_number ? `${t("table")} ${order.table_number}` : t("to_go")}
                  </span>
                </div>
                <div className="flex justify-between text-sm mt-1">
                  <span className="text-stone-500 dark:text-gray-400">Date</span>
                  <span className="font-semibold text-stone-800 dark:text-gray-200">{dateStr}</span>
                </div>
                <div className="flex justify-between text-sm mt-1">
                  <span className="text-stone-500 dark:text-gray-400">Time</span>
                  <span className="font-semibold text-stone-800 dark:text-gray-200">{timeStr}</span>
                </div>
              </div>

              <div className="px-6 py-4 space-y-2 border-b border-dashed border-stone-200 dark:border-gray-700">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-start justify-between text-sm gap-2">
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-orange-50 dark:bg-orange-500/10
                          text-orange-500 text-xs font-bold flex items-center justify-center shrink-0">
                          {item.quantity}
                        </span>
                        <span className="text-stone-700 dark:text-gray-300">{item.name}</span>
                      </div>
                      {item.note && (
                        <p className="text-xs text-blue-500 dark:text-blue-400 ps-7 italic">{item.note}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-medium text-stone-900 dark:text-white block">
                        {fmtUSD(item.unit_price * item.quantity)}
                      </span>
                      <span className="text-stone-400 dark:text-gray-600 text-xs block leading-tight">
                        {fmtLBP(toLBP(item.unit_price * item.quantity))}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Subtotal / discount / total */}
              <div className="px-6 py-4 space-y-2">
                {order.discount > 0 && (() => {
                  const subtotal = order.items.reduce((s, i) => s + i.unit_price * i.quantity, 0);
                  return (
                    <>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-stone-500 dark:text-gray-400">{t("subtotal")}</span>
                        <span className="text-stone-700 dark:text-gray-300 font-medium">{fmtUSD(subtotal)}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-1.5 text-orange-600 dark:text-orange-400 font-medium">
                          <Tag size={12} />
                          {t("discount")}
                        </span>
                        <span className="text-orange-600 dark:text-orange-400 font-medium">
                          -{fmtUSD(order.discount)}
                        </span>
                      </div>
                      <div className="border-t border-dashed border-stone-200 dark:border-gray-700 pt-2" />
                    </>
                  );
                })()}
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-900 dark:text-white text-base">{t("total")}</span>
                  <div className="text-end">
                    <span className="font-bold text-2xl text-orange-500 dark:text-orange-400 block">
                      {fmtUSD(order.total)}
                    </span>
                    <span className="text-stone-400 dark:text-gray-500 text-sm block leading-tight">
                      {fmtLBP(toLBP(order.total))}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <button
              onClick={handlePrint}
              disabled={printing}
              className="w-full mt-3 flex items-center justify-center gap-2 py-3 rounded-2xl
                bg-white dark:bg-gray-900 text-stone-700 dark:text-gray-200
                border border-stone-200 dark:border-gray-700
                hover:bg-stone-50 dark:hover:bg-gray-800
                font-medium text-sm transition-colors disabled:opacity-40"
            >
              <Printer size={17} />
              {printing ? t("printing") : t("print_receipt")}
            </button>
            {printError && (
              <div className="mt-2 flex items-start gap-2 px-3 py-2 rounded-xl
                bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30">
                <AlertCircle size={14} className="text-red-500 shrink-0 mt-0.5" />
                <p className="text-xs text-red-600 dark:text-red-400">{printError}</p>
              </div>
            )}
          </div>

          {/* Payment panel */}
          <div className="w-full max-w-sm">
            <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-sm
              border border-stone-200 dark:border-gray-800 overflow-hidden">

              <div className="px-6 py-4 border-b border-stone-100 dark:border-gray-800 flex items-center gap-2">
                <Banknote size={16} className="text-orange-500" />
                <h2 className="font-semibold text-stone-800 dark:text-gray-100">Payment</h2>
              </div>

              <div className="px-6 py-5 space-y-4">
                {/* Total due */}
                <div className="flex justify-between items-center py-2 px-3
                  bg-stone-50 dark:bg-gray-800 rounded-xl">
                  <span className="text-stone-500 dark:text-gray-400 text-sm font-medium">Total Due</span>
                  <div className="text-right">
                    <span className="font-bold text-stone-900 dark:text-white">{fmtUSD(order.total)}</span>
                    <span className="block text-stone-400 dark:text-gray-500 text-xs leading-tight">
                      {fmtLBP(toLBP(order.total))}
                    </span>
                  </div>
                </div>

                {/* USD input */}
                <div>
                  <label className="block text-sm font-medium text-stone-600 dark:text-gray-400 mb-1.5">
                    Paid in USD
                  </label>
                  <div className="relative">
                    <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 dark:text-gray-500" />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={usdPaid}
                      onChange={(e) => setUsdPaid(e.target.value)}
                      className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-stone-200 dark:border-gray-700
                        bg-stone-50 dark:bg-gray-800 text-stone-900 dark:text-white text-sm
                        focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400"
                    />
                  </div>
                </div>

                {/* LBP input */}
                <div>
                  <label className="block text-sm font-medium text-stone-600 dark:text-gray-400 mb-1.5">
                    Paid in LBP
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 dark:text-gray-500 text-xs font-medium pointer-events-none">
                      LL
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      placeholder="0"
                      value={lbpPaid}
                      onChange={(e) => setLbpPaid(e.target.value)}
                      className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-stone-200 dark:border-gray-700
                        bg-stone-50 dark:bg-gray-800 text-stone-900 dark:text-white text-sm
                        focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400"
                    />
                  </div>
                </div>

                {/* Change / balance summary */}
                {hasPaid && (
                  <div className={`rounded-xl px-4 py-3 border ${
                    isUnderpaid
                      ? "bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30"
                      : isExact
                      ? "bg-green-50 dark:bg-green-500/10 border-green-200 dark:border-green-500/30"
                      : "bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30"
                  }`}>
                    {isUnderpaid && (
                      <>
                        <p className={`text-xs font-semibold uppercase tracking-wide mb-1
                          text-red-500 dark:text-red-400`}>
                          Still Owes
                        </p>
                        <p className="font-bold text-red-600 dark:text-red-400">
                          {fmtUSD(Math.abs(changeUSD))}
                        </p>
                        <p className="text-red-400 dark:text-red-500 text-xs leading-tight">
                          {fmtLBP(Math.abs(changeUSD) * rate)}
                        </p>
                      </>
                    )}
                    {isExact && (
                      <p className="font-semibold text-green-600 dark:text-green-400 text-sm">
                        Exact payment
                      </p>
                    )}
                    {isOverpaid && (
                      <>
                        <p className="text-xs font-semibold uppercase tracking-wide mb-1
                          text-blue-500 dark:text-blue-400">
                          Change
                        </p>
                        <p className="font-bold text-blue-700 dark:text-blue-300">
                          {fmtUSD(changeUSD)}
                        </p>
                        <p className="text-blue-400 dark:text-blue-500 text-xs leading-tight">
                          {fmtLBP(changeUSD * rate)}
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Confirm button */}
            <button
              onClick={handleConfirm}
              disabled={confirming || (hasPaid && isUnderpaid)}
              className="w-full mt-3 flex items-center justify-center gap-2 py-3.5 rounded-2xl
                bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm
                disabled:opacity-40 transition-colors shadow-md shadow-orange-500/20
                active:scale-[0.98]"
            >
              <CheckCircle size={17} />
              {confirming ? t("loading") : t("confirm_payment")}
            </button>
          </div>

        </div>
      </div>

    </>
  );
}
