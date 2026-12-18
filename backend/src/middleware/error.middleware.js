import { HttpError } from '../utils/http.js';

export function notFoundHandler(_request, _response, next) {
  next(new HttpError(404, 'Route not found'));
}

// Express identifies error middleware by its four parameters.
// eslint-disable-next-line no-unused-vars
export function errorHandler(error, _request, response, _next) {
  let statusCode = error.name === 'HttpError' && Number.isInteger(error.statusCode) && error.statusCode >= 400 && error.statusCode < 500
    ? error.statusCode
    : 500;
  let message = statusCode < 500 ? error.message : 'Internal server error';

  if (error.code === 11000) {
    statusCode = 409;
    message = 'A record with one of these unique values already exists';
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body contains invalid JSON';
  } else if (error.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body is too large';
  } else if (error instanceof Error && error.name === 'MulterError') {
    statusCode = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = error.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file exceeds the size limit' : 'File upload request is invalid';
  } else if (error.name === 'ValidationError' || error.name === 'CastError') {
    statusCode = 400;
    message = 'Request data is invalid';
  }

  if (statusCode >= 500) console.error('Unhandled request error', { name: error.name, code: error.code });
  response.status(statusCode).json({ status: 'error', message });
}
