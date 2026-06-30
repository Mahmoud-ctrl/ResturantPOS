use serde::Serialize;
use chrono::{NaiveDate, Duration};
use std::collections::BTreeMap;
use crate::AppState;

// ── Public output types ────────────────────────────────────────────────────────

#[derive(Serialize, Clone)]
pub struct DailyPoint {
    pub date: String,
    pub revenue: f64,
    pub expenses: f64,
    pub order_count: i64,
}

#[derive(Serialize)]
pub struct CategoryData {
    pub name: String,
    pub value: f64,
    pub count: i64,
}

#[derive(Serialize)]
pub struct TopItem {
    pub name: String,
    pub category: String,
    pub qty_sold: i64,
    pub revenue: f64,
}

#[derive(Serialize)]
pub struct TableData {
    pub table_number: i32,
    pub revenue: f64,
    pub order_count: i64,
}

#[derive(Serialize)]
pub struct PaymentData {
    pub method: String,
    pub total: f64,
    pub count: i64,
}

#[derive(Serialize)]
pub struct ReportData {
    pub total_revenue: f64,
    pub total_expenses: f64,
    pub net_profit: f64,
    pub order_count: i64,
    pub avg_order_value: f64,
    pub items_sold: i64,
    pub daily_data: Vec<DailyPoint>,
    pub revenue_by_category: Vec<CategoryData>,
    pub expenses_by_category: Vec<CategoryData>,
    pub top_items: Vec<TopItem>,
    pub revenue_by_table: Vec<TableData>,
    pub expenses_by_payment: Vec<PaymentData>,
}

// ── Internal row types ─────────────────────────────────────────────────────────

#[derive(sqlx::FromRow)]
struct SummaryRow {
    total_revenue: Option<f64>,
    order_count: i64,
    items_sold: Option<i64>,
}

#[derive(sqlx::FromRow)]
struct ExpenseSumRow {
    total_expenses: Option<f64>,
}

#[derive(sqlx::FromRow)]
struct DailyRevenueRow {
    date: NaiveDate,
    revenue: Option<f64>,
    order_count: i64,
}

#[derive(sqlx::FromRow)]
struct DailyExpenseRow {
    date: NaiveDate,
    expenses: Option<f64>,
}

#[derive(sqlx::FromRow)]
struct CategoryRow {
    name: String,
    value: Option<f64>,
    count: i64,
}

#[derive(sqlx::FromRow)]
struct TopItemRow {
    name: String,
    category: String,
    qty_sold: i64,
    revenue: Option<f64>,
}

#[derive(sqlx::FromRow)]
struct TableRow {
    table_number: i32,
    revenue: Option<f64>,
    order_count: i64,
}

#[derive(sqlx::FromRow)]
struct PaymentRow {
    method: String,
    total: Option<f64>,
    count: i64,
}

