use serde::Deserialize;

#[derive(Deserialize)]
pub struct ReceiptItem {
    pub name: String,
    pub quantity: i32,
    pub unit_price: f64,
    pub note: Option<String>,
}

// ── ESC/POS receipt builder ────────────────────────────────────────────────────

const WIDTH: usize = 42;

fn fmt_usd(v: f64) -> String {
    format!("${:.2}", v)
}

fn fmt_lbp(v: f64) -> String {
    let n = v.round() as i64;
    let s = n.to_string();
    let mut out = String::new();
    let len = s.len();
    for (i, c) in s.chars().enumerate() {
        if i > 0 && (len - i) % 3 == 0 {
            out.push(',');
        }
        out.push(c);
    }
    format!("{} LL", out)
}

fn two_col(left: &str, right: &str) -> String {
    let used = left.len() + right.len();
    let pad = if used < WIDTH { WIDTH - used } else { 1 };
    format!("{}{}{}", left, " ".repeat(pad), right)
}

/// Converts a base64 data-URL or raw base64 PNG/JPEG to ESC/POS GS v 0 raster bytes.
/// Returns None if conversion fails (missing dep, bad data, etc.) — caller skips gracefully.
fn logo_to_escpos(data_url: &str) -> Option<Vec<u8>> {
    use base64::Engine;

    // Strip "data:image/...;base64," prefix if present
    let b64 = if let Some(idx) = data_url.find(',') {
        &data_url[idx + 1..]
    } else {
        data_url
    };

    let bytes = base64::engine::general_purpose::STANDARD.decode(b64).ok()?;
    let img = image::load_from_memory(&bytes).ok()?;

    // Resize to max 300px wide — safe for both 58mm (384 dots) and 80mm (576 dots) paper
    let max_w = 300u32;
    let (iw, ih) = (img.width(), img.height());
    let img = if iw > max_w {
        let new_h = (ih as f32 * max_w as f32 / iw as f32).round() as u32;
        img.resize(max_w, new_h, image::imageops::FilterType::Lanczos3)
    } else {
        img
    };

    let gray = img.into_luma8();
    let (pw, ph) = (gray.width(), gray.height());
    let bytes_per_row = ((pw + 7) / 8) as usize;

    // GS v 0  m  xL xH  yL yH  [data]
    let mut out: Vec<u8> = Vec::new();
    out.extend_from_slice(&[0x1D, 0x76, 0x30, 0x00]);
    out.push((bytes_per_row & 0xFF) as u8);
    out.push(((bytes_per_row >> 8) & 0xFF) as u8);
    out.push((ph & 0xFF) as u8);
    out.push(((ph >> 8) & 0xFF) as u8);

    for y in 0..ph {
        for bx in 0..bytes_per_row {
            let mut byte = 0u8;
            for bit in 0..8usize {
                let px = bx as u32 * 8 + bit as u32;
                if px < pw {
                    let luma = gray.get_pixel(px, y)[0];
                    if luma < 128 {
                        byte |= 1 << (7 - bit);
                    }
                }
            }
            out.push(byte);
        }
    }

    Some(out)
}

