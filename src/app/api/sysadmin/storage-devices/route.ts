import { NextResponse } from "next/server";

// HONEST NOT_IMPLEMENTED STUB — this route was an empty (0-byte) file, which
// broke the production next build (TS2306 "not a module"). Not yet wired to a
// real backend, so per the project's mock-to-real convention it returns 501
// NOT_IMPLEMENTED rather than fabricated data.
export async function GET() {
  return NextResponse.json(
    { success: false, error: { code: "NOT_IMPLEMENTED", message: "sysadmin/storage-devices is not implemented yet." } },
    { status: 501 },
  );
}
