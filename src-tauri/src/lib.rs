mod commands;
mod db;

use std::sync::Mutex;

use db::AppDb;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let conn = db::init(app.handle())?;
            app.manage(AppDb(Mutex::new(conn)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::tasks::get_tasks,
            commands::tasks::create_task,
            commands::tasks::update_task,
            commands::tasks::complete_task,
            commands::tasks::delete_task,
            commands::tasks::reorder_tasks,
            commands::timer::start_timer,
            commands::timer::stop_timer,
            commands::timer::get_running_entries,
            commands::entries::get_entries,
            commands::entries::update_entry,
            commands::entries::delete_entry,
            commands::snapshot::save_snapshot,
            commands::snapshot::get_recoveries,
            commands::snapshot::resolve_recovery,
            commands::summary::get_summary,
            commands::settings::get_settings,
            commands::settings::update_setting,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
