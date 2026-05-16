const logger = require('../utils/logger');

class AppError extends Error {
  constructor(message, statusCode, urduMessage = null) {
    super(message);
    this.statusCode = statusCode;
    this.urduMessage = urduMessage;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

const handleDBError = (err) => {
  if (err.code === 'ER_DUP_ENTRY') {
    const field = err.message.match(/for key '(.+?)'/)?.[1] || 'field';
    return new AppError(`Duplicate value for ${field}. This record already exists.`, 400);
  }
  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return new AppError('Referenced record does not exist.', 400);
  }
  return new AppError('Database error occurred.', 500);
};

const handleJWTError = () => new AppError('Invalid authentication token.', 401);
const handleJWTExpiredError = () => new AppError('Session expired. Please log in again.', 401);

const sendErrorDev = (err, res) => {
  res.status(err.statusCode).json({
    success: false,
    status: err.status,
    message: err.message,
    message_ur: err.urduMessage,
    stack: err.stack,
    error: err,
  });
};

const sendErrorProd = (err, res) => {
  if (err.isOperational) {
    res.status(err.statusCode).json({
      success: false,
      status: err.status,
      message: err.message,
      message_ur: err.urduMessage,
    });
  } else {
    logger.error('UNEXPECTED ERROR:', err);
    res.status(500).json({
      success: false,
      message: 'An unexpected error occurred. Please try again.',
      message_ur: 'ایک غیر متوقع خرابی پیش آئی۔ دوبارہ کوشش کریں۔',
    });
  }
};

const errorHandler = (err, req, res, next) => {
  err.statusCode = err.statusCode || 500;
  err.status = err.status || 'error';

  if (process.env.NODE_ENV === 'development') {
    sendErrorDev(err, res);
  } else {
    let error = { ...err, message: err.message };
    if (err.code?.startsWith('ER_')) error = handleDBError(err);
    if (err.name === 'JsonWebTokenError') error = handleJWTError();
    if (err.name === 'TokenExpiredError') error = handleJWTExpiredError();
    sendErrorProd(error, res);
  }
};

module.exports = { AppError, errorHandler };
