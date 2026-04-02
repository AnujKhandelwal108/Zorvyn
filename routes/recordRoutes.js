const express = require("express");
const {
  getRecords,
  getRecordById,
  createRecord,
  updateRecord,
  deleteRecord,
} = require("../controllers/recordController");
const { protect, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect);

router.get("/", authorize("admin", "analyst", "viewer"), getRecords);
router.get("/:id", authorize("admin", "analyst", "viewer"), getRecordById);
router.post("/", authorize("admin", "analyst"), createRecord);
router.put("/:id", authorize("admin", "analyst"), updateRecord);
router.delete("/:id", authorize("admin"), deleteRecord);

module.exports = router;
