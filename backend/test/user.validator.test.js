const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  createUserSchema,
  updateUserSchema,
  updateUserRoleSchema,
} = require("../src/validators/user.validator");

test("user creation validates fields without assuming role IDs", () => {
  const parsed = createUserSchema.parse({
    name: "  Business User  ",
    email: " user@example.test ",
    password: "secure-password",
    roleId: "29",
  });

  assert.equal(parsed.name, "Business User");
  assert.equal(parsed.email, "user@example.test");
  assert.equal(parsed.roleId, 29);
});

test("user creation rejects weak passwords and invalid profile values", () => {
  assert.equal(
    createUserSchema.safeParse({
      name: "X",
      email: "invalid",
      password: "short",
      roleId: 29,
    }).success,
    false
  );
});

test("user updates require at least one valid field", () => {
  assert.equal(updateUserSchema.safeParse({}).success, false);
  assert.equal(
    updateUserSchema.safeParse({ email: "updated@example.test" }).success,
    true
  );
  assert.equal(
    updateUserSchema.safeParse({ password: "short" }).success,
    false
  );
});

test("role updates accept numeric-string IDs", () => {
  assert.deepEqual(updateUserRoleSchema.parse({ roleId: "11" }), {
    roleId: 11,
  });
});
