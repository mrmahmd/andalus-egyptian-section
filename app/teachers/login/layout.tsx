import ComingSoon from "../../coming-soon/coming-soon";

/**
 * Staff sign-in is closed until Term 2. This replaces only /teachers/login/: the same
 * form still opens at /portal/ for the General Supervisor. Delete this file to reopen.
 */
export default function ClosedStaffSignIn() {
  return <ComingSoon audience="staff" basePath={process.env.NEXT_PUBLIC_BASE_PATH ?? ""} />;
}
