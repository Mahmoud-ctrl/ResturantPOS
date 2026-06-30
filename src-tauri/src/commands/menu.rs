use serde::{Deserialize, Serialize};
use uuid::Uuid;
use std::path::Path;
use crate::AppState;

#[derive(Serialize, Deserialize)]
pub struct CategoryWithCount {
    pub id: String,
    pub name: String,
    pub sort_order: i32,
    pub item_count: i64,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct MenuItemFull {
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

// ── Categories ────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn get_categories_with_count(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<CategoryWithCount>, String> {
    #[derive(sqlx::FromRow)]
    struct Row {
        id: Uuid,
        name: String,
        sort_order: i32,
        item_count: Option<i64>,
    }

    let rows: Vec<Row> = sqlx::query_as(
        "SELECT c.id, c.name, c.sort_order,
                COUNT(m.id) AS item_count
         FROM categories c
         LEFT JOIN menu_items m ON m.category_id = c.id
         GROUP BY c.id, c.name, c.sort_order
         ORDER BY c.sort_order",
    )
    .fetch_all(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(rows
        .into_iter()
        .map(|r| CategoryWithCount {
            id: r.id.to_string(),
            name: r.name,
            sort_order: r.sort_order,
            item_count: r.item_count.unwrap_or(0),
        })
        .collect())
}

#[tauri::command]
pub async fn create_category(
    name: String,
    state: tauri::State<'_, AppState>,
) -> Result<CategoryWithCount, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("Category name cannot be empty".to_string());
    }

    #[derive(sqlx::FromRow)]
    struct MaxOrder { max: Option<i32> }

    let max: MaxOrder = sqlx::query_as("SELECT MAX(sort_order) AS max FROM categories")
        .fetch_one(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    let next_order = max.max.unwrap_or(0) + 1;

    #[derive(sqlx::FromRow)]
    struct IdRow { id: Uuid }

    let row: IdRow = sqlx::query_as(
        "INSERT INTO categories (name, sort_order) VALUES ($1, $2) RETURNING id",
    )
    .bind(&name)
    .bind(next_order)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(CategoryWithCount {
        id: row.id.to_string(),
        name,
        sort_order: next_order,
        item_count: 0,
    })
}

#[tauri::command]
pub async fn update_category(
    id: String,
    name: String,
    state: tauri::State<'_, AppState>,
) -> Result<CategoryWithCount, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("Category name cannot be empty".to_string());
    }
    let cid: Uuid = id.parse().map_err(|e: uuid::Error| e.to_string())?;

    sqlx::query("UPDATE categories SET name = $1 WHERE id = $2")
        .bind(&name)
        .bind(cid)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    #[derive(sqlx::FromRow)]
    struct Row { sort_order: i32, item_count: Option<i64> }

    let row: Row = sqlx::query_as(
        "SELECT c.sort_order, COUNT(m.id) AS item_count
         FROM categories c
         LEFT JOIN menu_items m ON m.category_id = c.id
         WHERE c.id = $1
         GROUP BY c.sort_order",
    )
    .bind(cid)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(CategoryWithCount {
        id,
        name,
        sort_order: row.sort_order,
        item_count: row.item_count.unwrap_or(0),
    })
}

#[tauri::command]
pub async fn delete_category(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    let cid: Uuid = id.parse().map_err(|e: uuid::Error| e.to_string())?;

    sqlx::query("DELETE FROM categories WHERE id = $1")
        .bind(cid)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    Ok(())
}

