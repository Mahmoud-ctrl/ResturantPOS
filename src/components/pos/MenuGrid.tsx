import { Plus, ImageOff } from "lucide-react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { MenuItem } from "../../types/pos";
import { useCurrency } from "../../context/CurrencyContext";
import { useLanguage } from "../../context/LanguageContext";

interface Props {
  items: MenuItem[];
  onAdd: (item: MenuItem) => void;
  disabled: boolean;
}

export function MenuGrid({ items, onAdd, disabled }: Props) {
  const { fmtUSD, fmtLBP, toLBP } = useCurrency();
  const { t } = useLanguage();

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-48 gap-2
        text-stone-400 dark:text-gray-600">
        <span className="text-3xl">🍽</span>
        <p className="text-sm">{t("no_items_cat")}</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-3 p-4">
      {items.map((item) => {
        const tracked = item.stock_quantity !== null;
        const soldOut = tracked && item.stock_quantity! <= 0;
        const lowStock = tracked && !soldOut && item.stock_quantity! <= (item.low_stock_threshold ?? 5);

        return (
          <button
            key={item.id}
            onClick={() => !soldOut && onAdd(item)}
            disabled={disabled || soldOut}
            className="group flex flex-col text-start rounded-2xl overflow-hidden
              bg-white dark:bg-gray-800
              border border-stone-100 dark:border-gray-700
              hover:border-orange-300 dark:hover:border-orange-500/50
              hover:shadow-md hover:shadow-stone-200/60 dark:hover:shadow-none
              active:scale-[0.97] transition-all duration-150
              disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
          >
            {/* Image area */}
            <div className="w-full aspect-video bg-stone-100 dark:bg-gray-700
              flex items-center justify-center overflow-hidden relative">
              {item.image_path ? (
                <img
                  src={convertFileSrc(item.image_path)}
                  alt={item.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ImageOff size={24} className="text-stone-300 dark:text-gray-600" />
              )}

              {soldOut && (
                <div className="absolute inset-0 flex items-center justify-center
                  bg-black/40 backdrop-blur-[2px]">
                  <span className="text-white text-xs font-bold tracking-wide uppercase
                    bg-red-500 px-2 py-0.5 rounded-full">
                    {t("sold_out")}
                  </span>
                </div>
              )}

              {lowStock && (
                <span className="absolute top-1.5 end-1.5 text-[10px] font-bold
                  px-1.5 py-0.5 rounded-full bg-amber-400 text-amber-900">
                  {t("low_prefix")}: {item.stock_quantity}
                </span>
              )}
            </div>

            {/* Info */}
            <div className="p-3 flex flex-col gap-1">
              <div className="flex items-start justify-between gap-2">
                <span className="text-stone-800 dark:text-gray-100 font-semibold text-sm leading-snug">
                  {item.name}
                </span>
                {!soldOut && (
                  <span className="shrink-0 w-6 h-6 rounded-full bg-stone-100 dark:bg-gray-700
                    group-hover:bg-orange-500 flex items-center justify-center
                    text-stone-400 dark:text-gray-400 group-hover:text-white transition-all duration-150">
                    <Plus size={14} />
                  </span>
                )}
              </div>
              {item.description && (
                <p className="text-stone-400 dark:text-gray-500 text-xs line-clamp-1">
                  {item.description}
                </p>
              )}
              <div className="mt-0.5">
                <span className="text-orange-500 dark:text-orange-400 font-bold text-sm">
                  {fmtUSD(item.price)}
                </span>
                <span className="block text-stone-400 dark:text-gray-500 text-[11px] leading-tight">
                  {fmtLBP(toLBP(item.price))}
                </span>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
