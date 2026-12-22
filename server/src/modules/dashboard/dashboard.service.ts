import { getAuthDatabase } from "../../config/auth.js";
import CollectionAreaModel from "../../models/collection-area.model.js";
import CollectionRequestModel from "../../models/collection-request.model.js";
import StripePaymentTransactionModel from "../../models/stripe-payment-transaction.model.js";
import WasteCategoryModel from "../../models/waste-category.model.js";

interface DashboardUserCounts {
  customers: number;
  operators: number;
}

type UserCountResolver = () => Promise<DashboardUserCounts>;

const getDashboardUserCounts: UserCountResolver = async () => {
  const users = getAuthDatabase().collection("user");
  const [customers, operators] = await Promise.all([
    users.countDocuments({ role: "customer" }),
    users.countDocuments({ role: "operator" }),
  ]);

  return { customers, operators };
};

const minorAmountToMajor = (amountMinor: number, currency: string): number => {
  const fractionDigits = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).resolvedOptions().maximumFractionDigits;

  if (fractionDigits === undefined) {
    throw new RangeError("Currency precision is unavailable");
  }

  return amountMinor / 10 ** fractionDigits;
};

const collectedWeightExpression = {
  $sum: {
    $map: {
      input: { $ifNull: ["$wasteCategories", []] },
      as: "category",
      in: { $ifNull: ["$$category.actualCollectedWeightKg", 0] },
    },
  },
};

