"""HTTP requests and error handling for the WAFERS Core API."""

import json
from http.client import HTTPException as HttpClientError
from urllib.error import HTTPError
from urllib.request import Request as UrlRequest
from urllib.request import urlopen

from .config import core_api_url


CORE_API = core_api_url()


class CoreApiError(RuntimeError):
    pass


def core_get(path: str, timeout: int = 10) -> dict:
    try:
        with urlopen(f"{CORE_API}{path}", timeout=timeout) as response:
            return json.load(response)
    except (OSError, HttpClientError, ValueError) as error:
        raise CoreApiError(f"core API unavailable: {path}") from error


class CoreApiRejected(RuntimeError):
    """core API가 4xx로 거절 (detail을 화면에 그대로 전달)."""

    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def core_post(path: str, payload: dict) -> dict:
    return core_send("POST", path, payload)


def core_send(method: str, path: str, payload: dict | None = None) -> dict:
    request = UrlRequest(
        f"{CORE_API}{path}",
        data=None if payload is None else json.dumps(payload, default=str).encode(),
        headers={"Content-Type": "application/json"},
        method=method,
    )
    try:
        with urlopen(request, timeout=10) as response:
            return json.load(response)
    except HTTPError as error:
        if 400 <= error.code < 500:
            try:
                detail = json.load(error).get("detail", "saveError")
            except ValueError:
                detail = "saveError"
            raise CoreApiRejected(error.code, detail if isinstance(detail, str) else "saveError") from error
        raise CoreApiError(f"core API error: {path}") from error
    except (OSError, HttpClientError, ValueError) as error:
        raise CoreApiError(f"core API unavailable: {path}") from error
