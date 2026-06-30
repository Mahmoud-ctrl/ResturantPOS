import { Category } from "../../types/pos";

interface Props {
  categories: Category[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function CategoryTabs({ categories, selectedId, onSelect }: Props) {
  return (
    <div className="flex gap-2 px-4 py-3 overflow-x-auto shrink-0
      border-b border-stone-200 dark:border-gray-800
      bg-white dark:bg-gray-900">
      {categories.map((c) => (
        <button
          key={c.id}
          onClick={() => onSelect(c.id)}
          className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium
            transition-all duration-150 active:scale-95
            ${c.id === selectedId
              ? "bg-orange-500 text-white shadow-sm shadow-orange-500/30"
              : "bg-stone-100 dark:bg-gray-800 text-stone-600 dark:text-gray-300 hover:bg-stone-200 dark:hover:bg-gray-700"
            }`}
        >
          {c.name}
        </button>
      ))}
    </div>
  );
}
