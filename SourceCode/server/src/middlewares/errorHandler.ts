import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, `Không tìm thấy API ${req.method} ${req.path}.`, 'NOT_FOUND'));
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      message: error.message,
      code: error.code,
      ...(error.details === undefined ? {} : { details: error.details }),
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      message: 'Dữ liệu đầu vào không hợp lệ.',
      code: 'VALIDATION_ERROR',
      details: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    console.error('Prisma known request error:', {
      code: error.code,
      meta: error.meta,
      message: error.message,
      stack: error.stack,
    });

    // Chỉ dùng "Lỗi kết nối cơ sở dữ liệu" cho lỗi kết nối thật (P1001, P1002, P1017)
    if (error.code === 'P1001' || error.code === 'P1002' || error.code === 'P1017') {
      res.status(503).json({
        message: 'Lỗi kết nối cơ sở dữ liệu.',
        code: 'DATABASE_CONNECTION_ERROR',
      });
      return;
    }

    if (error.code === 'P2002') {
      res.status(409).json({ message: 'Dữ liệu đã tồn tại.', code: 'DUPLICATE_RESOURCE' });
      return;
    }

    if (error.code === 'P2003') {
      res.status(409).json({
        message: 'Không thể thực hiện do dữ liệu đang được sử dụng.',
        code: 'RELATED_RESOURCE',
      });
      return;
    }

    if (error.code === 'P2025') {
      res.status(404).json({ message: 'Không tìm thấy dữ liệu cần thao tác.', code: 'NOT_FOUND' });
      return;
    }

    res.status(500).json({ message: 'Đã xảy ra lỗi hệ thống.', code: 'INTERNAL_ERROR' });
    return;
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    console.error('Prisma initialization error:', {
      errorCode: error.errorCode,
      message: error.message,
      stack: error.stack,
    });
    res.status(503).json({
      message: 'Lỗi kết nối cơ sở dữ liệu.',
      code: 'DATABASE_CONNECTION_ERROR',
    });
    return;
  }

  if (
    error instanceof Prisma.PrismaClientUnknownRequestError ||
    error instanceof Prisma.PrismaClientRustPanicError ||
    error instanceof Prisma.PrismaClientValidationError
  ) {
    console.error('Prisma unhandled error:', {
      name: error.name,
      message: error.message,
      stack: error.stack,
    });
    res.status(500).json({ message: 'Đã xảy ra lỗi hệ thống.', code: 'INTERNAL_ERROR' });
    return;
  }

  console.error('Unhandled request error:', error);
  res.status(500).json({ message: 'Đã xảy ra lỗi hệ thống.', code: 'INTERNAL_ERROR' });
};
