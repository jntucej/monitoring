"""UniversityOS Document Intelligence & Configuration Engine.

Provider-independent, deterministic-first document processing pipeline:

    Upload → Security/Quarantine → Extraction → LLM Understanding →
    Schema Mapping → Deterministic Validation → Immutable Change Set →
    Approval → Controlled Execution → Independent Verification → Audit

The LLM is a pluggable intelligence component, never the foundation.
When no provider is configured, the entire manual workflow still works.
"""
__version__ = "1.0.0"
