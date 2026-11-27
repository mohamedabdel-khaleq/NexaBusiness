const {
  getSalesReport,
  getSalesTrend,
} = require("../services/report.service");

const getSalesReportController = async (req, res) => {
  try {
    const { from, to } = req.query;

    const report = await getSalesReport(from, to);

    return res.status(200).json(report);
  } catch (error) {
    console.error("Sales report error:", error);

    return res.status(500).json({
      message: "Failed to get sales report",
    });
  }
};

const getSalesTrendController = async (req, res) => {
  const { from, to } = req.query;
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;

  if (
    typeof from !== "string" ||
    typeof to !== "string" ||
    !datePattern.test(from) ||
    !datePattern.test(to)
  ) {
    return res.status(400).json({
      message: "Provide valid from and to dates in YYYY-MM-DD format",
    });
  }

  const startOfRange = new Date(`${from}T00:00:00.000Z`);
  const endOfRange = new Date(`${to}T00:00:00.000Z`);
  const dayCount =
    (endOfRange.getTime() - startOfRange.getTime()) / 86400000 + 1;
  const isValidDate = (date, value) =>
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;

  if (
    !isValidDate(startOfRange, from) ||
    !isValidDate(endOfRange, to) ||
    startOfRange > endOfRange ||
    dayCount > 366
  ) {
    return res.status(400).json({
      message: "The requested sales trend range must be between 1 and 366 days",
    });
  }

  try {
    const trend = await getSalesTrend(
      startOfRange,
      new Date(endOfRange.getTime() + 86400000 - 1)
    );

    return res.status(200).json({ trend });
  } catch (error) {
    console.error("Sales trend error:", error);

    return res.status(500).json({
      message: "Failed to get sales trend",
    });
  }
};

module.exports = {
  getSalesReportController,
  getSalesTrendController,
};