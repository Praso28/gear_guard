const DEFAULT_LIMIT = parseInt(process.env.DEFAULT_PAGE_SIZE, 10) || 20;
const MAX_LIMIT = parseInt(process.env.MAX_PAGE_SIZE, 10) || 100;

/**
 * Turn ?page=&limit= into safe integers (page >= 1, 1 <= limit <= MAX_LIMIT).
 */
const parsePagination = (query = {}) => {
    const page = Math.max(parseInt(query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(query.limit, 10) || DEFAULT_LIMIT, 1), MAX_LIMIT);
    return { page, limit, offset: (page - 1) * limit };
};

module.exports = { parsePagination, DEFAULT_LIMIT, MAX_LIMIT };
