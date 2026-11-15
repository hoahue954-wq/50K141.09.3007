import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { errorHandler } from '../src/middlewares/errorHandler.js';

function createMockResponse() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(data: any) {
      this.body = data;
      return this;
    },
  };
  return res as Response & { statusCode: number; body: any };
}

test('errorHandler returns 503 DATABASE_CONNECTION_ERROR for Prisma connection errors P1001, P1002, P1017', () => {
  for (const code of ['P1001', 'P1002', 'P1017']) {
    const error = new Prisma.PrismaClientKnownRequestError(`Connection failure (${code})`, {
      code,
      clientVersion: '6.12.0',
    });
    const res = createMockResponse();

    errorHandler(error, {} as Request, res, () => {});

    assert.equal(res.statusCode, 503);
    assert.deepEqual(res.body, {
      message: 'Lỗi kết nối cơ sở dữ liệu.',
      code: 'DATABASE_CONNECTION_ERROR',
    });
  }
});

test('errorHandler returns 503 DATABASE_CONNECTION_ERROR for PrismaClientInitializationError', () => {
  const error = new Prisma.PrismaClientInitializationError('Cannot reach database', '6.12.0', 'P1001');
  const res = createMockResponse();

  errorHandler(error, {} as Request, res, () => {});

  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body, {
    message: 'Lỗi kết nối cơ sở dữ liệu.',
    code: 'DATABASE_CONNECTION_ERROR',
  });
});

test('errorHandler returns appropriate status for known Prisma data errors (P2002, P2003, P2025)', () => {
  const p2002 = new Prisma.PrismaClientKnownRequestError('Duplicate', {
    code: 'P2002',
    clientVersion: '6.12.0',
  });
  const res2002 = createMockResponse();
  errorHandler(p2002, {} as Request, res2002, () => {});
  assert.equal(res2002.statusCode, 409);
  assert.equal(res2002.body.code, 'DUPLICATE_RESOURCE');

  const p2003 = new Prisma.PrismaClientKnownRequestError('Foreign key', {
    code: 'P2003',
    clientVersion: '6.12.0',
  });
  const res2003 = createMockResponse();
  errorHandler(p2003, {} as Request, res2003, () => {});
  assert.equal(res2003.statusCode, 409);
  assert.equal(res2003.body.code, 'RELATED_RESOURCE');

  const p2025 = new Prisma.PrismaClientKnownRequestError('Not found', {
    code: 'P2025',
    clientVersion: '6.12.0',
  });
  const res2025 = createMockResponse();
  errorHandler(p2025, {} as Request, res2025, () => {});
  assert.equal(res2025.statusCode, 404);
  assert.equal(res2025.body.code, 'NOT_FOUND');
});

test('errorHandler returns 500 INTERNAL_ERROR for unhandled Prisma errors without masking as connection error', () => {
  const p2034 = new Prisma.PrismaClientKnownRequestError('Transaction conflict', {
    code: 'P2034',
    clientVersion: '6.12.0',
  });
  const res = createMockResponse();

  errorHandler(p2034, {} as Request, res, () => {});

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.code, 'INTERNAL_ERROR');
  assert.equal(res.body.message, 'Đã xảy ra lỗi hệ thống.');
});

