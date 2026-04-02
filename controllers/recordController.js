const mongoose = require("mongoose");
const Record = require("../models/Record");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/appError");
const { ALLOWED_TYPES, buildRecordFilter, parseDateOrThrow } = require("../utils/recordFilters");
const { parsePagination } = require("../utils/pagination");

const ensureRecordOwnership = (record, user) => {
  if (user.role !== "admin" && String(record.createdBy) !== String(user._id)) {
    throw new AppError("Forbidden", 403);
  }
};

const parseAmountOrThrow = (amount) => {
  const parsedAmount = Number(amount);
  if (
    amount === null ||
    amount === undefined ||
    (typeof amount === "string" && !amount.trim()) ||
    !Number.isFinite(parsedAmount)
  ) {
    throw new AppError("amount must be a valid number", 400);
  }
  return parsedAmount;
};

const validateRecordInput = (payload, isUpdate = false) => {
  const { amount, type, category, date } = payload;

  if (!isUpdate && (amount == null || !type || !category)) {
    throw new AppError("amount, type and category are required", 400);
  }

  if (amount !== undefined) {
    parseAmountOrThrow(amount);
  }

  if (type !== undefined && !ALLOWED_TYPES.includes(type)) {
    throw new AppError("type must be either income or expense", 400);
  }

  if (category !== undefined && !String(category).trim()) {
    throw new AppError("category cannot be empty", 400);
  }

  if (date !== undefined) {
    parseDateOrThrow(date, "date");
  }
};

const getRecordByIdOrThrow = async (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError("Invalid record id", 400);
  }

  const record = await Record.findById(id);
  if (!record) {
    throw new AppError("Record not found", 404);
  }
  return record;
};

const getRecords = asyncHandler(async (req, res) => {
  const filter = buildRecordFilter(req.query);
  const { page, limit, skip } = parsePagination(req.query);

  if (req.user.role !== "admin") {
    filter.createdBy = req.user._id;
  }

  const [records, total] = await Promise.all([
    Record.find(filter)
      .populate("createdBy", "name email role")
      .sort({ date: -1 })
      .skip(skip)
      .limit(limit),
    Record.countDocuments(filter),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  res.status(200).json({
    data: records,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  });
});

const getRecordById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError("Invalid record id", 400);
  }

  const record = await Record.findById(id).populate("createdBy", "name email role");
  if (!record) {
    throw new AppError("Record not found", 404);
  }

  if (req.user.role !== "admin" && (!record.createdBy || String(record.createdBy._id) !== String(req.user._id))) {
    throw new AppError("Forbidden", 403);
  }

  return res.status(200).json(record);
});

const createRecord = asyncHandler(async (req, res) => {
  const { amount, type, category, date, note } = req.body;
  validateRecordInput(req.body);

  const record = await Record.create({
    amount: parseAmountOrThrow(amount),
    type,
    category: String(category).trim(),
    date,
    note,
    createdBy: req.user._id,
  });

  return res.status(201).json(record);
});

const updateRecord = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const record = await getRecordByIdOrThrow(id);

  ensureRecordOwnership(record, req.user);
  validateRecordInput(req.body, true);

  const updatableFields = ["amount", "type", "category", "date", "note"];
  updatableFields.forEach((field) => {
    if (req.body[field] !== undefined) {
      if (field === "amount") {
        record[field] = parseAmountOrThrow(req.body[field]);
      } else if (field === "category") {
        record[field] = String(req.body[field]).trim();
      } else {
        record[field] = req.body[field];
      }
    }
  });

  const updatedRecord = await record.save();
  return res.status(200).json(updatedRecord);
});

const deleteRecord = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const record = await getRecordByIdOrThrow(id);

  ensureRecordOwnership(record, req.user);

  await record.deleteOne();
  return res.status(200).json({ message: "Record deleted" });
});

module.exports = {
  getRecords,
  getRecordById,
  createRecord,
  updateRecord,
  deleteRecord,
};
