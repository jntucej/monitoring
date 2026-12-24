import { errMsg } from "@/lib/err-msg";
import { withApiChain } from "@/lib/api-chain";
import { NextRequest, NextResponse } from "next/server";
import { err } from "@/lib/api-response";
import { findStudentByRoll, getStudentHistory, getStudentStatus, withTransaction } from "@/lib/db";
import { query } from "@/lib/postgres";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import { addAudit } from "@/lib/db";
import { redactSensitiveDetails } from "@/lib/sensitive-fields";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

function getRoll(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/");
  return decodeURIComponent(segments[segments.length - 1]);
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  try {
    const roll = getRoll(req);
    // Authorization Check: Admins and SysAdmins can view any student record
    const isAllowedRole = ["admin", "sysadmin"].includes(auth.role || "");

    if (!isAllowedRole) {
      if (auth.role === "student") {
        if (auth.loginIdentifier !== roll) {
          return NextResponse.json(
            { success: false, error: { code: "FORBIDDEN", message: "You can only view your own student record." } },
            { status: 403 }
          );
        }
      } else {
        return NextResponse.json(
          { success: false, error: { code: "FORBIDDEN", message: "Insufficient permissions to view student details." } },
          { status: 403 }
        );
      }
    }

    const student = await findStudentByRoll(roll);
    if (!student) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: `Student with roll ${roll} not found` } },
        { status: 404 }
      );
    }

    const status = await getStudentStatus(roll);
    const history = await getStudentHistory(roll, 20);

    return NextResponse.json({
      success: true,
      data: {
        student: redactSensitiveDetails(student as unknown as Record<string, unknown>, auth.role),
        campusStatus: status.status,
        lastScan: status.lastScan,
        history,
      },
    });
  } catch (error) {
    console.error("Error fetching student details:", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to load student data" } },
      { status: 500 }
    );
  }
}

