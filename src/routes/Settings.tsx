import React, { useState, useEffect, useRef } from "react";
import {
  DollarSign, Save, Check, ShoppingBag, Printer, RefreshCw,
  LayoutGrid, Pencil, Trash2, X, Plus, AlertCircle, ChevronRight,
  Store, Upload, Trash, Languages, Users, KeyRound, ShieldCheck, User,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { useCurrency } from "../context/CurrencyContext";
import { useLanguage } from "../context/LanguageContext";
import { useAuth } from "../context/AuthContext";
import type { TranslationKey } from "../i18n";

type Section = "branding" | "currency" | "printer" | "togo" | "tables" | "language" | "staff";

const SECTIONS: { id: Section; key: TranslationKey; icon: React.ReactNode }[] = [
  { id: "branding",  key: "branding",    icon: <Store       size={14} /> },
  { id: "currency",  key: "currency",    icon: <DollarSign  size={14} /> },
  { id: "printer",   key: "printer",     icon: <Printer     size={14} /> },
  { id: "togo",      key: "togo_orders", icon: <ShoppingBag size={14} /> },
  { id: "tables",    key: "tables_mgmt", icon: <LayoutGrid  size={14} /> },
  { id: "language",  key: "language",    icon: <Languages   size={14} /> },
  { id: "staff",     key: "staff",       icon: <Users       size={14} /> },
];

interface ManagedTable {
  id: string;
  number: number;
  capacity: number;
  active: boolean;
}

interface StaffMember {
  id: string;
  name: string;
  role: string;
}

export function Settings() {
  const [activeSection, setActiveSection] = useState<Section>("branding");
  const {
    rate, setRate,
    toGoEnabled, setToGoEnabled,
    selectedPrinter, setSelectedPrinter,
    restaurantName, setRestaurantName,
    restaurantLogo, setRestaurantLogo,
  } = useCurrency();
  const { t: tr, lang, toggleLang } = useLanguage();
  const { user: currentUser } = useAuth();

  // Branding
  const [nameInput, setNameInput] = useState(restaurantName);
  const [nameSaved, setNameSaved] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [inputVal, setInputVal] = useState(String(rate));
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(false);

  const [printers, setPrinters] = useState<string[]>([]);
  const [printersLoading, setPrintersLoading] = useState(false);
  const [testPrinting, setTestPrinting] = useState(false);
  const [testResult, setTestResult] = useState<"ok" | "err" | null>(null);

  // Tables
  const [tables, setTables] = useState<ManagedTable[]>([]);
  const [tablesLoading, setTablesLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNum, setEditNum] = useState("");
  const [editCap, setEditCap] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [addNum, setAddNum] = useState("");
  const [addCap, setAddCap] = useState("4");
  const [tableErr, setTableErr] = useState<string | null>(null);

  // Staff
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffErr, setStaffErr] = useState<string | null>(null);
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "cashier">("cashier");
  const [newPin, setNewPin] = useState("");
  const [addStaffLoading, setAddStaffLoading] = useState(false);
  const [resetPinId, setResetPinId] = useState<string | null>(null);
  const [resetPinVal, setResetPinVal] = useState("");
  const [resetPinLoading, setResetPinLoading] = useState(false);
  const [resetPinErr, setResetPinErr] = useState<string | null>(null);

  useEffect(() => {
    loadPrinters();
    loadTables();
    loadStaff();
  }, []);

  async function loadPrinters() {
    setPrintersLoading(true);
    try {
      setPrinters(await invoke<string[]>("get_printers"));
    } finally {
      setPrintersLoading(false);
    }
  }

  function handleSaveName() {
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    setRestaurantName(trimmed);
    setNameSaved(true);
    setTimeout(() => setNameSaved(false), 2000);
  }

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result as string;
      if (result) setRestaurantLogo(result);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  async function handleTestPrint() {
    if (!selectedPrinter) return;
    setTestPrinting(true);
    setTestResult(null);
    try {
      await invoke("test_print", {
        printerName: selectedPrinter,
        restaurantName,
        restaurantLogo: restaurantLogo || null,
      });
      setTestResult("ok");
    } catch {
      setTestResult("err");
    } finally {
      setTestPrinting(false);
      setTimeout(() => setTestResult(null), 3000);
    }
  }

  function handleSave() {
    const parsed = Number(inputVal);
    if (!isNaN(parsed) && parsed > 0) {
      setRate(parsed);
      setError(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } else {
      setError(true);
    }
  }

  async function loadTables() {
    setTablesLoading(true);
    try {
      setTables(await invoke<ManagedTable[]>("get_tables_managed"));
    } finally {
      setTablesLoading(false);
    }
  }

  function startEdit(t: ManagedTable) {
    setEditingId(t.id);
    setEditNum(String(t.number));
    setEditCap(String(t.capacity));
    setTableErr(null);
    setShowAdd(false);
  }

  function cancelEdit() {
    setEditingId(null);
    setTableErr(null);
  }

  async function handleSaveEdit(id: string) {
    const num = parseInt(editNum);
    const cap = parseInt(editCap);
    if (isNaN(num) || num < 1) { setTableErr("Invalid table number"); return; }
    if (isNaN(cap) || cap < 1) { setTableErr("Invalid capacity"); return; }
    try {
      const t = await invoke<ManagedTable>("update_table", { id, number: num, capacity: cap });
      setTables(prev => prev.map(x => x.id === id ? t : x).sort((a, b) => a.number - b.number));
      setEditingId(null);
      setTableErr(null);
    } catch (e) {
      setTableErr(String(e));
    }
  }

  async function handleToggle(id: string) {
    try {
      const t = await invoke<ManagedTable>("toggle_table", { id });
      setTables(prev => prev.map(x => x.id === id ? t : x));
    } catch (e) {
      setTableErr(String(e));
    }
  }

  async function handleDeleteTable(id: string) {
    try {
      await invoke("delete_table", { id });
      setTables(prev => prev.filter(x => x.id !== id));
    } catch (e) {
      setTableErr(String(e));
    }
  }

  async function handleAddTable() {
    const num = parseInt(addNum);
    const cap = parseInt(addCap);
    if (isNaN(num) || num < 1) { setTableErr("Invalid table number"); return; }
    if (isNaN(cap) || cap < 1) { setTableErr("Invalid capacity"); return; }
    try {
      const t = await invoke<ManagedTable>("create_table", { number: num, capacity: cap });
      setTables(prev => [...prev, t].sort((a, b) => a.number - b.number));
      setAddNum(""); setAddCap("4"); setShowAdd(false); setTableErr(null);
    } catch (e) {
      setTableErr(String(e));
    }
  }

  // ── Staff handlers ────────────────────────────────────────────────────────────

  async function loadStaff() {
    setStaffLoading(true);
    try {
      setStaff(await invoke<StaffMember[]>("get_users"));
    } finally {
      setStaffLoading(false);
    }
  }

  function openAddStaff() {
    setNewName(""); setNewRole("cashier"); setNewPin("");
    setStaffErr(null); setShowAddStaff(true);
  }

  async function handleAddStaff() {
    if (!newName.trim()) { setStaffErr(tr("name_required_err")); return; }
    if (newPin.length !== 4 || !/^\d{4}$/.test(newPin)) { setStaffErr(tr("pin_4_digits")); return; }
    setAddStaffLoading(true);
    setStaffErr(null);
    try {
      await invoke("create_user", { name: newName.trim(), pin: newPin, role: newRole });
      await loadStaff();
      setShowAddStaff(false);
    } catch (e) {
      setStaffErr(String(e));
    } finally {
      setAddStaffLoading(false);
    }
  }

  async function handleDeleteStaff(id: string) {
    setStaffErr(null);
    try {
      await invoke("delete_user", { id });
      setStaff(prev => prev.filter(s => s.id !== id));
    } catch (e) {
      setStaffErr(String(e));
    }
  }

  async function handleToggleRole(member: StaffMember) {
    const newRole = member.role === "admin" ? "cashier" : "admin";
    setStaffErr(null);
    try {
      const updated = await invoke<StaffMember>("update_user_role", { id: member.id, role: newRole });
      setStaff(prev => prev.map(s => s.id === member.id ? updated : s));
    } catch (e) {
      setStaffErr(String(e));
    }
  }

  function openResetPin(id: string) {
    setResetPinId(id);
    setResetPinVal("");
    setResetPinErr(null);
  }

  async function handleResetPin() {
    if (!resetPinId) return;
    if (resetPinVal.length !== 4 || !/^\d{4}$/.test(resetPinVal)) {
      setResetPinErr(tr("pin_4_digits"));
      return;
    }
    setResetPinLoading(true);
    setResetPinErr(null);
    try {
      await invoke("reset_user_pin", { id: resetPinId, newPin: resetPinVal });
      setResetPinId(null);
    } catch (e) {
      setResetPinErr(String(e));
    } finally {
      setResetPinLoading(false);
    }
  }

  const activeSection_ = SECTIONS.find(s => s.id === activeSection);
  const activeLabel = activeSection_ ? tr(activeSection_.key) : "";

  return (
    <div className="flex h-screen w-full bg-slate-50 dark:bg-slate-950 p-4 gap-4 transition-colors duration-300 font-sans">

      {/* Left: Section nav */}
      <div className="w-64 shrink-0 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800/60 overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-4 py-4 border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/50">
          <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
            {tr("nav_settings")}
          </h3>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {SECTIONS.map((s) => {
            const active = s.id === activeSection;
            return (
              <div
                key={s.id}
                onClick={() => setActiveSection(s.id)}
                className={`group flex items-center gap-2 px-3 py-3 rounded-xl mb-1.5 cursor-pointer transition-all duration-200 border
                  ${active
                    ? "bg-orange-50/80 dark:bg-orange-500/10 border-orange-100 dark:border-orange-500/20 shadow-sm"
                    : "bg-transparent border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
              >
                <ChevronRight
                  size={14}
                  className={`shrink-0 transition-all duration-200 rtl:rotate-180 ${active ? "text-orange-500 translate-x-0.5 rtl:-translate-x-0.5" : "text-slate-300 dark:text-slate-700"}`}
                />
                <span className={`flex-1 text-sm font-semibold truncate transition-colors duration-200
                  ${active ? "text-orange-600 dark:text-orange-400" : "text-slate-700 dark:text-slate-300"}`}>
                  {tr(s.key)}
                </span>
                <span className={`shrink-0 transition-colors duration-200 ${active ? "text-orange-400 dark:text-orange-500" : "text-slate-300 dark:text-slate-700"}`}>
                  {s.icon}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Content */}
      <div className="flex-1 flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800/60 overflow-hidden">

        {/* Section header */}
        <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
          <span className="text-orange-500">{SECTIONS.find(s => s.id === activeSection)?.icon}</span>
          <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200">{activeLabel}</h2>

          {activeSection === "tables" && (
            <button
              onClick={() => { setShowAdd(v => !v); setEditingId(null); setTableErr(null); }}
              className="ms-auto w-8 h-8 rounded-xl bg-orange-500 hover:bg-orange-600 active:scale-95 flex items-center justify-center text-white transition-all shadow-sm shadow-orange-500/20"
            >
              <Plus size={16} />
            </button>
          )}
          {activeSection === "staff" && (
            <button
              onClick={openAddStaff}
              className="ms-auto w-8 h-8 rounded-xl bg-orange-500 hover:bg-orange-600 active:scale-95 flex items-center justify-center text-white transition-all shadow-sm shadow-orange-500/20"
            >
              <Plus size={16} />
            </button>
          )}
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto p-6">

          {/* ── Branding ── */}
          {activeSection === "branding" && (
            <div className="max-w-md space-y-6">
              <div>
                <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">
                  {tr("restaurant_name")}
                </label>
                <div className="flex gap-3">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => { setNameInput(e.target.value); setNameSaved(false); }}
                    onKeyDown={(e) => e.key === "Enter" && handleSaveName()}
                    placeholder="e.g. BEACH RESTAURANT"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800
                      bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm
                      placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20
                      focus:border-orange-500 transition-all shadow-inner"
                  />
                  <button
                    onClick={handleSaveName}
                    className={`px-4 py-2.5 rounded-xl text-white text-sm font-semibold
                      transition-all flex items-center gap-2 shrink-0 shadow-sm
                      ${nameSaved ? "bg-green-500 hover:bg-green-600 shadow-green-500/10" : "bg-orange-500 hover:bg-orange-600 shadow-orange-500/10"}`}
                  >
                    {nameSaved ? <Check size={15} /> : <Save size={15} />}
                    {nameSaved ? tr("saved") : tr("save")}
                  </button>
                </div>
                <p className="text-xs text-slate-400 dark:text-slate-600 mt-1.5">{tr("shown_on_receipts")}</p>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-3">
                  {tr("logo")}
                </label>
                {restaurantLogo ? (
                  <div className="space-y-3">
                    <div className="w-32 h-32 rounded-2xl border border-slate-200 dark:border-slate-800
                      bg-slate-50 dark:bg-slate-950 flex items-center justify-center overflow-hidden">
                      <img src={restaurantLogo} alt="Restaurant logo" className="max-w-full max-h-full object-contain p-2" />
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => logoInputRef.current?.click()}
                        className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold
                          bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300
                          hover:bg-slate-200 dark:hover:bg-slate-700 transition-all">
                        <Upload size={14} />{tr("replace")}
                      </button>
                      <button onClick={() => setRestaurantLogo("")}
                        className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold
                          bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400
                          hover:bg-red-100 dark:hover:bg-red-500/20 transition-all">
                        <Trash size={14} />{tr("remove")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button onClick={() => logoInputRef.current?.click()}
                    className="w-full py-8 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800
                      flex flex-col items-center gap-2 text-slate-400 dark:text-slate-600
                      hover:border-orange-400 hover:text-orange-500 dark:hover:border-orange-500/50
                      dark:hover:text-orange-400 transition-all">
                    <Upload size={22} />
                    <span className="text-sm font-semibold">{tr("upload_logo")}</span>
                    <span className="text-xs">{tr("png_jpeg")}</span>
                  </button>
                )}
                <input ref={logoInputRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={handleLogoUpload} />
              </div>
            </div>
          )}

          {/* ── Currency ── */}
          {activeSection === "currency" && (
            <div className="max-w-md space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">
                  {tr("exchange_rate")}
                </label>
                <div className="flex gap-3">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 text-sm pointer-events-none">1 $ =</span>
                    <input
                      type="number" min="1" step="500" value={inputVal}
                      onChange={(e) => { setInputVal(e.target.value); setError(false); }}
                      onKeyDown={(e) => e.key === "Enter" && handleSave()}
                      className={`w-full pl-14 pr-10 py-2.5 rounded-xl border text-sm
                        bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white
                        focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all shadow-inner
                        ${error ? "border-red-400 dark:border-red-500" : "border-slate-200 dark:border-slate-800"}`}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 text-sm pointer-events-none">LL</span>
                  </div>
                  <button onClick={handleSave}
                    className={`px-4 py-2.5 rounded-xl text-white text-sm font-semibold transition-all flex items-center gap-2 shrink-0 shadow-sm
                      ${saved ? "bg-green-500 hover:bg-green-600 shadow-green-500/10" : "bg-orange-500 hover:bg-orange-600 shadow-orange-500/10"}`}>
                    {saved ? <Check size={15} /> : <Save size={15} />}
                    {saved ? tr("saved") : tr("save")}
                  </button>
                </div>
                {error && <p className="text-xs text-red-500 mt-1.5 font-medium">Please enter a valid positive number.</p>}
                <p className="text-xs text-slate-400 dark:text-slate-600 mt-2">{tr("current")}: 1 USD = {rate.toLocaleString()} LL</p>
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-400 dark:text-slate-600 leading-relaxed">{tr("currency_note")}</p>
              </div>
            </div>
          )}

          {/* ── Printer ── */}
          {activeSection === "printer" && (
            <div className="max-w-md space-y-5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{tr("select_printer")}</label>
                  <button onClick={loadPrinters} disabled={printersLoading}
                    className="flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500 hover:text-orange-500 dark:hover:text-orange-400 transition-colors disabled:opacity-40">
                    <RefreshCw size={12} className={printersLoading ? "animate-spin" : ""} />
                    {tr("refresh")}
                  </button>
                </div>
                <select value={selectedPrinter} onChange={(e) => setSelectedPrinter(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800
                    bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm
                    focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all shadow-inner">
                  <option value="">— Choose a printer —</option>
                  {printers.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                {printers.length === 0 && !printersLoading && (
                  <p className="text-xs text-slate-400 dark:text-slate-600 mt-1.5">{tr("no_printers")}</p>
                )}
              </div>
              {selectedPrinter && (
                <button onClick={handleTestPrint} disabled={testPrinting}
                  className={`w-full py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2 shadow-sm
                    ${testResult === "ok" ? "bg-green-500 text-white" : testResult === "err" ? "bg-red-500 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    } disabled:opacity-40`}>
                  <Printer size={15} />
                  {testPrinting ? tr("printing") : testResult === "ok" ? tr("test_ok") : testResult === "err" ? tr("test_failed") : tr("test_print")}
                </button>
              )}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-400 dark:text-slate-600 leading-relaxed">{tr("printer_note")}</p>
              </div>
            </div>
          )}

          {/* ── To Go ── */}
          {activeSection === "togo" && (
            <div className="max-w-md">
              <div className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{tr("enable_togo")}</p>
                  <p className="text-xs text-slate-400 dark:text-slate-600 mt-0.5">{tr("togo_desc")}</p>
                </div>
                <button onClick={() => setToGoEnabled(!toGoEnabled)}
                  className={`relative w-11 h-6 rounded-full transition-colors duration-200 shrink-0 ml-4
                    ${toGoEnabled ? "bg-orange-500" : "bg-slate-200 dark:bg-slate-700"}`}>
                  <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200
                    ${toGoEnabled ? "translate-x-5" : "translate-x-0"}`} />
                </button>
              </div>
            </div>
          )}

          {/* ── Tables ── */}
          {activeSection === "tables" && (
            <div className="max-w-md">
              {tablesLoading ? (
                <p className="text-sm text-slate-400 dark:text-slate-600 text-center py-8">{tr("loading")}</p>
              ) : (
                <div>
                  {tables.map((t) => (
                    <div key={t.id} className="flex items-center gap-3 py-2.5 border-b border-slate-100 dark:border-slate-800/60 last:border-0">
                      {editingId === t.id ? (
                        <div className="flex items-center gap-2 flex-1">
                          <div className="relative">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 text-xs pointer-events-none">#</span>
                            <input type="number" min="1" value={editNum} onChange={(e) => setEditNum(e.target.value)}
                              onKeyDown={(e) => e.key === "Enter" && handleSaveEdit(t.id)}
                              className="w-16 pl-5 pr-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20" />
                          </div>
                          <input type="number" min="1" value={editCap} onChange={(e) => setEditCap(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && handleSaveEdit(t.id)} placeholder="seats"
                            className="w-20 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20" />
                          <button onClick={() => handleSaveEdit(t.id)}
                            className="w-7 h-7 rounded-lg bg-green-50 dark:bg-green-500/10 text-green-600 dark:text-green-400 hover:bg-green-100 flex items-center justify-center transition-all border border-transparent hover:border-green-100 shadow-sm">
                            <Check size={13} />
                          </button>
                          <button onClick={cancelEdit}
                            className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 hover:bg-slate-200 flex items-center justify-center transition-all shadow-sm">
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${t.active ? "bg-orange-50 dark:bg-orange-500/10" : "bg-slate-100 dark:bg-slate-800"}`}>
                            <span className={`text-sm font-bold ${t.active ? "text-orange-500" : "text-slate-300 dark:text-slate-600"}`}>{t.number}</span>
                          </div>
                          <div className="flex-1">
                            <span className={`text-sm font-semibold ${t.active ? "text-slate-800 dark:text-slate-100" : "text-slate-400 dark:text-slate-600"}`}>
                              {tr("table")} {t.number}
                            </span>
                            <span className="text-xs text-slate-400 dark:text-slate-600 ms-2">{t.capacity} {tr("seats")}</span>
                            {!t.active && <span className="ms-2 text-xs text-slate-300 dark:text-slate-700 italic">{tr("inactive")}</span>}
                          </div>
                          <button onClick={() => handleToggle(t.id)}
                            className={`relative w-9 h-5 rounded-full transition-colors duration-200 shrink-0 ${t.active ? "bg-orange-500" : "bg-slate-200 dark:bg-slate-700"}`}>
                            <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${t.active ? "translate-x-4" : "translate-x-0"}`} />
                          </button>
                          <button onClick={() => startEdit(t)}
                            className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-orange-500 hover:bg-white dark:hover:bg-slate-800 shadow-sm border border-transparent hover:border-slate-100 transition-all">
                            <Pencil size={12} />
                          </button>
                          <button onClick={() => handleDeleteTable(t.id)}
                            className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-white dark:hover:bg-slate-800 shadow-sm border border-transparent hover:border-slate-100 transition-all">
                            <Trash2 size={12} />
                          </button>
                        </>
                      )}
                    </div>
                  ))}

                  {showAdd && (
                    <div className="flex items-center gap-2 pt-3 mt-1 border-t border-slate-100 dark:border-slate-800/60">
                      <div className="relative">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none">#</span>
                        <input type="number" min="1" value={addNum} onChange={(e) => setAddNum(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleAddTable()} placeholder="No." autoFocus
                          className="w-16 pl-5 pr-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20" />
                      </div>
                      <input type="number" min="1" value={addCap} onChange={(e) => setAddCap(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleAddTable()} placeholder="seats"
                        className="w-20 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20" />
                      <button onClick={handleAddTable}
                        className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-orange-500 hover:bg-orange-600 text-white transition-all shadow-sm flex items-center justify-center gap-1.5">
                        <Plus size={13} />{tr("add")}
                      </button>
                      <button onClick={() => { setShowAdd(false); setTableErr(null); }}
                        className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-all">
                        {tr("cancel")}
                      </button>
                    </div>
                  )}

                  {tableErr && (
                    <div className="flex items-start gap-2 mt-3 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30">
                      <AlertCircle size={13} className="text-red-500 shrink-0 mt-0.5" />
                      <p className="text-xs text-red-600 dark:text-red-400 font-medium">{tableErr}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Language ── */}
          {activeSection === "language" && (
            <div className="max-w-md space-y-5">
              <div>
                <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-3">{tr("language_title")}</p>
                <div className="flex gap-3">
                  <button onClick={() => lang !== "en" && toggleLang()}
                    className={`flex-1 py-3 rounded-xl text-sm font-semibold transition-all border
                      ${lang === "en" ? "bg-orange-500 text-white border-orange-500 shadow-sm shadow-orange-500/20"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-orange-400 hover:text-orange-500"}`}>
                    {tr("english")}
                  </button>
                  <button onClick={() => lang !== "ar" && toggleLang()}
                    className={`flex-1 py-3 rounded-xl text-sm font-semibold transition-all border
                      ${lang === "ar" ? "bg-orange-500 text-white border-orange-500 shadow-sm shadow-orange-500/20"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-orange-400 hover:text-orange-500"}`}>
                    {tr("arabic")}
                  </button>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-400 dark:text-slate-600 leading-relaxed">{tr("language_note")}</p>
              </div>
            </div>
          )}

          {/* ── Staff ── */}
          {activeSection === "staff" && (
            <div className="max-w-md">

              {/* Add staff modal */}
              {showAddStaff && (
                <div className="mb-5 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">
                      {tr("staff_name_label")}
                    </label>
                    <input
                      autoFocus
                      type="text"
                      value={newName}
                      onChange={(e) => { setNewName(e.target.value); setStaffErr(null); }}
                      placeholder="e.g. Ahmad"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800
                        bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm
                        placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20
                        focus:border-orange-500 transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">
                      {tr("choose_role_label")}
                    </label>
                    <div className="flex gap-2">
                      {(["cashier", "admin"] as const).map((r) => (
                        <button
                          key={r}
                          onClick={() => setNewRole(r)}
                          className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-all border
                            ${newRole === r
                              ? r === "admin"
                                ? "bg-purple-500 text-white border-purple-500"
                                : "bg-orange-500 text-white border-orange-500"
                              : "bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-orange-400"
                            }`}
                        >
                          {r === "admin" ? tr("role_admin") : tr("role_cashier")}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">
                      {tr("new_pin_label")}
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={newPin}
                      onChange={(e) => { setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4)); setStaffErr(null); }}
                      placeholder="••••"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800
                        bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm text-center tracking-[0.5em]
                        placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500/20
                        focus:border-orange-500 transition-all"
                    />
                    <p className="text-xs text-slate-400 dark:text-slate-600 mt-1">{tr("pin_4_digits")}</p>
                  </div>

                  {staffErr && (
                    <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30">
                      <AlertCircle size={13} className="text-red-500 shrink-0 mt-0.5" />
                      <p className="text-xs text-red-600 dark:text-red-400 font-medium">{staffErr}</p>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button onClick={() => { setShowAddStaff(false); setStaffErr(null); }}
                      className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-all">
                      {tr("cancel")}
                    </button>
                    <button onClick={handleAddStaff} disabled={addStaffLoading}
                      className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-orange-500 hover:bg-orange-600 text-white disabled:opacity-40 transition-all">
                      {addStaffLoading ? tr("saving_dots") : tr("create_staff_btn")}
                    </button>
                  </div>
                </div>
              )}

              {/* Staff list */}
              {staffLoading ? (
                <p className="text-sm text-slate-400 dark:text-slate-600 text-center py-8">{tr("loading")}</p>
              ) : staff.length === 0 ? (
                <p className="text-sm text-slate-400 dark:text-slate-600 text-center py-8">{tr("no_staff")}</p>
              ) : (
                <div className="space-y-2">
                  {staff.map((member) => {
                    const isSelf = member.id === currentUser?.id;
                    const isResettingPin = resetPinId === member.id;

                    return (
                      <div key={member.id} className="rounded-2xl border border-slate-100 dark:border-slate-800 overflow-hidden">
                        {/* Main row */}
                        <div className="flex items-center gap-3 px-4 py-3">
                          {/* Avatar */}
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0
                            ${member.role === "admin" ? "bg-purple-50 dark:bg-purple-500/10" : "bg-orange-50 dark:bg-orange-500/10"}`}>
                            {member.role === "admin"
                              ? <ShieldCheck size={16} className="text-purple-500" />
                              : <User size={16} className="text-orange-500" />
                            }
                          </div>

                          {/* Name + role */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {member.name}
                              </span>
                              {isSelf && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/10 text-blue-500">
                                  {tr("you_label")}
                                </span>
                              )}
                            </div>
                            <button
                              onClick={() => !isSelf && handleToggleRole(member)}
                              disabled={isSelf}
                              title={isSelf ? undefined : tr("change_role")}
                              className={`text-xs font-medium mt-0.5 transition-colors
                                ${member.role === "admin"
                                  ? "text-purple-500 dark:text-purple-400"
                                  : "text-orange-500 dark:text-orange-400"
                                }
                                ${!isSelf ? "hover:underline cursor-pointer" : "cursor-default"}`}
                            >
                              {member.role === "admin" ? tr("role_admin") : tr("role_cashier")}
                            </button>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => isResettingPin ? setResetPinId(null) : openResetPin(member.id)}
                              title={tr("reset_pin")}
                              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all border shadow-sm
                                ${isResettingPin
                                  ? "bg-blue-100 dark:bg-blue-500/20 text-blue-600 border-blue-200 dark:border-blue-500/30"
                                  : "text-slate-400 dark:text-slate-500 hover:text-blue-500 hover:bg-white dark:hover:bg-slate-800 border-transparent hover:border-slate-100 dark:hover:border-slate-700"
                                }`}
                            >
                              <KeyRound size={13} />
                            </button>
                            {!isSelf && (
                              <button
                                onClick={() => handleDeleteStaff(member.id)}
                                title={tr("remove_staff")}
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 dark:text-slate-500
                                  hover:text-red-500 hover:bg-white dark:hover:bg-slate-800 border border-transparent
                                  hover:border-slate-100 dark:hover:border-slate-700 transition-all shadow-sm"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Inline PIN reset */}
                        {isResettingPin && (
                          <div className="flex items-center gap-2 px-4 pb-3 pt-0">
                            <input
                              autoFocus
                              type="password"
                              inputMode="numeric"
                              maxLength={4}
                              value={resetPinVal}
                              onChange={(e) => { setResetPinVal(e.target.value.replace(/\D/g, "").slice(0, 4)); setResetPinErr(null); }}
                              onKeyDown={(e) => { if (e.key === "Enter") handleResetPin(); if (e.key === "Escape") setResetPinId(null); }}
                              placeholder="New PIN"
                              className="flex-1 px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-500/30
                                bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 text-sm
                                text-center tracking-[0.5em] placeholder:tracking-normal placeholder:text-blue-300
                                focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                            />
                            <button
                              onClick={handleResetPin}
                              disabled={resetPinLoading}
                              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-500 hover:bg-blue-600 text-white disabled:opacity-40 transition-all"
                            >
                              {resetPinLoading ? "…" : tr("save")}
                            </button>
                            <button onClick={() => setResetPinId(null)} className="text-slate-400 hover:text-slate-600 transition-colors">
                              <X size={14} />
                            </button>
                          </div>
                        )}
                        {isResettingPin && resetPinErr && (
                          <p className="text-xs text-red-500 px-4 pb-2">{resetPinErr}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Global staff error (e.g. last admin) */}
              {!showAddStaff && staffErr && (
                <div className="flex items-start gap-2 mt-3 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30">
                  <AlertCircle size={13} className="text-red-500 shrink-0 mt-0.5" />
                  <p className="text-xs text-red-600 dark:text-red-400 font-medium">{staffErr}</p>
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
