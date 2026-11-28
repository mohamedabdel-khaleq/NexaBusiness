import assert from "node:assert/strict";
import test from "node:test";
import {
  filterUsers,
  getUserManagementStats,
} from "../src/pages/users.helpers.js";

const users = [
  { id: 8, name: "Admin One", email: "admin@example.test", roleId: 11, role: { name: "ADMIN" } },
  { id: 9, name: "Admin Two", email: "admin2@example.test", roleId: 11, role: { name: "ADMIN" } },
  { id: 10, name: "Regular User", email: "user@example.test", roleId: 29, role: { name: "USER" } },
  { id: 11, name: "Auditor", email: "audit@example.test", roleId: 42, role: { name: "AUDITOR" } },
];

test("user statistics count role names instead of assuming role IDs", () => {
  assert.deepEqual(getUserManagementStats(users), {
    total: 4,
    administrators: 2,
    regularUsers: 1,
  });
});

test("user search and role filters work together", () => {
  assert.deepEqual(
    filterUsers(users, "ADMIN", "ADMIN").map(({ id }) => id),
    [8, 9]
  );
  assert.deepEqual(
    filterUsers(users, "user@example.test", "USER").map(({ id }) => id),
    [10]
  );
  assert.deepEqual(filterUsers(users, "user@example.test", "ADMIN"), []);
});
