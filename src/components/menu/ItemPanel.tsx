import { useState } from "react";
import { Plus, Pencil, Trash2, ToggleLeft, ToggleRight, ImagePlus, X, Package } from "lucide-react";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { MenuItem, CategoryWithCount } from "../../types/pos";
import { Modal } from "./Modal";
import { useLanguage } from "../../context/LanguageContext";

interface Props {
  category: CategoryWithCount | null;
  items: MenuItem[];
  onRefresh: () => void;
}

const EMPTY_FORM = {
  name: "",
  description: "",
  price: "",
  available: true,
  image_path: null as string | null,
  track_stock: false,
  stock_quantity: "",
  low_stock_threshold: "",
};

export function ItemPanel({ category, items, onRefresh }: Props) {
  const { t } = useLanguage();

  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<MenuItem | null>(null);
  const [restocking, setRestocking] = useState<MenuItem | null>(null);
  const [restockValue, setRestockValue] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function openCreate() { setForm(EMPTY_FORM); setError(""); setShowCreate(true); }
  function openRestock(item: MenuItem) { setRestockValue(item.stock_quantity?.toString() ?? "0"); setRestocking(item); }
  function closeAll() { setShowCreate(false); setEditing(null); setConfirmDelete(null); setRestocking(null); setForm(EMPTY_FORM); setError(""); }
  function setField<K extends keyof typeof EMPTY_FORM>(key: K, value: typeof EMPTY_FORM[K]) { setForm((f) => ({ ...f, [key]: value })); setError(""); }

  function openEdit(item: MenuItem) {
    setForm({
      name: item.name,
      description: item.description ?? "",
      price: item.price.toFixed(2),
      available: item.available,
      image_path: item.image_path,
      track_stock: item.stock_quantity !== null,
      stock_quantity: item.stock_quantity?.toString() ?? "",
      low_stock_threshold: item.low_stock_threshold?.toString() ?? "",
    });
    setError("");
    setEditing(item);
  }

  async function pickImage() {
    const selected = await open({
      multiple: false,
      filters: [{ name: "Images", extensions: ["jpg", "jpeg", "png", "webp"] }],
    });
    if (!selected) return;
    const path = typeof selected === "string" ? selected : selected[0];
    const saved = await invoke<string>("save_item_image", { srcPath: path });
    setField("image_path", saved);
  }

  async function handleSave() {
    if (!form.name.trim()) { setError(t("name_required_err")); return; }
    const n = parseFloat(form.price);
    if (isNaN(n) || n <= 0) { setError(t("price_invalid")); return; }

    let stockQuantity: number | null = null;
    let lowStockThreshold: number | null = null;

    if (form.track_stock) {
      const sq = parseInt(form.stock_quantity);
      if (isNaN(sq) || sq < 0) { setError(t("stock_invalid")); return; }
      stockQuantity = sq;
      if (form.low_stock_threshold.trim()) {
        const lt = parseInt(form.low_stock_threshold);
        if (isNaN(lt) || lt < 1) { setError(t("low_stock_invalid")); return; }
        lowStockThreshold = lt;
      }
    }

    setLoading(true);
    setError("");
    try {
      const price = parseFloat(form.price);
      const description = form.description.trim() || null;

      if (editing) {
        await invoke("update_menu_item", {
          id: editing.id,
          name: form.name.trim(),
          description,
          price,
          available: form.available,
          imagePath: form.image_path,
          stockQuantity,
          lowStockThreshold,
        });
      } else {
        await invoke("create_menu_item", {
          categoryId: category!.id,
          name: form.name.trim(),
          description,
          price,
          imagePath: form.image_path,
          stockQuantity,
          lowStockThreshold,
        });
      }
      onRefresh();
      closeAll();
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(item: MenuItem) {
    setLoading(true);
    try {
      await invoke("delete_menu_item", { id: item.id });
      onRefresh();
      setConfirmDelete(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleRestock() {
    if (!restocking) return;
    const qty = parseInt(restockValue);
    if (isNaN(qty) || qty < 0) { setError(t("stock_invalid")); return; }
    setLoading(true);
    setError("");
    try {
      await invoke("adjust_stock", { id: restocking.id, stockQuantity: qty });
      onRefresh();
      closeAll();
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function toggleAvailable(item: MenuItem) {
    try {
      await invoke("update_menu_item", {
        id: item.id,
        name: item.name,
        description: item.description ?? null,
        price: item.price,
        available: !item.available,
        imagePath: item.image_path ?? null,
        stockQuantity: item.stock_quantity ?? null,
        lowStockThreshold: item.low_stock_threshold ?? null,
      });
      onRefresh();
    } catch (e) {
      console.error(e);
    }
  }

  function stockBadge(item: MenuItem) {
    if (item.stock_quantity === null) return null;
    if (item.stock_quantity === 0) {
      return (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 border border-red-100 dark:border-red-500/20">
          {t("out_of_stock")}
        </span>
      );
    }
    const threshold = item.low_stock_threshold ?? 5;
    if (item.stock_quantity <= threshold) {
      return (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-100 dark:border-amber-500/20">
          {t("low_stock_label")}: {item.stock_quantity}
        </span>
      );
    }
    return (
      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-100 dark:border-slate-700/60">
        {item.stock_quantity} {t("available_units")}
      </span>
    );
  }

  if (!category) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-400 dark:text-slate-600 bg-white dark:bg-slate-900">
        <p className="text-sm font-medium">{t("select_cat_hint")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/50">
        <div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {category.name}
          </h3>
          <p className="text-xs font-semibold text-slate-400 dark:text-slate-500 mt-0.5">
            {items.length} {items.length === 1 ? t("item_listed_one") : t("item_listed_many")}
          </p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:scale-95 text-white text-sm font-bold transition-all shadow-sm shadow-orange-500/20"
        >
          <Plus size={16} />
          {t("add_item")}
        </button>
      </div>

      {/* Grid List */}
      <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-60 gap-2 text-slate-400 dark:text-slate-600">
            <p className="text-sm font-medium">{t("no_items_cat")}</p>
            <button
              onClick={openCreate}
              className="text-orange-500 hover:text-orange-600 text-sm font-bold underline underline-offset-4 transition-colors"
            >
              {t("create_first_item")}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {items.map((item) => (
              <div
                key={item.id}
                className={`group flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800/60 overflow-hidden hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700/80 transition-all duration-300 relative
                  ${!item.available ? "bg-slate-50/60 dark:bg-slate-950/40 border-dashed" : ""}`}
              >
                {/* Image Container */}
                <div className="h-36 bg-slate-50 dark:bg-slate-950 relative overflow-hidden group-hover:subtle-zoom">
                  {item.image_path ? (
                    <img
                      src={convertFileSrc(item.image_path)}
                      alt={item.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <ImagePlus size={26} className="text-slate-300 dark:text-slate-700" />
                    </div>
                  )}
                  {!item.available && (
                    <span className="absolute top-2.5 end-2.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900/70 text-white backdrop-blur-md tracking-wider uppercase">
                      Hidden
                    </span>
                  )}
                </div>

                {/* Body Details */}
                <div className="flex flex-col flex-1 p-4 gap-1">
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                    {item.name}
                  </p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 line-clamp-2 min-h-[2rem] leading-relaxed">
                    {item.description || t("no_description")}
                  </p>

                  <div className="mt-2 min-h-[1.25rem]">
                    {item.stock_quantity !== null && stockBadge(item)}
                  </div>

                  {/* Actions Bar */}
                  <div className="mt-4 pt-3 border-t border-slate-50 dark:border-slate-800/60 flex items-center justify-between">
                    <span className="text-orange-500 dark:text-orange-400 font-extrabold text-base">
                      ${item.price.toFixed(2)}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        onClick={() => toggleAvailable(item)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-slate-400 hover:text-orange-500 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {item.available
                          ? <ToggleRight size={18} className="text-orange-500" />
                          : <ToggleLeft size={18} />}
                      </button>
                      {item.stock_quantity !== null && (
                        <button
                          onClick={() => openRestock(item)}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors"
                        >
                          <Package size={14} />
                        </button>
                      )}
                      <button
                        onClick={() => openEdit(item)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-orange-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => setConfirmDelete(item)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit / Create Modal */}
      {(showCreate || editing) && (
        <Modal title={editing ? t("edit_item") : `${t("add_item")} — ${category.name}`} onClose={closeAll}>
          <div className="flex flex-col gap-4 max-h-[75vh] overflow-y-auto pe-1 custom-scrollbar">

            {/* Image Upload */}
            <div className="flex gap-4 items-center p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800/60">
              <div
                onClick={pickImage}
                className="w-16 h-16 rounded-xl shrink-0 overflow-hidden cursor-pointer border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-orange-500 dark:hover:border-orange-500 flex flex-col items-center justify-center bg-white dark:bg-slate-900 text-slate-400 hover:text-orange-500 transition-all relative"
              >
                {form.image_path ? (
                  <img src={convertFileSrc(form.image_path)} alt={t("name_label")} className="w-full h-full object-cover" />
                ) : (
                  <ImagePlus size={18} />
                )}
              </div>
              <div className="flex-1">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{t("item_image")}</p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">JPG, PNG, WebP</p>
                {form.image_path && (
                  <button
                    onClick={() => setField("image_path", null)}
                    className="flex items-center gap-1 mt-1 text-[11px] font-semibold text-red-500 hover:text-red-600 transition-colors"
                  >
                    <X size={12} /> {t("remove")}
                  </button>
                )}
              </div>
            </div>

            {/* Name */}
            <div>
              <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">
                {t("name_label")} <span className="text-red-500">*</span>
              </label>
              <input
                autoFocus
                type="text"
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">
                {t("description_label")} <span className="text-slate-400 dark:text-slate-600 font-normal lowercase">({t("optional_label")})</span>
              </label>
              <textarea
                value={form.description}
                onChange={(e) => setField("description", e.target.value)}
                rows={2}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm resize-none bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
              />
            </div>

            {/* Price */}
            <div>
              <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">
                {t("price_label_usd")} <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">$</span>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.price}
                  onChange={(e) => setField("price", e.target.value)}
                  placeholder="0.00"
                  className="w-full ps-8 pe-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                />
              </div>
            </div>

            {/* Stock */}
            <div className="flex flex-col gap-3 border-t border-slate-100 dark:border-slate-800/80 pt-3">
              <div className="flex items-center justify-between py-2 px-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800/60">
                <div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{t("track_inventory")}</p>
                </div>
                <button onClick={() => setField("track_stock", !form.track_stock)} className="transition-transform active:scale-95">
                  {form.track_stock ? <ToggleRight size={30} className="text-orange-500" /> : <ToggleLeft size={30} className="text-slate-300 dark:text-slate-700" />}
                </button>
              </div>

              {form.track_stock && (
                <div className="flex gap-3 animate-in fade-in slide-in-from-top-1 duration-200">
                  <div className="flex-1">
                    <label className="block text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                      {t("in_stock_level")} <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={form.stock_quantity}
                      onChange={(e) => setField("stock_quantity", e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-2 rounded-xl text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                      {t("low_level_warning")}
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={form.low_stock_threshold}
                      onChange={(e) => setField("low_stock_threshold", e.target.value)}
                      placeholder="5"
                      className="w-full px-3 py-2 rounded-xl text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                    />
                  </div>
                </div>
              )}
            </div>

            {error && <p className="text-red-500 dark:text-red-400 text-xs font-semibold mt-1">{error}</p>}

            <div className="flex gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800/60">
              <button
                onClick={closeAll}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
              >
                {t("cancel")}
              </button>
              <button
                onClick={handleSave}
                disabled={loading}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-orange-500 hover:bg-orange-600 text-white disabled:opacity-40 transition-all shadow-sm shadow-orange-500/10"
              >
                {loading ? t("saving_dots") : editing ? t("save_details") : t("add_product")}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Restock Modal */}
      {restocking && (
        <Modal title={`${t("inventory_levels")} — ${restocking.name}`} onClose={closeAll}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t("current_stock")}: <span className="font-bold text-slate-900 dark:text-white">{restocking.stock_quantity} {t("units_label")}</span>
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">
                {t("update_balance")}
              </label>
              <input
                autoFocus
                type="number"
                min="0"
                step="1"
                value={restockValue}
                onChange={(e) => { setRestockValue(e.target.value); setError(""); }}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
              />
            </div>
            {error && <p className="text-red-500 text-xs font-semibold">{error}</p>}
            <div className="flex gap-2.5 pt-1">
              <button
                onClick={closeAll}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
              >
                {t("cancel")}
              </button>
              <button
                onClick={handleRestock}
                disabled={loading}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-600 text-white disabled:opacity-40 transition-all shadow-sm shadow-emerald-500/10"
              >
                {loading ? t("updating_dots") : t("adjust_balance")}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Modal */}
      {confirmDelete && (
        <Modal title={t("delete_item_title")} onClose={() => setConfirmDelete(null)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {t("delete_item_confirm")} <span className="font-bold text-slate-900 dark:text-white">"{confirmDelete.name}"</span>? {t("cant_undo")}
            </p>
            <div className="flex gap-2.5 pt-1">
              <button
                onClick={() => setConfirmDelete(null)}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
              >
                {t("cancel")}
              </button>
              <button
                onClick={() => handleDelete(confirmDelete)}
                disabled={loading}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-red-500 hover:bg-red-600 text-white disabled:opacity-40 transition-all shadow-sm shadow-red-500/10"
              >
                {loading ? t("deleting_dots") : t("delete_btn")}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
