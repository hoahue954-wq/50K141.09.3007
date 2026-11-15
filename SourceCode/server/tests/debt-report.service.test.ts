import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { InvoiceStatus, PaymentMethod, Prisma, ProfileStatus, RoleCode } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import {
  allocateDebtPayment,
  assertRegularCustomer,
  debtRepository,
  getDebtRecordBalance,
  resolvePaymentAmount,
} from '../src/repositories/debt.repository.js';
import { invoiceRepository } from '../src/repositories/invoice.repository.js';
import { activeSalesWhere, reportRepository } from '../src/repositories/report.repository.js';
import { debtService } from '../src/services/debt.service.js';
import { invoiceService } from '../src/services/invoice.service.js';
import { calculateProfit, reportService } from '../src/services/report.service.js';
import type { AuthenticatedProfile } from '../src/types/auth.js';
import { AppError } from '../src/utils/AppError.js';
import { requireRole } from '../src/middlewares/requireRole.js';

const originalReportMethods = {
  findSales: reportRepository.findSales,
  findApprovedReturns: reportRepository.findApprovedReturns,
  findApprovedDisposals: reportRepository.findApprovedDisposals,
  findExpenses: reportRepository.findExpenses,
};
const originalDebtMethods = { recordPayment: debtRepository.recordPayment };
const originalInvoiceMethods = {
  findById: invoiceRepository.findById,
  listWithQuery: invoiceRepository.listWithQuery,
};
const owner: AuthenticatedProfile = {
  id: '98bd2a56-16a5-4db4-b867-3b4ea3a0ea4e',
  username: 'owner',
  fullName: 'Chủ cửa hàng',
  status: ProfileStatus.ACTIVE,
  createdAt: new Date(),
  role: { id: '7340d1db-6392-4e16-9718-a2d5a82f5bc1', code: RoleCode.OWNER, name: 'Chủ cửa hàng' },
};

afterEach(() => {
  Object.assign(reportRepository, originalReportMethods);
  Object.assign(debtRepository, originalDebtMethods);
  Object.assign(invoiceRepository, originalInvoiceMethods);
});

test('partial debt payments reduce the current balance and return credit cannot make it negative', () => {
  const partial = getDebtRecordBalance({
    amount: new Prisma.Decimal(100),
    payments: [{ amount: new Prisma.Decimal(25) }],
    invoice: { returnSlips: [{ debtCredit: new Prisma.Decimal(10) }] },
  });
  assert.equal(partial.outstanding.toNumber(), 65);

  const settled = getDebtRecordBalance({
    amount: new Prisma.Decimal(100),
    payments: [{ amount: new Prisma.Decimal(80) }],
    invoice: { returnSlips: [{ debtCredit: new Prisma.Decimal(30) }] },
  });
  assert.equal(settled.outstanding.toNumber(), 0);
});

test('debt payment allocation is oldest-first and partial payment targets one balance first', () => {
  const allocations = allocateDebtPayment([
    { debtRecordId: 'old', invoiceId: 'invoice-old', outstanding: new Prisma.Decimal(30) },
    { debtRecordId: 'new', invoiceId: 'invoice-new', outstanding: new Prisma.Decimal(50) },
  ], new Prisma.Decimal(45));

  assert.deepEqual(allocations.map((item) => [item.debtRecordId, item.amount.toNumber()]), [
    ['old', 30],
    ['new', 15],
  ]);
});

test('rejects payments above current debt and allows full invoice settlement only at or above its balance', () => {
  assert.throws(
    () => resolvePaymentAmount(new Prisma.Decimal(101), new Prisma.Decimal(100)),
    (error: unknown) => error instanceof AppError &&
      error.statusCode === 409 &&
      error.code === 'PAYMENT_EXCEEDS_DEBT',
  );
  assert.equal(
    resolvePaymentAmount(new Prisma.Decimal(120), new Prisma.Decimal(100), 'invoice-id').toNumber(),
    100,
  );
  assert.throws(
    () => resolvePaymentAmount(new Prisma.Decimal(99), new Prisma.Decimal(100), 'invoice-id'),
    (error: unknown) => error instanceof AppError &&
      error.statusCode === 400 &&
      error.code === 'INSUFFICIENT_PAYMENT',
  );
});