// ── Menu Items ────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn get_menu_items_managed(
    category_id: String,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<MenuItemFull>, String> {
    let cid: Uuid = category_id.parse().map_err(|e: uuid::Error| e.to_string())?;

    #[derive(sqlx::FromRow)]
    struct Row {
        id: Uuid,
        name: String,
        description: Option<String>,
        price: f64,
        available: bool,
        image_path: Option<String>,
        stock_quantity: Option<i32>,
        low_stock_threshold: Option<i32>,
    }

    let rows: Vec<Row> = sqlx::query_as(
        "SELECT id, name, description, price::float8 AS price, available, image_path,
                stock_quantity, low_stock_threshold
         FROM menu_items WHERE category_id = $1 ORDER BY name",
    )
    .bind(cid)
    .fetch_all(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(rows
        .into_iter()
        .map(|r| MenuItemFull {
            id: r.id.to_string(),
            category_id: category_id.clone(),
            name: r.name,
            description: r.description,
            price: r.price,
            available: r.available,
            image_path: r.image_path,
            stock_quantity: r.stock_quantity,
            low_stock_threshold: r.low_stock_threshold,
        })
        .collect())
}

#[tauri::command]
pub async fn create_menu_item(
    category_id: String,
    name: String,
    description: Option<String>,
    price: f64,
    image_path: Option<String>,
    stock_quantity: Option<i32>,
    low_stock_threshold: Option<i32>,
    state: tauri::State<'_, AppState>,
) -> Result<MenuItemFull, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("Item name cannot be empty".to_string());
    }
    if price <= 0.0 {
        return Err("Price must be greater than 0".to_string());
    }

    let cid: Uuid = category_id.parse().map_err(|e: uuid::Error| e.to_string())?;
    let desc = description.map(|d| d.trim().to_string()).filter(|d| !d.is_empty());

    #[derive(sqlx::FromRow)]
    struct IdRow { id: Uuid }

    let row: IdRow = sqlx::query_as(
        "INSERT INTO menu_items (category_id, name, description, price, available, image_path, stock_quantity, low_stock_threshold)
         VALUES ($1, $2, $3, CAST($4 AS NUMERIC(10,2)), true, $5, $6, $7) RETURNING id",
    )
    .bind(cid)
    .bind(&name)
    .bind(&desc)
    .bind(price)
    .bind(&image_path)
    .bind(stock_quantity)
    .bind(low_stock_threshold)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(MenuItemFull {
        id: row.id.to_string(),
        category_id,
        name,
        description: desc,
        price,
        available: true,
        image_path,
        stock_quantity,
        low_stock_threshold,
    })
}

#[tauri::command]
pub async fn update_menu_item(
    id: String,
    name: String,
    description: Option<String>,
    price: f64,
    available: bool,
    image_path: Option<String>,
    stock_quantity: Option<i32>,
    low_stock_threshold: Option<i32>,
    state: tauri::State<'_, AppState>,
) -> Result<MenuItemFull, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("Item name cannot be empty".to_string());
    }
    if price <= 0.0 {
        return Err("Price must be greater than 0".to_string());
    }

    let iid: Uuid = id.parse().map_err(|e: uuid::Error| e.to_string())?;
    let desc = description.map(|d| d.trim().to_string()).filter(|d| !d.is_empty());

    #[derive(sqlx::FromRow)]
    struct Row { category_id: Uuid }

    let row: Row = sqlx::query_as(
        "UPDATE menu_items
         SET name = $1, description = $2, price = CAST($3 AS NUMERIC(10,2)),
             available = $4, image_path = $5, stock_quantity = $6, low_stock_threshold = $7
         WHERE id = $8
         RETURNING category_id",
    )
    .bind(&name)
    .bind(&desc)
    .bind(price)
    .bind(available)
    .bind(&image_path)
    .bind(stock_quantity)
    .bind(low_stock_threshold)
    .bind(iid)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(MenuItemFull {
        id,
        category_id: row.category_id.to_string(),
        name,
        description: desc,
        price,
        available,
        image_path,
        stock_quantity,
        low_stock_threshold,
    })
}

#[tauri::command]
pub async fn adjust_stock(
    id: String,
    stock_quantity: i32,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    if stock_quantity < 0 {
        return Err("Stock quantity cannot be negative".to_string());
    }
    let iid: Uuid = id.parse().map_err(|e: uuid::Error| e.to_string())?;
    sqlx::query("UPDATE menu_items SET stock_quantity = $1 WHERE id = $2")
        .bind(stock_quantity)
        .bind(iid)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn save_item_image(
    src_path: String,
) -> Result<String, String> {
    let src = Path::new(&src_path);
    let ext = src.extension()
        .and_then(|e| e.to_str())
        .unwrap_or("jpg");

    let exe_dir = std::env::current_exe()
        .map_err(|e| e.to_string())?
        .parent()
        .ok_or("Could not get exe directory")?
        .to_path_buf();

    let images_dir = exe_dir.join("media");

    std::fs::create_dir_all(&images_dir).map_err(|e| e.to_string())?;

    let filename = format!("{}.{}", Uuid::new_v4(), ext);
    let dest = images_dir.join(&filename);

    std::fs::copy(src, &dest).map_err(|e| e.to_string())?;

    Ok(dest.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn delete_menu_item(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    let iid: Uuid = id.parse().map_err(|e: uuid::Error| e.to_string())?;

    sqlx::query("DELETE FROM menu_items WHERE id = $1")
        .bind(iid)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    Ok(())
}
