use serde_json::Value;
use std::io::{self, Read, Write};
pub const HOST: &str = "com.jessearchive.browser";
pub const FIREFOX_ID: &str = "browser@jessearchive.local";
pub const CHROMIUM_ID: &str = include_str!("../../browser-extension/chromium-id.txt");
/// IDs the stores assigned to the published Chromium extension: unlike the unpacked
/// copy (CHROMIUM_ID, fixed by the public key in its manifest) they cannot be chosen.
pub const CHROMIUM_STORE_IDS: &[&str] = &[
    "odgnlpapinmknnmibaiogdmbcamlajgf", // Chrome Web Store
];
/// Origins of every Chromium copy of the extension the helper accepts.
pub fn chromium_origins() -> Vec<String> {
    std::iter::once(CHROMIUM_ID.trim())
        .chain(CHROMIUM_STORE_IDS.iter().copied())
        .map(|id| format!("chrome-extension://{id}/"))
        .collect()
}
pub fn directory() -> std::path::PathBuf {
    std::path::PathBuf::from(std::env::var_os("APPDATA").unwrap_or_default())
        .join("JesseArchive")
        .join("browser")
}
pub fn read_frame(reader: &mut impl Read) -> io::Result<Value> {
    let mut length = [0; 4];
    reader.read_exact(&mut length)?;
    let length = u32::from_le_bytes(length) as usize;
    if length == 0 || length > 262144 {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Invalid message length",
        ));
    }
    let mut bytes = vec![0; length];
    reader.read_exact(&mut bytes)?;
    serde_json::from_slice(&bytes).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))
}
pub fn write_frame(writer: &mut impl Write, value: &Value) -> io::Result<()> {
    let bytes = serde_json::to_vec(value)?;
    if bytes.len() > 262144 {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Message too large",
        ));
    }
    writer.write_all(&(bytes.len() as u32).to_le_bytes())?;
    writer.write_all(&bytes)?;
    writer.flush()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn framing_and_limits() {
        let expected = serde_json::json!({"kind":"fill","username":"à日本語"});
        let mut bytes = Vec::new();
        write_frame(&mut bytes, &expected).unwrap();
        assert_eq!(read_frame(&mut bytes.as_slice()).unwrap(), expected);
        assert!(read_frame(&mut u32::MAX.to_le_bytes().as_slice()).is_err());
        assert!(read_frame(&mut [0, 0, 0, 0].as_slice()).is_err());
    }
    /// serde_json before 1.0.157 parsed the text inside its private marker again, at any
    /// depth, outside the nesting limit (RUSTSEC-2026-0650): messages carry values chosen
    /// by web pages. A marker inside another one must be refused.
    #[test]
    fn nested_private_json_markers_are_rejected() {
        const MARKER: &str = "$serde_json::private::RawValue";
        let inner = serde_json::json!({ MARKER: "1" }).to_string();
        let mut frame = Vec::new();
        write_frame(
            &mut frame,
            &serde_json::json!({"options": { MARKER: inner }}),
        )
        .unwrap();
        assert!(read_frame(&mut frame.as_slice()).is_err());
    }
    #[test]
    fn unpacked_and_store_extensions_are_both_allowed() {
        let origins = chromium_origins();
        assert_eq!(origins.len(), 1 + CHROMIUM_STORE_IDS.len());
        assert_eq!(
            origins[0],
            format!("chrome-extension://{}/", CHROMIUM_ID.trim())
        );
        for id in std::iter::once(CHROMIUM_ID.trim()).chain(CHROMIUM_STORE_IDS.iter().copied()) {
            // Chromium IDs: 32 letters a-p.
            assert!(
                id.len() == 32 && id.bytes().all(|b| (b'a'..=b'p').contains(&b)),
                "{id}"
            );
        }
    }
}
