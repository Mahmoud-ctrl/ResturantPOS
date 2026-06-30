import { ReactNode, useEffect } from "react";
import { X } from "lucide-react";

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ title, onClose, children }: Props) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4
        bg-slate-950/40 dark:bg-black/70 backdrop-blur-sm transition-all duration-300 animate-in fade-in"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl shadow-slate-950/10
        w-full max-w-md border border-slate-200 dark:border-slate-800/80
        animate-in fade-in-0 zoom-in-95 duration-200 overflow-hidden">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4.5
          border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/30">
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 tracking-tight">
            {title}
          </h2>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center
              text-slate-400 dark:text-slate-500
              hover:bg-slate-100 dark:hover:bg-slate-800
              hover:text-slate-600 dark:hover:text-slate-300
              transition-all duration-150 active:scale-95"
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal Body Content Container */}
        <div className="px-6 py-5 bg-white dark:bg-slate-900">{children}</div>
      </div>
    </div>
  );
}