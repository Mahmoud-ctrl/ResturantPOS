import { useState, useEffect } from "react";
import { Store } from "lucide-react";
import { PinPad } from "../components/PinPad";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";

export function Setup() {
  const { createUser, login } = useAuth();
  const { t } = useLanguage();
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (pin.length === 4 && name.trim()) handleSubmit();
  }, [pin]);

  async function handleSubmit() {
    if (!name.trim() || pin.length !== 4) return;
    setLoading(true);
    setError("");
    try {
      await createUser(name.trim(), pin, "admin");
      await login(name.trim(), pin);
    } catch (e) {
      setError(String(e));
      setPin("");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex h-screen bg-stone-50 dark:bg-gray-950 items-center justify-center">
      <div className="flex flex-col items-center gap-6 w-80">

        {/* Logo */}
        <div className="flex flex-col items-center gap-3 mb-2">
          <div className="w-16 h-16 bg-orange-500 rounded-2xl flex items-center justify-center shadow-lg shadow-orange-500/25">
            <Store size={32} className="text-white" />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-bold text-stone-900 dark:text-white">{t("setup_welcome")}</h1>
            <p className="text-stone-500 dark:text-gray-400 text-sm mt-0.5">{t("setup_subtitle")}</p>
          </div>
        </div>

        {/* Card */}
        <div className="w-full bg-white dark:bg-gray-900 rounded-3xl shadow-xl shadow-stone-200/80
          dark:shadow-none border border-stone-100 dark:border-gray-800 p-8 flex flex-col gap-6">

          <div className="bg-orange-50 dark:bg-orange-500/10 border border-orange-100 dark:border-orange-500/20
            rounded-xl px-4 py-3 text-center">
            <p className="text-orange-700 dark:text-orange-300 text-xs font-medium">
              {t("setup_hint")}
            </p>
          </div>

          <input
            type="text"
            placeholder={t("admin_name")}
            value={name}
            onChange={(e) => { setName(e.target.value); setError(""); setPin(""); }}
            className="w-full bg-stone-50 dark:bg-gray-800 text-stone-900 dark:text-white
              border border-stone-200 dark:border-gray-700 rounded-xl px-4 py-3 text-center
              text-sm font-medium outline-none focus:ring-2 focus:ring-orange-400
              focus:border-orange-400 transition-all placeholder:text-stone-400 dark:placeholder:text-gray-500"
          />

          <PinPad
            pin={pin}
            onChange={(p) => { setPin(p); setError(""); }}
            onSubmit={handleSubmit}
            loading={loading}
            error={error}
          />

          <button
            onClick={handleSubmit}
            disabled={loading || !name.trim() || pin.length !== 4}
            className="w-full py-3.5 bg-orange-500 hover:bg-orange-600 text-white font-semibold
              rounded-xl transition-all duration-150 active:scale-[0.98] shadow-sm
              disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100"
          >
            {loading ? t("creating_account") : t("create_account")}
          </button>
        </div>
      </div>
    </div>
  );
}
