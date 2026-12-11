const jwt = require("jsonwebtoken");
const prisma = require("../config/prisma");

const authMiddleware = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      message: "Access token is required",
    });
  }

  const parts = authHeader.split(" ");

  if (parts.length !== 2 || parts[0] !== "Bearer") {
    return res.status(401).json({
      message: "Invalid authorization format",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(parts[1], process.env.JWT_SECRET);
  } catch (error) {
    console.error("Auth token verification failed:", error);

    return res.status(401).json({
      message: "Invalid or expired token",
    });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { id: true, tokenVersion: true },
    });

    if (
      !user ||
      (decoded.tokenVersion ?? 0) !== user.tokenVersion
    ) {
      return res.status(401).json({
        message: "Invalid or expired token",
      });
    }

    req.user = decoded;
    return next();
  } catch (error) {
    console.error("Auth session verification failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

module.exports = authMiddleware;