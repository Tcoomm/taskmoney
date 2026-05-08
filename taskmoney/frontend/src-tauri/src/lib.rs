use hmac::{Hmac, Mac};
use reqwest::header::{HeaderMap, HeaderValue};
use rusqlite::types::{Value as SqlValue, ValueRef};
use rusqlite::{params_from_iter, Connection};
use serde::Deserialize;
use serde_json::{Map as JsonMap, Value as JsonValue};
use sha2::Sha256;
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{image::Image, Manager};

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Deserialize)]
struct SqlCommand {
    sql: String,
    params: Vec<JsonValue>,
}

fn db_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|error| error.to_string())?;
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir.join("taskmoney.sqlite"))
}

fn open_db(app: &tauri::AppHandle) -> Result<Connection, String> {
    let connection = Connection::open(db_path(app)?).map_err(|error| error.to_string())?;
    connection
        .execute_batch("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;")
        .map_err(|error| error.to_string())?;
    Ok(connection)
}

fn json_to_sql_value(value: &JsonValue) -> SqlValue {
    match value {
        JsonValue::Null => SqlValue::Null,
        JsonValue::Bool(value) => SqlValue::Integer(if *value { 1 } else { 0 }),
        JsonValue::Number(value) => {
            if let Some(integer) = value.as_i64() {
                SqlValue::Integer(integer)
            } else if let Some(float) = value.as_f64() {
                SqlValue::Real(float)
            } else {
                SqlValue::Null
            }
        }
        JsonValue::String(value) => SqlValue::Text(value.clone()),
        _ => SqlValue::Text(value.to_string()),
    }
}

fn sql_to_json_value(value: ValueRef<'_>) -> JsonValue {
    match value {
        ValueRef::Null => JsonValue::Null,
        ValueRef::Integer(value) => JsonValue::from(value),
        ValueRef::Real(value) => JsonValue::from(value),
        ValueRef::Text(value) => JsonValue::from(String::from_utf8_lossy(value).to_string()),
        ValueRef::Blob(value) => JsonValue::from(hex::encode(value)),
    }
}

#[tauri::command]
fn sqlite_execute_script(app: tauri::AppHandle, sql: String) -> Result<(), String> {
    let connection = open_db(&app)?;
    connection.execute_batch(&sql).map_err(|error| error.to_string())
}

#[tauri::command]
fn sqlite_execute(app: tauri::AppHandle, sql: String, params: Vec<JsonValue>) -> Result<usize, String> {
    let connection = open_db(&app)?;
    let values: Vec<SqlValue> = params.iter().map(json_to_sql_value).collect();
    connection
        .execute(&sql, params_from_iter(values.iter()))
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn sqlite_execute_batch(app: tauri::AppHandle, commands: Vec<SqlCommand>) -> Result<(), String> {
    let mut connection = open_db(&app)?;
    let transaction = connection.transaction().map_err(|error| error.to_string())?;
    for command in commands {
        let values: Vec<SqlValue> = command.params.iter().map(json_to_sql_value).collect();
        transaction
            .execute(&command.sql, params_from_iter(values.iter()))
            .map_err(|error| error.to_string())?;
    }
    transaction.commit().map_err(|error| error.to_string())
}

#[tauri::command]
fn sqlite_query(app: tauri::AppHandle, sql: String, params: Vec<JsonValue>) -> Result<Vec<JsonValue>, String> {
    let connection = open_db(&app)?;
    let values: Vec<SqlValue> = params.iter().map(json_to_sql_value).collect();
    let mut statement = connection.prepare(&sql).map_err(|error| error.to_string())?;
    let column_names: Vec<String> = statement
        .column_names()
        .iter()
        .map(|name| name.to_string())
        .collect();
    let rows = statement
        .query_map(params_from_iter(values.iter()), |row| {
            let mut object = JsonMap::new();
            for (index, name) in column_names.iter().enumerate() {
                object.insert(name.clone(), sql_to_json_value(row.get_ref(index)?));
            }
            Ok(JsonValue::Object(object))
        })
        .map_err(|error| error.to_string())?;

    let mut result = Vec::new();
    for row in rows {
        result.push(row.map_err(|error| error.to_string())?);
    }
    Ok(result)
}

#[tauri::command]
async fn bybit_signed_get(
    api_key: String,
    api_secret: String,
    environment: String,
    endpoint: String,
    query: String,
) -> Result<String, String> {
    let base_url = if environment == "testnet" {
        "https://api-testnet.bybit.com"
    } else {
        "https://api.bybit.com"
    };
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| error.to_string())?
        .as_millis()
        .to_string();
    let recv_window = "5000";
    let payload = format!("{}{}{}{}", timestamp, api_key, recv_window, query);
    let mut mac = HmacSha256::new_from_slice(api_secret.as_bytes()).map_err(|error| error.to_string())?;
    mac.update(payload.as_bytes());
    let signature = hex::encode(mac.finalize().into_bytes());

    let mut headers = HeaderMap::new();
    headers.insert("X-BAPI-API-KEY", HeaderValue::from_str(&api_key).map_err(|error| error.to_string())?);
    headers.insert("X-BAPI-SIGN", HeaderValue::from_str(&signature).map_err(|error| error.to_string())?);
    headers.insert("X-BAPI-TIMESTAMP", HeaderValue::from_str(&timestamp).map_err(|error| error.to_string())?);
    headers.insert("X-BAPI-RECV-WINDOW", HeaderValue::from_static(recv_window));
    headers.insert("X-BAPI-SIGN-TYPE", HeaderValue::from_static("2"));

    let url = format!("{}{}?{}", base_url, endpoint, query);
    let response = reqwest::Client::new()
        .get(url)
        .headers(headers)
        .send()
        .await
        .map_err(|error| error.to_string())?;
    let status = response.status();
    let body = response.text().await.map_err(|error| error.to_string())?;
    if !status.is_success() {
        return Err(format!("Bybit HTTP {}: {}", status, body));
    }
    Ok(body)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let icon = Image::new(include_bytes!("app-icon-128.rgba"), 128, 128);
                window.set_icon(icon)?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            bybit_signed_get,
            sqlite_execute_script,
            sqlite_execute,
            sqlite_execute_batch,
            sqlite_query
        ])
        .run(tauri::generate_context!())
        .expect("error while running TaskMoney");
}
