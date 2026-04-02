const express = require("express");
const dashboardRoutes = require("./dashboardRoutes");
const authRoutes = require("./authRoutes");
const recordRoutes = require("./recordRoutes");

const router = express.Router();

router.use("/dashboard", dashboardRoutes);
router.use("/auth", authRoutes);
router.use("/records", recordRoutes);

module.exports = router;
