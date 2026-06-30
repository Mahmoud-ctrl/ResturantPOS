export interface Supplier {
  id: string;
  name: string;
}

export const EXPENSE_CATEGORIES = [
  'Food & Beverage',
  'Cleaning Supplies',
  'Equipment',
  'Utilities',
  'Rent',
  'Salaries',
  'Maintenance',
  'Other',
] as const;
export type ExpenseCategory = typeof EXPENSE_CATEGORIES[number];

export const PAYMENT_METHODS = [
  { value: 'cash',          label: 'Cash'          },
  { value: 'card',          label: 'Card'          },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'other',         label: 'Other'         },
] as const;
export type PaymentMethod = typeof PAYMENT_METHODS[number]['value'];

export interface Expense {
  id: string;
  expense_date: string;       // "YYYY-MM-DD"
  amount: number;
  category: ExpenseCategory;
  supplier_id: string | null;
  vendor_name: string | null;
  description: string | null;
  payment_method: PaymentMethod;
  created_by: string;
  created_by_name: string;
  receipt_path: string | null;
  created_at: string;
}

export const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  'Food & Beverage':  'bg-orange-100 text-orange-700 dark:bg-orange-500/10 dark:text-orange-400',
  'Cleaning Supplies':'bg-blue-100   text-blue-700   dark:bg-blue-500/10   dark:text-blue-400',
  'Equipment':        'bg-purple-100 text-purple-700 dark:bg-purple-500/10 dark:text-purple-400',
  'Utilities':        'bg-yellow-100 text-yellow-700 dark:bg-yellow-500/10 dark:text-yellow-400',
  'Rent':             'bg-red-100    text-red-700    dark:bg-red-500/10    dark:text-red-400',
  'Salaries':         'bg-green-100  text-green-700  dark:bg-green-500/10  dark:text-green-400',
  'Maintenance':      'bg-stone-100  text-stone-600  dark:bg-gray-700      dark:text-gray-300',
  'Other':            'bg-gray-100   text-gray-600   dark:bg-gray-800      dark:text-gray-400',
};
