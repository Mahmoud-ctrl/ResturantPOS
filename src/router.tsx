import {
  createRouter,
  createRootRoute,
  createRoute,
  createMemoryHistory,
  Outlet,
} from "@tanstack/react-router";
import { Sidebar } from "./components/Sidebar";
import { useAuth } from "./context/AuthContext";
import { Login } from "./routes/Login";
import { Setup } from "./routes/Setup";
import { POS } from "./routes/POS";
import { Kitchen } from "./routes/Kitchen";
import { Menu } from "./routes/Menu";
import { Reports } from "./routes/Reports";
import { Settings } from "./routes/Settings";
import { Checkout } from "./routes/Checkout";
import { Expenses } from "./routes/Expenses";
import { Transactions } from "./routes/Transactions";
import { ZReport } from "./routes/ZReport";

function RootLayout() {
  const { user, setupNeeded, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen bg-gray-950 items-center justify-center">
        <div className="text-gray-400">Loading...</div>
      </div>
    );
  }

  if (setupNeeded) return <Setup />;
  if (!user) return <Login />;

  return (
    <div className="flex h-screen bg-stone-50 dark:bg-gray-950 overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}

const rootRoute = createRootRoute({ component: RootLayout });

const posRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", component: POS });
const kitchenRoute = createRoute({ getParentRoute: () => rootRoute, path: "/kitchen", component: Kitchen });
const menuRoute = createRoute({ getParentRoute: () => rootRoute, path: "/menu", component: Menu });
const reportsRoute = createRoute({ getParentRoute: () => rootRoute, path: "/reports", component: Reports });
const settingsRoute = createRoute({ getParentRoute: () => rootRoute, path: "/settings", component: Settings });
const expensesRoute = createRoute({ getParentRoute: () => rootRoute, path: "/expenses", component: Expenses });
const transactionsRoute = createRoute({ getParentRoute: () => rootRoute, path: "/transactions", component: Transactions });
const zreportRoute = createRoute({ getParentRoute: () => rootRoute, path: "/zreport", component: ZReport });

export const checkoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/checkout",
  component: Checkout,
  validateSearch: (search: Record<string, unknown>) => ({
    orderId: search.orderId as string | undefined,
  }),
});

const routeTree = rootRoute.addChildren([
  posRoute,
  kitchenRoute,
  menuRoute,
  reportsRoute,
  settingsRoute,
  expensesRoute,
  transactionsRoute,
  zreportRoute,
  checkoutRoute,
]);

export const router = createRouter({
  routeTree,
  history: createMemoryHistory(),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
