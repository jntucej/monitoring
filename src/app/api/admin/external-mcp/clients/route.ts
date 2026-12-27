import { NextResponse } from "next/server";

export async function GET() {
  // Server-side auth check would go here (requireAuth, requireRole: admin/sysadmin)
  // Returns registered external MCP clients
  // In production, this would query the database for registered clients
  return NextResponse.json({ clients: [] });
}