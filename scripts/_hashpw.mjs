import { hashPassword } from '../src/lib/auth-token.ts';
const hash = await hashPassword('student123');
console.log(hash);
