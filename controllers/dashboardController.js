const Record = require("../models/Record");
const asyncHandler = require("../utils/asyncHandler");
const { buildRecordFilter } = require("../utils/recordFilters");
const { parsePagination } = require("../utils/pagination");

const getBaseMatch = (req) => {
  const match = buildRecordFilter(req.query);
  if (req.user.role !== "admin") {
    match.createdBy = req.user._id;
  }
  return match;
};

const getDashboardSummary = asyncHandler(async (req, res) => {
  const match = getBaseMatch(req);

  const groupedByType = await Record.aggregate([
    { $match: match },
    {
      $group: {
        _id: "$type",
        total: { $sum: "$amount" },
      },
    },
  ]);

  const totalIncome =
    groupedByType.find((item) => item._id === "income")?.total || 0;
  const totalExpense =
    groupedByType.find((item) => item._id === "expense")?.total || 0;

  res.status(200).json({
    totalIncome,
    totalExpense,
    netBalance: totalIncome - totalExpense,
    groupedByType,
  });
});

const getCategoryWiseTotals = asyncHandler(async (req, res) => {
  const match = getBaseMatch(req);
  const { page, limit, skip } = parsePagination(req.query);

  const [result] = await Record.aggregate([
    { $match: match },
    {
      $group: {
        _id: "$category",
        total: { $sum: "$amount" },
      },
    },
    { $project: { _id: 0, category: "$_id", total: 1 } },
    { $sort: { total: -1 } },
    {
      $facet: {
        data: [{ $skip: skip }, { $limit: limit }],
        meta: [{ $count: "total" }],
      },
    },
  ]);

  const total = result.meta[0]?.total ?? 0;
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  res.status(200).json({
    data: result.data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  });
});

const getMonthlyTrends = asyncHandler(async (req, res) => {
  const match = getBaseMatch(req);
  const { page, limit, skip } = parsePagination(req.query);

  const [result] = await Record.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          year: { $year: "$date" },
          month: { $month: "$date" },
          type: "$type",
        },
        total: { $sum: "$amount" },
      },
    },
    {
      $project: {
        _id: 0,
        year: "$_id.year",
        month: "$_id.month",
        type: "$_id.type",
        total: 1,
      },
    },
    { $sort: { year: 1, month: 1, type: 1 } },
    {
      $facet: {
        data: [{ $skip: skip }, { $limit: limit }],
        meta: [{ $count: "total" }],
      },
    },
  ]);

  const total = result.meta[0]?.total ?? 0;
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  res.status(200).json({
    data: result.data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  });
});

module.exports = {
  getDashboardSummary,
  getCategoryWiseTotals,
  getMonthlyTrends,
};
