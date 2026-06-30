import { Users, ShoppingBag } from "lucide-react";
import { Table } from "../../types/pos";
import { useLanguage } from "../../context/LanguageContext";

interface Props {
  tables: Table[];
  busyIds: Set<string>;
  selectedId: string | null;
  onSelect: (table: Table) => void;
  toGoEnabled: boolean;
  toGoSelected: boolean;
  onToGo: () => void;
}

export function TableBar({ tables, busyIds, selectedId, onSelect, toGoEnabled, toGoSelected, onToGo }: Props) {
  const { t } = useLanguage();

  return (
    <div className="flex items-center gap-3 px-6 py-4 
      bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl
      border-b border-slate-200 dark:border-slate-800/60
      overflow-x-auto shrink-0 custom-scrollbar scroll-smooth">

      {/* Navigation Label */}
      <span className="flex items-center justify-center px-2.5 py-1 
        bg-slate-100 dark:bg-slate-950 rounded-md border border-slate-200 dark:border-slate-800/80
        text-slate-400 dark:text-slate-500 text-[10px] font-bold uppercase tracking-widest shrink-0 me-2">
        {t("tables")}
      </span>

      {/* Table Grid Scroll */}
      <div className="flex items-center gap-2.5">
        {tables.map((t) => {
          const busy = busyIds.has(t.id);
          const selected = t.id === selectedId;
          
          return (
            <button
              key={t.id}
              onClick={() => onSelect(t)}
              className={`shrink-0 flex flex-col items-center justify-center
                w-[72px] h-[72px] rounded-2xl transition-all duration-300
                active:scale-90 relative group border
                ${selected
                  ? "bg-orange-500 border-orange-500 text-white shadow-lg shadow-orange-500/30 scale-105 z-10"
                  : busy
                    ? "bg-orange-50/50 dark:bg-orange-500/10 border-orange-200 dark:border-orange-500/30 text-orange-600 dark:text-orange-400 hover:border-orange-400 dark:hover:border-orange-500/60 hover:bg-orange-100 dark:hover:bg-orange-500/20"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
            >
              <span className={`text-xl font-black leading-none transition-transform duration-300 ${!selected && "group-hover:scale-110"}`}>
                {t.number}
              </span>
              <span className={`flex items-center gap-1 mt-1 text-[10px] font-semibold transition-opacity ${selected ? "opacity-90" : "opacity-60 group-hover:opacity-100"}`}>
                <Users size={10} strokeWidth={2.5} />
                <span>{t.capacity}</span>
              </span>
              
              {/* LED Busy Indicator */}
              {busy && !selected && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.6)]" />
              )}
            </button>
          );
        })}
      </div>

      {/* To-Go Separator & Button */}
      {toGoEnabled && (
        <div className="flex items-center gap-3 pl-2 ml-1 border-l-2 border-slate-100 dark:border-slate-800/60 h-10">
          <button
            onClick={onToGo}
            className={`shrink-0 flex flex-col items-center justify-center gap-1
              w-[72px] h-[72px] rounded-2xl transition-all duration-300
              active:scale-90 border
              ${toGoSelected
                ? "bg-orange-500 border-orange-500 text-white shadow-lg shadow-orange-500/30 scale-105 z-10"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
          >
            <ShoppingBag size={18} strokeWidth={toGoSelected ? 2.5 : 2} className={!toGoSelected ? "transition-transform duration-300 group-hover:-translate-y-0.5" : ""} />
            <span className="text-[10px] font-bold uppercase tracking-wider">{t("to_go")}</span>
          </button>
        </div>
      )}
    </div>
  );
}