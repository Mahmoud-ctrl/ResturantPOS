import { useState, useRef, useEffect } from "react";
import { Minus, Plus, ShoppingCart, Receipt, Tag, X, MessageSquare } from "lucide-react";
import { Order } from "../../types/pos";
import { useCurrency } from "../../context/CurrencyContext";
import { useLanguage } from "../../context/LanguageContext";

interface Props {
  order: Order | null;
  onUpdateQty: (orderItemId: string, qty: number) => void;
  onSetDiscount: (amount: number) => void;
  onSetNote: (orderItemId: string, note: string) => void;
  onCheckout: () => void;
  loading: boolean;
}

export function OrderPanel({ order, onUpdateQty, onSetDiscount, onSetNote, onCheckout, loading }: Props) {
  const { fmtUSD, fmtLBP, toLBP } = useCurrency();
  const { t } = useLanguage();

  // Discount state
  const [editingDiscount, setEditingDiscount] = useState(false);
  const [discountInput, setDiscountInput] = useState("");
  const discountRef = useRef<HTMLInputElement>(null);

  // Note state — tracks which item is being edited
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const noteRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (editingDiscount) discountRef.current?.focus(); }, [editingDiscount]);
  useEffect(() => { if (editingNoteId) noteRef.current?.focus(); }, [editingNoteId]);

  function openDiscount() {
    setDiscountInput(order?.discount ? String(order.discount) : "");
    setEditingDiscount(true);
  }
  function applyDiscount() {
    onSetDiscount(parseFloat(discountInput) || 0);
    setEditingDiscount(false);
  }
  function removeDiscount() {
    onSetDiscount(0);
    setEditingDiscount(false);
    setDiscountInput("");
  }

  function openNote(itemId: string, current: string | null) {
    setEditingNoteId(itemId);
    setNoteInput(current ?? "");
  }
  function applyNote() {
    if (editingNoteId) onSetNote(editingNoteId, noteInput);
    setEditingNoteId(null);
  }
  function cancelNote() {
    setEditingNoteId(null);
    setNoteInput("");
  }

  if (!order) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3
        bg-stone-50 dark:bg-gray-950 text-stone-400 dark:text-gray-600">
        <div className="w-16 h-16 rounded-2xl bg-stone-100 dark:bg-gray-800
          flex items-center justify-center">
          <ShoppingCart size={28} className="text-stone-300 dark:text-gray-600" />
        </div>
        <div className="text-center">
          <p className="text-sm font-medium text-stone-500 dark:text-gray-500">{t("no_table")}</p>
          <p className="text-xs text-stone-400 dark:text-gray-600 mt-0.5">{t("pick_table")}</p>
        </div>
      </div>
    );
  }

  const label = order.table_number ? `${t("table")} ${order.table_number}` : t("to_go");
  const subtotal = order.items.reduce((s, i) => s + i.unit_price * i.quantity, 0);
  const hasDiscount = order.discount > 0;

  return (
    <div className="flex flex-col h-full bg-stone-50 dark:bg-gray-950">

      {/* Header */}
      <div className="px-4 py-4 bg-white dark:bg-gray-900 border-b border-stone-200 dark:border-gray-800">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-white">{label}</h2>
            <p className="text-xs text-stone-400 dark:text-gray-500 mt-0.5">
              {order.items.length} {order.items.length === 1 ? t("item_one") : t("item_many")}
            </p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-orange-50 dark:bg-orange-500/10 flex items-center justify-center">
            <ShoppingCart size={16} className="text-orange-500" />
          </div>
        </div>
      </div>

      {/* Items list */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
        {order.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-center gap-2">
            <p className="text-sm text-stone-400 dark:text-gray-600">{t("no_items_yet")}</p>
            <p className="text-xs text-stone-300 dark:text-gray-700">{t("tap_item")}</p>
          </div>
        ) : (
          order.items.map((item) => {
            const isEditingThisNote = editingNoteId === item.id;
            return (
              <div
                key={item.id}
                className="bg-white dark:bg-gray-900 rounded-xl border border-stone-100 dark:border-gray-800 overflow-hidden"
              >
                {/* Main row */}
                <div className="flex items-center gap-2 px-3 py-2.5">
                  <div className="flex-1 min-w-0">
                    <p className="text-stone-800 dark:text-gray-100 text-sm font-medium truncate">
                      {item.name}
                    </p>
                    <p className="text-stone-400 dark:text-gray-500 text-xs">
                      {fmtUSD(item.unit_price)}
                      <span className="ms-1 text-[10px]">{fmtLBP(toLBP(item.unit_price))}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => onUpdateQty(item.id, item.quantity - 1)}
                      disabled={loading}
                      className="w-6 h-6 rounded-lg bg-stone-100 dark:bg-gray-800
                        text-stone-500 dark:text-gray-400 hover:bg-red-50 dark:hover:bg-red-500/10
                        hover:text-red-500 dark:hover:text-red-400
                        flex items-center justify-center transition-colors disabled:opacity-40"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="text-stone-800 dark:text-gray-100 text-sm font-semibold w-4 text-center">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => onUpdateQty(item.id, item.quantity + 1)}
                      disabled={loading}
                      className="w-6 h-6 rounded-lg bg-stone-100 dark:bg-gray-800
                        text-stone-500 dark:text-gray-400 hover:bg-orange-50 dark:hover:bg-orange-500/10
                        hover:text-orange-500 dark:hover:text-orange-400
                        flex items-center justify-center transition-colors disabled:opacity-40"
                    >
                      <Plus size={12} />
                    </button>
                  </div>

                  <div className="w-16 text-end shrink-0">
                    <span className="text-orange-500 dark:text-orange-400 text-sm font-bold block">
                      {fmtUSD(item.unit_price * item.quantity)}
                    </span>
                    <span className="text-stone-400 dark:text-gray-600 text-[10px] block leading-tight">
                      {fmtLBP(toLBP(item.unit_price * item.quantity))}
                    </span>
                  </div>
                </div>

                {/* Note row */}
                {isEditingThisNote ? (
                  <div className="flex items-center gap-2 px-3 pb-2.5 pt-0">
                    <MessageSquare size={11} className="text-blue-400 shrink-0" />
                    <input
                      ref={noteRef}
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") applyNote();
                        if (e.key === "Escape") cancelNote();
                      }}
                      onBlur={applyNote}
                      placeholder={t("note_placeholder")}
                      className="flex-1 text-xs bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300
                        border border-blue-200 dark:border-blue-500/30 rounded-lg px-2 py-1
                        outline-none placeholder:text-blue-300 dark:placeholder:text-blue-700"
                    />
                    <button onClick={cancelNote} className="text-stone-300 dark:text-gray-600 hover:text-stone-500 transition-colors">
                      <X size={12} />
                    </button>
                  </div>
                ) : item.note ? (
                  <button
                    onClick={() => openNote(item.id, item.note)}
                    className="w-full flex items-center gap-1.5 px-3 pb-2.5 pt-0 text-start group"
                  >
                    <MessageSquare size={11} className="text-blue-400 shrink-0" />
                    <span className="text-xs text-blue-600 dark:text-blue-400 truncate flex-1">
                      {item.note}
                    </span>
                    <X
                      size={11}
                      className="shrink-0 text-stone-300 dark:text-gray-600 opacity-0 group-hover:opacity-100
                        hover:text-red-400 transition-all"
                      onClick={(e) => { e.stopPropagation(); onSetNote(item.id, ""); }}
                    />
                  </button>
                ) : (
                  <button
                    onClick={() => openNote(item.id, null)}
                    className="w-full flex items-center gap-1.5 px-3 pb-2 pt-0 text-start
                      text-[11px] text-stone-300 dark:text-gray-700 hover:text-blue-400
                      dark:hover:text-blue-500 transition-colors"
                  >
                    <MessageSquare size={11} />
                    {t("add_note")}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-4 bg-white dark:bg-gray-900 border-t border-stone-200 dark:border-gray-800 space-y-3">

        {/* Discount row */}
        {order.items.length > 0 && (
          editingDiscount ? (
            <div className="flex items-center gap-2 bg-orange-50 dark:bg-orange-500/10
              border border-orange-200 dark:border-orange-500/30 rounded-xl px-3 py-2">
              <Tag size={13} className="text-orange-500 shrink-0" />
              <span className="text-xs font-medium text-orange-700 dark:text-orange-300 shrink-0">
                {t("discount")} $
              </span>
              <input
                ref={discountRef}
                type="number"
                min="0"
                step="0.5"
                placeholder="0.00"
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") applyDiscount(); if (e.key === "Escape") setEditingDiscount(false); }}
                className="flex-1 bg-transparent text-sm font-semibold text-orange-700 dark:text-orange-200
                  outline-none w-0 min-w-0 placeholder:text-orange-300 dark:placeholder:text-orange-700"
              />
              <button onClick={applyDiscount} className="text-xs font-bold text-orange-600 dark:text-orange-400 hover:text-orange-700 transition-colors">
                {t("apply")}
              </button>
              <button onClick={() => setEditingDiscount(false)} className="text-stone-400 dark:text-gray-600 hover:text-stone-600 transition-colors">
                <X size={13} />
              </button>
            </div>
          ) : hasDiscount ? (
            <div className="flex items-center gap-2">
              <Tag size={13} className="text-orange-500 shrink-0" />
              <span className="text-xs font-medium text-orange-600 dark:text-orange-400 flex-1">{t("discount")}</span>
              <span className="text-sm font-bold text-orange-600 dark:text-orange-400">-{fmtUSD(order.discount)}</span>
              <button onClick={openDiscount} className="text-xs text-stone-400 dark:text-gray-500 hover:text-stone-600 transition-colors ms-1">✎</button>
              <button onClick={removeDiscount} className="text-stone-300 dark:text-gray-600 hover:text-red-400 transition-colors">
                <X size={13} />
              </button>
            </div>
          ) : (
            <button
              onClick={openDiscount}
              className="flex items-center gap-1.5 text-xs text-stone-400 dark:text-gray-500
                hover:text-orange-500 dark:hover:text-orange-400 transition-colors"
            >
              <Tag size={12} />
              {t("add_discount")}
            </button>
          )
        )}

        {/* Subtotal (only when discount active) */}
        {hasDiscount && (
          <div className="flex justify-between items-center">
            <span className="text-stone-400 dark:text-gray-500 text-sm">{t("subtotal")}</span>
            <span className="text-stone-500 dark:text-gray-400 text-sm">{fmtUSD(subtotal)}</span>
          </div>
        )}

        {/* Total */}
        <div className="flex justify-between items-center">
          <span className="text-stone-500 dark:text-gray-400 text-sm">
            {hasDiscount ? t("total") : t("subtotal")}
          </span>
          <div className="text-end">
            <span className="text-stone-900 dark:text-white font-bold text-lg block">
              {fmtUSD(order.total)}
            </span>
            <span className="text-stone-400 dark:text-gray-600 text-xs block leading-tight">
              {fmtLBP(toLBP(order.total))}
            </span>
          </div>
        </div>

        <button
          onClick={onCheckout}
          disabled={loading || order.items.length === 0}
          className="w-full py-3.5 bg-orange-500 hover:bg-orange-600 text-white
            font-semibold rounded-xl transition-all duration-150
            active:scale-[0.98] shadow-sm shadow-orange-500/30
            disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100
            flex items-center justify-center gap-2"
        >
          <Receipt size={18} />
          {t("checkout")}
        </button>
      </div>
    </div>
  );
}
