from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.ai_analyst import router as ai_router

app = FastAPI(title="SellerOS Backend", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ai_router)

@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "seller-os-backend"}

@app.get("/api/dashboard/summary")
async def get_dashboard_summary():
    return {
        "net_profit": 31000.00,
        "total_revenue": 89000.00,
        "active_products": 14,
        "pending_orders": 3,
        "low_stock_count": 2,
        "total_expenses": 15000.00,
        "gross_profit": 46000.00,
        "net_margin_pct": 0.3483
    }

@app.get("/api/products")
async def get_products():
    return [
        {"id": "p1", "name": "Handmade Silk Scarf", "sku": "HSS-01", "selling_price": 1200.00, "cost_price": 500.00, "stock": 18},
        {"id": "p2", "name": "Ceramic Tea Mug", "sku": "CTM-02", "selling_price": 450.00, "cost_price": 180.00, "stock": 4}
    ]

@app.get("/api/orders")
async def get_orders():
    return [
        {"id": "o1", "customer_name": "Aarav Sharma", "status": "delivered", "total": 2400.00, "profit": 1100.00},
        {"id": "o2", "customer_name": "Priya Patel", "status": "pending", "total": 900.00, "profit": 420.00}
    ]

@app.get("/api/inventory/stock")
async def get_inventory_stock():
    return [
        {"product_id": "p1", "product_name": "Handmade Silk Scarf", "quantity": 18, "status": "healthy"},
        {"product_id": "p2", "product_name": "Ceramic Tea Mug", "quantity": 4, "status": "low_stock"}
    ]

@app.get("/api/expenses")
async def get_expenses():
    return [
        {"id": "e1", "category": "Packaging", "amount": 3200.00, "date": "2026-11-10"},
        {"id": "e2", "category": "Shipping Labels", "amount": 1800.00, "date": "2026-11-14"}
    ]

@app.get("/api/alerts")
async def get_alerts():
    return [
        {"id": "a1", "severity": "warning", "message": "2 SKUs are below low stock threshold"},
        {"id": "a2", "severity": "info", "message": "Order #o2 has been pending for 2 days"}
    ]
