import { useEffect, useState, useCallback, useRef } from "react";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import {
  TrendingDown, Plus, Pencil, Trash2, X,
  ChevronLeft, ChevronRight, Paperclip, ImagePlus, FileText,
} from "lucide-react";
import {
  Supplier, Expense,
  EXPENSE_CATEGORIES, PAYMENT_METHODS,
  PaymentMethod, ExpenseCategory, CATEGORY_COLORS,
} from "../types/expenses";
import { Modal } from "../components/menu/Modal";

// ── Helpers ───────────────────────────────────────────────────────────────────

function currentYM() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function todayIso() { return new Date().toISOString().slice(0, 10); }

function isImagePath(p: string) {
  return /\.(jpe?g|png|webp|gif)$/i.test(p);
}

// ── Form state ────────────────────────────────────────────────────────────────

type FormState = {
  expense_date: string;
  amount: string;
  category: ExpenseCategory;
  supplier_id: string | null;
  vendor_name: string;
  description: string;
  payment_method: PaymentMethod;
  receipt_path: string | null;
};

const emptyForm = (): FormState => ({
  expense_date: todayIso(),
  amount: '',
  category: 'Food & Beverage',
  supplier_id: null,
  vendor_name: '',
  description: '',
  payment_method: 'cash',
  receipt_path: null,
});

// ── Component ─────────────────────────────────────────────────────────────────

