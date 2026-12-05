# Workspace persistence

Files are in memory by default and are cleared on refresh.

Users can explicitly:

- **Download all** as a TAR archive.
- **Export workspace** as a password-encrypted JSON file.
- **Save to browser** as a password-encrypted IndexedDB copy.
- **Restore from browser** using the same password.
- **Forget saved** to remove the encrypted browser copy.
- **Import workspace** from an exported JSON file.

Workflow settings presets can store the selected OpenSSL version, TLS hostname,
and CSR SAN in localStorage. Saved workspaces use IndexedDB. Presets never contain files, mappings, or
passwords.

Browser persistence is opt-in, encrypted with PBKDF2-SHA256 and AES-GCM, and
limited by IndexedDB/browser storage quotas. A saved workspace is not removed by
**Reset**; use **Forget saved** explicitly. It never happens automatically. Private keys
remain sensitive, so prefer test keys and clear the browser workspace when
finished.