async function handlePatch(req: NextRequest, { auth }: { auth: AuthContext }) {
  try {
    const roll = getRoll(req);
    if (!["admin", "sysadmin"].includes(auth.role || "")) {
      return NextResponse.json({ success: false, error: { code: "FORBIDDEN", message: "Admin access required" } }, { status: 403 });
    }

    const student = await findStudentByRoll(roll);
    if (!student) {
      return NextResponse.json({ success: false, error: { code: "NOT_FOUND", message: `Student with roll ${roll} not found` } }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const supabase = getSupabaseServiceClient();

    // ── Domain validation (gender allotment + class existence) ────────────
    // Silent acceptance of mismatched hostel blocks caused production data
    // errors ("girls in KTAC boys' plot"). Validate before any write:
    //  1. Gender: effective student gender must match the target building's
    //     configured gender (male/female/mixed). Authority: student_details.
    //  2. Class: (department, year, section) must resolve to a real class row.
    {
      const genderChecks: Array<{ genderValue: unknown; hostelBlock: unknown }> = [
        { genderValue: body.gender, hostelBlock: body.hostelBlock },
      ];
      // Existing stored gender when body doesn't carry one.
      let effectiveGender: string | null =
        typeof body.gender === "string" && body.gender ? body.gender.toLowerCase() : null;
      if (!effectiveGender) {
        const { rows: gRows } = await query<{ gender: string | null }>(
          `SELECT gender FROM public.student_details WHERE user_id = $1 LIMIT 1`,
          [student.id],
        );
        effectiveGender = gRows[0]?.gender?.toLowerCase() ?? null;
      }
      for (const chk of genderChecks) {
        const block = typeof chk.hostelBlock === "string" ? chk.hostelBlock : null;
        if (block && effectiveGender && ["male", "female"].includes(effectiveGender)) {
          const { rows: bRows } = await query<{ gender: string }>(
            `SELECT gender FROM public.hostel_buildings WHERE code = $1 AND status = 'active' LIMIT 1`,
            [block],
          );
          const buildingGender = bRows[0]?.gender?.toLowerCase();
          if (buildingGender && buildingGender !== "mixed" && buildingGender !== effectiveGender) {
            return NextResponse.json(
              { success: false, error: { code: "GENDER_HOSTEL_MISMATCH", message: `A ${effectiveGender} student cannot be allotted to ${buildingGender} hostel ${block}.` } },
              { status: 422 },
            );
          }
        }
      }

      // Class existence: when year or section changes, the triple must exist.
      const wantsClass =
        body.year !== undefined || body.section !== undefined || body.department !== undefined;
      if (wantsClass) {
        const { rows: sRows } = await query<{ department: string | null; year: number | null; section: string | null }>(
          `SELECT department, year, section FROM public.student_details WHERE user_id = $1 LIMIT 1`,
          [student.id],
        );
        const cur = sRows[0] ?? {};
        const effDept = body.department ?? cur.department;
        const effYear = body.year ?? cur.year;
        const effSection = body.section ?? cur.section;
        if (effDept && effYear != null && effSection) {
          const { rows: cRows } = await query<{ id: string }>(
            `SELECT id FROM public.classes
              WHERE department_id = $1 AND year = $2 AND section = $3 LIMIT 1`,
            [effDept, effYear, effSection],
          );
          if (!cRows[0]) {
            return NextResponse.json(
              { success: false, error: { code: "CLASS_NOT_FOUND", message: `No class exists for department ${effDept}, year ${effYear}, section ${effSection}. Create the class first.` } },
              { status: 422 },
            );
          }
        }
      }
    }

    // 1. Update users profile
    const userUpdates: Record<string, any> = {};
    if (body.name !== undefined) userUpdates.name = body.name;
    if (body.email !== undefined) userUpdates.email = body.email;
    if (body.phone !== undefined) userUpdates.phone = body.phone;
    if (body.department !== undefined) userUpdates.department_id = body.department;
    if (body.status !== undefined) userUpdates.status = body.status;
    if (body.photoUrl !== undefined) userUpdates.photo_url = body.photoUrl;

    if (Object.keys(userUpdates).length > 0) {
      userUpdates.updated_at = new Date().toISOString();
      // RLS write discipline: users is an RLS table; write through withTransaction.
      const uKeys = Object.keys(userUpdates);
      const uSets = uKeys.map((k, i) => `"${k}" = $${i + 1}`).join(", ");
      await withTransaction(async (client) => {
        await client.query(
          `UPDATE public.users SET ${uSets} WHERE id = $${uKeys.length + 1}`,
          [...uKeys.map((k) => userUpdates[k]), student.id]
        );
      }, { currentUserId: auth.userId, currentRole: auth.role });
    }

    // 2. Update student_details
    const studentUpdates: Record<string, any> = {};
    if (body.year !== undefined) studentUpdates.year = body.year;
    if (body.section !== undefined) studentUpdates.section = body.section;
    if (body.batch !== undefined) studentUpdates.batch = body.batch;
    if (body.hostelBlock !== undefined) studentUpdates.hostel_block = body.hostelBlock;
    if (body.hostelRoom !== undefined) studentUpdates.room_number = body.hostelRoom;
    if (body.roomNumber !== undefined) studentUpdates.room_number = body.roomNumber;
    if (body.guardianId !== undefined) studentUpdates.guardian_id = body.guardianId;
    if (body.studentType !== undefined) studentUpdates.student_type = body.studentType;
    if (body.gender !== undefined) studentUpdates.gender = body.gender;
    if (body.course !== undefined) studentUpdates.course = body.course;
    if (body.fatherName !== undefined) studentUpdates.father_name = body.fatherName;
    if (body.landlineNumber !== undefined) studentUpdates.landline_number = body.landlineNumber;
    if (body.department !== undefined) studentUpdates.department = body.department;
    if (body.branch !== undefined) studentUpdates.branch = body.branch;
    if (body.semester !== undefined) studentUpdates.semester = body.semester;
    if (body.regulation !== undefined) studentUpdates.regulation = body.regulation;
    if (body.admissionDate !== undefined) studentUpdates.admission_date = body.admissionDate;
    if (body.admissionCategory !== undefined) studentUpdates.admission_category = body.admissionCategory;
    if (body.eamcetHtNo !== undefined) studentUpdates.eamcet_htno = body.eamcetHtNo;
    if (body.eamcetEcetRank !== undefined) studentUpdates.eamcet_ecet_rank = body.eamcetEcetRank;
    if (body.htNo !== undefined) studentUpdates.htno = body.htNo;
    if (body.studentName !== undefined) studentUpdates.student_name = body.studentName;
    if (body.identificationMarks1 !== undefined) studentUpdates.identification_marks_1 = body.identificationMarks1;
    if (body.identificationMarks2 !== undefined) studentUpdates.identification_marks_2 = body.identificationMarks2;
    if (body.mobile !== undefined) studentUpdates.mobile = body.mobile;
    if (body.email !== undefined && !("email" in userUpdates)) studentUpdates.email = body.email;
    if (body.bloodGroup !== undefined) studentUpdates.blood_group = body.bloodGroup;
    if (body.nationality !== undefined) studentUpdates.nationality = body.nationality;
    if (body.religion !== undefined) studentUpdates.religion = body.religion;
    if (body.caste !== undefined) studentUpdates.caste = body.caste;
    if (body.subcaste !== undefined) studentUpdates.subcaste = body.subcaste;
    if (body.phStatus !== undefined) studentUpdates.ph_status = body.phStatus;
    if (body.dob !== undefined) studentUpdates.dob = body.dob;
    if (body.fatherGuardianName !== undefined) studentUpdates.father_guardian_name = body.fatherGuardianName;
    if (body.motherName !== undefined) studentUpdates.mother_name = body.motherName;
    if (body.parentMobile !== undefined) studentUpdates.parent_mobile = body.parentMobile;
    if (body.parentEmail !== undefined) studentUpdates.parent_email = body.parentEmail;
    if (body.fatherOccupation !== undefined) studentUpdates.father_occupation = body.fatherOccupation;
    if (body.incomePerAnnum !== undefined) studentUpdates.income_per_annum = body.incomePerAnnum;
    if (body.address !== undefined) studentUpdates.address = body.address;
    if (body.city !== undefined) studentUpdates.city = body.city;
    if (body.district !== undefined) studentUpdates.district = body.district;
    if (body.state !== undefined) studentUpdates.state = body.state;
    if (body.pincode !== undefined) studentUpdates.pincode = body.pincode;

    if (Object.keys(studentUpdates).length > 0) {
      // The URL segment may be a user UUID (admin list links use `roll ??
      // uuid`), never assume it is the roll. Upsert with the student's
      // canonical roll (student_details.roll, falling back to the user's
      // unique_id) so a UUID path can no longer corrupt the UNIQUE roll.
      const canonicalRoll =
        (student.studentDetails?.roll as string | undefined) || student.uniqueId || roll;

      // Class-assignment history: when the academic placement changes,
      // record previous -> new so the audit trail shows what happened.
      const classFields = ["year", "section", "department", "regulation", "semester"] as const;
      const classChanged = classFields.some((f) => body[f] !== undefined);
      if (classChanged) {
        const { rows: prevRows } = await query<{
          department: string | null;
          year: number | null;
          section: string | null;
          regulation: string | null;
          semester: number | null;
        }>(`SELECT department, year, section, regulation, semester FROM public.student_details WHERE user_id = $1 LIMIT 1`, [
          student.id,
        ]);
        const prev = prevRows[0] ?? {};
        const next: Record<string, unknown> = {};
        for (const f of classFields) {
          next[f] = body[f] ?? prev[f];
        }
        const changedKeys = classFields.filter((f) => JSON.stringify(body[f] ?? prev[f]) !== JSON.stringify(prev[f]));
        if (changedKeys.length > 0) {
          await addAudit({
            action: "STUDENT_CLASS_ASSIGNED",
            userId: auth.userId,
            role: (auth.role as Role) || "admin",
            details: {
              studentId: student.id,
              roll: canonicalRoll,
              previous: Object.fromEntries(classFields.map((f) => [f, prev[f]])),
              next: next,
              changed: changedKeys,
            },
          });
        }
      }

      await supabase
        .from("student_details")
        .upsert(
          { user_id: student.id, roll: body.roll ?? canonicalRoll, ...studentUpdates },
          { onConflict: "user_id" }
        );
    }

    return NextResponse.json({ success: true, message: "Student updated successfully" });
  } catch (error) {
    return NextResponse.json({ success: false, error: { code: "SERVER_ERROR", message: errMsg(error) || "Failed to update student" } }, { status: 500 });
  }
}

async function handleDelete(req: NextRequest, { auth }: { auth: AuthContext }) {
  try {
    const roll = getRoll(req);
    const supabase = getSupabaseServiceClient();

    // 1. Locate the student
    const { data: user, error: userErr } = await supabase
      .from("users")
      .select("id, name, email, status")
      .eq("unique_id", roll)
      .eq("role", "student")
      .maybeSingle();

    if (userErr) return NextResponse.json({ error: userErr.message }, { status: 500 });
    if (!user) return NextResponse.json(err("NOT_FOUND", "NOT_FOUND").body, { status: 404 });

    // 2. Check for historical data
    const [{ count: passCount }, { count: logCount }] = await Promise.all([
      supabase.from("location_passes").select("id", { count: "exact", head: true }).or(`requested_by_id.eq.${user.id},guardian_approver_id.eq.${user.id},admin_approver_id.eq.${user.id}`),
      supabase.from("movement_logs").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    ]);

    const hasHistory = (passCount ?? 0) > 0 || (logCount ?? 0) > 0;

    if (hasHistory) {
      // Soft delete
      await supabase
        .from("users")
        .update({ status: "DEPROVISIONED", updated_at: new Date().toISOString() })
        .eq("id", user.id);

      await addAudit({
        action: "USER_DEACTIVATED",
        userId: auth.userId,
        role: auth.role as Role,
        details: { target_user_id: user.id, roll, mode: "soft_delete", passes: passCount, movements: logCount },
        userName: auth.email
      });

      return NextResponse.json({
        success: true,
        mode: "soft_delete",
        message: `Account deactivated. ${passCount} passes and ${logCount} movements preserved.`,
      });
    }

    // 3. Hard delete
    if (user.id === '80eb29e3-7e71-48cb-a44c-6e0caa7f83f5') return NextResponse.json({ success: false, error: { message: "System core account cannot be deleted" } }, { status: 403 });
    // RLS write discipline: users is an RLS table; delete through withTransaction.
    await withTransaction(async (client) => {
      await client.query("DELETE FROM public.users WHERE id = $1", [user.id]);
    }, { currentUserId: auth.userId, currentRole: auth.role });

    await addAudit({
      action: "USER_DELETED",
      userId: auth.userId,
      role: auth.role as Role,
      details: { target_user_id: user.id, roll, mode: "hard_delete" },
      userName: auth.email
    });

    return NextResponse.json({ success: true, mode: "hard_delete" });
  } catch (error) {
    return NextResponse.json({ success: false, error: { code: "SERVER_ERROR", message: errMsg(error) || "Failed to delete" } }, { status: 500 });
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/students/[roll]",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "student"],
  rateLimit: { keyPrefix: "student_details", maxRequests: 100 },
});
export const PATCH = withMutationGuard(handlePatch, {requiredRole: ["admin", "sysadmin"]});

export const DELETE = withMutationGuard(handleDelete, {requiredRole: ["sysadmin"]});
