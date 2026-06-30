use serde::{Deserialize, Serialize};
use uuid::Uuid;
use crate::AppState;

#[derive(Serialize, Deserialize)]
pub struct Table {
    pub id: String,
    pub number: i32,
    pub capacity: i32,
}

#[derive(Serialize, Deserialize)]
pub struct Category {
    pub id: String,
    pub name: String,
    pub sort_order: i32,
}

#[derive(Serialize, Deserialize)]
pub struct MenuItem {
    pub id: String,
    pub category_id: String,
    pub name: String,
    pub description: Option<String>,
    pub price: f64,
    pub available: bool,
    pub image_path: Option<String>,
    pub stock_quantity: Option<i32>,
    pub low_stock_threshold: Option<i32>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct OrderItem {
    pub id: String,
    pub menu_item_id: String,
    pub name: String,
    pub quantity: i32,
    pub unit_price: f64,
    pub note: Option<String>,
}

#[derive(Serialize, Deserialize)]
pub struct Order {
    pub id: String,
    pub table_id: Option<String>,
    pub table_number: Option<i32>,
    pub status: String,
    pub items: Vec<OrderItem>,
    pub discount: f64,
    pub total: f64,
}

// ── Tables ────────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn get_tables(state: tauri::State<'_, AppState>) -> Result<Vec<Table>, String> {
    #[derive(sqlx::FromRow)]
    struct Row { id: Uuid, number: i32, capacity: i32 }

    let rows: Vec<Row> = sqlx::query_as(
        "SELECT id, number, capacity FROM restaurant_tables WHERE active = true ORDER BY number",
    )
    .fetch_all(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(rows.into_iter().map(|r| Table {
        id: r.id.to_string(),
        number: r.number,
        capacity: r.capacity,
    }).collect())
}

#[tauri::command]
pub async fn get_busy_table_ids(state: tauri::State<'_, AppState>) -> Result<Vec<String>, String> {
    #[derive(sqlx::FromRow)]
    struct Row { table_id: Option<Uuid> }

    // Only mark a table busy when the order has at least one item
    let rows: Vec<Row> = sqlx::query_as(
        "SELECT DISTINCT o.table_id
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         WHERE o.status = 'open' AND o.table_id IS NOT NULL",
    )
    .fetch_all(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(rows.into_iter().filter_map(|r| r.table_id.map(|id| id.to_string())).collect())
}

#[tauri::command]
pub async fn void_order(
    order_id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    let oid: Uuid = order_id.parse().map_err(|e: uuid::Error| e.to_string())?;

    // Only delete if the order truly has no items — never discard a real order
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM order_items WHERE order_id = $1",
    )
    .bind(oid)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    if count == 0 {
        sqlx::query("DELETE FROM orders WHERE id = $1 AND status = 'open'")
            .bind(oid)
            .execute(&state.db)
            .await
            .map_err(|e| e.to_string())?;
    }

    Ok(())
}

// ── Menu ──────────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn get_categories(state: tauri::State<'_, AppState>) -> Result<Vec<Category>, String> {
    #[derive(sqlx::FromRow)]
    struct Row { id: Uuid, name: String, sort_order: i32 }

