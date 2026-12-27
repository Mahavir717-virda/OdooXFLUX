export function notFoundHandler(req, res, next) {
  res.status(404).json({
    success: false,
    message: 'Route not found: ' + req.originalUrl,
  });
}

export function errorHandler(err, req, res, next) {
  // Malformed JSON request body from express.json()
  if (err && (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400 && 'body' in err))) {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON in request body.',
    });
  }

  // Payload too large from express.json()
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      message: 'Request payload is too large.',
    });
  }

  // Common PostgreSQL error codes mapped to clean HTTP responses
  const pgCode = err?.code;
  if (pgCode === '22P02') {
    return res.status(400).json({
      success: false,
      message: 'Invalid ID or input value format.',
    });
  }
  if (pgCode === '23505') {
    return res.status(409).json({
      success: false,
      message: 'A record with this value already exists.',
    });
  }
  if (pgCode === '23503') {
    return res.status(400).json({
      success: false,
      message: 'Referenced record does not exist.',
    });
  }
  if (pgCode === '23514') {
    return res.status(400).json({
      success: false,
      message: 'Input value violates a database constraint.',
    });
  }
  if (pgCode === '22003') {
    return res.status(400).json({
      success: false,
      message: 'Numeric value is out of allowed range.',
    });
  }
  if (pgCode === '22007' || pgCode === '22008') {
    return res.status(400).json({
      success: false,
      message: 'Invalid date or time format.',
    });
  }

  console.error('Error:', err?.message || err);

  const statusCode = Number(err?.statusCode) || 500;
  const isProd = process.env.NODE_ENV === 'production';
  const message =
    statusCode >= 500 && isProd
      ? 'Internal server error.'
      : err?.message || 'Internal server error.';

  res.status(statusCode).json({
    success: false,
    message,
  });
}
