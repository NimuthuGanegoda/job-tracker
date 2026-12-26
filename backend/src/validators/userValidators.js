const { z } = require("zod");

const updateProfileSchema = z.object({
  name: z.string().trim().max(100).optional().or(z.literal("")),
  targetRole: z.string().trim().max(100).optional().or(z.literal("")),
  weeklyGoal: z.coerce.number().int().min(1).max(100).optional(),
  remindersEnabled: z.boolean().optional(),
});

const passwordRules = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password too long")
  .regex(/[A-Z]/, "Password must contain an uppercase letter")
  .regex(/[a-z]/, "Password must contain a lowercase letter")
  .regex(/[0-9]/, "Password must contain a number");

const changePasswordSchema = z.object({
  currentPassword: z.string().max(72).optional(),
  newPassword: passwordRules,
});

module.exports = { updateProfileSchema, changePasswordSchema, passwordRules };