    let rows: Vec<Row> = sqlx::query_as(
        "SELECT id, name, sort_order FROM categories ORDER BY sort_order",
    )
    .fetch_all(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(rows.into_iter().map(|r| Category {
        id: r.id.to_string(),
        name: r.name,
        sort_order: r.sort_order,
    }).collect())
}

#[tauri::command]
pub async fn get_menu_items(
    category_id: String,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<MenuItem>, String> {
    #[derive(sqlx::FromRow)]
    struct Row {
        id: Uuid,
        name: String,
        description: Option<String>,
        price: f64,
        image_path: Option<String>,
        stock_quantity: Option<i32>,
        low_stock_threshold: Option<i32>,
    }

    let cid: Uuid = category_id.parse().map_err(|e: uuid::Error| e.to_string())?;

    let rows: Vec<Row> = sqlx::query_as(
        "SELECT id, name, description, price::float8 AS price, image_path,
                stock_quantity, low_stock_threshold
         FROM menu_items WHERE category_id = $1 AND available = true ORDER BY name",
    )
    .bind(cid)
    .fetch_all(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(rows.into_iter().map(|r| MenuItem {
        id: r.id.to_string(),
        category_id: category_id.clone(),
        name: r.name,
        description: r.description,
        price: r.price,
        available: true,
        image_path: r.image_path,
        stock_quantity: r.stock_quantity,
        low_stock_threshold: r.low_stock_threshold,
    }).collect())
}

// ── Orders ────────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn get_or_create_order(
    table_id: String,
    state: tauri::State<'_, AppState>,
) -> Result<Order, String> {
    let tid: Uuid = table_id.parse().map_err(|e: uuid::Error| e.to_string())?;

    #[derive(sqlx::FromRow)]
    struct OrderRow { id: Uuid }

    // Reuse open order if one exists for this table
    let existing: Option<OrderRow> = sqlx::query_as(
        "SELECT id FROM orders WHERE table_id = $1 AND status = 'open' ORDER BY created_at DESC LIMIT 1",
    )
    .bind(tid)
    .fetch_optional(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    let order_id: Uuid = match existing {
        Some(row) => row.id,
        None => {
            #[derive(sqlx::FromRow)]
            struct IdRow { id: Uuid }
            let row: IdRow = sqlx::query_as(
                "INSERT INTO orders (table_id, status) VALUES ($1, 'open') RETURNING id",
            )
            .bind(tid)
            .fetch_one(&state.db)
            .await
            .map_err(|e| e.to_string())?;
            row.id
        }
    };

    fetch_full_order(order_id, &state.db).await
}

#[tauri::command]
pub async fn add_order_item(
    order_id: String,
    menu_item_id: String,
    state: tauri::State<'_, AppState>,
) -> Result<Order, String> {
    let oid: Uuid = order_id.parse().map_err(|e: uuid::Error| e.to_string())?;
    let mid: Uuid = menu_item_id.parse().map_err(|e: uuid::Error| e.to_string())?;

    #[derive(sqlx::FromRow)]
    struct ItemRow { price: f64, stock_quantity: Option<i32> }

    let item_row: ItemRow = sqlx::query_as(
        "SELECT price::float8 AS price, stock_quantity FROM menu_items WHERE id = $1",
    )
    .bind(mid)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    // Guard against adding a sold-out tracked item
    if let Some(qty) = item_row.stock_quantity {
        if qty <= 0 {
            return Err("Item is out of stock".to_string());
        }
    }

    #[derive(sqlx::FromRow)]
    struct IdRow { id: Uuid }

    let existing: Option<IdRow> = sqlx::query_as(
        "SELECT id FROM order_items WHERE order_id = $1 AND menu_item_id = $2",
    )
    .bind(oid)
    .bind(mid)
    .fetch_optional(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    if let Some(item) = existing {
        sqlx::query("UPDATE order_items SET quantity = quantity + 1 WHERE id = $1")
            .bind(item.id)
            .execute(&state.db)
            .await
            .map_err(|e| e.to_string())?;
    } else {
        sqlx::query(
            "INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price)
             VALUES ($1, $2, 1, CAST($3 AS NUMERIC(10,2)))",
        )
        .bind(oid)
        .bind(mid)
        .bind(item_row.price)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;
    }

    // Decrement stock for tracked items (atomic — won't go below 0)
    if item_row.stock_quantity.is_some() {
        sqlx::query(
            "UPDATE menu_items SET stock_quantity = GREATEST(stock_quantity - 1, 0) WHERE id = $1",
        )
        .bind(mid)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;
    }

    sqlx::query("UPDATE orders SET updated_at = NOW() WHERE id = $1")
        .bind(oid)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    fetch_full_order(oid, &state.db).await
}

#[tauri::command]
pub async fn update_item_quantity(
    order_item_id: String,
    quantity: i32,
    state: tauri::State<'_, AppState>,
) -> Result<Order, String> {
    let iid: Uuid = order_item_id.parse().map_err(|e: uuid::Error| e.to_string())?;

    #[derive(sqlx::FromRow)]
    struct Row { order_id: Uuid, menu_item_id: Uuid, quantity: i32 }

    let row: Row = sqlx::query_as(
        "SELECT order_id, menu_item_id, quantity FROM order_items WHERE id = $1",
    )
    .bind(iid)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    if quantity <= 0 {
        sqlx::query("DELETE FROM order_items WHERE id = $1")
            .bind(iid)
            .execute(&state.db)
            .await
            .map_err(|e| e.to_string())?;
        // Restore the full old quantity back to stock
        sqlx::query(
            "UPDATE menu_items SET stock_quantity = stock_quantity + $1
             WHERE id = $2 AND stock_quantity IS NOT NULL",
        )
        .bind(row.quantity)
        .bind(row.menu_item_id)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;
    } else {
        let delta = quantity - row.quantity; // positive = added more, negative = reduced
        sqlx::query("UPDATE order_items SET quantity = $1 WHERE id = $2")
            .bind(quantity)
            .bind(iid)
            .execute(&state.db)
            .await
            .map_err(|e| e.to_string())?;
        if delta != 0 {
            // Subtract delta: positive delta deducts stock, negative delta restores it
            sqlx::query(
                "UPDATE menu_items SET stock_quantity = GREATEST(stock_quantity - $1, 0)
                 WHERE id = $2 AND stock_quantity IS NOT NULL",
            )
            .bind(delta)
            .bind(row.menu_item_id)
            .execute(&state.db)
            .await
            .map_err(|e| e.to_string())?;
        }
    }

    sqlx::query("UPDATE orders SET updated_at = NOW() WHERE id = $1")
        .bind(row.order_id)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    fetch_full_order(row.order_id, &state.db).await
}

#[tauri::command]
pub async fn close_order(
    order_id: String,
    paid_usd: Option<f64>,
    paid_lbp: Option<f64>,
    exchange_rate_used: Option<f64>,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    let oid: Uuid = order_id.parse().map_err(|e: uuid::Error| e.to_string())?;
    sqlx::query(
        "UPDATE orders
         SET status = 'paid', updated_at = NOW(),
             paid_usd = $2, paid_lbp = $3, exchange_rate_used = $4
         WHERE id = $1",
    )
    .bind(oid)
    .bind(paid_usd)
    .bind(paid_lbp)
    .bind(exchange_rate_used)
    .execute(&state.db)
    .await
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn get_order(
    order_id: String,
    state: tauri::State<'_, AppState>,
) -> Result<Order, String> {
    let oid: Uuid = order_id.parse().map_err(|e: uuid::Error| e.to_string())?;
    fetch_full_order(oid, &state.db).await
}

#[tauri::command]
pub async fn get_active_order_for_table(
    table_id: String,
    state: tauri::State<'_, AppState>,
) -> Result<Option<Order>, String> {
    let tid: Uuid = table_id.parse().map_err(|e: uuid::Error| e.to_string())?;

    #[derive(sqlx::FromRow)]
    struct Row { id: Uuid }

    let existing: Option<Row> = sqlx::query_as(
        "SELECT id FROM orders WHERE table_id = $1 AND status = 'open' ORDER BY created_at DESC LIMIT 1",
    )
    .bind(tid)
    .fetch_optional(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    match existing {
        Some(row) => Ok(Some(fetch_full_order(row.id, &state.db).await?)),
        None => Ok(None),
    }
}

#[tauri::command]
pub async fn create_togo_order(
    state: tauri::State<'_, AppState>,
) -> Result<Order, String> {
    #[derive(sqlx::FromRow)]
    struct IdRow { id: uuid::Uuid }

    let row: IdRow = sqlx::query_as(
        "INSERT INTO orders (table_id, status) VALUES (NULL, 'open') RETURNING id",
    )
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    fetch_full_order(row.id, &state.db).await
}

// ── Internal helpers ──────────────────────────────────────────────────────────

async fn fetch_full_order(order_id: Uuid, db: &sqlx::PgPool) -> Result<Order, String> {
    #[derive(sqlx::FromRow)]
    struct OrderRow {
        id: Uuid,
        table_id: Option<Uuid>,
        table_number: Option<i32>,
        status: String,
        discount_amount: f64,
    }

    let order: OrderRow = sqlx::query_as(
        "SELECT o.id, o.table_id, o.status, t.number AS table_number,
                COALESCE(o.discount_amount, 0)::float8 AS discount_amount
         FROM orders o
         LEFT JOIN restaurant_tables t ON t.id = o.table_id
         WHERE o.id = $1",
    )
    .bind(order_id)
    .fetch_one(db)
    .await
    .map_err(|e| e.to_string())?;

    #[derive(sqlx::FromRow)]
    struct ItemRow {
        id: Uuid,
        menu_item_id: Uuid,
        name: String,
        quantity: i32,
        unit_price: f64,
        note: Option<String>,
    }

    let item_rows: Vec<ItemRow> = sqlx::query_as(
        "SELECT oi.id, oi.menu_item_id, mi.name, oi.quantity,
                oi.unit_price::float8 AS unit_price, oi.note
         FROM order_items oi
         JOIN menu_items mi ON mi.id = oi.menu_item_id
         WHERE oi.order_id = $1
         ORDER BY oi.id",
    )
    .bind(order_id)
    .fetch_all(db)
    .await
    .map_err(|e| e.to_string())?;

    let items: Vec<OrderItem> = item_rows.into_iter().map(|r| OrderItem {
        id: r.id.to_string(),
        menu_item_id: r.menu_item_id.to_string(),
        name: r.name,
        quantity: r.quantity,
        unit_price: r.unit_price,
        note: r.note,
    }).collect();

    let subtotal: f64 = items.iter().map(|i| i.unit_price * i.quantity as f64).sum();
    let discount = order.discount_amount.max(0.0);
    let total = (subtotal - discount).max(0.0);

    Ok(Order {
        id: order.id.to_string(),
        table_id: order.table_id.map(|id| id.to_string()),
        table_number: order.table_number,
        status: order.status,
        items,
        discount,
        total,
    })
}

#[tauri::command]
pub async fn set_item_note(
    order_item_id: String,
    note: String,
    state: tauri::State<'_, AppState>,
) -> Result<Order, String> {
    let iid: Uuid = order_item_id.parse().map_err(|e: uuid::Error| e.to_string())?;

    #[derive(sqlx::FromRow)]
    struct Row { order_id: Uuid }

    let row: Row = sqlx::query_as(
        "UPDATE order_items SET note = NULLIF(TRIM($2), '') WHERE id = $1 RETURNING order_id",
    )
    .bind(iid)
    .bind(&note)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    fetch_full_order(row.order_id, &state.db).await
}

#[tauri::command]
pub async fn set_order_discount(
    order_id: String,
    discount: f64,
    state: tauri::State<'_, AppState>,
) -> Result<Order, String> {
    let oid: Uuid = order_id.parse().map_err(|e: uuid::Error| e.to_string())?;
    sqlx::query(
        "UPDATE orders SET discount_amount = GREATEST(0, $2), updated_at = NOW() WHERE id = $1",
    )
    .bind(oid)
    .bind(discount)
    .execute(&state.db)
    .await
    .map_err(|e| e.to_string())?;
    fetch_full_order(oid, &state.db).await
}
