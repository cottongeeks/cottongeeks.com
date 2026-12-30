// Prints an admin session token for an email, signed with ADMIN_SESSION_SECRET,
// until a sign-in flow issues them. Send it as the `cg_admin_session` cookie:
//
//   ADMIN_SESSION_SECRET=… node scripts/admin-session.ts you@example.com
import { signSessionToken } from '../src/admin/session-token.ts'

const [email] = process.argv.slice(2)
const secret = process.env.ADMIN_SESSION_SECRET ?? ''
if (email === undefined || secret.length < 32) {
  console.error('Usage: ADMIN_SESSION_SECRET=<32+ chars> node scripts/admin-session.ts <email>')
  process.exit(1)
}
console.log(signSessionToken(secret, email, 60 * 60 * 24))