test('serialized concurrent debt payments cannot exceed the remaining balance', async () => {
  let outstanding = new Prisma.Decimal(100);
  let previous = Promise.resolve();
  const pay = async (amount: Prisma.Decimal) => {
    let release = () => { };
    const turn = previous;
    previous = new Promise<void>((resolve) => { release = resolve; });
    await turn;
    try {
      const applied = resolvePaymentAmount(amount, outstanding);
      await Promise.resolve();
      outstanding = outstanding.sub(applied);
      return applied;
    } finally {
      release();
    }
  };

  const results = await Promise.allSettled([
    pay(new Prisma.Decimal(60)),
    pay(new Prisma.Decimal(60)),
  ]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter((result) => result.status === 'rejected').length, 1);
  assert.equal(outstanding.toNumber(), 40);
});

test('only regular customers may have debt records', () => {
  assert.throws(
    () => assertRegularCustomer(false),
    (error: unknown) => error instanceof AppError &&
      error.statusCode === 400 &&
      error.code === 'CUSTOMER_NOT_REGULAR',
  );
  assert.doesNotThrow(() => assertRegularCustomer(true));
});

test('STAFF cannot collect debt payments', () => {
  const ownerOnly = requireRole(RoleCode.OWNER);
  const profile: AuthenticatedProfile = {
    id: 'b6adf083-c5a4-4d7b-8bc8-173e27c34e1c',
    username: 'staff',
    fullName: 'Nhân viên',
    status: ProfileStatus.ACTIVE,
    createdAt: new Date(),
    role: { id: '7340d1db-6392-4e16-9718-a2d5a82f5bc1', code: RoleCode.STAFF, name: 'Nhân viên' },
  };
  const response = { locals: { authProfile: profile } } as Response;
  let receivedError: unknown;
  const next: NextFunction = (error) => { receivedError = error; };

  ownerOnly({} as Request, response, next);
  assert.ok(receivedError instanceof AppError);
  assert.equal(receivedError.statusCode, 403);
});

test('STAFF cannot access OWNER-only reports', () => {
  const ownerOnly = requireRole(RoleCode.OWNER);
  const response = {
    locals: {
      authProfile: {
        ...owner,
        role: { ...owner.role, code: RoleCode.STAFF },
      },
    },
  } as Response;
  let receivedError: unknown;
  const next: NextFunction = (error) => { receivedError = error; };

  ownerOnly({} as Request, response, next);
  assert.ok(receivedError instanceof AppError);
  assert.equal(receivedError.statusCode, 403);
});

test('invoice settle alias and customer debt payment use the same ledger operation', async () => {
  const invoiceId = '7c005949-92ea-42e5-b617-2e5ad1a30317';
  const customerId = '37c43e7b-3276-425f-944a-3ca4ad95ce5a';
  const debtRecordId = '9c102f0e-d76a-4a14-8f12-709d0378419e';
  const baseInvoice: NonNullable<Awaited<ReturnType<typeof invoiceRepository.findById>>> = {
    id: invoiceId,
    code: 'BH000001',
    createdAt: new Date(),
    totalAmount: new Prisma.Decimal(100),
    cashGiven: null,
    changeGiven: null,
    paymentMethod: PaymentMethod.DEBT,
    status: InvoiceStatus.UNPAID,
    customerId,
    createdById: owner.id,
    paidAt: null,
    paymentMethodSettled: null,
    isDeleted: false,
    deletedById: null,
    deletedAt: null,
    createdBy: { id: owner.id, fullName: owner.fullName },
    customer: { id: customerId, name: 'Khách quen' },
    details: [],
    debtRecord: {
      id: debtRecordId,
      customerId,
      invoiceId,
      amount: new Prisma.Decimal(100),
      note: null,
      settledAt: null,
      createdAt: new Date(),
    },
    returnSlips: [],
  };
  let outstanding = new Prisma.Decimal(100);
  let currentInvoice = baseInvoice;
  const ledgerCalls: Array<{ targetInvoiceId?: string; amount: number; method: string }> = [];
  debtRepository.recordPayment = async (input, _createdById, targetInvoiceId) => {
    const paid = targetInvoiceId ? outstanding : new Prisma.Decimal(input.amount);
    if (paid.greaterThan(outstanding)) throw new Error('test payment exceeded outstanding balance');
    outstanding = outstanding.sub(paid);
    ledgerCalls.push({
      ...(targetInvoiceId ? { targetInvoiceId } : {}),
      amount: paid.toNumber(),
      method: input.payment_method,
    });
    if (outstanding.isZero()) {
      currentInvoice = {
        ...currentInvoice,
        status: InvoiceStatus.PAID,
        paidAt: new Date(),
        paymentMethodSettled: PaymentMethod.CASH,
        debtRecord: { ...baseInvoice.debtRecord!, settledAt: new Date() },
      };
    }
    return {
      amountPaid: paid,
      paymentMethod: input.payment_method,
      paidAt: new Date(),
      allocations: [{ debt_record_id: debtRecordId, invoice_id: invoiceId, amount: paid.toNumber() }],
      totalDebt: outstanding,
      customerId,
    };
  };
  invoiceRepository.findById = async () => currentInvoice;

  await invoiceService.settle(invoiceId, {
    payment_method: 'CASH',
    amount_received: 100,
  }, owner);
  assert.equal(outstanding.toNumber(), 0);

  outstanding = new Prisma.Decimal(100);
  currentInvoice = baseInvoice;
  await debtService.pay({
    customer_id: customerId,
    amount: 100,
    payment_method: 'CASH',
  }, owner);
  assert.equal(outstanding.toNumber(), 0);
  assert.deepEqual(ledgerCalls.map((call) => [call.amount, call.method]), [
    [100, 'CASH'],
    [100, 'CASH'],
  ]);
  assert.equal(ledgerCalls[0]?.targetInvoiceId, invoiceId);
  assert.equal(ledgerCalls[1]?.targetInvoiceId, undefined);
});