fn build_receipt_bytes(
    restaurant_name: &str,
    restaurant_logo: Option<&str>,
    table_label: &str,
    date: &str,
    time: &str,
    items: &[ReceiptItem],
    total_usd: f64,
    discount_usd: Option<f64>,
    exchange_rate: f64,
    change_usd: Option<f64>,
) -> Vec<u8> {
    let mut b: Vec<u8> = Vec::new();
    let sep = "-".repeat(WIDTH);

    // Initialize printer
    b.extend_from_slice(&[0x1B, 0x40]);

    // Center align for header
    b.extend_from_slice(&[0x1B, 0x61, 0x01]);

    // Logo (if provided and convertible)
    if let Some(logo) = restaurant_logo {
        if let Some(logo_bytes) = logo_to_escpos(logo) {
            b.extend_from_slice(&logo_bytes);
            b.push(b'\n');
        }
    }

    // Restaurant name — bold
    b.extend_from_slice(&[0x1B, 0x45, 0x01]);
    b.extend_from_slice(restaurant_name.as_bytes());
    b.push(b'\n');
    b.extend_from_slice(&[0x1B, 0x45, 0x00]);
    b.extend_from_slice(b"Thank you for dining with us\n");

    // Left-align for body
    b.extend_from_slice(&[0x1B, 0x61, 0x00]);
    b.extend_from_slice(sep.as_bytes()); b.push(b'\n');

    b.extend_from_slice(format!("Order: {}\n", table_label).as_bytes());
    b.extend_from_slice(format!("Date:  {}   Time: {}\n", date, time).as_bytes());
    b.extend_from_slice(sep.as_bytes()); b.push(b'\n');

    // Items
    for item in items {
        let line_total = item.unit_price * item.quantity as f64;
        let prefix = format!("{}x {}", item.quantity, item.name);
        b.extend_from_slice(two_col(&prefix, &fmt_usd(line_total)).as_bytes());
        b.push(b'\n');
        b.extend_from_slice(
            format!("{:>width$}\n", fmt_lbp(line_total * exchange_rate), width = WIDTH).as_bytes(),
        );
        if let Some(note) = &item.note {
            let trimmed = note.trim();
            if !trimmed.is_empty() {
                b.extend_from_slice(format!("  * {}\n", trimmed).as_bytes());
            }
        }
    }

    b.extend_from_slice(sep.as_bytes()); b.push(b'\n');

    // Subtotal + discount (only when a discount was applied)
    if let Some(disc) = discount_usd {
        if disc > 0.005 {
            let subtotal = total_usd + disc;
            b.extend_from_slice(two_col("SUBTOTAL", &fmt_usd(subtotal)).as_bytes());
            b.push(b'\n');
            b.extend_from_slice(
                format!("{:>width$}\n", fmt_lbp(subtotal * exchange_rate), width = WIDTH).as_bytes(),
            );
            b.extend_from_slice(two_col("DISCOUNT", &format!("-{}", fmt_usd(disc))).as_bytes());
            b.push(b'\n');
        }
    }

    // Total — bold
    b.extend_from_slice(&[0x1B, 0x45, 0x01]);
    b.extend_from_slice(two_col("TOTAL", &fmt_usd(total_usd)).as_bytes());
    b.push(b'\n');
    b.extend_from_slice(&[0x1B, 0x45, 0x00]);
    b.extend_from_slice(
        format!("{:>width$}\n", fmt_lbp(total_usd * exchange_rate), width = WIDTH).as_bytes(),
    );

    // Change (only if positive)
    if let Some(change) = change_usd {
        if change > 0.005 {
            b.extend_from_slice(sep.as_bytes()); b.push(b'\n');
            b.extend_from_slice(two_col("Change", &fmt_usd(change)).as_bytes());
            b.push(b'\n');
            b.extend_from_slice(
                format!("{:>width$}\n", fmt_lbp(change * exchange_rate), width = WIDTH).as_bytes(),
            );
        }
    }

    b.extend_from_slice(sep.as_bytes()); b.push(b'\n');

    // Footer — center
    b.extend_from_slice(&[0x1B, 0x61, 0x01]);
    b.extend_from_slice(b"See you again soon!\n");
    b.extend_from_slice(&[0x1B, 0x61, 0x00]);

    // Feed 4 lines then partial cut
    b.extend_from_slice(&[0x1B, 0x64, 0x04]);
    b.extend_from_slice(&[0x1D, 0x56, 0x01]);

    b
}

// ── Windows raw printing ──────────────────────────────────────────────────────

#[cfg(windows)]
fn raw_print(printer_name: &str, data: &[u8]) -> Result<(), String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::ptr;
    use winapi::shared::minwindef::DWORD;
    use winapi::um::winspool::{
        ClosePrinter, EndDocPrinter, EndPagePrinter, OpenPrinterW,
        StartDocPrinterW, StartPagePrinter, WritePrinter, DOC_INFO_1W,
    };

    fn wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
    }

    let name_w    = wide(printer_name);
    let docname_w = wide("Receipt");
    let raw_w     = wide("RAW");

    unsafe {
        let mut handle = ptr::null_mut();
        if OpenPrinterW(name_w.as_ptr() as *mut u16, &mut handle, ptr::null_mut()) == 0 {
            return Err(format!("Cannot open printer \"{}\"", printer_name));
        }

        let doc = DOC_INFO_1W {
            pDocName:    docname_w.as_ptr() as *mut u16,
            pOutputFile: ptr::null_mut(),
            pDatatype:   raw_w.as_ptr() as *mut u16,
        };

        if StartDocPrinterW(handle, 1, &doc as *const _ as *mut u8) == 0 {
            ClosePrinter(handle);
            return Err("Failed to start print job".to_string());
        }

        if StartPagePrinter(handle) == 0 {
            EndDocPrinter(handle);
            ClosePrinter(handle);
            return Err("Failed to start page".to_string());
        }

        let mut written: DWORD = 0;
        WritePrinter(
            handle,
            data.as_ptr() as *mut _,
            data.len() as DWORD,
            &mut written,
        );

        EndPagePrinter(handle);
        EndDocPrinter(handle);
        ClosePrinter(handle);
    }

    Ok(())
}

