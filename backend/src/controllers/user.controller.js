const bcrypt = require("bcrypt");
const { notifyAdmins } = require("../services/notification.service");
const prisma = require("../config/prisma");

const ASSIGNABLE_ROLE_NAMES = new Set(["ADMIN", "USER"]);
const parseUserId = (id) => Number(id);

// Get all users
const getAllUsers = async (req, res) => {
  try {
    const [users, roles] = await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          roleId: true,
          role: {
            select: {
              id: true,
              name: true,
              description: true,
            },
          },
          createdAt: true,
          updatedAt: true,
        },
        orderBy: {
          id: "asc",
        },
      }),
      prisma.role.findMany({
        select: {
          id: true,
          name: true,
          description: true,
        },
        orderBy: {
          name: "asc",
        },
      }),
    ]);

    return res.status(200).json({
      message: "Users retrieved successfully",
      users,
      roles,
    });
  } catch (error) {
    console.error("Get users error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

// Get user by ID
const getUserById = async (req, res) => {
  const userId = parseUserId(req.params.id);

  try {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(400).json({
        message: "User ID must be a positive integer",
      });
    }

    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        roleId: true,
        role: {
          select: {
            id: true,
            name: true,
            description: true,
          },
        },
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    return res.status(200).json({
      message: "User retrieved successfully",
      user,
    });
  } catch (error) {
    console.error("Get user error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

// Create user
const createUser = async (req, res) => {
  try {
    const { name, password, roleId } = req.body;
    const email = req.body.email.trim().toLowerCase();

    const existingUser = await prisma.user.findUnique({
      where: {
        email,
      },
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Email already exists",
      });
    }

    const role = await prisma.role.findUnique({
      where: {
        id: roleId,
      },
      select: {
        id: true,
        name: true,
      },
    });

    if (!role) {
      return res.status(404).json({
        message: "Role not found",
      });
    }

    if (!ASSIGNABLE_ROLE_NAMES.has(role.name)) {
      return res.status(400).json({
        message: "Only ADMIN and USER roles can be assigned to accounts",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        roleId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        roleId: true,
        role: {
          select: {
            id: true,
            name: true,
            description: true,
          },
        },
        createdAt: true,
        updatedAt: true,
      },
    });

    // Notify admins
    try {
      await notifyAdmins({
        title: "New User",
        message: `New user "${user.name}" was created successfully.`,
        type: "USER",
      });

      console.log(
        `New user notification sent for user #${user.id}`
      );
    } catch (notificationError) {
      console.error(
        "New user notification error:",
        notificationError
      );
    }

    return res.status(201).json({
      message: "User created successfully",
      user,
    });
  } catch (error) {
    console.error("Create user error:", error);

    if (error.code === "P2002") {
      return res.status(409).json({
        message: "Email already exists",
      });
    }

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

// Update user
const updateUser = async (req, res) => {
  const userId = parseUserId(req.params.id);

  try {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(400).json({
        message: "User ID must be a positive integer",
      });
    }

    const existingUser = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        email: true,
        roleId: true,
        role: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!existingUser) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const { name, password, roleId } = req.body;
    const email =
      req.body.email === undefined
        ? undefined
        : req.body.email.trim().toLowerCase();

    if (email && email !== existingUser.email) {
      const emailExists = await prisma.user.findUnique({
        where: {
          email,
        },
      });

      if (emailExists) {
        return res.status(409).json({
          message: "Email already exists",
        });
      }
    }

    if (roleId !== undefined) {
      const role = await prisma.role.findUnique({
        where: {
          id: roleId,
        },
        select: {
          id: true,
          name: true,
        },
      });

      if (!role) {
        return res.status(404).json({
          message: "Role not found",
        });
      }

      if (!ASSIGNABLE_ROLE_NAMES.has(role.name)) {
        return res.status(400).json({
          message: "Only ADMIN and USER roles can be assigned to accounts",
        });
      }

      if (
        userId === req.user.id &&
        req.permissions?.includes("users.manage") &&
        role.name !== "ADMIN"
      ) {
        return res.status(400).json({
          message: "You cannot remove your own administrator access",
        });
      }

      if (existingUser.role?.name === "ADMIN" && role.name !== "ADMIN") {
        const administratorCount = await prisma.user.count({
          where: {
            role: {
              name: "ADMIN",
            },
          },
        });

        if (administratorCount <= 1) {
          return res.status(409).json({
            message: "At least one ADMIN account must remain",
          });
        }
      }
    }

    const updateData = {};

    if (name !== undefined) {
      updateData.name = name;
    }

    if (email !== undefined) {
      updateData.email = email;
    }

    if (roleId !== undefined) {
      updateData.roleId = roleId;
    }

    if (password !== undefined) {
      updateData.password = await bcrypt.hash(password, 10);
    }

    if (
      password !== undefined ||
      (roleId !== undefined && roleId !== existingUser.roleId)
    ) {
      updateData.tokenVersion = { increment: 1 };
    }

    const user = await prisma.user.update({
      where: {
        id: userId,
      },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        roleId: true,
        role: {
          select: {
            id: true,
            name: true,
            description: true,
          },
        },
        createdAt: true,
        updatedAt: true,
      },
    });

    return res.status(200).json({
      message: "User updated successfully",
      user,
    });
  } catch (error) {
    console.error("Update user error:", error);

    if (error.code === "P2002") {
      return res.status(409).json({
        message: "Email already exists",
      });
    }

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

// Change user role
const updateUserRole = async (req, res) => {
  const userId = parseUserId(req.params.id);

  try {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(400).json({
        message: "User ID must be a positive integer",
      });
    }

    const { roleId } = req.body;

    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        roleId: true,
        role: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const role = await prisma.role.findUnique({
      where: {
        id: roleId,
      },
      select: {
        id: true,
        name: true,
      },
    });

    if (!role) {
      return res.status(404).json({
        message: "Role not found",
      });
    }

    if (!ASSIGNABLE_ROLE_NAMES.has(role.name)) {
      return res.status(400).json({
        message: "Only ADMIN and USER roles can be assigned to accounts",
      });
    }

    if (
      userId === req.user.id &&
      req.permissions?.includes("users.manage") &&
      role.name !== "ADMIN"
    ) {
      return res.status(400).json({
        message: "You cannot remove your own administrator access",
      });
    }

    if (user.role?.name === "ADMIN" && role.name !== "ADMIN") {
      const administratorCount = await prisma.user.count({
        where: {
          role: {
            name: "ADMIN",
          },
        },
      });

      if (administratorCount <= 1) {
        return res.status(409).json({
          message: "At least one ADMIN account must remain",
        });
      }
    }

    const updatedUser = await prisma.user.update({
      where: {
        id: userId,
      },
      data: {
        roleId,
        ...(user.roleId !== roleId && {
          tokenVersion: { increment: 1 },
        }),
      },
      select: {
        id: true,
        name: true,
        email: true,
        roleId: true,
        role: {
          select: {
            id: true,
            name: true,
            description: true,
          },
        },
        createdAt: true,
        updatedAt: true,
      },
    });

    return res.status(200).json({
      message: "User role updated successfully",
      user: updatedUser,
    });
  } catch (error) {
    console.error("Update user role error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

// Delete user
const deleteUser = async (req, res) => {
  const userId = parseUserId(req.params.id);

  try {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(400).json({
        message: "User ID must be a positive integer",
      });
    }

    if (userId === req.user.id) {
      return res.status(400).json({
        message: "You cannot delete your own account",
      });
    }

    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        role: {
          select: {
            name: true,
          },
        },
        _count: {
          select: {
            sales: true,
            notifications: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    if (user._count.sales > 0 || user._count.notifications > 0) {
      return res.status(409).json({
        message:
          "This account has business history or notifications and cannot be deleted",
      });
    }

    if (user.role?.name === "ADMIN") {
      const administratorCount = await prisma.user.count({
        where: {
          role: {
            name: "ADMIN",
          },
        },
      });

      if (administratorCount <= 1) {
        return res.status(409).json({
          message: "At least one ADMIN account must remain",
        });
      }
    }

    await prisma.user.delete({
      where: {
        id: userId,
      },
    });

    return res.status(200).json({
      message: "User deleted successfully",
    });
  } catch (error) {
    console.error("Delete user error:", error);

    if (error.code === "P2003") {
      return res.status(409).json({
        message:
          "This account is referenced by business records and cannot be deleted",
      });
    }

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

module.exports = {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  updateUserRole,
  deleteUser,
};