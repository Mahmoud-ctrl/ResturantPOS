import { useEffect, useState, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { CategoryWithCount, MenuItem } from "../types/pos";
import { CategoryPanel } from "../components/menu/CategoryPanel";
import { ItemPanel } from "../components/menu/ItemPanel";

export function Menu() {
  const [categories, setCategories] = useState<CategoryWithCount[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [items, setItems] = useState<MenuItem[]>([]);

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId) ?? null;

  const loadCategories = useCallback(async () => {
    const cats = await invoke<CategoryWithCount[]>("get_categories_with_count");
    setCategories(cats);
    if (cats.length > 0 && !selectedCategoryId) {
      setSelectedCategoryId(cats[0].id);
    }
  }, [selectedCategoryId]);

  const loadItems = useCallback(async () => {
    if (!selectedCategoryId) { setItems([]); return; }
    const result = await invoke<MenuItem[]>("get_menu_items_managed", {
      categoryId: selectedCategoryId,
    });
    setItems(result);
  }, [selectedCategoryId]);

  useEffect(() => { loadCategories(); }, []);
  useEffect(() => { loadItems(); }, [selectedCategoryId]);

  async function handleRefresh() {
    await loadCategories();
    await loadItems();
  }

  function handleSelectCategory(id: string) {
    setSelectedCategoryId(id || null);
  }

  return (
    <div className="flex h-screen w-full bg-slate-50 dark:bg-slate-950 p-4 gap-4 transition-colors duration-300 font-sans">
      {/* Left: Categories Column */}
      <div className="w-64 shrink-0 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800/60 overflow-hidden flex flex-col">
        <CategoryPanel
          categories={categories}
          selectedId={selectedCategoryId}
          onSelect={handleSelectCategory}
          onRefresh={handleRefresh}
        />
      </div>

      {/* Right: Items Workspace Grid */}
      <div className="flex-1 flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800/60 overflow-hidden">
        <ItemPanel
          category={selectedCategory}
          items={items}
          onRefresh={handleRefresh}
        />
      </div>
    </div>
  );
}