#[cfg(windows)]
fn enum_printers_win() -> Vec<String> {
    use std::ptr;
    use winapi::shared::minwindef::DWORD;
    use winapi::um::winspool::{
        EnumPrintersW, PRINTER_ENUM_CONNECTIONS, PRINTER_ENUM_LOCAL, PRINTER_INFO_2W,
    };

    unsafe {
        let mut needed: DWORD = 0;
        let mut count: DWORD = 0;

        EnumPrintersW(
            PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS,
            ptr::null_mut(), 2,
            ptr::null_mut(), 0,
            &mut needed, &mut count,
        );

        if needed == 0 {
            return vec![];
        }

        let mut buf = vec![0u8; needed as usize];
        if EnumPrintersW(
            PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS,
            ptr::null_mut(), 2,
            buf.as_mut_ptr(),
            needed,
            &mut needed, &mut count,
        ) == 0 {
            return vec![];
        }

        let infos = std::slice::from_raw_parts(
            buf.as_ptr() as *const PRINTER_INFO_2W,
            count as usize,
        );

        infos.iter().filter_map(|info| {
            if info.pPrinterName.is_null() { return None; }
            let mut len = 0usize;
            while *info.pPrinterName.add(len) != 0 { len += 1; }
            let wide = std::slice::from_raw_parts(info.pPrinterName, len);
            Some(String::from_utf16_lossy(wide))
        }).collect()
    }
}

// ── Tauri commands ─────────────────────────────────────────────────────────────

#[tauri::command]
pub fn get_printers() -> Vec<String> {
    #[cfg(windows)]
    { enum_printers_win() }
    #[cfg(not(windows))]
    { vec![] }
}

#[tauri::command]
pub fn print_receipt(
    printer_name: String,
    restaurant_name: String,
    restaurant_logo: Option<String>,
    table_label: String,
    date: String,
    time: String,
    items: Vec<ReceiptItem>,
    total_usd: f64,
    discount_usd: Option<f64>,
    exchange_rate: f64,
    change_usd: Option<f64>,
) -> Result<(), String> {
    let bytes = build_receipt_bytes(
        &restaurant_name,
        restaurant_logo.as_deref(),
        &table_label, &date, &time, &items,
        total_usd, discount_usd, exchange_rate, change_usd,
    );
    #[cfg(windows)]
    { raw_print(&printer_name, &bytes) }
    #[cfg(not(windows))]
    { Err("Direct printing is only supported on Windows".to_string()) }
}

// ── Z-Report printing ──────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct ZTopItemPrint {
    pub name: String,
    pub qty_sold: i64,
    pub revenue_usd: f64,
}

#[derive(Deserialize)]
pub struct ZReportPrint {
    pub date: String,
    pub order_count: i64,
    pub voided_count: i64,
    pub items_sold: i64,
    pub gross_usd: f64,
    pub total_discount_usd: f64,
    pub net_usd: f64,
    pub cash_usd_collected: f64,
    pub cash_lbp_collected: f64,
    pub top_items: Vec<ZTopItemPrint>,
}

