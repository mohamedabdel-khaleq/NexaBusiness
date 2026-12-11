
const express = require("express");
const bcrypt = require("bcrypt");
const { rateLimit } = require("express-rate-limit");
const prisma = require("../config/prisma");
const generateToken = require("../utils/jwt");
const authMiddleware = require("../middleware/auth.middleware");
const { passwordSchema, registerSchema } = require("../validators/auth.validator");

const router = express.Router();
const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: (_req, res) =>
    res.status(429).json({
      message: "Too many failed sign-in attempts. Try again later.",
    }),
});
const registrationRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, res) =>
    res.status(429).json({
      message: "Too many registration attempts. Try again later.",
    }),
});

const toPublicUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  roleId: user.roleId,
  roleName: user.role.name,
  permissions: user.role.permissions.map(({ name }) => name),
});

const rolePermissionSelection = {
  name: true,
  permissions: {
    select: {
      name: true,
    },
  },
};
const registrationResponseMessage =
  "If this address is eligible, the account will await administrator approval. If it already exists, please sign in.";

// REGISTER
router.post("/register", registrationRateLimit, async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid registration details",
      });
    }

    const { name, email, password } = parsed.data;
    const role = await prisma.role.upsert({
      where: { name: "PENDING" },
      update: {
        permissions: { set: [] },
      },
      create: {
        name: "PENDING",
        description: "Awaiting administrator approval",
      },
    });
    const hashedPassword = await bcrypt.hash(password, 10);

    try {
      await prisma.user.create({
        data: {
          name,
          email: email.toLowerCase(),
          password: hashedPassword,
          roleId: role.id,
        },
      });
    } catch (error) {
      if (error.code !== "P2002") {
        throw error;
      }
    }

    return res.status(202).json({ message: registrationResponseMessage });
  } catch (error) {
    console.error("Register error:", error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

// LOGIN
router.post("/login", loginRateLimit, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "Email and password are required",
      });
    }

    const user = await prisma.user.findUnique({
      where: { email: email.trim() },
      select: {
        id: true,
        name: true,
        email: true,
        password: true,
        roleId: true,
        tokenVersion: true,
        role: {
          select: rolePermissionSelection,
        },
      },
    });

    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    const isPasswordCorrect = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordCorrect) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    if (user.role.name === "PENDING") {
      return res.status(403).json({
        message: "Account access is awaiting administrator approval",
      });
    }

    const token = generateToken(user);

    return res.status(200).json({
      message: "Login successful",
      token,
      user: toPublicUser(user),
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

// GET CURRENT USER
router.get("/me", authMiddleware, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        roleId: true,
        role: {
          select: rolePermissionSelection,
        },
      },
    });

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    return res.status(200).json({ user: toPublicUser(user) });
  } catch (error) {
    console.error("Get current user error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

// UPDATE CURRENT USER PROFILE
router.patch("/me", authMiddleware, async (req, res) => {
  try {
    const { name, email } = req.body;

    if (name === undefined && email === undefined) {
      return res.status(400).json({
        message: "Provide a name or email to update",
      });
    }

    const data = {};

    if (name !== undefined) {
      if (
        typeof name !== "string" ||
        name.trim().length < 2
      ) {
        return res.status(400).json({
          message: "Name must be at least 2 characters",
        });
      }

      data.name = name.trim();
    }

    if (email !== undefined) {
      if (
        typeof email !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ) {
        return res.status(400).json({
          message: "Invalid email address",
        });
      }

      data.email = email.trim();
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true },
    });

    if (!currentUser) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    if (data.email) {
      const emailOwner = await prisma.user.findUnique({
        where: { email: data.email },
        select: { id: true },
      });

      if (emailOwner && emailOwner.id !== req.user.id) {
        return res.status(409).json({
          message: "Email already exists",
        });
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id: req.user.id },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        roleId: true,
        role: {
          select: rolePermissionSelection,
        },
      },
    });

    return res.status(200).json({
      message: "Profile updated successfully",
      user: toPublicUser(updatedUser),
    });
  } catch (error) {
    console.error("Update profile error:", error);

    if (error.code === "P2002") {
      return res.status(409).json({
        message: "Email already exists",
      });
    }

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

// CHANGE CURRENT USER PASSWORD
router.post(
  "/me/change-password",
  authMiddleware,
  async (req, res) => {
    try {
      const { currentPassword, newPassword } = req.body;

      if (
        typeof currentPassword !== "string" ||
        !currentPassword ||
        typeof newPassword !== "string" ||
        !newPassword
      ) {
        return res.status(400).json({
          message: "Current password and new password are required",
        });
      }

      const passwordValidation = passwordSchema.safeParse(newPassword);
      if (!passwordValidation.success) {
        return res.status(400).json({
          message: passwordValidation.error.issues[0]?.message || "Invalid password",
        });
      }

      const user = await prisma.user.findUnique({
        where: { id: req.user.id },
      });

      if (!user) {
        return res.status(404).json({
          message: "User not found",
        });
      }

      const isPasswordCorrect = await bcrypt.compare(
        currentPassword,
        user.password
      );

      if (!isPasswordCorrect) {
        return res.status(400).json({
          message: "Current password is incorrect",
        });
      }

      const hashedPassword = await bcrypt.hash(
        newPassword,
        10
      );

      const updatedUser = await prisma.user.update({
        where: { id: req.user.id },
        data: {
          password: hashedPassword,
          tokenVersion: { increment: 1 },
        },
        select: {
          id: true,
          email: true,
          roleId: true,
          tokenVersion: true,
        },
      });

      return res.status(200).json({
        message: "Password changed successfully",
        token: generateToken(updatedUser),
      });
    } catch (error) {
      console.error("Change password error:", error);

      return res.status(500).json({
        message: "Internal server error",
      });
    }
  }
);

module.exports = router;