// ── Command ────────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn get_report(
    date_from: String,
    date_to: String,
    state: tauri::State<'_, AppState>,
) -> Result<ReportData, String> {
    let start = NaiveDate::parse_from_str(&date_from, "%Y-%m-%d")
        .map_err(|_| "Invalid date_from".to_string())?;
    let end = NaiveDate::parse_from_str(&date_to, "%Y-%m-%d")
        .map_err(|_| "Invalid date_to".to_string())?;
    if start > end {
        return Err("date_from must be before date_to".to_string());
    }

    let db = &state.db;

    // 1. Revenue summary — use updated_at as the payment date
    let summary: SummaryRow = sqlx::query_as(
        "SELECT
            SUM(oi.quantity * oi.unit_price::float8) AS total_revenue,
            COUNT(DISTINCT o.id) AS order_count,
            SUM(oi.quantity)::bigint AS items_sold
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         WHERE o.status = 'paid'
           AND o.updated_at::date BETWEEN $1::date AND $2::date",
    )
    .bind(&date_from)
    .bind(&date_to)
    .fetch_one(db)
    .await
    .map_err(|e| e.to_string())?;

    let total_revenue = summary.total_revenue.unwrap_or(0.0);
    let order_count = summary.order_count;
    let items_sold = summary.items_sold.unwrap_or(0);
    let avg_order_value = if order_count > 0 { total_revenue / order_count as f64 } else { 0.0 };

    // 2. Expense total
    let exp_sum: ExpenseSumRow = sqlx::query_as(
        "SELECT SUM(amount::float8) AS total_expenses
         FROM expenses
         WHERE expense_date BETWEEN $1::date AND $2::date",
    )
    .bind(&date_from)
    .bind(&date_to)
    .fetch_one(db)
    .await
    .map_err(|e| e.to_string())?;

    let total_expenses = exp_sum.total_expenses.unwrap_or(0.0);
    let net_profit = total_revenue - total_expenses;

    // 3. Daily revenue
    let rev_rows: Vec<DailyRevenueRow> = sqlx::query_as(
        "SELECT
            o.updated_at::date AS date,
            SUM(oi.quantity * oi.unit_price::float8) AS revenue,
            COUNT(DISTINCT o.id) AS order_count
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         WHERE o.status = 'paid'
           AND o.updated_at::date BETWEEN $1::date AND $2::date
         GROUP BY o.updated_at::date
         ORDER BY date",
    )
    .bind(&date_from)
    .bind(&date_to)
    .fetch_all(db)
    .await
    .map_err(|e| e.to_string())?;

    // 4. Daily expenses
    let exp_rows: Vec<DailyExpenseRow> = sqlx::query_as(
        "SELECT
            expense_date AS date,
            SUM(amount::float8) AS expenses
         FROM expenses
         WHERE expense_date BETWEEN $1::date AND $2::date
         GROUP BY expense_date
         ORDER BY date",
    )
    .bind(&date_from)
    .bind(&date_to)
    .fetch_all(db)
    .await
    .map_err(|e| e.to_string())?;

    // Merge daily data
    let mut daily_map: BTreeMap<NaiveDate, DailyPoint> = BTreeMap::new();
    let mut d = start;
    while d <= end {
        daily_map.insert(d, DailyPoint {
            date: d.format("%Y-%m-%d").to_string(),
            revenue: 0.0,
            expenses: 0.0,
            order_count: 0,
        });
        d = d + Duration::days(1);
    }
    for row in rev_rows {
        if let Some(p) = daily_map.get_mut(&row.date) {
            p.revenue = row.revenue.unwrap_or(0.0);
            p.order_count = row.order_count;
        }
    }
    for row in exp_rows {
        if let Some(p) = daily_map.get_mut(&row.date) {
            p.expenses = row.expenses.unwrap_or(0.0);
        }
    }
    let daily_data: Vec<DailyPoint> = daily_map.into_values().collect();

    // 5. Revenue by category
    let cat_rows: Vec<CategoryRow> = sqlx::query_as(
        "SELECT
            c.name,
            SUM(oi.quantity * oi.unit_price::float8) AS value,
            SUM(oi.quantity)::bigint AS count
         FROM order_items oi
         JOIN menu_items mi ON mi.id = oi.menu_item_id
         JOIN categories c ON c.id = mi.category_id
         JOIN orders o ON o.id = oi.order_id
         WHERE o.status = 'paid'
           AND o.updated_at::date BETWEEN $1::date AND $2::date
         GROUP BY c.name
         ORDER BY value DESC NULLS LAST",
    )
    .bind(&date_from)
    .bind(&date_to)
    .fetch_all(db)
    .await
    .map_err(|e| e.to_string())?;

    let revenue_by_category = cat_rows.into_iter().map(|r| CategoryData {
        name: r.name,
        value: r.value.unwrap_or(0.0),
        count: r.count,
    }).collect();

    // 6. Top 10 items by revenue
    let item_rows: Vec<TopItemRow> = sqlx::query_as(
        "SELECT
            mi.name,
            c.name AS category,
            SUM(oi.quantity)::bigint AS qty_sold,
            SUM(oi.quantity * oi.unit_price::float8) AS revenue
         FROM order_items oi
         JOIN menu_items mi ON mi.id = oi.menu_item_id
         JOIN categories c ON c.id = mi.category_id
         JOIN orders o ON o.id = oi.order_id
         WHERE o.status = 'paid'
           AND o.updated_at::date BETWEEN $1::date AND $2::date
         GROUP BY mi.name, c.name
         ORDER BY revenue DESC NULLS LAST
         LIMIT 10",
    )
    .bind(&date_from)
    .bind(&date_to)
    .fetch_all(db)
    .await
    .map_err(|e| e.to_string())?;

    let top_items = item_rows.into_iter().map(|r| TopItem {
        name: r.name,
        category: r.category,
        qty_sold: r.qty_sold,
        revenue: r.revenue.unwrap_or(0.0),
    }).collect();

    // 7. Expenses by category
    let exp_cat_rows: Vec<CategoryRow> = sqlx::query_as(
        "SELECT
            category AS name,
            SUM(amount::float8) AS value,
            COUNT(*)::bigint AS count
         FROM expenses
         WHERE expense_date BETWEEN $1::date AND $2::date
         GROUP BY category
         ORDER BY value DESC NULLS LAST",
    )
    .bind(&date_from)
    .bind(&date_to)
    .fetch_all(db)
    .await
    .map_err(|e| e.to_string())?;

    let expenses_by_category = exp_cat_rows.into_iter().map(|r| CategoryData {
        name: r.name,
        value: r.value.unwrap_or(0.0),
        count: r.count,
    }).collect();

    // 8. Expenses by payment method
    let pay_rows: Vec<PaymentRow> = sqlx::query_as(
        "SELECT
            payment_method AS method,
            SUM(amount::float8) AS total,
            COUNT(*)::bigint AS count
         FROM expenses
         WHERE expense_date BETWEEN $1::date AND $2::date
         GROUP BY payment_method
         ORDER BY total DESC NULLS LAST",
    )
    .bind(&date_from)
    .bind(&date_to)
    .fetch_all(db)
    .await
    .map_err(|e| e.to_string())?;

    let expenses_by_payment = pay_rows.into_iter().map(|r| PaymentData {
        method: r.method,
        total: r.total.unwrap_or(0.0),
        count: r.count,
    }).collect();

    // 9. Revenue by table
    let table_rows: Vec<TableRow> = sqlx::query_as(
        "SELECT
            t.number AS table_number,
            SUM(oi.quantity * oi.unit_price::float8) AS revenue,
            COUNT(DISTINCT o.id) AS order_count
         FROM orders o
         JOIN restaurant_tables t ON t.id = o.table_id
         JOIN order_items oi ON oi.order_id = o.id
         WHERE o.status = 'paid'
           AND o.updated_at::date BETWEEN $1::date AND $2::date
         GROUP BY t.number
         ORDER BY revenue DESC NULLS LAST",
    )
    .bind(&date_from)
    .bind(&date_to)
    .fetch_all(db)
    .await
    .map_err(|e| e.to_string())?;

    let revenue_by_table = table_rows.into_iter().map(|r| TableData {
        table_number: r.table_number,
        revenue: r.revenue.unwrap_or(0.0),
        order_count: r.order_count,
    }).collect();

    Ok(ReportData {
        total_revenue,
        total_expenses,
        net_profit,
        order_count,
        avg_order_value,
        items_sold,
        daily_data,
        revenue_by_category,
        expenses_by_category,
        top_items,
        revenue_by_table,
        expenses_by_payment,
    })
}

