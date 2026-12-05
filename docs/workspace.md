# Workspace persistence

Files are in memory by default and are cleared on refresh.

Users can explicitly:

- **Download all** as a TAR archive.
- **Export workspace** as a password-encrypted JSON file.
- **Save to browser** as a password-encrypted localStorage copy.
- **Restore from browser** using the same password.
- **Import workspace** from an exported JSON file.

Workflow settings presets can store the selected OpenSSL version, TLS hostname,
and CSR SAN in localStorage. Presets never contain files, mappings, or
passwords.

Browser persistence is opt-in, encrypted with PBKDF2-SHA256 and AES-GCM, and
limited by browser storage quotas. It never happens automatically. Private keys
remain sensitive, so prefer test keys and clear the browser workspace when
finished.
