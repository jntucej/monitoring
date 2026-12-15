import { COLLEGE } from "@/lib/college-config";

/**
 * One source for the campus office number on `/`.
 *
 * `COLLEGE.phone` holds the 10-digit national number with no country code, so
 * the E.164 `tel:` target and the grouped display string are both derived here.
 * Hard-coding the formatted string in each section is how the number drifts out
 * of sync with the config.
 */
const NATIONAL_NUMBER = COLLEGE.phone;

export const PHONE_HREF = `tel:+91${NATIONAL_NUMBER}`;

export const PHONE_DISPLAY = `+91 ${NATIONAL_NUMBER.slice(0, 5)} ${NATIONAL_NUMBER.slice(5)}`;