fn build_z_report_bytes(
    restaurant_name: &str,
    restaurant_logo: Option<&str>,
    report: &ZReportPrint,
    exchange_rate: f64,
) -> Vec<u8> {
    let mut b: Vec<u8> = Vec::new();
    let sep_eq = "=".repeat(WIDTH);
    let sep_dash = "-".repeat(WIDTH);

    b.extend_from_slice(&[0x1B, 0x40]);                 // init
    b.extend_from_slice(&[0x1B, 0x61, 0x01]);           // center

    if let Some(logo) = restaurant_logo {
        if let Some(lb) = logo_to_escpos(logo) {
            b.extend_from_slice(&lb);
            b.push(b'\n');
        }
    }

    b.extend_from_slice(&[0x1B, 0x45, 0x01]);
    b.extend_from_slice(restaurant_name.as_bytes());
    b.push(b'\n');
    b.extend_from_slice(&[0x1B, 0x45, 0x00]);
    b.extend_from_slice(sep_eq.as_bytes()); b.push(b'\n');
    b.extend_from_slice(b"Z-REPORT\n");
    b.extend_from_slice(report.date.as_bytes()); b.push(b'\n');
    b.extend_from_slice(sep_eq.as_bytes()); b.push(b'\n');

    b.extend_from_slice(&[0x1B, 0x61, 0x00]);           // left
    b.extend_from_slice(
        two_col(&format!("Orders: {}", report.order_count),
                &format!("Items: {}", report.items_sold)).as_bytes(),
    ); b.push(b'\n');
    if report.voided_count > 0 {
        b.extend_from_slice(format!("Voided: {}\n", report.voided_count).as_bytes());
    }
    b.extend_from_slice(sep_dash.as_bytes()); b.push(b'\n');

    b.extend_from_slice(b"REVENUE\n");
    b.extend_from_slice(two_col("  Gross", &fmt_usd(report.gross_usd)).as_bytes());
    b.push(b'\n');
    if report.total_discount_usd > 0.005 {
        b.extend_from_slice(
            two_col("  Discounts", &format!("-{}", fmt_usd(report.total_discount_usd))).as_bytes(),
        ); b.push(b'\n');
    }
    b.extend_from_slice(&[0x1B, 0x45, 0x01]);
    b.extend_from_slice(two_col("  NET REVENUE", &fmt_usd(report.net_usd)).as_bytes());
    b.push(b'\n');
    b.extend_from_slice(&[0x1B, 0x45, 0x00]);
    b.extend_from_slice(
        format!("{:>width$}\n", fmt_lbp(report.net_usd * exchange_rate), width = WIDTH).as_bytes(),
    );
    b.extend_from_slice(sep_dash.as_bytes()); b.push(b'\n');

    b.extend_from_slice(b"CASH COLLECTED\n");
    b.extend_from_slice(two_col("  USD Cash", &fmt_usd(report.cash_usd_collected)).as_bytes());
    b.push(b'\n');
    b.extend_from_slice(two_col("  LBP Cash", &fmt_lbp(report.cash_lbp_collected)).as_bytes());
    b.push(b'\n');
    b.extend_from_slice(sep_dash.as_bytes()); b.push(b'\n');

    if !report.top_items.is_empty() {
        b.extend_from_slice(b"TOP ITEMS\n");
        for item in &report.top_items {
            let right = format!("{}x  {}", item.qty_sold, fmt_usd(item.revenue_usd));
            let name = if item.name.len() > WIDTH.saturating_sub(right.len() + 2) {
                &item.name[..WIDTH.saturating_sub(right.len() + 5)]
            } else {
                &item.name
            };
            b.extend_from_slice(two_col(name, &right).as_bytes());
            b.push(b'\n');
        }
        b.extend_from_slice(sep_dash.as_bytes()); b.push(b'\n');
    }

    b.extend_from_slice(&[0x1B, 0x61, 0x01]);           // center
    b.extend_from_slice(sep_eq.as_bytes()); b.push(b'\n');
    b.extend_from_slice(b"** END OF DAY **\n");
    b.extend_from_slice(&[0x1B, 0x61, 0x00]);
    b.extend_from_slice(&[0x1B, 0x64, 0x04]);
    b.extend_from_slice(&[0x1D, 0x56, 0x01]);

    b
}

#[tauri::command]
pub fn print_z_report(
    printer_name: String,
    restaurant_name: String,
    restaurant_logo: Option<String>,
    report: ZReportPrint,
    exchange_rate: f64,
) -> Result<(), String> {
    let bytes = build_z_report_bytes(
        &restaurant_name,
        restaurant_logo.as_deref(),
        &report,
        exchange_rate,
    );
    #[cfg(windows)]
    { raw_print(&printer_name, &bytes) }
    #[cfg(not(windows))]
    { Err("Direct printing is only supported on Windows".to_string()) }
}

#[tauri::command]
pub fn test_print(
    printer_name: String,
    restaurant_name: String,
    restaurant_logo: Option<String>,
) -> Result<(), String> {
    let mut b: Vec<u8> = Vec::new();
    let sep = "-".repeat(WIDTH);

    b.extend_from_slice(&[0x1B, 0x40]);
    b.extend_from_slice(&[0x1B, 0x61, 0x01]);

    if let Some(logo) = restaurant_logo {
        if let Some(logo_bytes) = logo_to_escpos(&logo) {
            b.extend_from_slice(&logo_bytes);
            b.push(b'\n');
        }
    }

    b.extend_from_slice(&[0x1B, 0x45, 0x01]);
    b.extend_from_slice(restaurant_name.as_bytes());
    b.push(b'\n');
    b.extend_from_slice(&[0x1B, 0x45, 0x00]);
    b.extend_from_slice(sep.as_bytes()); b.push(b'\n');
    b.extend_from_slice(b"Printer test successful!\n");
    b.extend_from_slice(sep.as_bytes()); b.push(b'\n');
    b.extend_from_slice(&[0x1B, 0x61, 0x00]);
    b.extend_from_slice(&[0x1B, 0x64, 0x04]);
    b.extend_from_slice(&[0x1D, 0x56, 0x01]);

    #[cfg(windows)]
    { raw_print(&printer_name, &b) }
    #[cfg(not(windows))]
    { Err("Direct printing is only supported on Windows".to_string()) }
}
