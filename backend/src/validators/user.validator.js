const { z } = require("zod");

const createUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name must not exceed 100 characters"),

  email: z
    .string()
    .trim()
    .max(254, "Email must not exceed 254 characters")
    .email("Invalid email address"),

  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password must not exceed 72 characters"),

  roleId: z.coerce
    .number()
    .int("Role ID must be an integer")
    .positive("Role ID must be greater than 0"),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),

  email: z.string().trim().max(254).email("Invalid email address").optional(),

  password: z.string().min(8).max(72).optional(),

  roleId: z.coerce
    .number()
    .int("Role ID must be an integer")
    .positive("Role ID must be greater than 0")
    .optional(),
}).refine(
  (value) =>
    value.name !== undefined ||
    value.email !== undefined ||
    value.password !== undefined ||
    value.roleId !== undefined,
  "Provide at least one field to update"
);

const updateUserRoleSchema = z.object({
  roleId: z.coerce
    .number()
    .int("Role ID must be an integer")
    .positive("Role ID must be greater than 0"),
});

module.exports = {
  createUserSchema,
  updateUserSchema,
  updateUserRoleSchema,
};