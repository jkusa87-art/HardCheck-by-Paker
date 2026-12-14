// Bez okna konsoli w wydaniu dla Windows
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    hardcheck_app_lib::run()
}