export const getAdminDashboardStats = async (
  now = new Date(),
  resolveUserCounts: UserCountResolver = getDashboardUserCounts
) => {
  const year = now.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const nextYearStart = new Date(Date.UTC(year + 1, 0, 1));
  const [
    users,
    totalRequests,
    pendingRequests,
    scheduledPickups,
    completedRequests,
    monthlyRequestRows,
    monthlyCollectedWasteRows,
    statusRows,
    categoryRows,
    areaRows,
    revenueRows,
    monthlyRevenueRows,
  ] =
    await Promise.all([
      resolveUserCounts(),
      CollectionRequestModel.countDocuments(),
      CollectionRequestModel.countDocuments({ status: "REQUESTED" }),
      CollectionRequestModel.countDocuments({ status: "SCHEDULED" }),
      CollectionRequestModel.countDocuments({ status: "COMPLETED" }),
      CollectionRequestModel.aggregate([
        {
          $match: {
            createdAt: { $gte: yearStart, $lt: nextYearStart },
          },
        },
        {
          $group: {
            _id: { $month: "$createdAt" },
            count: { $sum: 1 },
          },
        },
      ]),
      CollectionRequestModel.aggregate([
        {
          $match: {
            collectionDate: {
              $type: "date",
              $gte: yearStart,
              $lt: nextYearStart,
            },
          },
        },
        { $unwind: "$wasteCategories" },
        {
          $group: {
            _id: { $month: "$collectionDate" },
            collectedWeightKg: {
              $sum: {
                $ifNull: ["$wasteCategories.actualCollectedWeightKg", 0],
              },
            },
          },
        },
      ]),
      CollectionRequestModel.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      CollectionRequestModel.aggregate([
        { $match: { collectionDate: { $type: "date" } } },
        { $unwind: "$wasteCategories" },
        {
          $group: {
            _id: "$wasteCategories.categoryId",
            collectedWeightKg: {
              $sum: {
                $ifNull: ["$wasteCategories.actualCollectedWeightKg", 0],
              },
            },
            recyclableWeightKg: {
              $sum: {
                $cond: [
                  {
                    $eq: [
                      "$wasteCategories.recycling.processingStatus",
                      "PROCESSED",
                    ],
                  },
                  {
                    $ifNull: [
                      "$wasteCategories.recycling.recyclableWeightKg",
                      0,
                    ],
                  },
                  0,
                ],
              },
            },
            nonRecyclableWeightKg: {
              $sum: {
                $cond: [
                  {
                    $eq: [
                      "$wasteCategories.recycling.processingStatus",
                      "PROCESSED",
                    ],
                  },
                  {
                    $ifNull: [
                      "$wasteCategories.recycling.nonRecyclableWeightKg",
                      0,
                    ],
                  },
                  0,
                ],
              },
            },
          },
        },
        {
          $lookup: {
            from: WasteCategoryModel.collection.name,
            localField: "_id",
            foreignField: "_id",
            as: "category",
          },
        },
        {
          $project: {
            _id: 0,
            categoryId: { $toString: "$_id" },
            categoryName: {
              $ifNull: [{ $arrayElemAt: ["$category.name", 0] }, null],
            },
            collectedWeightKg: 1,
            recyclableWeightKg: 1,
            nonRecyclableWeightKg: 1,
          },
        },
        { $sort: { categoryName: 1, categoryId: 1 } },
      ]),
      CollectionRequestModel.aggregate([
        {
          $group: {
            _id: "$collectionAreaId",
            city: { $first: "$collectionAreaCity" },
            totalRequests: { $sum: 1 },
            scheduledPickups: {
              $sum: { $cond: [{ $eq: ["$status", "SCHEDULED"] }, 1, 0] },
            },
            completedRequests: {
              $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] },
            },
            collectedWeightKg: {
              $sum: {
                $cond: [
                  {
                    $eq: [{ $type: "$collectionDate" }, "date"],
                  },
                  collectedWeightExpression,
                  0,
                ],
              },
            },
          },
        },
        {
          $lookup: {
            from: CollectionAreaModel.collection.name,
            localField: "_id",
            foreignField: "_id",
            as: "area",
          },
        },
        {
          $project: {
            _id: 0,
            areaId: { $toString: "$_id" },
            name: { $ifNull: [{ $arrayElemAt: ["$area.name", 0] }, null] },
            city: 1,
            totalRequests: 1,
            scheduledPickups: 1,
            completedRequests: 1,
            collectedWeightKg: 1,
          },
        },
        { $sort: { city: 1, name: 1, areaId: 1 } },
      ]),
      StripePaymentTransactionModel.aggregate([
        { $match: { status: "PAID" } },
        {
          $group: {
            _id: "$currency",
            amountMinor: { $sum: "$amountMinor" },
            transactionCount: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      StripePaymentTransactionModel.aggregate([
        {
          $match: {
            status: "PAID",
            paidAt: { $gte: yearStart, $lt: nextYearStart },
          },
        },
        {
          $group: {
            _id: {
              currency: "$currency",
              month: { $month: "$paidAt" },
            },
            amountMinor: { $sum: "$amountMinor" },
          },
        },
      ]),
    ]);

  const monthlyRequestsByMonth = new Map<number, number>(
    monthlyRequestRows.map((row) => [row._id, row.count])
  );
  const monthlyCollectedWasteByMonth = new Map<number, number>(
    monthlyCollectedWasteRows.map((row) => [
      row._id,
      row.collectedWeightKg,
    ])
  );
  const verifiedRevenueByCurrency = revenueRows.map((row) => ({
    currency: row._id,
    amount: minorAmountToMajor(row.amountMinor, row._id),
    transactionCount: row.transactionCount,
  }));
  const monthlyRevenueByCurrency = new Map<string, number>();

  for (const row of monthlyRevenueRows) {
    monthlyRevenueByCurrency.set(
      `${row._id.currency}:${row._id.month}`,
      minorAmountToMajor(row.amountMinor, row._id.currency)
    );
  }

  const totalCollectedWasteKg = categoryRows.reduce(
    (total, category) => total + category.collectedWeightKg,
    0
  );
  const totalRecyclableWasteKg = categoryRows.reduce(
    (total, category) => total + category.recyclableWeightKg,
    0
  );
  const totalNonRecyclableWasteKg = categoryRows.reduce(
    (total, category) => total + category.nonRecyclableWeightKg,
    0
  );

  return {
    year,
    totals: {
      customers: users.customers,
      operators: users.operators,
      requests: totalRequests,
      pendingRequests,
      scheduledPickups,
      completedRequests,
      collectedWasteKg: totalCollectedWasteKg,
      recycledWasteKg: totalRecyclableWasteKg,
      recyclableWasteKg: totalRecyclableWasteKg,
      nonRecyclableWasteKg: totalNonRecyclableWasteKg,
    },
    verifiedRevenue: {
      totalByCurrency: verifiedRevenueByCurrency,
      monthly: Array.from({ length: 12 }, (_unused, index) => {
        const month = index + 1;
        return {
          month,
          byCurrency: verifiedRevenueByCurrency.map(({ currency }) => ({
            currency,
            amount:
              monthlyRevenueByCurrency.get(`${currency}:${month}`) ?? 0,
          })),
        };
      }),
    },
    monthlyCollectionRequests: Array.from(
      { length: 12 },
      (_unused, index) => ({
        month: index + 1,
        count: monthlyRequestsByMonth.get(index + 1) ?? 0,
      })
    ),
    monthlyCollectedWaste: Array.from({ length: 12 }, (_unused, index) => ({
      month: index + 1,
      collectedWeightKg:
        monthlyCollectedWasteByMonth.get(index + 1) ?? 0,
    })),
    categoryWaste: categoryRows,
    areaStatistics: areaRows,
    requestStatusDistribution: statusRows.map(({ _id, count }) => ({
      status: _id,
      count,
    })),
    limitations: [
      "Recycling center performance is unavailable because the current data model has no recycling center records or request associations.",
    ],
  };
};

/** Customer dashboard aggregates use only the authenticated session ID. */
export const getCustomerDashboardStats = async (customerId: string) => {
  const [requestRows, wasteRows, paidRows] = await Promise.all([
    CollectionRequestModel.aggregate([
      { $match: { customerId } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalRequests: { $sum: 1 },
                pendingRequests: {
                  $sum: { $cond: [{ $eq: ["$status", "REQUESTED"] }, 1, 0] },
                },
                scheduledPickups: {
                  $sum: { $cond: [{ $eq: ["$status", "SCHEDULED"] }, 1, 0] },
                },
                completedCollections: {
                  $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] },
                },
              },
            },
          ],
          statuses: [
            { $group: { _id: "$status", count: { $sum: 1 } } },
            { $sort: { _id: 1 } },
          ],
          recent: [
            { $sort: { createdAt: -1, _id: -1 } },
            { $limit: 5 },
            {
              $project: {
                _id: 1,
                requestNumber: 1,
                createdAt: 1,
                preferredPickupDate: 1,
                estimatedCollectionFee: 1,
                status: 1,
                paymentStatus: 1,
              },
            },
          ],
        },
      },
    ]),
    CollectionRequestModel.aggregate([
      { $match: { customerId, collectionDate: { $type: "date" } } },
      {
        $group: {
          _id: null,
          totalWasteCollectedKg: {
            $sum: {
              $reduce: {
                input: { $ifNull: ["$wasteCategories", []] },
                initialValue: 0,
                in: {
                  $add: [
                    "$$value",
                    { $ifNull: ["$$this.actualCollectedWeightKg", 0] },
                  ],
                },
              },
            },
          },
        },
      },
    ]),
    StripePaymentTransactionModel.aggregate([
      { $match: { customerId, status: "PAID" } },
      {
        $lookup: {
          from: CollectionRequestModel.collection.name,
          let: { requestId: "$requestId", transactionCustomerId: "$customerId" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$_id", "$$requestId"] },
                    { $eq: ["$customerId", "$$transactionCustomerId"] },
                  ],
                },
              },
            },
            { $project: { _id: 1 } },
          ],
          as: "ownedRequest",
        },
      },
      { $match: { "ownedRequest.0": { $exists: true } } },
      {
        $group: {
          _id: "$currency",
          amountMinor: { $sum: "$amountMinor" },
          transactionCount: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const requestSummary = requestRows[0] as
    | {
        totals?: Array<{
          totalRequests: number;
          pendingRequests: number;
          scheduledPickups: number;
          completedCollections: number;
        }>;
        statuses?: Array<{ _id: string; count: number }>;
        recent?: Array<Record<string, unknown> & { _id: { toString(): string } }>;
      }
    | undefined;
  const totals = requestSummary?.totals?.[0] ?? {
    totalRequests: 0,
    pendingRequests: 0,
    scheduledPickups: 0,
    completedCollections: 0,
  };

  return {
    totals: {
      ...totals,
      totalWasteCollectedKg: wasteRows[0]?.totalWasteCollectedKg ?? 0,
    },
    totalAmountPaidByCurrency: paidRows.map((row) => ({
      currency: row._id,
      amount: minorAmountToMajor(row.amountMinor, row._id),
      transactionCount: row.transactionCount,
    })),
    requestStatusOverview: (requestSummary?.statuses ?? []).map((row) => ({
      status: row._id,
      count: row.count,
    })),
    recentRequests: (requestSummary?.recent ?? []).map((request) => {
      const { _id, ...fields } = request;
      return { ...fields, id: _id.toString() };
    }),
  };
};

interface OperatorOverviewRow {
  totalAssignedRequests: number;
  newAssignedRequests: number;
  scheduledPickups: number;
  collectedRequests: number;
  completedRequests: number;
  totalCollectedWasteKg: number;
  totalRecyclableWeightKg: number;
  totalNonRecyclableWeightKg: number;
}

interface OperatorMonthlyCollectionRow {
  _id: number;
  collectedRequests: number;
  collectedWeightKg: number;
}

interface OperatorCategoryRow {
  categoryId: string;
  categoryName: string | null;
  collectedWeightKg: number;
}

/** Dashboard aggregates are always scoped to requests assigned to this operator. */
export const getOperatorDashboardStats = async (
  operatorId: string,
  now = new Date()
) => {
  const year = now.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const nextYearStart = new Date(Date.UTC(year + 1, 0, 1));
  const assignedRequestMatch = { operatorId };
  const persistedCollectionMatch = {
    operatorId,
    collectionDate: { $type: "date" },
  };

  const [overviewRows, monthlyRows, categoryRows] = await Promise.all([
    CollectionRequestModel.aggregate<OperatorOverviewRow>([
      { $match: assignedRequestMatch },
      {
        $group: {
          _id: null,
          totalAssignedRequests: { $sum: 1 },
          newAssignedRequests: {
            $sum: { $cond: [{ $eq: ["$status", "APPROVED"] }, 1, 0] },
          },
          scheduledPickups: {
            $sum: { $cond: [{ $eq: ["$status", "SCHEDULED"] }, 1, 0] },
          },
          collectedRequests: {
            $sum: {
              $cond: [{ $eq: [{ $type: "$collectionDate" }, "date"] }, 1, 0],
            },
          },
          completedRequests: {
            $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] },
          },
          totalCollectedWasteKg: {
            $sum: {
              $cond: [
                { $eq: [{ $type: "$collectionDate" }, "date"] },
                collectedWeightExpression,
                0,
              ],
            },
          },
          totalRecyclableWeightKg: {
            $sum: {
              $cond: [
                { $eq: [{ $type: "$collectionDate" }, "date"] },
                {
                  $sum: {
                    $map: {
                      input: { $ifNull: ["$wasteCategories", []] },
                      as: "category",
                      in: {
                        $cond: [
                          {
                            $eq: [
                              "$$category.recycling.processingStatus",
                              "PROCESSED",
                            ],
                          },
                          {
                            $ifNull: [
                              "$$category.recycling.recyclableWeightKg",
                              0,
                            ],
                          },
                          0,
                        ],
                      },
                    },
                  },
                },
                0,
              ],
            },
          },
          totalNonRecyclableWeightKg: {
            $sum: {
              $cond: [
                { $eq: [{ $type: "$collectionDate" }, "date"] },
                {
                  $sum: {
                    $map: {
                      input: { $ifNull: ["$wasteCategories", []] },
                      as: "category",
                      in: {
                        $cond: [
                          {
                            $eq: [
                              "$$category.recycling.processingStatus",
                              "PROCESSED",
                            ],
                          },
                          {
                            $ifNull: [
                              "$$category.recycling.nonRecyclableWeightKg",
                              0,
                            ],
                          },
                          0,
                        ],
                      },
                    },
                  },
                },
                0,
              ],
            },
          },
        },
      },
      { $project: { _id: 0 } },
    ]),
    CollectionRequestModel.aggregate<OperatorMonthlyCollectionRow>([
      {
        $match: {
          ...persistedCollectionMatch,
          collectionDate: { $gte: yearStart, $lt: nextYearStart },
        },
      },
      {
        $project: {
          month: { $month: "$collectionDate" },
          collectedWeightKg: collectedWeightExpression,
        },
      },
      {
        $group: {
          _id: "$month",
          collectedRequests: { $sum: 1 },
          collectedWeightKg: { $sum: "$collectedWeightKg" },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    CollectionRequestModel.aggregate<OperatorCategoryRow>([
      {
        $match: {
          ...persistedCollectionMatch,
          collectionDate: { $gte: yearStart, $lt: nextYearStart },
        },
      },
      { $unwind: "$wasteCategories" },
      {
        $group: {
          _id: "$wasteCategories.categoryId",
          collectedWeightKg: {
            $sum: {
              $ifNull: ["$wasteCategories.actualCollectedWeightKg", 0],
            },
          },
        },
      },
      {
        $lookup: {
          from: WasteCategoryModel.collection.name,
          localField: "_id",
          foreignField: "_id",
          as: "category",
        },
      },
      {
        $project: {
          _id: 0,
          categoryId: { $toString: "$_id" },
          categoryName: {
            $ifNull: [{ $arrayElemAt: ["$category.name", 0] }, null],
          },
          collectedWeightKg: 1,
        },
      },
      { $sort: { categoryName: 1, categoryId: 1 } },
    ]),
  ]);

  const overview = overviewRows[0] ?? {
    totalAssignedRequests: 0,
    newAssignedRequests: 0,
    scheduledPickups: 0,
    collectedRequests: 0,
    completedRequests: 0,
    totalCollectedWasteKg: 0,
    totalRecyclableWeightKg: 0,
    totalNonRecyclableWeightKg: 0,
  };

  return {
    year,
    overview,
    collectionStatistics: monthlyRows.map((row) => ({
      month: row._id,
      collectedRequests: row.collectedRequests,
      collectedWeightKg: row.collectedWeightKg,
    })),
    categoryDistribution: categoryRows,
    recyclingWeightTotals: {
      recyclableWeightKg: overview.totalRecyclableWeightKg,
      nonRecyclableWeightKg: overview.totalNonRecyclableWeightKg,
    },
  };
};
