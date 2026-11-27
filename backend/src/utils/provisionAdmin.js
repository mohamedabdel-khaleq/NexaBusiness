require("dotenv").config();

const bcrypt = require("bcrypt");
const prisma = require("../config/prisma");

async function provisionAdmin() {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || name.length < 2) {
    throw new Error("ADMIN_NAME must contain at least 2 characters.");
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("ADMIN_EMAIL must be a valid email address.");
  }
  if (
    typeof password !== "string" ||
    Buffer.byteLength(password, "utf8") < 14 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    throw new Error("ADMIN_PASSWORD must be between 14 and 72 UTF-8 bytes.");
  }

  return prisma.$transaction(async (transaction) => {
    const adminRole = await transaction.role.findUnique({
      where: { name: "ADMIN" },
      include: { permissions: { select: { name: true } } },
    });

    if (!adminRole) {
      throw new Error("ADMIN role is missing; run the role and permission setup first.");
    }

    const canManageUsers = adminRole.permissions.some(
      ({ name: permission }) => permission === "users.manage"
    );
    if (!canManageUsers) {
      throw new Error(
        "ADMIN role is missing users.manage; run the permission setup first."
      );
    }

    const existingAdmin = await transaction.user.findFirst({
      where: { roleId: adminRole.id },
      select: { id: true },
    });
    if (existingAdmin) {
      throw new Error(
        "An ADMIN account already exists; refusing to provision another."
      );
    }

    const existingEmail = await transaction.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existingEmail) {
      throw new Error("ADMIN_EMAIL already belongs to an account.");
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    return transaction.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        roleId: adminRole.id,
      },
      select: {
        id: true,
        email: true,
        role: { select: { name: true } },
      },
    });
  }, { isolationLevel: "Serializable" });
}

if (require.main === module) {
  provisionAdmin()
    .then(() => {
      console.info("Administrator account created.");
    })
    .catch((error) => {
      console.error(`Administrator provisioning failed: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

module.exports = provisionAdmin;
