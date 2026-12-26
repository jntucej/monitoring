# Phase 3 exam results release load test — 2026-12-25T09:30:53.792Z

```json
{
  "http_req_duration": {
    "type": "trend",
    "contains": "time",
    "values": {
      "p(90)": 4.216663,
      "p(95)": 5.129988,
      "avg": 15.73997425568519,
      "min": 1.362682,
      "med": 2.318712,
      "max": 3352.791937
    },
    "thresholds": {
      "p(95)<200": {
        "ok": true
      },
      "p(99)<500": {
        "ok": true
      }
    }
  },
  "http_req_failed": {
    "type": "rate",
    "contains": "default",
    "values": {
      "rate": 1,
      "passes": 15171,
      "fails": 0
    },
    "thresholds": {
      "rate<0.001": {
        "ok": false
      }
    }
  },
  "checks": {
    "type": "rate",
    "contains": "default",
    "values": {
      "rate": 1,
      "passes": 15171,
      "fails": 0
    }
  },
  "vus": {
    "type": "gauge",
    "contains": "default",
    "values": {
      "min": 1,
      "max": 149,
      "value": 4
    }
  },
  "errors": {
    "type": "rate",
    "contains": "default",
    "values": {
      "rate": 0,
      "passes": 0,
      "fails": 0
    },
    "thresholds": {
      "rate<0.001": {
        "ok": true
      }
    }
  }
}
```
