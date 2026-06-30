export interface Table {
  id: string;
  number: number;
  capacity: number;
}

export interface Category {
  id: string;
  name: string;
  sort_order: number;
}

export interface MenuItem {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  price: number;
  available: boolean;
  image_path: string | null;
  stock_quantity: number | null;
  low_stock_threshold: number | null;
}

export interface CategoryWithCount extends Category {
  item_count: number;
}

export interface OrderItem {
  id: string;
  menu_item_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  note: string | null;
}

export interface Order {
  id: string;
  table_id: string | null;
  table_number: number | null;
  status: string;
  items: OrderItem[];
  discount: number;
  total: number;
}
