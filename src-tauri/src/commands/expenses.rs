use serde::{Deserialize, Serialize};
use uuid::Uuid;
use std::path::Path;
use chrono::NaiveDate;
use crate::AppState;

#[derive(Serialize, Deserialize)]
pub struct Supplier {
    pub id: String,
    pub name: String,
}

#[derive(Serialize, Deserialize)]
pub struct Expense {
    pub id: String,
    pub expense_date: String,
    pub amount: f64,
    pub category: String,
    pub supplier_id: Option<String>,
    pub vendor_name: Option<String>,
    pub description: Option<String>,
    pub payment_method: String,
    pub created_by: String,
    pub created_by_name: String,
    pub receipt_path: Option<String>,
    pub created_at: String,
}

#[derive(sqlx::FromRow)]
struct ExpenseRow {
    id: Uuid,
    expense_date: NaiveDate,
    amount: f64,
    category: String,
    supplier_id: Option<Uuid>,
    vendor_name: Option<String>,
    description: Option<String>,
    payment_method: String,
    created_by: Uuid,
    created_by_name: String,
    receipt_path: Option<String>,
    created_at: chrono::DateTime<chrono::Utc>,
}

// ── Suppliers ─────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn get_suppliers(state: tauri::State<'_, AppState>) -> Result<Vec<Supplier>, String> {
    #[derive(sqlx::FromRow)]
    struct Row { id: Uuid, name: String }

    let rows: Vec<Row> = sqlx::query_as("SELECT id, name FROM suppliers ORDER BY name")
        .fetch_all(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    Ok(rows.into_iter().map(|r| Supplier { id: r.id.to_string(), name: r.name }).collect())
}

#[tauri::command]
pub async fn create_supplier(
    name: String,
    state: tauri::State<'_, AppState>,
) -> Result<Supplier, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("Supplier name cannot be empty".to_string());
    }

    #[derive(sqlx::FromRow)]
    struct IdRow { id: Uuid }

    // Upsert: if the name already exists, return the existing row.
    let row: IdRow = sqlx::query_as(
        "INSERT INTO suppliers (name) VALUES ($1)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
         RETURNING id",
    )
    .bind(&name)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(Supplier { id: row.id.to_string(), name })
}

