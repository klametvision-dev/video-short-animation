#!/usr/bin/env python3
"""edge-tts CLI that honours SSL_CERT_FILE.

edge-tts only trusts certifi's CA list, so it fails behind a TLS-inspecting
proxy (cloud sandboxes, corporate networks). When SSL_CERT_FILE is set, use that
bundle instead. Certificate verification stays on. Same arguments as `edge-tts`.
"""
import os
import sys

import certifi

bundle = os.environ.get("SSL_CERT_FILE")
if bundle and os.path.isfile(bundle):
    certifi.where = lambda: bundle

from edge_tts.__main__ import main  # noqa: E402  (must follow the certifi override)

if __name__ == "__main__":
    sys.exit(main())
