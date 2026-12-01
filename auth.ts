import { defineAuth } from 'void/auth';

// Email + password is on by default. Spread `defaults` to keep Void's wiring.
export default defineAuth(({ defaults }) => ({
  ...defaults,
}));
