use axum::{
    extract::{Path as UrlPath, State},
    http::StatusCode,
    response::{Html, IntoResponse, Json},
    routing::{get, post},
    Router,
};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use std::path::PathBuf;
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

const MENU_PAGE: &str = include_str!("customer_menu.html");

#[derive(Clone)]
struct ServerState {
    db: PgPool,
    app: AppHandle,
    images_dir: PathBuf,
}

pub async fn start_server(db: PgPool, app: AppHandle) {
    let images_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.join("media")))
        .unwrap_or_else(|| PathBuf::from("media"));

    let state = ServerState { db, app, images_dir };

    let router = Router::new()
        .route("/", get(serve_page))
        .route("/images/:filename", get(serve_image))
        .route("/api/menu", get(api_menu))
        .route("/api/orders", post(api_place_order))
        .with_state(state);

    let listener = match tokio::net::TcpListener::bind("127.0.0.1:3333").await {
        Ok(l) => l,
        Err(e) => {
            eprintln!("[menu-server] Failed to bind 127.0.0.1:3333: {e}");
            return;
        }
    };

    eprintln!("[menu-server] Listening on http://127.0.0.1:3333");

    if let Err(e) = axum::serve(listener, router).await {
        eprintln!("[menu-server] Error: {e}");
    }
}

async fn serve_page() -> Html<&'static str> {
    Html(MENU_PAGE)
}

// ── GET /images/:filename ─────────────────────────────────────────────────────

async fn serve_image(
    State(state): State<ServerState>,
    UrlPath(filename): UrlPath<String>,
) -> impl IntoResponse {
    // Guard against path traversal
    if filename.contains('/') || filename.contains('\\') || filename.contains("..") {
        return (StatusCode::BAD_REQUEST, "Invalid filename").into_response();
    }

    let path = state.images_dir.join(&filename);

    match tokio::fs::read(&path).await {
        Ok(bytes) => {
            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_lowercase();
            let ct = match ext.as_str() {
                "jpg" | "jpeg" => "image/jpeg",
                "png" => "image/png",
                "gif" => "image/gif",
                "webp" => "image/webp",
                _ => "application/octet-stream",
            };
            (
                [
                    ("content-type", ct),
                    ("cache-control", "public, max-age=3600"),
                ],
                bytes,
            )
                .into_response()
        }
        Err(_) => (StatusCode::NOT_FOUND, "Image not found").into_response(),
    }
}

// ── GET /api/menu ─────────────────────────────────────────────────────────────

#[derive(Serialize)]
struct MenuResponse {
    tables: Vec<TableDto>,
    categories: Vec<CategoryDto>,
    items: Vec<ItemDto>,
}

#[derive(Serialize)]
struct TableDto {
    id: String,
    number: i32,
}

#[derive(Serialize)]
struct CategoryDto {
    id: String,
    name: String,
    sort_order: i32,
}

#[derive(Serialize)]
struct ItemDto {
    id: String,
    category_id: String,
    name: String,
    description: Option<String>,
    price: f64,
    image_url: Option<String>,
}

async fn api_menu(State(state): State<ServerState>) -> impl IntoResponse {
    #[derive(sqlx::FromRow)]
    struct TableRow {
        id: Uuid,
        number: i32,
    }
    #[derive(sqlx::FromRow)]
    struct CatRow {
        id: Uuid,
        name: String,
        sort_order: i32,
    }
    #[derive(sqlx::FromRow)]
    struct ItemRow {
        id: Uuid,
        category_id: Uuid,
        name: String,
        description: Option<String>,
        price: f64,
        image_path: Option<String>,
    }

    let tables: Vec<TableRow> = match sqlx::query_as(
        "SELECT id, number FROM restaurant_tables WHERE active = true ORDER BY number",
    )
    .fetch_all(&state.db)
    .await
    {
        Ok(r) => r,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    };

    let cats: Vec<CatRow> =
        match sqlx::query_as("SELECT id, name, sort_order FROM categories ORDER BY sort_order")
            .fetch_all(&state.db)
            .await
        {
            Ok(r) => r,
            Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
        };

    let items: Vec<ItemRow> = match sqlx::query_as(
        "SELECT id, category_id, name, description, price::float8 AS price, image_path \
         FROM menu_items WHERE available = true AND (stock_quantity IS NULL OR stock_quantity > 0) \
         ORDER BY name",
    )
    .fetch_all(&state.db)
    .await
    {
        Ok(r) => r,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    };

    Json(MenuResponse {
        tables: tables
            .into_iter()
            .map(|r| TableDto {
                id: r.id.to_string(),
                number: r.number,
            })
            .collect(),
        categories: cats
            .into_iter()
            .map(|r| CategoryDto {
                id: r.id.to_string(),
                name: r.name,
                sort_order: r.sort_order,
            })
            .collect(),
        items: items
            .into_iter()
            .map(|r| {
                let image_url = r
                    .image_path
                    .as_deref()
                    .and_then(|p| std::path::Path::new(p).file_name())
                    .and_then(|n| n.to_str())
                    .map(|n| format!("/images/{}", n));
                ItemDto {
                    id: r.id.to_string(),
                    category_id: r.category_id.to_string(),
                    name: r.name,
                    description: r.description,
                    price: r.price,
                    image_url,
                }
            })
            .collect(),
    })
    .into_response()
}

