export const errorHandler = (err, req, res, next) => {
    console.error('🔥 Server Error:', err.message);

    return res.status(500).json({
        status: 'error',
        message: 'Internal server error'
    });
};