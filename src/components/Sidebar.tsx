import { useLocation, useNavigate } from "@tanstack/react-router";
import {
  ShoppingCart,
  UtensilsCrossed,
  BarChart3,
  Settings,
  LogOut,
  Sun,
  Moon,
  Store,
  CreditCard,
  TrendingDown,
  ScrollText,
  Languages,
  ClipboardList,
} from "lucide-react";
import { useAuth, Role } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useCurrency } from "../context/CurrencyContext";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n";

const NAV: { key: TranslationKey; path: string; icon: React.ReactNode; roles: Role[] }[] = [
  { key: "nav_pos",      path: "/",            icon: <ShoppingCart size={20} />, roles: ["admin", "cashier"] },
  { key: "nav_menu",     path: "/menu",        icon: <UtensilsCrossed size={20} />, roles: ["admin", "cashier"] },
  { key: "nav_cashier",  path: "/checkout",    icon: <CreditCard size={20} />,   roles: ["admin", "cashier"] },
  { key: "nav_expenses", path: "/expenses",    icon: <TrendingDown size={20} />, roles: ["admin"] },
  { key: "nav_txns",     path: "/transactions",icon: <ScrollText size={20} />,   roles: ["admin"] },
  { key: "nav_reports",  path: "/reports",     icon: <BarChart3 size={20} />,      roles: ["admin"] },
  { key: "nav_zreport",  path: "/zreport",     icon: <ClipboardList size={20} />, roles: ["admin"] },
  { key: "nav_settings", path: "/settings",    icon: <Settings size={20} />,      roles: ["admin"] },
];

export function Sidebar() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { restaurantLogo } = useCurrency();
  const { t, toggleLang, lang, dir } = useLanguage();

  const allowed = NAV.filter((n) => user && n.roles.includes(user.role));

  return (
    <aside className={`w-[72px] bg-white dark:bg-gray-900 flex flex-col items-center py-4 gap-1
      shrink-0 border-stone-200 dark:border-gray-800
      ${dir === "rtl" ? "border-l" : "border-r"}`}>

      {/* Logo */}
      <div className="mb-4 flex flex-col items-center gap-1">
        <div className="w-10 h-10 rounded-xl overflow-hidden flex items-center justify-center shadow-sm
          bg-orange-500">
          {restaurantLogo ? (
            <img
              src={restaurantLogo}
              alt="logo"
              className="w-full h-full object-cover"
            />
          ) : (
            <Store size={20} className="text-white" />
          )}
        </div>
      </div>

      {/* Nav items */}
      <nav className="flex flex-col items-center gap-1 w-full px-2">
        {allowed.map(({ key, path, icon }) => {
          const label = t(key);
          const active = pathname === path;
          return (
            <button
              key={path}
              onClick={() => navigate({ to: path })}
              title={label}
              className={`w-full h-12 rounded-xl flex flex-col items-center justify-center gap-0.5
                text-[10px] font-medium transition-all duration-150
                ${active
                  ? "bg-orange-500 text-white shadow-sm shadow-orange-500/30"
                  : "text-stone-400 dark:text-gray-500 hover:bg-stone-100 dark:hover:bg-gray-800 hover:text-stone-700 dark:hover:text-gray-200"
                }`}
            >
              {icon}
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom actions */}
      <div className="mt-auto flex flex-col items-center gap-1 w-full px-2">
        <button
          onClick={toggleLang}
          title={lang === "en" ? "العربية" : "English"}
          className="w-full h-10 rounded-xl flex items-center justify-center
            text-stone-400 dark:text-gray-500 hover:bg-stone-100 dark:hover:bg-gray-800
            hover:text-stone-700 dark:hover:text-gray-200 transition-all duration-150"
        >
          <Languages size={18} />
        </button>

        <button
          onClick={toggle}
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="w-full h-10 rounded-xl flex items-center justify-center
            text-stone-400 dark:text-gray-500 hover:bg-stone-100 dark:hover:bg-gray-800
            hover:text-stone-700 dark:hover:text-gray-200 transition-all duration-150"
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        <div
          title={`${user?.name} (${user?.role})`}
          className="w-8 h-8 rounded-full bg-orange-100 dark:bg-orange-500/20
            flex items-center justify-center text-orange-600 dark:text-orange-400
            text-xs font-bold uppercase cursor-default"
        >
          {user?.name.charAt(0)}
        </div>

        <button
          onClick={logout}
          title="Log out"
          className="w-full h-10 rounded-xl flex items-center justify-center
            text-stone-400 dark:text-gray-500 hover:bg-red-50 dark:hover:bg-red-500/10
            hover:text-red-500 dark:hover:text-red-400 transition-all duration-150"
        >
          <LogOut size={18} />
        </button>
      </div>
    </aside>
  );
}
