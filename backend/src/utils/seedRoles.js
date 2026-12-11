const prisma = require("../config/prisma");

const roles = [
  {
    name: "ADMIN",
    description: "Administrator",
  },
  {
    name: "USER",
    description: "Standard user",
  },
  {
    name: "PENDING",
    description: "Awaiting administrator approval",
  },
];

async function seedRoles() {
  try {
    for (const role of roles) {
      await prisma.role.upsert({
        where: { name: role.name },
        update: {},
        create: role,
      });
    }

    console.log("Roles created successfully");
  } catch (error) {
    console.error("Seed roles error:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

seedRoles();
