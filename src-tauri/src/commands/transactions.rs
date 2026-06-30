use serde::Serialize;
use chrono::NaiveDate;
use uuid::Uuid;
use std::collections::HashMap;
use crate::AppState;

#[derive(Serialize)]
pub struct TxItem {
    pub name: String,
    pub quantity: i32,
    pub unit_price: f64,
}

#[derive(Serialize)]
pub struct Transaction {
    pub id: String,
    pub table_number: Option<i32>,
    pub paid_at: String,
    pub items: Vec<TxItem>,
    pub total: f64,
    pub paid_usd: Option<f64>,
    pub paid_lbp: Option<f64>,
    pub exchange_rate_used: Option<f64>,
}

#[tauri::command]
pub async fn get_transactions(
    date_from: String,
    date_to: String,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<Transaction>, String> {
    NaiveDate::parse_from_str(&date_from, "%Y-%m-%d")
        .map_err(|_| "Invalid date_from".to_string())?;
    NaiveDate::parse_from_str(&date_to, "%Y-%m-%d")
        .map_err(|_| "Invalid date_to".to_string())?;

    let db = &state.db;

    #[derive(sqlx::FromRow)]
    struct OrderRow {
        id: Uuid,
        table_number: Option<i32>,
        paid_at: chrono::DateTime<chrono::Utc>,
        paid_usd: Option<f64>,
        paid_lbp: Option<f64>,
        exchange_rate_used: Option<f64>,
    }

    let order_rows: Vec<OrderRow> = sqlx::query_as(
        "SELECT o.id,
                t.number           AS table_number,
                o.updated_at       AS paid_at,
                o.paid_usd::float8         AS paid_usd,
                o.paid_lbp::float8         AS paid_lbp,
                o.exchange_rate_used::float8 AS exchange_rate_used
         FROM orders o
         LEFT JOIN restaurant_tables t ON t.id = o.table_id
         WHERE o.status = 'paid'
           AND o.updated_at::date BETWEEN $1::date AND $2::date
         ORDER BY o.updated_at DESC",
    )
    .bind(&date_from)
    .bind(&date_to)
    .fetch_all(db)
    .await
    .map_err(|e| e.to_string())?;

    if order_rows.is_empty() {
        return Ok(vec![]);
    }

    let order_ids: Vec<Uuid> = order_rows.iter().map(|r| r.id).collect();

    #[derive(sqlx::FromRow)]
    struct ItemRow {
        order_id: Uuid,
        name: String,
        quantity: i32,
        unit_price: f64,
    }

    let item_rows: Vec<ItemRow> = sqlx::query_as(
        "SELECT oi.order_id, mi.name, oi.quantity, oi.unit_price::float8 AS unit_price
         FROM order_items oi
         JOIN menu_items mi ON mi.id = oi.menu_item_id
         WHERE oi.order_id = ANY($1)
         ORDER BY oi.order_id, oi.id",
    )
    .bind(&order_ids)
    .fetch_all(db)
    .await
    .map_err(|e| e.to_string())?;

    let mut items_by_order: HashMap<Uuid, Vec<TxItem>> = HashMap::new();
    for row in item_rows {
        items_by_order.entry(row.order_id).or_default().push(TxItem {
            name: row.name,
            quantity: row.quantity,
            unit_price: row.unit_price,
        });
    }

    let transactions = order_rows
        .into_iter()
        .map(|o| {
            let items = items_by_order.remove(&o.id).unwrap_or_default();
            let total = items.iter().map(|i| i.unit_price * i.quantity as f64).sum();
            Transaction {
                id: o.id.to_string(),
                table_number: o.table_number,
                paid_at: o.paid_at.to_rfc3339(),
                items,
                total,
                paid_usd: o.paid_usd,
                paid_lbp: o.paid_lbp,
                exchange_rate_used: o.exchange_rate_used,
            }
        })
        .collect();

    Ok(transactions)
}