test('STAFF can settle debt for an unpaid debt invoice and cost price is omitted in response', async () => {
  const staff: AuthenticatedProfile = {
    id: 'b6adf083-c5a4-4d7b-8bc8-173e27c34e1c',
    username: 'staff',
    fullName: 'Nhân viên A',
    status: ProfileStatus.ACTIVE,
    createdAt: new Date(),
    role: { id: '7340d1db-6392-4e16-9718-a2d5a82f5bc2', code: RoleCode.STAFF, name: 'Nhân viên' },
  };
  const invoiceId = '7c005949-92ea-42e5-b617-2e5ad1a30317';
  const customerId = '37c43e7b-3276-425f-944a-3ca4ad95ce5a';
  const debtRecordId = '9c102f0e-d76a-4a14-8f12-709d0378419e';
  const baseInvoice: NonNullable<Awaited<ReturnType<typeof invoiceRepository.findById>>> = {
    id: invoiceId,
    code: 'BH000001',
    createdAt: new Date(),
    totalAmount: new Prisma.Decimal(100),
    cashGiven: null,
    changeGiven: null,
    paymentMethod: PaymentMethod.DEBT,
    status: InvoiceStatus.UNPAID,
    customerId,
    createdById: owner.id,
    paidAt: null,
    paymentMethodSettled: null,
    isDeleted: false,
    deletedById: null,
    deletedAt: null,
    createdBy: { id: owner.id, fullName: owner.fullName },
    customer: { id: customerId, name: 'Khách quen' },
    details: [
      {
        id: 'detail-1',
        invoiceId,
        productId: 'product-1',
        productBarcode: '8930000000001',
        productName: 'Sản phẩm 1',
        unit: 'cái',
        quantity: 1,
        unitPrice: new Prisma.Decimal(100),
        costPrice: new Prisma.Decimal(65),
        lineTotal: new Prisma.Decimal(100),
      },
    ],
    debtRecord: {
      id: debtRecordId,
      customerId,
      invoiceId,
      amount: new Prisma.Decimal(100),
      note: null,
      settledAt: null,
      createdAt: new Date(),
    },
    returnSlips: [],
  };

  let invoiceState = baseInvoice;
  let recordedCreatorId = '';
  debtRepository.recordPayment = async (input, createdById, targetInvoiceId) => {
    recordedCreatorId = createdById;
    assert.equal(targetInvoiceId, invoiceId);
    invoiceState = {
      ...baseInvoice,
      status: InvoiceStatus.PAID,
      paidAt: new Date(),
      paymentMethodSettled: PaymentMethod.CASH,
    };
    return {
      amountPaid: new Prisma.Decimal(input.amount),
      paymentMethod: input.payment_method,
      paidAt: new Date(),
      allocations: [{ debt_record_id: debtRecordId, invoice_id: invoiceId, amount: 100 }],
      totalDebt: new Prisma.Decimal(0),
      customerId,
    };
  };

  invoiceRepository.findById = async () => invoiceState;

  const staffResult = await invoiceService.settle(invoiceId, {
    payment_method: 'CASH',
    amount_received: 100,
  }, staff);

  assert.equal(recordedCreatorId, staff.id);
  assert.equal(staffResult.status, 'paid');
  assert.equal(staffResult.items.length, 1);
  assert.equal('cost_price' in staffResult.items[0]!, false);

  // Reset for OWNER test
  invoiceState = baseInvoice;
  const ownerResult = await invoiceService.settle(invoiceId, {
    payment_method: 'CASH',
    amount_received: 100,
  }, owner);

  assert.equal(recordedCreatorId, owner.id);
  assert.equal(ownerResult.status, 'paid');
  assert.equal(ownerResult.items[0]?.cost_price, 65);
});

