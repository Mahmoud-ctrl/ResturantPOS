use serde::Serialize;
use uuid::Uuid;
use crate::AppState;

#[derive(Serialize, Clone)]
pub struct ManagedTable {
    pub id: String,
    pub number: i32,
    pub capacity: i32,
    pub active: bool,
}

#[tauri::command]
pub async fn get_tables_managed(state: tauri::State<'_, AppState>) -> Result<Vec<ManagedTable>, String> {
    #[derive(sqlx::FromRow)]
    struct Row { id: Uuid, number: i32, capacity: i32, active: bool }

    let rows: Vec<Row> = sqlx::query_as(
        "SELECT id, number, capacity, active FROM restaurant_tables ORDER BY number",
    )
    .fetch_all(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(rows.into_iter().map(|r| ManagedTable {
        id: r.id.to_string(),
        number: r.number,
        capacity: r.capacity,
        active: r.active,
    }).collect())
}

#[tauri::command]
pub async fn create_table(
    number: i32,
    capacity: i32,
    state: tauri::State<'_, AppState>,
) -> Result<ManagedTable, String> {
    if number < 1 { return Err("Table number must be at least 1".to_string()); }
    if capacity < 1 { return Err("Capacity must be at least 1".to_string()); }

    #[derive(sqlx::FromRow)]
    struct Row { id: Uuid, number: i32, capacity: i32, active: bool }

    let row: Row = sqlx::query_as(
        "INSERT INTO restaurant_tables (number, capacity) VALUES ($1, $2)
         RETURNING id, number, capacity, active",
    )
    .bind(number)
    .bind(capacity)
    .fetch_one(&state.db)
    .await
    .map_err(|e| {
        if e.to_string().contains("unique") || e.to_string().contains("duplicate") {
            format!("Table {} already exists", number)
        } else {
            e.to_string()
        }
    })?;

    Ok(ManagedTable {
        id: row.id.to_string(),
        number: row.number,
        capacity: row.capacity,
        active: row.active,
    })
}

#[tauri::command]
pub async fn update_table(
    id: String,
    number: i32,
    capacity: i32,
    state: tauri::State<'_, AppState>,
) -> Result<ManagedTable, String> {
    if number < 1 { return Err("Table number must be at least 1".to_string()); }
    if capacity < 1 { return Err("Capacity must be at least 1".to_string()); }

    let tid: Uuid = id.parse().map_err(|e: uuid::Error| e.to_string())?;

    #[derive(sqlx::FromRow)]
    struct Row { id: Uuid, number: i32, capacity: i32, active: bool }

    let row: Row = sqlx::query_as(
        "UPDATE restaurant_tables SET number = $2, capacity = $3 WHERE id = $1
         RETURNING id, number, capacity, active",
    )
    .bind(tid)
    .bind(number)
    .bind(capacity)
    .fetch_one(&state.db)
    .await
    .map_err(|e| {
        if e.to_string().contains("unique") || e.to_string().contains("duplicate") {
            format!("Table {} already exists", number)
        } else {
            e.to_string()
        }
    })?;

    Ok(ManagedTable {
        id: row.id.to_string(),
        number: row.number,
        capacity: row.capacity,
        active: row.active,
    })
}

#[tauri::command]
pub async fn toggle_table(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<ManagedTable, String> {
    let tid: Uuid = id.parse().map_err(|e: uuid::Error| e.to_string())?;

    // Guard: can't deactivate a table with an open order
    #[derive(sqlx::FromRow)]
    struct ActiveRow { active: bool }
    let current: ActiveRow = sqlx::query_as(
        "SELECT active FROM restaurant_tables WHERE id = $1",
    )
    .bind(tid)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    if current.active {
        let open: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM orders WHERE table_id = $1 AND status = 'open'",
        )
        .bind(tid)
        .fetch_one(&state.db)
        .await
        .map_err(|e| e.to_string())?;

        if open > 0 {
            return Err("Cannot deactivate a table with an active order".to_string());
        }
    }

    #[derive(sqlx::FromRow)]
    struct Row { id: Uuid, number: i32, capacity: i32, active: bool }

    let row: Row = sqlx::query_as(
        "UPDATE restaurant_tables SET active = NOT active WHERE id = $1
         RETURNING id, number, capacity, active",
    )
    .bind(tid)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(ManagedTable {
        id: row.id.to_string(),
        number: row.number,
        capacity: row.capacity,
        active: row.active,
    })
}

#[tauri::command]
pub async fn delete_table(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    let tid: Uuid = id.parse().map_err(|e: uuid::Error| e.to_string())?;

    let open: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM orders WHERE table_id = $1 AND status = 'open'",
    )
    .bind(tid)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    if open > 0 {
        return Err("Cannot delete a table with an active order".to_string());
    }

    sqlx::query("DELETE FROM restaurant_tables WHERE id = $1")
        .bind(tid)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    Ok(())
}
