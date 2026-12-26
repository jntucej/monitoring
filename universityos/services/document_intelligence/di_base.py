"""Point the UniversityOS Document Intelligence BFF at the in-repo service.

Resolution order (first set wins):
  1. UNIVERSITYOS_DI_BASE  - explicit override (local dev / tests)
  2. DI_SERVICE_URL        - compose-injected URL of the gate_di_service sidecar
  3. default               - http://gate_di_service:8000

The DI service exposes /api/v1/intelligence/* (universityos/services/web_app.py).
"""

def di_base():
    import os
    return (
        os.environ.get("UNIVERSITYOS_DI_BASE")
        or os.environ.get("DI_SERVICE_URL")
        or "http://gate_di_service:8000"
    )
