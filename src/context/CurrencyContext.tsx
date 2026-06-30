import { createContext, useContext, useState, ReactNode } from "react";

interface CurrencyContextType {
  rate: number;
  setRate: (r: number) => void;
  toLBP: (usd: number) => number;
  fmtUSD: (usd: number) => string;
  fmtLBP: (lbp: number) => string;
  toGoEnabled: boolean;
  setToGoEnabled: (v: boolean) => void;
  selectedPrinter: string;
  setSelectedPrinter: (name: string) => void;
  restaurantName: string;
  setRestaurantName: (name: string) => void;
  restaurantLogo: string;
  setRestaurantLogo: (logo: string) => void;
}

const CurrencyContext = createContext<CurrencyContextType | null>(null);

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [rate, setRateState] = useState<number>(
    () => {
      const stored = localStorage.getItem("exchangeRate");
      return stored ? Number(stored) : 89500;
    }
  );

  const [toGoEnabled, setToGoEnabledState] = useState<boolean>(
    () => localStorage.getItem("toGoEnabled") === "true"
  );

  const [selectedPrinter, setSelectedPrinterState] = useState<string>(
    () => localStorage.getItem("selectedPrinter") ?? ""
  );

  const [restaurantName, setRestaurantNameState] = useState<string>(
    () => localStorage.getItem("restaurantName") ?? "BEACH RESTAURANT"
  );

  const [restaurantLogo, setRestaurantLogoState] = useState<string>(
    () => localStorage.getItem("restaurantLogo") ?? ""
  );

  function setRate(r: number) {
    setRateState(r);
    localStorage.setItem("exchangeRate", String(r));
  }

  function setToGoEnabled(v: boolean) {
    setToGoEnabledState(v);
    localStorage.setItem("toGoEnabled", String(v));
  }

  function setSelectedPrinter(name: string) {
    setSelectedPrinterState(name);
    localStorage.setItem("selectedPrinter", name);
  }

  function setRestaurantName(name: string) {
    setRestaurantNameState(name);
    localStorage.setItem("restaurantName", name);
  }

  function setRestaurantLogo(logo: string) {
    setRestaurantLogoState(logo);
    localStorage.setItem("restaurantLogo", logo);
  }

  function toLBP(usd: number) {
    return usd * rate;
  }

  function fmtUSD(usd: number) {
    return `$${usd.toFixed(2)}`;
  }

  function fmtLBP(lbp: number) {
    return `${Math.round(lbp).toLocaleString()} LL`;
  }

  return (
    <CurrencyContext.Provider value={{
      rate, setRate, toLBP, fmtUSD, fmtLBP,
      toGoEnabled, setToGoEnabled,
      selectedPrinter, setSelectedPrinter,
      restaurantName, setRestaurantName,
      restaurantLogo, setRestaurantLogo,
    }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error("useCurrency must be inside CurrencyProvider");
  return ctx;
}
