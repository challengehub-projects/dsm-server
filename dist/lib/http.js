export class ApiError extends Error {
    status;
    details;
    constructor(status, message, details) {
        super(message);
        this.status = status;
        this.details = details;
    }
}
export function asyncHandler(fn) {
    return (req, res, next) => {
        fn(req, res, next).catch(next);
    };
}
export function ok(res, data, status = 200) {
    res.status(status).json({ ok: true, data });
}
export function fail(res, status, message, details) {
    res.status(status).json({ ok: false, error: { message, details } });
}
//# sourceMappingURL=http.js.map