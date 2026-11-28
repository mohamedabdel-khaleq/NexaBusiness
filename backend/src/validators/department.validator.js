const { z } = require("zod");

const createDepartmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Department name is required")
    .max(100, "Department name must be 100 characters or fewer"),

  description: z
    .string()
    .trim()
    .max(500, "Department description must be 500 characters or fewer")
    .optional(),
});

const updateDepartmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Department name is required")
    .max(100, "Department name must be 100 characters or fewer")
    .optional(),

  description: z
    .string()
    .trim()
    .max(500, "Department description must be 500 characters or fewer")
    .optional(),
}).refine(
  ({ name, description }) =>
    name !== undefined || description !== undefined,
  { message: "Provide a department name or description" }
);

module.exports = {
  createDepartmentSchema,
  updateDepartmentSchema,
};