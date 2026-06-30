import { Delete } from "lucide-react";

interface PinPadProps {
  pin: string;
  onChange: (pin: string) => void;
  onSubmit: () => void;
  loading?: boolean;
  error?: string;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export function PinPad({ pin, onChange, loading, error }: PinPadProps) {
  function handleKey(key: string) {
    if (key === "del") {
      onChange(pin.slice(0, -1));
    } else if (key && pin.length < 4) {
      onChange(pin + key);
    }
  }

  return (
    <div className="flex flex-col items-center gap-5">
      {/* PIN dots */}
      <div className="flex gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`w-3 h-3 rounded-full transition-all duration-200
              ${pin.length > i
                ? "bg-orange-500 scale-110"
                : "bg-stone-200 dark:bg-gray-700"
              }`}
          />
        ))}
      </div>

      {/* Error */}
      {error && (
        <p className="text-red-500 dark:text-red-400 text-sm font-medium animate-pulse">
          {error}
        </p>
      )}

      {/* Numpad */}
      <div className="grid grid-cols-3 gap-2.5">
        {KEYS.map((key, i) => {
          if (!key) return <div key={i} />;
          return (
            <button
              key={i}
              onClick={() => handleKey(key)}
              disabled={loading}
              className={`w-[72px] h-[72px] rounded-2xl text-xl font-semibold
                transition-all duration-100 active:scale-95 disabled:opacity-40
                ${key === "del"
                  ? "bg-stone-100 dark:bg-gray-800 text-stone-500 dark:text-gray-400 hover:bg-stone-200 dark:hover:bg-gray-700 flex items-center justify-center"
                  : "bg-stone-100 dark:bg-gray-800 text-stone-800 dark:text-gray-100 hover:bg-stone-200 dark:hover:bg-gray-700 shadow-sm"
                }`}
            >
              {key === "del" ? <Delete size={20} /> : key}
            </button>
          );
        })}
      </div>
    </div>
  );
}
