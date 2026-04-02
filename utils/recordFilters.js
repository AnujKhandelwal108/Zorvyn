const AppError = require("./appError");

const ALLOWED_TYPES = ["income", "expense"];

const parseDateOrThrow = (value, fieldName) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(`Invalid ${fieldName}`, 400);
  }
  return date;
};

const buildRecordFilter = (query) => {
  const filter = {};

  if (query.type) {
    if (!ALLOWED_TYPES.includes(query.type)) {
      throw new AppError("Invalid type filter", 400);
    }
    filter.type = query.type;
  }

  if (query.category) {
    filter.category = String(query.category).trim();
  }

  if (query.startDate || query.endDate) {
    filter.date = {};
    if (query.startDate) {
      filter.date.$gte = parseDateOrThrow(query.startDate, "startDate");
    }
    if (query.endDate) {
      filter.date.$lte = parseDateOrThrow(query.endDate, "endDate");
    }
    if (filter.date.$gte && filter.date.$lte && filter.date.$gte > filter.date.$lte) {
      throw new AppError("startDate cannot be greater than endDate", 400);
    }
  }

  return filter;
};

module.exports = {
  ALLOWED_TYPES,
  buildRecordFilter,
  parseDateOrThrow,
};