// ── Z-Report ───────────────────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct ZTopItem {
    pub name: String,
    pub qty_sold: i64,
    pub revenue_usd: f64,
}

#[derive(Serialize)]
pub struct ZReportData {
    pub date: String,
    pub order_count: i64,
    pub voided_count: i64,
    pub items_sold: i64,
    pub gross_usd: f64,
    pub total_discount_usd: f64,
    pub net_usd: f64,
    pub cash_usd_collected: f64,
    pub cash_lbp_collected: f64,
    pub top_items: Vec<ZTopItem>,
}

#[tauri::command]
pub async fn get_z_report(
    date: String,
    state: tauri::State<'_, AppState>,
) -> Result<ZReportData, String> {
    NaiveDate::parse_from_str(&date, "%Y-%m-%d")
        .map_err(|_| "Invalid date format — expected YYYY-MM-DD".to_string())?;

    let db = &state.db;

    #[derive(sqlx::FromRow)]
    struct PaidSummary {
        order_count: i64,
        items_sold: Option<i64>,
        gross_usd: Option<f64>,
        total_discount: Option<f64>,
        cash_usd: Option<f64>,
        cash_lbp: Option<f64>,
    }

    let paid: PaidSummary = sqlx::query_as(
        "SELECT
            COUNT(DISTINCT o.id)::bigint            AS order_count,
            SUM(oi.quantity)::bigint                AS items_sold,
            SUM(oi.quantity * oi.unit_price::float8) AS gross_usd,
            SUM(o.discount_amount::float8)           AS total_discount,
            SUM(o.paid_usd::float8)                  AS cash_usd,
            SUM(o.paid_lbp::float8)                  AS cash_lbp
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         WHERE o.status = 'paid'
           AND o.updated_at::date = $1::date",
    )
    .bind(&date)
    .fetch_one(db)
    .await
    .map_err(|e| e.to_string())?;

    let voided_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*)::bigint FROM orders WHERE status = 'void' AND updated_at::date = $1::date",
    )
    .bind(&date)
    .fetch_one(db)
    .await
    .map_err(|e| e.to_string())?;

    #[derive(sqlx::FromRow)]
    struct ZTopItemRow {
        name: String,
        qty_sold: i64,
        revenue_usd: Option<f64>,
    }

    let top_rows: Vec<ZTopItemRow> = sqlx::query_as(
        "SELECT
            mi.name,
            SUM(oi.quantity)::bigint                 AS qty_sold,
            SUM(oi.quantity * oi.unit_price::float8) AS revenue_usd
         FROM order_items oi
         JOIN menu_items mi ON mi.id = oi.menu_item_id
         JOIN orders o ON o.id = oi.order_id
         WHERE o.status = 'paid'
           AND o.updated_at::date = $1::date
         GROUP BY mi.name
         ORDER BY qty_sold DESC
         LIMIT 10",
    )
    .bind(&date)
    .fetch_all(db)
    .await
    .map_err(|e| e.to_string())?;

    let gross_usd = paid.gross_usd.unwrap_or(0.0);
    let total_discount_usd = paid.total_discount.unwrap_or(0.0);

    Ok(ZReportData {
        date,
        order_count: paid.order_count,
        voided_count,
        items_sold: paid.items_sold.unwrap_or(0),
        gross_usd,
        total_discount_usd,
        net_usd: (gross_usd - total_discount_usd).max(0.0),
        cash_usd_collected: paid.cash_usd.unwrap_or(0.0),
        cash_lbp_collected: paid.cash_lbp.unwrap_or(0.0),
        top_items: top_rows.into_iter().map(|r| ZTopItem {
            name: r.name,
            qty_sold: r.qty_sold,
            revenue_usd: r.revenue_usd.unwrap_or(0.0),
        }).collect(),
    })
}