test('settleInvoice handles findById returning null after transaction commits and safely serializes for STAFF', async () => {
  const staff: AuthenticatedProfile = {
    id: 'b6adf083-c5a4-4d7b-8bc8-173e27c34e1c',
    username: 'staff',
    fullName: 'Nhân viên A',
    status: ProfileStatus.ACTIVE,
    createdAt: new Date(),
    role: { id: '7340d1db-6392-4e16-9718-a2d5a82f5bc2', code: RoleCode.STAFF, name: 'Nhân viên' },
  };
  const invoiceId = '7c005949-92ea-42e5-b617-2e5ad1a30318';
  const customerId = '37c43e7b-3276-425f-944a-3ca4ad95ce5b';
  const baseInvoice: any = {
    id: invoiceId,
    code: 'BH000002',
    createdAt: new Date(),
    totalAmount: new Prisma.Decimal(200),
    cashGiven: null,
    changeGiven: null,
    paymentMethod: PaymentMethod.DEBT,
    status: InvoiceStatus.UNPAID,
    customerId,
    createdById: staff.id,
    paidAt: null,
    paymentMethodSettled: null,
    isDeleted: false,
    deletedById: null,
    deletedAt: null,
    createdBy: null, // mô phỏng trường hợp createdBy chưa load hoặc null
    customer: { id: customerId, name: 'Khách quen 2' },
    details: [], // mô phỏng details rỗng
    debtRecord: {
      id: 'debt-rec-2',
      customerId,
      invoiceId,
      amount: new Prisma.Decimal(200),
      note: null,
      settledAt: null,
      createdAt: new Date(),
    },
    returnSlips: [],
  };

  let findByIdCallCount = 0;
  invoiceRepository.findById = async () => {
    findByIdCallCount++;
    if (findByIdCallCount === 1) {
      // Trước transaction: trả về hóa đơn UNPAID
      return baseInvoice;
    }
    // Sau khi transaction commit: giả lập findById trả về null (lỗi mạng hoặc delay)
    return null;
  };

  let transactionCommitted = false;
  debtRepository.recordPayment = async (input, createdById, targetInvoiceId) => {
    transactionCommitted = true;
    return {
      amountPaid: new Prisma.Decimal(input.amount),
      paymentMethod: input.payment_method,
      paidAt: new Date(),
      allocations: [{ debt_record_id: 'debt-rec-2', invoice_id: invoiceId, amount: 200 }],
      totalDebt: new Prisma.Decimal(0),
      customerId,
    };
  };

  const result = await invoiceService.settle(invoiceId, {
    payment_method: 'TRANSFER',
    amount_received: 200,
  }, staff);

  assert.equal(transactionCommitted, true);
  assert.equal(result.status, 'paid');
  assert.equal(result.payment_method_settled, 'transfer');
  assert.equal(result.id, invoiceId);
  assert.equal(Array.isArray(result.items), true);
});

