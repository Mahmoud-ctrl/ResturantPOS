import { ChefHat } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";

export function Kitchen() {
  const { t } = useLanguage();

  return (
    <div className="flex flex-col items-center justify-center h-full gap-4
      text-stone-400 dark:text-gray-600">
      <div className="w-20 h-20 rounded-3xl bg-stone-100 dark:bg-gray-800
        flex items-center justify-center">
        <ChefHat size={36} className="text-stone-300 dark:text-gray-600" />
      </div>
      <div className="text-center">
        <h2 className="text-lg font-semibold text-stone-500 dark:text-gray-500">{t("kitchen_title")}</h2>
        <p className="text-sm text-stone-400 dark:text-gray-600 mt-1">{t("coming_soon")}</p>
      </div>
    </div>
  );
}
