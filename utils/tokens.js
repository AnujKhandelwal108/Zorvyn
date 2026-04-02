const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const RefreshToken = require("../models/RefreshToken");
const AppError = require("./appError");

const ACCESS_EXPIRES = process.env.JWT_ACCESS_EXPIRES || "15m";
const rawRefreshDays = Number(process.env.JWT_REFRESH_EXPIRES_DAYS);
const REFRESH_DAYS = Math.max(
  1,
  Math.min(365, Number.isFinite(rawRefreshDays) && rawRefreshDays > 0 ? rawRefreshDays : 7)
);

const assertSecrets = () => {
  if (!process.env.JWT_SECRET) {
    throw new AppError("JWT secret is not configured", 500);
  }
  if (!process.env.JWT_REFRESH_SECRET) {
    throw new AppError("JWT refresh secret is not configured", 500);
  }
  if (process.env.JWT_SECRET === process.env.JWT_REFRESH_SECRET) {
    throw new AppError("JWT_SECRET and JWT_REFRESH_SECRET must be different", 500);
  }
};

const generateAccessToken = (userId, role) => {
  assertSecrets();
  return jwt.sign(
    { userId, role, typ: "access" },
    process.env.JWT_SECRET,
    { expiresIn: ACCESS_EXPIRES }
  );
};

const createStoredRefreshToken = async (userId) => {
  assertSecrets();
  const jti = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000);
  await RefreshToken.create({ userId, jti, expiresAt });
  return jwt.sign(
    { userId, jti, typ: "refresh" },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: `${REFRESH_DAYS}d` }
  );
};

const issueTokens = async (userId, role) => {
  const accessToken = generateAccessToken(userId, role);
  const refreshToken = await createStoredRefreshToken(userId);
  return { accessToken, refreshToken };
};

const verifyRefreshTokenString = (refreshTokenString) => {
  assertSecrets();
  return jwt.verify(refreshTokenString, process.env.JWT_REFRESH_SECRET);
};

const refreshAccessToken = async (refreshTokenString) => {
  assertSecrets();
  let decoded;
  try {
    decoded = verifyRefreshTokenString(refreshTokenString);
  } catch (e) {
    throw new AppError("Invalid or expired refresh token", 401);
  }
  if (decoded.typ !== "refresh") {
    throw new AppError("Invalid token type", 401);
  }
  const doc = await RefreshToken.findOne({
    jti: decoded.jti,
    userId: decoded.userId,
  });
  if (!doc || doc.expiresAt < new Date()) {
    throw new AppError("Invalid or expired refresh token", 401);
  }
  await RefreshToken.deleteOne({ _id: doc._id });
  const User = require("../models/User");
  const user = await User.findById(decoded.userId).select("-password");
  if (!user) {
    throw new AppError("Unauthorized", 401);
  }
  const accessToken = generateAccessToken(user._id, user.role);
  const newRefreshToken = await createStoredRefreshToken(user._id);
  return { accessToken, refreshToken: newRefreshToken, user };
};

const revokeRefreshToken = async (refreshTokenString) => {
  assertSecrets();
  let decoded;
  try {
    decoded = jwt.verify(refreshTokenString, process.env.JWT_REFRESH_SECRET, {
      ignoreExpiration: true,
    });
  } catch (e) {
    throw new AppError("Invalid refresh token", 400);
  }
  if (decoded.typ !== "refresh" || !decoded.jti) {
    throw new AppError("Invalid refresh token", 400);
  }
  await RefreshToken.deleteOne({ jti: decoded.jti, userId: decoded.userId });
};

module.exports = {
  generateAccessToken,
  issueTokens,
  refreshAccessToken,
  revokeRefreshToken,
};
