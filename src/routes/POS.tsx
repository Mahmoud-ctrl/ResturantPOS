import { useEffect, useState, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useRouter } from "@tanstack/react-router";
import { Table, Category, MenuItem, Order } from "../types/pos";
import { TableBar } from "../components/pos/TableBar";
import { CategoryTabs } from "../components/pos/CategoryTabs";
import { MenuGrid } from "../components/pos/MenuGrid";
import { OrderPanel } from "../components/pos/OrderPanel";
import { useCurrency } from "../context/CurrencyContext";

export function POS() {
  const router = useRouter();
  const { toGoEnabled } = useCurrency();

  const [tables, setTables] = useState<Table[]>([]);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);

  // ── Initial load ─────────────────────────────────────────────────────────────
  useEffect(() => {
    Promise.all([
      invoke<Table[]>("get_tables"),
      invoke<string[]>("get_busy_table_ids"),
      invoke<Category[]>("get_categories"),
    ]).then(([t, busy, cats]) => {
      setTables(t);
      setBusyIds(new Set(busy));
      setCategories(cats);
      if (cats.length > 0) setSelectedCategoryId(cats[0].id);
    });
  }, []);

  // ── Refresh busy IDs after a payment is completed on the checkout page ───────
  useEffect(() => {
    const handler = () => {
      invoke<string[]>("get_busy_table_ids").then(ids => setBusyIds(new Set(ids)));
    };
    window.addEventListener("pos:refresh", handler);
    return () => window.removeEventListener("pos:refresh", handler);
  }, []);

  // ── Refresh busy IDs when a customer places an order via the menu server ─────
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen<{ table_number: number }>("customer:order", () => {
      invoke<string[]>("get_busy_table_ids").then(ids => setBusyIds(new Set(ids)));
    }).then(fn => { unlisten = fn; });
    return () => { unlisten?.(); };
  }, []);

  // ── Load menu items when category changes ────────────────────────────────────
  useEffect(() => {
    if (!selectedCategoryId) return;
    invoke<MenuItem[]>("get_menu_items", { categoryId: selectedCategoryId })
      .then(setMenuItems);
  }, [selectedCategoryId]);

  // ── Select table → void any empty current order, then load/create order ─────
  const handleTableSelect = useCallback(async (table: Table) => {
    if (selectedTable?.id === table.id) return;

    if (order && order.items.length === 0) {
      invoke("void_order", { orderId: order.id }).catch(() => {});
    }

    setSelectedTable(table);
    setLoading(true);
    try {
      const o = await invoke<Order>("get_or_create_order", { tableId: table.id });
      setOrder(o);
    } finally {
      setLoading(false);
    }
  }, [selectedTable, order]);

  // ── Add item ─────────────────────────────────────────────────────────────────
  const handleAddItem = useCallback(async (item: MenuItem) => {
    if (!order) return;
    setLoading(true);
    try {
      const updated = await invoke<Order>("add_order_item", {
        orderId: order.id,
        menuItemId: item.id,
      });
      setOrder(updated);
      setBusyIds((prev) => new Set([...prev, updated.table_id!]));
    } finally {
      setLoading(false);
    }
  }, [order]);

  // ── Update quantity ──────────────────────────────────────────────────────────
  const handleUpdateQty = useCallback(async (orderItemId: string, qty: number) => {
    if (!order) return;
    setLoading(true);
    try {
      const updated = await invoke<Order>("update_item_quantity", {
        orderItemId,
        quantity: qty,
      });
      setOrder(updated);
    } finally {
      setLoading(false);
    }
  }, [order]);

  // ── Set discount ─────────────────────────────────────────────────────────────
  const handleSetDiscount = useCallback(async (amount: number) => {
    if (!order) return;
    setLoading(true);
    try {
      const updated = await invoke<Order>("set_order_discount", {
        orderId: order.id,
        discount: amount,
      });
      setOrder(updated);
    } finally {
      setLoading(false);
    }
  }, [order]);

  // ── Set item note ─────────────────────────────────────────────────────────────
  const handleSetNote = useCallback(async (orderItemId: string, note: string) => {
    if (!order) return;
    setLoading(true);
    try {
      const updated = await invoke<Order>("set_item_note", { orderItemId, note });
      setOrder(updated);
    } finally {
      setLoading(false);
    }
  }, [order]);

  // ── To Go ────────────────────────────────────────────────────────────────────
  const handleToGo = useCallback(async () => {
    if (order && order.items.length === 0) {
      invoke("void_order", { orderId: order.id }).catch(() => {});
    }
    setSelectedTable(null);
    setLoading(true);
    try {
      const o = await invoke<Order>("create_togo_order");
      setOrder(o);
    } finally {
      setLoading(false);
    }
  }, [order]);

  // ── Checkout ─────────────────────────────────────────────────────────────────
  const handleCheckout = useCallback(() => {
    if (!order || order.items.length === 0) return;
    router.navigate({ to: "/checkout", search: { orderId: order.id } });
  }, [order, router]);

  return (
    /* Base background responds to light/dark themes with a smooth transition */
    <div className="flex flex-col h-screen w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300 font-sans">
      
      {/* Top Bar: Glassmorphism effect so it floats beautifully at the top */}
      <header className="shrink-0 sticky top-0 z-10 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/60 shadow-sm">
        <TableBar
          tables={tables}
          busyIds={busyIds}
          selectedId={selectedTable?.id ?? null}
          onSelect={handleTableSelect}
          toGoEnabled={toGoEnabled}
          toGoSelected={order !== null && order.table_id === null}
          onToGo={handleToGo}
        />
      </header>

      {/* Main Content Area: Dashboard style spacing instead of edge-to-edge */}
      <main className="flex flex-1 overflow-hidden p-4 gap-4">
        
        {/* Left Side: Categories & Menu Grid */}
        <section 
          className={`flex flex-col flex-1 overflow-hidden bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800/60 transition-opacity duration-300 ${loading ? 'opacity-70 pointer-events-none' : 'opacity-100'}`}
        >
          <div className="border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/50 p-2">
            <CategoryTabs
              categories={categories}
              selectedId={selectedCategoryId}
              onSelect={setSelectedCategoryId}
            />
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
            <MenuGrid
              items={menuItems}
              onAdd={handleAddItem}
              disabled={!order || loading}
            />
          </div>
        </section>

        {/* Right Side: Order Panel */}
        <aside 
          className={`w-96 shrink-0 flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-lg border border-slate-200 dark:border-slate-800/60 relative overflow-hidden transition-all duration-300 ${loading ? 'opacity-70 pointer-events-none scale-[0.99]' : 'opacity-100 scale-100'}`}
        >
          <OrderPanel
            order={order}
            onUpdateQty={handleUpdateQty}
            onSetDiscount={handleSetDiscount}
            onSetNote={handleSetNote}
            onCheckout={handleCheckout}
            loading={loading}
          />
        </aside>

      </main>
    </div>
  );
}