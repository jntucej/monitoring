# Decision Log

- **DEC-001**: Adopted hybrid deployment model (MacBook for QA/dev, Debian server for core runtime). Reason: 8GB RAM preservation.
- **DEC-002**: Used PostgreSQL outbox pattern with `FOR UPDATE SKIP LOCKED` for reliable event relay without heavy message brokers.
