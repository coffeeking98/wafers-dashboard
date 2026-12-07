"""MLOps 전용 출처 검사와 제어 토큰 전달. 기존 Core 클라이언트의 계약은 변경하지 않는다."""
import json
import os
from http.client import HTTPException as HttpClientError
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from src.core_client import CORE_API, CoreApiError, CoreApiRejected, core_post


def _origin(value, allow_path=False):
    try:
        parsed = urlsplit(value)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.username or parsed.password:
            return None
        if not allow_path and (parsed.path not in {"", "/"} or parsed.query or parsed.fragment):
            return None
        port = parsed.port or (443 if parsed.scheme == "https" else 80)
        return parsed.scheme, parsed.hostname, port
    except (ValueError, TypeError):
        return None


def control_origin_allowed(request):
    """프록시가 전달한 외부 주소와 Origin을 대조한다. Origin이 없으면 Referer가 필수다."""
    proto = request.headers.get("x-forwarded-proto", request.url.scheme).split(",")[0].strip()
    host = request.headers.get("x-forwarded-host", request.url.netloc).split(",")[0].strip()
    expected = _origin(f"{proto}://{host}")
    origin = request.headers.get("origin")
    actual = _origin(origin) if origin is not None else _origin(request.headers.get("referer", ""), allow_path=True)
    return expected is not None and actual is not None and actual == expected


def post_model_activation(path, payload):
    """백엔드 제어 토큰은 서버에서만 붙인다. 브라우저·응답 본문에 비밀 값을 노출하지 않는다."""
    token = os.environ.get("MLOPS_CONTROL_TOKEN", "")
    if not token:
        return core_post(path, payload)
    request = Request(CORE_API + path, data=json.dumps(payload).encode(), method="POST",
                      headers={"Content-Type": "application/json", "X-MLOps-Token": token})
    try:
        with urlopen(request, timeout=10) as response:
            return json.load(response)
    except HTTPError as error:
        if 400 <= error.code < 500:
            try:
                detail = json.load(error).get("detail", "activation_rejected")
            except ValueError:
                detail = "activation_rejected"
            raise CoreApiRejected(error.code, detail if isinstance(detail, str) else "activation_rejected") from error
        raise CoreApiError("MLOps Core unavailable") from error
    except (OSError, HttpClientError, ValueError) as error:
        raise CoreApiError("MLOps Core unavailable") from error