export function Expenses() {
  const { user } = useAuth();
  const { t, lang } = useLanguage();

  const locale = lang === "ar" ? "ar" : "en-GB";

  function ymLabel(ym: string) {
    const [y, m] = ym.split('-');
    const date = new Date(parseInt(y), parseInt(m) - 1, 1);
    return date.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  }

  function formatDate(s: string) {
    const [y, m, d] = s.split('-');
    const date = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
    return date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  // list state
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [listLoading, setListLoading] = useState(true);

  // filter
  const [filterYM, setFilterYM] = useState(currentYM);
  const [showAll, setShowAll] = useState(false);

  // modals
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Expense | null>(null);

  // form
  const [form, setForm] = useState<FormState>(emptyForm);
  const [vendorInput, setVendorInput] = useState('');
  const [suppDropdown, setSuppDropdown] = useState(false);
  const [addingSupplier, setAddingSupplier] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const vendorRef = useRef<HTMLDivElement>(null);

  // ── Data loading ────────────────────────────────────────────────────────────

  const loadExpenses = useCallback(async () => {
    setListLoading(true);
    try {
      const data = await invoke<Expense[]>('get_expenses', {
        month: showAll ? null : filterYM,
      });
      setExpenses(data);
    } finally {
      setListLoading(false);
    }
  }, [showAll, filterYM]);

  useEffect(() => { loadExpenses(); }, [loadExpenses]);

  useEffect(() => {
    invoke<Supplier[]>('get_suppliers').then(setSuppliers);
  }, []);

  // ── Supplier combobox ───────────────────────────────────────────────────────

  const filteredSuppliers = vendorInput.trim().length > 0
    ? suppliers.filter(s => s.name.toLowerCase().includes(vendorInput.toLowerCase()))
    : suppliers;

  const exactMatch = suppliers.find(
    s => s.name.toLowerCase() === vendorInput.trim().toLowerCase()
  );

  const canAddSupplier = vendorInput.trim().length > 0 && !exactMatch;

  function selectSupplier(s: Supplier) {
    setForm(f => ({ ...f, supplier_id: s.id, vendor_name: s.name }));
    setVendorInput(s.name);
    setSuppDropdown(false);
  }

  function clearVendor() {
    setForm(f => ({ ...f, supplier_id: null, vendor_name: '' }));
    setVendorInput('');
  }

  async function handleAddSupplier() {
    if (!vendorInput.trim() || addingSupplier) return;
    setAddingSupplier(true);
    try {
      const s = await invoke<Supplier>('create_supplier', { name: vendorInput.trim() });
      setSuppliers(prev => [...prev, s].sort((a, b) => a.name.localeCompare(b.name)));
      selectSupplier(s);
    } finally {
      setAddingSupplier(false);
    }
  }

  // ── Receipt picker ──────────────────────────────────────────────────────────

  async function pickReceipt() {
    const selected = await open({
      multiple: false,
      filters: [{ name: 'Receipt', extensions: ['jpg', 'jpeg', 'png', 'webp', 'pdf'] }],
    });
    if (!selected) return;
    const path = typeof selected === 'string' ? selected : selected[0];
    const saved = await invoke<string>('save_expense_receipt', { srcPath: path });
    setForm(f => ({ ...f, receipt_path: saved }));
  }

  // ── Form open/close ─────────────────────────────────────────────────────────

  function openCreate() {
    setForm(emptyForm());
    setVendorInput('');
    setFormError('');
    setEditing(null);
    setShowForm(true);
  }

  function openEdit(e: Expense) {
    const resolvedVendor =
      e.vendor_name ??
      (e.supplier_id ? suppliers.find(s => s.id === e.supplier_id)?.name ?? '' : '');

    setForm({
      expense_date: e.expense_date,
      amount: e.amount.toFixed(2),
      category: e.category,
      supplier_id: e.supplier_id,
      vendor_name: e.vendor_name ?? '',
      description: e.description ?? '',
      payment_method: e.payment_method,
      receipt_path: e.receipt_path,
    });
    setVendorInput(resolvedVendor);
    setFormError('');
    setEditing(e);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditing(null);
    setForm(emptyForm());
    setVendorInput('');
    setFormError('');
    setSuppDropdown(false);
  }

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm(f => ({ ...f, [key]: value }));
    setFormError('');
  }

  // ── Save / Delete ───────────────────────────────────────────────────────────

  async function handleSave() {
    if (!form.expense_date) { setFormError(t("date_required")); return; }
    const amount = parseFloat(form.amount);
    if (isNaN(amount) || amount <= 0) { setFormError(t("amount_invalid")); return; }

    setSaving(true);
    setFormError('');
    try {
      const common = {
        expenseDate: form.expense_date,
        amount,
        category: form.category,
        supplierId: form.supplier_id,
        vendorName: form.vendor_name.trim() || null,
        description: form.description.trim() || null,
        paymentMethod: form.payment_method,
        receiptPath: form.receipt_path,
      };

      if (editing) {
        await invoke<Expense>('update_expense', { id: editing.id, ...common });
      } else {
        await invoke<Expense>('create_expense', { ...common, createdBy: user!.id });
      }
      await loadExpenses();
      closeForm();
    } catch (e) {
      setFormError(String(e));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await invoke('delete_expense', { id: confirmDelete.id });
      setConfirmDelete(null);
      await loadExpenses();
    } finally {
      setDeleting(false);
    }
  }

  // ── Derived ─────────────────────────────────────────────────────────────────

  const total = expenses.reduce((s, e) => s + e.amount, 0);

  // ── Render ──────────────────────────────────────────────────────────────────

  const inputCls = `w-full px-3 py-2.5 rounded-xl text-sm
    bg-stone-50 dark:bg-gray-800
    border border-stone-200 dark:border-gray-700
    text-stone-900 dark:text-white
    placeholder:text-stone-400 dark:placeholder:text-gray-500
    focus:outline-none focus:ring-2 focus:ring-orange-400 transition-all`;

  const labelCls = "block text-sm font-medium text-stone-700 dark:text-gray-300 mb-1.5";

  return (
    <div className="flex flex-col h-full bg-stone-50 dark:bg-gray-950">

      {/* ── Header ────────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-4 px-6 py-4 bg-white dark:bg-gray-900
        border-b border-stone-200 dark:border-gray-800 shrink-0">

        {/* Title */}
        <div className="flex items-center gap-2">
          <TrendingDown size={18} className="text-orange-500" />
          <h1 className="text-lg font-bold text-stone-900 dark:text-white">{t("nav_expenses")}</h1>
        </div>

        {/* Month navigator */}
        <div className="flex items-center gap-1 ms-4">
          {!showAll && (
            <>
              <button
                onClick={() => setFilterYM(ym => shiftMonth(ym, -1))}
                className="w-7 h-7 rounded-lg flex items-center justify-center
                  text-stone-400 hover:bg-stone-100 dark:hover:bg-gray-800
                  hover:text-stone-700 dark:hover:text-gray-200 transition-colors"
              >
                <ChevronLeft size={16} className="rtl:rotate-180" />
              </button>
              <span className="text-sm font-medium text-stone-700 dark:text-gray-200 w-36 text-center">
                {ymLabel(filterYM)}
              </span>
              <button
                onClick={() => setFilterYM(ym => shiftMonth(ym, +1))}
                className="w-7 h-7 rounded-lg flex items-center justify-center
                  text-stone-400 hover:bg-stone-100 dark:hover:bg-gray-800
                  hover:text-stone-700 dark:hover:text-gray-200 transition-colors"
              >
                <ChevronRight size={16} className="rtl:rotate-180" />
              </button>
            </>
          )}
          <button
            onClick={() => setShowAll(v => !v)}
            className={`ms-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
              showAll
                ? 'bg-orange-500 text-white'
                : 'bg-stone-100 dark:bg-gray-800 text-stone-500 dark:text-gray-400 hover:bg-stone-200 dark:hover:bg-gray-700'
            }`}
          >
            {t("all_time")}
          </button>
        </div>

        {/* Total */}
        <div className="ms-auto flex items-center gap-2">
          {!listLoading && (
            <span className="text-sm text-stone-400 dark:text-gray-500">
              {expenses.length} {expenses.length === 1 ? t("entry_one") : t("entry_many")} ·{' '}
              <span className="font-semibold text-stone-700 dark:text-gray-200">
                ${total.toFixed(2)}
              </span>
            </span>
          )}
          <button
            onClick={openCreate}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl
              bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium
              transition-colors shadow-sm shadow-orange-500/30"
          >
            <Plus size={15} />
            {t("add_expense")}
          </button>
        </div>
      </div>

      {/* ── List ──────────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto">
        {listLoading ? (
          <div className="flex items-center justify-center h-64 text-stone-400 dark:text-gray-600">
            {t("loading")}
          </div>
        ) : expenses.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 gap-3
            text-stone-400 dark:text-gray-600">
            <TrendingDown size={40} className="opacity-30" />
            <p className="text-sm">
              {showAll ? t("no_expenses_all") : `${t("no_expenses_for")} ${ymLabel(filterYM)}.`}
            </p>
            <button
              onClick={openCreate}
              className="text-orange-500 hover:text-orange-600 text-sm font-medium
                underline underline-offset-2 transition-colors"
            >
              {t("add_first_expense")}
            </button>
          </div>
        ) : (
          <table className="w-full">
            <thead className="sticky top-0 bg-white dark:bg-gray-900 z-10
              border-b border-stone-200 dark:border-gray-800">
              <tr>
                {[t("date_label"), t("category_label"), t("col_vendor"), t("notes_label"), t("amount_label"), t("col_method"), t("col_by"), ''].map((h, i) => (
                  <th key={i}
                    className={`px-4 py-3 text-xs font-medium text-stone-400 dark:text-gray-500
                      ${h === t("amount_label") ? 'text-end' : 'text-start'}
                      ${h === '' ? 'w-24' : ''}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-gray-800/60">
              {expenses.map(e => (
                <tr key={e.id}
                  className="hover:bg-white dark:hover:bg-gray-900/60 transition-colors">

                  {/* Date */}
                  <td className="px-4 py-3 text-sm text-stone-500 dark:text-gray-400 whitespace-nowrap">
                    {formatDate(e.expense_date)}
                  </td>

                  {/* Category */}
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap
                      ${CATEGORY_COLORS[e.category]}`}>
                      {e.category}
                    </span>
                  </td>

                  {/* Vendor */}
                  <td className="px-4 py-3 text-sm text-stone-800 dark:text-gray-200 max-w-[160px]">
                    <span className="truncate block">
                      {e.vendor_name || <span className="text-stone-300 dark:text-gray-700">—</span>}
                    </span>
                  </td>

                  {/* Notes */}
                  <td className="px-4 py-3 text-sm text-stone-400 dark:text-gray-500 max-w-xs">
                    <span className="truncate block">{e.description ?? ''}</span>
                  </td>

                  {/* Amount */}
                  <td className="px-4 py-3 text-sm font-semibold text-stone-900 dark:text-white
                    text-end whitespace-nowrap">
                    ${e.amount.toFixed(2)}
                  </td>

                  {/* Payment method */}
                  <td className="px-4 py-3 text-sm text-stone-500 dark:text-gray-400 whitespace-nowrap">
                    {PAYMENT_METHODS.find(p => p.value === e.payment_method)?.label ?? e.payment_method}
                  </td>

                  {/* Entered by */}
                  <td className="px-4 py-3 text-xs text-stone-400 dark:text-gray-500 whitespace-nowrap">
                    {e.created_by_name}
                  </td>

                  {/* Actions */}
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {e.receipt_path && (
                        <span title={t("receipt_label")}
                          className="w-6 h-6 flex items-center justify-center text-stone-400 dark:text-gray-500">
                          <Paperclip size={13} />
                        </span>
                      )}
                      <button
                        onClick={() => openEdit(e)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center
                          text-stone-400 dark:text-gray-500
                          hover:text-orange-500 hover:bg-orange-50
                          dark:hover:text-orange-400 dark:hover:bg-orange-500/10
                          transition-colors"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        onClick={() => setConfirmDelete(e)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center
                          text-stone-400 dark:text-gray-500
                          hover:text-red-500 hover:bg-red-50
                          dark:hover:text-red-400 dark:hover:bg-red-500/10
                          transition-colors"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Add / Edit modal ───────────────────────────────────────────────────── */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center
            bg-black/40 dark:bg-black/60 backdrop-blur-sm"
          onClick={e => { if (e.target === e.currentTarget) closeForm(); }}
        >
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl
            w-full max-w-lg mx-4 border border-stone-200 dark:border-gray-700
            flex flex-col max-h-[92vh]
            animate-in fade-in-0 zoom-in-95 duration-150">

            {/* Modal header */}
            <div className="flex items-center justify-between px-6 py-4
              border-b border-stone-100 dark:border-gray-800 shrink-0">
              <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                {editing ? t("edit_expense") : t("new_expense")}
              </h2>
              <button
                onClick={closeForm}
                className="w-8 h-8 rounded-lg flex items-center justify-center
                  text-stone-400 hover:bg-stone-100 dark:hover:bg-gray-800
                  hover:text-stone-600 dark:hover:text-gray-300 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable body */}
            <div className="px-6 py-5 overflow-y-auto flex flex-col gap-4">

              {/* Date + Amount */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>{t("date_label")} <span className="text-red-400">*</span></label>
                  <input
                    type="date"
                    value={form.expense_date}
                    onChange={e => setField('expense_date', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>{t("amount_label")} <span className="text-red-400">*</span></label>
                  <div className="relative">
                    <span className="absolute start-3 top-1/2 -translate-y-1/2
                      text-stone-400 dark:text-gray-500 text-sm font-medium">$</span>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={form.amount}
                      onChange={e => setField('amount', e.target.value)}
                      placeholder="0.00"
                      className={`${inputCls} ps-7`}
                    />
                  </div>
                </div>
              </div>

              {/* Category */}
              <div>
                <label className={labelCls}>{t("category_label")} <span className="text-red-400">*</span></label>
                <select
                  value={form.category}
                  onChange={e => setField('category', e.target.value as ExpenseCategory)}
                  className={inputCls}
                >
                  {EXPENSE_CATEGORIES.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              {/* Vendor / Supplier combobox */}
              <div>
                <label className={labelCls}>
                  {t("vendor_supplier")}{' '}
                  <span className="text-stone-400 dark:text-gray-500 font-normal">({t("optional_label")})</span>
                </label>
                <div className="relative" ref={vendorRef}>
                  <div className="relative">
                    <input
                      type="text"
                      value={vendorInput}
                      onChange={e => {
                        setVendorInput(e.target.value);
                        setForm(f => ({ ...f, supplier_id: null, vendor_name: e.target.value }));
                        setSuppDropdown(true);
                      }}
                      onFocus={() => setSuppDropdown(true)}
                      onBlur={() => setTimeout(() => setSuppDropdown(false), 150)}
                      placeholder={t("pick_supplier")}
                      className={inputCls}
                    />
                    {vendorInput && (
                      <button
                        type="button"
                        onClick={clearVendor}
                        className="absolute end-3 top-1/2 -translate-y-1/2
                          text-stone-400 hover:text-stone-600 dark:hover:text-gray-300 transition-colors"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {suppDropdown && (
                    <div className="absolute top-full start-0 end-0 z-50 mt-1
                      bg-white dark:bg-gray-800 rounded-xl border border-stone-200
                      dark:border-gray-700 shadow-lg max-h-44 overflow-y-auto">

                      {filteredSuppliers.map(s => (
                        <button
                          key={s.id}
                          type="button"
                          onMouseDown={e => { e.preventDefault(); selectSupplier(s); }}
                          className={`w-full text-start px-3 py-2 text-sm
                            hover:bg-stone-50 dark:hover:bg-gray-700 transition-colors
                            ${form.supplier_id === s.id
                              ? 'text-orange-500 font-medium'
                              : 'text-stone-800 dark:text-gray-200'
                            }`}
                        >
                          {s.name}
                        </button>
                      ))}

                      {canAddSupplier && (
                        <button
                          type="button"
                          onMouseDown={e => { e.preventDefault(); handleAddSupplier(); }}
                          disabled={addingSupplier}
                          className="w-full text-start px-3 py-2 text-sm font-medium
                            text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-500/10
                            transition-colors border-t border-stone-100 dark:border-gray-700
                            disabled:opacity-50"
                        >
                          {addingSupplier
                            ? t("adding_dots")
                            : `+ ${vendorInput.trim()}`}
                        </button>
                      )}

                      {filteredSuppliers.length === 0 && !canAddSupplier && (
                        <p className="px-3 py-2 text-sm text-stone-400 dark:text-gray-500">
                          {t("no_suppliers")}
                        </p>
                      )}
                    </div>
                  )}
                </div>
                {form.supplier_id && (
                  <p className="mt-1 text-xs text-stone-400 dark:text-gray-500">
                    {t("linked_supplier")}
                  </p>
                )}
              </div>

              {/* Description */}
              <div>
                <label className={labelCls}>
                  {t("notes_label")}{' '}
                  <span className="text-stone-400 dark:text-gray-500 font-normal">({t("optional_label")})</span>
                </label>
                <textarea
                  value={form.description}
                  onChange={e => setField('description', e.target.value)}
                  rows={2}
                  className={`${inputCls} resize-none`}
                />
              </div>

              {/* Payment method */}
              <div>
                <label className={labelCls}>{t("payment_method_label")} <span className="text-red-400">*</span></label>
                <div className="flex gap-1 p-1 bg-stone-100 dark:bg-gray-800 rounded-xl">
                  {PAYMENT_METHODS.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setField('payment_method', value as PaymentMethod)}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all
                        ${form.payment_method === value
                          ? 'bg-white dark:bg-gray-700 text-stone-900 dark:text-white shadow-sm'
                          : 'text-stone-500 dark:text-gray-400 hover:text-stone-700 dark:hover:text-gray-200'
                        }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Receipt */}
              <div>
                <label className={labelCls}>
                  {t("receipt_label")}{' '}
                  <span className="text-stone-400 dark:text-gray-500 font-normal">({t("optional_label")})</span>
                </label>
                {form.receipt_path ? (
                  <div className="flex items-center gap-3 px-3 py-2.5
                    bg-stone-50 dark:bg-gray-800 rounded-xl
                    border border-stone-200 dark:border-gray-700">
                    {isImagePath(form.receipt_path) ? (
                      <img
                        src={convertFileSrc(form.receipt_path)}
                        alt={t("receipt_label")}
                        className="w-12 h-12 object-cover rounded-lg shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-stone-100 dark:bg-gray-700
                        flex items-center justify-center shrink-0">
                        <FileText size={20} className="text-stone-400 dark:text-gray-500" />
                      </div>
                    )}
                    <p className="flex-1 text-xs text-stone-500 dark:text-gray-400 truncate">
                      {form.receipt_path.split(/[\\/]/).pop()}
                    </p>
                    <button
                      type="button"
                      onClick={() => setField('receipt_path', null)}
                      className="shrink-0 text-stone-400 hover:text-red-500 transition-colors"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={pickReceipt}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl
                      border-2 border-dashed border-stone-200 dark:border-gray-700
                      hover:border-orange-400 dark:hover:border-orange-500
                      text-stone-400 dark:text-gray-600
                      hover:text-orange-500 dark:hover:text-orange-400
                      transition-colors text-sm"
                  >
                    <ImagePlus size={17} />
                    {t("attach_receipt")}
                  </button>
                )}
              </div>

              {formError && (
                <p className="text-red-500 dark:text-red-400 text-sm">{formError}</p>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 pb-5 pt-2 flex gap-2 shrink-0
              border-t border-stone-100 dark:border-gray-800">
              <button
                onClick={closeForm}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium
                  bg-stone-100 dark:bg-gray-800 text-stone-600 dark:text-gray-300
                  hover:bg-stone-200 dark:hover:bg-gray-700 transition-colors"
              >
                {t("cancel")}
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium
                  bg-orange-500 hover:bg-orange-600 text-white
                  disabled:opacity-40 transition-colors"
              >
                {saving ? t("saving_dots") : editing ? t("save_changes") : t("add_expense")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete confirmation ────────────────────────────────────────────────── */}
      {confirmDelete && (
        <Modal title={t("delete_expense")} onClose={() => setConfirmDelete(null)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-stone-600 dark:text-gray-400">
              <span className="font-semibold text-stone-900 dark:text-white">
                ${confirmDelete.amount.toFixed(2)}
              </span>{' '}
              {confirmDelete.category} — {formatDate(confirmDelete.expense_date)}.{' '}
              {t("cant_undo")}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmDelete(null)}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium
                  bg-stone-100 dark:bg-gray-800 text-stone-600 dark:text-gray-300
                  hover:bg-stone-200 dark:hover:bg-gray-700 transition-colors"
              >
                {t("cancel")}
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium
                  bg-red-500 hover:bg-red-600 text-white
                  disabled:opacity-40 transition-colors"
              >
                {deleting ? t("deleting_dots") : t("delete_btn")}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