test('revenue and profit reports use HCMC calendar dates and saved cost snapshots', async () => {
  reportRepository.findSales = async () => [{
    id: 'invoice',
    code: 'BH000001',
    createdAt: new Date('2026-03-10T16:30:00.000Z'),
    paidAt: new Date('2026-03-10T16:30:00.000Z'),
    totalAmount: new Prisma.Decimal(20),
    paymentMethod: 'CASH',
    details: [{
      productBarcode: '8930000000001',
      productName: 'Sản phẩm',
      quantity: 2,
      lineTotal: new Prisma.Decimal(20),
      costPrice: new Prisma.Decimal(3),
    }],
  }];
  reportRepository.findApprovedReturns = async () => [{
    approvedAt: new Date('2026-03-10T16:45:00.000Z'),
    difference: new Prisma.Decimal(-10),
    invoice: { paymentMethod: 'CASH' },
    items: [{
      kind: 'RETURNED',
      quantity: 1,
      costPrice: new Prisma.Decimal(3),
    }],
  }];
  reportRepository.findApprovedDisposals = async () => [{
    approvedAt: new Date('2026-03-10T16:50:00.000Z'),
    items: [{ totalValue: new Prisma.Decimal(2) }],
  }];
  reportRepository.findExpenses = async () => [{
    expenseDate: new Date('2026-03-10T00:00:00.000Z'),
    amount: new Prisma.Decimal(1),
  }];

  const daily = await reportService.revenue({
    from: '2026-03-10',
    to: '2026-03-10',
    group_by: 'day',
  });
  assert.equal(daily.summary.total_revenue, 20);
  assert.equal(daily.data[0]?.payment_methods.cash, 20);
  assert.equal(daily.summary.invoice_count, 1);

  const dailyProfit = await reportService.profit({
    from: '2026-03-10',
    to: '2026-03-10',
    group_by: 'day',
  });
  assert.equal(dailyProfit.summary.gross_profit, 14);
  assert.equal(dailyProfit.summary.net_profit, 14);

  const monthly = await reportService.profit({
    from: '2026-03-01',
    to: '2026-03-31',
    group_by: 'month',
  });
  assert.equal(monthly.summary.cost_of_goods_sold, 6);
  assert.equal(monthly.summary.returned_cost, 3);
  assert.equal(monthly.summary.disposal_cost, 2);
  assert.equal(monthly.summary.expenses, 1);
  assert.equal(monthly.summary.net_profit, 13);
});

test('calculateProfit formula: revenue - (cost_of_goods_sold + operating_expenses)', () => {
  // Test case 1: Không có chi phí vận hành (0)
  assert.equal(calculateProfit(483000, 345000, 0), 138000);
  // Test case 2: Có chi phí vận hành (8.745.000)
  assert.equal(calculateProfit(483000, 345000, 8745000), -8607000);
});

test('empty report range returns zero-valued periods without errors', async () => {
  reportRepository.findSales = async () => [];
  reportRepository.findApprovedReturns = async () => [];
  reportRepository.findApprovedDisposals = async () => [];
  reportRepository.findExpenses = async () => [];

  const result = await reportService.revenue({
    from: '2026-04-04',
    to: '2026-04-04',
    group_by: 'day',
  });
  assert.equal(result.summary.total_revenue, 0);
  assert.equal(result.summary.invoice_count, 0);
  assert.equal(result.data[0]?.revenue, 0);
});

test('sales report query excludes soft-deleted invoices', () => {
  const from = new Date('2026-03-10T17:00:00.000Z');
  const to = new Date('2026-03-11T17:00:00.000Z');

  assert.deepEqual(activeSalesWhere(from, to), {
    isDeleted: false,
    status: 'PAID',
    OR: [
      { paidAt: { gte: from, lt: to } },
      { paidAt: null, createdAt: { gte: from, lt: to } },
    ],
  });
});

test('daily report calculates hourly revenue buckets from 06h to current hour', async () => {
  reportRepository.findSales = async () => [];
  reportRepository.findApprovedReturns = async () => [];
  reportRepository.findApprovedDisposals = async () => [];
  reportRepository.findExpenses = async () => [];
  invoiceRepository.listWithQuery = async () => [
    {
      id: 'inv1',
      code: 'BH000001',
      createdAt: new Date('2026-03-10T01:30:00.000Z'), // 08:30 UTC+7
      paidAt: new Date('2026-03-10T01:30:00.000Z'),
      createdBy: { id: 'u1', fullName: 'Nhân viên' },
      paymentMethod: 'CASH',
      status: 'PAID',
      cashGiven: null,
      changeGiven: null,
      totalAmount: new Prisma.Decimal(50000),
      isDeleted: false,
      details: [],
    } as any,
  ];

  const daily = await reportService.daily('2026-03-10');
  assert.ok(Array.isArray(daily.hourlyRevenue));
  assert.equal(daily.hourlyRevenue[0]?.time, '06h');
  const h08 = daily.hourlyRevenue.find((b) => b.time === '08h');
  assert.equal(h08?.revenue, 50000);
});
