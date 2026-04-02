const jwt = require("jsonwebtoken");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/appError");

const protect = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new AppError("Unauthorized", 401);
  }

  if (!process.env.JWT_SECRET) {
    throw new AppError("JWT secret is not configured", 500);
  }

  let decoded;
  try {
    const token = authHeader.split(" ")[1];
    if (!token || !token.trim()) {
      throw new AppError("Unauthorized", 401);
    }
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError("Unauthorized", 401);
  }

  if (decoded.typ === "refresh") {
    throw new AppError("Use an access token for protected routes", 401);
  }
  if (decoded.typ && decoded.typ !== "access") {
    throw new AppError("Unauthorized", 401);
  }

  const user = await User.findById(decoded.userId).select("-password");
  if (!user) {
    throw new AppError("Unauthorized", 401);
  }

  req.user = user;
  return next();
});

const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new AppError("Forbidden", 403));
  }
  return next();
};

module.exports = {
  protect,
  authorize,
};
