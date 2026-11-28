const prisma = require("../config/prisma");

//CREATE PAYMENT

const createPayment = async (req, res) => {
  const { saleId, amount, method } = req.body;

  try {
    if (!saleId || amount === undefined || !method) {
      return res.status(400).json({
        message: "SaleId, amount and method are required",
      });
    }

    const parsedSaleId = Number(saleId);
    if (!Number.isInteger(parsedSaleId) || parsedSaleId <= 0) {
      return res.status(400).json({
        message: "Sale ID must be a positive integer",
      });
    }

    const paymentAmount = Number(amount);

    if (
      !Number.isFinite(paymentAmount) ||
      paymentAmount <= 0 ||
      Math.abs(paymentAmount * 100 - Math.round(paymentAmount * 100)) > 1e-6
    ) {
      return res.status(400).json({
        message: "Payment amount must be positive and have at most 2 decimal places",
      });
    }

    const allowedMethods = [
      "CASH",
      "CARD",
      "BANK_TRANSFER",
      "WALLET",
    ];

    if (!allowedMethods.includes(method)) {
      return res.status(400).json({
        message: "Invalid payment method",
      });
    }

    const requestedCents = Math.round(paymentAmount * 100);
    const result = await prisma.$transaction(async (tx) => {
      // Lock the sale so concurrent payments cannot spend the same balance.
      await tx.$queryRaw`SELECT "id" FROM "Sale" WHERE "id" = ${parsedSaleId} FOR UPDATE`;

      const sale = await tx.sale.findUnique({
        where: {
          id: parsedSaleId,
        },
        include: {
          payments: true,
        },
      });

      if (!sale) {
        return { type: "NOT_FOUND" };
      }

      const saleCents = Math.round(Number(sale.totalAmount) * 100);
      const paidCents = sale.payments.reduce((total, payment) => {
        if (String(payment.status || "").toUpperCase() !== "PAID") {
          return total;
        }
        return total + Math.round(Number(payment.amount) * 100);
      }, 0);
      const remainingCents = Math.max(0, saleCents - paidCents);

      if (requestedCents > remainingCents) {
        return {
          type: "OVERPAYMENT",
          saleCents,
          paidCents,
          remainingCents,
          requestedCents,
        };
      }

      const payment = await tx.payment.create({
        data: {
          saleId: parsedSaleId,
          amount: requestedCents / 100,
          method,
          status: "PAID",
        },
      });
      const newPaidCents = paidCents + requestedCents;

      return {
        type: "CREATED",
        payment,
        summary: {
          saleTotal: saleCents / 100,
          totalPaid: newPaidCents / 100,
          remainingAmount: Math.max(0, saleCents - newPaidCents) / 100,
          paymentStatus:
            newPaidCents >= saleCents
              ? "PAID"
              : newPaidCents > 0
                ? "PARTIALLY_PAID"
                : "UNPAID",
        },
      };
    });

    if (result.type === "NOT_FOUND") {
      return res.status(404).json({
        message: "Sale not found",
      });
    }

    if (result.type === "OVERPAYMENT") {
      return res.status(400).json({
        message: "Payment amount exceeds remaining balance",
        saleTotal: result.saleCents / 100,
        totalPaid: result.paidCents / 100,
        remainingAmount: result.remainingCents / 100,
        requestedAmount: result.requestedCents / 100,
      });
    }

    return res.status(201).json({
      message: "Payment created successfully",
      payment: result.payment,
      summary: result.summary,
    });
  } catch (error) {
    console.error("Create payment error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

// GET ALL PAYMENTS

const getAllPayments = async (req, res) => {
  try {
    const {
      search,
      saleId,
      from,
      to,
      page = 1,
      limit = 10,
    } = req.query;

    const currentPage = Math.max(
      parseInt(page) || 1,
      1
    );

    const itemsPerPage = Math.min(
      Math.max(parseInt(limit) || 10, 1),
      100
    );

    const skip = (currentPage - 1) * itemsPerPage;

    const where = {};

    // Search by customer name, email or phone
    if (search) {
      where.sale = {
        customer: {
          OR: [
            {
              name: {
                contains: search,
                mode: "insensitive",
              },
            },
            {
              email: {
                contains: search,
                mode: "insensitive",
              },
            },
            {
              phone: {
                contains: search,
                mode: "insensitive",
              },
            },
          ],
        },
      };
    }

    // Filter by sale
    if (saleId) {
      where.saleId = parseInt(saleId);
    }

    // Filter by date
    if (from || to) {
      where.createdAt = {};

      if (from) {
        where.createdAt.gte = new Date(
          `${from}T00:00:00.000Z`
        );
      }

      if (to) {
        where.createdAt.lte = new Date(
          `${to}T23:59:59.999Z`
        );
      }
    }

    const [payments, totalPayments] = await Promise.all([
      prisma.payment.findMany({
        where,
        include: {
          sale: {
            include: {
              customer: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
        skip,
        take: itemsPerPage,
      }),

      prisma.payment.count({
        where,
      }),
    ]);

    const totalPages = Math.ceil(
      totalPayments / itemsPerPage
    );

    return res.status(200).json({
      message: "Payments retrieved successfully",
      payments,
      pagination: {
        page: currentPage,
        limit: itemsPerPage,
        totalPayments,
        totalPages,
      },
    });
  } catch (error) {
    console.error("Get payments error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

//GET PAYMENT BY ID
const getPaymentById = async (req, res) => {
  const { id } = req.params;

  try {
    const payment = await prisma.payment.findUnique({
      where: {
        id: parseInt(id),
      },
      include: {
        sale: {
          include: {
            customer: true,
          },
        },
      },
    });

    if (!payment) {
      return res.status(404).json({
        message: "Payment not found",
      });
    }

    return res.status(200).json({
      message: "Payment retrieved successfully",
      payment,
    });
  } catch (error) {
    console.error("Get payment error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

module.exports = {
  createPayment,
  getAllPayments,
  getPaymentById,
};