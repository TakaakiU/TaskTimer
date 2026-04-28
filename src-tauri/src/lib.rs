// TaskTimer Rust entry point.
// Tauri commands for tasks, timer, entries, summary, snapshot, and settings
// will be registered here in subsequent milestones (M1-M6).

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::default().build())
        .invoke_handler(tauri::generate_handler![])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