// ── POST /api/orders ──────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct PlaceOrderBody {
    table_number: i32,
    items: Vec<OrderItemInput>,
}

#[derive(Deserialize)]
struct OrderItemInput {
    menu_item_id: String,
    quantity: i32,
}

#[derive(Serialize)]
struct PlaceOrderResponse {
    order_id: String,
}

async fn api_place_order(
    State(state): State<ServerState>,
    Json(body): Json<PlaceOrderBody>,
) -> impl IntoResponse {
    if body.items.is_empty() {
        return (StatusCode::BAD_REQUEST, "Order must contain at least one item").into_response();
    }

    for it in &body.items {
        if it.quantity < 1 || it.quantity > 99 {
            return (StatusCode::BAD_REQUEST, "Quantity must be between 1 and 99").into_response();
        }
    }

    let menu_ids: Vec<Uuid> = match body
        .items
        .iter()
        .map(|i| i.menu_item_id.parse::<Uuid>().map_err(|_| ()))
        .collect::<Result<Vec<_>, _>>()
    {
        Ok(ids) => ids,
        Err(_) => return (StatusCode::BAD_REQUEST, "Invalid menu item ID").into_response(),
    };

    // Resolve table number → UUID
    #[derive(sqlx::FromRow)]
    struct TableRow {
        id: Uuid,
    }

    let table: Option<TableRow> = match sqlx::query_as(
        "SELECT id FROM restaurant_tables WHERE number = $1 AND active = true",
    )
    .bind(body.table_number)
    .fetch_optional(&state.db)
    .await
    {
        Ok(r) => r,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    };

    let table_id = match table {
        Some(t) => t.id,
        None => {
            return (
                StatusCode::BAD_REQUEST,
                format!("Table {} not found", body.table_number),
            )
                .into_response()
        }
    };

    // Verify all items exist, are available, and have stock
    #[derive(sqlx::FromRow)]
    struct CountRow {
        count: i64,
    }

    let valid: CountRow = match sqlx::query_as(
        "SELECT COUNT(*)::bigint AS count \
         FROM menu_items WHERE id = ANY($1::uuid[]) AND available = true \
         AND (stock_quantity IS NULL OR stock_quantity > 0)",
    )
    .bind(&menu_ids[..])
    .fetch_one(&state.db)
    .await
    {
        Ok(r) => r,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    };

    if valid.count != menu_ids.len() as i64 {
        return (StatusCode::BAD_REQUEST, "One or more items are unavailable or out of stock").into_response();
    }

    // Get or create open order for this table
    #[derive(sqlx::FromRow)]
    struct OrderRow {
        id: Uuid,
    }

    let existing: Option<OrderRow> = match sqlx::query_as(
        "SELECT id FROM orders \
         WHERE table_id = $1 AND status = 'open' \
         ORDER BY created_at DESC LIMIT 1",
    )
    .bind(table_id)
    .fetch_optional(&state.db)
    .await
    {
        Ok(r) => r,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    };

    let order_id: Uuid = match existing {
        Some(r) => r.id,
        None => {
            match sqlx::query_as::<_, OrderRow>(
                "INSERT INTO orders (table_id, status) VALUES ($1, 'open') RETURNING id",
            )
            .bind(table_id)
            .fetch_one(&state.db)
            .await
            {
                Ok(r) => r.id,
                Err(e) => {
                    return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response()
                }
            }
        }
    };

    // Insert or increment each ordered item
    for (req, &mid) in body.items.iter().zip(menu_ids.iter()) {
        #[derive(sqlx::FromRow)]
        struct ExistingItem {
            id: Uuid,
        }

        let existing_item: Option<ExistingItem> = match sqlx::query_as(
            "SELECT id FROM order_items WHERE order_id = $1 AND menu_item_id = $2",
        )
        .bind(order_id)
        .bind(mid)
        .fetch_optional(&state.db)
        .await
        {
            Ok(r) => r,
            Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
        };

        if let Some(oi) = existing_item {
            if let Err(e) = sqlx::query(
                "UPDATE order_items SET quantity = quantity + $1 WHERE id = $2",
            )
            .bind(req.quantity)
            .bind(oi.id)
            .execute(&state.db)
            .await
            {
                return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response();
            }
        } else if let Err(e) = sqlx::query(
            "INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price) \
             VALUES ($1, $2, $3, (SELECT price FROM menu_items WHERE id = $2))",
        )
        .bind(order_id)
        .bind(mid)
        .bind(req.quantity)
        .execute(&state.db)
        .await
        {
            return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response();
        }

        // Atomically deduct stock for tracked items
        if let Err(e) = sqlx::query(
            "UPDATE menu_items \
             SET stock_quantity = GREATEST(stock_quantity - $1, 0) \
             WHERE id = $2 AND stock_quantity IS NOT NULL",
        )
        .bind(req.quantity)
        .bind(mid)
        .execute(&state.db)
        .await
        {
            return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response();
        }
    }

    // Notify the POS frontend
    let _ = state
        .app
        .emit("customer:order", serde_json::json!({ "table_number": body.table_number }));

    Json(PlaceOrderResponse {
        order_id: order_id.to_string(),
    })
    .into_response()
}
