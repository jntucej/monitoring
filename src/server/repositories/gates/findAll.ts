import { query } from "@/lib/postgres";

export interface GateListRow {
  id: string;
  locationCode: string;
  name: string;
  location: string;
  type: string;
  isActive: boolean;
}

export async function findAll(): Promise<GateListRow[]> {
  const { rows } = await query<GateListRow>(
    `SELECT id,
            location_code AS "locationCode",
            name,
            location,
            type,
            is_active AS "isActive"
       FROM locations
      ORDER BY name ASC`,
  );
  return rows;
}
