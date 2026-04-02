const express = require("express");
const {
  getDashboardSummary,
  getCategoryWiseTotals,
  getMonthlyTrends,
} = require("../controllers/dashboardController");
const { protect, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect);

router.get("/summary", authorize("admin", "analyst", "viewer"), getDashboardSummary);
router.get("/categories", authorize("admin", "analyst", "viewer"), getCategoryWiseTotals);
router.get("/monthly-trends", authorize("admin", "analyst", "viewer"), getMonthlyTrends);

module.exports = router;
