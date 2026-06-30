import { useState } from "react";
import { Plus, Pencil, Trash2, ChevronRight } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { CategoryWithCount } from "../../types/pos";
import { Modal } from "./Modal";
import { useLanguage } from "../../context/LanguageContext";

interface Props {
  categories: CategoryWithCount[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRefresh: () => void;
}

export function CategoryPanel({ categories, selectedId, onSelect, onRefresh }: Props) {
  const { t } = useLanguage();

  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<CategoryWithCount | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CategoryWithCount | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function openCreate() { setName(""); setError(""); setShowCreate(true); }
  function openEdit(cat: CategoryWithCount) { setName(cat.name); setError(""); setEditing(cat); }
  function closeAll() { setShowCreate(false); setEditing(null); setConfirmDelete(null); setName(""); setError(""); }

  async function handleSave() {
    if (!name.trim()) { setError(t("name_required_err")); return; }
    setLoading(true);
    setError("");
    try {
      if (editing) {
        await invoke("update_category", { id: editing.id, name: name.trim() });
      } else {
        await invoke("create_category", { name: name.trim() });
      }
      onRefresh();
      closeAll();
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(cat: CategoryWithCount) {
    setLoading(true);
    try {
      await invoke("delete_category", { id: cat.id });
      onRefresh();
      if (selectedId === cat.id) onSelect("");
      setConfirmDelete(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/50">
        <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
          {t("categories_header")}
        </h3>
        <button
          onClick={openCreate}
          className="w-8 h-8 rounded-xl bg-orange-500 hover:bg-orange-600 active:scale-95 flex items-center justify-center text-white transition-all shadow-sm shadow-orange-500/20"
        >
          <Plus size={16} />
        </button>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
        {categories.length === 0 ? (
          <p className="text-slate-400 dark:text-slate-600 text-sm text-center mt-8 font-medium">
            {t("no_categories")}
          </p>
        ) : (
          categories.map((cat) => {
            const active = cat.id === selectedId;
            return (
              <div
                key={cat.id}
                className={`group flex items-center gap-2 px-3 py-3 rounded-xl mb-1.5 cursor-pointer transition-all duration-200 border
                  ${active
                    ? "bg-orange-50/80 dark:bg-orange-500/10 border-orange-100 dark:border-orange-500/20 shadow-sm"
                    : "bg-transparent border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                onClick={() => onSelect(cat.id)}
              >
                <ChevronRight
                  size={14}
                  className={`shrink-0 transition-all duration-200 rtl:rotate-180 ${active ? "text-orange-500 translate-x-0.5" : "text-slate-300 dark:text-slate-700"}`}
                />
                <span className={`flex-1 text-sm font-semibold truncate transition-colors duration-200
                  ${active ? "text-orange-600 dark:text-orange-400" : "text-slate-700 dark:text-slate-300"}`}>
                  {cat.name}
                </span>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 transition-colors duration-200
                  ${active ? "bg-orange-100 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400" : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"}`}>
                  {cat.item_count}
                </span>

                <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 shrink-0 transition-all duration-200 ps-1">
                  <button
                    onClick={(e) => { e.stopPropagation(); openEdit(cat); }}
                    className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-orange-500 hover:bg-white dark:hover:bg-slate-800 shadow-sm border border-transparent hover:border-slate-100 dark:hover:border-slate-700 transition-all"
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); setConfirmDelete(cat); }}
                    className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-red-500 hover:bg-white dark:hover:bg-slate-800 shadow-sm border border-transparent hover:border-slate-100 dark:hover:border-slate-700 transition-all"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create / Edit Modal */}
      {(showCreate || editing) && (
        <Modal title={editing ? t("edit_category") : t("new_category")} onClose={closeAll}>
          <div className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">
                {t("category_name_label")}
              </label>
              <input
                autoFocus
                type="text"
                value={name}
                onChange={(e) => { setName(e.target.value); setError(""); }}
                onKeyDown={(e) => { if (e.key === "Enter") handleSave(); }}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all shadow-inner"
              />
              {error && <p className="text-red-500 text-xs mt-1.5 font-medium">{error}</p>}
            </div>
            <div className="flex gap-2.5 pt-1">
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
                {loading ? t("saving_dots") : editing ? t("save_changes") : t("create_btn")}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete confirmation */}
      {confirmDelete && (
        <Modal title={t("delete_category")} onClose={() => setConfirmDelete(null)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {t("delete_cat_confirm")} <span className="font-bold text-slate-900 dark:text-white">"{confirmDelete.name}"</span>?
              {confirmDelete.item_count > 0 && (
                <span className="block mt-2 p-3 rounded-xl bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 font-medium text-xs">
                  ⚠️ {confirmDelete.item_count} {confirmDelete.item_count !== 1 ? t("item_many") : t("item_one")}
                </span>
              )}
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
