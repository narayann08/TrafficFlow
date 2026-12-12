"""
errors.py: one error format for the whole API: {"error": {"code": ..., "message": ...}}.

Who calls this:  main.py registers the handlers; routers and services raise ApiError.
Why it exists:   the website can show any error the same way, and we never leak
                 stack traces (details go to the server log only).
"""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)

HTTP_ERROR_CODES = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}


class ApiError(Exception):
    """Raise this from any router or service to return a clean error."""

    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


def _error_response(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        {"error": {"code": code, "message": message}}, status_code=status
    )


def register_error_handlers(app: FastAPI) -> None:
    """Attach one handler per kind of failure to the app."""

    @app.exception_handler(ApiError)
    def handle_api_error(request: Request, error: ApiError) -> JSONResponse:
        return _error_response(error.status, error.code, error.message)

    @app.exception_handler(RequestValidationError)
    def handle_validation_error(
        request: Request, error: RequestValidationError
    ) -> JSONResponse:
        return _error_response(
            422, "VALIDATION_ERROR", "Some request parameters are invalid."
        )

    @app.exception_handler(StarletteHTTPException)
    def handle_http_error(
        request: Request, error: StarletteHTTPException
    ) -> JSONResponse:
        # Unknown paths and wrong methods: FastAPI's default body would not match our shape.
        code = HTTP_ERROR_CODES.get(error.status_code, "HTTP_ERROR")
        return _error_response(error.status_code, code, str(error.detail))

    @app.exception_handler(PyMongoError)
    def handle_database_error(request: Request, error: PyMongoError) -> JSONResponse:
        logger.error("Database error on %s: %s", request.url.path, type(error).__name__)
        return _error_response(
            503, "DB_UNAVAILABLE", "The database is not reachable right now."
        )

    @app.exception_handler(Exception)
    def handle_unexpected_error(request: Request, error: Exception) -> JSONResponse:
        logger.exception("Unexpected error on %s", request.url.path)
        return _error_response(
            500, "INTERNAL_ERROR", "Something went wrong on our side."
        )
