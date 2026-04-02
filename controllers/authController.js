const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { issueTokens, refreshAccessToken, revokeRefreshToken } = require("../utils/tokens");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/appError");

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    throw new AppError("Name, email and password are required", 400);
  }

  if (String(password).length < 6) {
    throw new AppError("Password must be at least 6 characters", 400);
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new AppError("User already exists", 409);
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    password: hashedPassword,
    role: "viewer",
  });

  const { accessToken, refreshToken } = await issueTokens(user._id, user.role);

  return res.status(201).json({
    message: "User registered",
    accessToken,
    refreshToken,
    token: accessToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new AppError("Email and password are required", 400);
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select("+password");
  if (!user) {
    throw new AppError("Invalid credentials", 401);
  }

  const isPasswordValid = await bcrypt.compare(password, user.password);
  if (!isPasswordValid) {
    throw new AppError("Invalid credentials", 401);
  }

  const { accessToken, refreshToken } = await issueTokens(user._id, user.role);

  return res.status(200).json({
    message: "Login successful",
    accessToken,
    refreshToken,
    token: accessToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

const refresh = asyncHandler(async (req, res) => {
  const { refreshToken: refreshTokenBody } = req.body;
  if (!refreshTokenBody || typeof refreshTokenBody !== "string") {
    throw new AppError("refreshToken is required", 400);
  }

  const { accessToken, refreshToken, user } = await refreshAccessToken(refreshTokenBody);

  return res.status(200).json({
    message: "Token refreshed",
    accessToken,
    refreshToken,
    token: accessToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

const logout = asyncHandler(async (req, res) => {
  const { refreshToken: refreshTokenBody } = req.body;
  if (!refreshTokenBody || typeof refreshTokenBody !== "string") {
    throw new AppError("refreshToken is required", 400);
  }

  await revokeRefreshToken(refreshTokenBody);
  return res.status(200).json({ message: "Logged out" });
});

module.exports = {
  register,
  login,
  refresh,
  logout,
};