// ── Expenses ──────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn get_expenses(
    month: Option<String>,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<Expense>, String> {
    let rows: Vec<ExpenseRow> = sqlx::query_as(
        "SELECT e.id, e.expense_date, e.amount::float8 AS amount, e.category,
                e.supplier_id, e.vendor_name, e.description, e.payment_method,
                e.created_by, u.name AS created_by_name,
                e.receipt_path, e.created_at
         FROM expenses e
         JOIN users u ON u.id = e.created_by
         WHERE ($1::TEXT IS NULL OR TO_CHAR(e.expense_date, 'YYYY-MM') = $1)
         ORDER BY e.expense_date DESC, e.created_at DESC",
    )
    .bind(month.as_deref())
    .fetch_all(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(rows.into_iter().map(row_to_expense).collect())
}

#[tauri::command]
pub async fn create_expense(
    expense_date: String,
    amount: f64,
    category: String,
    supplier_id: Option<String>,
    vendor_name: Option<String>,
    description: Option<String>,
    payment_method: String,
    created_by: String,
    receipt_path: Option<String>,
    state: tauri::State<'_, AppState>,
) -> Result<Expense, String> {
    let date = NaiveDate::parse_from_str(&expense_date, "%Y-%m-%d")
        .map_err(|_| "Invalid date format".to_string())?;
    if amount <= 0.0 {
        return Err("Amount must be greater than 0".to_string());
    }
    let sid: Option<Uuid> = supplier_id
        .map(|s| s.parse().map_err(|e: uuid::Error| e.to_string()))
        .transpose()?;
    let uid: Uuid = created_by.parse().map_err(|e: uuid::Error| e.to_string())?;
    let vendor = vendor_name.map(|v| v.trim().to_string()).filter(|v| !v.is_empty());
    let desc = description.map(|d| d.trim().to_string()).filter(|d| !d.is_empty());

    #[derive(sqlx::FromRow)]
    struct IdRow { id: Uuid }

    let row: IdRow = sqlx::query_as(
        "INSERT INTO expenses
             (expense_date, amount, category, supplier_id, vendor_name,
              description, payment_method, created_by, receipt_path)
         VALUES ($1, CAST($2 AS NUMERIC(10,2)), $3, $4, $5, $6, $7, $8, $9)
         RETURNING id",
    )
    .bind(date)
    .bind(amount)
    .bind(&category)
    .bind(sid)
    .bind(&vendor)
    .bind(&desc)
    .bind(&payment_method)
    .bind(uid)
    .bind(&receipt_path)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    fetch_full_expense(row.id, &state.db).await
}

#[tauri::command]
pub async fn update_expense(
    id: String,
    expense_date: String,
    amount: f64,
    category: String,
    supplier_id: Option<String>,
    vendor_name: Option<String>,
    description: Option<String>,
    payment_method: String,
    receipt_path: Option<String>,
    state: tauri::State<'_, AppState>,
) -> Result<Expense, String> {
    let eid: Uuid = id.parse().map_err(|e: uuid::Error| e.to_string())?;
    let date = NaiveDate::parse_from_str(&expense_date, "%Y-%m-%d")
        .map_err(|_| "Invalid date format".to_string())?;
    if amount <= 0.0 {
        return Err("Amount must be greater than 0".to_string());
    }
    let sid: Option<Uuid> = supplier_id
        .map(|s| s.parse().map_err(|e: uuid::Error| e.to_string()))
        .transpose()?;
    let vendor = vendor_name.map(|v| v.trim().to_string()).filter(|v| !v.is_empty());
    let desc = description.map(|d| d.trim().to_string()).filter(|d| !d.is_empty());

    sqlx::query(
        "UPDATE expenses
         SET expense_date = $1, amount = CAST($2 AS NUMERIC(10,2)), category = $3,
             supplier_id = $4, vendor_name = $5, description = $6,
             payment_method = $7, receipt_path = $8, updated_at = NOW()
         WHERE id = $9",
    )
    .bind(date)
    .bind(amount)
    .bind(&category)
    .bind(sid)
    .bind(&vendor)
    .bind(&desc)
    .bind(&payment_method)
    .bind(&receipt_path)
    .bind(eid)
    .execute(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    fetch_full_expense(eid, &state.db).await
}

#[tauri::command]
pub async fn delete_expense(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    let eid: Uuid = id.parse().map_err(|e: uuid::Error| e.to_string())?;
    sqlx::query("DELETE FROM expenses WHERE id = $1")
        .bind(eid)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn save_expense_receipt(src_path: String) -> Result<String, String> {
    let src = Path::new(&src_path);
    let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("jpg");

    let exe_dir = std::env::current_exe()
        .map_err(|e| e.to_string())?
        .parent()
        .ok_or("Could not get exe directory")?
        .to_path_buf();

    let dir = exe_dir.join("media").join("receipts");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let dest = dir.join(format!("{}.{}", Uuid::new_v4(), ext));
    std::fs::copy(src, &dest).map_err(|e| e.to_string())?;

    Ok(dest.to_string_lossy().to_string())
}

// ── Internal helpers ──────────────────────────────────────────────────────────

fn row_to_expense(r: ExpenseRow) -> Expense {
    Expense {
        id: r.id.to_string(),
        expense_date: r.expense_date.format("%Y-%m-%d").to_string(),
        amount: r.amount,
        category: r.category,
        supplier_id: r.supplier_id.map(|id| id.to_string()),
        vendor_name: r.vendor_name,
        description: r.description,
        payment_method: r.payment_method,
        created_by: r.created_by.to_string(),
        created_by_name: r.created_by_name,
        receipt_path: r.receipt_path,
        created_at: r.created_at.to_rfc3339(),
    }
}

async fn fetch_full_expense(id: Uuid, db: &sqlx::PgPool) -> Result<Expense, String> {
    let row: ExpenseRow = sqlx::query_as(
        "SELECT e.id, e.expense_date, e.amount::float8 AS amount, e.category,
                e.supplier_id, e.vendor_name, e.description, e.payment_method,
                e.created_by, u.name AS created_by_name,
                e.receipt_path, e.created_at
         FROM expenses e
         JOIN users u ON u.id = e.created_by
         WHERE e.id = $1",
    )
    .bind(id)
    .fetch_one(db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(row_to_expense(row))
}
