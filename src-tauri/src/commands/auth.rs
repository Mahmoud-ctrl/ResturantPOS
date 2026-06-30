use serde::{Deserialize, Serialize};
use uuid::Uuid;
use crate::AppState;

#[derive(Serialize, Deserialize)]
pub struct AuthUser {
    pub id: String,
    pub name: String,
    pub role: String,
}

#[tauri::command]
pub async fn has_users(state: tauri::State<'_, AppState>) -> Result<bool, String> {
    let count = sqlx::query_scalar!("SELECT COUNT(*) FROM users WHERE active = true")
        .fetch_one(&state.db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(count.unwrap_or(0) > 0)
}

#[tauri::command]
pub async fn login(
    name: String,
    pin: String,
    state: tauri::State<'_, AppState>,
) -> Result<AuthUser, String> {
    let user = sqlx::query!(
        "SELECT id, name, pin_hash, role FROM users WHERE name = $1 AND active = true",
        name
    )
    .fetch_optional(&state.db)
    .await
    .map_err(|e| e.to_string())?
    .ok_or_else(|| "Invalid name or PIN".to_string())?;

    let valid = bcrypt::verify(&pin, &user.pin_hash).map_err(|e| e.to_string())?;
    if !valid {
        return Err("Invalid name or PIN".to_string());
    }

    Ok(AuthUser {
        id: user.id.to_string(),
        name: user.name,
        role: user.role,
    })
}

#[tauri::command]
pub async fn create_user(
    name: String,
    pin: String,
    role: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    if role != "admin" && role != "cashier" {
        return Err("Invalid role".to_string());
    }
    let pin_hash = bcrypt::hash(&pin, bcrypt::DEFAULT_COST).map_err(|e| e.to_string())?;
    sqlx::query!(
        "INSERT INTO users (name, pin_hash, role) VALUES ($1, $2, $3)",
        name,
        pin_hash,
        role
    )
    .execute(&state.db)
    .await
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn get_users(state: tauri::State<'_, AppState>) -> Result<Vec<AuthUser>, String> {
    let rows = sqlx::query!("SELECT id, name, role FROM users WHERE active = true ORDER BY name")
        .fetch_all(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    Ok(rows
        .into_iter()
        .map(|r| AuthUser {
            id: r.id.to_string(),
            name: r.name,
            role: r.role,
        })
        .collect())
}

#[tauri::command]
pub async fn delete_user(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    let uid: Uuid = id.parse().map_err(|e: uuid::Error| e.to_string())?;

    #[derive(sqlx::FromRow)]
    struct RoleRow { role: String }
    let user: RoleRow = sqlx::query_as("SELECT role FROM users WHERE id = $1 AND active = true")
        .bind(uid)
        .fetch_one(&state.db)
        .await
        .map_err(|_| "User not found".to_string())?;

    if user.role == "admin" {
        let count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM users WHERE role = 'admin' AND active = true",
        )
        .fetch_one(&state.db)
        .await
        .map_err(|e| e.to_string())?;
        if count <= 1 {
            return Err("Cannot remove the last admin account".to_string());
        }
    }

    sqlx::query("UPDATE users SET active = false WHERE id = $1")
        .bind(uid)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn reset_user_pin(
    id: String,
    new_pin: String,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    if new_pin.len() != 4 || !new_pin.chars().all(|c| c.is_ascii_digit()) {
        return Err("PIN must be exactly 4 digits".to_string());
    }
    let uid: Uuid = id.parse().map_err(|e: uuid::Error| e.to_string())?;
    let pin_hash = bcrypt::hash(&new_pin, bcrypt::DEFAULT_COST).map_err(|e| e.to_string())?;
    sqlx::query("UPDATE users SET pin_hash = $2 WHERE id = $1")
        .bind(uid)
        .bind(pin_hash)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn update_user_role(
    id: String,
    role: String,
    state: tauri::State<'_, AppState>,
) -> Result<AuthUser, String> {
    if role != "admin" && role != "cashier" {
        return Err("Invalid role".to_string());
    }
    let uid: Uuid = id.parse().map_err(|e: uuid::Error| e.to_string())?;

    if role == "cashier" {
        #[derive(sqlx::FromRow)]
        struct RoleRow { role: String }
        let current: RoleRow = sqlx::query_as("SELECT role FROM users WHERE id = $1")
            .bind(uid)
            .fetch_one(&state.db)
            .await
            .map_err(|e| e.to_string())?;
        if current.role == "admin" {
            let count: i64 = sqlx::query_scalar(
                "SELECT COUNT(*) FROM users WHERE role = 'admin' AND active = true",
            )
            .fetch_one(&state.db)
            .await
            .map_err(|e| e.to_string())?;
            if count <= 1 {
                return Err("Cannot demote the last admin".to_string());
            }
        }
    }

    #[derive(sqlx::FromRow)]
    struct UserRow { id: Uuid, name: String, role: String }
    let row: UserRow = sqlx::query_as(
        "UPDATE users SET role = $2 WHERE id = $1 RETURNING id, name, role",
    )
    .bind(uid)
    .bind(&role)
    .fetch_one(&state.db)
    .await
    .map_err(|e| e.to_string())?;

    Ok(AuthUser {
        id: row.id.to_string(),
        name: row.name,
        role: row.role,
    })
}
