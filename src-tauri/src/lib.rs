mod commands;
mod server;

use sqlx::PgPool;
use tauri::Manager;

pub struct AppState {
    pub db: PgPool,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            dotenvy::dotenv().ok();
            let db_url = std::env::var("DATABASE_URL")
                .expect("DATABASE_URL must be set in .env");
            let pool = tauri::async_runtime::block_on(async {
                let p = PgPool::connect(&db_url).await
                    .expect("Failed to connect to PostgreSQL");
                sqlx::query(
                    "ALTER TABLE orders
                       ADD COLUMN IF NOT EXISTS paid_usd           NUMERIC(10,2),
                       ADD COLUMN IF NOT EXISTS paid_lbp           NUMERIC(12,2),
                       ADD COLUMN IF NOT EXISTS exchange_rate_used NUMERIC(10,2)",
                )
                .execute(&p)
                .await
                .expect("Failed to add payment columns to orders");
                sqlx::query(
                    "ALTER TABLE orders
                       ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10,2) NOT NULL DEFAULT 0",
                )
                .execute(&p)
                .await
                .expect("Failed to add discount_amount to orders");
                p
            });
            let server_db = pool.clone();
            let server_app = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                server::start_server(server_db, server_app).await;
            });
            app.manage(AppState { db: pool });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // auth
            commands::auth::has_users,
            commands::auth::login,
            commands::auth::create_user,
            commands::auth::get_users,
            commands::auth::delete_user,
            commands::auth::reset_user_pin,
            commands::auth::update_user_role,
            // menu management
            commands::menu::get_categories_with_count,
            commands::menu::create_category,
            commands::menu::update_category,
            commands::menu::delete_category,
            commands::menu::get_menu_items_managed,
            commands::menu::create_menu_item,
            commands::menu::update_menu_item,
            commands::menu::delete_menu_item,
            commands::menu::save_item_image,
            commands::menu::adjust_stock,
            // pos
            commands::pos::get_tables,
            commands::pos::get_busy_table_ids,
            commands::pos::get_categories,
            commands::pos::get_menu_items,
            commands::pos::get_or_create_order,
            commands::pos::add_order_item,
            commands::pos::update_item_quantity,
            commands::pos::close_order,
            commands::pos::get_order,
            commands::pos::get_active_order_for_table,
            commands::pos::void_order,
            commands::pos::create_togo_order,
            commands::pos::set_order_discount,
            commands::pos::set_item_note,
            // expenses
            commands::expenses::get_suppliers,
            commands::expenses::create_supplier,
            commands::expenses::get_expenses,
            commands::expenses::create_expense,
            commands::expenses::update_expense,
            commands::expenses::delete_expense,
            commands::expenses::save_expense_receipt,
            // reports
            commands::reports::get_report,
            commands::reports::get_z_report,
            // transactions
            commands::transactions::get_transactions,
            // tables management
            commands::tables::get_tables_managed,
            commands::tables::create_table,
            commands::tables::update_table,
            commands::tables::toggle_table,
            commands::tables::delete_table,
            // printer
            commands::printer::get_printers,
            commands::printer::print_receipt,
            commands::printer::print_z_report,
            commands::printer::test_print,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
