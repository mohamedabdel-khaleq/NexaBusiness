export const ASSIGNABLE_USER_ROLES = new Set(["ADMIN", "USER"]);

export function getUserRoleName(user) {
  return String(user?.role?.name || user?.roleName || "")
    .trim()
    .toUpperCase();
}

export function getUserManagementStats(users) {
  return users.reduce(
    (stats, user) => {
      const roleName = getUserRoleName(user);

      stats.total += 1;
      if (roleName === "ADMIN") stats.administrators += 1;
      if (roleName === "USER") stats.regularUsers += 1;

      return stats;
    },
    { total: 0, administrators: 0, regularUsers: 0 }
  );
}

export function filterUsers(users, search, roleFilter = "all") {
  const query = search.trim().toLowerCase();

  return users.filter((user) => {
    const roleName = getUserRoleName(user);

    if (roleFilter !== "all" && roleName !== roleFilter) {
      return false;
    }

    return (
      !query ||
      [user.name, user.email, roleName, String(user.id)]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
  });
}
